/**
 * Selling cars and running a car lot of one's own: flipping a bought car to a lot or a private buyer, buying the junk lot
 * and building it up, stocking it, staff, what happens to the cars at night, washing money and false papers.
 * The street is in game/carlots.ts and the screens in ui/dealing.ts. Every number is in DEAL.
 */
import { money } from '../core/money';
import { Rng } from '../core/rng';
import { carLotsOf } from '../world/carlots';
import { offerAt, stock, leave, asking } from './carlots';
import { WORTH, cleanValue, finishJob, locked, progress, repairCost, toFix, type Job, type Rough } from './carworth';
import { payFrom } from './cash';
import { carName } from './carstore';
import type { Harm } from './damage';
import { REG, papersOf, type Reg } from './registration';
import type { Feature } from './features';
import { me } from './needs';
import { resale } from './racing';
import type { CarKind } from '../game/carPhysics';
import type { Result, Sim } from './sim';
import type { Tune } from './tune';

const ok = (text: string): Result => ({ ok: true, text }), no = (text: string): Result => ({ ok: false, text });
const ten = (n: number) => Math.round(n / 10) * 10;

export const DEAL = {
  /** Share of a car's worth that a lot and a private buyer go up to. */ lot: 0.87, private: 0.9,
  /** A car nothing has been done to gives back this share of what was paid, so buying and selling straight back always loses. */ asIs: 0.8,
  /** A car fixed up and sold off your own lot gives back at most this share plus what was repaired. */ back: 0.92,
  /** A flip to a lot or a private buyer, with every job done: up to this share of the price over it, and never more than `flip`. Cars bought less than `beater` damaged make less. */ gain: 0.75, flip: 450, beater: 0.42, lotsADay: 1, privateADay: 1,
  /** The most that flips to lots and private buyers clear in a day, after what each car cost. One limit for beaters and stolen cars on new IDs alike. */ day: 400,
  /** What all the jobs on a beater are taken to cost, by hand: filler, paint and four car parts. */ work: 256,
  /** The three steps of a business: what it is, its price from the bank, the name it takes, the cars it holds. */
  levels: [{ name: 'Junk lot', cost: 6000, needs: 3, room: 3, factor: 1, most: 500, sales: 1, wash: 200, mend: 0.5 }, { name: 'Used car lot', cost: 12000, needs: 12, room: 4, factor: 1.2, most: 800, sales: 1, wash: 500, mend: 1 }, { name: 'Dealership', cost: 30000, needs: 30, room: 6, factor: 1.35, most: 1200, sales: 2, wash: 1000, mend: 2 }],
  /** Asking prices, and the odds of a sale in each opening hour. */ prices: [{ name: 'Cheap', factor: 0.9, odds: 0.14 }, { name: 'Fair', factor: 1, odds: 0.08 }, { name: 'Dear', factor: 1.15, odds: 0.035 }], hours: [9, 19] as const,
  wage: { salesman: 40, mechanic: 60, guard: 50 },
  /** What the mechanic's parts cost against a shop's charge. How much they put right in a day is each level's `mend`. */ parts: 0.6,
  /** Odds that something happens to a car in a night, and what each protection leaves of them. */ night: 0.2, gear: { fence: { cost: 500, leaves: 0.8 }, dog: { cost: 600, leaves: 0.6 }, lights: { cost: 800, leaves: 0.75 }, cameras: { cost: 1200, leaves: 0.7 } }, guarded: 0.35,
  /** False papers: their price, cars a day, what one fetches against a clean one and at most, the odds the police come for it at the sale, and the fine. */ papers: 220, papersADay: 1, hot: 0.3, hotMost: 700, police: 0.2, fine: 500, heat: 12,
};
export type Staff = keyof typeof DEAL.wage;
export type Gear = keyof typeof DEAL.gear;
export interface Unit { id: number; kind: CarKind; color: number; damage: number; harm?: Harm; rough?: Rough; /** What it cost, and the damage it had then. Neither on a car that was won. */ paid?: number; bad?: number; /** It has false papers. */ hot?: boolean; /** Index into DEAL.prices. */ price: number; /** The work done to it: paint, rims and parts. */ tune?: Tune; /** The salesman leaves it until it is fixed. */ hold?: boolean; reg?: Reg }
export interface Dealing {
  /** 0 while the player owns no lot, then 1 to 3. */ level: number; /** What buyers make of the player's dealing: a point for every sale that paid. */ name: number;
  cars: Unit[]; next: number; staff: Partial<Record<Staff, boolean>>; gear: Partial<Record<Gear, boolean>>;
  /** The salesman has put in opening hours that are not paid for yet. */ worked?: boolean;
  /** Counted per day, and the day they count for. */ day: number; sold: number; toLots: number; toPeople: number; washed: number; papered: number; /** What today's flips have cleared, against DEAL.day. */ cleared?: number;
}
export const of = (sim: Sim): Dealing => sim.state.x.dealing;
function today(sim: Sim): Dealing {
  const x = of(sim); if (x.day !== sim.state.day) Object.assign(x, { day: sim.state.day, sold: 0, toLots: 0, toPeople: 0, washed: 0, papered: 0, cleared: 0 });
  return x;
}
/** The lot the player can own: the junk lot, by its number, or -1 in a city without one. */
export const site = (sim: Sim) => carLotsOf(sim.city).findIndex(l => l.tier === 0);
export const owns = (sim: Sim, lot: number) => of(sim).level > 0 && lot === site(sim);
export const level = (sim: Sim) => DEAL.levels[of(sim).level - 1];
export const lotName = (sim: Sim) => carLotsOf(sim.city)[site(sim)]?.name ?? 'your lot';

