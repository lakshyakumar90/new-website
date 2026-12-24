import { CARD_ASPECT, EXIT_ANGLE, FOCAL_V, ROLL_CLIP_NZ, WAKE_DECAY, WAKE_MAX_SPEED } from "./constants";

// ─── WebGL Shaders ───────────────────────────────────────────────────────────

// Pass 1: Subdivided 3D Card Mesh with Torus-Tube Wrapping + Cylindrical Paper Bend + Flutter + Per-Card Depth Slots
export function buildCardVertShader(isWebGL2: boolean): string {
  const header = isWebGL2 ? "#version 300 es\n" : "";
  const attr = isWebGL2 ? "in" : "attribute";
  const vary = isWebGL2 ? "out" : "varying";
  return `${header}precision highp float;

${attr} vec2 aPos; // [-0.5, 0.5] subdivided grid
${attr} vec2 aUv;

uniform vec2 uViewport;
uniform vec3 uRing;      // (R/RING_SCALE, a/RING_SCALE, FOCAL_V - FOCAL_V/RING_SCALE)
uniform float uFlightDepth;
uniform vec3 uCarouselLens;
uniform vec2 uGridLens;
uniform vec3 uAt;        // card 3D center
uniform vec4 uQuat;      // card 3D orientation quaternion
uniform vec2 uDims;      // (widthRatio, heightRatio)
uniform float uSize;     // world size
uniform vec4 uPaper;     // (bend, axis, flutter, phase)
uniform vec4 uTube;      // (toward, along, roll, tubeSize; tubeSize <= 0 => free flight)
uniform vec4 uWay;       // (cosHeading, -sinHeading, pushedX, pushedY)

${vary} vec2 vUv;
${vary} vec3 vNormal;
${vary} float vShown;

vec3 turned(vec4 q, vec3 v) {
  return v + 2.0 * cross(q.xyz, cross(q.xyz, v) + q.w * v);
}

void main() {
  vUv = aUv;
  vec2 drawn = aPos * uDims;

  // Cylindrical paper bend along uPaper.y (axis)
  float bend = uPaper.x;
  float axis = uPaper.y;
  float flutter = uPaper.z;
  float c = cos(axis);
  float s = sin(axis);
  float across = drawn.x * c + drawn.y * s;
  float alongLen = -drawn.x * s + drawn.y * c;
  float bent = across;
  float z = 0.0;
  float tilt = 0.0;
  if (abs(bend) > 1e-4) {
    float r = uDims.x / bend;
    tilt = across / r;
    bent = r * sin(tilt);
    z = r * (1.0 - cos(tilt));
  }

  // Half-sine flutter wave along the longer side
  float k = 3.14159265 / max(uDims.x, uDims.y);
  float wave = alongLen * k + uPaper.w;
  z += flutter * sin(wave);

  vec3 lie = normalize(vec3(-sin(tilt), -flutter * k * cos(wave), cos(tilt)));
  vec3 local = vec3(bent * c - alongLen * s, bent * s + alongLen * c, z);
  vec3 world = uAt + turned(uQuat, local * uSize);
  vec3 normal = normalize(turned(uQuat, vec3(lie.x * c - lie.y * s, lie.x * s + lie.y * c, lie.z)));

  float shown = 1.0;
  if (uTube.w > 0.0) {
    float toward = uTube.x;
    vec2 heading = uWay.xy;
    float rc = cos(uTube.z);
    float rs = sin(uTube.z);
    vec2 d = vec2(drawn.x * rc - drawn.y * rs, drawn.x * rs + drawn.y * rc) * uTube.w;
    vec2 side = vec2(-heading.y, heading.x);
    float at = uTube.y + dot(d, heading);
    float top = uRing.y * 1.5707963;
    float off = uRing.y * ${(Math.PI - EXIT_ANGLE).toFixed(6)};
    float rho = uRing.x - uRing.y;
    float h = at;
    vec2 goes = vec2(0.0, 1.0);
    if (at >= 0.0) {
      float t = 3.14159265 - min(at, off) / uRing.y;
      float past = max(0.0, at - off);
      goes = vec2(sin(t), -cos(t));
      rho = uRing.x + uRing.y * cos(t) + past * goes.x;
      h = uRing.y * sin(t) + past * goes.y;
    }
    vec3 tube = vec3(heading * rho + side * dot(d, side) + uWay.zw, uRing.z - uRing.y + h);
    world = mix(tube, world, toward);
    normal = normalize(mix(vec3(heading * -goes.y, goes.x), normal, toward));
    shown = mix(smoothstep(0.0, 0.42 * top, at), 1.0, toward);
  }

  vNormal = normal;
  vShown = shown;

  // Keep camera distance in clip W so overlapping triangles share one
  // depth buffer and UVs interpolate in perspective across tilted sheets.
  const float nearZ = 10.0;
  const float farZ = ${(FOCAL_V * 12).toFixed(1)};
  float camZ = max(nearZ, ${FOCAL_V.toFixed(1)} - world.z);
  vec2 clipXY = world.xy * ${FOCAL_V.toFixed(1)} / (uViewport * 0.5);
  float clipZ = ((farZ + nearZ) * camZ - 2.0 * farZ * nearZ) / (farZ - nearZ);
  // Project the tabletop around the middle of the visible artwork pane.
  float tableW = max(0.2, 1.0 - (world.z + 300.0) * uGridLens.y);
  // Project every corner about the carousel's own optical centre.
  float carouselShift = uCarouselLens.z < 0.0
    ? pow(clamp(1.0 - abs(normal.z), 0.0, 1.0), 2.4) * (-uCarouselLens.z)
    : -world.z * uCarouselLens.z;
  // Keep the drum circular in y. Only its width recedes at the silhouette.
  if (uCarouselLens.z < 0.0) {
    world.x = mix(world.x, uCarouselLens.x, carouselShift);
    clipXY.x = world.x * ${FOCAL_V.toFixed(1)} / (uViewport.x * 0.5);
    carouselShift = 0.0;
  }
  tableW = max(0.2, tableW + carouselShift);
  float clipW = mix(camZ, ${FOCAL_V.toFixed(1)} * tableW, uFlightDepth);
  clipXY += uCarouselLens.xy * carouselShift * ${FOCAL_V.toFixed(1)} / (uViewport * 0.5);
  clipXY.x += uGridLens.x * (tableW - carouselShift - 1.0) * uFlightDepth
            * ${FOCAL_V.toFixed(1)} / (uViewport.x * 0.5);
  gl_Position = vec4(clipXY, clipZ * (clipW / camZ), clipW);
}
`;
}

