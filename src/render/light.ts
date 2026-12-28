import * as THREE from 'three';
import type { City } from '../world/city';

/** How many ceiling lamps can shape the light of the rooms round the player at once. */
export const ROOM_LAMPS = 10;
/** How many closed businesses can have their lights off at once. */
export const DARK = 24;
/** Everything that lights the city. Each material shares these, so they are set once a frame. */
export const lightUniforms = {
  /** Which way the sun is, and its colour. Black when it is down. */
  uSun: { value: new THREE.Vector3(0.4, 0.8, 0.45) }, uSunCol: { value: new THREE.Color(0, 0, 0) },
  /** Colour of the sky overhead. The horizon is `uFog`. */
  uZenith: { value: new THREE.Color(0.3, 0.4, 0.5) },
  /** Daylight without direction, for signs and other flat things. */
  uDay: { value: new THREE.Color(1, 1, 1) },
  /** 0 to 1, how much of the sky the weather has closed over. */
  uCloud: { value: 0 },
  uShade: { value: null as THREE.DepthTexture | null }, uShadeM: { value: new THREE.Matrix4() }, uShadeOn: { value: 0 },
  /** The street lamp nearest to each spot, seen from above, and the area the picture covers: x, z, 1 / width, 1 / depth. */
  uLamps: { value: null as THREE.DataTexture | null }, uLampArea: { value: new THREE.Vector4(0, 0, 0, 0) },
  /** Ceiling lamps near the player: x, y, z and strength. */
  /** Businesses with the lights off: the floor they cover as x0, z0, x1, z1, and from how high to how high. */
  uDark: { value: Array.from({ length: DARK }, () => new THREE.Vector4()) }, uDarkY: { value: Array.from({ length: DARK }, () => new THREE.Vector2()) }, uDarkN: { value: 0 },
  uDarkBox: { value: new THREE.Vector4(0, 0, -1, -1) }, uDarkMaxY: { value: -1e9 },
  uRoom: { value: Array.from({ length: ROOM_LAMPS }, () => new THREE.Vector4(0, -99, 0, 0)) }, uRoomOn: { value: 0 }, uRoofY: { value: 0 }, /** How far below itself a ceiling lamp still shines. */ uTall: { value: 3.7 },
};

/**
 * Shader side of the light. Needs uAmbient, uFog, uNight, uLot and uSlant declared as well, which `LIGHT` does.
 * `haze` is the sky behind a point, so that distant things fade into exactly what is behind them.
 */
export const HAZE = /* glsl */ `
  uniform vec3 uFog, uZenith, uSun, uSunCol;
  vec3 haze(vec3 dir) { return mix(uFog, uZenith, smoothstep(0.04, 0.62, dir.y)) + uSunCol * pow(max(0.0, dot(dir, uSun)), 7.0) * 0.22; }`;
