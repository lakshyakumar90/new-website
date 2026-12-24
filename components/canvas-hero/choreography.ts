import {
  ROLL_ARC,
  CARD_ASPECT,
  CATEGORY_START,
  CATEGORY_STEP,
  serviceField,
  serviceStage,
  FEED_DURATION,
  FEED_INTERVAL,
  FEED_START,
  FOCAL_V,
  GATHER_START,
  GOLDEN_ANGLE,
  GRID_DEPTH,
  GRID_GUTTER,
  GRID_PITCH,
  GRID_ROLL,
  KINDS,
  MAX_DT,
  PAPER_FOLLOW_TAU,
  PEEL_START,
  PEEL_SWEEP,
  PRE_PEEL_ROT,
  PUSH_RADIUS_FRAC,
  PUSH_RADIUS_MIN,
  RELEASE_ANGLE,
  RING_SCALE,
  SPRING_OMEGA,
  SUBSTEP,
  TRACK_END,
  TURN_LIMIT,
  TURN_OMEGA,
  TURN_ZETA,
  gridHeight,
  rowDistance,
} from "./constants";
import {
  clamp,
  clampCurvature,
  lerp,
  mulQuat,
  pointerForce,
  quatFromEulerXYZ,
  quatFromRotVec,
  rotateByQuat,
  slerpQuat,
  smootherstep,
  smoothstep,
  stepSpring,
  wrapHalfPi,
  wrapPi,
} from "./math";
import type { PortalSimulation } from "./portal-engine";
import { presetPose } from "./presets";
import type {
  DrawCard,
  FrameSize,
  FrozenCard,
  PointerState,
  Vec2,
  Vec3,
} from "./types";

function separated(polygon: Vec2[], other: Vec2[], margin: number) {
  for (let k = 0; k < 4; k++) {
    const [x, y] = polygon[k];
    const [x2, y2] = polygon[(k + 1) % 4];
    const nx = y2 - y;
    const ny = x - x2;
    const gap = margin * Math.hypot(nx, ny);
    let low = Infinity;
    let high = -Infinity;
    let otherLow = Infinity;
    let otherHigh = -Infinity;
    for (let n = 0; n < 4; n++) {
      const a = polygon[n][0] * nx + polygon[n][1] * ny;
      const b = other[n][0] * nx + other[n][1] * ny;
      low = Math.min(low, a);
      high = Math.max(high, a);
      otherLow = Math.min(otherLow, b);
      otherHigh = Math.max(otherHigh, b);
    }
    if (low > otherHigh + gap || otherLow > high + gap) return true;
  }
  return false;
}

export function gridLens(p: number, vh: number) {
  return (
    (smootherstep(0.49, 0.77, p) *
      (1 - smootherstep(1.1, 1.35, p)) *
      GRID_DEPTH) /
    vh
  );
}

export function ringRotation(p: number) {
  const duration = PEEL_START - GATHER_START;
  const t = clamp((p - GATHER_START) / duration, 0, 1);
  const endSlope = (duration * 2 * Math.PI) / PEEL_SWEEP;
  const preRot =
    PRE_PEEL_ROT * smoothstep(0, 1, t) + endSlope * t * t * (t - 1);
  const peelRot = clamp((p - PEEL_START) / PEEL_SWEEP, 0, 1) * Math.PI * 2;
  return preRot + peelRot;
}

// Fraction of each service interval at which its outgoing transition begins.
const TRANSITION_START = [0.70, 0.54, 0.69, 0.66, 0.62, 0.74] as const;

export class ScrollChoreography {
  public frozenCards: FrozenCard[] | null = null;
  private previousLayers = new Map<number, number>();
  private contacts = new Set<number>();
  private lastPoseProgress: number | undefined;

  public reset() {
    this.frozenCards = null;
    this.previousLayers.clear();
    this.contacts.clear();
    this.lastPoseProgress = undefined;
  }

