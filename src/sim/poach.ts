import { Rng, clamp } from '../core/rng';
import { money } from '../core/money';
import { loyal, opinion, remember, vassal, BOSS } from './bosses';
import { GANGS, TRUST_TO_DEAL, TRUST_TO_FRONT, type Gang } from './data';
import type { Feature } from './features';
import { quiet } from './leverage';
import { TEMPERS, dealWith, low, memberBy, outfitOf, the, type Temper } from './rivals';
import type { Person, Result, Sim } from './sim';
import { knownGang } from './unlocks';

/**
 * Selling by hand on a gang's corner. They hear of it from one of their own who sees it, at once, or from a buyer who talks, later.
 * It builds a step at a time: a warning, then they want a cut, then they come for the player. A pass, a cut or a truce keeps them off.
 */
export const POACH = {
  /** Days at the start of a game when it never goes past a warning. */ grace: 5,
  /** How often a stranger talks, how often at most, and how much more for each sale on that turf today. */ talk: 0.06, most: 0.75, busy: 0.15,
  /** Hours from a buyer deciding to talk until it reaches the gang. */ word: [10, 24] as [number, number],
  /** Days without a new offence before they let one step of it go. */ cools: 5,
  /** A week's pass, their share of each sale under a standing cut, what a buyer wants to keep quiet, and what asking around costs. */ pass: 150, days: 7, cut: 0.25, greedy: 0.4, hush: 60, ask: 100,
};
/** The step at which this kind of boss stops talking about it. */
const HURT: Record<Temper, number> = { hothead: 2, proud: 3, greedy: 4, careful: 4 };
export interface Turf { /** How far it has got. */ level: number; /** The day of the last step. */ step: number; /** Sales there today. */ sales: number; /** The pass runs until this day. */ pass: number; /** The player gives them a share. */ cut: boolean; /** Who talked last, and whether the player has found out. */ talker: number; told: boolean; /** Their end of a collection, still owed. */ due?: number }
export interface Pending { who: number; gang: Gang; at: number; /** What they thought of the player then. */ rel: number; /** It was a collection, not a sale. */ job?: Collection }
/** A debt collected on their corner: how many steps it counts for, and what they would take to square it. */
export interface Collection { weight: number; due: number; /** The shop pays them, so no arrangement covers it. */ client?: boolean }
export interface Poach { gangs: Turf[]; pending: Pending[]; /** Shops paying the player on a gang's ground, and shops whose arrangement the player knows. See squeeze.ts. */ won?: number[]; known?: number[]; door?: { lot: number; gang: Gang; step: 'demand' | 'violent' } }
const blank = (): Turf => ({ level: 0, step: -9, sales: 0, pass: 0, cut: false, talker: -1, told: false });
const ok = (text: string): Result => ({ ok: true, text }), no = (text: string): Result => ({ ok: false, text });
const of = (sim: Sim): Poach => sim.state.x.poach;
export const turfOf = (sim: Sim, g: Gang): Turf => of(sim).gangs[g - 1] ??= blank();
const say = (sim: Sim, text: string, tone: 'good' | 'bad' | 'info' = 'info') => { sim.report(text); sim.say(text, tone); };

/** The gang that counts this corner as theirs, or 0. */
export function turfAt(sim: Sim, corner: number): Gang | 0 {
  const f = sim.control(corner); return f > 0 && !outfitOf(sim, f as Gang).gone && !vassal(sim, f as Gang) ? f as Gang : 0;
}
/** Whether the player may sell there: a pass, a cut, or a truce. */
export const allowed = (sim: Sim, g: Gang) => sim.state.day < turfOf(sim, g).pass || turfOf(sim, g).cut || !!(dealWith(sim, g, 'peace') ?? dealWith(sim, g, 'pact'));

