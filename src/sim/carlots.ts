/**
 * Buying cars: what stands on each lot and in front of the body shops, what it costs, haggling, part exchange and the sale.
 * The lots themselves are placed by world/carlots.ts, the street is game/carlots.ts, and values are in carworth.ts.
 */
import { money } from '../core/money';
import { hashSeed } from '../core/rng';
import { TIERS, carLotsOf, type CarLot, type Tier } from '../world/carlots';
import { ITEMS, type Item } from './data';
import { putAway, withRoom } from './carstore';
import { WORTH, cleanValue, toFix, valueOf, worn, type Rough } from './carworth';
import type { Harm } from './damage';
import { SHOWROOM, me, style, tradeValue } from './needs';
import { law } from './laws';
import { FLEET, ROUTES, haul, noSpace, type Van } from './routes';
import type { Result, Sim } from './sim';

const ok = (text: string): Result => ({ ok: true, text }), no = (text: string): Result => ({ ok: false, text });
export const LOTS = {
  /** Days the stock of a lot lasts, and of a body shop's forecourt. */ every: 3, shop: 7,
  /** Style a dealership expects. */ style: 12,
  /** Most that can be talked off, what trust and style add to it, and how much tighter a dealership is. */ most: 0.15, base: 0.03, perStyle: 0.0005, perTrust: 0.02, firm: 0.8, trust: 6,
  asks: [0.05, 0.1, 0.15],
  /** Days the dealership freezes the player out after wrecking a test-drive car. */ dealerFreeze: 7,
  /** Cost to buy a lot salesman lunch / goodwill tip by tier. */ tipCost: [25, 45, 90] as const,
};
export interface LotJob { tier: Tier; item: Item; n: number; pay: number; day: number }
export interface CarLotsState { /** Cars that have left, by key. */ gone: string[]; /** How well each kind of lot knows the player, 0 to 6. */ trust: number[]; /** What has been talked off a car, and the day a salesman stopped listening. */ off: Record<string, number>; sore: Record<string, number>; /** Last day chatted or tipped per tier. */ chatDay?: number[]; tipDay?: number[]; /** Day until which buying/test-driving is frozen per tier (e.g. after wrecking a dealership car). */ frozen?: number[]; /** Active errand per tier, and last day a job was finished per tier. */ jobs?: (LotJob | null)[]; jobDay?: number[] }
export const carlots = {
  fresh: (): CarLotsState => ({ gone: [], trust: [0, 0, 0], off: {}, sore: {}, chatDay: [-1, -1, -1], tipDay: [-1, -1, -1], frozen: [0, 0, 0], jobs: [null, null, null], jobDay: [-1, -1, -1] }),
  /** Old stock is forgotten. */
  day(sim: Sim) {
    const x = of(sim), live = (k: string) => Number(k.split(':')[1]) >= periodOf(sim, k[0] === 's') - 1;
    x.gone = x.gone.filter(live); for (const t of [x.off, x.sore]) for (const k of Object.keys(t)) if (!live(k)) delete t[k];
  },
};
export const of = (sim: Sim): CarLotsState => sim.state.x.carlots;
export const lotFrozenDays = (sim: Sim, tier: Tier) => Math.max(0, (of(sim).frozen?.[tier] ?? 0) - sim.state.day);
export const lotTrustWord = (n: number) => (n >= 5 ? 'Regular' : n >= 3 ? 'Friendly' : n >= 1 ? 'Familiar' : 'Stranger');

