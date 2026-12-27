import { money } from '../core/money';
import type { Gambler } from './gambling';
import { flatAt } from './landlord';
import { squeeze } from './squeeze';
import type { Job, Person, Sim } from './sim';
import type { Find } from './street';
import { livesAt } from './visits';

/**
 * A debt made up in goods. Whatever of value the player takes out of a debtor's business or home counts against what they
 * owe, as money. That goes for a collection job somebody asked for, which is done the moment it is covered, and for somebody
 * who owes the player's own gambling house, where the player gets the money. Asking them for it works as it always has.
 */
export const SEIZE = { /** What a job is owed, against what collecting it pays. */ owed: 1.8, /** Extra value planted, over that. */ spare: 30 };

export const owedOf = (j: Job) => Math.round(((j.pay - (j.risk ?? 0)) * SEIZE.owed) / 10) * 10;
export const covered = (j: Job) => j.kind === 'collect' && (j.got ?? 0) >= owedOf(j);
/** The open collection job that still wants money out of a place. */
export const collecting = (sim: Sim, place: number): Job | undefined => sim.state.jobs.find(j => j.kind === 'collect' && !j.done && j.target === place && !covered(j));

/** Where somebody keeps things that could be taken: their own business, or their home. */
export function placeOf(sim: Sim, p: Person): number | null {
  if (p.job === 'owner') { const b = sim.bizAt(p.lot); return b && b.owner === p.id && b.faction !== 0 ? p.lot : null; }
  return livesAt(sim, p);
}
/** Whoever owes the gambling house and keeps their things here. */
const debtor = (sim: Sim, place: number): Gambler | undefined => sim.state.x.gambling.regulars.find(r => r.debt >= 1 && !r.promise && placeOf(sim, sim.state.people[r.who]) === place);

/** Counts something taken from a place against a debt. Null when nobody there owes, and it is the player's as usual. */
export function seize(sim: Sim, place: number, worth: number, name: string): string | null {
  if (worth <= 0) return null;
  const j = collecting(sim, place);
  if (j) {
    j.got = (j.got ?? 0) + worth; const giver = sim.state.people[j.giver].first;
    if (!covered(j)) return `${name}, worth ${money(worth)}: ${money(j.got)} of the ${money(owedOf(j))} for ${giver}`;
    sim.finishJob(j);
    return `${name} covers the ${money(owedOf(j))}. Job done: ${money(j.pay)} from ${giver}`;
  }
  // A tenant behind with the rent.
  const t = flatAt(sim, place)?.tenant;
  if (t && t.owed >= 1) {
    sim.state.dirty += worth; sim.bump('rentIn', worth); t.owed = Math.max(0, t.owed - worth);
    return t.owed >= 1 ? `${name}, ${money(worth)} off the rent: ${money(t.owed)} left` : `${name}, worth ${money(worth)}. The rent is square`;
  }
  const r = debtor(sim, place); if (!r) return null;
  const who = sim.state.people[r.who].first;
  squeeze(sim, sim.bizAt(place), sim.state.people[r.who], 'goods', worth);
  sim.state.dirty += worth; r.debt = Math.max(0, r.debt - worth);
  if (r.debt >= 1) return `${name}, ${money(worth)} off what ${who} owes you: ${money(r.debt)} left`;
  r.debt = 0; r.stuck = -1; r.leaned = false; sim.bump('debts');
  return `${name}, worth ${money(worth)}. ${who} owes you nothing now`;
}

/** Small valuables left about a place a job is collecting from, so that there is always enough there to cover it. */
const VALUABLES: [Find, number][] = [['bills', 45], ['watch', 0], ['ring', 0], ['phone', 0], ['bills', 35], ['necklace', 0], ['player', 0], ['camera', 0]];
export function valuables(j: Job, worth: (kind: Find) => number): { kind: Find; cash: number }[] {
  const out: { kind: Find; cash: number }[] = [];
  for (let i = 0, sum = 0; sum < owedOf(j) + SEIZE.spare; i++) { const [kind, cash] = VALUABLES[i % VALUABLES.length]; out.push({ kind, cash }); sum += cash || worth(kind); }
  return out;
}
