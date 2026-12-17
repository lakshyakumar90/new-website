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
  const a = (i * Math.PI) / 6 + t * 1.6;
  switch (kind) {
    case 0: {
      // Carousels: one slot passes the left edge per arrival, then coasts smoothly.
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
      return pose(...at, 0.285, mulQuat(tilt, quatFromRotVec([0, angle, 0])));
    }
    case 1: {
      // Rings: two concentric counter-rotating radial rings.
      const inner = i >= 12;
      const angle = inner ? -a + 0.26 : a;
      const r = inner ? 0.21 : 0.43;
      return pose(
        r * Math.sin(angle),
        r * Math.cos(angle),
        inner ? 0.08 : 0,
        inner ? 0.185 : 0.275,
        quatFromEulerXYZ(0.11, 0.1, -angle + 0.28),
      );
    }
    case 2: {
      // Grids: hero-scale 3-column editorial grid with alternating vertical column glides.
      const col = (i % 3) - 1;
      const row = Math.floor(i / 3);
      const dir = col === 0 ? -1 : 1;
      const y = (1.5 - row) * 1.38 + dir * t * 0.92;
      return pose(col * 0.92, y, 0, 1.28);
    }
    case 3: {
      // Rolls: giant cylindrical vertical rolling drum with flush adjacent cards.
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
      // Fields: deep 3D multi-depth starfield spread across the entire artwork pane.
      const hashX = (((Math.sin(i * 127.1 + 31.7) * 43758.5453) % 1) + 1) % 1;
      const hashY = (((Math.sin(i * 269.5 + 183.3) * 43758.5453) % 1) + 1) % 1;
      const px = (hashX * 2 - 1) * 0.62;
      const py = (hashY * 2 - 1) * 0.68;
      const rawPhase = (i / 36 + t * 0.52) % 1;
      const depthPhase = rawPhase < 0 ? rawPhase + 1 : rawPhase;
      const spread = lerp(0.84, 1.14, depthPhase);
      const depthScale = lerp(0.1, 0.5, depthPhase * depthPhase);
      const edgeFade =
        smoothstep(0.0, 0.14, depthPhase) * (1 - smoothstep(0.84, 1.0, depthPhase));
      return pose(
        px * spread,
        py * spread,
        lerp(-1.15, 0.35, depthPhase),
        depthScale * edgeFade,
      );
    }
    case 5: {
      // Reveals: telescopic concentric nested posters peeling outward in crisp Z-layers.
      const progress = i - 3.0 - t * 3.1;
      const u = clamp((progress + 2.6) / 3.8, 0, 1);
      const h = 1.54 * Math.pow(u, 1.32) * (1 - smoothstep(0.92, 1.0, u));
      return pose(0, 0, -progress * 0.09, h);
    }
    default: {
      // Trails: centered horizontal ribbon trail of upright posters sweeping across the pane.
      const norm = (i - 5.5) / 5.5;
      const wave = t * 2.8 - i * 0.34;
      const x = norm * 0.48 + 0.08 * Math.sin(wave);
      const y = 0.08 + 0.14 * Math.sin(wave * 0.85) - Math.abs(norm) * 0.05;
      return pose(x, y, -i * 0.024, 0.56 - Math.abs(norm) * 0.06);
    }
  }
}
