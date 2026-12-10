"use client";

import { useEffect, useRef } from "react";

type PosterKind =
  | "red"
  | "blue"
  | "paper"
  | "upward"
  | "signal"
  | "nor"
  | "building"
  | "rainbow";

type Particle = {
  poster: number;
  angle: number;
  phase: number;
  duration: number;
  baseRotation: number;
  spin: number;
  pitchFreq: number;
  pitchPhase: number;
  yawFreq: number;
  yawPhase: number;
  sizeMul: number;
};

const POSTER_W = 256;
const POSTER_H = 320;
const ATLAS_W = 1024;
const ATLAS_H = 1024;
const CELL_W = 256;
const CELL_H = 512;

const KINDS: PosterKind[] = [
  "red",
  "blue",
  "paper",
  "upward",
  "signal",
  "nor",
  "building",
  "rainbow",
];

function drawText(
  ctx: CanvasRenderingContext2D,
  str: string,
  x: number,
  y: number,
  size: number,
  color: string,
  weight = 700,
  align: CanvasTextAlign = "left",
) {
  ctx.fillStyle = color;
  ctx.font = `${weight} ${size}px Arial, Helvetica, sans-serif`;
  ctx.textAlign = align;
  ctx.fillText(str, x, y);
}

function paintPosterInto(
  ctx: CanvasRenderingContext2D,
  kind: PosterKind,
  seed: number,
) {
  const W = 320;
  const H = 400;
  ctx.save();
  ctx.scale(POSTER_W / W, POSTER_H / H);

  const rnd = (n: number) => {
    const x = Math.sin(seed * 127.1 + n * 311.7) * 43758.5453;
    return x - Math.floor(x);
  };

  switch (kind) {
    case "red": {
      const g = ctx.createLinearGradient(0, 0, W, H);
      g.addColorStop(0, "#d80f2e");
      g.addColorStop(1, "#a30a20");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, H);

      const fg = ctx.createRadialGradient(128, 150, 6, 128, 150, 52);
      fg.addColorStop(0, "#1a1a1a");
      fg.addColorStop(0.75, "#111");
      fg.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = fg;
      ctx.beginPath();
      ctx.arc(128, 150, 52, 0, Math.PI * 2);
      ctx.fill();

      const cg = ctx.createRadialGradient(170, 105, 4, 185, 120, 46);
      cg.addColorStop(0, "#ffffff");
      cg.addColorStop(0.35, "#c9ced4");
      cg.addColorStop(0.62, "#5a6068");
      cg.addColorStop(0.82, "#e8eaed");
      cg.addColorStop(1, "#8b9096");
      ctx.fillStyle = cg;
      ctx.beginPath();
      ctx.arc(185, 120, 46, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = "rgba(255,255,255,.85)";
      ctx.beginPath();
      ctx.ellipse(168, 102, 12, 7, -0.6, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case "blue": {
      const g = ctx.createLinearGradient(0, 0, 0, H);
      g.addColorStop(0, "#2f8fd0");
      g.addColorStop(1, "#79c4ec");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, H);

      ctx.fillStyle = "#ddd6c8";
      ctx.beginPath();
      ctx.moveTo(W, H);
      ctx.lineTo(W, 235);
      ctx.lineTo(185, H);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = "#efe9dc";
      ctx.beginPath();
      ctx.moveTo(W, 235);
      ctx.lineTo(238, 268);
      ctx.lineTo(238, H);
      ctx.lineTo(185, H);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = "#101114";
      ctx.beginPath();
      ctx.moveTo(72, 330);
      ctx.bezierCurveTo(70, 240, 120, 205, 150, 150);
      ctx.bezierCurveTo(168, 118, 205, 105, 218, 128);
      ctx.bezierCurveTo(230, 150, 212, 182, 196, 205);
      ctx.bezierCurveTo(178, 232, 150, 258, 148, 330);
      ctx.closePath();
      ctx.fill();

      const hg = ctx.createLinearGradient(120, 120, 220, 260);
      hg.addColorStop(0, "rgba(255,255,255,.35)");
      hg.addColorStop(0.5, "rgba(255,255,255,0)");
      ctx.fillStyle = hg;
      ctx.fill();
      break;
    }
    case "paper": {
      ctx.fillStyle = "#eceae6";
      ctx.fillRect(0, 0, W, H);
      drawText(ctx, "Paper", 28, 78, 44, "#141414");
      drawText(ctx, "Takes", 28, 124, 44, "#141414");
      drawText(ctx, "Flight", 28, 170, 44, "#141414");
      drawText(ctx, "STUDIO PAPER — 2026", 28, 200, 11, "#8a877f", 600);

      for (let i = 0; i < 7; i++) {
        ctx.fillStyle = `rgba(214,32,32,${0.1 + i * 0.1})`;
        ctx.beginPath();
        ctx.moveTo(190 + i * 9, 300 - i * 4);
        ctx.lineTo(285 + i * 9, 235 - i * 4);
        ctx.lineTo(215 + i * 9, 205 - i * 4);
        ctx.closePath();
        ctx.fill();
      }
      ctx.fillStyle = "#d81f26";
      ctx.beginPath();
      ctx.moveTo(196, 296);
      ctx.lineTo(288, 228);
      ctx.lineTo(222, 198);
      ctx.lineTo(228, 252);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = "rgba(0,0,0,.18)";
      ctx.beginPath();
      ctx.moveTo(196, 296);
      ctx.lineTo(288, 228);
      ctx.lineTo(228, 252);
      ctx.closePath();
      ctx.fill();
      break;
    }
    case "upward": {
      ctx.fillStyle = "#16100d";
      ctx.fillRect(0, 0, W, H);
      for (let i = 0; i < 9; i++) {
        const y = 60 + i * 34;
        const g = ctx.createLinearGradient(0, y, 0, y + 46);
        g.addColorStop(0, "rgba(255,120,30,0)");
        g.addColorStop(0.5, `rgba(255,${90 + i * 8},25,${0.5 - i * 0.04})`);
        g.addColorStop(1, "rgba(255,80,20,0)");
        ctx.fillStyle = g;
        ctx.fillRect(35 + i * 6, y, W - 70 - i * 12, 46);
      }
      drawText(ctx, "Upward", 30, H - 34, 46, "#f4efe8", 800);
      break;
    }
    case "signal": {
      ctx.fillStyle = "#0b0b0d";
      ctx.fillRect(0, 0, W, H);
      const g = ctx.createLinearGradient(0, 190, W, 205);
      g.addColorStop(0, "rgba(255,60,20,0)");
      g.addColorStop(0.45, "rgba(255,90,25,.95)");
      g.addColorStop(0.55, "#ffd9a8");
      g.addColorStop(1, "rgba(255,60,20,0)");
      ctx.fillStyle = g;
      ctx.fillRect(0, 186, W, 22);

      const rg = ctx.createRadialGradient(150, 197, 2, 150, 197, 120);
      rg.addColorStop(0, "rgba(255,140,60,.55)");
      rg.addColorStop(1, "rgba(255,80,30,0)");
      ctx.fillStyle = rg;
      ctx.fillRect(0, 60, W, 280);

      drawText(ctx, "SIGNAL", 26, 46, 15, "#e8e4dc", 700);
      drawText(ctx, "Signal", 26, H - 30, 30, "#e8e4dc", 600);
      break;
    }
    case "nor": {
      const g = ctx.createLinearGradient(0, 0, W, H);
      g.addColorStop(0, "#ddd0ba");
      g.addColorStop(1, "#c3b198");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, H);
      drawText(ctx, "NØR", 26, 52, 34, "#1c1a16", 800);

      ctx.fillStyle = "#171512";
      ctx.beginPath();
      ctx.moveTo(105, H);
      ctx.lineTo(105, 235);
      ctx.quadraticCurveTo(160, 175, 215, 235);
      ctx.lineTo(215, H);
      ctx.closePath();
      ctx.fill();

      for (let i = 0; i < 5; i++) {
        ctx.fillStyle = "rgba(220,205,180,.5)";
        ctx.fillRect(122 + i * 18, 258 + Math.abs(i - 2) * -8, 5, 130);
      }
      break;
    }
    case "building": {
      ctx.fillStyle = "#f0efe9";
      ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = "#d8261f";
      ctx.fillRect(150, 55, 130, 130);
      ctx.fillStyle = "#2b2b2b";
      for (let i = 0; i < 10; i++) ctx.fillRect(45, 120 + i * 22, 130, 9);
      ctx.fillStyle = "#555";
      for (let i = 0; i < 10; i++) ctx.fillRect(55, 126 + i * 22, 110, 3);
      drawText(ctx, "Concrete", 150, 235, 21, "#191919", 700);
      drawText(ctx, "Poetry", 150, 262, 21, "#191919", 700);
      drawText(
        ctx,
        `N°${3 + Math.floor(rnd(1) * 6)} — PRINT STUDY`,
        28,
        H - 26,
        11,
        "#8a877f",
        600,
      );
      break;
    }
    case "rainbow": {
      ctx.fillStyle = "#f4f2ee";
      ctx.fillRect(0, 0, W, H);
      const cols = ["#ff5a3c", "#ffb03a", "#3ac6ff", "#7a5cff", "#ff3c8a"];
      cols.forEach((col, i) => {
        for (let k = 0; k < 5; k++) {
          const x = 80 + i * 38 + k * 6;
          const y = 250 - i * 26;
          const g = ctx.createRadialGradient(x, y, 4, x, y, 85);
          g.addColorStop(0, col + "cc");
          g.addColorStop(1, col + "00");
          ctx.fillStyle = g;
          ctx.beginPath();
          ctx.arc(x, y, 85, 0, Math.PI * 2);
          ctx.fill();
        }
      });
      drawText(ctx, "FLUX", 28, 56, 30, "#161616", 800);
      break;
    }
  }

  ctx.restore();
}

