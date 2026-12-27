import * as THREE from 'three';
import { cameraYaw, cameras, clockOf, frontOf, loadedFloor, piles, spotOf, type Pile } from '../game/storage';
import type { Game } from '../game/game';
import { FURN } from '../sim/data';
import { lotStore, type Thing } from '../sim/storage';
import { lotFrame } from '../world/city';
import { mainRoom } from '../world/interior';
import { furniture } from './furniture';
import { load, LOAD_W } from './goods';
import { MeshBuilder } from './mesh';
import { Shape } from './shape';

/** One thing in a unit, about its own spot, with x along the front and z toward the door. */
function draw(a: Shape, t: Thing, size: number) {
  const wood = a.flat(0x8a6a48), dark = a.flat(0x26282c);
  if (t.furn) {
    const s = FURN[t.furn], k = Math.min(1, size / Math.max(s.w, s.d));
    const o = a.at(-(s.w * k) / 2, 0, -(s.d * k) / 2), [x, y, z] = o.world(0, 0, 0), [x1, , z1] = o.world(k, 0, 0), [x2, , z2] = o.world(0, 0, k);
    furniture(new Shape(o.m, x, y, z, x1 - x, z1 - z, x2 - x, z2 - z, a.glow, true), t.furn, { growing: 0, done: 0 });
  } else if (t.item) load(a.at(-LOAD_W / 2, 0, -LOAD_W / 2), t.item);
  else if (t.car) {
    const bike = /bike/.test(t.car.kind), w = bike ? 0.36 : 0.55, d = bike ? 0.95 : 1.05, h = bike ? 0.95 : 1.05, tarp = a.flat(0x3a5a78), fold = a.flat(0x4a6a88);
    for (const x of [-w, w - 0.12]) for (const z of [-d + 0.15, d - 0.4]) a.tube(x, 0.22, z, x + 0.12, 0.22, z, 0.22, dark, 0.22, 10, true);
    a.block(-w, 0.24, -d, w, h * 0.7, d, tarp, fold, 0.14); a.block(-w * 0.8, h * 0.7, -d * 0.45, w * 0.8, h, d * 0.35, tarp, fold, 0.16);
  } else if (t.cash) {
    // Never seen from the door: a panel on the wall that does not sit flush.
    a.at(0, 0, -0.42, 0).box(-0.22, 1.0, -0.02, 0.22, 1.45, 0.03, a.flat(0x8a8478), a.flat(0x9a9488)); a.box(-0.04, 1.3, -0.4, 0.14, 1.34, -0.38, a.flat(0x4a8a3a, 1));
  } else {
    a.block(-0.18, 0, -0.18, 0.18, 0.42, 0.18, wood, a.flat(0x9a7a58), 0.03);
    if (t.find === 'watch') a.can(0, 0, 0.07, 0.42, 0.46, a.flat(0xd8b040, 1), a.flat(0xf0f0e8, 1), 10);
    else { a.block(-0.09, 0.42, -0.07, 0.09, 0.5, 0.07, a.flat(0x5a1a2a), undefined, 0.02); a.box(-0.03, 0.5, -0.02, 0.03, 0.53, 0.02, a.flat(t.find === 'necklace' ? 0x90e0f0 : 0xf8d050, 1)); }
  }
}
function build(g: Game, list: Pile[]) {
  const m = new MeshBuilder(), l = lotStore(g.sim)!, f = lotFrame(l);
  for (const q of list) {
    const r = mainRoom(g.city, q.place), out = frontOf(g, q.place).out, size = Math.min(1.1, (r.u1 - r.u0) / 2 - 0.12), car = q.things.findIndex(t => t.car);
    q.things.forEach((t, i) => {
      // A car or bike takes one side to itself.
      const at = spotOf(g, q.place, car < 0 || i === car ? i : (i < car ? i : i - 1) * 2 + 1), [x, z] = f.at(at.u, at.v);
      draw(new Shape(m, x, at.y, z, f.rx * out, f.rz * out, f.nx * -out, f.nz * -out, 0.85, true), t, size);
    });
  }
  return m.build();
}
function camera() {
  const m = new MeshBuilder(), a = new Shape(m, 0, 0, 0, 1, 0, 0, 1, 0.9, true, false);
  // It looks down its own -z, like the player.
  a.box(-0.02, 0, -0.02, 0.02, 0.18, 0.02, a.flat(0x6a6e74)); a.block(-0.08, -0.08, -0.2, 0.08, 0.05, 0.1, a.flat(0xe8e8ec), undefined, 0.02);
  a.box(-0.04, -0.05, -0.23, 0.04, 0.02, -0.2, a.flat(0x101216)); a.box(0.045, -0.01, -0.206, 0.07, 0.015, -0.2, a.flat(0xff3020, 1));
  return m.build();
}

/** What is standing in the open units, and the cameras over the corridors. Built again only when something changes. */
export class StorageView {
  readonly group = new THREE.Group(); private mesh: THREE.Mesh | null = null; private key = ''; private cams: THREE.Mesh[] = []; private lens: THREE.BufferGeometry | null = null;
  constructor(private mat: THREE.Material) {}
  update(g: Game) {
    const l = lotStore(g.sim), here = !!l && g.interiors.active.has(l.id);
    this.group.visible = here; if (!here) return;
    const list = piles(g), key = list.map(q => `${q.place}:${q.things.map(t => t.name).join()}`).join('|');
    if (key !== this.key) {
      this.key = key; if (this.mesh) { this.group.remove(this.mesh); this.mesh.geometry.dispose(); this.mesh = null; }
      if (list.length) { this.mesh = new THREE.Mesh(build(g, list), this.mat); this.group.add(this.mesh); }
    }
    const t = clockOf(g);
    cameras(g).forEach((c, i) => {
      let m = this.cams[i];
      if (!m) { m = this.cams[i] = new THREE.Mesh(this.lens ??= camera(), this.mat); m.position.set(c.x, c.y, c.z); this.group.add(m); }
      m.visible = loadedFloor(g, c.level); m.rotation.y = cameraYaw(c, t);
    });
  }
}
