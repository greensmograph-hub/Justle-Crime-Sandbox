import * as THREE from 'three';
import type { Stance, Walker } from '../game/walker';
import type { Held } from '../sim/sim';
import { cargoShape, weaponShape } from './held';
import { MeshBuilder } from './mesh';
import { layer, type Layer } from './textures';

const SKIN = 0xc89068, SLEEVE = 0x3a4a5c, SIDES = 8;
type Grip = 'fist' | 'grip' | 'flat' | 'loose';
/** How far each joint of the fingers bends, and where the thumb points and folds, for each way of holding a hand. */
const GRIPS: Record<Grip, { bend: [number, number, number]; spread: number; thumb: [number, number, number]; fold: number }> = {
  fist: { bend: [1.45, 1.65, 1.1], spread: 0, thumb: [0.35, -0.75, -0.62], fold: 1.15 },
  grip: { bend: [0.95, 1.35, 0.95], spread: 0.02, thumb: [-0.1, -0.35, -0.95], fold: 0.35 },
  flat: { bend: [0.16, 0.16, 0.1], spread: 0.07, thumb: [-0.62, -0.12, -0.78], fold: 0.1 },
  loose: { bend: [0.5, 0.65, 0.4], spread: 0.04, thumb: [-0.45, -0.3, -0.84], fold: 0.3 },
};
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
/** One slice through a limb: its middle, and its half width and half height across. */
interface Ring { c: THREE.Vector3; w: number; h: number; color?: number }

/** Round, tapering shapes with light baked in, in the same vertex format as the rest of the world. */
class Limb {
  private pos: number[] = []; private uv: number[] = []; private col: number[] = []; private dat: number[] = []; private idx: number[] = [];
  constructor(private mirror: boolean) {}
  /** Skins a chain of rings and closes its far end. `up` says which way the top of the first ring faces. */
  loft(rings: Ring[], up: THREE.Vector3, tex: Layer, color: number, sides = SIDES) {
    const l = layer(tex), base = this.pos.length / 3, c = new THREE.Color(), light = V(0.25, 0.85, 0.45).normalize(), sx = this.mirror ? -1 : 1, dir = V(), right = V(), top = up.clone(), n = V();
    const put = (p: THREE.Vector3, nx: number, ny: number, nz: number, u: number, v: number, tint: number) => {
      const s = 0.62 + 0.38 * Math.max(-0.4, nx * light.x + ny * light.y + nz * light.z); c.setHex(tint, THREE.LinearSRGBColorSpace);
      this.pos.push(p.x * sx, p.y, p.z); this.uv.push(u, v); this.col.push(c.r * s, c.g * s, c.b * s); this.dat.push(l, 0, 0);
    };
    rings.forEach((r, i) => {
      dir.copy(rings[Math.min(i + 1, rings.length - 1)].c).sub(rings[Math.max(i - 1, 0)].c).normalize();
      right.crossVectors(dir, top).normalize(); top.crossVectors(right, dir).normalize();
      for (let k = 0; k <= sides; k++) { const a = (k / sides) * Math.PI * 2, x = Math.cos(a), y = Math.sin(a); n.set(0, 0, 0).addScaledVector(right, x / r.w).addScaledVector(top, y / r.h).normalize(); put(V().copy(r.c).addScaledVector(right, x * r.w).addScaledVector(top, y * r.h), n.x, n.y, n.z, (k / sides) * 2, i * 0.5, r.color ?? color); }
    });
    const row = sides + 1, tri = (a: number, b: number, d: number) => (this.mirror ? this.idx.push(a, b, d) : this.idx.push(a, d, b));
    for (let i = 0; i < rings.length - 1; i++) for (let k = 0; k < sides; k++) { const a = base + i * row + k, b = a + row; tri(a, b + 1, b); tri(a, a + 1, b + 1); }
    const tip = this.pos.length / 3, last = rings[rings.length - 1]; put(last.c, dir.x, dir.y, dir.z, 0.5, 0.5, last.color ?? color);
    for (let k = 0; k < sides; k++) { const a = base + (rings.length - 1) * row + k; tri(a, a + 1, tip); }
  }
  build() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.setAttribute('color', new THREE.BufferAttribute(new Uint8Array(this.col.map(v => Math.min(255, v * 255))), 3, true)); g.setAttribute('aData', new THREE.BufferAttribute(new Uint8Array(this.dat), 3, false));
    g.setIndex(this.idx); return g;
  }
}

