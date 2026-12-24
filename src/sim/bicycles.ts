import { money } from '../core/money';
import { dist2, hashSeed, Rng } from '../core/rng';
import { addressOf } from '../world/address';
import { lotFrame, lotOf, lotPoint, onLot } from '../world/city';
import { mainRoom, placeY, replan } from '../world/interior';
import { BIZ, FURN, ITEMS, ITEM_KEYS } from './data';
import type { Harm } from './damage';
import type { Feature } from './features';
import { me } from './needs';
import type { Biz, Held, Person, Result, Sim } from './sim';
import { cousin } from './story';
import { NEONS, PAINTS, type Color } from './tune';

/**
 * Bicycles: the step between walking and driving. This file has who owns which, what they cost, what can be done to one,
 * who steals them, which shops deal in them, and what the player's own bicycle shop sells. Riding is in src/game/bicycles.ts.
 */
export type Grade = 0 | 1 | 2;
/** The kinds of car these are to the driving code, see src/game/carPhysics.ts. */
export const RIDES = ['oldbike', 'citybike', 'racebike'] as const;
export const GRADES: { name: string; price: number; note: string }[] = [
  { name: 'Used bicycle', price: 120, note: 'Rusty, and twice as fast as walking' }, { name: 'City bicycle', price: 260, note: 'Quicker, lighter and it shines' }, { name: 'Road racer', price: 520, note: 'The fastest thing on the street without an engine' },
];
/** How one is done up. The colors are places in the lists below, and nothing means as it came. */
export interface Fit { frame: number; fork?: number; rims?: number; tires?: number; saddle?: number; basket?: boolean; lock?: boolean; pegs?: boolean; cards?: boolean; guards?: boolean; lights?: number; gears?: number; brakes?: boolean; knobs?: boolean }
export interface Bicycle {
  id: number; grade: Grade; x: number; z: number; yaw: number; damage: number; harm?: Harm; fit: Fit; crate: Held | null;
  /** Somebody else's, until it is resprayed. */ hot?: boolean; /** The place it was wheeled into, and the floor it stands on. */ in?: number; y?: number;
  /** The hour it was left outside. */ since: number;
}
export interface Bicycles {
  list: Bicycle[]; /** The one the player is on, or -1. */ on: number;
  /** The shops that sell bicycles, and what each is called. Chosen once, by lot. */ lots: Record<number, string> | null;
  /** Bicycles gone from the racks in the street, by rack and place in it, and the day somebody parks another. */ gone: Record<string, number>;
  /** Sold over the counter of each place of the player's: today, yesterday, and what yesterday's fetched. */ books: Record<number, { today: number; took: number; last: number; made: number }>;
  /** People asked to buy one today. */ asked: number[]; day: number;
}

