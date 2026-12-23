import { dist2 } from '../core/rng';
import { FURN, GAMBLING, GAMES, type GameKind } from '../sim/data';
import { denAt, denLots, inRoom, running, tablesIn, whyShut } from '../sim/gambling';
import { trouble } from '../sim/crooks';
import { floorFree, mainRoom } from '../world/interior';
import { BARTENDER, PLACES } from '../render/gaming';
import { CURB, SIDEWALK, lotFrame, lotOf, lotPoint, outwardYaw } from '../world/city';
import { placeLevel, placeY } from '../world/interior';
import type { CarKind } from './carPhysics';
import type { Actor } from './actors';
import type { Play } from './features';
import { wayIn } from './posts';
import type { Game } from './game';
import { floorOf, seat, seated, type Seat, type Seated } from './seating';
import type { Car } from './traffic';

/** What debtors drive, from the smallest debt to the largest. */
const HANDED: CarKind[] = ['hatch', 'cruiser', 'coupe'];
/** A guard of yours at a house: they walk in from the door when it opens, and out again when it shuts. */
interface Door { a: Actor; lot: number; spot: { x: number; y: number; z: number; yaw: number }; leaving: boolean }
interface House extends Seated { cars: Map<object, Car>; clock: number; guards: Map<number, Door> }
const houses = new WeakMap<Game, House>();
/** Where the guards of a house stand while it is open: clear floor along the front of the room. */
export function guardSpots(g: Game, lot: number, n: number) {
  const room = mainRoom(g.city, lot), fr = lotFrame(g.city.lots[lotOf(lot)]), out: { x: number; y: number; z: number; yaw: number }[] = [];
  for (let v = room.v0 + 1; v < room.v1 - 0.5 && out.length < n; v += 0.7) for (let u = room.u0 + 0.5; u < room.u1 - 0.4 && out.length < n; u += 0.9) {
    if (!floorFree(g.city, lot, { u0: u - 0.3, u1: u + 0.3, v0: v - 0.3, v1: v + 0.3 }) || g.sim.state.furn.some(f => f.lot === lot && Math.abs(f.u - u) < FURN[f.kind].w / 2 + 0.4 && Math.abs(f.v - v) < FURN[f.kind].d / 2 + 0.4)) continue;
    const [x, z] = fr.at(u, v); out.push({ x, y: placeY(g.city, lot), z, yaw: Math.atan2(-fr.nx, -fr.nz) });
  }
  return out;
}
const houseOf = (g: Game) => { let h = houses.get(g); if (!h) houses.set(g, (h = { ...seated(), cars: new Map(), clock: 0, guards: new Map() })); return h; };

