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
export const TRACK_END = 3.72;
export const CATEGORY_START = 1.5;
export const CATEGORY_STEP = 0.23;
const rowDistance = (row: number, width: number) =>
  (row % 2 === 0 ? 2.65 : -2.65) * (width < 768 ? 0.55 : 1);
const FEED_START = 1.14;
const FEED_INTERVAL = 0.021;
const FEED_DURATION = 0.118;
const SLOT_ANGLE = Math.PI / 6;
// Preview poses use the width of the artwork pane as their unit.
function presetPose(kind: number, i: number, t: number) {
  const pose = (x: number, y: number, z: number, h: number, q: Quat = [0, 0, 0, 1]) =>
    ({ at: [x, y, z] as Vec3, h, q });
  const a = i * Math.PI / 6 + t * 1.6;
  switch (kind) {
    case 0: {
      // One slot passes the left edge per arrival. Integrate a smooth
      // change in angular speed only after the last poster has joined.
      const p = CATEGORY_START + t * CATEGORY_STEP;
      const join = FEED_START + FEED_DURATION + i * FEED_INTERVAL;
      const lastJoin = FEED_START + FEED_DURATION + 11 * FEED_INTERVAL;
      const coast = clamp((p - lastJoin) / 0.08, 0, 1);
      const easedTime = 0.08 * coast ** 3 * (1 - coast / 2) + Math.max(0, p - lastJoin - 0.08);
      const angle = -1.22 + SLOT_ANGLE * (p - join - easedTime) / FEED_INTERVAL
        + 1.6 * easedTime / CATEGORY_STEP;
      const tilt = quatFromRotVec([0.155, 0, 0.135]);
      const at = rotateByQuat(tilt, [0.46 * Math.sin(angle), 0, 0.46 * Math.cos(angle)]);
      return pose(...at, 0.285, mulQuat(tilt, quatFromRotVec([0, angle, 0])));
    }
    case 1: {
      // Two concentric counter-rotating radial rings with airy Premotio spacing
      const inner = i >= 12;
      const angle = inner ? -a + 0.26 : a;
      const r = inner ? 0.21 : 0.43;
      return pose(
        r * Math.sin(angle),
        r * Math.cos(angle),
        inner ? 0.08 : 0,
        inner ? 0.185 : 0.275,
        quatFromEulerXYZ(0.11, 0.10, -angle + 0.28),
      );
    }
    case 2: {
      // Hero-scale 3-column editorial grid with alternating vertical column glides
      const col = (i % 3) - 1;
      const row = Math.floor(i / 3);
      const dir = col === 0 ? -1 : 1;
      const y = (1.5 - row) * 1.38 + dir * t * 0.92;
      return pose(col * 0.92, y, 0, 1.28);
    }
    case 3: {
      // Giant cylindrical vertical rolling drum with flush adjacent cards wrapping over the lip
      const slotOffset = i - 4.5 + t * 2.35;
      const arcAngle = slotOffset * 0.88;
      const vis = 1 - smoothstep(Math.PI * 0.48, Math.PI * 0.72, Math.abs(arcAngle));
      const drumR = 1.48;
      return pose(
        0,
        drumR * Math.sin(arcAngle),
        0.28 * (Math.cos(arcAngle) - 1),
        1.42 * vis,
        quatFromRotVec([-arcAngle * 0.85, 0, 0]),
      );
    }
    case 4: {
      // Deep 3D multi-depth starfield spread across the entire artwork pane
      const hashX = ((Math.sin(i * 127.1 + 31.7) * 43758.5453) % 1 + 1) % 1;
      const hashY = ((Math.sin(i * 269.5 + 183.3) * 43758.5453) % 1 + 1) % 1;
      const px = (hashX * 2 - 1) * 0.62;
      const py = (hashY * 2 - 1) * 0.68;
      const rawPhase = ((i / 36) + t * 0.52) % 1;
      const depthPhase = rawPhase < 0 ? rawPhase + 1 : rawPhase;
      const spread = lerp(0.84, 1.14, depthPhase);
      const depthScale = lerp(0.10, 0.50, depthPhase * depthPhase);
      const edgeFade = smoothstep(0.0, 0.14, depthPhase) * (1 - smoothstep(0.84, 1.0, depthPhase));
      return pose(
        px * spread,
        py * spread,
        lerp(-1.15, 0.35, depthPhase),
        depthScale * edgeFade,
      );
    }
    case 5: {
      // Telescopic concentric nested posters peeling outward in crisp Z-layers
      const progress = i - 3.0 - t * 3.1;
      const u = clamp((progress + 2.6) / 3.8, 0, 1);
      const h = 1.54 * Math.pow(u, 1.32) * (1 - smoothstep(0.92, 1.0, u));
      return pose(0, 0, -progress * 0.09, h);
    }
    default: {
      // Centered horizontal ribbon trail of upright posters sweeping across the pane
      const norm = (i - 5.5) / 5.5;
      const wave = t * 2.8 - i * 0.34;
      const x = norm * 0.48 + 0.08 * Math.sin(wave);
      const y = 0.08 + 0.14 * Math.sin(wave * 0.85) - Math.abs(norm) * 0.05;
      return pose(x, y, -i * 0.024, 0.56 - Math.abs(norm) * 0.06);
    }
  }
}

const FOCAL_V = 1000;
const PEEL_START = 0.31;
const PEEL_SWEEP = 0.29;
const GATHER_START = 0.05;
const PRE_PEEL_ROT = 3.05;
const GRID_GUTTER = 1.095;
const GRID_PITCH = -1.01;
const GRID_ROLL = 0.50;
const GRID_DEPTH = 0.41;
const RELEASE_ANGLE = 1.98;
const gridHeight = (w: number, h: number) =>
  w < 768 ? Math.min(w * 0.45, h * 0.31) : Math.max(h * 0.315, w * 0.132);
const GOLDEN_ANGLE = Math.PI * (3 - Math.sqrt(5));
const POWER_EXP = 0.6;
const POWER_SHIFT = 0.35;
const RING_SCALE = 0.55;
const NEAR_RANGE: Vec2 = [0.7, 1.2];
const EXIT_ANGLE = (50 * Math.PI) / 180;
const CARD_ASPECT = 0.68; // tall portrait editorial posters (stays portrait under 3D slope foreshortening)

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

// Velocity-driven paper bend & flutter constants
const AERO_FULL_SPEED = 2200;
const AERO_BEND = 1.25;
const AERO_FLUTTER = 0.075;
const AERO_TAKES = 10;
const AERO_LETS = 5;
const AERO_SWING = 4;
const PAPER_FOLLOW_TAU = 0.13;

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
  // Soft core radius (18px) prevents sudden +/- sign flips when cursor rests near card center
  const safeDist = Math.hypot(dx, dy, 18);
  const nx = dx / safeDist;
  const ny = dy / safeDist;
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

