import * as THREE from 'three';
import { dist2 } from '../core/rng';
import { buildLevel, type Breakable, type Cache, type Built } from '../interiors/build';
import type { Hurt } from '../interiors/damage';
import { spotOf } from '../world/damage';
import { sagOf, stateOf } from '../interiors/damage';
import { STUMP, drawBreakable } from '../render/breakables';
import { Shape } from '../render/shape';
import type { Theme } from '../sim/decor';
import type { PersonSpot } from '../interiors/kit';
import { BACK_W, backDoorsOf } from '../world/backdoors';
import { SHOP_KEY, type Doors } from '../render/doors';
import { MeshBuilder } from '../render/mesh';
import type { CeilingLamp } from '../render/light';
import { uniforms } from '../render/psx';
import { CURB, GROUND_FLOOR, MARKS, WALL, entryU, frontDoors, lotFrame, lotHeight, onLot, shopCentre, shopDepth, shopSpan, skeleton, slice, baysIn, streetShop, vacant, type City, type Lot } from '../world/city';
import { GROUND_TOP, slantOf } from '../world/facade';
import { DOOR_H, floorY, levelAt, levelY, liftOf, planOf, type Level, type Plan, type Room } from '../world/interior';
import type { Box, Colliders } from './physics';

/** A dead or stuttering lamp, in the world. */
export interface Busted { x: number; y: number; z: number; /** Along the lot's front and back. */ w: number; d: number; lot: number }
interface Floor { mesh: THREE.Mesh; boxes: Box[]; doors: number[]; lamps: CeilingLamp[]; /** Lamps the damage has put out. */ busted: Busted[]; cars: Built['cars']; sinks: Built['sinks']; people: PersonSpot[]; triangles: number; caches: Cache[]; pieces: Piece[]; /** Which rooms were the player's when it was built. */ mine: string }
/** A breakable thing as it stands now. */
interface Piece { q: Breakable; stage: number; mesh: THREE.Mesh; box: Box }
interface Active { plan: Plan; ring: Box[]; floors: Map<number, Floor> }
/** Buildings load when their street door is this close, shops a little sooner because you can see in, and go when the player is this far from their walls. */
const PARAPET = 0.55, NEAR = 8, SHOP_NEAR = 13, FAR = 18;
export interface Host {
  owned(place: number): boolean; /** Seen to, so not shown as run down. */ tidy?(place: number): boolean; /** Whether the shared rooms of a building are the player's to clean. */ swept?(lot: number): boolean;
  /** The wall and floor theme on a place, if it has one. */
  worn?(place: number): Theme | undefined;
  /** How broken a thing is: 0 whole, 1 cracked, 2 wrecked. */
  wreck?(q: Breakable): number;
  /** While a place is being done up, each side on its own, and a key that changes with any of them. */
  coat?(place: number, side: number): Theme | undefined; coatKey?(place: number): string;
  /** What is broken in a building, or null for one with no such thing, and a key that changes with it. */
  hurt?(lot: number): Hurt[] | null; hurtKey?(lot: number): string;
  /** People belong to a floor and leave with it. */
  arrive(nest: string, lot: number, spots: PersonSpot[]): void; leave(nest: string): void;
}

/**
 * Streams building interiors. Only floors next to the player exist: each is built from its plan in a millisecond or two,
 * becomes one mesh, and is thrown away afterwards. Every other building is a plain solid box.
 */
export class Interiors {
  readonly group = new THREE.Group(); readonly active = new Map<number, Active>();
  /** Counters for performance checks. */
  stats = { built: 0, worst: 0, peak: 0 };
  /** The building whose rooms are being lit, and whether the player is in it. */
  lit: { lot: Lot; inside: boolean; /** Height of its walls, and of its tallest room. */ high: number; tall: number; lamps: CeilingLamp[]; busted: Busted[] } | null = null;
  private shells = new Map<number, Box[]>(); private cap: THREE.Mesh; private capKey = '';
  constructor(private city: City, private mat: THREE.Material, private walls: Colliders, private doors: Doors, private host: Host) { for (const l of city.lots) { this.shells.set(l.id, this.shell(l)); if (l.slant) this.slope(l); } this.cap = new THREE.Mesh(new THREE.BufferGeometry(), mat); this.cap.frustumCulled = false; this.group.add(this.cap); }

