import * as THREE from 'three';
import type { Box, Colliders } from '../game/physics';
import { CURB, entryU, lotFrame, type City } from '../world/city';
import { DOOR_H, type Opening } from '../world/interior';
import { MeshBuilder } from './mesh';

const COLORS: Record<string, number[]> = { street: [0x9cc0b0, 0xd89080, 0x90a0c0, 0xc8b088], unit: [0xc8a080, 0xb0a890, 0xa88878], inner: [0xf0e8d8], staff: [0x9aa8a8], roof: [0x8a9490] };
export interface Door { key: number; lot: number; o: Opening; y: number; open: boolean; box: Box; slot: number }
const ROOM_FOR = 420;

/** Every door in play as one instanced mesh: one street door per building, plus those on the floors that are loaded. */
export class Doors {
  readonly mesh: THREE.InstancedMesh; readonly all = new Map<number, Door>();
  private slots: (Door | null)[] = []; private M = new THREE.Matrix4(); private S = new THREE.Matrix4();
  constructor(private city: City, mat: THREE.Material, private walls: Colliders) {
    const m = new MeshBuilder(); m.box(0, 0, -0.035, 1, DOOR_H, 0.035, { tex: 'door', tint: 1, glow: 0.45 });
    this.mesh = new THREE.InstancedMesh(m.build(), mat, city.lots.length + ROOM_FOR); this.mesh.count = 0; this.mesh.frustumCulled = false; this.mesh.setColorAt(0, new THREE.Color());
    for (const l of city.lots) this.add(l.id, { u: entryU(l), v: 0.06, along: 'u', w: 1.2, h: DOOR_H, type: 'street', place: -1, key: l.id * 10000 + 9999 }, CURB);
  }
  add(lot: number, o: Opening, y: number) {
    const f = lotFrame(this.city.lots[lot]), h = o.w / 2, [a, b] = o.along === 'u' ? [f.at(o.u - h, o.v - 0.05), f.at(o.u + h, o.v + 0.05)] : [f.at(o.u - 0.05, o.v - h), f.at(o.u + 0.05, o.v + h)];
    let slot = this.slots.indexOf(null); if (slot < 0) slot = this.slots.length;
    if (slot >= this.mesh.instanceMatrix.count) return;
    const d: Door = { key: o.key, lot, o, y, open: false, box: this.walls.add(...a, ...b, y, y + o.h), slot }, c = COLORS[o.type!];
    this.slots[slot] = d; this.all.set(d.key, d); this.mesh.count = this.slots.length;
    this.mesh.setColorAt(slot, new THREE.Color(c[(lot + o.key) % c.length])); this.mesh.instanceColor!.needsUpdate = true; this.pose(d);
  }
  remove(keys: number[]) {
    for (const k of keys) { const d = this.all.get(k); if (!d) continue; this.all.delete(k); this.slots[d.slot] = null; this.walls.remove([d.box]); this.mesh.setMatrixAt(d.slot, this.M.makeScale(0, 0, 0)); }
    while (this.slots.length && !this.slots[this.slots.length - 1]) this.slots.pop();
    this.mesh.count = this.slots.length; this.mesh.instanceMatrix.needsUpdate = true;
  }
  set(d: Door, open: boolean) { if (d.open === open) return; d.open = open; this.pose(d); }
  point(d: Door) { const [x, z] = lotFrame(this.city.lots[d.lot]).at(d.o.u, d.o.v); return { x, y: d.y + 1.15, z }; }
  private pose(d: Door) {
    // The leaf hangs from the end of the opening with the higher u or v, and swings into the building.
    const f = lotFrame(this.city.lots[d.lot]), { o } = d, h = o.w / 2, along = o.along === 'u', [x, z] = along ? f.at(o.u + h, o.v) : f.at(o.u, o.v + h), dx = along ? -f.rx : -f.nx, dz = along ? -f.rz : -f.nz;
    this.M.makeRotationY(Math.atan2(-dz, dx) + (d.open ? -Math.PI * 0.52 : 0)).setPosition(x, d.y, z).multiply(this.S.makeScale(o.w, o.h / DOOR_H, 1));
    this.mesh.setMatrixAt(d.slot, this.M); this.mesh.instanceMatrix.needsUpdate = true;
    // An open door is out of the way: its box shrinks to nothing.
    d.box.y1 = d.open ? d.box.y0 : d.y + o.h;
  }
}
