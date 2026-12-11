"use client";

import { useCallback, useRef, useState } from "react";
import CanvasHero from "@/components/CanvasHero";

const HEADLINE_LINES = [
  ["Start", "with"],
  ["the", "good"],
  ["part"],
];
const TOTAL_WORDS = HEADLINE_LINES.reduce((acc, l) => acc + l.length, 0);

type RevealPhase = "idle" | "entering" | "exiting";

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
const smooth = (e0: number, e1: number, x: number) => {
  const t = clamp01((x - e0) / (e1 - e0));
  return t * t * (3 - 2 * t);
};
const smoother = (e0: number, e1: number, x: number) => {
  const t = clamp01((x - e0) / (e1 - e0));
  return t * t * t * (t * (t * 6 - 15) + 10);
};

function ArrowRightIcon({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 16 16"
      fill="none"
      aria-hidden="true"
      className={className}
    >
      <path
        d="M3.25 8H12.75M12.75 8L8.75 4M12.75 8L8.75 12"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export default function Home() {
  const [textPhase, setTextPhase] = useState<RevealPhase>("idle");
  const phaseRef = useRef<RevealPhase>("idle");
  const headerRef = useRef<HTMLElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const ctaRef = useRef<HTMLDivElement>(null);

  const handleScrollProgress = useCallback((p: number) => {
    // Floating header glides gently out as the full 50/50 editorial split settles, and returns on scroll up
    if (headerRef.current) {
      const hHide = smooth(0.86, 0.96, p);
      headerRef.current.style.opacity = (1 - hHide).toFixed(3);
      headerRef.current.style.transform = `translate3d(0, ${-hHide * 24}px, 0)`;
      headerRef.current.style.pointerEvents = hHide > 0.7 ? "none" : "auto";
    }

    // Right-side #f5f5f7 split panel (carrying the editorial text) expands smoothly from right -> 50% width
    const panel = smoother(0.84, 0.96, p);
    if (panelRef.current) {
      panelRef.current.style.transform = `translate3d(${((1 - panel) * 100).toFixed(2)}%, 0, 0)`;
      panelRef.current.style.opacity = smooth(0.82, 0.89, p).toFixed(3);
      panelRef.current.style.pointerEvents = panel > 0.65 ? "auto" : "none";
    }

    // Late self-playing text enter (>= 0.89) & smooth symmetric reverse exit (< 0.85, never disappears instantly!)
    if (phaseRef.current !== "entering" && p >= 0.89) {
      phaseRef.current = "entering";
      setTextPhase("entering");
    } else if (phaseRef.current === "entering" && p < 0.85) {
      phaseRef.current = "exiting";
      setTextPhase("exiting");
    }

    // Button comes in ON SCROLL at the very end, after all text has appeared
    if (ctaRef.current) {
      const b = smoother(0.935, 0.995, p);
      ctaRef.current.style.opacity = b.toFixed(3);
      ctaRef.current.style.transform = `translate3d(0, ${((1 - b) * 18).toFixed(2)}px, 0)`;
      ctaRef.current.style.pointerEvents = b > 0.5 ? "auto" : "none";
    }
  }, []);

  let wordCounter = 0;

  return (
    <div className="relative h-[860vh] w-full bg-[#f5f5f7] text-[#1d1d1f]">
      <div className="sticky top-0 h-dvh w-full overflow-hidden">
        <CanvasHero onScrollProgress={handleScrollProgress} />

        {/* Minimal floating glass header */}
        <header
          ref={headerRef}
          style={{ willChange: "opacity, transform" }}
          className="pointer-events-none fixed inset-x-4 top-5 z-30 mx-auto max-w-6xl sm:inset-x-8"
        >
          <div className="pointer-events-auto flex h-14 items-center justify-between rounded-full border border-black/10 bg-white/55 px-5 backdrop-blur-md">
            <a
              href="#"
              className="text-sm font-bold tracking-[0.18em] uppercase"
            >
              Newww<span className="text-[#d81f26]">.</span>
            </a>
            <nav className="hidden items-center gap-7 text-[13px] font-medium tracking-wide sm:flex">
              <a
                href="#"
                className="opacity-70 transition-opacity hover:opacity-100"
              >
                Work
              </a>
              <a
                href="#"
                className="opacity-70 transition-opacity hover:opacity-100"
              >
                Studio
              </a>
              <a
                href="#"
                className="opacity-70 transition-opacity hover:opacity-100"
              >
                Contact
              </a>
            </nav>
            <span className="text-[11px] font-medium tracking-[0.22em] uppercase opacity-50">
              Canvas — 001
            </span>
          </div>
        </header>

        {/* Right-side expanding #f5f5f7 split panel carrying the editorial text inside */}
        <div
          ref={panelRef}
          style={{
            transform: "translate3d(100%, 0, 0)",
            opacity: 0,
            pointerEvents: "none",
            willChange: "transform, opacity",
          }}
          className="fixed inset-y-0 right-0 z-20 flex w-full items-end bg-[#f5f5f7]/95 px-6 pb-12 backdrop-blur-sm md:w-[50.5%] md:items-center md:bg-[#f5f5f7] md:px-14 md:pb-0 md:backdrop-blur-none lg:px-20 xl:px-24"
        >
          <div className="w-full max-w-lg">
            <h1 className="text-[clamp(2.75rem,5.8vw,5.25rem)] leading-[0.98] font-medium tracking-[-0.04em] text-[#1d1d1f]">
              {HEADLINE_LINES.map((line, lIdx) => (
                <span
                  key={lIdx}
                  className="block overflow-hidden py-[0.06em]"
                >
                  {line.map((word) => {
                    const idx = wordCounter++;
                    const delay =
                      textPhase === "entering"
                        ? `${idx * 75}ms`
                        : textPhase === "exiting"
                          ? `${(TOTAL_WORDS - 1 - idx) * 55}ms`
                          : "0ms";
                    const phaseClass =
                      textPhase === "entering"
                        ? "is-entering"
                        : textPhase === "exiting"
                          ? "is-exiting"
                          : "";
                    return (
                      <span
                        key={word}
                        style={{ animationDelay: delay }}
                        className={`heading-word mr-[0.22em] inline-block ${phaseClass}`}
                      >
                        {word}
                      </span>
                    );
                  })}
                </span>
              ))}
            </h1>

            <div className="mt-7 grid grid-cols-1 gap-5 text-[14px] leading-relaxed text-[#1d1d1f]/75 sm:grid-cols-2">
              <p
                style={{
                  transitionDelay: textPhase === "entering" ? "380ms" : "40ms",
                }}
                className={`editorial-subcopy ${
                  textPhase === "entering" ? "is-visible" : ""
                }`}
              >
                Handcrafted motion systems and tactile digital posters, built
                for designers who care about feel.
              </p>
              <p
                style={{
                  transitionDelay: textPhase === "entering" ? "480ms" : "0ms",
                }}
                className={`editorial-subcopy sm:mt-7 ${
                  textPhase === "entering" ? "is-visible" : ""
                }`}
              >
                Pick the movement. Scroll through the portal and explore every
                frame at 60fps.
              </p>
            </div>

            <div
              ref={ctaRef}
              style={{
                opacity: 0,
                pointerEvents: "none",
                willChange: "opacity, transform",
              }}
              className="mt-8"
            >
              <button
                type="button"
                onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
                className="cta-bouncy-btn inline-flex cursor-pointer items-center gap-2.5 rounded-full bg-[#1d1d1f] px-5 py-2.5 text-[13px] font-medium text-white hover:bg-[#111113]"
              >
                <span>Explore work</span>
                <span className="relative inline-flex h-4 w-4 items-center justify-center overflow-hidden">
                  <ArrowRightIcon className="cta-arrow-out h-3.5 w-3.5" />
                  <ArrowRightIcon className="cta-arrow-in absolute inset-0 m-auto h-3.5 w-3.5" />
                </span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