  /** Every car standing in a room that is built. */
  cars() { return [...this.active.values()].flatMap(a => [...a.floors.values()].flatMap(f => f.cars)); }
  /** Every sink/basin in a room that is built. */
  sinks() { return [...this.active.values()].flatMap(a => [...a.floors.values()].flatMap(f => f.sinks)); }

  /** A building that has just gone up. */
  add(l: Lot) { this.shells.set(l.id, this.shell(l)); }

  private box(l: Lot, u0: number, v0: number, u1: number, v1: number, y0: number, y1: number) { const f = lotFrame(l), [a, b] = f.at(u0, v0), [c, d] = f.at(u1, v1); return this.walls.add(a, b, c, d, y0, y1); }
  /** A building nobody is in: solid, apart from the shop behind its windows. */
  private shell(l: Lot): Box[] {
    const { w, d } = lotFrame(l), H = this.high(l), D = shopDepth(l), [a, b] = shopSpan(l), out: Box[] = [], put = (u0: number, v0: number, u1: number, v1: number, y0 = 0) => slice(l, u0, v0, u1, v1, (p, q, r, s) => out.push(this.box(l, p, q, r, s, y0, H)));
    if (streetShop(l)) { put(0, 0, a, D); put(b, 0, w, D); put(0, D, w, d); put(a, 0, b, D, GROUND_TOP); } else put(0, 0, w, d);
    return out;
  }
  private high(l: Lot) { return l.mark ? MARKS[l.mark].h : lotHeight(l); }
  /** The slanted wall, as many thin posts in a row. Close together they feel smooth to walk along, and they stay whether or not the building is loaded. */
  private slope(l: Lot) {
    const { u, v, du, dv, len } = slantOf(l), H = lotHeight(l) + PARAPET, n = Math.ceil(len / 0.2), T = 0.18;
    for (let i = 0; i < n; i++) { const p = (len * i) / n, q = (len * (i + 1)) / n, right = l.slant!.a > 0, e = right ? Math.min(u + du * p, u + du * q) : Math.max(u + du * p, u + du * q), top = Math.min(v + dv * p, v + dv * q); this.box(l, right ? e - T : e, top - T, right ? e : e + T, top, -4, H); }
  }
  private ring(l: Lot): Box[] {
    const { w, d } = lotFrame(l), H = this.high(l), e = WALL - 0.02;
    if (l.slant) { const s = skeleton(l).u ? w - e : 0, h = H + PARAPET; return [this.box(l, s, 0, s + e, d - 1, -4, h), this.box(l, 0, 0, w, e, GROUND_FLOOR, h)]; }
    // The back wall, with a gap for each back door.
    const h = BACK_W / 2, back: Box[] = []; let from = 0;
    for (const { u } of [...backDoorsOf(this.city, l.id)].sort((p, q) => p.u - q.u)) { back.push(this.box(l, from, d - e, u - h, d, -4, H), this.box(l, u - h, d - e, u + h, d, CURB + DOOR_H, H), this.box(l, u - h, d - e, u + h, d, -4, 0)); from = u + h; }
    back.push(this.box(l, from, d - e, w, d, -4, H));
    return [this.box(l, 0, 0, e, d, -4, H), this.box(l, w - e, 0, w, d, -4, H), ...back, this.box(l, 0, 0, w, e, GROUND_FLOOR, H)];
  }

  /** The loaded building over this point, if any. */
  at(x: number, z: number): Active | null { for (const a of this.active.values()) { if (onLot(a.plan.lot, x, z)) return a; } return null; }
  room(lot: number, x: number, y: number, z: number): { room: Room; level: Level; u: number; v: number } | null {
    const l = this.city.lots[lot], f = lotFrame(l), [ox, oz] = f.at(0, 0), u = (x - ox) * f.rx + (z - oz) * f.rz, v = (x - ox) * f.nx + (z - oz) * f.nz, n = levelAt(y), level = planOf(this.city, lot).levels.find(k => k.n === n);
    const room = level?.rooms.find(r => u > r.u0 - 0.1 && u < r.u1 + 0.1 && v > r.v0 - 0.1 && v < r.v1 + 0.1);
    return room ? { room, level: level!, u, v } : null;
  }