  public capturePortalSnapshot(portal: PortalSimulation, frame: FrameSize) {
    const { width: vw, height: vh } = frame;
    this.contacts.clear();
    this.previousLayers.clear();
    this.lastPoseProgress = undefined;

    const rawEntries = portal.sheets.map((s) => {
      const p = portal.poseOf(s, 0);
      const baseX = p.x - s.offset.x.x;
      const baseY = p.y - s.offset.y.x;
      const az = Math.atan2(baseX, baseY);
      const dist = Math.hypot(baseX, baseY);
      return { s, p, baseX, baseY, az, dist };
    });

    const slotCount = Math.max(vw < 768 ? 32 : 48, rawEntries.length);
    const slotAngles = Array.from(
      { length: slotCount },
      (_, i) => (i / slotCount) * Math.PI * 2,
    );

    rawEntries.sort((a, b) => a.az - b.az);

    let bestShift = 0;
    let bestErr = Infinity;
    const liveN = rawEntries.length;
    if (liveN > 0) {
      for (let shift = 0; shift < slotCount; shift++) {
        let err = 0;
        for (let i = 0; i < liveN; i++) {
          const slotIdx =
            (Math.round((i / liveN) * slotCount) + shift) % slotCount;
          const d = wrapPi(rawEntries[i].az - slotAngles[slotIdx]);
          err += d * d;
        }
        if (err < bestErr) {
          bestErr = err;
          bestShift = shift;
        }
      }
    }

    const maxDist = Math.max(
      1,
      ...rawEntries.map((e) => e.dist),
      Math.hypot(vw * 0.5, vh * 0.5) * 0.85,
    );

    const usedSlots = new Set<number>();
    const cards: FrozenCard[] = [];

    for (let i = 0; i < liveN; i++) {
      const e = rawEntries[i];
      let slotIdx =
        (Math.round((i / liveN) * slotCount) + bestShift) % slotCount;
      while (usedSlots.has(slotIdx)) {
        slotIdx = (slotIdx + 1) % slotCount;
      }
      usedSlots.add(slotIdx);

      // Inner cards immediately anchor the compact center cylinder while outer cards glide inward to join it.
      const distNorm = clamp(e.dist / maxDist, 0, 1);
      const gatherStart = lerp(0.05, 0.115, Math.pow(distNorm, 0.85));

      cards.push({
        sheetRef: e.s,
        picture: e.p.picture,
        baseWorld: [e.baseX / e.p.m, -e.baseY / e.p.m, e.p.depth],
        baseQuat: [...e.p.q],
        baseBend: e.p.bend,
        baseFlutter: e.p.flutter,
        baseAxis: e.p.axis,
        basePhase: e.p.phase,
        m: e.p.m,
        tubeActive: e.p.wrapped || e.p.toward < 1,
        s: e.p.s,
        toward: e.p.toward,
        roll: e.p.roll,
        angle: e.p.angle,
        isFill: false,
        slotAngle: slotAngles[slotIdx],
        gatherStart,
        gatherDur: 0.145,
        peelStart: 0.38,
        peelDur: 0.12,
        gridCol: 0,
        gridRow: 0,
        releaseIndex: 0,
        previewSlot: 0,
        offset: {
          x: { ...e.s.offset.x },
          y: { ...e.s.offset.y },
        },
        felt: [...e.s.felt],
        turn: {
          x: { ...e.s.turn.x },
          y: { ...e.s.turn.y },
          z: { ...e.s.turn.z },
        },
        thrown: e.s.thrown,
        curl: e.s.curl,
        wavePhase: e.p.phase,
        smooth: {
          bend: e.p.bend,
          flutter: e.p.flutter,
          axis: e.p.axis,
          phase: e.p.phase,
        },
        lastBaseScreen: [vw / 2 + e.baseX, vh / 2 + e.baseY],
        lastScreen: [vw / 2 + e.p.x, vh / 2 + e.p.y],
        lastOffsetMask: 1,
        lastGather: 0,
      });
    }

    // Extra cylinder cards glide smoothly inward from off-screen directly onto the compact center ring
    const initR = clamp(Math.min(vw, vh) * 0.255, 112, 420);
    const initTilt = 0.26;
    const initCosTilt = Math.cos(initTilt);
    const initCz = -70;
    let fillIdx = 0;
    for (let slotIdx = 0; slotIdx < slotCount; slotIdx++) {
      if (usedSlots.has(slotIdx)) continue;
      const ang = slotAngles[slotIdx];
      const rz0 = initR * Math.cos(ang);
      const farZ = initCz + rz0 * initCosTilt;
      const farM = FOCAL_V / Math.max(10, FOCAL_V - farZ);
      const edgeBoost = 0.79 + 0.25 * Math.sin(fillIdx * GOLDEN_ANGLE) ** 2;
      const farX = Math.sin(ang) * vw * edgeBoost;
      const farY = Math.cos(ang) * vh * edgeBoost;
      const farWorldX = farX / farM;
      const farWorldY = -farY / farM;
      const farRoll =
        (fillIdx % 2 === 0 ? 1 : -1) * (0.18 + (fillIdx % 3) * 0.08);
      const farQ = mulQuat(
        quatFromRotVec([initTilt, 0, 0]),
        quatFromRotVec([0, ang - Math.PI / 2, farRoll]),
      );

      cards.push({
        picture: (liveN + fillIdx) % KINDS.length,
        baseWorld: [farWorldX, farWorldY, farZ],
        baseQuat: farQ,
        baseBend: 0.22 * (fillIdx % 2 === 0 ? 1 : -1),
        baseFlutter: 0.018,
        baseAxis: Math.PI / 2,
        basePhase: fillIdx * 1.35,
        m: farM,
        tubeActive: false,
        s: 0,
        toward: 1,
        roll: farRoll,
        angle: ang,
        isFill: true,
        slotAngle: ang,
        gatherStart: 0.065 + (fillIdx % 8) * 0.0065,
        gatherDur: 0.155,
        peelStart: 0.38,
        peelDur: 0.12,
        gridCol: 0,
        gridRow: 0,
        releaseIndex: 0,
        previewSlot: 0,
        offset: { x: { x: 0, v: 0 }, y: { x: 0, v: 0 } },
        felt: [0, 0],
        turn: {
          x: { x: 0, v: 0 },
          y: { x: 0, v: 0 },
          z: { x: 0, v: 0 },
        },
        thrown: 0,
        curl: Math.PI / 2,
        wavePhase: fillIdx * 1.35,
        smooth: null,
        lastBaseScreen: [vw / 2 + farX, vh / 2 + farY],
        lastScreen: [vw / 2 + farX, vh / 2 + farY],
        lastOffsetMask: 1,
        lastGather: 0,
      });
      fillIdx++;
    }

    const turn = Math.PI * 2;
    const distanceToRim = (card: FrozenCard) =>
      (RELEASE_ANGLE - PRE_PEEL_ROT - card.slotAngle + 2 * turn) % turn;
    const ordered = [...cards].sort(
      (a, b) => distanceToRim(a) - distanceToRim(b),
    );

    const q = mulQuat(
      quatFromRotVec([GRID_PITCH, -0.08, 0]),
      quatFromRotVec([0, 0, GRID_ROLL]),
    );
    const step = gridHeight(vw, vh) * GRID_GUTTER;
    const halfWidth = vw * (vw < 768 ? 0.5 : 0.25);
    const cells: { col: number; row: number; distance: number }[] = [];
    for (let row = -10; row <= 10; row++) {
      for (let col = -12; col <= 12; col++) {
        const [x, y, z] = rotateByQuat(q, [
          col * step * CARD_ASPECT,
          -row * step,
          0,
        ]);
        const w = 1 - (z * GRID_DEPTH) / vh;
        if (w < 0.2) continue;
        const top = vh * 0.5 * w;
        const bottom = vw < 768 ? vh * 0.28 * w : -top;
        const distance = Math.max(
          Math.abs(x) - halfWidth * w,
          y - top,
          bottom - y,
        );
        cells.push({ col, row, distance });
      }
    }
    cells.sort((a, b) => a.distance - b.distance);
    const visibleCells = cells.slice(0, ordered.length);
    const farRow = Math.min(...visibleCells.map((cell) => cell.row));
    if (visibleCells.filter((cell) => cell.row === farRow).length < 3) {
      for (let i = cells.length - 1; i >= 0; i--) {
        if (cells[i].row <= farRow) cells.splice(i, 1);
      }
    }
    cells.length = ordered.length;
    cells.sort((a, b) => a.row - b.row || a.col - b.col);
    ordered.forEach((card, index) => {
      card.releaseIndex = index;
      card.peelStart = PEEL_START + (PEEL_SWEEP * distanceToRim(card)) / turn;
      card.peelDur =
        lerp(0.061, 0.047, smoothstep(0.42, 0.85, index / ordered.length)) +
        0.025 * smoothstep(0.91, 1, (index + 1) / ordered.length);
      card.gridCol = cells[index].col;
      card.gridRow = cells[index].row;
    });

    const firstRow = Math.min(...ordered.map((card) => card.gridRow));
    const candidates = ordered.map((card) => {
      const [x, y, z] = rotateByQuat(q, [
        (card.gridCol + rowDistance(card.gridRow - firstRow, vw)) *
          step *
          CARD_ASPECT,
        -card.gridRow * step,
        0,
      ]);
      const w = Math.max(0.2, 1 - (z * GRID_DEPTH) / vh);
      return { card, x: x / w / halfWidth, y: y / w / vh };
    });
    const usedLeadPictures = new Set<number>();
    const leadSelected: FrozenCard[] = [];
    for (let i = 0; i < 12; i++) {
      const col = Math.floor(i / 3);
      const row = i % 3;
      const x = vw < 768 ? 0.8 - col * 0.52 : 1.1 - col * 0.54;
      const y =
        (col % 2 ? 1 - row : row - 1) * (vw < 768 ? 0.13 : 0.3) +
        (vw < 768 ? 0.2 : 0);
      const distance = (c: (typeof candidates)[number]) =>
        (c.x - x) ** 2 + 4 * (c.y - y) ** 2;
      candidates.sort((a, b) => distance(a) - distance(b));
      const uniqueIdx = candidates.findIndex(
        (c) => !usedLeadPictures.has(c.card.picture),
      );
      const picked = candidates.splice(uniqueIdx >= 0 ? uniqueIdx : 0, 1)[0]!.card;
      if (usedLeadPictures.has(picked.picture)) {
        for (let pic = 0; pic < KINDS.length; pic++) {
          if (!usedLeadPictures.has(pic)) {
            picked.picture = pic;
            break;
          }
        }
      }
      usedLeadPictures.add(picked.picture);
      picked.previewSlot = i;
      leadSelected.push(picked);
    }

    // Also keep the 10 inner-ring cards (slots 12..21) unique within the inner ring.
    const usedInnerPictures = new Set<number>();
    const remaining = candidates.sort(
      (a, b) => a.card.releaseIndex - b.card.releaseIndex,
    );
    const innerOrdered: FrozenCard[] = [];
    const restOrdered: FrozenCard[] = [];
    for (const { card } of remaining) {
      if (innerOrdered.length < 10 && !usedInnerPictures.has(card.picture)) {
        usedInnerPictures.add(card.picture);
        innerOrdered.push(card);
      } else {
        restOrdered.push(card);
      }
    }
    // Guarantee AI Agents (picture 2) sits at inner ring index 4 (slot 16 = top crown of inner ring)
    const aiIdx = innerOrdered.findIndex((c) => c.picture === 2);
    if (innerOrdered.length > 4) {
      if (aiIdx >= 0 && aiIdx !== 4) {
        const tmp = innerOrdered[4]!;
        innerOrdered[4] = innerOrdered[aiIdx]!;
        innerOrdered[aiIdx] = tmp;
      } else if (aiIdx < 0) {
        innerOrdered[4]!.picture = 2;
      }
    }
    [...innerOrdered, ...restOrdered].forEach((card, i) => {
      card.previewSlot = i + 12;
    });
    // Map the 12 unique lead cards to circular slots so SEO (0) lands front-center of Carousels (slot 9)
    // and Local SEO (1) lands upright at the top crown of Rings (slot 6), preserving clean hinge order.
    const slotByPicture = [9, 6, 10, 11, 0, 1, 2, 3, 4, 5, 7, 8];
    leadSelected.forEach((card) => {
      card.previewSlot = slotByPicture[card.picture % 12];
    });
    this.frozenCards = cards;
  }

