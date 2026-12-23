import * as THREE from 'three';
import { dist2 } from '../core/rng';
import type { Game } from '../game/game';
import { CASHBOX, banksOf, cashboxCount, drawerFull, goldIn, openSafeOf } from '../sim/heist';
import { CURB, lotFrame, lotPoint, type Lot } from '../world/city';
import { TRAY, casherSafe, cashboxes, planOf, strongroom, tellerDrawers } from '../world/interior';
import { MeshBuilder, type Paint } from './mesh';

const flat = (color: number, glow = 0.5): Paint => ({ tex: 'white', color, glow });
const BILLS = 96, NEAR = 30;

/** A box in a lot's own u and v, drawn about an origin. Lots face the compass, so it stays square to the axes. */
function boxer(m: MeshBuilder, l: Lot) {
  const f = lotFrame(l);
  return (u0: number, y0: number, v0: number, u1: number, y1: number, v1: number, p: Paint) => {
    const ax = u0 * f.rx + v0 * f.nx, az = u0 * f.rz + v0 * f.nz, bx = u1 * f.rx + v1 * f.nx, bz = u1 * f.rz + v1 * f.nz;
    m.box(Math.min(ax, bx), y0, Math.min(az, bz), Math.max(ax, bx), y1, Math.max(az, bz), p);
  };
}

interface Slider { mesh: THREE.Mesh; hole: THREE.Mesh; home: THREE.Vector3; out: THREE.Vector3; at: number; full: () => boolean }
interface Safe { door: THREE.Mesh; wads: THREE.Mesh[]; swing: number; at: number }
interface Room { group: THREE.Group; drawers: Slider[]; safe: Safe | null; bars: THREE.Mesh[] }
interface Bill { from: THREE.Vector3; lift: THREE.Vector3; t: number; time: number; spin: number }

/** What moves at a bank or a check casher: drawers sliding out, the safe door, gold on the tray, and bills in the air. */
export class BankView {
  readonly group = new THREE.Group();
  private rooms = new Map<number, Room>(); private bankLots: Lot[] | null = null; private bills: Bill[] = []; private air: THREE.InstancedMesh;
  private M = new THREE.Matrix4(); private Q = new THREE.Quaternion(); private E = new THREE.Euler(); private P = new THREE.Vector3(); private S = new THREE.Vector3(); private to = new THREE.Vector3();
  constructor(private mat: THREE.Material) {
    const m = new MeshBuilder(); m.box(-0.065, -0.003, -0.032, 0.065, 0.003, 0.032, flat(0x86c878, 1)); m.box(-0.018, -0.004, -0.02, 0.018, 0.004, 0.02, flat(0xe4f0d8, 1));
    this.air = new THREE.InstancedMesh(m.build(), mat, BILLS); this.air.count = 0; this.air.frustumCulled = false; this.group.add(this.air);
  }
  private mesh(draw: (m: MeshBuilder) => void, into: THREE.Group, x: number, y: number, z: number) { const m = new MeshBuilder(); draw(m); const q = new THREE.Mesh(m.build(), this.mat); q.position.set(x, y, z); into.add(q); return q; }

  /** A drawer whose closed front is at u, v, pulling out along du, dv. Nothing of it shows while it is shut. */
  private slider(g: THREE.Group, l: Lot, u: number, v: number, y: number, du: number, dv: number, w: number, far: number, full: () => boolean): Slider {
    const f = lotFrame(l), [x, z] = f.at(u, v), D = 0.34, H = 0.11;
    // Across the drawer and back into it, as steps in u and v.
    const at = (b: ReturnType<typeof boxer>, s0: number, y0: number, d0: number, s1: number, y1: number, d1: number, p: Paint) => (dv ? b(s0, y0, d0 * dv, s1, y1, d1 * dv, p) : b(d0 * du, y0, s0, d1 * du, y1, s1, p));
    const mesh = this.mesh(m => {
      const b = boxer(m, l), steel = flat(0xa8b0b8), side = flat(0x70767e), brass = flat(0xe0c078, 0.9);
      at(b, -w / 2, -H, -0.02, w / 2, H, 0, steel); at(b, -0.08, -0.02, 0, 0.08, 0.02, 0.025, brass);
      for (const s of [-1, 1]) at(b, s * (w / 2 - 0.02) - 0.012, -H, -D, s * (w / 2 - 0.02) + 0.012, H * 0.55, -0.02, side);
      at(b, -w / 2 + 0.02, -H, -D, w / 2 - 0.02, -H + 0.02, -0.02, side); at(b, -w / 2 + 0.02, -H, -D, w / 2 - 0.02, H * 0.55, -D + 0.02, side);
      // Dividers, and the few coins nobody wanted.
      for (const s of [-w / 6, w / 6]) at(b, s - 0.006, -H + 0.02, -D, s + 0.006, -0.01, -0.02, steel);
      for (let i = 0; i < 4; i++) at(b, -w / 3 + i * w * 0.21, -H + 0.02, -0.12 - (i % 2) * 0.09, -w / 3 + i * w * 0.21 + 0.035, -H + 0.035, -0.085 - (i % 2) * 0.09, brass);
    }, g, x, y, z);
    const hole = this.mesh(m => at(boxer(m, l), -w / 2, -H, -0.004, w / 2, H, 0.001, flat(0x14161a, 0.3)), g, x, y, z);
    const out = new THREE.Vector3(f.rx * du + f.nx * dv, 0, f.rz * du + f.nz * dv).multiplyScalar(far);
    return { mesh, hole, home: mesh.position.clone(), out, at: full() ? 0 : 1, full };
  }