export const SADDLES: Color[] = [{ name: 'Brown leather', hex: 0x7a4a2a }, { name: 'White', hex: 0xe8e4da }, { name: 'Red', hex: 0xb82a24 }, { name: 'Blue', hex: 0x2c50a0 }, { name: 'Tan', hex: 0xc49a62 }];
export const WHEELS: Color[] = [{ name: 'Black', hex: 0x202024 }, { name: 'Gold', hex: 0xd2a640 }, { name: 'White', hex: 0xf0eee6 }, { name: 'Red', hex: 0xc82420 }, { name: 'Blue', hex: 0x2c62d8 }, { name: 'Green', hex: 0x3aa84a }, { name: 'Purple', hex: 0x8040c0 }, { name: 'Pink', hex: 0xe85a9c }];
export const TIRES: Color[] = [{ name: 'Cream', hex: 0xe6dcc0 }, { name: 'Gum', hex: 0xb07a48 }, { name: 'Red', hex: 0xa82a26 }, { name: 'Blue', hex: 0x2a4a90 }];
export const SPOKE_LIGHTS = NEONS;
/** What each color costs, and where its choices are. */
export const DRESS = {
  frame: { name: 'Frame', cost: 30, from: PAINTS }, fork: { name: 'Fork', cost: 15, from: PAINTS }, rims: { name: 'Rims', cost: 24, from: WHEELS },
  tires: { name: 'Tires', cost: 20, from: TIRES }, saddle: { name: 'Saddle', cost: 16, from: SADDLES }, lights: { name: 'Spoke lights', cost: 35, from: SPOKE_LIGHTS },
} as const;
export type Dress = keyof typeof DRESS;
export const EXTRAS = {
  basket: { name: 'Basket', cost: 25, note: 'Holds 1 crate' }, lock: { name: 'Chain lock', cost: 30, note: 'Goes on by itself when you get off. Far fewer get stolen' },
  gears: { name: 'Better gears', cost: 60, note: 'Quicker away and 6% faster. Two steps' }, brakes: { name: 'Better brakes', cost: 35, note: 'Stops in two thirds of the distance' }, knobs: { name: 'Knobby tires', cost: 30, note: 'No slower on grass, and a better grip' },
  guards: { name: 'Mudguards', cost: 18, note: 'For the look of it' }, pegs: { name: 'Axle pegs', cost: 14, note: 'For the look of it' }, cards: { name: 'Cards in the spokes', cost: 4, note: 'Sounds like an engine, almost' },
} as const;
export type Extra = keyof typeof EXTRAS;
export const EXTRA_KEYS = Object.keys(EXTRAS) as Extra[], DRESS_KEYS = Object.keys(DRESS) as Dress[];

export const BICYCLE = {
  /** How many the player can keep. */ most: 4, /** How near the shop one has to stand to be worked on or sold. */ near: 18, /** Work done at your own stand costs only the parts. */ own: 0.5, /** Repairs, for a wreck. */ mend: 60,
  /** What one fetches second hand, new parts included, and a stolen one against that. */ resale: 0.5, extras: 0.3, hot: 0.5,
  /** Hours one stands safe outside, and the odds each hour after that. */ safe: 3, theft: 0.045, locked: 0.004, night: 1.6, /** While the player is this close, nobody touches it. */ watch: 30,
  /** Days before somebody parks another in an empty place at a rack. */ refill: 2,
};
/** The player's own shop. A buyer pays `price` in an average district, and `buyers` come in a day to a proper bicycle store with one rack out. */
export const TRADE = { price: 105, buyers: 3.4, /** Any other shop of the player's with a rack in it. */ aside: 0.45, /** Each rack past the first. */ rack: 0.35, open: 9, shut: 19 };

const ok = (text: string): Result => ({ ok: true, text }), no = (text: string): Result => ({ ok: false, text });
const X = (sim: Sim): Bicycles => sim.state.x.bicycles;
export const bicycles = (sim: Sim): Bicycle[] => X(sim).list;
export const bicycleOf = (sim: Sim, id: number | undefined) => X(sim).list.find(b => b.id === id);
/** The one the player is riding. */
export const ridden = (sim: Sim) => bicycleOf(sim, X(sim).on);
export const gradeName = (b: { grade: Grade }) => GRADES[b.grade].name.toLowerCase();
export const locked = (b: Bicycle) => !!b.fit.lock && b.in === undefined;
export const roomFor = (sim: Sim) => bicycles(sim).length < BICYCLE.most;

/** A likely look for a bicycle nobody has touched, the same for the same number. */
export function plainFit(n: number, grade: Grade): Fit {
  const r = new Rng(hashSeed(`bicycle ${n}`)), fit: Fit = { frame: r.int(0, PAINTS.length - 1) };
  if (grade && r.chance(0.35)) fit.rims = r.int(0, WHEELS.length - 1); if (grade === 1 && r.chance(0.3)) fit.guards = true; if (r.chance(0.3)) fit.saddle = r.int(0, SADDLES.length - 1); if (grade < 2 && r.chance(0.18)) fit.tires = r.int(0, 1);
  return fit;
}
export function add(sim: Sim, b: Pick<Bicycle, 'grade' | 'x' | 'z' | 'yaw' | 'fit'> & Partial<Bicycle>): Bicycle {
  const n: Bicycle = { damage: 0, crate: null, since: sim.now(), ...b, id: sim.state.nextId++ }; bicycles(sim).push(n); return n;
}
export function remove(sim: Sim, b: Bicycle) { const x = X(sim); x.list = x.list.filter(q => q !== b); if (x.on === b.id) x.on = -1; }

