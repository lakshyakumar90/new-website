import {
  CATEGORY_START,
  CATEGORY_STEP,
  FEED_DURATION,
  FEED_INTERVAL,
  FEED_START,
  SLOT_ANGLE,
} from "./constants";
import {
  clamp,
  lerp,
  mulQuat,
  quatFromEulerXYZ,
  quatFromRotVec,
  rotateByQuat,
  smoothstep,
} from "./math";
import type { Quat, Vec3 } from "./types";

// Preview poses use the width of the artwork pane as their unit.
export function presetPose(kind: number, i: number, t: number) {
  const pose = (x: number, y: number, z: number, h: number, q: Quat = [0, 0, 0, 1]) =>
    ({ at: [x, y, z] as Vec3, h, q });

  switch (kind) {
    case 0: {
      // SEO — Carousels: airy 3D orbital carousel. Extra ring cards (i >= 12) tuck directly
      // behind their parent carousel card so they peel smoothly out from behind into Rings.
      const isTucked = i >= 12;
      // Start each new sheet behind the closest lead to its radial slot.
      const parentIdx = i >= 22
        ? 2 + 3 * (i - 22)
        : isTucked ? Math.round(1.4 + (i - 12) * 1.2) % 12 : i;
      const p = CATEGORY_START + t * CATEGORY_STEP;
      const join = FEED_START + FEED_DURATION + parentIdx * FEED_INTERVAL;
      const lastJoin = FEED_START + FEED_DURATION + 11 * FEED_INTERVAL;
      const coast = clamp((p - lastJoin) / 0.08, 0, 1);
      const easedTime =
        0.08 * coast ** 3 * (1 - coast / 2) + Math.max(0, p - lastJoin - 0.08);
      const angle =
        -1.22 +
        (SLOT_ANGLE * (p - join - easedTime)) / FEED_INTERVAL +
        (0.58 * easedTime) / CATEGORY_STEP;
      const tilt = quatFromRotVec([0.163, 0, 0.135]);
      const radius = isTucked ? 0.40 : 0.433;
      const at = rotateByQuat(tilt, [
        radius * Math.sin(angle),
        isTucked ? -0.012 : 0,
        radius * Math.cos(angle),
      ]);
      return pose(
        ...at,
        isTucked ? 0.197 : 0.219,
        mulQuat(tilt, quatFromRotVec([0, angle, 0])),
      );
    }

    case 1: {
      // Local SEO — Rings: 16 fuller outer cards + 10 inner cards matching Premotio's
      // clean radial symmetry and crisp white center hole.
      const inner = i >= 12 && i < 22;
      const idx = inner ? i - 12 : i < 12 ? i + Math.floor(i / 3) : 3 + 4 * (i - 22);
      const base = -idx * 2 * Math.PI / (inner ? 10 : 16);
      const angle = base + (inner ? -0.275 - t * 0.504 : 0.67 + t * 0.504);
      const radius = inner ? 0.202 : 0.418;
      return pose(
        radius * Math.sin(angle),
        -radius * Math.cos(angle),
        (inner ? -0.18 : 0.08) - idx * 0.006,
        inner ? 0.164 : 0.196,
        quatFromEulerXYZ(0, 0, angle - Math.PI + (inner ? 0.24 : 0.085)),
      );
    }

    case 2: {
      // AI Agents — Grids: Premotio 3D editorial grid choreography.
      // 1) Arrive tightly zoomed on AI Agents (i = 5) with Web Dev (i = 2) visible in the top-right.
      // 2) Smoothly unzoom with generous spacing as background cards recede in Z while
      //    Web Dev (i = 2) glides smoothly DOWN from top-right and forward in Z toward center.
      // 3) Zoom back in as Web Dev (i = 2) locks dead-center (x = 0, y = 0) for the Rolls handoff.
      const col = (i % 4) - 1;
      const row = Math.floor(i / 4);
      const pan = smoothstep(0.14, 0.74, t);
      const unzoom = smoothstep(0.10, 0.44, t) * (1 - smoothstep(0.66, 0.94, t));
      const zoom = lerp(1.14, 0.72, unzoom);
      const pitchX = lerp(0.785, 0.88, unzoom) * zoom;
      const pitchY = lerp(1.018, 1.12, unzoom) * zoom;
      // Right column (col = +1, Web Dev at row 0) glides monotonically from top-right (+0.68)
      // directly to dead-center (0, 0) by t = 0.74, then zooms cleanly in place to fit.
      const colShiftY = col % 2 === 0 ? -0.42 * pan : lerp(-0.32, -1.0, pan);
      const isWebDev = i === 2;
      const webDevLift = smoothstep(0.18, 0.48, t) * (1 - smoothstep(0.68, 0.92, t));
      const z = isWebDev
        ? 0.08 + 0.38 * webDevLift
        : 0.08 - 0.36 * unzoom - i * 0.002;
      const scaleBoost = isWebDev ? 1 + 0.12 * webDevLift : 1 - 0.06 * unzoom;
      const x = (col - pan) * pitchX;
      const y = (1 - row + colShiftY) * pitchY;
      return pose(x, y, z, 0.96 * zoom * scaleBoost);
    }

    case 3: {
      // Web Dev -> E-Commerce Rolls: 2-card portrait cylinder (only i=4 Web Dev & i=5 E-Commerce).
      // Arc = 1.29 / 0.86 = 1.50 rad (±0.75 rad), rollStep = 1.60 rad (0.10 rad crisp gap).
      // At rest (progress = 0), Web Dev fills the entire visible front arc solo while E-Commerce
      // sits completely behind the bottom horizon (n.z <= 0.66) and emerges smoothly on scroll.
      const progress = smoothstep(0.10, 0.66, t);
      const rollStep = 1.60;
      const radius = 0.86;
      const angle = (4 + progress - i) * rollStep;
      const height = i === 4 || i === 5 ? 1.29 : 0;
      return pose(
        0,
        radius * Math.sin(angle),
        radius * (Math.cos(angle) - 1),
        height,
        quatFromRotVec([-angle, 0, 0]),
      );
    }

    case 4: {
      // Premotio-matched 3D Fields: calm, airy top-left (growing) -> center -> bottom-right (shrinking)
      // diagonal wave with ~13 spaced inner/mid cards and ~12 small distant outer cards.
      const flow = smoothstep(0.04, 1, t);
      if (i === 0) {
        // E-Commerce hero starts at refined 0.42 height, then smoothly drifts down-right & shrinks.
        const recede = smoothstep(0.0, 1.0, flow);
        return pose(
          0.22 * recede,
          -0.24 * recede,
          lerp(0.52, -0.35, recede),
          lerp(0.42, 0.16, recede),
        );
      }
      // Low-discrepancy Halton base-3 for even, non-clumping lateral distribution
      let n = i;
      let f = 1 / 3;
      let halton3 = 0;
      while (n > 0) {
        halton3 += f * (n % 3);
        n = Math.floor(n / 3);
        f /= 3;
      }
      const latSigned = halton3 * 2 - 1; // [-1, 1] well-separated

      if (i <= 11) {
        // Inner / midground cluster: 11 unique service cards flowing calmly top-left -> bottom-right
        const p0 = ((i - 1) / 11 + 0.06) % 1;
        const phase = (p0 + flow * 0.42) % 1;
        const bell = Math.pow(Math.sin(phase * Math.PI), 1.45);
        const envelope = smoothstep(0, 0.09, phase) * (1 - smoothstep(0.91, 1, phase));
        const diag = (phase - 0.5) * 0.90;
        const lat = latSigned * lerp(0.38, 0.28, bell);
        const x = diag * 0.74 + lat * 0.68;
        const y = -diag * 0.74 + lat * 0.68;
        const z = lerp(-0.82, lerp(0.30, 0.44, flow), bell) - (i % 5) * 0.02;
        const h = (0.075 + 0.295 * bell) * envelope;
        return pose(x, y, z, h);
      }

      // Outer distant periphery (14 small cards): slower parallax drift across the full right pane
      const idx = i - 12;
      const p0 = (idx / 14 + 0.12) % 1;
      const phase = (p0 + flow * 0.24) % 1;
      const bell = Math.sin(phase * Math.PI);
      const envelope = smoothstep(0, 0.1, phase) * (1 - smoothstep(0.9, 1, phase));
      const diag = (phase - 0.5) * 1.18;
      // Push outer cards away from dead center so the middle stays breathable
      const sideSign = idx % 2 === 0 ? 1 : -1;
      const lat = sideSign * (0.28 + Math.abs(latSigned) * 0.30);
      const x = diag * 0.72 + lat * 0.70;
      const y = -diag * 0.72 + lat * 0.70;
      const z = lerp(-1.25, -0.58, bell);
      const h = (0.055 + 0.065 * bell) * envelope;
      return pose(x, y, z, h);
    }

    case 5: {
      // Social Media — Reveals: nested center-outward zoom stack matching Premotio 00:41-00:48.
      const cycle = 1.35 * smoothstep(0.2, 0.69, t) + 0.96 * smoothstep(0.74, 1, t);
      const age = cycle - i + 2.08;
      if (age <= 0 || age >= 3.4) {
        return pose(0, 0, 0.08 * i - 0.04 * cycle, 0);
      }
      const grow = Math.pow(clamp(age / 1.35, 0, 1), 1.12);
      const retire = 1 - smoothstep(2.85, 3.4, age);
      const h = 1.19 * grow * retire;
      const z = 0.09 * i - 0.04 * cycle;
      return pose(0, 0, z, h);
    }

    default: {
      // Equal time offsets let the tail follow the lead around the bend.
      const phase = 0.09 + 2.98 * smoothstep(0.18, 0.78, t) - i * 0.39;
      return pose(
        0.355 * Math.cos(phase),
        0.43 * Math.sin(phase),
        0.3 - i * 0.045,
        0.375 - i * 0.003,
        quatFromEulerXYZ(0, 0, -0.04 * Math.cos(phase)),
      );
    }
  }
}
