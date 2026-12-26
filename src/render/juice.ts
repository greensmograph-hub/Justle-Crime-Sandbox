import * as THREE from 'three';
import type { Puff, PuffKind } from '../game/juice';
import type { Game } from '../game/game';
import { FURN } from '../sim/data';
import { lotFrame, lotOf } from '../world/city';
import { placeY } from '../world/interior';

/** Little square bits thrown up by a job, and the sick green motes that hang over moldy plants. Two fixed pools, one draw call each. */
const BITS = 256, MOTES = 144, EACH = 24, NEAR = 18;
/** `ring` is how far from the point they start, `streak` draws them drawn out along the way they are going, `bounce` is what is left of a fall after landing. */
interface Kind { n: number; colors: number[]; size: number; spread: number; rise: number; fall: number; life: number; from: number; ring?: number; streak?: number; bounce?: number; grow?: number }
const KINDS: Record<PuffKind, Kind> = {
  soil: { n: 16, colors: [0x7a5838, 0x4a3322, 0xa07850], size: 0.034, spread: 0.7, rise: 1.1, fall: 6, life: 0.6, from: 0 },
  water: { n: 22, colors: [0x7cc0ff, 0x4a90d8, 0xc0e4ff], size: 0.02, spread: 0.35, rise: -0.2, fall: 5, life: 0.55, from: 0.55 },
  leaf: { n: 18, colors: [0x5fae45, 0x3f7a30, 0xa6d86a], size: 0.04, spread: 0.9, rise: 1.2, fall: 3, life: 0.9, from: 0 },
  steam: { n: 14, colors: [0xd8d4cc, 0xb8b4ac], size: 0.05, spread: 0.25, rise: 0.7, fall: -0.25, life: 0.9, from: 0, grow: 1 },
  mist: { n: 24, colors: [0xbfeee4, 0x8fd8c8, 0xffffff], size: 0.016, spread: 0.55, rise: 0.25, fall: 0.9, life: 0.8, from: 0 },
  paper: { n: 6, colors: [0xf4f0e0, 0xc8b890, 0x8aa878], size: 0.03, spread: 0.55, rise: 0.8, fall: 3.5, life: 0.5, from: 0 },
  spark: { n: 12, colors: [0xfff2b0, 0xc8e88a, 0xffffff], size: 0.018, spread: 0.8, rise: 0.9, fall: 2.5, life: 0.45, from: 0 },
  dust: { n: 9, colors: [0x9a8260, 0x7c6848, 0xb8a484], size: 0.022, spread: 0.48, rise: 0.55, fall: 0.9, life: 0.65, from: 0.04 },
  suds: { n: 14, colors: [0xffffff, 0xe6f6ff, 0xc4e4f8], size: 0.028, spread: 0.45, rise: 0.75, fall: 1.6, life: 0.8, from: 0.02 },
  sweepings: { n: 12, colors: [0x5a452c, 0x3a2e20, 0x8a7452, 0xd8d0bc], size: 0.024, spread: 0.95, rise: 1.5, fall: 7, life: 0.55, from: 0.02 },
  gas: { n: 16, colors: [0xd8f0a0, 0xb8d878, 0xf0ffd0], size: 0.015, spread: 0.6, rise: 0.15, fall: 0.5, life: 0.9, from: 0 },
  shine: { n: 14, colors: [0xffffff, 0xfff6cc, 0xd8f4ff], size: 0.022, spread: 0.65, rise: 0.85, fall: -0.15, life: 0.65, from: 0.08 },
  zap: { n: 16, colors: [0xffffff, 0x9ad8ff, 0xfff2a0], size: 0.012, spread: 1.7, rise: 1.2, fall: 7, life: 0.5, from: 0, ring: 0.02, streak: 0.045, bounce: 0.4 },
  weld: { n: 14, colors: [0xfff6c0, 0xffb040, 0xff6a20], size: 0.012, spread: 1.3, rise: 1.3, fall: 8, life: 0.55, from: 0, ring: 0.03, streak: 0.035, bounce: 0.35 },
  drip: { n: 1, colors: [0xb8e0ff], size: 0.022, spread: 0, rise: 0, fall: 7, life: 1.4, from: 0, ring: 0, streak: 0.03 },
  splash: { n: 7, colors: [0xc8e8ff, 0x7cc0ff], size: 0.012, spread: 0.6, rise: 0.9, fall: 6, life: 0.3, from: 0.01, ring: 0.02 },
  crumb: { n: 4, colors: [0xd8d0c0, 0xb0a898, 0xece6d8], size: 0.022, spread: 0.1, rise: -0.1, fall: 5, life: 1.1, from: 0, ring: 0.1, bounce: 0.2 },
  grit: { n: 14, colors: [0xcfc8b8, 0xb4ac9c, 0xe0dacc], size: 0.016, spread: 0.35, rise: 0.2, fall: 0.8, life: 0.9, from: 0, ring: 0.18, grow: 0.8 },
  chips: { n: 10, colors: [0xc8a070, 0x9a7448, 0xe0c090], size: 0.03, spread: 1, rise: 1.4, fall: 7, life: 0.8, from: 0, ring: 0.06, streak: 0.012, bounce: 0.3 },
  shards: { n: 10, colors: [0xd8f0ff, 0xa0c8d8, 0xffffff], size: 0.022, spread: 0.8, rise: 0.8, fall: 7, life: 0.7, from: 0, ring: 0.1, bounce: 0.3 },
  smoke: { n: 5, colors: [0x2a2826, 0x44403c, 0x5a5650], size: 0.055, spread: 0.12, rise: 0.45, fall: -0.15, life: 1.6, from: 0, ring: 0.08, grow: 1.6 },
};
interface Bit { x: number; y: number; z: number; vx: number; vy: number; vz: number; t: number; life: number; size: number; fall: number; kind: PuffKind; floor: number }

