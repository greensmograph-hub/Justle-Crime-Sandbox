import { onLot, lotFrame, lotOf } from '../world/city';
import { levelAt, placeLevel, roomsOf, unitOf } from '../world/interior';
import { specOf, ITEM_KEYS } from './data';
import { forgetPlace } from './dirt';
import type { Feature } from './features';
import { included } from './landlord';
import type { Biz, Crate, Result, Sim } from './sim';

/**
 * Renting a space, and what happens to unpaid bills. Renting takes a small deposit and a rent from the bank every morning.
 * Rent and the upkeep of owned units that the bank cannot cover are owed, with three days to pay. After that a rented place is
 * chained, and an owned one loses its utilities, then is foreclosed if the debt keeps growing. A chain can be cut, but two days
 * after it goes on the place is emptied and whatever is still inside is lost.
 */
export interface Account {
  /** Set for a rented place. */ rent?: number; deposit?: number;
  /** Unpaid rent or upkeep. */ owed: number;
  /** The utilities of an owned place are cut off. */ off?: boolean;
  /** Once evicted or foreclosed, the hour of the game the place is emptied. */ out?: number; /** The chain has been cut. */ cut?: boolean;
}
export interface Leases { places: Record<number, Account> }
/**
 * `rate` is the part of the price added to the upkeep to make a day's rent and `deposit` is in days of rent. `grace` and
 * `foreclose` are how many days' worth may be owed, `back` is the part of the price a foreclosure pays out less the debt,
 * and `clear` is in hours.
 */
export const LEASE = { rate: 0.03, deposit: 2, grace: 3, foreclose: 10, back: 0.5, clear: 48 };

const ok = (text: string): Result => ({ ok: true, text }), no = (text: string): Result => ({ ok: false, text });
const money = (n: number) => `$${Math.round(n).toLocaleString('en-US')}`;

export const accountOf = (sim: Sim, place: number): Account | undefined => sim.state.x?.lease?.places[place];
export const accounts = (sim: Sim) => Object.entries(sim.state.x.lease.places).map(([k, a]) => ({ place: Number(k), account: a }));
export const isRented = (sim: Sim, place: number) => accountOf(sim, place)?.rent !== undefined;
/** Locked out: evicted or foreclosed. */
export const lockedOut = (sim: Sim, place: number) => accountOf(sim, place)?.out !== undefined;
/** Nothing in the place runs: no utilities, or locked out. */
export const dark = (sim: Sim, place: number) => { const a = accountOf(sim, place); return !!a && (!!a.off || a.out !== undefined); };
/** The doors of this place have a chain on them. */
export const chained = (sim: Sim, place: number) => { const a = accountOf(sim, place); return a?.out !== undefined && !a.cut; };
export const hoursLeft = (sim: Sim, a: Account) => Math.max(0, Math.ceil((a.out ?? 0) - sim.now()));
/** What a place in trouble is called, or null. */
export const troubleOf = (sim: Sim, place: number) => { const a = accountOf(sim, place); return !a ? null : a.out !== undefined ? (a.rent === undefined ? 'Foreclosed' : 'Evicted') : a.off ? 'Power cut off' : null; };

export const upkeepOf = (sim: Sim, place: number) => (included(sim, place) ? 0 : specOf(unitOf(sim.city, place)!).upkeep);
/** What a place costs a day. */
export const dailyOf = (sim: Sim, place: number) => accountOf(sim, place)?.rent ?? upkeepOf(sim, place);