export const LIGHT = /* glsl */ `
  precision highp sampler2DShadow;
  uniform vec3 uAmbient; uniform float uNight, uShadeOn, uRoomOn, uRoofY, uTall; uniform mat4 uShadeM; uniform sampler2DShadow uShade; uniform sampler2D uLamps;
  uniform vec4 uLampArea, uLot; uniform vec3 uSlant; uniform vec4 uRoom[${ROOM_LAMPS}];
  uniform int uDarkN; uniform vec4 uDark[${DARK}]; uniform vec2 uDarkY[${DARK}]; uniform vec4 uDarkBox; uniform float uDarkMaxY;
  /** Whether a point is in a business that has its lights off. */
  bool unlit(vec3 w) {
    if (uDarkN == 0 || w.y > uDarkMaxY || w.x < uDarkBox.x || w.z < uDarkBox.y || w.x > uDarkBox.z || w.z > uDarkBox.w) return false;
    for (int i = 0; i < ${DARK}; i++) { if (i >= uDarkN) break; vec4 r = uDark[i]; if (w.x > r.x && w.z > r.y && w.x < r.z && w.z < r.w && w.y > uDarkY[i].x && w.y < uDarkY[i].y) return true; }
    return false;
  }
  ${HAZE}
  /** The way a flat face looks, from how its position changes across the screen. */
  vec3 facing(vec3 w) { vec3 n = normalize(cross(dFdx(w), dFdy(w))); return dot(n, cameraPosition - w) < 0.0 ? -n : n; }
  /** 0 in shadow, 1 in the sun. Beyond the edge of the map everything counts as \`beyond\`. */
  float sunlit(vec3 w, vec3 n, float beyond) {
    if (uShadeOn < 0.5) return beyond;
    vec3 s = (uShadeM * vec4(w + n * 0.14, 1.0)).xyz, e = abs(s - 0.5); float edge = max(e.x, e.y);
    return edge > 0.495 ? beyond : mix(texture(uShade, s), beyond, smoothstep(0.44, 0.495, edge));
  }
  /** Warm light from the nearest street lamp. */
  vec3 lamplight(vec3 w, vec3 n) {
    if (uNight < 0.01) return vec3(0.0);
    vec3 l = vec3(texture(uLamps, (w.xz - uLampArea.xy) * uLampArea.zw).xy, 4.9).xzy - w; float d = length(l), k = max(0.0, 1.0 - d / 20.0);
    return vec3(1.0, 0.70, 0.36) * (k * k * 2.0 * uNight * max(0.0, dot(n, l / d) * 0.8 + 0.2));
  }
  /** Whether a point is inside the building the player is in or beside. */
  bool indoors(vec3 w) { return w.y < uRoofY && all(greaterThan(w.xz, uLot.xy + 0.3)) && all(lessThan(w.xz, uLot.zw - 0.3)) && dot(w.xz, uSlant.xy) < uSlant.z - 0.3; }
  /** How the ceiling lamps shape a room: brighter under them, darker in the corners. */
  float room(vec3 w, vec3 n) {
    if (uRoomOn < 0.01) return 1.0;
    float f = 0.0;
    for (int i = 0; i < ${ROOM_LAMPS}; i++) { vec3 l = uRoom[i].xyz - w; if (l.y < -0.12 || l.y > uTall) continue; float q = dot(l, l); f += uRoom[i].w / (1.0 + q * 0.74 / uTall) * (0.35 + 0.65 * max(0.0, dot(n, l) * inversesqrt(q + 0.01))); }
    return mix(1.0, min(1.28, 0.64 + f * 1.1), uRoomOn);
  }
  const vec3 WARM = vec3(1.0, 0.93, 0.78);
  /** All the light on a surface. \`glow\` is how brightly a room or a sign lights it, 0 outdoors. */
  vec3 lightAt(vec3 w, vec3 n, float glow) {
    vec3 sun = vec3(0.0); float face = dot(n, uSun);
    if (uSunCol.r > 0.0 && face > 0.0) sun = uSunCol * (face * sunlit(w, n, glow > 0.0 ? 0.0 : uShadeOn < 0.5 ? 0.62 : 0.85));
    bool lit = glow > 0.0;
    // Only what little comes in from the street.
    if (unlit(w)) return vec3(0.22, 0.26, 0.38) * (0.6 + 0.4 * (lit ? glow : 0.8)) + sun * 0.35;
    if (indoors(w)) { if (!lit) glow = 0.82; if (glow < 0.95) glow *= room(w, n); return WARM * glow + sun * 0.8; }
    return lit ? WARM * glow + sun * 0.5 : uAmbient * (0.82 + 0.18 * n.y) + sun + lamplight(w, n);
  }`;

