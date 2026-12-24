"use client";

import { useLayoutEffect, useRef, type CSSProperties } from "react";
import { clamp, smootherstep } from "@/components/canvas-hero/math";

export type ServiceNavItem = {
  readonly label: string;
  readonly id: string;
  readonly summary: string;
};

export default function PresetSidebar({
  categories,
  scrollP,
  cursor,
  presetsVisible,
}: {
  categories: readonly ServiceNavItem[];
  scrollP: number;
  cursor: number;
  presetsVisible: number;
}) {
  const activeIdx = clamp(Math.round(cursor), 0, categories.length - 1);
  const nav = useRef<HTMLElement>(null);

  // Reserve space for the arrow even before the label becomes active.
  useLayoutEffect(() => {
    const list = nav.current;
    if (!list) return;
    const fit = () => {
      const width = list.clientWidth - parseFloat(getComputedStyle(list).fontSize);
      list.querySelectorAll<HTMLElement>(".preset-label").forEach(label => {
        label.style.setProperty("--fit", String(Math.min(1, width / Math.max(1, label.offsetWidth))));
      });
    };
    const observer = new ResizeObserver(fit);
    observer.observe(list);
    list.querySelectorAll(".preset-label").forEach(label => observer.observe(label));
    fit();
    return () => observer.disconnect();
  }, []);

  const select = (id: string) => {
    const target = document.getElementById(id);
    if (!target) return;
    if (location.hash) history.replaceState(history.state, "", location.pathname + location.search);
    window.scrollTo({ top: target.getBoundingClientRect().top + window.scrollY, behavior: "instant" });
  };
  const arrow = smootherstep(1.406, 1.465, scrollP) * (1 - smootherstep(3.248, 3.315, scrollP));
  return (
    <section
      className="presets"
      aria-label="Ophanim Technologies services"
      inert={presetsVisible < 0.5}
      style={{
        "--cursor": cursor,
        visibility: presetsVisible === 0 ? "hidden" : "visible",
      } as CSSProperties}
    >
      <nav ref={nav} aria-label="Core services">
        <span aria-hidden="true" className="preset-arrow">
          <span style={{ opacity: arrow, transform: `translateY(${110 * (1 - arrow)}%)` }}>→</span>
        </span>
        {categories.map(({ label, id, summary }, i) => {
          const d = Math.abs(i - cursor);
          const reveal = smootherstep(1.395 + i * .009, 1.46 + i * .009, scrollP)
            * (1 - smootherstep(3.214 + i * .006, 3.285 + i * .006, scrollP));
          const offset = 1 - smootherstep(0, 1, d);
          return (
            <button
              type="button"
              key={id}
              aria-current={activeIdx === i ? "step" : undefined}
              aria-describedby={id + "-description"}
              onClick={() => select(id)}
              onFocus={event => {
                const rect = event.currentTarget.getBoundingClientRect();
                const top = nav.current?.parentElement?.getBoundingClientRect().top ?? 0;
                if (event.currentTarget.matches(":focus-visible") &&
                    (rect.top < top || rect.bottom > window.innerHeight)) select(id);
              }}
              style={{ opacity: d <= 1 ? 1 - .4 * d : .7 - .1 * d }}
            >
              <span className="preset-mask">
                <span className="preset-label" style={{
                  transform: `translate(${offset}em, ${110 * (1 - reveal)}%) scaleX(var(--fit, 1))`,
                  opacity: reveal,
                }}>{label}</span>
              </span>
              <span id={id + "-description"} aria-hidden="true" className="sr-only">{summary}</span>
            </button>
          );
        })}
      </nav>
    </section>
  );
}
