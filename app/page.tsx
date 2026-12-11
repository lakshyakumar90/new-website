"use client";

import { useCallback, useRef, useState } from "react";
import CanvasHero from "@/components/CanvasHero";

const NAV_LINKS = ["Work", "Studio", "Contact"] as const;

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
const smootherstep = (e0: number, e1: number, x: number) => {
  const t = clamp01((x - e0) / (e1 - e0));
  return t * t * t * (t * (t * 6 - 15) + 10);
};

// Clean, architectural scroll-scrubbed bottom-up reveal (100% reversible, zero rubbery stretch)
function editorialRevealStyle(scrollP: number, start: number, span: number) {
  const t = clamp01((scrollP - start) / span);
  const ease = 1 - Math.pow(1 - t, 3);
  const yPct = (1 - ease) * 105;
  const opacity = smootherstep(0, 0.55, t);
  return {
    opacity,
    transform: `translate3d(0, ${yPct.toFixed(2)}%, 0)`,
    willChange: "transform, opacity" as const,
  };
}

// Per-word staggered scroll-scrubbed mask reveal for the editorial display headline
function EditorialHeadlineLine({
  text,
  scrollP,
  start,
  wordStep = 0.018,
  wordSpan = 0.065,
}: {
  text: string;
  scrollP: number;
  start: number;
  wordStep?: number;
  wordSpan?: number;
}) {
  const words = text.split(" ");
  return (
    <span className="block overflow-hidden pb-[0.12em] -mb-[0.12em]">
      {words.map((word, idx) => (
        <span
          key={idx}
          className="inline-block"
          style={editorialRevealStyle(scrollP, start + idx * wordStep, wordSpan)}
        >
          {word}
          {idx < words.length - 1 ? "\u00A0" : ""}
        </span>
      ))}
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
    const quantized = Math.round(p * 1000) / 1000;
    if (quantized !== lastReportedRef.current) {
      lastReportedRef.current = quantized;
      setScrollP(p);
    }
  }, []);

  // Crisp right-half panel enters right as the final cards settle into the left diagonal grid (0.78 -> 0.88),
  // followed seamlessly by the architectural headline, two-column editorial copy, and CTA (0.81 -> 0.98)
  const curtainP = smootherstep(0.78, 0.88, scrollP);
  const copy1Style = editorialRevealStyle(scrollP, 0.88, 0.06);
  const copy2Style = editorialRevealStyle(scrollP, 0.905, 0.06);
  const ctaStyle = editorialRevealStyle(scrollP, 0.925, 0.055);
  const ctaReady = scrollP > 0.94;

  return (
    <main className="relative h-[800vh] w-full bg-[#f5f5f7] text-[#1d1d1f]">
      <div className="sticky top-0 h-dvh w-full overflow-hidden">
        <CanvasHero onScrollProgress={handleScrollProgress} />

        {/* Crisp right-half editorial panel with clean vertical split edge matching Premotio */}
        <aside
          aria-hidden={curtainP < 0.02}
          className="pointer-events-none absolute inset-y-0 right-0 z-20 flex w-full flex-col justify-center bg-[#f5f5f7] px-8 pt-24 pb-12 sm:px-14 md:w-[50.5%] lg:px-20 xl:px-24"
          style={{
            transform: `translate3d(${((1 - curtainP) * 100).toFixed(3)}%, 0, 0)`,
            pointerEvents: ctaReady ? "auto" : "none",
          }}
        >
          <div className="w-full max-w-[520px]">
            <h1 className="text-[clamp(3rem,6.1vw,5.4rem)] font-medium leading-[0.95] tracking-[-0.042em] text-[#141416]">
              <EditorialHeadlineLine
                text="Start with"
                scrollP={scrollP}
                start={0.805}
              />
              <EditorialHeadlineLine
                text="the good"
                scrollP={scrollP}
                start={0.835}
              />
              <EditorialHeadlineLine
                text="part"
                scrollP={scrollP}
                start={0.865}
              />
            </h1>

            <div className="mt-10 grid grid-cols-1 gap-5 text-[14.5px] font-medium leading-[1.48] tracking-[-0.01em] text-[#2c2c2e] sm:mt-12 sm:grid-cols-2 sm:gap-8">
              <div className="overflow-hidden">
                <p style={copy1Style}>
                  Hundreds of handcrafted motion presets, built for designers.
                </p>
              </div>
              <div className="overflow-hidden sm:mt-9">
                <p style={copy2Style}>
                  Pick the movement. Drop in your work. Skip the blank timeline.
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
                  Explore presets
                  <span
                    aria-hidden="true"
                    className="inline-block transition-transform duration-200 group-hover:translate-x-0.5"
                  >
                    →
                  </span>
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
