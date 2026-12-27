import * as THREE from 'three';
import { Rng } from '../core/rng';
import type { City } from '../world/city';
import { PLANTS, wilds, hillCover, type Hillside, type Plant, type PlantKind } from '../world/wilds';
import { HAZE, LIGHT } from './light';
import { uniforms } from './psx';

/**
 * Hillside and county grass and bushes: flat pixel pictures that turn to face the camera about the upright, all drawn in one
 * call. Only those near the player are handed to the card, and they thin away with distance so that none of them pops.
 */
/** Fully there up to `NEAR` metres and gone at `FAR`. */
export const NEAR = 34, FAR = 52;
/** The most drawn at once, and how far the player walks before they are picked again. */
export const MOST = 14000, STEP = 6;
/** How many things lying about can be kept clear of growth at once. */
const CLEAR = 8;
const CELL = 16, S = 32;
/** The city's light without the one part that only a pixel can work out, for use on corners. */
const VERTEX_LIGHT = LIGHT.replace(/vec3 facing\(vec3 w\) \{[^}]*\}/, '');
const TINTS = [0xffffff, 0xe4f0d0, 0xd0dcb0, 0xf4e4b8, 0xc8d8c0, 0xe8d8a8].map(c => new THREE.Color(c));

/** Paints one plant, root at the bottom middle. */
function paint(kind: PlantKind, g: CanvasRenderingContext2D, rng: Rng) {
  const dot = (x: number, y: number, c: string, w = 1, h = 1) => { g.fillStyle = c; g.fillRect(Math.round(x), Math.round(y), w, h); };
  /** A blade or stalk from the ground that bends as it goes up. */
  const blade = (x: number, tall: number, lean: number, c: string, tip = c, wide = 2) => { for (let i = 0; i < tall; i++) { const k = i / tall; dot(x + lean * k * k, S - 1 - i, k > 0.72 ? tip : c, k < 0.5 ? wide : 1); } return { x: x + lean, y: S - tall }; };
  const leaf = (x: number, y: number, r: number, c: string) => { for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) if (i * i + j * j * 2 <= r * r + 1) dot(x + i, y + j, c); };
  const tuft = (n: number, tall: [number, number], dark: string[], light: string, spread = 12) => { for (let i = 0; i < n; i++) blade(16 + rng.range(-spread, spread) * 0.6, rng.range(tall[0], tall[1]), rng.range(-7, 7), rng.pick(dark), light); };
  /** A mass of small leaves, darker underneath. */
  const mass = (n: number, rx: number, ry: number, cols: [string, string, string]) => { for (let i = 0; i < n; i++) { const a = rng.range(0, Math.PI * 2), d = Math.sqrt(rng.next()), x = 16 + Math.cos(a) * d * rx, y = S - ry - 1 + Math.sin(a) * d * ry; leaf(x, y, rng.int(1, 2), y > S - ry * 0.8 ? cols[0] : rng.chance(0.3) ? cols[2] : cols[1]); } };
  switch (kind) {
    case 'grass': tuft(17, [10, 24], ['#4f6a2c', '#5d7a32', '#6c8a38'], '#9cb456'); break;
    case 'meadow': tuft(14, [16, 31], ['#56702e', '#688436', '#7a9440'], '#b0c064'); for (let i = 0; i < 5; i++) dot(rng.range(7, 24), rng.range(2, 12), '#c8c078', 2, 3); break;
    case 'dry': tuft(18, [14, 31], ['#8a7a3c', '#a08c48', '#b49c54'], '#d8c47c'); break;
    case 'weed': for (let i = 0; i < 7; i++) { const at = blade(16 + rng.range(-5, 5), rng.range(7, 20), rng.range(-9, 9), '#4a6428', '#4a6428', 1); leaf(at.x, at.y, rng.int(2, 4), rng.pick(['#5c8030', '#709438', '#48682c'])); } tuft(6, [5, 10], ['#5d7a32'], '#86a048'); break;
    case 'daisy': tuft(9, [7, 15], ['#4f6a2c', '#688436'], '#8ca448'); for (let i = 0; i < 6; i++) { const at = blade(16 + rng.range(-8, 8), rng.range(14, 28), rng.range(-5, 5), '#5d7a32', '#5d7a32', 1), petal = rng.chance(0.5) ? '#e8e4d8' : '#e0b838'; dot(at.x - 1, at.y, petal, 3); dot(at.x, at.y - 1, petal, 1, 3); dot(at.x, at.y, '#a86820'); } break;
    case 'thistle': for (let i = 0; i < 4; i++) { const x = 16 + rng.range(-5, 5), at = blade(x, rng.range(19, 29), rng.range(-4, 4), '#56663c', '#64744a'); for (let k = 0; k < 3; k++) { const y = S - 4 - k * 6; dot(x + (k % 2 ? 1 : -4), y, '#6c7c50', 4); dot(x + (k % 2 ? 4 : -6), y - 1, '#6c7c50', 2); } leaf(at.x, at.y + 1, 2, '#7a5478'); dot(at.x - 1, at.y - 2, '#a474a0', 3, 2); } break;
    case 'fern': for (let i = 0; i < 9; i++) { const side = i % 2 ? 1 : -1, long = rng.range(10, 16), up = rng.range(8, 25), c = rng.pick(['#3c5c2a', '#4c7030', '#5c8438']); for (let k = 0; k <= long; k++) { const u = k / long, x = 16 + side * k * rng.range(0.85, 1), y = S - 1 - up * Math.sin(u * Math.PI * 0.62); dot(x, y, c, 1, 2); if (k % 2 === 0 && k > 1) { const n = Math.max(1, Math.round(4 * (1 - u))); dot(x, y - n, c, 1, n); dot(x + side, y + 2, c, 1, n); } } } break;
    case 'bush': for (let i = 0; i < 5; i++) blade(16 + rng.range(-6, 6), rng.range(8, 14), rng.range(-5, 5), '#4a3824'); mass(95, 13, 13, ['#2e4420', '#46642a', '#668434']); break;
    case 'berry': for (let i = 0; i < 5; i++) blade(16 + rng.range(-6, 6), rng.range(8, 16), rng.range(-7, 7), '#54402a'); mass(75, 13, 12, ['#34461e', '#52682a', '#76883a']); for (let i = 0; i < 11; i++) dot(rng.range(6, 25), rng.range(10, 26), rng.pick(['#a82c28', '#c04030', '#54284c']), 2, 2); break;
    case 'reed': for (let i = 0; i < 9; i++) { const at = blade(16 + rng.range(-7, 7), rng.range(19, 31), rng.range(-4, 4), '#6a7438', '#a09850', 1); if (i < 4) dot(at.x - 1, at.y + 2, '#6c4424', 3, 6); } tuft(6, [8, 16], ['#56702e'], '#90a050', 9); break;
  }
}

