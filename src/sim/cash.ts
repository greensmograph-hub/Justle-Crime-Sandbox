import { onLot, lotFrame, lotOf } from '../world/city';
import { floorFree, levelAt, mainRoom, placeLevel, placeY, roomsOf } from '../world/interior';
import { CASH, FURN, ITEMS, ITEM_KEYS, TRUST_TO_WASH, isGear, isJewelry, type Item } from './data';
import type { Feature } from './features';
import { isStraight } from './straight';
import { money } from '../core/money';
import { tierCapacity } from './tiers';
import type { Biz, Crate, Person, Result, Sim } from './sim';

/**
 * Physical money. What is in your pockets (`state.dirty`) stays loose spending money. Business takings and anything too
 * big for pockets are bills in a duffel bag: a crate with the item `cash`, where `n` is the number of dollars. A duffel
 * can lie on a floor, ride in a car or on a hand truck, or be emptied into a safe. Storage racks take no cash.
 */
export interface Safe { cash: number; goods: Partial<Record<Item, number>> }
export interface Cash {
  /** Only in saves from before duffel bags, when cash could be stacked on racks. See emptyRackCash. */ rack?: Record<number, number>;
  /** What is locked in the safes of a place, by lot. */ safe: Record<number, Safe>;
  /** Money on its way through somebody else's books, paid into the bank the next morning. */ washing: { who: number; n: number }[];
  /** What each person has washed for you today. */ washed: Record<number, { day: number; n: number }>;
}
export const cash = {
  fresh: (): Cash => ({ safe: {}, washing: [], washed: {} }),
  day: sim => payWashed(sim),
} satisfies Feature<Cash>;

const ok = (text: string): Result => ({ ok: true, text }), no = (text: string): Result => ({ ok: false, text });
const C = (sim: Sim) => sim.state.x.cash;

// ---------- where it is ----------
/** Duffels of cash lying in the rooms of a place. */
export function floorCrates(sim: Sim, lot: number): Crate[] {
  const l = sim.city.lots[lotOf(lot)], n = placeLevel(sim.city, lot), f = lotFrame(l), [ox, oz] = f.at(0, 0), rooms = roomsOf(sim.city, lot);
  return sim.state.crates.filter(c => {
    if (c.item !== 'cash' || !onLot(l, c.x, c.z) || levelAt(c.y) !== n) return false;
    const u = (c.x - ox) * f.rx + (c.z - oz) * f.rz, v = (c.x - ox) * f.nx + (c.z - oz) * f.nz;
    return rooms.some(r => u > r.u0 - 0.2 && u < r.u1 + 0.2 && v > r.v0 - 0.2 && v < r.v1 + 0.2);
  });
}
export const onFloor = (sim: Sim, lot: number) => floorCrates(sim, lot).reduce((n, c) => n + c.n, 0);
export const safesIn = (sim: Sim, lot: number) => sim.state.furn.filter(f => f.lot === lot && f.kind === 'safe').length;
/** Total safe capacity in standard-safe units (ThriftCraft 0.75, IronLine 1.0, Sovereign Pro 1.5). */
export const safeUnits = (sim: Sim, lot: number) => sim.state.furn.reduce((n, f) => n + (f.lot === lot && f.kind === 'safe' ? tierCapacity('safe', f.tier) : 0), 0);
export const safeOf = (sim: Sim, lot: number): Safe => C(sim).safe[lot] ?? { cash: 0, goods: {} };
export const safeCash = (sim: Sim, lot: number) => safeOf(sim, lot).cash;
export const safeGoods = (sim: Sim, lot: number) => Object.values(safeOf(sim, lot).goods).reduce((a, b) => a + b, 0);
export const safeRoom = (sim: Sim, lot: number) => Math.max(0, Math.round(safeUnits(sim, lot) * CASH.safe) - safeCash(sim, lot));
export const safeGoodsRoom = (sim: Sim, lot: number) => Math.max(0, Math.round(safeUnits(sim, lot) * CASH.safeGoods) - safeGoods(sim, lot));
/** All the cash kept at a place. */
export const keptAt = (sim: Sim, lot: number) => onFloor(sim, lot) + safeCash(sim, lot);
/** All the cash that is not in your pockets or the bank: duffels anywhere, and safes. */
export function cashAway(sim: Sim) {
  const s = sim.state, held = [s.hand, ...s.trunk].reduce((n, h) => n + (h?.item === 'cash' ? h.n : 0), 0);
  return held + s.crates.reduce((n, c) => n + (c.item === 'cash' ? c.n : 0), 0) + Object.values(C(sim).safe).reduce((a, b) => a + b.cash, 0);
}
export const pocketRoom = (sim: Sim) => Math.max(0, Math.floor(CASH.pocket - sim.state.dirty));

