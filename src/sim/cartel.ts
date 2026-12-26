/**
 * Cartels: suppliers too big to beat, who sell what nobody else does. Each is one person in the city, sells in bulk,
 * fronts goods on a deadline and asks for favors. Glint salts have one; Brick is to get its own, which only needs
 * another entry in CARTELS (the two are separate businesses, not rivals).
 */
import { money } from '../core/money';
import { dist2, hashSeed, Rng } from '../core/rng';
import { lotPoint } from '../world/city';
import { hotelsOf } from '../world/hotels';
import { ITEMS, ITEM_KEYS, type Item } from './data';
import type { Feature } from './features';
import { newcomer } from './missions';
import type { Person, Result, Sim } from './sim';

export interface CartelSpec {
  item: Item; /** Goods that show the player is already in this line. */ line: Item[]; /** Machines that do. */ machines: string[];
  price: number; floor: number; /** Smallest order, the first most they will sell at once, what each paid order adds, and the most. */ min: number; cap: number; grows: number; most: number;
  /** Hours between orders. */ every: number;
}
export const CARTELS = {
  sparkle: { item: 'neon', line: ['neon', 'shimmer', 'sparkle'], machines: ['trap', 'dome'], price: 40, floor: 34, min: 12, cap: 24, grows: 12, most: 60, every: 72 },
} satisfies Record<string, CartelSpec>;
export type CartelId = keyof typeof CARTELS;
export const CARTEL = {
  /** What a player new to the line has to have earned, beside owning a shop or club, before they are approached. */ notice: 5000,
  /** Hours to pay for fronted goods, the grace after the first missed date, and what is added to the debt then. */ credit: 72, grace: 24, late: 0.1,
  /** Days between favors, hours an offer stands, and what saying no costs: dollars a unit, and units off the most they will sell. */ favor: [4, 6] as [number, number], stands: 24, sour: 3, shrink: 12,
  store: { hours: 48, fee: 300, lost: 800 }, wash: { hours: 24, give: 1000, back: 1200 },
};
export type Favor = { kind: 'store' | 'wash'; /** Offer: until it lapses. Taken on: until it is done. */ until: number; taken: boolean; lot: number };
export interface Account {
  who: number; met: boolean; /** Orders paid for. */ orders: number; /** Added to the price and taken off the limit for saying no. */ sour: number; short: number;
  /** The hour the next order can be placed. */ next: number; debt: { amount: number; by: number; missed: number } | null; favor: Favor | null; /** The day of the next favor. */ ask: number;
}
export type Cartels = Record<CartelId, Account>;

const ok = (text: string): Result => ({ ok: true, text }), no = (text: string): Result => ({ ok: false, text });
const blank = (): Account => ({ who: -1, met: false, orders: 0, sour: 0, short: 0, next: 0, debt: null, favor: null, ask: 0 });
export const accountOf = (sim: Sim, id: CartelId) => sim.state.x.cartel[id];

/** Where the contact does business: the lobby bar of a hotel. */
export const meetLot = (sim: Sim) => hotelsOf(sim.city).at(-1)?.lot ?? sim.city.home;
/** The contact joins the city the first time they are needed, so a game that never gets that far plays as it did. */
export function contactOf(sim: Sim, id: CartelId): Person {
  const x = accountOf(sim, id);
  if (x.who < 0) { const p = newcomer(sim, new Rng(hashSeed(`cartel ${id} ${sim.state.seed}`)), meetLot(sim)); p.job = 'owner'; x.who = p.id; }
  return sim.state.people[x.who];
}

/** Whether the player already has stock or machines of this line, as in a save from before the cartel. */
export function inLine(sim: Sim, id: CartelId) {
  const c = CARTELS[id], s = sim.state;
  return c.line.some(k => s.bag[k as Item] > 0 || s.biz.some(b => b.faction === 0 && b.store[k as Item] > 0)) || s.furn.some(f => (c.machines as string[]).includes(f.kind));
}
const big = (sim: Sim) => (sim.state.stats.earned ?? 0) >= CARTEL.notice && sim.owned().some(b => sim.kind(b) !== 'home' || sim.has(b.lot, 'clubbar'));
/** They come to the player once the player is worth their while. */
export function approach(sim: Sim, id: CartelId) {
  const x = accountOf(sim, id); if (x.met || !(inLine(sim, id) || big(sim))) return;
  x.met = true; x.ask = sim.state.day + CARTEL.favor[0];
  contactOf(sim, id);
  sim.say(`A well dressed stranger wants a word about glint salts. Ask for them at the bar in ${sim.lotName(meetLot(sim))}`, 'good');
}

