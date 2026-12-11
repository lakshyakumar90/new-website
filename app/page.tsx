"use client";

import { useCallback, useRef } from "react";
import CanvasHero from "@/components/CanvasHero";

const HEADLINE_WORDS = ["Start", "with", "the", "good", "part"];

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
const smooth = (e0: number, e1: number, x: number) => {
  const t = clamp01((x - e0) / (e1 - e0));
  return t * t * (3 - 2 * t);
};

export default function Home() {
  const wordRefs = useRef<(HTMLSpanElement | null)[]>([]);
  const copyRef = useRef<HTMLDivElement>(null);
  const ctaRef = useRef<HTMLDivElement>(null);
  const cueRef = useRef<HTMLDivElement>(null);
  const editorialWrapRef = useRef<HTMLDivElement>(null);

  const handleScrollProgress = useCallback((p: number) => {
    // Scroll hint fades out cleanly as soon as the user begins scrolling
    if (cueRef.current) {
      const cueOpacity = 1 - smooth(0.01, 0.08, p);
      cueRef.current.style.opacity = cueOpacity.toFixed(3);
      cueRef.current.style.transform = `translate3d(0, ${(1 - cueOpacity) * 10}px, 0)`;
    }

    // Editorial word-by-word reveal on the right half once the tilted grid settles
    const overall = smooth(0.76, 0.96, p);
    if (editorialWrapRef.current) {
      editorialWrapRef.current.style.pointerEvents = overall > 0.65 ? "auto" : "none";
      editorialWrapRef.current.style.visibility = overall > 0.005 ? "visible" : "hidden";
    }

    HEADLINE_WORDS.forEach((_, idx) => {
      const el = wordRefs.current[idx];
      if (!el) return;
      const start = 0.77 + idx * 0.028;
      const w = smooth(start, start + 0.09, p);
      el.style.opacity = w.toFixed(3);
      el.style.transform = `translate3d(0, ${(1 - w) * 22}px, 0)`;
    });

    if (copyRef.current) {
      const c = smooth(0.87, 0.96, p);
      copyRef.current.style.opacity = c.toFixed(3);
      copyRef.current.style.transform = `translate3d(0, ${(1 - c) * 18}px, 0)`;
    }

    if (ctaRef.current) {
      const b = smooth(0.91, 0.99, p);
      ctaRef.current.style.opacity = b.toFixed(3);
      ctaRef.current.style.transform = `translate3d(0, ${(1 - b) * 14}px, 0)`;
    }
  }, []);

  return (
    <div className="relative h-[500vh] w-full bg-[#f5f5f7] text-[#1d1d1f]">
      <div className="sticky top-0 h-dvh w-full overflow-hidden">
        <CanvasHero onScrollProgress={handleScrollProgress} />

        {/* Floating glass header */}
        <header className="pointer-events-none fixed inset-x-4 top-5 z-20 mx-auto max-w-6xl sm:inset-x-8">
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

        {/* Right-side editorial reveal synced to Stage 4 (tilted grid) */}
        <section
          ref={editorialWrapRef}
          style={{ visibility: "hidden", pointerEvents: "none" }}
          className="fixed inset-0 z-10 flex items-end justify-center px-6 pb-12 md:items-center md:justify-end md:px-14 md:pb-0 lg:px-24"
        >
          <div className="w-full max-w-md md:w-[42%] lg:max-w-lg">
            <h1 className="text-[clamp(2.5rem,5.6vw,4.75rem)] leading-[0.98] font-semibold tracking-[-0.04em] text-[#1d1d1f]">
              {HEADLINE_WORDS.map((word, idx) => (
                <span
                  key={word}
                  ref={(el) => {
                    wordRefs.current[idx] = el;
                  }}
                  style={{ opacity: 0, willChange: "opacity, transform" }}
                  className="mr-[0.24em] inline-block"
                >
                  {word}
                </span>
              ))}
            </h1>

            <div
              ref={copyRef}
              style={{ opacity: 0, willChange: "opacity, transform" }}
              className="mt-6 grid grid-cols-1 gap-4 text-[14px] leading-relaxed text-[#1d1d1f]/70 sm:grid-cols-2"
            >
              <p>
                Handcrafted motion systems and tactile digital posters, built for
                designers who care about feel.
              </p>
              <p>
                Scroll through the portal, spin the ring, and explore every frame
                at 60fps.
              </p>
            </div>

            <div
              ref={ctaRef}
              style={{ opacity: 0, willChange: "opacity, transform" }}
              className="mt-7"
            >
              <button
                type="button"
                onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
                className="inline-flex items-center gap-2 rounded-full bg-[#1d1d1f] px-5 py-2.5 text-[13px] font-medium text-white transition-transform hover:scale-[1.02] active:scale-[0.98]"
              >
                Back to portal
                <span aria-hidden="true">↑</span>
              </button>
            </div>
          </div>
        </section>

        {/* Subtle bottom scroll cue at p = 0 */}
        <div
          ref={cueRef}
          className="pointer-events-none fixed inset-x-0 bottom-6 z-10 flex justify-center"
        >
          <div className="rounded-full border border-black/10 bg-white/55 px-4 py-1.5 text-[11px] font-medium tracking-[0.18em] text-[#1d1d1f]/65 uppercase backdrop-blur-md">
            Scroll to explore ↓
          </div>
        </div>
      </div>
    </div>
  );
}
