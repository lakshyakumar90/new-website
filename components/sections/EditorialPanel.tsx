"use client";

import type React from "react";
import { clamp, smootherstep } from "@/components/canvas-hero/math";

function editorialRevealStyle(scrollP: number, start: number, span: number) {
  const t = clamp((scrollP - start) / span, 0, 1);
  const ease = 1 - Math.pow(1 - t, 3);
  const yPct = (1 - ease) * 90;
  const opacity = smootherstep(0, 0.65, t);
  return {
    opacity,
    transform: `translate3d(0, ${yPct.toFixed(2)}%, 0)`,
    willChange: "transform, opacity" as const,
  };
}

function EditorialHeadlineLine({
  text,
  scrollP,
  start,
  charStep = 0.0045,
  charSpan = 0.038,
}: {
  text: string;
  scrollP: number;
  start: number;
  charStep?: number;
  charSpan?: number;
}) {
  const chars = Array.from(text);
  return (
    <span className="block">
      {chars.map((ch, idx) => {
        const t = clamp((scrollP - (start + idx * charStep)) / charSpan, 0, 1);
        const out = 1.025 - (start - 0.67) - idx * 0.0025;
        const opacity =
          smootherstep(0, 1, t) * (1 - smootherstep(out, out + 0.066, scrollP));
        const yPx = (1 - opacity) * 8;
        return (
          <span
            key={idx}
            className="inline-block"
            style={{
              opacity,
              transform: `translate3d(0, ${yPx.toFixed(2)}px, 0)`,
              willChange: "transform, opacity",
            }}
          >
            {ch === " " ? "\u00A0" : ch}
          </span>
        );
      })}
    </span>
  );
}

export default function EditorialPanel({
  scrollP,
  curtainP,
  exit,
}: {
  scrollP: number;
  curtainP: number;
  exit: number;
}) {
  const copy1Style = editorialRevealStyle(scrollP, 0.77, 0.065);
  const copy2Style = editorialRevealStyle(scrollP, 0.8, 0.065);
  const ctaStyle = editorialRevealStyle(scrollP, 0.835, 0.06);
  copy1Style.opacity *= 1 - smootherstep(0.965, 1.02, scrollP);
  copy2Style.opacity *= 1 - smootherstep(0.946, 1.0, scrollP);
  ctaStyle.opacity *= 1 - smootherstep(0.92, 0.976, scrollP);
  const ctaReady = scrollP > 0.86 && scrollP < 0.95;

  return (
    <aside
      aria-hidden={curtainP < 0.02 || exit === 1}
      inert={!ctaReady}
      className="editorial-panel pointer-events-none absolute inset-y-0 right-0 z-20 flex w-full flex-col justify-center bg-[#f5f5f7] px-8 pt-24 pb-12 sm:px-14 md:w-[50.5%] lg:px-20 xl:px-24"
      style={
        {
          "--slide": `${(1 - curtainP + exit) * 100}%`,
          pointerEvents: ctaReady ? "auto" : "none",
          willChange: "transform",
        } as React.CSSProperties
      }
    >
      <div className="w-full max-w-[520px]">
        <h2 className="text-[clamp(3rem,6.1vw,5.4rem)] font-medium leading-[0.95] tracking-[-0.042em] text-[#141416]">
          <EditorialHeadlineLine
            text="Turn traffic"
            scrollP={scrollP}
            start={0.67}
          />
          <span className="max-md:hidden">
            <EditorialHeadlineLine
              text="into real"
              scrollP={scrollP}
              start={0.705}
            />
            <EditorialHeadlineLine
              text="growth"
              scrollP={scrollP}
              start={0.74}
            />
          </span>
          <span className="md:hidden">
            <EditorialHeadlineLine
              text="into real growth"
              scrollP={scrollP}
              start={0.705}
            />
          </span>
        </h2>

        <div className="mt-10 grid grid-cols-1 gap-5 text-[14.5px] font-medium leading-[1.48] tracking-[-0.01em] text-[#2c2c2e] sm:mt-12 sm:grid-cols-2 sm:gap-8">
          <div className="overflow-hidden">
            <p style={copy1Style}>
              Web development, technical SEO, and AI systems built under one
              roof for US &amp; Canadian businesses.
            </p>
          </div>
          <div className="overflow-hidden sm:mt-9">
            <p style={copy2Style}>
              From Local SEO dominance to autonomous AI agents—skip the
              patchwork agency stack.
            </p>
          </div>
        </div>

        <div className="mt-8 overflow-hidden py-1 sm:mt-9">
          <div
            style={{
              ...ctaStyle,
              pointerEvents: ctaReady ? "auto" : "none",
            }}
          >
            <a
              href="#work"
              className="group inline-flex items-center gap-2.5 rounded-full bg-[#242426] px-5.5 py-2.5 text-[13.5px] font-medium tracking-[-0.01em] text-white shadow-[0_1px_2px_rgba(0,0,0,0.08)] transition-all duration-200 hover:bg-[#111113] active:scale-[0.98]"
            >
              Explore services
              <span
                aria-hidden="true"
                className="inline-block transition-transform duration-200 group-hover:translate-x-0.5"
              >
                &rarr;
              </span>
            </a>
          </div>
        </div>
      </div>
    </aside>
  );
}
