import { money } from '../core/money';
import { Rng } from '../core/rng';
import { ITEMS } from './data';
import { is } from './persona';
import type { Person, Result, Sim } from './sim';
import { cousin } from './story';

/**
 * Lock picks: an ordinary item in the player's pockets. Every slip at a lock breaks one, so a clean job costs none.
 * They are sold under the table, and only by somebody who trusts the player.
 */
export const PICKS = { /** What a new game, or a save from before picks, starts with. */ start: 5, bundle: 5, /** How many can be carried. They are small, and take none of the pockets' room. */ most: 20, /** Odds that an officer who goes through pockets with nothing else in them keeps the picks. */ frisk: 0.5 };
export const SELLERS = 'Pawn shops, chop shops, your cousin and some people in the street sell them, once they trust you';
export const picksOf = (sim: Sim) => sim.state.bag.picks;
export const picksLeft = (sim: Sim) => { const n = picksOf(sim); return n ? `${n} lock ${n === 1 ? 'pick' : 'picks'}` : 'no lock picks'; };
export function snapPick(sim: Sim) { if (sim.state.bag.picks > 0) { sim.state.bag.picks--; sim.bump('picksBroken'); } }

/**
 * Whether somebody would sell the player picks: the owner of a pawn shop or chop shop who deals with them, a crooked soul
 * in the street who trusts them, or the cousin, who is family and always knows where to get some.
 */
export function sellsPicks(sim: Sim, p: Person): boolean {
  const trusted = p.rel >= sim.trustFor('deal', p);
  if (p === cousin(sim)) return trusted;
  if (p.job === 'street') return !p.crew && trusted && is(p, 'crooked');
  const b = p.job === 'owner' ? sim.bizAt(p.lot) : undefined;
  return !!b && b.owner === p.id && ['pawn', 'chop'].includes(sim.kind(b)) && sim.canDeal(b);
}
export function buyPicks(sim: Sim, p: Person, want: number): Result {
  const s = sim.state, each = ITEMS.picks.price;
  if (!sellsPicks(sim, p)) return { ok: false, text: `${p.first} doesn't know what you mean.` };
  const n = Math.min(want, sim.pocketRoom('picks'), Math.floor(s.dirty / each));
  if (n < 1) return { ok: false, text: s.dirty < each ? `They are ${money(each)} each, in cash.` : `You can't carry more than ${PICKS.most}.` };
  s.dirty -= n * each; s.bag.picks += n; return { ok: true, text: `${n} lock ${n === 1 ? 'pick' : 'picks'} for ${money(n * each)}, under the counter. You have ${s.bag.picks}.` };
}
/** An officer going through pockets that hold nothing else of interest may still keep the picks. */
export function friskPicks(sim: Sim): boolean {
  const s = sim.state; if (!s.bag.picks || !new Rng((s.seed ^ Math.imul((s.stats.frisked ?? 0) + 1, 0x9e3779b1)) >>> 0).chance(PICKS.frisk)) return false;
  s.bag.picks = 0; return true;
}