// ---------- the shop ----------
export const sellsBicycles = (sim: Sim, b: Biz) => sim.kind(b) === 'cycles' && b.status !== 'shut' && b.faction <= 0;
export const priceOf = (sim: Sim, b: Biz, grade: Grade) => Math.round((GRADES[grade].price * (b.faction === 0 ? 0.7 : sim.bend('cost', undefined, b.lot))) / 5) * 5;
export function buyBicycle(sim: Sim, b: Biz, grade: Grade, frame: number, at: { x: number; z: number; yaw: number }): Result {
  const cost = priceOf(sim, b, grade); if (!roomFor(sim)) return no(`You have ${BICYCLE.most} already. Sell one first.`);
  if (sim.state.dirty < cost) return no(`You need ${money(cost)}.`);
  sim.state.dirty -= cost; sim.bump('paidGear', cost); sim.bump('bicycles');
  add(sim, { grade, ...at, fit: { frame }, damage: grade ? 0 : 0.15 }); return ok(`The ${GRADES[grade].name.toLowerCase()} is yours. It is standing outside.`);
}
const fitWorth = (f: Fit) => DRESS_KEYS.reduce((n, k) => n + (f[k] !== undefined ? DRESS[k].cost : 0), 0) + EXTRA_KEYS.reduce((n, k) => n + EXTRAS[k].cost * Number(f[k] ?? 0), 0);
/** What it would bring from somebody who knows bicycles. */
export const worthOf = (b: Bicycle) => Math.max(10, Math.round((GRADES[b.grade].price * BICYCLE.resale + fitWorth(b.fit) * BICYCLE.extras) * (1 - 0.7 * Math.min(1, b.damage)) * (b.hot ? BICYCLE.hot : 1)));
export function sellBicycle(sim: Sim, b: Bicycle, pay = worthOf(b)): Result {
  if (b.crate) return no('Take the crate out of the basket first.');
  remove(sim, b); sim.state.dirty += pay; sim.bump('bicyclesSold'); return ok(`Sold for ${money(pay)}.`);
}

/** Work at a shop is charged in full. At the player's own stand it takes only the parts. */
export const workRate = (own: boolean) => (own ? BICYCLE.own : 1);
const charge = (sim: Sim, cost: number) => { if (sim.state.dirty < cost) return no(`You need ${money(cost)}.`); sim.state.dirty -= cost; sim.bump('paidGear', cost); return null; };
export const dressPrice = (k: Dress, own: boolean) => Math.round(DRESS[k].cost * workRate(own));
export function dressUp(sim: Sim, b: Bicycle, k: Dress, n: number, own = false): Result {
  if (b.fit[k] === n) return no('It has that already.'); const bad = charge(sim, dressPrice(k, own)); if (bad) return bad;
  b.fit[k] = n; if (k !== 'frame') return ok(`${DRESS[k].name}: ${DRESS[k].from[n].name.toLowerCase()}.`);
  const was = b.hot; delete b.hot; return ok(`${PAINTS[n].name}.${was ? ' Nobody will know it now.' : ''}`);
}
/** The price of changing its colors to these, and doing it. Taking something off is free. */
export const redressPrice = (b: Bicycle, want: Fit, own: boolean) => DRESS_KEYS.reduce((n, k) => n + (want[k] !== undefined && want[k] !== b.fit[k] ? dressPrice(k, own) : 0), 0);
export function redress(sim: Sim, b: Bicycle, want: Fit, own = false): Result {
  const cost = redressPrice(b, want, own); if (sim.state.dirty < cost) return no(`You need ${money(cost)}.`); let text = 'Done.';
  for (const k of DRESS_KEYS) if (want[k] === undefined) { if (k !== 'frame') delete b.fit[k]; } else if (want[k] !== b.fit[k]) { const r = dressUp(sim, b, k, want[k]!, own); if (k === 'frame') text = r.text; }
  return ok(text);
}
/** How far an extra has been taken, and how far it goes. */
export const has = (f: Fit, k: Extra) => Number(f[k] ?? 0), most = (k: Extra) => (k === 'gears' ? 2 : 1);
export const extraPrice = (k: Extra, own: boolean) => Math.max(1, Math.round(EXTRAS[k].cost * workRate(own)));
export function fitExtra(sim: Sim, b: Bicycle, k: Extra, own = false): Result {
  if (has(b.fit, k) >= most(k)) return no('It has that already.'); const bad = charge(sim, extraPrice(k, own)); if (bad) return bad;
  if (k === 'gears') b.fit.gears = has(b.fit, k) + 1; else b.fit[k] = true; return ok(`${EXTRAS[k].name} fitted.`);
}
export const mendPrice = (b: Bicycle, own: boolean) => Math.max(5, Math.round(BICYCLE.mend * b.damage * workRate(own)));
export function mend(sim: Sim, b: Bicycle, own = false): Result { if (b.damage < 0.02) return no('Nothing wrong with it.'); const bad = charge(sim, mendPrice(b, own)); if (bad) return bad; b.damage = 0; delete b.harm; return ok('Straight and true again.'); }
/** What the work done to it does on the road, against one as it came. */
export const boost = (f: Fit) => ({ power: 1 + 0.1 * has(f, 'gears'), top: 1 + 0.06 * has(f, 'gears'), stop: f.brakes ? 1.5 : 1, grip: f.knobs ? 1.08 : 1 });

