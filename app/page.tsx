"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import CanvasHero from "@/components/CanvasHero";

const HEADLINE_LINES = [
  ["Start", "with"],
  ["the", "good"],
  ["part"],
];
const TOTAL_WORDS = HEADLINE_LINES.reduce((acc, l) => acc + l.length, 0);
const NAV_LINKS = ["Work", "Studio", "Contact"] as const;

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
  const [textPhase, setTextPhase] = useState<RevealPhase>("idle");
  const [headerHidden, setHeaderHidden] = useState(false);
  const phaseRef = useRef<RevealPhase>("idle");
  const headerHiddenRef = useRef(false);
  const lastScrollYRef = useRef(0);
  const panelRef = useRef<HTMLDivElement>(null);
  const ctaRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    lastScrollYRef.current = window.scrollY;
    const onScroll = () => {
      const y = window.scrollY;
      const dy = y - lastScrollYRef.current;
      lastScrollYRef.current = y;
      if (y <= 40) {
        if (headerHiddenRef.current) {
          headerHiddenRef.current = false;
          setHeaderHidden(false);
        }
        return;
      }
      if (dy > 6 && !headerHiddenRef.current) {
        headerHiddenRef.current = true;
        setHeaderHidden(true);
      } else if (dy < -6 && headerHiddenRef.current) {
        headerHiddenRef.current = false;
        setHeaderHidden(false);
      }
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  const handleScrollProgress = useCallback((p: number) => {
    // Right-side #f5f5f7 split panel arrives smoothly as final foreground cylinder cards finish landing (0.76 -> 0.91)
    const panel = smoother(0.76, 0.91, p);
    if (panelRef.current) {
      panelRef.current.style.transform = `translate3d(${((1 - panel) * 100).toFixed(2)}%, 0, 0)`;
      panelRef.current.style.opacity = smooth(0.75, 0.82, p).toFixed(3);
      panelRef.current.style.pointerEvents = panel > 0.7 ? "auto" : "none";
    }

    // Start text animation right as the white panel lands (p >= 0.89) and play symmetric reverse exit on scroll up (p < 0.865)
    if (phaseRef.current !== "entering" && p >= 0.89) {
      phaseRef.current = "entering";
      setTextPhase("entering");
    } else if (phaseRef.current === "entering" && p < 0.865) {
      phaseRef.current = "exiting";
      setTextPhase("exiting");
    }

    // CTA button enters ON SCROLL at the very end (0.93 -> 0.99)
    if (ctaRef.current) {
      const b = smoother(0.93, 0.99, p);
      ctaRef.current.style.opacity = b.toFixed(3);
      ctaRef.current.style.transform = `translate3d(0, ${((1 - b) * 18).toFixed(2)}px, 0)`;
      ctaRef.current.style.pointerEvents = b > 0.5 ? "auto" : "none";
    }
  }, []);

  let wordCounter = 0;

  return (
    <div className="relative h-[920vh] w-full bg-[#f5f5f7] text-[#1d1d1f]">
      <div className="sticky top-0 h-dvh w-full overflow-hidden">
        <CanvasHero onScrollProgress={handleScrollProgress} />

        {/* Frosted pill header — auto-hides on scroll down, reveals on scroll up */}
        <header
          className={`pointer-events-none fixed inset-x-4 top-5 z-30 mx-auto max-w-6xl transition-all duration-300 ease-out sm:inset-x-8 ${
            headerHidden
              ? "-translate-y-[140%] opacity-0"
              : "translate-y-0 opacity-100"
          }`}
        >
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

        {/* Slowly expanding right-side #f5f5f7 split panel carrying the editorial text */}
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
          {/* Soft 44px left-edge feather so diagonal grid cards tuck smoothly behind the panel */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-0 -left-[44px] hidden w-[44px] bg-gradient-to-r from-transparent to-[#f5f5f7] md:block"
          />
          <div className="w-full max-w-lg">
            <h1 className="text-[clamp(2.75rem,5.8vw,5.25rem)] leading-[0.9] font-medium tracking-[-0.015em] text-[#1d1d1f]">
              {HEADLINE_LINES.map((line, lIdx) => (
                <span
                  key={lIdx}
                  className="block overflow-hidden py-[0.06em]"
                >
                  {line.map((word) => {
                    const idx = wordCounter++;
                    const delay =
                      textPhase === "entering"
                        ? `${idx * 80}ms`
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
                  transitionDelay: textPhase === "entering" ? "400ms" : "40ms",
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
                  transitionDelay: textPhase === "entering" ? "500ms" : "0ms",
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
