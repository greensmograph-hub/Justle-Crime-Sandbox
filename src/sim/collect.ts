import { money } from '../core/money';
import { Rng, clamp } from '../core/rng';
import { TRUST_TO_DEAL, type Gang } from './data';
import { is } from './persona';
import { POACH, allowed, carry, caughtOut, payCut, share, tieTo, turfAt, turfOf } from './poach';
import { low } from './rivals';
import { covered } from './seize';
import type { Job, Person, Sim } from './sim';
import { knownGang } from './unlocks';

/**
 * Collecting a debt for somebody. Whoever owes it doesn't always pay a stranger for the asking: they stall, refuse, ring
 * somebody or go for the player. On a gang's corner the gang expects to look after that shop, so it pays better, and word of it
 * reaches them the way word of a sale does (poach.ts), the sooner the rougher it got.
 */
export const COLLECT = {
  /** Odds a stranger makes trouble, and what each point of trust under or over nothing adds or takes. */ trouble: 0.4, sour: 0.012, warm: 0.025,
  /** Hours somebody stalls for. */ wait: 4, /** Odds leaning on them gets the money. */ lean: 0.65,
  /** Extra pay for a job on a gang's corner, and heat for leaning on somebody. */ risk: 0.35, heat: 4,
  /** Odds the gang hears, by how it went. */ hear: { quiet: 0.2, lean: 0.5, goods: 0.6, fight: 0.75 },
};
export type Manner = 'lean' | 'fight';
export interface Push { mood: 'stall' | 'no' | 'done'; /** When a stall runs out. */ until: number }
/** What happened when they were asked. */
export type Reaction = 'pays' | 'stalls' | 'refuses' | 'gang' | 'police' | 'fights';
export interface Asked { what: Reaction; text: string; gang?: Gang; /** What their gang did about it, when rung there and then. */ step?: 'warned' | 'demand' | 'violent' }

const cornerOf = (sim: Sim, j: Job) => sim.lot(sim.bizAt(j.target)!).corner;
/** The gang whose corner this job is on, or 0. */
export const jobTurf = (sim: Sim, j: Job): Gang | 0 => (sim.bizAt(j.target) ? turfAt(sim, cornerOf(sim, j)) : 0);
/** Whoever owes it. */
export function payer(sim: Sim, j: Job): Person | null { const b = sim.bizAt(j.target); return b && b.owner >= 0 ? sim.state.people[b.owner] : null; }
const gangWord = (sim: Sim, g: Gang) => { if (!knownGang(sim, g)) return "a gang's"; const n = low(sim, g); return n.endsWith('s') ? `${n}'` : `${n}'s`; };
/** Said with the job, so the player sees it before saying yes. */
export function cornerNote(sim: Sim, j: Job): string {
  const g = jobTurf(sim, j); return !g || allowed(sim, g) ? '' : `. That is on ${gangWord(sim, g)} corner${j.risk ? `, so it pays ${money(j.risk)} more` : ''}`;
}
export function riskPay(sim: Sim, j: Job) {
  const g = jobTurf(sim, j); if (!g || allowed(sim, g)) return;
  j.risk = Math.round((j.pay * COLLECT.risk) / 5) * 5; j.pay += j.risk;
}

// ---------- asking ----------
/** How likely asking runs into trouble. Somebody who trusts the player enough to deal just pays. */
export function troubleOdds(sim: Sim, j: Job): number {
  const p = payer(sim, j); if (!p || p.rel >= TRUST_TO_DEAL) return 0;
  return clamp(COLLECT.trouble + Math.max(0, -p.rel) * COLLECT.sour - Math.max(0, p.rel) * COLLECT.warm + (is(p, 'brave') ? 0.15 : 0) + (is(p, 'upright') ? 0.1 : 0) - (is(p, 'timid') ? 0.15 : 0), 0.05, 0.85);
}
/** The same for this job every time, so that walking off and asking again changes nothing. */
const dice = (sim: Sim, j: Job, p: Person, salt: number) => new Rng(sim.state.seed ^ Math.imul(p.look + j.id + 1, 2654435761) ^ salt);
const stillOpen = (sim: Sim, j: Job) => sim.state.jobs.includes(j) && !j.done;

