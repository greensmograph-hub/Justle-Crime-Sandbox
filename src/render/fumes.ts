/**
 * Fire in oil drums and steam out of the street, as particles in a single draw call. The graphics card moves them: each
 * particle knows where it comes from and how long it lives, and its place follows from the clock. The list is only
 * written again when another fire comes near or a vent starts to blow, and a vent at rest has no particles at all.
 */
import * as THREE from 'three';
import { burst, ventsOf } from '../game/steam';
import { CURB, type City } from '../world/city';
import { uniforms } from './psx';

/** How many of each are drawn at once, the nearest first, and how far off they are still seen. */
export const FIRES = 4, STEAMING = 6; const SEEN = 75;
type Kind = 'glow' | 'flame' | 'ember' | 'smoke' | 'steam';
const KIND: Record<Kind, number> = { glow: 0, flame: 1, ember: 2, smoke: 3, steam: 4 };
const FIRE: [Kind, count: number, life: number][] = [['glow', 1, 1], ['smoke', 7, 3.4], ['flame', 18, 0.75], ['ember', 6, 1.5]], STEAM = 26, STEAM_LIFE = 3;
const PER_FIRE = FIRE.reduce((n, f) => n + f[1], 0), MOST = FIRES * PER_FIRE + STEAMING * STEAM;

const material = () => new THREE.ShaderMaterial({
  glslVersion: THREE.GLSL3, uniforms: { ...uniforms, uClock: { value: 0 } }, transparent: true, depthWrite: false, side: THREE.DoubleSide,
  // Light is added and smoke covers, both in one go: the alpha says how much of what is behind is hidden.
  blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
  vertexShader: /* glsl */ `in vec4 aAt; in vec4 aHow; uniform vec2 uGrid; uniform float uClock; uniform float uNight; out vec2 vUv; out float vDist; out float vAge; flat out float vKind; flat out float vSeed; flat out float vShine;
    float rnd(float n) { return fract(sin(n * 91.345 + aAt.w * 47.853) * 4375.8545); }
    void main() {
      float kind = aHow.x, turn = uClock / aHow.y + aAt.w, age = fract(turn), n = mod(floor(turn), 512.0), a = rnd(n) * 6.283, far = sqrt(rnd(n + 0.3)), born = uClock - age * aHow.y;
      vec3 at = aAt.xyz; vec2 size = vec2(0.0), spread = vec2(cos(a), sin(a)) * far; float sway = sin(uClock * 2.3 + aAt.w * 40.0); bool lies = kind < 0.5, stands = false;
      vKind = kind; vAge = age; vSeed = rnd(n + 0.7); vUv = position.xy * 2.0; vShine = 1.0;
      if (lies) { vShine = (0.8 + 0.12 * sin(uClock * 11.0) + 0.08 * sin(uClock * 23.0 + 1.3)) * mix(0.12, 1.0, uNight); size = vec2(4.6); }
      else if (kind < 1.5) { stands = true; float k = 1.0 - age; at.xz += spread * 0.17 * (1.0 - 0.6 * age); at.x += 0.04 * sway * age; at.y += age * (0.42 + 0.34 * vSeed) - 0.03; size = vec2(0.24, 0.42) * (0.35 + 0.9 * k) * (1.15 - 0.55 * far); }
      else if (kind < 2.5) { at.xz += spread * (0.12 + 0.4 * age); at.xz += 0.09 * vec2(sin(age * 9.0 + a), cos(age * 7.0 + a)); at.y += age * (1.1 + 0.9 * vSeed); size = vec2(0.032); }
      else if (kind < 3.5) { at.xz += spread * 0.1 + vec2(0.5, 0.25) * age * age; at.y += 0.45 + age * 2.4; size = vec2(0.3 + 0.95 * age); }
      else { at.xz += spread * 0.26 * (1.0 + 1.4 * age) + vec2(0.7, 0.35) * age * age; at.y += 0.05 + 2.7 * (1.0 - (1.0 - age) * (1.0 - age)) * (0.7 + 0.5 * vSeed); size = vec2(0.32 + 1.35 * age); }
      // Steam comes only while its vent blows. What is in the air by then drifts away.
      if (kind > 3.5 && (born < aHow.z || born > aHow.w)) size = vec2(0.0);
      vec4 mv; if (lies) mv = viewMatrix * vec4(at + vec3(position.x, 0.0, -position.y) * size.x, 1.0);
      else if (stands) { vec3 right = normalize(vec3(viewMatrix[0][0], 0.0, viewMatrix[2][0])); mv = viewMatrix * vec4(at + right * position.x * size.x + vec3(0.0, (position.y + 0.5) * size.y, 0.0), 1.0); }
      else { mv = viewMatrix * vec4(at, 1.0); mv.xy += position.xy * size; }
      vDist = length(mv.xyz); vec4 p = projectionMatrix * mv; if (p.w > 0.0 && kind > 1.5) p.xy = floor(p.xy / p.w * uGrid + 0.5) / uGrid * p.w; gl_Position = p;
    }`,
  fragmentShader: /* glsl */ `uniform float uFogFar; uniform float uNight; uniform float uClock; uniform vec3 uFog; in vec2 vUv; in float vDist; in float vAge; flat in float vKind; flat in float vSeed; flat in float vShine; out vec4 frag;
    float hash(vec2 p) { return fract(sin(dot(p, vec2(12.99, 78.23)) + vSeed * 31.0) * 43758.55); }
    float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
    void main() {
      float fog = clamp(vDist / uFogFar, 0.0, 1.0); fog *= fog; float d = dot(vUv, vUv);
      if (vKind < 0.5) { float g = max(0.0, 1.0 - sqrt(d)); frag = vec4(vec3(1.0, 0.42, 0.12) * g * g * 0.55 * vShine * (1.0 - fog), 0.0); return; }
      if (vKind < 1.5) {
        // Tongues: narrow at the top, eaten away by noise that climbs through them.
        vec2 q = floor(vUv * 9.0 + 0.5) / 9.0; float up = q.y * 0.5 + 0.5, wide = (1.0 - up) * (0.35 + 1.3 * up) * 1.35, body = 1.0 - abs(q.x + 0.22 * sin(up * 5.0 - uClock * 9.0 + vSeed * 6.3) * up) / max(wide, 0.02);
        body *= smoothstep(0.0, 0.14, up); body -= 0.55 * noise(vec2(q.x * 2.4, q.y * 2.0 - uClock * 5.0)) * (0.35 + up); if (body < 0.03) discard;
        float heat = clamp(body * 1.5 - vAge * 0.55, 0.0, 1.0); vec3 c = mix(vec3(0.75, 0.13, 0.02), vec3(1.0, 0.5, 0.08), smoothstep(0.0, 0.4, heat)); c = mix(c, vec3(1.0, 0.88, 0.45), smoothstep(0.42, 0.95, heat));
        float a = smoothstep(0.03, 0.22, body) * (1.0 - vAge * vAge) * (1.0 - fog); frag = vec4(c * a * 0.8, a * 0.5); return;
      }
      if (vKind < 2.5) { if (d > 1.0) discard; float a = (1.0 - vAge) * (1.0 - fog); frag = vec4(vec3(1.0, 0.55, 0.15) * a, 0.0); return; }
      bool steam = vKind > 3.5; float puff = max(0.0, 1.0 - sqrt(d)), lumps = 0.55 + 0.75 * noise(vUv * 2.2 + vec2(0.0, -vAge * 2.0)), fade = smoothstep(0.0, steam ? 0.05 : 0.14, vAge) * (1.0 - vAge);
      float a = clamp(smoothstep(0.0, 0.7, puff) * lumps * fade * (steam ? 0.46 : 0.3), 0.0, 1.0); if (a < 0.008) discard;
      vec3 c = steam ? vec3(0.9, 0.92, 0.94) * (1.0 - 0.52 * uNight) : mix(vec3(0.2, 0.19, 0.18), vec3(0.34, 0.2, 0.12), uNight * (1.0 - vAge)); frag = vec4(mix(c, uFog, fog) * a, a);
    }`,
});

