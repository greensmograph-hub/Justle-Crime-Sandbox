import { Rng, hashSeed } from '../core/rng';
import { WALL, lotFrame, skeleton, type City } from './city';
import { windowsOf } from './facade';
import { planOf, type Opening, type Room } from './interior';
import { rundown } from './rundown';

/**
 * What has gone wrong in a run-down apartment building, and where each thing is. It comes from the city seed and the lot
 * alone, so a walk round before buying shows what will be there after, and a reload changes nothing.
 */
export type FaultKind = 'flood' | 'leak' | 'fuses' | 'boiler' | 'door' | 'windows' | 'holes' | 'stairs' | 'vent' | 'storage';
/** A flat by its place id, or one of the shared parts. */
export type Area = number | 'common' | 'basement' | 'roof';
export interface Wrong { area: Area; kind: FaultKind }

const HOMES = new Set(['flat', 'studio', 'loft']), FEW = 3, MANY = 8;
/** The flats of a building that is let as apartments and nothing else, going by the building alone. */
export function apartments(city: City, lot: number): number[] {
  const l = city.lots[lot];
  if (!rundown(city, l) || l.biz || l.former || l.slant || lot === city.home) return [];
  const all = [...planOf(city, lot).units.values()].filter(u => u.kind !== 'lockup' && u.kind !== 'warehouse');
  return all.length >= FEW && all.length <= MANY && all.every(u => HOMES.has(u.kind)) ? all.map(u => u.place) : [];
}

const made = new WeakMap<City, Map<number, Wrong[]>>();
export function damageOf(city: City, lot: number): Wrong[] {
  let m = made.get(city); if (!m) made.set(city, (m = new Map()));
  let list = m.get(lot); if (list) return list;
  m.set(lot, (list = []));
  const flats = apartments(city, lot); if (!flats.length) return list;
  const r = new Rng(hashSeed(`${city.seed}:damage:${lot}`)), plan = planOf(city, lot), put = (area: Area, kind: FaultKind, odds: number) => { if (r.chance(odds) && spotOf(city, lot, area, kind)) list!.push({ area, kind }); };
  for (const place of flats) { put(place, 'door', 0.3); put(place, 'windows', 0.45); put(place, 'holes', 0.45); }
  put('common', 'door', 0.35); put('common', 'holes', 0.4); put('common', 'stairs', 0.3); put('common', 'windows', 0.25);
  if (plan.basement) { put('basement', 'boiler', 0.65); put('basement', 'fuses', 0.55); put('basement', 'flood', 0.45); put('basement', 'storage', 0.3); }
  put('roof', 'leak', 0.45); put('roof', 'door', 0.2); put('roof', 'vent', 0.4);
  return list;
}

/** Where a thing is: the floor it is on, its room, a point against what is broken in the lot's u and v, and the way into the room from there. */
export interface Spot { level: number; room: Room; u: number; v: number; du: number; dv: number; /** The doorway it is, for a broken door. */ door?: Opening }
const centre = (r: Room) => ({ u: (r.u0 + r.u1) / 2, v: (r.v0 + r.v1) / 2 });
/** Against the back wall of a room, looking out into it. */
const onBack = (level: number, room: Room, at = 0.5): Spot => ({ level, room, u: room.u0 + (room.u1 - room.u0) * at, v: room.v1 - 0.03, du: 0, dv: -1 });
const onFront = (level: number, room: Room, at = 0.5): Spot => ({ level, room, u: room.u0 + (room.u1 - room.u0) * at, v: room.v0 + 0.03, du: 0, dv: 1 });
const onSide = (level: number, room: Room, high: boolean): Spot => ({ level, room, u: high ? room.u1 - 0.03 : room.u0 + 0.03, v: (room.v0 + room.v1) / 2, du: high ? -1 : 1, dv: 0 });
const inDoor = (level: number, room: Room, o: Opening): Spot => {
  const c = centre(room), s = o.along === 'u' ? Math.sign(c.v - o.v) || 1 : Math.sign(c.u - o.u) || 1;
  return o.along === 'u' ? { level, room, u: o.u, v: o.v + 0.1 * s, du: 0, dv: s, door: o } : { level, room, u: o.u + 0.1 * s, v: o.v, du: s, dv: 0, door: o };
};

