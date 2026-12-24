import * as THREE from 'three';
import { rigOf } from '../game/dolly';
import type { Game } from '../game/game';
import { STACK, loadOf, pushed, spaces } from '../sim/dolly';
import { CRATE_HALF } from './furniture';
import { MeshBuilder } from './mesh';
import type { Load } from './people';
import { Shape } from './shape';

/** Metres: the wheels, the bar the hands go on (up, and back from the wheels), and how far ahead of the wheels the load sits. */
const WHEEL = 0.115, BAR_Y = 1.26, BAR_Z = 0.13, AHEAD = 0.25, MOST = 8, FAR = 60;
/** How far it leans back when it is pushed, in radians. */
const LEAN = 0.2;

/** Red tubes, a toe plate and a black bar. The wheels are at x, z = 0 and the load goes ahead of them, on the negative side of z. */
function frame() {
  const m = new MeshBuilder(), a = new Shape(m, 0, 0, 0, 1, 0, 0, 1, 0.45, false, false), red = a.flat(0xd8402e), steel = a.tex('steel', 0xb0b6bc, 1), dark = a.flat(0x26282c);
  for (const s of [-1, 1]) {
    a.tube(s * 0.17, 0.03, 0, s * 0.17, 1.08, 0, 0.017, red, 0.017, 7); a.tube(s * 0.17, 1.08, 0, s * 0.2, BAR_Y, BAR_Z, 0.017, red, 0.017, 7);
    a.tube(s * 0.17, 0.42, 0, s * 0.17, WHEEL, 0.05, 0.01, steel, 0.01, 5); a.tube(s * 0.075, 0.1, 0, s * 0.075, 0.98, 0, 0.011, red, 0.011, 6);
  }
  for (const y of [0.1, 0.4, 0.7, 0.98]) a.tube(-0.17, y, 0, 0.17, y, 0, 0.012, red, 0.012, 6);
  a.tube(-0.27, BAR_Y, BAR_Z, 0.27, BAR_Y, BAR_Z, 0.02, dark, 0.02, 8); a.tube(-0.24, WHEEL, 0.05, 0.24, WHEEL, 0.05, 0.012, steel, 0.012, 6);
  a.block(-0.21, 0.022, -0.4, 0.21, 0.04, 0.01, steel, undefined, 0.004);
  return m.build();
}
function wheels() {
  const m = new MeshBuilder(), a = new Shape(m, 0, 0, 0, 1, 0, 0, 1, 0.45, false, false), tire = a.flat(0x1e2024), hub = a.flat(0xd8dcd8);
  for (const s of [-1, 1]) {
    a.tube(s * 0.205, 0, 0, s * 0.255, 0, 0, WHEEL, tire, WHEEL, 14, true); a.tube(s * 0.2, 0, 0, s * 0.26, 0, 0, 0.06, hub, 0.06, 10, true);
    // Something off center, so that the turning shows.
    for (let i = 0; i < 3; i++) { const k = i * 2.094; a.tube(s * 0.2, Math.sin(k) * 0.04, Math.cos(k) * 0.04, s * 0.263, Math.sin(k) * 0.04, Math.cos(k) * 0.04, 0.012, tire, 0.012, 5, true); }
  }
  return m.build();
}

/** Every hand truck near the player: two instanced draws, and a place for each crate that CrateView draws with the rest. */
export class DollyView {
  readonly group = new THREE.Group(); readonly crates: { kind: Load | 'furn'; at: THREE.Matrix4 }[] = [];
  /** Where the bar of the one being pushed is, up from the eyes and ahead of them. */
  bar: { y: number; z: number } | null = null;
  private body: THREE.InstancedMesh | null = null; private wheel: THREE.InstancedMesh | null = null;
  private M = new THREE.Matrix4(); private P = new THREE.Matrix4(); private R = new THREE.Matrix4(); private E = new THREE.Euler(0, 0, 0, 'YXZ'); private V = new THREE.Vector3();
  constructor(private mat: THREE.Material) {}
  update(g: Game, eye: THREE.Vector3) {
    this.crates.length = 0; this.bar = null; const list = g.sim.state.x.dolly.list; if (!list.length && !this.body) return;
    if (!this.body) { this.body = new THREE.InstancedMesh(frame(), this.mat, MOST); this.wheel = new THREE.InstancedMesh(wheels(), this.mat, MOST); for (const m of [this.body, this.wheel]) { m.frustumCulled = false; this.group.add(m); } }
    const rig = rigOf(g), mine = pushed(g.sim); let n = 0;
    for (const t of list) {
      if (n >= MOST || (t.x - eye.x) ** 2 + (t.z - eye.z) ** 2 > FAR * FAR) continue;
      const r = rig?.id === t.id ? rig : null, lean = (r?.lean ?? 0) * LEAN, yaw = t.yaw + (r?.off.yaw ?? 0);
      // It tips about the axle, and sways about the ground between the wheels.
      this.M.makeRotationFromEuler(this.E.set(0, yaw, r?.roll ?? 0)).setPosition(t.x + (r?.off.x ?? 0) + Math.sin(yaw) * AHEAD, t.y + (r?.off.y ?? 0), t.z + (r?.off.z ?? 0) + Math.cos(yaw) * AHEAD);
      this.P.copy(this.M).multiply(this.R.makeTranslation(0, WHEEL, 0.05)); this.wheel!.setMatrixAt(n, this.R.makeRotationX(-(r?.spin ?? 0) / WHEEL).premultiply(this.P));
      this.P.multiply(this.R.makeRotationX(lean)).multiply(this.R.makeTranslation(0, -WHEEL, -0.05)); this.body!.setMatrixAt(n++, this.P);
      let y = STACK.base;
      for (const c of loadOf(g.sim, t)) {
        const size = c.furn ? 1.1 : STACK.size, at = new THREE.Matrix4().makeScale(size, size, size).setPosition(0, y, -0.03 - CRATE_HALF * size).premultiply(this.P);
        this.crates.push({ kind: c.furn ? 'furn' : c.item!, at }); y += STACK.tall * spaces(c);
      }
      if (t === mine) { const v = this.V.set(0, BAR_Y, BAR_Z).applyMatrix4(this.P), p = g.player; this.bar = { y: v.y - eye.y, z: (v.x - eye.x) * Math.sin(p.yaw) + (v.z - eye.z) * Math.cos(p.yaw) }; }
    }
    for (const m of [this.body, this.wheel!]) { m.count = n; m.visible = n > 0; m.instanceMatrix.needsUpdate = true; }
  }
}