function buildPosterAtlas(): HTMLCanvasElement {
  const atlas = document.createElement("canvas");
  atlas.width = ATLAS_W;
  atlas.height = ATLAS_H;
  const ctx = atlas.getContext("2d")!;
  ctx.clearRect(0, 0, ATLAS_W, ATLAS_H);

  KINDS.forEach((kind, i) => {
    const col = i % 4;
    const row = Math.floor(i / 4);
    ctx.save();
    ctx.translate(col * CELL_W, row * CELL_H);
    ctx.beginPath();
    ctx.rect(0, 0, POSTER_W, POSTER_H);
    ctx.clip();
    paintPosterInto(ctx, kind, i + 1);
    ctx.restore();
  });

  return atlas;
}

function createParticles(): Particle[] {
  const N = 26;
  return Array.from({ length: N }, (_, i) => {
    const golden = i * 2.399963;
    return {
      poster: i % KINDS.length,
      angle: golden + Math.sin(i * 91.7) * 0.16,
      phase: (i / N + Math.sin(i * 47.3) * 0.015 + 1) % 1,
      duration: 7.5 + (i % 5) * 1.1,
      baseRotation: Math.sin(i * 63.1) * 0.85,
      spin: (Math.sin(i * 29.7) > 0 ? 1 : -1) * (0.45 + (i % 4) * 0.3),
      pitchFreq: 2.2 + (i % 4) * 0.8,
      pitchPhase: i * 1.37,
      yawFreq: 3.1 + (i % 3) * 0.9,
      yawPhase: i * 2.11,
      sizeMul: 0.78 + ((i * 37) % 5) * 0.11,
    };
  });
}

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

