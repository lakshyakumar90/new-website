import {
  CARD_ASPECT,
  CATEGORY_START,
  CATEGORY_STEP,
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
const TRANSITION_START = [0.65, 0.59, 0.78, 0.66, 0.68, 0.72] as const;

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
    const portrait = vw < vh * 0.86;
    const unit = portrait
      ? Math.min(vw * 0.82, vh * 0.37)
      : Math.min(vw * 0.40, vh * lerp(0.94, 0.80, current === 0 ? mix : 1));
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
    // Let the field settle at both ends before handing off to the zoom stack.
    const poseTime = current === 4
      ? smoothstep(0.16, 0.62, localTime)
      : clamp(localTime / (current === 6 ? 0.96 : 0.84), 0, 1);
    const gridsRollWeight = smootherstep(1.76, 1.94, stage) *
      (1 - smootherstep(3 + TRANSITION_START[3], 4, stage));
    const rollWeight = smootherstep(2 + TRANSITION_START[2], 3, stage) *
      (1 - smootherstep(3 + TRANSITION_START[3], 4, stage));
    const aspect = lerp(lerp(CARD_ASPECT, 0.76, gridsRollWeight), 0.70, rollWeight);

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
      // Fold from back to front so the last trail remains visible over the fan.
      const trailIndex = (c.picture - 6 + 12) % 12;
      const delay = (7 - Math.min(7, trailIndex)) * 0.023;
      const stack = smoothstep(2.855 + delay, 2.959 + delay, pScroll);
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
        const GRIDS_SLOT_BY_PICTURE = [0, 6, 5, 2, 7, 4, 1, 3, 8, 9, 10, 11];
        const poseSlotFor = (kind: number) => {
          if (kind === 2 && slot === 16) return 5; // Top inner-ring AI Agents grows straight into hero center
          if (!lead || kind === 0 || kind === 1) return slot;
          if (kind === 2) return GRIDS_SLOT_BY_PICTURE[c.picture % 12];
          if (kind === 3) return (c.picture - 3 + 4 + 12) % 12;
          if (kind === 4) return (c.picture - 4 + 12) % 12;
          if (kind === 5) return (c.picture - 5 + 2 + 12) % 12;
          return trailIndex;
        };
        // Slow, gradual Rings -> Grids breakout:
        // 1) AI Agents (slot 16) rises smoothly and slowly in front (0.30..0.94).
        // 2) Remaining ring cards stay intact in the circular ring while gently shrinking and
        //    fading into the background screen (0.38..0.73).
        // 3) Surrounding grid cards glide smoothly in from all 4 edges (left, right, top, bottom)
        //    over 0.74..1.00 to frame AI Agents cleanly.
        const breakout = current === 1;
        const ringRetire = breakout ? smootherstep(0.34, 0.67, localTime) : 0;
        const gridArrive = breakout ? smootherstep(0.68, 1.0, localTime) : 0;
        const inRingPhase = breakout && slot !== 16 && localTime < 0.68;
        const inGridSlideIn = breakout && slot !== 16 && localTime >= 0.68 && visible(next);
        const gridsSlot = poseSlotFor(2);
        const gridsCol = (gridsSlot % 4) - 1;
        const gridsRow = Math.floor(gridsSlot / 4);
        const gridsExitSide = current === 2 && next === 3 && gridsSlot !== 2;
        const cardMix = breakout
          ? slot === 16
            ? smootherstep(0.30, 0.94, localTime)
            : inRingPhase
              ? 0
              : 1
          : mix;
        if (breakout && slot !== 16) {
          if (inRingPhase) {
            alpha *= 1 - smootherstep(0.42, 0.67, localTime);
          } else {
            alpha *= visible(next) ? smootherstep(0.68, 0.78, localTime) : 0;
          }
        }
        const rollSlot = lead ? poseSlotFor(3) : -1;
        const isRollWebDev = rollSlot === 4;
        const isRollEcom = rollSlot === 5;
        const isRollBack = rollSlot === 6 || rollSlot === 7;
        const rollsToFields = current === 3 && next === 4 && mix > 0;
        const fieldsBehindHero = rollsToFields && !isRollEcom;
        // During Grids -> Rolls, only Web Dev sits in front; E-Commerce & back drum cards mount at stage >= 3.
        // During Rolls -> Fields, only E-Commerce smoothly unbends in front while all other cards
        // emerge cleanly behind it without clipping through the hero card.
        const isActiveRollCard =
          rollWeight > 0.01 &&
          ((isRollWebDev && !rollsToFields) ||
            (isRollEcom && current >= 3) ||
            (isRollBack && current === 3 && !rollsToFields));
        cardRollWeight = isActiveRollCard ? rollWeight : 0;
        if (isActiveRollCard && rollWeight > 0.05) {
          corner = -1;
        }
        if (current === 3 && !rollsToFields && isRollBack) {
          alpha *= smoothstep(0.0, 0.14, localTime);
        }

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
        // Keep E-Commerce & back drum cards exiting cleanly during Grids -> Rolls instead of sweeping across Web Dev
        if (current === 2 && next === 3 && (isRollEcom || isRollBack)) {
          b.at = a.at;
          b.q = a.q;
          b.h = a.h;
        }
        // During Rolls -> Fields, tuck emerging Fields cards strictly behind E-Commerce so they fan
        // outward from behind its edges. Close inner cluster appears while hero finishes unzooming;
        // distant outer cards wait until hero is small and stay softly atmospheric.
        const isFieldsHero = lead && poseSlotFor(4) === 0;
        if (fieldsBehindHero) {
          const isCloseInner = b.at[2] > -0.18;
          alpha *= isCloseInner
            ? smootherstep(0.24, 0.64, mix)
            : smootherstep(0.55, 0.96, mix);
          a.at = [b.at[0] * 0.58, b.at[1] * 0.58, Math.min(b.at[2], 0.24) - 0.65];
          a.q = b.q;
          a.h = b.h * 0.68;
        }
        // Atmospheric depth veil in Fields: farthest background cards stay softly pale and never
        // overpower the crisp inner cluster around E-Commerce.
        if (!isFieldsHero && (current === 4 || fieldsBehindHero)) {
          const fieldZ = current === 4 ? a.at[2] : b.at[2];
          const depthNorm = clamp((fieldZ + 1.25) / 1.69, 0, 1);
          const veil = lerp(0.18, 1.0, smoothstep(0.15, 0.72, depthNorm));
          alpha *= current === 4 ? lerp(veil, 1.0, mix) : veil;
        }
        // During Fields -> Reveals, push retiring Fields cards cleanly behind the rising Reveals poster
        // and fade them out smoothly so no small field card sits on top of the growing front card.
        if (current === 4 && next === 5 && (!visible(5) || b.h === 0)) {
          b.at = [a.at[0] * 0.45, a.at[1] * 0.45, -0.75];
          alpha *= 1 - smootherstep(0.12, 0.68, mix);
        }
        // A sheet entering from zero area starts at its destination. Otherwise
        // invisible grid and roller slots sweep across the foreground.
        if (!a.h && current !== 5) a.at = b.at;
        if (!b.h && next !== 5) b.at = a.at;

        const editor = smootherstep(3.23, TRACK_END, pScroll);
        const fan = trailIndex - 3.5;
        const stackH =
          trailIndex < 8
            ? lerp(
                unit * 0.94,
                portrait
                  ? Math.min(vw * 0.28, vh * 0.19)
                  : Math.min(vw * 0.155, vh * 0.255),
                editor,
              )
            : 0;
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
        const height = lerp(
          unit * lerp(startH, visible(next) ? b.h : 0, cardMix) * breakoutScale,
          stackH,
          stack,
        );
        previewSize = lerp(previewSize, height, enter);
        if (previewSize < 1) continue;
        const arc = Math.sin(enter * Math.PI);
        const editorTargetX = portrait ? 0 : -vw * 0.242;
        const editorTargetY = portrait ? vh * 0.185 : vh * 0.015;
        const px = lerp(portrait ? 0 : vw * 0.2875, editorTargetX * editor, stack);
        const py = lerp(portrait ? -vh * 0.235 : 0, editorTargetY * editor, stack);
        const fanScale = lerp(1, 0.56, editor);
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
        worldAt[0] = lerp(
          worldAt[0],
          px +
            unit *
              lerp(
                lerp(a.at[0], b.at[0], cardMix) + slideInX + slideOutX,
                -fan * 0.038 * fanScale,
                stack,
              ),
          enter,
        );
        worldAt[1] =
          lerp(
            worldAt[1],
            py +
              unit *
                lerp(
                  lerp(a.at[1], b.at[1], cardMix) + slideInY + slideOutY,
                  -Math.abs(fan) * 0.014 * fanScale,
                  stack,
                ),
            enter,
          ) +
          arc * vh * (lead ? 0.16 : 0.18 + 0.19 * Math.sin(slot));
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
            -trailIndex * 11.2,
            stack,
          ),
          enter,
        );
        orientation = slerpQuat(
          q,
          slerpQuat(
            slerpQuat(a.q, b.q, cardMix),
            quatFromRotVec([0, 0, fan * 0.055 * fanScale]),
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
        lerp(baseBendVal, -0.52, carouselWeight) - Math.pow(cardRollWeight, 0.45) * aspect * 1.442;
      const finalAxis = lerp(
        lerp(baseAxisVal, 0, carouselWeight),
        Math.PI / 2,
        cardRollWeight,
      );
      const finalFlutter =
        lerp(c.smooth.flutter, clampedFlutter, align) * (1 - carouselWeight);

      const trailFade = smoothstep(3, 9, trailIndex) * smootherstep(5.8, 6, stage) * (1 - stack);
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
        alpha: alpha * (1 - trailFade),
        depth: worldAt[2] - 2 * FOCAL_V * smootherstep(0.08, 0.94, flight),
        flightDepth: uPeel,
        carouselLens:
          lead && current === 0
            ? (0.92 * enter ** 3 * (1 - mix)) / unit
            : -0.145 * cardRollWeight,
        tube: [tubeToward, c.s, c.roll, keepTube ? size : 0],
        way: [
          Math.cos(c.angle),
          -Math.sin(c.angle),
          c.offset.x.x / RING_SCALE,
          -c.offset.y.x / RING_SCALE,
        ],
      });

      if (stage > 3 + TRANSITION_START[3] && stage < 5 && slot < 16) {
        const source = out[out.length - 1];
        const field = current === 3 ? smootherstep(0.52, 1.0, mix) : 1 - mix;
        if (field > 0.02) {
          // Stratify the far layer across the pane. Different drift rates
          // keep the small sheets from tracing a circular outline.
          const seed = slot + 1;
          const drift = Math.max(0, stage - 3.66) * 0.12;
          const x = ((((slot % 4) + 0.5 + 0.30 * Math.sin(seed * 13)) / 4 - drift) % 1 + 1) % 1;
          const y = ((Math.floor(slot / 4) + 0.5 + 0.30 * Math.cos(seed * 7.7)) / 4) % 1;
          out.push({
            ...source,
            sheetId: 1000 + slot,
            q: [0, 0, 0, 1],
            bend: 0,
            axis: 0,
            flutter: 0,
            corner: 0,
            carouselLens: 0,
            worldAt: [
              (portrait ? 0 : vw * 0.2875) + (x - 0.5) * vw * (portrait ? 0.94 : 0.42),
              (portrait ? -vh * 0.235 : 0) + (y - 0.5) * vh * (portrait ? 0.48 : 1.02),
              -530,
            ],
            size: unit * (0.032 + (slot % 4) * 0.012) * field,
            depth: -530 - 2 * FOCAL_V,
            alpha: (0.14 + 0.045 * (slot % 4)) * field,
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
