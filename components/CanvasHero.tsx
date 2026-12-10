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

type Poster = {
  canvas: HTMLCanvasElement;
  red: HTMLCanvasElement;
  blue: HTMLCanvasElement;
};

type Particle = {
  poster: number;
  angle: number;
  phase: number;
  duration: number;
  baseRotation: number;
  spin: number;
  tumbleFreq: number;
  tumblePhase: number;
  sizeMul: number;
};

const W = 320;
const H = 400;

function makeCanvas(): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement("canvas");
  c.width = W;
  c.height = H;
  const ctx = c.getContext("2d")!;
  return [c, ctx];
}

function text(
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

function paintPoster(kind: PosterKind, seed: number): HTMLCanvasElement {
  const [c, ctx] = makeCanvas();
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
      // fuzzy black disc
      const fg = ctx.createRadialGradient(128, 150, 6, 128, 150, 52);
      fg.addColorStop(0, "#1a1a1a");
      fg.addColorStop(0.75, "#111");
      fg.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = fg;
      ctx.beginPath();
      ctx.arc(128, 150, 52, 0, Math.PI * 2);
      ctx.fill();
      // chrome disc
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
      // plinth, bottom-right wedge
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
      // black sculpture blob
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
      text(ctx, "Paper", 28, 78, 44, "#141414");
      text(ctx, "Takes", 28, 124, 44, "#141414");
      text(ctx, "Flight", 28, 170, 44, "#141414");
      text(ctx, "STUDIO PAPER — 2026", 28, 200, 11, "#8a877f", 600);
      // red paper plane, motion-smeared triangles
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
      text(ctx, "Upward", 30, H - 34, 46, "#f4efe8", 800);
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
      text(ctx, "SIGNAL", 26, 46, 15, "#e8e4dc", 700);
      text(ctx, "Signal", 26, H - 30, 30, "#e8e4dc", 600);
      break;
    }
    case "nor": {
      const g = ctx.createLinearGradient(0, 0, W, H);
      g.addColorStop(0, "#ddd0ba");
      g.addColorStop(1, "#c3b198");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, H);
      text(ctx, "NOR", 26, 52, 34, "#1c1a16", 800);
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
      text(ctx, "Concrete", 150, 235, 21, "#191919", 700);
      text(ctx, "Poetry", 150, 262, 21, "#191919", 700);
      text(ctx, `N°${3 + Math.floor(rnd(1) * 6)} — PRINT STUDY`, 28, H - 26, 11, "#8a877f", 600);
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
      text(ctx, "FLUX", 28, 56, 30, "#161616", 800);
      break;
    }
  }
  return c;
}

function tinted(src: HTMLCanvasElement, color: string): HTMLCanvasElement {
  const [c, ctx] = makeCanvas();
  ctx.drawImage(src, 0, 0);
  ctx.globalCompositeOperation = "source-atop";
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, W, H);
  return c;
}

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

