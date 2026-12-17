import {
  AERO_BEND,
  AERO_FLUTTER,
  AERO_FULL_SPEED,
  AERO_LETS,
  AERO_SWING,
  AERO_TAKES,
  PUSH_BASE,
  PUSH_DRAG,
  PUSH_MAX_SPEED,
  PUSH_VEL,
  SPRING_OMEGA,
  SPRING_ZETA,
} from "./constants";
import type { AeroState, PointerState, Quat, Spring1D, Vec3 } from "./types";

export const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const smoothstep = (e0: number, e1: number, x: number) => {
  const t = clamp((x - e0) / (e1 - e0), 0, 1);
  return t * t * (3 - 2 * t);
};
export const smootherstep = (e0: number, e1: number, x: number) => {
  const t = clamp((x - e0) / (e1 - e0), 0, 1);
  return t * t * t * (t * (t * 6 - 15) + 10);
};
export const wrapHalfPi = (a: number) => Math.atan2(Math.sin(2 * a), Math.cos(2 * a)) * 0.5;
export const wrapPi = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

export function softCap(v: number, limit: number, knee: number): number {
  if (knee <= 0) return Math.min(v, limit);
  if (v <= limit - knee) return v;
  if (v >= limit + knee) return limit;
  return limit - ((limit + knee - v) ** 2) / (4 * knee);
}

export function clampCurvature(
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

export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const dot3 = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross3 = (a: Vec3, b: Vec3): Vec3 => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
export const scale3 = (v: Vec3, s: number): Vec3 => [v[0] * s, v[1] * s, v[2] * s];
export const norm3 = (v: Vec3): Vec3 => {
  const l = Math.hypot(v[0], v[1], v[2]) || 1;
  return [v[0] / l, v[1] / l, v[2] / l];
};

export function normQuat(q: Quat): Quat {
  const l = Math.hypot(q[0], q[1], q[2], q[3]) || 1;
  return [q[0] / l, q[1] / l, q[2] / l, q[3] / l];
}

export function mulQuat(a: Quat, b: Quat): Quat {
  return [
    a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1],
    a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0],
    a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3],
    a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2],
  ];
}

export function rotateByQuat(q: Quat, v: Vec3): Vec3 {
  const cx = q[1] * v[2] - q[2] * v[1] + q[3] * v[0];
  const cy = q[2] * v[0] - q[0] * v[2] + q[3] * v[1];
  const cz = q[0] * v[1] - q[1] * v[0] + q[3] * v[2];
  return [
    v[0] + 2 * (q[1] * cz - q[2] * cy),
    v[1] + 2 * (q[2] * cx - q[0] * cz),
    v[2] + 2 * (q[0] * cy - q[1] * cx),
  ];
}

export function quatFromRotVec(v: Vec3): Quat {
  const a = Math.hypot(v[0], v[1], v[2]);
  if (a < 1e-8) return [0, 0, 0, 1];
  const s = Math.sin(a * 0.5) / a;
  return [v[0] * s, v[1] * s, v[2] * s, Math.cos(a * 0.5)];
}

export function quatFromEulerXYZ(x: number, y: number, z: number): Quat {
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

export function nlerpQuat(a: Quat, b: Quat, t: number): Quat {
  const sign =
    a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3] < 0 ? -1 : 1;
  return normQuat([
    a[0] * (1 - t) + b[0] * sign * t,
    a[1] * (1 - t) + b[1] * sign * t,
    a[2] * (1 - t) + b[2] * sign * t,
    a[3] * (1 - t) + b[3] * sign * t,
  ]);
}

export function slerpQuat(a: Quat, b: Quat, t: number): Quat {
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

export function hermite(p0: number, m0: number, p1: number, m1: number, t: number) {
  const t2 = t * t;
  const t3 = t2 * t;
  return (
    (2 * t3 - 3 * t2 + 1) * p0 +
    (t3 - 2 * t2 + t) * m0 +
    (3 * t2 - 2 * t3) * p1 +
    (t3 - t2) * m1
  );
}

export function critDamp(val: number, vel: number, target: number, dt: number): [number, number] {
  const rate = Math.abs(target) > Math.abs(val) ? AERO_TAKES : AERO_LETS;
  const diff = val - target;
  const tmp = vel + rate * diff;
  const exp = Math.exp(-rate * dt);
  return [target + (diff + tmp * dt) * exp, (vel - rate * tmp * dt) * exp];
}

export function stepAero(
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

export function stepSpring(
  s: Spring1D,
  force: number,
  dt: number,
  omega = SPRING_OMEGA,
  zeta = SPRING_ZETA,
): Spring1D {
  const v = (s.v + (force - omega * omega * s.x) * dt) / (1 + 2 * zeta * omega * dt);
  return { x: s.x + v * dt, v: clamp(v, -1e5, 1e5) };
}

export function pointerForce(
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
