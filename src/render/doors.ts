import * as THREE from 'three';
import type { Box, Colliders } from '../game/physics';
import { BAY_H, CURB, baysIn, frontDoors, streetShop, lotFrame, type City, type Lot } from '../world/city';
import { BACK_W, backDoorsOf } from '../world/backdoors';
import { frontKind, shopDoor } from '../world/fixtures';
import { DOOR_H, lockOn, type Lock, type Opening } from '../world/interior';
import type { Glass } from './glass';
import { MeshBuilder, type Paint } from './mesh';

const COLORS: Record<string, number[]> = { rollup: [0xe8742c], back: [0x8a9490, 0x7a5a50, 0x5f7486, 0x86806c], street: [0x9cc0b0, 0xd89080, 0x90a0c0, 0xc8b088], unit: [0xc8a080, 0xb0a890, 0xa88878], inner: [0xf0e8d8], staff: [0x9aa8a8], roof: [0x8a9490], stair: [0x6c747c] };
const SHOP_COLORS: Record<string, number[]> = { glass: [0x34383e, 0xa8aeb4, 0x7a5038, 0x3a6054, 0xe0dcd0], stone: [0xb89850], pub: [0x9a5a48, 0x5a7a64, 0x80506a], roller: [0x9aa4ac], blank: [0x8a949c], house: [0xb06050] };
/** Warehouse doors. */
const STEEL = [0x9aaab4, 0x8a9a7c, 0xb0705c, 0xa8a498];
/** A barn's doors are boards, painted once. */
const TIMBER = [0x8a5a40, 0x7a4c38, 0x946a4c];
export const STREET_KEY = (lot: number) => lot * 10000 + 9999, SHOP_KEY = (lot: number) => lot * 10000 + 9998;

interface Leaf { batch: Batch; slot: number; /** The pane in it, or -1. */ pane: number; /** 1 hangs from the high end of the opening, -1 from the low end. */ end: 1 | -1 }
export interface Door {
  key: number; lot: number; o: Opening; x: number; y: number; z: number; box: Box; lock: Lock | null; leaves: Leaf[];
  open: boolean; /** How far open it is, 0 to 1. */ t: number; /** Which way it swings: 1 into the building. */ dir: 1 | -1;
  /** It shuts itself. True of every shop door, and of any door somebody else opened. */ closer: boolean; hold: number;
  /** How far a badly hung leaf has dropped at its handle edge, in radians. */ sag?: number;
}
export interface Walker { x: number; y: number; z: number; /** Unit direction they are heading, or 0, 0. */ dx: number; dz: number; /** Opens any door in the way, not only shop doors. */ opens: boolean }
export type DoorSound = 'latch' | 'shut' | 'chime' | 'rollup';
const ROOM_FOR = 420, SWING = Math.PI * 0.52;

