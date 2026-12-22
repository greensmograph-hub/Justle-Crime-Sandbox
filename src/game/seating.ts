import type { Furn } from '../sim/sim';
import { FURN } from '../sim/data';
import type { Place } from '../render/gaming';
import { lotFrame, lotOf } from '../world/city';
import { placeLevel, placeY } from '../world/interior';
import type { Actor } from './actors';
import type { Game } from './game';

/** People at the player's own furniture: gamblers at tables, guests in a club. The simulation says how many, and this puts them there. */
export interface Seat { f: Furn; s: Place; /** Somebody in particular, or -1. */ who: number; role: string; nest: string; /** Their floor has only just loaded, so they are there from the first look. */ fresh: boolean; /** Where to stand instead of at a place on the furniture, as a guard does. */ at?: { x: number; y: number; z: number; yaw: number } }
export interface Seated { people: Map<string, Actor>; waited: Map<string, number>; /** Places whose floor was loaded at the last look. */ loaded: Set<number> }
export const seated = (): Seated => ({ people: new Map(), waited: new Map(), loaded: new Set() });
/** Most people drawn on one floor, matching test/budget.test.ts, and seconds before somebody turns up in plain view. */
const FULL = 16, WAIT = 5;

/** A spot at a piece of furniture in the world, and the way somebody there faces. Matches how RoomView turns furniture. */
export function spotAt(g: Game, f: Furn, s: Place) {
  const { w, d } = FURN[f.kind], fr = lotFrame(g.city.lots[lotOf(f.lot)]), turn = (a: number, b: number) => { for (let i = 0; i < f.rot; i++) [a, b] = [-b, a]; return fr.at(f.u + a, f.v + b); };
  const [x, z] = turn(s.x - w / 2, d / 2 - s.z), [fx, fz] = turn(s.x + s.dx - w / 2, d / 2 - s.z - s.dz); return { x, y: placeY(g.city, f.lot) + (s.y ?? 0), z, yaw: Math.atan2(-(fx - x), -(fz - z)) };
}
const inView = (g: Game, x: number, y: number, z: number) => { const p = g.player, dx = x - p.x, dz = z - p.z, d = Math.hypot(dx, dz); return d < 14 && Math.abs(y - p.y) < 2 && (dx * -Math.sin(p.yaw) + dz * -Math.cos(p.yaw)) / (d || 1) > 0.3 && g.walls.clear(p.x, p.z, x, z, y); };

/** The floor a place is on, if it is loaded, and how many more people of this kind it has room for. */
export function floorOf(g: Game, h: Seated, lot: number) {
  const b = lotOf(lot), n = placeLevel(g.city, lot); if (!g.interiors.active.get(b)?.floors.has(n)) return null;
  const nest = `${b}:${n}`, mine = new Set(h.people.values()); return { nest, fresh: !h.loaded.has(lot), room: FULL - g.crowd.list.filter(a => a.nest === nest && !mine.has(a)).length };
}
/** Brings the street in line with who should be where. People come and go out of the player's sight if they can. */
export function seat(g: Game, h: Seated, wanted: Map<string, Seat>, loaded: Set<number>, passed: number) {
  h.loaded = loaded; const list = new Set(g.crowd.list);
  for (const [k, a] of h.people) {
    if (!list.has(a) || (a.mode !== 'stand' && a.mode !== 'walk')) { h.people.delete(k); continue; } // gone with their floor, hurt, or running
    const w = wanted.get(k), at = w && (w.at ?? spotAt(g, w.f, w.s)), same = w && at && Math.abs(at.x - a.x) + Math.abs(at.z - a.z) < 0.05 && (w.who < 0 || w.who === (a.person?.id ?? -1) || g.crowd.list.some(o => o.person?.id === w.who));
    if (!same && (!inView(g, a.x, a.y, a.z) || (w && !same && a.greet <= 0 && a.person === null))) { g.crowd.list = g.crowd.list.filter(o => o !== a); h.people.delete(k); }
  }
  for (const [k, w] of wanted) {
    if (h.people.has(k)) continue;
    const q = w.at ?? spotAt(g, w.f, w.s), t = (h.waited.get(k) ?? 0) + passed; if (!w.fresh && inView(g, q.x, q.y, q.z) && t < WAIT) { h.waited.set(k, t); continue; }
    h.waited.delete(k); const who = w.who >= 0 && !g.crowd.list.some(a => a.person?.id === w.who) ? g.sim.state.people[w.who] : null, a = g.crowd.make('resident', q.x, q.z, who, lotOf(w.f.lot));
    Object.assign(a, { y: q.y, floor: q.y, nest: w.nest, role: w.role, yaw: q.yaw, rest: q.yaw, seat: w.at ? 0 : w.s.seat, place: w.f.lot }); h.people.set(k, a);
  }
}