export const priceOf = (sim: Sim, id: CartelId) => { const c = CARTELS[id], x = accountOf(sim, id); return Math.max(c.floor, c.price - Math.min(c.price - c.floor, x.orders)) + x.sour; };
export const limitOf = (sim: Sim, id: CartelId) => { const c = CARTELS[id], x = accountOf(sim, id); return Math.max(c.min, Math.min(c.most, c.cap + c.grows * x.orders) - x.short); };
/** Why they will not take an order now, or an empty string. */
export function shut(sim: Sim, id: CartelId): string {
  const x = accountOf(sim, id);
  if (x.debt) return 'Pay what you owe first.';
  return sim.now() < x.next ? `The next shipment is ${Math.ceil((x.next - sim.now()) / 24) === 1 ? 'a day' : `${Math.ceil((x.next - sim.now()) / 24)} days`} out.` : '';
}
/** Crates left on the pavement somewhere in town, a different spot each time, with a marker on them. */
function drop(sim: Sim, id: CartelId, n: number) {
  const s = sim.state, k = CARTELS[id].item, rng = new Rng(hashSeed(`drop ${id} ${s.seed} ${s.day} ${s.nextId}`));
  const lots = sim.city.lots.filter(l => !l.grown && !l.mark && !l.slant && !l.barn && !sim.city.corners[l.corner].roads), from = lotPoint(sim.city.lots[sim.city.home], 0);
  const near = lots.filter(l => { const p = lotPoint(l, 0); return dist2(p.x, p.z, from.x, from.z) < 300 ** 2; }), lot = rng.pick(near.length ? near : lots), q = lotPoint(lot, -1.6);
  for (let i = 0; n > 0; i++) { const c = Math.min(n, ITEMS[k].crate); s.crates.push({ id: s.nextId++, item: k, furn: null, n: c, x: q.x + i * 0.7, y: 0.2, z: q.z, drop: { x: q.x + i * 0.7, z: q.z } }); n -= c; }
  return lot.id;
}
export function order(sim: Sim, id: CartelId, n: number, credit: boolean): Result {
  const c = CARTELS[id], x = accountOf(sim, id), name = ITEMS[c.item].name.toLowerCase(), why = shut(sim, id);
  if (why) return no(why);
  if (n < c.min || n > limitOf(sim, id)) return no(`Between ${c.min} and ${limitOf(sim, id)} at a time.`);
  const cost = n * priceOf(sim, id);
  if (!credit) { if (sim.state.dirty < cost) return no(`You need ${money(cost)} in cash.`); sim.state.dirty -= cost; sim.bump('paidSupplies', cost); x.orders++; }
  else x.debt = { amount: cost, by: sim.now() + CARTEL.credit, missed: 0 };
  x.next = sim.now() + c.every; sim.bump('cartelOrders');
  const lot = drop(sim, id, n);
  return ok(`${n} ${name} are waiting outside ${sim.directions(lot)}.${credit ? ` ${money(cost)} is due in ${CARTEL.credit / 24} days.` : ''}`);
}
export function payDebt(sim: Sim, id: CartelId): Result {
  const x = accountOf(sim, id), d = x.debt; if (!d) return no('You owe nothing.');
  if (sim.state.dirty < d.amount) return no(`You need ${money(d.amount)} in cash.`);
  sim.state.dirty -= d.amount; sim.bump('paidSupplies', d.amount); x.debt = null; if (!d.missed) x.orders++;
  return ok(`Paid ${money(d.amount)}.${d.missed ? '' : ' They like that.'}`);
}
/** A missed date: a warning, then they take goods, then somebody on the payroll, then they come for the player. */
function collect(sim: Sim, id: CartelId) {
  const x = accountOf(sim, id), d = x.debt!; d.missed++; d.by = sim.now() + CARTEL.grace;
  if (d.missed === 1) { d.amount = Math.round(d.amount * (1 + CARTEL.late)); sim.say(`You missed the date with your glint salt contact. You owe ${money(d.amount)} now, and have one more day`, 'bad'); return; }
  if (d.missed === 2) {
    let owed = d.amount, took = 0;
    const worth = ITEM_KEYS.filter(k => (CARTELS[id].line as string[]).includes(k)).sort((a, b) => ITEMS[b].price - ITEMS[a].price);
    for (const b of sim.state.biz) if (b.faction === 0) for (const k of worth) { const n = Math.min(b.store[k], Math.ceil(owed / ITEMS[k].price)); if (n > 0 && owed > 0) { b.store[k] -= n; took += n; owed -= n * ITEMS[k].price; } }
    d.amount = Math.max(0, Math.round(owed));
    sim.say(took ? `Their people walked out of your places with ${took} items against what you owe` : 'Their people found nothing on your racks worth taking', 'bad');
    if (!d.amount) x.debt = null;
    return;
  }
  const hand = sim.crew()[0];
  if (d.missed === 3 && hand) { sim.say(`${hand.first} was beaten up over your debt and won't work for you any more`, 'bad'); sim.dismiss(hand); return; }
  const lost = Math.min(d.amount, Math.floor(sim.state.dirty));
  sim.state.dirty -= lost; d.amount -= lost; sim.state.health = Math.max(10, sim.state.health - 45);
  sim.say(`Men from the cartel caught up with you and took ${money(lost)}`, 'bad');
  if (!d.amount) x.debt = null;
}