export class JuiceView {
  readonly group = new THREE.Group();
  private bits: Bit[] = []; private live = 0; private next = 0; private air: THREE.InstancedMesh;
  private motes: THREE.Points; private haze: THREE.Points; private t = 0;
  private M = new THREE.Matrix4(); private C = new THREE.Color(); private Q = new THREE.Quaternion(); private P = new THREE.Vector3(); private S = new THREE.Vector3(); private V = new THREE.Vector3(); private Z = new THREE.Vector3(0, 0, 1);
  constructor() {
    for (let i = 0; i < BITS; i++) this.bits.push({ x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, t: 1, life: 0, size: 0, fall: 0, kind: 'dust', floor: -1e9 });
    this.air = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ fog: false }), BITS);
    this.air.setColorAt(0, this.C); this.air.count = 0; this.air.visible = false; this.air.frustumCulled = false;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(MOTES * 3), 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(MOTES * 3), 3).setUsage(THREE.DynamicDrawUsage));
    // A bright speck with a faint halo round it, both added onto the picture so that they glow in a dark room.
    const points = (size: number, opacity: number) => { const p = new THREE.Points(g, new THREE.PointsMaterial({ size, opacity, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false })); p.frustumCulled = false; p.visible = false; return p; };
    this.motes = points(0.028, 1); this.haze = points(0.09, 0.22);
    this.group.add(this.air, this.motes, this.haze);
  }
  private throw(p: Puff) {
    const k = KINDS[p.kind];
    for (let i = 0; i < k.n; i++) {
      // The oldest bit makes way once the pool is full.
      const at = this.next, b = this.bits[at]; this.next = (at + 1) % BITS;
      const a = Math.random() * 6.283, r = Math.random(), ring = k.ring ?? 0.3;
      b.x = p.x + Math.cos(a) * r * ring; b.y = p.y + k.from + Math.random() * Math.min(0.08, ring); b.z = p.z + Math.sin(a) * r * ring * 0.7;
      b.vx = Math.cos(a) * k.spread * r; b.vz = Math.sin(a) * k.spread * r; b.vy = k.rise * (0.4 + Math.random() * 0.8);
      b.t = 0; b.life = k.life * (0.7 + Math.random() * 0.6); b.size = k.size * (0.7 + Math.random() * 0.6); b.fall = k.fall; b.kind = p.kind; b.floor = p.floor ?? -1e9;
      this.air.setColorAt(at, this.C.setHex(k.colors[i % k.colors.length]));
    }
    this.air.instanceColor!.needsUpdate = true; this.live = 1;
  }
  private fly(dt: number) {
    if (!this.live) return;
    let top = 0; const landed: Puff[] = [];
    for (let i = 0; i < BITS; i++) {
      const b = this.bits[i]; let s = 0;
      if (b.t < b.life) {
        b.t += dt; b.vy -= b.fall * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt;
        const k = Math.min(1, b.t / b.life), kind = KINDS[b.kind]; s = b.size * (kind.grow ? 0.6 + k * kind.grow : 1) * (k > 0.7 ? (1 - k) / 0.3 : 1); top = i + 1;
        if (b.y < b.floor) {
          b.y = b.floor;
          if (b.kind === 'drip') { b.t = b.life; s = 0; landed.push({ x: b.x, y: b.floor, z: b.z, kind: 'splash', floor: b.floor }); }
          else { b.vy = -b.vy * (kind.bounce ?? 0); b.vx *= 0.5; b.vz *= 0.5; }
        }
      }
      // A spent bit is drawn at no size, which keeps each bit its own color.
      const long = KINDS[b.kind].streak, v = long ? Math.hypot(b.vx, b.vy, b.vz) : 0;
      if (long && v > 0.3 && s > 0) this.air.setMatrixAt(i, this.M.compose(this.P.set(b.x, b.y, b.z), this.Q.setFromUnitVectors(this.Z, this.V.set(b.vx / v, b.vy / v, b.vz / v)), this.S.set(s, s, s + long * Math.min(3, v))));
      else this.air.setMatrixAt(i, this.M.makeScale(s, s, s).setPosition(b.x, b.y, b.z));
    }
    this.live = top; this.air.count = top; this.air.visible = top > 0; this.air.instanceMatrix.needsUpdate = true;
    for (const p of landed) this.throw(p);
  }
  /** Motes drift round each moldy planter near the player, blinking like fireflies. */
  private mold(g: Game) {
    const geo = this.motes.geometry, pos = geo.getAttribute('position') as THREE.BufferAttribute, col = geo.getAttribute('color') as THREE.BufferAttribute;
    let n = 0;
    for (const f of g.sim.state.furn) {
      if (!f.mold || f.kind !== 'planter' || (f.left <= 0 && !f.done) || n + EACH > MOTES) continue;
      const lot = g.city.lots[lotOf(f.lot)], [x, z] = lotFrame(lot).at(f.u, f.v), dx = x - g.player.x, dz = z - g.player.z;
      if (dx * dx + dz * dz > NEAR * NEAR) continue;
      const y = placeY(g.city, f.lot), grown = f.done ? 1 : 1 - f.left / FURN.planter.recipe!.hours, tall = 0.25 + grown * 0.7, [ax, az] = lotFrame(lot).at(f.u + (f.rot % 2 ? 0 : 0.36), f.v + (f.rot % 2 ? 0.36 : 0));
      for (let i = 0; i < EACH; i++, n++) {
        // Round one of the three plants, on a loop of its own.
        const plant = (i % 3) - 1, s = i * 2.39 + f.id, w = this.t * (0.5 + (i % 5) * 0.13) + s, r = 0.1 + ((i * 7) % 11) / 11 * 0.2;
        pos.setXYZ(n, x + (ax - x) * plant + Math.cos(w) * r, y + 0.42 + (((i * 5) % 13) / 13) * tall + Math.sin(w * 1.7) * 0.07, z + (az - z) * plant + Math.sin(w * 1.3) * r);
        const lit = 0.25 + 0.75 * Math.max(0, Math.sin(this.t * (1.6 + (i % 4) * 0.4) + s * 3));
        col.setXYZ(n, 0.62 * lit, lit, 0.12 * lit);
      }
    }
    this.motes.visible = this.haze.visible = n > 0;
    if (!n) return;
    geo.setDrawRange(0, n); pos.needsUpdate = true; col.needsUpdate = true;
  }
  update(g: Game, dt: number) {
    this.t += dt;
    for (const p of g.puffs.splice(0)) this.throw(p);
    this.fly(dt); this.mold(g);
  }
}
