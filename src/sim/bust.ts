import { money } from '../core/money';
import { Rng, dist2 } from '../core/rng';
import { lotOf, lotPoint, type BizKind } from '../world/city';
import { cellarClub } from '../world/interior';
import { noteForensics } from './detective';
import { markCrimeScene, noteMajorIncident } from './infra';
import { BREAKING, CLUB_PIECES, breakAll, brokenAt, marked } from './breaking';
import { TRUST_TO_DEAL } from './data';
import type { Feature } from './features';
import { clubSpots, spotName } from './nightlife';
import { is } from './persona';
import { SHOPFIT, equipmentOf, smashable } from './shopfit';
import type { Person, Result, Sim } from './sim';
import { keepsClean } from './straight';

/**
 * "Bust up" jobs: somebody pays to have a business or club wrecked (by dollar damage across fixtures, stock crates,
 * cameras/alarms, or club/gambling gear). The breaking itself is in breaking.ts and shopfit.ts; a job watches damage.
 */
export const BUST = {
  /** Trust & debt collections needed; hothead NPCs ask much sooner and more often. */
  trust: 18, collections: 2, hotTrust: 10, hotCollections: 1,
  hours: 48, pay: [210, 320] as [number, number], most: 2, rest: 4, hotRest: 2,
  /** How long an offer stays the same. */ stands: 3, far: 280,
  /** Trust won with the giver, lost by missing it, and what is left of the pay if somebody got hurt. */ thanks: 8, missed: 6, hurt: 0.5,
};
const WHY = ['They owe me and laugh about it.', 'They have been stealing my customers.', 'They threw me out in front of everybody.', 'They sold me junk and will not give the money back.', 'They said things about my family.', 'Their people disrespected me at the door.'];
export interface Bust {
  id: number; giver: number; lot: number; why: number; pay: number; due: number; done: boolean;
  /** Somebody in there got hurt. */ hurt?: boolean;
  /** Dollar damage inflicted so far and target threshold. */ damage?: number; need?: number;
  /** Whether the target is an NPC club/speakeasy rather than a street shop. */ kind?: 'shop' | 'club';
}
export interface Busts { jobs: Bust[]; next: number; rest: Record<number, number>; /** Debts collected for each person. Missing in older saves. */ collected?: Record<number, number> }

const ok = (text: string): Result => ({ ok: true, text }), no = (text: string): Result => ({ ok: false, text });
const of = (sim: Sim): Busts => sim.state.x.bust;
export const collectionsFor = (sim: Sim, p: Person) => of(sim).collected?.[p.id] ?? 0;
const needTrust = (p: Person) => (is(p, 'hothead') ? BUST.hotTrust : BUST.trust);
const needCols = (p: Person) => (is(p, 'hothead') ? BUST.hotCollections : BUST.collections);
/** Somebody friendly who has not yet seen enough of the player's collecting asks for it more often, so the way to their bigger grudges is not left to luck. */
export const needsCollector = (sim: Sim, p: Person) => p.rel >= Math.min(TRUST_TO_DEAL, needTrust(p)) && collectionsFor(sim, p) < needCols(p);
export function noteCollection(sim: Sim, p: Person) { (of(sim).collected ??= {})[p.id] = collectionsFor(sim, p) + 1; }
export const bustFrom = (sim: Sim, p: Person) => of(sim).jobs.find(j => j.giver === p.id);
export const hoursFor = (sim: Sim, j: Bust) => Math.max(0, Math.round(j.due - sim.now()));
const bustName = (sim: Sim, j: Bust) => (j.kind === 'club' ? spotName(sim, sim.city.lots[lotOf(j.lot)]) : sim.lotName(j.lot));
const bustNeed = (j: Bust) => j.need ?? 500;
/** What can be smashed at a target, in words. */
export function targetsAt(sim: Sim, lot: number) {
  const b = sim.bizAt(lot);
  if (b) return `${equipmentOf(sim.kind(b) as BizKind).map(q => q.name).join(', ')}, backroom stock or security`;
  return CLUB_PIECES.map(q => q.name).join(' or ');
}
export function bustText(sim: Sim, j: Bust) {
  const g = sim.state.people[j.giver], name = bustName(sim, j);
  if (j.done) return `Tell ${g.first} that ${name} is wrecked`;
  const dmg = Math.round(j.damage ?? 0), need = bustNeed(j);
  const where = j.kind === 'club' ? `${name} (${sim.directions(lotOf(j.lot))})` : sim.directions(j.lot);
  return `Bust up ${where} for ${g.first}: do ${money(need)} in damage (${money(dmg)}/${money(need)})`;
}
export const bustWhy = (j: Bust) => WHY[j.why % WHY.length];
const targetValid = (sim: Sim, j: Bust) => (j.kind === 'club' ? sim.bizAt(j.lot)?.faction !== 0 : !!smashable(sim, j.lot));