// ---------- the basket ----------
export function stow(sim: Sim, b: Bicycle): Result {
  const h = sim.state.hand; if (!h) return no('Your hands are empty.'); if (!b.fit.basket) return no('It has no basket. Bicycle stores fit them.');
  if (b.crate) return no('The basket is full.'); if (h.furn || h.item === 'ride' || h.item === 'handtruck') return no('That is too big for a basket.');
  b.crate = h; sim.state.hand = null; return ok(sim.heldName(h));
}
export function unstow(sim: Sim, b: Bicycle): Result { if (!b.crate) return no('The basket is empty.'); if (sim.state.hand) return no('Your hands are full.'); sim.state.hand = b.crate; b.crate = null; return ok(sim.heldName(sim.state.hand)); }

// ---------- indoors ----------
/** Where one stands in a place of the player's: against a side wall of the biggest room, clear of the furniture. */
export function standing(sim: Sim, place: number): { x: number; z: number; y: number; yaw: number } | null {
  const l = sim.city.lots[lotOf(place)], r = mainRoom(sim.city, place), f = lotFrame(l), furn = sim.furnIn(place), others = bicycles(sim).filter(b => b.in === place);
  for (const side of [0, 1]) for (let v = r.v0 + 1.3; v < r.v1 - 1.2; v += 0.4) {
    const u = side ? r.u1 - 0.42 : r.u0 + 0.42, [x, z] = f.at(u, v);
    if (furn.some(q => { const s = FURN[q.kind], turn = q.rot % 2, w = turn ? s.d : s.w, d = turn ? s.w : s.d; return Math.abs(q.u - u) < w / 2 + 0.35 && Math.abs(q.v - v) < d / 2 + 1.05; })) continue;
    if (others.some(b => dist2(b.x, b.z, x, z) < (Math.abs((b.x - x) * f.rx + (b.z - z) * f.rz) < 0.5 ? 4.4 : 0.3))) continue;
    return { x, z, y: placeY(sim.city, place), yaw: Math.atan2(-f.nx, -f.nz) };
  }
  return null;
}
export function wheelIn(sim: Sim, b: Bicycle, place: number): Result { const at = standing(sim, place); if (!at) return no('There is no free wall for it in there.'); Object.assign(b, at, { in: place }); return ok(`It stands inside ${sim.lotName(place)}.`); }
export function wheelOut(sim: Sim, b: Bicycle): Result {
  if (b.in === undefined) return no('It is outside.'); const l = sim.city.lots[lotOf(b.in)], q = lotPoint(l, -1.5), f = lotFrame(l);
  delete b.in; delete b.y; Object.assign(b, { x: q.x + f.rx * 1.6, z: q.z + f.rz * 1.6, yaw: Math.atan2(-f.rx, -f.rz), since: sim.now() }); return ok('It is standing outside the door.');
}
export function whereabouts(sim: Sim, b: Bicycle) {
  if (b.in !== undefined) return sim.lotName(b.in);
  let best = 0, d = Infinity; for (const l of sim.city.lots) { const q = lotPoint(l, 0), e = onLot(l, b.x, b.z) ? 0 : dist2(q.x, q.z, b.x, b.z); if (e < d) { d = e; best = l.id; } }
  return addressOf(sim.city, best).text;
}