// ---------- putting it somewhere ----------
/** A clear bit of floor in a place, so a duffel is not left inside a table. */
function spot(sim: Sim, lot: number) {
  const room = mainRoom(sim.city, lot), f = lotFrame(sim.city.lots[lotOf(lot)]);
  let u = (room.u0 + room.u1) / 2, v = (room.v0 + room.v1) / 2;
  for (let i = 0; i < 30; i++) {
    const a = sim.rng.range(room.u0 + 0.5, room.u1 - 0.5), b = sim.rng.range(room.v0 + 0.8, room.v1 - 0.5);
    if (!floorFree(sim.city, lot, { u0: a - 0.3, u1: a + 0.3, v0: b - 0.3, v1: b + 0.3 })) continue;
    if (sim.state.furn.some(p => p.lot === lot && Math.abs(p.u - a) < FURN[p.kind].w / 2 + 0.35 && Math.abs(p.v - b) < FURN[p.kind].d / 2 + 0.35)) continue;
    u = a; v = b; break;
  }
  const [x, z] = f.at(u, v); return { x, y: placeY(sim.city, lot) + 0.02, z };
}
/** Cash left out in the open in a place: duffels that have room are topped up, then more are set down. */
export function toFloor(sim: Sim, lot: number, n: number) {
  n = Math.floor(n);
  for (const c of floorCrates(sim, lot)) { const a = Math.max(0, Math.min(n, CASH.bag - c.n)); c.n += a; n -= a; }
  while (n > 0) {
    // A full bag never leaves less than a bag's least for the next one.
    const a = n <= CASH.bag ? n : Math.min(CASH.bag, n - CASH.bagMin);
    sim.state.crates.push({ id: sim.state.nextId++, item: 'cash', furn: null, n: a, ...spot(sim, lot) }); n -= a;
  }
}
/** Saves from before duffel bags can hold cash stacked on racks. It is bagged and set down in the same place. */
export function emptyRackCash(sim: Sim) {
  const s = C(sim); if (!s.rack) return;
  for (const [lot, n] of Object.entries(s.rack)) toFloor(sim, Number(lot), n);
  delete s.rack;
}
/** Puts takings away: a safe first, and what it won't take goes in duffels on the floor. Returns where most of it went. */
export function stow(sim: Sim, lot: number, n: number): 'in the safe' | 'bagged on the floor' {
  n = Math.floor(n); const locked = Math.min(n, safeRoom(sim, lot));
  if (locked > 0) { safeAt(sim, lot).cash += locked; n -= locked; }
  if (n < 1) return 'in the safe';
  toFloor(sim, lot, n); return 'bagged on the floor';
}
function safeAt(sim: Sim, lot: number) { return (C(sim).safe[lot] ??= { cash: 0, goods: {} }); }
/** Takes up to `n` from what is lying about a place: the floor first, then the safe if asked. Returns what was taken. */
export function takeKept(sim: Sim, lot: number, n: number, safe = true): number {
  let left = Math.floor(n);
  for (const c of floorCrates(sim, lot)) { const a = Math.min(left, c.n); c.n -= a; left -= a; }
  sim.state.crates = sim.state.crates.filter(c => c.item !== 'cash' || c.n > 0);
  if (safe) { const q = Math.min(left, safeCash(sim, lot)); if (q > 0) { safeAt(sim, lot).cash -= q; left -= q; } }
  return Math.floor(n) - left;
}
/** Everything not locked away is gone: raiders and police do not crack safes. Federal agents do. */
export function loseCash(sim: Sim, lot: number, safes = false) { return takeKept(sim, lot, 1e12, safes); }

