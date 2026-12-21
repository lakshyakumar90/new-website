import {
  CARD_ASPECT,
  FOCAL_V,
  INITIAL_DELAY,
  KINDS,
  MAX_DT,
  PAPER_FOLLOW_TAU,
  PUSH_RADIUS_FRAC,
  PUSH_RADIUS_MIN,
  RING_SCALE,
  SPRING_OMEGA,
  SUBSTEP,
  TURN_LIMIT,
  TURN_OMEGA,
  TURN_ZETA,
} from "./constants";
import {
  clamp,
  clampCurvature,
  lerp,
  mulberry32,
  mulQuat,
  pointerForce,
  quatFromRotVec,
  smoothstep,
  stepAero,
  stepSpring,
  wrapHalfPi,
  wrapPi,
} from "./math";
import {
  bakeFlightTable,
  buildRail,
  createWindField,
  evalRail,
  frameScale,
  ringMetrics,
  sampleFlight,
} from "./simulation";
import type {
  DrawCard,
  FrameSize,
  FrozenCard,
  PointerState,
  Pose,
  Sheet,
  Vec2,
  Vec3,
} from "./types";

export class PortalSimulation {
  private wind = createWindField(5);
  private frame: FrameSize;
  private simTime = 0;
  private nextId = 0;
  private nextSpawnAt = INITIAL_DELAY;
  private spawnInterval = 0;
  public sheets: Sheet[] = [];

  constructor(frame: FrameSize) {
    this.frame = { ...frame };
    this.spawnInterval = this.avgLife() / this.getTargetCount();
    // Pre-warm 14s so the hero opens in full steady-state bloom immediately on load
    for (let t = 0; t < 14; t += MAX_DT) {
      this.step(MAX_DT, { x: 0, y: 0, vx: 0, vy: 0, active: false });
      for (const s of this.sheets) this.poseOf(s, MAX_DT);
    }
  }

  private getTargetCount() {
    return this.frame.width < 700 ? 10 : 16;
  }

  private avgLife() {
    let sum = 0;
    for (let i = 0; i < 64; i++) sum += buildRail(i, this.frame, CARD_ASPECT).life;
    return sum / 64;
  }

  private spawnSheet(id: number, born: number): Sheet {
    const picture = id % KINDS.length;
    const rail = buildRail(id, this.frame, CARD_ASPECT);
    const rnd = mulberry32(Math.imul(id + 1, 3266489909));
    return {
      n: id,
      picture,
      born,
      rail,
      flight: bakeFlightTable({
        air: this.wind,
        seed: id,
        heading: rail.angle,
        roll: rail.roll,
        from: rail.leaves,
        t0: born / 10,
        span: (rail.life - rail.freeAt) / 10,
      }),
      axis: Math.PI / 2,
      curl: Math.PI / 2,
      thrown: 0,
      phase: rnd() * Math.PI * 2,
      offset: { x: { x: 0, v: 0 }, y: { x: 0, v: 0 } },
      felt: [0, 0],
      turn: {
        x: { x: 0, v: 0 },
        y: { x: 0, v: 0 },
        z: { x: 0, v: 0 },
      },
      aero: null,
      smooth: null,
    };
  }

