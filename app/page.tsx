"use client";

import { useCallback, useRef, useState } from "react";
import CanvasHero from "@/components/CanvasHero";

const HEADLINE_LINES = [
  ["Start", "with"],
  ["the", "good"],
  ["part"],
];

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
  const [textRevealed, setTextRevealed] = useState(false);
  const revealedRef = useRef(false);
  const headerRef = useRef<HTMLElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const ctaRef = useRef<HTMLDivElement>(null);

  const handleScrollProgress = useCallback((p: number) => {
    // Floating header glides gently out as the full 50/50 editorial split settles, and returns on scroll up
    if (headerRef.current) {
      const hHide = smooth(0.84, 0.95, p);
      headerRef.current.style.opacity = (1 - hHide).toFixed(3);
      headerRef.current.style.transform = `translate3d(0, ${-hHide * 24}px, 0)`;
      headerRef.current.style.pointerEvents = hHide > 0.7 ? "none" : "auto";
    }

    // Right-side #f5f5f7 split curtain expands smoothly from 0% -> 50% width
    const panel = smoother(0.82, 0.95, p);
    if (panelRef.current) {
      panelRef.current.style.transform = `translate3d(${((1 - panel) * 100).toFixed(2)}%, 0, 0)`;
      panelRef.current.style.opacity = smooth(0.81, 0.87, p).toFixed(3);
    }

    // Trigger self-playing text reveal late (once grid & right panel arrive), and reset when scrolling back up
    if (!revealedRef.current && p >= 0.86) {
      revealedRef.current = true;
      setTextRevealed(true);
    } else if (revealedRef.current && p < 0.81) {
      revealedRef.current = false;
      setTextRevealed(false);
    }

    // Button comes in ON SCROLL at the very end, after all text has appeared
    if (ctaRef.current) {
      const b = smoother(0.92, 0.99, p);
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

        {/* Animated right-side #f5f5f7 split curtain claiming 50% width cleanly on scroll */}
        <div
          ref={panelRef}
          style={{
            transform: "translate3d(100%, 0, 0)",
            opacity: 0,
            willChange: "transform, opacity",
          }}
          className="pointer-events-none fixed inset-y-0 right-0 z-10 hidden w-[50.5%] bg-[#f5f5f7] md:block"
        />

        {/* Right-side editorial reveal: text plays itself once triggered; CTA button enters on scroll at end */}
        <section
          className={`fixed inset-0 z-20 flex items-end justify-center px-6 pb-12 md:items-center md:justify-end md:px-0 md:pb-0 ${
            textRevealed ? "pointer-events-auto visible" : "pointer-events-none invisible"
          }`}
        >
          <div className="w-full max-w-md md:w-1/2 md:max-w-none md:px-14 lg:px-20 xl:px-24">
            <div className="max-w-lg">
              <h1 className="text-[clamp(2.75rem,5.8vw,5.25rem)] leading-[0.98] font-medium tracking-[-0.04em] text-[#1d1d1f]">
                {HEADLINE_LINES.map((line, lIdx) => (
                  <span
                    key={lIdx}
                    className="block overflow-hidden py-[0.06em]"
                  >
                    {line.map((word) => {
                      const idx = wordCounter++;
                      return (
                        <span
                          key={word}
                          style={{
                            animationDelay: textRevealed
                              ? `${idx * 75}ms`
                              : "0ms",
                          }}
                          className={`heading-word mr-[0.22em] inline-block ${
                            textRevealed ? "is-visible" : ""
                          }`}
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
                    transitionDelay: textRevealed ? "380ms" : "0ms",
                  }}
                  className={`editorial-subcopy ${
                    textRevealed ? "is-visible" : ""
                  }`}
                >
                  Handcrafted motion systems and tactile digital posters, built
                  for designers who care about feel.
                </p>
                <p
                  style={{
                    transitionDelay: textRevealed ? "480ms" : "0ms",
                  }}
                  className={`editorial-subcopy sm:mt-7 ${
                    textRevealed ? "is-visible" : ""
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
                  onClick={() =>
                    window.scrollTo({ top: 0, behavior: "smooth" })
                  }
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
        </section>
      </div>
    </div>
  );
}