// ---------- favors ----------
export const favorText = (f: Favor, sim: Sim) => f.kind === 'store'
  ? `Keep a package at ${sim.lotName(f.lot)} for two days. ${money(CARTEL.store.fee)} when they pick it up`
  : `Wash money: ${money(CARTEL.wash.give)} from your bank today, ${money(CARTEL.wash.back)} in cash tomorrow`;
export function refuse(sim: Sim, id: CartelId): Result {
  const x = accountOf(sim, id); if (!x.favor || x.favor.taken) return no('Nothing to turn down.');
  x.favor = null; x.sour = Math.min(CARTEL.sour * 3, x.sour + CARTEL.sour); x.short = Math.min(CARTEL.shrink * 3, x.short + CARTEL.shrink);
  return ok(`They don't argue. The next salts cost ${money(priceOf(sim, id))} each, and they will sell fewer.`);
}
export function accept(sim: Sim, id: CartelId): Result {
  const x = accountOf(sim, id), f = x.favor; if (!f || f.taken) return no('Nothing to take on.');
  if (f.kind === 'wash') { if (sim.state.bank < CARTEL.wash.give) return no(`You need ${money(CARTEL.wash.give)} in the bank.`); sim.state.bank -= CARTEL.wash.give; }
  f.taken = true; f.until = sim.now() + (f.kind === 'store' ? CARTEL.store.hours : CARTEL.wash.hours);
  return ok(f.kind === 'store' ? `The package is in the back at ${sim.lotName(f.lot)}. Keep the heat down until they pick it up.` : 'Their cash will be in your hands tomorrow.');
}
const warm = (sim: Sim, id: CartelId) => { const x = accountOf(sim, id); x.sour = Math.max(0, x.sour - CARTEL.sour); x.short = Math.max(0, x.short - CARTEL.shrink); };
function favors(sim: Sim, id: CartelId) {
  const x = accountOf(sim, id), f = x.favor, s = sim.state;
  if (f) {
    if (sim.now() < f.until) return;
    if (!f.taken) { refuse(sim, id); sim.say('Your contact took your silence for a no', 'bad'); return; }
    x.favor = null; warm(sim, id);
    if (f.kind === 'wash') { s.dirty += CARTEL.wash.back; sim.say(`Their courier brought ${money(CARTEL.wash.back)} in cash`, 'good'); }
    else { s.dirty += CARTEL.store.fee; sim.say(`They picked up the package and left you ${money(CARTEL.store.fee)}`, 'good'); }
    return;
  }
  if (!x.orders || s.day < x.ask) return;
  const rng = new Rng(hashSeed(`favor ${id} ${s.seed} ${s.day}`)), places = sim.owned();
  x.ask = s.day + rng.int(...CARTEL.favor);
  const kind = !places.length || (s.bank >= CARTEL.wash.give && rng.chance(0.5)) ? 'wash' : 'store';
  x.favor = { kind, until: sim.now() + CARTEL.stands, taken: false, lot: places.length ? rng.pick(places).lot : -1 };
  sim.say(`Your glint salt contact asks a favor. Answer on your phone, under Empire`, 'info');
}
/** A package sitting in a hot district can be found. */
function searched(sim: Sim, id: CartelId) {
  const x = accountOf(sim, id), f = x.favor; if (!f?.taken || f.kind !== 'store') return;
  const d = sim.district(f.lot), rng = new Rng(hashSeed(`package ${id} ${sim.state.seed} ${sim.state.day}`));
  if (!rng.chance((sim.state.heat[d] / 300) * (sim.has(f.lot, 'safe') ? 0.25 : 1))) return;
  x.favor = null; x.debt = { amount: CARTEL.store.lost + (x.debt?.amount ?? 0), by: sim.now() + CARTEL.credit, missed: 0 };
  sim.crime(d, 30);
  sim.say(`Police found the package at ${sim.lotName(f.lot)}. Your contact says you owe ${money(CARTEL.store.lost)} for it`, 'bad');
}

export const cartel = {
  fresh: (): Cartels => ({ sparkle: blank() }),
  ready(sim) { for (const id of Object.keys(CARTELS) as CartelId[]) approach(sim, id); },
  hour(sim) {
    for (const id of Object.keys(CARTELS) as CartelId[]) {
      const x = accountOf(sim, id);
      approach(sim, id);
      if (!x.met) continue;
      if (x.debt && sim.now() >= x.debt.by) collect(sim, id);
      favors(sim, id);
    }
  },
  day(sim) { for (const id of Object.keys(CARTELS) as CartelId[]) searched(sim, id); },
} satisfies Feature<Cartels>;