export function buildCardFragShader(isWebGL2: boolean, hasDerivatives: boolean): string {
  const header = isWebGL2
    ? "#version 300 es\n"
    : hasDerivatives
      ? "#extension GL_OES_standard_derivatives : enable\n"
      : "";
  const vary = isWebGL2 ? "in" : "varying";
  const outDecl = isWebGL2 ? "out vec4 fragColor;\n" : "";
  const outName = isWebGL2 ? "fragColor" : "gl_FragColor";
  const texFn = isWebGL2 ? "texture" : "texture2D";

  const edgeCode =
    isWebGL2 || hasDerivatives
      ? `
  float cornerR = max(uCorner, 0.0);
  vec2 extent = vec2(1.0, 1.0 / ${CARD_ASPECT.toFixed(3)});
  vec2 pBox = (abs(vUv - 0.5) - 0.5) * extent + cornerR;
  float sdf = length(max(pBox, 0.0)) + min(max(pBox.x, pBox.y), 0.0) - cornerR;
  float fw = max(fwidth(sdf), 1e-4);
  float aa = 1.0 - smoothstep(-2.0 * fw, 0.0, sdf);
  float rimShade = 1.0 - 0.045 * smoothstep(-1.4 * fw, 0.0, sdf);
`
      : `
  float cornerR = max(uCorner, 0.0);
  vec2 extent = vec2(1.0, 1.0 / ${CARD_ASPECT.toFixed(3)});
  vec2 pBox = (abs(vUv - 0.5) - 0.5) * extent + cornerR;
  float sdf = length(max(pBox, 0.0)) + min(max(pBox.x, pBox.y), 0.0) - cornerR;
  float aa = 1.0 - smoothstep(-0.008, 0.002, sdf);
  float rimShade = 1.0 - 0.045 * smoothstep(-0.008, 0.0, sdf);
`;

  return `${header}precision highp float;

uniform sampler2D uAtlas;
uniform vec2 uAtlasOffset;
uniform vec2 uAtlasScale;
uniform float uShade;
uniform float uCorner;
uniform float uAlpha;

${vary} vec2 vUv;
${vary} vec3 vNormal;
${vary} float vShown;
${outDecl}
void main() {
  if (vShown * uAlpha < 0.004) discard;

  vec2 uv = vUv;
  vec3 n = normalize(vNormal);
  float rollClip = 1.0;
  if (uCorner < -0.5) {
    float an = n.z;
    if (an <= ${ROLL_CLIP_NZ.toFixed(3)}) discard;
    float nfw = ${isWebGL2 || hasDerivatives ? "max(fwidth(an), 1e-4)" : "0.004"};
    rollClip = smoothstep(${ROLL_CLIP_NZ.toFixed(3)}, ${ROLL_CLIP_NZ.toFixed(3)} + 2.0 * nfw, an);

  }
  if (!gl_FrontFacing) {
    uv.x = 1.0 - uv.x;
    n = -n;
  }

  vec2 atlasUv = uAtlasOffset + clamp(uv, 0.0, 1.0) * uAtlasScale;
  vec4 col = ${texFn}(uAtlas, atlasUv);
${edgeCode}
  // Directional upper-left front light
  float lit = dot(n, normalize(vec3(-0.35, 0.5, 0.8)));
  float dim = 1.0 - uShade * (1.0 - smoothstep(-0.1, 0.8, lit));

  float a = aa * uAlpha * rollClip;
  if (a < 0.004) discard;
  ${outName} = vec4(col.rgb * rimShade * dim * a, a);
}
`;
}