/** One kind of door leaf, instanced. */
class Batch {
  readonly mesh: THREE.InstancedMesh; private slots: boolean[] = [];
  private mats: Float32Array; private cols: Float32Array; private pos: Float32Array; private dirty = true;
  private cx = Infinity; private cz = Infinity; private fx = 0; private fz = 0; private lastFar = 0; private C = new THREE.Color();
  constructor(geo: THREE.BufferGeometry, mat: THREE.Material, max: number) {
    this.mesh = new THREE.InstancedMesh(geo, mat, max); this.mesh.count = 0; this.mesh.frustumCulled = false; this.mesh.setColorAt(0, new THREE.Color());
    this.mats = new Float32Array(max * 16); this.cols = new Float32Array(max * 3); this.pos = new Float32Array(max * 2);
  }
  take(color: number): number {
    let i = this.slots.indexOf(false); if (i < 0) i = this.slots.length; if (i >= this.mesh.instanceMatrix.count) return -1;
    this.slots[i] = true; this.C.setHex(color);
    this.cols[i * 3] = this.C.r; this.cols[i * 3 + 1] = this.C.g; this.cols[i * 3 + 2] = this.C.b;
    this.dirty = true; return i;
  }
  free(i: number, none: THREE.Matrix4) { this.slots[i] = false; this.put(i, none); while (this.slots.length && !this.slots[this.slots.length - 1]) this.slots.pop(); this.dirty = true; }
  put(i: number, m: THREE.Matrix4) {
    this.mats.set(m.elements, i * 16); this.pos[i * 2] = m.elements[12]; this.pos[i * 2 + 1] = m.elements[14];
    this.dirty = true;
  }
  /** Compacts only doors within fog distance and ahead of the camera into the GPU buffers. */
  cull(ex: number, ez: number, fx: number, fz: number, far: number, behind: number) {
    if (!this.dirty && (ex - this.cx) ** 2 + (ez - this.cz) ** 2 < 36 && fx * this.fx + fz * this.fz > 0.985 && Math.abs(far - this.lastFar) < 5) return;
    this.cx = ex; this.cz = ez; this.fx = fx; this.fz = fz; this.lastFar = far; this.dirty = false;
    const dstM = this.mesh.instanceMatrix.array as Float32Array, dstC = this.mesh.instanceColor!.array as Float32Array, r2 = (far + 14) ** 2; let n = 0;
    for (let i = 0, len = this.slots.length; i < len; i++) {
      if (!this.slots[i]) continue;
      const dx = this.pos[i * 2] - ex, dz = this.pos[i * 2 + 1] - ez;
      if (dx * dx + dz * dz >= r2 || dx * fx + dz * fz <= -behind) continue;
      dstM.set(this.mats.subarray(i * 16, i * 16 + 16), n * 16);
      dstC[n * 3] = this.cols[i * 3]; dstC[n * 3 + 1] = this.cols[i * 3 + 1]; dstC[n * 3 + 2] = this.cols[i * 3 + 2]; n++;
    }
    this.mesh.count = n; this.mesh.visible = n > 0;
    if (n > 0) { this.mesh.instanceMatrix.needsUpdate = true; this.mesh.instanceColor!.needsUpdate = true; }
  }
}
const flat = (color: number): Paint => ({ tex: 'white', color, glow: 0.4 });
/** Both leaves are a metre wide, hung at the origin, and stretched to fit. The handle is at the far end. */
function solidLeaf() {
  const m = new MeshBuilder(); m.box(0, 0, -0.03, 1, DOOR_H, 0.03, { tex: 'door', tint: 1, glow: 0.45 });
  for (const s of [-1, 1]) { const a = s * 0.03, b = s * 0.075; m.box(0.86, 1.02, Math.min(a, b), 0.9, 1.06, Math.max(a, b), flat(0xc8b070)); m.box(0.77, 1.025, Math.min(b, b + s * 0.02), 0.9, 1.055, Math.max(b, b + s * 0.02), flat(0xe0c880)); }
  return m.build();
}
function glazedLeaf() {
  const m = new MeshBuilder(), f: Paint = { tex: 'white', tint: 1, glow: 0.35 }, steel = flat(0xc8ccd0), T = 0.028;
  m.box(0, 0, -T, 0.09, DOOR_H, T, f); m.box(0.91, 0, -T, 1, DOOR_H, T, f); m.box(0.09, 0, -T, 0.91, 0.26, T, f); m.box(0.09, DOOR_H - 0.1, -T, 0.91, DOOR_H, T, f);
  m.box(0.09, 1, -0.075, 0.91, 1.05, -0.05, steel); m.box(0.83, 0.8, 0.05, 0.87, 1.4, 0.075, steel); // a push bar one side, a pull handle the other
  return m.build();
}