// ---------- what a car fetches ----------
type Sold = { kind: string; damage: number; paid?: number; bad?: number; rough?: Rough; tune?: unknown; reg?: Reg };
/** New papers: never more than a little over what they cost, repairs or not, so stealing for resale stays the poorer trade. */
const onPapers = (c: Sold, factor: number) => ten(Math.max(0, Math.min(cleanValue(c.kind) * Math.max(0.1, 1 - WORTH.wear * c.damage) * factor, c.paid! + REG.margin)));
/** Between selling as it is and `full` with every job done, less what it has taken on since it was bought. */
function worthNow(c: Sold, factor: number, full: number): number {
  const asIs = c.paid! * DEAL.asIs, p = progress(c), top = Math.max(asIs, Math.min(full, cleanValue(c.kind) * factor));
  return ten(Math.max(0, asIs + p.done * (top - asIs) - p.extra * cleanValue(c.kind) * WORTH.wear));
}
/**
 * What a car bought used fetches off the player's own lot: fixed up, no more than `most` over what was paid and a shop's
 * charge for the repair. A car that was won fetches what it always has.
 */
export function fetches(c: Sold, factor: number, most: number): number {
  if (c.paid === undefined) return resale({ kind: c.kind as CarKind, damage: c.damage });
  if (c.reg?.fake) return onPapers(c, factor);
  const bad = c.rough?.was ?? c.bad ?? c.damage;
  return worthNow(c, factor, Math.min(c.paid * DEAL.back + bad * cleanValue(c.kind) * WORTH.wear, c.paid + most + repairCost(c.kind, bad)));
}
const earned = (sim: Sim, got: number, paid: number | undefined) => { sim.bump('earned', got); sim.bump('carsSold'); if (paid !== undefined && got > paid) of(sim).name++; };

// ---------- flipping ----------
export type Buyer = 'lot' | 'private';
export function offerFor(c: Sold, to: Buyer): number {
  if (c.paid === undefined) return resale({ kind: c.kind as CarKind, damage: c.damage });
  if (c.reg?.fake) return onPapers(c, DEAL[to]);
  const bad = c.rough?.was ?? c.bad ?? c.damage;
  return worthNow(c, DEAL[to], c.paid + Math.min(c.paid * DEAL.gain * Math.min(1, bad / DEAL.beater), DEAL.flip));
}
/** Why that sort of buyer takes no more cars today, or an empty string. */
export function noSale(sim: Sim, to: Buyer): string {
  const x = today(sim);
  if (to === 'lot') return x.toLots >= DEAL.lotsADay ? 'The lots have had enough of your cars for today.' : '';
  return x.toPeople >= DEAL.privateADay ? 'Nobody else is answering today. Try tomorrow.' : '';
}
// ---------- the day's limit on flips ----------
/** What flips may still clear today. */
export const carRoom = (sim: Sim) => Math.max(0, DEAL.day - (today(sim).cleared ?? 0));
/** What a buyer pays today for a car that would fetch `got` and has cost `cost` altogether: never enough to clear more than is left. */
export const inLimit = (sim: Sim, got: number, cost: number) => Math.min(got, Math.floor((cost + carRoom(sim)) / 10) * 10);
/** Takes a flip out of the day's limit and says what is paid. Every flip that clears money goes through here. */
export function countCar(sim: Sim, got: number, cost: number): number {
  const pays = inLimit(sim, got, cost), x = today(sim); x.cleared = (x.cleared ?? 0) + Math.max(0, pays - cost); return pays;
}
/** What a car bought used has cost: its price, and the jobs done on it. On new papers it is what they cost, which is all that was paid. */
export const costOf = (c: Sold) => c.paid! + (c.reg?.fake ? 0 : Math.round(DEAL.work * progress(c).done));