/** One picture to a layer. Clear pixels take the colour round them, so that the smaller copies don't go dark at the edges. */
function pictures(): THREE.DataArrayTexture {
  const data = new Uint8Array(S * S * 4 * PLANTS.length), cv = document.createElement('canvas'); cv.width = cv.height = S;
  const g = cv.getContext('2d', { willReadFrequently: true })!;
  PLANTS.forEach((kind, n) => {
    g.clearRect(0, 0, S, S); paint(kind, g, new Rng(7300 + n)); const px = g.getImageData(0, 0, S, S).data;
    let r = 0, gr = 0, b = 0, count = 0; for (let i = 0; i < px.length; i += 4) if (px[i + 3] > 100) { r += px[i]; gr += px[i + 1]; b += px[i + 2]; count++; }
    for (let i = 0; i < px.length; i += 4) if (px[i + 3] <= 100) { px[i] = r / (count || 1); px[i + 1] = gr / (count || 1); px[i + 2] = b / (count || 1); px[i + 3] = 0; } else px[i + 3] = 255;
    data.set(px, n * S * S * 4);
  });
  const t = new THREE.DataArrayTexture(data, S, S, PLANTS.length);
  t.magFilter = THREE.NearestFilter; t.minFilter = THREE.NearestMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true;
  return t;
}

