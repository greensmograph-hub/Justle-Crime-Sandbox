import * as THREE from 'three';
import { toWorld, type Job, type Kit, type ToolId, type V3 } from '../game/trades';
import type { Game } from '../game/game';
import { weaponShape } from './held';
import { MeshBuilder } from './mesh';
import type { Body, Grip } from './people';
import { Shape } from './shape';
import { headShape, poleShape } from './tools';

/**
 * What workers have in their hands and what stands round them. Each model is built once and shared, and only the few people
 * at a job near enough to be drawn get any. A tool has its grip at the origin, its working end along +y and its upper side +z.
 */
type Part = ToolId | Kit | 'rollerHead' | 'mopHead' | 'broomHead' | 'mopPole' | 'broomPole' | 'rod' | 'barrel';
const RED = 0xc8341c, YELLOW = 0xe8b422, STEEL = 0x9aa0a8, DARK = 0x2a2a2e, BLUE = 0x2a6ac8;

function model(part: Part): THREE.BufferGeometry {
  const m = new MeshBuilder(), a = new Shape(m, 0, 0, 0, 1, 0, 0, 1, 0.7, false, false);
  const wood = a.tex('grain', 0xb8804a, 0.3), steel = a.flat(STEEL, 0.5), dark = a.flat(DARK, 0.3), red = a.flat(RED, 0.6), yellow = a.flat(YELLOW, 0.6), blue = a.flat(BLUE, 0.6), white = a.flat(0xf0ede4, 0.6);
  switch (part) {
    case 'hammer': a.tube(0, -0.07, 0, 0, 0.22, 0, 0.016, wood, 0.014, 8); a.tube(0, -0.08, 0, 0, 0.04, 0, 0.019, dark, 0.018, 8, true); a.block(-0.022, 0.2, -0.07, 0.022, 0.245, 0.045, steel, steel, 0.006); a.tube(0, 0.228, 0.045, 0, 0.2, 0.105, 0.012, steel, 0.003, 5); break;
    case 'driver': a.tube(0, -0.05, 0, 0, 0.065, 0, 0.021, yellow, 0.019, 8, true); for (const s of [-1, 1]) a.box(s * 0.019 - 0.003, -0.04, -0.006, s * 0.019 + 0.003, 0.05, 0.006, dark); a.tube(0, 0.065, 0, 0, 0.22, 0, 0.007, steel, 0.006, 6, true); break;
    case 'wrench': a.tube(0, -0.08, 0, 0, 0.22, 0, 0.018, red, 0.015, 8, true); a.block(-0.016, 0.2, -0.03, 0.016, 0.25, 0.035, steel, steel, 0.006); a.block(-0.014, 0.248, 0.012, 0.014, 0.31, 0.038, steel, steel, 0.004); a.block(-0.014, 0.248, -0.036, 0.014, 0.292, -0.012, steel, steel, 0.004); a.tube(-0.02, 0.225, 0.004, 0.02, 0.225, 0.004, 0.012, dark, 0.012, 8, true); break;
    case 'crowbar': weaponShape(m, 'crowbar'); break;
    case 'saw': // a closed handle: the grip stands across the blade, with room for the fingers between them
      a.tube(0, -0.012, -0.068, 0, 0, 0.068, 0.017, wood, 0.017, 8, true); for (const z of [-0.064, 0.064]) a.tube(0, -0.006, z, 0, 0.075, z * 0.8, 0.011, wood, 0.012, 6, true); a.block(-0.011, 0.062, -0.066, 0.011, 0.085, 0.056, wood, wood, 0.006);
      a.box(-0.002, 0.08, -0.075, 0.002, 0.46, 0.03, steel); for (let i = 0; i < 18; i++) a.box(-0.002, 0.085 + i * 0.0205, -0.09, 0.002, 0.097 + i * 0.0205, -0.074, steel); break;
    case 'trowel': a.tube(0, -0.05, 0, 0, 0.05, 0, 0.015, wood, 0.015, 8, true); a.tube(0, 0.04, 0, 0, 0.095, 0, 0.008, steel, 0.008, 6); a.block(-0.055, 0.092, -0.11, 0.055, 0.1, 0.11, steel, steel, 0.002); a.block(-0.045, 0.1, -0.09, 0.045, 0.118, 0.05, a.flat(0xd8d2c4, 0.6), white, 0.008); break;
    case 'cloth': // bunched up in the hand, a corner hanging
      a.tube(0, -0.055, 0, 0, 0.055, 0, 0.022, yellow, 0.026, 8, true); a.tube(0, 0.05, 0, 0.015, 0.085, 0.015, 0.024, yellow, 0.008, 6); a.tube(0.01, -0.045, 0, 0.055, -0.13, 0.02, 0.02, yellow, 0.004, 5); break;
    case 'torch': a.tube(0, -0.07, 0, 0, 0.09, 0, 0.022, dark, 0.022, 10, true); a.tube(0, 0.09, 0, 0, 0.13, 0, 0.022, steel, 0.038, 10, true); a.tube(0, 0.13, 0, 0, 0.133, 0, 0.034, a.flat(0xfff4c0, 1), 0.034, 10, true); break;
    case 'pliers': for (const s of [-1, 1]) { a.tube(s * 0.028, -0.08, 0, s * 0.006, 0.07, 0, 0.011, red, 0.009, 6); a.tube(s * 0.006, 0.07, 0, s * 0.012, 0.15, 0, 0.009, steel, 0.004, 6); } a.tube(0, 0.07, -0.012, 0, 0.07, 0.012, 0.012, dark, 0.012, 8, true); break;
    case 'rollerHead': a.tube(-0.12, 0, 0, 0.12, 0, 0, 0.038, white, 0.038, 12, true); for (const s of [-1, 1]) a.tube(s * 0.12, 0, 0, s * 0.135, 0, 0, 0.03, blue, 0.03, 8, true); a.tube(0.135, 0, 0, 0.135, -0.09, 0, 0.006, steel, 0.006, 5); a.tube(0.135, -0.09, 0, 0, -0.13, 0, 0.006, steel, 0.006, 5); break;
    case 'mopHead': headShape(m, 'mop', 0.6); break;
    case 'broomHead': headShape(m, 'broom'); break;
    case 'mopPole': poleShape(m, 'mop'); break;
    case 'broomPole': poleShape(m, 'broom'); break;
    case 'rod': a.tube(0, 0, 0, 0, 1, 0, 0.012, steel, 0.012, 8); break;
    case 'barrel': a.tube(0, 0, 0, 0, 0.03, 0, 0.09, dark, 0.09, 12, true); a.tube(0, 0.02, 0, 0, 0.55, 0, 0.055, blue, 0.055, 12, true); a.tube(0, 0.5, 0, 0, 0.58, 0, 0.065, steel, 0.065, 12, true); a.tube(0, 0.18, 0, 0.3, 0.06, 0.05, 0.025, dark, 0.025, 8, true); break;
    case 'pump': a.tube(-0.19, 0, 0, 0.19, 0, 0, 0.018, red, 0.018, 8, true); break;
    case 'box': { // open, with its tray and a few handles standing up
      a.block(-0.22, 0, -0.11, 0.22, 0.15, 0.11, red, dark, 0.012); a.block(-0.22, 0.15, -0.2, 0.22, 0.17, -0.11, red, red, 0.006);
      for (const x of [-0.14, -0.04]) a.tube(x, 0.14, 0.02, x + 0.05, 0.27, 0.05, 0.016, x < -0.1 ? yellow : wood, 0.016, 8, true);
      a.tube(0.08, 0.15, -0.06, 0.18, 0.2, 0.07, 0.012, steel, 0.012, 6, true); a.tube(0.02, 0.2, -0.02, 0.02, 0.22, 0.06, 0.035, blue, 0.035, 10, true);
      // A cup of coffee gone cold beside it.
      a.tube(0.32, 0, 0.05, 0.32, 0.1, 0.05, 0.035, white, 0.042, 10, true); a.tube(0.32, 0.101, 0.05, 0.32, 0.104, 0.05, 0.036, a.flat(0x4a2a14, 0.4), 0.036, 10, true); break;
    }
    case 'lamp': { // a work light on three legs
      for (let i = 0; i < 3; i++) { const t = (i / 3) * Math.PI * 2; a.tube(0, 0.55, 0, Math.cos(t) * 0.24, 0, Math.sin(t) * 0.24, 0.012, dark, 0.012, 5); }
      a.tube(0, 0.5, 0, 0, 1.08, 0, 0.016, steel, 0.016, 6); a.block(-0.13, 1.06, -0.05, 0.13, 1.24, 0.04, yellow, yellow, 0.015); a.box(-0.11, 1.075, -0.058, 0.11, 1.225, -0.05, a.flat(0xfff6d0, 1)); a.tube(0.1, 1.05, 0.02, 0.25, 0, 0.2, 0.006, dark, 0.006, 4); break;
    }
    case 'horse': { // a sawhorse with a board across it, half sawn, and offcuts under it
      for (const x of [-0.32, 0.32]) for (const s of [-1, 1]) a.tube(x, 0.56, 0, x + Math.sign(x) * 0.06, 0, s * 0.19, 0.024, wood, 0.024, 6);
      a.block(-0.42, 0.54, -0.05, 0.42, 0.61, 0.05, wood, wood, 0.01); a.block(-0.6, 0.61, -0.085, 0.16, 0.65, 0.085, a.tex('grain', 0xd8b078, 0.5), wood, 0.005); a.block(0.172, 0.61, -0.085, 0.45, 0.65, 0.085, a.tex('grain', 0xd8b078, 0.5), wood, 0.005);
      for (let i = 0; i < 4; i++) a.at(-0.2 + i * 0.13, 0, 0.1 - (i % 2) * 0.2, i * 1.3).block(-0.07, 0, -0.025, 0.07, 0.035, 0.025, wood, wood, 0.004); break;
    }
    case 'bucket': a.tube(0, 0, 0, 0, 0.27, 0, 0.12, yellow, 0.15, 12, true); a.tube(0, 0.252, 0, 0, 0.256, 0, 0.138, a.flat(0x6a6450, 0.6), 0.138, 12, true); a.tube(-0.15, 0.26, 0, 0, 0.4, 0, 0.007, steel, 0.007, 5); a.tube(0, 0.4, 0, 0.15, 0.26, 0, 0.007, steel, 0.007, 5); break;
    case 'tub': a.tube(0, 0, 0, 0, 0.22, 0, 0.14, white, 0.165, 12, true); a.tube(0, 0.222, 0, 0, 0.25, 0, 0.12, a.flat(0xcac4b4, 0.6), 0.03, 12, true); a.tube(0.04, 0.22, 0, 0.2, 0.38, 0.03, 0.012, wood, 0.012, 6); a.tube(0, 0.06, 0, 0, 0.12, 0, 0.151, blue, 0.155, 12); break;
    case 'boards': for (let i = 0; i < 4; i++) a.tube(-0.09 + i * 0.06, 0.02, 0.14 - i * 0.012, -0.09 + i * 0.065, 1.15 - i * 0.1, -0.12, 0.024, a.tex('grain', i % 2 ? 0xc89a62 : 0xa87a48, 0.4), 0.024, 4, true); for (let i = 0; i < 7; i++) a.box(0.2 + (i % 3) * 0.035, 0, (i % 4) * 0.03, 0.205 + (i % 3) * 0.035, 0.008, 0.06 + (i % 4) * 0.03, steel); break;
  }
  return m.build();
}