// ---------- the player's own shop ----------
/** The player's places with a rack to sell from, which need a door on the street. */
export const showrooms = (sim: Sim) => [...new Set(sim.state.furn.filter(f => f.kind === 'bikerack').map(f => f.lot))].filter(l => { const b = sim.bizAt(l); return !!b && b.faction === 0 && b.status === 'owned' && l < 1000 && sim.kind(b) !== 'home'; });
const racksAt = (sim: Sim, lot: number) => sim.furnIn(lot).filter(f => f.kind === 'bikerack').length;
/** Buyers a day, with something on the rack. */
export const buyersOf = (sim: Sim, lot: number) => { const b = sim.bizAt(lot)!; return TRADE.buyers * (sim.kind(b) === 'cycles' ? 1 : TRADE.aside) * (1 + TRADE.rack * Math.min(2, racksAt(sim, lot) - 1)) * sim.footfall(b); };
export const retailOf = (sim: Sim, lot: number) => Math.round(TRADE.price * (0.6 + 0.4 * sim.state.wealth[sim.district(lot)]));
export const booksOf = (sim: Sim, lot: number) => (X(sim).books[lot] ??= { today: 0, took: 0, last: 0, made: 0 });
export const sellingHour = (h: number) => h >= TRADE.open && h < TRADE.shut;
/** One over the counter. It is an honest sale, so the money goes to the bank. */
export function counterSale(sim: Sim, lot: number): number {
  const b = sim.bizAt(lot)!, pay = retailOf(sim, lot), k = booksOf(sim, lot); b.store.bicycles--; sim.state.bank += pay; k.today++; k.took += pay; sim.bump('bicyclesSold'); return pay;
}
/** Takes one off the rack to ride. */
export function rideStock(sim: Sim, lot: number): Result {
  const b = sim.bizAt(lot); if (!b || (b.store.bicycles ?? 0) < 1) return no('There is none on the rack.'); if (!roomFor(sim)) return no(`You have ${BICYCLE.most} already.`);
  b.store.bicycles--; const n = add(sim, { grade: 1, x: 0, z: 0, yaw: 0, fit: plainFit(sim.state.nextId, 1), in: lot }); return wheelOut(sim, n);
}
/** Puts one of the player's on the rack for sale. A stolen one needs a can of paint first. */
export function toStock(sim: Sim, lot: number, b: Bicycle): Result {
  const s = sim.bizAt(lot); if (!s || !sim.has(lot, 'bikerack')) return no('You need a bicycle rack in there.'); if (b.crate) return no('Take the crate out of the basket first.'); if (sim.storeRoom(s) < 1) return no('The rack is full.');
  if (b.hot) { if (!sim.has(lot, 'bikestand')) return no('It is stolen. You need an assembly stand to make another bicycle of it.'); if ((s.store.paint ?? 0) < 1) return no('It is stolen. That takes a can of paint in the storage here.'); s.store.paint--; }
  remove(sim, b); s.store.bicycles = (s.store.bicycles ?? 0) + 1; return ok(b.hot ? 'Resprayed, and on the rack.' : 'On the rack, for sale.');
}
/** Takes one apart at the assembly stand. */
export function strip(sim: Sim, lot: number, b: Bicycle): Result {
  const s = sim.bizAt(lot); if (!s || !sim.has(lot, 'bikestand')) return no('You need an assembly stand in there.'); if (b.crate) return no('Take the crate out of the basket first.'); if (sim.storeRoom(s) < 2) return no('No room in the storage.');
  remove(sim, b); s.store.bikeframes = (s.store.bikeframes ?? 0) + 1; s.store.bikeparts = (s.store.bikeparts ?? 0) + 1; return ok('A bare frame and a box of parts.');
}

