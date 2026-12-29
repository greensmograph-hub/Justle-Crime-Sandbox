import * as THREE from 'three';
import { Rng } from '../core/rng';
import { BONES, FACE, KIND, WIDE, bone } from './peopleBody';
import { LIGHT } from './light';
import { LEGS, PAINT } from './peoplePaint';
import { HATS, TOPS } from './peopleWear';
import { uniforms } from './psx';

export const ROW = BONES * 3 + PAINT;
/** Letters and then digits, three dots wide and five high, one bit each from the top left. */
const FONT = [31725, 27566, 31015, 27502, 31143, 31140, 31087, 23533, 29847, 4719, 23469, 18727, 24557, 27501, 31599, 31716, 31611, 31661, 31183, 29842, 23407, 23402, 23549, 23213, 23186, 29351, 31599, 11415, 29671, 29647, 23497, 31183, 31215, 29257, 31727, 31695];
const GRAIN = 64;
/** Random numbers in a block that repeats, for the grain of skin, hair and cloth. */
let grain: THREE.Data3DTexture | null = null;
function grainTexture() {
  if (grain) return grain;
  const rng = new Rng(7), one = new Uint8Array(GRAIN ** 3), data = new Uint8Array(GRAIN ** 3 * 4), M = GRAIN - 1;
  for (let i = 0; i < one.length; i++) one[i] = rng.int(0, 255);
  // Each point also holds its neighbours across and down, so that `folds` in the shader reads two points and not eight.
  for (let z = 0, i = 0; z < GRAIN; z++) for (let y = 0; y < GRAIN; y++) for (let x = 0; x < GRAIN; x++)
    for (let c = 0; c < 4; c++, i++) data[i] = one[z * GRAIN * GRAIN + ((y + (c >> 1)) & M) * GRAIN + ((x + (c & 1)) & M)];
  const t = grain = new THREE.Data3DTexture(data, GRAIN, GRAIN, GRAIN);
  // The smaller copies are what grain too fine to see fades into.
  t.format = THREE.RGBAFormat; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.wrapS = t.wrapT = t.wrapR = THREE.RepeatWrapping; t.needsUpdate = true;
  return t;
}
/** Skins the bodies on the graphics card and paints skin, hair and clothes from where each point sits on the body, so there are no clothing textures at all. */
export function peopleMaterial(shape: THREE.Texture, pose: THREE.Texture, face: THREE.Texture) {
  return new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3, side: THREE.DoubleSide, uniforms: { ...uniforms, uShape: { value: shape }, uPose: { value: pose }, uFace: { value: face }, uNoise: { value: grainTexture() } },
    vertexShader: /* glsl */ `
      precision highp sampler2DArray;
      uniform sampler2DArray uShape; uniform sampler2D uPose;
      in vec3 aRef; in vec3 aInfo; in vec4 aBone; in vec4 aWeight; in float aSlot;
      out vec3 vFoldAxis; out vec3 vRef; out vec3 vInfo; out vec3 vN; out vec3 vPos; flat out int vSlot; flat out int vKind;
      void main() {
        int s = int(aSlot + 0.5), id = gl_VertexID;
        vec4 t = texelFetch(uShape, ivec3(id % ${WIDE}, id / ${WIDE}, s), 0);
        vec2 o = vec2(mod(t.w, 2048.0), floor(t.w / 2048.0)) / 2047.0 * 2.0 - 1.0;
        vec3 n = vec3(o, 1.0 - abs(o.x) - abs(o.y)); if (n.z < 0.0) n.xy = (1.0 - abs(n.yx)) * vec2(n.x < 0.0 ? -1.0 : 1.0, n.y < 0.0 ? -1.0 : 1.0);
        vec4 r0 = vec4(0.0), r1 = vec4(0.0), r2 = vec4(0.0);
        for (int k = 0; k < 3; k++) { int b = int(aBone[k] + 0.5) * 3; float w = aWeight[k]; r0 += texelFetch(uPose, ivec2(b, s), 0) * w; r1 += texelFetch(uPose, ivec2(b + 1, s), 0) * w; r2 += texelFetch(uPose, ivec2(b + 2, s), 0) * w; }
        vec4 p = vec4(t.xyz, 1.0); vKind = int(aInfo.x + 0.5); vSlot = s;
        vPos = vec3(dot(r0, p), dot(r1, p), dot(r2, p)); vN = vec3(dot(r0.xyz, n), dot(r1.xyz, n), dot(r2.xyz, n)); vFoldAxis = vec3(r0.y, r1.y, r2.y); vRef = aRef; vInfo = aInfo;
        if (vKind == ${KIND.hem} && aInfo.y > 0.1) {
          // Cloth that hangs is pushed out by the legs under it, along the way it faces, so that knees never come through.
          vec3 out_ = normalize(vN); float size = length(r0.xyz), flat_ = 1.0, seat = 1e3;
          for (int leg = 0; leg < 4; leg++) {
            bool right = (leg & 1) == 1, low = leg > 1; int b = (low ? (right ? ${bone('shinR')} : ${bone('shinL')}) : right ? ${bone('thighR')} : ${bone('thighL')}) * 3, at = ${BONES * 3 + LEGS} + (low ? 1 : 0);
            vec4 A = texelFetch(uPose, ivec2(at, s), 0), B = texelFetch(uPose, ivec2(at + 1, s), 0), m0 = texelFetch(uPose, ivec2(b, s), 0), m1 = texelFetch(uPose, ivec2(b + 1, s), 0), m2 = texelFetch(uPose, ivec2(b + 2, s), 0); vec4 a4 = vec4(A.xyz, 1.0), b4 = vec4(B.xyz, 1.0); if (right) { a4.x = -a4.x; b4.x = -b4.x; }
            vec3 a = vec3(dot(m0, a4), dot(m1, a4), dot(m2, a4)), e = vec3(dot(m0, b4), dot(m1, b4), dot(m2, b4)) - a; float len = length(e); e /= len; float h = dot(vPos - a, e) / len; if (h < 0.0 || h > 1.12) continue;
            if (!low) { flat_ = min(flat_, smoothstep(-0.65, -0.3, e.y)); seat = min(seat, a.y + e.y * h * len - mix(A.w, B.w, h) * size); }
            vec3 d = vPos - a - e * h * len, w = out_ - e * dot(out_, e); float k = length(w); if (k < 0.35) continue; w /= k; float r = (mix(A.w, B.w, h) + 0.012) * size * smoothstep(0.0, 0.18, h), f = dot(d, w), q = f * f - dot(d, d) + r * r; if (q > 0.0) vPos += w * max(0.0, sqrt(q) - f);
          }
          // On a seat it lies flat under the thighs. A long skirt falls over the edge.
          if (seat < 1e2 && texelFetch(uPose, ivec2(${BONES * 3 + 4}, s), 0).a < 13.5) vPos.y = mix(vPos.y, max(vPos.y, seat), flat_);
        }
        if (vKind == ${KIND.prop} && texelFetch(uPose, ivec2(${BONES * 3 + 9}, s), 0).z < 0.5) vPos = vec3(r0.w, r1.w, r2.w);
        gl_Position = projectionMatrix * viewMatrix * vec4(vPos, 1.0);
        // Between its few corners cloth is flat and a round leg could still show, so the side that faces us is drawn a little nearer. What hangs on a belt goes with it.
        if (vKind == ${KIND.hem} && aInfo.y > 0.1 || vKind == ${KIND.bag}) { vec3 eye = normalize(cameraPosition - vPos); vec4 near = projectionMatrix * viewMatrix * vec4(vPos + eye * 0.045 * smoothstep(0.0, 0.35, dot(normalize(vN), eye)), 1.0); gl_Position.z = near.z / near.w * gl_Position.w; }
      }`,
    fragmentShader: /* glsl */ `
      uniform sampler2D uPose, uFace; uniform float uFogFar; ${LIGHT}
      in vec3 vFoldAxis; in vec3 vRef; in vec3 vInfo; in vec3 vN; in vec3 vPos; flat in int vSlot; flat in int vKind; out vec4 frag;
      vec4 row(int i) { return texelFetch(uPose, ivec2(${BONES * 3} + i, vSlot), 0); }
      float hash(vec3 p) { p = fract(p * 0.3183 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
      // Read from a small texture of random numbers. Working it out here made the shader take half a minute to build on Windows.
      uniform highp sampler3D uNoise;
      /** How much of the body one pixel covers, in metres. Everything finer than that has to fade out, or it sparkles. */
      float foot;
      float footLod; // which of the smaller copies of the grain matches a pixel
      /** Soft random grain at x. \`fine\` is how many grains there are to a metre: it fades to an even 0.5 once they are smaller than a pixel.
          The blend stays just short of 0 and 1. Some graphics cards read the wrong neighbour right on a grid point, and drew lines of light and dark specks there. */
      float noise(vec3 x, float fine) { vec3 i = floor(x), f = clamp(x - i, 0.0, 1.0); f = 0.004 + 0.992 * f * f * (3.0 - 2.0 * f); return textureLod(uNoise, (i + f + 0.5) / ${GRAIN}.0, footLod + log2(fine)).r; }
      /** 1 while a pattern that repeats this many times a metre can be seen, 0 when it is too fine. */
      float seen(float fine) { return clamp(1.8 - foot * (fine * 5.0), 0.0, 1.0); }
      // Slope along the weave, in rest space. Differentiate the quintic
      // interpolant itself, before masking cloth or applying distance fade.
      // Its slope vanishes on both sides of each row boundary.
      float folds(vec3 x) {
        ivec3 i = ivec3(floor(x));
        vec3 t = fract(x), f = t * t * t * (t * (t * 6.0 - 15.0) + 10.0);
        vec4 m = mix(texelFetch(uNoise, i & ${GRAIN - 1}, 0), texelFetch(uNoise, (i + ivec3(0, 0, 1)) & ${GRAIN - 1}, 0), f.z);
        float dy = t.y * (1.0 - t.y);
        return mix(m.z - m.x, m.w - m.y, f.x) * (30.0 * dy * dy);
      }
      float band(float x, float a, float b) { float w = fwidth(x) * 0.7 + 1e-5; return smoothstep(a - w, a + w, x) * (1.0 - smoothstep(b - w, b + w, x)); }
      float hairline(float a, float f) { return 0.068 + mix(0.009, -0.012, f) * exp(-pow((a - 0.62) / mix(0.2, 0.45, f), 2.0)) - 0.034 * smoothstep(0.75, 1.3, a) - 0.109 * smoothstep(1.8, 2.3, a); }
      const int FONT[36] = int[36](${FONT.join(', ')});
      vec3 unpack(float c) { return vec3(floor(c / 65536.0), mod(floor(c / 256.0), 256.0), mod(c, 256.0)) / 255.0; }
      /** Whether a point is on the letters. p counts letters across from the left of the first, and up from the foot of the line. */
      float text(vec2 p, vec4 W, bool digits) {
        if (p.y < 0.0 || p.y >= 1.0 || p.x < 0.0 || p.x >= 8.0) return 0.0;
        int i = int(p.x), n = int(mod(floor((i < 4 ? W.x : W.y) / pow(32.0, float(i & 3)) + 0.001), 32.0)); if (n == 0) return 0.0;
        vec2 q = vec2(fract(p.x) * 4.0, (1.0 - p.y) * 5.0); if (q.x >= 3.0) return 0.0;
        return float((FONT[n - 1 + (digits ? 26 : 0)] >> (14 - int(q.y) * 3 - int(q.x))) & 1);
      }
      float count(vec4 W) { float n = 0.0; for (int i = 0; i < 8; i++) if (mod(floor((i < 4 ? W.x : W.y) / pow(32.0, float(i & 3)) + 0.001), 32.0) > 0.5) n += 1.0; return n; }
      /** Cloth with a pattern. w is metres across and along it; a is the colour, b what the pattern is drawn in, c the third. */
      vec3 pattern(int k, vec2 w, vec3 p, vec3 a, vec3 b, vec3 c, float seed) {
        if (k == 1) return mix(a, b, step(0.5, fract(w.y * 17.0))); if (k == 16) return mix(a, b, step(0.72, fract(w.y * 9.0)));
        if (k == 2) { vec2 q = fract(w * 11.0); float m = 0.5 * step(0.5, q.x) + 0.5 * step(0.5, q.y); vec3 r = mix(a, b, m * 0.85); return mix(r, c, 0.55 * max(band(q.x, 0.22, 0.27), band(q.y, 0.22, 0.27))); }
        if (k == 3) { vec2 q = w * 17.0 + seed * 9.0, i = floor(q), f = fract(q) - 0.5; float h = hash(vec3(i, 3.0)); f += (vec2(h, hash(vec3(i, 7.0))) - 0.5) * 0.5; float r = length(f), t = atan(f.y, f.x), petal = 0.26 + 0.10 * cos(t * 5.0 + h * 6.0); vec3 o = mix(a, a * 0.55 + c * 0.25, step(0.55, noise(p * 38.0, 38.0))); return h < 0.25 ? o : r < 0.07 ? vec3(0.9, 0.75, 0.25) : r < petal ? mix(b, c, step(0.62, h)) : o; }
        if (k == 4) { float n = noise(p * 22.0 + seed * 7.0, 22.0), m = noise(p * 17.0 + 20.0 + seed * 3.0, 17.0); return n > 0.58 ? a * 0.45 : m > 0.56 ? b : m < 0.38 ? a * 1.35 : a; }
        if (k == 5) return mix(a, a + 0.22, mix(0.1, band(fract(w.x * 52.0), 0.0, 0.13), seen(52.0)));
        if (k == 6) { vec2 q = w * 27.0, i = floor(q), f = fract(q) - 0.5; float h = hash(vec3(i, 1.0)); f += (vec2(h, hash(vec3(i, 5.0))) - 0.5) * 0.4; float r = length(f) + 0.12 * sin(atan(f.y, f.x) * 3.0 + h * 6.0); float e = max(0.03, foot * 20.0), d = 1.0 - smoothstep(0.34 - e, 0.34 + e, r), m = 1.0 - smoothstep(0.16 - e, 0.16 + e, r); return mix(a * 0.72, mix(mix(a, vec3(0.09, 0.06, 0.04), d), a * 0.62, m), seen(30.0)); }
        if (k == 7) { vec2 q = w * vec2(40.0, 26.0); q.x += step(1.0, mod(floor(q.y), 2.0)) * 0.5; vec2 f = fract(q) - 0.5; float edge = smoothstep(0.30, 0.48, abs(f.x) + abs(f.y) * 0.7), big = smoothstep(0.47, 0.57, noise(vec3(w * 16.0, seed), 16.0)); return mix(mix(a, b, big), a * 0.28, edge * 0.8 * seen(40.0)); }
        if (k == 11) { vec2 q = floor(w * 24.0); return mix(a, b, mod(q.x + q.y, 2.0)); }
        if (k == 15) { vec2 q = w * 26.0, f = fract(q) - 0.5; float r = length(f + vec2(0.08 * sin(q.y * 6.0), 0.0)), h = hash(vec3(floor(q), 2.0)); return mix(a, b, (band(r, 0.22, 0.32) + step(r, 0.08)) * step(0.2, h)); }
        if (k == 17) { float r = length(w - vec2(0.02, 1.2)) * 24.0 + 1.6 * noise(p * 14.0, 14.0) + atan(w.x, w.y - 1.2) * 1.5; return mix(mix(a, b, 0.5 + 0.5 * sin(r)), c, 0.5 + 0.5 * sin(r * 0.5 + 2.0)); }
        return a;
      }
      /** The colour of skin with ink on it: solid pieces with bare gaps between. */
      vec3 inked(vec3 c, vec3 p, float seed) { float n = noise(p * 30.0 + seed * 31.0, 30.0), e = 0.03 + foot * 14.0, on = 0.8 * smoothstep(0.52 - e, 0.52 + e, n) + 0.6 * smoothstep(0.38 - e, 0.38, n) * smoothstep(0.42 + e, 0.42, n) * seen(60.0); return mix(c, vec3(0.055, 0.075, 0.095) + c * 0.14, clamp(on, 0.0, 1.0) * 0.82); }
      float beardShape(int k, float x, float up) {
        float tash = smoothstep(0.002, 0.006, up) * smoothstep(0.036, 0.028, x);
        if (k == 1) return smoothstep(0.034, 0.024, x) * (up > 0.004 ? smoothstep(0.012, 0.020, x) * smoothstep(0.034, 0.028, x) : 1.0); if (k == 2) return tash;
        if (k == 3) return max(smoothstep(-0.034, -0.042, up), smoothstep(0.050, 0.058, x)); if (k == 4) return smoothstep(0.036, 0.031, x) * max(smoothstep(0.002, 0.006, up), smoothstep(0.017, 0.022, x)); if (k == 5) return smoothstep(0.011, 0.007, x) * smoothstep(-0.004, -0.008, up);
        if (k == 6) return smoothstep(0.036, 0.048, x); if (k == 7) return max(tash, smoothstep(0.018, 0.012, x) * smoothstep(-0.004, -0.010, up)); return 1.0;
      }
      void main() {
        vec4 A = row(0), H = row(1), T = row(2), U = row(3), B = row(4), S = row(5), C = row(6), L = row(7), E = row(8), X = row(9), Y = row(10), O = row(11), R = row(12), W = row(13), K = row(14), Z = row(15), V = row(22);
        vec3 skin = A.rgb, col = skin; float glow = H.a, arm = vInfo.y, ao = vInfo.z, x = vRef.x, y = vRef.y, z = vRef.z, ax = abs(x), seed = Y.z, spec = 0.0, tight = 30.0, isSkin = 0.0; vec3 at1 = vec3(0.0), at2 = vec3(0.0); vec2 deep = vec2(0.0); // where in the folds this is, large ones and small ones, and how deep they are
        foot = max(length(dFdx(vPos)), length(dFdy(vPos))); footLod = log2(foot + 1e-6) + 1.7;
        int top = int(T.a + 0.5), bottom = int(B.a + 0.5), hair = int(X.x + 0.5), hat = int(C.a + 0.5), opens = int(O.x + 0.5), closes = int(O.y + 0.5), mat = int(O.z + 0.5), print = int(O.w + 0.5), flags = int(R.a + 0.5), pockets = int(W.z + 0.5), nw = int(K.a + 0.5), shoe = int(Z.x + 0.5), ink = int(Z.w + 0.5), legs = int(W.w + 0.5), bag = int(row(18).a + 0.5), crownIs = int(V.y + 0.5), glasses = int(X.y + 0.5);
        int legMat = legs / 32, legPrint = legs % 32, sleeves = flags % 4; bool rib = (flags & 4) > 0, shirt = (flags & 8) > 0;
        vec3 view = cameraPosition - vPos; float dist = length(view), near = 1.0 - smoothstep(9.0, 22.0, dist); view /= dist;
        bool skirt = (bottom == 4 || bottom == 5 || bottom == 13 || bottom == 14) && Y.y > 0.5, bareLeg = bottom == 4 || bottom == 5 || bottom == 13 || bottom == 14, open = opens > 0;
        // How far apart the two sides of an open garment hang, at chest height and below.
        float lapel = opens == 1 ? (y - 1.10) * 0.27 : opens == 2 ? 0.010 + max(0.0, y - 1.18) * 0.16 : opens == 3 ? 0.030 + (y - 1.0) * 0.13 : opens == 4 ? 0.062 + (y - 1.0) * 0.08 : -1.0;
        if (vKind == ${KIND.eyeL} || vKind == ${KIND.eyeR}) {
          vec3 d = normalize(vRef); float r = length(d.xy - vec2(0.0, -0.04)), iris = 1.0 - smoothstep(0.44, 0.52, r);
          col = mix(vec3(0.80, 0.77, 0.74), E.rgb * (0.7 + 0.8 * smoothstep(0.2, 0.45, r)), iris); col = mix(vec3(0.02), col, smoothstep(0.18, 0.24, r));
          col *= 0.62 + 0.38 * smoothstep(0.42, -0.1, d.y); col = mix(col, vec3(1.0), 0.8 * (1.0 - smoothstep(0.08, 0.15, length(d.xy - vec2(0.16, 0.2)))));
          if (X.w > 0.5) col = skin * 0.72; ao = 0.95;
        } else if (vKind == ${KIND.hem}) {
          bool front = z < 0.0; float t = y, a = atan(x, z); vec3 cloth = skirt ? B.rgb : T.rgb; int m = skirt ? legMat : mat, pr = skirt ? legPrint : print;
          if (!skirt && open && front && ax < (opens == 4 ? 0.30 : opens == 2 ? 0.05 : 0.16) + (opens == 2 ? 0.05 : 0.2) * t) discard;
          if (top == 10 && !skirt) { if (!front) discard; cloth = U.rgb; pr = 0; }
          if (pr == 9 || pr == 13) cloth = mix(cloth, R.rgb, step(0.94, ax)); else if (pr == 19) cloth = abs(t - 0.45) < 0.16 ? vec3(0.86) : cloth; else if (pr > 0) cloth = pattern(pr, vec2(a * 0.17, 1.04 - t * 0.2), vec3(x * 0.17, 1.0 - t * 0.2, z * 0.17), cloth, R.rgb, U.rgb, seed);
          col = cloth; ao *= 1.0 - (0.08 - 0.08 * sin(a * (skirt ? 9.0 : 5.0) + seed * 9.0)) * smoothstep(0.0, 0.35, t); at1 = vec3(x * 2.2, t * 1.3 + seed, z * 2.2); deep.x = 1.0;
          if (rib && !skirt) { if (t > 0.66) col = (pr == 12 || sleeves == 2 ? R.rgb : col) * (0.72 + 0.22 * sin(a * 70.0) * seen(66.0)); } else col *= 1.0 - 0.3 * band(t, 0.90, 0.925);
          if (m == 4) { col *= 0.72 + 0.28 * abs(sin(t * 6.0)); spec = 0.06; } else if (m == 2) { spec = 0.20; tight = 14.0; } else if (m == 3) { spec = 0.05; tight = 8.0; } else if (m == 6) { col *= 0.6 + 0.7 * noise(vec3(a * 26.0, t * 16.0, seed), 150.0); deep = vec2(0.0); }
          if (!gl_FrontFacing) col *= 0.45;
        } else if (vKind == ${KIND.drape}) {
          float strand = hair == 7 || hair == 8 ? abs(x) : x;
          float n = noise(vec3(strand * 70.0, y * 3.0, seed), 140.0); col = H.rgb * (0.62 + 0.75 * n); bool plaits = hair == 9, rows = hair == 17, locs = hair == 18;
          if (row(20).a > 0.5) col = mix(col, row(20).rgb * (0.6 + 0.7 * n), smoothstep(0.35, 0.75, y));
          if (plaits || rows || locs) {
            float strandPhase = x * (locs ? 44.0 : 60.0);
            float ridge = abs(sin(strandPhase));
            float weave = sin(y * 83.0 + 2.1 * cos(strandPhase));
            col *= mix(0.38, 1.0, smoothstep(0.03, 0.85, ridge)) * (0.93 + (locs ? 0.03 : 0.13) * weave);
          }
          if (hair == 7 && abs(y - 0.21) < 0.035) col = vec3(0.09, 0.075, 0.08);
          if (hair == 20) col *= 0.9 + 0.12 * sin(y * 26.0 + x * 12.0);
          if (y > 0.965 && n * 0.035 + 0.965 < y && hair != 7 && hair != 8) discard; spec = 0.10; tight = 12.0; if (!gl_FrontFacing) col *= 0.5;
        } else if (vKind == ${KIND.peak}) { bool cop = hat == 3 || hat == 15; col = cop ? vec3(0.05) : hat == 10 ? C.rgb * (0.85 + 0.25 * noise(vPos * 160.0, 160.0)) : C.rgb * 0.85; if (hat == 1 && seed > 0.7) col = R.rgb * 0.9; spec = cop || hat == 8 ? 0.4 : 0.0; if (!gl_FrontFacing) col *= 0.6; }
        else if (vKind == ${KIND.glasses}) {
          // Frames are drawn round each lens, so clear glasses show the eyes. z tells lenses from arms.
          bool lens = z < 1.5, round = glasses == 3 || glasses == 5, clear = glasses == 2 || glasses == 5; vec2 q = vec2(x, y) * 2.0 - 1.0; float edge = round ? length(q) : glasses == 4 ? max(abs(q.x * (1.0 + 0.22 * q.y * -1.0)), length(q * vec2(0.86, 0.9))) : pow(pow(abs(q.x), 5.0) + pow(abs(q.y), 5.0), 0.2);
          if (lens && edge > 1.0) discard; bool rim = !lens || edge > (clear ? 0.80 : 0.88); vec3 wire = glasses >= 3 && glasses <= 5 ? vec3(0.62, 0.52, 0.30) : vec3(0.05);
          if (clear && !rim) discard; col = rim ? wire : glasses == 6 ? vec3(0.62, 0.40, 0.10) : vec3(0.03) + 0.05 * y; spec = 0.7; tight = 50.0;
        }
        else if (vKind == ${KIND.prop}) { bool wood = X.z > 1.5; col = wood ? vec3(0.62, 0.43, 0.22) : vec3(0.07, 0.07, 0.08); spec = wood ? 0.2 : 0.5; }
        else if (vKind == ${KIND.stick}) { col = V.z < 1.5 ? vec3(0.27, 0.15, 0.08) : V.z < 2.5 ? vec3(0.9) : vec3(0.75, 0.6, 0.38); if (V.z < 2.5 && x > 0.9) { col = vec3(0.9, 0.35, 0.10); glow = 1.0; } }
        else if (vKind == ${KIND.ear}) { col = unpack(row(21).w); spec = 0.8; tight = 40.0; }
        else if (vKind == ${KIND.crown}) {
          float t = y, a = atan(x, z);
          if (crownIs == 1) { // hair
            float curl = hair == 4 || hair == 15 || hair == 26 ? 1.0 : 0.0, st = curl > 0.5 ? noise(vec3(x * 9.0, t * 8.0, z * 9.0), 80.0) : noise(vec3(a * 26.0, t * 7.0, seed), 200.0); col = H.rgb * (0.55 + 0.85 * st); if (curl > 0.5) { at1 = vec3(x * 5.0, t * 5.0, z * 5.0); deep.x = 0.8; } spec = curl > 0.5 ? 0.0 : 0.08; tight = 14.0; ao = 0.62 + 0.38 * smoothstep(0.0, 0.35, t);
            if (row(20).a > 0.5) col = mix(col, row(20).rgb * (0.55 + 0.85 * st), hair == 12 ? 1.0 : smoothstep(0.35, 0.7, t)); if (t < 0.05 && st < 0.4 && hair != 11 && hair != 4) discard; if (gl_FrontFacing) col *= 0.5;
          } else if (crownIs == 3) { col = T.rgb; if (print == 4) col = pattern(4, vec2(a * 0.1, t), vec3(x, t, z) * 0.12, T.rgb, R.rgb, U.rgb, seed); if (mat == 4 || mat == 3) spec = 0.05; col *= 1.0 - 0.3 * band(t, 0.05, 0.08); at1 = vec3(x * 3.0, t * 4.0, z * 3.0) * 0.7; deep.x = 1.0; if (gl_FrontFacing) col *= 0.35; /* the crown is wound facing in, so what faces us from inside is the lining */ }
          else {
            col = C.rgb; float weave = noise(vec3(a * 40.0, t * 60.0, 1.0), 400.0); bool brim = t < 0.34;
            if (hat == ${HATS.indexOf('helmet')}) {
              spec = 0.32; tight = 24.0;
              float visor = max(abs(t - 0.418) - 0.085, z + 0.26);
              if (t < 0.205 || visor < 0.019) col = vec3(0.065);
              if (visor < 0.0) {
                col = mix(vec3(0.05, 0.08, 0.12), vec3(0.24, 0.34, 0.41), smoothstep(0.35, 0.49, t));
                spec = 0.64;
              } else if (abs(t - 0.61) < 0.019) col = T.rgb;
              if (abs(z + 0.12) < 0.087 && abs(t - 0.421) < 0.035) col = vec3(0.42);
              if (ax < 0.18 && z < 0.0 && abs(t - 0.254) < 0.021) col = vec3(0.045);
            }
            else if (hat == 5) { col *= 0.92 + 0.12 * weave; if (t > 0.34 && t < 0.56) col = vec3(0.07); } // fedora
            else if (hat == 6) { col *= 0.9 + 0.14 * weave; if (t > 0.34 && t < 0.47) { col = C.rgb * 0.35; if (z < -0.9) { col = vec3(0.75, 0.70, 0.55); spec = 0.6; } } }
            else if (hat == 8) { spec = 0.4; tight = 26.0; if (ax < 0.09 && t > 0.4 && t < 0.97) col *= 0.9; if (z < -0.86 && t > 0.42 && t < 0.62) col = vec3(0.92); } // hard hat
            else if (hat == 9 || hat == 10) { col *= 0.86 + 0.22 * weave; if (hat == 10 && seed > 0.4) col = mix(col, col * 0.6, step(0.5, fract(a * 5.0)) * 0.5 + step(0.5, fract(t * 7.0)) * 0.3); }
            else if (hat == 11) col *= 0.94 + 0.06 * sin(a * 16.0); else if (hat == 20) { col *= 0.8 + 0.2 * sin(a * 50.0); if (t < 0.45) col *= 0.82; } else if (hat == 19) { col *= 0.84 + 0.2 * weave; if (t > 0.34 && t < 0.5) col = R.rgb; }
            else if (hat == 18) { col = z > 0.25 ? vec3(0.10) : abs(t - 0.5) < 0.2 ? C.rgb : vec3(0.08); spec = 0.3; } else if (hat == 7) { if (V.w > 0.5) col = pattern(11, vec2(a * 0.1326, t * 0.3), vRef, C.rgb, vec3(0.06), U.rgb, seed); col *= 1.0 - 0.2 * band(t, 0.33, 0.36); }
            if (!gl_FrontFacing) col *= 0.55;
          }
        }
        else if (vKind == ${KIND.neck}) {
          float t = y, a = atan(x, z);
          if (nw == 8) { col = pattern(15, vec2(a * 0.09, t * 0.12), vRef, K.rgb, vec3(0.92), K.rgb, seed); at1 = vec3(a * 2.0, t * 2.0, seed); deep.x = 1.0; }
          else if (nw == 9) { col = K.rgb * (0.7 + 0.35 * noise(vec3(a * 6.0, t * 18.0, seed), 150.0)); at1 = vec3(a * 2.0, t * 3.0, seed); deep.x = 1.0; } else if (nw == 10) { col = K.rgb * (0.45 + 0.85 * noise(vec3(a * 26.0, t * 14.0, seed), 250.0)); }
          else if (nw == 11) { col = ax > 0.75 ? K.rgb : vec3(0.07); spec = 0.35; } else if (nw == 12) col = T.rgb * (0.78 + 0.22 * sin(a * 55.0) * seen(90.0)); else if (nw == 13) { col = T.rgb; at1 = vec3(a * 2.0, t * 1.6, seed); deep.x = 1.0; }
          else { col = V.x > 1.5 ? U.rgb : T.rgb; int pr = V.x > 1.5 ? 0 : print; if (pr > 0 && pr < 8 || pr == 11 || pr == 15) col = pattern(pr, vec2(a * 0.09, t * 0.05), vec3(x, t, z) * 0.1, T.rgb, R.rgb, U.rgb, seed); if (V.x < 1.5 && mat == 2) spec = 0.20; col *= t > 0.6 ? 1.06 : 0.94; col *= 1.0 - 0.18 * band(t, 0.93, 0.97); }
          if (!gl_FrontFacing) col *= 0.55;
        }
        else if (vKind == ${KIND.bag}) {
          col = row(18).rgb; vec3 p = vRef; int part = int(vInfo.y + 0.5);
          if (bag == 5 || bag == 7) { spec = 0.3; if (part == 2 && p.y > 0.55) col = vec3(0.16); } else if (bag == 4) { if (p.y > 0.6) col = part == 1 ? vec3(0.62, 0.62, 0.65) : vec3(0.75, 0.22, 0.10); }
          else { float f = max(abs(p.x), abs(p.z)); col *= 0.9 + 0.1 * noise(p * 9.0, 70.0); if (bag == 1) { if (abs(p.y + 0.1) < 0.03) col *= 0.45; if (p.z > 0.6 && p.y < -0.1 && abs(p.x) > 0.68 && abs(p.x) < 0.74) col *= 0.6; if (abs(p.y - 0.62) < 0.03) col = vec3(0.55); } else if (abs(p.y - 0.4) < 0.05) col = bag == 3 ? col * 0.6 : vec3(0.5); }
        }
        else {
          float ang = atan(ax, ${FACE.z.toFixed(4)} - z + 0.02), up = y - 1.568, sleeve = U.a; if (vKind == ${KIND.cuff}) arm = sleeve - (sleeve > 0.9 ? 0.18 : 0.16) * (1.0 - vInfo.y) - 0.002; bool head = y > 1.43 && arm < 0.0, front = z < -0.02, back = !front, limb = arm > -0.15;
          vec4 J = row(26); if (vKind == 0 && (dist < 11.0 && (arm > J.x + 0.016 && arm < sleeve - 0.012 || bottom == 3 && arm < -0.15 && arm > -0.45 && y > S.a + 0.060 && y < S.a + 0.080) || arm < -0.15 && J.y > 0.0 && y < J.y - 0.010 && y > J.y - 0.05)) discard; // a part of its own goes on from here
          isSkin = 1.0; vec4 gl = row(17);
          if (limb) { if ((ink & 1) > 0 && arm < 1.0 || (ink & 4) > 0 && arm > 1.02) col = inked(col, vec3(x, y, z), seed); }
          else if (y > 1.38 && y < 1.47 && (ink & 2) > 0 || y <= 1.42 && y > 1.1 && (ink & 16) > 0) col = inked(col, vec3(x, y, z), seed);
          if (head) {
            float a = atan(x, ${FACE.z.toFixed(4)} - z), v = (y - ${FACE.y0.toFixed(4)}) / ${(FACE.y1 - FACE.y0).toFixed(4)}, grain = noise(vec3(x, y, z) * 420.0, 420.0);
            if (abs(a) < 1.55 && v < 1.0 && v > 0.0) {
              vec4 f = textureLod(uFace, vec2(a / 3.14159 + 0.5, v), max(0.0, log2(dist * 0.28))), M = row(16), F = row(21); float shade = mix(1.0, f.r, smoothstep(1.55, 1.25, abs(a)) * smoothstep(0.0, 0.1, v));
              ao = min(ao + 0.25, 1.0) * mix(0.42, 1.0, shade);
              // Blood under the skin: cheeks, nose and lips run redder, eye sockets darker.
              float blush = exp(-pow(length(vec2((ax - 0.036) * 1.1, y - 1.528)) / 0.030, 2.0)) * 0.8 + 0.6 * exp(-pow(length(vec2(ax, y - 1.535)) / 0.014, 2.0)); col *= mix(vec3(1.0), vec3(1.05, 0.94, 0.92), min(1.0, blush));
              float socket = exp(-pow(length(vec2((ax - 0.030) * 0.8, up)) / 0.017, 2.0)); col *= 1.0 - (0.24 + 0.14 * Y.w) * socket;
              // Freckles, a mole, a scar and ink.
              if (F.x > 0.0) col *= 1.0 - 0.28 * F.x * smoothstep(0.60, 0.70, noise(vec3(x, y, z) * 330.0, 330.0)) * exp(-pow((y - 1.535) / 0.022, 2.0)) * smoothstep(0.075, 0.03, ax);
              if (seed > 0.62 && length(vec2(x - (seed - 0.8) * 0.16, y - 1.49 - seed * 0.03)) < 0.0017) col *= 0.42;
              if ((ink & 8) > 0) { vec2 q = vec2(x * sign(seed - 0.5) - 0.041, y - 1.541); if (length(q * vec2(1.4, 1.0)) < 0.0042 && q.y < 0.003) col *= 0.3; if (ax > 0.055 && y > 1.57) col = inked(col, vec3(x, y, z), seed); }
              if (abs(F.y) > 0.5) { vec2 q = vec2(x * F.y - 0.040, y - 1.535); float s = band(q.x + q.y * 0.35 + 0.002 * sin(q.y * 180.0), -0.0011, 0.0011) * step(abs(q.y), 0.030); col = mix(col, mix(col, vec3(0.80, 0.52, 0.48), 0.6) * 1.05, s); }
              if (M.a > 0.5) col = mix(col, M.rgb * mix(0.6, 1.0, dot(skin, vec3(0.4))), 0.55 * exp(-pow(length(vec2((ax - 0.031) * 0.75, up - 0.009)) / 0.0105, 4.0)));
              vec3 lip = L.a > 0.5 ? L.rgb * mix(0.55, 1.0, dot(skin, vec3(0.4))) : skin * vec3(0.84, 0.60, 0.58); col = mix(col, lip, f.g * 0.85); spec = mix(0.10, 0.25, f.g);
              col = mix(col, H.rgb * 0.75, f.b * (Y.w > 0.5 || A.a > 0.5 ? 0.55 : 0.85) * (0.75 + 0.35 * grain));
              float bs = E.a > 0.3 ? beardShape(int(Z.z + 0.5), ax, y - ${FACE.mouth.toFixed(4)}) : 1.0, stub = E.a > 0.3 ? 0.18 * (1.0 - bs) : 0.0;
              col = mix(col, H.rgb * (0.7 + 0.5 * grain), clamp(f.a * (E.a * bs + stub) * (0.65 + 0.7 * grain), 0.0, 0.94));
              // Lashes and the line where the lids meet.
              float lash = M.a > 0.5 ? 0.75 : 0.35; col *= 1.0 - lash * exp(-pow((length(vec2((ax - 0.029), (y - 1.568) * 1.9)) - 0.0145) / 0.0028, 2.0)) * step(0.0, up);
            }
            float h = up - hairline(ang, A.a) + (noise(vec3(ang * 28.0, up * 90.0, seed), 280.0) - 0.5) * 0.005; bool ear = ang > 1.35 && ang < 1.95 && ax > 0.077 && up < 0.034;
            if (hair == 21) h -= 0.034 * smoothstep(1.0, 0.0, ang) + 0.022 * exp(-pow((ang - 0.62) / 0.25, 2.0)); // receding
            if (hair > 0 && !ear) {
              float k = smoothstep(-0.003, 0.010, h), curl = hair == 4 || hair == 15 || hair == 26 ? 1.0 : 0.0, st = curl > 0.5 ? noise(vRef * 90.0, 90.0) : noise(vec3(ang * 34.0, up * 26.0, x * 60.0), 340.0);
              if (hair == 1) k *= 0.80; else if (hair == 2) k *= mix(0.70, 1.0, smoothstep(0.025, 0.07, up)); else if (hair == 10 || hair == 11 || hair == 12 || hair == 14 || hair == 23) k *= hair == 12 && ax > 0.022 ? 0.22 : mix(0.12, 1.0, smoothstep(0.0, 0.062, up)); else if (hair == 22) k *= 1.0 - smoothstep(0.070, 0.088, up) * 0.93;
              vec3 hc = H.rgb * (0.6 + 0.8 * st); if (hair == 9) hc *= mix(0.8, 0.45 + 0.55 * abs(sin(ang * 22.0)), seen(75.0)); if (hair == 17) { float r = mix(0.6, abs(sin(x * 210.0)), seen(67.0)); hc = mix(skin * 0.8, hc, smoothstep(0.15, 0.4, r)); hc *= 0.8 + 0.2 * sin(z * 300.0) * seen(48.0); } if (hair == 18) hc *= 0.5 + 0.5 * abs(sin(ang * 16.0));
              if (row(20).a > 0.5 && ax < 0.05 && up > 0.05) hc = mix(hc, row(20).rgb * (0.6 + 0.8 * st), 0.8);
              col = mix(col, hc, k); spec = mix(spec, curl > 0.5 || hair == 1 ? 0.0 : 0.09, k); tight = 12.0; isSkin *= 1.0 - k; if (curl > 0.5) { at1 = vRef * 45.0; deep.x = 0.8 * k; }
            }
            if (hat == 4 || hat == 14 || hat == 12) { float b = hat == 12 ? band(up - 0.022 * cos(ang), 0.026, 0.052) : band(up - 0.022 * cos(ang), hat == 14 ? 0.026 : 0.022, 0.062); vec3 hc = hat == 4 ? pattern(15, vec2(ang * 0.09, up), vRef, C.rgb, vec3(0.92), C.rgb, seed) : C.rgb * (0.85 + 0.3 * noise(vRef * 90.0, 90.0)); col = mix(col, hc, b); isSkin *= 1.0 - b; }
            else if (hat > 0 && hat < 16 || hat > 18) {
              float line = 0.052 - 0.03 * smoothstep(0.8, 2.2, ang), k = smoothstep(-0.0015, 0.0015, up - line - (hat > 4 && hat < 12 || hat > 18 ? 0.014 : 0.0)); vec3 hc = C.rgb;
              if (hat == 2) { hc *= 0.78 + 0.22 * sin(ang * 60.0) * seen(95.0); hc *= 1.0 - 0.25 * band(up - line, 0.026, 0.030); if (seed > 0.8) hc = mix(hc, R.rgb, band(up - line, 0.036, 0.052)); }
              else if (hat == 1 || hat == 16) { hc *= 1.0 - 0.3 * smoothstep(0.93, 1.0, abs(cos(ang * 3.0))) * near; bool face = V.w > 0.6 ? z > 0.0 : z < 0.0; if (face && ax < 0.019 && up > 0.066 && up < 0.092 && V.w < 0.6) hc = mix(hc, vec3(0.9), 0.75); }
              else if (hat == 13) { spec = 0.12; tight = 12.0; hc *= 0.88 + 0.12 * sin(ang * 14.0); if (ax < 0.002) hc *= 0.6; } // durag
              else if (hat == 3 || hat == 15) { if (up - line < 0.017) hc = vec3(0.04); if (z < 0.0 && length(vec2(ax, up - 0.082)) < 0.011) { hc = vec3(0.85, 0.68, 0.25); spec = 0.6; } if (hat == 15 && up > 0.076) hc = R.rgb; }
              col = mix(col, hc, k); isSkin *= 1.0 - k; if (k > 0.5) { deep = vec2(0.0); ao = 1.0; }
            } else if (hat == 16) { float line = 0.052 - 0.03 * smoothstep(0.8, 2.2, ang), k = smoothstep(-0.0015, 0.0015, up - line); vec3 hc = z < -0.02 ? vec3(0.90, 0.88, 0.82) : C.rgb * (0.65 + 0.35 * mix(0.3, step(0.45, fract(ang * 26.0)) * step(0.45, fract(up * 170.0)), seen(200.0))); if (z < 0.0 && ax < 0.026 && up > 0.066 && up < 0.096) hc = R.rgb; col = mix(col, hc, k); isSkin *= 1.0 - k; if (k > 0.5) { deep = vec2(0.0); ao = 1.0; } }
            if (row(19).a > 0.5) { float m = smoothstep(1.546, 1.543, y - 0.006 * cos(ang * 2.0)) * step(ang, 2.6); col = mix(col, pattern(15, vec2(ang * 0.09, y), vRef, row(19).rgb, vec3(0.9), skin, seed), m); isSkin *= 1.0 - m; }
          }
          // ---------- clothes
          bool bare = top == 1 || top == 28 || top == 24; float scoop = top == 1 ? 0.5 : bare ? 0.42 : 0.32;
          float neck = mix(Y.x + ax * scoop, bare ? 1.37 : 1.425, smoothstep(-0.075, 0.03, z)); if (top == 14) neck = 1.462;
          float waist = top == 1 || Y.y > 0.5 || front && open && ax < lapel + (1.04 - y) * 0.16 ? 1.0 : top == 10 && !(front && ax < 0.12) || Y.y > -0.7 ? 0.95 : 0.03 - Y.y;
          // Cut across the continuous rest surface. The arm weights change
          // abruptly at the shoulder and make a poor pattern for an armhole.
          float aa = clamp(foot * 0.68, 0.0009, 0.004);
          float armhole = mix(0.166, 0.156, A.a) - ax - 0.018 * smoothstep(1.31, 1.42, y);
          bool panel = sleeves != 0 && y > 1.17 && ax < 0.26;
          if (panel) limb = armhole < 0.0;
          bool tank = top == 1;
          if (tank) {
            float rise = smoothstep(0.0, mix(0.103, 0.094, A.a), ax);
            neck = mix(mix(1.306, 1.289, A.a), 1.370, smoothstep(-0.085, 0.022, z)) + 0.147 * rise;
            armhole = mix(0.138, 0.123, A.a) - ax + 0.053 * (1.0 - smoothstep(1.18, 1.32, y));
          }
          bool midriff = top == 27 || top == 28; bool covered = limb ? arm < sleeve : (y >= (midriff ? (top == 27 ? 1.10 : 1.17) : waist) && y < neck), leg = !limb && y < waist && y > (bareLeg ? (bottom == 13 ? 0.70 : bottom == 14 ? 0.32 : bottom == 5 ? 0.58 : 0.54) : S.a + (bottom == 3 && vKind == 0 && dist < 11.0 ? 0.061 : 0.0)) && arm > -0.45; // the leg shows inside the end of shorts
          if (tank && y > 1.15 && !head && arm < 0.15) {
            covered = min(neck - y, armhole) > -aa;
            if (covered) limb = false;
          } else if (bare && !limb && ax > 0.115 + (1.36 - y) * 0.25 && y > 1.2 && top != 24) covered = false;
          float cut = 0.0; // distance from the nearest opening, for the shadow and seam there
          bool boot = arm < -0.45; limb = limb && !boot; if (boot && !(shoe == 5 && y > 0.030) || !limb && y < Z.y && y < 0.6) {
            bool sole = y < (shoe == 2 || shoe == 7 ? 0.032 : shoe == 4 ? 0.006 : 0.024); vec3 s = S.rgb; float toe = smoothstep(-0.17, -0.18, z); isSkin = 0.0; ao = max(ao, 0.75); spec = 0.12;
            if (shoe == 4 && y > 0.036 && z < -0.05 && z > -0.185 && y > 0.034 + (z + 0.185) * 0.05) { col = skin; isSkin = 1.0; } // a pump leaves the top of the foot bare
            else if (sole) col = shoe == 0 || shoe == 3 ? (dot(s, vec3(1.0)) > 2.0 ? vec3(0.72) : seed > 0.4 ? vec3(0.82) : vec3(0.09)) : shoe == 2 ? vec3(0.22, 0.15, 0.09) : vec3(0.06);
            else {
              col = s; if (shoe == 1 || shoe == 4 || shoe >= 6) { spec = 0.22; tight = 16.0; }
              bool laces = z < -0.10 && ax > 0.155 && ax < 0.203; if (shoe == 0 || shoe == 1 || shoe == 3) { if (laces) col *= 0.82 + 0.18 * step(0.5, fract(z * 75.0)); }
              if (shoe == 0) { if (z > -0.10 && z < -0.02 && abs(y - 0.055 - (z + 0.06) * 0.5) < 0.008) col = R.rgb; if (toe > 0.5 && seed > 0.6) col = mix(col, vec3(0.85), 0.7); }
              if (shoe == 2 || shoe == 7 || shoe == 3) { if (z < -0.06 && y > 0.07 && abs(ax - mix(0.18, 0.165, y * 2.0)) < 0.02) col = mix(col, shoe == 7 ? vec3(0.02) : vec3(0.75, 0.62, 0.35), step(0.55, fract(y * 42.0 + ax * 6.0))); if (y > Z.y - 0.016 && shoe == 2) col = s * 0.55; }
              if (shoe == 6) { col = mix(col, s * 1.6 + 0.04, 0.5 * step(0.62, sin(y * 90.0 + abs(ax - 0.17) * 220.0) * step(0.1, y))); } if (shoe == 5) { if (z < -0.12 && z > -0.17) col = s; else col = s * 0.8; }
              if (shoe == 8 && abs(z + 0.13) < 0.012 && y > 0.05) col = vec3(0.75, 0.62, 0.3);
            }
          }
          else if (leg || covered) {
          // What is printed on it, worked out once for trousers and tops. A second call of \`pattern\` adds seconds to the start-up on Windows.
          vec3 q3 = vec3(x, y, z); float cx = mix(0.18, 0.105, clamp((y - 0.08) / 0.8, 0.0, 1.0)), out1 = ax - cx; bool plainArm = limb && sleeves > 0;
          int pk = 0; vec2 pw = vec2(out1, y); vec3 pa = B.rgb;
          if (leg) { if (top != 25) pk = legPrint; }
          else { pa = T.rgb; pw = limb ? vec2(z * 1.2, arm * 0.42) : vec2(x, y); if (!plainArm && (print < 8 || print == 11 || print > 14 && print < 18)) pk = print; }
          vec3 printed = pk > 0 ? pattern(pk, pw, q3, pa, R.rgb, U.rgb, seed) : pa;
          if (leg) {
            isSkin = 0.0; float w = noise(vec3(x * 16.0, y * 9.0 + seed, z * 16.0), 16.0), knee = exp(-pow((y - 0.49) / 0.09, 2.0)), hemK = smoothstep(0.32, 0.06, y) * (bareLeg || bottom == 6 || bottom == 9 ? 0.0 : 1.0); bool long_ = S.a < 0.2;
            col = top == 25 ? T.rgb : printed;
            at1 = vec3(x * 7.0, y * 7.0 + x * 1.6 + seed, z * 7.0); at2 = vec3(x * 8.0, y * 16.0 + z * 4.0, z * 8.0 + seed); deep = vec2(0.8, 0.8 * (hemK + knee * 0.6 + exp(-pow((y - 0.86) / 0.05, 2.0)) * 0.7));
            if (legMat == 5 && top != 25) { col *= 0.86 + 0.28 * (noise(vec3(x, y, z) * 260.0, 260.0) - 0.5) + 0.14 + 0.06; col = mix(col, col * 1.35 + 0.05, (knee * 0.5 + smoothstep(0.86, 0.68, y) * smoothstep(0.42, 0.6, y) * 0.6) * (front ? 1.0 : 0.35)); if (front && y > 0.86) { float p = y - (0.955 - (ax - 0.07) * 0.55); col *= 1.0 - 0.45 * band(p, -0.004, 0.002) * step(0.07, ax); if (ax < 0.006) col *= 0.7; } if (back && y > 0.80 && y < 0.90 && ax > 0.045 && ax < 0.125) col *= 1.0 - 0.3 * (1.0 - band(ax, 0.05, 0.12) * band(y, 0.806, 0.893)); }
            if (legMat == 2) { spec = 0.20; tight = 14.0; } if (legMat == 3 && bottom != 6) { spec = 0.05; tight = 8.0; }
            if ((bottom == 2 || bottom == 7) && front) col *= 1.0 + 0.16 * band(abs(ax - cx + 0.004), -1.0, 0.004) * near;
            if ((bottom == 8 || bottom == 16) && out1 > 0.012 && abs(z - 0.02) < 0.052) { float p = band(y, 0.52, 0.64); col *= 1.0 - 0.28 * p * (1.0 - band(y, 0.528, 0.606)) - 0.12 * p; } // cargo pockets
            if (!bareLeg && y < S.a + 0.031) col *= 0.88;
            if (top == 25) col *= 1.0 - 0.12 * smoothstep(0.944, 0.966, y);
            if (bottom == 16) col *= 1.0 - 0.14 * knee * smoothstep(0.02, 0.08, -z);
            if (bottom == 10 && out1 > 0.0 && abs((z + 0.012) / max(out1, 0.01)) < 0.26) col = R.rgb; if (bottom == 9 && y < S.a + 0.03) col *= 0.75 + 0.15 * sin(atan(x - cx, z) * 40.0) * seen(90.0);
            if (print == 19 && (abs(y - 0.36) < 0.022)) col = vec3(0.88, 0.88, 0.74);
            col *= 1.0 - 0.35 * band(y, S.a, S.a + 0.008);
            if (y > 0.965 && waist > 0.99 && top != 25) { bool belt = !bareLeg && bottom != 6 && bottom != 9 && bottom != 10; col = bag == 5 || bag == 7 ? vec3(0.045) : belt ? mix(vec3(0.10, 0.07, 0.05), S.rgb * 0.6, 0.4) : col * 0.85; spec = 0.15; if (front && ax < 0.02 && belt) { col = bag == 5 ? vec3(0.4) : vec3(0.62, 0.58, 0.48); spec = 0.6; } }
            if (bag == 4 && y > 0.955 && y < 1.0) col = vec3(0.36, 0.22, 0.11);
          } else {
            isSkin = 0.0; vec3 base = limb && sleeves == 1 ? U.rgb : limb && sleeves == 2 ? R.rgb : T.rgb; col = base;
            float elbow = limb ? exp(-pow((arm - 0.5) / 0.1, 2.0)) : 0.0; at1 = vec3(x * 7.0, y * 7.0 + x * 1.6 + seed, z * 7.0); at2 = vec3(x * 9.0, y * 16.0 - ax * 4.0, z * 9.0); deep = vec2(1.0, 0.16 + 0.72 * elbow + 0.30 * smoothstep(1.23, 1.38, y) + (limb ? 0.0 : smoothstep(1.12, 1.0, y) * 0.6));
            cut = limb ? sleeve - arm : neck - y; vec2 tx = front ? vec2(-x, y) : vec2(x, y);
            // The pattern of the cloth.
            if (pk > 0) col = printed;
            else if (print == 8 && front && !limb && ax < 0.075 && y > 1.13 && y < 1.27) { float g = noise(vec3(x * 60.0, y * 60.0, seed * 50.0), 60.0), e = 0.04 + foot * 25.0, r = length(vec2(x, y - 1.20)); col = mix(col, R.rgb, (seed > 0.5 ? smoothstep(0.5 - e, 0.5 + e, g) * step(r, 0.066) : max(band(r, 0.045, 0.058), smoothstep(0.55 - e, 0.55 + e, g) * step(r, 0.045))) * 0.9); }
            else if (print == 9 && !limb) { float s = 0.074, n = count(W); col = mix(col, R.rgb, text((tx - vec2(-n * s * 0.5 + s * 0.1, 1.12)) / vec2(s, 0.115), W, true)); if (ax > 0.125) col = R.rgb; }
            else if (print == 10 && !limb) { float n = count(W), s = !front ? 0.031 : n > 4.5 ? 0.0115 : 0.017; vec2 o = front ? vec2(0.074, 1.232) : vec2(0.0, 1.205); col = mix(col, R.rgb, text((tx - vec2(o.x - n * s * 0.5 + s * 0.12, o.y)) / vec2(s, front ? s * 1.6 : 0.052), W, false)); }
            else if (print == 12 && (limb ? arm < 0.22 : y > 1.25)) col = R.rgb; else if (print == 13 && (limb ? abs(z - 0.02 - (arm > 0.55 ? (arm - 0.55) * 0.36 : 0.0)) < 0.017 : ax > 0.128)) col = R.rgb;
            else if (print == 14 && !limb) { float s = 0.05; if (front && x < 0.0) col = mix(col, R.rgb, text((tx - vec2(0.045, 1.20)) / vec2(s, 0.055), vec4(mod(W.x, 32.0), 0.0, 0.0, 0.0), false)); if (!front) { float n = count(W), t = 0.031; col = mix(col, R.rgb, text((tx - vec2(-n * t * 0.5, 1.235)) / vec2(t, 0.05), W, false)); } }
            else if (print == 18 && back && !limb) { vec2 p = vec2(x, y - 1.18); float r = length(p * vec2(1.0, 0.92)), n = count(W), t = 0.034; if (r < 0.072) col = R.rgb * step(0.12, abs(r - 0.062) * 20.0); if (r < 0.052) { vec2 e = vec2(abs(p.x), p.y); col = e.x < 0.040 && e.y > -0.02 || e.x < 0.026 && e.y > -0.045 ? R.rgb : col; if (length(e - vec2(0.018, 0.006)) < 0.011 || length(e * vec2(1.6, 1.0) - vec2(0.0, -0.012)) < 0.006 || e.y < -0.024 && fract(p.x * 90.0) < 0.25) col = T.rgb * 0.5; } col = mix(col, R.rgb, text((tx - vec2(-n * t * 0.5, 1.268)) / vec2(t, 0.045), W, false)); }
            else if (print == 19) {
              float stripe = limb ? abs(0.53 * (ax - 0.25) - 0.85 * (y - 1.195)) - 0.027
                                  : min(abs(y - 1.10) - 0.022, abs(ax - 0.0825) - 0.0125);
              float tape = 1.0 - smoothstep(-aa, aa, stripe);
              col = mix(col, vec3(0.90, 0.90, 0.74), tape);
              spec = 0.2 * tape;
            }
            if (panel && abs(armhole) < 0.012 && pk == 0 && (print == 0 || print == 19)) {
              vec3 sleeveColor = sleeves == 1 ? U.rgb : R.rgb;
              col = mix(sleeveColor, T.rgb, smoothstep(-aa, aa, armhole));
              col *= 0.79 + 0.21 * smoothstep(0.004, 0.010, abs(armhole));
            }
            // What it is made of.
            if (mat == 1) { deep.y *= 0.4; col *= 0.97 + 0.07 * sin((limb ? z * 420.0 : atan(x, z) * 75.0)) * seen(75.0); if (top == 13 && seed > 0.5 && !limb) col *= 1.0 - 0.16 * step(0.6, abs(sin(ax * 95.0 + sin(y * 120.0) * 0.6))) * seen(35.0); }
            else if (mat == 2) { spec = 0.20; tight = 14.0; deep *= 1.2; } else if (mat == 3) { spec = 0.05; tight = 8.0; } else if (mat == 4) { col *= 0.70 + 0.34 * abs(sin((limb ? arm * 9.0 : y * 13.0) * 1.5708)); spec = 0.07; tight = 9.0; deep = vec2(0.0); }
            else if (mat == 5) { col *= 0.90 + 0.24 * (noise(vec3(x, y, z) * 260.0, 260.0) - 0.5) + 0.12; if (!limb && abs(y - 1.27) < 0.002) col *= 1.3; } else if (mat == 6) { float n = noise(vec3(x * 70.0, y * 30.0, z * 70.0), 70.0); col *= 0.45 + 0.95 * n; deep = vec2(0.0); } else if (mat == 7) col *= 0.94 + 0.10 * noise(vec3(x, y, z) * 210.0, 210.0);
            if (top == 0 || top == 27 || top == 24) col *= 1.0 - 0.18 * band(cut, 0.012, 0.016); if (top == 24 && cut < 0.012) col = R.rgb;
            // Pockets, buttons and zips.
            if (!limb && front) {
              if (pockets == 1 && x > 0.045 && x < 0.105 && y > 1.19 && y < 1.265) col *= 0.93 - 0.2 * (1.0 - band(x, 0.048, 0.102) * band(y, 1.193, 1.255));
              if (pockets == 2 && ax > 0.045 && ax < 0.108 && y > 1.19 && y < 1.272) col *= 0.95 - 0.28 * (1.0 - band(ax, 0.048, 0.105) * band(y, 1.193, 1.252));
              if (pockets == 3 && y < 1.13 && ax < 0.115) col *= 1.0 - 0.4 * band(ax - (1.13 - y) * 0.2, 0.082, 0.088);
              if (pockets == 4 && ax > 0.08 && y < 1.13) col *= 1.0 - 0.4 * band(ax + (y - 1.08) * 0.5, 0.100, 0.105);
              if (top == 3 && ax > 0.022 && ax < 0.028 && y > 1.27) col = U.rgb;
              float edge = open ? ax - lapel : ax;
              if (!open) {
                if (closes == 1) { col *= 1.0 - 0.25 * band(x, 0.010, 0.013); if (ax < 0.005 && fract(y * 13.0) < 0.12) col = mix(col, vec3(0.9), 0.7); } else if (closes == 2 && ax < 0.004) col = vec3(0.55);
                else if (closes == 3 && y > 1.24) { col *= 1.0 - 0.3 * band(ax, 0.012, 0.015); if (ax < 0.004 && fract(y * 26.0) < 0.2) col = vec3(0.88); } else if (closes == 4) { col *= 1.0 - 0.25 * band(x - 0.055, 0.0, 0.003); if (abs(ax - 0.045) < 0.006 && fract(y * 14.0) < 0.17) { col = top == 33 ? vec3(0.15) : mat == 7 ? vec3(0.66, 0.55, 0.28) : vec3(0.15); spec = 0.5; } }
              } else if (edge > 0.0 && edge < 0.007) { if (closes == 2 || closes == 5) { col = vec3(0.62); spec = 0.5; } else if (closes == 1) { if (fract(y * 16.0) < 0.16) { col = mat == 5 ? vec3(0.72, 0.6, 0.35) : vec3(0.85); } } }
              if (closes == 5 && ax > 0.05 && ax < 0.10 && y < 1.2) { if (abs(y - 1.14 - (ax - 0.05) * 0.5) < 0.0035) col = vec3(0.6); }
            }
            if ((closes == 1 || closes == 3) && !limb && !open && cut < 0.028) col *= 1.0 - 0.3 * band(cut, 0.028, 0.032);
            if (rib && (limb ? sleeve - arm < 0.05 : y < waist + 0.045 || cut < 0.018)) { vec3 r = sleeves == 2 || print == 12 ? mix(R.rgb, T.rgb, mix(0.5, step(0.5, fract((limb ? arm * 40.0 : y * 70.0))), seen(70.0))) : col; col = r * (0.74 + 0.2 * sin((limb ? z * 500.0 : atan(x, z) * 90.0)) * seen(90.0)); }
            // Aprons, bibs, braces and badges.
            if (top == 10 && !limb && front && y < 1.27 && ax < 0.12) col = U.rgb * 0.95; if (top == 10 && !limb && y > 1.2 && ax > 0.055 && ax < 0.075) col = U.rgb * 0.85;
            if (top == 36) { bool bib = !limb && (front ? y < 1.25 && ax < 0.095 : y < 1.10), strap = !limb && y > 1.08 && abs(ax - 0.078 + (front ? 0.0 : (y - 1.1) * 0.1)) < 0.014; if (bib || strap) { col = B.rgb * (0.9 + 0.2 * noise(q3 * 260.0, 260.0)); if (strap && front && abs(y - 1.235) < 0.008) { col = vec3(0.72, 0.6, 0.35); spec = 0.5; } if (bib && front && ax < 0.045 && y > 1.13 && y < 1.21) col *= 0.88; } else col = T.rgb; }
            if (top == 35 && !limb && abs(ax - (front ? 0.076 : 0.076 - (y - 1.0) * 0.15)) < 0.011) col = R.rgb;
            // A club wears its patch on the chest as well as the back.
            if ((top == ${TOPS.indexOf('kutte')} || top == ${TOPS.indexOf('kutteshirt')}) && print == 18 && front && !limb) { float p = length(vec2(ax - 0.098, y - 1.235)); if (p < 0.024) col = p > 0.017 || p < 0.008 ? R.rgb : T.rgb * 0.5; }
            if (top == 8 || top == ${TOPS.indexOf('deputy')}) { vec2 sp = vec2(x + 0.072, y - 1.252); bool badge = top == 8 ? length(vec2(sp.x, sp.y * 0.85)) < 0.017 : length(sp) < mix(0.013, 0.031, abs(fract(atan(sp.x, sp.y) * 0.795775) - 0.5) * 2.0); if (front && !limb && badge) { col = vec3(0.86, 0.70, 0.28); spec = 0.7; } if (front && !limb && x > 0.05 && x < 0.095 && abs(y - 1.262) < 0.006) { col = vec3(0.86, 0.70, 0.28); } if (front && !limb && ax < 0.017 && y > 1.06 && nw == 1) col = U.rgb; if (limb && abs(arm - 0.19) < 0.07) { float p = length(vec2((arm - 0.19) * 0.5, z - 0.02)); if (p < 0.033) col = vec3(0.75, 0.62, 0.25); } if (!limb && front && x > 0.094 && x < 0.120 && y > 1.305 && y < 1.35) col = vec3(0.05); }
            if (open && !limb && front) {
              if (ax < lapel) {
                col = U.rgb; spec = 0.0; deep *= vec2(0.7, 0.0); ao *= 0.75 + 0.25 * smoothstep(0.0, 0.03, lapel - ax); if (cut < 0.004 && !shirt) col = U.rgb * 0.8; if (shirt && ax < 0.004 && fract(y * 13.0) < 0.12) col *= 0.8;
              } else if (opens == 1 && ax < lapel + 0.034 && y > 1.12) { col *= 1.0 - 0.45 * band(ax - lapel, 0.028, 0.034) + 0.08; if (print == 5) col = T.rgb * 1.05; }
            }
            if (!limb && (shirt || closes == 1 || top == 25)) {
              float collar = y - 1.305 - abs(ax - 0.068) * 1.6;
              if (front && y > 1.295 && collar > 0.0 && ax > 0.025 && ax < 0.104)
                col *= mix(0.69, 1.13, smoothstep(0.0, 0.014, collar));
            }
            // Round the neck, painted on: ties, chains and cords.
            if (tank) {
              float inset = min(neck - y, armhole);
              float cloth = smoothstep(-aa, aa, inset);
              col = mix(skin, col * (0.78 + 0.22 * smoothstep(0.008, 0.012, inset)), cloth);
              isSkin = 1.0 - cloth;
              deep *= cloth;
            } else {
              ao *= 0.72 + 0.28 * smoothstep(0.0, 0.02, cut);
              float border = limb ? (sleeve > 0.9 ? 0.062 : 0.031) : 0.018;
              if (!rib && cut < border) col *= mix(0.86, 1.0, smoothstep(border - 0.006, border, cut));
            }
          }
          } else if (!head && y < 0.16 && shoe != 4 && shoe != 5 && !limb) { col = shoe == 1 || shoe == 8 ? vec3(0.07) : vec3(0.78); isSkin = 0.0; } else if (!head) { ao *= 1.0 - 0.35 * smoothstep(0.03, 0.0, limb ? (sleeve > 0.0 ? arm - sleeve : 1.0) : y - neck); spec = 0.07; if (limb && arm > 1.32) col = mix(col, col * vec3(1.08, 0.94, 0.92), 0.6); }
          // ---------- over the clothes: ties, chains, straps, gloves and watches
          if (!limb && !head || !limb && y < 1.45) {
            float lz = y - 1.425; bool vis = !(open && ax > lapel && y < 1.40) || nw >= 5 && nw <= 7;
            if (front) {
              if (nw == 1 && ax < 0.010 + max(0.0, 1.36 - y) * 0.055 - max(0.0, 1.13 - y) * 0.4 && y < 1.412 && y > 1.06 && vis) { col = K.rgb * (seed > 0.6 ? 0.75 + 0.4 * step(0.6, fract((x + y) * 38.0)) : 1.0); if (y > 1.385) col = K.rgb * 0.85; isSkin = 0.0; spec = 0.15; }
              if (nw == 2 && abs(y - 1.405) < 0.004 + ax * 0.42 && ax < 0.036) { col = ax < 0.006 ? K.rgb * 0.7 : K.rgb; isSkin = 0.0; spec = 0.2; }
              if (nw == 3 && (ax < 0.0035 + 0.0 || abs(ax - (y - 1.19) * 0.16) < 0.0028) && y > 1.22 && y < 1.40) { col = vec3(0.05); isSkin = 0.0; } if (nw == 3 && length(vec2(ax, y - 1.375)) < 0.011) { col = K.rgb; spec = 0.8; isSkin = 0.0; }
              if (nw == 4 && y > 1.15) { if (abs(ax - (y - 1.165) * 0.32) < 0.0036) { col = K.rgb; isSkin = 0.0; } if (ax < 0.026 && y < 1.215) { col = y > 1.195 ? K.rgb : vec3(0.92); if (ax < 0.010 && y < 1.19 && y > 1.165) col = skin * 0.8; isSkin = 0.0; } }
              float drop = nw == 6 ? 1.225 : nw == 7 ? 1.255 : nw == 14 ? 1.345 : 1.30, r = abs(length(vec2(ax * 1.05, max(0.0, y - drop) * 0.52 - 0.075) ) - 0.075), wide = nw == 6 ? 0.0062 : nw == 14 ? 0.0048 : 0.0030;
              if ((nw >= 5 && nw <= 7 || nw == 14) && y < 1.415) { if (r < wide && y > drop - 0.004) { float link = 0.62 + 0.55 * step(0.45, fract(atan(ax, y - drop - 0.14) * (nw == 6 ? 18.0 : 30.0))); col = K.rgb * link; spec = 0.9; tight = 24.0; isSkin = 0.0; deep = vec2(0.0); } if (nw == 7 && ax < 0.011 && abs(y - drop + 0.006) < 0.015 || nw == 6 && length(vec2(ax, y - drop + 0.012)) < 0.019) { col = K.rgb * (1.05 - 0.5 * step(0.6, noise(vec3(x, y, 0.0) * 240.0, 240.0))); spec = 0.9; isSkin = 0.0; deep = vec2(0.0); } }
            }
            // J.z selects the detective's belt clip or chain. Use the same cloth coordinates as ties.
            if (J.z > 0.5 && y > 0.90 && y < 1.42) {
              bool chain = J.z > 1.5;
              vec2 p = vec2(abs(x + (chain ? 0.0 : 0.069)), y - (chain ? 1.198 : J.w));
              if (!chain && abs(p.y) < 0.022) { col = vec3(0.11, 0.082, 0.061); isSkin = 0.0; }
              if (front) {
                float linkEdge = abs(p.x - (p.y - 0.027) * 0.41);
                if (chain && p.y > 0.028 && linkEdge < 0.007) {
                  col = linkEdge > 0.0045 ? vec3(0.16, 0.12, 0.08) : vec3(0.94, 0.81, 0.52) * (0.69 + 0.48 * step(0.48, fract(p.y * 88.0)));
                  spec = 0.8; isSkin = 0.0; deep = vec2(0.0);
                }
                // Pointed leather holder, raised brass edge, navy seal and a bright top bar.
                float rim = max(max(p.x, p.y - 0.007), max(0.64 * p.x - p.y - 0.012, p.x + p.y - 0.034));
                if (rim < 0.045) {
                  col = rim > 0.037 ? vec3(0.08, 0.065, 0.05) : rim > 0.031 ? vec3(1.0, 0.87, 0.47) : vec3(0.91, 0.59, 0.13);
                  if (abs(p.y - 0.021) < 0.004 && p.x < 0.022) col = vec3(1.0, 0.94, 0.68);
                  float seal = length(vec2(p.x, p.y + 0.005));
                  if (seal < 0.016) col = seal < 0.008 ? vec3(1.0, 0.85, 0.42) : vec3(0.09, 0.15, 0.25);
                  spec = 0.55; isSkin = 0.0; deep = vec2(0.0);
                }
              }
            }
            if (y > 0.99) {
              if (bag == 1 && abs(ax - 0.088) < 0.018 && y > (front ? 1.10 : 1.24) && y < 1.41) { col = row(18).rgb * 0.75; isSkin = 0.0; }
              if ((bag == 2 || bag == 3) && abs((front ? x : -x) * 0.85 + (y - 1.21) * 0.62) < 0.014 && y < 1.41) { col = row(18).rgb * 0.7; isSkin = 0.0; }
              if (bag == 7 && ax > 0.10 && y > 1.24 && y < 1.40 && front && abs(ax - 0.112) < 0.010) { col = row(18).rgb; isSkin = 0.0; }
            }
          }
          if (limb) {
            if (gl.a > 0.5 && arm > 0.985) { col = gl.rgb * (0.85 + 0.25 * noise(vRef * 90.0, 90.0)); isSkin = 0.0; spec = 0.2; }
            float w = row(21).z; if (w > 0.5 && vKind != ${KIND.cuff} && x < 0.0 && arm > 0.935 && arm < 0.985) { col = unpack(w); spec = 0.8; isSkin = 0.0; if (arm > 0.945 && arm < 0.975 && z > -0.165) col = vec3(0.04); }
          }
          if (isSkin > 0.5) col *= 0.96 + 0.08 * noise(vRef * 55.0, 55.0);
        }
        // ---------- light: the same sky and lamps as the city, with creases from the cloth
        vec3 n = normalize(vN); if (!gl_FrontFacing) n = -n;
        if (near > 0.01 && deep.x + deep.y > 0.0) {
          float slope = folds(at1) * deep.x * seen(10.0) + folds(at2) * deep.y * seen(16.0);
          vec3 tangent = vFoldAxis - n * dot(n, vFoldAxis);
          n = normalize(n - tangent * (0.115 * slope * near));
        }
        vec3 sun = normalize(vec3(0.42, 0.78, 0.46)), fill = normalize(vec3(-0.5, 0.35, -0.7)); float k = dot(n, sun), wrap = max(0.0, k * 0.72 + 0.28), sky = 0.5 + 0.5 * n.y;
        vec3 lit = vec3(0.40 + 0.20 * sky + 0.62 * wrap + 0.14 * max(0.0, dot(n, fill)));
        lit += isSkin * vec3(0.055, 0.008, 0.0) * smoothstep(-0.5, 0.15, k) * smoothstep(0.75, 0.1, k); // light bleeding through skin at the edge of shadow
        float ndv = max(0.0, dot(n, view)); vec3 h1 = normalize(sun + view); float gloss = spec * (pow(max(0.0, dot(n, h1)), tight) + 0.35 * pow(1.0 - ndv, 4.0));
        vec3 light = lightAt(vPos, normalize(n + vec3(0.0, 0.6, 0.0)), glow); vec3 c = (col * lit * mix(0.35, 1.0, ao) + gloss) * light;
        float f = clamp(dist / uFogFar, 0.0, 1.0); frag = vec4(mix(c, haze(-view), f * f), 1.0);
      }`,
  });
}
export function shadowMaterial() {
  return new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, uniforms,
    vertexShader: 'out vec2 vUv; out float vDist; void main() { vec4 v = modelViewMatrix * instanceMatrix * vec4(position, 1.0); vUv = uv; vDist = length(v.xyz); gl_Position = projectionMatrix * v; }',
    fragmentShader: 'in vec2 vUv; in float vDist; uniform float uFogFar; out vec4 frag; void main() { float r = length(vUv - 0.5) * 2.0; frag = vec4(0.0, 0.0, 0.0, 0.5 * smoothstep(1.0, 0.15, r) * max(0.0, 1.0 - vDist / uFogFar * 1.6)); }' });
}
