import { Rng, clamp, hashSeed } from '../core/rng';
import { money } from '../core/money';
import { goodsOf, pitchAt, worked, SELL, type Good } from './corners';
import type { Gang } from './data';
import type { Feature } from './features';
import { PRICEWAR, keyOf, neighbors, pulls, rivalName, soreOf, type Rival } from './pricewar';
import { outfitOf, shopsOf } from './rivals';
import { hasBack } from './shipments';
import type { Result, Sim } from './sim';
import { knownCrew, knownGang } from './unlocks';

/**
 * Rival supply. A batch of a rival's that has been cut loses them their buyers' trust, faster the more buyers they are
 * sent, which is what a high price on the player's corners does. Buyers who stop trusting them come to the player. It takes
 * a long while to win back. Rivals who are sore with the player can do the same to a corner, unless somebody is on the
 * lookout there or the product is being tested. Getting at the batch is a score, see scores.ts.
 */
export const SABOTAGE = {
  /** Days a cut batch is sold for. */ bad: 5,
  /** Trust lost in a day of selling it, what being sent a full day's extra buyers adds, and what comes back in a day once it is gone. */ drop: 8, sent: 14, mends: 3,
  /** The share more of a crowd the player draws from a rival nobody trusts, and the most from all of them together. */ lure: 0.4, most: 0.6,
  /** What a rival gang nobody trusts loses in a day. */ cost: 80,
  /** Odds a day that a sore rival cuts a corner's product, and what that takes off the corner's trust. */ back: 0.08, hit: 45, /** What comes back to the player's corner in a day. */ heals: 9,
  /** What testing a corner's product costs, and the days it lasts. */ test: 150, tested: 14,
};
export interface Sabotage { /** Buyers' trust in each rival, out of 100, kept only while it is short. */ trust: Record<string, number>; /** Rivals selling a cut batch, until this hour. */ bad: Record<string, number>; /** The same for the player's corners. */ mine: Record<number, number>; tested: Record<number, number> }
const of = (sim: Sim): Sabotage => sim.state.x.sabotage;
const ok = (text: string): Result => ({ ok: true, text }), no = (text: string): Result => ({ ok: false, text });

export const trustIn = (sim: Sim, key: string) => of(sim).trust[key] ?? 100;
export const isBad = (sim: Sim, key: string) => (of(sim).bad[key] ?? 0) > sim.now();
/** How trust in the product around here moves the crowd on a corner of the player's. 1 is no change. */
export function lure(sim: Sim, corner: number, good: Good): number {
  const x = sim.state.x.sabotage; if (!x) return 1;
  const own = x.mine[corner]; let n = own === undefined ? 1 : 1 - SABOTAGE.lure * (1 - own / 100);
  // Nearly always nobody is short of trust, and there is nothing to look up.
  if (Object.keys(x.trust).length) n *= 1 + Math.min(SABOTAGE.most, neighbors(sim, corner, good).reduce((a, q) => a + SABOTAGE.lure * (1 - trustIn(sim, keyOf(q.rival)) / 100) * PRICEWAR.near[q.far], 0));
  return n;
}
export interface Mark { rival: Rival; key: string; good: Good; /** The player's corner they sell near. */ corner: number; /** Where their stock is. */ lot: number; /** It is in a back room. Otherwise it is by their door. */ back: boolean }
/** Rivals the player knows, selling what the player sells nearby, whose stock can be got at. */
export function marks(sim: Sim): Mark[] {
  const out = new Map<string, Mark>();
  for (const corner of worked(sim)) for (const good of goodsOf(pitchAt(sim, corner)!)) for (const { rival } of neighbors(sim, corner, good)) {
    const key = keyOf(rival); if (out.has(key)) continue;
    if (rival.crew) { if (knownCrew(sim, rival.crew.corner)) out.set(key, { rival, key, good, corner, lot: rival.crew.lot, back: false }); continue; }
    if (!knownGang(sim, rival.gang)) continue; const shop = shopsOf(sim, rival.gang).find(b => b.lot < 1000 && hasBack(sim, b.lot));
    if (shop) out.set(key, { rival, key, good, corner, lot: shop.lot, back: true });
  }
  return [...out.values()];
}
/** Whether there is still somebody there to do it to. */
export const stillThere = (sim: Sim, key: string) => (key[0] === 'g' ? !outfitOf(sim, +key.slice(1) as Gang).gone : sim.state.x.rivals.crews.some(c => c.corner === +key.slice(1) && c.state === 'here'));
/** Their batch is cut. */
export function cut(sim: Sim, key: string) { const x = of(sim); x.bad[key] = sim.now() + SABOTAGE.bad * 24; x.trust[key] ??= 100; }

