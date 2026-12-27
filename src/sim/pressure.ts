import { clamp } from '../core/rng';
import { CREW, arrest, fought, learn, memberOf, wound } from './crew';
import { GANGS, ITEMS, type Gang, type Item } from './data';
import { contraband } from './laws';
import { RIVALS as MOOD } from './options';
import { gradeOf } from './grade';
import { is } from './persona';
import { atPeace, borders, dealWith, low, outfitOf } from './rivals';
import { habit, working } from './schedule';
import type { Biz, Person, Result, Sim } from './sim';
import { seeGang } from './unlocks';
import { bodyOf } from './wellbeing';
import { priceMood } from './pricewar';
import { HABITS, SELL, type Habit, held, kindOf, pitchAt, worked, type Pitch } from './corners';

/**
 * What can go wrong on a corner, and what helps: police sweeps and a lookout who whistles, gangs who push in and guards or a
 * deal that keep them off, and sellers who keep some of the money. It also says what the gangs sell on corners of their own.
 * All of it takes money away. Nothing here makes a corner earn more. The selling itself is in src/sim/corners.ts.
 */
export const RISK = {
  /** Odds of a sweep in an hour of selling: on a quiet day, and what the highest heat adds. Goods lost to one, odds of an arrest, and hours the seller stays away. They take half the day's money too. */ quiet: 0.006, sweep: 0.012, grab: 8, taken: 0.15, hide: 2,
  /** How many of the ordinary stops the best lookout prevents. A worse one prevents fewer, see grade.ts. */ eyes: 0.65,
  /** Odds each day that one gang next door pushes in, when it neither likes nor hates the player, and how much of that the best guard puts off. */ push: 0.07, watched: 0.75,
  /** What is left of the trade with a rival on the corner, and the turf it gives them each day. */ left: 0.6, turf: 2.5,
  /** Odds each day that one guard chases them off, that they lose interest, and, after some days with nobody in their way, that they beat up the seller. */ drive: 0.4, bored: 0.05, patience: 3, beat: 0.35, hurt: [15, 35] as const,
  /** Hours a gang that pushed in waits for a sit-down. */ talk: 72,
  /** Odds each day that a seller who doesn't care about the player starts to skim, the trust at which nobody does, and the share they keep. */ skim: 0.05, loyal: 60, share: 0.15,
  /** Days before the takings start to look light, days somebody stays honest after a warning, and how much of the money comes back. */ light: 2, sorry: 12, back: 0.5,
  /** How far a gang's own corner turns, out of 100, and how much of that in a day. */ theirs: 60, turns: 6,
};
export interface Press { gang: Gang; /** The day it began. */ since: number }
export interface Skim { on: boolean; /** What they have kept so far. */ kept: number; /** The day they started, or may start again. */ day: number; /** The player was told the takings look light, and has caught them at it. */ told: boolean; caught: boolean }
/** Police going over a corner, for the street to show. */
export interface Sweep { corner: number; at: number; warned: boolean }

const ok = (text: string): Result => ({ ok: true, text }), no = (text: string): Result => ({ ok: false, text });
const of = (sim: Sim) => sim.state.x.corners, nameOf = (sim: Sim, corner: number) => sim.city.corners[corner].name;