/** Build trust with a car lot salesman by chatting (once a day). */
export function chatLot(sim: Sim, tier: Tier): Result {
  const x = of(sim);
  if (lotFrozenDays(sim, tier) > 0) return no(`They won't give you the time of day for ${lotFrozenDays(sim, tier)} more days.`);
  const days = (x.chatDay ??= [-1, -1, -1]);
  if (days[tier] === sim.state.day) return no('You already talked today.');
  days[tier] = sim.state.day;
  x.trust[tier] = Math.min(LOTS.trust, x.trust[tier] + 1);
  return ok(`You shoot the breeze about cars. Trust is now ${x.trust[tier].toFixed(1).replace(/\.0$/, '')} of ${LOTS.trust}.`);
}
/** Build trust faster by buying the salesman lunch / slipping a goodwill tip (once a day). */
export function tipLot(sim: Sim, tier: Tier): Result {
  const x = of(sim), cost = LOTS.tipCost[tier];
  if (lotFrozenDays(sim, tier) > 0) return no(`They won't take anything from you for ${lotFrozenDays(sim, tier)} more days.`);
  const days = (x.tipDay ??= [-1, -1, -1]);
  if (days[tier] === sim.state.day) return no('Already looked after them today.');
  if (sim.state.dirty < cost) return no(`Needs ${money(cost)} cash.`);
  sim.state.dirty -= cost; days[tier] = sim.state.day;
  x.trust[tier] = Math.min(LOTS.trust, x.trust[tier] + 1.5);
  return ok(`They pocket the ${money(cost)} with a grin. Trust is now ${x.trust[tier].toFixed(1).replace(/\.0$/, '')} of ${LOTS.trust}.`);
}
/** Daily supply errand a car lot salesman can offer to build trust. */
const LOT_NEEDS: { item: Item; n: number; pay: number }[][] = [
  [{ item: 'paint', n: 2, pay: 150 }, { item: 'propane', n: 2, pay: 140 }, { item: 'carparts', n: 2, pay: 190 }],
  [{ item: 'paint', n: 3, pay: 220 }, { item: 'carparts', n: 3, pay: 260 }, { item: 'parts', n: 2, pay: 210 }],
  [{ item: 'paint', n: 3, pay: 300 }, { item: 'carparts', n: 4, pay: 360 }, { item: 'parts', n: 3, pay: 310 }],
];
export function offerLotJob(sim: Sim, tier: Tier): LotJob | null {
  const x = of(sim);
  if (lotFrozenDays(sim, tier) > 0 || (x.jobDay?.[tier] ?? -1) === sim.state.day) return null;
  const active = x.jobs?.[tier]; if (active) return active;
  const pool = LOT_NEEDS[tier], pick = pool[hashSeed(`${sim.state.seed}/lotjob/${tier}/${sim.state.day}`) % pool.length];
  return { tier, item: pick.item, n: pick.n, pay: pick.pay, day: sim.state.day };
}
export function takeLotJob(sim: Sim, tier: Tier): Result {
  const x = of(sim), jobs = (x.jobs ??= [null, null, null]);
  if (jobs[tier]) return no('You already took that job.');
  const j = offerLotJob(sim, tier); if (!j) return no('Nothing needed right now.');
  jobs[tier] = j;
  return ok(`Bring ${j.n} ${ITEMS[j.item].name.toLowerCase()} back here for ${money(j.pay)} and trust.`);
}
export function finishLotJob(sim: Sim, tier: Tier): Result {
  const x = of(sim), jobs = (x.jobs ??= [null, null, null]), j = jobs[tier];
  if (!j) return no('No active job here.');
  if ((sim.state.bag[j.item] ?? 0) < j.n) return no(`You need ${j.n} ${ITEMS[j.item].name.toLowerCase()} in your pockets (you have ${sim.state.bag[j.item] ?? 0}).`);
  sim.state.bag[j.item] = (sim.state.bag[j.item] ?? 0) - j.n;
  if (tier === 2) sim.state.bank += j.pay; else sim.state.dirty += j.pay;
  sim.bump('earned', j.pay); sim.bump('jobs');
  jobs[tier] = null; (x.jobDay ??= [-1, -1, -1])[tier] = sim.state.day;
  x.trust[tier] = Math.min(LOTS.trust, x.trust[tier] + 1.5);
  return ok(`"Appreciate the hustle." Paid ${money(j.pay)}${tier === 2 ? ' to your bank' : ''} · Trust is now ${x.trust[tier].toFixed(1).replace(/\.0$/, '')} of ${LOTS.trust}.`);
}