  public poseOf(s: Sheet, dtForAero = 0): Pose {
    const age = this.simTime - s.born;
    const r = evalRail(s.rail, age);
    const base = {
      n: s.n,
      picture: s.picture,
      m: r.m,
      wrapped: r.wrapped,
      s: r.s,
      toward: r.toward,
      angle: s.rail.angle,
      roll: s.rail.roll,
      phase: s.phase + this.simTime * 7.5,
      axis: s.axis,
      pushed: [s.offset.x.x, s.offset.y.x] as Vec2,
    };
    const worldZ = FOCAL_V - FOCAL_V / r.m;
    if (r.wrapped) {
      return {
        ...base,
        x: r.x + s.offset.x.x,
        y: r.y + s.offset.y.x,
        q: s.rail.leaves,
        bend: 0,
        flutter: 0,
        depth: worldZ,
      };
    }
    const u = clamp(
      (age - s.rail.freeAt) / Math.max(s.rail.life - s.rail.freeAt, 1e-4),
      0,
      1,
    );
    const fl = sampleFlight(s.flight, u);
    const sc = frameScale(this.frame);
    const thrown = s.thrown;
    const x = r.x + fl.slipX * sc * r.m + s.offset.x.x;
    const y = r.y - fl.slipY * sc * r.m + s.offset.y.x;
    const q = mulQuat(
      quatFromRotVec([s.turn.x.x, s.turn.y.x, s.turn.z.x]),
      fl.q,
    );

    const organicWave =
      Math.sin(s.phase * 1.3 + this.simTime * 1.65 + u * 5.2) *
      0.42 *
      smoothstep(0, 0.25, u);
    let bend = (1.65 * fl.press + organicWave) * (1 - thrown) + 1.65 * thrown;
    let flutter =
      0.064 * Math.max(fl.rush, 0.35 * smoothstep(0, 0.25, u)) +
      0.062 * thrown;
    let axis = s.curl;
    let phase = s.phase + this.simTime * 7.5;

    if (dtForAero > 0) {
      const worldAt: Vec3 = [x / r.m, -y / r.m, worldZ];
      s.aero = stepAero(s.aero, worldAt, q, dtForAero);
    }
    if (s.aero) {
      const aWeight = 1 - smoothstep(0, 0.45, Math.abs(bend));
      bend += s.aero.bend * aWeight * 0.65;
      const fx =
        flutter * Math.cos(phase) + s.aero.flutter * Math.cos(s.aero.phase);
      const fy =
        flutter * Math.sin(phase) + s.aero.flutter * Math.sin(s.aero.phase);
      flutter = Math.hypot(fx, fy);
      if (flutter > 1e-5) phase = Math.atan2(fy, fx);
      axis = lerp(axis, s.aero.axis, 0.25);
    }

    const [clampedBend, clampedFlutter] = clampCurvature(
      bend,
      flutter,
      CARD_ASPECT,
      1,
    );

    if (dtForAero > 0) {
      if (!s.smooth) {
        s.smooth = {
          bend: clampedBend,
          flutter: clampedFlutter,
          axis,
          phase,
        };
      } else {
        const alpha =
          1 - Math.exp(-Math.min(dtForAero, 0.1) / PAPER_FOLLOW_TAU);
        s.smooth = {
          bend: s.smooth.bend + (clampedBend - s.smooth.bend) * alpha,
          flutter:
            s.smooth.flutter + (clampedFlutter - s.smooth.flutter) * alpha,
          axis: s.smooth.axis + wrapHalfPi(axis - s.smooth.axis) * alpha,
          phase: s.smooth.phase + wrapPi(phase - s.smooth.phase) * alpha,
        };
      }
    }

    const finalPaper = s.smooth ?? {
      bend: clampedBend,
      flutter: clampedFlutter,
      axis,
      phase,
    };

    return {
      ...base,
      axis: finalPaper.axis,
      phase: finalPaper.phase,
      x,
      y,
      q,
      bend: finalPaper.bend,
      flutter: finalPaper.flutter,
      depth: worldZ,
    };
  }

  public stepInteraction(ptr: PointerState, dt: number) {
    const radius = Math.max(
      PUSH_RADIUS_MIN,
      PUSH_RADIUS_FRAC * Math.min(this.frame.width, this.frame.height),
    );
    const ring = ringMetrics(this.frame);
    const outer = ring.R + ring.a;
    const feltBlend = 1 - Math.exp(-dt * 8);

    for (const s of this.sheets) {
      const p = this.poseOf(s, 0);
      const screenPos = {
        x: this.frame.width / 2 + p.x,
        y: this.frame.height / 2 + p.y,
      };
      const f = pointerForce(screenPos, radius, ptr);
      const distFromCenter = Math.hypot(p.x - s.offset.x.x, p.y - s.offset.y.x);
      const reachWeight =
        0.08 + 0.92 * smoothstep(0.35 * outer, 1.45 * outer, distFromCenter);

      s.felt[0] += (f.fx * reachWeight - s.felt[0]) * feltBlend;
      s.felt[1] += (f.fy * reachWeight - s.felt[1]) * feltBlend;
      const [fx, fy] = s.felt;

      s.offset.x = stepSpring(s.offset.x, fx, dt);
      s.offset.y = stepSpring(s.offset.y, fy, dt);

      const speed = Math.hypot(s.offset.x.v, s.offset.y.v);
      const energy = Math.hypot(
        speed,
        0.6 * SPRING_OMEGA * Math.hypot(s.offset.x.x, s.offset.y.x),
      );
      const freeWeight = smoothstep(
        0,
        0.6,
        this.simTime - s.born - s.rail.freeAt,
      );
      const thrownTarget = smoothstep(0, 520, energy) * freeWeight;
      s.thrown +=
        (thrownTarget - s.thrown) *
        (1 - Math.exp(-dt * (thrownTarget > s.thrown ? 6 : 2.5)));

      const targetCurl =
        speed > 70
          ? Math.atan2(-s.offset.y.v, s.offset.x.v) - s.rail.roll
          : s.axis;
      s.curl +=
        Math.atan(Math.tan(targetCurl - s.curl)) * (1 - Math.exp(-dt * 3));

      const torqueZ =
        (screenPos.x - ptr.x) * fy - (screenPos.y - ptr.y) * fx;
      const kTurn = TURN_OMEGA * TURN_OMEGA;
      const softClip = (v: number) => TURN_LIMIT * Math.tanh(v / TURN_LIMIT);
      const tx = -(s.offset.y.v * 0.003 + fy * 0.0008);
      const ty = -(s.offset.x.v * 0.003 + fx * 0.0008);

      s.turn.x = stepSpring(
        s.turn.x,
        kTurn * freeWeight * softClip(tx),
        dt,
        TURN_OMEGA,
        TURN_ZETA,
      );
      s.turn.y = stepSpring(
        s.turn.y,
        kTurn * freeWeight * softClip(ty),
        dt,
        TURN_OMEGA,
        TURN_ZETA,
      );
      s.turn.z = stepSpring(
        s.turn.z,
        kTurn * freeWeight * softClip(-torqueZ * 9e-6),
        dt,
        TURN_OMEGA,
        TURN_ZETA,
      );
    }
  }