/** A right hand and forearm. The wrist is at the origin, the knuckles point to -z, the back of the hand is up and the thumb is on the left. */
export function armGeometry(grip: Grip, left: boolean): THREE.BufferGeometry {
  const m = new Limb(left), g = GRIPS[grip], up = V(0, 1, 0), knuckle = 0xbd8058, tip = 0xd29c78;
  const ring = (z: number, w: number, h: number, y = 0, x = 0, color?: number): Ring => ({ c: V(x, y, z), w, h, color });
  m.loft([ring(0.85, 0.075, 0.075, -0.03), ring(0.42, 0.064, 0.062, -0.012), ring(0.24, 0.056, 0.052, -0.006), ring(0.1, 0.046, 0.041), ring(0.05, 0.043, 0.037), ring(0.044, 0.046, 0.04, 0, 0, 0x2c3a4a), ring(0.018, 0.045, 0.039, 0, 0, 0x2c3a4a), ring(0.02, 0.034, 0.028, 0, 0, 0x1c2530)], up, 'cloth', SLEEVE, 10);
  m.loft([ring(0.05, 0.028, 0.023), ring(0, 0.028, 0.021), ring(-0.03, 0.037, 0.021, -0.002, -0.002), ring(-0.065, 0.042, 0.018, 0, 0), ring(-0.094, 0.041, 0.015, -0.001, 0, knuckle), ring(-0.102, 0.036, 0.009, -0.004, 0, knuckle)], up, 'white', SKIN, 10);
  // Four fingers, each a chain of three bones.
  [[-0.031, 0.043, 0.0098], [-0.0105, 0.048, 0.0102], [0.0105, 0.044, 0.0098], [0.03, 0.035, 0.0086]].forEach(([x, l, r], i) => {
    const at = V(x, 0.001 - Math.abs(i - 1.2) * 0.0016, -0.09 - (i === 1 ? 0.004 : i === 3 ? -0.006 : 0)), side = (i - 1.5) * g.spread, rings: Ring[] = [{ c: at.clone(), w: r, h: r }]; let a = 0;
    [l, l * 0.62, l * 0.5].forEach((n, k) => {
      a += g.bend[k] * (1 + (i - 1.5) * 0.04); const d = V(Math.sin(side), -Math.sin(a), -Math.cos(a) * Math.cos(side)).normalize(), t = r * (1 - k * 0.1);
      rings.push({ c: at.clone().addScaledVector(d, n * 0.16), w: t * 1.03, h: t * 1.05, color: k < 2 ? knuckle : undefined }, { c: at.clone().addScaledVector(d, n * 0.86), w: t * 0.93, h: t * 0.93, color: k === 2 ? tip : undefined }); at.addScaledVector(d, n);
    });
    rings.push({ c: at, w: r * 0.45, h: r * 0.45, color: tip }); m.loft(rings, up, 'white', SKIN, 6);
  });
  const d = V(...g.thumb).normalize(), over = V(1, -0.25, -0.35).normalize(), a = V(-0.026, -0.006, -0.022), b = a.clone().addScaledVector(d, 0.044), e = d.clone().lerp(over, Math.min(1, g.fold * 0.6)).normalize(), c = b.clone().addScaledVector(e, 0.034);
  m.loft([{ c: a, w: 0.015, h: 0.015 }, { c: a.clone().lerp(b, 0.6), w: 0.0135, h: 0.0135 }, { c: b, w: 0.012, h: 0.0125, color: knuckle }, { c: b.clone().lerp(c, 0.7), w: 0.0115, h: 0.011 }, { c, w: 0.006, h: 0.006, color: tip }], up, 'white', SKIN, 6);
  return m.build();
}

/** Where a hand is, in front of the eyes, and how it is turned: tipped up, swung to the left, rolled to the left. */
type Pose = [x: number, y: number, z: number, pitch: number, yaw: number, roll: number];
const add = (a: Pose, x: number, y: number, z: number, p = 0, w = 0, r = 0): Pose => [a[0] + x, a[1] + y, a[2] + z, a[3] + p, a[4] + w, a[5] + r];
const mix = (a: Pose, b: Pose, t: number) => a.map((v, i) => v + (b[i] - v) * t) as Pose;
/** Moves through keyed poses, easing between each pair. */
function track(keys: [number, Pose][], t: number): Pose {
  for (let i = 1; i < keys.length; i++) if (t < keys[i][0]) { const [a, p] = keys[i - 1], [b, q] = keys[i], k = (t - a) / (b - a); return mix(p, q, k * k * (3 - 2 * k)); }
  return keys[keys.length - 1][1];
}
const flip = ([x, y, z, p, w, r]: Pose): Pose => [-x, y, z, p, -w, -r];

const GUARD: Pose = [0.2, -0.24, -0.4, 0.5, 0.28, -0.75], CARRY: Pose = [0.243, -0.35, -0.56, 0.16, 0.05, -1.5], AIM: Pose = [0.13, -0.205, -0.46, 0.02, 0.03, -Math.PI / 2], BAT: Pose = [0.27, -0.3, -0.48, 0.3, 0.22, -1.6];
const LENGTH = [0.38, 0.52, 0.3];

