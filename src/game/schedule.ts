import { dist2 } from '../core/rng';
import { CURB, SIDEWALK, entryU, groundHeight, lotFrame, lotOf, skeleton } from '../world/city';
import { shopDoor } from '../world/fixtures';
import { floorY, placeLevel } from '../world/interior';
import type { Actor } from './actors';
import type { Play } from './features';
import type { Game } from './game';

/**
 * People coming to work and going home, where the player can see them. When somebody's hours start or end is decided in
 * src/sim/schedule.ts. Whoever is out of sight is simply put in place or taken away, and that is nearly everybody.
 */
export interface Spot { x: number; y: number; z: number }
interface Trip { to: Spot; yaw: number; seat: number; /** Off home, as opposed to on the way to their spot. */ home: boolean; lot: number; level: number; /** Out on the pavement, among everybody else. */ out: boolean; /** Seconds since they last got anywhere. */ t: number; /** What they were kept for, to go back to. */ kept?: string; then?: () => void }
const trips = new WeakMap<Game, Map<Actor, Trip>>();
const of = (g: Game) => { let m = trips.get(g); if (!m) trips.set(g, (m = new Map())); return m; };
export const COMMUTE = 'commute';

export const inView = (g: Game, q: Spot) => { const p = g.player, dx = q.x - p.x, dz = q.z - p.z, d = Math.hypot(dx, dz); return d < 25 && Math.abs(q.y - p.y) < 2 && (dx * -Math.sin(p.yaw) + dz * -Math.cos(p.yaw)) / (d || 1) > 0.3 && g.walls.clear(p.x, p.z, q.x, q.z, q.y); };
/** Far enough off that nobody sees them go: well down the street, or some way off and behind the player or a wall. */
export const unseen = (g: Game, q: Spot) => { const d = Math.hypot(q.x - g.player.x, q.z - g.player.z); return d > 40 || (d > 18 && !inView(g, q)); };
/** On another floor or behind a wall, which will do for somebody indoors. */
const hidden = (g: Game, q: Spot) => unseen(g, q) || Math.abs(q.y - g.player.y) > 2 || (Math.hypot(q.x - g.player.x, q.z - g.player.z) > 4 && !g.walls.clear(g.player.x, g.player.z, q.x, q.z, q.y));

/** Where people come from and go to: the pavement outside the door, or the stair landing on other floors. */
export function wayInto(g: Game, lot: number, level: number, shop: boolean): Spot {
  const l = g.city.lots[lot], f = lotFrame(l);
  if (level === 0) { const [x, z] = f.at(shop && l.biz ? shopDoor(l).u : entryU(l), -SIDEWALK / 2); return { x, y: CURB, z }; }
  const k = skeleton(l), [x, z] = f.at(k.u + 1.5, k.s0 - 0.6); return { x, y: floorY(g.city, l.id, level), z };
}
const doorOf = (g: Game, a: Actor) => { const lot = lotOf(a.lot), level = a.nest ? Number(a.nest.split(':')[1]) : a.floor === null ? 0 : placeLevel(g.city, a.lot); return { lot, level, door: wayInto(g, lot, level, a.kind === 'clerk' || a.kind === 'guard' || a.place === lot) }; };

