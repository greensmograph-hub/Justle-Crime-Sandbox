import { money } from '../core/money';
import { driveFee, putAway, STORE, swapOut } from '../sim/carstore';
import { me } from '../sim/needs';
import type { Result } from '../sim/sim';
import { lotFrame, lotOf } from '../world/city';
import { placeY } from '../world/interior';
import { hasTrunk } from './carDoors';
import type { CarKind } from './carPhysics';
import type { Play } from './features';
import type { Game } from './game';
import { keepRide } from './needs';
import type { Box } from './physics';

/** Cars put away, at street level: bringing one round, taking the player's own off the street, and nobody walking through them. */
const no = (text: string): Result => ({ ok: false, text });

/** Has the player's own car driven to one of their places. */
export function sendAway(g: Game, place: number): Result {
  const ride = me(g.sim).ride; if (!ride) return no("You don't own a car."); if (g.driving?.bought) return no('Get out of it first.');
  keepRide(g); const car = g.traffic.bought(), loaded = !!car && g.lastCar === car;
  if (loaded && g.sim.state.trunk.length) return no('Empty the trunk first.');
  const r = putAway(g.sim, place, ride); if (!r.ok) return r;
  g.traffic.cars = g.traffic.cars.filter(c => c !== car); if (loaded) g.lastCar = null; me(g.sim).ride = null;
  return r;
}
/** Brings one round to the kerb near the player. The car they had goes back where this one stood. */
export function bringOut(g: Game, id: number): Result {
  const c = g.sim.state.x.carstore.cars.find(q => q.id === id); if (!c) return no('It is not there any more.'); if (g.driving?.bought) return no("You're sitting in your own. Get out first.");
  keepRide(g); const old = g.traffic.bought(), last = !g.lastCar || g.lastCar === old;
  if (last && g.sim.state.trunk.length && !hasTrunk(c.kind)) return no('Empty your trunk first. There is nowhere on that one to put it.');
  const spot = g.traffic.kerb(c.kind as CarKind); if (!spot) return no('There is nowhere to park it around here.');
  const r = swapOut(g.sim, id); if (!r.ok) return r;
  const car = g.traffic.bring(me(g.sim).ride!, spot); if (last) g.lastCar = car;
  keepRide(g); g.waypoint = { x: car.x, z: car.z, label: 'Your car' }; return { ok: true, text: `${r.text}${driveFee(g.sim) ? ` ${money(STORE.drive)} to the driver.` : ''} It's marked on your map.` };
}

/** Something solid where each car stands. */
const solid = new WeakMap<Game, { key: string; boxes: Box[] }>();
export const carstorePlay: Play = {
  step(g) {
    const cars = g.sim.state.x.carstore.cars, was = solid.get(g), key = cars.map(c => `${c.place}:${c.u}:${c.v}`).join();
    if (was?.key === key) return; if (was) g.walls.remove(was.boxes);
    const boxes = cars.map(c => { const f = lotFrame(g.city.lots[lotOf(c.place)]), w = STORE.wide / 2 - 0.05, l = STORE.len / 2, [ax, az] = f.at(c.u - w, c.v - l), [bx, bz] = f.at(c.u + w, c.v + l), y = placeY(g.city, c.place); return g.walls.add(ax, az, bx, bz, y, y + 1.4); });
    solid.set(g, { key, boxes });
  },
};
