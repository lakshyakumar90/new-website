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
    (ctx as CanvasRenderingContext2D & { letterSpacing: string }).letterSpacing = tracking;
  }
  ctx.fillText(str, x, y);
  if (tracking && "letterSpacing" in ctx) {
    (ctx as CanvasRenderingContext2D & { letterSpacing: string }).letterSpacing = "0px";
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
  drawText(ctx, `OPHANIM / ${indexLabel}`, 24, 30, 10, muted, 600, "left", "1.4px");
  drawText(ctx, tag, 296, 30, 10, color, 700, "right", "1.2px");
  ctx.fillStyle = muted;
  ctx.globalAlpha = 0.28;
  ctx.fillRect(24, 40, 272, 1);
  ctx.globalAlpha = 1;
}

function paintPosterInto(ctx: CanvasRenderingContext2D, kind: PosterKind) {
  const W = 320;
  const H = 400;
  ctx.save();
  ctx.scale(POSTER_W / W, POSTER_H / H);

  switch (kind) {
    case "red": {
      // 01 — Technical SEO
      const g = ctx.createLinearGradient(0, 0, W, H);
      g.addColorStop(0, "#7f141d");
      g.addColorStop(0.55, "#590d14");
      g.addColorStop(1, "#2a0609");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, H);

      drawHeader(ctx, "01", "SEARCH", "#ffd5d8", "rgba(255,213,216,0.72)");

      // Rising ranking bars graphic
      const bars = [48, 72, 98, 128, 162, 198];
      bars.forEach((bh, i) => {
        const bx = 28 + i * 44;
        const by = 248 - bh;
        ctx.fillStyle =
          i === bars.length - 1
            ? "#ff4d58"
            : `rgba(255,255,255,${0.12 + i * 0.08})`;
        drawRoundedRect(ctx, bx, by, 30, bh, 4);
        ctx.fill();
      });

      // Trend line above bars
      ctx.strokeStyle = "#ffd5d8";
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(43, 186);
      ctx.lineTo(87, 162);
      ctx.lineTo(131, 138);
      ctx.lineTo(175, 108);
      ctx.lineTo(219, 74);
      ctx.lineTo(263, 44);
      ctx.stroke();

      drawText(ctx, "#1", 24, 306, 54, "#ffffff", 800, "left", "-2px");
      drawText(ctx, "Technical SEO", 24, 344, 30, "#ffffff", 700, "left", "-0.8px");
      drawText(
        ctx,
        "Rankings, schema & organic authority",
        24,
        369,
        12,
        "rgba(255,230,232,0.82)",
        500,
      );
      break;
    }

    case "blue": {
      // 02 — Local SEO
      const g = ctx.createLinearGradient(0, 0, W, H);
      g.addColorStop(0, "#0f2e6e");
      g.addColorStop(0.55, "#1d4ed8");
      g.addColorStop(1, "#3b82f6");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, H);

      drawHeader(ctx, "02", "MAPS", "#dbeafe", "rgba(219,234,254,0.75)");

      // Radar rings
      ctx.strokeStyle = "rgba(255,255,255,0.22)";
      ctx.lineWidth = 1.5;
      [42, 74, 106, 138].forEach((r) => {
        ctx.beginPath();
        ctx.arc(160, 152, r, 0, Math.PI * 2);
        ctx.stroke();
      });

      // Subtle crosshair
      ctx.strokeStyle = "rgba(255,255,255,0.12)";
      ctx.beginPath();
      ctx.moveTo(24, 152);
      ctx.lineTo(296, 152);
      ctx.moveTo(160, 56);
      ctx.lineTo(160, 248);
      ctx.stroke();

      // Map pin marker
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

      drawText(ctx, "TOP 3", 24, 302, 13, "#bfdbfe", 700, "left", "1.6px");
      drawText(ctx, "Local SEO", 24, 342, 34, "#ffffff", 700, "left", "-1px");
      drawText(
        ctx,
        "Google Business Profile & USA/CA maps",
        24,
        369,
        12,
        "rgba(219,234,254,0.88)",
        500,
      );
      break;
    }

    case "paper": {
      // 03 — AI Automation
      ctx.fillStyle = "#f2efe9";
      ctx.fillRect(0, 0, W, H);
      drawHeader(ctx, "03", "WORKFLOWS", "#d81f26", "#6b6760");

      // Crisp workflow graph
      const nodes = [
        { x: 34, y: 84, w: 96, h: 38, label: "LEAD IN", dark: true },
        { x: 186, y: 84, w: 100, h: 38, label: "QUALIFY", dark: false },
        { x: 186, y: 158, w: 100, h: 38, label: "BOOK CALL", dark: false },
        { x: 34, y: 158, w: 96, h: 38, label: "CRM SYNC", dark: false },
      ];

      ctx.strokeStyle = "#1d1d1f";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(130, 103);
      ctx.lineTo(186, 103);
      ctx.moveTo(236, 122);
      ctx.lineTo(236, 158);
      ctx.moveTo(186, 177);
      ctx.lineTo(130, 177);
      ctx.stroke();

      nodes.forEach((n) => {
        ctx.fillStyle = n.dark ? "#141416" : "#ffffff";
        drawRoundedRect(ctx, n.x, n.y, n.w, n.h, 6);
        ctx.fill();
        ctx.strokeStyle = n.dark ? "#141416" : "rgba(20,20,22,0.2)";
        ctx.lineWidth = 1.25;
        ctx.stroke();
        drawText(
          ctx,
          n.label,
          n.x + n.w / 2,
          n.y + 23,
          11,
          n.dark ? "#ffffff" : "#141416",
          700,
          "center",
          "0.8px",
        );
      });

      // Red trigger pulse dot
      ctx.fillStyle = "#d81f26";
      ctx.beginPath();
      ctx.arc(158, 103, 5, 0, Math.PI * 2);
      ctx.fill();

      drawText(ctx, "ZERO BUSYWORK", 24, 298, 11, "#d81f26", 700, "left", "1.4px");
      drawText(ctx, "AI Automation", 24, 340, 32, "#141416", 700, "left", "-1px");
      drawText(
        ctx,
        "Pipelines, follow-ups & CRM ops",
        24,
        368,
        12,
        "#5c5852",
        500,
      );
      break;
    }

    case "upward": {
      // 04 — AI Agents
      ctx.fillStyle = "#100e12";
      ctx.fillRect(0, 0, W, H);
      drawHeader(ctx, "04", "24/7 OPS", "#fb923c", "rgba(244,239,232,0.58)");

      // Glowing neural horizontal wave ribbons
      for (let i = 0; i < 9; i++) {
        const y = 76 + i * 21;
        const g = ctx.createLinearGradient(24, y, 296, y);
        g.addColorStop(0, "rgba(255,95,40,0)");
        g.addColorStop(0.5, `rgba(255,${100 + i * 11},45,${0.25 + (i % 3) * 0.22})`);
        g.addColorStop(1, "rgba(255,95,40,0)");
        ctx.fillStyle = g;
        const inset = Math.abs(i - 4) * 14;
        drawRoundedRect(ctx, 24 + inset, y, 272 - inset * 2, 10, 5);
        ctx.fill();
      }

      // Status pill
      ctx.fillStyle = "rgba(255,255,255,0.08)";
      drawRoundedRect(ctx, 24, 278, 112, 24, 12);
      ctx.fill();
      ctx.fillStyle = "#4ade80";
      ctx.beginPath();
      ctx.arc(38, 290, 4, 0, Math.PI * 2);
      ctx.fill();
      drawText(ctx, "AUTONOMOUS", 48, 294, 9.5, "#e5e7eb", 700, "left", "1px");

      drawText(ctx, "AI Agents", 24, 342, 34, "#f4efe8", 700, "left", "-1px");
      drawText(
        ctx,
        "Voice, chat & lead qualification agents",
        24,
        369,
        12,
        "rgba(244,239,232,0.72)",
        500,
      );
      break;
    }

    case "signal": {
      // 05 — Web Development
      ctx.fillStyle = "#0b0d12";
      ctx.fillRect(0, 0, W, H);
      drawHeader(ctx, "05", "NEXT.JS", "#38bdf8", "rgba(226,232,240,0.58)");

      // Sleek minimal browser frame
      ctx.fillStyle = "#141821";
      drawRoundedRect(ctx, 26, 72, 268, 174, 10);
      ctx.fill();
      ctx.strokeStyle = "rgba(255,255,255,0.14)";
      ctx.lineWidth = 1.25;
      ctx.stroke();

      // Browser dots
      ["#ef4444", "#f59e0b", "#22c55e"].forEach((col, i) => {
        ctx.fillStyle = col;
        ctx.beginPath();
        ctx.arc(44 + i * 14, 90, 3.5, 0, Math.PI * 2);
        ctx.fill();
      });

      // Glowing horizon line inside browser
      const hg = ctx.createLinearGradient(44, 152, 276, 152);
      hg.addColorStop(0, "rgba(56,189,248,0)");
      hg.addColorStop(0.5, "#38bdf8");
      hg.addColorStop(1, "rgba(99,102,241,0)");
      ctx.fillStyle = hg;
      ctx.fillRect(44, 149, 232, 4);

      const glow = ctx.createRadialGradient(160, 151, 4, 160, 151, 90);
      glow.addColorStop(0, "rgba(56,189,248,0.45)");
      glow.addColorStop(1, "rgba(56,189,248,0)");
      ctx.fillStyle = glow;
      ctx.fillRect(44, 102, 232, 110);

      // UI wireframe blocks
      ctx.fillStyle = "rgba(255,255,255,0.12)";
      drawRoundedRect(ctx, 46, 174, 70, 48, 5);
      ctx.fill();
      drawRoundedRect(ctx, 126, 174, 70, 48, 5);
      ctx.fill();
      drawRoundedRect(ctx, 206, 174, 70, 48, 5);
      ctx.fill();

      drawText(ctx, "99+ LIGHTHOUSE", 24, 300, 11, "#38bdf8", 700, "left", "1.4px");
      drawText(ctx, "Web Dev", 24, 342, 34, "#f8fafc", 700, "left", "-1px");
      drawText(
        ctx,
        "High-converting Next.js websites",
        24,
        369,
        12,
        "rgba(226,232,240,0.72)",
        500,
      );
      break;
    }

    case "nor": {
      // 06 — E-Commerce
      const g = ctx.createLinearGradient(0, 0, W, H);
      g.addColorStop(0, "#e5dcd0");
      g.addColorStop(1, "#cbbba4");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, H);
      drawHeader(ctx, "06", "COMMERCE", "#1c1917", "#57534e");

      // Architectural storefront arch
      ctx.fillStyle = "#171512";
      ctx.beginPath();
      ctx.moveTo(92, 248);
      ctx.lineTo(92, 138);
      ctx.arc(160, 138, 68, Math.PI, 0, false);
      ctx.lineTo(228, 248);
      ctx.closePath();
      ctx.fill();

      // Inner vertical shelf lines
      for (let i = 0; i < 4; i++) {
        ctx.fillStyle = "rgba(229,220,208,0.48)";
        ctx.fillRect(118 + i * 24, 152 + (i % 2) * 16, 10, 82 - (i % 2) * 16);
      }

      drawText(ctx, "+3.4X REVENUE", 24, 300, 11, "#6f1d1b", 700, "left", "1.4px");
      drawText(ctx, "E-Commerce", 24, 342, 32, "#171512", 700, "left", "-1px");
      drawText(
        ctx,
        "Shopify, headless storefronts & CRO",
        24,
        369,
        12,
        "#44403c",
        500,
      );
      break;
    }

    case "building": {
      // 07 — Paid Ads & PPC
      ctx.fillStyle = "#f1f0eb";
      ctx.fillRect(0, 0, W, H);
      drawHeader(ctx, "07", "PAID ADS", "#141416", "#6b6a66");

      // Crisp Swiss KPI block
      ctx.fillStyle = "#d81f26";
      ctx.fillRect(172, 68, 124, 124);
      drawText(ctx, "4.2×", 234, 138, 38, "#ffffff", 800, "center", "-1.5px");
      drawText(ctx, "AVG ROAS", 234, 164, 10, "#ffe4e6", 700, "center", "1.4px");

      // Horizontal bar chart
      for (let i = 0; i < 6; i++) {
        ctx.fillStyle = i === 0 ? "#141416" : "#2f2f33";
        ctx.fillRect(24, 72 + i * 22, 126 - i * 14, 10);
      }

      // Bottom metric strip
      ctx.fillStyle = "rgba(20,20,22,0.08)";
      ctx.fillRect(24, 218, 272, 1);
      drawText(ctx, "GOOGLE · META · RETARGETING", 24, 240, 10, "#57534e", 700, "left", "1.2px");

      drawText(ctx, "HIGH INTENT", 24, 300, 11, "#d81f26", 700, "left", "1.4px");
      drawText(ctx, "Growth & PPC", 24, 342, 32, "#141416", 700, "left", "-1px");
      drawText(
        ctx,
        "Performance campaigns built for ROI",
        24,
        369,
        12,
        "#57534e",
        500,
      );
      break;
    }

    case "rainbow": {
      // 08 — Brand & UI/UX
      ctx.fillStyle = "#f5f4f0";
      ctx.fillRect(0, 0, W, H);
      drawHeader(ctx, "08", "IDENTITY", "#4f46e5", "#6b7280");

      const cols = ["#dc2626", "#f59e0b", "#0ea5e9", "#6366f1", "#ec4899"];
      cols.forEach((col, i) => {
        const x = 66 + i * 47;
        const y = 178 - Math.sin(i * 0.9) * 38;
        const g = ctx.createRadialGradient(x, y, 4, x, y, 76);
        g.addColorStop(0, col + "d8");
        g.addColorStop(1, col + "00");
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(x, y, 76, 0, Math.PI * 2);
        ctx.fill();
      });

      drawText(ctx, "DESIGN SYSTEMS", 24, 300, 11, "#4f46e5", 700, "left", "1.4px");
      drawText(ctx, "Brand & UI/UX", 24, 342, 30, "#141416", 700, "left", "-1px");
      drawText(
        ctx,
        "Editorial identity, interfaces & motion",
        24,
        369,
        12,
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
  // Left & right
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
  // Top & bottom (including extruded corners)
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
