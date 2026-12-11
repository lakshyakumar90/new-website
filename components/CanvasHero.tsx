"use client";

import { useEffect, useRef } from "react";

type PosterKind =
  | "red"
  | "blue"
  | "paper"
  | "upward"
  | "signal"
  | "nor"
  | "building"
  | "rainbow";

type Vec2 = [number, number];
type Vec3 = [number, number, number];
type Quat = [number, number, number, number];

type FrameSize = { width: number; height: number };

type PointerState = {
  x: number;
  y: number;
  vx: number;
  vy: number;
  active: boolean;
};

type Spring1D = { x: number; v: number };

type WindMode = {
  k: Vec3;
  along: Vec3;
  swirl: Vec3;
  phase: number;
  beat: number;
};

type WindField = {
  flow: number;
  toWay: number;
  gusts: number;
  sway: number[];
  modes: WindMode[];
};

type Rail = {
  n: number;
  angle: number;
  cos: number;
  sin: number;
  roll: number;
  half: number;
  near: number;
  R: number;
  a: number;
  from: number;
  off: number;
  leaves: Quat;
  rho: number;
  z: number;
  exit: number;
  freeAt: number;
  life: number;
  reach: number;
};

type AeroState = {
  at: Vec3;
  bend: number;
  bends: number;
  axis: number;
  flutter: number;
  flutters: number;
  phase: number;
};

type PaperSmooth = {
  bend: number;
  flutter: number;
  axis: number;
  phase: number;
};

type Sheet = {
  n: number;
  picture: number;
  born: number;
  rail: Rail;
  flight: Float32Array;
  axis: number;
  curl: number;
  thrown: number;
  phase: number;
  offset: { x: Spring1D; y: Spring1D };
  felt: Vec2;
  turn: { x: Spring1D; y: Spring1D; z: Spring1D };
  aero: AeroState | null;
  smooth: PaperSmooth | null;
};

type Pose = {
  n: number;
  picture: number;
  m: number;
  wrapped: boolean;
  s: number;
  toward: number;
  angle: number;
  roll: number;
  phase: number;
  axis: number;
  pushed: Vec2;
  x: number;
  y: number;
  q: Quat;
  bend: number;
  flutter: number;
  depth: number;
};

// ─── Core Constants (matched to premotio.com hero torus-portal physics) ──────
const FOCAL_V = 1000;
const GOLDEN_ANGLE = Math.PI * (3 - Math.sqrt(5));
const POWER_EXP = 0.6;
const POWER_SHIFT = 0.35;
const RING_SCALE = 0.55;
const NEAR_RANGE: Vec2 = [0.7, 1.2];
const EXIT_ANGLE = (50 * Math.PI) / 180;
const CARD_ASPECT = 320 / 400; // 4:5 portrait posters

const POSTER_W = 512;
const POSTER_H = 640;
const ATLAS_W = 2048;
const ATLAS_H = 2048;
const CELL_W = 512;
const CELL_H = 1024;

const KINDS: PosterKind[] = [
  "red",
  "blue",
  "paper",
  "upward",
  "signal",
  "nor",
  "building",
  "rainbow",
];

// Aerodynamic flight table constants
const FLIGHT_STRIDE = 8;
const FLIGHT_STEPS = 480;
const FLIGHT_SAMPLE_STEP = 4;
const FLIGHT_SAMPLES = FLIGHT_STEPS / FLIGHT_SAMPLE_STEP; // 120
const WIND_FLOW = 1000;
const WIND_TURB = 0.25;
const WIND_SWIRL = 2.8;
const WIND_WAVELENGTH = 580;

// Velocity-driven paper bend & flutter constants (exact premotio.com physics)
const AERO_FULL_SPEED = 2400;
const AERO_BEND = 1.1;
const AERO_FLUTTER = 0.05;
const AERO_TAKES = 10;
const AERO_LETS = 5;
const AERO_SWING = 4;
const PAPER_FOLLOW_TAU = 0.08;

// Simulation & spring constants
const SUBSTEP = 1 / 120;
const MAX_DT = 0.1;
const INITIAL_DELAY = 0.2;
const DETACH_BLEND = 0.4;

const PUSH_RADIUS_FRAC = 0.42;
const PUSH_RADIUS_MIN = 190;
const PUSH_BASE = 1950;
const PUSH_VEL = 4.4;
const PUSH_DRAG = 4.8;
const PUSH_MAX_SPEED = 2000;
const SPRING_OMEGA = (2 * Math.PI) / 1.15;
const SPRING_ZETA = 0.56;
const TURN_OMEGA = (2 * Math.PI) / 1.5;
const TURN_ZETA = 0.45;
const TURN_LIMIT = 0.6;

// Optical post-process constants
const PAPER_RGB: Vec3 = [245 / 255, 245 / 255, 247 / 255];
const WAKE_MAX_DIM = 160;
const WAKE_MAX_SPEED = 1700;
const WAKE_MIN_SPEED = 12;
const WAKE_DECAY = 0.35;
const WAKE_LIVE_TIME = WAKE_DECAY * 7;

// ─── Math & Quaternion Helpers ───────────────────────────────────────────────
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const smoothstep = (e0: number, e1: number, x: number) => {
  const t = clamp((x - e0) / (e1 - e0), 0, 1);
  return t * t * (3 - 2 * t);
};
const smootherstep = (e0: number, e1: number, x: number) => {
  const t = clamp((x - e0) / (e1 - e0), 0, 1);
  return t * t * t * (t * (t * 6 - 15) + 10);
};
const wrapHalfPi = (a: number) => Math.atan2(Math.sin(2 * a), Math.cos(2 * a)) * 0.5;
const wrapPi = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

function softCap(v: number, limit: number, knee: number): number {
  if (knee <= 0) return Math.min(v, limit);
  if (v <= limit - knee) return v;
  if (v >= limit + knee) return limit;
  return limit - ((limit + knee - v) ** 2) / (4 * knee);
}

function clampCurvature(
  bend: number,
  flutter: number,
  w: number,
  h: number,
): [number, number] {
  const k = Math.PI / Math.max(w, h);
  const curv = Math.abs(bend) / w + Math.abs(flutter) * k * k;
  const maxCurv = 1 / (0.45 * w);
  if (curv <= maxCurv * 0.5) return [bend, flutter];
  const s = softCap(curv, maxCurv, maxCurv * 0.5) / curv;
  return [bend * s, flutter * s];
}

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const dot3 = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross3 = (a: Vec3, b: Vec3): Vec3 => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
const scale3 = (v: Vec3, s: number): Vec3 => [v[0] * s, v[1] * s, v[2] * s];
const norm3 = (v: Vec3): Vec3 => {
  const l = Math.hypot(v[0], v[1], v[2]) || 1;
  return [v[0] / l, v[1] / l, v[2] / l];
};

function normQuat(q: Quat): Quat {
  const l = Math.hypot(q[0], q[1], q[2], q[3]) || 1;
  return [q[0] / l, q[1] / l, q[2] / l, q[3] / l];
}

function mulQuat(a: Quat, b: Quat): Quat {
  return [
    a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1],
    a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0],
    a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3],
    a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2],
  ];
}

function rotateByQuat(q: Quat, v: Vec3): Vec3 {
  const cx = q[1] * v[2] - q[2] * v[1] + q[3] * v[0];
  const cy = q[2] * v[0] - q[0] * v[2] + q[3] * v[1];
  const cz = q[0] * v[1] - q[1] * v[0] + q[3] * v[2];
  return [
    v[0] + 2 * (q[1] * cz - q[2] * cy),
    v[1] + 2 * (q[2] * cx - q[0] * cz),
    v[2] + 2 * (q[0] * cy - q[1] * cx),
  ];
}

function quatFromRotVec(v: Vec3): Quat {
  const a = Math.hypot(v[0], v[1], v[2]);
  if (a < 1e-8) return [0, 0, 0, 1];
  const s = Math.sin(a * 0.5) / a;
  return [v[0] * s, v[1] * s, v[2] * s, Math.cos(a * 0.5)];
}

function quatFromEulerXYZ(x: number, y: number, z: number): Quat {
  const cx = Math.cos(x * 0.5);
  const sx = Math.sin(x * 0.5);
  const cy = Math.cos(y * 0.5);
  const sy = Math.sin(y * 0.5);
  const cz = Math.cos(z * 0.5);
  const sz = Math.sin(z * 0.5);
  return [
    sx * cy * cz + cx * sy * sz,
    cx * sy * cz - sx * cy * sz,
    cx * cy * sz + sx * sy * cz,
    cx * cy * cz - sx * sy * sz,
  ];
}

function nlerpQuat(a: Quat, b: Quat, t: number): Quat {
  const sign =
    a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3] < 0 ? -1 : 1;
  return normQuat([
    a[0] * (1 - t) + b[0] * sign * t,
    a[1] * (1 - t) + b[1] * sign * t,
    a[2] * (1 - t) + b[2] * sign * t,
    a[3] * (1 - t) + b[3] * sign * t,
  ]);
}

function slerpQuat(a: Quat, b: Quat, t: number): Quat {
  let dot = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3];
  const sign = dot < 0 ? -1 : 1;
  dot = Math.abs(dot);
  if (dot > 0.9995) return nlerpQuat(a, b, t);
  const theta = Math.acos(clamp(dot, -1, 1));
  const sinT = Math.sin(theta);
  const w0 = Math.sin((1 - t) * theta) / sinT;
  const w1 = (Math.sin(t * theta) / sinT) * sign;
  return [
    a[0] * w0 + b[0] * w1,
    a[1] * w0 + b[1] * w1,
    a[2] * w0 + b[2] * w1,
    a[3] * w0 + b[3] * w1,
  ];
}

function critDamp(val: number, vel: number, target: number, dt: number): [number, number] {
  const rate = Math.abs(target) > Math.abs(val) ? AERO_TAKES : AERO_LETS;
  const diff = val - target;
  const tmp = vel + rate * diff;
  const exp = Math.exp(-rate * dt);
  return [target + (diff + tmp * dt) * exp, (vel - rate * tmp * dt) * exp];
}

function stepAero(
  prev: AeroState | null,
  at: Vec3,
  q: Quat,
  dt: number,
): AeroState {
  if (!prev) {
    return { at, bend: 0, bends: 0, axis: 0, flutter: 0, flutters: 0, phase: 0 };
  }
  if (dt <= 0) return { ...prev, at };
  const invDt = 1 / dt;
  const vel: Vec3 = [
    (at[0] - prev.at[0]) * invDt,
    (at[1] - prev.at[1]) * invDt,
    (at[2] - prev.at[2]) * invDt,
  ];
  const speed = Math.hypot(vel[0], vel[1], vel[2]);
  const vn = dot3(vel, rotateByQuat(q, [0, 0, 1]));
  const vx = dot3(vel, rotateByQuat(q, [1, 0, 0]));
  const vy = dot3(vel, rotateByQuat(q, [0, 1, 0]));
  const targetBend = Math.tanh(-vn / AERO_FULL_SPEED) * AERO_BEND;
  const targetFlutter = Math.tanh(speed / AERO_FULL_SPEED) * AERO_FLUTTER;
  const targetAxis =
    Math.hypot(vx, vy) > 0.3 * Math.abs(vn) && speed > 1
      ? Math.atan2(vy, vx)
      : prev.axis;
  const [bend, bends] = critDamp(prev.bend, prev.bends, targetBend, dt);
  const [flutter, flutters] = critDamp(
    prev.flutter,
    prev.flutters,
    targetFlutter,
    dt,
  );
  const axis =
    prev.axis +
    Math.atan(Math.tan(targetAxis - prev.axis)) *
      (1 - Math.exp(-dt * AERO_SWING));
  const phase = prev.phase + dt * (6 + 12 * Math.min(1, speed / AERO_FULL_SPEED));
  return { at, bend, bends, axis, flutter, flutters, phase };
}

// ─── Torus Rail & Aerodynamic Wind Simulation ────────────────────────────────
const frameScale = (f: FrameSize) =>
  clamp(Math.min(f.width, f.height) / 900, 0.55, 1.15);

const ringMetrics = (f: FrameSize) => {
  const s = Math.min(f.width, f.height);
  return {
    R: clamp(0.312 * s, 110, 350),
    a: clamp(0.11 * s, 39, 125),
  };
};

const edgeDist = (angle: number, f: FrameSize) =>
  Math.min(
    f.width / 2 / Math.max(1e-9, Math.abs(Math.cos(angle))),
    f.height / 2 / Math.max(1e-9, Math.abs(Math.sin(angle))),
  );

const cardMargin = (near: number, f: FrameSize) =>
  325 * frameScale(f) * near * 0.8;

const maxReach = (f: FrameSize) =>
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

const ringBaseZ = (a: number) => FOCAL_V - FOCAL_V / RING_SCALE - a;
const perspMag = (z: number) => FOCAL_V / (FOCAL_V - z);

