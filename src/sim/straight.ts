/** Shopkeepers who never touch anything off the books, however much they trust the player. */
import { TRUST_TO_DEAL } from './data';
import type { Biz, Person, Sim } from './sim';

/** Trades that live on the grey side, where nobody is that clean. Bars are left out so the cousin always deals. */
const BENT = new Set(['chop', 'pawn', 'checks', 'bank', 'home', 'bar']);
/** Out of a hundred shopkeepers elsewhere. */
export const STRAIGHT = 16;
export function isStraight(sim: Sim, b: Biz): boolean {
  // Somebody who has already done business with the player is not going to find religion now.
  if (b.lot > 999 || b.owner < 0 || b.faction > 0 || b.dealDay >= 0 || BENT.has(sim.kind(b))) return false;
  return (Math.imul((sim.state.seed ^ 0x51f7) + b.owner * 7919, 2654435761) >>> 0) % 100 < STRAIGHT;
}
/** A shopkeeper who keeps it clean never asks for anything crooked either: no contraband, no collecting, nothing broken or stolen. */
export const keepsClean = (sim: Sim, p: Person) => { const b = p.job === 'owner' ? sim.bizAt(p.lot) : undefined; return !!b && b.owner === p.id && isStraight(sim, b); };
export const straightLine = (sim: Sim, b: Biz) => `${sim.state.people[b.owner].first} keeps it clean. Nothing off the books here, however much ${sim.state.people[b.owner].rel >= TRUST_TO_DEAL ? 'they like' : 'they come to like'} you.`;