export function testCorner(sim: Sim, corner: number): Result {
  if (sim.control(corner) !== 0) return no('You don\'t hold that corner.'); if (sim.state.dirty < SABOTAGE.test) return no(`You need ${money(SABOTAGE.test)}.`);
  sim.state.dirty -= SABOTAGE.test; of(sim).tested[corner] = sim.now() + SABOTAGE.tested * 24; return ok(`Everything sold on ${sim.city.corners[corner].name} gets tested for ${SABOTAGE.tested} days.`);
}
export const safeFrom = (sim: Sim, corner: number) => (of(sim).tested[corner] ?? 0) > sim.now() || !!sim.state.x.corners.looks[corner];

function day(sim: Sim) {
  const x = of(sim), s = sim.state, at = worked(sim).flatMap(c => pulls(sim, c, pitchAt(sim, c)!));
  for (const key of Object.keys(x.trust)) {
    if (!stillThere(sim, key)) { delete x.trust[key]; delete x.bad[key]; continue; }
    const bad = isBad(sim, key), sent = at.filter(p => p.key === key && p.moved < 0).reduce((n, p) => n - p.moved, 0);
    x.trust[key] = clamp(x.trust[key] + (bad ? -(SABOTAGE.drop + SABOTAGE.sent * Math.min(2, sent / PRICEWAR.full)) : SABOTAGE.mends), 0, 100);
    if (!bad) delete x.bad[key];
    if (key[0] === 'g') { const g = +key.slice(1); s.gangCash[g] = Math.max(0, s.gangCash[g] - Math.round(SABOTAGE.cost * (1 - x.trust[key] / 100))); }
    if (!bad && x.trust[key] >= 100) delete x.trust[key];
  }
  for (const c of Object.keys(x.mine).map(Number)) { x.mine[c] = Math.min(100, x.mine[c] + SABOTAGE.heals); if (x.mine[c] >= 100) delete x.mine[c]; }
  // Their turn. Its own dice for each day, so the rest of the city goes on as it would have.
  const rng = new Rng(hashSeed(`cut back ${s.seed} ${s.day}`)), done = new Set<number>();
  for (const p of at) {
    if (done.has(p.corner) || soreOf(sim, p.rival).step < 2 || !rng.chance(SABOTAGE.back)) continue; done.add(p.corner);
    const who = rivalName(sim, p.rival), name = sim.city.corners[p.corner].name, Who = who[0].toUpperCase() + who.slice(1);
    if (safeFrom(sim, p.corner)) { sim.say(`${Who} tried to slip bad ${SELL[p.good].name.toLowerCase()} into your stock on ${name}. It was caught`, 'good'); continue; }
    x.mine[p.corner] = Math.max(0, (x.mine[p.corner] ?? 100) - SABOTAGE.hit); sim.say(`Buyers on ${name} are complaining. Somebody working for ${who} got at your ${SELL[p.good].name.toLowerCase()}`, 'bad');
  }
}
export const sabotage = { fresh: (): Sabotage => ({ trust: {}, bad: {}, mine: {}, tested: {} }), day } satisfies Feature<Sabotage>;
