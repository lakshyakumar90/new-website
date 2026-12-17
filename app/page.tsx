"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import CanvasHero, { CATEGORY_START, CATEGORY_STEP, TRACK_END } from "@/components/CanvasHero";

const categories = ["Carousels", "Rings", "Grids", "Rolls", "Fields", "Reveals", "Trails"];
const NAV_LINKS = ["Work", "Studio", "Contact"] as const;

const EDITOR_STEPS = [
  {
    num: "01",
    title: "Swap the media",
    copy: "Drop in your pictures or clips. The movement stays as it is.",
  },
  {
    num: "02",
    title: "Add type",
    copy: "Titles or a logo in any of 1,900+ fonts, animated in and out.",
  },
  {
    num: "03",
    title: "Change the background",
    copy: "A solid fill, a gradient or your own picture behind the cards.",
  },
] as const;

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
const smootherstep = (e0: number, e1: number, x: number) => {
  const t = clamp01((x - e0) / (e1 - e0));
  return t * t * t * (t * (t * 6 - 15) + 10);
};

// Clean, architectural scroll-scrubbed bottom-up reveal (100% reversible, zero rubbery stretch)
function editorialRevealStyle(scrollP: number, start: number, span: number) {
  const t = clamp01((scrollP - start) / span);
  const ease = 1 - Math.pow(1 - t, 3);
  const yPct = (1 - ease) * 90;
  const opacity = smootherstep(0, 0.65, t);
  return {
    opacity,
    transform: `translate3d(0, ${yPct.toFixed(2)}%, 0)`,
    willChange: "transform, opacity" as const,
  };
}