/** Sells the player's own car, or one put away when `stored` is its number. Lots pay the way they charge: cash, or into the bank. */
export function sellCar(sim: Sim, to: Buyer, bank: boolean, stored?: number): Result {
  const why = noSale(sim, to); if (why) return no(why);
  const c = stored === undefined ? me(sim).ride : sim.state.x.carstore.cars.find(q => q.id === stored); if (!c) return no('There is no car to sell.');
  // A car that was won is neither a beater nor stolen, and fetches what it always has.
  const got = c.paid === undefined ? offerFor(c, to) : countCar(sim, offerFor(c, to), costOf(c)), x = today(sim);
  if (stored === undefined) me(sim).ride = null; else sim.state.x.carstore.cars = sim.state.x.carstore.cars.filter(q => q.id !== stored);
  if (bank) sim.state.bank += got; else sim.state.dirty += got;
  if (to === 'lot') x.toLots++; else x.toPeople++;
  earned(sim, got, c.paid);
  return ok(`Sold the ${carName(c)} for ${money(got)}${bank ? ', into the bank' : ' in cash'}.`);
}

// ---------- owning one ----------
/** Why the next step can't be had, or an empty string. */
export function noStep(sim: Sim): string {
  const x = of(sim), next = DEAL.levels[x.level];
  if (site(sim) < 0) return 'There is no lot to be had in this city.';
  if (!next) return 'It is as grand as it gets.';
  if (x.name < next.needs) return `Nobody will deal with you yet. Sell ${next.needs - x.name} more cars at a profit.`;
  return sim.state.bank < next.cost ? `You have ${money(sim.state.bank)} in the bank, this needs ${money(next.cost)}.` : '';
}
export function step(sim: Sim): Result {
  const why = noStep(sim); if (why) return no(why);
  const x = of(sim), next = DEAL.levels[x.level]; sim.state.bank -= next.cost; x.level++;
  return ok(x.level === 1 ? `${lotName(sim)} is yours.` : `${lotName(sim)} is now a ${next.name.toLowerCase()}.`);
}
export const room = (sim: Sim) => (of(sim).level ? level(sim).room - of(sim).cars.length : 0);
const noRoom = (sim: Sim) => (of(sim).level === 0 ? 'You have no lot.' : room(sim) < 1 ? 'There is no bay left on your lot.' : '');
function park(sim: Sim, c: Omit<Unit, 'id' | 'price'>) { const x = of(sim); x.cars.push({ ...c, id: x.next++, price: 1 }); }

/** Cars people have brought round to sell, at the price they want. */
export const dropOffs = (sim: Sim) => (of(sim).level ? stock(sim, { lot: site(sim) }) : []);
export function buyIn(sim: Sim, key: string): Result {
  const o = dropOffs(sim).find(q => q.key === key); if (!o) return no('They have taken it elsewhere.');
  const full = noRoom(sim); if (full) return no(full);
  const price = asking(sim, offerAt(sim, o.place, o.slot)); if (sim.state.dirty < price) return no(`You have ${money(sim.state.dirty)} in cash, this needs ${money(price)}.`);
  sim.state.dirty -= price; leave(sim, o);
  park(sim, { kind: o.kind as CarKind, color: o.color, damage: o.damage, harm: o.harm && structuredClone(o.harm), rough: toFix(o.rough, o.damage), paid: price, bad: o.damage, reg: { none: true }, hold: !!of(sim).staff.mechanic && o.damage >= MENDED });
  return ok(`${money(price)} paid. It is on your lot.`);
}
/** Puts the player's own car, or one put away, up for sale on the lot. */
export function putUp(sim: Sim, stored?: number): Result {
  const full = noRoom(sim); if (full) return no(full);
  const c = stored === undefined ? me(sim).ride : sim.state.x.carstore.cars.find(q => q.id === stored); if (!c) return no('There is no car to put up.');
  park(sim, { kind: c.kind as CarKind, color: c.color, damage: c.damage, harm: c.harm, rough: c.rough, paid: c.paid, bad: c.bad, reg: papersOf(c.reg), tune: c.tune && structuredClone(c.tune) });
  if (stored === undefined) me(sim).ride = null; else sim.state.x.carstore.cars = sim.state.x.carstore.cars.filter(q => q.id !== stored);
  return ok(`The ${carName(c)} is out on your lot with a price on it.`);
}
/** Takes one off the lot to drive. The car the player had goes on the lot in its place. */
export function takeOut(sim: Sim, id: number): Result {
  const x = of(sim), u = x.cars.find(q => q.id === id), f = me(sim); if (!u) return no('It is not there any more.');
  if (u.hot) return no('Not with those papers. It only leaves in a buyer\u2019s hands.');
  const old = f.ride;
  x.cars = x.cars.filter(q => q !== u);
  if (old) park(sim, { kind: old.kind as CarKind, color: old.color, damage: old.damage, harm: old.harm, rough: old.rough, paid: old.paid, bad: old.bad, reg: papersOf(old.reg), tune: old.tune && structuredClone(old.tune) });
  f.ride = { kind: u.kind, color: u.color, damage: u.damage, harm: u.harm, rough: u.rough, paid: u.paid, bad: u.bad, reg: papersOf(u.reg), tune: u.tune, x: old?.x ?? 0, z: old?.z ?? 0, yaw: old?.yaw ?? 0 };
  return ok(`You have the keys to the ${carName(u)}.`);
}
export const priced = (sim: Sim, u: Unit) => (u.hot ? ten(Math.min(DEAL.hotMost, cleanValue(u.kind) * DEAL.hot * (1 - u.damage))) : fetches(u, level(sim).factor * DEAL.prices[u.price].factor, level(sim).most));
export function setPrice(sim: Sim, id: number, price: number): Result {
  const u = of(sim).cars.find(q => q.id === id); if (!u || !DEAL.prices[price]) return no('It is not there any more.');
  u.price = price; return ok(`${money(priced(sim, u))} on the windshield.`);
}