function material(tex: THREE.Texture, clear: THREE.Vector3[]): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3, uniforms: { ...uniforms, uPlants: { value: tex }, uClear: { value: clear } }, side: THREE.DoubleSide,
    vertexShader: /* glsl */ `
      in vec4 aAt; // where its root is, and which picture
      in vec4 aLook; // width (less than nothing when mirrored), height and tint
      in float aShade; // the blue of its tint
      precision highp sampler2D;
      uniform vec2 uGrid; uniform vec3 uClear[${CLEAR}]; ${VERTEX_LIGHT}
      out vec2 vUv; out vec3 vCol; out vec3 vWorld; out float vDist; out float vKeep; flat out float vKind;
      void main() {
        vec2 to = cameraPosition.xz - aAt.xz; float far = length(to);
        // Square on to the camera and upright, whichever way the player looks.
        vec2 side = vec2(to.y, -to.x) / max(far, 0.001);
        float low = 1.0; for (int i = 0; i < ${CLEAR}; i++) low = min(low, mix(0.12, 1.0, smoothstep(0.7, 1.6, distance(aAt.xz, uClear[i].xz))));
        vKeep = 1.0 - smoothstep(${NEAR}.0, ${FAR}.0, far);
        vec3 w = aAt.xyz + vec3(side.x * position.x * abs(aLook.x), position.y * aLook.y * low, side.y * position.x * abs(aLook.x));
        vUv = vec2(aLook.x < 0.0 ? 0.5 - position.x : 0.5 + position.x, 1.0 - position.y); vKind = aAt.w; vWorld = w; // Lit at the corners, four times a plant, which costs far less than at every pixel. The roots sit in their own shade.
        vCol = vec3(aLook.z, aLook.w, aShade) * lightAt(w, vec3(0.0, 0.8, 0.0), 0.0) * (0.78 + 0.3 * position.y);
        vec4 mv = viewMatrix * vec4(w, 1.0); vDist = length(mv.xyz); vec4 p = projectionMatrix * mv;
        if (p.w > 0.0) p.xy = floor(p.xy / p.w * uGrid + 0.5) / uGrid * p.w;
        gl_Position = vKeep <= 0.0 ? vec4(2.0, 2.0, 2.0, 1.0) : p;
      }`,
    fragmentShader: /* glsl */ `
      precision highp sampler2DArray;
      uniform sampler2DArray uPlants; uniform float uFogFar; ${HAZE}
      in vec2 vUv; in vec3 vCol; in vec3 vWorld; in float vDist; in float vKeep; flat in float vKind;
      out vec4 frag;
      const float B[16] = float[16](0.,8.,2.,10.,12.,4.,14.,6.,3.,11.,1.,9.,15.,7.,13.,5.);
      void main() {
        vec4 t = texture(uPlants, vec3(vUv, vKind));
        ivec2 q = ivec2(gl_FragCoord.xy) & 3;
        if (t.a < 0.45 || vKeep < (B[q.x + q.y * 4] + 0.5) / 16.0) discard;
        vec3 c = t.rgb * vCol;
        float f = clamp(vDist / uFogFar, 0.0, 1.0);
        frag = vec4(mix(c, haze((vWorld - cameraPosition) / vDist), f * f), 1.0);
      }`,
  });
}

export class WildView {
  readonly mesh: THREE.Mesh; private geo = new THREE.InstancedBufferGeometry(); private cells = new Map<number, Plant[]>(); private x = Infinity; private z = Infinity;
  private at = new THREE.InstancedBufferAttribute(new Float32Array(MOST * 4), 4); private look = new THREE.InstancedBufferAttribute(new Float32Array(MOST * 4), 4); private shade = new THREE.InstancedBufferAttribute(new Float32Array(MOST), 1);
  private clear = Array.from({ length: CLEAR }, () => new THREE.Vector3(0, -99, 0));
  /** How many there are altogether, and how many the last picking took. */
  total = 0; drawn = 0;
  private planted = new Set<Hillside>();