// ---------- selling one in the street ----------
/** What somebody in the street offers for it, or 0 when they don't want one. The same all day. */
export function offerFor(sim: Sim, p: Person, b: Bicycle): number {
  const r = new Rng(hashSeed(`bicycle offer ${sim.state.seed} ${sim.state.day} ${p.id} ${b.id}`)); if (r.next() > 0.45 + p.rel * 0.01) return 0;
  return Math.max(10, Math.round((worthOf(b) * r.range(0.85, 1.35)) / 5) * 5);
}
export const askedToday = (sim: Sim, p: Person) => X(sim).day === sim.state.day && X(sim).asked.includes(p.id);
export function noteAsked(sim: Sim, p: Person) { const x = X(sim); if (x.day !== sim.state.day) { x.day = sim.state.day; x.asked = []; } x.asked.push(p.id); }

// ---------- which shops ----------
const FROM = ['video', 'phones', 'barber', 'records', 'laundry', 'print', 'garden', 'corner', 'diner', 'bar', 'streetwear', 'pawn', 'tattoo', 'liquor'];
/**
 * Picks the city's bicycle stores from among shops nobody has anything to do with yet, the first of them the nearest there is
 * to the player's home. If the usual choice finds none, any shop that is still its owner's own will do, so every city has one.
 */
function choose(sim: Sim): Record<number, string> {
  const s = sim.state, count: Record<string, number> = {}; for (const l of sim.city.lots) if (l.biz) count[l.biz] = (count[l.biz] ?? 0) + 1;
  const used = new Set([...s.furn.map(f => f.lot), ...s.orders.map(o => o.lot), ...s.jobs.flatMap(j => [j.target, s.people[j.giver]?.lot ?? -1]), ...s.people.filter(p => p.crew).map(p => p.post)]);
  const free = (b: Biz, strict: boolean) => {
    if (b.lot >= 1000 || b.faction !== -1 || b.status !== 'free' || b.protect || used.has(b.lot) || ITEM_KEYS.some(k => b.store[k] > 0)) return false;
    const l = sim.city.lots[b.lot], p = s.people[b.owner];
    return !!p && !p.crew && !l.brand && !l.mark && !!l.biz && !l.was && FROM.includes(l.biz) && (!strict || (!p.met && !l.slant && count[l.biz] >= 3));
  };
  const h = lotPoint(sim.city.lots[sim.city.home], 0), far = (b: Biz) => { const q = lotPoint(sim.city.lots[b.lot], 0); return dist2(q.x, q.z, h.x, h.z); }, kin = cousin(sim);
  const out: Record<number, string> = {}, want = sim.city.lots.length > 120 ? 2 : 1, rng = new Rng(hashSeed(`cycles ${sim.city.seed}`));
  for (const strict of [true, false]) {
    if (Object.keys(out).length) break;
    const list = s.biz.filter(b => b.lot !== kin?.lot && free(b, strict)).sort((a, b) => far(a) - far(b));
    while (list.length && Object.keys(out).length < want) {
      // The second one goes far from the first, so that both halves of the town have one.
      const b = Object.keys(out).length ? list[Math.floor(list.length * 0.75)] : list[0]; list.splice(list.indexOf(b), 1);
      const from = sim.city.lots[b.lot].biz!; if (strict && count[from] < 3) continue; count[from]--;
      out[b.lot] = rng.pick([`${s.people[b.owner].last} Cycles`, 'Spoke Easy', 'The Loose Chain', 'Second Wind Cycles', 'Flat Broke Bikes', 'Coast to Curb']); if (new Set(Object.values(out)).size < Object.keys(out).length) out[b.lot] = `${s.people[b.owner].last} Cycles`;
      b.demand = { ...BIZ.cycles.buys }; b.stock = Object.fromEntries(BIZ.cycles.sells.map(k => [k, sim.stockMax(k)]));
    }
  }
  return out;
}

