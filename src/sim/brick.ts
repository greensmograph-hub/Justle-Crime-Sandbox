/**
 * Brick, the territory chain: bought from its cartel (cartel.ts), cut into chips on a cutting table and sold on corners
 * (corners.ts). This file holds what is Brick's own: stick-up crews who go after a stash, and the end of homemade Brick.
 */
import { money } from '../core/money';
import { hashSeed, Rng } from '../core/rng';
import { lent } from './cartel';
import { fought, laidUp } from './crew';
import { BUILD, CHIPS } from './data';
import type { Feature } from './features';
import type { Sim, State } from './sim';
import { hiddenGoods } from './upgrades';

export const STASH = { /** Brick on the racks of one place, five chips counting as one, before anybody takes an interest. */ from: 10, /** Odds a night for each, and the most. */ each: 0.003, most: 0.08, /** Odds that guards hold them off. */ held: 0.85 };

// ---------- stick-ups ----------
function raid(sim: Sim) {
  if (!sim.state.x.cartel.brick.met) return;
  for (const b of sim.owned()) {
    const safe = hiddenGoods(sim, b), bricks = b.store.brick - (safe.brick ?? 0), chips = b.store.chip - (safe.chip ?? 0), weight = bricks + chips / CHIPS.per;
    if (weight < STASH.from) continue;
    const rng = new Rng(hashSeed(`stash ${sim.state.seed} ${sim.state.day} ${b.lot}`));
    if (!rng.chance(Math.min(STASH.most, weight * STASH.each))) continue;
    const guards = sim.crew().filter(p => p.crew === 'guard' && p.post === b.lot && !laidUp(sim, p) && !lent(sim, p.id)).slice(0, 3), at = sim.lotName(b.lot);
    if (guards.length && rng.chance(STASH.held)) { fought(sim, guards, true, at); sim.bump('stashHeld'); sim.say(`A stick-up crew came for the Brick at ${at}. ${guards[0].first} saw them off`, 'good'); continue; }
    const lost = Math.ceil(bricks / 2), loose = Math.ceil(chips / 2);
    b.store.brick -= lost; b.store.chip -= loose; sim.bump('stashLost', lost + loose);
    if (guards.length) fought(sim, guards.slice(0, 1), false, at);
    const took = [lost && `${lost} Brick`, loose && `${loose} chips`].filter(Boolean).join(' and ');
    sim.say(`A stick-up crew hit ${at} overnight and took ${took}. ${guards.length ? 'Your guard was not enough' : 'A guard or a hidden room would have helped'}`, 'bad');
  }
}

// ---------- the end of homemade Brick ----------
/** What the things that went used to cost. */
const GOODS = { clay: 8, slab: 20 }, MACHINES = { kneader: { cost: 350, makes: 6 }, kiln: { cost: 600, makes: 4 } };
type Gone = keyof typeof GOODS;
const isGood = (k: unknown): k is Gone => k === 'clay' || k === 'slab';
const machine = (k: unknown) => (k === 'kneader' || k === 'kiln' ? MACHINES[k] : undefined);
export interface Brick { /** What to tell a player whose save had homemade Brick, until they have been told. */ note: string; homemade?: boolean }

/**
 * Clay, the kneader and the kiln are gone. A save that has any gets their price back in cash, and Brick still in a kiln comes
 * out on the racks. Runs before anything else looks at the save, since nothing knows these machines any more.
 */
export function retireHomemade(s: State) {
  let cash = 0, bricks = 0, found = false;
  const paid = (n: number) => { cash += n; found = true; };
  const price = (cost: number, better?: boolean) => cost + (better ? Math.max(100, Math.round((cost * BUILD.share) / 10000) * 100) : 0);
  // Machines standing somewhere, with what was in them.
  s.furn = s.furn.filter(f => {
    const m = machine(f.kind); if (!m) return true;
    paid(price(m.cost, f.better));
    const load = f.load as Record<string, number>, store = s.biz.find(b => b.lot === f.lot && b.faction === 0)?.store ?? s.bag;
    paid((load.clay ?? 0) * GOODS.clay + (load.slab ?? 0) * GOODS.slab); if (load.paper) store.paper = (store.paper ?? 0) + load.paper;
    const batches = f.done + (f.left > 0 ? 1 : 0), made = batches * m.makes + (batches ? f.extra ?? 0 : 0);
    if ((f.kind as string) === 'kiln') { store.brick = (store.brick ?? 0) + made; bricks += made; } else paid(made * GOODS.slab);
    return false;
  });
  // Machines boxed up or on their way, and crates of clay or slabs.
  const held = (c: { item: unknown; furn: unknown; n: number; better?: boolean }) => {
    const m = machine(c.furn); if (m) { paid(price(m.cost, c.better) * Math.max(1, c.n)); return false; }
    if (isGood(c.item)) { paid(c.n * GOODS[c.item]); return false; }
    return true;
  };
  s.crates = s.crates.filter(held); s.trunk = (s.trunk ?? []).filter(held); if (s.hand && !held(s.hand)) s.hand = null;
  s.orders = s.orders.filter(o => { const m = machine(o.furn); if (m) paid(m.cost); return !m; });
  s.jobs = s.jobs.filter(j => !isGood(j.item));
  // Loose goods. The player's are paid for, and shops just stop carrying them.
  const drop = (bag: object | undefined, mine: boolean) => { const b = bag as Record<string, number> | undefined; if (b) for (const k of Object.keys(GOODS) as Gone[]) { if (mine && b[k] > 0) paid(b[k] * GOODS[k]); delete b[k]; } };
  drop(s.bag, true);
  for (const b of s.biz) { drop(b.store, b.faction === 0); drop(b.demand, false); drop(b.stock, false); }
  for (const f of s.furn) drop(f.load, true);
  // Whatever features keep: safes and vans hold goods, routes and deliveries name them.
  const walk = (v: unknown, key: string) => {
    if (!v || typeof v !== 'object') return;
    if (Array.isArray(v)) { for (let i = v.length - 1; i >= 0; i--) { const q = v[i]; if (q && typeof q === 'object' && isGood(q.item)) { if ('do' in q) q.item = null; else v.splice(i, 1); } else walk(q, key); } return; }
    drop(v, key !== 'need' && key !== 'needs');
    for (const [k, q] of Object.entries(v)) walk(q, k);
  };
  walk(s.x, '');
  if (!found && !bricks) return;
  s.dirty += cash;
  const x = ((s as { x?: Record<string, unknown> }).x ??= {});
  x.brick = { homemade: true, note: `Homemade Brick is finished: it comes from a cartel now. You got ${money(cash)} back for your clay, slabs and machines${bricks ? `, and the ${bricks} Brick from your kilns are on your racks` : ''}` };
}

export const brick = {
  fresh: (): Brick => ({ note: '' }),
  hour(sim) { const x = sim.state.x.brick; if (x.note) { sim.say(x.note, 'info'); x.note = ''; } },
  day: raid,
} satisfies Feature<Brick>;