// Per-character progressive in-place reveal matching Premotio ("Start with / the good / part")
function EditorialHeadlineLine({
  text,
  scrollP,
  start,
  charStep = 0.0045,
  charSpan = 0.038,
}: {
  text: string;
  scrollP: number;
  start: number;
  charStep?: number;
  charSpan?: number;
}) {
  const chars = Array.from(text);
  return (
    <span className="block">
      {chars.map((ch, idx) => {
        const t = clamp01((scrollP - (start + idx * charStep)) / charSpan);
        const out = 1.025 - (start - 0.67) - idx * 0.0025;
        const opacity = smootherstep(0, 1, t) * (1 - smootherstep(out, out + 0.066, scrollP));
        const yPx = (1 - opacity) * 8;
        return (
          <span
            key={idx}
            className="inline-block"
            style={{
              opacity,
              transform: `translate3d(0, ${yPx.toFixed(2)}px, 0)`,
              willChange: "transform, opacity",
            }}
          >
            {ch === " " ? "\u00A0" : ch}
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
  const [navVisible, setNavVisible] = useState(true);
  const lastReportedRef = useRef(-1);
  const lastScrollYRef = useRef(0);
  const navHoverRef = useRef(false);

  useEffect(() => {
    lastScrollYRef.current = window.scrollY;

    const handleScroll = () => {
      const y = window.scrollY;
      const delta = y - lastScrollYRef.current;
      lastScrollYRef.current = y;

      if (y < 24 || navHoverRef.current) {
        setNavVisible(true);
      } else if (delta > 4) {
        setNavVisible(false);
      } else if (delta < -4) {
        setNavVisible(true);
      }
    };

    const handleMouseMove = (e: MouseEvent) => {
      if (e.clientY <= 84) {
        setNavVisible(true);
      }
    };

    window.addEventListener("scroll", handleScroll, { passive: true });
    window.addEventListener("mousemove", handleMouseMove, { passive: true });
    return () => {
      window.removeEventListener("scroll", handleScroll);
      window.removeEventListener("mousemove", handleMouseMove);
    };
  }, []);

  const handleScrollProgress = useCallback((p: number) => {
    const quantized = Math.round(p * 1000) / 1000;
    if (quantized !== lastReportedRef.current) {
      lastReportedRef.current = quantized;
      setScrollP(p);
    }
  }, []);

  const stage = (scrollP - CATEGORY_START) / CATEGORY_STEP;
  const cursor = Math.min(6, Math.max(0, stage));
  const opening = 1 - smootherstep(0.015, 0.135, scrollP);
  const presetsVisible = smootherstep(1.42, 1.52, scrollP) * (1 - smootherstep(2.96, 3.14, scrollP));
  const sloganP = clamp01((scrollP - 3.04) / 0.42);
  const sloganOpacity =
    smootherstep(3.04, 3.12, scrollP) * (1 - smootherstep(3.38, 3.46, scrollP));
  const sloganX = 72 - sloganP * 180;
  const editor = smootherstep(3.38, TRACK_END, scrollP);
  const exit = smootherstep(1.015, 1.16, scrollP);
  const curtainP = smootherstep(0.62, 0.74, scrollP);
  const copy1Style = editorialRevealStyle(scrollP, 0.77, 0.065);
  const copy2Style = editorialRevealStyle(scrollP, 0.80, 0.065);
  const ctaStyle = editorialRevealStyle(scrollP, 0.835, 0.06);
  copy1Style.opacity *= 1 - smootherstep(0.965, 1.02, scrollP);
  copy2Style.opacity *= 1 - smootherstep(0.946, 1.0, scrollP);
  ctaStyle.opacity *= 1 - smootherstep(0.92, 0.976, scrollP);
  const ctaReady = scrollP > 0.86 && scrollP < 0.95;

  return (
    <main className="relative w-full bg-[#f5f5f7] text-[#1d1d1f]">
      <section data-hero-track className="relative" style={{ height: `${100 + TRACK_END * 600}dvh` }}>
        {categories.map((label, i) => (
          <div
            key={label}
            id={i ? label.toLowerCase() : "work"}
            className="absolute"
            style={{ top: `${600 * (CATEGORY_START + i * CATEGORY_STEP)}dvh` }}
          />
        ))}
        <div className="sticky top-0 h-dvh w-full overflow-hidden">
          {/* Premotio-style split Editor Showcase (z-10 behind transparent WebGL cards so cards land inside the editor stage) */}
          <section
            className="editor-showcase"
            aria-label="Motion editor preview"
            aria-hidden={editor < 0.02}
            style={{
              opacity: smootherstep(0.02, 0.25, editor),
              visibility: editor < 0.01 ? "hidden" : "visible",
              pointerEvents: editor > 0.75 ? "auto" : "none",
            }}
          >
            <div
              className="editor-frame"
              style={{
                transform: `translate3d(${(1 - editor) * -32}%, ${(1 - editor) * 18}%, 0) scale(${0.92 + 0.08 * editor})`,
              }}
            >
              <div className="editor-app">
                <div className="editor-app__top">
                  <span className="tracking-[0.14em] uppercase">
                    Newww<span className="text-[#d81f26]">.</span>
                  </span>
                  <span className="rounded-full bg-[#f4f4f5] px-2.5 py-0.5 text-[10px] text-[#52525b]">
                    Card Stack · 16:9
                  </span>
                  <span className="rounded-full bg-[#18181b] px-2.5 py-0.5 text-[10px] text-white">
                    Export
                  </span>
                </div>
                <div className="editor-app__body">
                  <div className="editor-app__rail" aria-hidden="true">
                    <span className="editor-app__thumb" style={{ background: "#18181b" }} />
                    <span className="editor-app__thumb" style={{ background: "#c81d25" }} />
                    <span className="editor-app__thumb" style={{ background: "#e5e5e5" }} />
                    <span className="editor-app__thumb" style={{ background: "#3b82f6" }} />
                  </div>
                  <div className="editor-app__canvas" aria-hidden="true" />
                  <div className="editor-app__inspector" aria-hidden="true">
                    <span className="font-semibold text-[#18181b]">Motion</span>
                    <div>
                      <span>Spread</span>
                      <i className="editor-app__slider" />
                    </div>
                    <div>
                      <span>Rotation</span>
                      <i
                        className="editor-app__slider"
                        style={{
                          background: "linear-gradient(90deg, #18181b 72%, #e4e4e7 72%)",
                        }}
                      />
                    </div>
                    <div>
                      <span>Depth</span>
                      <i
                        className="editor-app__slider"
                        style={{
                          background: "linear-gradient(90deg, #18181b 44%, #e4e4e7 44%)",
                        }}
                      />
                    </div>
                  </div>
                </div>
                <div className="editor-app__timeline" aria-hidden="true">
                  <span className="font-mono text-[#18181b]">▶</span>
                  <span className="font-mono">00:03</span>
                  <div className="editor-app__scrubber" />
                  <span className="font-mono">00:08</span>
                </div>
              </div>
            </div>

            <div className="editor-steps">
              {EDITOR_STEPS.map((step, idx) => {
                const stepP = smootherstep(0.32 + idx * 0.16, 0.62 + idx * 0.16, editor);
                return (
                  <div
                    key={step.num}
                    className="editor-step"
                    style={{
                      opacity: stepP,
                      transform: `translate3d(0, ${(1 - stepP) * 28}px, 0)`,
                    }}
                  >
                    <span className="editor-step__badge">{step.num}</span>
                    <h3>{step.title}</h3>
                    <p>{step.copy}</p>
                  </div>
                );
              })}
            </div>
          </section>

          <div
            className="motion-stage absolute inset-0"
            style={{
              "--sheet": curtainP * (1 - exit),
              "--preview-inset": `${48 + 3 * smootherstep(0.18, 0.82, stage)}%`,
              "--crop": smootherstep(1.385, 1.50, scrollP) * (1 - smootherstep(2.98, 3.18, scrollP)),
            } as React.CSSProperties}
          >
            <CanvasHero onScrollProgress={handleScrollProgress} />
          </div>

          <div className="opening" style={{ opacity: opening, transform: `translateY(${(opening - 1) * 10}%)` }}>
            <h1>
              <span>
                Designed<br />already
              </span>
              <span>
                Now make<br />it (
                <span className="move-marquee" aria-label="move">
                  <span className="move-marquee__track" aria-hidden="true">
                    <span>move</span>
                    <span>move</span>
                  </span>
                </span>
                )
              </span>
            </h1>
            <div className="opening-copy">
              <p>Motion presets for designers. Bring posters, layouts and still images to life.</p>
              <p>Drop in your work. Choose a movement. Fine-tune the details.</p>
              <p>Scroll to explore ↓</p>
            </div>
          </div>

          <div
            className="final-line"
            style={{
              opacity: sloganOpacity,
              transform: `translate3d(${sloganX.toFixed(2)}%, 0, 0)`,
            }}
          >
            Take the shortcut. Kill the (template) look.
          </div>

          {/* Crisp solid right-half editorial panel sliding cleanly from right to left */}
          <aside
            aria-hidden={curtainP < 0.02 || exit === 1}
            inert={!ctaReady}
            className="editorial-panel pointer-events-none absolute inset-y-0 right-0 z-20 flex w-full flex-col justify-center bg-[#f5f5f7] px-8 pt-24 pb-12 sm:px-14 md:w-[50.5%] lg:px-20 xl:px-24"
            style={{
              "--slide": `${(1 - curtainP + exit) * 100}%`,
              pointerEvents: ctaReady ? "auto" : "none",
              willChange: "transform",
            } as React.CSSProperties}
          >
            <div className="w-full max-w-[520px]">
              <h2 className="text-[clamp(3rem,6.1vw,5.4rem)] font-medium leading-[0.95] tracking-[-0.042em] text-[#141416]">
                <EditorialHeadlineLine
                  text="Start with"
                  scrollP={scrollP}
                  start={0.67}
                />
                <span className="max-md:hidden">
                  <EditorialHeadlineLine
                    text="the good"
                    scrollP={scrollP}
                    start={0.705}
                  />
                  <EditorialHeadlineLine
                    text="part"
                    scrollP={scrollP}
                    start={0.74}
                  />
                </span>
                <span className="md:hidden">
                  <EditorialHeadlineLine text="the good part" scrollP={scrollP} start={0.705} />
                </span>
              </h2>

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
                      &rarr;
                    </span>
                  </a>
                </div>
              </div>
            </div>
          </aside>

          <section
            className="presets"
            aria-label="Preset categories"
            inert={presetsVisible < 0.5}
            style={{
              opacity: presetsVisible,
              visibility: presetsVisible === 0 ? "hidden" : "visible",
            }}
          >
            <nav aria-label="Motion previews">
              <span
                aria-hidden="true"
                className="preset-arrow"
                style={{
                  top: `${(cursor / categories.length) * 100}%`,
                  opacity: smootherstep(1.44, 1.52, scrollP),
                }}
              >
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="square" strokeLinejoin="miter">
                  <path d="M3 12h16" />
                  <path d="M13 6l6 6-6 6" />
                </svg>
              </span>
              {categories.map((label, i) => {
                const distance = Math.abs(i - cursor);
                const itemReveal = smootherstep(1.42 + i * 0.013, 1.50 + i * 0.013, scrollP);
                const activeOpacity = Math.max(0.22, 1 - 0.37 * Math.sqrt(distance));
                return (
                  <a
                    key={label}
                    href={i ? "#" + label.toLowerCase() : "#work"}
                    aria-current={Math.round(cursor) === i ? "step" : undefined}
                    style={{
                      opacity: activeOpacity * itemReveal,
                      transform: `translate3d(${(0.95 * (1 - smootherstep(0, 1, distance))).toFixed(3)}em, ${((1 - itemReveal) * 24).toFixed(1)}%, 0)`,
                    }}
                  >
                    {label}
                  </a>
                );
              })}
            </nav>
          </section>
        </div>
      </section>

      {/* Minimal floating frosted pill header: hides on scroll down, reveals on scroll up or top hover */}
      <header
        className={`pointer-events-none fixed inset-x-4 top-5 z-30 mx-auto max-w-6xl transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] sm:inset-x-8 ${
          navVisible ? "translate-y-0 opacity-100" : "-translate-y-[140%] opacity-0"
        }`}
      >
        <div
          onMouseEnter={() => {
            navHoverRef.current = true;
            setNavVisible(true);
          }}
          onMouseLeave={() => {
            navHoverRef.current = false;
          }}
          className={`flex h-[50px] items-center justify-between rounded-full border border-[#1d1d1f]/10 bg-white/50 px-5 backdrop-blur-[9px] ${
            navVisible ? "pointer-events-auto" : "pointer-events-none"
          }`}
        >
          <a
            href="#"
            className="text-sm font-bold tracking-[0.18em] uppercase"
          >
            Newww<span className="text-[#d81f26]">.</span>
          </a>
          <nav className="hidden items-center gap-7 text-[13px] font-medium tracking-wide sm:flex">
            {NAV_LINKS.map((label) => (
              <RollNavLink key={label} label={label} href={label === "Work" ? "#work" : "#"} />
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