/** Bill the player for damaging a test-drive car, drop trust, and freeze dealership access if it was a dealership car. */
export function billTestDamage(sim: Sim, tier: Tier, o: Offer, delta: number): string {
  const x = of(sim), d = Math.max(0.05, delta);
  if (tier === 0) {
    x.trust[0] = Math.max(0, x.trust[0] - 1); x.sore[o.key] = sim.state.day;
    return '"Watch the fenders! We\'re done haggling today."';
  }
  const bill = tier === 2 ? Math.max(250, Math.round((o.price * d * 0.85) / 10) * 10) : Math.max(80, Math.round((o.price * d * 0.6) / 10) * 10);
  const fromBank = Math.min(sim.state.bank, bill), fromCash = Math.min(sim.state.dirty, bill - fromBank);
  sim.state.bank -= fromBank; sim.state.dirty -= fromCash;
  const paid = fromBank + fromCash;
  x.sore[o.key] = sim.state.day;
  if (tier === 2) {
    x.trust[2] = 0;
    (x.frozen ??= [0, 0, 0])[2] = sim.state.day + LOTS.dealerFreeze;
    return `"You wrecked a showroom car! That's ${money(paid)} for repairs, and don't set foot back here for ${LOTS.dealerFreeze} days."`;
  }
  x.trust[1] = Math.max(0, x.trust[1] - 2);
  return `"Look at that dent! You owe ${money(paid)} for the body work—and we're done for today."`;
}

/** Where a car is for sale: one of the lots, or a body shop by its lot number. */
export type Place = { lot: number } | { shop: number };
export const tierAt = (sim: Sim, p: Place): Tier | -1 => ('lot' in p ? carLotsOf(sim.city)[p.lot].tier : -1);
/** Whether every kind of lot found room. If not, the body shops go on selling what they always did. */
export const lotsSell = (sim: Sim) => new Set(carLotsOf(sim.city).map(l => l.tier)).size === 3;
export const placeName = (sim: Sim, p: Place) => ('lot' in p ? carLotsOf(sim.city)[p.lot].name : sim.lotName(p.shop));

export interface Offer {
  key: string; place: Place; slot: number; kind: string; color: number; damage: number; harm?: Harm; rough?: Rough;
  /** What it says on the windscreen. */ price: number; /** What the same car costs bought for the crew, if it is one they can use. */ crew?: number;
}
const periodOf = (sim: Sim, shop: boolean) => Math.floor(sim.state.day / (shop ? LOTS.shop : LOTS.every));

// ---------- what stands there ----------
/** Each place on a lot asks for one of these. The first few are always filled, so every kind of thing can be had. */
const STOCK: string[][][] = [
  [['hatch'], ['sedan', 'wagon', 'minivan'], ['pickup', 'van'], ['hatch', 'sedan', 'wagon'], ['hatch', 'sedan', 'wagon', 'vintage', 'cruiser', 'hearse'], ['sedan', 'hatch', 'minivan']],
  [['hatch', 'sedan'], ['roadster', 'steambike'], ['pickup', 'van', 'truck', 'boxtruck', 'tow'], ['wagon', 'coupe', 'compact'], ['cruiser', 'vintage', 'lowrider'], ['offroad', 'sportbike', 'trail'], ['sedan', 'hatch', 'wagon', 'minivan'], ['roadster', 'cruiser', 'steambike', 'hearse']],
  [['gt', 'coupe'], ['compact', 'sportbike'], ['limo'], ['vintage'], ['luxsuv', 'offroad'], ['coupe', 'cruiser', 'gt'], ['steambike', 'sportbike'], ['offroad', 'vintage', 'luxsuv'], ['coupe', 'limo', 'gt'], ['cruiser', 'compact']],
];
const SHOP = ['hatch', 'sedan', 'wagon', 'pickup', 'cruiser'];
const listed = (kind: string) => SHOWROOM.find(c => c.kind === kind)?.cost ?? cleanValue(kind);
const between = (n: number, [lo, hi]: number[]) => Math.min(hi, Math.max(lo, n));

