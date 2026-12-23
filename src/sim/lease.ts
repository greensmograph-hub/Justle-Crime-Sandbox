import { onLot, lotFrame, lotOf } from '../world/city';
import { levelAt, placeLevel, roomsOf, unitOf } from '../world/interior';
import { ITEM_KEYS, UNITS } from './data';
import type { Feature } from './features';
import type { Crate, Result, Sim } from './sim';

/**
 * Renting a space: a small deposit and a rent from the bank every morning, instead of buying it. A rented place works like an
 * owned one. Fall two days behind and the landlord chains the doors. The chain can be cut, but two days after the eviction the
 * place is emptied and whatever is still inside is lost.
 */
export interface Lease { rent: number; deposit: number; /** Mornings the rent went unpaid. */ behind: number; /** Once evicted, the hour of the game the place is emptied. */ out?: number; /** The chain has been cut. */ cut?: boolean }
export interface Leases { places: Record<number, Lease> }
/** `rate` is the part of the price added to the upkeep each day, `deposit` is in days of rent, `clear` in hours. */
export const LEASE = { rate: 0.03, deposit: 2, strikes: 2, clear: 48 };

const ok = (text: string): Result => ({ ok: true, text }), no = (text: string): Result => ({ ok: false, text });
const money = (n: number) => `$${Math.round(n).toLocaleString('en-US')}`;

export const leaseOf = (sim: Sim, place: number): Lease | undefined => sim.state.x.lease.places[place];
export const leases = (sim: Sim) => Object.entries(sim.state.x.lease.places).map(([k, l]) => ({ place: Number(k), lease: l }));
export const evicted = (sim: Sim, place: number) => leaseOf(sim, place)?.out !== undefined;
/** The doors of this place have a chain on them. */
export const chained = (sim: Sim, place: number) => { const l = leaseOf(sim, place); return l?.out !== undefined && !l.cut; };
export const hoursLeft = (sim: Sim, l: Lease) => Math.max(0, Math.ceil((l.out ?? 0) - sim.now()));

export function rentOf(sim: Sim, place: number) {
  const { kind } = unitOf(sim.city, place)!, rent = Math.round((UNITS[kind].upkeep + sim.unitCost(place) * LEASE.rate) / 5) * 5;
  return { rent, deposit: rent * LEASE.deposit };
}
export function rentUnit(sim: Sim, place: number): Result {
  const { rent, deposit } = rentOf(sim, place);
  if (sim.state.bank < deposit) return no(`You need ${money(deposit)} in the bank for the deposit.`);
  const r = sim.buyFlat(place, true); if (!r.ok) return r;
  sim.state.bank -= deposit; sim.state.x.lease.places[place] = { rent, deposit, behind: 0 };
  return ok(`Rented. ${money(rent)} comes out of your bank each morning.`);
}
export function payRent(sim: Sim, place: number): Result {
  const l = leaseOf(sim, place); if (!l || l.out !== undefined || !l.behind) return no('Nothing is owed.');
  const due = l.behind * l.rent; if (sim.state.bank < due) return no(`You need ${money(due)} in the bank.`);
  sim.state.bank -= due; l.behind = 0; return ok('Paid up.');
}
/** Buy a place you rent. The deposit counts toward the price. */
export function buyOut(sim: Sim, place: number): Result {
  const l = leaseOf(sim, place); if (!l || l.out !== undefined) return no('Not for sale to you.');
  const cost = Math.max(0, sim.unitCost(place) - l.deposit) + l.behind * l.rent; if (sim.state.bank < cost) return no(`You need ${money(cost)} in the bank.`);
  sim.state.bank -= cost; delete sim.state.x.lease.places[place];
  return ok('Bought. No more rent.');
}
export const buyOutPrice = (sim: Sim, place: number) => { const l = leaseOf(sim, place)!; return Math.max(0, sim.unitCost(place) - l.deposit) + l.behind * l.rent; };