export default function CanvasHero() {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const kinds: PosterKind[] = [
      "red", "blue", "paper", "upward", "signal", "nor", "building", "rainbow",
    ];
    const posters: Poster[] = kinds.map((k, i) => {
      const base = paintPoster(k, i + 1);
      return {
        canvas: base,
        red: tinted(base, "rgba(255,30,70,0.6)"),
        blue: tinted(base, "rgba(30,90,255,0.6)"),
      };
    });

    const N = 24;
    const particles: Particle[] = Array.from({ length: N }, (_, i) => {
      const golden = i * 2.399963; // golden angle spread
      return {
        poster: i % posters.length,
        angle: golden + (Math.sin(i * 91.7) * 0.16),
        phase: (i / N + Math.sin(i * 47.3) * 0.015 + 1) % 1,
        duration: 7.5 + (i % 5) * 1.1,
        baseRotation: Math.sin(i * 63.1) * 0.9,
        spin: (Math.sin(i * 29.7) > 0 ? 1 : -1) * (0.5 + (i % 4) * 0.35),
        tumbleFreq: 4 + (i % 4) * 1.6,
        tumblePhase: i * 1.37,
        sizeMul: 0.78 + ((i * 37) % 5) * 0.11,
      };
    });

    let raf = 0;
    let vw = 0;
    let vh = 0;
    let dpr = 1;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    // pointer-driven portal drift + click burst
    let portalX = 0;
    let portalY = 0;
    let targetX = 0;
    let targetY = 0;
    let burst = 0;
    const start = performance.now();

    const resize = () => {
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      vw = canvas.clientWidth;
      vh = canvas.clientHeight;
      canvas.width = Math.round(vw * dpr);
      canvas.height = Math.round(vh * dpr);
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
    window.addEventListener("pointermove", onPointerMove, { passive: true });
    window.addEventListener("pointerdown", onPointerDown, { passive: true });

    const drawCard = (
      img: HTMLCanvasElement,
      x: number,
      y: number,
      w: number,
      radial: number,
      baseRot: number,
      tumbleX: number,
      stretch: number,
      blurPx: number,
      alpha: number,
    ) => {
      const h = w * (H / W);
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(radial);
      ctx.rotate(baseRot);
      ctx.scale(stretch * tumbleX, 1 / Math.sqrt(stretch));
      ctx.globalAlpha = alpha;
      if (blurPx > 0.3) ctx.filter = `blur(${blurPx.toFixed(1)}px)`;
      else ctx.filter = "none";
      ctx.drawImage(img, -w / 2, -h / 2, w, h);
      ctx.restore();
    };

    const frame = (now: number) => {
      const t = (now - start) / 1000;
      portalX = lerp(portalX, targetX, 0.045);
      portalY = lerp(portalY, targetY, 0.045);
      burst = Math.max(0, burst - 0.008);

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.globalAlpha = 1;
      ctx.filter = "none";
      ctx.globalCompositeOperation = "source-over";
      ctx.fillStyle = "#f3f4f5";
      ctx.fillRect(0, 0, vw, vh);

      const cx = vw / 2 + portalX;
      const cy = vh / 2 + portalY;

      // soft light at the portal mouth
      const glow = ctx.createRadialGradient(cx, cy, 0, cx, cy, Math.max(vw, vh) * 0.42);
      glow.addColorStop(0, "rgba(255,255,255,0.95)");
      glow.addColorStop(0.35, "rgba(255,255,255,0.35)");
      glow.addColorStop(1, "rgba(255,255,255,0)");
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, vw, vh);

      const maxR = Math.hypot(vw, vh) / 2 + 260;
      const baseW = clamp(Math.min(vw, vh) * 0.21, 104, 196);
      const speedBoost = 1 + burst * 1.6;
      const drift = t * speedBoost;

      // far -> near so near cards paint on top
      const ordered = particles
        .map((p) => {
          const d = ((drift / p.duration + p.phase) % 1 + 1) % 1;
          return { p, d };
        })
        .sort((a, b) => a.d - b.d);

      for (const { p, d } of ordered) {
        const poster = posters[p.poster];
        const radius = maxR * Math.pow(d, 2.35);
        const x = cx + Math.cos(p.angle) * radius;
        const y = cy + Math.sin(p.angle) * radius;

        const scale = (0.16 + Math.pow(d, 1.65) * 1.15) * p.sizeMul;
        const w = baseW * scale * (1 + burst * 0.12);

        const tumble = Math.cos(d * p.tumbleFreq * Math.PI + p.tumblePhase);
        const tumbleX = Math.sign(tumble || 0.001) * clamp(Math.abs(tumble), 0.1, 1);
        const edgeOn = 1 - clamp(Math.abs(tumble), 0, 1);

        // radial smear near the portal, easing off as the card clears it
        const stretch = 1 + clamp(0.42 - d, 0, 0.42) * (2.4 + burst * 2) + edgeOn * 0.35;
        const rot = p.baseRotation + d * p.spin;

        const centerBlur = clamp((0.34 - d) / 0.34, 0, 1);
        const blurPx = centerBlur * centerBlur * 13 * dpr * 0.6 + edgeOn * 5 + burst * centerBlur * 6;
        const aberr = (2.5 + centerBlur * 13 + burst * 8) * (0.4 + d);
        const fadeIn = clamp(d / 0.045, 0, 1);
        const alpha = fadeIn * 0.98;

        // motion ghosts trailing back toward the portal (the smeared streaks)
        if (d < 0.48 && d > 0.03) {
          const ghosts = 5;
          for (let g = ghosts; g >= 1; g--) {
            const gd = Math.max(0.012, d - g * 0.028);
            const gr = maxR * Math.pow(gd, 2.35);
            const gw = baseW * (0.16 + Math.pow(gd, 1.65) * 1.15) * p.sizeMul;
            drawCard(
              poster.canvas,
              cx + Math.cos(p.angle) * gr,
              cy + Math.sin(p.angle) * gr,
              gw,
              p.angle,
              p.baseRotation + gd * p.spin,
              tumbleX,
              stretch + g * 0.25,
              blurPx + g * 2.2 + 3,
              alpha * 0.09 * (ghosts - g + 1) * (1 - d),
            );
          }
        }

        // chromatic aberration: tinted copies shoved along the radial axis
        const ox = Math.cos(p.angle) * aberr;
        const oy = Math.sin(p.angle) * aberr;
        const aberrAlpha = alpha * clamp(centerBlur * 1.1 + 0.22 + edgeOn * 0.3, 0, 0.75);
        if (aberrAlpha > 0.02) {
          drawCard(poster.blue, x - ox, y - oy, w, p.angle, rot, tumbleX, stretch, blurPx, aberrAlpha);
          drawCard(poster.red, x + ox, y + oy, w, p.angle, rot, tumbleX, stretch, blurPx, aberrAlpha);
        }

        drawCard(poster.canvas, x, y, w, p.angle, rot, tumbleX, stretch, blurPx, alpha);
      }

      // bright mouth of the portal, redrawn on top edge so cards read as emerging from it
      const mouth = ctx.createRadialGradient(cx, cy, 0, cx, cy, 46 + burst * 60);
      mouth.addColorStop(0, `rgba(255,255,255,${0.55 + burst * 0.3})`);
      mouth.addColorStop(1, "rgba(255,255,255,0)");
      ctx.fillStyle = mouth;
      ctx.beginPath();
      ctx.arc(cx, cy, 46 + burst * 60, 0, Math.PI * 2);
      ctx.fill();

      if (!reduced) raf = requestAnimationFrame(frame);
    };

    if (reduced) {
      frame(start + 5200);
      ctx.filter = "none";
    } else {
      raf = requestAnimationFrame(frame);
    }

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerdown", onPointerDown);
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