/** Seats the people the simulation says are playing, wherever their floor is loaded. */
function seatPeople(g: Game, h: House, passed: number) {
  const { sim } = g, wanted = new Map<string, Seat>(), loaded = new Set<number>(), on_ = new Set<number>();
  for (const lot of denLots(sim)) {
    const on = floorOf(g, h, lot); if (!on) continue;
    loaded.add(lot); if (whyShut(sim, lot)) continue;
    const { nest, fresh } = on, regulars = inRoom(sim, lot).map(r => r.who), tables = running(sim, lot); let { room } = on, left = denAt(sim, lot).crowd;
    for (const f of tables) { const { dealer } = PLACES[f.kind as GameKind]; if (dealer && room > 0) { wanted.set(`${f.id}:d`, { f, s: dealer, who: -1, role: 'dealer', nest, fresh }); room--; } }
    const bar = sim.state.furn.find(f => f.lot === lot && f.kind === 'housebar'); if (bar && room > 0) { wanted.set(`${bar.id}:d`, { f: bar, s: BARTENDER, who: -1, role: 'dealer', nest, fresh }); room--; }
    const guards = lotOf(lot) ? sim.guards(sim.bizAt(lot)!) : [];
    guardSpots(g, lot, Math.min(guards.length, 2)).forEach((spot, i) => { postGuard(g, h, guards[i].id, lot, nest, spot, fresh); on_.add(guards[i].id); room--; });
    for (const f of tables) PLACES[f.kind as GameKind].players.forEach((s, i) => { if (left < 1 || room < 1) return; left--; room--; wanted.set(`${f.id}:${i}`, { f, s, who: regulars.shift() ?? -1, role: 'gambler', nest, fresh }); });
  }
  seat(g, h, wanted, loaded, passed);
  for (const [id, d] of h.guards) if (!on_.has(id)) d.leaving = true;
}
function postGuard(g: Game, h: House, id: number, lot: number, nest: string, spot: Door['spot'], fresh: boolean) {
  const had = h.guards.get(id), who = g.sim.state.people[id];
  if (had && g.crowd.list.includes(had.a) && had.lot === lot) { had.spot = spot; had.leaving = false; return; }
  // Whoever is already out on the pavement comes in from there. Otherwise they arrive at the door, unless the floor has only just loaded.
  let a = g.crowd.list.find(q => q.person === who && !q.seat && (q.mode === 'stand' || q.mode === 'walk'));
  if (a) Object.assign(a, { kind: 'guard', mode: 'stand', visit: null });
  if (!a) {
    const q = fresh ? spot : wayIn(g, lot);
    a = g.crowd.make('guard', q.x, q.z, who, lotOf(lot)); a.y = q.y; a.floor = fresh || placeLevel(g.city, lot) ? q.y : null; a.hp = Math.round(90 * g.sim.bend('fight', who));
  }
  if (fresh) Object.assign(a, { x: spot.x, y: spot.y, z: spot.z, floor: spot.y, yaw: spot.yaw, rest: spot.yaw });
  Object.assign(a, { nest, lot: lotOf(lot), place: lot, role: 'guard' }); h.guards.set(id, { a, lot, spot, leaving: false });
}
/** Walks guards to their place inside, or back out to the pavement. */
function walkGuards(g: Game, h: House, dt: number) {
  for (const [id, d] of h.guards) {
    const a = d.a; if (!g.crowd.list.includes(a)) { h.guards.delete(id); continue; }
    if (a.mode !== 'stand' || a.greet > 0) continue;
    let goal = d.spot;
    if (d.leaving) {
      const l = g.city.lots[lotOf(d.lot)], q = lotPoint(l, -1.1), y = outwardYaw(l);
      goal = { x: q.x + Math.cos(y) * 2.4, y: CURB, z: q.z - Math.sin(y) * 2.4, yaw: y };
    }
    if (dist2(a.x, a.z, goal.x, goal.z) < 0.04 && Math.abs(a.y - goal.y) < 0.6) a.rest = goal.yaw;
    else if (!g.crowd.travel(a, goal, 1.7, dt)) a.rest = a.yaw;
    else {
      a.floor = d.leaving ? null : goal.y; a.rest = goal.yaw;
    }
    // Back on the pavement, they are the street's to look after again.
    if (d.leaving && dist2(a.x, a.z, goal.x, goal.z) < 0.04) { a.nest = ''; a.floor = null; h.guards.delete(id); }
  }
}
/** Cars people signed over wait at the kerb until they are driven away. */
function leaveCars(g: Game, h: House) {
  const G = g.sim.state.x.gambling;
  for (const c of [...G.cars]) {
    const car = h.cars.get(c);
    if (car) { if (car === g.lastCar || !g.traffic.cars.includes(car)) { G.cars = G.cars.filter(x => x !== c); h.cars.delete(c); } continue; }
    const l = g.city.lots[lotOf(c.lot)], q = lotPoint(l, -(SIDEWALK + 1.3)); if (dist2(q.x, q.z, g.player.x, g.player.z) < 80 * 80) h.cars.set(c, g.traffic.leave(q.x, q.z, outwardYaw(l) + Math.PI / 2, HANDED[c.kind] ?? 'hatch'));
  }
}

/** Gambling houses at street level: the people at the tables, police at the door, and cars that settle a debt. */
export const gamblingPlay: Play = {
  person(g, a) {
    const r = a.person && g.sim.state.x.gambling.regulars.find(q => q.who === a.person!.id), t = r && trouble(r);
    return t ? { label: t === 'drunk' ? 'Deal with the drunk' : `Deal with the ${t}`, act: () => g.hooks.talk(a) } : null;
  },
  step(g, dt) {
    const G = g.sim.state.x.gambling, h = houseOf(g); walkGuards(g, h, dt); if ((h.clock += dt) < 0.4) return; const passed = h.clock; h.clock = 0;
    if (h.people.size || h.guards.size || Object.keys(G.dens).length) seatPeople(g, h, passed);
    if (G.cars.length || h.cars.size) leaveCars(g, h);
    if (G.raided >= 0) {
      const p = g.player, r = g.roomAt(p.x, p.z, p.y); if (r?.building === lotOf(G.raided) && Math.abs(p.y - placeY(g.city, G.raided)) < 2) g.setWanted(Math.max(2, g.wanted));
      G.raided = -1;
    }
  },
  furn(g, f) {
    const spec = FURN[f.kind]; if (f.kind === 'housebar') return g.sim.bizAt(f.lot)?.status === 'owned' && tablesIn(g.sim, f.lot).length ? { label: 'Run the house · House bar', act: () => g.hooks.rack(f) } : null; if (!spec.game) return null;
    const { sim } = g, b = sim.bizAt(f.lot); if (b?.status !== 'owned') return null;
    const why = whyShut(sim, f.lot), idle = !running(sim, f.lot).includes(f);
    return { label: `Run the house · ${spec.name}${idle ? ', needs a manager' : why ? `. ${why}` : f.kind === 'bookdesk' ? `. Settles at ${GAMBLING.settles - 12} pm` : `, ${GAMES[f.kind as GameKind].seats} ${GAMES[f.kind as GameKind].seats === 1 ? 'seat' : 'seats'}`}`, act: () => g.hooks.rack(f) };
  },
};