/** Whether a point is in the rooms of a place, and not next door. */
export function inPlace(sim: Sim, place: number, q: { x: number; y: number; z: number }) {
  const l = sim.city.lots[lotOf(place)]; if (!onLot(l, q.x, q.z) || levelAt(q.y) !== placeLevel(sim.city, place)) return false;
  const f = lotFrame(l), [ox, oz] = f.at(0, 0), u = (q.x - ox) * f.rx + (q.z - oz) * f.rz, v = (q.x - ox) * f.nx + (q.z - oz) * f.nz;
  return roomsOf(sim.city, place).some(r => u >= r.u0 && u <= r.u1 && v >= r.v0 && v <= r.v1);
}
/** Crates lying in the rooms of a place. */
const cratesIn = (sim: Sim, place: number): Set<Crate> => new Set(sim.state.crates.filter(c => inPlace(sim, place, c)));
/** Nothing of the player's is left in the place. */
export function isEmpty(sim: Sim, place: number) {
  const b = sim.bizAt(place)!, x = sim.state.x, safe = x.cash.safe[place];
  return !sim.furnIn(place).length && !ITEM_KEYS.some(k => b.store[k] >= 1) && !(x.cash.rack[place] > 0) && !(safe && (safe.cash > 0 || Object.values(safe.goods).some(n => n! > 0)))
    && !(x.gambling.dens[place]?.bank > 0) && b.wash < 1 && !cratesIn(sim, place).size;
}
/** The place goes back to the landlord, with everything in it. */
function vacate(sim: Sim, place: number) {
  const s = sim.state, x = s.x, gone = cratesIn(sim, place);
  s.crates = s.crates.filter(c => !gone.has(c)); s.furn = s.furn.filter(f => f.lot !== place);
  delete x.cash.rack[place]; delete x.cash.safe[place]; delete x.gambling.dens[place]; delete x.upgrades.sites[place]; delete x.lease.places[place];
  for (const g of x.gambling.regulars) if (g.den === place) g.here = false;
  for (const q of s.people) if (q.post === place) q.post = sim.city.home;
  if (s.raid?.biz === place) s.raid = null;
  sim.removePlace(place);
}
/** Hand the keys back and get the deposit, once the place is empty. */
export function giveUp(sim: Sim, place: number): Result {
  const l = leaseOf(sim, place); if (!l || l.out !== undefined) return no('There is no lease to end.');
  if (!isEmpty(sim, place)) return no('Empty the place first.');
  const back = Math.max(0, l.deposit - l.behind * l.rent); vacate(sim, place); sim.state.bank += back;
  return ok(`Lease ended. ${money(back)} of the deposit is back in your bank.`);
}
function evict(sim: Sim, place: number, l: Lease) {
  const s = sim.state, b = sim.bizAt(place)!, name = sim.lotName(place);
  l.out = sim.now() + LEASE.clear; l.cut = false; b.closedUntil = l.out;
  for (const p of s.people) if (p.crew && p.post === place) p.post = sim.city.home;
  // Deliveries on the way are sent back and paid back.
  for (const o of s.orders) if (o.lot === place) s.dirty += sim.orderPrice(o.furn);
  s.orders = s.orders.filter(o => o.lot !== place);
  if (s.raid?.biz === place) s.raid = null;
  sim.report(`You were evicted from ${name}`); sim.say(`Evicted. There is a chain on the doors of ${name}. Get your things out within ${LEASE.clear} hours`, 'bad');
}

export const lease = {
  fresh: (): Leases => ({ places: {} }),
  day: sim => {
    for (const { place, lease: l } of leases(sim)) {
      if (l.out !== undefined) continue;
      l.behind++;
      const paid = Math.min(l.behind, Math.floor(sim.state.bank / l.rent)); sim.state.bank -= paid * l.rent; l.behind -= paid;
      if (l.behind >= LEASE.strikes) evict(sim, place, l);
      else if (l.behind) sim.say(`Rent for ${sim.lotName(place)} is unpaid. Have ${money((l.behind + 1) * l.rent)} in the bank by tomorrow morning or you are evicted`, 'bad');
    }
  },
  hour: sim => {
    for (const { place, lease: l } of leases(sim)) if (l.out !== undefined && sim.now() >= l.out) {
      const name = sim.lotName(place), lost = !isEmpty(sim, place); vacate(sim, place);
      sim.say(lost ? `The landlord emptied ${name}. Everything left inside is gone` : `${name} is back with the landlord`, lost ? 'bad' : undefined);
    }
  },
} satisfies Feature<Leases>;
