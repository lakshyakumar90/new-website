import {
  DETACH_BLEND,
  EXIT_ANGLE,
  FLIGHT_SAMPLE_STEP,
  FLIGHT_SAMPLES,
  FLIGHT_STEPS,
  FLIGHT_STRIDE,
  FOCAL_V,
  GOLDEN_ANGLE,
  NEAR_RANGE,
  POWER_EXP,
  POWER_SHIFT,
  RING_SCALE,
  WIND_FLOW,
  WIND_SWIRL,
  WIND_TURB,
  WIND_WAVELENGTH,
} from "./constants";
import {
  clamp,
  cross3,
  dot3,
  hermite,
  lerp,
  mulberry32,
  mulQuat,
  nlerpQuat,
  norm3,
  normQuat,
  quatFromEulerXYZ,
  quatFromRotVec,
  rotateByQuat,
  scale3,
  smoothstep,
} from "./math";
import type { FrameSize, Quat, Rail, Vec3, WindField, WindMode } from "./types";

// ─── Torus Rail & Aerodynamic Wind Simulation ────────────────────────────────
export const frameScale = (f: FrameSize) =>
  clamp(Math.min(f.width, f.height) / 900, 0.55, 1.15);

export const ringMetrics = (f: FrameSize) => {
  const s = Math.min(f.width, f.height);
  return {
    R: clamp(0.312 * s, 110, 350),
    a: clamp(0.11 * s, 39, 125),
  };
};

export const edgeDist = (angle: number, f: FrameSize) =>
  Math.min(
    f.width / 2 / Math.max(1e-9, Math.abs(Math.cos(angle))),
    f.height / 2 / Math.max(1e-9, Math.abs(Math.sin(angle))),
  );

export const cardMargin = (near: number, f: FrameSize) =>
  325 * frameScale(f) * near * 0.8;

export const maxReach = (f: FrameSize) =>
  Math.hypot(f.width, f.height) / 2 + cardMargin(NEAR_RANGE[1], f);

const POW_SPAN = (1 + POWER_SHIFT) ** POWER_EXP - POWER_SHIFT ** POWER_EXP;
const easePower = (u: number) =>
  ((u + POWER_SHIFT) ** POWER_EXP - POWER_SHIFT ** POWER_EXP) / POW_SPAN;
const invEasePower = (y: number) =>
  (y * POW_SPAN + POWER_SHIFT ** POWER_EXP) ** (1 / POWER_EXP) - POWER_SHIFT;

const launchCurve = (t: number) => t - 2 * (1 - Math.exp(-t / 2));
function invLaunchCurve(target: number): number {
  let lo = 0;
  let hi = target + 2;
  for (let i = 0; i < 42; i++) {
    const mid = (lo + hi) * 0.5;
    if (launchCurve(mid) < target) lo = mid;
    else hi = mid;
  }
  return (lo + hi) * 0.5;
}

export const ringBaseZ = (a: number) => FOCAL_V - FOCAL_V / RING_SCALE - a;
export const perspMag = (z: number) => FOCAL_V / (FOCAL_V - z);

export function torusProfile(s: number, R: number, a: number) {
  const arcLen = a * (Math.PI - EXIT_ANGLE);
  if (s < 0) return { rho: R - a, z: s, along: 0, up: 1 };
  const theta = Math.PI - Math.min(s, arcLen) / a;
  const past = Math.max(0, s - arcLen);
  const along = Math.sin(theta);
  const up = -Math.cos(theta);
  return {
    rho: R + a * Math.cos(theta) + past * along,
    z: a * Math.sin(theta) + past * up,
    along,
    up,
  };
}