// ---------- who would talk ----------
export type Tie = 'kin' | 'hurt' | null;
export type Nature = 'loose' | 'keen' | 'close' | null;
export const luck = (sim: Sim, p: Person, salt: number) => new Rng(sim.state.seed ^ Math.imul(p.look + 1, 2654435761) ^ salt).next();
/** What a buyer is to a gang: somebody of theirs they are close to, or somebody they have done wrong by. */
export function tieTo(sim: Sim, p: Person, g: Gang): Tie {
  const o = outfitOf(sim, g), link = p.links.find(l => o.members.some(m => m.who === l.id));
  if (link) return link.good ? 'kin' : 'hurt';
  if (o.members.some(m => sim.state.people[m.who].family === p.family)) return 'kin';
  const n = luck(sim, p, g * 977); return n < 0.12 ? 'kin' : n < 0.22 ? 'hurt' : null;
}
export function natureOf(sim: Sim, p: Person): Nature { const n = luck(sim, p, 5); return n < 0.15 ? 'loose' : n < 0.3 ? 'keen' : n < 0.45 ? 'close' : null; }
/** How likely this buyer is to tell the gang about a sale made to them now. */
export function talkOdds(sim: Sim, p: Person, g: Gang): number {
  const tie = tieTo(sim, p, g), nature = natureOf(sim, p);
  let odds = POACH.talk + (tie === 'kin' ? 0.25 : 0) + (nature === 'loose' ? 0.12 : nature === 'keen' ? 0.08 : 0) + (p.rel < 0 ? 0.2 : 0);
  odds *= (tie === 'hurt' ? 0.15 : 1) * (nature === 'close' ? 0.4 : 1) * (p.rel >= TRUST_TO_FRONT ? 0.15 : p.rel >= TRUST_TO_DEAL ? 0.4 : 1) * (1 + POACH.busy * turfOf(sim, g).sales);
  return Math.min(POACH.most, odds);
}

// ---------- it reaches them ----------
export interface Step { what: 'warned' | 'demand' | 'violent'; text: string }
/** One step further, and no more than one a day. `seen`: one of theirs saw it, rather than hearing of it. */
export function caughtOut(sim: Sim, g: Gang, seen: boolean, job?: Collection): Step | null {
  const x = turfOf(sim, g), o = outfitOf(sim, g), s = sim.state; if (o.gone || vassal(sim, g) || (allowed(sim, g) && !job?.client) || x.step === s.day) return null;
  x.step = s.day; x.level += job?.weight ?? 1;
  if (s.day < POACH.grace) x.level = 1;
  remember(sim, g, job ? (job.client ? 'shookdown' : 'collected') : 'poached');
  const view = opinion(sim, g).total, hurt = HURT[o.temper] + (view >= BOSS.warm ? 1 : 0), deal = (o.temper === 'greedy' || o.temper === 'careful') && view > -15;
  const angry = (n: number) => { s.hostility[g] = clamp(Math.max(s.hostility[g], 0) + n, 0, 100); };
  // Somebody the player holds something over only ever grumbles.
  if (x.level === 1 || quiet(sim, g)) { angry(4); return { what: 'warned', text: `${seen ? '"This is our corner. Take it somewhere else."' : `Word from ${low(sim, g)}: that was their corner you ${job ? (job.client ? 'shook down one of theirs' : 'collected') : 'sold'} on. ${job ? 'Ask first next time' : 'Don\'t do it again'}`}${deal ? ' "Or we can talk about a cut."' : ''}` }; }
  if (x.level < hurt) { angry(10); if (job) x.due = Math.max(x.due ?? 0, job.due); return { what: 'demand', text: job ? `${the(sim, g)} want ${money(x.due!)} out of what you took on their corner. See Rivals` : `${the(sim, g)} want a share of what you sell on their corners, or you off them. See Rivals` }; }
  x.due = 0;
  s.hostility[g] = clamp(Math.max(s.hostility[g] + 20, 70), 0, 100); return { what: 'violent', text: `${the(sim, g)} are done asking. They are coming for you` };
}
/** A buyer has made up their mind to talk. Returns what the player can see of it at the time. */
export function carry(sim: Sim, p: Person, g: Gang, hours: number, job?: Collection): string {
  const x = of(sim), q = x.pending.find(q => q.who === p.id && q.gang === g); if (!q) x.pending.push({ who: p.id, gang: g, at: sim.now() + hours, rel: p.rel, ...(job ? { job } : {}) }); else if (job) { q.job = job; q.rel = p.rel; }
  return tieTo(sim, p, g) === 'kin' ? `${p.first} mentions a cousin who runs with ${knownGang(sim, g) ? low(sim, g) : 'a gang'}` : `${p.first} keeps looking over their shoulder`;
}
export const waiting = (sim: Sim, p: Person) => of(sim).pending.find(q => q.who === p.id);
const drop = (sim: Sim, p: Person) => { of(sim).pending = of(sim).pending.filter(q => q.who !== p.id); };
export function hush(sim: Sim, p: Person): Result {
  if (!waiting(sim, p)) return no('There is nothing to keep quiet.'); if (sim.state.dirty < POACH.hush) return no(`They want ${money(POACH.hush)}.`);
  sim.state.dirty -= POACH.hush; drop(sim, p); return ok(`${p.first} never saw you.`);
}
/** Frightening them works, unless the gang is family to them. */
export function lean(sim: Sim, p: Person): Result {
  const q = waiting(sim, p); if (!q) return no('There is nothing to keep quiet.');
  const kin = tieTo(sim, p, q.gang) === 'kin'; sim.feel(p, -12, 'You leaned on them');
  if (kin) { q.at = sim.now(); return no(`${p.first} says their people will hear about this.`); }
  drop(sim, p); return ok(`${p.first} won't say a word.`);
}

