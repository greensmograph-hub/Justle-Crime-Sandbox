import { dist2 } from '../core/rng';
import { FURN, GAMBLING, GAMES, type GameKind } from '../sim/data';
import { denAt, denLots, inRoom, running, whyShut } from '../sim/gambling';
import { PLACES } from '../render/gaming';
import { SIDEWALK, lotOf, lotPoint, outwardYaw } from '../world/city';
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
const houseOf = (g: Game) => { let h = houses.get(g); if (!h) houses.set(g, (h = { ...seated(), cars: new Map(), clock: 0 })); return h; };

/** Seats the people the simulation says are playing, wherever their floor is loaded. */
function seatPeople(g: Game, h: House, passed: number) {
  const { sim } = g, wanted = new Map<string, Seat>(), loaded = new Set<number>();
  for (const lot of denLots(sim)) {
    const on = floorOf(g, h, lot); if (!on) continue;
    loaded.add(lot); if (whyShut(sim, lot)) continue;
    const { nest, fresh } = on, regulars = inRoom(sim, lot).map(r => r.who), tables = running(sim, lot); let { room } = on, left = denAt(sim, lot).crowd;
    for (const f of tables) { const { dealer } = PLACES[f.kind as GameKind]; if (dealer && room > 0) { wanted.set(`${f.id}:d`, { f, s: dealer, who: -1, role: 'dealer', nest, fresh }); room--; } }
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