/** The door of a storage unit: slats of painted steel that wind up out of the way. */
function rollLeaf() {
  const m = new MeshBuilder(), f: Paint = { tex: 'metal', tint: 1, glow: 0.5, scale: 1.2 };
  for (let i = 0; i < 12; i++) m.box(0, (i * DOOR_H) / 12, -0.02 - (i % 2) * 0.012, 1, ((i + 1) * DOOR_H) / 12, 0.02 + (i % 2) * 0.012, f);
  for (const s of [-1, 1]) { const a = Math.min(s * 0.03, s * 0.07), b = Math.max(s * 0.03, s * 0.07); m.box(0.42, 0.14, a, 0.58, 0.19, b, flat(0x2a2c30)); m.box(0.46, 0.04, a, 0.54, 0.13, b, flat(0xd8b048)); }
  return m.build();
}
/** Half of a warehouse door: sheet steel in a frame, with a brace across it. */
function barnLeaf() {
  const m = new MeshBuilder(), f = flat(0x4a4e52); m.box(0, 0, -0.03, 1, DOOR_H, 0.03, { tex: 'metal', tint: 1, glow: 0.35, scale: 1.2 });
  for (const s of [-1, 1]) { const a = Math.min(s * 0.03, s * 0.055), b = Math.max(s * 0.03, s * 0.055); for (const y of [0.05, 1, DOOR_H - 0.15]) m.box(0.02, y, a, 0.98, y + 0.1, b, f); m.box(0.9, 0.85, s < 0 ? -0.1 : 0.055, 0.94, 1.25, s < 0 ? -0.055 : 0.1, flat(0xc8b070)); }
  return m.build();
}