export class FumesView {
  readonly mesh: THREE.Mesh; private fires: { x: number; y: number; z: number }[]; private wait = 0; private last = ''; private began = 0;
  constructor(private city: City) {
    this.fires = city.props.filter(p => p.kind === 'firebarrel').map(p => ({ x: p.x, y: CURB, z: p.z }));
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    for (const k of ['aAt', 'aHow']) g.setAttribute(k, new THREE.InstancedBufferAttribute(new Float32Array(MOST * 4), 4).setUsage(THREE.DynamicDrawUsage));
    g.instanceCount = 0; this.mesh = new THREE.Mesh(g, material()); this.mesh.frustumCulled = false; this.mesh.visible = false; this.mesh.renderOrder = 2;
  }
  /** Fires that come and go, such as on a block that has run down. */
  also(more: readonly { x: number; z: number }[]) { this.fires = [...this.city.props.filter(p => p.kind === 'firebarrel'), ...more].map(p => ({ x: p.x, y: CURB, z: p.z })); this.last = '-'; this.wait = -1; }
  /** `now` is in seconds. */
  update(eye: { x: number; z: number }, now: number) {
    this.began ||= now; // small numbers keep the motion smooth on the graphics card
    (this.mesh.material as THREE.ShaderMaterial).uniforms.uClock.value = now - this.began + 10;
    if (Math.abs(now - this.wait) < 0.25) return; this.wait = now;
    const near = <T extends { x: number; z: number }>(list: readonly T[], most: number, on: (t: T) => boolean = () => true) => list.map((t, i) => ({ t, i, d: Math.hypot(t.x - eye.x, t.z - eye.z) })).filter(o => o.d < SEEN && on(o.t)).sort((a, b) => a.d - b.d).slice(0, most).sort((a, b) => b.d - a.d);
    // A burst is put in a moment before it starts and stays until its last wisp is gone.
    const fires = near(this.fires, FIRES), vents = near(ventsOf(this.city), STEAMING, v => { const b = burst(v, now); return now > b.from - 0.5 && now < b.to + STEAM_LIFE; });
    const key = `${fires.map(f => f.i)}|${vents.map(v => v.i)}`; if (key === this.last) return; this.last = key;
    const g = this.mesh.geometry as THREE.InstancedBufferGeometry, at = g.getAttribute('aAt'), how = g.getAttribute('aHow'); let n = 0;
    const put = (kind: Kind, x: number, y: number, z: number, seed: number, life: number, from = 0, to = 0) => { at.setXYZW(n, x, y, z, seed); how.setXYZW(n++, KIND[kind], life, from, to); };
    for (const { t } of vents) { const b = burst(t, now), s = 10 - this.began; for (let i = 0; i < STEAM; i++) put('steam', t.x, t.y, t.z, i / STEAM + t.seed * 0.03, STEAM_LIFE, b.from + s, b.to + s); }
    for (const { t, i: k } of fires) for (const [kind, count, life] of FIRE) for (let i = 0; i < count; i++) put(kind, t.x, t.y + (kind === 'glow' ? 0.03 : 0.84), t.z, i / count + ((k * 0.37) % 1) * 0.03, life * (0.85 + 0.3 * ((i * 0.618) % 1)));
    g.instanceCount = n; at.needsUpdate = how.needsUpdate = true; this.mesh.visible = n > 0;
  }
}
