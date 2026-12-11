"use client";

import { useCallback, useRef } from "react";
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

export default function Home() {
  const headerRef = useRef<HTMLElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const wordRefs = useRef<(HTMLSpanElement | null)[]>([]);
  const copyRef = useRef<HTMLDivElement>(null);
  const ctaRef = useRef<HTMLDivElement>(null);
  const editorialWrapRef = useRef<HTMLElement>(null);

  const handleScrollProgress = useCallback((p: number) => {
    // Floating header glides gently out as the full 50/50 editorial split settles, and returns on scroll up
    if (headerRef.current) {
      const hHide = smooth(0.84, 0.95, p);
      headerRef.current.style.opacity = (1 - hHide).toFixed(3);
      headerRef.current.style.transform = `translate3d(0, ${-hHide * 24}px, 0)`;
      headerRef.current.style.pointerEvents = hHide > 0.7 ? "none" : "auto";
    }

    // Right-side #f5f5f7 split curtain expands smoothly from 0% -> 50% width as text reveals
    const panel = smoother(0.76, 0.96, p);
    if (panelRef.current) {
      panelRef.current.style.transform = `translate3d(${((1 - panel) * 100).toFixed(2)}%, 0, 0)`;
      panelRef.current.style.opacity = smooth(0.75, 0.83, p).toFixed(3);
    }

    const overall = smooth(0.75, 0.96, p);
    if (editorialWrapRef.current) {
      editorialWrapRef.current.style.pointerEvents =
        overall > 0.65 ? "auto" : "none";
      editorialWrapRef.current.style.visibility =
        overall > 0.005 ? "visible" : "hidden";
    }

    let flatIdx = 0;
    HEADLINE_LINES.forEach((line) => {
      line.forEach(() => {
        const el = wordRefs.current[flatIdx];
        if (el) {
          const start = 0.77 + flatIdx * 0.026;
          const w = smoother(start, start + 0.095, p);
          el.style.opacity = w.toFixed(3);
          el.style.transform = `translate3d(${((1 - w) * 18).toFixed(2)}px, ${((1 - w) * 14).toFixed(2)}px, 0)`;
        }
        flatIdx++;
      });
    });

    if (copyRef.current) {
      const c = smoother(0.86, 0.96, p);
      copyRef.current.style.opacity = c.toFixed(3);
      copyRef.current.style.transform = `translate3d(0, ${((1 - c) * 18).toFixed(2)}px, 0)`;
    }

    if (ctaRef.current) {
      const b = smoother(0.90, 0.985, p);
      ctaRef.current.style.opacity = b.toFixed(3);
      ctaRef.current.style.transform = `translate3d(0, ${((1 - b) * 14).toFixed(2)}px, 0)`;
    }
  }, []);

  let wordCounter = 0;

  return (
    <div className="relative h-[600vh] w-full bg-[#f5f5f7] text-[#1d1d1f]">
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

        {/* Right-side editorial reveal synced to the expanding split panel */}
        <section
          ref={editorialWrapRef}
          style={{ visibility: "hidden", pointerEvents: "none" }}
          className="fixed inset-0 z-20 flex items-end justify-center px-6 pb-12 md:items-center md:justify-end md:px-0 md:pb-0"
        >
          <div className="w-full max-w-md md:w-1/2 md:max-w-none md:px-14 lg:px-20 xl:px-24">
            <div className="max-w-lg">
              <h1 className="text-[clamp(2.75rem,5.8vw,5.25rem)] leading-[0.95] font-medium tracking-[-0.04em] text-[#1d1d1f]">
                {HEADLINE_LINES.map((line, lIdx) => (
                  <span key={lIdx} className="block">
                    {line.map((word) => {
                      const idx = wordCounter++;
                      return (
                        <span
                          key={word}
                          ref={(el) => {
                            wordRefs.current[idx] = el;
                          }}
                          style={{
                            opacity: 0,
                            willChange: "opacity, transform",
                          }}
                          className="mr-[0.22em] inline-block"
                        >
                          {word}
                        </span>
                      );
                    })}
                  </span>
                ))}
              </h1>

              <div
                ref={copyRef}
                style={{ opacity: 0, willChange: "opacity, transform" }}
                className="mt-8 grid grid-cols-1 gap-5 text-[14px] leading-relaxed text-[#1d1d1f]/75 sm:grid-cols-2"
              >
                <p>
                  Handcrafted motion systems and tactile digital posters, built
                  for designers who care about feel.
                </p>
                <p className="sm:mt-7">
                  Pick the movement. Scroll through the portal and explore every
                  frame at 60fps.
                </p>
              </div>

              <div
                ref={ctaRef}
                style={{ opacity: 0, willChange: "opacity, transform" }}
                className="mt-8"
              >
                <button
                  type="button"
                  onClick={() =>
                    window.scrollTo({ top: 0, behavior: "smooth" })
                  }
                  className="inline-flex items-center gap-2 rounded-full bg-[#1d1d1f] px-5 py-2.5 text-[13px] font-medium text-white transition-transform hover:scale-[1.02] active:scale-[0.98]"
                >
                  Back to portal
                  <span aria-hidden="true">↑</span>
                </button>
              </div>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
