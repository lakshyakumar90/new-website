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
  const a = (i * Math.PI) / 6 + t * 1.4;

  switch (kind) {
    case 0: {
      // SEO — Carousels: airy tilted orbital carousel with crisp neighbor spacing.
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
      const tilt = quatFromRotVec([0.155, 0, 0.135]);
      const at = rotateByQuat(tilt, [0.46 * Math.sin(angle), 0, 0.46 * Math.cos(angle)]);
      return pose(...at, 0.275, mulQuat(tilt, quatFromRotVec([0, angle, 0])));
    }

    case 1: {
      // Local SEO — Rings: two cleanly separated concentric counter-rotating rings (zero overlap).
      const inner = i >= 12;
      const localAngle = inner ? -a * 0.85 + 0.26 : a * 0.8;
      const r = inner ? 0.24 : 0.49;
      const z = inner ? 0.16 : -0.1;
      const h = inner ? 0.12 : 0.22;
      return pose(
        r * Math.sin(localAngle),
        r * Math.cos(localAngle),
        z,
        h,
        quatFromEulerXYZ(0.04, 0.04, -localAngle),
      );
    }

    case 2: {
      // AI Automation — Grids: crisp, non-overlapping 3x4 editorial grid with smooth column glide.
      const col = (i % 3) - 1;
      const row = Math.floor(i / 3);
      const dir = col === 0 ? -1 : 1;
      const pitchX = 0.34;
      const pitchY = 0.48;
      const baseRow = (1.5 - row) * pitchY;
      // Smooth continuous vertical offset centered around t=0.5 without slamming into neighbors
      const y = baseRow + dir * (t - 0.35) * 0.28;
      return pose(col * pitchX, y, col === 0 ? 0.04 : -0.02, 0.41);
    }

    case 3: {
      // AI Agents — Rolls: balanced cylindrical vertical drum framed cleanly inside the artwork pane.
      const slotOffset = i - 4.5 + t * 2.15;
      const arcAngle = slotOffset * 0.82;
      const absA = Math.abs(arcAngle);
      const vis = 1 - smoothstep(Math.PI * 0.46, Math.PI * 0.7, absA);
      const drumR = 0.62;
      return pose(
        0,
        drumR * Math.sin(arcAngle),
        0.28 * (Math.cos(arcAngle) - 1),
        0.54 * vis,
        quatFromRotVec([-arcAngle * 0.88, 0, 0]),
      );
    }

    case 4: {
      // Web Dev — Fields: structured 3D perspective tunnel (3 concentric golden rings receding in Z).
      // Replaces random clumping with a clean, iconic Premotio-style deep depth field.
      const ringIdx = i % 3;
      const slotInRing = Math.floor(i / 3); // 0..11
      const theta = (slotInRing * Math.PI * 2) / 12 + ringIdx * 0.28 + t * 0.14;
      const rawPhase = ((i * 0.273) % 1) + t * 0.42;
      const depthPhase = ((rawPhase % 1) + 1) % 1;
      const radialBase = ringIdx === 0 ? 0.28 : ringIdx === 1 ? 0.46 : 0.64;
      const perspSpread = lerp(0.45, 1.38, depthPhase);
      const x = Math.cos(theta) * radialBase * perspSpread;
      const y = Math.sin(theta) * radialBase * perspSpread * 0.92;
      const z = lerp(-1.35, 0.36, depthPhase);
      const scale = lerp(0.11, 0.31, depthPhase * depthPhase);
      const fade =
        smoothstep(0.0, 0.16, depthPhase) * (1 - smoothstep(0.84, 1.0, depthPhase));
      return pose(
        x,
        y,
        z,
        scale * fade,
        quatFromEulerXYZ(-y * 0.18, x * 0.18, 0),
      );
    }

    case 5: {
      // E-Commerce — Reveals: multi-layered telescopic diagonal cascade with crisp Z separation.
      const count = 12;
      const raw = (i - t * 2.2) % count;
      const k = raw < 0 ? raw + count : raw; // 0..12
      const norm = k / 5.5; // 0 = front hero, 1 = back of visible stack
      const inFade = smoothstep(0.0, 0.12, k);
      const outFade = 1 - smoothstep(4.8, 6.2, k);
      const h = lerp(0.56, 0.24, clamp(norm, 0, 1)) * inFade * outFade;
      const x = lerp(-0.14, 0.22, clamp(norm, 0, 1.2));
      const y = lerp(-0.08, 0.16, clamp(norm, 0, 1.2));
      const z = 0.28 - k * 0.16;
      return pose(
        x,
        y,
        z,
        h,
        quatFromEulerXYZ(0.04, -0.1 + clamp(norm, 0, 1) * 0.06, -0.02 * k),
      );
    }

    default: {
      // Growth & Ads — Trails: graceful sweeping diagonal S-curve 3D ribbon trail.
      const count = 12;
      const norm = (i - (count - 1) / 2) / ((count - 1) / 2); // -1..1
      const sweep = t * 1.85;
      const wave = sweep - i * 0.44;
      const x = norm * 0.39 + 0.055 * Math.sin(wave * 0.9);
      const y = -norm * 0.24 + 0.14 * Math.sin(wave);
      const z = -i * 0.055 + 0.22;
      const bank = -0.14 * Math.cos(wave) - norm * 0.06;
      const pitch = 0.08 * Math.sin(wave);
      const h = 0.34 - Math.abs(norm) * 0.05;
      return pose(x, y, z, h, quatFromEulerXYZ(pitch, -0.14, bank));
    }
  }
}
