"use client";

import { useCallback, useRef, useState } from "react";
import CanvasHero from "@/components/CanvasHero";

const NAV_LINKS = ["Work", "Studio", "Contact"] as const;

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
const smootherstep = (e0: number, e1: number, x: number) => {
  const t = clamp01((x - e0) / (e1 - e0));
  return t * t * t * (t * (t * 6 - 15) + 10);
};

// Pure scroll-scrubbed bouncy & vertically-stretched bottom-up reveal (100% reversible on scroll)
function bouncyRevealStyle(scrollP: number, start: number, span: number) {
  const t = clamp01((scrollP - start) / span);
  const ease = 1 - Math.pow(1 - t, 3);
  const bounce = Math.sin(t * Math.PI) * (1 - t) * 14;
  const yPct = (1 - ease) * 110 - bounce;
  const stretch =
    (1 - smootherstep(0, 0.72, t)) * 0.38 -
    Math.sin(clamp01((t - 0.55) / 0.45) * Math.PI) * 0.05;
  const scaleY = 1 + stretch;
  const opacity = smootherstep(0, 0.45, t);
  return {
    opacity,
    transformOrigin: "50% 100%",
    transform: `translate3d(0, ${yPct.toFixed(2)}%, 0) scaleY(${scaleY.toFixed(3)})`,
    willChange: "transform, opacity" as const,
  };
}

// Per-character left-to-right staggered scroll-scrubbed wave (matches Premotio's Start with / the good / part)
function BouncyWaveLine({
  text,
  scrollP,
  start,
  charStep = 0.0045,
  charSpan = 0.05,
}: {
  text: string;
  scrollP: number;
  start: number;
  charStep?: number;
  charSpan?: number;
}) {
  return (
    <span className="block overflow-hidden pb-[0.14em] -mb-[0.08em]">
      {Array.from(text).map((ch, idx) => {
        const display = ch === " " ? " " : ch;
        return (
          <span
            key={idx}
            className="inline-block"
            style={bouncyRevealStyle(scrollP, start + idx * charStep, charSpan)}
          >
            {display}
          </span>
        );
      })}
    </span>
  );
}

function RollNavLink({ label, href }: { label: string; href: string }) {
  return (
    <a href={href} className="app-link--roll" aria-label={label}>
      {Array.from(label).map((ch, idx) => {
        const display = ch === " " ? "\u00A0" : ch;
        const delay = `${idx * 20}ms`;
        return (
          <span key={idx} className="app-link__char" aria-hidden="true">
            <span
              className="app-link__char-top"
              style={{ transitionDelay: delay }}
            >
              {display}
            </span>
            <span
              className="app-link__char-bot"
              style={{ transitionDelay: delay }}
            >
              {display}
            </span>
          </span>
        );
      })}
    </a>
  );
}

export default function Home() {
  const [scrollP, setScrollP] = useState(0);
  const lastReportedRef = useRef(-1);

  const handleScrollProgress = useCallback((p: number) => {
    // Only trigger React updates when panel/text region is active or changing meaningfully
    const quantized = Math.round(p * 1000) / 1000;
    if (quantized !== lastReportedRef.current) {
      lastReportedRef.current = quantized;
      setScrollP(p);
    }
  }, []);

  // Right-half curtain glides in right as the final 2-3 cards finish settling (0.72 -> 0.82),
  // seamlessly overlapping with the per-character wave headline reveal (0.76 -> 0.94) just like Premotio!
  const curtainP = smootherstep(0.72, 0.82, scrollP);
  const copy1Style = bouncyRevealStyle(scrollP, 0.88, 0.055);
  const copy2Style = bouncyRevealStyle(scrollP, 0.905, 0.055);
  const ctaStyle = bouncyRevealStyle(scrollP, 0.93, 0.055);
  const ctaReady = scrollP > 0.95;

  return (
    <main className="relative h-[720vh] w-full bg-[#f5f5f7] text-[#1d1d1f]">
      <div className="sticky top-0 h-dvh w-full overflow-hidden">
        <CanvasHero onScrollProgress={handleScrollProgress} />

        {/* Seamless right-half curtain sliding from the right with a soft feathered left edge */}
        <aside
          aria-hidden={curtainP < 0.02}
          className="pointer-events-none absolute inset-y-0 right-0 z-20 flex w-full flex-col justify-center bg-[#f5f5f7] px-8 pt-28 pb-16 sm:px-14 md:w-[49%] lg:px-20"
          style={{
            transform: `translate3d(${((1 - curtainP) * 100).toFixed(3)}%, 0, 0)`,
            pointerEvents: ctaReady ? "auto" : "none",
          }}
        >
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-0 -left-14 hidden w-14 bg-gradient-to-r from-transparent to-[#f5f5f7] md:block"
          />
          <div className="mx-auto w-full max-w-lg">
            <h1 className="text-[clamp(2.75rem,5.2vw,4.6rem)] font-medium leading-[1.05] tracking-[-0.035em] text-[#111113]">
              <BouncyWaveLine text="Start with" scrollP={scrollP} start={0.76} />
              <BouncyWaveLine text="the good" scrollP={scrollP} start={0.81} />
              <BouncyWaveLine text="part" scrollP={scrollP} start={0.855} />
            </h1>

            <div className="mt-10 grid grid-cols-1 gap-6 text-[15px] leading-[1.55] text-[#55555b] sm:mt-14 sm:grid-cols-2 sm:gap-8">
              <div className="overflow-hidden">
                <p style={copy1Style}>
                  Hundreds of handcrafted motion presets, built for designers.
                </p>
              </div>
              <div className="overflow-hidden sm:mt-6">
                <p style={copy2Style}>
                  Pick the movement. Drop it in your work. Skip the blank
                  timeline.
                </p>
              </div>
            </div>

            <div className="mt-10 overflow-hidden py-1 sm:mt-12">
              <div
                style={{
                  ...ctaStyle,
                  pointerEvents: ctaReady ? "auto" : "none",
                }}
              >
                <a
                  href="#work"
                  className="inline-flex items-center gap-2.5 rounded-full bg-[#111113] px-6 py-3.5 text-[14px] font-medium text-white transition-transform duration-200 hover:scale-[1.02] active:scale-[0.98]"
                >
                  Explore presets
                  <span aria-hidden="true">→</span>
                </a>
              </div>
            </div>
          </div>
        </aside>
      </div>

      {/* Minimal floating frosted pill header */}
      <header className="pointer-events-none fixed inset-x-4 top-5 z-30 mx-auto max-w-6xl sm:inset-x-8">
        <div className="pointer-events-auto flex h-[50px] items-center justify-between rounded-full border border-[#1d1d1f]/10 bg-white/50 px-5 backdrop-blur-[9px]">
          <a
            href="#"
            className="text-sm font-bold tracking-[0.18em] uppercase"
          >
            Newww<span className="text-[#d81f26]">.</span>
          </a>
          <nav className="hidden items-center gap-7 text-[13px] font-medium tracking-wide sm:flex">
            {NAV_LINKS.map((label) => (
              <RollNavLink key={label} label={label} href="#" />
            ))}
          </nav>
          <span className="text-[11px] font-medium tracking-[0.22em] uppercase opacity-50">
            Canvas — 001
          </span>
        </div>
      </header>
    </main>
  );
}