  public step(dt: number, ptr: PointerState) {
    const clampedDt = clamp(dt, 0, MAX_DT);
    this.simTime += clampedDt;

    while (this.simTime >= this.nextSpawnAt) {
      this.sheets.push(this.spawnSheet(this.nextId++, this.nextSpawnAt));
      this.nextSpawnAt += this.spawnInterval;
    }
    this.sheets = this.sheets.filter(
      (s) => this.simTime - s.born < s.rail.life,
    );

    for (let rem = clampedDt; rem > 1e-9; rem -= SUBSTEP) {
      this.stepInteraction(ptr, Math.min(SUBSTEP, rem));
    }
  }

  public stepInteractionSubsteps(dt: number, ptr: PointerState) {
    const clampedDt = clamp(dt, 0, MAX_DT);
    for (let rem = clampedDt; rem > 1e-9; rem -= SUBSTEP) {
      this.stepInteraction(ptr, Math.min(SUBSTEP, rem));
    }
  }

  public syncFromFrozen(frozenCards: FrozenCard[]) {
    for (const fc of frozenCards) {
      if (!fc.sheetRef) continue;
      fc.sheetRef.offset.x = { ...fc.offset.x };
      fc.sheetRef.offset.y = { ...fc.offset.y };
      fc.sheetRef.felt = [...fc.felt];
      fc.sheetRef.turn.x = { ...fc.turn.x };
      fc.sheetRef.turn.y = { ...fc.turn.y };
      fc.sheetRef.turn.z = { ...fc.turn.z };
      fc.sheetRef.thrown = fc.thrown;
      fc.sheetRef.curl = fc.curl;
      if (fc.smooth) {
        fc.sheetRef.smooth = { ...fc.smooth };
      }
    }
  }

  public applyPointerImpulse(px: number, py: number) {
    for (const s of this.sheets) {
      const p = this.poseOf(s, 0);
      const sx = this.frame.width / 2 + p.x;
      const sy = this.frame.height / 2 + p.y;
      const dx = sx - px;
      const dy = sy - py;
      const dist = Math.hypot(dx, dy);
      if (dist < 420 && dist > 1) {
        const impulse = (1 - dist / 420) ** 2 * 950;
        s.offset.x.v += (dx / dist) * impulse;
        s.offset.y.v += (dy / dist) * impulse;
      }
    }
  }

  public resize(frame: FrameSize) {
    this.frame = { ...frame };
    this.spawnInterval = this.avgLife() / this.getTargetCount();
    for (const s of this.sheets) {
      const age = this.simTime - s.born;
      const oldRail = s.rail;
      s.rail = buildRail(s.n, this.frame, CARD_ASPECT);
      const mappedAge =
        age < oldRail.freeAt
          ? (age / Math.max(oldRail.freeAt, 1e-4)) * s.rail.freeAt
          : s.rail.freeAt +
            ((age - oldRail.freeAt) /
              Math.max(oldRail.life - oldRail.freeAt, 1e-4)) *
              (s.rail.life - s.rail.freeAt);
      s.born = this.simTime - mappedAge;
    }
  }

  public buildDrawCards(cardSize: number, simDt: number): DrawCard[] {
    const poses = this.sheets.map((s) => this.poseOf(s, simDt));
    poses.sort((a, b) => a.depth - b.depth);
    return poses.map((p) => {
      const tubeActive = p.wrapped || p.toward < 1;
      return {
        picture: p.picture,
        worldAt: [p.x / p.m, -p.y / p.m, p.depth],
        q: p.q,
        bend: p.bend,
        axis: p.axis,
        flutter: p.flutter,
        phase: p.phase,
        size: cardSize,
        corner: 0.042,
        alpha: 1,
        depth: p.depth,
        tube: [p.toward, p.s, p.roll, tubeActive ? cardSize : 0],
        way: [
          Math.cos(p.angle),
          -Math.sin(p.angle),
          p.pushed[0] / RING_SCALE,
          -p.pushed[1] / RING_SCALE,
        ],
      };
    });
  }
}
