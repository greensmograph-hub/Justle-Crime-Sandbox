import type { Rough } from './carworth';
import { money } from '../core/money';
import { SPECS, type CarKind } from '../game/carPhysics';
import { lotOf } from '../world/city';
import { baysIn } from '../world/city';
import { floorFree, hits, placeLevel, roomsOf, unitOf, type Rect } from '../world/interior';
import type { Harm } from './damage';
import { papersOf, type Reg } from './registration';
import { FURN, type FurnKind } from './data';
import { me, type Ride } from './needs';
import { resale } from './racing';
import type { Result, Sim } from './sim';
import type { Tune } from './tune';

/**
 * Cars put away in places of the player's own: a warehouse unit with a big door, or a garage or chop shop they own.
 * Each car stands on the floor where it can be seen, and nothing can be built where it stands. How many fit goes by
 * the floor itself. A car is brought round, or driven there, by one of the crew, or by somebody who wants paying.
 */
export const STORE = { /** The most in one place. */ most: 4, /** The floor a car takes, which longer ones are drawn smaller to fit. */ wide: 2, len: 4, gap: 0.35, /** What a driver costs with no crew to do it. */ drive: 40 };
export interface Stored { id: number; kind: CarKind; color: number; damage: number; harm?: Harm; tune?: Tune; paid?: number; rough?: Rough; bad?: number; reg?: Reg; /** The place, and the middle of its patch of floor there, in the lot's own u and v. */ place: number; u: number; v: number; /** Asking price multiplier when listed for public sale (1, 1.15, 1.3), or undefined if not for sale. */ ask?: number }
export interface Store { cars: Stored[]; next: number; /** Last day a private warehouse auction was held per place. */ auctionDay?: Record<number, number> }
type Car = Pick<Ride, 'kind' | 'color' | 'damage' | 'harm' | 'tune' | 'paid' | 'rough' | 'bad' | 'reg'>;

const ok = (text: string): Result => ({ ok: true, text }), no = (text: string): Result => ({ ok: false, text });
const of = (sim: Sim): Store => sim.state.x.carstore;
export const carName = (c: { kind: string }) => SPECS[c.kind as CarKind].name.toLowerCase();
export const floorOf = (q: { u: number; v: number }): Rect => ({ u0: q.u - STORE.wide / 2, u1: q.u + STORE.wide / 2, v0: q.v - STORE.len / 2, v1: q.v + STORE.len / 2 });

/** Whether a car can get in: a garage or chop shop of the player's on the street, or a warehouse unit with its own big door. */
export function takesCar(sim: Sim, place: number): boolean {
  const b = sim.bizAt(place); if (!b || b.faction !== 0 || b.status !== 'owned') return false;
  const u = unitOf(sim.city, place);
  if (u) return u.kind === 'warehouse' && u.level === 0 && baysIn(sim.city.lots[lotOf(place)]).some(q => q.place === place);
  const k = sim.kind(b); return place < 1000 && (k === 'garage' || k === 'chop') && placeLevel(sim.city, place) === 0;
}
/** Every patch of floor there that a car could stand on, back of the room first. */
function patches(sim: Sim, place: number): { u: number; v: number }[] {
  const out: { u: number; v: number }[] = [];
  for (const r of roomsOf(sim.city, place)) {
    if (r.kind !== 'shop' && r.kind !== 'warehouse') continue;
    for (let v = r.v1 - STORE.len / 2 - 0.1; v > r.v0 + STORE.len / 2 && out.length < STORE.most; v -= 0.1)
      for (let u = r.u0 + STORE.wide / 2 + 0.15; u < r.u1 - STORE.wide / 2 && out.length < STORE.most; u += 0.2) {
        const at = floorOf({ u, v }), wide = { u0: at.u0 - STORE.gap, u1: at.u1 + STORE.gap, v0: at.v0 - STORE.gap, v1: at.v1 + STORE.gap };
        if (floorFree(sim.city, place, at) && !out.some(q => hits(floorOf(q), wide))) out.push({ u, v });
      }
  }
  return out;
}
export const storedAt = (sim: Sim, place: number) => of(sim).cars.filter(c => c.place === place);
const furnOn = (sim: Sim, place: number, at: Rect) => sim.furnIn(place).some(f => { const [w, d] = f.rot % 2 ? [FURN[f.kind].d, FURN[f.kind].w] : [FURN[f.kind].w, FURN[f.kind].d]; return hits({ u0: f.u - w / 2, u1: f.u + w / 2, v0: f.v - d / 2, v1: f.v + d / 2 }, at); });
/** The patches that are empty. */
export function freeAt(sim: Sim, place: number) {
  if (!takesCar(sim, place)) return [];
  const there = storedAt(sim, place);
  return patches(sim, place).filter(q => !there.some(c => hits(floorOf(c), floorOf(q))) && !furnOn(sim, place, floorOf(q)));
}
/** Whether a piece of furniture would stand on a car. */
export function onCar(sim: Sim, place: number, kind: FurnKind, u: number, v: number, rot: number) {
  const [w, d] = rot % 2 ? [FURN[kind].d, FURN[kind].w] : [FURN[kind].w, FURN[kind].d], at = { u0: u - w / 2, u1: u + w / 2, v0: v - d / 2, v1: v + d / 2 };
  return storedAt(sim, place).some(c => hits(floorOf(c), at));
}
export interface Room { place: number; name: string; free: number; held: number }
/** The player's places that hold cars, or could. */
export const garages = (sim: Sim): Room[] => sim.state.biz.filter(b => takesCar(sim, b.lot)).map(b => ({ place: b.lot, name: sim.lotName(b.lot), free: freeAt(sim, b.lot).length, held: storedAt(sim, b.lot).length }));
export const withRoom = (sim: Sim) => garages(sim).filter(q => q.free > 0);

