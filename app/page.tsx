"use client";

import { useCallback, useRef, useState } from "react";
import CanvasHero from "@/components/CanvasHero";

const NAV_LINKS = ["Work", "Studio", "Contact"] as const;

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
const smootherstep = (e0: number, e1: number, x: number) => {
  const t = clamp01((x - e0) / (e1 - e0));
  return t * t * t * (t * (t * 6 - 15) + 10);
};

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

  // White panel glides smoothly in from the right (0.76 -> 0.90), fully reversible on scroll-up
  const panelP = smootherstep(0.76, 0.9, scrollP);
  // Editorial text reveals only once the white panel is seated in place (0.89 -> 0.94), reversing cleanly on scroll-up
  const textVisible = scrollP >= 0.895;
  // CTA button enters on final scroll (0.94 -> 0.99)
  const ctaP = smootherstep(0.94, 0.99, scrollP);

  return (
    <main className="relative h-[720vh] w-full bg-[#f5f5f7] text-[#1d1d1f]">
      <div className="sticky top-0 h-dvh w-full overflow-hidden">
        <CanvasHero onScrollProgress={handleScrollProgress} />

        {/* Right-side white editorial panel sliding cleanly over the right half */}
        <aside
          aria-hidden={panelP < 0.02}
          className="pointer-events-none absolute inset-y-0 right-0 z-20 flex w-full flex-col justify-center bg-white px-8 py-20 sm:px-14 md:w-[48%] lg:px-20"
          style={{
            transform: `translate3d(${(1 - panelP) * 100}%, 0, 0)`,
            opacity: smootherstep(0, 0.18, panelP),
            boxShadow:
              panelP > 0.02 ? "-24px 0 60px rgba(0, 0, 0, 0.04)" : "none",
            pointerEvents: panelP > 0.85 ? "auto" : "none",
          }}
        >
          <div className="mx-auto w-full max-w-lg">
            <h1
              className="text-[clamp(2.75rem,5.4vw,4.75rem)] font-medium leading-[1.02] tracking-[-0.035em] text-[#111113] transition-all duration-700 ease-out"
              style={{
                opacity: textVisible ? 1 : 0,
                transform: textVisible
                  ? "translate3d(0, 0, 0)"
                  : "translate3d(0, 26px, 0)",
              }}
            >
              Start with
              <br />
              the good
              <br />
              part
            </h1>

            <div className="mt-10 grid grid-cols-1 gap-6 text-[15px] leading-[1.55] text-[#55555b] sm:mt-14 sm:grid-cols-2 sm:gap-8">
              <p
                className="transition-all duration-700 ease-out"
                style={{
                  transitionDelay: textVisible ? "120ms" : "0ms",
                  opacity: textVisible ? 1 : 0,
                  transform: textVisible
                    ? "translate3d(0, 0, 0)"
                    : "translate3d(0, 20px, 0)",
                }}
              >
                Hundreds of handcrafted motion presets, built for designers.
              </p>
              <p
                className="transition-all duration-700 ease-out"
                style={{
                  transitionDelay: textVisible ? "240ms" : "0ms",
                  opacity: textVisible ? 1 : 0,
                  transform: textVisible
                    ? "translate3d(0, 0, 0)"
                    : "translate3d(0, 20px, 0)",
                }}
              >
                Pick the movement. Drop it in your work. Skip the blank
                timeline.
              </p>
            </div>

            <div
              className="mt-10 sm:mt-12"
              style={{
                opacity: ctaP,
                transform: `translate3d(0, ${(1 - ctaP) * 20}px, 0)`,
                pointerEvents: ctaP > 0.5 ? "auto" : "none",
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
