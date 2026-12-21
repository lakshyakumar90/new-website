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
  const a = (i * Math.PI) / 6 + t * 1.15;

  switch (kind) {
    case 0: {
      // SEO — Carousels: large, bold, airy 3D orbital carousel.
      const p = CATEGORY_START + t * CATEGORY_STEP;
      const join = FEED_START + FEED_DURATION + i * FEED_INTERVAL;
      const lastJoin = FEED_START + FEED_DURATION + 11 * FEED_INTERVAL;
      const coast = clamp((p - lastJoin) / 0.08, 0, 1);
      const easedTime =
        0.08 * coast ** 3 * (1 - coast / 2) + Math.max(0, p - lastJoin - 0.08);
      const angle =
        -1.22 +
        (SLOT_ANGLE * (p - join - easedTime)) / FEED_INTERVAL +
        (1.6 * easedTime) / CATEGORY_STEP;
      const tilt = quatFromRotVec([0.145, 0, 0.125]);
      const at = rotateByQuat(tilt, [0.47 * Math.sin(angle), 0, 0.47 * Math.cos(angle)]);
      return pose(...at, 0.36, mulQuat(tilt, quatFromRotVec([0, angle, 0])));
    }

    case 1: {
      // Local SEO — Single clean, proper 12-card radial circle (no inner double ring).
      const r = 0.44;
      const z = 0.04 * Math.cos(a) - i * 0.002;
      return pose(
        r * Math.sin(a),
        r * Math.cos(a),
        z,
        0.295,
        quatFromEulerXYZ(0.06, 0.05, -a),
      );
    }

    case 2: {
      // AI Agents — Grids: hero-scale 3-column editorial grid with crisp gutters & zero overlap.
      const col = (i % 3) - 1;
      const row = Math.floor(i / 3);
      const dir = col === 0 ? -1 : 1;
      const pitchX = 0.44;
      const pitchY = 0.64;
      const y = (1.5 - row) * pitchY + dir * (t - 0.35) * 0.42;
      const z = (col === 0 ? 0.06 : 0) - i * 0.002;
      return pose(col * pitchX, y, z, 0.57);
    }

    case 3: {
      // Web Dev — Rolls: large, dramatic cylindrical rolling drum filling the artwork pane.
      const slotOffset = i - 4.5 + t * 2.1;
      const arcAngle = slotOffset * 0.84;
      const vis = 1 - smoothstep(Math.PI * 0.46, Math.PI * 0.72, Math.abs(arcAngle));
      const drumR = 1.16;
      return pose(
        0,
        drumR * Math.sin(arcAngle),
        0.34 * (Math.cos(arcAngle) - 1) - i * 0.002,
        0.96 * vis,
        quatFromRotVec([-arcAngle * 0.86, 0, 0]),
      );
    }

    case 4: {
      // E-Commerce — Fields: bold 24-card 3D depth tunnel with readable hero scale & smooth fade.
      const ringIdx = i % 2;
      const slotInRing = Math.floor(i / 2); // 0..11
      const theta = (slotInRing * Math.PI * 2) / 12 + ringIdx * 0.26 + t * 0.14;
      const rawPhase = ((i * 0.291) % 1) + t * 0.38;
      const depthPhase = ((rawPhase % 1) + 1) % 1;
      const radialBase = ringIdx === 0 ? 0.31 : 0.54;
      const perspSpread = lerp(0.55, 1.32, depthPhase);
      const x = Math.cos(theta) * radialBase * perspSpread;
      const y = Math.sin(theta) * radialBase * perspSpread * 0.9;
      const z = lerp(-1.15, 0.38, depthPhase) - i * 0.001;
      const scale = lerp(0.24, 0.64, depthPhase * depthPhase);
      const fade =
        smoothstep(0.0, 0.18, depthPhase) * (1 - smoothstep(0.82, 1.0, depthPhase));
      return pose(
        x,
        y,
        z,
        scale * fade,
        quatFromEulerXYZ(-y * 0.14, x * 0.14, 0),
      );
    }

    case 5: {
      // Social Media — Reveals: bold hero-scale telescopic nested Z-stack (zero pop/vanish).
      const count = 12;
      const raw = (i - t * 1.9) % count;
      const k = raw < 0 ? raw + count : raw;
      const norm = clamp(k / 4.5, 0, 1);
      const inFade = smoothstep(0.0, 0.25, k);
      const outFade = 1 - smoothstep(4.2, 5.6, k);
      const h = lerp(0.92, 0.44, norm) * inFade * outFade;
      const x = lerp(-0.1, 0.16, norm);
      const y = lerp(-0.05, 0.1, norm);
      const z = 0.32 - k * 0.18;
      return pose(
        x,
        y,
        z,
        h,
        quatFromEulerXYZ(0.03, -0.08 + norm * 0.05, -0.015 * k),
      );
    }

    default: {
      // PPC & Ads — Trails: large, sweeping diagonal S-curve ribbon of readable upright cards.
      const count = 12;
      const norm = (i - (count - 1) / 2) / ((count - 1) / 2);
      const sweep = t * 1.65;
      const wave = sweep - i * 0.42;
      const x = norm * 0.37 + 0.05 * Math.sin(wave * 0.9);
      const y = -norm * 0.19 + 0.12 * Math.sin(wave);
      const z = 0.28 - i * 0.065;
      const bank = -0.11 * Math.cos(wave) - norm * 0.04;
      const pitch = 0.06 * Math.sin(wave);
      const h = 0.58 - Math.abs(norm) * 0.06;
      return pose(x, y, z, h, quatFromEulerXYZ(pitch, -0.11, bank));
    }
  }
}