export function buildRail(index: number, frame: FrameSize, aspect: number): Rail {
  const rnd = mulberry32(Math.imul(index + 1, 2654435761));
  const angle = index * GOLDEN_ANGLE + (rnd() * 2 - 1) * 0.1;
  const near = lerp(NEAR_RANGE[0], NEAR_RANGE[1], rnd());
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  const cardSize = 325 * frameScale(frame);
  const half = (aspect >= 1 ? cardSize / aspect : cardSize) * 0.5;
  const ring = ringMetrics(frame);
  const R = ring.R / RING_SCALE;
  const a = ring.a / RING_SCALE;
  const from = -half - 0.1 * a;
  const off = a * (Math.PI - EXIT_ANGLE) + half;
  const tip = torusProfile(off, R, a);
  const z = ringBaseZ(a) + tip.z;
  const roll = Math.PI / 2 - angle;
  const leaves = mulQuat(
    quatFromRotVec([
      sin * (Math.PI / 2 - EXIT_ANGLE),
      cos * (Math.PI / 2 - EXIT_ANGLE),
      0,
    ]),
    quatFromEulerXYZ(0, 0, roll),
  );
  const exit = edgeDist(angle, frame) + cardMargin(near, frame);
  const reach = maxReach(frame);
  const tubeDist = RING_SCALE * (off - from);

  return {
    n: index,
    angle,
    cos,
    sin,
    roll,
    half,
    near,
    R,
    a,
    from,
    off,
    leaves,
    rho: tip.rho,
    z,
    exit,
    freeAt: invLaunchCurve(10 * invEasePower(tubeDist / reach)),
    life: invLaunchCurve(
      10 * invEasePower((tubeDist + exit - tip.rho * perspMag(z)) / reach),
    ),
    reach,
  };
}

export function evalRail(rail: Rail, age: number) {
  const dist = rail.reach * easePower(launchCurve(clamp(age, 0, rail.life)) / 10);
  const tubeDist = RING_SCALE * (rail.off - rail.from);
  const s = rail.from + dist / RING_SCALE;
  const wrapped = age < rail.freeAt;
  const toward = wrapped
    ? 0
    : smoothstep(rail.freeAt, rail.freeAt + DETACH_BLEND, age);

  let rho: number;
  let z: number;
  if (wrapped) {
    const p = torusProfile(s, rail.R, rail.a);
    rho = p.rho;
    z = ringBaseZ(rail.a) + p.z;
  } else {
    const freeDist = rail.exit - rail.rho * perspMag(rail.z);
    const u = clamp((dist - tubeDist) / Math.max(freeDist, 1e-3), 0, 1);
    const targetRho = rail.exit / rail.near;
    const targetZ = FOCAL_V - FOCAL_V / rail.near;
    const span = Math.hypot(targetRho - rail.rho, targetZ - rail.z);
    rho = hermite(
      rail.rho,
      Math.sin(EXIT_ANGLE) * span,
      targetRho,
      targetRho - rail.rho,
      u,
    );
    z = hermite(
      rail.z,
      -Math.cos(EXIT_ANGLE) * span,
      targetZ,
      targetZ - rail.z,
      u,
    );
  }
  const m = perspMag(z);
  const r = rho * m;
  return { r, s, wrapped, toward, m, x: r * rail.cos, y: r * rail.sin };
}