  public stepInteraction(ptr: PointerState, dt: number, frame: FrameSize) {
    if (!this.frozenCards) return;
    const clampedDt = clamp(dt, 0, MAX_DT);
    for (let rem = clampedDt; rem > 1e-9; rem -= SUBSTEP) {
      this.stepInteractionSubstep(ptr, Math.min(SUBSTEP, rem), frame);
    }
  }

  private stepInteractionSubstep(
    ptr: PointerState,
    dt: number,
    frame: FrameSize,
  ) {
    if (!this.frozenCards) return;
    const radius = Math.max(
      PUSH_RADIUS_MIN,
      PUSH_RADIUS_FRAC * Math.min(frame.width, frame.height),
    );
    const feltBlend = 1 - Math.exp(-dt * 8);

    for (const c of this.frozenCards) {
      const screenPos = {
        x: c.lastBaseScreen[0] + c.offset.x.x * c.lastOffsetMask,
        y: c.lastBaseScreen[1] + c.offset.y.x * c.lastOffsetMask,
      };
      const f = pointerForce(screenPos, radius, ptr);
      const hoverScale = (1 - c.lastGather) * (1 - c.lastGather);

      c.felt[0] += (f.fx * hoverScale - c.felt[0]) * feltBlend;
      c.felt[1] += (f.fy * hoverScale - c.felt[1]) * feltBlend;
      const [fx, fy] = c.felt;

      c.offset.x = stepSpring(c.offset.x, fx, dt);
      c.offset.y = stepSpring(c.offset.y, fy, dt);

      const speed = Math.hypot(c.offset.x.v, c.offset.y.v);
      const energy = Math.hypot(
        speed,
        0.6 * SPRING_OMEGA * Math.hypot(c.offset.x.x, c.offset.y.x),
      );
      const thrownTarget = smoothstep(0, 520, energy);
      c.thrown +=
        (thrownTarget - c.thrown) *
        (1 - Math.exp(-dt * (thrownTarget > c.thrown ? 6 : 2.5)));

      const targetCurl =
        speed > 70
          ? Math.atan2(-c.offset.y.v, c.offset.x.v) - c.roll
          : c.baseAxis;
      c.curl +=
        Math.atan(Math.tan(targetCurl - c.curl)) * (1 - Math.exp(-dt * 3));

      const torqueZ =
        (screenPos.x - ptr.x) * fy - (screenPos.y - ptr.y) * fx;
      const kTurn = TURN_OMEGA * TURN_OMEGA;
      const softClip = (v: number) => TURN_LIMIT * Math.tanh(v / TURN_LIMIT);
      const tiltWeight = lerp(1.0, 0.14, c.lastGather);
      const tx = -(c.offset.y.v * 0.003 + fy * 0.0008);
      const ty = -(c.offset.x.v * 0.003 + fx * 0.0008);

      c.turn.x = stepSpring(
        c.turn.x,
        kTurn * tiltWeight * softClip(tx),
        dt,
        TURN_OMEGA,
        TURN_ZETA,
      );
      c.turn.y = stepSpring(
        c.turn.y,
        kTurn * tiltWeight * softClip(ty),
        dt,
        TURN_OMEGA,
        TURN_ZETA,
      );
      c.turn.z = stepSpring(
        c.turn.z,
        kTurn * tiltWeight * softClip(-torqueZ * 9e-6),
        dt,
        TURN_OMEGA,
        TURN_ZETA,
      );
      c.wavePhase += dt * (0.9 + 4.2 * c.thrown);
    }
  }

  public applyPointerImpulse(px: number, py: number) {
    if (!this.frozenCards) return;
    for (const c of this.frozenCards) {
      const dx = c.lastScreen[0] - px;
      const dy = c.lastScreen[1] - py;
      const dist = Math.hypot(dx, dy);
      if (dist < 420 && dist > 1) {
        const impulse =
          (1 - dist / 420) ** 2 * 950 * (1 - c.lastGather) ** 2;
        c.offset.x.v += (dx / dist) * impulse;
        c.offset.y.v += (dy / dist) * impulse;
      }
    }
  }