export const driveFee = (sim: Sim) => (sim.crew().length ? 0 : STORE.drive);
export const driverNote = (sim: Sim) => (driveFee(sim) ? `Somebody drives it for ${money(STORE.drive)}` : 'One of your crew drives it');
/** Why it can't go there, or null. */
export function refusesCar(sim: Sim, place: number): string | null {
  if (!freeAt(sim, place).length) return 'There is no floor left for a car there.';
  if (sim.state.dirty < driveFee(sim)) return `You need ${money(STORE.drive)} for a driver.`;
  return null;
}
/** Puts a car on the floor of a place, and pays whoever drove it. */
export function putAway(sim: Sim, place: number, c: Car): Result {
  const why = refusesCar(sim, place); if (why) return no(why);
  const x = of(sim), at = freeAt(sim, place)[0]; sim.state.dirty -= driveFee(sim);
  x.cars.push({ id: x.next++, kind: c.kind as CarKind, color: c.color, damage: c.damage, harm: c.harm, tune: c.tune && structuredClone(c.tune), paid: c.paid, rough: c.rough, bad: c.bad, reg: papersOf(c.reg), place, u: at.u, v: at.v });
  return ok(`The ${carName(c)} is at ${sim.lotName(place)}.`);
}
/** Takes one out to be the player's car. The one they had, if any, is driven back to the same patch of floor. */
export function swapOut(sim: Sim, id: number): Result {
  const x = of(sim), i = x.cars.findIndex(c => c.id === id), c = x.cars[i], f = me(sim); if (!c) return no('It is not there any more.');
  const fee = driveFee(sim); if (sim.state.dirty < fee) return no(`You need ${money(STORE.drive)} for a driver.`);
  sim.state.dirty -= fee; const old = f.ride;
  f.ride = { kind: c.kind, color: c.color, damage: c.damage, harm: c.harm, tune: c.tune, paid: c.paid, rough: c.rough, bad: c.bad, reg: papersOf(c.reg), x: old?.x ?? 0, z: old?.z ?? 0, yaw: old?.yaw ?? 0 };
  if (old) x.cars[i] = { id: c.id, kind: old.kind as CarKind, color: old.color, damage: old.damage, harm: old.harm, tune: old.tune, paid: old.paid, rough: old.rough, bad: old.bad, reg: papersOf(old.reg), place: c.place, u: c.u, v: c.v };
  else x.cars.splice(i, 1);
  return ok(`Your ${carName(c)} is on its way.${old ? ` The ${carName(old)} goes back to ${sim.lotName(c.place)}.` : ''}`);
}
export function sellStored(sim: Sim, id: number): Result {
  const x = of(sim), i = x.cars.findIndex(c => c.id === id), c = x.cars[i]; if (!c) return no('It is not there any more.');
  const got = resale(c); x.cars.splice(i, 1); sim.state.dirty += got; sim.bump('earned', got);
  return ok(`Somebody comes for the ${carName(c)} and pays ${money(got)}.`);
}
/** Asking price for a stored car listed for public sale. */
export const askPrice = (c: Stored) => Math.round((resale(c) * (c.ask ?? 1)) / 10) * 10;
/** Put a stored car up for public sale at your garage/chop/warehouse, or take it off sale (mult = 0). */
export function listCar(sim: Sim, id: number, mult: 0 | 1 | 1.15 | 1.3): Result {
  const c = of(sim).cars.find(q => q.id === id); if (!c) return no('It is not there any more.');
  if (!mult) { delete c.ask; return ok(`Took the ${carName(c)} off sale.`); }
  c.ask = mult;
  return ok(`Listed the ${carName(c)} at ${sim.lotName(c.place)} for ${money(askPrice(c))}.`);
}
export const isWarehouse = (sim: Sim, place: number) => unitOf(sim.city, place)?.kind === 'warehouse';
export const auctionWait = (sim: Sim, place: number) => Math.max(0, ((of(sim).auctionDay?.[place] ?? -9) + 2) - sim.state.day);