// Fullscreen Quad Vertex Shader
export const FULLSCREEN_VERT = `
attribute vec2 aPos;
varying vec2 vUv;
void main() {
  vUv = aPos * 0.5 + 0.5;
  gl_Position = vec4(aPos, 0.0, 1.0);
}
`;

// Fluid Wake Advection & Curl Simulation Shader
export const WAKE_FRAG_SHADER = `
precision highp float;
uniform sampler2D uField;
uniform vec2 uTexel;
uniform vec2 uFrame;
uniform float uDt;
uniform vec2 uFrom;
uniform vec2 uTo;
uniform vec2 uForce;
uniform float uRadius;
uniform float uTake;
varying vec2 vUv;

vec2 at(vec2 uv) {
  return texture2D(uField, uv).xy;
}

void main() {
  vec2 uv = vUv - at(vUv) * uDt / uFrame;
  vec2 e = vec2(uTexel.x, 0.0);
  vec2 n = vec2(0.0, uTexel.y);
  vec2 c = at(uv);
  vec2 E = at(uv + e);
  vec2 W = at(uv - e);
  vec2 N = at(uv + n);
  vec2 S = at(uv - n);
  vec2 NE = at(uv + e + n);
  vec2 NW = at(uv - e + n);
  vec2 SE = at(uv + e - n);
  vec2 SW = at(uv - e - n);

  vec2 gathers = vec2(
    E.x - 2.0 * c.x + W.x + 0.25 * (NE.y - NW.y - SE.y + SW.y),
    N.y - 2.0 * c.y + S.y + 0.25 * (NE.x - NW.x - SE.x + SW.x)
  );
  c = (c + 0.2 * gathers) * exp(-uDt / ${WAKE_DECAY.toFixed(3)});

  vec2 p = vUv * uFrame;
  vec2 stroke = uTo - uFrom;
  float along = clamp(dot(p - uFrom, stroke) / max(dot(stroke, stroke), 1e-6), 0.0, 1.0);
  float d = length(p - uFrom - stroke * along);
  c += (uForce - c) * uTake * exp(-d * d / (uRadius * uRadius)) * step(1e-3, dot(uForce, uForce));

  gl_FragColor = vec4(c, (E.y - W.y) - (N.x - S.x), 1.0);
}
`;

