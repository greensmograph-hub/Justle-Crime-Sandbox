import { money } from '../core/money';
import { Rng, dist2 } from '../core/rng';
import { lotOf, lotPoint, type BizKind } from '../world/city';
import { BREAKING, breakAll, brokenAt, marked } from './breaking';
import { TRUST_TO_DEAL } from './data';
import type { Feature } from './features';
import { is } from './persona';
import { SHOPFIT, equipmentOf, smashable } from './shopfit';
import type { Person, Result, Sim } from './sim';
import { keepsClean } from './straight';

/**
 * "Bust up" jobs: somebody pays to have a business's equipment destroyed. The breaking itself is in breaking.ts and
 * shopfit.ts; a job only watches for it. The player does it, or sends a corner crew (see rough.ts).
 */
export const BUST = {
  /** Only somebody the player has collected debts for, this many times, and who trusts them this much. */
  trust: 20, collections: 3, hours: 48, pay: [190, 290] as [number, number], most: 2, rest: 4, /** How long an offer stays the same. */ stands: 3, far: 260,
  /** Trust won with the giver, lost by missing it, and what is left of the pay if somebody got hurt. */ thanks: 8, missed: 6, hurt: 0.5,
};
const WHY = ['They owe me and laugh about it.', 'They have been stealing my customers.', 'They threw me out in front of everybody.', 'They sold me junk and will not give the money back.', 'They said things about my family.'];
export interface Bust { id: number; giver: number; lot: number; why: number; pay: number; due: number; done: boolean; /** Somebody in there got hurt. */ hurt?: boolean }
export interface Busts { jobs: Bust[]; next: number; rest: Record<number, number>; /** Debts collected for each person. Missing in older saves. */ collected?: Record<number, number> }

