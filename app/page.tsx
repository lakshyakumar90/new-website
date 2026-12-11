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

// Underdamped spring curve for bouncy heading rise-from-below with subtle overshoot
function springRise(t: number): number {
  const x = clamp01(t);
  if (x <= 0) return 0;
  if (x >= 1) return 1;
  // Smooth ease-in into damped spring overshoot (~1.09 peak around t=0.68 -> settles to 1.0)
  return 1 - Math.exp(-5.4 * x) * Math.cos(Math.PI * 2.15 * x);
}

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

    // Heading ONLY: bouncy rise from below with elastic vertical font stretch & settle
    let flatIdx = 0;
    HEADLINE_LINES.forEach((line) => {
      line.forEach(() => {
        const el = wordRefs.current[flatIdx];
        if (el) {
          const start = 0.77 + flatIdx * 0.025;
          const raw = clamp01((p - start) / 0.13);
          const spring = springRise(raw);
          const fade = smooth(0, 0.35, raw);

          // Rise from 72px below with slight spring overshoot (-6px -> 0)
          const translateY = (1 - spring) * 72;
          // Stretch tall vertically during launch, subtly squash on bounce rebound, settle cleanly to 1.0
          const launchStretch = Math.sin(Math.PI * clamp01(raw / 0.62)) * 0.28;
          const reboundSquash =
            raw > 0.55
              ? -Math.sin(Math.PI * clamp01((raw - 0.55) / 0.45)) * 0.065
              : 0;
          const scaleY = 1 + launchStretch + reboundSquash;
          const scaleX = 1 - launchStretch * 0.26 - reboundSquash * 0.35;

          el.style.opacity = fade.toFixed(3);
          el.style.transform = `translate3d(0, ${translateY.toFixed(2)}px, 0) scale3d(${scaleX.toFixed(4)}, ${scaleY.toFixed(4)}, 1)`;
        }
        flatIdx++;
      });
    });

    // Subcopy & CTA stay clean & calm (no stretch/bounce on body copy)
    if (copyRef.current) {
      const c = smoother(0.87, 0.96, p);
      copyRef.current.style.opacity = c.toFixed(3);
      copyRef.current.style.transform = `translate3d(0, ${((1 - c) * 16).toFixed(2)}px, 0)`;
    }

    if (ctaRef.current) {
      const b = smoother(0.90, 0.985, p);
      ctaRef.current.style.opacity = b.toFixed(3);
      ctaRef.current.style.transform = `translate3d(0, ${((1 - b) * 12).toFixed(2)}px, 0)`;
    }
  }, []);

  let wordCounter = 0;

  return (
    <div className="relative h-[760vh] w-full bg-[#f5f5f7] text-[#1d1d1f]">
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
                          ref={(el) => {
                            wordRefs.current[idx] = el;
                          }}
                          style={{
                            opacity: 0,
                            transformOrigin: "left bottom",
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
                className="mt-7 grid grid-cols-1 gap-5 text-[14px] leading-relaxed text-[#1d1d1f]/75 sm:grid-cols-2"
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