// Optical Lens + Dual-Zone Prismatic Spectral Ray Smear (Half-Res 32-tap + Full-Res Composite)
export function buildOpticalFragShader(halfPass: boolean): string {
  return `
precision highp float;

uniform sampler2D uSheets;
uniform sampler2D uWake;
uniform sampler2D uHalfRays;
uniform float uHalfOn;
uniform float uStirred;
uniform vec2 uNose;
uniform vec2 uSize;
uniform vec2 uCentre;
uniform vec2 uRing;      // (R * dpr, a * dpr)
uniform float uPixel;    // dpr
uniform vec3 uPaper;
uniform vec4 uScrollModes; // portal, ring, scattering, panel progress
uniform float uTransparentBg;

varying vec2 vUv;

vec4 tap(vec2 p) {
  vec2 uv = p / uSize;
  if (uv.x < 0.0 || uv.x > 1.0 || uv.y < 0.0 || uv.y > 1.0) return vec4(0.0);
  return texture2D(uSheets, uv);
}

// Smooth prismatic spectrum: warm red/amber at 0 -> green -> cool cyan/blue at 1
vec3 spectrum(float t) {
  vec3 c = clamp(abs(mod(t * 4.0 + vec3(0.0, 4.0, 2.0), 6.0) - 3.0) - 1.0, 0.0, 1.0);
  return mix(vec3(1.0), c, 0.85);
}

float ease(float x) {
  x = clamp(x, 0.0, 1.0);
  return x * x * (3.0 - 2.0 * x);
}

vec4 rays(vec2 p, vec2 dir, float reach, out vec3 cover) {
  vec3 colour = vec3(0.0);
  cover = vec3(0.0);
  if (reach < 0.75 * uPixel) {
    vec4 c = tap(p);
    cover = vec3(c.a);
    return c;
  }
  vec3 weights = vec3(0.0);
  float grain = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
  ${halfPass ? "const int MOST = 32; float apart = 1.4;" : "const int MOST = 16; float apart = 2.6;"}
  float taps = clamp(ceil(reach / (apart * uPixel)), 4.0, float(MOST));
  for (int i = 0; i < MOST; i++) {
    if (float(i) >= taps) break;
    float t = (float(i) + grain) / taps;
    vec4 c = tap(p + dir * reach * (t - 0.5));
    float achromatic = uScrollModes.w < -0.5 ? 0.55 : uScrollModes.z;
    vec3 k = mix(spectrum(t), vec3(1.0), achromatic);
    colour += c.rgb * k;
    cover += c.a * k;
    weights += k;
  }
  cover /= weights;
  return vec4(colour / weights, 1.0);
}

void main() {
  vec2 p = vUv * uSize;
  vec2 c = p - uCentre;
  float dist = length(c);
  vec2 dir = dist > 0.0 ? c / dist : vec2(0.0);
  float shorter = min(uSize.x, uSize.y);

  float portalW = uScrollModes.x;
  float cylW = uScrollModes.y;

  // Magnifying center lens pull (fades out cleanly as cards gather into the cylinder)
  float far0 = dist / shorter;
  float pull = 0.20 * portalW * exp(-far0 * far0 / (2.0 * 0.42 * 0.42));

  // Velocity-driven pointer fluid wake flow + curl (zero blur when pointer is stationary)
  vec2 flow = vec2(0.0);
  float curl = 0.0;
  if (uStirred > 0.5) {
    vec4 w = texture2D(uWake, vUv);
    flow = w.xy;
    curl = w.z;
  }

  float speed = length(flow);
  vec2 seenAt = c * (1.0 - pull) - flow * 0.011 * uPixel;
  float d = length(seenAt);

  // Dual-zone spectral smear in portal mode + subtle optical edge softness in cylinder mode
  float x = (d - uRing.x) / max(uRing.y, 1.0);
  float near = portalW * exp(-pow((x + 1.0) / 0.6, 2.0));
  vec2 e = abs(2.0 * vUv - 1.0);
  float far = ease((max(e.x, e.y) - 0.8) / 0.2);
  float portalReach = uRing.y * near * 0.460 + shorter * far * 0.058 * portalW;

  // Subtle Premotio optical DoF softness on the outer flanks of the finned cylinder
  float cylFlank = smoothstep(0.14, 0.45, far0);
  float cylReach = shorter * 0.0115 * cylFlank * cylW;

  // Move the focus centre with the artwork pane, leaving the center card razor-sharp.
  bool rightPaneFocus = uScrollModes.w < -0.5;
  float paneX = rightPaneFocus
    ? clamp((vUv.x - 0.584) / 0.416, 0.0, 1.0)
    : vUv.x / (1.0 - 0.5 * uScrollModes.w);
  float flankX = smoothstep(rightPaneFocus ? 0.68 : 0.54, 1.0, abs(2.0 * paneX - 1.0));
  float flankY = rightPaneFocus ? smoothstep(0.76, 1.0, abs(2.0 * vUv.y - 1.0)) : 0.0;
  float flank = max(flankX, flankY * 0.72);
  float gridReach = shorter * (rightPaneFocus ? 0.022 : 0.025) * flank * uScrollModes.z;
  vec2 stretch = dir * (portalReach + cylReach);
  stretch += vec2(paneX < 0.5 ? -1.0 : 1.0, (rightPaneFocus ? 0.45 : 0.3) * (vUv.y - 0.5)) * gridReach;
  if (speed > 1.0) {
    vec2 way = flow / speed;
    float drawn = min(speed * 0.030, (shorter / uPixel) * 0.035) * uPixel;
    stretch += (dot(way, dir) < 0.0 ? -way : way) * drawn;
  }
  float drawnOut = length(stretch);
  vec2 way = drawnOut > 0.0 ? stretch / drawnOut : dir;

  // Bright white emergence light in the center hole (portal mode only)
  float light = portalW * exp(-pow(d / max(0.8 * (uRing.x - uRing.y), 1.0), 2.0));

  ${
    halfPass
      ? `
  if (drawnOut < 2.0 * uPixel) {
    gl_FragColor = vec4(uPaper, 1.0);
    return;
  }
  vec3 cover;
  vec4 seen = rays(uCentre + seenAt, way, drawnOut, cover);
  gl_FragColor = vec4(uPaper * (1.0 - cover) + mix(seen.rgb, cover, light), 1.0);
  `
      : `
  float drawnFar = uHalfOn * (1.0 - uTransparentBg) * smoothstep(4.0 * uPixel, 8.0 * uPixel, drawnOut);
  vec3 colour = vec3(0.0);
  vec3 cover = vec3(0.0);
  vec4 seen = vec4(0.0);
  if (drawnFar < 1.0) {
    seen = rays(uCentre + seenAt, way, drawnOut, cover);
    colour = uPaper * (1.0 - cover) + mix(seen.rgb, cover, light);
  }
  if (drawnFar > 0.0) {
    colour = mix(colour, texture2D(uHalfRays, vUv).rgb, drawnFar);
  }

  colour *= 1.0 + 0.035 * clamp(curl / 500.0, -1.0, 1.0);
  if (speed > 1.0 && uStirred > 0.5) {
    vec2 apart = (flow / speed) * 20.0 * uPixel / uSize;
    vec3 parted = vec3(
      length(texture2D(uWake, vUv + apart).xy),
      speed,
      length(texture2D(uWake, vUv - apart).xy)
    );
    vec2 round = (vUv * uSize - uNose) / (0.08 * shorter);
    colour += 0.25 * exp(-dot(round, round)) * (parted - dot(parted, vec3(1.0 / 3.0))) / ${WAKE_MAX_SPEED.toFixed(1)};
  }

  // Subtle dithering to prevent banding; smoothly transition to premultiplied transparent bg for editor dock
  float noise = fract(52.9829189 * fract(dot(gl_FragCoord.xy + 17.0, vec2(0.06711056, 0.00583715))));
  float covA = clamp(max(cover.r, max(cover.g, cover.b)), 0.0, 1.0);
  vec3 opaqueCol = colour + (noise - 0.5) / 255.0;
  gl_FragColor = vec4(mix(opaqueCol, seen.rgb, uTransparentBg), mix(1.0, covA, uTransparentBg));
  `
  }
}
`;
}

