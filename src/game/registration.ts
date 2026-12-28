/** Registration in the street: unregistered cars left out are warned about and towed, weak new papers can be spotted, and the pound and the shops hand cars back. */
import { dist2 } from '../core/rng';
import { carName } from '../sim/carstore';
import { HOTCAR } from '../sim/hotcar';
import { me } from '../sim/needs';
import { cityHall } from '../sim/politics';
import { REG, collectPapers, impoundRide, jobAt, noCollect, noRelease, of, release, releaseCost, startPapers, feeFor, register, unregistered } from '../sim/registration';
import type { Biz, Result, Sim } from '../sim/sim';
import { onCarLot, carLotsOf } from '../world/carlots';
import { baysIn, isStation, lotFrame, lotOf, lotPoint, onLot, skeleton, CURB, type Lot } from '../world/city';
import { garageAt } from '../world/garage';
import type { Play } from './features';
import type { Game } from './game';
import { watcher, stageOfCar } from './hotcar';
import { keepRide } from './needs';
import type { Car } from './traffic';

/** How near a door counts as theirs, how far the car may creep and still be left, and how near the player counts as with it. */
const NEAR = 20, MOVED = 6, WITH = 25;

/** Whether a car standing here is off the street: a parking garage, a car lot, inside a building, or at a door of the player's own or a shop that takes their cars. */
export function offStreet(g: Game, c: { x: number; z: number; y: number }): boolean {
  const { sim, city } = g;
  if (c.y > 1 || garageAt(city, c.x, c.z) || carLotsOf(city).some(l => onCarLot(l, c.x, c.z)) || city.lots.some(l => onLot(l, c.x, c.z))) return true;
  return sim.state.biz.some(b => {
    const l = city.lots[lotOf(b.lot)], kind = sim.kind(b);
    if (kind === 'garage' || kind === 'chop') { const q = lotPoint(l, 0); return dist2(q.x, q.z, c.x, c.z) < NEAR * NEAR && (b.faction === 0 || (kind === 'chop' && sim.takesCars(b))); }
    if (b.faction !== 0) return false;
    const bay = baysIn(l).find(q => q.place === b.lot); if (!bay) return false;
    const [x, z] = lotFrame(l).at(bay.u, -3); return dist2(x, z, c.x, c.z) < 8 * 8;
  });
}
/** The player's car in the street with no registration: hours it has stood, or null when nothing is counting. */
export function parkedFor(g: Game): number | null {
  const left = me(g.sim).ride?.reg?.left; return left ? g.sim.now() - left.t : null;
}
/** The police take it away from wherever it is. */
function tow(g: Game, c: Car) {
  keepRide(g); const mine = g.lastCar === c, load = mine ? g.sim.state.trunk : [], had = load.length;
  const q = impoundRide(g.sim, load);
  if (mine) { g.sim.state.trunk = []; g.lastCar = null; }
  g.traffic.cars = g.traffic.cars.filter(o => o !== c);
  g.hooks.toast(`Police scanned your unregistered ${carName(q.car)} and towed it${had > q.trunk.length ? '. What was illegal in the trunk is gone' : ''}. Get it back at the police station within ${REG.days} days`, 'bad');
}
/** A weak job is read for what it is: the car is stolen again, and hot. */
function spotted(g: Game, c: Car) {
  const ride = me(g.sim).ride!, p = g.sim.state.people[ride.reg!.fake!.by], name = carName(ride);
  if (p) g.sim.feel(p, -REG.sore, 'Your new papers were read for fakes');
  me(g.sim).ride = null; c.bought = false; c.stolen = true; c.seen = true; c.hot = { since: g.sim.now() - HOTCAR.hot };
  if (c !== g.driving) c.open = true; else g.lastCar = c;
  g.hooks.toast(`A police scan caught the fake papers on the ${name}. It is stolen again, and they are looking for it`, 'bad');
}

let hour: number | null = null, second = 0, clock: object | null = null;
function step(g: Game, dt: number) {
  const now = g.sim.now();
  if (clock !== g) { clock = g; hour = null; second = 0; }
  const gone = hour === null ? 0 : now - hour; hour = now;
  const c = g.traffic.bought(), ride = me(g.sim).ride; if (!c || !ride?.reg || g.bay) return;
  const reg = ride.reg, tick = (second -= dt) <= 0; if (tick) second = 1;
  if (reg.fake?.weak && tick && watcher(g, c) !== null && reg.fake.rolled !== Math.floor(now)) {
    reg.fake.rolled = Math.floor(now); if (g.sim.rng.chance(REG.spot)) { spotted(g, c); return; }
  }
  if (!reg.none) return;
  if (c === g.driving || offStreet(g, c)) { delete reg.left; return; }
  if (!reg.left || dist2(reg.left.x, reg.left.z, c.x, c.z) > MOVED * MOVED) reg.left = { t: now, x: c.x, z: c.z };
  const age = now - reg.left.t, with_ = dist2(c.x, c.z, g.player.x, g.player.z) < WITH * WITH;
  if (age >= REG.warn && !reg.left.told) { reg.left.told = true; g.hooks.toast(`Your unregistered ${carName(ride)} has been in the street ${REG.warn} hours. After ${REG.safe} the police may tow it: move it off the street or register it at City Hall`, 'bad'); }
  if (age < REG.safe) return;
  // Each hour that passes, asleep or not, it may be towed. While the player stands by it, it waits.
  const hours = gone > 0 ? Math.min(Math.floor(now) - Math.floor(now - gone), Math.floor(age - REG.safe) + 1) : 0, skipped = gone > 0.5;
  if (!skipped && with_) return;
  for (let h = 0; h < hours; h++) if (g.sim.rng.chance(REG.tow)) { tow(g, c); return; }
  if (tick && watcher(g, c) !== null) tow(g, c);
}