/** A round spot of light, bright in the middle and gone at the edge. */
function falloff() {
  const n = 32, data = new Uint8Array(n * n * 4);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const d = Math.hypot(x + 0.5 - n / 2, y + 0.5 - n / 2) / (n / 2), v = Math.round(255 * Math.max(0, 1 - d) ** 2); data.set([255, 255, 255, v], (y * n + x) * 4); }
  const t = new THREE.DataTexture(data, n, n); t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true; return t;
}

/** Where each piece of kit stands, from the worker: to their right, and ahead of them (negative). */
const PLACE: Record<Kit, [number, number, number]> = { box: [0.82, 0.05, 0.4], lamp: [-0.78, 0.12, -0.5], horse: [-0.95, -0.25, 1.35], bucket: [0.56, -0.5, 0], tub: [0.62, -0.42, 0], boards: [-0.72, -0.4, 0.5] };

export class TradesView {
  readonly group = new THREE.Group();
  private shapes = new Map<Part, THREE.BufferGeometry>(); private pool: THREE.Mesh[] = []; private used = 0;
  private glows: THREE.Mesh[] = []; private glowing = 0; private bars: THREE.Group[] = []; private barred = 0; private kits = new WeakMap<Body, { key: string; at: { x: number; z: number }[] }>();
  private X = new THREE.Vector3(); private Y = new THREE.Vector3(); private Z = new THREE.Vector3();
  private soft = new THREE.CircleGeometry(1, 20); private flat = new THREE.PlaneGeometry(1, 1);
  private light = new THREE.MeshBasicMaterial({ color: 0xffdc90, map: falloff(), transparent: true, opacity: 0.55, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false });
  private back = new THREE.MeshBasicMaterial({ color: 0x121216, fog: false }); private fill = new THREE.MeshBasicMaterial({ color: 0x35d07f, fog: false });
  constructor(private material: THREE.Material) {}