/** Under this much damage a car counts as fixed. */
const MENDED = 0.02;
/** Keeps a car off the salesman's list until it is fixed, or lets it go as it is. */
export function holdBack(sim: Sim, id: number, on: boolean): Result {
  const u = of(sim).cars.find(q => q.id === id); if (!u) return no('It is not there any more.');
  if (on && u.damage < MENDED) return no('There is nothing to fix.');
  u.hold = on; return ok(on ? 'Not for sale until it is fixed.' : 'For sale as it stands.');
}

/** A stolen car the player drove in gets papers of a kind, and a bay. */
export function paper(sim: Sim, car: { kind: string; color: number; damage: number; tune?: Tune }): Result {
  const x = today(sim), full = noRoom(sim); if (full) return no(full);
  if (x.papered >= DEAL.papersADay) return no('Your man with the stamps only does one a day.');
  if (sim.state.dirty < DEAL.papers) return no(`Papers cost ${money(DEAL.papers)}.`);
  sim.state.dirty -= DEAL.papers; x.papered++;
  park(sim, { kind: car.kind as CarKind, color: car.color, damage: car.damage, tune: car.tune && structuredClone(car.tune), hot: true });
  return ok(`${money(DEAL.papers)} for papers that will pass a quick look.`);
}

// ---------- staff and protection ----------
export function hire(sim: Sim, who: Staff, on: boolean): Result {
  const x = of(sim); if (!x.level) return no('You have no lot.');
  x.staff[who] = on; return ok(on ? `Hired, at ${money(DEAL.wage[who])} a day.` : 'Let go.');
}
export function fit(sim: Sim, what: Gear): Result {
  const x = of(sim), g = DEAL.gear[what]; if (!x.level || x.gear[what]) return no('You have that already.');
  if (sim.state.dirty < g.cost) return no(`It costs ${money(g.cost)} in cash.`);
  sim.state.dirty -= g.cost; x.gear[what] = true; return ok('In place by tonight.');
}
export const nightOdds = (sim: Sim) => Object.entries(of(sim).gear).reduce((p, [k, on]) => (on ? p * DEAL.gear[k as Gear].leaves : p), of(sim).staff.guard ? DEAL.night * DEAL.guarded : DEAL.night);

// ---------- washing ----------
export const washRoom = (sim: Sim) => (of(sim).level ? Math.max(0, level(sim).wash - today(sim).washed) : 0);
export function wash(sim: Sim, want: number): Result {
  const h = sim.state.hand, have = sim.state.dirty + (h?.item === 'cash' ? h.n : 0), n = Math.floor(Math.min(want, have, washRoom(sim)));
  if (n < 1) return no(washRoom(sim) < 1 ? 'The books here are full for today.' : 'Bring the cash with you.');
  payFrom(sim, null, n); of(sim).washed += n; sim.state.x.cash.washing.push({ who: -1, n }); sim.bump('washed', n);
  return ok(`${money(n)} goes through as car sales. It is in the bank by morning.`);
}

