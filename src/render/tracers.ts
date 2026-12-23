/**
 * Everything a gunshot leaves to look at: the streak behind each round, the flash, smoke and spent casing at the gun,
 * and where it lands a puff, chips, sparks or blood, with a hole left in whatever is solid.
 * Three draw calls, all capped: streaks, particles and holes.
 */
import * as THREE from 'three';
import type { Impact, Round, Shot } from '../game/ballistics';
import { drawnHit } from './drawnHit';
import { LIGHT } from './light';
import { uniforms } from './psx';

export const MOST = { streaks: 96, bits: 256, holes: 64 };
/** Length of a streak, how far along its flight it has joined the true path, and how long a hole lasts. */
const LONG = 2.4, JOIN = 10, HOLE = 60, HOLE_FADE = 8;
const AHEAD = new THREE.Vector3(0, 0, 1), UP = new THREE.Vector3(0, 1, 0), SIDE = new THREE.Vector3(1, 0, 0);

interface Bit { x: number; y: number; z: number; vx: number; vy: number; vz: number; age: number; life: number; size: number; grow: number; fall: number; drag: number; color: number; alpha: number; glow: number }

/** A hole: a black middle, a pale chipped rim and a few cracks. */
function holePicture(): THREE.CanvasTexture {
  const cv = document.createElement('canvas'); cv.width = cv.height = 32; const g = cv.getContext('2d')!;
  const blot = (r: number, c: string, rough: number) => { g.fillStyle = c; g.beginPath(); for (let i = 0; i <= 14; i++) { const t = (i / 14) * Math.PI * 2, q = r * (1 + rough * Math.sin(i * 2.9) * Math.cos(i * 1.7)); g.lineTo(16 + Math.cos(t) * q, 16 + Math.sin(t) * q); } g.fill(); };
  g.strokeStyle = 'rgba(15,13,12,.75)'; g.lineWidth = 1; for (const [t, r] of [[0.4, 15], [1.9, 11], [3.3, 14], [4.4, 10], [5.5, 13]]) { g.beginPath(); g.moveTo(16, 16); g.lineTo(16 + Math.cos(t + 0.25) * r * 0.6, 16 + Math.sin(t + 0.25) * r * 0.6); g.lineTo(16 + Math.cos(t) * r, 16 + Math.sin(t) * r); g.stroke(); }
  blot(9, 'rgba(40,36,32,.55)', 0.35); blot(7, 'rgba(178,170,156,.92)', 0.3); blot(4.6, 'rgba(14,12,11,1)', 0.22);
  const t = new THREE.CanvasTexture(cv); t.magFilter = THREE.NearestFilter; t.minFilter = THREE.LinearMipmapLinearFilter; return t;
}

const SNAP = 'vec4 p = projectionMatrix * mv; if (p.w > 0.0) p.xy = floor(p.xy / p.w * uGrid + 0.5) / uGrid * p.w; gl_Position = p;';

function instanced(attributes: Record<string, number>, most: number, material: THREE.ShaderMaterial): THREE.Mesh {
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
  for (const [name, size] of Object.entries(attributes)) g.setAttribute(name, new THREE.InstancedBufferAttribute(new Float32Array(most * size), size).setUsage(THREE.DynamicDrawUsage));
  g.instanceCount = 0; const m = new THREE.Mesh(g, material); m.frustumCulled = false; return m;
}

/** Particles always face the eye. Thin ones are dithered, so nothing needs sorting. */
const bitMaterial = () => new THREE.ShaderMaterial({
  glslVersion: THREE.GLSL3, uniforms,
  vertexShader: /* glsl */ `in vec4 aAt; in vec4 aColor; in float aGlow; uniform vec2 uGrid; out vec2 vUv; out float vDist; flat out vec4 vColor; flat out float vGlow;
    void main() { vec4 mv = viewMatrix * vec4(aAt.xyz, 1.0); mv.xy += position.xy * aAt.w; vUv = position.xy * 2.0; vDist = length(mv.xyz); vColor = aColor; vGlow = aGlow; ${SNAP} }`,
  fragmentShader: /* glsl */ `uniform float uFogFar; uniform float uNight; uniform vec3 uFog; in vec2 vUv; in float vDist; flat in vec4 vColor; flat in float vGlow; out vec4 frag;
    void main() {
      float round = dot(vUv, vUv), grain = fract(dot(floor(gl_FragCoord.xy), vec2(0.5, 0.25)) + 0.125);
      if (round > 1.0 || vColor.a * (1.0 - round * 0.5) <= grain) discard;
      vec3 c = vColor.rgb * mix(1.0 - 0.65 * uNight, 1.0, vGlow); float f = clamp(vDist / uFogFar, 0.0, 1.0); frag = vec4(mix(c, uFog, f * f), 1.0);
    }`,
});