/** What the player sees of themself: arms, and whatever is in them. */
export class HandsView {
  readonly group = new THREE.Group();
  private arms: THREE.Mesh[]; private grips = new Map<string, THREE.BufferGeometry>(); private tool: THREE.Mesh; private cargo: THREE.Mesh;
  private shown = ''; private want = ''; private weapon = 0; private held: Held | null = null;
  /** 1 when the hands are up, 0 when they are out of sight to change what they hold. */
  private raise = 0; private hit = 9; private turn = 1; private touch = 9;
  private sway = { x: 0, y: 0, yaw: 0, pitch: 0 }; private clock = 0; private pose: Pose[] = [GUARD, flip(GUARD)]; private stowed = 0;
  constructor(mat: THREE.Material) {
    const mesh = (parent: THREE.Object3D) => {
      const m = new THREE.Mesh(new THREE.BufferGeometry(), mat); m.frustumCulled = false; parent.add(m);
      // Hands keep the nearest sliver of depth to themselves, so they never sink into a wall.
      m.onBeforeRender = r => { (r.getContext() as WebGL2RenderingContext).depthRange(0, 0.05); }; m.onAfterRender = r => { (r.getContext() as WebGL2RenderingContext).depthRange(0, 1); };
      return m;
    };
    this.arms = [mesh(this.group), mesh(this.group)]; this.cargo = mesh(this.group);
    // A weapon sits in the palm: its handle lies across the hand, its barrel along it.
    this.tool = mesh(this.arms[0]); this.tool.position.set(0.004, -0.032, -0.083); this.tool.rotation.set(0, 0, Math.PI / 2, 'YXZ');
    for (const a of this.arms) a.rotation.order = 'YXZ';
  }
  strike() { this.hit = 0; this.turn = this.weapon === 0 ? 1 - this.turn : 0; }
  reach() { this.touch = 0; }
  private grip(i: number, g: Grip) { const k = g + i; let a = this.grips.get(k); if (!a) this.grips.set(k, (a = armGeometry(g, i === 1))); this.arms[i].geometry = a; }
  private swap() {
    this.shown = this.want; this.hit = 9;
    const tool = new MeshBuilder(), cargo = new MeshBuilder(); if (this.held) cargoShape(cargo, this.held); else weaponShape(tool, this.weapon);
    for (const [m, b] of [[this.tool, tool], [this.cargo, cargo]] as const) { m.geometry.dispose(); m.visible = b.triangles > 0; m.geometry = b.build(); }
  }

