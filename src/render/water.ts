import * as THREE from 'three';
import { HAZE } from './light';
import { uniforms } from './psx';
import { layer } from './textures';
import { SEA, type Strip } from '../world/city';

/**
 * Moving water. The city's builders note where water lies and what stands in it, and this draws all of it with one small
 * shader of its own. Nothing is rebuilt while the game runs: the swell, the drift and the foam all come from a clock.
 */
export const waterUniforms = {
  uClock: { value: 0 },
  /** How rough every stretch of water is: 1 on a fair day. Weather can turn it up. */
  uRoughness: { value: 1 },
  /** 1 leaves out ripples, lamp streaks and ragged foam, for slower computers. */
  uSimple: { value: 0 },
};

/** How choppy a body of water is by its nature. */
export const CALM = 0.45, OPEN = 1.25;
/** Size of a square of the surface, of a mesh, and of a cell of the map of how far off the land is. */
const CELL = 4, CHUNK = 80, TEXEL = 1;
/** How many lights can throw a streak at once, and how close to water one has to stand. */
const GLINTS = 10, NEAR_WATER = 14;

type Pt = readonly [number, number];
interface Pool { pts: Pt[]; rough: number; box: Strip }
export interface Glint { x: number; y: number; z: number; color: number }

const boxOf = (pts: Pt[]): Strip => ({ x0: Math.min(...pts.map(p => p[0])), x1: Math.max(...pts.map(p => p[0])), z0: Math.min(...pts.map(p => p[1])), z1: Math.max(...pts.map(p => p[1])) });

export class Waters {
  private pools: Pool[] = []; private solids: Strip[] = []; private lights: Glint[] = [];
  private mats: THREE.ShaderMaterial[] = []; private lit: Glint[] = []; private at = new THREE.Vector2(1e9, 1e9);

  constructor(private level = SEA) {}
  /** A stretch of open water. */
  add(s: Strip, rough = CALM) { this.shape([[s.x0, s.z0], [s.x1, s.z0], [s.x1, s.z1], [s.x0, s.z1]], rough); }
  /** Water with a shore of any shape, such as a lake. */
  shape(pts: Pt[], rough = CALM) { this.pools.push({ pts, rough, box: boxOf(pts) }); }
  /** Something that stands in the water, or lies over it at its own level: a pile, a bridge support, a hull, the quay. Foam gathers round it. */
  solid(x0: number, z0: number, x1: number, z1: number) { this.solids.push({ x0: Math.min(x0, x1), x1: Math.max(x0, x1), z0: Math.min(z0, z1), z1: Math.max(z0, z1) }); }
  /** A lamp that may show in the water. */
  light(x: number, y: number, z: number, color = 0xffb860) { this.lights.push({ x, y, z, color }); }