const ok = (text: string): Result => ({ ok: true, text }), no = (text: string): Result => ({ ok: false, text });
const of = (sim: Sim): Busts => sim.state.x.bust;
export const collectionsFor = (sim: Sim, p: Person) => of(sim).collected?.[p.id] ?? 0;
/** Somebody friendly who has not yet seen enough of the player's collecting asks for it more often, so the way to their bigger grudges is not left to luck. */
export const needsCollector = (sim: Sim, p: Person) => p.rel >= TRUST_TO_DEAL && collectionsFor(sim, p) < BUST.collections;
export function noteCollection(sim: Sim, p: Person) { (of(sim).collected ??= {})[p.id] = collectionsFor(sim, p) + 1; }
export const bustFrom = (sim: Sim, p: Person) => of(sim).jobs.find(j => j.giver === p.id);
export const hoursFor = (sim: Sim, j: Bust) => Math.max(0, Math.round(j.due - sim.now()));
/** The two things to smash there, in words. */
export function targetsAt(sim: Sim, lot: number) { const b = sim.bizAt(lot); return b ? equipmentOf(sim.kind(b) as BizKind).map(q => q.name).join(' and the ') : 'equipment'; }
export function bustText(sim: Sim, j: Bust) {
  const g = sim.state.people[j.giver];
  return j.done ? `Tell ${g.first} that ${sim.lotName(j.lot)} is wrecked` : `Bust up ${sim.directions(j.lot)} for ${g.first}: smash the ${targetsAt(sim, j.lot)}`;
}
export const bustWhy = (j: Bust) => WHY[j.why];
/** The job somebody has in mind, or why they have none. Nothing is taken yet, and asking again gets the same one. */
export function offerBust(sim: Sim, p: Person): Bust | string {
  const s = sim.state, x = of(sim);
  if (bustFrom(sim, p)) return 'You already have a job like that from them.';
  if (p.job === 'gang' || p.job === 'gone' || p.crew || keepsClean(sim, p)) return `${p.first} has nothing for you.`;
  if (p.rel < BUST.trust) return `Needs ${BUST.trust} trust`;
  if (collectionsFor(sim, p) < BUST.collections) return `Collect ${BUST.collections - collectionsFor(sim, p)} more of their debts first`;
  if ((x.rest[p.id] ?? 0) > s.day) return `Ask again in ${x.rest[p.id] - s.day} days`;
  if (x.jobs.length >= BUST.most) return 'You have enough on your plate';
  const here = lotPoint(sim.city.lots[lotOf(p.lot)], 0), near = s.biz.filter(b => {
    if (b.faction !== -1 || b.owner === p.id || b.lot === lotOf(p.lot) || !smashable(sim, b.lot) || marked(sim, 'shop', b.lot) || x.jobs.some(j => j.lot === b.lot)) return false;
    const q = lotPoint(sim.city.lots[b.lot], 0); return dist2(q.x, q.z, here.x, here.z) < BUST.far ** 2;
  });
  if (!near.length) return 'Nothing right now';
  const rng = new Rng(Math.imul(s.seed ^ Math.imul(p.id + 11, 0x9e3779b1), 31) + Math.floor((s.day + p.id) / BUST.stands) * 6091), target = rng.pick(near);
  return { id: 0, giver: p.id, lot: target.lot, why: rng.int(0, WHY.length - 1), pay: Math.round((rng.int(...BUST.pay) * sim.bend('job', p, target.lot)) / 10) * 10, due: sim.now() + BUST.hours, done: false };
}
export function takeBust(sim: Sim, p: Person): Result {
  const j = offerBust(sim, p); if (typeof j === 'string') return no(j);
  const x = of(sim); j.id = x.next++; x.jobs.push(j); return ok(`${bustText(sim, j)}.`);
}
function end(sim: Sim, j: Bust) { const x = of(sim); x.jobs = x.jobs.filter(q => q !== j); x.rest[j.giver] = sim.state.day + BUST.rest; }
/** Marks a job done once everything there is destroyed, whoever did it. Returns the jobs that have just been finished. */
export function checkBusts(sim: Sim): Bust[] {
  return of(sim).jobs.filter(j => !j.done && brokenAt(sim, 'shop', j.lot) >= 2).map(j => ((j.done = true), j));
}
/** Pays out a finished job. `share` is what the player keeps when somebody else did the work. */
export function claimBust(sim: Sim, j: Bust, share = 1): Result {
  if (!j.done || !of(sim).jobs.includes(j)) return no('Not done yet.');
  const g = sim.state.people[j.giver], n = Math.round(j.pay * (j.hurt ? BUST.hurt : 1) * share);
  sim.state.dirty += n; sim.bump('earned', n); sim.bump('jobs'); sim.bump('busts'); sim.feel(g, j.hurt ? 2 : share < 1 ? BUST.thanks / 2 : BUST.thanks, 'You did a job for them'); end(sim, j);
  return ok(j.hurt ? `"I said the furniture, not people." ${g.first} pays ${money(n)}.` : `${g.first} pays you ${money(n)}${is(g, 'hothead') ? ', grinning' : ''}.`);
}
/** A corner crew does the breaking. Returns what the player hears, or null when there was nothing left to do. */
export function crewBust(sim: Sim, id: number, share: number): string | null {
  const j = of(sim).jobs.find(q => q.id === id), b = j && smashable(sim, j.lot); if (!j || !b) return null;
  const name = sim.lotName(j.lot), owner = sim.state.people[b.owner];
  breakAll(sim, 'shop', j.lot, 'crew'); sim.crime(sim.district(j.lot), BREAKING.more);
  if (sim.rng.chance(SHOPFIT.traced)) sim.feel(owner, SHOPFIT.blamed, 'You sent people to smash up their place');
  j.done = true; return `${name} got busted up. ${claimBust(sim, j, share).text}`;
}
function hourly(sim: Sim) {
  checkBusts(sim);
  for (const j of [...of(sim).jobs]) {
    if (j.done) continue;
    if (!smashable(sim, j.lot)) { sim.say(`${sim.name(sim.state.people[j.giver])} no longer needs ${sim.lotName(j.lot)} dealt with.`); end(sim, j); }
    else if (sim.now() > j.due) { sim.say(`Too late: ${bustText(sim, j).toLowerCase()}`, 'bad'); sim.feel(sim.state.people[j.giver], -BUST.missed, 'You let them down'); end(sim, j); }
  }
}
export const bust = { fresh: (): Busts => ({ jobs: [], next: 1, rest: {} }), hour: hourly } satisfies Feature<Busts>;
