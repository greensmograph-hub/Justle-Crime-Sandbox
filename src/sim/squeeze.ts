import { money } from '../core/money';
import { TRUST_TO_DEAL, type Gang } from './data';
import { allowed, carry, caughtOut, luck, payCut, share, tieTo, turfAt, turfOf, POACH } from './poach';
import { low } from './rivals';
import type { Biz, Person, Result, Sim } from './sim';
import { knownGang } from './unlocks';

/**
 * Making a business pay on gang ground. One rule for every way of doing it: a collection job, protection money, a gambling
 * debt, a threat over the counter, goods taken against what is owed, and crew sent to do any of them.
 *
 * A shop on a gang's corner leans on that gang to look after it, and most of them pay for it. Whoever has somebody behind
 * them is harder to push, more likely to ring, and what is done to them is heard sooner and counts for more.
 */
export const SQUEEZE = {
  /** How many shops on a gang's corner pay it. Kin always do. */ pays: 0.6,
  /** What being on their ground, or paying them, adds to the odds of trouble. */ turf: 0.1, client: 0.25,
  /** Odds the gang hears, by how it went, and what paying them adds. */ hear: { quiet: 0.2, lean: 0.5, goods: 0.6, fight: 0.75 }, clientHear: 0.3,
  /** Odds they ring the gang there and then: paying them, and not. */ rings: { client: 0.85, turf: 0.4 },
  /** Extra trust to take protection from a shop on their ground that pays nobody. */ extra: 10,
  /** Odds a morning that word of a shop paying the player instead gets back. */ daily: 0.25,
  /** What asking costs when they don't trust the player. */ tell: 60,
};
export type Manner = 'quiet' | 'lean' | 'goods' | 'fight';
export interface Ground { gang: Gang; /** The shop pays them. */ client: boolean }
/** Somebody of theirs on the way to the door, for the street to show. */
export interface Door { lot: number; gang: Gang; step: 'demand' | 'violent' }
const ok = (text: string): Result => ({ ok: true, text }), no = (text: string): Result => ({ ok: false, text });
const lists = (sim: Sim) => { const x = sim.state.x.poach; x.won ??= []; x.known ??= []; return x as typeof x & { won: number[]; known: number[] }; };
/** Whether this shop pays the player although it is on a gang's ground. */
export const wonOver = (sim: Sim, lot: number) => !!sim.state.x.poach.won?.includes(lot);

/** Whose ground a business is on, and whether it pays them. Null for anywhere the rule has no say. */
export function groundOf(sim: Sim, b: Biz | undefined): Ground | null {
  if (!b || b.faction !== -1 || b.owner < 0 || b.status === 'shut' || sim.kind(b) === 'bank' || sim.kind(b) === 'home') return null;
  const G = turfAt(sim, sim.lot(b).corner); if (!G) return null;
  const p = sim.state.people[b.owner], tie = tieTo(sim, p, G);
  return { gang: G, client: !b.protect && (tie === 'kin' || (tie !== 'hurt' && luck(sim, p, G * 4099) < SQUEEZE.pays)) };
}
/** What somebody behind them adds to the odds of trouble. */
export function backing(sim: Sim, b: Biz | undefined): number {
  const g = groundOf(sim, b); return !g ? 0 : g.client ? SQUEEZE.client : allowed(sim, g.gang) ? 0 : SQUEEZE.turf;
}

// ---------- it gets back ----------
/**
 * Money or goods have been got out of a business, or asked for in a way they will not forget. Word may reach whoever's
 * ground it is. An arrangement covers a shop that pays nobody: what is done to their own is their business whatever was agreed.
 */