const CARD_VERT_SHADER = `
attribute vec2 aPos;

uniform vec2 uResolution;
uniform vec2 uCenter;
uniform vec2 uSize;
uniform vec2 uRadialDir;
uniform float uRotZ;
uniform float uRotX;
uniform float uRotY;
uniform float uPad;
uniform float uSmearPx;
uniform float uAberrPx;

varying vec2 vCardUv;
varying vec2 vSmearUv;
varying vec2 vAberrUv;

void main() {
  // Expand quad slightly by uPad so radial smear & chromatic aberration bleed smoothly
  vec2 local = aPos * (0.5 + uPad);

  // 3D Euler rotation (yaw -> pitch -> roll) with subtle perspective foreshortening
  float cx = cos(uRotX), sx = sin(uRotX);
  float cy = cos(uRotY), sy = sin(uRotY);
  float cz = cos(uRotZ), sz = sin(uRotZ);

  // Local axes in 3D before projection
  vec3 px = vec3(local.x * uSize.x, local.y * uSize.y, 0.0);

  // Yaw around Y
  vec3 p1 = vec3(px.x * cy + px.z * sy, px.y, -px.x * sy + px.z * cy);
  // Pitch around X
  vec3 p2 = vec3(p1.x, p1.y * cx - p1.z * sx, p1.y * sx + p1.z * cx);
  // Roll around Z
  vec3 p3 = vec3(p2.x * cz - p2.y * sz, p2.x * sz + p2.y * cz, p2.z);

  float persp = 900.0 / max(900.0 - p3.z, 240.0);
  vec2 screenPos = uCenter + p3.xy * persp;

  // Compute 2D Jacobian of UV -> screen pixels to map screen radial vector into card UV space
  vec3 ax1 = vec3(uSize.x * cy, 0.0, -uSize.x * sy);
  vec3 ax2 = vec3(ax1.x, -ax1.z * sx, ax1.z * cx);
  vec2 ax = vec2(ax2.x * cz - ax2.y * sz, ax2.x * sz + ax2.y * cz);

  vec3 ay1 = vec3(0.0, uSize.y, 0.0);
  vec3 ay2 = vec3(0.0, ay1.y * cx, ay1.y * sx);
  vec2 ay = vec2(ay2.x * cz - ay2.y * sz, ay2.x * sz + ay2.y * cz);

  float det = ax.x * ay.y - ax.y * ay.x;
  float safeDet = (det >= 0.0 ? 1.0 : -1.0) * max(abs(det), 120.0);
  vec2 radialUv = vec2(
    (ay.y * uRadialDir.x - ay.x * uRadialDir.y) / safeDet,
    (-ax.y * uRadialDir.x + ax.x * uRadialDir.y) / safeDet
  );

  vec2 smearUv = radialUv * uSmearPx;
  float smearLen = length(smearUv);
  if (smearLen > 0.45) smearUv *= 0.45 / smearLen;

  vec2 aberrUv = radialUv * uAberrPx;
  float aberrLen = length(aberrUv);
  if (aberrLen > 0.18) aberrUv *= 0.18 / aberrLen;

  vCardUv = local + 0.5;
  vSmearUv = smearUv;
  vAberrUv = aberrUv;

  vec2 ndc = (screenPos / uResolution) * 2.0 - 1.0;
  ndc.y = -ndc.y;
  gl_Position = vec4(ndc, 0.0, 1.0);
}
`;