// ---------- lookouts ----------
/** Whoever is posted on a corner to keep a lookout, on their shift or not. */
export function lookoutAt(sim: Sim, corner: number): Person | undefined { const w = of(sim)?.looks[corner], p = w && sim.state.people[w.who]; return p && p.crew === 'guard' && p.post === w.post ? p : undefined; }
/** The corner a guard keeps watch on, or -1. They don't guard the door while they do. */
export function watching(sim: Sim, p: Person) { const l = of(sim)?.looks; if (l) for (const c in l) if (l[c].who === p.id && l[c].post === p.post) return +c; return -1; }
/** The lookout who would see trouble coming: one here or a corner away, at work. */
export const watchFor = (sim: Sim, corner: number) => [corner, ...sim.city.corners[corner].adj].map(c => lookoutAt(sim, c)).filter((p): p is Person => !!p && working(sim, p)).sort((a, b) => gradeOf(sim, b) - gradeOf(sim, a))[0];
/** How much of the trouble a lookout sees coming, from 0 with nobody there. */
export const sharp = (sim: Sim, corner: number) => { const w = watchFor(sim, corner); return w ? gradeOf(sim, w) : 0; };
export function postLookout(sim: Sim, corner: number, p: Person): Result {
  if (sim.control(corner) !== 0) return no('You don\'t hold that corner.'); if (p.crew !== 'guard') return no(`${p.first} is not a guard.`);
  const l = of(sim).looks, was = watching(sim, p); if (was >= 0) delete l[was]; l[corner] = { who: p.id, post: p.post };
  return ok(`${p.first} keeps a lookout on ${nameOf(sim, corner)}, and sees what comes to the corners next to it.`);
}
export function callOff(sim: Sim, corner: number): Result { const p = lookoutAt(sim, corner); delete of(sim).looks[corner]; return p ? ok(`${p.first} goes back to guarding ${sim.lotName(p.post)}.`) : no('Nobody is watching there.'); }
/** Everybody who would stand up to a gang here: the lookout, and guards at the player's places on the corner. */
export const muscle = (sim: Sim, corner: number): Person[] => { const w = lookoutAt(sim, corner); return [...(w && working(sim, w) ? [w] : []), ...sim.owned().filter(b => sim.lot(b).corner === corner).flatMap(b => sim.guards(b))]; };

// ---------- police ----------
/** How often police get to stop a seller, against one nobody watches out for. */
export const seen = (sim: Sim, corner: number) => 1 - RISK.eyes * sharp(sim, corner);
/** Odds that police sweep a corner in an hour of selling there. */
export const sweepOdds = (heat: number) => RISK.quiet + (heat / 100) * RISK.sweep;
/** Police go over the corner. With a lookout the seller is gone before they arrive. True if that ends the hour's trade. */
export function sweep(sim: Sim, corner: number, q: Pitch, p: Person, from: Biz, stock: { item: Item; n: number }[]): boolean {
  const s = sim.state, hot = stock.filter(o => contraband(sim, o.item)); if (!hot.length || !sim.rng.chance(sweepOdds(s.heat[sim.city.corners[corner].district]))) return false;
  const eyes = watchFor(sim, corner), w = eyes && sim.rng.chance(gradeOf(sim, eyes)) ? eyes : undefined; of(sim).raid = { corner, at: sim.now(), warned: !!w }; q.hide = sim.now() + RISK.hide; sim.bump('sweeps');
  if (w) { sim.bump('dodged'); learn(sim, w, CREW.learn.shift, 'shifts'); sim.say(`Police swept ${nameOf(sim, corner)}. ${w.first} whistled, and ${p.first} was gone in time`, 'good'); return true; }
  let left = RISK.grab, lost = 0; for (const o of hot) { const n = Math.min(left, o.n); from.store[o.item] -= n; left -= n; lost += n; }
  // The money they have on them goes too: what they took today and have not lost already.
  const cash = Math.min(s.dirty, Math.round((q.today.took - (q.today.gone ?? 0)) / 2)); s.dirty -= cash; q.today.gone = q.today.took;
  sim.say(`Police swept ${nameOf(sim, corner)} and took ${lost} ${hot.length > 1 ? 'goods' : ITEMS[hot[0].item].name.toLowerCase()} and $${cash} off ${p.first}. ${eyes ? `${eyes.first} missed them coming` : 'A lookout would have seen them coming'}`, 'bad'); sim.bump('sweptGoods', lost); sim.bump('sweptCash', cash);
  if (sim.rng.chance(RISK.taken)) arrest(sim, p); return true;
}