// ---------- what the player does with it ----------
/** Loose cash packed into a duffel in your hands, so it can be hidden, moved or locked away. */
export function bundle(sim: Sim, n: number): Result {
  const s = sim.state; if (s.hand && s.hand.item !== 'cash') return no('Your hands are full.');
  const held = s.hand?.n ?? 0;
  n = Math.floor(Math.min(n, s.dirty, CASH.bag - held));
  if (n < 1) return no(s.dirty < 1 ? 'No cash in your pockets.' : 'That duffel is full.');
  if (held + n < CASH.bagMin) return no(`It takes at least ${money(CASH.bagMin)} to pack a duffel.`);
  s.dirty -= n; s.hand = { item: 'cash', furn: null, n: held + n };
  return ok(`${money(s.hand.n)} packed in a duffel.`);
}
/** From the duffel in your hands into your pockets, as far as they stretch. A bag is not left with less than its least. */
export function pocketCash(sim: Sim): Result {
  const s = sim.state, h = s.hand; if (h?.item !== 'cash') return no('You are not holding cash.');
  let n = Math.min(h.n, pocketRoom(sim)); if (n < 1) return no(`Your pockets take ${money(CASH.pocket)}. The rest stays in the duffel.`);
  if (n < h.n && h.n - n < CASH.bagMin) n = h.n - CASH.bagMin;
  if (n < 1) return no(`Make room for all ${money(h.n)} first. A duffel is not left with less than ${money(CASH.bagMin)}.`);
  s.dirty += n; h.n -= n; if (!h.n) s.hand = null;
  return ok(`Pocketed ${money(n)}${s.hand ? `. ${money(s.hand.n)} still in the duffel` : ''}.`);
}
/** The safe takes the cash you are carrying. */
export function stashHeld(sim: Sim, lot: number): Result {
  const h = sim.state.hand; if (h?.item !== 'cash') return no('You are not holding cash.');
  const n = Math.min(h.n, safeRoom(sim, lot)); if (n < 1) return no('The safe is full.');
  safeAt(sim, lot).cash += n;
  h.n -= n; if (!h.n) sim.state.hand = null;
  return ok(`${money(n)} locked in the safe.`);
}
export function lockPocket(sim: Sim, lot: number, want: number): Result {
  const n = Math.floor(Math.min(want, sim.state.dirty, safeRoom(sim, lot))); if (n < 1) return no(sim.state.dirty < 1 ? 'No cash in your pockets.' : 'The safe is full.');
  sim.state.dirty -= n; safeAt(sim, lot).cash += n; return ok(`${money(n)} locked in the safe.`);
}
/** Packs cash from the safe into a duffel. Too little for one goes into your pockets. */
export function takeCash(sim: Sim, lot: number): Result {
  const s = sim.state; if (s.hand && s.hand.item !== 'cash') return no('Your hands are full.');
  const held = s.hand?.n ?? 0, n = Math.min(safeCash(sim, lot), CASH.bag - held); if (n < 1) return no('Nothing to take.');
  if (held + n < CASH.bagMin) {
    const p = Math.min(n, pocketRoom(sim)); if (p < 1) return no('Your pockets are full.');
    safeAt(sim, lot).cash -= p; s.dirty += p; return ok(`${money(p)} into your pockets, too little for a duffel.`);
  }
  safeAt(sim, lot).cash -= n; s.hand = { item: 'cash', furn: null, n: held + n };
  return ok(`Took ${money(n)}.`);
}
/** Goods into the safe: what is in your arms, or the trade goods in your pockets. */
export function lockGoods(sim: Sim, lot: number): Result {
  const s = sim.state, h = s.hand; let n = 0;
  if (h?.item === 'cash') return stashHeld(sim, lot);
  const put = (k: Item, want: number) => { const a = Math.max(0, Math.min(want, safeGoodsRoom(sim, lot))); if (a) { const g = safeAt(sim, lot).goods; g[k] = (g[k] ?? 0) + a; n += a; } return a; };
  if (h?.item && h.item !== 'parcel') { h.n -= put(h.item, h.n); if (!h.n) s.hand = null; }
  else if (!h) for (const k of ITEM_KEYS) if ((ITEMS[k].illegal || isJewelry(k) || isGear(k)) && ITEMS[k].price > 0) s.bag[k] -= put(k, s.bag[k]);
  return n ? ok(`Locked away ${n}.`) : no(safeGoodsRoom(sim, lot) ? 'Nothing to lock away.' : 'The safe is full.');
}
export function unlockGoods(sim: Sim, lot: number, k: Item, at: { x: number; y: number; z: number }): Result {
  const g = safeAt(sim, lot).goods, n = Math.min(g[k] ?? 0, ITEMS[k].crate); if (n < 1) return no('None left.');
  if (sim.state.hand) return no('Your hands are full.');
  g[k]! -= n; if (!g[k]) delete g[k]; sim.give({ item: k, furn: null, n }, at);
  return ok(`Took ${n} ${ITEMS[k].name.toLowerCase()}.`);
}