const CARD_FRAG_SHADER = `
precision mediump float;

uniform sampler2D uAtlas;
uniform vec2 uAtlasOffset;
uniform vec2 uAtlasScale;
uniform float uAlpha;
uniform float uSoftness;

varying vec2 vCardUv;
varying vec2 vSmearUv;
varying vec2 vAberrUv;

vec4 samplePoster(vec2 uv) {
  float edge = 0.012 + uSoftness * 0.03;
  float mx = smoothstep(0.0, edge, uv.x) * smoothstep(1.0, 1.0 - edge, uv.x);
  float my = smoothstep(0.0, edge, uv.y) * smoothstep(1.0, 1.0 - edge, uv.y);
  float mask = mx * my;
  if (mask <= 0.001) return vec4(0.0);
  vec2 atlasUv = uAtlasOffset + clamp(uv, 0.0, 1.0) * uAtlasScale;
  vec4 col = texture2D(uAtlas, atlasUv);
  return vec4(col.rgb, col.a * mask);
}

void main() {
  // 7-tap directional radial smear + prismatic RGB chromatic aberration
  vec3 accum = vec3(0.0);
  float alphaAccum = 0.0;
  float weightSum = 0.0;

  // Orthogonal soft jitter for slight optical defocus near the portal
  vec2 perp = vec2(-vSmearUv.y, vSmearUv.x) * (0.18 + uSoftness * 0.45);

  for (int i = 0; i < 7; i++) {
    float fi = float(i) / 6.0;
    // Sample from current position trailing back toward the portal center
    float t = fi * fi;
    float w = 1.0 - fi * 0.72;
    vec2 baseUv = vCardUv - vSmearUv * t;
    vec2 jitter = perp * (mod(float(i), 2.0) == 0.0 ? 0.5 : -0.5) * uSoftness;

    vec4 sR = samplePoster(baseUv + vAberrUv + jitter);
    vec4 sG = samplePoster(baseUv + jitter * 0.35);
    vec4 sB = samplePoster(baseUv - vAberrUv - jitter);

    accum.r += sR.r * sR.a * w;
    accum.g += sG.g * sG.a * w;
    accum.b += sB.b * sB.a * w;
    alphaAccum += ((sR.a + sG.a + sB.a) / 3.0) * w;
    weightSum += w;
  }

  float finalAlpha = (alphaAccum / weightSum) * uAlpha;
  if (finalAlpha <= 0.004) discard;

  vec3 finalRgb = accum / max(alphaAccum, 0.001);
  gl_FragColor = vec4(finalRgb, finalAlpha);
}
`;