// ---------- gangs pushing in ----------
export const pressAt = (sim: Sim, corner: number): Press | undefined => of(sim)?.press[corner];
/** What is left of the trade on a corner while somebody else sells there too. */
export const squeeze = (sim: Sim, corner: number) => (pressAt(sim, corner) ? RISK.left : 1);
/** A deal keeps them away, and so does having nobody left. */
const barred = (sim: Sim, g: Gang) => !!outfitOf(sim, g).gone || atPeace(sim, g) || !!dealWith(sim, g, 'turf');
/** Odds each day that a gang pushes in on a corner that is being worked. */
export function pushOdds(sim: Sim, corner: number, g: Gang) {
  if (barred(sim, g) || !borders(sim, corner, g)) return 0;
  return RISK.push * (0.5 + sim.state.hostility[g] / 50) * MOOD[sim.options.rivals].push * priceMood(sim, g) * (1 - RISK.watched * Math.max(0, ...muscle(sim, corner).map(p => gradeOf(sim, p))));
}
/** A gang puts a seller of its own on the player's corner. Most of them would also talk about it. */
export function pushIn(sim: Sim, corner: number, g: Gang) {
  const o = outfitOf(sim, g); of(sim).press[corner] = { gang: g, since: sim.state.day }; seeGang(sim, g, false); sim.bump('pushed');
  if (!o.war && o.temper !== 'hothead' && !o.wants && sim.state.x.rivals.talk?.gang !== g) o.wants = { kind: 'turf', against: 0, until: sim.now() + RISK.talk };
  sim.say(`${sim.factionName(g)} started selling on ${nameOf(sim, corner)}, right next to your seller`, 'bad');
}
/** They are gone from the corner, for whatever reason. */
export function pushOut(sim: Sim, corner: number, how: string) { const q = pressAt(sim, corner); if (!q) return; delete of(sim).press[corner]; sim.bump('seenOff'); sim.say(`${sim.factionName(q.gang)} left ${nameOf(sim, corner)}. ${how}`, 'good'); }
function dayOfPress(sim: Sim, corner: number) {
  const q = pressAt(sim, corner);
  if (!q) { for (const g of GANGS) { const n = pushOdds(sim, corner, g); if (n > 0 && sim.rng.chance(n)) { pushIn(sim, corner, g); return; } } return; }
  const guards = muscle(sim, corner).slice(0, 3);
  if (guards.length) {
    const won = sim.rng.chance(1 - guards.reduce((n, p) => n * (1 - clamp(RISK.drive * sim.bend('fight', p) * (gradeOf(sim, p) / 0.7), 0, 0.8)), 1)); if (won) { fought(sim, guards, true, nameOf(sim, corner)); pushOut(sim, corner, `${guards[0].first} saw them off`); }
    else if (sim.rng.chance(0.3)) fought(sim, guards.slice(0, 1), false, nameOf(sim, corner)); return;
  }
  if (sim.rng.chance(RISK.bored)) { pushOut(sim, corner, 'They lost interest'); return; }
  const seller = sim.state.people[pitchAt(sim, corner)!.who]; if (sim.state.day - q.since >= RISK.patience && sim.rng.chance(RISK.beat)) { sim.say(`${sim.factionName(q.gang)} beat up ${seller.first} on ${nameOf(sim, corner)}. Post a guard there, or sit down with them`, 'bad'); wound(sim, seller, sim.rng.range(...RISK.hurt), `by ${low(sim, q.gang)}`); }
}