  /** The meshes of everything noted so far. */
  build(): THREE.Mesh[] {
    if (!this.pools.length) return [];
    const all = boxOf(this.pools.flatMap(p => [[p.box.x0, p.box.z0], [p.box.x1, p.box.z1]] as Pt[]));
    const { tex, area } = shoreMap(all, this.pools, this.solids);
    const mat = waterMaterial(tex, area); this.mats.push(mat);
    this.lit = this.lights.filter(l => this.pools.some(p => l.x > p.box.x0 - NEAR_WATER && l.x < p.box.x1 + NEAR_WATER && l.z > p.box.z0 - NEAR_WATER && l.z < p.box.z1 + NEAR_WATER));

    // Squares are cut on the same lines everywhere, so that neighbouring stretches share their corners and the swell cannot open a seam.
    const chunks = new Map<string, { pos: number[]; rough: number[] }>();
    for (const pool of this.pools) {
      const { box } = pool;
      for (let i = Math.floor(box.x0 / CELL); i * CELL < box.x1; i++) for (let j = Math.floor(box.z0 / CELL); j * CELL < box.z1; j++) {
        const piece = clip(pool.pts, i * CELL, j * CELL, (i + 1) * CELL, (j + 1) * CELL);
        if (piece.length < 3) continue;
        const key = `${Math.floor((i * CELL) / CHUNK)},${Math.floor((j * CELL) / CHUNK)}`;
        let c = chunks.get(key); if (!c) chunks.set(key, (c = { pos: [], rough: [] }));
        for (const t of THREE.ShapeUtils.triangulateShape(piece.map(p => new THREE.Vector2(p[0], p[1])), [])) {
          let [a, b, d] = t.map(n => piece[n]);
          // Every triangle faces up.
          if ((b[0] - a[0]) * (d[1] - a[1]) - (b[1] - a[1]) * (d[0] - a[0]) > 0) [b, d] = [d, b];
          for (const p of [a, b, d]) { c.pos.push(p[0], this.level, p[1]); c.rough.push(pool.rough); }
        }
      }
    }
    return [...chunks.values()].map(c => {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(c.pos, 3));
      g.setAttribute('aRough', new THREE.Float32BufferAttribute(c.rough, 1));
      g.computeBoundingSphere(); g.boundingSphere!.radius += 1;
      // Drawn after everything solid, so that no time goes on water that is behind something.
      const m = new THREE.Mesh(g, mat); m.matrixAutoUpdate = false; m.name = 'water'; m.renderOrder = 1;
      g.computeBoundingBox(); const b = g.boundingBox!; m.userData.seen = { x0: b.min.x, x1: b.max.x, z0: b.min.z, z1: b.max.z };
      return m;
    });
  }

  /** Lets go of what `build` made, apart from the meshes' own shapes. */
  dispose() { for (const m of this.mats) { (m.uniforms.uDist.value as THREE.Texture).dispose(); m.dispose(); } this.mats = []; }

  /** Once a frame: moves the clock on and picks the lamps whose streaks can be seen from here. */
  update(eye: { x: number; z: number }) {
    waterUniforms.uClock.value = (performance.now() / 1000) % 3600;
    if (!this.mats.length || Math.hypot(eye.x - this.at.x, eye.z - this.at.y) < 0.75) return;
    this.at.set(eye.x, eye.z);
    const near = this.lit.map(l => ({ l, d: Math.hypot(l.x - eye.x, l.z - eye.z) })).sort((a, b) => a.d - b.d), last = near[GLINTS]?.d ?? 1e4;
    for (const mat of this.mats) {
      const at = mat.uniforms.uGlint.value as THREE.Vector4[], hue = mat.uniforms.uGlintHue.value as THREE.Color[];
      // Lamps fade in as they join the nearest few, so none of them pops.
      at.forEach((v, i) => { const n = near[i]; if (n) { v.set(n.l.x, n.l.y, n.l.z, Math.min(1, Math.max(0, (last - n.d) / 8))); hue[i].setHex(n.l.color); } else v.set(0, 0, 0, 0); });
    }
  }
}

/** The part of a shape inside a square. */
function clip(pts: Pt[], x0: number, z0: number, x1: number, z1: number): Pt[] {
  let out: Pt[] = pts;
  for (const [axis, at, dir] of [[0, x0, 1], [0, x1, -1], [1, z0, 1], [1, z1, -1]] as const) {
    const next: Pt[] = [];
    out.forEach((p, k) => {
      const q = out[(k + 1) % out.length], a = (p[axis] - at) * dir, b = (q[axis] - at) * dir;
      if (a >= 0) next.push(p);
      if ((a > 0 && b < 0) || (a < 0 && b > 0)) { const t = a / (a - b); next.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]); }
    });
    out = next; if (!out.length) break;
  }
  return out;
}