  private build(g: Game, l: Lot): Room {
    const group = new THREE.Group(), f = lotFrame(l), sim = g.sim, room: Room = { group, drawers: [], safe: null, bars: [] };
    tellerDrawers(l).forEach((q, i) => room.drawers.push(this.slider(group, l, q.u, q.v - 0.015, CURB + 0.83, 0, 1, 0.52, 0.32, () => drawerFull(sim, l, i))));
    const vault = l.biz === 'bank' ? strongroom(g.city, l.id) : undefined;
    if (vault) {
      const y = planOf(g.city, l.id).levels.find(v => v.n === -1)!.y;
      cashboxes(vault).slice(0, cashboxCount(sim, l)).forEach((q, i) => room.drawers.push(this.slider(group, l, vault.u0 + q.u - 0.06, vault.v0 + q.v, y + q.y, -1, 0, 0.42, 0.28, () => drawerFull(sim, l, CASHBOX + i))));
      for (let i = 0; i < 6; i++) {
        const [x, z] = f.at((vault.u0 + vault.u1) / 2 + TRAY.du - 0.22 + (i % 3) * 0.22 + (i > 2 ? 0.05 : 0), vault.v0 + TRAY.v);
        room.bars.push(this.mesh(m => {
          const b = boxer(m, l), gold = flat(0xf0b828, 0.85), top = flat(0xffe070, 1);
          b(-0.065, 0, -0.14, 0.065, 0.035, 0.14, gold); b(-0.05, 0.035, -0.125, 0.05, 0.065, 0.125, gold); b(-0.035, 0.065, -0.09, 0.035, 0.068, 0.09, top);
        }, group, x, y + TRAY.y + (i > 2 ? 0.068 : 0), z));
      }
    }
    if (l.biz === 'checks') {
      const s = casherSafe(l), [hx, hz] = f.at(s.u - 0.36, s.v - 0.26);
      const door = this.mesh(m => {
        const b = boxer(m, l), steel = flat(0x4a525c), rim = flat(0x6a737e), brass = flat(0xe0c078, 0.9), dark = flat(0x202226);
        b(0, 0.02, -0.05, 0.72, 0.9, 0, steel); b(0.05, 0.08, -0.062, 0.67, 0.84, -0.05, rim);
        b(0.27, 0.45, -0.085, 0.45, 0.63, -0.062, brass); b(0.33, 0.51, -0.1, 0.39, 0.57, -0.085, dark);
        b(0.52, 0.5, -0.11, 0.56, 0.54, -0.062, brass); b(0.46, 0.505, -0.125, 0.62, 0.535, -0.105, brass);
        for (const y of [0.18, 0.68]) b(-0.015, y, -0.07, 0.03, y + 0.1, -0.03, dark);
      }, group, hx, CURB, hz);
      const wads = Array.from({ length: 12 }, (_, i) => {
        const [x, z] = f.at(s.u - 0.19 + (i % 3) * 0.19, s.v - 0.12 - (Math.floor(i / 3) % 2) * 0.16);
        return this.mesh(m => { const b = boxer(m, l); b(-0.075, 0, -0.06, 0.075, 0.07, 0.06, flat(0x7cb870, 0.9)); b(-0.02, -0.001, -0.062, 0.02, 0.072, 0.062, flat(0xf0ecd8, 0.9)); }, group, x, CURB + (i < 6 ? 0.14 : 0.5), z);
      });
      room.safe = { door, wads, swing: 0, at: openSafeOf(sim, l) ? 1 : 0 };
    }
    this.group.add(group); return room;
  }
  private drop(id: number) { const r = this.rooms.get(id)!; this.group.remove(r.group); r.group.traverse(o => { if (o instanceof THREE.Mesh) o.geometry.dispose(); }); this.rooms.delete(id); }

