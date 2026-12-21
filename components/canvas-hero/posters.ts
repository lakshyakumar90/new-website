import {
  ATLAS_H,
  ATLAS_W,
  CELL_H,
  CELL_W,
  KINDS,
  POSTER_H,
  POSTER_PAD,
  POSTER_W,
} from "./constants";
import type { PosterKind } from "./types";

// ─── Procedural Ophanim Technologies Service Poster Atlas ────────────────────
function drawText(
  ctx: CanvasRenderingContext2D,
  str: string,
  x: number,
  y: number,
  size: number,
  color: string,
  weight = 700,
  align: CanvasTextAlign = "left",
  tracking?: string,
) {
  ctx.fillStyle = color;
  ctx.font = `${weight} ${size}px "Inter Tight", Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif`;
  ctx.textAlign = align;
  if (tracking && "letterSpacing" in ctx) {
    (ctx as CanvasRenderingContext2D & { letterSpacing: string }).letterSpacing =
      tracking;
  }
  ctx.fillText(str, x, y);
  if (tracking && "letterSpacing" in ctx) {
    (ctx as CanvasRenderingContext2D & { letterSpacing: string }).letterSpacing =
      "0px";
  }
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function drawHeader(
  ctx: CanvasRenderingContext2D,
  indexLabel: string,
  tag: string,
  color: string,
  muted: string,
) {
  drawText(
    ctx,
    `OPHANIM / ${indexLabel}`,
    24,
    32,
    11,
    muted,
    600,
    "left",
    "1.4px",
  );
  drawText(ctx, tag, 296, 32, 11, color, 700, "right", "1.2px");
  ctx.fillStyle = muted;
  ctx.globalAlpha = 0.28;
  ctx.fillRect(24, 44, 272, 1);
  ctx.globalAlpha = 1;
}

function paintPosterInto(ctx: CanvasRenderingContext2D, kind: PosterKind) {
  const W = 320;
  const H = 400;
  ctx.save();
  ctx.scale(POSTER_W / W, POSTER_H / H);

  switch (kind) {
    case "red": {
      // 00 — Technical SEO
      const g = ctx.createLinearGradient(0, 0, W, H);
      g.addColorStop(0, "#881620");
      g.addColorStop(0.55, "#5d0e15");
      g.addColorStop(1, "#2a0609");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, H);

      drawHeader(ctx, "01", "SEARCH", "#ffd5d8", "rgba(255,213,216,0.78)");

      const bars = [48, 72, 98, 128, 160, 192];
      bars.forEach((bh, i) => {
        const bx = 28 + i * 44;
        const by = 248 - bh;
        ctx.fillStyle =
          i === bars.length - 1
            ? "#ff4d58"
            : `rgba(255,255,255,${0.14 + i * 0.08})`;
        drawRoundedRect(ctx, bx, by, 30, bh, 5);
        ctx.fill();
      });

      ctx.strokeStyle = "#ffd5d8";
      ctx.lineWidth = 2.8;
      ctx.beginPath();
      ctx.moveTo(43, 188);
      ctx.lineTo(87, 164);
      ctx.lineTo(131, 140);
      ctx.lineTo(175, 110);
      ctx.lineTo(219, 78);
      ctx.lineTo(263, 48);
      ctx.stroke();

      drawText(ctx, "#1 RANKINGS", 24, 294, 12, "#fda4af", 700, "left", "1.5px");
      drawText(ctx, "SEO", 24, 344, 46, "#ffffff", 800, "left", "-1.5px");
      drawText(
        ctx,
        "Technical audits, schema & organic authority",
        24,
        372,
        12.5,
        "rgba(255,230,232,0.88)",
        500,
      );
      break;
    }

    case "blue": {
      // 01 — Local SEO
      const g = ctx.createLinearGradient(0, 0, W, H);
      g.addColorStop(0, "#0f2e6e");
      g.addColorStop(0.55, "#1d4ed8");
      g.addColorStop(1, "#3b82f6");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, H);

      drawHeader(ctx, "02", "MAPS", "#dbeafe", "rgba(219,234,254,0.8)");

      ctx.strokeStyle = "rgba(255,255,255,0.24)";
      ctx.lineWidth = 1.6;
      [42, 74, 106, 136].forEach((r) => {
        ctx.beginPath();
        ctx.arc(160, 152, r, 0, Math.PI * 2);
        ctx.stroke();
      });

      ctx.strokeStyle = "rgba(255,255,255,0.14)";
      ctx.beginPath();
      ctx.moveTo(24, 152);
      ctx.lineTo(296, 152);
      ctx.moveTo(160, 58);
      ctx.lineTo(160, 246);
      ctx.stroke();

      ctx.fillStyle = "#ffffff";
      ctx.beginPath();
      ctx.moveTo(160, 198);
      ctx.bezierCurveTo(132, 166, 122, 146, 122, 128);
      ctx.arc(160, 128, 38, Math.PI, 0, false);
      ctx.bezierCurveTo(198, 146, 188, 166, 160, 198);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = "#1d4ed8";
      ctx.beginPath();
      ctx.arc(160, 128, 14, 0, Math.PI * 2);
      ctx.fill();

      drawText(ctx, "TOP 3 PACK", 24, 294, 12, "#bfdbfe", 700, "left", "1.5px");
      drawText(ctx, "Local SEO", 24, 344, 42, "#ffffff", 800, "left", "-1.2px");
      drawText(
        ctx,
        "Google Business Profile & USA/CA maps",
        24,
        372,
        12.5,
        "rgba(219,234,254,0.9)",
        500,
      );
      break;
    }

    case "paper": {
      // 02 — AI Agents
      ctx.fillStyle = "#100e12";
      ctx.fillRect(0, 0, W, H);
      drawHeader(ctx, "03", "24/7 OPS", "#fb923c", "rgba(244,239,232,0.62)");

      for (let i = 0; i < 9; i++) {
        const y = 76 + i * 20;
        const g = ctx.createLinearGradient(24, y, 296, y);
        g.addColorStop(0, "rgba(255,95,40,0)");
        g.addColorStop(
          0.5,
          `rgba(255,${105 + i * 11},48,${0.3 + (i % 3) * 0.24})`,
        );
        g.addColorStop(1, "rgba(255,95,40,0)");
        ctx.fillStyle = g;
        const inset = Math.abs(i - 4) * 14;
        drawRoundedRect(ctx, 24 + inset, y, 272 - inset * 2, 10, 5);
        ctx.fill();
      }

      ctx.fillStyle = "rgba(255,255,255,0.1)";
      drawRoundedRect(ctx, 24, 276, 124, 26, 13);
      ctx.fill();
      ctx.fillStyle = "#4ade80";
      ctx.beginPath();
      ctx.arc(38, 289, 4.5, 0, Math.PI * 2);
      ctx.fill();
      drawText(ctx, "AUTONOMOUS", 49, 293, 10, "#f3f4f6", 700, "left", "1.1px");

      drawText(ctx, "AI Agents", 24, 344, 42, "#f4efe8", 800, "left", "-1.2px");
      drawText(
        ctx,
        "Voice, chat & CRM lead qualification",
        24,
        372,
        12.5,
        "rgba(244,239,232,0.78)",
        500,
      );
      break;
    }

    case "upward": {
      // 03 — Web Dev
      ctx.fillStyle = "#0b0d12";
      ctx.fillRect(0, 0, W, H);
      drawHeader(ctx, "04", "NEXT.JS", "#38bdf8", "rgba(226,232,240,0.62)");

      ctx.fillStyle = "#141821";
      drawRoundedRect(ctx, 26, 70, 268, 174, 12);
      ctx.fill();
      ctx.strokeStyle = "rgba(255,255,255,0.16)";
      ctx.lineWidth = 1.4;
      ctx.stroke();

      ["#ef4444", "#f59e0b", "#22c55e"].forEach((col, i) => {
        ctx.fillStyle = col;
        ctx.beginPath();
        ctx.arc(44 + i * 14, 88, 3.8, 0, Math.PI * 2);
        ctx.fill();
      });

      const hg = ctx.createLinearGradient(44, 150, 276, 150);
      hg.addColorStop(0, "rgba(56,189,248,0)");
      hg.addColorStop(0.5, "#38bdf8");
      hg.addColorStop(1, "rgba(99,102,241,0)");
      ctx.fillStyle = hg;
      ctx.fillRect(44, 147, 232, 4);

      const glow = ctx.createRadialGradient(160, 149, 4, 160, 149, 92);
      glow.addColorStop(0, "rgba(56,189,248,0.48)");
      glow.addColorStop(1, "rgba(56,189,248,0)");
      ctx.fillStyle = glow;
      ctx.fillRect(44, 100, 232, 110);

      ctx.fillStyle = "rgba(255,255,255,0.14)";
      drawRoundedRect(ctx, 46, 172, 70, 48, 6);
      ctx.fill();
      drawRoundedRect(ctx, 126, 172, 70, 48, 6);
      ctx.fill();
      drawRoundedRect(ctx, 206, 172, 70, 48, 6);
      ctx.fill();

      drawText(ctx, "99+ SPEED", 24, 294, 12, "#38bdf8", 700, "left", "1.5px");
      drawText(ctx, "Web Dev", 24, 344, 42, "#f8fafc", 800, "left", "-1.2px");
      drawText(
        ctx,
        "High-converting Next.js websites",
        24,
        372,
        12.5,
        "rgba(226,232,240,0.8)",
        500,
      );
      break;
    }

    case "signal": {
      // 04 — E-Commerce
      const g = ctx.createLinearGradient(0, 0, W, H);
      g.addColorStop(0, "#e5dcd0");
      g.addColorStop(1, "#cbbba4");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, H);
      drawHeader(ctx, "05", "COMMERCE", "#1c1917", "#57534e");

      ctx.fillStyle = "#171512";
      ctx.beginPath();
      ctx.moveTo(92, 248);
      ctx.lineTo(92, 138);
      ctx.arc(160, 138, 68, Math.PI, 0, false);
      ctx.lineTo(228, 248);
      ctx.closePath();
      ctx.fill();

      for (let i = 0; i < 4; i++) {
        ctx.fillStyle = "rgba(229,220,208,0.52)";
        ctx.fillRect(118 + i * 24, 152 + (i % 2) * 16, 10, 82 - (i % 2) * 16);
      }

      drawText(ctx, "+3.4× SALES", 24, 294, 12, "#6f1d1b", 700, "left", "1.5px");
      drawText(
        ctx,
        "E-Commerce",
        24,
        344,
        38,
        "#171512",
        800,
        "left",
        "-1.2px",
      );
      drawText(
        ctx,
        "Shopify, headless storefronts & CRO",
        24,
        372,
        12.5,
        "#44403c",
        500,
      );
      break;
    }

    case "nor": {
      // 05 — Social Media (SMO)
      ctx.fillStyle = "#f2efe9";
      ctx.fillRect(0, 0, W, H);
      drawHeader(ctx, "06", "SMO", "#d81f26", "#6b6760");

      // Stylized social reach cards + engagement pulse
      ctx.fillStyle = "#141416";
      drawRoundedRect(ctx, 26, 74, 156, 112, 12);
      ctx.fill();
      drawText(ctx, "REACH", 44, 106, 11, "rgba(255,255,255,0.65)", 700, "left", "1.4px");
      drawText(ctx, "+310%", 44, 154, 38, "#ffffff", 800, "left", "-1.5px");

      ctx.fillStyle = "#d81f26";
      drawRoundedRect(ctx, 196, 74, 100, 112, 12);
      ctx.fill();
      drawText(ctx, "SMO", 246, 138, 26, "#ffffff", 800, "center", "-0.6px");

      // Channel pills
      const channels = ["IG", "LI", "YT", "X"];
      channels.forEach((ch, i) => {
        ctx.fillStyle = "#ffffff";
        drawRoundedRect(ctx, 26 + i * 69, 202, 58, 34, 8);
        ctx.fill();
        ctx.strokeStyle = "rgba(20,20,22,0.14)";
        ctx.lineWidth = 1.2;
        ctx.stroke();
        drawText(ctx, ch, 55 + i * 69, 224, 13, "#141416", 700, "center");
      });

      drawText(ctx, "ORGANIC GROWTH", 24, 294, 12, "#d81f26", 700, "left", "1.5px");
      drawText(
        ctx,
        "Social Media",
        24,
        344,
        38,
        "#141416",
        800,
        "left",
        "-1.2px",
      );
      drawText(
        ctx,
        "Content systems, SMO & audience growth",
        24,
        372,
        12.5,
        "#5c5852",
        500,
      );
      break;
    }

    case "building": {
      // 06 — PPC & Ads
      ctx.fillStyle = "#f1f0eb";
      ctx.fillRect(0, 0, W, H);
      drawHeader(ctx, "07", "PAID ADS", "#141416", "#6b6a66");

      ctx.fillStyle = "#d81f26";
      drawRoundedRect(ctx, 170, 68, 126, 126, 12);
      ctx.fill();
      drawText(ctx, "4.2×", 233, 138, 40, "#ffffff", 800, "center", "-1.5px");
      drawText(ctx, "AVG ROAS", 233, 165, 10.5, "#ffe4e6", 700, "center", "1.4px");

      for (let i = 0; i < 6; i++) {
        ctx.fillStyle = i === 0 ? "#141416" : "#2f2f33";
        drawRoundedRect(ctx, 24, 72 + i * 22, 128 - i * 14, 11, 3);
        ctx.fill();
      }

      ctx.fillStyle = "rgba(20,20,22,0.1)";
      ctx.fillRect(24, 218, 272, 1);
      drawText(
        ctx,
        "GOOGLE · META · RETARGETING",
        24,
        242,
        10.5,
        "#57534e",
        700,
        "left",
        "1.2px",
      );

      drawText(ctx, "HIGH INTENT", 24, 294, 12, "#d81f26", 700, "left", "1.5px");
      drawText(
        ctx,
        "PPC & Ads",
        24,
        344,
        40,
        "#141416",
        800,
        "left",
        "-1.2px",
      );
      drawText(
        ctx,
        "Performance campaigns engineered for ROI",
        24,
        372,
        12.5,
        "#57534e",
        500,
      );
      break;
    }

    case "rainbow": {
      // 07 — Brand & UI/UX
      ctx.fillStyle = "#f5f4f0";
      ctx.fillRect(0, 0, W, H);
      drawHeader(ctx, "08", "IDENTITY", "#4f46e5", "#6b7280");

      const cols = ["#dc2626", "#f59e0b", "#0ea5e9", "#6366f1", "#ec4899"];
      cols.forEach((col, i) => {
        const x = 66 + i * 47;
        const y = 176 - Math.sin(i * 0.9) * 38;
        const g = ctx.createRadialGradient(x, y, 4, x, y, 76);
        g.addColorStop(0, col + "d8");
        g.addColorStop(1, col + "00");
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(x, y, 76, 0, Math.PI * 2);
        ctx.fill();
      });

      drawText(ctx, "DESIGN SYSTEMS", 24, 294, 12, "#4f46e5", 700, "left", "1.5px");
      drawText(
        ctx,
        "Brand & UI/UX",
        24,
        344,
        36,
        "#141416",
        800,
        "left",
        "-1.2px",
      );
      drawText(
        ctx,
        "Editorial identity, interfaces & motion",
        24,
        372,
        12.5,
        "#52525b",
        500,
      );
      break;
    }
  }
  ctx.restore();
}