/** They ring somebody: the gang whose corner it is, if they are close to them, and otherwise the police. */
function ring(sim: Sim, j: Job, p: Person, rng: Rng, manner: Manner): Asked {
  const g = jobTurf(sim, j), tie = g ? tieTo(sim, p, g) : null;
  if (g && !allowed(sim, g) && tie !== 'hurt' && (tie === 'kin' || rng.chance(0.4))) {
    j.rang = true; const step = caughtOut(sim, g, false, { weight: manner === 'fight' ? 2 : 1, due: Math.round(j.pay * share(sim, g)) });
    if (step) { turfOf(sim, g).talker = p.id; turfOf(sim, g).told = true; sim.report(step.text); }
    return { what: 'gang', gang: g, step: step?.what, text: `${p.first} is on the phone to ${knownGang(sim, g) ? low(sim, g) : 'the people whose corner this is'}. ${step?.text ?? 'They have heard enough from you for one day'}` };
  }
  sim.crime(sim.district(j.target), COLLECT.heat);
  return { what: 'police', text: `${p.first} is ringing the police` };
}
export function ask(sim: Sim, j: Job): Asked {
  const p = payer(sim, j);
  const pays = (): Asked => { const r = sim.finishJob(j); return { what: 'pays', text: r.text }; };
  // Somebody who asked for time pays up when it runs out.
  if (!p || !stillOpen(sim, j) || j.push?.mood === 'stall' || sim.bizAt(j.target)?.status === 'shut') return pays();
  const rng = dice(sim, j, p, 11); if (!rng.chance(troubleOdds(sim, j))) return pays();
  const what = rng.weighted<'stalls' | 'refuses' | 'rings' | 'fights'>([['stalls', 3], ['refuses', 3], ['rings', 2], ['fights', is(p, 'timid') ? 0 : is(p, 'brave') ? 3 : 1]]);
  if (what === 'stalls') { j.push = { mood: 'stall', until: sim.now() + COLLECT.wait }; return { what, text: `"Not now. Come back in ${COLLECT.wait} hours."` }; }
  j.push = { mood: 'no', until: 0 }; sim.feel(p, -3, 'You came round about a debt');
  if (what === 'refuses') return { what, text: `"Tell ${sim.state.people[j.giver].first} I'm not paying. Not to you."` };
  if (what === 'rings') return ring(sim, j, p, rng, 'lean');
  j.loud = 'fight'; return { what, text: `${p.first} comes over the counter at you` };
}
/** Making them. It is one try: whoever doesn't give in does something about it. */
export function leanFor(sim: Sim, j: Job): Asked {
  const p = payer(sim, j); if (!p || !stillOpen(sim, j)) return { what: 'refuses', text: 'There is nobody to lean on.' };
  const rng = dice(sim, j, p, 23), odds = is(p, 'upright') ? 0 : is(p, 'timid') ? 1 : COLLECT.lean - (is(p, 'brave') ? 0.25 : 0);
  j.loud ??= 'lean'; sim.feel(p, -8, 'You leaned on them about a debt'); sim.crime(sim.district(j.target), COLLECT.heat);
  if (rng.chance(odds)) { const r = sim.finishJob(j); return { what: 'pays', text: `"All right! Take it." ${r.text}` }; }
  j.push = { mood: 'done', until: 0 };
  if (!is(p, 'timid') && rng.chance(is(p, 'brave') ? 0.75 : 0.4)) { j.loud = 'fight'; return { what: 'fights', text: `${p.first} has had enough, and comes at you` }; }
  return ring(sim, j, p, rng, 'lean');
}

// ---------- afterwards ----------
/** Called when a collection job is finished, however it was. Word of it may get to whoever's corner it was. */
export function collected(sim: Sim, j: Job) {
  const g = jobTurf(sim, j), p = payer(sim, j); if (!g || !p) return;
  if (allowed(sim, g)) { const cut = payCut(sim, g, j.pay); if (cut) sim.say(`${money(cut)} of the ${money(j.pay)} goes to ${low(sim, g)}`); return; }
  if (j.rang) return;
  const manner = j.loud ?? (covered(j) ? 'goods' : 'quiet'), tie = tieTo(sim, p, g);
  const odds = (COLLECT.hear[manner] + (tie === 'kin' ? 0.3 : 0) + (p.rel < -10 ? 0.15 : 0)) * (tie === 'hurt' ? 0.15 : 1) * (p.rel >= TRUST_TO_DEAL ? 0.4 : 1);
  if (!sim.rng.chance(Math.min(0.9, odds))) return;
  const [lo, hi] = POACH.word;
  sim.say(carry(sim, p, g, sim.rng.range(lo, hi), { weight: manner === 'quiet' ? 1 : 2, due: Math.round(j.pay * share(sim, g)) }), 'bad');
}
