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
      const parentIdx = isTucked ? (i - 12) % 12 : i;
      const p = CATEGORY_START + t * CATEGORY_STEP;
      const join = FEED_START + FEED_DURATION + parentIdx * FEED_INTERVAL;
      const lastJoin = FEED_START + FEED_DURATION + 11 * FEED_INTERVAL;
      const coast = clamp((p - lastJoin) / 0.08, 0, 1);
      const easedTime =
        0.08 * coast ** 3 * (1 - coast / 2) + Math.max(0, p - lastJoin - 0.08);
      const angle =
        -1.22 +
        (SLOT_ANGLE * (p - join - easedTime)) / FEED_INTERVAL +
        (1.6 * easedTime) / CATEGORY_STEP;
      const tilt = quatFromRotVec([0.195, 0, 0.145]);
      const radius = isTucked ? 0.442 : 0.475;
      const at = rotateByQuat(tilt, [
        radius * Math.sin(angle),
        isTucked ? -0.012 : 0,
        radius * Math.cos(angle),
      ]);
      return pose(
        ...at,
        isTucked ? 0.238 : 0.255,
        mulQuat(tilt, quatFromRotVec([0, angle, 0])),
      );
    }

    case 1: {
      // Local SEO — Rings: two crisp concentric counter-rotating radial rings (outer 12 + inner 10).
      // Uses y = -r * cos(angle) with the exact same angular phase as Carousels so the horizontal
      // 3D ring hinges smoothly 90° upright into a vertical circle — zero collapse, zero pass-through.
      const inner = i >= 12;
      const idx = inner ? i - 12 : i;
      const count = inner ? 10 : 12;
      const baseAngle = 0.165 - (idx * (Math.PI * 2)) / count;
      const angle = inner
        ? baseAngle - t * 1.15 - 0.12
        : baseAngle + t * 1.05;
      const r = inner ? 0.212 : 0.435;
      const h = inner ? 0.150 : 0.232;
      const z = (inner ? -0.18 : 0.08) - idx * 0.006;
      return pose(
        r * Math.sin(angle),
        -r * Math.cos(angle),
        z,
        h,
        quatFromEulerXYZ(0.04, 0.04, angle - Math.PI + (inner ? -0.16 : 0.18)),
      );
    }

    case 2: {
      // AI Agents — Grids: Premotio 3-column editorial grid with hero entry, mid-scroll zoom-out
      // showing all 3 alternating columns cleanly, and smooth zoom-in onto Web Dev for Rolls.
      const col = (i % 3) - 1;
      const row = Math.floor(i / 3);
      // Smooth zoom-out bell curve in the middle of Grids so all 3 columns frame cleanly in-pane
      const zoomOut = smoothstep(0.10, 0.34, t) * (1 - smoothstep(0.46, 0.72, t));
      const zoom = lerp(1.0, 0.56, zoomOut);
      // Center column glides down from row 1 (AI Agents) -> row 0 (Web Dev); side columns glide opposite
      const colGlide = smoothstep(0.06, 0.64, t);
      const pitchX = 0.79 * zoom;
      const pitchY = 1.07 * zoom;
      const h = 0.97 * zoom;
      const rowOffset = col === 0 ? 1 - row - colGlide : 1.35 - row + colGlide * 0.92;
      const y = rowOffset * pitchY;
      // Keep center column cleanly in front during handoff into Rolls
      const z = (col === 0 ? 0.08 : -0.06) - i * 0.002;
      return pose(col * pitchX, y, z, h);
    }

    case 3: {
      // Web Dev — Rolls: crisp single-focus centered vertical drum with generous margins,
      // bold rounded corners, and zero vertical overlap between adjacent cards.
      const slotOffset = i - 4 + (t - 0.30) * 1.25;
      const arcAngle = slotOffset * 1.10;
      const vis = 1 - smoothstep(Math.PI * 0.38, Math.PI * 0.52, Math.abs(arcAngle));
      const drumR = 1.56;
      const isCenter = Math.abs(arcAngle) < 0.45;
      // Push off-drum cards smoothly outward off-screen instead of shrinking in center
      const offX = vis < 0.01 ? ((i % 2 === 0 ? -1 : 1) * 1.55) : 0;
      const y = vis < 0.01 ? Math.sign(slotOffset || 1) * 1.65 : drumR * Math.sin(arcAngle);
      const z = (isCenter ? 0.12 : -0.18) + 0.32 * (Math.cos(arcAngle) - 1) - i * 0.002;
      return pose(
        offX,
        y,
        z,
        1.04 * vis,
        quatFromRotVec([-clamp(arcAngle, -1.2, 1.2) * 0.68, 0, 0]),
      );
    }

    case 4: {
      // E-Commerce — Fields: deep 36-card 3D starfield with primary service card gliding front-center.
      if (i === 0) {
        return pose(
          0.02 + Math.sin(t * 2.1) * 0.03,
          -0.02 + Math.cos(t * 1.7) * 0.025,
          0.42,
          0.62,
        );
      }
      const hashX = (((Math.sin(i * 127.1 + 31.7) * 43758.5453) % 1) + 1) % 1;
      const hashY = (((Math.sin(i * 269.5 + 183.3) * 43758.5453) % 1) + 1) % 1;
      const px = (hashX * 2 - 1) * 0.62;
      const py = (hashY * 2 - 1) * 0.68;
      const rawPhase = (i / 36 + t * 0.52) % 1;
      const depthPhase = rawPhase < 0 ? rawPhase + 1 : rawPhase;
      const spread = lerp(0.84, 1.16, depthPhase);
      const depthScale = lerp(0.10, 0.54, depthPhase * depthPhase);
      const edgeFade =
        smoothstep(0.0, 0.14, depthPhase) * (1 - smoothstep(0.84, 1.0, depthPhase));
      return pose(
        px * spread,
        py * spread,
        lerp(-1.2, 0.35, depthPhase) - i * 0.0008,
        depthScale * edgeFade,
      );
    }

    case 5: {
      // Social Media — Reveals: full-height centered posters expanding smoothly from center over the previous card.
      const cycle = t * 3.1;
      const age = cycle - i + 2.4;
      if (age <= 0 || age >= 3.3) {
        return pose(0, 0, 0.08 * i - 0.04 * cycle, 0);
      }
      const grow = Math.pow(clamp(age / 1.55, 0, 1), 1.15);
      const retire = 1 - smoothstep(2.75, 3.3, age);
      const h = 1.36 * grow * retire;
      const z = 0.08 * i - 0.04 * cycle;
      return pose(0, 0, z, h);
    }

    default: {
      // PPC & Ads — Trails: sweeping horizontal-arcing cascading ribbon of crisp upright cards.
      const norm = (i - 5.5) / 5.5;
      const wave = t * 2.6 - i * 0.36;
      const x = norm * 0.46 + 0.08 * Math.sin(wave);
      const y = 0.06 + 0.15 * Math.sin(wave * 0.85) - Math.abs(norm) * 0.05;
      const z = 0.18 - i * 0.032;
      return pose(
        x,
        y,
        z,
        0.54 - Math.abs(norm) * 0.06,
        quatFromEulerXYZ(0.02, -0.04, -0.035 * Math.cos(wave)),
      );
    }
  }
}