export function createWindField(seed: number): WindField {
  const rnd = mulberry32(seed);
  const modes: WindMode[] = Array.from({ length: 4 }, () => {
    const z = rnd() * 2 - 1;
    const phi = rnd() * Math.PI * 2;
    const dir: Vec3 = [
      Math.sqrt(1 - z * z) * Math.cos(phi),
      Math.sqrt(1 - z * z) * Math.sin(phi),
      z,
    ];
    const perp = norm3(
      cross3(dir, Math.abs(dir[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0]),
    );
    const wn = ((2 * Math.PI) / WIND_WAVELENGTH) * (0.7 + 0.6 * rnd());
    const k = scale3(dir, wn);
    const amp = (WIND_TURB * WIND_FLOW) / wn;
    return {
      k,
      along: scale3(cross3(k, perp), amp),
      swirl: scale3(perp, WIND_SWIRL),
      phase: rnd() * Math.PI * 2,
      beat: (1 + Math.floor(rnd() * 3)) * (rnd() < 0.5 ? -1 : 1),
    };
  });
  return {
    flow: WIND_FLOW,
    toWay: 1.6,
    gusts: 0.35,
    sway: [0, 0, 0, 0].map(() => rnd() * Math.PI * 2),
    modes,
  };
}

export function bakeFlightTable(params: {
  air: WindField;
  seed: number;
  heading: number;
  roll: number;
  from: Quat;
  t0: number;
  span: number;
}): Float32Array {
  const table = new Float32Array((FLIGHT_SAMPLES + 1) * FLIGHT_STRIDE);
  const { air } = params;
  const rnd = mulberry32(Math.imul(params.seed + 1, 2246822507));
  const jitter = (s = 1) => (rnd() * 2 - 1) * s;
  const flow = air.flow;
  const dt = 1 / FLIGHT_STEPS;
  const streamDir = norm3([
    0.22 * Math.cos(params.heading),
    -0.22 * Math.sin(params.heading),
    1,
  ]);
  const origin: Vec3 = [jitter(4000), jitter(4000), jitter(4000)];
  let pos: Vec3 = [0, 0, 0];
  let vel: Vec3 = [0, 0, 0];
  let q: Quat = [...params.from];
  let angVel: Vec3 = [0, 0, 0];

  for (let step = 0; step <= FLIGHT_STEPS; step++) {
    const u = step * dt;
    const env = smoothstep(0, 0.14, u) * (0.5 + 0.5 * (1 - smoothstep(0.14, 0.7, u)));
    const tm = params.t0 + u * params.span;
    const samplePos: Vec3 = [
      origin[0] + pos[0],
      origin[1] + pos[1],
      origin[2] + 0.35 * flow * u,
    ];

    const a2pi = 2 * Math.PI * tm;
    const gust =
      1 +
      air.gusts *
        (0.6 * Math.sin(a2pi + air.sway[0]) +
          0.4 * Math.sin(2 * a2pi + air.sway[1]));

    const baseAmp = air.flow * air.gusts * 0.25;
    let gx = -air.toWay * pos[0] + baseAmp * Math.sin(a2pi + air.sway[2]);
    let gy = -air.toWay * pos[1] + baseAmp * 0.6 * Math.sin(2 * a2pi + air.sway[3]);
    let gz = 0;
    let sx = 0;
    let sy = 0;
    let sz = 0;
    for (const mode of air.modes) {
      const arg = dot3(mode.k, samplePos) + mode.phase + mode.beat * a2pi;
      const c = Math.cos(arg);
      const s = Math.sin(arg) * env;
      gx += c * mode.along[0];
      gy += c * mode.along[1];
      gz += c * mode.along[2];
      sx += s * mode.swirl[0];
      sy += s * mode.swirl[1];
      sz += s * mode.swirl[2];
    }
    const wind: Vec3 = [gx * env, gy * env, gz * env];
    const normal = rotateByQuat(q, [0, 0, 1]);
    const rel: Vec3 = [wind[0] - vel[0], wind[1] - vel[1], wind[2] - vel[2]];
    const rushSpeed = 0.35 * env * flow * gust;
    const rushDir = norm3([streamDir[0] * env, streamDir[1] * env, streamDir[2]]);
    const totalRel: Vec3 = [
      rel[0] + rushSpeed * rushDir[0],
      rel[1] + rushSpeed * rushDir[1],
      rel[2] + rushSpeed * rushDir[2],
    ];

    if (step % FLIGHT_SAMPLE_STEP === 0) {
      const press = clamp(dot3(totalRel, normal) / (0.8 * flow), -1, 1);
      const rush = clamp(
        Math.sqrt(dot3(totalRel, totalRel)) / (0.8 * flow),
        0,
        1,
      );
      const base = (step / FLIGHT_SAMPLE_STEP) * FLIGHT_STRIDE;
      table[base] = pos[0] * 1.3;
      table[base + 1] = pos[1] * 1.3;
      table[base + 2] = q[0];
      table[base + 3] = q[1];
      table[base + 4] = q[2];
      table[base + 5] = q[3];
      table[base + 6] = press;
      table[base + 7] = rush;
    }

    if (step === FLIGHT_STEPS) break;

    const vn = dot3(rel, normal);
    const vt: Vec3 = [
      rel[0] - vn * normal[0],
      rel[1] - vn * normal[1],
      rel[2] - vn * normal[2],
    ];
    const vtLen = Math.sqrt(dot3(vt, vt));
    const acc: Vec3 = [
      ((8 * vn * Math.abs(vn)) / flow) * normal[0] + ((0.8 * vtLen) / flow) * vt[0],
      ((8 * vn * Math.abs(vn)) / flow) * normal[1] + ((0.8 * vtLen) / flow) * vt[1],
      ((8 * vn * Math.abs(vn)) / flow) * normal[2] + ((0.8 * vtLen) / flow) * vt[2],
    ];

    const alignAxis = cross3(normal, rushDir);
    const alignSign = 34 * (dot3(rushDir, normal) < 0 ? -1 : 1);
    const up = rotateByQuat(q, [0, 1, 0]);
    const rollErr = Math.atan2(-up[0], up[1]) - params.roll;
    const rollTorque =
      -68 * Math.sin(Math.atan2(Math.sin(rollErr), Math.cos(rollErr)) * 0.5);

    const torque: Vec3 = [
      alignSign * alignAxis[0] + 3 * (sx - angVel[0]) - angVel[0],
      alignSign * alignAxis[1] + 3 * (sy - angVel[1]) - angVel[1],
      alignSign * alignAxis[2] + rollTorque + 3 * (sz - angVel[2]) - angVel[2],
    ];

    vel = [vel[0] + acc[0] * dt, vel[1] + acc[1] * dt, vel[2] + acc[2] * dt];
    pos = [pos[0] + vel[0] * dt, pos[1] + vel[1] * dt, 0];
    angVel = [
      angVel[0] + torque[0] * dt,
      angVel[1] + torque[1] * dt,
      angVel[2] + torque[2] * dt,
    ];
    const dq = mulQuat([angVel[0], angVel[1], angVel[2], 0], q);
    q = normQuat([
      q[0] + 0.5 * dt * dq[0],
      q[1] + 0.5 * dt * dq[1],
      q[2] + 0.5 * dt * dq[2],
      q[3] + 0.5 * dt * dq[3],
    ]);
  }
  return table;
}

export function sampleFlight(table: Float32Array, u: number) {
  const scaled = clamp(u, 0, 1) * FLIGHT_SAMPLES;
  const idx = Math.min(FLIGHT_SAMPLES, Math.floor(scaled));
  const frac = scaled - idx;
  const b0 = idx * FLIGHT_STRIDE;
  if (frac === 0 || idx === FLIGHT_SAMPLES) {
    return {
      slipX: table[b0],
      slipY: table[b0 + 1],
      q: [table[b0 + 2], table[b0 + 3], table[b0 + 4], table[b0 + 5]] as Quat,
      press: table[b0 + 6],
      rush: table[b0 + 7],
    };
  }
  const b1 = (idx + 1) * FLIGHT_STRIDE;
  return {
    slipX: lerp(table[b0], table[b1], frac),
    slipY: lerp(table[b0 + 1], table[b1 + 1], frac),
    q: nlerpQuat(
      [table[b0 + 2], table[b0 + 3], table[b0 + 4], table[b0 + 5]],
      [table[b1 + 2], table[b1 + 3], table[b1 + 4], table[b1 + 5]],
      frac,
    ),
    press: lerp(table[b0 + 6], table[b1 + 6], frac),
    rush: lerp(table[b0 + 7], table[b1 + 7], frac),
  };
}