// ---------- time ----------
const roll = (sim: Sim, what: string) => new Rng((sim.state.seed ^ Math.imul(sim.state.day * 24 + Math.floor(sim.state.hour) + 1, 0x2c9277b5) ^ what.length * 7919) >>> 0);
/** One opening hour: the salesman may sell a car or two. */
function hour(sim: Sim) {
  const x = today(sim), h = Math.floor(sim.state.hour); if (!x.level || !x.staff.salesman || h < DEAL.hours[0] || h >= DEAL.hours[1]) return;
  x.worked = true;
  const rng = roll(sim, 'sale');
  for (const u of [...x.cars]) {
    if (x.sold >= level(sim).sales || u.hold || !rng.chance(DEAL.prices[u.price].odds)) continue;
    x.cars = x.cars.filter(q => q !== u); x.sold++;
    if (u.hot && rng.chance(DEAL.police)) {
      sim.crime(sim.city.blocks[carLotsOf(sim.city)[site(sim)].block].district, DEAL.heat); x.name = Math.max(0, x.name - 3); sim.state.bank = Math.max(0, sim.state.bank - DEAL.fine);
      sim.say(`The police ran the papers on the ${carName(u)} at ${lotName(sim)}. They took it, and ${money(DEAL.fine)} in fines`, 'bad'); continue;
    }
    const got = priced(sim, u); sim.state.bank += got; earned(sim, got, u.hot ? undefined : u.paid);
    sim.say(`${lotName(sim)} sold the ${carName(u)} for ${money(got)}`, 'good');
  }
}
/** The mechanic's morning: the cars being held back first, then the worst, as far as their day and the cash for parts go. */
function mend(sim: Sim) {
  let left = level(sim).mend;
  for (const u of of(sim).cars.filter(q => q.damage > 0).sort((a, b) => Number(!!b.hold) - Number(!!a.hold) || b.damage - a.damage)) {
    const part = Math.min(left, u.damage); if (part < 0.005) return;
    const cost = ten(repairCost(u.kind, part) * DEAL.parts); if (sim.state.dirty < cost) return;
    sim.state.dirty -= cost; left -= part; u.damage = Math.round((u.damage - part) * 100) / 100; delete u.harm;
    // The dents go first, then the paint, the glass and wheels, and the engine.
    for (const job of ['paint', 'glass', 'engine'] as Job[]) if (u.damage < locked(u) - 0.005) { const d = u.damage; finishJob(u, job); u.damage = d; }
    if (u.damage < MENDED) { u.damage = 0; u.hold = false; delete u.rough; }
    sim.say(`Your mechanic worked on the ${carName(u)}: ${money(cost)} in parts`);
  }
}
/** Each morning: wages, a day's work from the mechanic, and whatever the night did. */
function day(sim: Sim) {
  const x = today(sim); if (!x.level) return;
  for (const who of Object.keys(DEAL.wage) as Staff[]) {
    // A salesman let go after a day's selling is still owed for it.
    if (!x.staff[who] && !(who === 'salesman' && x.worked)) continue;
    const due = DEAL.wage[who];
    if (sim.state.dirty >= due) sim.state.dirty -= due; else if (sim.state.bank >= due) sim.state.bank -= due; else { x.staff[who] = false; sim.say(`Your ${who} at ${lotName(sim)} was not paid and has gone`, 'bad'); }
  }
  x.worked = false;
  if (x.staff.mechanic) mend(sim);
  const rng = roll(sim, 'night'); if (!x.cars.length || !rng.chance(nightOdds(sim))) return;
  const u = x.cars[rng.int(0, x.cars.length - 1)], r = rng.next(), at = lotName(sim);
  if (r < 0.3) { x.cars = x.cars.filter(q => q !== u); sim.say(`Somebody drove the ${carName(u)} off ${at} in the night`, 'bad'); return; }
  u.damage = Math.min(0.9, Math.round((u.damage + (r < 0.65 ? 0.3 : 0.15)) * 100) / 100);
  sim.say(r < 0.65 ? `The ${carName(u)} on ${at} was stripped in the night` : `Vandals had a go at the ${carName(u)} on ${at}`, 'bad');
}
export const dealing = {
  fresh: (): Dealing => ({ level: 0, name: 0, cars: [], next: 1, staff: {}, gear: {}, day: 0, sold: 0, toLots: 0, toPeople: 0, washed: 0, papered: 0 }),
  hour, day,
} satisfies Feature<Dealing>;