function torusProfile(s: number, R: number, a: number) {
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

function buildRail(index: number, frame: FrameSize, aspect: number): Rail {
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

function hermite(p0: number, m0: number, p1: number, m1: number, t: number) {
  const t2 = t * t;
  const t3 = t2 * t;
  return (
    (2 * t3 - 3 * t2 + 1) * p0 +
    (t3 - 2 * t2 + t) * m0 +
    (3 * t2 - 2 * t3) * p1 +
    (t3 - t2) * m1
  );
}

function evalRail(rail: Rail, age: number) {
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

function createWindField(seed: number): WindField {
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

function bakeFlightTable(params: {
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

function sampleFlight(table: Float32Array, u: number) {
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

function stepSpring(
  s: Spring1D,
  force: number,
  dt: number,
  omega = SPRING_OMEGA,
  zeta = SPRING_ZETA,
): Spring1D {
  const v = (s.v + (force - omega * omega * s.x) * dt) / (1 + 2 * zeta * omega * dt);
  return { x: s.x + v * dt, v: clamp(v, -1e5, 1e5) };
}

function pointerForce(
  cardPos: { x: number; y: number },
  radius: number,
  ptr: PointerState,
) {
  if (!ptr.active) return { fx: 0, fy: 0 };
  const dx = cardPos.x - ptr.x;
  const dy = cardPos.y - ptr.y;
  const dist = Math.hypot(dx, dy);
  if (dist >= radius) return { fx: 0, fy: 0 };
  const falloff = (1 - (dist / radius) ** 2) ** 2;
  const speed = Math.hypot(ptr.vx, ptr.vy);
  const clampedSpeed = Math.min(speed, PUSH_MAX_SPEED);
  const nx = dist > 0.001 ? dx / dist : speed > 0 ? ptr.vx / speed : 0;
  const ny = dist > 0.001 ? dy / dist : speed > 0 ? ptr.vy / speed : 0;
  const drag = speed > 0 ? (clampedSpeed / speed) * PUSH_DRAG : 0;
  return {
    fx: falloff * (nx * (PUSH_BASE + PUSH_VEL * clampedSpeed) + ptr.vx * drag),
    fy: falloff * (ny * (PUSH_BASE + PUSH_VEL * clampedSpeed) + ptr.vy * drag),
  };
}

// ─── Procedural Poster Atlas ─────────────────────────────────────────────────
function drawText(
  ctx: CanvasRenderingContext2D,
  str: string,
  x: number,
  y: number,
  size: number,
  color: string,
  weight = 700,
  align: CanvasTextAlign = "left",
) {
  ctx.fillStyle = color;
  ctx.font = `${weight} ${size}px Arial, Helvetica, sans-serif`;
  ctx.textAlign = align;
  ctx.fillText(str, x, y);
}

function paintPosterInto(
  ctx: CanvasRenderingContext2D,
  kind: PosterKind,
  seed: number,
) {
  const W = 320;
  const H = 400;
  ctx.save();
  ctx.scale(POSTER_W / W, POSTER_H / H);

  const rnd = (n: number) => {
    const x = Math.sin(seed * 127.1 + n * 311.7) * 43758.5453;
    return x - Math.floor(x);
  };

  switch (kind) {
    case "red": {
      const g = ctx.createLinearGradient(0, 0, W, H);
      g.addColorStop(0, "#d80f2e");
      g.addColorStop(1, "#a30a20");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, H);

      const fg = ctx.createRadialGradient(128, 150, 6, 128, 150, 52);
      fg.addColorStop(0, "#1a1a1a");
      fg.addColorStop(0.75, "#111");
      fg.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = fg;
      ctx.beginPath();
      ctx.arc(128, 150, 52, 0, Math.PI * 2);
      ctx.fill();

      const cg = ctx.createRadialGradient(170, 105, 4, 185, 120, 46);
      cg.addColorStop(0, "#ffffff");
      cg.addColorStop(0.35, "#c9ced4");
      cg.addColorStop(0.62, "#5a6068");
      cg.addColorStop(0.82, "#e8eaed");
      cg.addColorStop(1, "#8b9096");
      ctx.fillStyle = cg;
      ctx.beginPath();
      ctx.arc(185, 120, 46, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = "rgba(255,255,255,.85)";
      ctx.beginPath();
      ctx.ellipse(168, 102, 12, 7, -0.6, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case "blue": {
      const g = ctx.createLinearGradient(0, 0, 0, H);
      g.addColorStop(0, "#2f8fd0");
      g.addColorStop(1, "#79c4ec");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, H);

      ctx.fillStyle = "#ddd6c8";
      ctx.beginPath();
      ctx.moveTo(W, H);
      ctx.lineTo(W, 235);
      ctx.lineTo(185, H);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = "#efe9dc";
      ctx.beginPath();
      ctx.moveTo(W, 235);
      ctx.lineTo(238, 268);
      ctx.lineTo(238, H);
      ctx.lineTo(185, H);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = "#101114";
      ctx.beginPath();
      ctx.moveTo(72, 330);
      ctx.bezierCurveTo(70, 240, 120, 205, 150, 150);
      ctx.bezierCurveTo(168, 118, 205, 105, 218, 128);
      ctx.bezierCurveTo(230, 150, 212, 182, 196, 205);
      ctx.bezierCurveTo(178, 232, 150, 258, 148, 330);
      ctx.closePath();
      ctx.fill();

      const hg = ctx.createLinearGradient(120, 120, 220, 260);
      hg.addColorStop(0, "rgba(255,255,255,.35)");
      hg.addColorStop(0.5, "rgba(255,255,255,0)");
      ctx.fillStyle = hg;
      ctx.fill();
      break;
    }
    case "paper": {
      ctx.fillStyle = "#eceae6";
      ctx.fillRect(0, 0, W, H);
      drawText(ctx, "Paper", 28, 78, 44, "#141414");
      drawText(ctx, "Takes", 28, 124, 44, "#141414");
      drawText(ctx, "Flight", 28, 170, 44, "#141414");
      drawText(ctx, "STUDIO PAPER — 2026", 28, 200, 11, "#8a877f", 600);

      for (let i = 0; i < 7; i++) {
        ctx.fillStyle = `rgba(214,32,32,${0.1 + i * 0.1})`;
        ctx.beginPath();
        ctx.moveTo(190 + i * 9, 300 - i * 4);
        ctx.lineTo(285 + i * 9, 235 - i * 4);
        ctx.lineTo(215 + i * 9, 205 - i * 4);
        ctx.closePath();
        ctx.fill();
      }
      ctx.fillStyle = "#d81f26";
      ctx.beginPath();
      ctx.moveTo(196, 296);
      ctx.lineTo(288, 228);
      ctx.lineTo(222, 198);
      ctx.lineTo(228, 252);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = "rgba(0,0,0,.18)";
      ctx.beginPath();
      ctx.moveTo(196, 296);
      ctx.lineTo(288, 228);
      ctx.lineTo(228, 252);
      ctx.closePath();
      ctx.fill();
      break;
    }
    case "upward": {
      ctx.fillStyle = "#16100d";
      ctx.fillRect(0, 0, W, H);
      for (let i = 0; i < 9; i++) {
        const y = 60 + i * 34;
        const g = ctx.createLinearGradient(0, y, 0, y + 46);
        g.addColorStop(0, "rgba(255,120,30,0)");
        g.addColorStop(0.5, `rgba(255,${90 + i * 8},25,${0.5 - i * 0.04})`);
        g.addColorStop(1, "rgba(255,80,20,0)");
        ctx.fillStyle = g;
        ctx.fillRect(35 + i * 6, y, W - 70 - i * 12, 46);
      }
      drawText(ctx, "Upward", 30, H - 34, 46, "#f4efe8", 800);
      break;
    }
    case "signal": {
      ctx.fillStyle = "#0b0b0d";
      ctx.fillRect(0, 0, W, H);
      const g = ctx.createLinearGradient(0, 190, W, 205);
      g.addColorStop(0, "rgba(255,60,20,0)");
      g.addColorStop(0.45, "rgba(255,90,25,.95)");
      g.addColorStop(0.55, "#ffd9a8");
      g.addColorStop(1, "rgba(255,60,20,0)");
      ctx.fillStyle = g;
      ctx.fillRect(0, 186, W, 22);

      const rg = ctx.createRadialGradient(150, 197, 2, 150, 197, 120);
      rg.addColorStop(0, "rgba(255,140,60,.55)");
      rg.addColorStop(1, "rgba(255,80,30,0)");
      ctx.fillStyle = rg;
      ctx.fillRect(0, 60, W, 280);

      drawText(ctx, "SIGNAL", 26, 46, 15, "#e8e4dc", 700);
      drawText(ctx, "Signal", 26, H - 30, 30, "#e8e4dc", 600);
      break;
    }
    case "nor": {
      const g = ctx.createLinearGradient(0, 0, W, H);
      g.addColorStop(0, "#ddd0ba");
      g.addColorStop(1, "#c3b198");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, H);
      drawText(ctx, "NØR", 26, 52, 34, "#1c1a16", 800);

      ctx.fillStyle = "#171512";
      ctx.beginPath();
      ctx.moveTo(105, H);
      ctx.lineTo(105, 235);
      ctx.quadraticCurveTo(160, 175, 215, 235);
      ctx.lineTo(215, H);
      ctx.closePath();
      ctx.fill();

      for (let i = 0; i < 5; i++) {
        ctx.fillStyle = "rgba(220,205,180,.5)";
        ctx.fillRect(122 + i * 18, 258 + Math.abs(i - 2) * -8, 5, 130);
      }
      break;
    }
    case "building": {
      ctx.fillStyle = "#f0efe9";
      ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = "#d8261f";
      ctx.fillRect(150, 55, 130, 130);
      ctx.fillStyle = "#2b2b2b";
      for (let i = 0; i < 10; i++) ctx.fillRect(45, 120 + i * 22, 130, 9);
      ctx.fillStyle = "#555";
      for (let i = 0; i < 10; i++) ctx.fillRect(55, 126 + i * 22, 110, 3);
      drawText(ctx, "Concrete", 150, 235, 21, "#191919", 700);
      drawText(ctx, "Poetry", 150, 262, 21, "#191919", 700);
      drawText(
        ctx,
        `N°${3 + Math.floor(rnd(1) * 6)} — PRINT STUDY`,
        28,
        H - 26,
        11,
        "#8a877f",
        600,
      );
      break;
    }
    case "rainbow": {
      ctx.fillStyle = "#f4f2ee";
      ctx.fillRect(0, 0, W, H);
      const cols = ["#ff5a3c", "#ffb03a", "#3ac6ff", "#7a5cff", "#ff3c8a"];
      cols.forEach((col, i) => {
        for (let k = 0; k < 5; k++) {
          const x = 80 + i * 38 + k * 6;
          const y = 250 - i * 26;
          const g = ctx.createRadialGradient(x, y, 4, x, y, 85);
          g.addColorStop(0, col + "cc");
          g.addColorStop(1, col + "00");
          ctx.fillStyle = g;
          ctx.beginPath();
          ctx.arc(x, y, 85, 0, Math.PI * 2);
          ctx.fill();
        }
      });
      drawText(ctx, "FLUX", 28, 56, 30, "#161616", 800);
      break;
    }
  }
  ctx.restore();
}

function buildPosterAtlas(): HTMLCanvasElement {
  const atlas = document.createElement("canvas");
  atlas.width = ATLAS_W;
  atlas.height = ATLAS_H;
  const ctx = atlas.getContext("2d")!;
  ctx.clearRect(0, 0, ATLAS_W, ATLAS_H);

  KINDS.forEach((kind, i) => {
    const col = i % 4;
    const row = Math.floor(i / 4);
    ctx.save();
    ctx.translate(col * CELL_W, row * CELL_H);
    ctx.beginPath();
    ctx.rect(0, 0, POSTER_W, POSTER_H);
    ctx.clip();
    paintPosterInto(ctx, kind, i + 1);
    ctx.restore();
  });

  return atlas;
}

// ─── WebGL Shaders ───────────────────────────────────────────────────────────

// Pass 1: Subdivided 3D Card Mesh with Torus-Tube Wrapping + Cylindrical Paper Bend + Flutter
function buildCardVertShader(isWebGL2: boolean): string {
  const header = isWebGL2 ? "#version 300 es\n" : "";
  const attr = isWebGL2 ? "in" : "attribute";
  const vary = isWebGL2 ? "out" : "varying";
  return `${header}precision highp float;

${attr} vec2 aPos; // [-0.5, 0.5] subdivided grid
${attr} vec2 aUv;

uniform vec2 uViewport;
uniform vec3 uRing;      // (R/RING_SCALE, a/RING_SCALE, FOCAL_V - FOCAL_V/RING_SCALE)
uniform vec3 uAt;        // card 3D center
uniform vec4 uQuat;      // card 3D orientation quaternion
uniform vec2 uDims;      // (widthRatio, heightRatio)
uniform float uSize;     // world size
uniform vec4 uPaper;     // (bend, axis, flutter, phase)
uniform vec4 uTube;      // (toward, along, roll, tubeSize; tubeSize <= 0 => free flight)
uniform vec4 uWay;       // (cosHeading, -sinHeading, pushedX, pushedY)
uniform vec2 uDepthSlot; // (slotIndex, totalSlots) for non-overlapping depth slicing

${vary} vec2 vUv;
${vary} vec3 vNormal;
${vary} float vShown;

vec3 turned(vec4 q, vec3 v) {
  return v + 2.0 * cross(q.xyz, cross(q.xyz, v) + q.w * v);
}

void main() {
  vUv = aUv;
  vec2 drawn = aPos * uDims;

  // Cylindrical paper bend along uPaper.y (axis)
  float bend = uPaper.x;
  float axis = uPaper.y;
  float flutter = uPaper.z;
  float c = cos(axis);
  float s = sin(axis);
  float across = drawn.x * c + drawn.y * s;
  float alongLen = -drawn.x * s + drawn.y * c;
  float bent = across;
  float z = 0.0;
  float tilt = 0.0;
  if (abs(bend) > 1e-4) {
    float r = uDims.x / bend;
    tilt = across / r;
    bent = r * sin(tilt);
    z = r * (1.0 - cos(tilt));
  }

  // Half-sine flutter wave along the longer side
  float k = 3.14159265 / max(uDims.x, uDims.y);
  float wave = alongLen * k + uPaper.w;
  z += flutter * sin(wave);

  vec3 lie = normalize(vec3(-sin(tilt), -flutter * k * cos(wave), cos(tilt)));
  vec3 local = vec3(bent * c - alongLen * s, bent * s + alongLen * c, z);
  vec3 world = uAt + turned(uQuat, local * uSize);
  vec3 normal = normalize(turned(uQuat, vec3(lie.x * c - lie.y * s, lie.x * s + lie.y * c, lie.z)));

  float shown = 1.0;
  if (uTube.w > 0.0) {
    float toward = uTube.x;
    vec2 heading = uWay.xy;
    float rc = cos(uTube.z);
    float rs = sin(uTube.z);
    vec2 d = vec2(drawn.x * rc - drawn.y * rs, drawn.x * rs + drawn.y * rc) * uTube.w;
    vec2 side = vec2(-heading.y, heading.x);
    float at = uTube.y + dot(d, heading);
    float top = uRing.y * 1.5707963;
    float off = uRing.y * ${(Math.PI - EXIT_ANGLE).toFixed(6)};
    float rho = uRing.x - uRing.y;
    float h = at;
    vec2 goes = vec2(0.0, 1.0);
    if (at >= 0.0) {
      float t = 3.14159265 - min(at, off) / uRing.y;
      float past = max(0.0, at - off);
      goes = vec2(sin(t), -cos(t));
      rho = uRing.x + uRing.y * cos(t) + past * goes.x;
      h = uRing.y * sin(t) + past * goes.y;
    }
    vec3 tube = vec3(heading * rho + side * dot(d, side) + uWay.zw, uRing.z - uRing.y + h);
    world = mix(tube, world, toward);
    normal = normalize(mix(vec3(heading * -goes.y, goes.x), normal, toward));
    shown = mix(smoothstep(0.0, 0.42 * top, at), 1.0, toward);
  }

  vNormal = normal;
  vShown = shown;

  // Perspective camera at (0, 0, FOCAL_V) looking toward -Z
  float camZ = max(10.0, ${FOCAL_V.toFixed(1)} - world.z);
  float projX = (world.x * ${FOCAL_V.toFixed(1)}) / (camZ * (uViewport.x * 0.5));
  float projY = (world.y * ${FOCAL_V.toFixed(1)}) / (camZ * (uViewport.y * 0.5));
  float localFar = clamp((camZ - 10.0) / 12000.0, 0.0, 1.0);
  float slotZ = (uDepthSlot.y - 1.0 - uDepthSlot.x + 0.999 * localFar) / max(uDepthSlot.y, 1.0);
  float ndcZ = slotZ * 2.0 - 1.0;
  gl_Position = vec4(projX, projY, ndcZ, 1.0);
}
`;
}

function buildCardFragShader(isWebGL2: boolean, hasDerivatives: boolean): string {
  const header = isWebGL2
    ? "#version 300 es\n"
    : hasDerivatives
      ? "#extension GL_OES_standard_derivatives : enable\n"
      : "";
  const vary = isWebGL2 ? "in" : "varying";
  const outDecl = isWebGL2 ? "out vec4 fragColor;\n" : "";
  const texFn = isWebGL2 ? "texture" : "texture2D";
  const outName = isWebGL2 ? "fragColor" : "gl_FragColor";
  const sdfBlock =
    isWebGL2 || hasDerivatives
      ? `  // Screen-pixel-accurate circular rounded-corner SDF & 1.4px hairline rim at every depth
  vec2 px = max(fwidth(vUv), vec2(1e-6));
  vec2 halfSize = 0.5 / px;
  float r = 0.5 * uCorner * (1.0 / px.x + (uDims.x / uDims.y) / px.y);
  vec2 q = abs(vUv - 0.5) / px - (halfSize - r);
  float inside = r - length(max(q, 0.0)) - min(max(q.x, q.y), 0.0);
  float aa = smoothstep(-0.5, 0.5, inside);
  float rimShade = 1.0 - 0.14 * (1.0 - smoothstep(0.0, 1.4, inside));`
      : `  // Fallback aspect-corrected rounded-corner SDF when derivatives are unavailable
  vec2 aspect = vec2(uDims.x / max(uDims.y, 1e-4), 1.0);
  vec2 halfSize = 0.5 * aspect;
  float r = uCorner * aspect.x;
  vec2 q = abs(vUv - 0.5) * aspect - (halfSize - r);
  float inside = r - length(max(q, 0.0)) - min(max(q.x, q.y), 0.0);
  float aa = smoothstep(-0.004, 0.004, inside);
  float rimShade = 1.0 - 0.14 * (1.0 - smoothstep(0.0, 0.012, inside));`;

  return `${header}precision highp float;

uniform sampler2D uAtlas;
uniform vec2 uAtlasOffset;
uniform vec2 uAtlasScale;
uniform vec2 uDims;
uniform float uShade;
uniform float uCorner;
uniform float uAlpha;

${vary} vec2 vUv;
${vary} vec3 vNormal;
${vary} float vShown;
${outDecl}
void main() {
  if (vShown * uAlpha < 0.004) discard;

  vec2 uv = vUv;
  vec3 n = normalize(vNormal);
  if (!gl_FrontFacing) {
    uv.x = 1.0 - uv.x;
    n = -n;
  }

  vec2 atlasUv = uAtlasOffset + clamp(uv, 0.0, 1.0) * uAtlasScale;
  vec4 col = ${texFn}(uAtlas, atlasUv);

${sdfBlock}

  // Directional upper-left front light
  float lit = dot(n, normalize(vec3(-0.35, 0.5, 0.8)));
  float dim = 1.0 - uShade * (1.0 - smoothstep(-0.1, 0.8, lit));

  float a = vShown * uAlpha * aa;
  if (a < 0.004) discard;
  ${outName} = vec4(col.rgb * rimShade * dim * a, a);
}
`;
}

// Fullscreen Quad Vertex Shader
const FULLSCREEN_VERT = `
attribute vec2 aPos;
varying vec2 vUv;
void main() {
  vUv = aPos * 0.5 + 0.5;
  gl_Position = vec4(aPos, 0.0, 1.0);
}
`;

// Fluid Wake Advection & Curl Simulation Shader
const WAKE_FRAG_SHADER = `
precision highp float;
uniform sampler2D uField;
uniform vec2 uTexel;
uniform vec2 uFrame;
uniform float uDt;
uniform vec2 uFrom;
uniform vec2 uTo;
uniform vec2 uForce;
uniform float uRadius;
uniform float uTake;
varying vec2 vUv;

vec2 at(vec2 uv) {
  return texture2D(uField, uv).xy;
}

void main() {
  vec2 uv = vUv - at(vUv) * uDt / uFrame;
  vec2 e = vec2(uTexel.x, 0.0);
  vec2 n = vec2(0.0, uTexel.y);
  vec2 c = at(uv);
  vec2 E = at(uv + e);
  vec2 W = at(uv - e);
  vec2 N = at(uv + n);
  vec2 S = at(uv - n);
  vec2 NE = at(uv + e + n);
  vec2 NW = at(uv - e + n);
  vec2 SE = at(uv + e - n);
  vec2 SW = at(uv - e - n);

  vec2 gathers = vec2(
    E.x - 2.0 * c.x + W.x + 0.25 * (NE.y - NW.y - SE.y + SW.y),
    N.y - 2.0 * c.y + S.y + 0.25 * (NE.x - NW.x - SE.x + SW.x)
  );
  c = (c + 0.2 * gathers) * exp(-uDt / ${WAKE_DECAY.toFixed(3)});

  vec2 p = vUv * uFrame;
  vec2 stroke = uTo - uFrom;
  float along = clamp(dot(p - uFrom, stroke) / max(dot(stroke, stroke), 1e-6), 0.0, 1.0);
  float d = length(p - uFrom - stroke * along);
  c += (uForce - c) * uTake * exp(-d * d / (uRadius * uRadius)) * step(1e-3, dot(uForce, uForce));

  gl_FragColor = vec4(c, (E.y - W.y) - (N.x - S.x), 1.0);
}
`;

// Optical Lens + Dual-Zone Prismatic Spectral Ray Smear (Half-Res 32-tap + Full-Res Composite)
function buildOpticalFragShader(halfPass: boolean): string {
  return `
precision highp float;

uniform sampler2D uSheets;
uniform sampler2D uWake;
uniform sampler2D uHalfRays;
uniform float uHalfOn;
uniform float uStirred;
uniform vec2 uNose;
uniform vec2 uSize;
uniform vec2 uCentre;
uniform vec2 uRing;      // (R * dpr, a * dpr)
uniform float uPixel;    // dpr
uniform vec3 uPaper;
uniform vec3 uScrollModes; // (portalWeight, 0, 0)

varying vec2 vUv;

vec4 tap(vec2 p) {
  vec2 uv = p / uSize;
  if (uv.x < 0.0 || uv.x > 1.0 || uv.y < 0.0 || uv.y > 1.0) return vec4(0.0);
  return texture2D(uSheets, uv);
}

// Smooth prismatic spectrum: warm red/amber at 0 -> green -> cool cyan/blue at 1
vec3 spectrum(float t) {
  vec3 c = clamp(abs(mod(t * 4.0 + vec3(0.0, 4.0, 2.0), 6.0) - 3.0) - 1.0, 0.0, 1.0);
  return mix(vec3(1.0), c, 0.85);
}

float ease(float x) {
  x = clamp(x, 0.0, 1.0);
  return x * x * (3.0 - 2.0 * x);
}

vec4 rays(vec2 p, vec2 dir, float reach, out vec3 cover) {
  vec3 colour = vec3(0.0);
  cover = vec3(0.0);
  if (reach < 0.75 * uPixel) {
    vec4 c = tap(p);
    cover = vec3(c.a);
    return c;
  }
  vec3 weights = vec3(0.0);
  float grain = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
  ${halfPass ? "const int MOST = 32; float apart = 1.4;" : "const int MOST = 16; float apart = 2.6;"}
  float taps = clamp(ceil(reach / (apart * uPixel)), 4.0, float(MOST));
  for (int i = 0; i < MOST; i++) {
    if (float(i) >= taps) break;
    float t = (float(i) + grain) / taps;
    vec4 c = tap(p + dir * reach * (t - 0.5));
    vec3 k = spectrum(t);
    colour += c.rgb * k;
    cover += c.a * k;
    weights += k;
  }
  cover /= weights;
  return vec4(colour / weights, 1.0);
}

void main() {
  vec2 p = vUv * uSize;
  vec2 c = p - uCentre;
  float dist = length(c);
  vec2 dir = dist > 0.0 ? c / dist : vec2(0.0);
  float shorter = min(uSize.x, uSize.y);

  float portalW = uScrollModes.x;

  // Magnifying center lens pull (fades out cleanly as cards gather into cylinder)
  float far0 = dist / shorter;
  float pull = 0.20 * portalW * exp(-far0 * far0 / (2.0 * 0.42 * 0.42));

  // Pointer fluid wake flow + curl (distortion around cursor comes ONLY from moving fluid wake)
  vec2 flow = vec2(0.0);
  float curl = 0.0;
  if (uStirred > 0.5) {
    vec4 w = texture2D(uWake, vUv);
    flow = w.xy;
    curl = w.z;
  }
  float speed = length(flow);
  vec2 seenAt = c * (1.0 - pull) - flow * 0.011 * uPixel;
  float d = length(seenAt);

  // Exact Premotio dual-zone spectral smear: portal ring lip + viewport edge (zero artificial cylinder/grid blur)
  float x = (d - uRing.x) / max(uRing.y, 1.0);
  float near = portalW * exp(-pow((x + 1.0) / 0.6, 2.0));
  vec2 e = abs(2.0 * vUv - 1.0);
  float far = portalW * ease((max(e.x, e.y) - 0.8) / 0.2);
  float reach = uRing.y * near * 0.460 + shorter * far * 0.058;

  vec2 stretch = dir * reach;
  if (speed > 1.0) {
    vec2 way = flow / speed;
    float drawn = min(speed * 0.0300, (shorter / uPixel) * 0.0350) * uPixel;
    stretch += (dot(way, dir) < 0.0 ? -way : way) * drawn;
  }
  float drawnOut = length(stretch);
  vec2 way = drawnOut > 0.0 ? stretch / drawnOut : dir;

  // Bright white emergence light in the center hole (portal mode only)
  float light = portalW * exp(-pow(d / max(0.8 * (uRing.x - uRing.y), 1.0), 2.0));

  ${
    halfPass
      ? `
  if (drawnOut < 2.0 * uPixel) {
    gl_FragColor = vec4(uPaper, 1.0);
    return;
  }
  vec3 cover;
  vec4 seen = rays(uCentre + seenAt, way, drawnOut, cover);
  gl_FragColor = vec4(uPaper * (1.0 - cover) + mix(seen.rgb, cover, light), 1.0);
  `
      : `
  float drawnFar = uHalfOn * smoothstep(4.0 * uPixel, 8.0 * uPixel, drawnOut);
  vec3 colour = vec3(0.0);
  if (drawnFar < 1.0) {
    vec3 cover;
    vec4 seen = rays(uCentre + seenAt, way, drawnOut, cover);
    colour = uPaper * (1.0 - cover) + mix(seen.rgb, cover, light);
  }
  if (drawnFar > 0.0) {
    colour = mix(colour, texture2D(uHalfRays, vUv).rgb, drawnFar);
  }

  colour *= 1.0 + 0.035 * clamp(curl / 500.0, -1.0, 1.0);
  if (speed > 1.0 && uStirred > 0.5) {
    vec2 apart = (flow / speed) * 20.0 * uPixel / uSize;
    vec3 parted = vec3(
      length(texture2D(uWake, vUv + apart).xy),
      speed,
      length(texture2D(uWake, vUv - apart).xy)
    );
    vec2 round = (vUv * uSize - uNose) / (0.08 * shorter);
    colour += 0.25 * exp(-dot(round, round)) * (parted - dot(parted, vec3(1.0 / 3.0))) / ${WAKE_MAX_SPEED.toFixed(1)};
  }

  // Subtle dithering to prevent banding
  float noise = fract(52.9829189 * fract(dot(gl_FragCoord.xy + 17.0, vec2(0.06711056, 0.00583715))));
  gl_FragColor = vec4(colour + (noise - 0.5) / 255.0, 1.0);
  `
  }
}
`;
}

function compileShader(
  gl: WebGLRenderingContext,
  type: number,
  source: string,
): WebGLShader | null {
  const shader = gl.createShader(type);
  if (!shader) return null;
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    gl.deleteShader(shader);
    return null;
  }
  return shader;
}

function createProgram(
  gl: WebGLRenderingContext,
  vertSrc: string,
  fragSrc: string,
): WebGLProgram | null {
  const vs = compileShader(gl, gl.VERTEX_SHADER, vertSrc);
  const fs = compileShader(gl, gl.FRAGMENT_SHADER, fragSrc);
  if (!vs || !fs) return null;
  const prog = gl.createProgram();
  if (!prog) return null;
  gl.attachShader(prog, vs);
  gl.attachShader(prog, fs);
  gl.linkProgram(prog);
  gl.deleteShader(vs);
  gl.deleteShader(fs);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
    gl.deleteProgram(prog);
    return null;
  }
  return prog;
}

function buildSubdividedPlane(segs: number) {
  const verts: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  for (let iy = 0; iy <= segs; iy++) {
    const v = iy / segs;
    const y = 0.5 - v;
    for (let ix = 0; ix <= segs; ix++) {
      const u = ix / segs;
      const x = u - 0.5;
      verts.push(x, y);
      uvs.push(u, v);
    }
  }
  const stride = segs + 1;
  for (let iy = 0; iy < segs; iy++) {
    for (let ix = 0; ix < segs; ix++) {
      const a = iy * stride + ix;
      const b = a + 1;
      const c = a + stride;
      const d = c + 1;
      indices.push(a, c, b, b, c, d);
    }
  }
  return {
    verts: new Float32Array(verts),
    uvs: new Float32Array(uvs),
    indices: new Uint16Array(indices),
  };
}

export type CanvasHeroProps = {
  onScrollProgress?: (progress: number) => void;
};

type ChoreoCard = {
  index: number;
  picture: number;
  col: number;
  row: number;
  gatherStart: number;
  dynamicGatherStart: number;
  pairedPose: Pose | null;
  peelStart: number;
  aero: AeroState | null;
  smooth: PaperSmooth | null;
  hoverLift: number;
  offset: { x: Spring1D; y: Spring1D };
  turn: { x: Spring1D; y: Spring1D; z: Spring1D };
  felt: Vec2;
  thrown: number;
};

type RenderCard = {
  picture: number;
  worldAt: Vec3;
  q: Quat;
  bend: number;
  axis: number;
  flutter: number;
  phase: number;
  scale: number;
  alpha: number;
  corner: number;
  depth: number;
  sortLayer: number;
  tube: [number, number, number, number];
  way: [number, number, number, number];
};

export default function CanvasHero({ onScrollProgress }: CanvasHeroProps = {}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const progressCbRef = useRef(onScrollProgress);

  useEffect(() => {
    progressCbRef.current = onScrollProgress;
  }, [onScrollProgress]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const atlasCanvas = buildPosterAtlas();
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    let vw = Math.max(1, canvas.clientWidth);
    let vh = Math.max(1, canvas.clientHeight);
    let dpr = Math.min(window.devicePixelRatio || 1, 1.75);
    let hidden = document.hidden;
    let raf = 0;

    // ─── Simulation State ────────────────────────────────────────────────────
    const wind = createWindField(5);
    const getTargetCount = () => (vw < 700 ? 16 : 28);
    let frame: FrameSize = { width: vw, height: vh };
    let simTime = 0;
    let nextId = 0;
    let nextSpawnAt = INITIAL_DELAY;
    let sheets: Sheet[] = [];

    const avgLife = () => {
      let sum = 0;
      for (let i = 0; i < 64; i++) sum += buildRail(i, frame, CARD_ASPECT).life;
      return sum / 64;
    };
    let spawnInterval = avgLife() / getTargetCount();

    const spawnSheet = (id: number, born: number): Sheet => {
      const picture = id % KINDS.length;
      const rail = buildRail(id, frame, CARD_ASPECT);
      const rnd = mulberry32(Math.imul(id + 1, 3266489909));
      return {
        n: id,
        picture,
        born,
        rail,
        flight: bakeFlightTable({
          air: wind,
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
    };

    const poseOf = (s: Sheet, dtForAero = 0): Pose => {
      const age = simTime - s.born;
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
        phase: s.phase + simTime * 9,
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
      const sc = frameScale(frame);
      const thrown = s.thrown;
      const x = r.x + fl.slipX * sc * r.m + s.offset.x.x;
      const y = r.y - fl.slipY * sc * r.m + s.offset.y.x;
      const q = mulQuat(
        quatFromRotVec([s.turn.x.x, s.turn.y.x, s.turn.z.x]),
        fl.q,
      );

      // Combine wind-table bend/flutter with velocity-driven aerodynamic wave
      let bend = 1.65 * fl.press * (1 - thrown) + 1.55 * thrown;
      let flutter = 0.058 * fl.rush + 0.055 * thrown;
      let axis = s.curl;
      let phase = s.phase + simTime * 9;

      if (dtForAero > 0) {
        const worldAt: Vec3 = [x / r.m, -y / r.m, worldZ];
        s.aero = stepAero(s.aero, worldAt, q, dtForAero);
      }
      if (s.aero) {
        const aWeight = 1 - smoothstep(0, 0.45, Math.abs(bend));
        bend += s.aero.bend * aWeight * 0.65;
        const fx = flutter * Math.cos(phase) + s.aero.flutter * Math.cos(s.aero.phase);
        const fy = flutter * Math.sin(phase) + s.aero.flutter * Math.sin(s.aero.phase);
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
          const alpha = 1 - Math.exp(-Math.min(dtForAero, 0.1) / PAPER_FOLLOW_TAU);
          s.smooth = {
            bend: s.smooth.bend + (clampedBend - s.smooth.bend) * alpha,
            flutter: s.smooth.flutter + (clampedFlutter - s.smooth.flutter) * alpha,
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
    };

    const stepInteraction = (ptr: PointerState, dt: number) => {
      const radius = Math.max(
        PUSH_RADIUS_MIN,
        PUSH_RADIUS_FRAC * Math.min(frame.width, frame.height),
      );
      const ring = ringMetrics(frame);
      const outer = ring.R + ring.a;
      const feltBlend = 1 - Math.exp(-dt * 8);

      for (const s of sheets) {
        const p = poseOf(s, 0);
        const screenPos = { x: frame.width / 2 + p.x, y: frame.height / 2 + p.y };
        const f = pointerForce(screenPos, radius, ptr);
        const distFromCenter = Math.hypot(
          p.x - s.offset.x.x,
          p.y - s.offset.y.x,
        );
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
        const freeWeight = smoothstep(0, 0.6, simTime - s.born - s.rail.freeAt);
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
    };

    const stepSimulation = (dt: number, ptr: PointerState) => {
      const clampedDt = clamp(dt, 0, MAX_DT);
      simTime += clampedDt;

      while (simTime >= nextSpawnAt) {
        sheets.push(spawnSheet(nextId++, nextSpawnAt));
        nextSpawnAt += spawnInterval;
      }
      sheets = sheets.filter((s) => simTime - s.born < s.rail.life);

      for (let rem = clampedDt; rem > 1e-9; rem -= SUBSTEP) {
        stepInteraction(ptr, Math.min(SUBSTEP, rem));
      }
    };

    // Pre-warm 14s so the hero opens in full steady-state bloom immediately on load
    for (let t = 0; t < 14; t += MAX_DT) {
      stepSimulation(MAX_DT, { x: 0, y: 0, vx: 0, vy: 0, active: false });
      for (const s of sheets) poseOf(s, MAX_DT);
    }

    // ─── Scroll-Driven 4-Stage Choreography State ────────────────────────────
    const getScrollProgress = () => {
      const maxScroll = Math.max(
        1,
        document.documentElement.scrollHeight - window.innerHeight,
      );
      return clamp(window.scrollY / maxScroll, 0, 1);
    };
    let targetScrollP = getScrollProgress();
    let smoothScrollP = targetScrollP;
    let scrollVel = 0;
    let choreoTime = 0;
    let frozenPortalPoses: Pose[] | null = null;
    let wasScrolledAway = false;

    const LAUNCH_ANGLE = Math.PI * 0.68; // Back-right rim (sin > 0 right side, cos < 0 behind front cylinder arc)
    const PEEL_START_MIN = 0.26;
    const PEEL_SPAN = 0.54; // 0.26 -> 0.80, last card lands cleanly by 0.94
    const PEEL_DUR = 0.14;

    const evalCylinderPose = (
      slotIndex: number,
      count: number,
      pVal: number,
      idleTime: number,
    ) => {
      const gatherOpen = lerp(0.90, 1.0, smootherstep(0.02, 0.30, pVal));
      const approach = smootherstep(0.24, 0.84, pVal);
      const cylR =
        clamp(Math.min(vw, vh) * lerp(0.25, 0.34, approach), 135, 340) *
        gatherOpen;
      const cylZ = lerp(-270, 60, approach);
      const cylScale =
        vw < 700 ? lerp(0.54, 0.72, approach) : lerp(0.66, 0.90, approach);
      const cylCenterX =
        vw < 768 ? 0 : lerp(0, vw * 0.04, smootherstep(0.38, 0.78, pVal));
      const cylCenterY = lerp(-vh * 0.02, -vh * 0.10, approach);
      const cylPitch = quatFromEulerXYZ(0.28, 0, 0);

      // Smooth, unhurried live rolodex rotation (0.14 rad/s) while forming/idle in cylinder,
      // blending cleanly into scroll-driven right-side peel rotation across p = 0.24 -> 0.36
      const idleSpin =
        idleTime * 0.14 * (1 - smootherstep(0.24, 0.36, pVal));
      const spinTurn = ((count - 1) / Math.max(count, 1)) * Math.PI * 2;
      const cylSpin =
        ((pVal - PEEL_START_MIN) / PEEL_SPAN) * spinTurn + idleSpin;
      const baseAngle =
        LAUNCH_ANGLE - (slotIndex / Math.max(count, 1)) * Math.PI * 2;
      const angle = baseAngle + cylSpin;

      const rawCyl: Vec3 = [
        cylR * Math.sin(angle),
        Math.sin(angle * 2 + idleTime * 0.5) * 3.0 * (1 - smootherstep(0.24, 0.34, pVal)),
        cylR * Math.cos(angle),
      ];
      const rotCyl = rotateByQuat(cylPitch, rawCyl);
      const pos: Vec3 = [
        cylCenterX + rotCyl[0],
        cylCenterY + rotCyl[1],
        cylZ + rotCyl[2],
      ];
      const q = mulQuat(
        cylPitch,
        quatFromEulerXYZ(0, angle + Math.PI * 0.5, 0),
      );
      return {
        pos,
        q,
        scale: cylScale,
        cylR,
        cylCenterX,
        cylZ,
        angle,
      };
    };

    const buildChoreoCards = (): ChoreoCard[] => {
      const cols = vw < 700 ? 4 : 5;
      const rows = vw < 700 ? 5 : 6;
      const count = cols * rows;
      const list: ChoreoCard[] = [];
      for (let i = 0; i < count; i++) {
        const col = i % cols;
        const row = Math.floor(i / cols);
        const peelOrder = i / Math.max(count - 1, 1);
        const picture = (row * 3 + col) % KINDS.length;
        list.push({
          index: i,
          picture,
          col,
          row,
          gatherStart: 0.03 + peelOrder * 0.18,
          dynamicGatherStart: 0.03 + peelOrder * 0.18,
          pairedPose: null,
          // Row-by-row top-left to bottom-right sequential peel (0.28 -> 0.72)
          peelStart: PEEL_START_MIN + peelOrder * PEEL_SPAN,
          aero: null,
          smooth: null,
          hoverLift: 0,
          offset: { x: { x: 0, v: 0 }, y: { x: 0, v: 0 } },
          turn: { x: { x: 0, v: 0 }, y: { x: 0, v: 0 }, z: { x: 0, v: 0 } },
          felt: [0, 0],
          thrown: 0,
        });
      }
      return list;
    };
    let choreoCards = buildChoreoCards();

    const capturePortalSnapshot = () => {
      if (frozenPortalPoses) return;
      wasScrolledAway = true;
      const snap = sheets.map((s) => poseOf(s, 0));
      const count = choreoCards.length;

      for (const c of choreoCards) {
        c.pairedPose = null;
        c.dynamicGatherStart = c.gatherStart;
      }

      // 1) Evaluate all cylinder slots at p = 0.24 and sort strictly by initial azimuth
      const slots = choreoCards.map((_, i) => {
        const st = evalCylinderPose(i, count, 0.24, 0);
        return {
          slotIdx: i,
          angle: st.angle,
          isFront: Math.cos(st.angle) > 0,
          pos: st.pos,
          az: Math.atan2(st.pos[0], -st.pos[1]),
        };
      });
      const sortedSlots = [...slots].sort((a, b) => a.az - b.az);

      // 2) Sort live portal cards strictly by azimuth around center
      const liveCards = snap.map((pose) => {
        const pWorld: Vec3 = [
          pose.x / pose.m,
          -pose.y / pose.m,
          FOCAL_V - FOCAL_V / pose.m,
        ];
        const radial = Math.hypot(pose.x, pose.y);
        return {
          pose,
          pWorld,
          radial,
          depth: pose.depth,
          az: Math.atan2(pWorld[0], -pWorld[1]),
        };
      });
      liveCards.sort((a, b) => a.az - b.az);

      const m = Math.min(liveCards.length, count);
      const skipCount = Math.max(0, count - m);

      // 3) Distribute any extra fill slots evenly into back-hemisphere gaps (cos(angle) <= 0)
      const skipSet = new Set<number>();
      if (skipCount > 0) {
        const backIdx = sortedSlots
          .map((_, idx) => idx)
          .filter((idx) => !sortedSlots[idx].isFront);
        if (backIdx.length >= skipCount) {
          for (let k = 0; k < skipCount; k++) {
            const pick = Math.floor(((k + 0.5) * backIdx.length) / skipCount);
            skipSet.add(backIdx[Math.min(pick, backIdx.length - 1)]);
          }
        } else {
          for (const idx of backIdx) skipSet.add(idx);
          const rem = skipCount - skipSet.size;
          const frontIdx = sortedSlots
            .map((_, idx) => idx)
            .filter((idx) => !skipSet.has(idx));
          for (let k = 0; k < rem; k++) {
            const pick = Math.floor(((k + 0.5) * frontIdx.length) / rem);
            skipSet.add(frontIdx[Math.min(pick, frontIdx.length - 1)]);
          }
        }
      }

      const activeSlots = sortedSlots.filter((_, idx) => !skipSet.has(idx));
      const unpairedSlots = sortedSlots.filter((_, idx) => skipSet.has(idx));

      // 4) Find the single global cyclic shift minimizing total angular error so lanes NEVER cross
      let bestShift = 0;
      let bestErr = Infinity;
      for (let shift = 0; shift < m; shift++) {
        let err = 0;
        for (let k = 0; k < m; k++) {
          const sl = activeSlots[(k + shift) % m];
          err += Math.abs(wrapPi(liveCards[k].az - sl.az));
        }
        if (err < bestErr) {
          bestErr = err;
          bestShift = shift;
        }
      }

      // Compute outer/far normalization across live cards
      let minDepth = Infinity;
      let maxDepth = -Infinity;
      let minRad = Infinity;
      let maxRad = -Infinity;
      for (let k = 0; k < m; k++) {
        const lc = liveCards[k];
        if (lc.depth < minDepth) minDepth = lc.depth;
        if (lc.depth > maxDepth) maxDepth = lc.depth;
        if (lc.radial < minRad) minRad = lc.radial;
        if (lc.radial > maxRad) maxRad = lc.radial;
      }

      for (let k = 0; k < m; k++) {
        const lc = liveCards[k];
        const targetSlot = activeSlots[(k + bestShift) % m];
        const card = choreoCards[targetSlot.slotIdx];
        card.pairedPose = lc.pose;

        // outerNorm in [0, 1]: 1 = outermost/farthest, 0 = innermost/nearest
        const radNorm =
          maxRad > minRad ? (lc.radial - minRad) / (maxRad - minRad) : 0.5;
        const depthFar =
          maxDepth > minDepth ? (maxDepth - lc.depth) / (maxDepth - minDepth) : 0.5;
        const outerNorm = clamp(radNorm * 0.6 + depthFar * 0.4, 0, 1);

        // Outermost/farthest cards start immediately at 0.015 (zero frozen dead zone); inner cards follow smoothly (0.09 -> 0.21)
        if (outerNorm >= 0.5) {
          card.dynamicGatherStart = lerp(0.015, 0.13, (1 - outerNorm) * 2);
        } else {
          card.dynamicGatherStart = lerp(0.09, 0.21, (0.5 - outerNorm) * 2);
        }
      }

      // Stagger any remaining unpaired back-hemisphere fill cards late (0.18 -> 0.26) so zero center clump appears
      const uCount = unpairedSlots.length;
      for (let u = 0; u < uCount; u++) {
        const card = choreoCards[unpairedSlots[u].slotIdx];
        card.dynamicGatherStart = lerp(
          0.18,
          0.26,
          uCount > 1 ? u / (uCount - 1) : 0.5,
        );
      }

      frozenPortalPoses = snap;
    };

    const onScroll = () => {
      targetScrollP = getScrollProgress();
      if (targetScrollP >= 0.015) {
        capturePortalSnapshot();
      }
    };

    const buildRenderCards = (dt: number, p: number): RenderCard[] => {
      const cardSize = 325 * frameScale(frame);

      // Pure portal fountain at top of page (runs continuously with zero dead zone for small nudges!)
      if ((p <= 0.015 && !frozenPortalPoses) || (!frozenPortalPoses && targetScrollP < 0.015)) {
        const portalPoses = sheets.map((s) => poseOf(s, reduced ? 0 : dt));
        const out: RenderCard[] = portalPoses.map((pose) => ({
          picture: pose.picture,
          worldAt: [pose.x / pose.m, -pose.y / pose.m, FOCAL_V - FOCAL_V / pose.m],
          q: pose.q,
          bend: pose.bend,
          axis: pose.axis,
          flutter: pose.flutter,
          phase: pose.phase,
          scale: 1,
          alpha: 1,
          corner: 0,
          depth: pose.depth,
          sortLayer: 0,
          tube:
            pose.toward < 1
              ? [pose.toward, pose.s, pose.roll, cardSize]
              : [1, 0, 0, 0],
          way:
            pose.toward < 1
              ? [
                  Math.cos(pose.angle),
                  -Math.sin(pose.angle),
                  pose.pushed[0] / pose.m,
                  -pose.pushed[1] / pose.m,
                ]
              : [1, 0, 0, 0],
        }));
        out.sort((a, b) => a.depth - b.depth);
        return out;
      }

      // Scrolled: use immutable frozen snapshot so live fountain never clashes or shifts indices!
      if (!frozenPortalPoses) capturePortalSnapshot();
      const count = choreoCards.length;
      const cols = vw < 700 ? 4 : 5;
      const rows = Math.ceil(count / cols);
      const sc = frameScale(frame);

      // Stage 4: Bold Premotio-proportioned diagonal tabletop grid (~4 cols visible on left half, +29° up-right slant)
      const panelExpand = smootherstep(0.76, 0.91, p);
      const gridQ = quatFromEulerXYZ(-0.68, -0.22, 0.48);
      const midQ = quatFromEulerXYZ(-0.46, -0.14, 0.26);
      const gridScale = vw < 700 ? 0.56 : 0.76;
      const stepX = cardSize * gridScale * CARD_ASPECT * 1.07;
      const stepY = cardSize * gridScale * 1.06;
      const gridCenterX = vw < 768 ? 0 : lerp(-vw * 0.14, -vw * 0.25, panelExpand);
      const gridCenterY = vw < 768 ? vh * 0.04 : -vh * 0.02;
      const gridCenterZ = vw < 768 ? -160 : -20;
      const gridNormal = rotateByQuat(gridQ, [0, 0, 1]);

      const cornerRadius = 0.04 * smootherstep(0.10, 0.42, p);
      const pushRadius = Math.max(
        PUSH_RADIUS_MIN,
        PUSH_RADIUS_FRAC * Math.min(vw, vh),
      );
      const stepDt = clamp(dt, 0, MAX_DT);
      const feltBlend = stepDt > 0 ? 1 - Math.exp(-stepDt * 8) : 0;
      const hoverAlpha = stepDt > 0 ? 1 - Math.exp(-stepDt * 10) : 0;
      const kTurn = TURN_OMEGA * TURN_OMEGA;
      const out: RenderCard[] = [];

      for (let i = 0; i < count; i++) {
        const card = choreoCards[i];
        const paired = card.pairedPose;
        // Keep card artwork 100% consistent across portal -> cylinder -> ribbon -> grid (zero mid-spin swap!)
        const picture = paired ? paired.picture : card.picture;

        // 1) Cylinder Pose (starts small/deep at p=0.22..0.32, approaches camera & grows larger as cards unwind)
        const cyl = evalCylinderPose(i, count, p, choreoTime);

        // 2) Perspective Tabletop Grid Pose + traveling row waviness during distribution
        const uPeel = smootherstep(card.peelStart, card.peelStart + PEEL_DUR, p);
        const arcWave = Math.sin(Math.PI * uPeel);
        const settleRipple =
          smootherstep(0.65, 1.0, uPeel) * (1 - smootherstep(0.88, 0.99, p));
        const wavePhase = p * 14.0 - card.row * 1.15 - card.col * 0.65;

        const localGrid: Vec3 = [
          (card.col - (cols - 1) * 0.5) * stepX,
          ((rows - 1) * 0.5 - card.row) * stepY,
          0,
        ];
        const rotGrid = rotateByQuat(gridQ, localGrid);
        const waveOffset = Math.sin(wavePhase) * 22 * settleRipple;
        const gridPos: Vec3 = [
          gridCenterX + rotGrid[0] + gridNormal[0] * waveOffset,
          gridCenterY + rotGrid[1] + gridNormal[1] * waveOffset,
          gridCenterZ + rotGrid[2] + gridNormal[2] * waveOffset,
        ];

        const cardGridQ =
          settleRipple > 1e-4
            ? mulQuat(
                gridQ,
                quatFromEulerXYZ(
                  0.07 * Math.cos(wavePhase) * settleRipple,
                  0.05 * Math.sin(wavePhase) * settleRipple,
                  0,
                ),
              )
            : gridQ;

        // 3) Fixed Right-Side Tangent Peel (Stage 3, 100% inside viewport & symmetric on reverse scroll)
        let choreoPos: Vec3;
        let choreoQ: Quat;
        let choreoScale: number;

        if (uPeel <= 0.0001) {
          choreoPos = cyl.pos;
          choreoQ = cyl.q;
          choreoScale = cyl.scale;
        } else if (uPeel >= 0.9999) {
          choreoPos = gridPos;
          choreoQ = cardGridQ;
          choreoScale = gridScale;
        } else {
          // Deterministic right-side launch pose at exact p = card.peelStart (angle === LAUNCH_ANGLE)
          const launch = evalCylinderPose(i, count, card.peelStart, 0);
          // Blend seamlessly out of live spinning cylinder over initial 12% of peel so detachment never pops
          const detachBlend = smootherstep(0.0, 0.12, uPeel);
          const launchPos: Vec3 = [
            lerp(cyl.pos[0], launch.pos[0], detachBlend),
            lerp(cyl.pos[1], launch.pos[1], detachBlend),
            lerp(cyl.pos[2], launch.pos[2], detachBlend),
          ];
          const launchQ = slerpQuat(cyl.q, launch.q, detachBlend);

          const ctrlX = lerp(launchPos[0], gridPos[0], 0.42) + vw * 0.04;
          const ctrlY = Math.min(
            Math.max(launchPos[1], gridPos[1]) + vh * 0.08,
            vh * 0.24,
          );
          // Strictly behind the front cylinder arc so peeling cards never poke through foreground cards
          const ctrlZ = Math.min(launchPos[2], gridPos[2]) - 65;
          const omt = 1 - uPeel;
          choreoPos = [
            omt * omt * launchPos[0] + 2 * omt * uPeel * ctrlX + uPeel * uPeel * gridPos[0],
            omt * omt * launchPos[1] + 2 * omt * uPeel * ctrlY + uPeel * uPeel * gridPos[1],
            omt * omt * launchPos[2] + 2 * omt * uPeel * ctrlZ + uPeel * uPeel * gridPos[2],
          ];
          // 2-stage front-facing quaternion arc through camera-facing midQ (zero edge-on sliver cards)
          choreoQ =
            uPeel < 0.48
              ? slerpQuat(launchQ, midQ, smootherstep(0.0, 0.48, uPeel))
              : slerpQuat(midQ, cardGridQ, smootherstep(0.48, 1.0, uPeel));
          choreoScale = lerp(launch.scale, gridScale, uPeel);
        }

        // 4) Non-Crossing Outer-Inward Gather (Stage 0 <-> Stage 1, 0.26 duration)
        const uGather = smootherstep(
          card.dynamicGatherStart,
          card.dynamicGatherStart + 0.26,
          p,
        );
        const gatherArc = Math.sin(Math.PI * uGather);

        let finalPos: Vec3 = choreoPos;
        let finalQ: Quat = choreoQ;
        let finalScale = choreoScale;
        let finalAlpha = 1;
        let tube: [number, number, number, number] = [1, 0, 0, 0];
        let way: [number, number, number, number] = [1, 0, 0, 0];

        if (uGather < 0.9999) {
          if (paired) {
            const pWorld: Vec3 = [
              paired.x / paired.m,
              -paired.y / paired.m,
              FOCAL_V - FOCAL_V / paired.m,
            ];
            // Gentle outward radial bow + deterministic Z-lane separation so adjacent cards stay cleanly spaced
            const mx = lerp(pWorld[0], choreoPos[0], 0.5);
            const my = lerp(pWorld[1], choreoPos[1], 0.5);
            const mz = lerp(pWorld[2], choreoPos[2], 0.5);
            const dx = mx - cyl.cylCenterX;
            const dz = mz - cyl.cylZ;
            const rLen = Math.hypot(dx, dz);
            const rx = rLen > 1e-3 ? dx / rLen : Math.sin(cyl.angle);
            const rz = rLen > 1e-3 ? dz / rLen : Math.cos(cyl.angle);
            const orbitOut = cyl.cylR * 0.26 * gatherArc;
            const zLane = ((i % 3) - 1) * 18 * gatherArc;
            const midX = mx + rx * orbitOut;
            const midY = my + 12 * gatherArc;
            const midZ = mz + rz * orbitOut + zLane;
            const om = 1 - uGather;
            finalPos = [
              om * om * pWorld[0] + 2 * om * uGather * midX + uGather * uGather * choreoPos[0],
              om * om * pWorld[1] + 2 * om * uGather * midY + uGather * uGather * choreoPos[1],
              om * om * pWorld[2] + 2 * om * uGather * midZ + uGather * uGather * choreoPos[2],
            ];
            finalQ = slerpQuat(paired.q, choreoQ, uGather);
            finalScale = lerp(1.0, choreoScale, uGather);

            if (paired.toward < 1 && uGather < 0.40) {
              const tw = lerp(paired.toward, 1, smootherstep(0, 0.40, uGather));
              tube = [tw, paired.s, paired.roll, cardSize];
              way = [
                Math.cos(paired.angle),
                -Math.sin(paired.angle),
                paired.pushed[0] / paired.m,
                -paired.pushed[1] / paired.m,
              ];
            }
          } else {
            if (p < 0.18 || uGather <= 0.05) continue;
            // Unpaired back-hemisphere fill cards fade in smoothly directly along the back rim of the cylinder
            const origin: Vec3 = [
              cyl.cylCenterX + cyl.cylR * Math.sin(cyl.angle),
              cyl.pos[1] - 12,
              cyl.cylZ + cyl.cylR * Math.cos(cyl.angle) - 45,
            ];
            finalPos = [
              lerp(origin[0], choreoPos[0], uGather),
              lerp(origin[1], choreoPos[1], uGather),
              lerp(origin[2], choreoPos[2], uGather),
            ];
            finalQ = choreoQ;
            finalScale = lerp(choreoScale * 0.85, choreoScale, uGather);
            finalAlpha = smootherstep(0.05, 0.65, uGather);
          }
        }

        // 5) Smooth, Contained Tactile Hover Physics across Cylinder, Peel & Grid (zero violent snapping)
        const camZBase = Math.max(10, FOCAL_V - finalPos[2]);
        const sx = vw * 0.5 + (finalPos[0] * FOCAL_V) / camZBase;
        const sy = vh * 0.5 - (finalPos[1] * FOCAL_V) / camZBase;
        const gatherReady = smootherstep(0.05, 0.25, uGather);
        const forceWeight = lerp(0.06, 0.12, uPeel) * gatherReady;
        const liftWeight = lerp(0.45, 1.0, uPeel) * gatherReady;
        const tiltClip = (v: number) => 0.16 * Math.tanh(v / 0.16);

        if (stepDt > 0 && !reduced) {
          const f = pointerForce({ x: sx, y: sy }, pushRadius, pointer);
          card.felt[0] += (f.fx * forceWeight - card.felt[0]) * feltBlend;
          card.felt[1] += (f.fy * forceWeight - card.felt[1]) * feltBlend;
          const [fx, fy] = card.felt;

          card.offset.x = stepSpring(card.offset.x, fx, stepDt);
          card.offset.y = stepSpring(card.offset.y, fy, stepDt);

          const offSpeed = Math.hypot(card.offset.x.v, card.offset.y.v);
          const offEnergy = Math.hypot(
            offSpeed,
            0.6 * SPRING_OMEGA * Math.hypot(card.offset.x.x, card.offset.y.x),
          );
          const thrownTarget = smoothstep(0, 260, offEnergy) * liftWeight;
          card.thrown +=
            (thrownTarget - card.thrown) *
            (1 - Math.exp(-stepDt * (thrownTarget > card.thrown ? 6 : 2.5)));

          const torqueZ = (sx - pointer.x) * fy - (sy - pointer.y) * fx;
          const tx = -(card.offset.y.v * 0.003 + fy * 0.0008) * 0.40;
          const ty = -(card.offset.x.v * 0.003 + fx * 0.0008) * 0.40;
          card.turn.x = stepSpring(
            card.turn.x,
            kTurn * liftWeight * tiltClip(tx),
            stepDt,
            TURN_OMEGA,
            TURN_ZETA,
          );
          card.turn.y = stepSpring(
            card.turn.y,
            kTurn * liftWeight * tiltClip(ty),
            stepDt,
            TURN_OMEGA,
            TURN_ZETA,
          );
          card.turn.z = stepSpring(
            card.turn.z,
            kTurn * liftWeight * tiltClip(-torqueZ * 3.6e-6),
            stepDt,
            TURN_OMEGA,
            TURN_ZETA,
          );

          let hoverTarget = 0;
          if (pointer.active) {
            const dist = Math.hypot(pointer.x - sx, pointer.y - sy);
            const hoverR = 165 * sc;
            if (dist < hoverR) {
              hoverTarget = (1 - dist / hoverR) ** 2 * liftWeight;
            }
          }
          card.hoverLift += (hoverTarget - card.hoverLift) * hoverAlpha;
        }

        // Apply soft-clamped XY yield (<= 14px), clean 18px normal Z-lift, and contained ±0.16 rad 3D tilt
        const invM = camZBase / FOCAL_V;
        const offX = 14 * Math.tanh(card.offset.x.x / 14);
        const offY = 14 * Math.tanh(card.offset.y.x / 14);
        const cardNormal = rotateByQuat(finalQ, [0, 0, 1]);
        finalPos = [
          finalPos[0] + offX * invM + cardNormal[0] * card.hoverLift * 18,
          finalPos[1] - offY * invM + cardNormal[1] * card.hoverLift * 18,
          finalPos[2] + cardNormal[2] * card.hoverLift * 18,
        ];
        if (
          Math.abs(card.turn.x.x) + Math.abs(card.turn.y.x) + Math.abs(card.turn.z.x) >
          1e-4
        ) {
          finalQ = mulQuat(
            finalQ,
            quatFromEulerXYZ(
              clamp(card.turn.x.x, -0.16, 0.16),
              clamp(card.turn.y.x, -0.16, 0.16),
              clamp(card.turn.z.x, -0.16, 0.16),
            ),
          );
        }

        // Velocity-driven aero spring physics + expressive concave peel scoop + live curvy grid feel
        card.aero = stepAero(card.aero, finalPos, finalQ, dt);
        const aeroBlend = paired ? smootherstep(0.0, 0.25, uGather) : 1;
        let targetBend = paired
          ? lerp(paired.bend, card.aero.bend, aeroBlend)
          : card.aero.bend;
        let targetFlutter = paired
          ? lerp(paired.flutter, card.aero.flutter, aeroBlend)
          : card.aero.flutter;
        let targetAxis = paired
          ? lerp(paired.axis, card.aero.axis, aeroBlend)
          : card.aero.axis;
        const targetPhase = paired
          ? lerp(paired.phase, card.aero.phase, aeroBlend)
          : card.aero.phase;

        // Clamp gather bend to <= 0.28 so cards never curl into neighbors while slotting into the cylinder
        if (uGather < 0.9999) {
          targetBend = clamp(targetBend, -0.28, 0.28);
        }

        // Concave paper scoop in peel flight (0.80 * arcWave)
        if (arcWave > 1e-4) {
          targetBend += 0.80 * arcWave;
          targetFlutter += 0.026 * arcWave;
          targetAxis = lerp(targetAxis, 0.25, arcWave * 0.9);
        }

        // Traveling distribution wave + subtle permanent living paper curve + reactive hover bend
        const gridAlive = smootherstep(0.55, 1.0, uPeel);
        const livingCurve =
          (0.10 +
            0.04 *
              Math.sin(choreoTime * 1.0 + card.row * 0.75 + card.col * 0.55)) *
          gridAlive;
        const rowWaveBend = 0.24 * Math.sin(wavePhase) * settleRipple + livingCurve;
        targetBend += rowWaveBend + 0.18 * card.hoverLift + card.thrown * 0.18;
        targetFlutter += 0.008 * gridAlive + card.thrown * 0.010;

        const [cBend, cFlutter] = clampCurvature(
          targetBend,
          targetFlutter,
          CARD_ASPECT,
          1,
        );
        if (!card.smooth || dt <= 0) {
          card.smooth = {
            bend: cBend,
            flutter: cFlutter,
            axis: targetAxis,
            phase: targetPhase,
          };
        } else {
          const alpha = 1 - Math.exp(-Math.min(dt, 0.1) / PAPER_FOLLOW_TAU);
          card.smooth = {
            bend: card.smooth.bend + (cBend - card.smooth.bend) * alpha,
            flutter: card.smooth.flutter + (cFlutter - card.smooth.flutter) * alpha,
            axis: card.smooth.axis + wrapHalfPi(targetAxis - card.smooth.axis) * alpha,
            phase: card.smooth.phase + wrapPi(targetPhase - card.smooth.phase) * alpha,
          };
        }

        let sortLayer = 0;
        if (uPeel <= 0.001 && Math.cos(cyl.angle) > -0.15) {
          sortLayer = 1; // Front-hemisphere cylinder cards always stay cleanly in front of back-right peeling cards
        } else if (uPeel > 0.7 && card.hoverLift > 0.15) {
          sortLayer = 2; // Hovered grid card biased forward so it never clips adjacent cards
        }

        out.push({
          picture,
          worldAt: finalPos,
          q: finalQ,
          bend: card.smooth.bend,
          axis: card.smooth.axis,
          flutter: card.smooth.flutter,
          phase: card.smooth.phase,
          scale: finalScale,
          alpha: finalAlpha,
          corner: cornerRadius * smootherstep(0.05, 0.3, uGather),
          depth: finalPos[2],
          sortLayer,
          tube,
          way,
        });
      }

      out.sort((a, b) => a.sortLayer - b.sortLayer || a.depth - b.depth);
      return out;
    };

    // ─── Pointer Tracking ────────────────────────────────────────────────────
    const pointer: PointerState = { x: 0, y: 0, vx: 0, vy: 0, active: false };
    let prevPtr: { x: number; y: number } | null = null;
    const rawPtr = { x: 0, y: 0, active: false };

    const onPointerMove = (e: PointerEvent) => {
      const rect = canvas.getBoundingClientRect();
      rawPtr.x = e.clientX - rect.left;
      rawPtr.y = e.clientY - rect.top;
      rawPtr.active = true;
    };
    const onPointerLeave = () => {
      rawPtr.active = false;
    };
    const onPointerDown = (e: PointerEvent) => {
      const rect = canvas.getBoundingClientRect();
      const px = e.clientX - rect.left;
      const py = e.clientY - rect.top;
      for (const s of sheets) {
        const p = poseOf(s, 0);
        const sx = frame.width / 2 + p.x;
        const sy = frame.height / 2 + p.y;
        const dx = sx - px;
        const dy = sy - py;
        const dist = Math.hypot(dx, dy);
        if (dist < 420 && dist > 1) {
          const impulse = (1 - dist / 420) ** 2 * 950;
          s.offset.x.v += (dx / dist) * impulse;
          s.offset.y.v += (dy / dist) * impulse;
        }
      }
    };

    // ─── WebGL Renderer Setup ────────────────────────────────────────────────
    const gl =
      (canvas.getContext("webgl2", {
        alpha: false,
        antialias: false,
        powerPreference: "high-performance",
      }) as WebGLRenderingContext | null) ||
      (canvas.getContext("webgl", {
        alpha: false,
        antialias: false,
        powerPreference: "high-performance",
      }) as WebGLRenderingContext | null);

    let cleanupRenderer: (() => void) | null = null;
    let renderFrame: ((dt: number) => void) | null = null;

    if (gl) {
      const isWebGL2 =
        typeof WebGL2RenderingContext !== "undefined" &&
        gl instanceof WebGL2RenderingContext;
      const hasDerivatives = isWebGL2 || !!gl.getExtension("OES_standard_derivatives");

      const cardProg = createProgram(
        gl,
        buildCardVertShader(isWebGL2),
        buildCardFragShader(isWebGL2, hasDerivatives),
      );
      const halfOptProg = createProgram(
        gl,
        FULLSCREEN_VERT,
        buildOpticalFragShader(true),
      );
      const fullOptProg = createProgram(
        gl,
        FULLSCREEN_VERT,
        buildOpticalFragShader(false),
      );
      const wakeProg = createProgram(gl, FULLSCREEN_VERT, WAKE_FRAG_SHADER);

      if (cardProg && halfOptProg && fullOptProg) {
        const plane = buildSubdividedPlane(28);
        const posBuf = gl.createBuffer();
        gl.bindBuffer(gl.ARRAY_BUFFER, posBuf);
        gl.bufferData(gl.ARRAY_BUFFER, plane.verts, gl.STATIC_DRAW);

        const uvBuf = gl.createBuffer();
        gl.bindBuffer(gl.ARRAY_BUFFER, uvBuf);
        gl.bufferData(gl.ARRAY_BUFFER, plane.uvs, gl.STATIC_DRAW);

        const idxBuf = gl.createBuffer();
        gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, idxBuf);
        gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, plane.indices, gl.STATIC_DRAW);

        const quadBuf = gl.createBuffer();
        gl.bindBuffer(gl.ARRAY_BUFFER, quadBuf);
        gl.bufferData(
          gl.ARRAY_BUFFER,
          new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]),
          gl.STATIC_DRAW,
        );

        const atlasTex = gl.createTexture();
        gl.bindTexture(gl.TEXTURE_2D, atlasTex);
        gl.texImage2D(
          gl.TEXTURE_2D,
          0,
          gl.RGBA,
          gl.RGBA,
          gl.UNSIGNED_BYTE,
          atlasCanvas,
        );
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        gl.texParameteri(
          gl.TEXTURE_2D,
          gl.TEXTURE_MIN_FILTER,
          gl.LINEAR_MIPMAP_LINEAR,
        );
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
        const aniso =
          gl.getExtension("EXT_texture_filter_anisotropic") ||
          gl.getExtension("MOZ_EXT_texture_filter_anisotropic") ||
          gl.getExtension("WEBKIT_EXT_texture_filter_anisotropic");
        if (aniso) {
          const maxAniso = gl.getParameter(aniso.MAX_TEXTURE_MAX_ANISOTROPY_EXT) || 4;
          gl.texParameterf(
            gl.TEXTURE_2D,
            aniso.TEXTURE_MAX_ANISOTROPY_EXT,
            Math.min(8, maxAniso),
          );
        }
        gl.generateMipmap(gl.TEXTURE_2D);

        const dummyTex = gl.createTexture();
        gl.bindTexture(gl.TEXTURE_2D, dummyTex);
        gl.texImage2D(
          gl.TEXTURE_2D,
          0,
          gl.RGBA,
          1,
          1,
          0,
          gl.RGBA,
          gl.UNSIGNED_BYTE,
          new Uint8Array([0, 0, 0, 0]),
        );

        // Pass 1 FBO (sheets) + Pass 2a FBO (halfRays)
        let sheetsFbo: WebGLFramebuffer | null = null;
        let sheetsTex: WebGLTexture | null = null;
        let sheetsDepth: WebGLRenderbuffer | null = null;
        let sheetsW = 0;
        let sheetsH = 0;

        let halfFbo: WebGLFramebuffer | null = null;
        let halfTex: WebGLTexture | null = null;
        let halfW = 0;
        let halfH = 0;

        const createColorFbo = (w: number, h: number) => {
          const tex = gl.createTexture()!;
          gl.bindTexture(gl.TEXTURE_2D, tex);
          gl.texImage2D(
            gl.TEXTURE_2D,
            0,
            gl.RGBA,
            w,
            h,
            0,
            gl.RGBA,
            gl.UNSIGNED_BYTE,
            null,
          );
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);

          const fbo = gl.createFramebuffer()!;
          gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
          gl.framebufferTexture2D(
            gl.FRAMEBUFFER,
            gl.COLOR_ATTACHMENT0,
            gl.TEXTURE_2D,
            tex,
            0,
          );
          gl.bindFramebuffer(gl.FRAMEBUFFER, null);
          return { fbo, tex };
        };

        const ensureMainFbos = (w: number, h: number) => {
          if (!sheetsFbo || sheetsW !== w || sheetsH !== h) {
            if (sheetsTex) gl.deleteTexture(sheetsTex);
            if (sheetsDepth) gl.deleteRenderbuffer(sheetsDepth);
            if (sheetsFbo) gl.deleteFramebuffer(sheetsFbo);
            sheetsW = w;
            sheetsH = h;
            const res = createColorFbo(w, h);
            sheetsFbo = res.fbo;
            sheetsTex = res.tex;
            const depthRb = gl.createRenderbuffer()!;
            gl.bindRenderbuffer(gl.RENDERBUFFER, depthRb);
            gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT16, w, h);
            gl.bindFramebuffer(gl.FRAMEBUFFER, sheetsFbo);
            gl.framebufferRenderbuffer(
              gl.FRAMEBUFFER,
              gl.DEPTH_ATTACHMENT,
              gl.RENDERBUFFER,
              depthRb,
            );
            gl.bindRenderbuffer(gl.RENDERBUFFER, null);
            gl.bindFramebuffer(gl.FRAMEBUFFER, null);
            sheetsDepth = depthRb;
          }
          const hw = Math.max(1, Math.ceil(w / 2));
          const hh = Math.max(1, Math.ceil(h / 2));
          if (!halfFbo || halfW !== hw || halfH !== hh) {
            if (halfTex) gl.deleteTexture(halfTex);
            if (halfFbo) gl.deleteFramebuffer(halfFbo);
            halfW = hw;
            halfH = hh;
            const res = createColorFbo(hw, hh);
            halfFbo = res.fbo;
            halfTex = res.tex;
          }
        };

        // Optional Half-Float Fluid Wake Ping-Pong FBOs
        let wakeEnabled = false;
        let wakeInternalFormat: number = gl.RGBA;
        let wakeType: number = gl.UNSIGNED_BYTE;
        if (wakeProg) {
          if (isWebGL2 && gl.getExtension("EXT_color_buffer_float")) {
            wakeEnabled = true;
            wakeInternalFormat = (gl as WebGL2RenderingContext).RGBA16F;
            wakeType = (gl as WebGL2RenderingContext).HALF_FLOAT;
          } else {
            const hf = gl.getExtension("OES_texture_half_float");
            const hfl = gl.getExtension("OES_texture_half_float_linear");
            const cbhf = gl.getExtension("EXT_color_buffer_half_float");
            if (hf && hfl && cbhf) {
              wakeEnabled = true;
              wakeInternalFormat = gl.RGBA;
              wakeType = hf.HALF_FLOAT_OES;
            }
          }
        }

        let wakeFbos: [WebGLFramebuffer, WebGLFramebuffer] | null = null;
        let wakeTexs: [WebGLTexture, WebGLTexture] | null = null;
        let wakeW = 0;
        let wakeH = 0;
        let wakePrevPos: Vec2 | null = null;
        let wakeIdleTime = Infinity;
        let wakeLive = false;
        let wakeNose: Vec2 = [0, 0];

        const ensureWakeFbos = (w: number, h: number) => {
          if (!wakeEnabled) return;
          const m = Math.max(w, h);
          const tw = Math.max(1, Math.round((w / m) * WAKE_MAX_DIM));
          const th = Math.max(1, Math.round((h / m) * WAKE_MAX_DIM));
          if (wakeFbos && wakeW === tw && wakeH === th) return;
          if (wakeTexs) {
            gl.deleteTexture(wakeTexs[0]);
            gl.deleteTexture(wakeTexs[1]);
          }
          if (wakeFbos) {
            gl.deleteFramebuffer(wakeFbos[0]);
            gl.deleteFramebuffer(wakeFbos[1]);
          }
          wakeW = tw;
          wakeH = th;
          const makeTarget = (): [WebGLFramebuffer, WebGLTexture] => {
            const tex = gl.createTexture()!;
            gl.bindTexture(gl.TEXTURE_2D, tex);
            gl.texImage2D(
              gl.TEXTURE_2D,
              0,
              wakeInternalFormat,
              tw,
              th,
              0,
              gl.RGBA,
              wakeType,
              null,
            );
            gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
            gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
            gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
            gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
            const fbo = gl.createFramebuffer()!;
            gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
            gl.framebufferTexture2D(
              gl.FRAMEBUFFER,
              gl.COLOR_ATTACHMENT0,
              gl.TEXTURE_2D,
              tex,
              0,
            );
            gl.clearColor(0, 0, 0, 0);
            gl.clear(gl.COLOR_BUFFER_BIT);
            return [fbo, tex];
          };
          const [f0, t0] = makeTarget();
          const [f1, t1] = makeTarget();
          wakeFbos = [f0, f1];
          wakeTexs = [t0, t1];
          gl.bindFramebuffer(gl.FRAMEBUFFER, null);
        };

        const cLoc = {
          aPos: gl.getAttribLocation(cardProg, "aPos"),
          aUv: gl.getAttribLocation(cardProg, "aUv"),
          uViewport: gl.getUniformLocation(cardProg, "uViewport"),
          uRing: gl.getUniformLocation(cardProg, "uRing"),
          uAt: gl.getUniformLocation(cardProg, "uAt"),
          uQuat: gl.getUniformLocation(cardProg, "uQuat"),
          uDims: gl.getUniformLocation(cardProg, "uDims"),
          uSize: gl.getUniformLocation(cardProg, "uSize"),
          uPaper: gl.getUniformLocation(cardProg, "uPaper"),
          uTube: gl.getUniformLocation(cardProg, "uTube"),
          uWay: gl.getUniformLocation(cardProg, "uWay"),
          uDepthSlot: gl.getUniformLocation(cardProg, "uDepthSlot"),
          uAtlas: gl.getUniformLocation(cardProg, "uAtlas"),
          uAtlasOffset: gl.getUniformLocation(cardProg, "uAtlasOffset"),
          uAtlasScale: gl.getUniformLocation(cardProg, "uAtlasScale"),
          uShade: gl.getUniformLocation(cardProg, "uShade"),
          uCorner: gl.getUniformLocation(cardProg, "uCorner"),
          uAlpha: gl.getUniformLocation(cardProg, "uAlpha"),
        };

        const getOptLocs = (prog: WebGLProgram) => ({
          aPos: gl.getAttribLocation(prog, "aPos"),
          uSheets: gl.getUniformLocation(prog, "uSheets"),
          uWake: gl.getUniformLocation(prog, "uWake"),
          uHalfRays: gl.getUniformLocation(prog, "uHalfRays"),
          uHalfOn: gl.getUniformLocation(prog, "uHalfOn"),
          uStirred: gl.getUniformLocation(prog, "uStirred"),
          uNose: gl.getUniformLocation(prog, "uNose"),
          uSize: gl.getUniformLocation(prog, "uSize"),
          uCentre: gl.getUniformLocation(prog, "uCentre"),
          uRing: gl.getUniformLocation(prog, "uRing"),
          uPixel: gl.getUniformLocation(prog, "uPixel"),
          uPaper: gl.getUniformLocation(prog, "uPaper"),
          uScrollModes: gl.getUniformLocation(prog, "uScrollModes"),
        });

        const hLoc = getOptLocs(halfOptProg);
        const oLoc = getOptLocs(fullOptProg);

        const wLoc = wakeProg
          ? {
              aPos: gl.getAttribLocation(wakeProg, "aPos"),
              uField: gl.getUniformLocation(wakeProg, "uField"),
              uTexel: gl.getUniformLocation(wakeProg, "uTexel"),
              uFrame: gl.getUniformLocation(wakeProg, "uFrame"),
              uDt: gl.getUniformLocation(wakeProg, "uDt"),
              uFrom: gl.getUniformLocation(wakeProg, "uFrom"),
              uTo: gl.getUniformLocation(wakeProg, "uTo"),
              uForce: gl.getUniformLocation(wakeProg, "uForce"),
              uRadius: gl.getUniformLocation(wakeProg, "uRadius"),
              uTake: gl.getUniformLocation(wakeProg, "uTake"),
            }
          : null;

        const atlasScaleU = POSTER_W / ATLAS_W;
        const atlasScaleV = POSTER_H / ATLAS_H;
        const dims: Vec2 = [CARD_ASPECT, 1];

        const bindOptUniforms = (
          loc: ReturnType<typeof getOptLocs>,
          cw: number,
          ch: number,
          ring: { R: number; a: number },
          useHalf: boolean,
        ) => {
          gl.bindBuffer(gl.ARRAY_BUFFER, quadBuf);
          gl.enableVertexAttribArray(loc.aPos);
          gl.vertexAttribPointer(loc.aPos, 2, gl.FLOAT, false, 0, 0);

          gl.activeTexture(gl.TEXTURE0);
          gl.bindTexture(gl.TEXTURE_2D, sheetsTex);
          gl.uniform1i(loc.uSheets, 0);

          gl.activeTexture(gl.TEXTURE1);
          gl.bindTexture(
            gl.TEXTURE_2D,
            wakeLive && wakeTexs ? wakeTexs[0] : dummyTex,
          );
          gl.uniform1i(loc.uWake, 1);

          gl.activeTexture(gl.TEXTURE2);
          gl.bindTexture(gl.TEXTURE_2D, useHalf && halfTex ? halfTex : dummyTex);
          gl.uniform1i(loc.uHalfRays, 2);

          gl.uniform1f(loc.uHalfOn, useHalf ? 1 : 0);
          gl.uniform1f(loc.uStirred, wakeLive ? 1 : 0);
          gl.uniform2f(loc.uNose, wakeNose[0], wakeNose[1]);
          gl.uniform2f(loc.uSize, cw, ch);
          gl.uniform2f(loc.uCentre, cw * 0.5, ch * 0.5);
          gl.uniform2f(loc.uRing, ring.R * dpr, ring.a * dpr);
          gl.uniform1f(loc.uPixel, dpr);
          gl.uniform3f(loc.uPaper, PAPER_RGB[0], PAPER_RGB[1], PAPER_RGB[2]);
          const portalW = 1 - smootherstep(0.03, 0.34, smoothScrollP);
          gl.uniform3f(loc.uScrollModes, portalW, 0, 0);
        };

        renderFrame = (dt: number) => {
          const cw = canvas.width;
          const ch = canvas.height;
          ensureMainFbos(cw, ch);
          ensureWakeFbos(vw, vh);

          pointer.active = rawPtr.active;
          const vxRaw = prevPtr && dt > 0 ? (rawPtr.x - prevPtr.x) / dt : 0;
          const vyRaw = prevPtr && dt > 0 ? (rawPtr.y - prevPtr.y) / dt : 0;
          pointer.vx += (vxRaw - pointer.vx) * 0.35;
          pointer.vy += (vyRaw - pointer.vy) * 0.35;
          pointer.x = rawPtr.x;
          pointer.y = rawPtr.y;
          prevPtr = pointer.active ? { x: rawPtr.x, y: rawPtr.y } : null;

          if (wakeEnabled && wakeProg && wLoc && wakeFbos && wakeTexs) {
            wakeIdleTime += dt;
            let from: Vec2 = [0, 0];
            let to: Vec2 = [0, 0];
            let force: Vec2 = [0, 0];
            if (!pointer.active) {
              wakePrevPos = null;
              wakeLive = wakeIdleTime < WAKE_LIVE_TIME;
            } else {
              const cur: Vec2 = [pointer.x, vh - pointer.y];
              from = wakePrevPos ?? cur;
              to = cur;
              wakePrevPos = cur;
              wakeNose = [cur[0] * dpr, cur[1] * dpr];
              const spd = Math.hypot(pointer.vx, pointer.vy);
              if (spd >= WAKE_MIN_SPEED) {
                wakeIdleTime = 0;
                const scale = Math.min(1, WAKE_MAX_SPEED / spd);
                force = [pointer.vx * scale, -pointer.vy * scale];
                wakeLive = true;
              } else {
                wakeLive = wakeIdleTime < WAKE_LIVE_TIME;
              }
            }

            if (wakeLive) {
              gl.bindFramebuffer(gl.FRAMEBUFFER, wakeFbos[1]);
              gl.viewport(0, 0, wakeW, wakeH);
              gl.disable(gl.BLEND);
              gl.useProgram(wakeProg);
              gl.bindBuffer(gl.ARRAY_BUFFER, quadBuf);
              gl.enableVertexAttribArray(wLoc.aPos);
              gl.vertexAttribPointer(wLoc.aPos, 2, gl.FLOAT, false, 0, 0);
              gl.activeTexture(gl.TEXTURE0);
              gl.bindTexture(gl.TEXTURE_2D, wakeTexs[0]);
              gl.uniform1i(wLoc.uField, 0);
              gl.uniform2f(wLoc.uTexel, 1 / wakeW, 1 / wakeH);
              gl.uniform2f(wLoc.uFrame, vw, vh);
              gl.uniform1f(wLoc.uDt, dt);
              gl.uniform2f(wLoc.uFrom, from[0], from[1]);
              gl.uniform2f(wLoc.uTo, to[0], to[1]);
              gl.uniform2f(wLoc.uForce, force[0], force[1]);
              gl.uniform1f(wLoc.uRadius, 0.05 * Math.min(vw, vh));
              gl.uniform1f(wLoc.uTake, 1 - Math.exp(-dt * 22));
              gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);

              wakeFbos = [wakeFbos[1], wakeFbos[0]];
              wakeTexs = [wakeTexs[1], wakeTexs[0]];
            }
          }

          // Adaptive inertial scroll damping: snappy return-to-top, smooth & unhurried elsewhere
          const prevScroll = smoothScrollP;
          if (dt > 0) {
            const nearTop = targetScrollP < 0.015;
            const dampRate = nearTop ? 10.0 : 3.2;
            const sAlpha = 1 - Math.exp(-dt * dampRate);
            const maxStep = (nearTop ? 1.2 : 0.30) * dt;
            smoothScrollP += clamp(
              (targetScrollP - smoothScrollP) * sAlpha,
              -maxStep,
              maxStep,
            );
            if (targetScrollP <= 0.002 && smoothScrollP < 0.006) {
              smoothScrollP = 0;
            } else if (Math.abs(targetScrollP - smoothScrollP) < 1e-4) {
              smoothScrollP = targetScrollP;
            }
            const rawVel = (smoothScrollP - prevScroll) / dt;
            scrollVel += (rawVel - scrollVel) * (1 - Math.exp(-dt * 6.5));
          } else {
            smoothScrollP = targetScrollP;
          }
          progressCbRef.current?.(smoothScrollP);

          if (!reduced) {
            const returningToTop = targetScrollP < 0.015 && smoothScrollP <= 0.05;
            const settledAtTop = targetScrollP < 0.015 && smoothScrollP <= 0.015;
            if (settledAtTop && frozenPortalPoses) {
              frozenPortalPoses = null;
              for (const c of choreoCards) {
                c.pairedPose = null;
                c.aero = null;
                c.smooth = null;
                c.hoverLift = 0;
                c.offset = { x: { x: 0, v: 0 }, y: { x: 0, v: 0 } };
                c.turn = { x: { x: 0, v: 0 }, y: { x: 0, v: 0 }, z: { x: 0, v: 0 } };
                c.felt = [0, 0];
                c.thrown = 0;
              }
            }
            if (returningToTop || (targetScrollP < 0.015 && smoothScrollP < 0.02)) {
              // Keep center-portal fountain running continuously with zero dead zone at top
              if (wasScrolledAway) {
                wasScrolledAway = false;
                nextSpawnAt = Math.min(nextSpawnAt, simTime);
                const inTube = sheets.filter(
                  (s) => simTime - s.born < s.rail.freeAt,
                ).length;
                if (inTube < 2) {
                  const seedAges = [0.15, 0.55];
                  for (let k = inTube; k < 2; k++) {
                    sheets.push(spawnSheet(nextId++, simTime - seedAges[k]));
                  }
                }
              }
              stepSimulation(dt * 0.68, pointer);
            } else {
              // Scrolled past 0.015: freeze portal fountain and run choreography immediately
              if (!frozenPortalPoses && targetScrollP >= 0.015) capturePortalSnapshot();
              choreoTime += clamp(dt * 0.72, 0, MAX_DT);
            }
          }

          const renderCards = buildRenderCards(reduced ? 0 : dt, smoothScrollP);

          // ── Pass 1: Render 3D Cards into Transparent RGBA+Depth FBO ────────
          gl.bindFramebuffer(gl.FRAMEBUFFER, sheetsFbo);
          gl.viewport(0, 0, cw, ch);
          gl.clearColor(0, 0, 0, 0);
          gl.clearDepth(1.0);
          gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
          gl.enable(gl.BLEND);
          gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);

          const useDepth = smoothScrollP > 0.005 || frozenPortalPoses !== null;
          if (useDepth) {
            gl.enable(gl.DEPTH_TEST);
            gl.depthFunc(gl.LEQUAL);
            gl.depthMask(true);
          } else {
            gl.disable(gl.DEPTH_TEST);
          }

          const ring = ringMetrics(frame);
          const cardSize = 325 * frameScale(frame);

          gl.useProgram(cardProg);
          gl.bindBuffer(gl.ARRAY_BUFFER, posBuf);
          gl.enableVertexAttribArray(cLoc.aPos);
          gl.vertexAttribPointer(cLoc.aPos, 2, gl.FLOAT, false, 0, 0);

          gl.bindBuffer(gl.ARRAY_BUFFER, uvBuf);
          gl.enableVertexAttribArray(cLoc.aUv);
          gl.vertexAttribPointer(cLoc.aUv, 2, gl.FLOAT, false, 0, 0);
          gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, idxBuf);

          gl.activeTexture(gl.TEXTURE0);
          gl.bindTexture(gl.TEXTURE_2D, atlasTex);
          gl.uniform1i(cLoc.uAtlas, 0);
          gl.uniform2f(cLoc.uViewport, vw, vh);
          gl.uniform3f(
            cLoc.uRing,
            ring.R / RING_SCALE,
            ring.a / RING_SCALE,
            FOCAL_V - FOCAL_V / RING_SCALE,
          );
          gl.uniform2f(cLoc.uDims, dims[0], dims[1]);
          gl.uniform2f(cLoc.uAtlasScale, atlasScaleU, atlasScaleV);
          gl.uniform1f(cLoc.uShade, 0.3);

          const totalSlots = Math.max(renderCards.length, 1);
          for (let i = 0; i < renderCards.length; i++) {
            const p = renderCards[i];
            gl.uniform2f(cLoc.uDepthSlot, i, totalSlots);
            const col = p.picture % 4;
            const row = Math.floor(p.picture / 4);
            gl.uniform2f(
              cLoc.uAtlasOffset,
              (col * CELL_W) / ATLAS_W,
              (row * CELL_H) / ATLAS_H,
            );
            gl.uniform1f(cLoc.uSize, cardSize * p.scale);
            gl.uniform3f(cLoc.uAt, p.worldAt[0], p.worldAt[1], p.worldAt[2]);
            gl.uniform4f(cLoc.uQuat, p.q[0], p.q[1], p.q[2], p.q[3]);
            gl.uniform4f(cLoc.uPaper, p.bend, p.axis, p.flutter, p.phase);
            gl.uniform4f(cLoc.uTube, p.tube[0], p.tube[1], p.tube[2], p.tube[3]);
            gl.uniform4f(cLoc.uWay, p.way[0], p.way[1], p.way[2], p.way[3]);
            gl.uniform1f(cLoc.uCorner, p.corner);
            gl.uniform1f(cLoc.uAlpha, p.alpha);

            gl.drawElements(
              gl.TRIANGLES,
              plane.indices.length,
              gl.UNSIGNED_SHORT,
              0,
            );
          }
          if (useDepth) {
            gl.disable(gl.DEPTH_TEST);
          }

          // ── Pass 2a: Half-Resolution 32-Tap Prismatic Ray Pass ─────────────
          gl.bindFramebuffer(gl.FRAMEBUFFER, halfFbo);
          gl.viewport(0, 0, halfW, halfH);
          gl.disable(gl.BLEND);
          gl.useProgram(halfOptProg);
          bindOptUniforms(hLoc, cw, ch, ring, false);
          gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);

          // ── Pass 2b: Full-Resolution Optical Composite ─────────────────────
          gl.bindFramebuffer(gl.FRAMEBUFFER, null);
          gl.viewport(0, 0, cw, ch);
          gl.disable(gl.BLEND);
          gl.useProgram(fullOptProg);
          bindOptUniforms(oLoc, cw, ch, ring, true);
          gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
        };

        cleanupRenderer = () => {
          gl.deleteTexture(atlasTex);
          gl.deleteTexture(dummyTex);
          if (sheetsTex) gl.deleteTexture(sheetsTex);
          if (sheetsDepth) gl.deleteRenderbuffer(sheetsDepth);
          if (sheetsFbo) gl.deleteFramebuffer(sheetsFbo);
          if (halfTex) gl.deleteTexture(halfTex);
          if (halfFbo) gl.deleteFramebuffer(halfFbo);
          if (wakeTexs) {
            gl.deleteTexture(wakeTexs[0]);
            gl.deleteTexture(wakeTexs[1]);
          }
          if (wakeFbos) {
            gl.deleteFramebuffer(wakeFbos[0]);
            gl.deleteFramebuffer(wakeFbos[1]);
          }
          gl.deleteBuffer(posBuf);
          gl.deleteBuffer(uvBuf);
          gl.deleteBuffer(idxBuf);
          gl.deleteBuffer(quadBuf);
          gl.deleteProgram(cardProg);
          gl.deleteProgram(halfOptProg);
          gl.deleteProgram(fullOptProg);
          if (wakeProg) gl.deleteProgram(wakeProg);
        };
      }
    }

    // ─── Canvas 2D Fallback (Zero per-frame ctx.filter) ──────────────────────
    if (!renderFrame) {
      const ctx = canvas.getContext("2d");
      if (!ctx) return;

      renderFrame = (dt: number) => {
        if (!reduced) {
          stepSimulation(dt, pointer);
        }
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.fillStyle = "#f5f5f7";
        ctx.fillRect(0, 0, vw, vh);

        const poses = sheets.map((s) => poseOf(s, 0));
        poses.sort((a, b) => a.depth - b.depth);
        const cardSize = 325 * frameScale(frame);

        for (const p of poses) {
          const w = cardSize * CARD_ASPECT * p.m;
          const h = cardSize * p.m;
          const col = p.picture % 4;
          const row = Math.floor(p.picture / 4);
          ctx.save();
          ctx.translate(vw / 2 + p.x, vh / 2 + p.y);
          ctx.rotate(p.angle + p.roll);
          ctx.globalAlpha = p.wrapped ? smoothstep(-50, 80, p.s) : 1;
          ctx.drawImage(
            atlasCanvas,
            col * CELL_W,
            row * CELL_H,
            POSTER_W,
            POSTER_H,
            -w / 2,
            -h / 2,
            w,
            h,
          );
          ctx.restore();
        }
      };
    }

    const resize = () => {
      dpr = Math.min(window.devicePixelRatio || 1, 1.75);
      vw = Math.max(1, canvas.clientWidth);
      vh = Math.max(1, canvas.clientHeight);
      canvas.width = Math.max(1, Math.round(vw * dpr));
      canvas.height = Math.max(1, Math.round(vh * dpr));
      frame = { width: vw, height: vh };
      spawnInterval = avgLife() / getTargetCount();
      if (choreoCards.length !== (vw < 700 ? 20 : 30)) {
        choreoCards = buildChoreoCards();
      }
      targetScrollP = getScrollProgress();
      for (const s of sheets) {
        const age = simTime - s.born;
        const oldRail = s.rail;
        s.rail = buildRail(s.n, frame, CARD_ASPECT);
        const mappedAge =
          age < oldRail.freeAt
            ? (age / Math.max(oldRail.freeAt, 1e-4)) * s.rail.freeAt
            : s.rail.freeAt +
              ((age - oldRail.freeAt) /
                Math.max(oldRail.life - oldRail.freeAt, 1e-4)) *
                (s.rail.life - s.rail.freeAt);
        s.born = simTime - mappedAge;
      }
    };
    resize();

    const ro = new ResizeObserver(resize);
    ro.observe(canvas);

    let lastTime = performance.now();
    const loop = (now: number) => {
      if (!hidden && renderFrame) {
        const dt = clamp((now - lastTime) / 1000, 0, MAX_DT);
        lastTime = now;
        renderFrame(dt);
        raf = requestAnimationFrame(loop);
      }
    };

    const onVisibilityChange = () => {
      hidden = document.hidden;
      if (!hidden && !reduced) {
        lastTime = performance.now();
        cancelAnimationFrame(raf);
        raf = requestAnimationFrame(loop);
      }
    };

    window.addEventListener("pointermove", onPointerMove, { passive: true });
    window.addEventListener("pointerleave", onPointerLeave, { passive: true });
    window.addEventListener("pointerdown", onPointerDown, { passive: true });
    window.addEventListener("scroll", onScroll, { passive: true });
    document.addEventListener("visibilitychange", onVisibilityChange);

    if (reduced) {
      renderFrame(0);
    } else {
      raf = requestAnimationFrame(loop);
    }

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerleave", onPointerLeave);
      window.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("scroll", onScroll);
      document.removeEventListener("visibilitychange", onVisibilityChange);
      cleanupRenderer?.();
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      aria-label="Poster cards emerging from a 3D portal at the centre of the screen"
      role="img"
      className="absolute inset-0 h-full w-full"
    >
      Poster cards emerging outward from the centre.
    </canvas>
  );
}