/** A picture from above of how far each spot of water is from anything solid, up to 16 m. The colour, the foam and the swell all go by it. */
function shoreMap(all: Strip, pools: Pool[], solids: Strip[]) {
  const w = Math.min(2048, Math.ceil((all.x1 - all.x0) / TEXEL)), h = Math.min(2048, Math.ceil((all.z1 - all.z0) / TEXEL));
  const sx = (all.x1 - all.x0) / w, sz = (all.z1 - all.z0) / h, d = new Uint8Array(w * h);
  for (const { pts, box } of pools) {
    for (let j = Math.max(0, Math.floor((box.z0 - all.z0) / sz)); j < Math.min(h, Math.ceil((box.z1 - all.z0) / sz)); j++) {
      const z = all.z0 + (j + 0.5) * sz, cuts: number[] = [];
      pts.forEach((p, k) => { const q = pts[(k + 1) % pts.length]; if (p[1] > z !== q[1] > z) cuts.push(p[0] + ((z - p[1]) / (q[1] - p[1])) * (q[0] - p[0])); });
      cuts.sort((a, b) => a - b);
      for (let k = 0; k + 1 < cuts.length; k += 2) d.fill(255, j * w + Math.max(0, Math.round((cuts[k] - all.x0) / sx)), j * w + Math.min(w, Math.round((cuts[k + 1] - all.x0) / sx)));
    }
  }
  for (const s of solids) {
    const i0 = Math.max(0, Math.floor((s.x0 - all.x0) / sx)), i1 = Math.min(w, Math.ceil((s.x1 - all.x0) / sx));
    for (let j = Math.max(0, Math.floor((s.z0 - all.z0) / sz)); j < Math.min(h, Math.ceil((s.z1 - all.z0) / sz)); j++) if (i1 > i0) d.fill(0, j * w + i0, j * w + i1);
  }
  // Two sweeps, each cell taking the shortest way on from its neighbours. A step straight is 16, so 255 is 16 m.
  const near = (n: number, m: number, step: number) => { if (d[m] + step < d[n]) d[n] = d[m] + step; };
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const n = j * w + i; if (!d[n]) continue; if (i) near(n, n - 1, 16); if (j) { near(n, n - w, 16); if (i) near(n, n - w - 1, 23); if (i < w - 1) near(n, n - w + 1, 23); } }
  for (let j = h - 1; j >= 0; j--) for (let i = w - 1; i >= 0; i--) { const n = j * w + i; if (!d[n]) continue; if (i < w - 1) near(n, n + 1, 16); if (j < h - 1) { near(n, n + w, 16); if (i) near(n, n + w - 1, 23); if (i < w - 1) near(n, n + w + 1, 23); } }
  const tex = new THREE.DataTexture(d, w, h, THREE.RedFormat, THREE.UnsignedByteType);
  tex.magFilter = tex.minFilter = THREE.LinearFilter; tex.unpackAlignment = 1; tex.needsUpdate = true;
  return { tex, area: new THREE.Vector4(all.x0, all.z0, 1 / (all.x1 - all.x0), 1 / (all.z1 - all.z0)) };
}

