"use client";

import { useCallback, useRef, useState } from "react";
import CanvasHero from "@/components/CanvasHero";

const NAV_LINKS = ["Work", "Studio", "Contact"] as const;

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
const smootherstep = (e0: number, e1: number, x: number) => {
  const t = clamp01((x - e0) / (e1 - e0));
  return t * t * t * (t * (t * 6 - 15) + 10);
};

// Letter-by-letter fade-in with subtle lift (no heavy slide-up, no clipped descenders)
function letterRevealStyle(p: number, start: number, span: number) {
  const t = clamp01((p - start) / span);
  const ease = 1 - Math.pow(1 - t, 3);
  const yPct = (1 - ease) * 28;
  const opacity = smootherstep(0, 0.72, t);
  return {
    opacity,
    transform: `translate3d(0, ${yPct.toFixed(2)}%, 0)`,
    willChange: "transform, opacity" as const,
  };
}

// Smooth bottom-up fade for editorial paragraphs & CTA
function blockRevealStyle(p: number, start: number, span: number) {
  const t = clamp01((p - start) / span);
  const ease = 1 - Math.pow(1 - t, 3);
  const yPx = (1 - ease) * 18;
  const opacity = smootherstep(0, 0.75, t);
  return {
    opacity,
    transform: `translate3d(0, ${yPx.toFixed(2)}px, 0)`,
    willChange: "transform, opacity" as const,
  };
}

// Per-character left-to-right staggered fade reveal with descender-safe mask padding
function WaveRevealLine({
  text,
  revealP,
  start,
  charStep = 0.004,
  charSpan = 0.036,
}: {
  text: string;
  revealP: number;
  start: number;
  charStep?: number;
  charSpan?: number;
}) {
  return (
    <span className="block overflow-hidden pb-[0.22em] -mb-[0.18em]">
      {Array.from(text).map((ch, idx) => {
        const display = ch === " " ? "\u00A0" : ch;
        return (
          <span
            key={idx}
            className="inline-block"
            style={letterRevealStyle(revealP, start + idx * charStep, charSpan)}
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
    <a href={href} className="app-link--roll">
      {Array.from(label).map((ch, idx) => {
        const display = ch === " " ? "\u00A0" : ch;
        const delay = `${idx * 20}ms`;
        return (
          <span key={idx} className="app-link__char">
            <span
              className="app-link__char-top"
              data-char={display}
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
  // Hysteresis-latched reveal progress: prevents the heading/copy from flickering or
  // reversing on small scroll-backs, while still resetting cleanly if scrolled back up < 0.60
  const [revealP, setRevealP] = useState(0);
  const lastReportedRef = useRef(-1);
  const peakRevealRef = useRef(0);

  const handleScrollProgress = useCallback((p: number) => {
    const quantized = Math.round(p * 1000) / 1000;
    if (quantized !== lastReportedRef.current) {
      lastReportedRef.current = quantized;
      setScrollP(p);
      if (p < 0.6) {
        peakRevealRef.current = 0;
        setRevealP(0);
      } else if (p > peakRevealRef.current) {
        peakRevealRef.current = p;
        setRevealP(p);
      }
    }
  }, []);

  // Right-half panel slides in smoothly (0.68 -> 0.78) right as the final cards settle (by 0.76).
  // All three heading lines, both paragraphs, and the CTA finish completely by 0.91 (well before scroll bottom!).
  const curtainP = smootherstep(0.68, 0.78, Math.max(scrollP, revealP > 0.78 ? 0.78 : scrollP));
  const copy1Style = blockRevealStyle(revealP, 0.81, 0.055);
  const copy2Style = blockRevealStyle(revealP, 0.835, 0.055);
  const ctaStyle = blockRevealStyle(revealP, 0.86, 0.05);
  const ctaReady = revealP > 0.87;

  // Hide the navbar smoothly during the active 3D card choreography (no mid-scroll popping,
  // no cards smearing behind a translucent pill); show cleanly at top (< 0.06) and settled end (> 0.90)
  const navHidden =
    smootherstep(0.04, 0.11, scrollP) * (1 - smootherstep(0.88, 0.94, scrollP));
  const navInteractive = navHidden < 0.35;

  return (
    <main className="relative h-[640vh] w-full bg-[#f5f5f7] text-[#1d1d1f]">
      <div className="sticky top-0 h-dvh w-full overflow-hidden">
        <CanvasHero onScrollProgress={handleScrollProgress} />

        {/* Right-half editorial panel with a clean, crisp 16px edge (no wide fog erasing cards) */}
        <aside
          aria-hidden={curtainP < 0.02}
          className="pointer-events-none absolute inset-y-0 right-0 z-20 flex w-full flex-col justify-center bg-[#f5f5f7] px-8 pt-24 pb-14 sm:px-14 md:w-[49%] lg:px-20"
          style={{
            transform: `translate3d(${((1 - curtainP) * 100).toFixed(3)}%, 0, 0)`,
            pointerEvents: ctaReady ? "auto" : "none",
          }}
        >
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-0 -left-4 hidden w-4 bg-gradient-to-r from-transparent to-[#f5f5f7] md:block"
          />
          <div className="mx-auto w-full max-w-lg">
            <h1 className="text-[clamp(2.75rem,5.2vw,4.6rem)] font-medium leading-[0.98] tracking-[-0.035em] text-[#111113]">
              <WaveRevealLine text="Start with" revealP={revealP} start={0.71} />
              {" "}
              <WaveRevealLine text="the good" revealP={revealP} start={0.75} />
              {" "}
              <WaveRevealLine text="part" revealP={revealP} start={0.79} />
            </h1>

            <div className="mt-10 grid grid-cols-1 gap-6 text-[15px] leading-[1.55] text-[#55555b] sm:mt-12 sm:grid-cols-2 sm:gap-8">
              <div>
                <p style={copy1Style}>
                  Hundreds of handcrafted motion presets, built for designers.
                </p>
              </div>
              <div className="sm:mt-6">
                <p style={copy2Style}>
                  Pick the movement. Drop in your work. Skip the blank timeline.
                </p>
              </div>
            </div>

            <div className="mt-10 py-1 sm:mt-11">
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

      {/* Minimal floating header: cleanly hides during active 3D scroll so cards never smear behind it */}
      <header
        aria-hidden={!navInteractive}
        className="pointer-events-none fixed inset-x-4 top-5 z-30 mx-auto max-w-6xl transition-none sm:inset-x-8"
        style={{
          opacity: (1 - navHidden).toFixed(3),
          transform: `translate3d(0, ${(-navHidden * 22).toFixed(2)}px, 0)`,
        }}
      >
        <div
          className="flex h-[50px] items-center justify-between rounded-full border border-[#1d1d1f]/12 bg-[#f5f5f7]/95 px-5 shadow-[0_1px_10px_rgba(0,0,0,0.03)]"
          style={{ pointerEvents: navInteractive ? "auto" : "none" }}
        >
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
          <span className="text-[11px] font-medium tracking-[0.22em] text-[#4a4a50] uppercase">
            Canvas — 001
          </span>
        </div>
      </header>
    </main>
  );
}