// ---------- handing cars back ----------
/** Brings a car of the player's to the kerb near them once `pay` has made it theirs. */
function bring(g: Game, kind: string, pay: (at: { x: number; z: number; yaw: number }) => Result): Result {
  if (g.driving?.bought) return { ok: false, text: 'Get out of your car first.' };
  keepRide(g); const spot = g.traffic.kerb(kind); if (!spot) return { ok: false, text: 'There is nowhere to park it around here.' };
  const old = g.traffic.bought(), r = pay({ x: spot.x, z: spot.z, yaw: spot.yaw }), ride = me(g.sim).ride; if (!r.ok || !ride) return r;
  const c = g.traffic.bring(ride, spot); if (!g.lastCar || g.lastCar === old || g.sim.state.trunk.length) g.lastCar = c;
  g.waypoint = { x: c.x, z: c.z, label: 'Your car' }; return { ok: true, text: `${r.text} It is marked on your map.` };
}
export function getBack(g: Game, id: number): Result {
  const q = of(g.sim).pound.find(c => c.id === id); if (!q) return { ok: false, text: 'They have sent it to the crusher.' };
  const why = noRelease(g.sim, q); return why ? { ok: false, text: why } : bring(g, q.car.kind, at => release(g.sim, id, at));
}
export function pickUp(g: Game, lot: number): Result {
  const why = noCollect(g.sim, lot); return why ? { ok: false, text: why } : bring(g, jobAt(g.sim, lot)!.car.kind, at => collectPapers(g.sim, lot, at));
}
/** The stolen car the player has left at this shop's door, if any. */
export function stolenAt(g: Game, b: Biz): Car | null {
  const c = g.lastCar, q = lotPoint(g.city.lots[lotOf(b.lot)], 0);
  return c?.hot && !c.bought && c.crew === undefined && !g.driving && Math.hypot(c.x - q.x, c.z - q.z) < 18 ? c : null;
}
export function leaveForPapers(g: Game, b: Biz): Result {
  const c = stolenAt(g, b); if (!c) return { ok: false, text: 'Bring the car to the door.' };
  if (g.wanted) return { ok: false, text: '"Not with police after you."' };
  if (g.sim.state.trunk.length) return { ok: false, text: '"Empty the trunk first. I am not minding your things."' };
  const r = startPapers(g.sim, b, c); if (!r.ok) return r;
  g.traffic.cars = g.traffic.cars.filter(o => o !== c); g.lastCar = g.traffic.bought() ?? null;
  return r;
}
/** Whether the player has a stolen car in hand, wherever it is. */
export const hasStolen = (g: Game) => !!g.lastCar && stageOfCar(g, g.lastCar) !== null;

// ---------- the police station ----------
export const station = (sim: Sim): Lot | undefined => sim.city.lots.find(l => l.civic === 'police');
/** Where the front desk is, in the world. */
export function desk(l: Lot) { const f = lotFrame(l), [x, z] = f.at(f.w / 2, isStation(l) ? 5 : skeleton(l).c0 - 0.8); return { x, z }; }

export const registrationPlay: Play = {
  step,
  targets(g, near, out) {
    const pound = of(g.sim).pound, bare = cityHall(g.sim) ? [] : unregistered(g.sim), l = pound.length || bare.length ? station(g.sim) : undefined; if (!l || g.player.y > 1) return;
    const q = desk(l); if (!near(q.x, q.z, 3)) return;
    // A city with nowhere for a council registers cars here.
    if (bare.length) out.push({ x: q.x, y: CURB + 1, z: q.z, reach: 3.5, label: `Register your ${carName(bare[0])} · $${feeFor(bare[0].kind)}`, act: () => { g.say(register(g.sim, bare[0].key)); } });
    const c = pound[0]; if (!c) return;
    out.push({ x: q.x, y: CURB + 1, z: q.z, reach: 3.5, label: `Get your ${carName(c.car)} back · $${releaseCost(c)}`, act: () => { g.say(getBack(g, c.id)); } });
  },
};
