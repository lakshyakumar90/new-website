"use client";

import type React from "react";
import { useCallback, useRef, useState } from "react";
import CanvasHero, {
  SERVICE_MARKS,
  serviceStage,
  TRACK_END,
} from "@/components/CanvasHero";
import { clamp, smootherstep } from "@/components/canvas-hero/math";
import EditorShowcase from "@/components/sections/EditorShowcase";
import EditorialPanel from "@/components/sections/EditorialPanel";
import Navbar from "@/components/sections/Navbar";
import PresetSidebar from "@/components/sections/PresetSidebar";

const SERVICES = [
  {
    label: "SEO",
    id: "work",
    summary: "Technical audits, schema & #1 organic search rankings",
  },
  {
    label: "Local SEO",
    id: "local-seo",
    summary: "Google Business Profile & Top-3 Map Pack dominance",
  },
  {
    label: "AI Agents",
    id: "ai-agents",
    summary: "24/7 autonomous voice, chat & CRM lead qualification",
  },
  {
    label: "Web Dev",
    id: "web-dev",
    summary: "Sub-second Next.js websites engineered to convert",
  },
  {
    label: "E-Commerce",
    id: "ecommerce",
    summary: "Shopify, headless storefronts & conversion optimization",
  },
  {
    label: "Social Media",
    id: "social-media",
    summary: "SMO, brand storytelling & organic audience growth",
  },
  {
    label: "PPC & Ads",
    id: "ppc-ads",
    summary: "High-intent Google & Meta campaigns built for ROAS",
  },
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

  const stage = serviceStage(scrollP);
  const index = Math.floor(stage);
  const cursor = clamp(
    index + smootherstep(index === 0 ? 0.48 : 0.62, 0.92, stage - index),
    0,
    SERVICES.length - 1,
  );
  const opening = 1 - smootherstep(0.015, 0.135, scrollP);
  const presetsVisible =
    smootherstep(1.42, 1.52, scrollP) * (1 - smootherstep(2.81, 2.99, scrollP));
  const sloganP = clamp((scrollP - 2.89) / 0.42, 0, 1);
  const sloganOpacity =
    smootherstep(2.89, 2.97, scrollP) * (1 - smootherstep(3.23, 3.31, scrollP));
  const sloganX = 72 - sloganP * 180;
  const editor = smootherstep(3.23, TRACK_END, scrollP);
  const exit = smootherstep(1.015, 1.16, scrollP);
  const curtainP = smootherstep(0.62, 0.74, scrollP);

  return (
    <main className="relative w-full bg-[#f5f5f7] text-[#1d1d1f]">
      <section
        data-hero-track
        className="relative"
        style={{ height: `${100 + TRACK_END * 600}dvh` }}
      >
        {SERVICES.map((service, i) => (
          <div
            key={service.id}
            id={service.id}
            className="absolute"
            style={{ top: `${600 * SERVICE_MARKS[i]}dvh` }}
          />
        ))}
        <div className="sticky top-0 h-dvh w-full overflow-hidden">
          <EditorShowcase editor={editor} />

          <div
            className="motion-stage absolute inset-0"
            style={
              {
                "--sheet": curtainP * (1 - exit),
                "--preview-inset": `${52 + 5.5 * smootherstep(0.18, 0.82, stage)}%`,
                "--crop":
                  smootherstep(1.385, 1.5, scrollP) *
                  (1 - smootherstep(2.83, 3.03, scrollP)),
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
                Built to
                <br />
                rank
              </span>
              <span>
                Ready to
                <br />
                (
                <span className="move-marquee" aria-label="scale">
                  <span className="move-marquee__track" aria-hidden="true">
                    <span>scale</span>
                    <span>scale</span>
                  </span>
                </span>
                )
              </span>
            </h1>
            <div className="opening-copy">
              <p>
                Digital growth for ambitious brands. SEO, Local SEO, AI agents
                &amp; custom web systems.
              </p>
              <p>
                We engineer traffic, social reach, and high-converting websites
                for the USA &amp; Canada.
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
            Outrank competitors. Automate the (busywork) away.
          </div>

          <EditorialPanel scrollP={scrollP} curtainP={curtainP} exit={exit} />

          <PresetSidebar
            categories={SERVICES}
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