const GLOW_VERT_SHADER = `
attribute vec2 aPos;
uniform vec2 uResolution;
uniform vec2 uCenter;
uniform float uRadius;
varying vec2 vLocal;

void main() {
  vLocal = aPos;
  vec2 screenPos = uCenter + aPos * uRadius;
  vec2 ndc = (screenPos / uResolution) * 2.0 - 1.0;
  ndc.y = -ndc.y;
  gl_Position = vec4(ndc, 0.0, 1.0);
}
`;

const GLOW_FRAG_SHADER = `
precision mediump float;
uniform float uInnerAlpha;
uniform float uMidAlpha;
varying vec2 vLocal;

void main() {
  float d = length(vLocal);
  if (d >= 1.0) discard;
  float a = d < 0.35
    ? mix(uInnerAlpha, uMidAlpha, d / 0.35)
    : mix(uMidAlpha, 0.0, (d - 0.35) / 0.65);
  a *= (1.0 - d) * (1.0 - d * 0.35);
  gl_FragColor = vec4(1.0, 1.0, 1.0, a);
}
`;

function compileShader(
  gl: WebGLRenderingContext,
  type: number,
  source: string,
): WebGLShader | null {
  const shader = gl.createShader(type);
  if (!shader) return null;
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    gl.deleteShader(shader);
    return null;
  }
  return shader;
}

function createProgram(
  gl: WebGLRenderingContext,
  vertSrc: string,
  fragSrc: string,
): WebGLProgram | null {
  const vs = compileShader(gl, gl.VERTEX_SHADER, vertSrc);
  const fs = compileShader(gl, gl.FRAGMENT_SHADER, fragSrc);
  if (!vs || !fs) return null;
  const prog = gl.createProgram();
  if (!prog) return null;
  gl.attachShader(prog, vs);
  gl.attachShader(prog, fs);
  gl.linkProgram(prog);
  gl.deleteShader(vs);
  gl.deleteShader(fs);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
    gl.deleteProgram(prog);
    return null;
  }
  return prog;
}

