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
      const parentIdx = isTucked ? Math.round((i - 12) * 1.5) % 12 : i;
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
      // Local SEO — Rings: 12 unique outer cards + 8 inner cards for airy radial symmetry
      // and a crisp white center hole.
      const inner = i >= 12 && i < 20;
      const idx = inner ? i - 12 : i;
      const base = (-idx * 2 * Math.PI) / (inner ? 8 : 12);
      const angle = base + (inner ? 0.15 - t * 0.504 : 0.67 + t * 0.504);
      const radius = inner ? 0.205 : 0.418;
      return pose(
        radius * Math.sin(angle),
        -radius * Math.cos(angle),
        (inner ? -0.18 : 0.08) - idx * 0.006,
        inner ? 0.168 : 0.204,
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
      // Web Dev -> E-Commerce Rolls: 4-card 3D rotating drum (i = 4..7) spaced by PI/2.
      // Arc = 1.24 / 0.86 = 1.442 rad, leaving a crisp 0.129 rad gap between adjacent cards
      // where the curved back-side cards on the far side of the drum are cleanly visible.
      const progress = smoothstep(0.10, 0.66, t);
      const rollStep = Math.PI / 2;
      const radius = 0.86;
      const angle = (4 + progress - i) * rollStep;
      const height = i >= 4 && i <= 7 ? 1.24 : 0;
      return pose(
        0,
        radius * Math.sin(angle),
        radius * (Math.cos(angle) - 1),
        height,
        quatFromRotVec([-angle, 0, 0]),
      );
    }

    case 4: {
      // Premotio-matched 3D Fields: calm 3D cylindrical cloud orbiting around Y-axis.
      // Front hemisphere drifts left -> right (left side approaches & grows bigger;
      // right side recedes & shrinks smaller); back hemisphere drifts right -> left behind.
      const orbit = smoothstep(0.04, 1, t) * 1.45;
      if (i === 0) {
        // E-Commerce hero starts dead-center in front (h = 0.42) and joins the smooth orbit right.
        const theta = orbit;
        const r = 0.42;
        const x = r * Math.sin(theta);
        const z = r * Math.cos(theta);
        const depthNorm = clamp((z + 0.42) / 0.84, 0, 1);
        const h = lerp(0.16, 0.42, Math.pow(depthNorm, 1.25));
        return pose(x, -0.04 * Math.sin(theta), z + 0.08, h);
      }
      // Low-discrepancy Halton base-3 for even, non-clumping vertical distribution
      let n = i;
      let f = 1 / 3;
      let halton3 = 0;
      while (n > 0) {
        halton3 += f * (n % 3);
        n = Math.floor(n / 3);
        f /= 3;
      }
      const ySigned = halton3 * 2 - 1; // [-1, 1] well-separated vertically

      if (i <= 11) {
        // Inner / midground 3D orbital cluster (11 unique service cards, strictly separated in Z)
        const theta0 = (i / 12) * Math.PI * 2;
        const theta = theta0 + orbit;
        const r = 0.36 + (i % 3) * 0.07;
        const x = r * Math.sin(theta);
        const y = ySigned * 0.33;
        const z = r * Math.cos(theta) - (i % 4) * 0.018;
        const depthNorm = clamp((z + 0.56) / 1.06, 0, 1);
        const h = lerp(0.11, 0.38, Math.pow(depthNorm, 1.35));
        return pose(x, y, z, h);
      }

      // Outer distant periphery (14 small cards) orbiting calmly on a wider, deeper cylinder
      const idx = i - 12;
      const theta = (idx / 14) * Math.PI * 2 + orbit * 0.55 + 0.42;
      const r = 0.62 + (idx % 3) * 0.08;
      const x = r * Math.sin(theta) * 0.74;
      const y = ySigned * 0.56;
      const z = -0.78 + 0.32 * Math.cos(theta);
      const h = lerp(0.055, 0.115, 0.5 + 0.5 * Math.cos(theta));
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