/** Holes lie in the surface, held just off it so they do not flicker against it. */
const holeMaterial = () => new THREE.ShaderMaterial({
  glslVersion: THREE.GLSL3, uniforms: { ...uniforms, uHole: { value: holePicture() } }, transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4,
  vertexShader: /* glsl */ `in vec4 aAt; in vec3 aU; in vec3 aV; uniform vec2 uGrid; out vec2 vUv; out vec3 vWorld; out float vDist; flat out vec3 vNormal; flat out float vFade;
    void main() { vWorld = aAt.xyz + aU * position.x + aV * position.y; vNormal = normalize(cross(aU, aV)); vUv = position.xy + 0.5; vFade = aAt.w;
      vec4 mv = viewMatrix * vec4(vWorld, 1.0); vDist = length(mv.xyz); ${SNAP} }`,
  fragmentShader: /* glsl */ `uniform sampler2D uHole; uniform float uFogFar; ${LIGHT} in vec2 vUv; in vec3 vWorld; in float vDist; flat in vec3 vNormal; flat in float vFade; out vec4 frag;
    void main() { vec4 t = texture(uHole, vUv); t.a *= vFade; if (t.a < 0.05) discard;
      vec3 c = t.rgb * lightAt(vWorld, vNormal, 0.0); float f = clamp(vDist / uFogFar, 0.0, 1.0); frag = vec4(mix(c, uFog, f * f), t.a); }`,
});

