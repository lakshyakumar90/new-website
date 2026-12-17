"use client";

import type React from "react";
import { useCallback, useRef, useState } from "react";
import CanvasHero, {
  CATEGORY_START,
  CATEGORY_STEP,
  TRACK_END,
} from "@/components/CanvasHero";
import { clamp, smootherstep } from "@/components/canvas-hero/math";
import EditorShowcase from "@/components/sections/EditorShowcase";
import EditorialPanel from "@/components/sections/EditorialPanel";
import Navbar from "@/components/sections/Navbar";
import PresetSidebar from "@/components/sections/PresetSidebar";

const CATEGORIES = [
  "Carousels",
  "Rings",
  "Grids",
  "Rolls",
  "Fields",
  "Reveals",
  "Trails",
] as const;

export default function Home() {
  const [scrollP, setScrollP] = useState(0);
  const lastReportedRef = useRef(-1);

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
  const presetsVisible =
    smootherstep(1.42, 1.52, scrollP) * (1 - smootherstep(2.96, 3.14, scrollP));
  const sloganP = clamp((scrollP - 3.04) / 0.42, 0, 1);
  const sloganOpacity =
    smootherstep(3.04, 3.12, scrollP) * (1 - smootherstep(3.38, 3.46, scrollP));
  const sloganX = 72 - sloganP * 180;
  const editor = smootherstep(3.38, TRACK_END, scrollP);
  const exit = smootherstep(1.015, 1.16, scrollP);
  const curtainP = smootherstep(0.62, 0.74, scrollP);

  return (
    <main className="relative w-full bg-[#f5f5f7] text-[#1d1d1f]">
      <section
        data-hero-track
        className="relative"
        style={{ height: `${100 + TRACK_END * 600}dvh` }}
      >
        {CATEGORIES.map((label, i) => (
          <div
            key={label}
            id={i ? label.toLowerCase() : "work"}
            className="absolute"
            style={{ top: `${600 * (CATEGORY_START + i * CATEGORY_STEP)}dvh` }}
          />
        ))}
        <div className="sticky top-0 h-dvh w-full overflow-hidden">
          <EditorShowcase editor={editor} />

          <div
            className="motion-stage absolute inset-0"
            style={
              {
                "--sheet": curtainP * (1 - exit),
                "--preview-inset": `${48 + 3 * smootherstep(0.18, 0.82, stage)}%`,
                "--crop":
                  smootherstep(1.385, 1.5, scrollP) *
                  (1 - smootherstep(2.98, 3.18, scrollP)),
              } as React.CSSProperties
            }
          >
            <CanvasHero onScrollProgress={handleScrollProgress} />
          </div>

          <div
            className="opening"
            style={{
              opacity: opening,
              transform: `translateY(${(opening - 1) * 10}%)`,
            }}
          >
            <h1>
              <span>
                Designed
                <br />
                already
              </span>
              <span>
                Now make
                <br />
                it (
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
              <p>
                Motion presets for designers. Bring posters, layouts and still
                images to life.
              </p>
              <p>
                Drop in your work. Choose a movement. Fine-tune the details.
              </p>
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

          <EditorialPanel scrollP={scrollP} curtainP={curtainP} exit={exit} />

          <PresetSidebar
            categories={CATEGORIES}
            scrollP={scrollP}
            cursor={cursor}
            presetsVisible={presetsVisible}
          />
        </div>
      </section>

      <Navbar />
    </main>
  );
}