  private orderSheets(
    cards: DrawCard[],
    p: number,
    frame: FrameSize,
    ranks?: Map<number, number>,
  ) {
    const { width: vw, height: vh } = frame;
    cards.sort((a, b) =>
      ranks
        ? (ranks.get(a.sheetId!) ?? 0) - (ranks.get(b.sheetId!) ?? 0)
        : b.depth - a.depth || (a.sheetId ?? 0) - (b.sheetId ?? 0),
    );
    if (p >= 0.79) {
      this.previousLayers.clear();
      this.contacts.clear();
      return cards.reverse();
    }
    const lens = gridLens(p, vh);
    const bounds = cards.map((card) => {
      const right = rotateByQuat(card.q, [
        (card.size * CARD_ASPECT) / 2,
        0,
        0,
      ]);
      const up = rotateByQuat(card.q, [0, card.size / 2, 0]);
      const [cx, cy, cz] = card.worldAt;
      const flight = card.flightDepth ?? 0;
      const corners: Vec2[] = [];
      let left = Infinity;
      let bottom = Infinity;
      let top = -Infinity;
      let end = -Infinity;
      for (let i = -1; i <= 1; i += 2) {
        for (let j = -1; j <= 1; j += 2) {
          const z = cz + right[2] * i + up[2] * j;
          const shift = (z + 300) * lens * flight;
          const w = Math.max(
            0.2,
            1 - (z / FOCAL_V) * (1 - flight) - shift,
          );
          const x =
            (cx +
              right[0] * i +
              up[0] * j +
              (vw < 768 ? 0 : vw / 4) * shift) /
            w;
          const y = (cy + right[1] * i + up[1] * j) / w;
          corners.push([x, y]);
          left = Math.min(left, x);
          end = Math.max(end, x);
          bottom = Math.min(bottom, y);
          top = Math.max(top, y);
        }
      }
      const pad =
        1 +
        card.size *
          Math.min(0.08, Math.abs(card.bend) * 0.05 + Math.abs(card.flutter));
      [corners[2], corners[3]] = [corners[3], corners[2]];
      return {
        corners,
        pad,
        left: left - pad,
        right: end + pad,
        bottom: bottom - pad,
        top: top + pad,
      };
    });

    const nextContacts = new Set<number>();
    const behind = cards.map((): number[] => []);
    const pending = new Int32Array(cards.length);
    for (let i = 0; i < cards.length; i++) {
      const a = bounds[i];
      const rank = this.previousLayers.get(cards[i].sheetId!);
      if (!cards[i].alpha) continue;
      for (let j = i + 1; j < cards.length; j++) {
        if (cards[i].onRing && cards[j].onRing) continue;
        const b = bounds[j];
        if (
          a.right < b.left ||
          b.right < a.left ||
          a.top < b.bottom ||
          b.top < a.bottom
        ) {
          continue;
        }
        const margin = a.pad + b.pad;
        if (
          !cards[j].alpha ||
          separated(a.corners, b.corners, margin) ||
          separated(b.corners, a.corners, margin)
        ) {
          continue;
        }
        const id = cards[i].sheetId!;
        const peer = cards[j].sheetId!;
        const key = Math.min(id, peer) * cards.length + Math.max(id, peer);
        nextContacts.add(key);
        const other = this.previousLayers.get(peer);
        if (!this.contacts.has(key) || other === undefined || rank === undefined) {
          continue;
        }
        const front = rank < other ? i : j;
        const back = front === i ? j : i;
        behind[front].push(back);
        pending[back]++;
      }
    }
    this.contacts = nextContacts;
    this.previousLayers.clear();
    const ordered: DrawCard[] = [];
    while (ordered.length < cards.length) {
      const i = pending.indexOf(0);
      if (i < 0) return cards.reverse();
      pending[i] = -1;
      for (const j of behind[i]) pending[j]--;
      const card = cards[i];
      this.previousLayers.set(card.sheetId!, ordered.length);
      ordered.push(card);
    }

    const last = cards.length - 1;
    if (
      p > 0.485 &&
      this.frozenCards &&
      nextContacts.has((last - 1) * cards.length + last)
    ) {
      const finalSheet = this.frozenCards.find(
        (c) => c.releaseIndex === last,
      )!;
      const penultimate = this.frozenCards.find(
        (c) => c.releaseIndex === last - 1,
      )!;
      const middle = (finalSheet.peelStart + penultimate.peelStart) / 2;
      const crossed = p >= middle - (RELEASE_ANGLE * PEEL_SWEEP) / (2 * Math.PI);
      const front = this.previousLayers.get(last)!;
      const neighbour = this.previousLayers.get(last - 1)!;
      if ((neighbour < front) === crossed) {
        const from = Math.min(front, neighbour);
        const to = Math.max(front, neighbour);
        const [card] = ordered.splice(from, 1);
        ordered.splice(to, 0, card);
        for (let i = from; i <= to; i++) {
          this.previousLayers.set(ordered[i].sheetId!, i);
        }
      }
    }
    return ordered.reverse();
  }

