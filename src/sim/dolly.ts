/**
 * Hand trucks: a few crates moved on foot, before there is a car with a trunk. A crate on one is an ordinary crate in
 * `state.crates` with `on` set, so whatever counts, seizes or draws crates still finds it. The street side is src/game/dolly.ts.
 */
import { dist2 } from '../core/rng';
import { addressOf } from '../world/address';
import { CURB, lotPoint, onLot } from '../world/city';
import { FURN, ITEMS, type Item } from './data';
import type { Feature } from './features';
import { tempt } from './porch';
import type { Crate, Held, Result, Sim } from './sim';

export const DOLLY = {
  price: 60, /** Spaces for crates. Boxed furniture takes two. */ holds: 4, /** How many the player can own. */ most: 3,
  /** Pushing speed against walking free: with nothing on it, and what each filled space takes off. */ pace: 0.92, drag: 0.07, /** On stairs and curbs, a step at a time. */ steps: 0.5,
  /** How far off a parked one still takes what you buy. */ reach: 4,
  /** Shops that sell them. */ at: ['garden', 'garage', 'pawn'],
};
/** Layout of one, in metres: the first crate's floor, the height of a crate on it, and their size against a crate on the ground. */
export const STACK = { base: 0.05, tall: 0.355, size: 0.8, /** A duffel lies lower than a crate. */ bag: 0.215 };
export interface Dolly {
  id: number; x: number; y: number; z: number; yaw: number;
  /** Who has the handles: the player, or, once crew learn to use one, the id of that person. */ by?: 'you' | number;
  /** Left standing outside, see porch.ts. */ left?: { since: number; warned?: boolean };
}
export interface Dollies { list: Dolly[] }

const ok = (text: string): Result => ({ ok: true, text }), no = (text: string): Result => ({ ok: false, text });
const all = (sim: Sim) => sim.state.x.dolly.list;
/** The one the player is pushing. */
export const pushed = (sim: Sim): Dolly | undefined => all(sim).find(t => t.by === 'you');
/** The crates on it, from the bottom up. */
export const loadOf = (sim: Sim, t: Dolly): Crate[] => sim.state.crates.filter(c => c.on === t.id);
export const spaces = (c: { furn: unknown }) => (c.furn ? 2 : 1);
/** Whether it travels in a duffel bag: cash, and bank bundles. */
export const bagged = (c: { item?: Item | null }) => c.item === 'cash' || c.item === 'loot';
/** How far up the next thing on a stack goes. */
export const rise = (c: { furn: unknown; item?: Item | null }) => (bagged(c) ? STACK.bag : STACK.tall * spaces(c));
export const filled = (sim: Sim, t: Dolly) => loadOf(sim, t).reduce((n, c) => n + spaces(c), 0);
export const fitsOn = (sim: Sim, t: Dolly, c: { furn: unknown; item?: Item | null }) => c.item !== 'handtruck' && filled(sim, t) + spaces(c) <= DOLLY.holds;
export const paceOf = (sim: Sim, t: Dolly) => DOLLY.pace - DOLLY.drag * filled(sim, t);
const bare = (c: Held): Held => ({ item: c.item, furn: c.furn, n: c.n, ...(c.av && { av: true }), ...(c.subs && { subs: c.subs }), ...(c.better && { better: true }), ...(c.tier && { tier: c.tier }), ...(c.covered && { covered: true }) });

/** Keeps the crates where their hand truck is. */
export function carryAlong(sim: Sim, t: Dolly) { let y = t.y + STACK.base; for (const c of loadOf(sim, t)) { c.x = t.x; c.z = t.z; c.y = y; y += rise(c); } }
/** Sets something on top. False if there is no room. */
export function board(sim: Sim, t: Dolly, c: Held): boolean {
  if (!fitsOn(sim, t, c)) return false;
  sim.state.crates.push({ id: sim.state.nextId++, ...bare(c), x: t.x, y: t.y, z: t.z, on: t.id }); carryAlong(sim, t); return true;
}
/** Lifts the top crate off. */
export function unboard(sim: Sim, t: Dolly): Held | null {
  const c = loadOf(sim, t).at(-1); if (!c) return null;
  sim.state.crates.splice(sim.state.crates.indexOf(c), 1); return bare(c);
}
/** The one that takes what the player is handed: the one they push, or for shopping one parked close by. */
export function handy(sim: Sim, c: Held, at: { x: number; y: number; z: number }, shopping = false): Dolly | undefined {
  const t = pushed(sim); if (t) return fitsOn(sim, t, c) ? t : undefined;
  return shopping ? all(sim).find(q => !q.by && Math.abs(q.y - at.y) < 1.5 && dist2(q.x, q.z, at.x, at.z) < DOLLY.reach ** 2 && fitsOn(sim, q, c)) : undefined;
}
/** Why nothing more can be picked up, if so. */
export function handsFull(sim: Sim, c: { furn: unknown; item?: Item | null } = { furn: null }): string {
  const t = pushed(sim); return sim.state.hand ? 'Your hands are full.' : t && !fitsOn(sim, t, c) ? c.item === 'handtruck' ? 'You are pushing one already.' : 'No room on the hand truck.' : '';
}
/** Whatever has just come into the player's hands goes on the hand truck they push. One that was folded up is stood on its wheels. */
export function settleHand(sim: Sim, at: { x: number; y: number; z: number; yaw?: number } = sim.state.at ?? { ...lotPoint(sim.city.lots[sim.city.home], 1.6), y: CURB }) {
  const s = sim.state, t = pushed(sim); if (!s.hand) return;
  if (s.hand.item === 'handtruck') { if (t) return; s.hand = null; add(sim, at, at.yaw ?? 0).by = 'you'; return; }
  if (t && board(sim, t, s.hand)) s.hand = null;
}
/** Does something with the top crate as if it were in the player's arms, then puts back what is left of it. */
export function withTop<T>(sim: Sim, act: () => T): T {
  const s = sim.state, t = pushed(sim); if (!t || s.hand) return act();
  s.hand = unboard(sim, t); const r = act(), left = s.hand as Held | null;
  if (left) { s.hand = null; board(sim, t, left); }
  return r;
}
/** What the player has in the open: in their arms, or on the hand truck they push. */
export function inTheOpen(sim: Sim): Held[] { const t = pushed(sim); return [...(sim.state.hand ? [sim.state.hand] : []), ...(t ? loadOf(sim, t) : [])]; }
/** Uses up goods from the hand truck being pushed, top crate first, and says how many are still wanted. */
export function spendLoad(sim: Sim, k: Item, n: number): number {
  const t = pushed(sim); if (!t || n <= 0) return n;
  for (const c of loadOf(sim, t).reverse()) if (c.item === k && n > 0) { const a = Math.min(n, c.n); c.n -= a; n -= a; }
  sim.state.crates = sim.state.crates.filter(c => c.on !== t.id || c.n > 0); carryAlong(sim, t); return n;
}
/** Takes crates off the pushed hand truck, for an arrest. */
export function seizeLoad(sim: Sim, took: (c: Crate) => boolean): Held[] {
  const t = pushed(sim); if (!t) return [];
  const gone = loadOf(sim, t).filter(took); sim.state.crates = sim.state.crates.filter(c => !gone.includes(c)); carryAlong(sim, t); return gone;
}