  private take(part: Part): THREE.Mesh {
    let geo = this.shapes.get(part); if (!geo) this.shapes.set(part, (geo = model(part)));
    let mesh = this.pool[this.used]; if (!mesh) { this.pool.push((mesh = new THREE.Mesh(geo, this.material))); mesh.matrixAutoUpdate = false; this.group.add(mesh); }
    this.used++; mesh.geometry = geo; mesh.visible = true; return mesh;
  }
  /** Lays a part from `from` toward `to`, its upper side as near to up as it can be, turned `roll` about its length and stretched to `long` times its size. */
  private lay(part: Part, from: V3, to: V3, roll = 0, long = 1, up?: V3) {
    const Y = this.Y.set(to[0] - from[0], to[1] - from[1], to[2] - from[2]); if (Y.lengthSq() < 1e-8) Y.set(0, 1, 0); Y.normalize();
    const Z = up ? this.Z.set(...up).addScaledVector(Y, -(up[0] * Y.x + up[1] * Y.y + up[2] * Y.z)) : this.Z.set(0, 1, 0).addScaledVector(Y, -Y.y); if (Z.lengthSq() < 1e-6) Z.set(0, 0, 1); Z.normalize();
    if (roll) Z.applyAxisAngle(Y, roll);
    this.X.crossVectors(Y, Z);
    const mesh = this.take(part); mesh.matrix.makeBasis(this.X, Y.multiplyScalar(long), Z).setPosition(from[0], from[1], from[2]);
  }
  private stand(part: Part, x: number, y: number, z: number, yaw: number) { this.take(part).matrix.makeRotationY(yaw).setPosition(x, y, z); }
  private glow(x: number, y: number, z: number, r: number, eye: { x: number; y: number; z: number }) {
    let q = this.glows[this.glowing]; if (!q) { this.glows.push((q = new THREE.Mesh(this.soft, this.light))); this.group.add(q); }
    this.glowing++; q.visible = true; q.position.set(x, y, z); q.scale.setScalar(r); q.lookAt(eye.x, eye.y, eye.z);
  }