/** The job somebody has in mind, or why they have none. Nothing is taken yet, and asking again gets the same one. */
export function offerBust(sim: Sim, p: Person): Bust | string {
  const s = sim.state, x = of(sim);
  if (bustFrom(sim, p)) return 'You already have a job like that from them.';
  if (p.job === 'gang' || p.job === 'gone' || p.crew || keepsClean(sim, p)) return `${p.first} has nothing for you.`;
  const reqTrust = needTrust(p), reqCols = needCols(p);
  if (p.rel < reqTrust) return `Needs ${reqTrust} trust`;
  if (collectionsFor(sim, p) < reqCols) return `Collect ${reqCols - collectionsFor(sim, p)} more of their debts first`;
  if ((x.rest[p.id] ?? 0) > s.day) return `Ask again in ${x.rest[p.id] - s.day} days`;
  if (x.jobs.length >= BUST.most) return 'You have enough on your plate';
  const here = lotPoint(sim.city.lots[lotOf(p.lot)], 0), maxD2 = (is(p, 'hothead') ? BUST.far * 1.2 : BUST.far) ** 2;
  const targets: { lot: number; kind: 'shop' | 'club'; need: number; rival: boolean }[] = [];
  for (const b of s.biz) {
    if (b.faction === 0 || b.owner === p.id || b.lot === lotOf(p.lot) || !smashable(sim, b.lot) || marked(sim, 'shop', b.lot) || x.jobs.some(j => j.lot === b.lot)) continue;
    const q = lotPoint(sim.city.lots[b.lot], 0);
    if (dist2(q.x, q.z, here.x, here.z) >= maxD2) continue;
    const sum = equipmentOf(sim.kind(b) as BizKind).reduce((n, e) => n + e.cost, 0);
    targets.push({ lot: b.lot, kind: 'shop', need: Math.max(360, Math.round((sum * 0.75) / 10) * 10), rival: b.faction > 0 });
  }
  for (const l of clubSpots(sim)) {
    const place = cellarClub(l.id);
    if (sim.bizAt(place)?.faction === 0 || marked(sim, 'club', place) || x.jobs.some(j => j.lot === place)) continue;
    const q = lotPoint(l, 0);
    if (dist2(q.x, q.z, here.x, here.z) >= maxD2) continue;
    targets.push({ lot: place, kind: 'club', need: 500, rival: false });
  }
  if (!targets.length) return 'Nothing right now';
  const rng = new Rng(Math.imul(s.seed ^ Math.imul(p.id + 11, 0x9e3779b1), 31) + Math.floor((s.day + p.id) / BUST.stands) * 6091);
  const pick = rng.pick(targets);
  const mult = (pick.rival ? 1.35 : pick.kind === 'club' ? 1.2 : 1) * sim.bend('job', p, lotOf(pick.lot));
  return {
    id: 0, giver: p.id, lot: pick.lot, why: rng.int(0, WHY.length - 1),
    pay: Math.round((rng.int(...BUST.pay) * mult) / 10) * 10,
    due: sim.now() + BUST.hours, done: false, damage: 0, need: pick.need, kind: pick.kind,
  };
}
export function takeBust(sim: Sim, p: Person): Result {
  const j = offerBust(sim, p); if (typeof j === 'string') return no(j);
  const x = of(sim); j.id = x.next++; x.jobs.push(j); return ok(`${bustText(sim, j)}.`);
}
function end(sim: Sim, j: Bust) {
  const x = of(sim), g = sim.state.people[j.giver];
  x.jobs = x.jobs.filter(q => q !== j);
  x.rest[j.giver] = sim.state.day + (g && is(g, 'hothead') ? BUST.hotRest : BUST.rest);
}
/** Marks a job done once enough damage is inflicted (or legacy 2 pieces broken), whoever did it. */
export function checkBusts(sim: Sim): Bust[] {
  return of(sim).jobs.filter(j => {
    if (j.done) return false;
    const hit = (j.damage ?? 0) >= bustNeed(j) || (j.kind === 'club' ? brokenAt(sim, 'club', j.lot) >= 2 : brokenAt(sim, 'shop', j.lot) >= 2);
    return hit;
  }).map(j => ((j.done = true), j));
}
/** Pays out a finished job. `share` is what the player keeps when somebody else did the work. */
export function claimBust(sim: Sim, j: Bust, share = 1): Result {
  if (!j.done || !of(sim).jobs.includes(j)) return no('Not done yet.');
  const g = sim.state.people[j.giver], n = Math.round(j.pay * (j.hurt ? BUST.hurt : 1) * share);
  sim.state.dirty += n; sim.bump('earned', n); sim.bump('jobs'); sim.bump('busts'); sim.feel(g, j.hurt ? 2 : share < 1 ? BUST.thanks / 2 : BUST.thanks, 'You did a job for them'); end(sim, j);
  return ok(j.hurt ? `"I said the place, not people." ${g.first} pays ${money(n)}.` : `${g.first} pays you ${money(n)}${is(g, 'hothead') ? ', grinning' : ''}.`);
}
/** A corner crew does the breaking. Returns what the player hears, or null when there was nothing left to do. */
export function crewBust(sim: Sim, id: number, share: number): string | null {
  const j = of(sim).jobs.find(q => q.id === id); if (!j || !targetValid(sim, j)) return null;
  const name = bustName(sim, j), site = j.kind === 'club' ? 'club' : 'shop';
  breakAll(sim, site, j.lot, 'crew'); sim.crime(sim.district(lotOf(j.lot)), BREAKING.more);
  markCrimeScene(sim, j.lot, 12); noteForensics(sim, sim.district(lotOf(j.lot)), 4); noteMajorIncident(sim, 'damage', 3, j.lot);
  const b = site === 'shop' ? smashable(sim, j.lot) : null;
  if (b && b.owner >= 0 && sim.rng.chance(SHOPFIT.traced)) sim.feel(sim.state.people[b.owner], SHOPFIT.blamed, 'You sent people to smash up their place');
  j.damage = bustNeed(j); j.done = true; return `${name} got busted up. ${claimBust(sim, j, share).text}`;
}
function hourly(sim: Sim) {
  checkBusts(sim);
  for (const j of [...of(sim).jobs]) {
    if (j.done) continue;
    if (!targetValid(sim, j)) { sim.say(`${sim.name(sim.state.people[j.giver])} no longer needs ${bustName(sim, j)} dealt with.`); end(sim, j); }
    else if (sim.now() > j.due) { sim.say(`Too late: ${bustText(sim, j).toLowerCase()}`, 'bad'); sim.feel(sim.state.people[j.giver], -BUST.missed, 'You let them down'); end(sim, j); }
  }
}
export const bust = { fresh: (): Busts => ({ jobs: [], next: 1, rest: {} }), hour: hourly } satisfies Feature<Busts>;