  update(g: Game, camera: THREE.Camera, dt: number) {
    const p = g.player, sim = g.sim, h = sim.state.x.heist, here = new Set<number>();
    this.bankLots ??= g.city.lots.filter(l => l.biz === 'bank' || l.biz === 'checks');
    const lots = this.bankLots.filter(l => (q => dist2(q.x, q.z, p.x, p.z) < NEAR * NEAR)(lotPoint(l, -2)) && g.interiors.at(...lotFrame(l).at(lotFrame(l).w / 2, 2)));
    for (const l of lots) {
      here.add(l.id);
      const room = this.rooms.get(l.id) ?? this.rooms.set(l.id, this.build(g, l)).get(l.id)!;
      for (const d of room.drawers) {
        const want = d.full() ? 0 : 1; d.at = want > d.at ? Math.min(1, d.at + dt / 0.28) : Math.max(0, d.at - dt / 0.28);
        // Quick off the mark, then easing to its stop.
        const k = 1 - (1 - d.at) * (1 - d.at); d.mesh.visible = d.hole.visible = d.at > 0; d.mesh.position.copy(d.home).addScaledVector(d.out, k);
      }
      if (room.safe) {
        const s = room.safe, open = openSafeOf(sim, l), f = lotFrame(l);
        s.at = open ? Math.min(1, s.at + dt / 0.9) : Math.max(0, s.at - dt / 0.9);
        const turn = Math.sign(f.rx * f.nz - f.rz * f.nx) || 1;
        s.door.rotation.y = turn * 1.75 * s.at * s.at * (3 - 2 * s.at);
        const n = open ? Math.min(12, Math.ceil(open.cash / 300)) : 0; s.wads.forEach((w, i) => { w.visible = i < n; });
      }
      if (room.bars.length) { const n = h.live && h.at === l.id ? h.tray : goldIn(sim, banksOf(g.city).find(b => b.id === l.id)!); room.bars.forEach((b, i) => { b.visible = i < n; }); }
    }
    for (const id of [...this.rooms.keys()]) if (!here.has(id)) this.drop(id);
    this.fly(g, camera, dt);
  }

  /** Bills come out of the drawer in a stream, loop up, and are sucked in below the player's eyes. */
  private fly(g: Game, camera: THREE.Camera, dt: number) {
    if (g.bursts.length === 0 && this.bills.length === 0) { if (this.air.visible) { this.air.count = 0; this.air.visible = false; } return; }
    for (const b of g.bursts.splice(0)) for (let i = 0; i < b.n && this.bills.length < BILLS; i++) {
      const from = new THREE.Vector3(b.x + (Math.random() - 0.5) * 0.24, b.y, b.z + (Math.random() - 0.5) * 0.24);
      this.bills.push({ from, lift: new THREE.Vector3((Math.random() - 0.5) * 0.7, 0.25 + Math.random() * 0.45, (Math.random() - 0.5) * 0.7), t: -(b.wait + (i / b.n) * 0.45), time: 0.45 + Math.random() * 0.25, spin: Math.random() * 6 });
    }
    camera.getWorldDirection(this.to); this.to.multiplyScalar(0.35).add(camera.position); this.to.y -= 0.22;
    let n = 0;
    this.bills = this.bills.filter(b => (b.t += dt) < b.time);
    for (const b of this.bills) {
      if (b.t < 0) continue;
      // A curve from the drawer to the player, slow to leave and fast to arrive.
      const k = b.t / b.time, e = k * k * (1.6 - 0.6 * k), a = (1 - e) * (1 - e), m = 2 * e * (1 - e), c = e * e;
      this.P.set(a * b.from.x + m * (b.from.x + b.lift.x) + c * this.to.x, a * b.from.y + m * (b.from.y + b.lift.y) + c * this.to.y, a * b.from.z + m * (b.from.z + b.lift.z) + c * this.to.z);
      this.Q.setFromEuler(this.E.set(Math.sin(b.spin + b.t * 11) * 1.1, b.spin + b.t * 7, Math.cos(b.spin + b.t * 9) * 0.6));
      this.air.setMatrixAt(n++, this.M.compose(this.P, this.Q, this.S.setScalar(k > 0.8 ? 1 - (k - 0.8) * 3.5 : 1)));
    }
    this.air.count = n; this.air.visible = n > 0; if (n) this.air.instanceMatrix.needsUpdate = true;
  }
}