function waterMaterial(dist: THREE.Texture, area: THREE.Vector4): THREE.ShaderMaterial {
  const { uTex, uGrid, uAmbient, uFog, uFogFar, uNight, uZenith, uSun, uSunCol } = uniforms;
  const own = {
    uDist: { value: dist }, uArea: { value: area }, uLayer: { value: layer('water') },
    uGlint: { value: Array.from({ length: GLINTS }, () => new THREE.Vector4()) }, uGlintHue: { value: Array.from({ length: GLINTS }, () => new THREE.Color()) },
  };
  return new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3, uniforms: { uTex, uGrid, uAmbient, uFog, uFogFar, uNight, uZenith, uSun, uSunCol, ...waterUniforms, ...own },
    vertexShader: /* glsl */ `
      in float aRough;
      uniform vec2 uGrid; uniform float uClock, uRoughness; uniform sampler2D uDist; uniform vec4 uArea;
      out vec3 vWorld; out float vRough;
      void main() {
        vec3 w = position; float t = uClock, off = texture(uDist, (w.xz - uArea.xy) * uArea.zw).r * 16.0;
        vRough = aRough * uRoughness;
        // The swell dies away at the banks, so the surface never parts from them.
        float swell = sin(dot(w.xz, vec2(0.31, 0.17)) + t * 1.1) + 0.6 * sin(dot(w.xz, vec2(-0.13, 0.41)) + t * 1.7);
        w.y += swell * min(0.16, 0.065 * vRough) * smoothstep(0.5, 6.0, off);
        vWorld = w;
        vec4 p = projectionMatrix * viewMatrix * vec4(w, 1.0);
        if (p.w > 0.0) p.xy = floor(p.xy / p.w * uGrid + 0.5) / uGrid * p.w;
        gl_Position = p;
      }`,
    fragmentShader: /* glsl */ `
      precision highp sampler2DArray;
      uniform sampler2DArray uTex; uniform float uLayer, uClock, uNight, uFogFar, uSimple; uniform vec3 uAmbient; uniform sampler2D uDist; uniform vec4 uArea;
      uniform vec4 uGlint[${GLINTS}]; uniform vec3 uGlintHue[${GLINTS}];
      ${HAZE}
      in vec3 vWorld; in float vRough; out vec4 frag;
      float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
      void main() {
        float t = uClock, rough = clamp(vRough, 0.2, 2.5);
        // Everything drawn on the surface goes by squares a quarter of a metre wide, for big soft-edged texels.
        vec2 q = (floor(vWorld.xz * 4.0) + 0.5) / 4.0;
        // The map measures from the middle of a cell, half a metre short of the edge.
        float off = max(0.0, texture(uDist, (q - uArea.xy) * uArea.zw).r * 16.0 - 0.5);
        float a = texture(uTex, vec3(q / 9.0 + t * vec2(0.020, 0.008), uLayer)).g;
        if (uSimple > 0.5) { // colour by depth, a drifting pattern, the sky and a plain line of foam
          vec3 s = mix(vec3(0.25, 0.37, 0.31), vec3(0.055, 0.135, 0.20), smoothstep(0.5, 11.0, off)) * (0.55 + a * 1.9) * (uAmbient * 0.85 + uSunCol * 0.45) + vec3(0.008, 0.020, 0.036) * uNight;
          vec3 way = normalize(vWorld - cameraPosition);
          s = mix(s, haze(vec3(way.x, -way.y, way.z)) * 0.92, 0.10 + 0.62 * pow(1.0 - clamp(-way.y, 0.0, 1.0), 3.0));
          s = mix(s, vec3(0.74, 0.80, 0.77) * (uAmbient * 0.8 + uSunCol * 0.4 + 0.06), step(off, 0.6) * 0.7);
          float gone = clamp(length(vWorld - cameraPosition) / uFogFar, 0.0, 1.0);
          frag = vec4(mix(s, haze(way), gone * gone), 1.0); return;
        }
        float b = texture(uTex, vec3(q.yx / 13.0 - t * vec2(0.012, 0.015), uLayer)).g;

        // The slope of the ripples.
        vec2 slope = vec2(0.0);
        const vec2 K[3] = vec2[3](vec2(1.9, 0.7), vec2(-0.8, 2.6), vec2(3.3, -2.1));
        for (int i = 0; i < 3; i++) slope += K[i] * cos(dot(q, K[i]) + t * (1.3 + float(i) * 0.55) + (a - b) * 9.0) * (0.022 - float(i) * 0.005);
        vec3 facet = normalize(cross(dFdx(vWorld), dFdy(vWorld))); if (facet.y < 0.0) facet = -facet;
        vec3 n = normalize(facet + vec3(-slope.x, 0.0, -slope.y) * (0.35 + rough * 0.75));

        // Green-brown in the shallows, blue-black out in the deep, in bands broken up by a checker.
        float deep = smoothstep(0.5, 11.0, off), dit = mod(floor(q.x * 4.0) + floor(q.y * 4.0), 2.0);
        deep = floor(deep * 5.0 + dit * 0.5) / 5.0;
        vec3 body = mix(vec3(0.25, 0.37, 0.31), vec3(0.055, 0.135, 0.20), deep) * (0.55 + (a + b) * 0.95);
        body *= uAmbient * 0.85 + uSunCol * 0.45;
        body += vec3(0.008, 0.020, 0.036) * uNight; // a little left over from the sky and the town, so the night is not a black hole
        body *= mix(0.62, 1.0, smoothstep(0.6, 2.2, off)); // wet and dark along the edge

        vec3 view = normalize(vWorld - cameraPosition), r = reflect(view, n); r.y = abs(r.y);
        float graze = pow(1.0 - clamp(-view.y, 0.0, 1.0), 3.0);
        vec3 c = mix(body, haze(r) * 0.92, 0.10 + 0.62 * graze);
        c *= 1.0 + (slope.x + slope.y) * 0.9 + (facet.x + facet.z) * 1.6;
        c += uSunCol * step(0.5, pow(max(0.0, dot(r, uSun)), 90.0) * (0.4 + a * 2.0)) * 0.55;

        // Lamps: a long broken streak from the far bank towards whoever is looking.
        if (uNight > 0.01) {
          // Looked at from high overhead a lamp hardly shows.
          float steep = 1.0 - 0.85 * smoothstep(0.3, 0.6, -view.y);
          vec2 rh = normalize(r.xz); float wobble = (slope.x - slope.y) * 1.7 + (a - b) * 1.4;
          for (int i = 0; i < ${GLINTS}; i++) {
            vec4 lamp = uGlint[i]; if (lamp.w <= 0.0) continue;
            vec3 l = lamp.xyz - vWorld; float far = max(0.5, length(l.xz)); vec2 h = l.xz / far;
            // Most lamps do nothing for most spots, which are let off the sums.
            bool toward = dot(rh, h) > 0.0; if (far > 110.0 || (!toward && far > 14.0)) continue;
            float glow = exp(-far * far / 45.0) * 0.22;
            if (toward) {
              float side = (abs(rh.x * h.y - rh.y * h.x) * far + wobble * 0.55) / (0.75 + far * 0.022), up = r.y / max(0.05, length(r.xz)) - l.y / far;
              glow += exp(-side * side * 1.8) * exp(-up * up * 7.0) * (0.75 + 1.1 * step(0.0, sin(far * 4.0 + t * 2.0 + a * 40.0)));
            }
            c += uGlintHue[i] * glow * steep * lamp.w * uNight * max(0.0, 1.0 - far / 110.0);
          }
        }

        // Foam: a ragged lip that washes in and out against whatever is solid, and a broken second line outside it.
        float grain = hash(floor(vWorld.xz * 4.0) + floor(t * 1.6 + hash(floor(vWorld.xz * 2.0)) * 3.0));
        float wash = sin(t * 1.25 + q.x * 0.55 + q.y * 0.8);
        float lip = step(off + grain * 0.8 + (a - 0.3) * 1.2, 1.05 + wash * 0.35 * rough);
        float line = step(abs(off - 2.1 - wash * 0.6), 0.3) * step(0.55, grain) * clamp(rough, 0.3, 1.0);
        float crest = step(1.05, rough) * step(0.985, grain) * step(0.3, a) * deep;
        c = mix(c, vec3(0.74, 0.80, 0.77) * (uAmbient * 0.8 + uSunCol * 0.4 + 0.06), clamp(lip * 0.85 + line * 0.55 + crest * 0.6, 0.0, 1.0));

        float dist = length(vWorld - cameraPosition), f = clamp(dist / uFogFar, 0.0, 1.0);
        frag = vec4(mix(c, haze((vWorld - cameraPosition) / dist), f * f), 1.0);
      }`,
  });
}
