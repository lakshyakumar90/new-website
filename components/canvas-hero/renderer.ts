import { gridLens } from "./choreography";
import {
  ATLAS_H,
  serviceField,
  ATLAS_W,
  CARD_ASPECT,
  CELL_H,
  CELL_W,
  FOCAL_V,
  PAPER_RGB,
  PEEL_START,
  POSTER_H,
  POSTER_PAD,
  POSTER_W,
  RING_SCALE,
  WAKE_LIVE_TIME,
  WAKE_MAX_DIM,
  WAKE_MAX_SPEED,
  WAKE_MIN_SPEED,
} from "./constants";
import { lerp, rotateByQuat, smootherstep } from "./math";
import {
  FULLSCREEN_VERT,
  WAKE_FRAG_SHADER,
  buildCardFragShader,
  buildCardVertShader,
  buildOpticalFragShader,
  buildSubdividedPlane,
  createProgram,
} from "./shaders";
import { ringMetrics } from "./simulation";
import type { DrawCard, FrameSize, PointerState, Vec2 } from "./types";

export type RenderParams = {
  dt: number;
  vw: number;
  vh: number;
  dpr: number;
  smoothScrollP: number;
  pointer: PointerState;
  drawCards: DrawCard[];
};

export type HeroRenderer = {
  render: (params: RenderParams) => void;
  cleanup: () => void;
};