const KEYS: [hour: number, horizon: number, ambient: number, zenith: number, sun: number][] = [
  [0, 0x161c2c, 0x566288, 0x070a14, 0], [5, 0x1c2234, 0x545f82, 0x0b1020, 0], [6.6, 0xb48a72, 0x887c88, 0x4c5c80, 0x6a4028], [9, 0xb6bec2, 0xa4acb8, 0x6c8aac, 0xb49c78], [13, 0xb8c2c8, 0xaeb6c2, 0x5f86ae, 0xc4b290],
  [16, 0xbeb8a6, 0xa8aab0, 0x6886a6, 0xc8a26e], [18.4, 0xc87a4a, 0x80697a, 0x454e78, 0xc06a30], [20, 0x40304a, 0x5a5a78, 0x161c38, 0], [21, 0x181e30, 0x566288, 0x080c18, 0], [24, 0x161c2c, 0x566288, 0x070a14, 0],
];
const RISE = 6, SET = 19.2, a = new THREE.Color(), b = new THREE.Color();
/** Sets the sky, daylight and sun for an hour of the day, and returns how far into the night it is, 0 to 1. */
export function daylight(h: number, fog: THREE.Color, ambient: THREE.Color): number {
  let i = 0; while (KEYS[i + 1][0] < h && i < KEYS.length - 2) i++;
  const p = KEYS[i], q = KEYS[i + 1], t = (h - p[0]) / (q[0] - p[0]), u = lightUniforms, mix = (c: THREE.Color, k: 1 | 2 | 3 | 4) => c.copy(a.setHex(p[k])).lerp(b.setHex(q[k]), t);
  u.uCloud.value = 0; mix(fog, 1); mix(ambient, 2); mix(u.uZenith.value, 3); mix(u.uSunCol.value, 4);
  // The sun moves in small steps, so that shadows need not be redrawn all the time. It stays off the horizon, where they would never end.
  const way = (Math.round(THREE.MathUtils.clamp(h, RISE, SET) * 20) / 20 - RISE) / (SET - RISE) * Math.PI;
  u.uSun.value.set(Math.cos(way), 0.28 + Math.sin(way) * 0.95, 0.42).normalize();
  u.uDay.value.copy(ambient).lerp(b.copy(ambient).add(u.uSunCol.value), 0.45);
  return h < 6 || h > 19.5 ? 1 : h < 7.5 ? 1 - (h - 6) / 1.5 : h > 18 ? (h - 18) / 1.5 : 0;
}

/** A picture of the city from above that holds the nearest street lamp for every spot, so any surface finds its light with one look. */
export function lampMap(city: City) { for (const t of Object.values(maps)) t?.t.dispose(); maps = { town: lampsOf(city, city), away: city.country && lampsOf(city, city.country) }; useLamps(false); }
/** The map of the lamps in town, and of those out in the county. The shader looks at one of them. */
let maps: { town?: LampMap; away?: LampMap } = {};
type LampMap = { t: THREE.DataTexture; area: [number, number, number, number] };
export function useLamps(away: boolean) { const m = (away && maps.away) || maps.town; if (!m || lightUniforms.uLamps.value === m.t) return; lightUniforms.uLamps.value = m.t; lightUniforms.uLampArea.value.set(...m.area); }
function lampsOf(city: City, grid: { roadX: number[]; roadZ: number[] }): LampMap {
  const lamps = city.props.filter(p => p.kind === 'lamp'), M = 40, N = 256, x0 = grid.roadX[0] - M, z0 = grid.roadZ[0] - M, w = grid.roadX[grid.roadX.length - 1] + M - x0, d = grid.roadZ[grid.roadZ.length - 1] + M - z0;
  const data = new Float32Array(N * N * 2), CELL = 32, cells = new Map<number, typeof lamps>(), key = (i: number, j: number) => i * 1000 + j;
  for (const p of lamps) { const k = key(Math.floor((p.x - x0) / CELL), Math.floor((p.z - z0) / CELL)), c = cells.get(k); if (c) c.push(p); else cells.set(k, [p]); }
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const x = x0 + ((i + 0.5) / N) * w, z = z0 + ((j + 0.5) / N) * d, ci = Math.floor((x - x0) / CELL), cj = Math.floor((z - z0) / CELL); let far = Infinity, bx = 1e4, bz = 1e4;
    for (let p = ci - 1; p <= ci + 1; p++) for (let q = cj - 1; q <= cj + 1; q++) for (const l of cells.get(key(p, q)) ?? []) { const e = (l.x - x) ** 2 + (l.z - z) ** 2; if (e < far) { far = e; bx = l.x; bz = l.z; } }
    data[(j * N + i) * 2] = bx; data[(j * N + i) * 2 + 1] = bz;
  }
  const t = new THREE.DataTexture(data, N, N, THREE.RGFormat, THREE.FloatType); t.needsUpdate = true;
  return { t, area: [x0, z0, 1 / w, 1 / d] };
}