  private sampleFrozenCards(
    pScroll: number,
    cardSize: number,
    dt: number,
    frame: FrameSize,
  ): DrawCard[] {
    if (!this.frozenCards) return [];
    const { width: vw, height: vh } = frame;

    const evalLeftGlide = (p: number) => {
      const t = clamp((p - 0.38) / 0.34, 0, 1);
      return 1 - Math.pow(1 - t, 1.35);
    };

    const evalCylFrame = (p: number) => {
      const approach = smoothstep(0.255, 0.565, p);
      const tiltX = lerp(0.26, 0.31, approach);
      const narrow = vw < vh;
      const span = Math.min(vw, vh);
      const r = span * lerp(0.277, narrow ? 0.272 : 0.425, approach);
      const cx = narrow ? 0 : -span * 0.055 * approach;
      const cy = vh * lerp(-0.032, 0.014, approach);
      const frontScale = lerp(1.12, narrow ? 1.2 : 1.55, approach);
      const cz = FOCAL_V * (1 - 1 / frontScale) - r * Math.cos(tiltX);
      const sc =
        (span * lerp(0.3, narrow ? 0.265 : 0.36, approach)) / cardSize;
      return { r, cx, cy, cz, sc, rot: ringRotation(p), tiltX };
    };

    const isMobile = vw < 768;
    const gridGlide = evalLeftGlide(pScroll);

    const tidalEnv =
      smootherstep(0.3, 0.39, pScroll) *
      (1 - smootherstep(0.67, 0.8, pScroll));
    const gridRoll = lerp(0.085, GRID_ROLL, smootherstep(0.42, 0.71, pScroll));
    const gridPitch = lerp(
      -1.27,
      GRID_PITCH,
      smootherstep(0.44, isMobile ? 0.69 : 0.63, pScroll),
    );
    const qGrid = mulQuat(
      quatFromRotVec([gridPitch, -0.08, 0]),
      quatFromRotVec([0, 0, gridRoll]),
    );

    const panelWidth = isMobile ? vw : vw * 0.5;
    const gridScale = lerp(0.53, gridHeight(vw, vh) / cardSize, gridGlide);
    const gridStepY = cardSize * gridScale * GRID_GUTTER;
    const gridStepX = gridStepY * CARD_ASPECT;
    const gridCenterX =
      (panelWidth - vw) * gridGlide * 0.5 -
      gridStepX * 1.65 * (1 - smootherstep(0.36, 0.52, pScroll));
    const backRow = Math.min(...this.frozenCards.map((card) => card.gridRow));
    const firstRowY = rotateByQuat(qGrid, [0, -backRow * gridStepY, 0])[1];
    const gridCenterY = isMobile
      ? lerp(vh * 0.29 - firstRowY, 0, smootherstep(0.59, 0.72, pScroll))
      : lerp(vh * 0.34 - firstRowY, 0, smootherstep(0.48, 0.635, pScroll));
    const gridCenterZ = -300;

    const out: DrawCard[] = [];
    const stage = serviceStage(pScroll);
    const current = clamp(Math.floor(stage), 0, 6);
    const next = Math.min(current + 1, 6);
    const localTime = stage - current;
    const mix = current === next
      ? 0
      : smootherstep(TRANSITION_START[current], 1, localTime);
    const { fieldWidth, fieldHeight, centerX, centerY } = serviceField(vw, vh, window.innerWidth);
    const portrait = vw < vh * .86; // The following editor uses an aspect-ratio breakpoint.
    const unit = Math.min(fieldWidth * .94, fieldHeight * .8);
    // Scale grid pitch with sheet height so enlarged sheets cannot overlap.
    const serviceGridScale = Math.min(1.18, fieldWidth / (.85 * unit), fieldHeight * .84 / unit);
    const revealHeight = Math.min(fieldHeight * .94, fieldWidth / .75);
    const poseHeight = (kind: number, h: number) =>
      h * (kind === 5 ? revealHeight : kind === 2 ? serviceGridScale * unit : unit);
    const rowTravel = smoothstep(0.79, 1.11, pScroll);
    const movingRows = pScroll > 0.79 && pScroll < 1.29;
    const trailingEdges = new Map<number, number>();
    if (movingRows) {
      for (const c of this.frozenCards) {
        const edge = trailingEdges.get(c.gridRow);
        const direction = Math.sign(rowDistance(c.gridRow - backRow, vw));
        if (edge === undefined || (c.gridCol - edge) * direction < 0) {
          trailingEdges.set(c.gridRow, c.gridCol);
        }
      }
    }
    const retreat = smootherstep(1.055, 1.29, pScroll);
      // Let Fields reach its final drift as Reveals begins; let PPC & Ads hit inner crown right as Trails starts.
      const poseTime = current === 4
        ? smoothstep(0.0, 0.68, localTime)
        : current === 5
          ? clamp(localTime / 0.80, 0, 1)
          : clamp(localTime / (current === 6 ? 0.94 : current === 2 ? 0.75 : 0.84), 0, 1);
    const gridsRollWeight = smootherstep(1.76, 1.94, stage) *
      (1 - smootherstep(3 + TRANSITION_START[3], 4, stage));
    const rollWeight = smootherstep(2 + TRANSITION_START[2], 3, stage) *
      (1 - smootherstep(3 + TRANSITION_START[3], 4, stage));
    const aspect = lerp(
      CARD_ASPECT,
      lerp(lerp(0.74, 0.72, gridsRollWeight), 0.64, rollWeight),
      smootherstep(1.32, 1.5, pScroll) * (1 - smootherstep(3.39, 3.52, pScroll)),
    );

    for (const c of this.frozenCards) {
      const uGather = smoothstep(
        c.gatherStart,
        c.gatherStart + c.gatherDur,
        pScroll,
      );
      const flight = clamp((pScroll - c.peelStart) / c.peelDur, 0, 1);
      const uPeel = smoothstep(0, 1, flight);
      c.lastGather = uGather;

      const carry = 0.014 * (1 - Math.exp((-flight * c.peelDur) / 0.014));
      const cylP = Math.min(pScroll, c.peelStart) + carry;
      const cf = evalCylFrame(cylP);
      const sinTilt = Math.sin(cf.tiltX);
      const cosTilt = Math.cos(cf.tiltX);
      const qTilt = quatFromRotVec([cf.tiltX, 0, 0]);

      const theta = c.slotAngle;
      const vane = 0.14 * smootherstep(0.32, 0.49, cylP);
      const qCyl = mulQuat(
        qTilt,
        quatFromRotVec([0, theta - Math.PI / 2 + vane, 0]),
      );
      const gatherArc = Math.sin(uGather * Math.PI);
      const align = smoothstep(0, 0.82, uGather);
      const [x, y, z] = c.baseWorld;
      const startAngle = Math.atan2(x, -y);

      // Direct-to-ring gather matching premotio.com:
      // Inner cards settle directly onto the compact center ring (cf.r) without
      // ever expanding outward into a wider circle, while outer cards glide inward.
      const drift = 0.045 * Math.sin(theta * 3) * gatherArc;
      const angle =
        theta + cf.rot + wrapPi(startAngle - theta) * (1 - align) + drift;
      const depth = lerp(z, cf.cz + cf.r * Math.cos(angle) * cosTilt, align);
      const approachRadius =
        (Math.hypot(x, y) * (FOCAL_V - depth)) / Math.max(10, FOCAL_V - z);
      const spin = quatFromRotVec([0, cf.rot * cosTilt, cf.rot * sinTilt]);
      const cardRadius = lerp(approachRadius, cf.r, uGather);
      const height =
        cf.cy * uGather -
        lerp(approachRadius, cf.r * sinTilt, uGather) * Math.cos(angle);
      const rise = height - cf.cy + cardRadius * sinTilt * Math.cos(angle);
      const cylZ =
        cf.cz +
        cardRadius * Math.cos(angle) * cosTilt +
        (rise * sinTilt) / cosTilt;
      const posGather: Vec3 = [
        cf.cx + cardRadius * Math.sin(angle),
        height,
        lerp(depth, cylZ, align),
      ];
      const spoke = mulQuat(spin, slerpQuat(c.baseQuat, qCyl, align));

      const front = smootherstep(
        0.76,
        1,
        (c.releaseIndex + 1) / this.frozenCards.length,
      );
      const reveal = smootherstep(0.485, 0.55, cylP) * front;
      const near = reveal * smoothstep(0, 1, Math.sin(angle));
      posGather[2] += near * (isMobile ? 20 : 90);
      posGather[1] -= near * vh * (isMobile ? 0.014 : 0.032);
      const qGather = slerpQuat(
        spoke,
        quatFromEulerXYZ(0.12, -0.48 + 0.82 * near, -0.13),
        reveal,
      );

      const tidalPhase = c.gridCol * 1.12 + c.gridRow * 0.72 - pScroll * 34;
      const tidalWave = Math.sin(tidalPhase) * tidalEnv;
      const tidalSlope = Math.cos(tidalPhase) * tidalEnv;
      const amplitude = 0.105 * gridStepY;
      const localGrid: Vec3 = [
        (c.gridCol + rowTravel * rowDistance(c.gridRow - backRow, vw)) *
          gridStepX,
        -c.gridRow * gridStepY,
        tidalWave * amplitude,
      ];
      const rotGrid = rotateByQuat(qGrid, localGrid);
      const gridPos: Vec3 = [
        gridCenterX + rotGrid[0],
        gridCenterY + rotGrid[1],
        gridCenterZ + rotGrid[2],
      ];
      const qGridWave = mulQuat(
        qGrid,
        quatFromRotVec([
          (-tidalSlope * amplitude * 0.72) / gridStepY,
          (-tidalSlope * amplitude * 1.12) / gridStepX,
          0,
        ]),
      );

      const peelArc = Math.sin(uPeel * Math.PI);
      const peelWave = Math.sin(uPeel * Math.PI * 2);
      const ctrlX = lerp(posGather[0], gridPos[0], 0.38);
      const lift = 1 - smootherstep(0.44, 0.595, c.peelStart);
      const ctrlY = lerp(
        lerp(posGather[1], gridPos[1], 0.5) + 0.045 * vh,
        Math.min(
          vh * 0.36,
          Math.max(posGather[1], gridPos[1], vh * 0.22) +
            vh * 0.085 +
            cardSize * (0.19 * peelWave + 0.12 * tidalWave),
        ),
        lift,
      );
      const ctrlZ = lerp(posGather[2], gridPos[2], 0.5) - cardSize * 0.55;

      const invP = 1 - uPeel;
      const basePos: Vec3 = [
        invP * invP * posGather[0] +
          2 * invP * uPeel * ctrlX +
          uPeel * uPeel * gridPos[0],
        invP * invP * posGather[1] +
          2 * invP * uPeel * ctrlY +
          uPeel * uPeel * gridPos[1],
        invP * invP * posGather[2] +
          2 * invP * uPeel * ctrlZ +
          uPeel * uPeel * gridPos[2],
      ];

      const qCanopy = mulQuat(
        quatFromRotVec([-1.12 + 0.18 * peelWave, -0.08 + 0.16 * tidalWave, 0]),
        quatFromRotVec([0, 0, gridRoll]),
      );
      const canopyPose =
        uPeel <= 1e-4
          ? qGather
          : uPeel < 0.44
            ? slerpQuat(qGather, qCanopy, smootherstep(0, 0.44, uPeel))
            : slerpQuat(qCanopy, qGridWave, smootherstep(0.44, 1.0, uPeel));

      const qBase = slerpQuat(
        canopyPose,
        slerpQuat(qGather, qGridWave, uPeel),
        smoothstep(0.48, 0.54, c.peelStart),
      );

      const camZ = lerp(Math.max(10, FOCAL_V - basePos[2]), FOCAL_V, uPeel);
      const mCur = FOCAL_V / camZ;
      const offsetMask = 1 - smootherstep(0.08, 0.72, uGather);
      const worldAt: Vec3 = [
        basePos[0] + (c.offset.x.x * offsetMask) / mCur,
        basePos[1] - (c.offset.y.x * offsetMask) / mCur,
        basePos[2],
      ];

      c.lastBaseScreen = [
        vw / 2 + basePos[0] * mCur,
        vh / 2 - basePos[1] * mCur,
      ];
      c.lastOffsetMask = offsetMask;
      c.lastScreen = [
        vw / 2 + worldAt[0] * mCur,
        vh / 2 - worldAt[1] * mCur,
      ];

      const q = mulQuat(
        quatFromRotVec([
          c.turn.x.x * offsetMask,
          c.turn.y.x * offsetMask,
          c.turn.z.x * offsetMask,
        ]),
        qBase,
      );

      const cylBend = 0.045 * Math.sin(theta + cf.rot * 0.5);
      const swoopBow = gatherArc * 0.1 * (Math.sin(theta) >= 0 ? 1 : -1);
      const peelBow = peelArc * 0.67 + peelWave * 0.37;
      const waveBend = uPeel * (0.08 * tidalEnv + 0.43 * tidalWave);
      const prePeelBend = lerp(c.baseBend, cylBend, uGather) + swoopBow;
      const bend =
        lerp(prePeelBend, 0.04, uPeel) +
        peelBow +
        waveBend +
        c.thrown * lerp(1.15, 0.22, uGather);
      const prePeelFlutter =
        lerp(c.baseFlutter, 0.01, uGather) + gatherArc * 0.022;
      const flutter =
        lerp(prePeelFlutter, 0.0, uPeel) +
        peelArc * 0.052 +
        0.026 * uPeel * tidalEnv +
        c.thrown * lerp(0.055, 0.015, uGather);
      const [clampedBend, clampedFlutter] = clampCurvature(
        bend,
        flutter,
        CARD_ASPECT,
        1,
      );
      const targetAxis = lerp(
        lerp(c.curl, Math.PI / 2, uGather * 0.7),
        Math.PI / 2,
        uPeel,
      );
      const targetPhase = c.wavePhase;

      if (!c.smooth || dt <= 0) {
        c.smooth = {
          bend: clampedBend,
          flutter: clampedFlutter,
          axis: targetAxis,
          phase: targetPhase,
        };
      } else {
        const alphaP = 1 - Math.exp(-Math.min(dt, 0.1) / PAPER_FOLLOW_TAU);
        c.smooth = {
          bend: c.smooth.bend + (clampedBend - c.smooth.bend) * alphaP,
          flutter:
            c.smooth.flutter + (clampedFlutter - c.smooth.flutter) * alphaP,
          axis:
            c.smooth.axis + wrapHalfPi(targetAxis - c.smooth.axis) * alphaP,
          phase: targetPhase,
        };
      }

      const size =
        cardSize *
        lerp(
          lerp(1.0, cf.sc * (1 + (isMobile ? 0.08 : 0.15) * near), align),
          gridScale,
          smootherstep(0.05, 0.95, uPeel),
        ) *
        (1 - 0.12 * peelArc);
      let corner = lerp(0.038, 0.046, uPeel);
      let cardRollWeight = 0;
      let alpha = c.isFill && uGather === 0 ? 0 : 1;

      const keepTube = c.tubeActive && uGather < 0.99;
      const tubeToward = lerp(c.toward, 1.0, smoothstep(0.0, 0.35, uGather));

      const index = c.releaseIndex;
      const slot = c.previewSlot;
      // Trails spot 0..11 (5=PPC & Ads at bend, 6..11 appear right-to-left across top, 11=SEO frontmost).
      const trailSlot = (c.picture - 1 + 12) % 12;
      const deckIndex = 11 - trailSlot;
      const delay = (7 - Math.min(7, deckIndex)) * 0.022;
      const stack = smoothstep(3.24 + delay, 3.37 + delay, pScroll);
      const lead = slot < 12;
      const start = FEED_START + slot * FEED_INTERVAL;
      const enter = lead
        ? smootherstep(start, start + FEED_DURATION, pScroll)
        : smootherstep(1.32, CATEGORY_START, pScroll);
      // Pointed 90-degree poster corners across all 7 services once cards enter the showcase.
      corner *= 1 - enter;
      const sink = lead
        ? smootherstep(1.15, 1.37, pScroll) * (1 - enter)
        : retreat;
      const sheetScale = 1 - (lead ? 0.12 : 0.68) * sink;
      const visible = (kind: number) => {
        if (kind === 1) return slot < 20;
        if (kind === 2) return (slot < 12 && slot !== 10) || slot === 16;
        if (kind === 4) return slot < 26;
        return slot < 12;
      };
      if (sink > 0) {
        worldAt[0] =
          lerp(gridCenterX, worldAt[0], sheetScale) - vw * 0.045 * sink;
        worldAt[1] =
          worldAt[1] * sheetScale - vh * (lead ? 0.01 : 0.39) * sink;
        worldAt[2] =
          lerp(gridCenterZ, worldAt[2], sheetScale) - 390 * sink;
      }
      let previewSize = size * sheetScale;
      let orientation = q;
      if (!lead && stage < 0) {
        alpha *= 1 - smootherstep(1.135, 1.29, pScroll);
        if (alpha < 0.004) continue;
      } else if (enter > 0) {
        if (!visible(current) && !visible(next) && enter === 1) continue;
        const remaining = Math.max(0, start + FEED_DURATION - pScroll);
        const feed =
          lead && current === 0
            ? remaining - FEED_INTERVAL * Math.tanh(remaining / FEED_INTERVAL)
            : 0;
        const GRIDS_SLOT_BY_PICTURE = [0, 7, 5, 2, 6, 4, 1, 3, 8, 9, 10, 11];
        const REVEALS_SLOT_BY_PICTURE = [4, 5, 6, 7, 0, 1, 3, 8, 9, 2, 10, 11];
        const poseSlotFor = (kind: number) => {
          if (kind === 2 && slot === 16) return 5; // Top inner-ring AI Agents grows straight into hero center
          if (!lead || kind === 0 || kind === 1) return slot;
          if (kind === 2) return GRIDS_SLOT_BY_PICTURE[c.picture % 12];
          if (kind === 3) return (c.picture - 3 + 4 + 12) % 12;
          if (kind === 4) return (c.picture - 4 + 12) % 12;
          if (kind === 5) return REVEALS_SLOT_BY_PICTURE[c.picture % 12];
          return trailSlot;
        };
        // Retire the two rings before reusing their slots for the grid.
        const breakout = current === 1;
        const ringRetire = breakout ? smootherstep(0.54, 0.76, localTime) : 0;
        const gridArrive = breakout ? smootherstep(0.76, 1.0, localTime) : 0;
        const inRingPhase = breakout && slot !== 16 && localTime < 0.76;
        const inGridSlideIn = breakout && slot !== 16 && localTime >= 0.76 && visible(next);
        const gridsSlot = poseSlotFor(2);
        const gridsCol = (gridsSlot % 4) - 1;
        const gridsRow = Math.floor(gridsSlot / 4);
        const gridsExitSide = current === 2 && next === 3 && gridsSlot !== 2 && gridsSlot !== 6;
        const cardMix = breakout
          ? slot === 16
            ? smootherstep(0.60, 0.98, localTime)
            : inRingPhase
              ? 0
              : 1
          : mix;
        if (breakout && slot !== 16) {
          if (inRingPhase) {
            alpha *= 1 - smootherstep(0.54, 0.75, localTime);
          } else {
            alpha *= visible(next) ? smootherstep(0.76, 0.99, localTime) : 0;
          }
        }
        const rollSlot = lead ? poseSlotFor(3) : -1;
        const isRollWebDev = rollSlot === 4;
        const isRollEcom = rollSlot === 5;
        const rollsToFields = current === 3 && next === 4 && mix > 0;
        // Fade the top sliver before reusing its slot in the field.
        const leavingRim = rollsToFields && isRollWebDev && mix < 0.18;
        const fieldsBehindHero = rollsToFields && !isRollEcom && !leavingRim;
        const onDrum = (isRollWebDev && !fieldsBehindHero) || (isRollEcom && (current === 2 || current === 3));
        cardRollWeight = onDrum ? rollWeight : 0;
        if (cardRollWeight > 0.05) corner = -1;

        if (gridsExitSide && mix > 0) {
          alpha *= 1 - smootherstep(0.42, 0.88, mix);
        }
        const a = presetPose(
          current,
          poseSlotFor(current),
          current < 2
            ? stage - current + feed / CATEGORY_STEP
            : poseTime,
        );
        const b = presetPose(next, poseSlotFor(next), next === 1 ? stage - next : 0);
        const gridPose = current === 2 ? a : next === 2 ? b : null;
        if (gridPose) {
          gridPose.at[0] *= serviceGridScale;
          gridPose.at[1] *= serviceGridScale;
        }
        if (leavingRim) {
          alpha *= 1 - smootherstep(0, 0.18, mix);
          b.at = a.at;
          b.h = a.h;
          b.q = a.q;
        }
        // During Rolls -> Fields, keep E-Commerce un-curving smoothly in place while the other
        // 11 core Fields cards peek cleanly from behind its edges with full opacity.
        const isFieldsHero = lead && poseSlotFor(4) === 0;
        if (fieldsBehindHero) {
          const isOuter = slot >= 12;
          alpha *= isOuter
            ? smootherstep(0.45, 0.94, mix)
            : smootherstep(0.18, 0.62, mix);
          a.at = [b.at[0] * 0.35, b.at[1] * 0.35, b.at[2] - 0.5];
          a.q = b.q;
          a.h = b.h * 0.72;
        }
        // Keep core Fields cards (slot < 12) full-opacity and crisp; apply gentle atmospheric fade
        // only to distant outer peripheral cards (slot >= 12).
        if (slot >= 12 && (current === 4 || fieldsBehindHero)) {
          const fieldZ = current === 4 ? a.at[2] : b.at[2];
          const depthNorm = clamp((fieldZ + 1.0) / 0.4, 0, 1);
          const veil = lerp(0.42, 0.85, depthNorm);
          alpha *= current === 4 ? lerp(veil, 1.0, mix) : veil;
        }
        // During Fields -> Reveals, seq 0 (E-Commerce) and seq 1 (Social Media) grow straight from
        // their Fields positions into (0, 0) outer/inner Reveal frames; all others shrink and fade behind.
        const revealsSlot = poseSlotFor(5);
        const isActiveReveal =
          current === 4 &&
          next === 5 &&
          lead &&
          (revealsSlot === 0 || revealsSlot === 1);
        const retiringField = current === 4 && next === 5 && !isActiveReveal;
        if (retiringField) {
          a.at[2] = lerp(a.at[2], Math.min(a.at[2], -0.5), smootherstep(0.0, 0.3, mix));
          b.at = [a.at[0] * 1.12, a.at[1] * 1.08, -0.68];
          b.h = a.h * 0.82;
          alpha *= 1 - smootherstep(0.15, 0.85, mix);
        }
        // During Reveals -> Trails, fade out older Reveal frames that belong to the upper (not-yet-appeared) arc.
        if (current === 5 && next === 6 && trailSlot >= 6) {
          alpha *= 1 - smootherstep(0.0, 0.55, mix);
        }
        // Bottom-arc trail cards (0..4) fan out smoothly from behind during Reveals -> Trails.
        if (current === 5 && next === 6 && !a.h && trailSlot < 5) {
          a.at = [b.at[0] * 0.4, b.at[1] * 0.4, -0.5];
          alpha *= smootherstep(0.10, 0.78, mix);
        } else if (!a.h) {
          // A sheet entering from zero area starts at its destination. Otherwise
          // invisible grid and roller slots sweep across the foreground.
          a.at = b.at;
        }
        if (!b.h && next !== 5) b.at = a.at;

        const fan = deckIndex - 3.5;
        const stackH = deckIndex < 8 ? unit * 0.94 : 0;
        const tuckedReveal =
          current === 0 && next === 1 && !visible(current) && visible(next);
        const startH = tuckedReveal
          ? a.h * smoothstep(0.0, 0.16, cardMix)
          : visible(current)
            ? a.h
            : 0;
        const breakoutScale =
          breakout && slot !== 16
            ? inRingPhase
              ? lerp(1, 0.78, ringRetire)
              : 1
            : 1;
        const endH = retiringField
          ? poseHeight(current, b.h)
          : visible(next)
            ? poseHeight(next, b.h)
            : 0;
        const height = lerp(
          lerp(poseHeight(current, startH), endH, cardMix) * breakoutScale,
          stackH,
          stack,
        );
        previewSize = lerp(previewSize, height, enter);
        if (previewSize < 1) continue;
        const arc = Math.sin(enter * Math.PI);
        const px = lerp(centerX, 0, stack);
        const py = lerp(centerY, 0, stack);
        // Slide-in offset from all 4 outer edges during breakout arrival, and slide-out on Rolls handoff
        const slideInX = inGridSlideIn
          ? (gridsCol < 0 ? -0.22 : gridsCol > 0 ? 0.22 : 0) * (1 - gridArrive)
          : 0;
        const slideInY = inGridSlideIn
          ? (gridsCol === 0 ? (gridsRow === 0 ? 0.22 : gridsRow === 2 ? -0.22 : 0) : (1 - gridsRow) * 0.10) *
            (1 - gridArrive)
          : 0;
        const slideOutX = gridsExitSide
          ? (gridsCol <= 0 ? -0.58 : gridsCol >= 2 ? 0.58 : 0) * smootherstep(0.0, 0.85, mix)
          : 0;
        const slideOutY = gridsExitSide
          ? (gridsCol === 1 ? -0.58 : (gridsRow === 0 ? 0.22 : gridsRow === 2 ? -0.22 : 0)) *
            smootherstep(0.0, 0.85, mix)
          : 0;
        const fanOffsetX = -fan * 0.036 * unit;
        const fanOffsetY = -Math.abs(fan) * 0.012 * unit;
        worldAt[0] = lerp(
          worldAt[0],
          px +
            lerp(
              unit * (lerp(a.at[0], b.at[0], cardMix) + slideInX + slideOutX),
              fanOffsetX,
              stack,
            ),
          enter,
        );
        worldAt[1] =
          lerp(
            worldAt[1],
            py +
              lerp(
                unit * (lerp(a.at[1], b.at[1], cardMix) + slideInY + slideOutY),
                fanOffsetY,
                stack,
              ),
            enter,
          ) +
          arc * vh * (lead ? 0.16 : 0.18 + 0.19 * Math.sin(slot));
        // Take the lower sheet around the rim instead of through the front face.
        if (current === 2 && isRollEcom) {
          worldAt[1] -= unit * 0.28 * Math.sin(Math.PI * mix);
        }
        worldAt[2] = lerp(
          worldAt[2],
          lerp(
            lerp(
              (current === 0 || (current === 3 && !fieldsBehindHero) ? unit : 320) * a.at[2] - (tuckedReveal ? 56 * (1 - cardMix) : 0),
              (next === 3 ? unit : 320) * b.at[2],
              cardMix,
            ) +
              (breakout && slot === 16
                ? 175 * Math.sin(cardMix * Math.PI)
                : inRingPhase
                  ? -115 * ringRetire
                  : 0),
            -deckIndex * 11.2,
            stack,
          ),
          enter,
        );
        const stackRotZ = fan * 0.052;
        orientation = slerpQuat(
          q,
          slerpQuat(
            slerpQuat(a.q, b.q, cardMix),
            quatFromRotVec([0, 0, stackRotZ]),
            stack,
          ),
          enter,
        );
      }

      const carouselWeight =
        current === 0 && (lead || (next === 1 && visible(next)))
          ? enter * enter * (1 - mix)
          : 0;
      const baseBendVal = lerp(c.smooth.bend, clampedBend, align);
      const baseAxisVal =
        c.smooth.axis + wrapHalfPi(targetAxis - c.smooth.axis) * align;
      const finalBend =
        lerp(baseBendVal * (1 - enter), -0.52, carouselWeight) * (1 - cardRollWeight) - cardRollWeight * aspect * ROLL_ARC;
      const finalAxis = lerp(
        lerp(baseAxisVal, 0, carouselWeight),
        Math.PI / 2,
        cardRollWeight,
      );
      const finalFlutter =
        lerp(c.smooth.flutter, clampedFlutter, align) * (1 - enter);

      const trailT = current === 6 ? poseTime : 0;
      const trailHead = lerp(5.0, 11.4, smoothstep(0.02, 0.96, trailT));
      const topAppear = trailSlot <= 5 ? 1 : smoothstep(trailSlot - 0.55, trailSlot + 0.15, trailHead);
      const bottomTail = 1 - smoothstep(3.8, 7.6, trailHead - trailSlot);
      const inTrailMask = smootherstep(5.85, 6.02, stage);
      const trailAlpha = lerp(1, topAppear * bottomTail, inTrailMask);
      const finalTrailAlpha =
        deckIndex < 8 ? lerp(trailAlpha, 1, stack) : trailAlpha * (1 - stack);
      out.push({
        picture: c.picture,
        sheetId: index,
        onRing: uGather === 1 && flight === 0 && reveal === 0,
        worldAt,
        q: orientation,
        bend: finalBend,
        axis: finalAxis,
        flutter: finalFlutter,
        phase: c.smooth.phase,
        size: previewSize,
        aspect,
        corner,
        alpha: alpha * finalTrailAlpha,
        depth: worldAt[2] - 2 * FOCAL_V * smootherstep(0.08, 0.94, flight),
        flightDepth: uPeel,
        carouselLens:
          lead && current === 0
            ? (0.92 * enter ** 3 * (1 - mix)) / unit
            : -0.39 * cardRollWeight,
        tube: [tubeToward, c.s, c.roll, keepTube ? size : 0],
        way: [
          Math.cos(c.angle),
          -Math.sin(c.angle),
          c.offset.x.x / RING_SCALE,
          -c.offset.y.x / RING_SCALE,
        ],
      });

      if (stage > 3 + TRANSITION_START[3] && stage < 5.05 && slot < 12) {
        const source = out[out.length - 1];
        const field =
          current === 3
            ? smootherstep(0.42, 1, mix)
            : current === 4
              ? 1 - smootherstep(0.68, 1.0, localTime)
              : 1 - smootherstep(0.0, 0.05, localTime);
        // Each lead supplies 3 distant copies placed strictly in the outer perimeter ring
        // so the central Fields hero cluster stays razor-clean and uncluttered.
        for (let layer = 0; layer < 3 && field > 0.01; layer++) {
          const id = layer * 12 + slot;
          const phase = id * 2.399963 + 0.25;
          const drift = (stage - 3.66) * (0.04 + layer * 0.018);
          const ringR = 0.38 + ((id * 43) % 100) / 100 * 0.16;
          const ang = phase + drift * (layer % 2 === 0 ? 1 : -1);
          const pxOff = Math.cos(ang) * ringR * fieldWidth;
          const pyOff = Math.sin(ang) * ringR * fieldHeight * 0.92;
          const edge = smoothstep(0, 0.05, 0.5 - Math.abs(pxOff / Math.max(1, fieldWidth)));
          const depth = 0.5 + 0.5 * Math.sin(phase * 3.7);
          out.push({
            ...source,
            sheetId: 1000 + id,
            picture: (source.picture + layer * 5 + 3) % 12,
            q: [0, 0, 0, 1],
            bend: 0,
            axis: 0,
            flutter: 0,
            corner: 0,
            carouselLens: 0,
            worldAt: [
              centerX + pxOff,
              centerY + pyOff,
              -560 - layer * 40,
            ],
            size: unit * (0.028 + 0.036 * depth),
            depth: -560 - layer * 40 - 2 * FOCAL_V,
            alpha: (0.28 + 0.34 * depth) * field * edge,
          });
        }
      }

      if (movingRows && trailingEdges.get(c.gridRow) === c.gridCol) {
        const source = out[out.length - 1];
        const scale = 1 - 0.68 * retreat;
        const direction = Math.sign(rowDistance(c.gridRow - backRow, vw));
        for (let k = 1; k <= 3; k++) {
          const d = rotateByQuat(qGrid, [
            localGrid[0] - direction * k * gridStepX,
            localGrid[1],
            0,
          ]);
          out.push({
            ...source,
            carouselLens: 0,
            picture: (c.picture + k * 3) % KINDS.length,
            worldAt: [
              gridCenterX + d[0] * scale - vw * 0.045 * retreat,
              d[1] * scale - vh * 0.39 * retreat,
              gridCenterZ + d[2] * scale - 390 * retreat,
            ],
            q: qGrid,
            size: size * scale,
            depth: gridCenterZ + d[2] * scale - 390 * retreat - 2 * FOCAL_V,
            alpha:
              smootherstep(0.79, 0.84, pScroll) *
              (1 - smootherstep(1.135, 1.29, pScroll)),
          });
        }
      }
    }

    return this.orderSheets(out, pScroll, frame);
  }

  public buildDrawCards(
    p: number,
    size: number,
    dt: number,
    frame: FrameSize,
  ): DrawCard[] {
    const start = this.lastPoseProgress ?? p;
    this.lastPoseProgress = p;
    const distance = Math.abs(p - start);
    const steps = Math.min(8, Math.max(1, Math.ceil(distance / 0.003)));
    if (distance > 0.075 || Math.min(start, p) >= 0.76) {
      if (distance > 0.075) this.contacts.clear();
      return this.sampleFrozenCards(p, size, dt, frame);
    }
    if (steps === 1) return this.sampleFrozenCards(p, size, dt, frame);
    const renderedContacts = this.contacts;
    const renderedLayers = new Map(this.previousLayers);
    for (let i = 1; i < steps; i++) {
      this.sampleFrozenCards(lerp(start, p, i / steps), size, dt / steps, frame);
    }
    const result = this.sampleFrozenCards(p, size, dt / steps, frame);
    if (p >= 0.79) return result;
    const ranks = new Map(this.previousLayers);
    this.previousLayers.clear();
    renderedLayers.forEach((rank, id) => this.previousLayers.set(id, rank));
    this.contacts = renderedContacts;
    return this.orderSheets(result, p, frame, ranks);
  }
}