// ---------- sellers who skim ----------
/** Odds each day that a seller starts to keep some of the money. Nobody loyal does. */
export function skimOdds(sim: Sim, p: Person) {
  return RISK.skim * clamp(1 - p.rel / RISK.loyal, 0, 1.4) * (is(p, 'greedy') ? 2 : 1) * (is(p, 'crooked') ? 1.8 : 1) * (is(p, 'loyal') ? 0.3 : 1) * (is(p, 'upright') ? 0.2 : 1) * (bodyOf(sim, p).waiting ? 1.8 : 1) * (1 - 0.25 * Math.min(3, memberOf(sim, p).skills.solid ?? 0));
}
/** What the seller keeps of a sale without saying so. */
export function skimmed(sim: Sim, q: Pitch, took: number) { if (!q.skim?.on) return 0; const n = Math.round(took * RISK.share); q.skim.kept += n; sim.bump('skimmed', n); return n; }
function dayOfSkim(sim: Sim, corner: number, q: Pitch) {
  const { day } = sim.state, p = sim.state.people[q.who];
  if (q.skim?.on) { if (!q.skim.told && q.skim.kept > 0 && day - q.skim.day >= RISK.light) { q.skim.told = true; sim.say(`The money from ${nameOf(sim, corner)} looks a little light. You could check ${p.first}'s count`, 'bad'); } return; }
  if (q.today.took > 0 && day >= (q.skim?.day ?? 0) && sim.rng.chance(skimOdds(sim, p))) q.skim = { on: true, kept: 0, day, told: false, caught: false };
}
/** Goes over the seller's takings. Somebody honest minds being asked. */
export function checkCount(sim: Sim, corner: number): Result {
  const q = pitchAt(sim, corner); if (!q) return no('Nobody sells there.'); const p = sim.state.people[q.who]; if (q.counted === sim.state.day) return no('You did that today.');
  q.counted = sim.state.day; sim.bump('counts');
  if (!q.skim?.on || q.skim.kept < 1) { sim.feel(p, -2, 'You went through their takings', false); return ok(`It adds up to the dollar. ${p.first} didn't like being asked.`); }
  q.skim.caught = true; return ok(`It doesn't add up. ${p.first} has kept about $${q.skim.kept} for themselves.`);
}
/** Half of it back, and they behave for a while. */
export function warnSeller(sim: Sim, corner: number): Result {
  const q = pitchAt(sim, corner), k = q?.skim; if (!q || !k?.caught) return no('There is nothing to warn them about.');
  const p = sim.state.people[q.who], back = Math.round(k.kept * RISK.back); sim.state.dirty += back; q.skim = { on: false, kept: 0, day: sim.state.day + RISK.sorry, told: false, caught: false }; sim.feel(p, -4, 'You caught them skimming', false);
  return ok(`${p.first} hands back $${back} and swears it won't happen again.`);
}

// ---------- the gangs' own corners ----------
/** What a gang sells on its corners. It never changes. */
export const wareOf = (sim: Sim, g: Gang): Habit => HABITS[(Math.floor(habit(sim.state.seed, 77) * 3) + g) % 3];
/** The gang that sells on a corner: one that holds it and has a shop there. */
export function gangOn(sim: Sim, corner: number): Gang | 0 {
  const f = sim.control(corner); if (f <= 0 || !(GANGS as readonly number[]).includes(f) || outfitOf(sim, f as Gang)?.gone) return 0;
  return sim.state.biz.some(b => b.faction === f && b.status !== 'shut' && !sim.offline(b) && sim.lot(b).corner === corner) ? (f as Gang) : 0;
}
export const theirCorners = (sim: Sim, g: Gang) => sim.city.corners.filter(c => c.adj.length && gangOn(sim, c.id) === g).map(c => c.id);
/** How well a gang's goods suit a corner, as for the player's. */
export const suits = (sim: Sim, corner: number, g: Gang) => SELL[wareOf(sim, g)].fits[kindOf(sim, corner)];

// ---------- time ----------
/** A deal that was made, or a gang that fell, ends it at once. */
export function hourOfRisk(sim: Sim) {
  const x = of(sim), mine = new Set(held(sim));
  for (const k of Object.keys(x.looks)) if (!lookoutAt(sim, +k) || !mine.has(+k)) delete x.looks[+k];
  for (const k of Object.keys(x.press)) { const c = +k; if (!pitchAt(sim, c)) delete x.press[c]; else if (barred(sim, x.press[c].gang)) pushOut(sim, c, 'You have a deal, and they keep to it'); }
}
export function dayOfRisk(sim: Sim) { for (const c of worked(sim)) { dayOfSkim(sim, c, pitchAt(sim, c)!); dayOfPress(sim, c); } }
/** What police cost on an ordinary hour, for the estimate: goods lost, arrests and hours away. */
export const sweepCost = (sim: Sim, corner: number, heat: number, out: number) => { const n = sweepOdds(heat) * out, miss = 1 - sharp(sim, corner); return { odds: n, lost: n * miss * RISK.grab, held: n * miss * RISK.taken, caught: n * miss }; };