/** Host a private auction inside an owned warehouse for all stored cars there. */
export function holdAuction(sim: Sim, place: number): Result {
  if (!takesCar(sim, place) || !isWarehouse(sim, place)) return no('Private auctions are held in warehouses you own.');
  const wait = auctionWait(sim, place); if (wait > 0) return no(`Buyers need ${wait} more ${wait === 1 ? 'day' : 'days'} before another auction here.`);
  const cars = storedAt(sim, place); if (!cars.length) return no('Put at least one car in this warehouse first.');
  const x = of(sim); (x.auctionDay ??= {})[place] = sim.state.day;
  const staff = sim.crew().filter(p => p.post === place && (p.crew === 'runner' || p.crew === 'manager')).length;
  const sellCount = Math.min(cars.length, staff ? 2 : 1);
  const sold: string[] = []; let total = 0; let hotCount = 0;
  for (let i = 0; i < sellCount; i++) {
    const c = cars[i];
    const boost = 1.1 + sim.rng.range(0, 0.2) + (c.damage < 0.1 ? 0.05 : 0) + Math.min(0.08, staff * 0.04);
    const got = Math.round((resale(c) * boost) / 10) * 10;
    const clean = !c.reg?.none && !c.reg?.fake;
    if (clean) sim.state.bank += got; else { sim.state.dirty += got; if (!c.reg?.fake) hotCount++; }
    sim.bump('earned', got);
    x.cars = x.cars.filter(q => q.id !== c.id);
    sold.push(`${carName(c)} (${money(got)})`); total += got;
  }
  if (hotCount) sim.crime(sim.district(place), 4 * hotCount);
  return ok(`Private auction at ${sim.lotName(place)} sold ${sold.join(' and ')} for ${money(total)} total.`);
}
/** Daily crew work & walk-in car sales on player-owned garages, chop shops, and warehouses. */
function day(sim: Sim) {
  const x = of(sim);
  for (const c of [...x.cars]) {
    if (!takesCar(sim, c.place)) continue;
    const crewHere = sim.crew().filter(p => p.post === c.place);
    // Operators at garages/chop shops gradually repair stored cars.
    const ops = crewHere.filter(p => p.crew === 'operator').length;
    if (ops && c.damage > 0 && !isWarehouse(sim, c.place)) c.damage = Math.max(0, Math.round((c.damage - 0.15 * ops) * 100) / 100);
    // Walk-in buyers check cars listed for public sale; runners & managers boost odds.
    if (!c.ask) continue;
    const sellers = crewHere.filter(p => p.crew === 'runner' || p.crew === 'manager').length;
    const odds = Math.min(0.85, (c.ask <= 1 ? 0.42 : c.ask <= 1.15 ? 0.28 : 0.16) + sellers * 0.18 - c.damage * 0.2);
    if (sim.rng.chance(Math.max(0.05, odds))) {
      const got = askPrice(c);
      x.cars = x.cars.filter(q => q.id !== c.id);
      if (!c.reg?.none && !c.reg?.fake) sim.state.bank += got; else sim.state.dirty += got;
      sim.bump('earned', got);
      sim.say(`Sold your ${carName(c)} at ${sim.lotName(c.place)} for ${money(got)}`, 'good');
    }
  }
}
/** A place that stops being the player's can't keep their cars: they move to another, or are sold. */
function hour(sim: Sim) {
  const x = of(sim);
  for (const c of x.cars.filter(q => !takesCar(sim, q.place))) {
    const to = withRoom(sim)[0];
    if (to) { const at = freeAt(sim, to.place)[0]; Object.assign(c, { place: to.place, u: at.u, v: at.v }); sim.say(`Your ${carName(c)} is moved to ${to.name}`, 'bad'); }
    else { const r = sellStored(sim, c.id); sim.say(`You had nowhere left to keep your ${carName(c)}. ${r.text}`, 'bad'); }
  }
}
export const carstore = { fresh: (): Store => ({ cars: [], next: 1, auctionDay: {} }), hour, day };