export default function CanvasHero() {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const particles = createParticles();
    const order = new Int32Array(particles.length);
    const depths = new Float32Array(particles.length);
    for (let i = 0; i < particles.length; i++) order[i] = i;

    const atlasCanvas = buildPosterAtlas();
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    let raf = 0;
    let vw = 0;
    let vh = 0;
    let dpr = 1;
    let portalX = 0;
    let portalY = 0;
    let targetX = 0;
    let targetY = 0;
    let burst = 0;
    let hidden = document.hidden;
    const start = performance.now();

    const gl =
      (canvas.getContext("webgl2", {
        alpha: false,
        antialias: true,
        powerPreference: "high-performance",
      }) as WebGLRenderingContext | null) ||
      (canvas.getContext("webgl", {
        alpha: false,
        antialias: true,
        powerPreference: "high-performance",
      }) as WebGLRenderingContext | null);

    let cleanupRenderer: (() => void) | null = null;
    let renderFrame: ((now: number) => void) | null = null;

    if (gl) {
      const cardProg = createProgram(gl, CARD_VERT_SHADER, CARD_FRAG_SHADER);
      const glowProg = createProgram(gl, GLOW_VERT_SHADER, GLOW_FRAG_SHADER);

      if (cardProg && glowProg) {
        const quadBuf = gl.createBuffer();
        gl.bindBuffer(gl.ARRAY_BUFFER, quadBuf);
        gl.bufferData(
          gl.ARRAY_BUFFER,
          new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]),
          gl.STATIC_DRAW,
        );

        const tex = gl.createTexture();
        gl.bindTexture(gl.TEXTURE_2D, tex);
        gl.texImage2D(
          gl.TEXTURE_2D,
          0,
          gl.RGBA,
          gl.RGBA,
          gl.UNSIGNED_BYTE,
          atlasCanvas,
        );
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        gl.texParameteri(
          gl.TEXTURE_2D,
          gl.TEXTURE_MIN_FILTER,
          gl.LINEAR_MIPMAP_LINEAR,
        );
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
        gl.generateMipmap(gl.TEXTURE_2D);

        const cLoc = {
          aPos: gl.getAttribLocation(cardProg, "aPos"),
          uResolution: gl.getUniformLocation(cardProg, "uResolution"),
          uCenter: gl.getUniformLocation(cardProg, "uCenter"),
          uSize: gl.getUniformLocation(cardProg, "uSize"),
          uRadialDir: gl.getUniformLocation(cardProg, "uRadialDir"),
          uRotZ: gl.getUniformLocation(cardProg, "uRotZ"),
          uRotX: gl.getUniformLocation(cardProg, "uRotX"),
          uRotY: gl.getUniformLocation(cardProg, "uRotY"),
          uPad: gl.getUniformLocation(cardProg, "uPad"),
          uSmearPx: gl.getUniformLocation(cardProg, "uSmearPx"),
          uAberrPx: gl.getUniformLocation(cardProg, "uAberrPx"),
          uAtlas: gl.getUniformLocation(cardProg, "uAtlas"),
          uAtlasOffset: gl.getUniformLocation(cardProg, "uAtlasOffset"),
          uAtlasScale: gl.getUniformLocation(cardProg, "uAtlasScale"),
          uAlpha: gl.getUniformLocation(cardProg, "uAlpha"),
          uSoftness: gl.getUniformLocation(cardProg, "uSoftness"),
        };

        const gLoc = {
          aPos: gl.getAttribLocation(glowProg, "aPos"),
          uResolution: gl.getUniformLocation(glowProg, "uResolution"),
          uCenter: gl.getUniformLocation(glowProg, "uCenter"),
          uRadius: gl.getUniformLocation(glowProg, "uRadius"),
          uInnerAlpha: gl.getUniformLocation(glowProg, "uInnerAlpha"),
          uMidAlpha: gl.getUniformLocation(glowProg, "uMidAlpha"),
        };

        gl.enable(gl.BLEND);
        gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);

        const atlasScaleU = POSTER_W / ATLAS_W;
        const atlasScaleV = POSTER_H / ATLAS_H;

        const drawGlow = (
          cx: number,
          cy: number,
          radius: number,
          innerAlpha: number,
          midAlpha: number,
        ) => {
          gl.useProgram(glowProg);
          gl.bindBuffer(gl.ARRAY_BUFFER, quadBuf);
          gl.enableVertexAttribArray(gLoc.aPos);
          gl.vertexAttribPointer(gLoc.aPos, 2, gl.FLOAT, false, 0, 0);
          gl.uniform2f(gLoc.uResolution, vw, vh);
          gl.uniform2f(gLoc.uCenter, cx, cy);
          gl.uniform1f(gLoc.uRadius, radius);
          gl.uniform1f(gLoc.uInnerAlpha, innerAlpha);
          gl.uniform1f(gLoc.uMidAlpha, midAlpha);
          gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
        };

        renderFrame = (now: number) => {
          const t = (now - start) / 1000;
          portalX = lerp(portalX, targetX, 0.045);
          portalY = lerp(portalY, targetY, 0.045);
          burst = Math.max(0, burst - 0.008);

          gl.viewport(0, 0, canvas.width, canvas.height);
          gl.clearColor(0xf3 / 255, 0xf4 / 255, 0xf5 / 255, 1.0);
          gl.clear(gl.COLOR_BUFFER_BIT);

          const cx = vw / 2 + portalX;
          const cy = vh / 2 + portalY;

          drawGlow(cx, cy, Math.max(vw, vh) * 0.42, 0.95, 0.35);

          const maxR = Math.hypot(vw, vh) / 2 + 260;
          const baseW = clamp(Math.min(vw, vh) * 0.21, 104, 196);
          const speedBoost = 1 + burst * 1.6;
          const drift = t * speedBoost;

          for (let i = 0; i < particles.length; i++) {
            const p = particles[i];
            depths[i] = (((drift / p.duration + p.phase) % 1) + 1) % 1;
          }
          order.sort((a, b) => depths[a] - depths[b]);

          gl.useProgram(cardProg);
          gl.bindBuffer(gl.ARRAY_BUFFER, quadBuf);
          gl.enableVertexAttribArray(cLoc.aPos);
          gl.vertexAttribPointer(cLoc.aPos, 2, gl.FLOAT, false, 0, 0);

          gl.activeTexture(gl.TEXTURE0);
          gl.bindTexture(gl.TEXTURE_2D, tex);
          gl.uniform1i(cLoc.uAtlas, 0);
          gl.uniform2f(cLoc.uResolution, vw, vh);
          gl.uniform2f(cLoc.uAtlasScale, atlasScaleU, atlasScaleV);
          gl.uniform1f(cLoc.uPad, 0.45);

          for (let idx = 0; idx < particles.length; idx++) {
            const i = order[idx];
            const p = particles[i];
            const d = depths[i];

            const radius = maxR * Math.pow(d, 2.35);
            const dirX = Math.cos(p.angle);
            const dirY = Math.sin(p.angle);
            const x = cx + dirX * radius;
            const y = cy + dirY * radius;

            const scale = (0.16 + Math.pow(d, 1.65) * 1.15) * p.sizeMul;
            const w = baseW * scale * (1 + burst * 0.12);
            const h = w * (POSTER_H / POSTER_W);

            const rotZ = p.angle + p.baseRotation + d * p.spin;
            const rotX = Math.sin(d * p.pitchFreq * Math.PI + p.pitchPhase) * 0.62;
            const rotY = Math.cos(d * p.yawFreq * Math.PI + p.yawPhase) * 0.55;

            const centerBlur = clamp((0.38 - d) / 0.38, 0, 1);
            const smearPx =
              (centerBlur * centerBlur * 54 + 4 + burst * centerBlur * 32) *
              (0.45 + d * 0.8);
            const aberrPx =
              (2.5 + centerBlur * 16 + burst * 9) * (0.45 + d * 0.75);
            const softness = centerBlur * 0.85 + burst * centerBlur * 0.3;
            const fadeIn = clamp(d / 0.045, 0, 1);
            const alpha = fadeIn * 0.98;

            const col = p.poster % 4;
            const row = Math.floor(p.poster / 4);
            gl.uniform2f(
              cLoc.uAtlasOffset,
              (col * CELL_W) / ATLAS_W,
              (row * CELL_H) / ATLAS_H,
            );
            gl.uniform2f(cLoc.uCenter, x, y);
            gl.uniform2f(cLoc.uSize, w, h);
            gl.uniform2f(cLoc.uRadialDir, dirX, dirY);
            gl.uniform1f(cLoc.uRotZ, rotZ);
            gl.uniform1f(cLoc.uRotX, rotX);
            gl.uniform1f(cLoc.uRotY, rotY);
            gl.uniform1f(cLoc.uSmearPx, smearPx);
            gl.uniform1f(cLoc.uAberrPx, aberrPx);
            gl.uniform1f(cLoc.uAlpha, alpha);
            gl.uniform1f(cLoc.uSoftness, softness);

            gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
          }

          drawGlow(cx, cy, 46 + burst * 60, 0.55 + burst * 0.3, 0.15);
        };

        cleanupRenderer = () => {
          gl.deleteTexture(tex);
          gl.deleteBuffer(quadBuf);
          gl.deleteProgram(cardProg);
          gl.deleteProgram(glowProg);
        };
      }
    }

    // Fast Canvas 2D fallback using pre-baked blur mipmaps (zero ctx.filter in loop)
    if (!renderFrame) {
      const ctx = canvas.getContext("2d");
      if (!ctx) return;

      const blurLevels = [0, 3, 7, 13];
      const mipmaps = KINDS.map((_, idx) => {
        const col = idx % 4;
        const row = Math.floor(idx / 4);
        return blurLevels.map((blur) => {
          const pad = blur * 2;
          const c = document.createElement("canvas");
          c.width = POSTER_W + pad * 2;
          c.height = POSTER_H + pad * 2;
          const mctx = c.getContext("2d")!;
          if (blur > 0) mctx.filter = `blur(${blur}px)`;
          mctx.drawImage(
            atlasCanvas,
            col * CELL_W,
            row * CELL_H,
            POSTER_W,
            POSTER_H,
            pad,
            pad,
            POSTER_W,
            POSTER_H,
          );
          return { canvas: c, pad };
        });
      });

      renderFrame = (now: number) => {
        const t = (now - start) / 1000;
        portalX = lerp(portalX, targetX, 0.045);
        portalY = lerp(portalY, targetY, 0.045);
        burst = Math.max(0, burst - 0.008);

        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.globalAlpha = 1;
        ctx.fillStyle = "#f3f4f5";
        ctx.fillRect(0, 0, vw, vh);

        const cx = vw / 2 + portalX;
        const cy = vh / 2 + portalY;
        const maxR = Math.hypot(vw, vh) / 2 + 260;
        const baseW = clamp(Math.min(vw, vh) * 0.21, 104, 196);
        const speedBoost = 1 + burst * 1.6;
        const drift = t * speedBoost;

        for (let i = 0; i < particles.length; i++) {
          const p = particles[i];
          depths[i] = (((drift / p.duration + p.phase) % 1) + 1) % 1;
        }
        order.sort((a, b) => depths[a] - depths[b]);

        for (let idx = 0; idx < particles.length; idx++) {
          const i = order[idx];
          const p = particles[i];
          const d = depths[i];
          const radius = maxR * Math.pow(d, 2.35);
          const x = cx + Math.cos(p.angle) * radius;
          const y = cy + Math.sin(p.angle) * radius;
          const scale = (0.16 + Math.pow(d, 1.65) * 1.15) * p.sizeMul;
          const w = baseW * scale * (1 + burst * 0.12);
          const h = w * (POSTER_H / POSTER_W);

          const centerBlur = clamp((0.36 - d) / 0.36, 0, 1);
          const level =
            centerBlur > 0.66 ? 3 : centerBlur > 0.33 ? 2 : centerBlur > 0.08 ? 1 : 0;
          const sprite = mipmaps[p.poster][level];
          const padScale = w / POSTER_W;
          const padW = sprite.pad * padScale;

          ctx.save();
          ctx.translate(x, y);
          ctx.rotate(p.angle + p.baseRotation + d * p.spin);
          ctx.globalAlpha = clamp(d / 0.045, 0, 1) * 0.98;
          ctx.drawImage(
            sprite.canvas,
            -w / 2 - padW,
            -h / 2 - padW,
            w + padW * 2,
            h + padW * 2,
          );
          ctx.restore();
        }
      };
    }

    const resize = () => {
      dpr = Math.min(window.devicePixelRatio || 1, 1.75);
      vw = canvas.clientWidth;
      vh = canvas.clientHeight;
      canvas.width = Math.max(1, Math.round(vw * dpr));
      canvas.height = Math.max(1, Math.round(vh * dpr));
    };
    resize();

    const ro = new ResizeObserver(resize);
    ro.observe(canvas);

    const onPointerMove = (e: PointerEvent) => {
      targetX = (e.clientX / Math.max(vw, 1) - 0.5) * vw * 0.07;
      targetY = (e.clientY / Math.max(vh, 1) - 0.5) * vh * 0.07;
    };
    const onPointerDown = () => {
      burst = 1;
    };
    const loop = (now: number) => {
      if (!hidden && renderFrame) {
        renderFrame(now);
        raf = requestAnimationFrame(loop);
      }
    };
    const onVisibilityChange = () => {
      hidden = document.hidden;
      if (!hidden && !reduced) {
        cancelAnimationFrame(raf);
        raf = requestAnimationFrame(loop);
      }
    };

    window.addEventListener("pointermove", onPointerMove, { passive: true });
    window.addEventListener("pointerdown", onPointerDown, { passive: true });
    document.addEventListener("visibilitychange", onVisibilityChange);

    if (reduced) {
      renderFrame(start + 5200);
    } else {
      raf = requestAnimationFrame(loop);
    }

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("visibilitychange", onVisibilityChange);
      cleanupRenderer?.();
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      aria-label="Poster cards bursting outward from the centre of the screen"
      role="img"
      className="absolute inset-0 h-full w-full"
    >
      Poster cards flying outward from the centre.
    </canvas>
  );
}
