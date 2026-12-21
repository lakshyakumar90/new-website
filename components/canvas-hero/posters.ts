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

// ─── Procedural Ophanim Technologies 12-Service Editorial Poster Atlas ─────────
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
    case "seo": {
      // 01 — Technical SEO (Deep Crimson)
      const g = ctx.createLinearGradient(0, 0, W, H);
      g.addColorStop(0, "#881620");
      g.addColorStop(0.55, "#5d0e15");
      g.addColorStop(1, "#2a0609");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, H);

      drawHeader(ctx, "01", "SEARCH", "#ffccd0", "#f4a3a9");

      const bars = [46, 74, 102, 134, 166, 200];
      bars.forEach((bh, idx) => {
        const bx = 28 + idx * 45;
        const by = 270 - bh;
        ctx.fillStyle =
          idx === bars.length - 1 ? "#ff4d57" : "rgba(255,255,255,0.2)";
        drawRoundedRect(ctx, bx, by, 30, bh, 5);
        ctx.fill();
      });

      ctx.strokeStyle = "#ffffff";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(43, 212);
      ctx.lineTo(88, 184);
      ctx.lineTo(133, 156);
      ctx.lineTo(178, 124);
      ctx.lineTo(223, 92);
      ctx.lineTo(268, 60);
      ctx.stroke();

      drawText(ctx, "#1 RANKINGS", 24, 304, 12, "#ffb3b8", 700, "left", "1.6px");
      drawText(ctx, "SEO", 24, 348, 44, "#ffffff", 800, "left", "-1.2px");
      drawText(
        ctx,
        "Technical audits, authority & organic growth",
        24,
        374,
        11.5,
        "rgba(255,255,255,0.78)",
        500,
      );
      break;
    }

    case "local-seo": {
      // 02 — Local SEO (Vivid Cobalt Blue)
      const g = ctx.createLinearGradient(0, 0, W, H);
      g.addColorStop(0, "#1d4ed8");
      g.addColorStop(0.6, "#1e40af");
      g.addColorStop(1, "#0f2263");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, H);

      drawHeader(ctx, "02", "MAPS", "#dbeafe", "#93c5fd");

      const cx = 160;
      const cy = 166;
      [96, 68, 42].forEach((r, idx) => {
        ctx.strokeStyle = `rgba(255,255,255,${0.14 + idx * 0.1})`;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(cx, cy, r, 0, Math.PI * 2);
        ctx.stroke();
      });

      ctx.strokeStyle = "rgba(255,255,255,0.12)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(cx - 105, cy);
      ctx.lineTo(cx + 105, cy);
      ctx.moveTo(cx, cy - 105);
      ctx.lineTo(cx, cy + 105);
      ctx.stroke();

      ctx.fillStyle = "#ffffff";
      ctx.beginPath();
      ctx.arc(cx, cy - 12, 26, Math.PI, 0, false);
      ctx.quadraticCurveTo(cx + 26, cy + 14, cx, cy + 36);
      ctx.quadraticCurveTo(cx - 26, cy + 14, cx - 26, cy - 12);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = "#1d4ed8";
      ctx.beginPath();
      ctx.arc(cx, cy - 12, 10, 0, Math.PI * 2);
      ctx.fill();

      drawText(ctx, "TOP-3 MAP PACK", 24, 304, 12, "#bfdbfe", 700, "left", "1.6px");
      drawText(ctx, "Local SEO", 24, 346, 38, "#ffffff", 800, "left", "-1px");
      drawText(
        ctx,
        "Google Business Profile & USA/CA/UAE maps",
        24,
        374,
        11.5,
        "rgba(255,255,255,0.8)",
        500,
      );
      break;
    }

    case "ai-agents": {
      // 03 — AI Automation & Agents (Obsidian + Amber Gold)
      ctx.fillStyle = "#0b0b0d";
      ctx.fillRect(0, 0, W, H);

      drawHeader(ctx, "03", "24/7 OPS", "#fbbf24", "#71717a");

      const widths = [120, 178, 224, 248, 224, 178, 120];
      widths.forEach((bw, idx) => {
        const y = 84 + idx * 24;
        const x = (W - bw) / 2;
        const grad = ctx.createLinearGradient(x, y, x + bw, y);
        grad.addColorStop(0, "rgba(245,158,11,0.12)");
        grad.addColorStop(0.5, "#f59e0b");
        grad.addColorStop(1, "rgba(245,158,11,0.12)");
        ctx.fillStyle = grad;
        drawRoundedRect(ctx, x, y, bw, 11, 5.5);
        ctx.fill();
      });

      ctx.fillStyle = "rgba(255,255,255,0.08)";
      drawRoundedRect(ctx, 24, 282, 114, 24, 12);
      ctx.fill();
      ctx.fillStyle = "#34d399";
      ctx.beginPath();
      ctx.arc(38, 294, 4, 0, Math.PI * 2);
      ctx.fill();
      drawText(ctx, "AUTONOMOUS", 48, 298, 9.5, "#f4f4f5", 700, "left", "1.1px");

      drawText(ctx, "AI Agents", 24, 346, 38, "#ffffff", 800, "left", "-1px");
      drawText(
        ctx,
        "AI automation, chat & CRM lead qualification",
        24,
        374,
        11.5,
        "#a1a1aa",
        500,
      );
      break;
    }

    case "web-dev": {
      // 04 — Website Development (Midnight Slate + Electric Cyan)
      const g = ctx.createLinearGradient(0, 0, 0, H);
      g.addColorStop(0, "#0b1120");
      g.addColorStop(1, "#05070c");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, H);

      drawHeader(ctx, "04", "NEXT.JS", "#38bdf8", "#64748b");

      ctx.fillStyle = "#111827";
      ctx.strokeStyle = "rgba(56,189,248,0.28)";
      ctx.lineWidth = 1.5;
      drawRoundedRect(ctx, 24, 72, 272, 188, 12);
      ctx.fill();
      ctx.stroke();

      ["#ef4444", "#f59e0b", "#22c55e"].forEach((col, idx) => {
        ctx.fillStyle = col;
        ctx.beginPath();
        ctx.arc(42 + idx * 14, 90, 4.2, 0, Math.PI * 2);
        ctx.fill();
      });

      const beam = ctx.createRadialGradient(160, 146, 6, 160, 146, 108);
      beam.addColorStop(0, "rgba(56,189,248,0.68)");
      beam.addColorStop(0.55, "rgba(56,189,248,0.14)");
      beam.addColorStop(1, "rgba(56,189,248,0)");
      ctx.fillStyle = beam;
      ctx.fillRect(28, 104, 264, 92);

      ctx.fillStyle = "rgba(255,255,255,0.1)";
      drawRoundedRect(ctx, 40, 180, 74, 62, 7);
      ctx.fill();
      drawRoundedRect(ctx, 123, 180, 74, 62, 7);
      ctx.fill();
      drawRoundedRect(ctx, 206, 180, 74, 62, 7);
      ctx.fill();

      drawText(ctx, "99+ SPEED", 24, 304, 12, "#38bdf8", 700, "left", "1.6px");
      drawText(ctx, "Web Dev", 24, 346, 40, "#ffffff", 800, "left", "-1px");
      drawText(
        ctx,
        "Custom React, Next.js & responsive websites",
        24,
        374,
        11.5,
        "#94a3b8",
        500,
      );
      break;
    }

    case "ecommerce": {
      // 05 — E-Commerce (Warm Sand + Obsidian Arch)
      const g = ctx.createLinearGradient(0, 0, W, H);
      g.addColorStop(0, "#ece2d3");
      g.addColorStop(1, "#d4c4ae");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, H);

      drawHeader(ctx, "05", "COMMERCE", "#1c1917", "#78716c");

      ctx.fillStyle = "#18181b";
      ctx.beginPath();
      ctx.arc(160, 146, 72, Math.PI, 0, false);
      ctx.lineTo(232, 248);
      ctx.lineTo(88, 248);
      ctx.closePath();
      ctx.fill();

      [118, 144, 170, 196].forEach((px, idx) => {
        const ph = idx % 2 === 0 ? 58 : 80;
        ctx.fillStyle = "#d6c7b2";
        drawRoundedRect(ctx, px, 232 - ph, 10, ph, 4);
        ctx.fill();
      });

      drawText(ctx, "+3.4x SALES", 24, 304, 12, "#7c2d12", 700, "left", "1.6px");
      drawText(ctx, "E-Commerce", 24, 346, 35, "#18181b", 800, "left", "-1px");
      drawText(
        ctx,
        "Shopify, WooCommerce & conversion CRO",
        24,
        374,
        11.5,
        "#57534e",
        500,
      );
      break;
    }

    case "social-media": {
      // 06 — Social Media Marketing / SMO (Alabaster + Crimson)
      ctx.fillStyle = "#faf9f5";
      ctx.fillRect(0, 0, W, H);

      drawHeader(ctx, "06", "SMM / SMO", "#e11d48", "#71717a");

      ctx.fillStyle = "#111114";
      drawRoundedRect(ctx, 24, 72, 166, 118, 14);
      ctx.fill();
      drawText(ctx, "REACH", 40, 104, 10.5, "#a1a1aa", 700, "left", "1.4px");
      drawText(ctx, "+310%", 40, 152, 38, "#ffffff", 800, "left", "-1px");

      ctx.fillStyle = "#e11d48";
      drawRoundedRect(ctx, 202, 72, 94, 118, 14);
      ctx.fill();
      drawText(ctx, "SMO", 249, 142, 26, "#ffffff", 800, "center", "0.5px");

      ["IG", "LI", "YT", "X"].forEach((plat, idx) => {
        const bx = 24 + idx * 70;
        ctx.fillStyle = "#ffffff";
        ctx.strokeStyle = "rgba(0,0,0,0.1)";
        ctx.lineWidth = 1.2;
        drawRoundedRect(ctx, bx, 204, 62, 42, 10);
        ctx.fill();
        ctx.stroke();
        drawText(ctx, plat, bx + 31, 230, 13, "#18181b", 800, "center");
      });

      drawText(
        ctx,
        "ORGANIC GROWTH",
        24,
        304,
        12,
        "#e11d48",
        700,
        "left",
        "1.6px",
      );
      drawText(ctx, "Social Media", 24, 346, 36, "#111114", 800, "left", "-1px");
      drawText(
        ctx,
        "SMM, brand storytelling & audience reach",
        24,
        374,
        11.5,
        "#52525b",
        500,
      );
      break;
    }

    case "ppc-ads": {
      // 07 — PPC & Paid Ads (Swiss Stone + Vermilion ROAS)
      ctx.fillStyle = "#f2f0ea";
      ctx.fillRect(0, 0, W, H);

      drawHeader(ctx, "07", "PAID MEDIA", "#dc2626", "#71717a");

      const funnel = [122, 104, 86, 68, 50, 34];
      funnel.forEach((fw, idx) => {
        ctx.fillStyle = idx < 2 ? "#18181b" : "#3f3f46";
        drawRoundedRect(ctx, 24, 84 + idx * 26, fw, 14, 4);
        ctx.fill();
      });

      ctx.fillStyle = "#dc2626";
      drawRoundedRect(ctx, 164, 84, 132, 152, 14);
      ctx.fill();
      drawText(ctx, "4.2x", 230, 156, 42, "#ffffff", 800, "center", "-1px");
      drawText(
        ctx,
        "AVG ROAS",
        230,
        186,
        11,
        "#fecaca",
        700,
        "center",
        "1.5px",
      );

      drawText(
        ctx,
        "GOOGLE · META ADS",
        24,
        304,
        12,
        "#dc2626",
        700,
        "left",
        "1.6px",
      );
      drawText(ctx, "PPC & Ads", 24, 346, 38, "#18181b", 800, "left", "-1px");
      drawText(
        ctx,
        "High-intent search & paid social campaigns",
        24,
        374,
        11.5,
        "#52525b",
        500,
      );
      break;
    }

    case "ui-ux": {
      // 08 — UI/UX Design & Systems (Porcelain + Spectral Aurora)
      ctx.fillStyle = "#f7f6f2";
      ctx.fillRect(0, 0, W, H);

      drawHeader(ctx, "08", "FIGMA / FRAMER", "#4f46e5", "#71717a");

      const blobs: [number, number, number, string][] = [
        [108, 166, 78, "rgba(251,113,133,0.75)"],
        [152, 148, 80, "rgba(56,189,248,0.75)"],
        [198, 164, 78, "rgba(139,92,246,0.72)"],
        [226, 188, 66, "rgba(236,72,153,0.72)"],
        [134, 198, 68, "rgba(250,204,21,0.68)"],
      ];
      blobs.forEach(([bx, by, br, col]) => {
        const rg = ctx.createRadialGradient(bx, by, 4, bx, by, br);
        rg.addColorStop(0, col);
        rg.addColorStop(1, "rgba(255,255,255,0)");
        ctx.fillStyle = rg;
        ctx.beginPath();
        ctx.arc(bx, by, br, 0, Math.PI * 2);
        ctx.fill();
      });

      drawText(
        ctx,
        "DESIGN SYSTEMS",
        24,
        304,
        12,
        "#4f46e5",
        700,
        "left",
        "1.6px",
      );
      drawText(
        ctx,
        "UI/UX Design",
        24,
        346,
        35,
        "#111114",
        800,
        "left",
        "-1px",
      );
      drawText(
        ctx,
        "Figma, Framer prototyping & user research",
        24,
        374,
        11.5,
        "#52525b",
        500,
      );
      break;
    }

    case "mobile-apps": {
      // 09 — Mobile App Development (Deep Forest Emerald + Mint)
      const g = ctx.createLinearGradient(0, 0, W, H);
      g.addColorStop(0, "#065f46");
      g.addColorStop(0.55, "#064e3b");
      g.addColorStop(1, "#022c22");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, H);

      drawHeader(ctx, "09", "iOS & ANDROID", "#6ee7b7", "#a7f3d0");

      // Sleek phone mockup frame
      ctx.fillStyle = "#042f2e";
      ctx.strokeStyle = "#34d399";
      ctx.lineWidth = 2.5;
      drawRoundedRect(ctx, 102, 66, 116, 196, 20);
      ctx.fill();
      ctx.stroke();

      // Dynamic island notch
      ctx.fillStyle = "#34d399";
      drawRoundedRect(ctx, 142, 76, 36, 7, 3.5);
      ctx.fill();

      // Inner glowing app UI tiles
      ctx.fillStyle = "rgba(52,211,153,0.22)";
      drawRoundedRect(ctx, 114, 96, 92, 54, 10);
      ctx.fill();
      ctx.fillStyle = "#34d399";
      drawRoundedRect(ctx, 124, 110, 48, 8, 4);
      ctx.fill();
      ctx.fillStyle = "rgba(255,255,255,0.45)";
      drawRoundedRect(ctx, 124, 126, 70, 6, 3);
      ctx.fill();

      ctx.fillStyle = "rgba(255,255,255,0.12)";
      drawRoundedRect(ctx, 114, 160, 42, 46, 8);
      ctx.fill();
      drawRoundedRect(ctx, 164, 160, 42, 46, 8);
      ctx.fill();

      ctx.fillStyle = "rgba(52,211,153,0.38)";
      drawRoundedRect(ctx, 114, 216, 92, 28, 8);
      ctx.fill();

      drawText(
        ctx,
        "NATIVE & CROSS-PLATFORM",
        24,
        304,
        11,
        "#6ee7b7",
        700,
        "left",
        "1.4px",
      );
      drawText(ctx, "Mobile Apps", 24, 346, 35, "#ffffff", 800, "left", "-1px");
      drawText(
        ctx,
        "Custom iOS, Android & App Store optimization",
        24,
        374,
        11.5,
        "#a7f3d0",
        500,
      );
      break;
    }

    case "web-apps": {
      // 10 — Web Application Development (Royal Indigo + Lavender Nodes)
      const g = ctx.createLinearGradient(0, 0, W, H);
      g.addColorStop(0, "#312e81");
      g.addColorStop(0.55, "#1e1b4b");
      g.addColorStop(1, "#0f0d2e");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, H);

      drawHeader(ctx, "10", "SAAS & PORTALS", "#c4b5fd", "#a5b4fc");

      // Connected architecture nodes
      const nodes: [number, number, number][] = [
        [82, 114, 18],
        [238, 114, 18],
        [160, 166, 26],
        [82, 224, 18],
        [238, 224, 18],
      ];
      ctx.strokeStyle = "rgba(167,139,250,0.45)";
      ctx.lineWidth = 2.5;
      [0, 1, 3, 4].forEach((idx) => {
        ctx.beginPath();
        ctx.moveTo(nodes[2][0], nodes[2][1]);
        ctx.lineTo(nodes[idx][0], nodes[idx][1]);
        ctx.stroke();
      });
      ctx.strokeStyle = "rgba(196,181,253,0.22)";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(82, 114);
      ctx.lineTo(238, 114);
      ctx.lineTo(238, 224);
      ctx.lineTo(82, 224);
      ctx.closePath();
      ctx.stroke();

      nodes.forEach(([nx, ny, nr], idx) => {
        ctx.fillStyle = idx === 2 ? "#a78bfa" : "#4338ca";
        ctx.strokeStyle = "#e0e7ff";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(nx, ny, nr, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      });

      drawText(
        ctx,
        "SCALABLE SYSTEMS",
        24,
        304,
        12,
        "#c4b5fd",
        700,
        "left",
        "1.6px",
      );
      drawText(ctx, "Web Apps", 24, 346, 38, "#ffffff", 800, "left", "-1px");
      drawText(
        ctx,
        "Custom dashboards, APIs & SaaS platforms",
        24,
        374,
        11.5,
        "#c7d2fe",
        500,
      );
      break;
    }

    case "data-bi": {
      // 11 — Data Visualization & Power BI (Burnt Terracotta + Warm Cream)
      const g = ctx.createLinearGradient(0, 0, W, H);
      g.addColorStop(0, "#c2410c");
      g.addColorStop(0.6, "#9a3412");
      g.addColorStop(1, "#5c1d09");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, H);

      drawHeader(ctx, "11", "POWER BI", "#fef3c7", "#fdba74");

      // Segmented radial donut chart
      const cx = 160;
      const cy = 168;
      const r = 68;
      const segs: [number, number, string][] = [
        [-Math.PI * 0.5, Math.PI * 0.45, "#fef3c7"],
        [Math.PI * 0.52, Math.PI * 1.05, "#fb923c"],
        [Math.PI * 1.12, Math.PI * 1.44, "rgba(255,255,255,0.35)"],
      ];
      segs.forEach(([start, end, col]) => {
        ctx.strokeStyle = col;
        ctx.lineWidth = 22;
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.arc(cx, cy, r, start, end);
        ctx.stroke();
      });

      drawText(ctx, "98%", cx, cy + 8, 32, "#ffffff", 800, "center", "-1px");
      drawText(ctx, "CLARITY", cx, cy + 26, 10, "#fed7aa", 700, "center", "1.4px");

      drawText(
        ctx,
        "DATA VISUALIZATION",
        24,
        304,
        11.5,
        "#fed7aa",
        700,
        "left",
        "1.5px",
      );
      drawText(ctx, "Data & BI", 24, 346, 38, "#ffffff", 800, "left", "-1px");
      drawText(
        ctx,
        "Power BI dashboards & growth telemetry",
        24,
        374,
        11.5,
        "#ffedd5",
        500,
      );
      break;
    }

    case "ai-seo": {
      // 12 — AI SEO & Content Marketing (Editorial Charcoal + Acid Lime)
      ctx.fillStyle = "#18181b";
      ctx.fillRect(0, 0, W, H);

      drawHeader(ctx, "12", "AUTHORITY", "#a3e635", "#71717a");

      // High-contrast Swiss editorial blocks
      ctx.fillStyle = "#a3e635";
      drawRoundedRect(ctx, 24, 74, 272, 68, 12);
      ctx.fill();
      drawText(ctx, "AI SEARCH", 40, 120, 32, "#18181b", 800, "left", "-0.8px");

      // Content headline bars
      ctx.fillStyle = "#27272a";
      drawRoundedRect(ctx, 24, 156, 176, 94, 12);
      ctx.fill();
      [0, 1, 2].forEach((row) => {
        ctx.fillStyle = row === 0 ? "#f4f4f5" : "#52525b";
        drawRoundedRect(
          ctx,
          40,
          176 + row * 22,
          row === 2 ? 96 : 142,
          10,
          4,
        );
        ctx.fill();
      });

      ctx.fillStyle = "#27272a";
      ctx.strokeStyle = "#a3e635";
      ctx.lineWidth = 2;
      drawRoundedRect(ctx, 212, 156, 84, 94, 12);
      ctx.fill();
      ctx.stroke();
      drawText(ctx, "GEO", 254, 212, 24, "#a3e635", 800, "center", "0.5px");

      drawText(
        ctx,
        "CONTENT MARKETING",
        24,
        304,
        11.5,
        "#a3e635",
        700,
        "left",
        "1.5px",
      );
      drawText(ctx, "AI SEO", 24, 346, 40, "#ffffff", 800, "left", "-1px");
      drawText(
        ctx,
        "AI-powered SEO & authority content systems",
        24,
        374,
        11.5,
        "#a1a1aa",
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