/** Somebody's hours are over. True if they can be taken away on the spot, and otherwise they get up and walk out. */
export function goHome(g: Game, a: Actor): boolean {
  const m = of(g), had = m.get(a); if (had?.home) return false;
  if (a.mode !== 'stand' || hidden(g, a)) { m.delete(a); return a.mode !== 'fight' && a.mode !== 'flee' && a.mode !== 'held' && hidden(g, a); }
  const { lot, level, door } = doorOf(g, a);
  m.set(a, { to: door, yaw: a.yaw, seat: 0, home: true, lot, level, out: false, t: 0 });
  Object.assign(a, { kept: COMMUTE, seat: 0, visit: null, via: null, working: false }); a.floor ??= a.nest && level ? a.y : null;
  if (a.kind === 'goon') a.home = -1;
  if (a.kind === 'clerk') { const { first } = a.person ?? { first: 'They' }; a.use = () => g.hooks.toast(`${first} is off home. Come back when the shop is open`); }
  return false;
}
/** Somebody just put at their spot whose hours have only now begun. If the player would see them appear, they walk in from outside instead. False if there is nowhere to come from yet, so try again later. */
export function comeIn(g: Game, a: Actor, then?: () => void): boolean {
  const spot = { x: a.x, y: a.y, z: a.z }; if (hidden(g, spot)) return true;
  const { lot, level, door } = doorOf(g, a), far = level ? null : g.crowd.farCorner(lot), from: Spot = far ? { x: far.x, y: groundHeight(g.city, far.x, far.z), z: far.z } : door;
  if (inView(g, from) && dist2(from.x, from.z, g.player.x, g.player.z) < 225) return false;
  of(g).set(a, { to: spot, yaw: a.yaw, seat: a.seat ?? 0, home: false, lot, level, out: false, t: 0, kept: a.kept, then });
  Object.assign(a, from, { kept: COMMUTE, seat: 0, floor: level ? from.y : null, mode: 'stand', rest: a.yaw }); return true;
}
export const commuting = (g: Game, a: Actor) => trips.get(g)?.has(a) ?? false;
/** Whether somebody is still on the way out of a building that has shut, so that the door is not locked in their face. */
export const lettingOut = (g: Game, lot: number) => { const m = trips.get(g); if (m) for (const t of m.values()) if (t.home && !t.out && t.lot === lot) return true; return false; };

function walk(g: Game, a: Actor, t: Trip, dt: number, gone: Set<Actor>) {
  const m = of(g), drop = () => { m.delete(a); if (a.kept === COMMUTE) a.kept = t.kept; };
  // Out on the pavement they are anybody, until nobody is looking.
  if (t.out) { if (a.mode !== 'walk') { if (a.mode === 'down') drop(); else if (a.mode === 'stand') a.mode = 'walk'; } else if (unseen(g, a)) { gone.add(a); m.delete(a); } return; }
  if (a.mode !== 'stand') { drop(); return; }
  if (a.greet > 0) { a.errand = false; return; }
  if (t.home && t.level && hidden(g, a)) { gone.add(a); m.delete(a); return; }
  const there = g.crowd.travel(a, t.to, 1.6, dt); a.rest = a.yaw; t.t += dt;
  if (!there) {
    if (t.t < 40) return;
    // Stuck somewhere: put right as soon as nobody is looking.
    if (t.home) { if (hidden(g, a)) { gone.add(a); m.delete(a); } return; }
    if (!hidden(g, a) || !hidden(g, t.to)) return;
  }
  if (!t.home) {
    Object.assign(a, t.to, { floor: t.level ? t.to.y : null, yaw: there ? a.yaw : t.yaw, rest: t.yaw, seat: t.seat, errand: false, via: null, stairs: null }); drop(); t.then?.(); return;
  }
  t.t = 0;
  if (t.level) { const [x, z] = lotFrame(g.city.lots[t.lot]).at(entryU(g.city.lots[t.lot]), -SIDEWALK / 2); t.level = 0; t.to = { x, y: CURB, z }; return; }
  t.out = true; g.crowd.walkOff(a, t.lot); a.kept = COMMUTE;
}

export const schedulePlay: Play = {
  step(g, dt) {
    const m = of(g); if (!m.size) return; const here = new Set(g.crowd.list), gone = new Set<Actor>();
    for (const [a, t] of m) if (!here.has(a)) m.delete(a); else walk(g, a, t, dt, gone);
    if (gone.size) g.crowd.list = g.crowd.list.filter(a => !gone.has(a));
  },
  home(g) { const m = of(g); if (m.size) g.crowd.list = g.crowd.list.filter(a => !m.has(a)); m.clear(); },
};