// Extrude edge pixels into the 16px gutter around each cell so WebGL mipmaps stay crisp.
function extrudeGutters(
  ctx: CanvasRenderingContext2D,
  cellX: number,
  cellY: number,
) {
  const x = cellX + POSTER_PAD;
  const y = cellY + POSTER_PAD;
  ctx.drawImage(ctx.canvas, x, y, 1, POSTER_H, cellX, y, POSTER_PAD, POSTER_H);
  ctx.drawImage(
    ctx.canvas,
    x + POSTER_W - 1,
    y,
    1,
    POSTER_H,
    x + POSTER_W,
    y,
    POSTER_PAD,
    POSTER_H,
  );
  ctx.drawImage(
    ctx.canvas,
    cellX,
    y,
    POSTER_W + POSTER_PAD * 2,
    1,
    cellX,
    cellY,
    POSTER_W + POSTER_PAD * 2,
    POSTER_PAD,
  );
  ctx.drawImage(
    ctx.canvas,
    cellX,
    y + POSTER_H - 1,
    POSTER_W + POSTER_PAD * 2,
    1,
    cellX,
    y + POSTER_H,
    POSTER_W + POSTER_PAD * 2,
    POSTER_PAD,
  );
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
    const cellX = col * CELL_W;
    const cellY = row * CELL_H;
    ctx.save();
    ctx.translate(cellX + POSTER_PAD, cellY + POSTER_PAD);
    ctx.beginPath();
    ctx.rect(0, 0, POSTER_W, POSTER_H);
    ctx.clip();
    paintPosterInto(ctx, kind);
    ctx.restore();
    extrudeGutters(ctx, cellX, cellY);
  });

  return atlas;
}
