import type { PosterKind, Vec2, Vec3 } from "./types";

// Scroll track & preset timeline constants
export const TRACK_END = 3.72;
export const CATEGORY_START = 1.5;
export const CATEGORY_STEP = 0.23;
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

// Poster texture atlas constants (16px padded gutter prevents mipmap bleeding across cards)
export const POSTER_PAD = 16;
export const POSTER_W = 480;
export const POSTER_H = 600;
export const ATLAS_W = 2048;
export const ATLAS_H = 2048;
export const CELL_W = 512;
export const CELL_H = 640;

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
export const PUSH_VEL = 4.4;
export const PUSH_DRAG = 4.8;
export const PUSH_MAX_SPEED = 2000;
export const SPRING_OMEGA = (2 * Math.PI) / 1.15;
export const SPRING_ZETA = 0.56;
export const TURN_OMEGA = (2 * Math.PI) / 1.5;
export const TURN_ZETA = 0.45;
export const TURN_LIMIT = 0.6;

// Optical post-process constants
export const PAPER_RGB: Vec3 = [245 / 255, 245 / 255, 247 / 255];
export const WAKE_MAX_DIM = 160;
export const WAKE_MAX_SPEED = 1700;
export const WAKE_MIN_SPEED = 12;
export const WAKE_DECAY = 0.35;
export const WAKE_LIVE_TIME = WAKE_DECAY * 7;
