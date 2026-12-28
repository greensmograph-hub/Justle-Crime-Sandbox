/**
 * The two fixing-up jobs that take car parts: new glass and wheels, and an engine rebuild. The hammer (damage.ts) and the
 * respray (tune.ts) are the other two. Parts come from the crates the player carries, and whatever is short the garage
 * sells as it fits them, so there is nothing to carry off and sell on.
 */
import { money } from '../core/money';
import { finishJob, needs, type Job, type Worn } from './carworth';
import type { Harm } from './damage';
import type { Result, Sim } from './sim';

export const FIX = { /** Car parts each job takes, and what a garage charges for one. */ parts: 2, part: 40 };
export const partsCost = (sim: Sim) => Math.max(0, FIX.parts - sim.carrying('carparts')) * FIX.part;
export function takeParts(sim: Sim): Result {
  const cost = partsCost(sim); if (sim.state.dirty < cost) return { ok: false, text: `The parts you are short cost ${money(cost)}.` };
  sim.state.dirty -= cost; const own = Math.min(FIX.parts, sim.carrying('carparts')); if (own) sim.spend('carparts', own);
  return { ok: true, text: cost ? `${money(cost)} of car parts.` : 'You had the parts.' };
}
/** Marks a job done on the car, and takes its damage off. A wheel nut left loose leaves that wheel wobbling. */
export function fitted(c: Worn & { harm?: Harm }, job: Extract<Job, 'glass' | 'engine'>, score = 1) {
  if (!needs(c, job)) return;
  c.damage = finishJob(c, job);
  if (job === 'glass' && c.harm) { c.harm.glass = [0, 0, 0, 0]; c.harm.tires = [score > 0.6 ? 0 : 0.75 - score * 0.4, 0, 0, 0]; }
}
