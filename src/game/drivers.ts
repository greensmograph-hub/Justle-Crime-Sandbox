/**
 * The driver of a crew car or van on foot. Somebody out on a round is in one place only: behind the wheel, or walking
 * between it and the door while the van waits. The simulation settles what each stop does; this only shows it.
 */
import { dist2 } from '../core/rng';
import { shopLayout } from '../render/cityMesh';
import { away } from '../sim/crew';
import { isRack } from '../sim/posts';
import { STOPS, afoot, haul, type Order, type Stop, type Van } from '../sim/routes';
import { working } from '../sim/schedule';
import { ITEM_KEYS, type Item } from '../sim/data';
import type { Person } from '../sim/sim';
import { entryU, lotFrame, lotOf, onLot, outwardYaw, shopLevel } from '../world/city';
import { shopDoor } from '../world/fixtures';
import { landingOf } from '../world/landings';
import { placeLevel } from '../world/interior';
import type { Actor } from './actors';
import { swing, trunk } from './carDoors';
import type { Game } from './game';
import { release, standAt, walks, wayIn } from './posts';
import { beside, openDoor } from './raid';
import type { Car } from './traffic';

/** The door on the kerb side, so nobody walks round the van or out into the road. */
const DOOR = 1;
/** Walking pace, seconds spent at the far end, and the longest either walk may take before it is given up. */
const PACE = 2.2, BUSY = 2, INSIDE = 3, LIMIT = 30;
/** Farther than this from the door, somebody stepping out for good just walks off. */
const HOME = 45;

interface Spot { x: number; y: number; z: number; /** Gone through a door that nobody can see past. */ indoors?: boolean; /** Inside the building of this place, while its rooms are there. */ inside?: number }
export interface Walk {
  who: number;
  /** pull: the van is still pulling up. in: walking to the stop. busy: there. back: walking to the van. home: done for the day. */
  stage: 'pull' | 'in' | 'busy' | 'back' | 'home';
  actor: Actor | null; to: Spot | null; t: number; /** Goods move, so the back is opened. */ crates: boolean; /** What they carry to the stop, and what they bring back from it. */ give?: Item; take?: Item; /** Already been by the street door on this leg. */ passed?: boolean;
}
/** What the street remembers about a driver, for each van. Nothing here is saved. */
export interface Driving { walk: Walk | null; /** The stop already walked to. */ done: string; /** Whoever was driving a moment ago, or -1. */ riding: number }
export const driving = (): Driving => ({ walk: null, done: '', riding: -1 });

const floorUp = (g: Game, lot: number) => !!g.interiors.active.get(lotOf(lot))?.floors.has(placeLevel(g.city, lot));
/** The street door itself, for a building whose rooms aren't there to walk into. */
function doorstep(g: Game, at: number): Spot {
  const l = g.city.lots[lotOf(at)], f = lotFrame(l), [x, z] = f.at(l.biz ? shopDoor(l).u : entryU(l), -0.45);
  return { x, y: wayIn(g, l.id).y, z, indoors: true };
}
const figure = (g: Game, p: Person) => g.crowd.list.find(a => a.person === p && a.mode !== 'down');

/** Where the driver goes at a stop: the rack in your own place, the counter in a shop, the contact at a landing, or else the door. */
function goal(g: Game, at: Stop['at']): Spot | null {
  const { sim, city } = g;
  if (typeof at === 'string') {
    if (at === 'rail' || at === 'sea') { const c = landingOf(city, at).contact; return { x: c.x - Math.sin(c.yaw), y: c.y, z: c.z - Math.cos(c.yaw) }; }
    const q = STOPS.find(h => h.id === at)?.point(sim); return q ? { x: q.x, y: 0.15, z: q.z } : null;
  }
  const b = sim.bizAt(at); if (!b) return null;
  if (b.status === 'shut' || sim.isClosed(b) || sim.offline(b) || !floorUp(g, at)) return doorstep(g, at);
  if (b.faction === 0 && b.status === 'owned') {
    for (const f of sim.furnIn(at).filter(isRack)) { const s = standAt(g, f); if (s && !s.boxed) return { x: s.x, y: s.y, z: s.z, inside: at }; }
    return { ...wayIn(g, at), inside: at };
  }
  const l = city.lots[lotOf(at)]; if (at !== l.id || !l.biz || shopLevel(l)) return { ...wayIn(g, at), inside: at };
  // The customer's side of the counter.
  const c = shopLayout(l).clerk, y = outwardYaw(l); return { x: c.x - Math.sin(y) * 1.9, y: wayIn(g, at).y, z: c.z - Math.cos(y) * 1.9, inside: at };
}