// ---------- ways around it ----------
export const passPrice = (sim: Sim, g: Gang) => (loyal(sim, g) ? 0 : Math.round(POACH.pass * TEMPERS[outfitOf(sim, g).temper].price) * (turfOf(sim, g).level >= 2 ? 2 : 1));
export const share = (sim: Sim, g: Gang) => (outfitOf(sim, g).temper === 'greedy' ? POACH.greedy : POACH.cut);
/** Why they won't take the player's money, or null. */
export const unwilling = (sim: Sim, g: Gang) => (outfitOf(sim, g).war ? 'You are at war' : opinion(sim, g).total <= -40 ? 'They don\'t want your money' : null);
const settle = (x: Turf) => { x.level = 0; x.due = 0; };
/** Handing over their end of a collection squares it. */
export function payDue(sim: Sim, g: Gang): Result {
  const x = turfOf(sim, g), n = x.due ?? 0; if (!n) return no('You owe them nothing.'); if (sim.state.dirty < n) return no(`They want ${money(n)}.`);
  sim.state.dirty -= n; sim.state.gangCash[g] += n; settle(x); return ok('"We\'re square. Ask next time."');
}
export function buyPass(sim: Sim, g: Gang): Result {
  const why = unwilling(sim, g); if (why) return no(`${why}.`); const n = passPrice(sim, g), x = turfOf(sim, g); if (sim.state.dirty < n) return no(`They want ${money(n)}.`);
  sim.state.dirty -= n; sim.state.gangCash[g] += n; x.pass = sim.state.day + POACH.days; settle(x); return ok(`Sell on their corners for ${POACH.days} days.`);
}
export function toggleCut(sim: Sim, g: Gang): Result {
  const x = turfOf(sim, g); if (x.cut) { x.cut = false; return ok('The arrangement is off.'); }
  const why = unwilling(sim, g); if (why) return no(`${why}.`); x.cut = true; settle(x); return ok(`"${Math.round(share(sim, g) * 100)} out of every hundred. Sell all you like."`);
}
/** Their share of a sale that made `n`. Returns what was handed over. */
export function payCut(sim: Sim, g: Gang, n: number): number {
  if (!turfOf(sim, g).cut) return 0; const cut = Math.min(sim.state.dirty, Math.round(n * share(sim, g))); sim.state.dirty -= cut; sim.state.gangCash[g] += cut; return cut;
}
export function whoTalked(sim: Sim, g: Gang): Result {
  const x = turfOf(sim, g); if (x.talker < 0 || x.told) return no('There is nothing to find out.'); if (sim.state.dirty < POACH.ask) return no(`It takes ${money(POACH.ask)}.`);
  const p = sim.state.people[x.talker]; sim.state.dirty -= POACH.ask; x.told = true; p.met = true; return ok(`It was ${sim.name(p)}.`);
}

function hour(sim: Sim) {
  const x = of(sim), due = x.pending.filter(q => q.at <= sim.now()); if (!due.length) return;
  x.pending = x.pending.filter(q => q.at > sim.now());
  for (const q of due) {
    const p = sim.state.people[q.who];
    // Somebody the player has won over since keeps it to themselves, and somebody who died or joined up is no longer a buyer.
    if (p.job === 'gone' || memberBy(sim, p.id) || p.rel >= q.rel + 5) continue;
    const step = caughtOut(sim, q.gang, false, q.job); if (!step) continue;
    const t = turfOf(sim, q.gang); t.talker = p.id; t.told = false; say(sim, step.text, 'bad');
  }
}
function day(sim: Sim) {
  for (const g of GANGS) {
    const x = turfOf(sim, g); x.sales = 0;
    // Asked for their end and not given it by the next morning: they take it a step further.
    if (x.due && sim.state.day > x.step) { const step = caughtOut(sim, g, false, { weight: 1, due: x.due }); if (step) say(sim, step.text, 'bad'); }
    if (x.level && sim.state.day - x.step >= POACH.cools) { x.level--; x.step = sim.state.day; if (!x.level) x.due = 0; }
  }
}
export const poach = { fresh: (): Poach => ({ gangs: GANGS.map(blank), pending: [] }), hour, day } satisfies Feature<Poach>;