export interface CeilingLamp { x: number; y: number; z: number; size: number }
/** Picks the ceiling lamps that matter to somebody standing at `p`. Lamps fade in with distance, so none of them pops. */
export function lightRooms(lamps: readonly CeilingLamp[], p: { x: number; y: number; z: number }, inside: boolean, high: number, tall: number, dt: number) {
  const u = lightUniforms, near = lamps.map(l => ({ l, d: Math.hypot(l.x - p.x, l.z - p.z) + Math.max(0, Math.abs(l.y - 2.4 - p.y) - Math.max(0, tall - 3)) * 2 })).sort((q, r) => q.d - r.d), last = near[ROOM_LAMPS]?.d ?? Infinity;
  u.uRoom.value.forEach((v, i) => { const n = near[i]; if (n) v.set(n.l.x, n.l.y, n.l.z, n.l.size * Math.min(1, Math.max(0, (Math.min(20, last) - n.d) / 3))); else v.set(0, -99, 0, 0); });
  u.uRoomOn.value = THREE.MathUtils.clamp(u.uRoomOn.value + (inside && lamps.length ? dt : -dt) * 2.5, 0, 1); u.uRoofY.value = high - 0.05; u.uTall.value = tall + 0.7;
}

/**
 * Shadows of the buildings, trees and street furniture. The city stands still, so its one map is only redrawn once the
 * player has walked some way or the sun has moved a step. People and cars have a soft spot under them instead.
 */