export function rentOf(sim: Sim, place: number) {
  const rent = Math.round((upkeepOf(sim, place) + sim.unitCost(place) * LEASE.rate) / 5) * 5;
  return { rent, deposit: rent * LEASE.deposit };
}
export function rentUnit(sim: Sim, place: number): Result {
  const { rent, deposit } = rentOf(sim, place);
  if (sim.state.bank < deposit) return no(`You need ${money(deposit)} in the bank for the deposit.`);
  const r = sim.buyFlat(place, true); if (!r.ok) return r;
  sim.state.bank -= deposit; sim.state.x.lease.places[place] = { rent, deposit, owed: 0 };
  return ok(`Rented. ${money(rent)} comes out of your bank each morning.`);
}
/** Paying everything owed on a place brings the utilities straight back. */
export function payDebt(sim: Sim, place: number): Result {
  const a = accountOf(sim, place); if (!a || a.out !== undefined || !a.owed) return no('Nothing is owed.');
  if (sim.state.bank < a.owed) return no(`You need ${money(a.owed)} in the bank.`);
  sim.state.bank -= a.owed; a.owed = 0; a.off = false; if (a.rent === undefined) delete sim.state.x.lease.places[place];
  return ok('Paid up.');
}
/** Buying a place you rent: the deposit counts toward the price, and anything owed is added. */
export const buyOutPrice = (sim: Sim, place: number) => { const a = accountOf(sim, place)!; return Math.max(0, sim.unitCost(place) - a.deposit!) + a.owed; };
export function buyOut(sim: Sim, place: number): Result {
  const a = accountOf(sim, place); if (!a || a.rent === undefined || a.out !== undefined) return no('Not for sale to you.');
  const cost = buyOutPrice(sim, place); if (sim.state.bank < cost) return no(`You need ${money(cost)} in the bank.`);
  sim.state.bank -= cost; delete sim.state.x.lease.places[place];
  return ok('Bought. No more rent.');
}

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
/** The place is no longer the player's, and neither is anything in it. */
export function vacate(sim: Sim, place: number) {
  const s = sim.state, x = s.x, gone = cratesIn(sim, place);
  s.crates = s.crates.filter(c => !gone.has(c)); s.furn = s.furn.filter(f => f.lot !== place);
  delete x.cash.rack[place]; delete x.cash.safe[place]; delete x.gambling.dens[place]; delete x.clubs.halls[place]; delete x.upgrades.sites[place]; delete x.lease.places[place]; delete x.names.places[place]; delete x.reno.jobs[place]; delete x.reno.finish[place]; forgetPlace(sim, place);
  for (const g of x.gambling.regulars) if (g.den === place) g.here = false;
  for (const p of s.people) if (p.post === place) p.post = sim.city.home;
  if (s.raid?.biz === place) s.raid = null;
  sim.removePlace(place);
}
/** Hand the keys back and get the deposit, once the place is empty. */
export function giveUp(sim: Sim, place: number): Result {
  const a = accountOf(sim, place); if (!a || a.rent === undefined || a.out !== undefined) return no('There is no lease to end.');
  if (!isEmpty(sim, place)) return no('Empty the place first.');
  const back = Math.max(0, a.deposit! - a.owed); vacate(sim, place); sim.state.bank += back;
  return ok(`Lease ended. ${money(back)} of the deposit is back in your bank.`);
}
function lockOut(sim: Sim, place: number, a: Account) {
  const s = sim.state, name = sim.lotName(place), word = a.rent === undefined ? 'Foreclosed' : 'Evicted';
  a.out = sim.now() + LEASE.clear; a.cut = false; a.off = false;
  for (const p of s.people) if (p.crew && p.post === place) p.post = sim.city.home;
  // Deliveries on the way are sent back and paid back.
  for (const o of s.orders) if (o.lot === place) s.dirty += sim.orderPrice(o.furn);
  s.orders = s.orders.filter(o => o.lot !== place);
  if (s.raid?.biz === place) s.raid = null;
  sim.report(`${word}: ${name}`); sim.say(`${word}. There is a chain on the doors of ${name}. Get your things out within ${LEASE.clear} hours`, 'bad');
}
/** One morning's bill for one unit: pay what the bank can, and act on what is left. */
function bill(sim: Sim, b: Biz) {
  const s = sim.state, place = b.lot, had = accountOf(sim, place); if (had?.out !== undefined) return;
  const a = had ?? { owed: 0 }, due = a.rent ?? upkeepOf(sim, place);
  a.owed += due; const paid = Math.min(a.owed, Math.max(0, Math.floor(s.bank))); s.bank -= paid; a.owed -= paid;
  if (!a.owed) { if (a.off) sim.say(`The utilities are back on at ${sim.lotName(place)}`, 'good'); a.off = false; if (a.rent === undefined) delete s.x.lease.places[place]; return; }
  s.x.lease.places[place] = a;
  const name = sim.lotName(place), days = a.owed / due, rented = a.rent !== undefined;
  if (rented) {
    if (days > LEASE.grace) lockOut(sim, place, a);
    else { const left = Math.ceil(LEASE.grace - days) + 1; sim.say(`${money(a.owed)} rent is owed on ${name}. Pay within ${left} ${left === 1 ? 'day' : 'days'} or you are evicted`, 'bad'); }
  } else if (days > LEASE.foreclose) lockOut(sim, place, a);
  else if (days > LEASE.grace) {
    if (!a.off) { a.off = true; sim.report(`Utilities cut off at ${name}`); }
    sim.say(`No power or water at ${name}. Pay ${money(a.owed)}. Owing more than ${money(due * LEASE.foreclose)} means foreclosure`, 'bad');
  } else { const left = Math.ceil(LEASE.grace - days) + 1; sim.say(`${money(a.owed)} upkeep is owed on ${name}. Utilities are cut off in ${left} ${left === 1 ? 'day' : 'days'}`, 'bad'); }
}

export const lease = {
  fresh: (): Leases => ({ places: {} }),
  day: sim => { for (const b of [...sim.state.biz]) if (b.faction === 0 && b.lot !== sim.city.home && unitOf(sim.city, b.lot)) bill(sim, b); },
  hour: sim => {
    for (const { place, account: a } of accounts(sim)) if (a.out !== undefined && sim.now() >= a.out) {
      const name = sim.lotName(place), lost = !isEmpty(sim, place), back = a.rent === undefined ? Math.max(0, Math.round(sim.unitCost(place) * LEASE.back) - a.owed) : 0;
      vacate(sim, place); sim.state.bank += back;
      sim.say(`${name} is no longer yours.${lost ? ' Everything left inside is gone.' : ''}${back ? ` The sale left you ${money(back)} after the debt.` : ''}`, lost ? 'bad' : undefined);
    }
  },
} satisfies Feature<Leases>;