  private hold(job: Job, grip: Grip, eye: { x: number; y: number; z: number }) {
    const b = grip.body, R = grip.right, w = toWorld(b, job.tip), tip: V3 = [w.x, w.y, w.z], t = job.tool;
    if (t === 'mop' || t === 'broom') {
      // The head stays on the floor and the pole runs from it through the hands.
      const socket: V3 = [tip[0], b.y + 0.11, tip[2]], long = Math.hypot(R[0] - socket[0], R[1] - socket[1], R[2] - socket[2]) + 0.55;
      this.stand(t === 'mop' ? 'mopHead' : 'broomHead', tip[0], b.y, tip[2], b.yaw + (job.tip[0] as number) * 0.5);
      this.lay(t === 'mop' ? 'mopPole' : 'broomPole', socket, R, 0, long);
    } else if (t === 'roller') {
      // As long a handle as reaches the wall, lying the way the hands hold it.
      const long = Math.hypot(tip[0] - R[0], tip[1] - R[1], tip[2] - R[2]), A = grip.rightAxis, end: V3 = [R[0] + A[0] * long, R[1] + A[1] * long, R[2] + A[2] * long];
      this.lay('mopPole', [R[0] - A[0] * 0.2, R[1] - A[1] * 0.2, R[2] - A[2] * 0.2], end, 0, long + 0.2);
      this.stand('rollerHead', end[0], end[1] + 0.13, end[2], b.yaw);
    } else if (t === 'pump') {
      // The barrel stands on the floor and the handle goes up and down over it.
      const base = toWorld(b, [0.04, 0, job.tip[2]]); this.stand('barrel', base.x, b.y, base.z, b.yaw);
      this.lay('rod', [base.x, b.y + 0.5, base.z], tip, 0, Math.max(0.05, tip[1] - b.y - 0.5)); this.stand('pump', tip[0], tip[1], tip[2], b.yaw);
    } else {
      // Everything else lies along the closed hand, so it cannot leave it. A saw's blade points at the work, its grip upright in the fist.
      const A = grip.rightAxis, along: V3 = [R[0] + A[0], R[1] + A[1], R[2] + A[2]];
      if (t === 'saw') this.lay(t, R, tip, 0, 1, A); else this.lay(t, R, along, job.roll);
      if (t === 'torch') { const x = R[0] + A[0] * 0.14, y = R[1] + A[1] * 0.14, z = R[2] + A[2] * 0.14; this.glow(x, y, z, 0.2, eye); this.glow(x, y, z, 0.07, eye); }
    }
  }
  private surround(g: Game, job: Job, b: Body, eye: { x: number; y: number; z: number }) {
    const key = `${b.x.toFixed(1)},${b.z.toFixed(1)},${job.kit.join()}`; let k = this.kits.get(b);
    // Set down once, clear of the walls.
    if (!k || k.key !== key) this.kits.set(b, (k = { key, at: job.kit.map(n => { const p = toWorld(b, [PLACE[n][0], 0, PLACE[n][1]]); g.walls.resolve(p, 0.24, b.y); return { x: p.x, z: p.z }; }) }));
    job.kit.forEach((n, i) => {
      const p = k.at[i], yaw = b.yaw + PLACE[n][2] + (n === 'lamp' ? Math.atan2(-PLACE[n][0], -0.6 - PLACE[n][1]) : 0);
      this.stand(n, p.x, b.y, p.z, yaw);
      if (n === 'lamp') { const x = p.x - Math.sin(yaw) * 0.08, z = p.z - Math.cos(yaw) * 0.08; this.glow(x, b.y + 1.15, z, 0.34, eye); this.glow(x, b.y + 1.15, z, 0.16, eye); }
    });
  }
  /** How far along the whole job is, over their head. */
  private bar(b: Body, done: number, eye: { x: number; y: number; z: number }) {
    let bar = this.bars[this.barred];
    if (!bar) { bar = new THREE.Group(); const under = new THREE.Mesh(this.flat, this.back), over = new THREE.Mesh(this.flat, this.fill); under.scale.set(0.42, 0.06, 1); over.position.z = 0.002; bar.add(under, over); this.bars.push(bar); this.group.add(bar); }
    this.barred++; bar.visible = true; bar.position.set(b.x, b.y + (b.trade?.low ? 1.4 : 2.12), b.z); bar.rotation.y = Math.atan2(eye.x - b.x, eye.z - b.z);
    const over = bar.children[1], k = Math.max(0.02, Math.min(1, done)); over.scale.set(0.39 * k, 0.034, 1); over.position.x = -0.195 * (1 - k);
  }
  update(g: Game, grips: readonly Grip[], eye: { x: number; y: number; z: number }) {
    this.used = this.glowing = this.barred = 0;
    for (const grip of grips) {
      const b = grip.body, job = b.trade as Job | undefined; if (!job?.tool) continue;
      this.hold(job, grip, eye); this.surround(g, job, b, eye);
      if ((b.x - eye.x) ** 2 + (b.z - eye.z) ** 2 < 100) this.bar(b, job.done, eye);
    }
    for (let i = this.used; i < this.pool.length; i++) this.pool[i].visible = false;
    for (let i = this.glowing; i < this.glows.length; i++) this.glows[i].visible = false;
    for (let i = this.barred; i < this.bars.length; i++) this.bars[i].visible = false;
    this.group.visible = this.used > 0;
  }
  dispose() { for (const s of this.shapes.values()) s.dispose(); this.soft.dispose(); this.flat.dispose(); this.light.dispose(); this.back.dispose(); this.fill.dispose(); }
}