export class SunShadows {
  static SIZE = 1536; static REACH = 80;
  on = true; /** Triangles and draw calls of the last redraw, and how many there were. */ stats = { triangles: 0, calls: 0, drawn: 0 };
  private scene = new THREE.Scene(); private cam = new THREE.OrthographicCamera(); private target: THREE.WebGLRenderTarget; private mat: THREE.ShaderMaterial; private key = ''; private rooms = new THREE.Group();
  constructor(city: THREE.Group, private interiors: THREE.Group, tiles: { value: THREE.Texture | null }) {
    const { SIZE, REACH } = SunShadows, depth = new THREE.DepthTexture(SIZE, SIZE, THREE.UnsignedIntType); depth.compareFunction = THREE.LessEqualCompare; depth.minFilter = depth.magFilter = THREE.LinearFilter;
    this.target = new THREE.WebGLRenderTarget(SIZE, SIZE, { depthTexture: depth, generateMipmaps: false });
    Object.assign(this.cam, { left: -REACH, right: REACH, top: REACH, bottom: -REACH, near: 1, far: 420 }); this.cam.updateProjectionMatrix();
    // Leaves have holes. So does window glass, but only in the building the player is in: the others are hollow, and light would fall right through them.
    this.mat = new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3, side: THREE.DoubleSide, colorWrite: false, polygonOffset: true, polygonOffsetFactor: 1.5, polygonOffsetUnits: 4, uniforms: { uTex: tiles, uHome: { value: new THREE.Vector4(0, 0, -1, -1) } },
      vertexShader: 'in vec3 aData; out vec2 vUv; out vec2 vAt; flat out vec2 vKind; void main() { vUv = uv; vAt = position.xz; vKind = aData.xz; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }',
      fragmentShader: /* glsl */ `precision highp sampler2DArray; uniform sampler2DArray uTex; uniform vec4 uHome; in vec2 vUv; in vec2 vAt; flat in vec2 vKind; out vec4 frag;
        void main() {
          bool holes = vKind.y > 3.5, home = all(greaterThan(vAt, uHome.xy - 0.1)) && all(lessThan(vAt, uHome.zw + 0.1));
          if (holes || home) { float a = texture(uTex, vec3(vUv.x, -vUv.y, vKind.x)).a; if (holes ? a < 0.4 : a < 0.6) discard; }
          frag = vec4(1.0);
        }`,
    });
    for (const m of city.children) if (m instanceof THREE.Mesh && m.userData.shade) this.add(this.scene, m);
    this.scene.add(this.rooms); this.scene.matrixWorldAutoUpdate = false;
  }
  /** Takes on whatever of these throws a shadow, for meshes built after the game started. */
  grow(meshes: THREE.Object3D[]) { for (const m of meshes) if (m instanceof THREE.Mesh && m.userData.shade) { this.add(this.scene, m); this.key = ''; } this.scene.updateMatrixWorld(true); }
  private add(to: THREE.Object3D, m: THREE.Mesh) { const s = new THREE.Mesh(m.geometry, this.mat); s.matrixAutoUpdate = false; to.add(s); }
  /** Call before drawing. `home` is the building the player is in, if any. */
  update(gl: THREE.WebGLRenderer, p: { x: number; z: number }, home: { id: number; x0: number; z0: number; x1: number; z1: number } | null) {
    const u = lightUniforms, up = this.on && u.uSunCol.value.r > 0.02; u.uShadeOn.value = up ? 1 : 0; if (!up) { this.key = ''; return; }
    const TEXEL = (SunShadows.REACH * 2) / SunShadows.SIZE, STEP = Math.round(12 / TEXEL) * TEXEL, cx = Math.round(p.x / STEP) * STEP, cz = Math.round(p.z / STEP) * STEP, s = u.uSun.value, floors = home ? this.interiors.children.map(c => c.id).join() : '';
    const key = `${cx}:${cz}:${s.x.toFixed(4)}:${home?.id ?? ''}:${floors}`; if (key === this.key) return; this.key = key;
    this.rooms.clear(); if (home) for (const c of this.interiors.children) if (c instanceof THREE.Mesh && c.geometry.index) this.add(this.rooms, c);
    const q = this.mat.uniforms.uHome.value as THREE.Vector4; if (home) q.set(home.x0, home.z0, home.x1, home.z1); else q.set(0, 0, -1, -1);
    const c = this.cam; c.position.set(cx + s.x * 200, s.y * 200, cz + s.z * 200); c.lookAt(cx, 0, cz); c.updateMatrixWorld();
    const was = gl.getRenderTarget(), info = gl.info.render, calls = info.calls, tris = info.triangles; gl.setRenderTarget(this.target); gl.clear(); gl.render(this.scene, c); gl.setRenderTarget(was);
    this.stats = { calls: info.calls - calls, triangles: info.triangles - tris, drawn: this.stats.drawn + 1 };
    u.uShade.value = this.target.depthTexture; u.uShadeM.value.makeTranslation(0.5, 0.5, 0.5).scale(new THREE.Vector3(0.5, 0.5, 0.5)).multiply(c.projectionMatrix).multiply(c.matrixWorldInverse);
  }
  dispose() { this.target.depthTexture?.dispose(); this.target.dispose(); this.mat.dispose(); if (lightUniforms.uShade.value === this.target.depthTexture) { lightUniforms.uShade.value = null; lightUniforms.uShadeOn.value = 0; } }
}
