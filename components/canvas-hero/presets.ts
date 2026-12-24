import {
  CATEGORY_START,
  CATEGORY_STEP,
  FEED_DURATION,
  FEED_INTERVAL,
  FEED_START,
  SLOT_ANGLE,
  ROLL_STEP,
  ROLL_ARC,
  ROLL_RADIUS,
} from "./constants";
import {
  clamp,
  lerp,
  mulQuat,
  quatFromEulerXYZ,
  quatFromRotVec,
  rotateByQuat,
  smootherstep,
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
      const tilt = quatFromRotVec([0.18, 0, 0.145]);
      const radius = isTucked ? 0.40 : 0.433;
      const at = rotateByQuat(tilt, [
        radius * Math.sin(angle),
        isTucked ? -0.012 : 0,
        radius * Math.cos(angle),
      ]);
      return pose(
        ...at,
        isTucked ? 0.18 : 0.205,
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
      const radius = inner ? 0.218 : 0.405;
      return pose(
        radius * Math.sin(angle),
        -radius * Math.cos(angle),
        (inner ? -0.18 : 0.08) - idx * 0.006,
        inner ? 0.174 : 0.19,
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
      const pan = smoothstep(0.38, 0.88, t);
      const unzoom = smoothstep(0.38, 0.60, t) * (1 - smoothstep(0.67, 0.9, t));
      const zoom = lerp(1.14, 0.72, unzoom);
      const pitchX = lerp(0.86, 0.93, unzoom) * zoom;
      const pitchY = lerp(1.10, 1.16, unzoom) * zoom;
      // Right column (col = +1, Web Dev at row 0) glides monotonically from top-right (+0.68)
      // directly to dead-center (0, 0) by t = 0.88, then zooms cleanly in place to fit.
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
      // Moving the centers and bending the meshes through the same arc keeps
      // the seam at a constant angle as the next sheet comes around.
      // Center Web Dev at turn=0 and E-Commerce at turn=1 so each fills the drum.
      const turn = smoothstep(0.12, 0.73, t);
      const angle = (4 + turn - i) * ROLL_STEP;
      return pose(
        0,
        ROLL_RADIUS * Math.sin(angle),
        ROLL_RADIUS * (Math.cos(angle) - 1),
        i === 4 || i === 5 ? ROLL_RADIUS * ROLL_ARC : 0,
        quatFromRotVec([-angle, 0, 0]),
      );
    }

    case 4: {
      // E-Commerce — Fields: strictly fixed, non-crossing Z planes for all 12 core cards.
      // Social Media (i=1) sits on the frontmost fixed plane (z=0.36), starting visibly BELOW
      // E-Commerce (i=0, z=0.28) and gliding smoothly upward in front of it.
      const flow = smoothstep(0.0, 1.0, t);
      if (i < 12) {
        // [baseX, baseY, fixedZ, hBase, dx, dy]
        const cluster: [number, number, number, number, number, number][] = [
          [0.0, 0.02, 0.28, 0.38, 0.0, -0.01], // 0: E-Commerce (center anchor, z=0.28)
          [0.14, -0.22, 0.36, 0.23, -0.10, 0.20], // 1: Social Media (frontmost z=0.36, rises from below)
          [-0.14, 0.06, 0.20, 0.31, 0.03, -0.02], // 2: PPC & Ads
          [0.14, -0.14, 0.14, 0.26, -0.035, 0.025], // 3: UI/UX
          [-0.08, -0.17, 0.08, 0.25, 0.028, 0.02], // 4: Mobile Apps
          [0.04, 0.19, 0.02, 0.28, -0.02, -0.03], // 5: Web Apps
          [-0.18, -0.08, -0.04, 0.24, 0.032, 0.018], // 6: Data & BI
          [0.19, 0.12, -0.10, 0.23, -0.028, -0.022], // 7: AI SEO
          [-0.12, 0.19, -0.16, 0.26, 0.022, -0.025], // 8: SEO
          [0.11, -0.21, -0.22, 0.22, -0.02, 0.028], // 9: Local SEO
          [-0.03, 0.12, -0.28, 0.27, 0.018, -0.018], // 10: AI Agents
          [0.01, -0.09, -0.34, 0.29, -0.015, 0.02], // 11: Web Dev
        ];
        const [bx, by, z, hb, dx, dy] = cluster[i]!;
        const x = bx + dx * flow;
        const y = by + dy * flow;
        const h =
          i === 0
            ? lerp(hb, 0.37, flow)
            : i === 1
              ? lerp(0.23, 0.34, flow)
              : hb;
        return pose(x, y, z, h);
      }
      // Outer periphery ring strictly outside the central hero cluster.
      const idx = i - 12;
      const golden = idx * 2.399963 + 0.4;
      const baseR = 0.34 + (((idx * 37) % 100) / 100) * 0.22;
      const r = baseR + 0.045 * flow;
      const x = Math.cos(golden) * r * 1.08;
      const y = Math.sin(golden) * r * 0.96;
      const z = -0.65 - ((idx % 6) / 5) * 0.30;
      const h = 0.045 + (((idx * 19) % 100) / 100) * 0.040;
      return pose(x, y, z, h);
    }

    case 5: {
      // Social Media — Reveals: slow, consistent constant-speed 4-card nested zoom-through stack.
      if (i < 4) {
        const phase = t * 2.05 - i + 1.0;
        if (phase < -0.88 || phase > 2.05) {
          return pose(0, 0, -0.6, 0);
        }
        let h = 0;
        if (phase < 1.0) {
          const u = clamp((phase + 0.88) / 1.88, 0, 1);
          h = 0.35 * smootherstep(0, 1, u) + 0.65 * u;
        } else {
          h = lerp(1.00, 1.03, smootherstep(1.0, 1.75, phase));
        }
        return pose(0, 0, 0.08 + i * 0.10, h);
      }
      return pose(0, 0, -0.68, 0);
    }

    default: {
      // PPC & Ads — Trails: stationary C-arc stamp trail.
      // Bottom cards (0..5) sit in place and fade away while top cards (6..11) appear
      // one by one from right to left across the top arc. Zero rotation.
      const TRAIL_SPOTS: [number, number][] = [
        [-0.27, -0.18], // 0
        [-0.19, -0.22], // 1
        [-0.09, -0.24], // 2
        [0.02, -0.22], // 3
        [0.13, -0.17], // 4
        [0.22, -0.04], // 5: PPC & Ads (middle-right bend, handed off from Reveals)
        [0.24, 0.11], // 6 (top right -> moving left)
        [0.17, 0.21], // 7
        [0.07, 0.25], // 8
        [-0.04, 0.23], // 9
        [-0.14, 0.16], // 10
        [-0.22, 0.06], // 11: SEO (newest front-left card)
      ];
      if (i < 0 || i >= TRAIL_SPOTS.length) return pose(0, 0, -0.6, 0);
      const [x, y] = TRAIL_SPOTS[i]!;
      const head = lerp(5.0, 11.4, smoothstep(0.02, 0.96, t));
      const appear = i <= 5 ? 1 : smoothstep(i - 0.55, i + 0.15, head);
      if (appear <= 0.001) return pose(x, y, -0.20 + i * 0.05, 0);
      return pose(x, y, -0.20 + i * 0.05, 0.31 * lerp(0.88, 1.0, appear));
    }
  }
}
