"use client";

import { smootherstep } from "@/components/canvas-hero/math";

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

export default function EditorShowcase({ editor }: { editor: number }) {
  return (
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
              <span
                className="editor-app__thumb"
                style={{ background: "#18181b" }}
              />
              <span
                className="editor-app__thumb"
                style={{ background: "#c81d25" }}
              />
              <span
                className="editor-app__thumb"
                style={{ background: "#e5e5e5" }}
              />
              <span
                className="editor-app__thumb"
                style={{ background: "#3b82f6" }}
              />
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
                    background:
                      "linear-gradient(90deg, #18181b 72%, #e4e4e7 72%)",
                  }}
                />
              </div>
              <div>
                <span>Depth</span>
                <i
                  className="editor-app__slider"
                  style={{
                    background:
                      "linear-gradient(90deg, #18181b 44%, #e4e4e7 44%)",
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