export function spotOf(city: City, lot: number, area: Area, kind: FaultKind): Spot | null {
  const plan = planOf(city, lot), l = city.lots[lot], k = skeleton(l), f = lotFrame(l);
  if (typeof area === 'number') {
    const unit = plan.units.get(area); if (!unit) return null;
    const level = plan.levels.find(v => v.n === unit.level); if (!level) return null;
    const rooms = level.rooms.filter(r => r.place === area); if (!rooms.length) return null;
    // The room at the windows is the one somebody would sit in.
    const live = rooms.reduce((a, b) => (size(b) > size(a) ? b : a));
    if (kind === 'door') { const o = level.openings.find(q => (q.type === 'unit' || (q.type === 'street' && q.place === area)) && q.place === area); if (!o) return null; const room = rooms.find(r => touches(r, o)) ?? live; return inDoor(level.n, room, o); }
    if (kind === 'windows') return atWindow(city, lot, level.n, rooms);
    return onSide(level.n, live, live.u0 + live.u1 > f.w);
  }
  if (area === 'roof') {
    const level = plan.levels.find(v => v.n === l.floors), hut = level?.rooms.find(r => r.kind === 'hut'); if (!level || !hut) return null;
    if (kind === 'door') { const o = level.openings.find(q => q.type === 'roof'); return o ? inDoor(level.n, hut, o) : null; }
    const u = Math.min(f.w - 1.4, hut.u1 + (kind === 'leak' ? 2.2 : 3.6)), v = kind === 'leak' ? Math.max(1.6, k.c0 - 1.4) : Math.min(f.d - 1.4, k.back - 0.6);
    return { level: level.n, room: hut, u, v, du: -1, dv: 0 };
  }
  if (area === 'basement') {
    const level = plan.levels.find(v => v.n === -1); if (!level) return null;
    const of = (kind: Room['kind']) => level.rooms.find(r => r.kind === kind);
    const room = kind === 'boiler' ? of('boiler') : kind === 'fuses' ? of('electrical') : kind === 'storage' ? of('lockup') ?? of('laundry') : of('corridor');
    if (!room) return null;
    if (kind === 'flood') return onBack(level.n, room, 0.72);
    // The doors are in the wall by the corridor, so what hangs on a wall goes on the far one.
    return room.v0 > k.c1 ? onBack(level.n, room, 0.6) : onFront(level.n, room, 0.5);
  }
  const level = plan.levels.find(v => v.n === 0)!;
  if (kind === 'door') { const o = level.openings.find(q => q.type === 'street' && q.place < 0); const room = o && level.rooms.find(r => r.place < 0 && touches(r, o)); return o && room ? inDoor(0, room, o) : null; }
  if (kind === 'stairs') { const room = level.rooms.find(r => r.kind === 'stairs'); return room ? { level: 0, room, u: room.u0 + 1.7, v: room.v0 + 0.2, du: 0, dv: -1 } : null; }
  const hall = level.rooms.find(r => r.kind === 'corridor'); if (!hall) return null;
  if (kind === 'windows') return atWindow(city, lot, 0, level.rooms.filter(r => r.place < 0));
  return onBack(0, hall, 0.66);
}
/** At one of the windows these rooms really have, front ones first. Null if they have none. */
function atWindow(city: City, lot: number, level: number, rooms: Room[]): Spot | null {
  const l = city.lots[lot], back = skeleton(l).back;
  for (const rear of [false, true]) {
    const panes = windowsOf(city, l, level, rear);
    for (const room of [...rooms].sort((a, b) => size(b) - size(a))) {
      if (rear ? room.v1 < back - 0.01 : room.v0 > WALL + 0.01) continue;
      const g = panes.find(p => Math.min(room.u1, p.u1) - Math.max(room.u0, p.u0) > 0.4); if (!g) continue;
      const at = ((Math.max(room.u0, g.u0) + Math.min(room.u1, g.u1)) / 2 - room.u0) / (room.u1 - room.u0);
      return (rear ? onBack : onFront)(level, room, at);
    }
  }
  return null;
}
const size = (r: Room) => (r.u1 - r.u0) * (r.v1 - r.v0);
const touches = (r: Room, o: Opening) => (o.along === 'u' ? o.u > r.u0 - 0.1 && o.u < r.u1 + 0.1 && (Math.abs(o.v - r.v0) < 0.2 || Math.abs(o.v - r.v1) < 0.2) : o.v > r.v0 - 0.1 && o.v < r.v1 + 0.1 && (Math.abs(o.u - r.u0) < 0.2 || Math.abs(o.u - r.u1) < 0.2));
