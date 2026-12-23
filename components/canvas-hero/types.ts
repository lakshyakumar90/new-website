export type PosterKind =
  | "seo"
  | "local-seo"
  | "ai-agents"
  | "web-dev"
  | "ecommerce"
  | "social-media"
  | "ppc-ads"
  | "ui-ux"
  | "mobile-apps"
  | "web-apps"
  | "data-bi"
  | "ai-seo";

export type Vec2 = [number, number];
export type Vec3 = [number, number, number];
export type Quat = [number, number, number, number];

export type FrameSize = { width: number; height: number };

export type PointerState = {
  x: number;
  y: number;
  vx: number;
  vy: number;
  active: boolean;
};

export type Spring1D = { x: number; v: number };

export type WindMode = {
  k: Vec3;
  along: Vec3;
  swirl: Vec3;
  phase: number;
  beat: number;
};

export type WindField = {
  flow: number;
  toWay: number;
  gusts: number;
  sway: number[];
  modes: WindMode[];
};

export type Rail = {
  n: number;
  angle: number;
  cos: number;
  sin: number;
  roll: number;
  half: number;
  near: number;
  R: number;
  a: number;
  from: number;
  off: number;
  leaves: Quat;
  rho: number;
  z: number;
  exit: number;
  freeAt: number;
  life: number;
  reach: number;
};

export type AeroState = {
  at: Vec3;
  bend: number;
  bends: number;
  axis: number;
  flutter: number;
  flutters: number;
  phase: number;
};

export type PaperSmooth = {
  bend: number;
  flutter: number;
  axis: number;
  phase: number;
};

export type Sheet = {
  n: number;
  picture: number;
  born: number;
  rail: Rail;
  flight: Float32Array;
  axis: number;
  curl: number;
  thrown: number;
  phase: number;
  offset: { x: Spring1D; y: Spring1D };
  felt: Vec2;
  turn: { x: Spring1D; y: Spring1D; z: Spring1D };
  aero: AeroState | null;
  smooth: PaperSmooth | null;
};

export type Pose = {
  n: number;
  picture: number;
  m: number;
  wrapped: boolean;
  s: number;
  toward: number;
  angle: number;
  roll: number;
  phase: number;
  axis: number;
  pushed: Vec2;
  x: number;
  y: number;
  q: Quat;
  bend: number;
  flutter: number;
  depth: number;
};

export type FrozenCard = {
  sheetRef?: Sheet;
  picture: number;
  baseWorld: Vec3;
  baseQuat: Quat;
  baseBend: number;
  baseFlutter: number;
  baseAxis: number;
  basePhase: number;
  m: number;
  tubeActive: boolean;
  s: number;
  toward: number;
  roll: number;
  angle: number;
  isFill: boolean;
  slotAngle: number;
  gatherStart: number;
  gatherDur: number;
  peelStart: number;
  peelDur: number;
  gridCol: number;
  gridRow: number;
  releaseIndex: number;
  previewSlot: number;
  offset: { x: Spring1D; y: Spring1D };
  felt: Vec2;
  turn: { x: Spring1D; y: Spring1D; z: Spring1D };
  thrown: number;
  curl: number;
  wavePhase: number;
  smooth: PaperSmooth | null;
  lastBaseScreen: Vec2;
  lastScreen: Vec2;
  lastOffsetMask: number;
  lastGather: number;
};

export type DrawCard = {
  aspect?: number;
  picture: number;
  worldAt: Vec3;
  q: Quat;
  bend: number;
  axis: number;
  flutter: number;
  phase: number;
  size: number;
  corner: number;
  alpha: number;
  depth: number;
  flightDepth?: number;
  carouselLens?: number;
  sheetId?: number;
  onRing?: boolean;
  tube: [number, number, number, number];
  way: [number, number, number, number];
};

export type CanvasHeroProps = {
  onScrollProgress?: (progress: number) => void;
};
