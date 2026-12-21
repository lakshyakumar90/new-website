"use client";

import { smootherstep } from "@/components/canvas-hero/math";

export type ServiceNavItem = {
  readonly label: string;
  readonly id: string;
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
          const activeOpacity = Math.max(0.22, 1 - 0.37 * Math.sqrt(distance));
          return (
            <a
              key={item.id}
              href={`#${item.id}`}
              aria-current={Math.round(cursor) === i ? "step" : undefined}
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
    </section>
  );
}
