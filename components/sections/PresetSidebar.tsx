"use client";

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
  const activeSummary = categories[activeIdx]?.summary ?? "";
  const captionReveal = smootherstep(1.48, 1.56, scrollP);

  return (
    <section
      className="presets"
      aria-label="Ophanim Technologies services"
      inert={presetsVisible < 0.5}
      style={{
        opacity: presetsVisible,
        visibility: presetsVisible === 0 ? "hidden" : "visible",
      }}
    >
      <div
        className="flex flex-col items-start"
        style={{ transform: `translateY(${(3 - cursor) * 0.31}em)` }}
      >
        <nav aria-label="Core services">
          <span
            aria-hidden="true"
            className="preset-arrow"
            style={{
              top: `${(cursor / categories.length) * 100}%`,
              opacity: smootherstep(1.44, 1.52, scrollP),
            }}
          >
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.4"
              strokeLinecap="square"
              strokeLinejoin="miter"
            >
              <path d="M3 12h16" />
              <path d="M13 6l6 6-6 6" />
            </svg>
          </span>
          {categories.map((item, i) => {
            const distance = Math.abs(i - cursor);
            const itemReveal = smootherstep(
              1.42 + i * 0.013,
              1.5 + i * 0.013,
              scrollP,
            );
            const activeOpacity = Math.max(
              0.22,
              1 - 0.37 * Math.sqrt(distance),
            );
            return (
              <a
                key={item.id}
                href={`#${item.id}`}
                aria-current={activeIdx === i ? "step" : undefined}
                style={{
                  opacity: activeOpacity * itemReveal,
                  transform: `translate3d(${(0.95 * (1 - smootherstep(0, 1, distance))).toFixed(3)}em, ${((1 - itemReveal) * 24).toFixed(1)}%, 0)`,
                }}
              >
                {item.label}
              </a>
            );
          })}
        </nav>

        <p
          className="mt-5 max-w-[34ch] text-[clamp(12px,1.05vw,15px)] font-medium leading-[1.4] tracking-[-0.01em] text-[#52525b] transition-opacity duration-200"
          style={{ opacity: captionReveal }}
        >
          {activeSummary}
        </p>
      </div>
    </section>
  );
}