export class TracerView {
  readonly group = new THREE.Group();
  private streaks = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ color: 0xffd890 }), MOST.streaks);
  private bits = instanced({ aAt: 4, aColor: 4, aGlow: 1 }, MOST.bits, bitMaterial());
  private holes = instanced({ aAt: 4, aU: 3, aV: 3 }, MOST.holes, holeMaterial());
  private live: Bit[] = []; private age = new Float32Array(MOST.holes).fill(HOLE); private next = 0;
  private M = new THREE.Matrix4(); private Q = new THREE.Quaternion(); private S = new THREE.Vector3(); private A = new THREE.Vector3(); private B = new THREE.Vector3(); private D = new THREE.Vector3(); private U = new THREE.Vector3(); private tip = new THREE.Vector3();

  constructor(/** The still things a hole can be left in. */ private solid: () => THREE.Object3D[]) {
    this.streaks.count = 0; this.streaks.frustumCulled = false; this.holes.renderOrder = 0.7; this.group.add(this.streaks, this.bits, this.holes);
  }

  private bit(x: number, y: number, z: number, vx: number, vy: number, vz: number, b: Partial<Bit> & Pick<Bit, 'life' | 'size' | 'color'>) {
    if (this.live.length >= MOST.bits) this.live.shift();
    this.live.push({ x, y, z, vx, vy, vz, age: 0, grow: 0, fall: 0, drag: 0, alpha: 1, glow: 0, ...b });
  }
  /** A few things thrown out about a direction. */
  private spray(n: number, p: THREE.Vector3, along: THREE.Vector3, speed: number, wild: number, b: Partial<Bit> & Pick<Bit, 'life' | 'size' | 'color'>) {
    const r = () => (Math.random() - 0.5) * 2 * wild;
    for (let i = 0; i < n; i++) { const k = speed * (0.5 + Math.random() * 0.7); this.bit(p.x, p.y, p.z, along.x * k + r(), along.y * k + r(), along.z * k + r(), { ...b, life: b.life * (0.7 + Math.random() * 0.6), size: b.size * (0.7 + Math.random() * 0.6) }); }
  }

  /** The flash, the smoke that follows it, and the casing thrown to the right. */
  private muzzle(s: Shot, at: THREE.Vector3) {
    const d = this.D.set(-Math.sin(s.yaw) * Math.cos(s.pitch), Math.sin(s.pitch), -Math.cos(s.yaw) * Math.cos(s.pitch)), small = s.mine ? 0.6 : 1;
    this.bit(at.x, at.y, at.z, 0, 0, 0, { life: 0.05, size: 0.13 * small, color: 0xffa838, glow: 1, alpha: 0.85 });
    this.bit(at.x, at.y, at.z, 0, 0, 0, { life: 0.05, size: 0.07 * small, color: 0xfff6d0, glow: 1 });
    this.spray(s.mine ? 4 : 3, at, d, 0.5, 0.12, { life: 0.7, size: 0.05 * small, grow: 0.22 * small, color: 0xc4c2bc, alpha: 0.4, drag: 3, fall: -0.35 });
    if (s.casing) { const r = this.U.set(Math.cos(s.yaw), 0.6, -Math.sin(s.yaw)); this.B.copy(at).addScaledVector(d, -0.14); this.spray(1, this.B, r, 1.6, 0.3, { life: 0.8, size: 0.022, color: 0xd8a840, fall: 9.8 }); }
  }

  private land(s: Impact) {
    const along = this.D.set(s.dx, s.dy, s.dz), p = this.A.set(s.x, s.y, s.z);
    if (s.on === 'body') { this.spray(7, p, along, 1.4, 0.9, { life: 0.45, size: 0.035, color: 0x8a1410, fall: 8 }); this.spray(2, p, along, 0.4, 0.2, { life: 0.35, size: 0.08, grow: 0.3, color: 0x9a2420, alpha: 0.5, drag: 4 }); return; }
    if (s.on === 'glass') { const back = this.U.copy(along).negate(); this.spray(7, p, back, 1.2, 0.8, { life: 0.5, size: 0.02, color: 0xd8ecf0, glow: 0.4, fall: 9.8 }); const pane = drawnHit(this.solid(), this.B.copy(p).addScaledVector(along, -0.5), along, 1); if (pane) this.hole(pane.point, pane.normal); return; }
    if (s.on === 'car') { const back = this.U.copy(along).negate(); this.spray(7, p, back, 3.2, 1.6, { life: 0.22, size: 0.022, color: 0xffe090, glow: 1, fall: 6 }); this.spray(2, p, back, 0.4, 0.15, { life: 0.5, size: 0.05, grow: 0.25, color: 0x8c8c8c, alpha: 0.35, drag: 3 }); return; }
    const hit = drawnHit(this.solid(), this.B.copy(p).addScaledVector(along, -0.7), along, 1.7);
    const n = hit ? hit.normal : this.U.copy(along).negate(); if (hit) p.copy(hit.point);
    p.addScaledVector(n, 0.02);
    this.spray(5, p, n, 0.7, 0.3, { life: 0.9, size: 0.06, grow: 0.35, color: 0xb0a594, alpha: 0.5, drag: 4, fall: -0.15 });
    this.spray(6, p, n, 2, 1.1, { life: 0.5, size: 0.022, color: 0x77706a, fall: 9.8 });
    this.spray(2, p, n, 3, 1.2, { life: 0.12, size: 0.018, color: 0xffd880, glow: 1 });
    if (hit) this.hole(hit.point, hit.normal);
  }
  private hole(at: THREE.Vector3, n: THREE.Vector3) {
    const i = this.next; this.next = (i + 1) % MOST.holes; this.age[i] = 0;
    // Any two directions in the surface, turned at random so no two holes look alike.
    const u = this.A.crossVectors(Math.abs(n.y) > 0.9 ? SIDE : UP, n).normalize().applyAxisAngle(n, Math.random() * Math.PI * 2), v = this.B.crossVectors(n, u), size = 0.11 + Math.random() * 0.04, g = this.holes.geometry;
    g.getAttribute('aAt').setXYZW(i, at.x + n.x * 0.008, at.y + n.y * 0.008, at.z + n.z * 0.008, 1);
    g.getAttribute('aU').setXYZ(i, u.x * size, u.y * size, u.z * size); g.getAttribute('aV').setXYZ(i, v.x * size, v.y * size, v.z * size);
    for (const k of ['aAt', 'aU', 'aV']) (g.getAttribute(k) as THREE.InstancedBufferAttribute).needsUpdate = true;
    (g as THREE.InstancedBufferGeometry).instanceCount = Math.max((g as THREE.InstancedBufferGeometry).instanceCount, i + 1);
  }

  /** A point on a round's drawn line, `back` metres short of where it has got to. It leaves the muzzle and joins the true path. */
  private along(out: THREE.Vector3, r: Round, dir: THREE.Vector3, back: number) {
    const join = Math.max(0, 1 - (r.far - back) / JOIN);
    return out.set(r.x + r.off[0] * join, r.y + r.off[1] * join, r.z + r.off[2] * join).addScaledVector(dir, -back);
  }

  /** `tip` puts the end of the gun in the player's hands into its argument, and says whether there is one to see. */
  update(dt: number, rounds: Round[], shots: Shot[], impacts: Impact[], eye: THREE.Vector3, tip: (out: THREE.Vector3) => boolean) {
    const seen = tip(this.tip);
    for (const s of shots.splice(0)) this.muzzle(s, s.mine && seen ? this.tip : this.A.set(s.x, s.y, s.z));
    for (const s of impacts.splice(0)) this.land(s);
    this.streaks.count = 0;
    for (const r of rounds) {
      const v = Math.hypot(r.vx, r.vy, r.vz) || 1; this.D.set(r.vx / v, r.vy / v, r.vz / v);
      // While the streak still reaches back to the gun, it is tied to the muzzle wherever that is now.
      // The first time it is drawn, a fast round is already well out: its streak still starts at the gun.
      const fresh = !r.drawn; r.drawn = true;
      if (!r.atPlayer && r.from && seen && (fresh || r.far <= LONG)) r.off = [this.tip.x - r.from[0], this.tip.y - r.from[1], this.tip.z - r.from[2]];
      const head = this.along(this.A, r, this.D, 0), tail = this.along(this.B, r, this.D, fresh ? r.far : Math.min(LONG, r.far)), long = head.distanceTo(tail);
      if (long < 0.05 || this.streaks.count >= MOST.streaks) continue;
      this.Q.setFromUnitVectors(AHEAD, this.U.subVectors(head, tail).divideScalar(long)); head.add(tail).multiplyScalar(0.5);
      // Wide enough to stay a pixel across when it is far away.
      const wide = Math.max(0.012, head.distanceTo(eye) * 0.0022);
      this.streaks.setMatrixAt(this.streaks.count++, this.M.compose(head, this.Q, this.S.set(wide, wide, long)));
    }
    this.streaks.instanceMatrix.needsUpdate = true;
    this.drift(dt);
  }

  private drift(dt: number) {
    const g = this.bits.geometry as THREE.InstancedBufferGeometry, at = g.getAttribute('aAt'), color = g.getAttribute('aColor'), glow = g.getAttribute('aGlow'); let n = 0;
    this.live = this.live.filter(b => {
      // The first frame shows it where it was born, however long the frame was, so a flash is never skipped.
      if (b.age > 0) { const k = Math.exp(-b.drag * dt); b.vx *= k; b.vz *= k; b.vy = b.vy * k - b.fall * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt; if (b.fall > 1 && b.y < 0.02) { b.y = 0.02; b.vx = b.vy = b.vz = 0; } }
      if (b.age >= b.life) return false;
      const left = 1 - b.age / b.life;
      at.setXYZW(n, b.x, b.y, b.z, b.size + b.grow * (b.age / b.life)); color.setXYZW(n, ((b.color >> 16) & 255) / 255, ((b.color >> 8) & 255) / 255, (b.color & 255) / 255, b.alpha * Math.min(1, left * 2)); glow.setX(n++, b.glow);
      b.age += Math.max(dt, 1e-4); return true;
    });
    g.instanceCount = n; at.needsUpdate = color.needsUpdate = glow.needsUpdate = true;
    const h = (this.holes.geometry as THREE.InstancedBufferGeometry).getAttribute('aAt'); let changed = false;
    for (let i = 0; i < MOST.holes; i++) {
      if (this.age[i] >= HOLE) { if (h.getW(i)) { h.setW(i, 0); changed = true; } continue; }
      this.age[i] += dt; const fade = Math.min(1, (HOLE - this.age[i]) / HOLE_FADE); if (fade < 1 || h.getW(i) !== 1) { h.setW(i, Math.max(0, fade)); changed = true; }
    }
    if (changed) h.needsUpdate = true;
  }
  /** For tests: what is in the air and on the walls. */
  get counts() { return { streaks: this.streaks.count, bits: this.live.length, holes: this.age.filter(a => a < HOLE).length }; }
}