function thieves(sim: Sim) {
  const s = sim.state, dark = s.hour >= 21 || s.hour < 6;
  for (const b of [...bicycles(sim)]) {
    if (b.in !== undefined || b.id === X(sim).on || sim.now() - b.since < BICYCLE.safe) continue;
    // A guard at the door watches what stands in front of it.
    if (s.people.some(p => p.crew === 'guard' && p.post >= 0 && dist2(...at(sim, p.post), b.x, b.z) < 144)) continue;
    if (!sim.rng.chance((locked(b) ? BICYCLE.locked : BICYCLE.theft) * (dark ? BICYCLE.night : 1))) continue;
    const place = whereabouts(sim, b); remove(sim, b);
    sim.say(`Somebody stole your ${gradeName(b)} from ${place}${b.crate ? `, with ${sim.heldName(b.crate).toLowerCase()} in the basket` : ''}.${b.fit.lock ? ' They cut the lock.' : ' A lock would have helped.'}`, 'bad');
  }
}
const at = (sim: Sim, lot: number): [number, number] => { const q = lotPoint(sim.city.lots[lotOf(lot)], 0); return [q.x, q.z]; };

export const bicyclesPart: Feature<Bicycles> = {
  fresh: (): Bicycles => ({ list: [], on: -1, lots: null, gone: {}, books: {}, asked: [], day: 0 }),
  ready(sim) {
    const x = X(sim); x.lots ??= choose(sim); x.on = -1;
    // The city is built again from its seed every time, so the stores are put back over the shops they took.
    for (const [k, name] of Object.entries(x.lots)) { const l = sim.city.lots[Number(k)]; if (!l?.biz || l.biz === 'cycles') continue; l.was = l.biz; l.biz = 'cycles'; l.name = name; replan(sim.city, lotOf(l.id));
      // Loading fills the shelves of the shop that used to be here before this is known.
      const b = sim.bizAt(l.id); if (b) for (const i of Object.keys(b.stock) as (keyof typeof b.stock)[]) if (!BIZ.cycles.sells.includes(i)) delete b.stock[i];
    }
  },
  hour(sim) {
    thieves(sim); const s = sim.state;
    if (sellingHour(s.hour)) for (const lot of showrooms(sim)) {
      const b = sim.bizAt(lot)!; if ((b.store.bicycles ?? 0) < 1 || sim.offline(b)) continue;
      const r = new Rng(hashSeed(`counter ${s.seed} ${lot} ${Math.floor(sim.now())}`)); if (r.chance(Math.min(0.95, buyersOf(sim, lot) / (TRADE.shut - TRADE.open)))) counterSale(sim, lot);
    }
  },
  day(sim) {
    const x = X(sim); for (const [k, day] of Object.entries(x.gone)) if (day <= sim.state.day) delete x.gone[k];
    for (const [lot, k] of Object.entries(x.books)) { k.last = k.today; k.made = k.took; if (k.today) sim.say(`${sim.lotName(Number(lot))} sold ${k.today} ${k.today === 1 ? 'bicycle' : 'bicycles'} yesterday. ${money(k.took)} went to the bank.`, 'good'); k.today = k.took = 0; }
  },
  busted(sim) {
    // They look in the basket too.
    const b = ridden(sim), h = b?.crate, level = me(sim).arrest; if (!b || !h || level === 'easy') return '';
    if (level === 'hard' || (h.item && (h.item === 'cash' || ITEMS[h.item].illegal))) { b.crate = null; return `They kept what was in the basket: ${sim.heldName(h).toLowerCase()}.`; } return '';
  },
};