/** The goods that go each way at a stop: in from the van for unloading and selling, out to it for loading and buying. */
function loads(g: Game, v: Van, stop: { at: Stop['at']; orders: Order[] }): { give?: Item; take?: Item } {
  const b = typeof stop.at === 'number' ? g.sim.bizAt(stop.at) : undefined, has = (bag?: Partial<Record<Item, number>>) => ITEM_KEYS.find(k => (bag?.[k] ?? 0) > 0);
  const out = stop.orders.find(o => o.do === 'unload' || o.do === 'sell'), back = stop.orders.find(o => o.do === 'load' || o.do === 'buy');
  return { give: out && (out.item ?? has(v.cargo) ?? has(b?.store)), take: back && (back.item ?? has(back.do === 'buy' ? b?.stock : b?.store) ?? has(v.cargo)) };
}
function appear(g: Game, c: Car, p: Person): Actor {
  const q = beside(g, c, DOOR), a = g.crowd.make('resident', q.x, q.z, p, lotOf(p.post));
  a.y = c.y; a.yaw = a.rest = c.yaw; a.kept = 'driver'; a.role = 'crew'; openDoor(c, DOOR); g.sfx('door', 1, { x: c.x, z: c.z });
  return a;
}
function remove(g: Game, w: Walk) { if (w.actor) g.crowd.list = g.crowd.list.filter(a => a !== w.actor || a.mode === 'down'); w.actor = null; }
/** Forgets the walk, and takes the figure off the street. */
export function dismiss(g: Game, id: number, d: Driving) { if (d.walk) remove(g, d.walk); d.walk = null; afoot.delete(id); }

/** Out of the van for good: in at the door of their post if it is close, and otherwise off down the street. */
function goHome(g: Game, p: Person, c: Car, w: Walk) {
  const a = w.actor ??= appear(g, c, p); a.carries = undefined; w.stage = 'home'; w.t = 0;
  const lot = p.post >= 0 ? p.post : g.sim.city.home, door = wayIn(g, lotOf(lot));
  if (dist2(a.x, a.z, door.x, door.z) > HOME * HOME) { a.kept = undefined; g.crowd.walkOff(a, lotOf(lot)); w.actor = null; return false; }
  // Where the floor they work on is up, they simply carry on as one of the people there.
  if (walks(p) && working(g.sim, p) && floorUp(g, p.post)) { a.kept = undefined; release(g, p); w.actor = null; return false; }
  w.to = door; return true;
}