export function add(sim: Sim, at: { x: number; y: number; z: number }, yaw = 0): Dolly {
  const t: Dolly = { id: sim.state.nextId++, x: at.x, y: at.y, z: at.z, yaw }; all(sim).push(t); return t;
}
/** Every one the player has, counting those folded up in a trunk or left as a box. */
export const dolliesOwned = (sim: Sim) => { const s = sim.state; return all(sim).length + [...s.crates, ...s.trunk, ...(s.hand ? [s.hand] : [])].filter(c => c.item === 'handtruck').length; };
export function buyDolly(sim: Sim, at: { x: number; y: number; z: number }, yaw = 0): Result {
  const s = sim.state;
  if (dolliesOwned(sim) >= DOLLY.most) return no(`You have ${DOLLY.most} already.`);
  if (s.dirty < DOLLY.price) return no(`You need $${DOLLY.price}.`);
  s.dirty -= DOLLY.price; sim.bump('paidGear', DOLLY.price); sim.bump('dollies');
  const t = add(sim, at, yaw); if (pushed(sim)) return ok('It is parked beside you.');
  t.by = 'you'; if (s.hand && board(sim, t, s.hand)) s.hand = null;
  return ok('A hand truck. What you buy goes straight on it.');
}
/** Into the trunk, which it only fits with nothing on it. */
export function foldAway(sim: Sim): Result {
  const s = sim.state, t = pushed(sim); if (!t) return no('You have no hand truck here.');
  if (loadOf(sim, t).length) return no('Take the crates off it first.');
  if (s.trunk.length >= 8) return no('The trunk is full.');
  s.x.dolly.list = all(sim).filter(q => q !== t); s.trunk.push({ item: 'handtruck', furn: null, n: 1 }); return ok('Folded up in the trunk.');
}
/** The address it stands at. */
export function whereabouts(sim: Sim, t: Dolly) {
  let best = sim.city.lots[sim.city.home], d = Infinity;
  for (const l of sim.city.lots) { const q = lotPoint(l, 0), e = onLot(l, t.x, t.z) ? 0 : dist2(q.x, q.z, t.x, t.z); if (e < d) { d = e; best = l; } }
  return { lot: best.id, text: addressOf(sim.city, best.id).text };
}
const outside = (sim: Sim, t: Dolly) => !sim.city.lots.some(l => onLot(l, t.x, t.z));

export const dolly = {
  fresh: (): Dollies => ({ list: [] }),
  ready: sim => {
    const ids = new Set(all(sim).map(t => t.id)); for (const c of sim.state.crates) if (c.on !== undefined && !ids.has(c.on)) delete c.on;
    if (sim.state.hand) for (const t of all(sim)) if (t.by === 'you') delete t.by;
  },
  // Goods on one left in the street go the way of an order left at the door, a crate at a time. The hand truck itself stays.
  hour: sim => {
    for (const t of all(sim)) {
      const top = loadOf(sim, t).at(-1);
      if (t.by !== undefined || !top || !outside(sim, t)) { delete t.left; continue; }
      const w = (t.left ??= { since: sim.now() }), at = whereabouts(sim, t), what = tempt(sim, w, t, at.lot); if (!what) continue;
      if (what === 'warn') { sim.say(`Your hand truck is still standing outside at ${at.text}, loaded. Move it before somebody helps themselves`, 'bad'); continue; }
      const c = unboard(sim, t)!; sim.say(`Somebody took ${c.furn ? `your ${FURN[c.furn].name.toLowerCase()}` : c.item === 'cash' ? 'a duffel of cash' : `${c.n} ${ITEMS[c.item!].name.toLowerCase()}`} off your hand truck at ${at.text}`, 'bad');
    }
  },
} satisfies Feature<Dollies>;
