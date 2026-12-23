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
      // 1) Arrive tightly zoomed on AI Agents (i = 5) with uniform thin white gutters.
      // 2) Smoothly unzoom with generous spacing as background columns (AI Agents + above/left)
      //    recede in Z while Web Dev (i = 6) glides forward in Z and rises in front of them.
      // 3) Zoom back in as Web Dev (i = 6) takes dead-center stage cleanly for the Rolls handoff.
      const col = (i % 4) - 1;
      const row = Math.floor(i / 4);
      const pan = smoothstep(0.16, 0.86, t);
      const unzoom = smoothstep(0.10, 0.44, t) * (1 - smoothstep(0.62, 0.92, t));
      const zoom = lerp(1.24, 0.76, unzoom);
      // Generous Premotio breathing room opens up between cards during unzoom
      const pitchX = lerp(0.708, 0.82, unzoom) * zoom;
      const pitchY = lerp(1.015, 1.12, unzoom) * zoom;
      // Center column (col 0) drifts downward while right column (col 1) rises upward
      const colShiftY = col % 2 === 0 ? -0.58 * pan : 0.48 * pan - 0.48;
      // 3D depth separation during unzoom: Web Dev (i = 6) comes forward in front of
      // receding background cards (AI Agents, PPC & Ads above, Local SEO / Data & BI behind)
      const isWebDev = i === 6;
      const webDevLift = smoothstep(0.22, 0.56, t) * (1 - smoothstep(0.76, 0.94, t));
      const z = isWebDev
        ? 0.08 + 0.48 * webDevLift
        : 0.08 - 0.36 * unzoom - i * 0.002;
      const scaleBoost = isWebDev ? 1 + 0.18 * webDevLift : 1 - 0.06 * unzoom;
      // Web Dev leads slightly inward and upward as it comes forward in Z, overlapping
      // the receding background cards before locking dead-center (x=0, y=0) as pan -> 1.
      const x = (col - pan) * pitchX - (isWebDev ? 0.15 * webDevLift : 0);
      const y = isWebDev
        ? (1 - row + 0.48 * pan - 0.48) * pitchY * (1 - smoothstep(0.60, 0.86, t)) +
          0.16 * webDevLift
        : (1 - row + colShiftY) * pitchY;
      return pose(x, y, z, 0.96 * zoom * scaleBoost);
    }

    case 3: {
      // Keep the two sheets on one continuous arc, including during reverse scroll.
      const progress = smoothstep(0.27, 0.89, t);
      // The sheet arc spans 1.10 radians, leaving a narrow gap per turn.
      const angle = (4 + progress - i) * 1.135;
      // Keep the neighbouring sheet at full scale until it clears the frame.
      const edge = smoothstep(0.67, 1.09, Math.abs(angle));
      const height = 1.10 * (1 - smoothstep(1.09, 1.135, Math.abs(angle)));
      return pose(
        0,
        Math.sin(angle) + Math.sign(angle) * 0.24 * edge,
        Math.cos(angle) - 1,
        height,
        quatFromRotVec([-angle, 0, 0]),
      );
    }

    case 4: {
      // Distant sheets drift outward as the foreground cluster crosses the pane.
      if (i === 0) {
        const drift = smoothstep(0.18, 1, t);
        return pose(-0.16 * drift, -0.035 * drift, 0.46, lerp(0.48, 0.25, drift));
      }
      const phase = (i * 0.618034 + t * 0.52) % 1;
      const angle = i * 1.731 + t * 0.52;
      const radius = lerp(0.82, 0.23, phase) * (0.77 + 0.23 * Math.sin(i * 7.1));
      const envelope = smoothstep(0, 0.1, phase) * (1 - smoothstep(0.91, 1, phase));
      return pose(
        radius * Math.cos(angle) + 0.09 * Math.sin(5 * t + i),
        radius * Math.sin(angle),
        lerp(-1.25, 0.38, phase),
        (0.041 + 0.35 * phase ** 2.7) * envelope,
      );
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
