import { ATLAS_H, ATLAS_W, CELL_H, CELL_W, KINDS, POSTER_H, POSTER_W } from "./constants";
import type { PosterKind } from "./types";

// ─── Procedural Poster Atlas ─────────────────────────────────────────────────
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

export function buildPosterAtlas(): HTMLCanvasElement {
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