export function createHeroRenderer(
  canvas: HTMLCanvasElement,
  atlasCanvas: HTMLCanvasElement,
): HeroRenderer | null {
  const gl =
    (canvas.getContext("webgl2", {
      alpha: true,
      premultipliedAlpha: true,
      antialias: false,
      powerPreference: "high-performance",
    }) as WebGLRenderingContext | null) ||
    (canvas.getContext("webgl", {
      alpha: true,
      premultipliedAlpha: true,
      antialias: false,
      powerPreference: "high-performance",
    }) as WebGLRenderingContext | null);

  if (gl) {
    const isWebGL2 =
      typeof WebGL2RenderingContext !== "undefined" &&
      gl instanceof WebGL2RenderingContext;
    const hasDerivatives =
      isWebGL2 || Boolean(gl.getExtension("OES_standard_derivatives"));

    const cardProg = createProgram(
      gl,
      buildCardVertShader(isWebGL2),
      buildCardFragShader(isWebGL2, hasDerivatives),
    );
    const halfOptProg = createProgram(
      gl,
      FULLSCREEN_VERT,
      buildOpticalFragShader(true),
    );
    const fullOptProg = createProgram(
      gl,
      FULLSCREEN_VERT,
      buildOpticalFragShader(false),
    );
    const wakeProg = createProgram(gl, FULLSCREEN_VERT, WAKE_FRAG_SHADER);

    if (cardProg && halfOptProg && fullOptProg) {
      const segments = 48;
      const plane = buildSubdividedPlane(segments);
      // Distant flat sheets only need the four corners of the existing mesh.
      const bottom = segments * (segments + 1);
      const flatIndices = [0, bottom, segments, segments, bottom, bottom + segments];
      const indices = new Uint16Array(plane.indices.length + flatIndices.length);
      indices.set(plane.indices);
      indices.set(flatIndices, plane.indices.length);
      const posBuf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, posBuf);
      gl.bufferData(gl.ARRAY_BUFFER, plane.verts, gl.STATIC_DRAW);

      const uvBuf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, uvBuf);
      gl.bufferData(gl.ARRAY_BUFFER, plane.uvs, gl.STATIC_DRAW);

      const idxBuf = gl.createBuffer();
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, idxBuf);
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, indices, gl.STATIC_DRAW);

      const quadBuf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, quadBuf);
      gl.bufferData(
        gl.ARRAY_BUFFER,
        new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]),
        gl.STATIC_DRAW,
      );

      const atlasTex = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, atlasTex);
      gl.texImage2D(
        gl.TEXTURE_2D,
        0,
        gl.RGBA,
        gl.RGBA,
        gl.UNSIGNED_BYTE,
        atlasCanvas,
      );
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texParameteri(
        gl.TEXTURE_2D,
        gl.TEXTURE_MIN_FILTER,
        gl.LINEAR_MIPMAP_LINEAR,
      );
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      const aniso =
        gl.getExtension("EXT_texture_filter_anisotropic") ||
        gl.getExtension("MOZ_EXT_texture_filter_anisotropic") ||
        gl.getExtension("WEBKIT_EXT_texture_filter_anisotropic");
      if (aniso) {
        const maxAniso = gl.getParameter(
          aniso.MAX_TEXTURE_MAX_ANISOTROPY_EXT,
        ) as number;
        gl.texParameterf(
          gl.TEXTURE_2D,
          aniso.TEXTURE_MAX_ANISOTROPY_EXT,
          Math.min(16, maxAniso || 1),
        );
      }
      gl.generateMipmap(gl.TEXTURE_2D);

      const dummyTex = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, dummyTex);
      gl.texImage2D(
        gl.TEXTURE_2D,
        0,
        gl.RGBA,
        1,
        1,
        0,
        gl.RGBA,
        gl.UNSIGNED_BYTE,
        new Uint8Array([0, 0, 0, 0]),
      );

      let sheetsFbo: WebGLFramebuffer | null = null;
      let sheetsTex: WebGLTexture | null = null;
      let sheetsDepth: WebGLRenderbuffer | null = null;
      let msaaFbo: WebGLFramebuffer | null = null;
      let msaaColorRb: WebGLRenderbuffer | null = null;
      let msaaDepthRb: WebGLRenderbuffer | null = null;
      const msaaSamples = isWebGL2
        ? Math.min(4, (gl.getParameter((gl as WebGL2RenderingContext).MAX_SAMPLES) as number) || 0)
        : 0;
      let sheetsW = 0;
      let sheetsH = 0;

      let halfFbo: WebGLFramebuffer | null = null;
      let halfTex: WebGLTexture | null = null;
      let halfW = 0;
      let halfH = 0;

      const createColorFbo = (w: number, h: number) => {
        const tex = gl.createTexture()!;
        gl.bindTexture(gl.TEXTURE_2D, tex);
        gl.texImage2D(
          gl.TEXTURE_2D,
          0,
          gl.RGBA,
          w,
          h,
          0,
          gl.RGBA,
          gl.UNSIGNED_BYTE,
          null,
        );
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);

        const fbo = gl.createFramebuffer()!;
        gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
        gl.framebufferTexture2D(
          gl.FRAMEBUFFER,
          gl.COLOR_ATTACHMENT0,
          gl.TEXTURE_2D,
          tex,
          0,
        );
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
        return { fbo, tex };
      };

      const ensureMainFbos = (w: number, h: number) => {
        if (!sheetsFbo || sheetsW !== w || sheetsH !== h) {
          if (sheetsTex) gl.deleteTexture(sheetsTex);
          if (sheetsDepth) gl.deleteRenderbuffer(sheetsDepth);
          if (sheetsFbo) gl.deleteFramebuffer(sheetsFbo);
          if (msaaColorRb) gl.deleteRenderbuffer(msaaColorRb);
          if (msaaDepthRb) gl.deleteRenderbuffer(msaaDepthRb);
          if (msaaFbo) gl.deleteFramebuffer(msaaFbo);
          if (msaaColorRb) gl.deleteRenderbuffer(msaaColorRb);
          if (msaaDepthRb) gl.deleteRenderbuffer(msaaDepthRb);
          if (msaaFbo) gl.deleteFramebuffer(msaaFbo);
          msaaColorRb = null;
          msaaDepthRb = null;
          msaaFbo = null;
          sheetsW = w;
          sheetsH = h;
          const res = createColorFbo(w, h);
          sheetsFbo = res.fbo;
          sheetsTex = res.tex;
          if (isWebGL2 && msaaSamples > 1) {
            const gl2 = gl as WebGL2RenderingContext;
            const cRb = gl2.createRenderbuffer()!;
            gl2.bindRenderbuffer(gl2.RENDERBUFFER, cRb);
            gl2.renderbufferStorageMultisample(gl2.RENDERBUFFER, msaaSamples, gl2.RGBA8, w, h);
            const dRb = gl2.createRenderbuffer()!;
            gl2.bindRenderbuffer(gl2.RENDERBUFFER, dRb);
            gl2.renderbufferStorageMultisample(gl2.RENDERBUFFER, msaaSamples, gl2.DEPTH_COMPONENT24, w, h);
            const mFbo = gl2.createFramebuffer()!;
            gl2.bindFramebuffer(gl2.FRAMEBUFFER, mFbo);
            gl2.framebufferRenderbuffer(gl2.FRAMEBUFFER, gl2.COLOR_ATTACHMENT0, gl2.RENDERBUFFER, cRb);
            gl2.framebufferRenderbuffer(gl2.FRAMEBUFFER, gl2.DEPTH_ATTACHMENT, gl2.RENDERBUFFER, dRb);
            gl2.bindRenderbuffer(gl2.RENDERBUFFER, null);
            gl2.bindFramebuffer(gl2.FRAMEBUFFER, null);
            msaaColorRb = cRb;
            msaaDepthRb = dRb;
            msaaFbo = mFbo;
            sheetsDepth = null;
          } else {
            const depthRb = gl.createRenderbuffer()!;
            gl.bindRenderbuffer(gl.RENDERBUFFER, depthRb);
            const depthFormat = isWebGL2
              ? (gl as WebGL2RenderingContext).DEPTH_COMPONENT24
              : gl.DEPTH_COMPONENT16;
            gl.renderbufferStorage(gl.RENDERBUFFER, depthFormat, w, h);
            gl.bindFramebuffer(gl.FRAMEBUFFER, sheetsFbo);
            gl.framebufferRenderbuffer(
              gl.FRAMEBUFFER,
              gl.DEPTH_ATTACHMENT,
              gl.RENDERBUFFER,
              depthRb,
            );
            gl.bindRenderbuffer(gl.RENDERBUFFER, null);
            gl.bindFramebuffer(gl.FRAMEBUFFER, null);
            sheetsDepth = depthRb;
          }
        }
        const hw = Math.max(1, Math.ceil(w / 2));
        const hh = Math.max(1, Math.ceil(h / 2));
        if (!halfFbo || halfW !== hw || halfH !== hh) {
          if (halfTex) gl.deleteTexture(halfTex);
          if (halfFbo) gl.deleteFramebuffer(halfFbo);
          halfW = hw;
          halfH = hh;
          const res = createColorFbo(hw, hh);
          halfFbo = res.fbo;
          halfTex = res.tex;
        }
      };

      let wakeEnabled = false;
      let wakeInternalFormat: number = gl.RGBA;
      let wakeType: number = gl.UNSIGNED_BYTE;
      if (wakeProg) {
        if (isWebGL2 && gl.getExtension("EXT_color_buffer_float")) {
          wakeEnabled = true;
          wakeInternalFormat = (gl as WebGL2RenderingContext).RGBA16F;
          wakeType = (gl as WebGL2RenderingContext).HALF_FLOAT;
        } else {
          const hf = gl.getExtension("OES_texture_half_float");
          const hfl = gl.getExtension("OES_texture_half_float_linear");
          const cbhf = gl.getExtension("EXT_color_buffer_half_float");
          if (hf && hfl && cbhf) {
            wakeEnabled = true;
            wakeInternalFormat = gl.RGBA;
            wakeType = hf.HALF_FLOAT_OES;
          }
        }
      }

      let wakeFbos: [WebGLFramebuffer, WebGLFramebuffer] | null = null;
      let wakeTexs: [WebGLTexture, WebGLTexture] | null = null;
      let wakeW = 0;
      let wakeH = 0;
      let wakePrevPos: Vec2 | null = null;
      let wakeIdleTime = Infinity;
      let wakeLive = false;
      let wakeNose: Vec2 = [0, 0];

      const ensureWakeFbos = (w: number, h: number) => {
        if (!wakeEnabled) return;
        const m = Math.max(w, h);
        const tw = Math.max(1, Math.round((w / m) * WAKE_MAX_DIM));
        const th = Math.max(1, Math.round((h / m) * WAKE_MAX_DIM));
        if (wakeFbos && wakeW === tw && wakeH === th) return;
        if (wakeTexs) {
          gl.deleteTexture(wakeTexs[0]);
          gl.deleteTexture(wakeTexs[1]);
        }
        if (wakeFbos) {
          gl.deleteFramebuffer(wakeFbos[0]);
          gl.deleteFramebuffer(wakeFbos[1]);
        }
        wakeW = tw;
        wakeH = th;
        const makeTarget = (): [WebGLFramebuffer, WebGLTexture] => {
          const tex = gl.createTexture()!;
          gl.bindTexture(gl.TEXTURE_2D, tex);
          gl.texImage2D(
            gl.TEXTURE_2D,
            0,
            wakeInternalFormat,
            tw,
            th,
            0,
            gl.RGBA,
            wakeType,
            null,
          );
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
          const fbo = gl.createFramebuffer()!;
          gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
          gl.framebufferTexture2D(
            gl.FRAMEBUFFER,
            gl.COLOR_ATTACHMENT0,
            gl.TEXTURE_2D,
            tex,
            0,
          );
          gl.clearColor(0, 0, 0, 0);
          gl.clear(gl.COLOR_BUFFER_BIT);
          return [fbo, tex];
        };
        const [f0, t0] = makeTarget();
        const [f1, t1] = makeTarget();
        wakeFbos = [f0, f1];
        wakeTexs = [t0, t1];
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      };

      const cLoc = {
        aPos: gl.getAttribLocation(cardProg, "aPos"),
        aUv: gl.getAttribLocation(cardProg, "aUv"),
        uViewport: gl.getUniformLocation(cardProg, "uViewport"),
        uRing: gl.getUniformLocation(cardProg, "uRing"),
        uAt: gl.getUniformLocation(cardProg, "uAt"),
        uQuat: gl.getUniformLocation(cardProg, "uQuat"),
        uDims: gl.getUniformLocation(cardProg, "uDims"),
        uSize: gl.getUniformLocation(cardProg, "uSize"),
        uPaper: gl.getUniformLocation(cardProg, "uPaper"),
        uTube: gl.getUniformLocation(cardProg, "uTube"),
        uWay: gl.getUniformLocation(cardProg, "uWay"),
        uAtlas: gl.getUniformLocation(cardProg, "uAtlas"),
        uAtlasOffset: gl.getUniformLocation(cardProg, "uAtlasOffset"),
        uAtlasScale: gl.getUniformLocation(cardProg, "uAtlasScale"),
        uShade: gl.getUniformLocation(cardProg, "uShade"),
        uGridLens: gl.getUniformLocation(cardProg, "uGridLens"),
        uCarouselLens: gl.getUniformLocation(cardProg, "uCarouselLens"),
        uFlightDepth: gl.getUniformLocation(cardProg, "uFlightDepth"),
        uCorner: gl.getUniformLocation(cardProg, "uCorner"),
        uAlpha: gl.getUniformLocation(cardProg, "uAlpha"),
      };

      const getOptLocs = (prog: WebGLProgram) => ({
        aPos: gl.getAttribLocation(prog, "aPos"),
        uSheets: gl.getUniformLocation(prog, "uSheets"),
        uWake: gl.getUniformLocation(prog, "uWake"),
        uHalfRays: gl.getUniformLocation(prog, "uHalfRays"),
        uHalfOn: gl.getUniformLocation(prog, "uHalfOn"),
        uStirred: gl.getUniformLocation(prog, "uStirred"),
        uNose: gl.getUniformLocation(prog, "uNose"),
        uSize: gl.getUniformLocation(prog, "uSize"),
        uCentre: gl.getUniformLocation(prog, "uCentre"),
        uRing: gl.getUniformLocation(prog, "uRing"),
        uPixel: gl.getUniformLocation(prog, "uPixel"),
        uPaper: gl.getUniformLocation(prog, "uPaper"),
        uScrollModes: gl.getUniformLocation(prog, "uScrollModes"),
        uTransparentBg: gl.getUniformLocation(prog, "uTransparentBg"),
      });

      const hLoc = getOptLocs(halfOptProg);
      const oLoc = getOptLocs(fullOptProg);

      const wLoc = wakeProg
        ? {
            aPos: gl.getAttribLocation(wakeProg, "aPos"),
            uField: gl.getUniformLocation(wakeProg, "uField"),
            uTexel: gl.getUniformLocation(wakeProg, "uTexel"),
            uFrame: gl.getUniformLocation(wakeProg, "uFrame"),
            uDt: gl.getUniformLocation(wakeProg, "uDt"),
            uFrom: gl.getUniformLocation(wakeProg, "uFrom"),
            uTo: gl.getUniformLocation(wakeProg, "uTo"),
            uForce: gl.getUniformLocation(wakeProg, "uForce"),
            uRadius: gl.getUniformLocation(wakeProg, "uRadius"),
            uTake: gl.getUniformLocation(wakeProg, "uTake"),
          }
        : null;

      const atlasScaleU = POSTER_W / ATLAS_W;
      const atlasScaleV = POSTER_H / ATLAS_H;


      const bindOptUniforms = (
        loc: ReturnType<typeof getOptLocs>,
        cw: number,
        ch: number,
        vw: number,
        dpr: number,
        smoothScrollP: number,
        ring: { R: number; a: number },
        useHalf: boolean,
      ) => {
        gl.bindBuffer(gl.ARRAY_BUFFER, quadBuf);
        gl.enableVertexAttribArray(loc.aPos);
        gl.vertexAttribPointer(loc.aPos, 2, gl.FLOAT, false, 0, 0);

        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, sheetsTex);
        gl.uniform1i(loc.uSheets, 0);

        gl.activeTexture(gl.TEXTURE1);
        gl.bindTexture(
          gl.TEXTURE_2D,
          wakeLive && wakeTexs ? wakeTexs[0] : dummyTex,
        );
        gl.uniform1i(loc.uWake, 1);

        gl.activeTexture(gl.TEXTURE2);
        gl.bindTexture(gl.TEXTURE_2D, useHalf && halfTex ? halfTex : dummyTex);
        gl.uniform1i(loc.uHalfRays, 2);

        gl.uniform1f(loc.uHalfOn, useHalf ? 1 : 0);
        gl.uniform1f(loc.uStirred, wakeLive ? 1 : 0);
        gl.uniform2f(loc.uNose, wakeNose[0], wakeNose[1]);
        gl.uniform2f(loc.uSize, cw, ch);
        gl.uniform2f(loc.uCentre, cw * 0.5, ch * 0.5);
        gl.uniform2f(loc.uRing, ring.R * dpr, ring.a * dpr);
        gl.uniform1f(loc.uPixel, dpr);
        gl.uniform3f(loc.uPaper, PAPER_RGB[0], PAPER_RGB[1], PAPER_RGB[2]);

        const portalW = 1 - smootherstep(0.04, 0.26, smoothScrollP);
        const cylW =
          smootherstep(0.16, 0.38, smoothScrollP) *
          (1 - smootherstep(0.56, 0.8, smoothScrollP));
        const scatter =
          smootherstep(0.3, 0.49, smoothScrollP) *
          (1 - smootherstep(1.07, 1.32, smoothScrollP));
        const rightPaneBlur =
          vw < 768
            ? 0
            : smootherstep(1.38, 1.52, smoothScrollP) *
              (1 - smootherstep(3.33, 3.45, smoothScrollP));
        const rollCalm =
          smootherstep(2.12, 2.17, smoothScrollP) *
          (1 - smootherstep(2.31, 2.36, smoothScrollP));
        const panel =
          vw < 768
            ? 0
            : smootherstep(0.58, 0.74, smoothScrollP) *
              (1 - smootherstep(1.015, 1.16, smoothScrollP));
        const activeScatter = Math.max(scatter, rightPaneBlur * lerp(0.84, 0.36, rollCalm));
        const activePanel = rightPaneBlur > 0.01 && vw >= 768 ? -1.0 : panel;
        gl.uniform4f(loc.uScrollModes, portalW, cylW, activeScatter, activePanel);
        const transparentBg = 0;
        gl.uniform1f(loc.uTransparentBg, useHalf ? transparentBg : 0);
      };

      return {
        render: ({ dt, vw, vh, dpr, smoothScrollP, pointer, drawCards }) => {
          const cw = canvas.width;
          const ch = canvas.height;
          ensureMainFbos(cw, ch);
          ensureWakeFbos(vw, vh);

          if (wakeEnabled && wakeProg && wLoc && wakeFbos && wakeTexs) {
            wakeIdleTime += dt;
            let from: Vec2 = [0, 0];
            let to: Vec2 = [0, 0];
            let force: Vec2 = [0, 0];
            if (!pointer.active) {
              wakePrevPos = null;
              wakeLive = wakeIdleTime < WAKE_LIVE_TIME;
            } else {
              const cur: Vec2 = [pointer.x, vh - pointer.y];
              from = wakePrevPos ?? cur;
              to = cur;
              wakePrevPos = cur;
              wakeNose = [cur[0] * dpr, cur[1] * dpr];
              const spd = Math.hypot(pointer.vx, pointer.vy);
              if (spd >= WAKE_MIN_SPEED) {
                wakeIdleTime = 0;
                const scale = Math.min(1, WAKE_MAX_SPEED / spd);
                force = [pointer.vx * scale, -pointer.vy * scale];
                wakeLive = true;
              } else {
                wakeLive = wakeIdleTime < WAKE_LIVE_TIME;
              }
            }

            if (wakeLive) {
              gl.bindFramebuffer(gl.FRAMEBUFFER, wakeFbos[1]);
              gl.viewport(0, 0, wakeW, wakeH);
              gl.disable(gl.BLEND);
              gl.useProgram(wakeProg);
              gl.bindBuffer(gl.ARRAY_BUFFER, quadBuf);
              gl.enableVertexAttribArray(wLoc.aPos);
              gl.vertexAttribPointer(wLoc.aPos, 2, gl.FLOAT, false, 0, 0);
              gl.activeTexture(gl.TEXTURE0);
              gl.bindTexture(gl.TEXTURE_2D, wakeTexs[0]);
              gl.uniform1i(wLoc.uField, 0);
              gl.uniform2f(wLoc.uTexel, 1 / wakeW, 1 / wakeH);
              gl.uniform2f(wLoc.uFrame, vw, vh);
              gl.uniform1f(wLoc.uDt, dt);
              gl.uniform2f(wLoc.uFrom, from[0], from[1]);
              gl.uniform2f(wLoc.uTo, to[0], to[1]);
              gl.uniform2f(wLoc.uForce, force[0], force[1]);
              gl.uniform1f(wLoc.uRadius, 0.05 * Math.min(vw, vh));
              gl.uniform1f(wLoc.uTake, 1 - Math.exp(-dt * 22));
              gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);

              wakeFbos = [wakeFbos[1], wakeFbos[0]];
              wakeTexs = [wakeTexs[1], wakeTexs[0]];
            }
          }

          // Pass 1: 3D subdivided wavy cards into RGBA + Depth FBO
          gl.bindFramebuffer(gl.FRAMEBUFFER, msaaFbo ?? sheetsFbo);
          gl.viewport(0, 0, cw, ch);
          gl.clearColor(0, 0, 0, 0);
          gl.clearDepth(1.0);
          gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
          gl.enable(gl.BLEND);
          gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
          gl.enable(gl.DEPTH_TEST);
          gl.depthFunc(gl.LEQUAL);
          gl.depthMask(true);

          const frame: FrameSize = { width: vw, height: vh };
          const ring = ringMetrics(frame);

          gl.useProgram(cardProg);
          gl.bindBuffer(gl.ARRAY_BUFFER, posBuf);
          gl.enableVertexAttribArray(cLoc.aPos);
          gl.vertexAttribPointer(cLoc.aPos, 2, gl.FLOAT, false, 0, 0);

          gl.bindBuffer(gl.ARRAY_BUFFER, uvBuf);
          gl.enableVertexAttribArray(cLoc.aUv);
          gl.vertexAttribPointer(cLoc.aUv, 2, gl.FLOAT, false, 0, 0);
          gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, idxBuf);

          gl.activeTexture(gl.TEXTURE0);
          gl.bindTexture(gl.TEXTURE_2D, atlasTex);
          gl.uniform1i(cLoc.uAtlas, 0);
          gl.uniform2f(cLoc.uViewport, vw, vh);
          gl.uniform3f(
            cLoc.uRing,
            ring.R / RING_SCALE,
            ring.a / RING_SCALE,
            FOCAL_V - FOCAL_V / RING_SCALE,
          );

          gl.uniform2f(cLoc.uAtlasScale, atlasScaleU, atlasScaleV);
          gl.uniform1f(cLoc.uShade, 0.3);
          gl.uniform2f(
            cLoc.uGridLens,
            vw < 768 ? 0 : -vw / 4,
            gridLens(smoothScrollP, vh),
          );

          const { centerX, centerY } = serviceField(vw, vh, window.innerWidth);
          const layers = drawCards.length;
          const firstSpoke = drawCards.findIndex((card) => card.onRing);
          const spokeCount = drawCards.filter((card) => card.onRing).length;
          const rigidRing = firstSpoke >= 0 && firstSpoke + spokeCount === layers;
          const gathering = smoothScrollP >= 0.14 && smoothScrollP < PEEL_START;

          for (let i = 0; i < layers; i++) {
            if (gathering) {
              if (i === 0) gl.depthRange(0, 1 - 0.1 / layers);
            } else if (rigidRing && i >= firstSpoke) {
              if (i === firstSpoke) {
                gl.depthRange(0, (spokeCount - 0.1) / layers);
              }
            } else {
              gl.depthRange(
                (layers - i - 1) / layers,
                (layers - i - 0.1) / layers,
              );
            }
            const p = drawCards[i];
            const col = p.picture % 4;
            const row = Math.floor(p.picture / 4);

            gl.uniform2f(
              cLoc.uAtlasOffset,
              (col * CELL_W + POSTER_PAD) / ATLAS_W,
              (row * CELL_H + POSTER_PAD) / ATLAS_H,
            );
            gl.uniform2f(cLoc.uDims, p.aspect ?? CARD_ASPECT, 1);
            gl.uniform1f(cLoc.uSize, p.size);
            gl.uniform3f(cLoc.uAt, p.worldAt[0], p.worldAt[1], p.worldAt[2]);
            gl.uniform4f(cLoc.uQuat, p.q[0], p.q[1], p.q[2], p.q[3]);
            gl.uniform4f(cLoc.uPaper, p.bend, p.axis, p.flutter, p.phase);
            gl.uniform4f(cLoc.uTube, p.tube[0], p.tube[1], p.tube[2], p.tube[3]);
            gl.uniform4f(cLoc.uWay, p.way[0], p.way[1], p.way[2], p.way[3]);
            gl.uniform1f(cLoc.uFlightDepth, p.flightDepth ?? 0);
            gl.uniform3f(
              cLoc.uCarouselLens,
              centerX,
              centerY,
              p.carouselLens ?? 0,
            );
            gl.uniform1f(cLoc.uCorner, p.corner);
            gl.uniform1f(cLoc.uAlpha, p.alpha);

            const flat = p.bend === 0 && p.flutter === 0 && !p.tube[3];
            gl.drawElements(
              gl.TRIANGLES,
              flat ? flatIndices.length : plane.indices.length,
              gl.UNSIGNED_SHORT,
              flat ? plane.indices.byteLength : 0,
            );
          }
          gl.depthRange(0, 1);
          gl.disable(gl.DEPTH_TEST);

          if (isWebGL2 && msaaFbo && sheetsFbo) {
            const gl2 = gl as WebGL2RenderingContext;
            gl2.bindFramebuffer(gl2.READ_FRAMEBUFFER, msaaFbo);
            gl2.bindFramebuffer(gl2.DRAW_FRAMEBUFFER, sheetsFbo);
            gl2.blitFramebuffer(0, 0, cw, ch, 0, 0, cw, ch, gl.COLOR_BUFFER_BIT, gl.NEAREST);
            gl2.bindFramebuffer(gl2.READ_FRAMEBUFFER, null);
            gl2.bindFramebuffer(gl2.DRAW_FRAMEBUFFER, null);
          }

          // Pass 2a: Half-res prismatic ray pass
          gl.bindFramebuffer(gl.FRAMEBUFFER, halfFbo);
          gl.viewport(0, 0, halfW, halfH);
          gl.disable(gl.BLEND);
          gl.useProgram(halfOptProg);
          bindOptUniforms(hLoc, cw, ch, vw, dpr, smoothScrollP, ring, false);
          gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);

          // Pass 2b: Full-res optical composite (smoothly transparent during editor dock)
          gl.bindFramebuffer(gl.FRAMEBUFFER, null);
          gl.viewport(0, 0, cw, ch);
          gl.clearColor(0, 0, 0, 0);
          gl.clear(gl.COLOR_BUFFER_BIT);
          gl.disable(gl.BLEND);
          gl.useProgram(fullOptProg);
          bindOptUniforms(oLoc, cw, ch, vw, dpr, smoothScrollP, ring, true);
          gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
        },
        cleanup: () => {
          gl.deleteTexture(atlasTex);
          gl.deleteTexture(dummyTex);
          if (sheetsTex) gl.deleteTexture(sheetsTex);
          if (sheetsDepth) gl.deleteRenderbuffer(sheetsDepth);
          if (sheetsFbo) gl.deleteFramebuffer(sheetsFbo);
          if (halfTex) gl.deleteTexture(halfTex);
          if (halfFbo) gl.deleteFramebuffer(halfFbo);
          if (wakeTexs) {
            gl.deleteTexture(wakeTexs[0]);
            gl.deleteTexture(wakeTexs[1]);
          }
          if (wakeFbos) {
            gl.deleteFramebuffer(wakeFbos[0]);
            gl.deleteFramebuffer(wakeFbos[1]);
          }
          gl.deleteBuffer(posBuf);
          gl.deleteBuffer(uvBuf);
          gl.deleteBuffer(idxBuf);
          gl.deleteBuffer(quadBuf);
          gl.deleteProgram(cardProg);
          gl.deleteProgram(halfOptProg);
          gl.deleteProgram(fullOptProg);
          if (wakeProg) gl.deleteProgram(wakeProg);
        },
      };
    }
  }

  // Canvas 2D Fallback
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  return {
    render: ({ vw, vh, dpr, smoothScrollP, drawCards }) => {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      if (smoothScrollP > 3.13) {
        ctx.clearRect(0, 0, vw, vh);
      } else {
        ctx.fillStyle = "#f5f5f7";
        ctx.fillRect(0, 0, vw, vh);
      }
      const lens = gridLens(smoothScrollP, vh);
      for (const card of drawCards) {
        const [x, y, z] = card.worldAt;
        const landed = card.flightDepth ?? 0;
        const shift = (vw < 768 ? 0 : vw / 4) * (z + 300) * lens * landed;
        const m =
          1 /
          Math.max(
            0.2,
            1 - (z / FOCAL_V) * (1 - landed) - (z + 300) * lens * landed,
          );
        const right = rotateByQuat(card.q, [1, 0, 0]);
        const down = rotateByQuat(card.q, [0, -1, 0]);
        const h = card.size * m;
        const w = h * (card.aspect ?? CARD_ASPECT);
        ctx.save();
        ctx.transform(
          right[0],
          -right[1],
          down[0],
          -down[1],
          vw / 2 + (x + shift) * m,
          vh / 2 - y * m,
        );
        ctx.beginPath();
        ctx.roundRect(-w / 2, -h / 2, w, h, card.corner * w);
        ctx.clip();
        ctx.globalAlpha = card.alpha;
        ctx.drawImage(
          atlasCanvas,
          (card.picture % 4) * CELL_W,
          Math.floor(card.picture / 4) * CELL_H,
          POSTER_W,
          POSTER_H,
          -w / 2,
          -h / 2,
          w,
          h,
        );
        ctx.restore();
      }
    },
    cleanup: () => {},
  };
}