  update(dt: number, held: Held | null, weapon: number, p: Stance, body: Walker, hidden: boolean) {
    this.group.visible = !hidden; this.clock += dt; this.hit += dt; this.touch += dt;
    this.want = held ? `h${held.item ?? held.furn}` : `w${weapon}`; this.held = held; const k = (r: number) => 1 - Math.exp(-r * dt);
    if (hidden) { this.raise = 0; return; }
    if (this.want !== this.shown) { this.raise = this.shown ? Math.max(0, this.raise - dt * 8) : 0; if (!this.raise) { this.weapon = weapon; this.swap(); } } else this.raise = Math.min(1, this.raise + dt * 5);

    // The hands trail a little behind the eyes.
    const s = this.sway, turn = Math.atan2(Math.sin(p.yaw - s.yaw), Math.cos(p.yaw - s.yaw)), nod = p.pitch - s.pitch; s.yaw = p.yaw; s.pitch = p.pitch;
    if (dt > 0) { s.x += (Math.max(-1, Math.min(1, turn / dt / 6)) - s.x) * k(9); s.y += (Math.max(-1, Math.min(1, nod / dt / 6)) - s.y) * k(9); }

    const full = !!this.held && this.shown[0] === 'h', w = this.weapon, run = full ? 0 : Math.min(1, body.rush), busy = this.hit < LENGTH[w], gait = Math.min(1.5, body.gait), climb = body.climb;
    this.stowed += ((busy || climb ? 0 : run) - this.stowed) * k(busy ? 30 : 9);
    const next = full ? [CARRY, flip(CARRY)] : this.armed(w); let speed = 26;
    // Sprinting: arms pump, one with each foot. A gun points at the ground and a bat rides on the shoulder.
    if (this.stowed > 0.01 && !full) {
      const f = Math.cos(p.bob), pump = (q: number): Pose => [0.24, -0.27 + q * 0.07, -0.36 - q * 0.13, 0.35 + q * 0.5, 0.25, -1.2];
      const swing = body.slide > 0 ? [add(GUARD, 0.06, 0.05, 0.02), flip(add(GUARD, 0.1, -0.1, 0.1))] : [pump(f), flip(pump(-f))];
      if (w === 2) swing[0] = [0.2, -0.25 + f * 0.02, -0.36, -0.55, 0.75, -1.35]; if (w === 1) swing[0] = [0.27, -0.27 + f * 0.03, -0.34, 0.9, 0.1, -1.2];
      for (const i of [0, 1]) next[i] = mix(next[i], swing[i], this.stowed);
    }
    if (climb && !full) {
      // Both palms land on the ledge, then push it down past the hips.
      const press = Math.max(0, (climb.t - 0.3) / 0.7), up = Math.min(1, climb.t / 0.2); speed = 40;
      const palm: Pose = [0.2, -0.12 - press * 0.42, -0.5 + press * 0.14, 0.25 + press * 0.5, 0.2, 0.05]; next[1] = mix(next[1], flip(palm), up); if (!w) next[0] = mix(next[0], palm, up); else next[0] = add(next[0], 0.05, -0.12 * up, 0.08);
    }
    // Reaching out to use something, with whichever hand is free.
    if (this.touch < 0.34 && !busy && !full) next[1] = track([[0, next[1]], [0.12, [-0.07, -0.13, -0.6, 0.2, -0.08, 0.5]], [0.2, [-0.07, -0.14, -0.58, 0.05, -0.08, 0.5]], [0.34, next[1]]], this.touch);
    if (busy) speed = 60;
    const open = !!climb || this.touch < 0.34; this.grip(0, full || (climb && !w) ? 'flat' : w ? 'grip' : 'fist'); this.grip(1, full || open ? 'flat' : w === 2 && this.stowed < 0.5 ? 'loose' : 'fist');

    // The wrist tips a bat forward, most of all as it lands.
    const cock = w === 1 ? 0.3 + (this.hit < LENGTH[1] ? 0.75 * Math.sin(Math.min(1, this.hit / 0.32) * Math.PI) : 0) : 0; this.tool.rotation.y += (-cock - this.tool.rotation.y) * k(40);

    const down = 1 - this.raise * this.raise * (3 - 2 * this.raise), air = body.grounded || climb ? 0 : Math.max(-1, Math.min(1, p.vy / 6)), breath = Math.sin(this.clock * 1.7) * 0.0035;
    const x = Math.sin(p.bob) * 0.011 * gait - s.x * 0.035, y = (1 + Math.cos(p.bob * 2)) * -0.008 * gait + breath + body.dip * 0.35 - air * 0.025 - s.y * 0.03 - down * 0.42;
    [0, 1].forEach(i => {
      this.pose[i] = mix(this.pose[i], next[i], k(speed)); const [a, b, c, u, v, r] = this.pose[i], m = this.arms[i];
      m.position.set(a + x, b + y, c); m.rotation.set(u + body.dip * 0.6 - s.y * 0.07 - down * 0.5, v + s.x * 0.09, r + s.x * 0.05);
    });
    this.arms[1].visible = full || w !== 1 || this.stowed > 0.05 || !!climb || this.touch < 0.34;
    if (full) { const [q, l] = this.pose; this.cargo.position.set((q[0] + l[0]) / 2 + x, (q[1] + l[1]) / 2 - 0.16 + y, (q[2] + l[2]) / 2 - 0.14); this.cargo.rotation.set(body.dip * 0.5 - s.y * 0.05, s.x * 0.06, Math.sin(p.bob) * 0.008 * gait); }
  }

  /** Both hands with a weapon ready, or partway through using it. */
  private armed(w: number): Pose[] {
    const t = this.hit;
    if (w === 0) {
      const rest = [GUARD, flip(add(GUARD, 0.01, 0.015, -0.05))], jab = track([[0, GUARD], [0.09, [0.035, -0.1, -0.74, 0.12, 0.16, -0.15]], [0.14, [0.03, -0.105, -0.72, 0.1, 0.18, -0.12]], [LENGTH[0], GUARD]], t);
      if (t < LENGTH[0]) { rest[this.turn] = this.turn ? flip(jab) : jab; const o = 1 - this.turn; rest[o] = add(rest[o], 0, 0.02, 0.05); }
      return rest;
    }
    if (w === 1) return [t < LENGTH[1] ? track([[0, BAT], [0.05, [0.36, -0.14, -0.4, 0.45, 0.1, -1.95]], [0.16, [0.1, -0.2, -0.62, 0.15, 0.35, -0.5]], [0.27, [-0.14, -0.3, -0.52, 0.2, 0.75, 0.1]], [LENGTH[1], BAT]], t) : BAT, flip(GUARD)];
    const back = t < LENGTH[2] ? Math.exp(-t * 13) * Math.min(1, t * 60) : 0, gun = add(AIM, 0, back * 0.035, back * 0.085, back * 0.42);
    // The other hand cups the grip from below.
    return [gun, [gun[0] - 0.062, gun[1] - 0.045 - back * 0.01, gun[2] - 0.012, gun[3] + 0.18, -0.42, 1.05]];
  }
}