/** How many cars a place shows just now. A body shop has none some weeks. */
export function places(sim: Sim, p: Place): number {
  // A shop of the player's own has their customers' cars at its door, not somebody else's.
  if ('shop' in p) return sim.bizAt(p.shop)?.faction === 0 ? 0 : hashSeed(`${sim.state.seed}/shopcars/${p.shop}/${periodOf(sim, true)}`) % 3;
  const t = tierAt(sim, p) as Tier, h = hashSeed(`${sim.state.seed}/lot/${p.lot}/${periodOf(sim, false)}`);
  return t === 0 ? 4 + (h % 2) : t === 1 ? 6 + (h % 3) : 8 + (h % 3);
}
/** The car in one place, whether or not it has since been sold. */
export function offerAt(sim: Sim, p: Place, slot: number): Offer {
  const shop = 'shop' in p, spell = periodOf(sim, shop), key = `${shop ? `s${p.shop}` : `l${p.lot}`}:${spell}:${slot}`, h = (n: string) => hashSeed(`${sim.state.seed}/${key}/${n}`), tier = tierAt(sim, p);
  const kinds = shop ? SHOP : STOCK[tier][slot % STOCK[tier].length], kind = kinds[h('kind') % kinds.length], u = (h('wear') % 1000) / 1000;
  // Beaters on the junk lot, anything at a body shop, tidy on the used lot and new at the dealership.
  const damage = Math.round((shop ? 0.08 + u * 0.47 : tier === 0 ? 0.42 + u * 0.23 : tier === 1 ? (FLEET[kind] ? u * 0.07 : 0.04 + u * 0.2) : 0) * 100) / 100;
  const range = shop ? WORTH.shop : tier === 0 ? WORTH.junk : WORTH.used;
  let base = tier === 2 ? listed(kind) : between(valueOf(kind, damage), range);
  // Never so cheap that the crew could turn it straight round at a profit.
  if (!shop && FLEET[kind]) base = Math.max(base, Math.round((FLEET[kind].cost * 0.5) / 10) * 10);
  const price = Math.round((base * law(sim).vehicles) / 10) * 10;
  const van = !shop && tier !== 2 && FLEET[kind] ? Math.round((FLEET[kind].cost * (tier === 0 ? ROUTES.used : 1) * law(sim).vehicles) / 10) * 10 : undefined;
  return { key, place: p, slot, kind, color: h('paint') % 97, damage, ...worn(damage, h('look')), price, crew: van === undefined ? undefined : Math.min(van, price) };
}
/** Everything still for sale there. */
export const stock = (sim: Sim, p: Place): Offer[] => Array.from({ length: places(sim, p) }, (_, i) => offerAt(sim, p, i)).filter(o => !of(sim).gone.includes(o.key));
export const leave = (sim: Sim, o: Offer) => { if (!of(sim).gone.includes(o.key)) of(sim).gone.push(o.key); };
export const forSale = (sim: Sim, o: Offer) => !of(sim).gone.includes(o.key) && offerAt(sim, o.place, o.slot).key === o.key;

