/**
 * The pillow stuffer: an odd grown-up who now and then wants a heap of dry weed, for sleep pillows. It pays badly, and is
 * there so that a bad batch can be cleared off the racks. They only ask while the player is sitting on some. Where they
 * stand is in src/game/drybuyer.ts.
 */
import { money } from '../core/money';
import { hashSeed, Rng } from '../core/rng';
import { heatOf } from './packaging';
import type { Feature } from './features';
import { apart, newcomer } from './missions';
import type { Person, Result, Sim } from './sim';
import { noteSold, OWN } from './tally';

export const DRY = {
  /** Dry weed on you and on your racks before they ask. */ least: 20, /** The most they take on one visit to town. */ most: 60, /** What they pay for each, far under any other way of selling it. */ each: 4,
  /** Days they wait, days after a visit they took some, and after one that came to nothing. */ stands: 3, rest: 5, again: 3,
  /** Chance on a morning when they may ask: with little to spare, what every unit adds, and the most. */ odds: 0.25, more: 0.005, top: 0.7,
  /** How far from home they stand, in metres. */ reach: 200,
};
export interface DryOffer { lot: number; /** How many more they will take. */ left: number; got: number; /** The last day they are there. */ until: number }
export interface DryBuyer { who: number; offer: DryOffer | null; /** The first day they may ask again. */ next: number }

const ok = (text: string): Result => ({ ok: true, text }), no = (text: string): Result => ({ ok: false, text });
export const dryBuyer = (sim: Sim) => sim.state.x.drybuyer;
export const buyerOf = (sim: Sim): Person | undefined => sim.state.people[dryBuyer(sim).who];
/** Dry weed the player is sitting on: what is on them, and what is on the racks of their places. */
export const dryHeld = (sim: Sim) => sim.carrying('shake') + sim.state.biz.reduce((n, b) => n + (b.faction === 0 ? b.store.shake ?? 0 : 0), 0);

/** A pavement outside a shop near home, a different one from one visit to the next. */
function spot(sim: Sim, rng: Rng) {
  const home = sim.city.home, near = sim.city.lots.filter(l => l.biz && l.id !== home && !l.slant && !l.mark && !l.civic && !l.grown && apart(sim, l.id, home) < DRY.reach);
  return near.length ? rng.pick(near).id : home;
}
export function ask(sim: Sim) {
  const x = dryBuyer(sim), rng = new Rng(hashSeed(`pillows ${sim.state.seed} ${sim.state.day}`));
  if (x.who < 0) { const p = newcomer(sim, rng, sim.city.home); p.job = 'owner'; x.who = p.id; }
  x.offer = { lot: spot(sim, rng), left: DRY.most, got: 0, until: sim.state.day + DRY.stands - 1 };
  sim.say(`${sim.name(buyerOf(sim)!)}, who stuffs sleep pillows, is after your dry weed. They are waiting outside ${sim.lotName(x.offer.lot)} for ${DRY.stands} days`, 'good');
}
function close(sim: Sim) { const x = dryBuyer(sim); x.next = sim.state.day + (x.offer?.got ? DRY.rest : DRY.again); x.offer = null; }

/** Hands over what is carried, up to what they still want. */
export function sellDry(sim: Sim): Result {
  const x = dryBuyer(sim), q = x.offer; if (!q) return no('They have gone home.');
  const n = Math.min(q.left, sim.carrying('shake')); if (n < 1) return no("You aren't carrying any dry weed.");
  const total = n * DRY.each;
  sim.spend('shake', n); sim.state.dirty += total; q.left -= n; q.got += n;
  noteSold(sim, OWN, 'shake', n, total); sim.bump('sales'); sim.bump('earned', total); sim.bump('dryPillows', n);
  sim.crime(sim.district(q.lot), 1.5 * heatOf('shake'));
  if (q.left > 0) return ok(`${n} for ${money(total)}. "I've room for ${q.left} more."`);
  close(sim); return ok(`${n} for ${money(total)}. "That's every pillow I own. Sweet dreams."`);
}

export const drybuyer = {
  fresh: (): DryBuyer => ({ who: -1, offer: null, next: 2 }),
  day(sim) {
    const x = dryBuyer(sim);
    if (x.offer) { if (sim.state.day > x.offer.until) close(sim); return; }
    const held = dryHeld(sim); if (sim.state.day < x.next || held < DRY.least) return;
    if (new Rng(hashSeed(`pillow odds ${sim.state.seed} ${sim.state.day}`)).chance(Math.min(DRY.top, DRY.odds + (held - DRY.least) * DRY.more))) ask(sim);
  },
} satisfies Feature<DryBuyer>;
