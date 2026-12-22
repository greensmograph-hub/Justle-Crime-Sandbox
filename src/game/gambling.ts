import { dist2 } from '../core/rng';
import { FURN, GAMBLING, GAMES, type GameKind } from '../sim/data';
import { denAt, denLots, inRoom, running, whyShut } from '../sim/gambling';
import { trouble } from '../sim/crooks';
import { floorFree, mainRoom } from '../world/interior';
import { PLACES } from '../render/gaming';
import { SIDEWALK, lotFrame, lotOf, lotPoint, outwardYaw } from '../world/city';
import { placeY } from '../world/interior';
import type { CarKind } from './carPhysics';
import type { Play } from './features';
import type { Game } from './game';
import { floorOf, seat, seated, type Seat, type Seated } from './seating';
import type { Car } from './traffic';

/** What debtors drive, from the smallest debt to the largest. */
const HANDED: CarKind[] = ['hatch', 'cruiser', 'coupe'];
interface House extends Seated { cars: Map<object, Car>; clock: number }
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
const houseOf = (g: Game) => { let h = houses.get(g); if (!h) houses.set(g, (h = { ...seated(), cars: new Map(), clock: 0 })); return h; };

/** Seats the people the simulation says are playing, wherever their floor is loaded. */
function seatPeople(g: Game, h: House, passed: number) {
  const { sim } = g, wanted = new Map<string, Seat>(), loaded = new Set<number>();
  for (const lot of denLots(sim)) {
    const on = floorOf(g, h, lot); if (!on) continue;
    loaded.add(lot); if (whyShut(sim, lot)) continue;
    const { nest, fresh } = on, regulars = inRoom(sim, lot).map(r => r.who), tables = running(sim, lot); let { room } = on, left = denAt(sim, lot).crowd;
    for (const f of tables) { const { dealer } = PLACES[f.kind as GameKind]; if (dealer && room > 0) { wanted.set(`${f.id}:d`, { f, s: dealer, who: -1, role: 'dealer', nest, fresh }); room--; } }
    const guards = lotOf(lot) ? sim.guards(sim.bizAt(lot)!) : [];
    guardSpots(g, lot, Math.min(guards.length, 2)).forEach((q, i) => {
      const k = `${lot}:g${i}`, have = h.people.get(k), who = guards[i];
      if (have && g.crowd.list.includes(have) && have.person === who) { wanted.set(k, { f: tables[0], s: PLACES[tables[0].kind as GameKind].players[0] ?? PLACES.slots.players[0], who: who.id, role: 'guard', nest, fresh, at: q }); return; }
      // The same guard is not also left standing out on the pavement.
      g.crowd.list = g.crowd.list.filter(a => !(a.kind === 'guard' && a.person === who));
      wanted.set(k, { f: tables[0], s: PLACES.slots.players[0], who: who.id, role: 'guard', nest, fresh, at: q }); room--;
    });
    for (const f of tables) PLACES[f.kind as GameKind].players.forEach((s, i) => { if (left < 1 || room < 1) return; left--; room--; wanted.set(`${f.id}:${i}`, { f, s, who: regulars.shift() ?? -1, role: 'gambler', nest, fresh }); });
  }
  seat(g, h, wanted, loaded, passed);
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
    const G = g.sim.state.x.gambling, h = houseOf(g); if ((h.clock += dt) < 0.4) return; const passed = h.clock; h.clock = 0;
    if (h.people.size || Object.keys(G.dens).length) seatPeople(g, h, passed);
    if (G.cars.length || h.cars.size) leaveCars(g, h);
    if (G.raided >= 0) {
      const p = g.player, r = g.roomAt(p.x, p.z, p.y); if (r?.building === lotOf(G.raided) && Math.abs(p.y - placeY(g.city, G.raided)) < 2) g.setWanted(Math.max(2, g.wanted));
      G.raided = -1;
    }
  },
  furn(g, f) {
    const spec = FURN[f.kind]; if (!spec.game) return null;
    const { sim } = g, b = sim.bizAt(f.lot); if (b?.status !== 'owned') return null;
    const why = whyShut(sim, f.lot), idle = !running(sim, f.lot).includes(f);
    return { label: `Run the house · ${spec.name}${idle ? ', needs a manager' : why ? `. ${why}` : f.kind === 'bookdesk' ? `. Settles at ${GAMBLING.settles - 12} pm` : `, ${GAMES[f.kind as GameKind].seats} ${GAMES[f.kind as GameKind].seats === 1 ? 'seat' : 'seats'}`}`, act: () => g.hooks.rack(f) };
  },
};