// ---------- washing ----------
/** Cash you can put through a shop's books right now: what you carried in, what is kept there, and your pockets. */
export function washable(sim: Sim, b: Biz) {
  const h = sim.state.hand; return sim.state.dirty + (h?.item === 'cash' ? h.n : 0) + keptAt(sim, b.lot);
}
/** Takes this much for washing: from your arms first, then the place itself, then your pockets. */
export function payFrom(sim: Sim, lot: number | null, n: number): number {
  const s = sim.state; let left = Math.floor(n);
  if (s.hand?.item === 'cash') { const a = Math.min(left, s.hand.n); s.hand.n -= a; left -= a; if (!s.hand.n) s.hand = null; }
  if (lot !== null) left -= takeKept(sim, lot, left);
  const p = Math.min(left, Math.floor(s.dirty)); s.dirty -= p; left -= p;
  return Math.floor(n) - left;
}
/** Whether somebody trusts you enough to run your money through their books. */
export const willWash = (sim: Sim, p: Person) => !p.crew && p.rel >= TRUST_TO_WASH && !(p.job === 'owner' && sim.bizAt(p.lot) && isStraight(sim, sim.bizAt(p.lot)!)) && (p.job !== 'owner' || (sim.bizAt(p.lot)?.faction ?? 0) === -1 || sim.bizAt(p.lot)?.status === 'front');
export function washLeft(sim: Sim, p: Person) { const w = C(sim).washed[p.id]; return Math.max(0, CASH.washer - (w?.day === sim.state.day ? w.n : 0)); }
/** Somebody who trusts you washes cash for a much bigger cut than your own books would take. */
export function washThrough(sim: Sim, p: Person, want: number): Result {
  if (!willWash(sim, p)) return no(`${p.first} won't touch your money.`);
  const have = sim.state.dirty + (sim.state.hand?.item === 'cash' ? sim.state.hand.n : 0), n = Math.floor(Math.min(want, have, washLeft(sim, p)));
  if (n < 1) return no(have < 1 ? 'Bring the cash with you.' : `${p.first} can't take any more today.`);
  payFrom(sim, null, n); const s = C(sim), w = s.washed[p.id];
  s.washed[p.id] = { day: sim.state.day, n: (w?.day === sim.state.day ? w.n : 0) + n };
  s.washing.push({ who: p.id, n }); sim.bump('washed', n);
  return ok(`"Leave it with me." ${money(n * (1 - CASH.fee))} of it will be in your account by morning.`);
}
function payWashed(sim: Sim) {
  const s = C(sim); if (!s.washing.length) return;
  const clean = Math.round(s.washing.reduce((n, w) => n + w.n, 0) * (1 - CASH.fee)); s.washing = []; sim.state.bank += clean;
  sim.say(`${money(clean)} came back clean from your friends`, 'good');
}