export function squeeze(sim: Sim, b: Biz | undefined, p: Person, how: Manner, taken: number, client = groundOf(sim, b)?.client ?? false) {
  const g = groundOf(sim, b); if (!g) return;
  const G = g.gang;
  if (!client && allowed(sim, G)) { const cut = payCut(sim, G, taken); if (cut) sim.say(`${money(cut)} of that goes to ${low(sim, G)}`); return; }
  const tie = tieTo(sim, p, G);
  const odds = (SQUEEZE.hear[how] + (tie === 'kin' ? 0.3 : 0) + (client ? SQUEEZE.clientHear : 0) + (p.rel < -10 ? 0.15 : 0)) * (tie === 'hurt' ? 0.15 : 1) * (p.rel >= TRUST_TO_DEAL && !client ? 0.4 : 1);
  if (!sim.rng.chance(Math.min(0.9, odds))) return;
  const [lo, hi] = POACH.word, weight = (how === 'quiet' ? 1 : 2) + (client ? 1 : 0);
  sim.say(carry(sim, p, G, sim.rng.range(lo, hi), { weight, due: Math.round(taken * share(sim, G)), client }), 'bad');
}
/** They ring the gang while the player is still there. Returns what the gang did, or null when nobody was rung. */
export function ringThem(sim: Sim, b: Biz | undefined, p: Person, how: Manner, taken: number, roll: number): { gang: Gang; text: string; step?: 'warned' | 'demand' | 'violent' } | null {
  const g = groundOf(sim, b); if (!b || !g || (!g.client && allowed(sim, g.gang))) return null;
  const G = g.gang, tie = tieTo(sim, p, G); if (tie === 'hurt' || (tie !== 'kin' && roll >= SQUEEZE.rings[g.client ? 'client' : 'turf'])) return null;
  const step = caughtOut(sim, G, false, { weight: (how === 'fight' ? 2 : 1) + (g.client ? 1 : 0), due: Math.round(taken * share(sim, G)), client: g.client });
  reveal(sim, b.lot);
  if (step) { turfOf(sim, G).talker = p.id; turfOf(sim, G).told = true; sim.report(step.text); if (step.what !== 'warned') sim.state.x.poach.door = { lot: b.lot, gang: G, step: step.what }; }
  return { gang: G, step: step?.what, text: `${p.first} is on the phone to ${knownGang(sim, G) ? low(sim, G) : 'the people whose corner this is'}. ${step?.text ?? 'They have heard enough from you for one day'}` };
}

// ---------- finding out ----------
export const knows = (sim: Sim, lot: number) => !!sim.state.x.poach.known?.includes(lot);
export function reveal(sim: Sim, lot: number) { const x = lists(sim); if (!x.known.includes(lot)) x.known.push(lot); }
export const tellPrice = (p: Person) => (p.rel >= TRUST_TO_DEAL ? 0 : SQUEEZE.tell);
export function askWho(sim: Sim, b: Biz): Result {
  const g = groundOf(sim, b), p = sim.state.people[b.owner]; if (!g) return no('Nobody has a claim on this street.');
  const price = tellPrice(p); if (sim.state.dirty < price) return no(`${p.first} wants ${money(price)} to talk about it.`);
  sim.state.dirty -= price; reveal(sim, b.lot);
  const them = knownGang(sim, g.gang) ? low(sim, g.gang) : 'the people on the corner';
  return ok(g.client ? `"I pay ${them}. They look after me."` : `"${them[0].toUpperCase()}${them.slice(1)} run the corner. I don't pay anybody."`);
}

// ---------- winning them over ----------
/** The shop has agreed to pay the player on a gang's ground. Call with what they were to the gang before agreeing. */
export function switched(sim: Sim, b: Biz, how: Manner, was: Ground) {
  const x = lists(sim); if (!x.won.includes(b.lot)) x.won.push(b.lot);
  if (was.client) reveal(sim, b.lot);
  squeeze(sim, b, sim.state.people[b.owner], how, sim.protection(b), was.client);
}
/** Once a morning, for a shop paying the player on their ground: word gets round, and a gang that is done asking takes it back. */
export function stillWon(sim: Sim, b: Biz): boolean {
  const G = turfAt(sim, sim.lot(b).corner); if (!G) return true;
  if (turfOf(sim, G).level >= 3 && !allowed(sim, G)) { const x = lists(sim); x.won = x.won.filter(l => l !== b.lot); return false; }
  if (sim.rng.chance(SQUEEZE.daily)) squeeze(sim, b, sim.state.people[b.owner], 'quiet', sim.protection(b), true);
  return true;
}
