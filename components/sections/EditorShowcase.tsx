"use client";

import { smootherstep } from "@/components/canvas-hero/math";

const PROCESS_STEPS = [
  {
    num: "01",
    title: "Audit & architect",
    copy: "We map search demand, conversion leaks, and repeatable workflows before writing a single line of code.",
  },
  {
    num: "02",
    title: "Build & automate",
    copy: "Custom Next.js sites, technical & Local SEO systems, and AI agents deployed straight into your stack.",
  },
  {
    num: "03",
    title: "Rank & compound",
    copy: "Continuous optimization across Google, Maps, and paid ads so qualified leads compound month after month.",
  },
] as const;

export default function EditorShowcase({ editor }: { editor: number }) {
  return (
    <section
      className="editor-showcase"
      aria-label="Ophanim growth system preview"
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
              Ophanim<span className="text-[#d81f26]">.</span>
            </span>
            <span className="rounded-full bg-[#f4f4f5] px-2.5 py-0.5 text-[10px] text-[#52525b]">
              Growth Stack · Live
            </span>
            <a
              href="https://www.ophanimtechnologies.com/contact"
              target="_blank"
              rel="noopener noreferrer"
              className="rounded-full bg-[#18181b] px-2.5 py-0.5 text-[10px] text-white transition-colors hover:bg-[#6f1d1b]"
            >
              Book a Call
            </a>
          </div>
          <div className="editor-app__body">
            <div className="editor-app__rail" aria-hidden="true">
              <span
                className="editor-app__thumb"
                style={{ background: "#18181b" }}
              />
              <span
                className="editor-app__thumb"
                style={{ background: "#6f1d1b" }}
              />
              <span
                className="editor-app__thumb"
                style={{ background: "#1d4ed8" }}
              />
              <span
                className="editor-app__thumb"
                style={{ background: "#0d5c46" }}
              />
            </div>
            <div className="editor-app__canvas" aria-hidden="true" />
            <div className="editor-app__inspector" aria-hidden="true">
              <span className="font-semibold text-[#18181b]">Performance</span>
              <div>
                <span>SEO Rank</span>
                <i
                  className="editor-app__slider"
                  style={{
                    background:
                      "linear-gradient(90deg, #18181b 84%, #e4e4e7 84%)",
                  }}
                />
              </div>
              <div>
                <span>Lead Flow</span>
                <i
                  className="editor-app__slider"
                  style={{
                    background:
                      "linear-gradient(90deg, #6f1d1b 76%, #e4e4e7 76%)",
                  }}
                />
              </div>
              <div>
                <span>Automation</span>
                <i
                  className="editor-app__slider"
                  style={{
                    background:
                      "linear-gradient(90deg, #1d4ed8 91%, #e4e4e7 91%)",
                  }}
                />
              </div>
            </div>
          </div>
          <div className="editor-app__timeline" aria-hidden="true">
            <span className="font-mono text-[#16a34a]">●</span>
            <span className="font-mono">USA / CA</span>
            <div className="editor-app__scrubber" />
            <span className="font-mono">+240%</span>
          </div>
        </div>
      </div>

      <div className="editor-steps">
        {PROCESS_STEPS.map((step, idx) => {
          const stepP = smootherstep(
            0.32 + idx * 0.16,
            0.62 + idx * 0.16,
            editor,
          );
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
  );
}