  private add(all: Plant[]) {
    this.total += all.length;
    for (const p of all) {
      const k = key(Math.floor(p.x / CELL), Math.floor(p.z / CELL)), c = this.cells.get(k);
      if (c) c.push(p); else this.cells.set(k, [p]);
    }
  }

  constructor(city: City, private hills: readonly Hillside[] = []) {
    this.add(wilds(city));
    this.geo.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, 0, 0, 0.5, 0, 0, 0.5, 1, 0, -0.5, 1, 0], 3)); this.geo.setIndex([0, 1, 2, 0, 2, 3]);
    for (const [name, a] of [['aAt', this.at], ['aLook', this.look], ['aShade', this.shade]] as const) { a.setUsage(THREE.DynamicDrawUsage); this.geo.setAttribute(name, a); }
    this.geo.instanceCount = 0;
    this.mesh = new THREE.Mesh(this.geo, material(this.total || hills.length ? pictures() : new THREE.Texture(), this.clear)); this.mesh.frustumCulled = false; this.mesh.matrixAutoUpdate = false; this.mesh.visible = false;
  }
  /** `away` is whether the eye is out of town. `lying` is what the player may be looking for on the ground. */
  update(eye: { x: number; z: number }, away: boolean, lying: readonly { x: number; z: number }[] = []) {
    if (!away && !this.hills.length) { this.mesh.visible = false; return; }
    this.mesh.visible = this.drawn > 0;
    const near = lying.map(q => ({ q, d: (q.x - eye.x) ** 2 + (q.z - eye.z) ** 2 })).sort((a, b) => a.d - b.d);
    this.clear.forEach((v, i) => { const n = near[i]; if (n) v.set(n.q.x, 0, n.q.z); else v.set(1e6, 0, 1e6); });
    if (Math.hypot(eye.x - this.x, eye.z - this.z) < STEP) return; this.x = eye.x; this.z = eye.z;
    // Far enough past where they fade out that none is missing before the next picking.
    const reach = FAR + STEP, at = this.at.array as Float32Array, look = this.look.array as Float32Array, shade = this.shade.array as Float32Array, span = Math.ceil(reach / CELL), ci = Math.floor(eye.x / CELL), cj = Math.floor(eye.z / CELL);
    // The county appends slopes on its first visit. Only seed a patch when
    // it can contribute to this same instance buffer, including from town.
    if (this.planted.size < this.hills.length) for (const patch of this.hills) {
      const s = patch.bounds;
      if (eye.x < s.x0-reach || eye.x > s.x1+reach || eye.z < s.z0-reach || eye.z > s.z1+reach || this.planted.has(patch)) continue;
      this.add(hillCover(patch));
      this.planted.add(patch);
    }
    // Nearest cells first, so that if there are ever too many it is the furthest that go without.
    const found: { d: number; list: Plant[] }[] = [];
    for (let i = ci - span; i <= ci + span; i++) for (let j = cj - span; j <= cj + span; j++) { const list = this.cells.get(key(i, j)); if (list) found.push({ d: Math.hypot((i + 0.5) * CELL - eye.x, (j + 0.5) * CELL - eye.z), list }); }
    let n = 0;
    for (const { list } of found.sort((a, b) => a.d - b.d)) for (const p of list) {
      if (n >= MOST || (p.x - eye.x) ** 2 + (p.z - eye.z) ** 2 > reach * reach) continue;
      const t = TINTS[Math.floor(p.tint * TINTS.length) % TINTS.length];
      at.set([p.x, p.y, p.z, PLANTS.indexOf(p.kind)], n * 4); const k = 0.88 + 0.24 * ((p.tint * 37) % 1); look.set([p.flip ? -p.w : p.w, p.h, t.r * k, t.g * k], n * 4); shade[n] = t.b * k; n++;
    }
    this.drawn = this.geo.instanceCount = n;
    this.mesh.visible = n > 0;
    for (const a of [this.at, this.look, this.shade]) { a.clearUpdateRanges(); a.addUpdateRange(0, n * a.itemSize); a.needsUpdate = true; }
  }
 
}
const key = (i: number, j: number) => i * 4096 + j;