export function compileShader(
  gl: WebGLRenderingContext,
  type: number,
  source: string,
): WebGLShader | null {
  const shader = gl.createShader(type);
  if (!shader) return null;
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    gl.deleteShader(shader);
    return null;
  }
  return shader;
}

export function createProgram(
  gl: WebGLRenderingContext,
  vertSrc: string,
  fragSrc: string,
): WebGLProgram | null {
  const vs = compileShader(gl, gl.VERTEX_SHADER, vertSrc);
  const fs = compileShader(gl, gl.FRAGMENT_SHADER, fragSrc);
  if (!vs || !fs) return null;
  const prog = gl.createProgram();
  if (!prog) return null;
  gl.attachShader(prog, vs);
  gl.attachShader(prog, fs);
  gl.linkProgram(prog);
  gl.deleteShader(vs);
  gl.deleteShader(fs);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
    gl.deleteProgram(prog);
    return null;
  }
  return prog;
}

export function buildSubdividedPlane(segs: number) {
  const verts: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  for (let iy = 0; iy <= segs; iy++) {
    const v = iy / segs;
    const y = 0.5 - v;
    for (let ix = 0; ix <= segs; ix++) {
      const u = ix / segs;
      const x = u - 0.5;
      verts.push(x, y);
      uvs.push(u, v);
    }
  }
  const stride = segs + 1;
  for (let iy = 0; iy < segs; iy++) {
    for (let ix = 0; ix < segs; ix++) {
      const a = iy * stride + ix;
      const b = a + 1;
      const c = a + stride;
      const d = c + 1;
      indices.push(a, c, b, b, c, d);
    }
  }
  return {
    verts: new Float32Array(verts),
    uvs: new Float32Array(uvs),
    indices: new Uint16Array(indices),
  };
}