// ---------- the terms ----------
export function open(sim: Sim, p: Place): boolean {
  if ('shop' in p) { const b = sim.bizAt(p.shop); return !!b && !sim.isClosed(b); }
  const [from, to] = TIERS[tierAt(sim, p) as Tier].hours; return sim.state.hour >= from && sim.state.hour < to;
}
/** The most this seller will come down, as a share. */
export function room(sim: Sim, o: Offer): number {
  const t = tierAt(sim, o.place), trust = t < 0 ? 0 : of(sim).trust[t];
  return Math.min(LOTS.most, LOTS.base + style(sim) * LOTS.perStyle + trust * LOTS.perTrust) * (t === 2 ? LOTS.firm : 1);
}
export const asking = (sim: Sim, o: Offer) => Math.round((o.price * (1 - (of(sim).off[o.key] ?? 0))) / 10) * 10;
export const sore = (sim: Sim, o: Offer) => of(sim).sore[o.key] === sim.state.day;
export function haggle(sim: Sim, o: Offer, share: number): Result {
  const x = of(sim); if (sore(sim, o)) return no('"I said what I said. Come back tomorrow."');
  if (share <= (x.off[o.key] ?? 0)) return no('"You already have better than that."');
  if (share > room(sim, o) + 1e-9) { x.sore[o.key] = sim.state.day; return no('"Are you trying to insult me? That is the price, today and all day."'); }
  x.off[o.key] = share; return ok(`"All right. ${money(asking(sim, o))}, and don't tell anybody."`);
}
/** What is left to pay. */
export const due = (sim: Sim, o: Offer, trade: boolean) => Math.max(0, asking(sim, o) - (trade ? tradeValue(sim) : 0));
const funds = (sim: Sim, t: Tier | -1) => (t === 2 ? sim.state.bank : t === 1 ? Math.max(sim.state.dirty, sim.state.bank) : sim.state.dirty);
function short(sim: Sim, t: Tier | -1, need: number): string {
  if (funds(sim, t) >= need) return '';
  const have = t === 2 ? `${money(sim.state.bank)} in the bank` : t === 1 ? `${money(sim.state.dirty)} in cash and ${money(sim.state.bank)} in the bank` : `${money(sim.state.dirty)} in cash`;
  return `You have ${have}, this needs ${money(need)}.`;
}
/** Why it can't be bought, as a sentence, or an empty string. `trade` hands the player's own car in. */
export function noBuy(sim: Sim, o: Offer, trade: boolean): string {
  const t = tierAt(sim, o.place);
  if (!forSale(sim, o)) return 'That one has gone.';
  if (!open(sim, o.place)) return t < 0 ? 'The shop is shut.' : `Closed. It opens at ${TIERS[t as Tier].hours[0]}:00.`;
  if (t >= 0 && lotFrozenDays(sim, t as Tier) > 0) return `Barred from buying here for ${lotFrozenDays(sim, t as Tier)} more days after damaging a test car.`;
  if (t === 2 && style(sim) < LOTS.style && of(sim).trust[2] < 4) return `They look you up and down. Come back with style ${LOTS.style} (yours is ${style(sim)}) or build trust with the salesman.`;
  const old = me(sim).ride;
  if (old && !trade && !withRoom(sim).length) return 'You have nowhere to keep the car you have now. Hand it in as part exchange.';
  return short(sim, t, due(sim, o, trade));
}
function take(sim: Sim, t: Tier | -1, n: number) {
  if (t === 2 || (t === 1 && sim.state.dirty < n)) sim.state.bank -= n; else sim.state.dirty -= n;
}
function bought(sim: Sim, o: Offer) {
  const t = tierAt(sim, o.place), x = of(sim); leave(sim, o);
  if (t >= 0) x.trust[t] = Math.min(LOTS.trust, x.trust[t] + 1);
  else { const b = sim.bizAt((o.place as { shop: number }).shop)!; b.till += Math.min(o.price, 1000) * 0.2; }
}
/** Sells it to the player, to drive. `at` is where it stands. */
export function buy(sim: Sim, o: Offer, trade: boolean, at: { x: number; z: number; yaw: number }): Result {
  const why = noBuy(sim, o, trade); if (why) return no(why);
  const f = me(sim), t = tierAt(sim, o.place), price = asking(sim, o);
  if (f.ride && !trade) { const r = putAway(sim, withRoom(sim)[0].place, f.ride); if (!r.ok) return r; f.ride = null; }
  const pay = due(sim, o, trade); take(sim, t, pay); bought(sim, o);
  f.ride = { kind: o.kind, color: o.color, damage: o.damage, harm: o.harm && structuredClone(o.harm), rough: toFix(o.rough, o.damage), paid: price, bad: o.damage, ...(t < 1 && { reg: { none: true } }), x: at.x, z: at.z, yaw: at.yaw };
  sim.bump('carsBought');
  return ok(`The papers are in your name. ${pay ? `${money(pay)} paid.` : 'Nothing more to pay.'}`);
}
/** Sells it to the crew instead. It is theirs from where it stands. */
export function buyForCrew(sim: Sim, o: Offer, at: { x: number; z: number; yaw: number }): Result {
  const t = tierAt(sim, o.place); if (o.crew === undefined) return no('The crew need something plain.');
  if (!forSale(sim, o)) return no('That one has gone.');
  if (!open(sim, o.place)) return no(`Closed. It opens at ${TIERS[t as Tier].hours[0]}:00.`);
  const full = noSpace(sim, o.kind); if (full) return no(full);
  const price = Math.round((o.crew * (1 - (of(sim).off[o.key] ?? 0))) / 10) * 10, why = short(sim, t, price); if (why) return no(why);
  take(sim, t, price); bought(sim, o);
  const H = haul(sim), van: Van = { id: H.next++, driver: -1, cargo: {}, cash: 0, run: null, kind: o.kind, color: o.color, wear: o.damage, harm: o.harm && structuredClone(o.harm), stolen: false, hot: false, x: at.x, z: at.z, yaw: at.yaw };
  H.vans.push(van); sim.bump('carsBought');
  return ok('Yours. Give it to one of your crew.');
}
/** Somebody took it off the lot without paying. */
export function stolenFrom(sim: Sim, o: Offer) {
  const t = tierAt(sim, o.place); leave(sim, o);
  if (t >= 0) of(sim).trust[t] = Math.max(0, of(sim).trust[t] - 3);
}
export const lotOfPlace = (sim: Sim, p: Place): CarLot | undefined => ('lot' in p ? carLotsOf(sim.city)[p.lot] : undefined);
