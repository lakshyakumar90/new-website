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
      // AI Agents — Grids: Premotio 3-column editorial grid.
      // 1) Top inner-ring AI Agents card (i = 4) grows straight out in front of the intact ring.
      // 2) Whole grid zooms out smoothly (1.0 -> 0.56) while columns glide in opposite vertical
      //    directions (center glides down from AI Agents -> Web Dev; side columns glide upward).
      // 3) Zooms back in onto Web Dev (i = 1) while side columns slide cleanly off-screen left/right.
      const col = (i % 3) - 1;
      const row = Math.floor(i / 3);
      const zoomOut = smoothstep(0.08, 0.34, t) * (1 - smoothstep(0.50, 0.78, t));
      const zoom = lerp(1.0, 0.56, zoomOut);
      const colGlide = smoothstep(0.08, 0.70, t);
      const sideExit = col !== 0 ? smoothstep(0.64, 0.96, t) * 0.95 : 0;
      const pitchX = 0.78 * zoom;
      const pitchY = 1.06 * zoom;
      const h = 0.96 * zoom;
      const rowOffset = col === 0 ? 1 - row - colGlide : 1.42 - row + colGlide * 1.15;
      const y = rowOffset * pitchY;
      const heroBoost = i === 4 ? (1 - colGlide) * 0.28 : i === 1 ? colGlide * 0.28 : 0;
      const z = (col === 0 ? 0.08 : -0.08) + heroBoost - i * 0.002;
      return pose(col * (pitchX + sideExit), y, z, h);
    }

    case 3: {
      // Web Dev — Rolls: true Premotio front-facing curved vertical roller (00:18-00:23).
      // Starts completely isolated on Web Dev (i = 4) with heavily rounded corners and generous
      // margins (zero top/bottom peeking), then rolls seamlessly flush edge-to-edge into E-Commerce (i = 5).
      const scrollRoll = smoothstep(0.24, 0.88, t);
      const slotOffset = i - 4 - scrollRoll;
      const arcAngle = -slotOffset * 0.86;
      const dist = Math.abs(arcAngle);
      // Keep non-Web-Dev cards hidden until the roll actually starts, so Web Dev sits 100% solo at 00:18-00:20
      const rollActive = i === 4 ? 1 : smoothstep(0.02, 0.16, scrollRoll);
      const vis = (1 - smoothstep(0.96, 1.24, dist)) * rollActive;
      const ellipY = 1.12;
      const ellipZ = 0.42;
      // Non-active cards exit horizontally to their own side so they NEVER cross behind Web Dev
      const sideSign = i % 3 === 0 ? -1 : 1;
      const offX = vis < 0.01 ? sideSign * 1.85 : 0;
      const y = vis < 0.01 ? (i === 5 ? -1.55 : Math.sign(arcAngle || 1) * 1.65) : ellipY * Math.sin(arcAngle);
      const z = (dist < 0.88 ? 0.14 : -0.24) + ellipZ * (Math.cos(arcAngle) - 1) - i * 0.002;
      return pose(
        offX,
        y,
        z,
        1.06 * vis,
        quatFromRotVec([clamp(arcAngle, -1.1, 1.1) * 0.72, 0, 0]),
      );
    }

    case 4: {
      // E-Commerce — Fields: E-Commerce (i = 0) flattens from Rolls to medium-large center (h=0.68)
      // while 35 depth-cloud cards IMMEDIATELY peel out from behind it and fly through 3D Z-space.
      if (i === 0) {
        const drift = smoothstep(0.38, 0.96, t);
        return pose(
          lerp(0, -0.14, drift) + Math.sin(t * 2.0) * 0.02,
          lerp(0, -0.06, drift) + Math.cos(t * 1.6) * 0.02,
          lerp(0.26, 0.56, drift),
          lerp(0.68, 0.36, drift) * (1 - smoothstep(0.86, 1.0, t)),
        );
      }
      // Start burst slightly negative so cards are already peeling out from behind E-Commerce on arrival
      const burst = smoothstep(-0.12, 0.24, t);
      const hashX = (((Math.sin(i * 127.1 + 31.7) * 43758.5453) % 1) + 1) % 1;
      const hashY = (((Math.sin(i * 269.5 + 183.3) * 43758.5453) % 1) + 1) % 1;
      // Golden-angle radial bias + hash for balanced full-pane coverage
      const px = (hashX * 2 - 1) * 0.76 * burst;
      const py = (hashY * 2 - 1) * 0.66 * burst;
      const rawPhase = (i / 36 + t * 0.62) % 1;
      const depthPhase = rawPhase < 0 ? rawPhase + 1 : rawPhase;
      const spread = lerp(0.72, 1.24, depthPhase);
      const depthScale = lerp(0.12, 0.54, depthPhase * depthPhase);
      const edgeFade =
        smoothstep(0.0, 0.12, depthPhase) * (1 - smoothstep(0.84, 1.0, depthPhase));
      return pose(
        px * spread,
        py * spread,
        lerp(-1.40, 0.38, depthPhase) - i * 0.0008,
        depthScale * edgeFade * burst,
      );
    }

    case 5: {
      // Social Media — Reveals: nested center-outward zoom stack matching Premotio 00:41-00:48.
      const cycle = t * 3.2;
      const age = cycle - i + 2.3;
      if (age <= 0 || age >= 3.4) {
        return pose(0, 0, 0.08 * i - 0.04 * cycle, 0);
      }
      const grow = Math.pow(clamp(age / 1.35, 0, 1), 1.12);
      const retire = 1 - smoothstep(2.85, 3.4, age);
      const h = 1.38 * grow * retire;
      const z = 0.09 * i - 0.04 * cycle;
      return pose(0, 0, z, h);
    }

    default: {
      // PPC & Ads — Trails: sweeping diagonal-to-horizontal S-curve cascade matching Premotio 00:51-00:57.
      const norm = (i - 5.5) / 5.5;
      const wave = t * 2.5 - i * 0.34;
      const x = norm * 0.46 + 0.06 * Math.sin(wave);
      const y = -norm * 0.10 + 0.13 * Math.sin(wave * 0.85);
      const z = 0.24 - i * 0.036;
      return pose(
        x,
        y,
        z,
        0.55 - Math.abs(norm) * 0.05,
        quatFromEulerXYZ(0.015, -0.035, -0.03 * Math.cos(wave)),
      );
    }
  }
}