/** Every door in play: one street door per building and a back door for most, the big doors of warehouses, one shop door per business on the street, and those on the floors that are loaded. */
export class Doors {
  readonly group = new THREE.Group(); readonly all = new Map<number, Door>();
  private solid: Batch; private glazed: Batch; private barn: Batch; private roll: Batch; private moving = new Set<Door>(); private last = { x: 0, z: 0 };
  private M = new THREE.Matrix4(); private S = new THREE.Matrix4(); private T = new THREE.Matrix4(); private V = new THREE.Vector3(); private none = new THREE.Matrix4().makeScale(0, 0, 0);
  constructor(private city: City, mat: THREE.Material, private walls: Colliders, private glass: Glass) {
    const shops = city.lots.filter(streetShop).length, bays = city.lots.flatMap(baysIn).length;
    this.solid = new Batch(solidLeaf(), mat, city.lots.length * 2 + shops + ROOM_FOR); this.glazed = new Batch(glazedLeaf(), mat, shops * 2); this.barn = new Batch(barnLeaf(), mat, bays * 2 + 1);
    this.roll = new Batch(rollLeaf(), mat, 160); this.group.add(this.roll.mesh, this.barn.mesh, this.solid.mesh, this.glazed.mesh, glass.mesh);
    for (const l of city.lots) this.build(l);
  }
  /** The doors a building always has on the street. */
  build(l: Lot) {
      for (const q of frontDoors(l)) this.add(l.id, { u: q.u, v: 0.06, along: 'u', w: 1.2, h: DOOR_H, type: 'street', place: q.place, key: q.key }, CURB);
      for (const q of backDoorsOf(this.city, l.id)) this.add(l.id, { u: q.u, v: lotFrame(l).d - 0.06, along: 'u', w: BACK_W, h: DOOR_H, type: 'back', place: q.place, key: q.key }, CURB);
      for (const b of baysIn(l)) this.add(l.id, { u: b.u, v: 0.06, along: 'u', w: b.w, h: BAY_H, type: 'unit', place: b.place, key: b.key }, CURB);
      if (streetShop(l)) this.add(l.id, { u: shopDoor(l).u, v: 0.06, along: 'u', w: shopDoor(l).w, h: DOOR_H, type: 'shop', place: l.id, key: SHOP_KEY(l.id) }, CURB);
  }
  add(lot: number, o: Opening, y: number) {
    const l = this.city.lots[lot], f = lotFrame(l), h = o.w / 2, [a, b] = o.along === 'u' ? [f.at(o.u - h, o.v - 0.05), f.at(o.u + h, o.v + 0.05)] : [f.at(o.u - 0.05, o.v - h), f.at(o.u + 0.05, o.v + h)];
    const shop = o.type === 'shop' ? shopDoor(l) : null, big = o.h === BAY_H, c = big ? (l.barn ? TIMBER : STEEL) : shop ? SHOP_COLORS[frontKind(l)] : COLORS[o.type!], color = c[(lot + (shop ? 0 : o.key)) % c.length], batch = o.type === 'rollup' ? this.roll : big ? this.barn : shop?.glazed ? this.glazed : this.solid, leaves: Leaf[] = [];
    for (const end of shop?.pair || big || o.w > 1.5 ? [1, -1] as const : [1] as const) { const slot = batch.take(color); if (slot >= 0) leaves.push({ batch, slot, end, pane: shop?.glazed ? this.glass.add(0xb8d0d4, 0.2, undefined, lot) : -1 }); }
    if (!leaves.length) return;
    const [x, z] = f.at(o.u, o.v), d: Door = { key: o.key, lot, o, x, y, z, box: this.walls.add(...a, ...b, y, y + o.h), lock: lockOn(this.city, lot, o), leaves, open: false, t: 0, dir: 1, closer: !!shop || o.type === 'stair', hold: 0 };
    d.box.gate = !d.lock; if (shop?.glazed) d.box.clear = true;
    this.all.set(d.key, d); this.pose(d);
  }
  remove(keys: number[]) {
    for (const k of keys) { const d = this.all.get(k); if (!d) continue; this.all.delete(k); this.moving.delete(d); for (const f of d.leaves) f.batch.free(f.slot, this.none); this.walls.remove([d.box]); }
  }
  /** Starts a door moving, away from whoever is at `by`. `now` skips the swing. */
  set(d: Door, open: boolean, by?: { x: number; z: number }, now = false) {
    if (d.open === open && !now) return;
    if (open && by && d.t < 0.05) { const f = lotFrame(this.city.lots[d.lot]), along = d.o.along === 'u'; d.dir = (d.x - by.x) * (along ? f.nx : f.rx) + (d.z - by.z) * (along ? f.nz : f.rz) >= 0 ? 1 : -1; }
    // The doors to the stairs swing out into the corridor, clear of the steps.
    if (d.o.type === 'stair') d.dir = -1;
    d.open = open; d.hold = 1.4;
    if (now) d.t = open ? 1 : 0; else this.moving.add(d);
    // A door is out of the way as soon as it starts to open. It blocks again once it is shut.
    if (open) d.box.y1 = d.box.y0; else if (now) d.box.y1 = d.y + d.o.h;
    this.pose(d);
  }
  /** Hangs a door crooked, or straight again with 0. */
  hang(key: number, sag: number) { const d = this.all.get(key); if (d && (d.sag ?? 0) !== sag) { d.sag = sag; this.pose(d); } }
  point(d: Door) { return { x: d.x, y: d.y + 1.15, z: d.z }; }
  /** Once a frame: people open what they walk into, closers pull doors to, and leaves swing. The player comes first in `folk`. */
  update(dt: number, folk: Walker[], locked: (d: Door) => boolean, sound: (n: DoorSound, d: Door) => void) {
    for (const d of this.all.values()) {
      const shut = d.lock ? locked(d) : false; d.box.gate = !shut;
      if (!d.open) {
        if (shut) continue;
        for (const w of folk) {
          if (!(w.dx || w.dz) || !(w.opens || d.closer)) continue;
          const x = d.x - w.x, z = d.z - w.z, r = 0.75 + d.o.w * 0.35, q = x * x + z * z; if (q > r * r || Math.abs(w.y - d.y) > 1.2) continue;
          if (x * w.dx + z * w.dz < 0.5 * Math.sqrt(q)) continue;
          if (w.opens) d.closer = true;
          this.set(d, true, w); sound(d.o.type === 'shop' ? 'chime' : d.o.type === 'rollup' ? 'rollup' : 'latch', d); break;
        }
      } else if (d.closer) { if (this.busy(d, folk, 0.7)) d.hold = 1.4; else if ((d.hold -= dt) < 0) this.set(d, false); }
    }
    for (const d of this.moving) {
      if (d.open) d.t = Math.min(1, d.t + dt / 0.38);
      else { if (this.busy(d, folk, 0.45)) continue; d.t = Math.max(0, d.t - dt / (d.closer ? 0.8 : 0.45)); }
      if (d.t === (d.open ? 1 : 0)) { this.moving.delete(d); if (!d.open) { d.box.y1 = d.y + d.o.h; sound('shut', d); if (d.o.type !== 'shop' && d.o.type !== 'stair') d.closer = false; } }
      this.pose(d);
    }
  }
  /** Whether anybody is standing in a doorway, or within `r` of it. */
  private busy(d: Door, folk: Walker[], r: number) { const b = d.box; return folk.some(w => Math.abs(w.y - d.y) < 1.2 && w.x > b.x0 - r && w.x < b.x1 + r && w.z > b.z0 - r && w.z < b.z1 + r); }
  /** The way somebody is heading, from where they were last frame. */
  heading(p: { x: number; z: number }) { const x = p.x - this.last.x, z = p.z - this.last.z, l = Math.hypot(x, z); this.last = { x: p.x, z: p.z }; return l > 0.004 && l < 2 ? { dx: x / l, dz: z / l } : { dx: 0, dz: 0 }; }
  /** Hides doors and window panes past the fog or behind the camera. */
  cull(camera: THREE.Camera, far: number) {
    const eye = camera.position, look = camera.getWorldDirection(this.V), l = Math.hypot(look.x, look.z) || 1, fx = look.x / l, fz = look.z / l;
    // Looking down from high up shows the ground some way behind too.
    const behind = 12 + Math.max(0, eye.y);
    this.solid.cull(eye.x, eye.z, fx, fz, far, behind); this.glazed.cull(eye.x, eye.z, fx, fz, far, behind); this.barn.cull(eye.x, eye.z, fx, fz, far, behind); this.roll.cull(eye.x, eye.z, fx, fz, far, behind);
    this.glass.cull(eye.x, eye.z, fx, fz, far, behind);
  }
  private pose(d: Door) {
    const f = lotFrame(this.city.lots[d.lot]), { o } = d, along = o.along === 'u', w = o.w / d.leaves.length, k = d.t * d.t * (3 - 2 * d.t) * SWING * d.dir;
    for (const leaf of d.leaves) {
      // A roll-up door winds onto a drum over the doorway, so it only gets shorter from the bottom.
      if (o.type === 'rollup') { const e = d.t * d.t * (3 - 2 * d.t), [x, z] = f.at(o.u - o.w / 2, o.v); const s = f.rx * f.nz - f.rz * f.nx > 0 ? 1 : -1; this.M.set(f.rx * o.w, 0, f.nx * s, x, 0, 1 - 0.9 * e, 0, d.y + o.h * 0.9 * e, f.rz * o.w, 0, f.nz * s, z, 0, 0, 0, 1); leaf.batch.put(leaf.slot, this.M); continue; }
      const e = leaf.end, h = (o.w / 2) * e, [x, z] = along ? f.at(o.u + h, o.v) : f.at(o.u, o.v + h), dx = (along ? -f.rx : -f.nx) * e, dz = (along ? -f.rz : -f.nz) * e;
      // Frames differ in handedness, so work out which turn goes into the building.
      const ix = along ? f.nx : f.rx, iz = along ? f.nz : f.rz, turn = dz * ix - dx * iz > 0 ? 1 : -1;
      this.M.makeRotationY(Math.atan2(-dz, dx) + turn * k).setPosition(x, d.y, z);
      // A sagging leaf drops at the handle, so the hinge side is lifted by as much to keep it off the floor.
      if (d.sag) this.M.multiply(this.S.makeRotationZ(-d.sag).setPosition(0, Math.sin(d.sag) * w, 0));
      this.M.multiply(this.S.makeScale(w - 0.01, o.h / DOOR_H, 1));
      leaf.batch.put(leaf.slot, this.M);
      if (leaf.pane >= 0) this.glass.move(leaf.pane, this.T.copy(this.M).multiply(this.S.makeScale(0.82, DOOR_H - 0.36, 1).setPosition(0.09, 0.26, 0)));
    }
  }
}