  /** Whether somebody is close to a building's back door. */
  private behind(l: Lot, p: { x: number; z: number }) { const f = lotFrame(l); return backDoorsOf(this.city, l.id).some(q => { const [x, z] = f.at(q.u, f.d); return dist2(x, z, p.x, p.z) < NEAR * NEAR; }); }
  /** Call before anything moves. Builds at most one floor a frame, unless the player is standing on one that is missing. */
  update(p: { x: number; y: number; z: number }) {
    for (const a of this.active.values()) for (const f of a.floors.values()) for (const k of f.pieces) if ((this.host.wreck?.(k.q) ?? 0) !== k.stage) this.redraw(k);
    for (const l of this.city.lots) {
      const dx = Math.max(l.x0 - p.x, 0, p.x - l.x1), dz = Math.max(l.z0 - p.z, 0, p.z - l.z1), off = Math.max(dx, dz), a = this.active.get(l.id);
      if (a) { if (off > FAR) this.drop(l.id); continue; }
      const near = streetShop(l) ? SHOP_NEAR : NEAR; if (off > near) continue;
      if (off === 0 || (p.y < 3 && [...(streetShop(l) ? [shopCentre(l)] : frontDoors(l).map(q => q.u)), ...baysIn(l).map(b => b.u)].some(u => { const [x, z] = lotFrame(l).at(u, 0); return dist2(x, z, p.x, p.z) < near * near; })) || (p.y < 3 && this.behind(l, p))) { this.walls.remove(this.shells.get(l.id)!); this.active.set(l.id, { plan: planOf(this.city, l.id), ring: this.ring(l), floors: new Map() }); }
    }
    let budget = 1, here: Active | null = null;
    for (const a of this.active.values()) {
      const l = a.plan.lot, inside = onLot(l, p.x, p.z), top = l.floors, n = inside ? Math.max(a.plan.low, Math.min(top, levelAt(p.y))) : 0;
      if (inside) here = a;
      for (const k of [...a.floors.keys()]) if (Math.abs(k - n) > 1) this.unload(a, k);
      // A place that changed hands is refitted: the old owner's things go.
      for (const [k, f] of a.floors) if (f.mine !== this.mine(a.plan.levels.find(v => v.n === k)!, l.id)) { this.refresh(l.id, k); break; }
      if (!a.floors.has(n) && (inside || budget-- > 0)) this.load(a, n);
      if (inside) for (const k of [n + 1, n - 1]) if (k >= a.plan.low && k <= top && !a.floors.has(k) && budget-- > 0) this.load(a, k);
    }
    const cut = here ?? this.nearest(p); this.capStairs(cut);
    this.lit = cut && { lot: cut.plan.lot, inside: cut === here, high: this.high(cut.plan.lot), tall: Math.max(...cut.plan.levels.flatMap(v => [v.ceil, ...v.rooms.map(r => r.high ?? 0)])), lamps: [...cut.floors.values()].flatMap(f => f.lamps), busted: [...cut.floors.values()].flatMap(f => f.busted) };
    if (cut) {
      const l = cut.plan.lot, f = lotFrame(l), s = skeleton(l), [a, b] = f.at(s.u + WALL, s.s0 - 0.1), [c, d] = f.at(s.u + 2.75, s.back);
      if (l.slant) { const q = l.slant, [ox, oz] = f.at(0, 0), nx = q.a * f.rx + q.b * f.nx, nz = q.a * f.rz + q.b * f.nz; uniforms.uSlant.value.set(nx, nz, q.c + nx * ox + nz * oz); } else uniforms.uSlant.value.set(0, 0, 1);
      uniforms.uLot.value.set(l.x0, l.z0, l.x1, l.z1); if (l.mark && l.mark !== 'clocktower' && l.mark !== 'precinct') uniforms.uShaft.value.set(0, 0, -1, -1); else uniforms.uShaft.value.set(Math.min(a, c), Math.min(b, d), Math.max(a, c), Math.max(b, d));
    } else { uniforms.uLot.value.set(0, 0, -1, -1); uniforms.uShaft.value.set(0, 0, -1, -1); }
  }
  /** Closes the stairwell above and below the floors that are loaded, so nobody sees out through the gap. */
  private capStairs(a: Active | null) {
    const ns = a ? [...a.floors.keys()] : [], hi = Math.max(...ns), lo = Math.min(...ns), key = a && ns.length ? `${a.plan.lot.id}:${lo}:${hi}` : '';
    if (key === this.capKey) return;
    this.capKey = key; this.cap.geometry.dispose(); const m = new MeshBuilder();
    if (a && key && a.plan.levels.some(v => v.rooms.some(r => r.kind === 'stairs'))) {
      const l = a.plan.lot, f = lotFrame(l), s = skeleton(l), dark = { tex: 'white', color: 0x2a2824, glow: 0.4 } as const, [x, z] = f.at(s.u + WALL, s.back), [p, q] = f.at(s.u + WALL, s.s0 - 0.1), n = s.back - s.s0 + 0.1;
      if (hi < l.floors) m.quad([x, levelY(hi + 1) - 0.02, z], [f.rx * 2.4, 0, f.rz * 2.4], [-f.nx * n, 0, -f.nz * n], 1, 1, dark);
      if (lo > a.plan.low) m.quad([p, levelY(lo) - 1.7, q], [f.rx * 2.4, 0, f.rz * 2.4], [f.nx * n, 0, f.nz * n], 1, 1, dark);
    }
    this.cap.geometry = m.build();
  }
  private nearest(p: { x: number; z: number }) {
    let best: Active | null = null, far = Infinity;
    for (const a of this.active.values()) { const l = a.plan.lot, f = lotFrame(l), d = Math.min(...[f.at(entryU(l), 0), ...backDoorsOf(this.city, l.id).map(q => f.at(q.u, f.d))].map(([x, z]) => dist2(x, z, p.x, p.z))); if (d < far) { far = d; best = a; } }
    return best;
  }
  private mine(level: Level, lot?: number) { const l = this.city.lots; return level.rooms.map(r => (r.place < 0 ? 0 : this.host.owned(r.place) ? 1 : vacant(l[r.place % 1000], r.place) ? 2 : 0)).join('') + level.rooms.map(r => (r.place < 0 ? '' : this.host.coatKey?.(r.place) ?? this.host.worn?.(r.place)?.id ?? '')).join() + (lot === undefined ? '' : (l[lot].salt ? 'salt' : '') + (this.host.hurtKey?.(lot) ?? '')); }
  private load(a: Active, n: number) {
    const level = a.plan.levels.find(k => k.n === n); if (!level) return;
    const t = performance.now(), l = a.plan.lot, hurt = this.host.hurt?.(l.id) ?? null,
      /** Doors that are off their hinges have no leaf, and no lock. */ off = new Set((hurt ?? []).flatMap(w => (w.kind === 'door' && w.quality === undefined ? [spotOf(this.city, l.id, w.area, 'door')?.door?.key] : []))), b = buildLevel(this.city, a.plan, level, p => this.host.owned(p), p => this.host.worn?.(p), this.host.coat && ((p, side) => this.host.coat!(p, side)), p => !!this.host.tidy?.(p), hurt, !!this.host.swept?.(l.id)), mesh = new THREE.Mesh(b.geometry, this.mat);
    mesh.matrixAutoUpdate = false; this.group.add(mesh);
    const boxes = b.solids.map(s => this.box(l, s.u0, s.v0, s.u1, s.v1, s.y0, s.y1)), /** Those on the street are always there. */ doors = level.openings.filter(o => o.type && o.type !== 'street' && o.type !== 'back' && !(o.along === 'u' && o.v < WALL) && !off.has(o.key));
    for (const o of doors) this.doors.add(l.id, o, level.y);
    // A door that was hung badly hangs crooked.
    for (const w of hurt ?? []) if (w.kind === 'door' && w.quality !== undefined) { const key = spotOf(this.city, l.id, w.area, 'door')?.door?.key; if (key !== undefined) this.doors.hang(key, sagOf(stateOf(w))); }
    a.floors.set(n, { mesh, boxes, doors: doors.map(o => o.key), lamps: b.lamps.map(q => { const [x, z] = lotFrame(l).at(q.u, q.v); return { x, y: q.y, z, size: q.size }; }), busted: b.busted.map(q => { const [x, z] = lotFrame(l).at(q.u, q.v); return { x, y: q.y, z, w: q.w, d: q.d, lot: l.id }; }), cars: b.cars, sinks: b.sinks, people: b.people, triangles: b.triangles, caches: b.caches, pieces: b.breakables.map(q => this.piece(q)), mine: this.mine(level, l.id) }); this.host.arrive(`${l.id}:${n}`, l.id, b.people);
    const ms = performance.now() - t; this.stats.built++; this.stats.worst = Math.max(this.stats.worst, ms); this.stats.peak = Math.max(this.stats.peak, b.triangles);
  }
  private unload(a: Active, n: number) {
    const f = a.floors.get(n); if (!f) return;
    this.group.remove(f.mesh); f.mesh.geometry.dispose(); this.walls.remove(f.boxes); this.walls.remove(f.pieces.map(k => k.box)); this.doors.remove(f.doors); for (const k of f.pieces) { this.group.remove(k.mesh); k.mesh.geometry.dispose(); } a.floors.delete(n); this.host.leave(`${a.plan.lot.id}:${n}`);
  }
  private piece(q: Breakable): Piece {
    const stage = this.host.wreck?.(q) ?? 0, mesh = new THREE.Mesh(this.shape(q, stage), this.mat); mesh.matrixAutoUpdate = false; this.group.add(mesh);
    return { q, stage, mesh, box: this.solidPiece(q, stage) };
  }
  private shape(q: Breakable, stage: number) { const m = new MeshBuilder(); drawBreakable(new Shape(m, q.ox, q.oy, q.oz, q.ax, q.az, q.bx, q.bz, q.glow), q.kind, stage, q.id * 7 + q.i + 1, q.biz, q.i); return m.build(); }
  private solidPiece(q: Breakable, stage: number) { return this.walls.add(q.x0, q.z0, q.x1, q.z1, q.y0, stage === 2 ? q.y0 + (q.y1 - q.y0) * STUMP : q.y1); }
  private redraw(k: Piece) {
    k.stage = this.host.wreck?.(k.q) ?? 0; k.mesh.geometry.dispose(); k.mesh.geometry = this.shape(k.q, k.stage);
    this.walls.remove([k.box]); k.box = this.solidPiece(k.q, k.stage);
  }
  /** The breakable things on the floors that are loaded. */
  pieces(): Breakable[] { const out: Breakable[] = []; for (const a of this.active.values()) for (const f of a.floors.values()) for (const k of f.pieces) out.push(k.q); return out; }
  private drop(id: number) {
    const a = this.active.get(id)!; for (const n of [...a.floors.keys()]) this.unload(a, n);
    this.walls.remove(a.ring); this.active.delete(id); this.shells.set(id, this.shell(a.plan.lot));
    for (const k of [...[...frontDoors(this.city.lots[id]), ...backDoorsOf(this.city, id)].map(q => q.key), SHOP_KEY(id)]) { const d = this.doors.all.get(k); if (d) this.doors.set(d, false, undefined, true); }
  }
  /** Rebuild a floor after something about it changed, such as who owns a room. */
  private refresh(lot: number, n: number) {
    const a = this.active.get(lot); if (!a?.floors.has(n)) return;
    const open = a.floors.get(n)!.doors.filter(k => this.doors.all.get(k)?.open);
    this.unload(a, n); this.load(a, n); for (const k of open) { const d = this.doors.all.get(k); if (d) this.doors.set(d, true, undefined, true); }
  }
  /** Where the lift lets you out on a floor. */
  landing(lot: number, n: number) { const l = this.city.lots[lot], f = lotFrame(l), q = liftOf(l), [x, z] = f.at(q.outU, q.outV), [bx, bz] = f.at(q.u, q.v); return { x, y: floorY(this.city, lot, n), z, /** The call button. */ button: { x: bx, z: bz } }; }
  clear() { for (const id of [...this.active.keys()]) this.drop(id); }
}