/** Walks the driver, and holds the van for as long as they are out of it. */
export function driverStep(g: Game, v: Van, c: Car, d: Driving, near: boolean, dt: number) {
  const { sim, city } = g, run = v.run, p = v.driver >= 0 ? sim.state.people[v.driver] : null, had = d.riding; d.riding = run && p ? p.id : -1;
  let w = d.walk;
  if (!p?.crew || !near || c.mode === 'player' || (w && w.who !== p.id) || away(sim, p)) return dismiss(g, v.id, d);
  if (w?.actor && !g.crowd.list.includes(w.actor)) w = d.walk = null;
  // A stop has begun, so they get out for it.
  if (run && run.state === 'work' && !run.home) {
    const key = `${run.route}:${run.since}:${run.stop}`, stop = haul(sim).list.find(r => r.id === run.route)?.stops[run.stop];
    if (stop && d.done !== key && !w) { d.done = key; const to = goal(g, stop.at); if (to) w = d.walk = { who: p.id, stage: 'pull', actor: null, to, t: 0, crates: stop.orders.some(o => o.do === 'load' || o.do === 'unload' || o.do === 'sell' || o.do === 'buy'), ...loads(g, v, stop) }; }
  }
  // Anybody still standing about when the round begins walks to the van first.
  if (run) {
    const seen = figure(g, p);
    if (seen && seen !== w?.actor) {
      release(g, p); if (w) remove(g, w);
      Object.assign(seen, { kept: 'driver', nest: '', mode: 'stand', visit: null, seat: 0, via: null, working: false, carries: undefined });
      w = d.walk = w ? { ...w, actor: seen, stage: w.stage === 'back' ? 'back' : 'in', t: 0 } : { who: p.id, stage: 'back', actor: seen, to: null, t: 0, crates: false };
    }
  } else if (had === p.id && !w && c.mode === 'parked') { w = d.walk = { who: p.id, stage: 'home', actor: null, to: null, t: 0, crates: false }; if (!goHome(g, p, c, w)) w = d.walk = null; }
  else if (had === p.id && c.mode !== 'parked') d.riding = had; // still looking for somewhere to park
  if (!w) { afoot.delete(v.id); return; }
  if (run) afoot.add(v.id); else afoot.delete(v.id);
  w.t += dt;
  if (w.stage === 'pull') {
    if (c.speed > 0.6 && w.t < 6) return;
    w.actor = appear(g, c, p); w.actor.carries = w.give; w.stage = 'in'; w.t = 0; if (w.crates) swing(c, trunk, true, 2); return;
  }
  const a = w.actor;
  if (w.stage === 'busy') {
    if (a) { a.working = true; a.carries = undefined; }
    if (w.t < (a ? BUSY : INSIDE)) return;
    // Back out of the door they went in by.
    if (!a) { const q = w.to!, b = w.actor = g.crowd.make('resident', q.x, q.z, p, lotOf(p.post)); b.y = q.y; b.kept = 'driver'; b.role = 'crew'; } else a.working = false;
    w.actor!.carries = w.take; w.stage = 'back'; w.t = 0; w.passed = false; return;
  }
  if (!a) { dismiss(g, v.id, d); return; }
  // The round ended while they were out.
  if (!run && w.stage !== 'home') { if (!goHome(g, p, c, w)) d.walk = null; return; }
  if (a.mode !== 'stand') return; // frightened off: they come back to it
  // The player walked off and the rooms went with them: the door will do.
  if (w.stage === 'in' && w.to!.inside !== undefined && !floorUp(g, w.to!.inside)) w.to = doorstep(g, w.to!.inside);
  // In and out of a building by its street door, which is also the only way the paths find.
  const at = w.to?.inside, under = at !== undefined && onLot(city.lots[lotOf(at)], a.x, a.z), through = at !== undefined && (w.stage === 'back' ? under : !under) && !w.passed;
  const q = through ? wayIn(g, at) : w.stage === 'back' ? { ...beside(g, c, DOOR), y: c.y } : w.to!, there = g.crowd.travel(a, q, PACE, dt); a.rest = a.yaw;
  if (there && through) { w.passed = true; return; }
  if (!there && w.t < LIMIT) return;
  if (w.stage === 'in') {
    if (!there) { w.stage = 'back'; w.t = 0; w.passed = false; return; }
    if (w.to!.indoors) remove(g, w);
    w.stage = 'busy'; w.t = 0; return;
  }
  // In at the van door, or in at their own.
  if (w.stage === 'back') { openDoor(c, DOOR); if (w.crates) swing(c, trunk, true, 1.2); g.sfx('door', 1, { x: c.x, z: c.z }); }
  dismiss(g, v.id, d);
}
