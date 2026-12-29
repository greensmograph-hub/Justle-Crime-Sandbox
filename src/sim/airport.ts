import { money } from '../core/money';
import { WEAPONS, type WeaponId } from './arms';
import { CHOP_PAY, ITEMS, ITEM_KEYS, carWorth, type CarSale, type Item } from './data';
import { dealt, evidence } from './feds';
import type { Feature } from './features';
import { contraband } from './laws';
import { noteSold, OWN } from './tally';
import { eventSellPriceMult } from './scenarioEvents';
import { handlerFee } from './socialweb';
import { notifyArrivals, type ArrivalsState } from './arrivals';
import type { Result, Sim } from './sim';

/**
 * The county airfield: what security will not let through, and the business done round it. The way out of the country
 * belongs to a later step and is not here. Nor are the people who fly in, the stone contact or the arms contact, who are
 * another part of the project: `spots.arrivals` in `world/airport.ts` is left empty for them.
 */
export const AIRPORT = {
  /** Odds that screening finds something illegal on the way through the gate. */ caught: 0.6,
  /** A day's help from the baggage handler. */ handler: 80,
  /** Share of the street price for goods he sends out by air, and how many go in a day. */ air: 1.15, cargo: 20,
  /** A car sent abroad: the papers, and the pay against a chop shop's. */ papers: 120, abroad: 2,
};
export interface AirportState {
  /** Guns held at the gate. */ locker: { pistol: boolean; own: WeaponId[] } | null;
  /** The last day the handler was paid, goods went out and a car went abroad. */ handler: number; sent: { day: number; n: number }; shipped: number;
  /** Flying-in Stone Contact & Arms Contact at `spots.arrivals`. */ arrivals?: ArrivalsState;
}
const ok = (text: string): Result => ({ ok: true, text }), no = (text: string): Result => ({ ok: false, text });

export const handlerPaid = (sim: Sim) => sim.state.x.airport.handler === sim.state.day;
export function payHandler(sim: Sim): Result {
  if (handlerPaid(sim)) return no('You are square for today.');
  const fee = handlerFee(sim);
  if (sim.state.dirty < fee) return no(`You need ${money(fee)}.`);
  sim.state.dirty -= fee; sim.state.x.airport.handler = sim.state.day;
  return ok(fee === 0 ? '"On the house today. Walk through like you belong."' : '"Walk through like you belong. Your bag never happened."');
}
/** Illegal goods on the player's person. */
export const carried = (sim: Sim) => {
  const h = sim.state.hand;
  return ITEM_KEYS.reduce((n, k) => n + (contraband(sim, k) ? sim.state.bag[k] : 0), 0) + (h?.item && h.item !== 'cash' && contraband(sim, h.item) ? h.n : 0);
};
/** Guns stay at the gate. Returns whether there were any. */
export function checkGuns(sim: Sim) {
  const w = sim.state.weapons, a = sim.state.x.arms, own = a.own.filter(k => WEAPONS[k].slot === 'gun'); if (!w.pistol && !own.length) return false;
  const held = (sim.state.x.airport.locker ??= { pistol: false, own: [] });
  held.pistol ||= w.pistol; held.own.push(...own); w.pistol = false; a.own = a.own.filter(k => !own.includes(k));
  return true;
}
export function returnGuns(sim: Sim) {
  const x = sim.state.x.airport, held = x.locker; if (!held) return false; x.locker = null;
  sim.state.weapons.pistol ||= held.pistol; for (const k of held.own) if (!sim.state.x.arms.own.includes(k)) sim.state.x.arms.own.push(k);
  return true;
}
/** The way through security. Returns what was taken off the player, or null when they got through with it all. */
export function screen(sim: Sim): number | null {
  const n = carried(sim); if (!n || handlerPaid(sim) || !sim.rng.chance(AIRPORT.caught)) return null;
  const s = sim.state; for (const k of ITEM_KEYS) if (contraband(sim, k)) s.bag[k] = 0;
  if (s.hand?.item && s.hand.item !== 'cash' && contraband(sim, s.hand.item)) s.hand = null;
  evidence(sim, 'found', 'What security took off you at the airfield');
  return n;
}
/** A crime in front of the cameras, or getting airside some other way than the gate. Agents here are federal. */
export const filmed = (sim: Sim, what: string) => evidence(sim, 'found', what);

export const sendRoom = (sim: Sim) => { const q = sim.state.x.airport.sent; return AIRPORT.cargo - (q.day === sim.state.day ? q.n : 0); };
export const airPrice = (k: Item, n: number, sim?: Sim) => Math.round(ITEMS[k].price * AIRPORT.air * n * (sim ? eventSellPriceMult(sim, k) : 1));
export const sendable = (sim: Sim) => ITEM_KEYS.filter(k => ITEMS[k].illegal && ITEMS[k].price > 0 && k !== 'parcel' && k !== 'ride' && sim.carrying(k) > 0);
export function sendByAir(sim: Sim, k: Item): Result {
  if (!handlerPaid(sim)) return no('Pay him for the day first.');
  const n = Math.min(sim.carrying(k), sendRoom(sim)); if (n < 1) return no(sim.carrying(k) ? 'No more room on today\'s flights.' : 'You don\'t have any.');
  const x = sim.state.x.airport; if (x.sent.day !== sim.state.day) x.sent = { day: sim.state.day, n: 0 };
  const total = airPrice(k, n, sim); sim.spend(k, n); x.sent.n += n; sim.state.dirty += total; noteSold(sim, OWN, k, n, total); dealt(sim, k, n); sim.bump('sales'); sim.bump('earned', total);
  return ok(`${n} on the evening flight. ${money(total)}.`);
}

/** What a car abroad fetches, low to high. */
export const abroadPay = (car: CarSale): [number, number] => [Math.round(CHOP_PAY[0] * AIRPORT.abroad * carWorth(car)), Math.round(CHOP_PAY[1] * AIRPORT.abroad * carWorth(car))];
export function shipRefusal(sim: Sim, car: CarSale): string | null {
  if (car.wanted) return 'Not with the police after you.';
  if (car.harm?.fire) return 'Not while it is on fire.';
  if ((car.heat ?? 0) >= 2) return 'Too hot. Every agent here has that plate.';
  if (sim.state.x.airport.shipped === sim.state.day) return 'The freight plane has its car for today.';
  return sim.state.dirty < AIRPORT.papers ? `Papers cost ${money(AIRPORT.papers)}.` : null;
}
/** Sends a car abroad as freight. True in `ok` means the car is gone. A live tracker goes with it and is noticed. */
export function shipCar(sim: Sim, car: CarSale): Result {
  const why = shipRefusal(sim, car); if (why) return no(why);
  sim.state.dirty -= AIRPORT.papers; sim.state.x.airport.shipped = sim.state.day; sim.bump('cars');
  if (car.tracker === 'live') { filmed(sim, 'A tracked car in the freight shed'); return ok('The tracker gave it away. Agents have the car and your name.'); }
  const [lo, hi] = abroadPay(car), pay = sim.rng.int(lo, hi); sim.state.dirty += pay;
  return ok(`Crated and gone. ${money(pay)}.`);
}

export const airport = {
  fresh: (): AirportState => ({ locker: null, handler: 0, sent: { day: 0, n: 0 }, shipped: 0 }),
  day: notifyArrivals,
  busted: sim => { const x = sim.state.x.airport; if (!x?.locker) return; x.locker = null; return 'What you left at the airfield gate stays with the agents.'; },
} satisfies Feature<AirportState>;
