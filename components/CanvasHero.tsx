"use client";

import { useEffect, useRef } from "react";
import { ScrollChoreography } from "./canvas-hero/choreography";
import { MAX_DT, TRACK_END } from "./canvas-hero/constants";
import { clamp, smootherstep } from "./canvas-hero/math";
import { PortalSimulation } from "./canvas-hero/portal-engine";
import { buildPosterAtlas } from "./canvas-hero/posters";
import { createHeroRenderer } from "./canvas-hero/renderer";
import { frameScale } from "./canvas-hero/simulation";
import type { CanvasHeroProps, DrawCard, FrameSize, PointerState } from "./canvas-hero/types";

export { SERVICE_MARKS, serviceStage, TRACK_END } from "./canvas-hero/constants";
export type { CanvasHeroProps } from "./canvas-hero/types";

const FREEZE_THRESHOLD = 0.045;

export default function CanvasHero({ onScrollProgress }: CanvasHeroProps = {}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const progressCbRef = useRef(onScrollProgress);

  useEffect(() => {
    progressCbRef.current = onScrollProgress;
  }, [onScrollProgress]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const atlasCanvas = buildPosterAtlas();
    const renderer = createHeroRenderer(canvas, atlasCanvas);
    if (!renderer) return;

    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    let reduced = motion.matches;
    let vw = Math.max(1, canvas.clientWidth);
    let vh = Math.max(1, canvas.clientHeight);
    let dpr = Math.min(window.devicePixelRatio || 1, 2);
    let frame: FrameSize = { width: vw, height: vh };
    let hidden = document.hidden;
    let raf = 0;

    const portal = new PortalSimulation(frame);
    const choreography = new ScrollChoreography();

    const track =
      canvas.closest<HTMLElement>("[data-hero-track]") ??
      document.documentElement;
    const getScrollProgress = () => {
      const distance = Math.max(1, track.offsetHeight - canvas.clientHeight);
      return (
        clamp(-track.getBoundingClientRect().top / distance, 0, 1) * TRACK_END
      );
    };

    const navigation = performance.getEntriesByType("navigation")[0] as PerformanceNavigationTiming | undefined;
    if (navigation?.type === "reload" && !location.hash && getScrollProgress() >= 1.35 && getScrollProgress() <= 3.49) {
      window.scrollTo({ top: 0, behavior: "instant" });
    }
    let targetScrollP = getScrollProgress();
    let smoothScrollP = targetScrollP;
    let portalTimeScale = smoothScrollP < FREEZE_THRESHOLD ? 1 : 0;

    const pointer: PointerState = { x: 0, y: 0, vx: 0, vy: 0, active: false };
    let prevPtr: { x: number; y: number } | null = null;
    const rawPtr = { x: 0, y: 0, active: false };

    const renderFrame = (dt: number) => {
      pointer.active = rawPtr.active;
      const vxRaw = prevPtr && dt > 0 ? (rawPtr.x - prevPtr.x) / dt : 0;
      const vyRaw = prevPtr && dt > 0 ? (rawPtr.y - prevPtr.y) / dt : 0;
      const follow = 1 - Math.exp(-dt / 0.075);
      const limit = Math.min(1, 1600 / Math.max(1, Math.hypot(vxRaw, vyRaw)));
      pointer.vx += (vxRaw * limit - pointer.vx) * follow;
      pointer.vy += (vyRaw * limit - pointer.vy) * follow;
      pointer.x = rawPtr.x;
      pointer.y = rawPtr.y;
      prevPtr = pointer.active ? { x: rawPtr.x, y: rawPtr.y } : null;

      if (dt > 0) {
        const services = smoothScrollP >= 1.35 && smoothScrollP <= 3.49;
        const sAlpha = 1 - Math.exp(-dt * (services ? 13 : 7.8));
        const rawStep = (targetScrollP - smoothScrollP) * sAlpha;
        // Bound travel even when multiple wheel events arrive in one frame.
        const gap = Math.abs(targetScrollP - smoothScrollP);
        const maxStep = services
          ? Math.min(dt, 1 / 30) * (0.32 + 0.54 * smootherstep(0.16, 0.85, gap))
          : Math.min(0.06, dt * Math.max(0.56, gap * 5.6));
        smoothScrollP += clamp(rawStep, -maxStep, maxStep);
        if (Math.abs(targetScrollP - smoothScrollP) < 1e-4) {
          smoothScrollP = targetScrollP;
        }
      } else {
        smoothScrollP = targetScrollP;
      }
      progressCbRef.current?.(smoothScrollP);

      const cardSize = 325 * frameScale(frame);
      const inPortalZone = smoothScrollP < FREEZE_THRESHOLD;
      let drawCards: DrawCard[];

      if (inPortalZone) {
        if (choreography.frozenCards) {
          portal.syncFromFrozen(choreography.frozenCards);
          choreography.reset();
        }
        const targetScale =
          1 - smootherstep(0.004, FREEZE_THRESHOLD, smoothScrollP);
        const scaleAlpha = dt > 0 ? 1 - Math.exp(-dt * 5.5) : 1;
        portalTimeScale += (targetScale - portalTimeScale) * scaleAlpha;

        const simDt = reduced ? 0 : dt * 0.86 * portalTimeScale;
        if (!reduced) {
          if (simDt > 1e-6) {
            portal.step(simDt, pointer);
          } else if (dt > 0) {
            portal.stepInteractionSubsteps(dt, pointer);
          }
        }
        drawCards = portal.buildDrawCards(cardSize, simDt);
      } else {
        portalTimeScale = 0;
        if (!choreography.frozenCards) {
          choreography.capturePortalSnapshot(portal, frame);
        }
        if (!reduced && dt > 0) {
          choreography.stepInteraction(pointer, dt, frame);
        }
        drawCards = choreography.buildDrawCards(
          smoothScrollP,
          cardSize,
          reduced ? 0 : dt,
          frame,
        );
      }

      renderer.render({
        dt,
        vw,
        vh,
        dpr,
        smoothScrollP,
        pointer,
        drawCards,
      });
    };

    const onScroll = () => {
      targetScrollP = getScrollProgress();
      if (reduced) renderFrame(0);
    };

    const onPointerMove = (e: PointerEvent) => {
      const rect = canvas.getBoundingClientRect();
      rawPtr.x = e.clientX - rect.left;
      rawPtr.y = e.clientY - rect.top;
      rawPtr.active = e.pointerType !== "touch";
    };

    const onPointerLeave = () => {
      rawPtr.active = false;
      prevPtr = null;
      pointer.vx = pointer.vy = 0;
    };

    const onPointerDown = (e: PointerEvent) => {
      const rect = canvas.getBoundingClientRect();
      const px = e.clientX - rect.left;
      const py = e.clientY - rect.top;
      if (choreography.frozenCards) {
        choreography.applyPointerImpulse(px, py);
      } else {
        portal.applyPointerImpulse(px, py);
      }
    };

    const resize = () => {
      if (vw !== canvas.clientWidth || vh !== canvas.clientHeight) {
        choreography.reset();
      }
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      vw = Math.max(1, canvas.clientWidth);
      vh = Math.max(1, canvas.clientHeight);
      canvas.width = Math.max(1, Math.round(vw * dpr));
      canvas.height = Math.max(1, Math.round(vh * dpr));
      frame = { width: vw, height: vh };
      targetScrollP = getScrollProgress();
      portal.resize(frame);
      if (reduced) renderFrame(0);
    };
    resize();

    const ro = new ResizeObserver(resize);
    ro.observe(canvas);

    let lastTime = performance.now();
    const loop = (now: number) => {
      if (!hidden) {
        const dt = clamp((now - lastTime) / 1000, 0, MAX_DT);
        lastTime = now;
        renderFrame(dt);
        raf = requestAnimationFrame(loop);
      }
    };

    const onVisibilityChange = () => {
      hidden = document.hidden;
      if (!hidden && !reduced) {
        lastTime = performance.now();
        cancelAnimationFrame(raf);
        raf = requestAnimationFrame(loop);
      }
    };

    const onMotionChange = () => {
      reduced = motion.matches;
      cancelAnimationFrame(raf);
      renderFrame(0);
      onVisibilityChange();
    };
    motion.addEventListener("change", onMotionChange);
    window.addEventListener("pointermove", onPointerMove, { passive: true });
    window.addEventListener("blur", onPointerLeave);
    document.documentElement.addEventListener("pointerleave", onPointerLeave, { passive: true });
    window.addEventListener("pointerdown", onPointerDown, { passive: true });
    window.addEventListener("scroll", onScroll, { passive: true });
    document.addEventListener("visibilitychange", onVisibilityChange);

    if (reduced) {
      renderFrame(0);
    } else {
      raf = requestAnimationFrame(loop);
    }

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      motion.removeEventListener("change", onMotionChange);
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("blur", onPointerLeave);
      document.documentElement.removeEventListener("pointerleave", onPointerLeave);
      window.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("scroll", onScroll);
      document.removeEventListener("visibilitychange", onVisibilityChange);
      renderer.cleanup();
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      aria-label="Poster cards emerging from a 3D portal at the centre of the screen"
      role="img"
      className="absolute inset-0 h-full w-full"
    >
      Poster cards emerging outward from the centre.
    </canvas>
  );
}
