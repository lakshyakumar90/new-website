import type { PosterKind, Vec2, Vec3 } from "./types";

// Scroll track & preset timeline constants
export const TRACK_END = 3.64;
export const SERVICE_MARKS = [1.5, 1.754, 1.964, 2.174, 2.384, 2.714, 3.094] as const;
// Navigation lands on a hold, independently of each pose start.
export const SERVICE_LANDINGS = SERVICE_MARKS.map((m, i) =>
  i < 5 ? 8530 / 9 + 126 * i : Math.round(m * 600 + 22),
);
export const CATEGORY_START = SERVICE_MARKS[0];
export const CATEGORY_STEP = 0.205;

// Single full-height sheet fills the visible front arc of the drum; the next
// sheet enters across a narrow seam only once scrolling starts.
export const ROLL_ARC = 2.40;
export const ROLL_STEP = ROLL_ARC + 0.048;
export const ROLL_RADIUS = 0.60;
export const ROLL_CLIP_NZ = 0.38;

export function serviceStage(progress: number) {
  if (progress < CATEGORY_START) return (progress - CATEGORY_START) / CATEGORY_STEP;
  const last = SERVICE_MARKS.length - 1;
  for (let i = 0; i < last; i++) {
    const end = SERVICE_MARKS[i + 1];
    if (progress < end) {
      const start = SERVICE_MARKS[i];
      return i + (progress - start) / (end - start);
    }
  }
  return last + (progress - SERVICE_MARKS[last]) / CATEGORY_STEP;
}

// Keep projection and pose origins aligned with .motion-stage container queries.
// WebGL coordinates are relative to the viewport center with y pointing up.
export function serviceField(width: number, height: number, viewportWidth: number) {
  const portrait = width < 700;
  const fieldWidth = portrait ? width : width < 1040 ? width * .4695 : width - viewportWidth * .584;
  const fieldHeight = portrait ? height * .54147 : height;
  return {
    fieldWidth,
    fieldHeight,
    centerX: (width - fieldWidth) / 2,
    centerY: (height - fieldHeight) / 2,
  };
}

export const FEED_START = 1.14;
export const FEED_INTERVAL = 0.021;
export const FEED_DURATION = 0.118;
export const SLOT_ANGLE = Math.PI / 6;

export const rowDistance = (row: number, width: number) =>
  (row % 2 === 0 ? 2.65 : -2.65) * (width < 768 ? 0.55 : 1);

// Perspective, cylinder peel & sloped grid constants
export const FOCAL_V = 1000;
export const PEEL_START = 0.31;
export const PEEL_SWEEP = 0.29;
export const GATHER_START = 0.05;
export const PRE_PEEL_ROT = 3.05;
export const GRID_GUTTER = 1.095;
export const GRID_PITCH = -1.01;
export const GRID_ROLL = 0.5;
export const GRID_DEPTH = 0.41;
export const RELEASE_ANGLE = 1.98;
export const gridHeight = (w: number, h: number) =>
  w < 768 ? Math.min(w * 0.45, h * 0.31) : Math.max(h * 0.315, w * 0.132);

export const GOLDEN_ANGLE = Math.PI * (3 - Math.sqrt(5));
export const POWER_EXP = 0.6;
export const POWER_SHIFT = 0.35;
export const RING_SCALE = 0.55;
export const NEAR_RANGE: Vec2 = [0.7, 1.2];
export const EXIT_ANGLE = (50 * Math.PI) / 180;
export const CARD_ASPECT = 0.68;

// Poster texture atlas constants (4K Retina 4096x4096 with 32px padded gutters for sharp rotated cards)
export const POSTER_PAD = 32;
export const POSTER_W = 960;
export const POSTER_H = 1200;
export const ATLAS_W = 4096;
export const ATLAS_H = 4096;
export const CELL_W = 1024;
export const CELL_H = 1280;

export const KINDS: PosterKind[] = [
  "seo",
  "local-seo",
  "ai-agents",
  "web-dev",
  "ecommerce",
  "social-media",
  "ppc-ads",
  "ui-ux",
  "mobile-apps",
  "web-apps",
  "data-bi",
  "ai-seo",
];

// Aerodynamic flight table constants
export const FLIGHT_STRIDE = 8;
export const FLIGHT_STEPS = 480;
export const FLIGHT_SAMPLE_STEP = 4;
export const FLIGHT_SAMPLES = FLIGHT_STEPS / FLIGHT_SAMPLE_STEP; // 120
export const WIND_FLOW = 1000;
export const WIND_TURB = 0.25;
export const WIND_SWIRL = 2.8;
export const WIND_WAVELENGTH = 580;

// Velocity-driven paper bend & flutter constants
export const AERO_FULL_SPEED = 2200;
export const AERO_BEND = 1.25;
export const AERO_FLUTTER = 0.075;
export const AERO_TAKES = 10;
export const AERO_LETS = 5;
export const AERO_SWING = 4;
export const PAPER_FOLLOW_TAU = 0.13;

// Simulation & spring constants
export const SUBSTEP = 1 / 120;
export const MAX_DT = 0.1;
export const INITIAL_DELAY = 0.2;
export const DETACH_BLEND = 0.4;

export const PUSH_RADIUS_FRAC = 0.42;
export const PUSH_RADIUS_MIN = 190;
export const PUSH_BASE = 1950;
export const PUSH_VEL = 2.1;
export const PUSH_DRAG = 2.3;
export const PUSH_MAX_SPEED = 2000;
export const SPRING_OMEGA = (2 * Math.PI) / 1.15;
export const SPRING_ZETA = 0.82;
export const TURN_OMEGA = (2 * Math.PI) / 1.5;
export const TURN_ZETA = 0.76;
export const TURN_LIMIT = 0.6;

// Optical post-process constants
export const PAPER_RGB: Vec3 = [245 / 255, 245 / 255, 247 / 255];
export const WAKE_MAX_DIM = 160;
export const WAKE_MAX_SPEED = 1700;
export const WAKE_MIN_SPEED = 12;
export const WAKE_DECAY = 0.35;
export const WAKE_LIVE_TIME = WAKE_DECAY * 7;