// Pass 1: Subdivided 3D Card Mesh with Torus-Tube Wrapping + Cylindrical Paper Bend + Flutter + Per-Card Depth Slots
function buildCardVertShader(isWebGL2: boolean): string {
  const header = isWebGL2 ? "#version 300 es\n" : "";
  const attr = isWebGL2 ? "in" : "attribute";
  const vary = isWebGL2 ? "out" : "varying";
  return `${header}precision highp float;

${attr} vec2 aPos; // [-0.5, 0.5] subdivided grid
${attr} vec2 aUv;

uniform vec2 uViewport;
uniform vec3 uRing;      // (R/RING_SCALE, a/RING_SCALE, FOCAL_V - FOCAL_V/RING_SCALE)
uniform float uFlightDepth;
uniform vec3 uCarouselLens;
uniform vec2 uGridLens;
uniform vec3 uAt;        // card 3D center
uniform vec4 uQuat;      // card 3D orientation quaternion
uniform vec2 uDims;      // (widthRatio, heightRatio)
uniform float uSize;     // world size
uniform vec4 uPaper;     // (bend, axis, flutter, phase)
uniform vec4 uTube;      // (toward, along, roll, tubeSize; tubeSize <= 0 => free flight)
uniform vec4 uWay;       // (cosHeading, -sinHeading, pushedX, pushedY)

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

  // Keep camera distance in clip W so overlapping triangles share one
  // depth buffer and UVs interpolate in perspective across tilted sheets.
  const float nearZ = 10.0;
  const float farZ = ${(FOCAL_V * 12).toFixed(1)};
  float camZ = max(nearZ, ${FOCAL_V.toFixed(1)} - world.z);
  vec2 clipXY = world.xy * ${FOCAL_V.toFixed(1)} / (uViewport * 0.5);
  float clipZ = ((farZ + nearZ) * camZ - 2.0 * farZ * nearZ) / (farZ - nearZ);
  // Project the tabletop around the middle of the visible artwork pane.
  float tableW = max(0.2, 1.0 - (world.z + 300.0) * uGridLens.y);
  // Project every corner about the carousel's own optical centre.
  float carouselShift = -world.z * uCarouselLens.z;
  tableW = max(0.2, tableW + carouselShift);
  float clipW = mix(camZ, ${FOCAL_V.toFixed(1)} * tableW, uFlightDepth);
  clipXY += uCarouselLens.xy * carouselShift * ${FOCAL_V.toFixed(1)} / (uViewport * 0.5);
  clipXY.x += uGridLens.x * (tableW - carouselShift - 1.0) * uFlightDepth
            * ${FOCAL_V.toFixed(1)} / (uViewport.x * 0.5);
  gl_Position = vec4(clipXY, clipZ * (clipW / camZ), clipW);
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
  const outName = isWebGL2 ? "fragColor" : "gl_FragColor";
  const texFn = isWebGL2 ? "texture" : "texture2D";

  const edgeCode =
    isWebGL2 || hasDerivatives
      ? `
  vec2 extent = vec2(1.0, 1.0 / ${CARD_ASPECT.toFixed(3)});
  vec2 pBox = (abs(vUv - 0.5) - 0.5) * extent + uCorner;
  float sdf = length(max(pBox, 0.0)) + min(max(pBox.x, pBox.y), 0.0) - uCorner;
  float fw = max(fwidth(sdf), 1e-4);
  float aa = 1.0 - smoothstep(-fw, fw, sdf);
  float rimShade = 1.0 - 0.12 * smoothstep(-2.2 * fw, 0.0, sdf);
`
      : `
  vec2 extent = vec2(1.0, 1.0 / ${CARD_ASPECT.toFixed(3)});
  vec2 pBox = (abs(vUv - 0.5) - 0.5) * extent + uCorner;
  float sdf = length(max(pBox, 0.0)) + min(max(pBox.x, pBox.y), 0.0) - uCorner;
  float aa = 1.0 - smoothstep(-0.008, 0.002, sdf);
  float rimShade = 1.0 - 0.12 * smoothstep(-0.016, 0.0, sdf);
`;

  return `${header}precision highp float;

uniform sampler2D uAtlas;
uniform vec2 uAtlasOffset;
uniform vec2 uAtlasScale;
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
${edgeCode}
  // Directional upper-left front light
  float lit = dot(n, normalize(vec3(-0.35, 0.5, 0.8)));
  float dim = 1.0 - uShade * (1.0 - smoothstep(-0.1, 0.8, lit));

  float a = aa * uAlpha;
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
uniform vec4 uScrollModes; // portal, ring, scattering, panel progress
uniform float uTransparentBg;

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
    vec3 k = mix(spectrum(t), vec3(1.0), uScrollModes.z);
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
  float cylW = uScrollModes.y;

  // Magnifying center lens pull (fades out cleanly as cards gather into the cylinder)
  float far0 = dist / shorter;
  float pull = 0.20 * portalW * exp(-far0 * far0 / (2.0 * 0.42 * 0.42));

  // Velocity-driven pointer fluid wake flow + curl (zero blur when pointer is stationary)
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

  // Dual-zone spectral smear in portal mode + subtle optical edge softness in cylinder mode
  float x = (d - uRing.x) / max(uRing.y, 1.0);
  float near = portalW * exp(-pow((x + 1.0) / 0.6, 2.0));
  vec2 e = abs(2.0 * vUv - 1.0);
  float far = ease((max(e.x, e.y) - 0.8) / 0.2);
  float portalReach = uRing.y * near * 0.460 + shorter * far * 0.058 * portalW;

  // Subtle Premotio optical DoF softness on the outer flanks of the finned cylinder
  float cylFlank = smoothstep(0.14, 0.45, far0);
  float cylReach = shorter * 0.0115 * cylFlank * cylW;

  // Move the focus centre with the artwork pane, leaving middle rows sharp.
  float paneX = vUv.x / (1.0 - 0.5 * uScrollModes.w);
  float flank = smoothstep(0.54, 1.0, abs(2.0 * paneX - 1.0));
  float gridReach = shorter * 0.025 * flank * uScrollModes.z;
  vec2 stretch = dir * (portalReach + cylReach);
  stretch += vec2(paneX < 0.5 ? -1.0 : 1.0, 0.3 * (vUv.y - 0.5)) * gridReach;
  if (speed > 1.0) {
    vec2 way = flow / speed;
    float drawn = min(speed * 0.030, (shorter / uPixel) * 0.035) * uPixel;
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
  float drawnFar = uHalfOn * (1.0 - uTransparentBg) * smoothstep(4.0 * uPixel, 8.0 * uPixel, drawnOut);
  vec3 colour = vec3(0.0);
  vec3 cover = vec3(0.0);
  vec4 seen = vec4(0.0);
  if (drawnFar < 1.0) {
    seen = rays(uCentre + seenAt, way, drawnOut, cover);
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

  // Subtle dithering to prevent banding; smoothly transition to premultiplied transparent bg for editor dock
  float noise = fract(52.9829189 * fract(dot(gl_FragCoord.xy + 17.0, vec2(0.06711056, 0.00583715))));
  float covA = clamp(max(cover.r, max(cover.g, cover.b)), 0.0, 1.0);
  vec3 opaqueCol = colour + (noise - 0.5) / 255.0;
  gl_FragColor = vec4(mix(opaqueCol, seen.rgb, uTransparentBg), mix(1.0, covA, uTransparentBg));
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

type FrozenCard = {
  sheetRef?: Sheet;
  picture: number;
  baseWorld: Vec3;
  baseQuat: Quat;
  baseBend: number;
  baseFlutter: number;
  baseAxis: number;
  basePhase: number;
  m: number;
  tubeActive: boolean;
  s: number;
  toward: number;
  roll: number;
  angle: number;
  isFill: boolean;
  slotAngle: number;
  gatherStart: number;
  gatherDur: number;
  peelStart: number;
  peelDur: number;
  gridCol: number;
  gridRow: number;
  releaseIndex: number;
  previewSlot: number;
  // Live hover spring physics preserved seamlessly across freeze & cylinder modes
  offset: { x: Spring1D; y: Spring1D };
  felt: Vec2;
  turn: { x: Spring1D; y: Spring1D; z: Spring1D };
  thrown: number;
  curl: number;
  // Monotonically integrated wave phase & liquid paper smoother (prevents phase-jump stutter)
  wavePhase: number;
  smooth: PaperSmooth | null;
  // Un-offset base screen position & offset mask so every 120Hz substep uses live spring coords
  lastBaseScreen: Vec2;
  lastScreen: Vec2;
  lastOffsetMask: number;
  lastGather: number;
};

type DrawCard = {
  picture: number;
  worldAt: Vec3;
  q: Quat;
  bend: number;
  axis: number;
  flutter: number;
  phase: number;
  size: number;
  corner: number;
  alpha: number;
  depth: number;
  flightDepth?: number;
  carouselLens?: number;
  sheetId?: number;
  onRing?: boolean;
  tube: [number, number, number, number];
  way: [number, number, number, number];
};

export type CanvasHeroProps = {
  onScrollProgress?: (progress: number) => void;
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
    const getTargetCount = () => (vw < 700 ? 10 : 16);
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
        phase: s.phase + simTime * 7.5,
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

      // Combine wind-table bend/flutter with organic wave and velocity-driven aero curl
      const organicWave =
        Math.sin(s.phase * 1.3 + simTime * 1.65 + u * 5.2) *
        0.42 *
        smoothstep(0, 0.25, u);
      let bend = (1.65 * fl.press + organicWave) * (1 - thrown) + 1.65 * thrown;
      let flutter =
        0.064 * Math.max(fl.rush, 0.35 * smoothstep(0, 0.25, u)) +
        0.062 * thrown;
      let axis = s.curl;
      let phase = s.phase + simTime * 7.5;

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

    // ─── Scroll-Driven Freeze + Inner-to-Outer Finned Cylinder Choreography ──
    const track = canvas.closest<HTMLElement>("[data-hero-track]") ?? document.documentElement;
    const getScrollProgress = () => {
      const distance = Math.max(1, track.offsetHeight - canvas.clientHeight);
      return clamp(-track.getBoundingClientRect().top / distance, 0, 1) * TRACK_END;
    };

    let targetScrollP = getScrollProgress();
    let smoothScrollP = targetScrollP;
    let frozenCards: FrozenCard[] | null = null;
    let portalTimeScale = smoothScrollP < 0.045 ? 1 : 0;

    // Keep pairwise occlusion until the projected sheets separate. Reordering
    // by centre Z alone lets an entire face pop through a neighbouring sheet.
    const previousLayers = new Map<number, number>();
    let contacts = new Set<number>();
    let lastPoseProgress: number | undefined;
    const separated = (polygon: Vec2[], other: Vec2[], margin: number) => {
      for (let k = 0; k < 4; k++) {
        const [x, y] = polygon[k];
        const [x2, y2] = polygon[(k + 1) % 4];
        const nx = y2 - y, ny = x - x2;
        const gap = margin * Math.hypot(nx, ny);
        let low = Infinity, high = -Infinity, otherLow = Infinity, otherHigh = -Infinity;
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
    };
    const orderSheets = (cards: DrawCard[], p: number, ranks?: Map<number, number>) => {
      cards.sort((a, b) => ranks
        ? (ranks.get(a.sheetId!) ?? 0) - (ranks.get(b.sheetId!) ?? 0)
        : b.depth - a.depth);
      if (p >= 0.79) {
        previousLayers.clear();
        contacts.clear();
        return cards.reverse();
      }
      const lens = gridLens(p);
      const bounds = cards.map(card => {
        const right = rotateByQuat(card.q, [card.size * CARD_ASPECT / 2, 0, 0]);
        const up = rotateByQuat(card.q, [0, card.size / 2, 0]);
        const [cx, cy, cz] = card.worldAt;
        const flight = card.flightDepth ?? 0;
        const corners: Vec2[] = [];
        let left = Infinity, bottom = Infinity, top = -Infinity, end = -Infinity;
        for (let i = -1; i <= 1; i += 2) {
          for (let j = -1; j <= 1; j += 2) {
            const z = cz + right[2] * i + up[2] * j;
            const shift = (z + 300) * lens * flight;
            const w = Math.max(0.2, 1 - z / FOCAL_V * (1 - flight) - shift);
            const x = (cx + right[0] * i + up[0] * j + (vw < 768 ? 0 : vw / 4) * shift) / w;
            const y = (cy + right[1] * i + up[1] * j) / w;
            corners.push([x, y]);
            left = Math.min(left, x);
            end = Math.max(end, x);
            bottom = Math.min(bottom, y);
            top = Math.max(top, y);
          }
        }
        const pad = 1 + card.size * Math.min(0.08, Math.abs(card.bend) * 0.05 + Math.abs(card.flutter));
        [corners[2], corners[3]] = [corners[3], corners[2]];
        return { corners, pad, left: left - pad, right: end + pad, bottom: bottom - pad, top: top + pad };
      });
      // Constraints follow the previous frame's total order, so they cannot cycle.
      const nextContacts = new Set<number>();
      const behind = cards.map((): number[] => []);
      const pending = new Int32Array(cards.length);
      for (let i = 0; i < cards.length; i++) {
        const a = bounds[i];
        const rank = previousLayers.get(cards[i].sheetId!);
        if (!cards[i].alpha) continue;
        for (let j = i + 1; j < cards.length; j++) {
          // Radial sheets do not intersect. Their order must follow the
          // rotating cylinder, not the previous frame's screen overlap.
          if (cards[i].onRing && cards[j].onRing) continue;
          const b = bounds[j];
          if (a.right < b.left || b.right < a.left || a.top < b.bottom || b.top < a.bottom) continue;
          const margin = a.pad + b.pad;
          if (!cards[j].alpha || separated(a.corners, b.corners, margin) ||
              separated(b.corners, a.corners, margin)) continue;
          const id = cards[i].sheetId!, peer = cards[j].sheetId!;
          const key = Math.min(id, peer) * cards.length + Math.max(id, peer);
          nextContacts.add(key);
          // At first contact use current depth, then keep it until separation.
          const other = previousLayers.get(peer);
          if (!contacts.has(key) || other === undefined || rank === undefined) continue;
          const front = rank < other ? i : j;
          const back = front === i ? j : i;
          behind[front].push(back);
          pending[back]++;
        }
      }
      contacts = nextContacts;
      previousLayers.clear();
      const ordered: DrawCard[] = [];
      while (ordered.length < cards.length) {
        const i = pending.indexOf(0);
        if (i < 0) return cards.reverse();
        pending[i] = -1;
        for (const j of behind[i]) pending[j]--;
        const card = cards[i];
        previousLayers.set(card.sheetId!, ordered.length);
        ordered.push(card);
      }
      // Keep the nearer spoke in front until the gap between the last two
      // crosses the camera axis. Starting the fold alone doesn't separate them.
      const last = cards.length - 1;
      if (p > 0.485 && frozenCards && nextContacts.has((last - 1) * cards.length + last)) {
        const finalSheet = frozenCards.find(c => c.releaseIndex === last)!;
        const penultimate = frozenCards.find(c => c.releaseIndex === last - 1)!;
        const middle = (finalSheet.peelStart + penultimate.peelStart) / 2;
        const crossed = p >= middle - RELEASE_ANGLE * PEEL_SWEEP / (2 * Math.PI);
        const front = previousLayers.get(last)!;
        const neighbour = previousLayers.get(last - 1)!;
        if ((neighbour < front) === crossed) {
          const from = Math.min(front, neighbour);
          const to = Math.max(front, neighbour);
          const [card] = ordered.splice(from, 1);
          ordered.splice(to, 0, card);
          for (let i = from; i <= to; i++) previousLayers.set(ordered[i].sheetId!, i);
        }
      }
      return ordered.reverse();
    };

    // Match the slot schedule in both scroll directions.

    const ringRotation = (p: number) => {
      // Meet the release sweep at its angular speed without a stop.
      const duration = PEEL_START - GATHER_START;
      const t = clamp((p - GATHER_START) / duration, 0, 1);
      const endSlope = duration * 2 * Math.PI / PEEL_SWEEP;
      const preRot = PRE_PEEL_ROT * smoothstep(0, 1, t) + endSlope * t * t * (t - 1);
      const peelRot = clamp((p - PEEL_START) / PEEL_SWEEP, 0, 1) * Math.PI * 2;

      return preRot + peelRot;
    };

    const capturePortalSnapshot = () => {
      contacts.clear();
      previousLayers.clear();
      lastPoseProgress = undefined;
      // Snapshot every live portal card with its exact pose & live spring physics
      const rawEntries = sheets.map((s) => {
        const p = poseOf(s, 0);
        // Strip current spring offset from baseWorld so offset stays cleanly additive & elastic
        const baseX = p.x - s.offset.x.x;
        const baseY = p.y - s.offset.y.x;
        // Match cylinder theta convention: 0 = front/bottom (+Y screen), +pi/2 = right, pi = back/top (-Y screen)
        const az = Math.atan2(baseX, baseY);
        const dist = Math.hypot(baseX, baseY);
        return { s, p, baseX, baseY, az, dist };
      });

      const slotCount = Math.max(vw < 768 ? 32 : 48, rawEntries.length);
      const slotAngles = Array.from(
        { length: slotCount },
        (_, i) => (i / slotCount) * Math.PI * 2,
      );

      // Sort live cards strictly by cyclic azimuth so angular lanes NEVER cross
      rawEntries.sort((a, b) => a.az - b.az);

      // Choose global cyclic shift minimizing angular distance to evenly spaced cylinder slots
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

        // Stagger arrivals while the ring rotates.
        const distNorm = clamp(e.dist / maxDist, 0, 1);
        const gatherStart = lerp(0.05, 0.094, Math.pow(distNorm, 0.85));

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
          gatherDur: 0.18,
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
          lastBaseScreen: [frame.width / 2 + e.baseX, frame.height / 2 + e.baseY],
          lastScreen: [frame.width / 2 + e.p.x, frame.height / 2 + e.p.y],
          lastOffsetMask: 1,
          lastGather: 0,
        });
      }

      // Extra cylinder cards glide smoothly inward from off-screen along their EXACT radial spoke & cylinder Z-plane
      // so back-arc cards stay behind front-arc cards with ZERO Z-plane crossing or on-screen pop-in during gather
      const initR = clamp(Math.min(vw, vh) * 0.255, 112, 420);
      const initTilt = 0.32;
      const initSinTilt = Math.sin(initTilt);
      const initCosTilt = Math.cos(initTilt);
      const initCz = -70;
      const initCy = -vh * 0.03;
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
        const farRoll = ((fillIdx % 2 === 0 ? 1 : -1) * (0.18 + (fillIdx % 3) * 0.08));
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
          gatherStart: 0.055 + (fillIdx % 8) * 0.005,
          gatherDur: 0.18,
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
          lastBaseScreen: [frame.width / 2 + farX, frame.height / 2 + farY],
          lastScreen: [frame.width / 2 + farX, frame.height / 2 + farY],
          lastOffsetMask: 1,
          lastGather: 0,
        });
        fillIdx++;
      }

      // One revolution feeds the grid through a single point on the rear-right rim.
      // Adjacent sheets stay one slot apart until their own departure.
      const turn = Math.PI * 2;
      const distanceToRim = (card: FrozenCard) =>
        (RELEASE_ANGLE - PRE_PEEL_ROT - card.slotAngle + 2 * turn) % turn;
      const ordered = [...cards].sort((a, b) => distanceToRim(a) - distanceToRim(b));

      // Select only cells covered by the final camera, then fill back to front.
      // Each cell belongs to one existing sheet, including at the panel edges.
      const q = mulQuat(quatFromRotVec([GRID_PITCH, -0.08, 0]), quatFromRotVec([0, 0, GRID_ROLL]));
      const step = gridHeight(vw, vh) * GRID_GUTTER;
      const halfWidth = vw * (vw < 768 ? 0.5 : 0.25);
      const cells: { col: number; row: number; distance: number }[] = [];
      for (let row = -10; row <= 10; row++) {
        for (let col = -12; col <= 12; col++) {
          const [x, y, z] = rotateByQuat(q, [col * step * CARD_ASPECT, -row * step, 0]);
          const w = 1 - z * GRID_DEPTH / vh;
          if (w < 0.2) continue;
          // On phones only the strip above the editorial panel remains visible.
          const top = vh * 0.5 * w;
          const bottom = vw < 768 ? vh * 0.28 * w : -top;
          const distance = Math.max(Math.abs(x) - halfWidth * w, y - top, bottom - y);
          cells.push({ col, row, distance });
        }
      }
      cells.sort((a, b) => a.distance - b.distance);
      // A slanted camera can select a lone corner tile beyond the first row.
      // Replace that outlier with the next closest cell on the main sheet.
      const visibleCells = cells.slice(0, ordered.length);
      const farRow = Math.min(...visibleCells.map(cell => cell.row));
      if (visibleCells.filter(cell => cell.row === farRow).length < 3) {
        for (let i = cells.length - 1; i >= 0; i--) {
          if (cells[i].row <= farRow) cells.splice(i, 1);
        }
      }
      cells.length = ordered.length;
      cells.sort((a, b) => a.row - b.row || a.col - b.col);
      ordered.forEach((card, index) => {
        card.releaseIndex = index;
        card.peelStart = PEEL_START + PEEL_SWEEP * distanceToRim(card) / turn;
        card.peelDur = lerp(0.061, 0.047, smoothstep(0.42, 0.85, index / ordered.length)) + 0.025 * smoothstep(0.91, 1, (index + 1) / ordered.length);
        card.gridCol = cells[index].col;
        card.gridRow = cells[index].row;
      });

      // Sample the projected table after the row slide. Take one poster
      // per region, starting nearest the carousel and working back across it.
      const firstRow = Math.min(...ordered.map(card => card.gridRow));
      const candidates = ordered.map(card => {
        const [x, y, z] = rotateByQuat(q, [
          (card.gridCol + rowDistance(card.gridRow - firstRow, vw)) * step * CARD_ASPECT,
          -card.gridRow * step, 0,
        ]);
        const w = Math.max(0.2, 1 - z * GRID_DEPTH / vh);
        return { card, x: x / w / halfWidth, y: y / w / vh };
      });
      for (let i = 0; i < 12; i++) {
        const col = Math.floor(i / 3);
        const row = i % 3;
        const x = vw < 768 ? 0.8 - col * 0.52 : 1.10 - col * 0.54;
        const y = (col % 2 ? 1 - row : row - 1) * (vw < 768 ? 0.13 : 0.30) + (vw < 768 ? 0.20 : 0);
        const distance = (c: typeof candidates[number]) =>
          (c.x - x) ** 2 + 4 * (c.y - y) ** 2;
        candidates.sort((a, b) => distance(a) - distance(b));
        candidates.shift()!.card.previewSlot = i;
      }
      candidates.sort((a, b) => a.card.releaseIndex - b.card.releaseIndex)
        .forEach(({ card }, i) => { card.previewSlot = i + 12; });
      frozenCards = cards;
    };

    const stepFrozenInteraction = (ptr: PointerState, dt: number) => {
      if (!frozenCards) return;
      const radius = Math.max(
        PUSH_RADIUS_MIN,
        PUSH_RADIUS_FRAC * Math.min(frame.width, frame.height),
      );
      const feltBlend = 1 - Math.exp(-dt * 8);

      for (const c of frozenCards) {
        // Compute live substep screen position (zero 1-frame feedback lag!)
        const screenPos = {
          x: c.lastBaseScreen[0] + c.offset.x.x * c.lastOffsetMask,
          y: c.lastBaseScreen[1] + c.offset.y.x * c.lastOffsetMask,
        };
        const f = pointerForce(screenPos, radius, ptr);
        // Full 1.0x portal push when frozen before gather; fades cleanly to 0 in cylinder so ring stays rock-solid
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
    };

    const gridLens = (p: number) => smootherstep(0.49, 0.77, p)
      * (1 - smootherstep(1.10, 1.35, p)) * GRID_DEPTH / vh;

    const sampleFrozenCards = (
      pScroll: number,
      cardSize: number,
      dt: number,
    ): DrawCard[] => {
      if (!frozenCards) return [];
      // Slide the grid into its panel as the ring approaches the camera.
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
        const sc = span * lerp(0.30, narrow ? 0.265 : 0.36, approach) / cardSize;
        return { r, cx, cy, cz, sc, rot: ringRotation(p), tiltX };
      };

      const isMobile = vw < 768;
      const gridGlide = evalLeftGlide(pScroll);

      const tidalEnv = smootherstep(0.30, 0.39, pScroll)
        * (1 - smootherstep(0.67, 0.80, pScroll));
      const gridRoll = lerp(0.085, GRID_ROLL, smootherstep(0.42, 0.71, pScroll));
      const gridPitch = lerp(-1.27, GRID_PITCH, smootherstep(0.44, isMobile ? 0.69 : 0.63, pScroll));
      const qGrid = mulQuat(
        quatFromRotVec([gridPitch, -0.08, 0]),
        quatFromRotVec([0, 0, gridRoll]),
      );

      const panelWidth = isMobile ? vw : vw * 0.5;
      const gridScale = lerp(0.53, gridHeight(vw, vh) / cardSize, gridGlide);
      const gridStepY = cardSize * gridScale * GRID_GUTTER;
      const gridStepX = gridStepY * CARD_ASPECT;
      // Recenter the first (far) rows over the ring before the panel slides in.
      const gridCenterX = (panelWidth - vw) * gridGlide * 0.5
        - gridStepX * 1.65 * (1 - smootherstep(0.36, 0.52, pScroll));
      // Keep the back row inside the canopy as the first sheets land.
      const backRow = Math.min(...frozenCards.map(card => card.gridRow));
      const firstRowY = rotateByQuat(qGrid, [0, -backRow * gridStepY, 0])[1];
      const gridCenterY = isMobile
        ? lerp(vh * 0.29 - firstRowY, 0, smootherstep(0.59, 0.72, pScroll))
        : lerp(vh * 0.34 - firstRowY, 0, smootherstep(0.48, 0.635, pScroll));
      const gridCenterZ = -300;

      const out: DrawCard[] = [];

      const stage = (pScroll - CATEGORY_START) / CATEGORY_STEP;
      const current = clamp(Math.floor(stage), 0, 6);
      const next = Math.min(current + 1, 6);
      const mix = smootherstep(0.18, 0.82, stage - current);
      const portrait = vw < vh * 0.86;
      const unit = portrait ? Math.min(vw * 0.82, vh * 0.37)
        : Math.min(vw * 0.44, vh * lerp(0.94, 0.67, current === 0 ? mix : 1));
      const rowTravel = smoothstep(0.79, 1.11, pScroll);
      const movingRows = pScroll > 0.79 && pScroll < 1.29;
      const trailingEdges = new Map<number, number>();
      if (movingRows) {
        for (const c of frozenCards) {
          const edge = trailingEdges.get(c.gridRow);
          const direction = Math.sign(rowDistance(c.gridRow - backRow, vw));
          if (edge === undefined || (c.gridCol - edge) * direction < 0) {
            trailingEdges.set(c.gridRow, c.gridCol);
          }
        }
      }
      const retreat = smootherstep(1.055, 1.29, pScroll);
      const rollWeight = 1 - smootherstep(0.16, 0.78, Math.abs(stage - 3));
      for (const c of frozenCards) {
        const uGather = smoothstep(
          c.gatherStart,
          c.gatherStart + c.gatherDur,
          pScroll,
        );
        // Leave the rim promptly and ease into the destination cell.
        const flight = clamp((pScroll - c.peelStart) / c.peelDur, 0, 1);
        const uPeel = smoothstep(0, 1, flight);
        c.lastGather = uGather;

        // Continue around the rim briefly so the scroll velocity is continuous.
        const carry = 0.014 * (1 - Math.exp(-flight * c.peelDur / 0.014));
        const cylP = Math.min(pScroll, c.peelStart) + carry;
        const cf = evalCylFrame(cylP);
        const sinTilt = Math.sin(cf.tiltX);
        const cosTilt = Math.cos(cf.tiltX);
        const qTilt = quatFromRotVec([cf.tiltX, 0, 0]);

        // Interpolate into an unrotated slot, then rotate the whole pose.
        // This keeps the quaternion interpolation on one branch throughout.
        const theta = c.slotAngle;
        const vane = 0.14 * smootherstep(0.32, 0.49, cylP);
        const qCyl = mulQuat(qTilt, quatFromRotVec([0, theta - Math.PI / 2 + vane, 0]));
        const gatherArc = Math.sin(uGather * Math.PI);
        const align = smoothstep(0, 0.82, uGather);
        const [x, y, z] = c.baseWorld;
        // Approach in elliptical coordinates. The same angle drives position,
        // depth and orientation, including during a reverse scroll.
        const startAngle = Math.atan2(x, -y);
        // Let scattered sheets converge along separate arcs before locking to the ring.
        // Close the angular gaps together before switching to per-pixel depth.
        // Stagger the height, but keep neighbours on the same shrinking radius.
        const lane = smootherstep(0.115, 0.155, pScroll);
        const drift = 0.055 * Math.sin(theta * 3) * gatherArc;
        const angle = theta + cf.rot + (wrapPi(startAngle - theta) * (1 - align) + drift) * (1 - lane);
        const depth = lerp(z, cf.cz + cf.r * Math.cos(angle) * cosTilt, align);
        // Preserve the original projected distance while depth changes.
        const approachRadius = Math.hypot(x, y) * (FOCAL_V - depth) / Math.max(10, FOCAL_V - z);
        const spin = quatFromRotVec([0, cf.rot * cosTilt, cf.rot * sinTilt]);
        const radius = cf.r + Math.min(vw, vh, 760) * 0.44 * (1 - smootherstep(0.155, 0.25, pScroll));
        const height = cf.cy * uGather - lerp(approachRadius, cf.r * sinTilt, uGather) * Math.cos(angle);
        // A vertical offset follows the tilted cylinder axis, including its Z component.
        const rise = height - cf.cy + radius * sinTilt * Math.cos(angle);
        const posGather: Vec3 = [
          cf.cx + lerp(lerp(approachRadius, cf.r, uGather), radius, lane) * Math.sin(angle),
          height,
          lerp(depth, cf.cz + radius * Math.cos(angle) * cosTilt + rise * sinTilt / cosTilt, lane),
        ];
        const spoke = mulQuat(spin, slerpQuat(c.baseQuat, qCyl, lerp(align, 1, lane)));
        // Turn the last few posters toward the viewer only as they pass the front.
        const front = smootherstep(0.76, 1, (c.releaseIndex + 1) / frozenCards.length);
        const reveal = smootherstep(0.485, 0.55, cylP) * front;
        // Let the front of the arc approach the lens before folding downward.
        const near = reveal * smoothstep(0, 1, Math.sin(angle));
        posGather[2] += near * (isMobile ? 20 : 90);
        posGather[1] -= near * vh * (isMobile ? 0.014 : 0.032);
        const qGather = slerpQuat(spoke, quatFromEulerXYZ(0.12, -0.48 + 0.82 * near, -0.13), reveal);
        // Rotate with the tangent of the travelling wave to keep edges aligned.
        const tidalPhase = c.gridCol * 1.12 + c.gridRow * 0.72 - pScroll * 34;
        const tidalWave = Math.sin(tidalPhase) * tidalEnv;
        const tidalSlope = Math.cos(tidalPhase) * tidalEnv;
        const amplitude = 0.105 * gridStepY;
        const localGrid: Vec3 = [
          (c.gridCol + rowTravel * rowDistance(c.gridRow - backRow, vw)) * gridStepX,
          -c.gridRow * gridStepY,
          tidalWave * amplitude,
        ];
        const rotGrid = rotateByQuat(qGrid, localGrid);
        const gridPos: Vec3 = [
          gridCenterX + rotGrid[0],
          gridCenterY + rotGrid[1],
          gridCenterZ + rotGrid[2],
        ];
        const qGridWave = mulQuat(qGrid, quatFromRotVec([
          -tidalSlope * amplitude * 0.72 / gridStepY,
          -tidalSlope * amplitude * 1.12 / gridStepX,
          0,
        ]));

        // Flat-gliding wavy Quadratic Bezier halo arching cleanly above the cylinder toward Contact and into the sloped grid
        const peelArc = Math.sin(uPeel * Math.PI);
        const peelWave = Math.sin(uPeel * Math.PI * 2);
        // Clear the rim before turning toward cells on the far left.
        const ctrlX = lerp(posGather[0], gridPos[0], 0.38);
        const lift = 1 - smootherstep(0.44, 0.595, c.peelStart);
        const ctrlY = lerp(
          lerp(posGather[1], gridPos[1], 0.5) + 0.045 * vh,
          Math.min(vh * 0.36, Math.max(posGather[1], gridPos[1], vh * 0.22)
            + vh * 0.085 + cardSize * (0.19 * peelWave + 0.12 * tidalWave)),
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

        // 2-stage flat-sloped wavy canopy orientation matching the isometric diagonal plane
        const qCanopy = mulQuat(
          quatFromRotVec([-1.12 + 0.18 * peelWave, -0.08 + 0.16 * tidalWave, 0]),
          quatFromRotVec([0, 0, gridRoll]),
        );
        const canopyPose = uPeel <= 1e-4
            ? qGather
            : uPeel < 0.44
              ? slerpQuat(qGather, qCanopy, smootherstep(0, 0.44, uPeel))
              : slerpQuat(qCanopy, qGridWave, smootherstep(0.44, 1.0, uPeel));

        const qBase = slerpQuat(canopyPose, slerpQuat(qGather, qGridWave, uPeel),
          smoothstep(0.48, 0.54, c.peelStart));

        // Taper spring XY offset cleanly to 0 in cylinder & grid so structured layouts never scatter
        const camZ = lerp(Math.max(10, FOCAL_V - basePos[2]), FOCAL_V, uPeel);
        const mCur = FOCAL_V / camZ;
        const offsetMask = (1 - lane) * (1 - smootherstep(0.15, 0.85, uGather));
        const worldAt: Vec3 = [
          basePos[0] + (c.offset.x.x * offsetMask) / mCur,
          basePos[1] - (c.offset.y.x * offsetMask) / mCur,
          basePos[2],
        ];

        c.lastBaseScreen = [
          frame.width / 2 + basePos[0] * mCur,
          frame.height / 2 - basePos[1] * mCur,
        ];
        c.lastOffsetMask = offsetMask;
        c.lastScreen = [
          frame.width / 2 + worldAt[0] * mCur,
          frame.height / 2 - worldAt[1] * mCur,
        ];

        const q = mulQuat(
          quatFromRotVec([c.turn.x.x * offsetMask, c.turn.y.x * offsetMask, c.turn.z.x * offsetMask]),
          qBase,
        );

        // Controlled waviness in flight; once settled in a row, zero row-wobble while keeping subtle organic curve per card
        const cylBend = 0.045 * Math.sin(theta + cf.rot * 0.5);
        const swoopBow = gatherArc * 0.10 * (Math.sin(theta) >= 0 ? 1 : -1);
        // Curvy & wavy throughout the scatter, then smoothly settles COMPLETELY STILL when the right white panel arrives!
        const peelBow = peelArc * 0.67 + peelWave * 0.37;
        const waveBend = uPeel * (0.08 * tidalEnv + 0.43 * tidalWave);
        const prePeelBend = lerp(c.baseBend, cylBend, uGather) + swoopBow;
        const bend =
          lerp(prePeelBend, 0.04, uPeel) +
          peelBow +
          waveBend +
          c.thrown * lerp(1.15, 0.22, uGather);
        const prePeelFlutter = lerp(c.baseFlutter, 0.01, uGather) + gatherArc * 0.022;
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
            axis: c.smooth.axis + wrapHalfPi(targetAxis - c.smooth.axis) * alphaP,
            phase: targetPhase,
          };
        }

        const size = cardSize * lerp(
          lerp(1.0, cf.sc * (1 + (isMobile ? 0.08 : 0.15) * near), align),
          gridScale,
          smootherstep(0.05, 0.95, uPeel),
        ) * (1 - 0.12 * peelArc);
        const corner = lerp(0.033, 0.043, uPeel);
        let alpha = c.isFill && uGather === 0 ? 0 : 1;

        // Release torus-tube wrap cleanly as soon as the card begins gathering
        const keepTube = c.tubeActive && uGather < 0.99;
        const tubeToward = lerp(c.toward, 1.0, smoothstep(0.0, 0.35, uGather));

        // Keep each poster identity through the grid exit and all seven previews.
        const index = c.releaseIndex;
        const slot = c.previewSlot;
        const lead = slot < 12;
        const start = FEED_START + slot * FEED_INTERVAL;
        const enter = lead ? smootherstep(start, start + FEED_DURATION, pScroll)
          : smootherstep(1.32, CATEGORY_START, pScroll);
        const sink = lead ? smootherstep(1.15, 1.37, pScroll) * (1 - enter) : retreat;
        const sheetScale = 1 - (lead ? 0.12 : 0.68) * sink;
        const visible = (kind: number) => slot < (kind === 4 ? 36 : kind === 1 ? 24 : 12);
        if (sink > 0) {
          worldAt[0] = lerp(gridCenterX, worldAt[0], sheetScale) - vw * 0.045 * sink;
          worldAt[1] = worldAt[1] * sheetScale - vh * (lead ? 0.01 : 0.39) * sink;
          worldAt[2] = lerp(gridCenterZ, worldAt[2], sheetScale) - 390 * sink;
        }
        let previewSize = size * sheetScale;
        let orientation = q;
        if (!lead && stage < 0) {
          alpha *= 1 - smootherstep(1.135, 1.29, pScroll);
          if (alpha < 0.004) continue;
        } else if (enter > 0) {
          if (!visible(current) && !visible(next) && enter === 1) continue;
          // Approach the rim along its tangent instead of orbiting while
          // still attached to the grid. Match the angular velocity at contact.
          const remaining = Math.max(0, start + FEED_DURATION - pScroll);
          const feed = lead && current === 0
            ? remaining - FEED_INTERVAL * Math.tanh(remaining / FEED_INTERVAL) : 0;
          const a = presetPose(current, slot, stage - current + feed / CATEGORY_STEP);
          const b = presetPose(next, slot, stage - next);
          const stack = smootherstep(2.98, 3.22, pScroll);
          const editor = smootherstep(3.38, TRACK_END, pScroll);
          const fan = slot - 2.5;
          const stackH = slot < 6 ? lerp(unit * 0.68, portrait ? Math.min(vw * 0.28, vh * 0.19) : Math.min(vw * 0.155, vh * 0.255), editor) : 0;
          const height = lerp(unit * lerp(visible(current) ? a.h : 0, visible(next) ? b.h : 0, mix), stackH, stack);
          previewSize = lerp(previewSize, height, enter);
          if (previewSize < 1) continue;
          const arc = Math.sin(enter * Math.PI);
          const editorTargetX = portrait ? 0 : -vw * 0.242;
          const editorTargetY = portrait ? vh * 0.185 : vh * 0.015;
          const x = lerp(portrait ? 0 : vw * 0.255, editorTargetX * editor, stack);
          const y = lerp(portrait ? -vh * 0.235 : 0, editorTargetY * editor, stack);
          const fanScale = lerp(1, 0.56, editor);
          worldAt[0] = lerp(worldAt[0], x + unit * lerp(lerp(a.at[0], b.at[0], mix), fan * 0.052 * fanScale, stack), enter);
          worldAt[1] = lerp(worldAt[1], y + unit * lerp(lerp(a.at[1], b.at[1], mix), -Math.abs(fan) * 0.014 * fanScale, stack), enter)
            + arc * vh * (lead ? 0.16 : 0.18 + 0.19 * Math.sin(slot));
          worldAt[2] = lerp(worldAt[2], lerp(lerp((current === 0 ? unit : 320) * a.at[2], 320 * b.at[2], mix), -slot * 11.2, stack), enter);
          orientation = slerpQuat(q, slerpQuat(slerpQuat(a.q, b.q, mix),
            quatFromRotVec([0, 0, -fan * 0.075 * fanScale]), stack), enter);
        }
        out.push({
          picture: c.picture,
          sheetId: index,
          onRing: uGather === 1 && flight === 0 && reveal === 0,
          worldAt,
          q: orientation,
          bend: lerp(c.smooth.bend, clampedBend, align) - rollWeight * 1.35,
          axis: lerp(c.smooth.axis + wrapHalfPi(targetAxis - c.smooth.axis) * align, Math.PI / 2, rollWeight),
          flutter: lerp(c.smooth.flutter, clampedFlutter, align),
          phase: c.smooth.phase,
          size: previewSize,
          corner,
          alpha,
          // Ease away from the ring instead of switching layers at lift-off.
          depth: worldAt[2] - 2 * FOCAL_V * smootherstep(0.08, 0.94, flight),
          flightDepth: uPeel,
          carouselLens: lead && current === 0 ? 0.76 * enter ** 3 * (1 - mix) / unit : 0,
          tube: [tubeToward, c.s, c.roll, keepTube ? size : 0],
          way: [
            Math.cos(c.angle),
            -Math.sin(c.angle),
            c.offset.x.x / RING_SCALE,
            -c.offset.y.x / RING_SCALE,
          ],
        });
        // Supply the trailing edge of each translating row outside the
        // original crop. These tiles leave with the table, never the carousel.
        if (movingRows && trailingEdges.get(c.gridRow) === c.gridCol) {
          const source = out[out.length - 1];
          const scale = 1 - 0.68 * retreat;
          const direction = Math.sign(rowDistance(c.gridRow - backRow, vw));
          for (let k = 1; k <= 3; k++) {
            const d = rotateByQuat(qGrid, [localGrid[0] - direction * k * gridStepX, localGrid[1], 0]);
            out.push({
              ...source, carouselLens: 0, picture: (c.picture + k * 3) % KINDS.length,
              worldAt: [gridCenterX + d[0] * scale - vw * 0.045 * retreat,
                d[1] * scale - vh * 0.39 * retreat, gridCenterZ + d[2] * scale - 390 * retreat],
              q: qGrid, size: size * scale, depth: gridCenterZ + d[2] * scale - 390 * retreat - 2 * FOCAL_V,
              alpha: smootherstep(0.79, 0.84, pScroll) * (1 - smootherstep(1.135, 1.29, pScroll)),
            });
          }
        }
      }

      return orderSheets(out, pScroll);
    };

    const buildFrozenDrawCards = (p: number, size: number, dt: number) => {
      // Fast wheel events can skip the gap between two contacts. Sample the
      // intervening poses but submit only the final one to the GPU.
      const start = lastPoseProgress ?? p;
      lastPoseProgress = p;
      const distance = Math.abs(p - start);
      const steps = Math.min(8, Math.max(1, Math.ceil(distance / 0.003)));
      if (distance > 0.075 || Math.min(start, p) >= 0.76) {
        if (distance > 0.075) contacts.clear();
        return sampleFrozenCards(p, size, dt);
      }
      if (steps === 1) return sampleFrozenCards(p, size, dt);
      const renderedContacts = contacts;
      const renderedLayers = new Map(previousLayers);
      for (let i = 1; i < steps; i++) {
        sampleFrozenCards(lerp(start, p, i / steps), size, dt / steps);
      }
      // A separation shorter than one displayed frame is invisible. Keep
      // those constraints, using the substeps only to rank new contacts.
      const result = sampleFrozenCards(p, size, dt / steps);
      if (p >= 0.79) return result;
      const ranks = new Map(previousLayers);
      previousLayers.clear();
      renderedLayers.forEach((rank, id) => previousLayers.set(id, rank));
      contacts = renderedContacts;
      return orderSheets(result, p, ranks);
    };

    const onScroll = () => {
      targetScrollP = getScrollProgress();
      if (reduced) renderFrame?.(0);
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
      if (frozenCards) {
        for (const c of frozenCards) {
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
      } else {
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
      }
    };

    // ─── WebGL Renderer Setup ────────────────────────────────────────────────
    const gl =
      (canvas.getContext("webgl2", {
        alpha: true,
        premultipliedAlpha: true,
        antialias: false,
        powerPreference: "high-performance",
      }) as WebGLRenderingContext | null) ||
      (canvas.getContext("webgl", {
        alpha: true,
        premultipliedAlpha: true,
        antialias: false,
        powerPreference: "high-performance",
      }) as WebGLRenderingContext | null);

    let cleanupRenderer: (() => void) | null = null;
    let renderFrame: ((dt: number) => void) | null = null;

    if (gl) {
      const isWebGL2 =
        typeof WebGL2RenderingContext !== "undefined" &&
        gl instanceof WebGL2RenderingContext;
      const hasDerivatives =
        isWebGL2 || Boolean(gl.getExtension("OES_standard_derivatives"));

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
          const maxAniso = gl.getParameter(
            aniso.MAX_TEXTURE_MAX_ANISOTROPY_EXT,
          ) as number;
          gl.texParameterf(
            gl.TEXTURE_2D,
            aniso.TEXTURE_MAX_ANISOTROPY_EXT,
            Math.min(8, maxAniso || 1),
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

        // Pass 1 FBO (sheets + depth) + Pass 2a FBO (halfRays)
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
            const depthFormat = isWebGL2
              ? (gl as WebGL2RenderingContext).DEPTH_COMPONENT24
              : gl.DEPTH_COMPONENT16;
            gl.renderbufferStorage(gl.RENDERBUFFER, depthFormat, w, h);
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
          uAtlas: gl.getUniformLocation(cardProg, "uAtlas"),
          uAtlasOffset: gl.getUniformLocation(cardProg, "uAtlasOffset"),
          uAtlasScale: gl.getUniformLocation(cardProg, "uAtlasScale"),
          uShade: gl.getUniformLocation(cardProg, "uShade"),
          uGridLens: gl.getUniformLocation(cardProg, "uGridLens"),
          uCarouselLens: gl.getUniformLocation(cardProg, "uCarouselLens"),
          uFlightDepth: gl.getUniformLocation(cardProg, "uFlightDepth"),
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
          uTransparentBg: gl.getUniformLocation(prog, "uTransparentBg"),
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

          const portalW = 1 - smootherstep(0.04, 0.26, smoothScrollP);
          const cylW =
            smootherstep(0.16, 0.38, smoothScrollP) *
            (1 - smootherstep(0.56, 0.80, smoothScrollP));
          const scatter = smootherstep(0.30, 0.49, smoothScrollP)
            * (1 - smootherstep(1.07, 1.32, smoothScrollP));
          const panel = vw < 768 ? 0 : smootherstep(0.58, 0.74, smoothScrollP)
            * (1 - smootherstep(1.015, 1.16, smoothScrollP));
          gl.uniform4f(loc.uScrollModes, portalW, cylW, scatter, panel);
          const transparentBg = smootherstep(3.24, 3.36, smoothScrollP);
          gl.uniform1f(loc.uTransparentBg, useHalf ? transparentBg : 0);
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

          // Velocity-driven fluid wake runs seamlessly in BOTH portal & cylinder modes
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

          // Smooth velocity-capped scroll inertia (prevents sudden jumps on fast wheel flicks)
          if (dt > 0) {
            const sAlpha = 1 - Math.exp(-dt * 5.2);
            const rawStep = (targetScrollP - smoothScrollP) * sAlpha;
            const maxStep = dt * Math.max(0.36, Math.abs(targetScrollP - smoothScrollP) * 3.8);
            smoothScrollP += clamp(rawStep, -maxStep, maxStep);
            if (Math.abs(targetScrollP - smoothScrollP) < 1e-4) {
              smoothScrollP = targetScrollP;
            }
          } else {
            smoothScrollP = targetScrollP;
          }
          progressCbRef.current?.(smoothScrollP);

          const cardSize = 325 * frameScale(frame);
          // Smooth handoff threshold well before gatherStart (0.07) so live & frozen poses match pixel-for-pixel
          const FREEZE_THRESHOLD = 0.045;
          const inPortalZone = smoothScrollP < FREEZE_THRESHOLD;
          let drawCards: DrawCard[];

          if (inPortalZone) {
            // Returning to top: sync live spring/paper state back onto sheets BEFORE releasing frozenCards (zero snap!)
            if (frozenCards) {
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
              frozenCards = null;
            }
            // Gracefully decelerate portal to 0 as user scrolls 0.004 -> 0.045, and smoothly accelerate back to 1 at top
            const targetScale = 1 - smootherstep(0.004, FREEZE_THRESHOLD, smoothScrollP);
            const scaleAlpha = dt > 0 ? 1 - Math.exp(-dt * 5.5) : 1;
            portalTimeScale += (targetScale - portalTimeScale) * scaleAlpha;

            const simDt = reduced ? 0 : dt * 0.86 * portalTimeScale;
            if (!reduced) {
              if (simDt > 1e-6) {
                stepSimulation(simDt, pointer);
              } else if (dt > 0) {
                const clampedDt = clamp(dt, 0, MAX_DT);
                for (let rem = clampedDt; rem > 1e-9; rem -= SUBSTEP) {
                  stepInteraction(pointer, Math.min(SUBSTEP, rem));
                }
              }
            }
            const poses = sheets.map((s) => poseOf(s, simDt));
            poses.sort((a, b) => a.depth - b.depth);
            drawCards = poses.map((p) => {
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
                corner: 0.033,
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
          } else {
            // Portal has coasted smoothly to a halt: capture pixel-identical snapshot and drive scroll choreography
            portalTimeScale = 0;
            if (!frozenCards) capturePortalSnapshot();
            if (!reduced && dt > 0) {
              const clampedDt = clamp(dt, 0, MAX_DT);
              for (let rem = clampedDt; rem > 1e-9; rem -= SUBSTEP) {
                stepFrozenInteraction(pointer, Math.min(SUBSTEP, rem));
              }
            }
            drawCards = buildFrozenDrawCards(smoothScrollP, cardSize, reduced ? 0 : dt);
          }

          // ── Pass 1: Render 3D Wavy Cards into Transparent RGBA+Depth FBO ───
          gl.bindFramebuffer(gl.FRAMEBUFFER, sheetsFbo);
          gl.viewport(0, 0, cw, ch);
          gl.clearColor(0, 0, 0, 0);
          gl.clearDepth(1.0);
          gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
          gl.enable(gl.BLEND);
          gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
          gl.enable(gl.DEPTH_TEST);
          gl.depthFunc(gl.LEQUAL);
          gl.depthMask(true);

          const ring = ringMetrics(frame);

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

          gl.uniform2f(cLoc.uGridLens, vw < 768 ? 0 : -vw / 4, gridLens(smoothScrollP));
          // Disjoint depth intervals preserve self-occlusion on curved paper while
          // preventing triangles of another poster from slicing through its face.
          const layers = drawCards.length;
          // One shared depth buffer interval for the rigid radial spokes.
          // Keep the departing sheets in separate intervals behind them.
          const firstSpoke = drawCards.findIndex(card => card.onRing);
          const spokeCount = drawCards.filter(card => card.onRing).length;
          const rigidRing = firstSpoke >= 0 && firstSpoke + spokeCount === layers;
          // Use one continuous depth space as the spokes converge. Blending
          // per-sheet ranks into depth lets a whole face jump through its neighbour.
          const gathering = smoothScrollP >= 0.15 && smoothScrollP < PEEL_START;
          for (let i = 0; i < layers; i++) {
            if (gathering) {
              if (i === 0) gl.depthRange(0, 1 - 0.1 / layers);
            } else if (rigidRing && i >= firstSpoke) {
              if (i === firstSpoke) gl.depthRange(0, (spokeCount - 0.1) / layers);
            } else {
              gl.depthRange((layers - i - 1) / layers, (layers - i - 0.1) / layers);
            }
            const p = drawCards[i];
            const col = p.picture % 4;
            const row = Math.floor(p.picture / 4);

            gl.uniform2f(
              cLoc.uAtlasOffset,
              (col * CELL_W) / ATLAS_W,
              (row * CELL_H) / ATLAS_H,
            );
            gl.uniform1f(cLoc.uSize, p.size);
            gl.uniform3f(cLoc.uAt, p.worldAt[0], p.worldAt[1], p.worldAt[2]);
            gl.uniform4f(cLoc.uQuat, p.q[0], p.q[1], p.q[2], p.q[3]);
            gl.uniform4f(cLoc.uPaper, p.bend, p.axis, p.flutter, p.phase);
            gl.uniform4f(cLoc.uTube, p.tube[0], p.tube[1], p.tube[2], p.tube[3]);
            gl.uniform4f(cLoc.uWay, p.way[0], p.way[1], p.way[2], p.way[3]);
            gl.uniform1f(cLoc.uFlightDepth, p.flightDepth ?? 0);
            const portrait = vw < vh * 0.86;
            gl.uniform3f(cLoc.uCarouselLens, portrait ? 0 : vw * 0.255,
              portrait ? -vh * 0.235 : 0, p.carouselLens ?? 0);
            gl.uniform1f(cLoc.uCorner, p.corner);
            gl.uniform1f(cLoc.uAlpha, p.alpha);

            gl.drawElements(
              gl.TRIANGLES,
              plane.indices.length,
              gl.UNSIGNED_SHORT,
              0,
            );
          }
          gl.depthRange(0, 1);
          gl.disable(gl.DEPTH_TEST);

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
          gl.clearColor(0, 0, 0, 0);
          gl.clear(gl.COLOR_BUFFER_BIT);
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
          stepSimulation(dt * 0.86, pointer);
        }
        progressCbRef.current?.(targetScrollP);
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        if (targetScrollP > 3.28) {
          ctx.clearRect(0, 0, vw, vh);
        } else {
          ctx.fillStyle = "#f5f5f7";
          ctx.fillRect(0, 0, vw, vh);
        }

        if (targetScrollP >= 0.045) {
          if (!frozenCards) capturePortalSnapshot();
          const cards = buildFrozenDrawCards(targetScrollP, 325 * frameScale(frame), dt);
          const lens = gridLens(targetScrollP);
          for (const card of cards) {
            const [x, y, z] = card.worldAt;
            const landed = card.flightDepth ?? 0;
            const shift = (vw < 768 ? 0 : vw / 4) * (z + 300) * lens * landed;
            const m = 1 / Math.max(0.2, 1 - z / FOCAL_V * (1 - landed) - (z + 300) * lens * landed);
            const right = rotateByQuat(card.q, [1, 0, 0]);
            const down = rotateByQuat(card.q, [0, -1, 0]);
            const h = card.size * m;
            const w = h * CARD_ASPECT;
            ctx.save();
            ctx.transform(right[0], -right[1], down[0], -down[1], vw / 2 + (x + shift) * m, vh / 2 - y * m);
            ctx.beginPath();
            ctx.roundRect(-w / 2, -h / 2, w, h, card.corner * w);
            ctx.clip();
            ctx.globalAlpha = card.alpha;
            ctx.drawImage(atlasCanvas, (card.picture % 4) * CELL_W, Math.floor(card.picture / 4) * CELL_H,
              POSTER_W, POSTER_H, -w / 2, -h / 2, w, h);
            ctx.restore();
          }
          return;
        }
        frozenCards = null;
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
          ctx.beginPath();
          ctx.roundRect(-w / 2, -h / 2, w, h, 0.033 * w);
          ctx.clip();
          ctx.globalAlpha = p.wrapped && p.s <= -50 ? 0 : 1;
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
      if (vw !== canvas.clientWidth || vh !== canvas.clientHeight) frozenCards = null;
      dpr = Math.min(window.devicePixelRatio || 1, 1.75);
      vw = Math.max(1, canvas.clientWidth);
      vh = Math.max(1, canvas.clientHeight);
      canvas.width = Math.max(1, Math.round(vw * dpr));
      canvas.height = Math.max(1, Math.round(vh * dpr));
      frame = { width: vw, height: vh };
      spawnInterval = avgLife() / getTargetCount();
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
