import { money } from '../core/money';
import { Rng, clamp, hashSeed } from '../core/rng';
import { makeNamer } from '../world/names';
import { loseCash } from './cash';
import { arrest, wound } from './crew';
import { ITEMS, ITEM_KEYS, GANGS, type Gang } from './data';
import { bumpGangFed, evidence, gangFedFile, stageOf } from './feds';
import type { Feature } from './features';
import { activePrinciple, gangOpsOf, knowsGangOps } from './gangops';
import { RACKETS, filesOf, working } from './nemesis';
import { officers, paidOff, raidRival, targetsIn } from './precinct';
import { bossOf, low, outfitOf, person, shopsOf } from './rivals';
import { handsFor, crewsFor, wont } from './scores';
import type { Person, Result, Sim } from './sim';
import { knownGang } from './unlocks';

/**
 * The city's detective: one by default, two or three if the player asks for it. Not the precinct sergeants, who keep their
 * deals (see precinct.ts). A detective comes looking for the player, helps one who runs clean, and leans on one who does
 * not: a warning, then pressure, then whatever their motive says. They can be taken out, and in time somebody replaces them.
 */
export type Motive = 'take' | 'crusader' | 'climber' | 'crew';
export const MOTIVES: Record<Motive, { label: string; note: string; rumor: string; crooked: boolean }> = {
  take: { label: 'On the take', note: 'Names a price, and it rises every time you turn it down', rumor: '"Everybody on this block pays that one something."', crooked: true },
  crusader: { label: 'Crusader', note: 'Cannot be bought, and builds a case that ends in a raid', rumor: '"Turned down an envelope in front of the whole diner. Twice."', crooked: false },
  climber: { label: 'Climber', note: 'Lets you off for a bigger name, and otherwise arrests you', rumor: '"That one checks the paper for their own name."', crooked: false },
  crew: { label: 'Runs their own crew', note: 'Friendly, takes a cut, and offers jobs that may be a setup', rumor: '"Nice as anything. So were the last people who did business with them."', crooked: true },
};
export const MOTIVE_KEYS = Object.keys(MOTIVES) as Motive[];
export const CASE = {
  /** The most there can be at once. Days before a replacement, and the day the first one calls. */ most: 3, replace: 14, hello: 7,
  /** Heat and quiet hours it takes to count as clean. */ heat: 20, quiet: 72,
  /** How much a crime adds to their interest, what high heat adds each day, and what a quiet day takes off. */ crime: 0.5, hot: 40, daily: 6, cool: 6,
  /** Interest at which they warn, press, and drop it again. */ warn: 35, press: 60, ease: 20,
  /** The first day they press, hours they watch, hours a price or an offer stands, and hours a visit lasts. */ from: 9, watch: 48, answer: 24, visit: 48,
  /** A price: a base, more for each place, and more for each refusal. */ price: 400, place: 80, rise: 0.5,
  /** A job from one who runs their own crew: what it pays, and the chance it is a setup. */ job: 600, setup: 0.45,
  /** Share of loose cash and the items a search takes, hours the place stays shut, and hours a theft can still be traced. */ seized: 0.5, haul: 10, shut: 48, trail: 72,
  /** Gang temper at which a complaint is taken up and a warning comes, and days between. */ sore: 25, rest: 7,
  /** What word about a gang is worth, days between, and how much the gang minds. */ info: 200, again: 6, anger: 12,
  /** Trust a local shopkeeper needs before discussing a detective, and max street rumors that count toward proof. */ askTrust: 20, maxRumors: 2,
  /** Pieces of proof that end a crooked one's career (must include at least 1 hard proof). */ proof: 3,
  /** Sending people after one: a corner crew's price and odds, your own people's odds, more for a second, and hours it takes. */ hit: 1500, odds: 0.35, own: 0.3, second: 0.15, hours: 6,
  /** Heat from a detective going down by violence. */ outcry: 45,
};
const CUT: Record<Motive, number> = { take: 0.3, crusader: 0, climber: 0, crew: 0.4 }, PAYS: Record<Motive, number> = { take: 0.6, crusader: 1, climber: 1.5, crew: 0.8 }, EYE: Record<Motive, number> = { take: 1, crusader: 1.25, climber: 1.5, crew: 0.75 };

/** What they are doing about the player. `watch` is pressure; the others are the move their motive makes. */
export interface Move { kind: 'watch' | 'price' | 'name' | 'job'; lot: number; until: number; price: number }
export interface Sleuth {
  id: number; first: string; last: string; look: number; motive: Motive; district: number; rel: number; met: boolean; known: boolean; lean: number;
  /** 0 nothing, 1 they have warned the player, 2 they are on them. */ stage: 0 | 1 | 2; move: Move | null; refused: number;
  /** Waiting outside a place to talk. */ visit: { lot: number; until: number; why: 'hello' | 'theft' | 'warn' } | null;
  /** What has been gathered against them: who said something, and `paid` for money that changed hands. */ proof: string[];
  /** The player's people are on their way. */ hit: { at: number; corner: number; who: number[] } | null;
  /** Rival gang currently paying off this crooked detective (take / crew). */ backedBy?: Gang | 0;
  /** Loud / hard-drug gang this straight detective (crusader / climber) is actively investigating. */ focusGang?: Gang | 0;
}
export interface Theft { lot: number; cash: number; at: number }
export interface Cases {
  /** How many the player wants, or 0 to go by the new game steps. */ count: number; list: Sleuth[]; made: number; /** Surnames there have been, so no two share one. */ used: string[]; /** Days on which a replacement is due. */ due: number[];
  thefts: Theft[]; /** When the player last did something a detective would hear of, in `sim.now()` hours. */ last: number;
  complained: number; told: Record<number, number>; warned: number; /** Partners the player has turned against each other, as "a-b". */ split: string[];
  /** Somebody has a warrant to take the player in. The street acts on it, see game/detective.ts. */ collar: number;
  /** Last day each shopkeeper was asked about a detective. */ asked?: Record<number, number>;
}
const ok = (text: string): Result => ({ ok: true, text }), no = (text: string): Result => ({ ok: false, text });
const of = (sim: Sim): Cases => sim.state.x.detective;
export const nameOfSleuth = (d: Sleuth) => `Detective ${d.last}`;
export const wanted = (sim: Sim) => clamp(of(sim).count || (sim.state.options?.detectives ?? 1), 1, CASE.most);

function make(sim: Sim): Sleuth {
  const x = of(sim), n = x.made++, rng = new Rng(hashSeed(`sleuth ${sim.state.seed} ${n}`)), names = makeNamer(rng), used = x.used, taken = new Set(x.list.map(d => d.motive));
  const home = sim.city.districts.length ? sim.district(sim.city.home) : 0;
  let last = names.surname(); for (let i = 0; i < 40 && used.includes(last); i++) last = names.surname(); used.push(last);
  return { id: n, first: names.first(), last, look: rng.int(0, 1e6), motive: rng.pick(MOTIVE_KEYS.filter(m => !taken.has(m))), district: (home + n) % sim.city.districts.length, rel: 0, met: false, known: false, lean: 0, stage: 0, move: null, refused: 0, visit: null, proof: [], hit: null };
}
/** Fills the empty chairs, except those still waiting for a replacement. */
function staff(sim: Sim) {
  const x = of(sim); x.due = x.due.filter(day => day > sim.state.day);
  while (x.list.length + x.due.length < wanted(sim)) x.list.push(make(sim));
}
export function setCount(sim: Sim, n: number) {
  const x = of(sim); x.count = clamp(Math.round(n), 1, CASE.most);
  // Fewer: empty chairs go first, then whoever came last.
  while (x.list.length + x.due.length > x.count) { if (x.due.length) x.due.pop(); else x.list.pop(); }
  staff(sim);
}
export const sleuths = (sim: Sim) => of(sim).list;
export const sleuth = (sim: Sim, id: number) => of(sim).list.find(d => d.id === id);

// ---------- each other ----------
const key = (a: Sleuth, b: Sleuth) => `${Math.min(a.id, b.id)}-${Math.max(a.id, b.id)}`;
/** Two crooked ones work together, and so do two straight ones. A crooked one and a straight one are against each other. */
export const together = (sim: Sim, a: Sleuth, b: Sleuth) => MOTIVES[a.motive].crooked === MOTIVES[b.motive].crooked && !of(sim).split.includes(key(a, b));
export const partners = (sim: Sim, d: Sleuth) => sleuths(sim).filter(o => o !== d && together(sim, d, o));
export const enemies = (sim: Sim, d: Sleuth) => sleuths(sim).filter(o => o !== d && !together(sim, d, o));
/** Puts a word in one's ear about another. A rival calls the other off and keeps what they heard; a partner who is told they are being cut out stops being one. */
export function setAgainst(sim: Sim, ear: number, about: number): Result {
  const a = sleuth(sim, ear), b = sleuth(sim, about); if (!a || !b || a === b) return no('Nobody to tell.');
  if (together(sim, a, b)) {
    if (!b.proof.includes('paid')) return no(`${nameOfSleuth(a)} won't believe it. You have never paid ${b.last} anything.`);
    of(sim).split.push(key(a, b)); a.rel = clamp(a.rel + 4, -50, 50); b.rel = clamp(b.rel - 10, -50, 50);
    return ok(`"They took your money and never cut me in?" ${nameOfSleuth(a)} and ${b.last} are finished as partners.`);
  }
  if (!b.move) return no(`${nameOfSleuth(a)} has nothing to stop. ${b.last} is not on you.`);
  b.move = null; b.lean = CASE.warn; b.stage = 1; a.rel = clamp(a.rel + 3, -50, 50); if (!a.proof.includes(`rival ${b.id}`) && MOTIVES[b.motive].crooked) b.proof.push(`rival ${a.id}`);
  return ok(`${nameOfSleuth(a)} leans on ${b.last} about that. For now ${b.last} has backed off.`);
}

// ---------- what the player is to them ----------
export const clean = (sim: Sim) => sim.state.heat.every(h => h < CASE.heat) && sim.now() - of(sim).last >= CASE.quiet && stageOf(sim) === 0;
export const thefts = (sim: Sim) => of(sim).thefts.filter(t => sim.now() - t.at < CASE.trail);
const places = (sim: Sim) => sim.state.biz.filter(b => b.faction === 0 && b.status === 'owned');
/** Where they would wait for the player: one of their places, or home. */
const doorstep = (sim: Sim, d: Sleuth) => { const mine = places(sim); return mine.length ? mine[(d.id + sim.state.day) % mine.length].lot : sim.city.home; };
function call(sim: Sim, d: Sleuth, why: 'hello' | 'theft' | 'warn', lot: number) {
  // A first call waits as long as it takes, so it is said once.
  d.visit = { lot, why, until: sim.now() + (why === 'hello' ? 24 * 9999 : CASE.visit) };
  sim.say(`${nameOfSleuth(d)} is waiting outside ${sim.lotName(lot)}${why === 'theft' ? ', about the break-in' : why === 'warn' ? ', and wants a word' : ' and wants to meet you'}`, why === 'warn' ? 'bad' : 'info');
}
/** What they say when the player walks up to one who is waiting. Meeting them ends the wait. */
export function greet(sim: Sim, d: Sleuth): string {
  const why = d.visit?.why; d.visit = null; const first = !d.met; d.met = true;
  if (why === 'warn') return `"I've been hearing things about you. Lie low for a while and I'll hear something else."`;
  if (why === 'theft') return clean(sim) ? '"Heard somebody helped themselves at your place. Say the word and I\'ll look into it."' : '"Heard you got robbed. Funny how that happens to people in your line."';
  return first ? `"${d.first} ${d.last}. I work this city. You'll be seeing me, and which way that goes is up to you."` : '"Still here. Still listening."';
}
/** Money walked out of one of the player's places. A detective comes round about it. */
export function noteTheft(sim: Sim, lot: number, cash: number) {
  if (cash <= 0) return; const t = of(sim).thefts; t.unshift({ lot, cash, at: sim.now() }); t.length = Math.min(t.length, 6);
  const d = sleuths(sim).find(q => !q.move); if (d) call(sim, d, 'theft', lot);
}
export function recover(sim: Sim, id: number): Result {
  const d = sleuth(sim, id), all = thefts(sim); if (!d) return no('Gone.'); if (!clean(sim)) return no('"With what I hear about you? File it with somebody else."'); if (!all.length) return no('Nothing of yours to trace.');
  const back = Math.round(all.reduce((n, t) => n + t.cash, 0) * (1 - CUT[d.motive])); of(sim).thefts = []; sim.state.dirty += back; d.rel = clamp(d.rel + 2, -50, 50);
  return ok(CUT[d.motive] ? `${nameOfSleuth(d)} hands you ${money(back)} of it. "Finding it has a price."` : `${nameOfSleuth(d)} traced it and hands back ${money(back)}.`);
}
/** Precincts with a shop of a gang that has it in for the player. */
export const sore = (sim: Sim) => sim.city.districts.map((_, i) => i).filter(i => targetsIn(sim, i).some(b => sim.state.hostility[b.faction] >= CASE.sore));
export function complain(sim: Sim, id: number): Result {
  const x = of(sim), where = sore(sim)[0]; if (!sleuth(sim, id)) return no('Gone.'); if (!clean(sim)) return no('"Clean up your own end first."'); if (where === undefined) return no('No gang is bothering you.');
  if (sim.state.day - x.complained < CASE.rest) return no('"I am still writing up the last one."'); x.complained = sim.state.day; return raidRival(sim, where, true);
}
/** Arrests a key member of gang `g` (Boss if lair is known, else Operator/Runner/Right Hand). Triggers Acting Boss when Boss is locked up! */
function pinchLeader(sim: Sim, d: Sleuth, g: Gang, hours = 72, preferBoss = false): string | null {
  const o = outfitOf(sim, g);
  if (o.gone) return null;
  const now = sim.now();
  const boss = bossOf(o);
  const pick = (preferBoss && boss && boss.cell <= now ? boss : null)
    ?? working(sim, g, 'operator')
    ?? working(sim, g, 'runner')
    ?? working(sim, g, 'right')
    ?? o.members.find(m => !m.boss && m.cell <= now)
    ?? (boss && boss.cell <= now ? boss : null);
  if (!pick) return null;
  pick.cell = now + hours;
  const name = sim.name(person(sim, pick));
  sim.report(`${nameOfSleuth(d)} arrested ${name} of ${low(sim, g)}${pick.boss ? ' — their underboss is stepping in' : ''}`);
  return `${name}${pick.boss ? ' (Boss)' : ''}`;
}

export function sellWord(sim: Sim, id: number, g: Gang): Result {
  const d = sleuth(sim, id), x = of(sim), s = sim.state; if (!d) return no('Gone.'); if (!knownGang(sim, g)) return no('You know nothing about them.');
  if (d.backedBy === g) return no(`${nameOfSleuth(d)} waves you off. "I don't want to hear anything about the ${sim.factionName(g)}."`);
  if (s.day - (x.told[g] ?? -99) < CASE.again) return no('"Tell me something I did not hear this week."'); x.told[g] = s.day;
  const pay = Math.round((CASE.info * PAYS[d.motive]) / 10) * 10; s.dirty += pay; d.rel = clamp(d.rel + 3, -50, 50); d.lean = Math.max(0, d.lean - 20); s.hostility[g] = clamp(s.hostility[g] + CASE.anger, 0, 100);
  // Climber & Crusader detectives act on real intel (known lair or rackets) to arrest a key leader!
  const o = outfitOf(sim, g);
  let bustNote = '';
  if ((d.motive === 'climber' || d.motive === 'crusader') && !o.gone && (o.found || knowsGangOps(sim, g))) {
    const nabbed = pinchLeader(sim, d, g, o.found ? 96 : 72, o.found);
    if (nabbed) { d.focusGang = g; bumpGangFed(sim, g, 8); bustNote = ` ${nameOfSleuth(d)} moved on your tip and locked up ${nabbed}.`; }
  }
  if (d.move?.kind === 'name') { d.move = null; d.lean = 0; d.stage = 0; return ok(`${money(pay)}, and a bigger name than yours. ${nameOfSleuth(d)} has what they wanted.${bustNote}`); }
  return ok(`${money(pay)} for what you know about the ${sim.factionName(g)}.${bustNote}`);
}

/** Hands over your flipped informant inside gang `g` to a Climber or Crusader detective for a major sting. */
export function handOverSnitch(sim: Sim, id: number, g: Gang): Result {
  const d = sleuth(sim, id), o = outfitOf(sim, g);
  if (!d) return no('Gone.');
  if (o.gone) return no('There is nobody left in that outfit.');
  if (d.backedBy === g) return no(`${nameOfSleuth(d)} is on the ${sim.factionName(g)}'s payroll—they would bury that witness.`);
  if (MOTIVES[d.motive].crooked) return no(`${nameOfSleuth(d)} doesn't want a real case—only a Crusader or Climber will run a sting.`);
  const ratFile = filesOf(sim, g).find(f => f.snitch === 'player');
  if (!ratFile) return no(`You don't have a flipped informant inside the ${sim.factionName(g)}.`);
  ratFile.snitch = 'cops';
  const nabbed: string[] = [];
  const first = pinchLeader(sim, d, g, 96, true); if (first) nabbed.push(first);
  const second = pinchLeader(sim, d, g, 72, false); if (second) nabbed.push(second);
  bumpGangFed(sim, g, 18);
  d.focusGang = g;
  d.move = null; d.lean = 0; d.stage = 0; d.rel = clamp(d.rel + 8, -50, 50);
  sim.state.hostility[g] = clamp(sim.state.hostility[g] + 20, 0, 100);
  return ok(`${nameOfSleuth(d)} ran a sting off your informant${nabbed.length ? `, locking up ${nabbed.join(' and ')}` : ''}. The detective is off your back.`);
}

/** Outbids a rival gang that has a crooked detective on payroll ($600), clearing their protection and gaining hard proof. */
export function outbidGang(sim: Sim, id: number): Result {
  const d = sleuth(sim, id);
  if (!d || !d.backedBy) return no('No gang has them on payroll.');
  const cost = 600;
  if (sim.state.dirty < cost) return no(`Outbidding the ${sim.factionName(d.backedBy)} takes ${money(cost)}.`);
  const was = d.backedBy;
  sim.state.dirty -= cost;
  d.backedBy = 0;
  d.lean = Math.max(0, d.lean - 25);
  d.rel = clamp(d.rel + 5, -50, 50);
  if (!d.proof.includes('paid')) d.proof.push('paid');
  return ok(`"Money talks louder than loyalty." ${nameOfSleuth(d)} dropped the ${sim.factionName(was)}'s envelope.`);
}

/** Called when the player strikes a gang: if a crooked detective is on that gang's payroll, they lean harder on you. */
export function noteGangBackedRetaliation(sim: Sim, g: Gang) {
  for (const d of sleuths(sim)) {
    if (d.backedBy === g) d.lean = clamp(d.lean + 12, 0, 100);
  }
}
export const priceOf = (sim: Sim, d: Sleuth) => Math.round(((CASE.price + CASE.place * places(sim).length) * (1 + CASE.rise * d.refused) * sim.bend('bribe')) / 10) * 10;
/** Buys them off. Partners hear of it and ease up too. */
export function payOff(sim: Sim, id: number): Result {
  const d = sleuth(sim, id), m = d?.move; if (!d || !m || m.kind !== 'price') return no('There is nothing to settle.'); if (sim.state.dirty < m.price) return no(`They want ${money(m.price)}.`);
  sim.state.dirty -= m.price; d.move = null; d.lean = 0; d.stage = 0; if (!d.proof.includes('paid')) d.proof.push('paid');
  for (const o of partners(sim, d)) o.lean = Math.max(0, o.lean - 30);
  return ok('"See? Nobody had to get upset."');
}
export function refuse(sim: Sim, id: number): Result {
  const d = sleuth(sim, id), m = d?.move; if (!d || !m || (m.kind !== 'price' && m.kind !== 'job')) return no('There is nothing to turn down.');
  if (m.kind === 'job') { d.move = null; d.stage = 1; d.lean = CASE.warn; return ok('"Your loss. I will find somebody hungrier."'); }
  d.refused++; d.rel = clamp(d.rel - 10, -50, 50); d.move = null; d.stage = 2; d.lean = Math.max(d.lean, CASE.press);
  return ok(`"Your call. It will be ${money(priceOf(sim, d))} next time."`);
}
export function takeJob(sim: Sim, id: number): Result {
  const d = sleuth(sim, id); if (!d || d.move?.kind !== 'job') return no('There is no job.'); d.move = null; d.stage = 0; d.lean = 0;
  if (new Rng(hashSeed(`setup ${sim.state.seed} ${sim.state.day} ${d.id}`)).chance(CASE.setup)) { of(sim).collar = d.id + 1; evidence(sim, 'bribe', `Caught carrying for ${nameOfSleuth(d)}`, 0.5); return ok('The bag is full of newspaper, and there are badges at both ends of the alley.'); }
  sim.state.dirty += CASE.job; d.rel = clamp(d.rel + 6, -50, 50); if (!d.proof.includes('paid')) d.proof.push('paid'); return ok(`You bring the bag over. ${money(CASE.job)} for your trouble, and no questions.`);
}
/** A trusted local shopkeeper in the detective's district may share what they hear: motive, alliances, and up to 2 street rumors toward exposing a crooked one. */
export function askAbout(sim: Sim, id: number, p: Person): Result {
  const d = sleuth(sim, id); if (!d) return no('"Gone, I heard."');
  if (p.rel < CASE.askTrust) return no(`Needs ${CASE.askTrust} trust before they will talk about a city detective.`);
  if (sim.district(p.lot) !== d.district) return no(`"Ask somebody over in ${sim.city.districts[d.district].name}. That's ${d.last}'s beat."`);
  const x = of(sim);
  if ((x.asked?.[p.id] ?? -1) === sim.state.day) return no('"I told you everything I know today."');
  (x.asked ??= {})[p.id] = sim.state.day;
  const rng = new Rng(hashSeed(`sleuth-ask ${sim.state.seed} ${sim.state.day} ${p.id} ${d.id}`));
  const knowsCop = officers(sim)[d.district]?.knows.includes(p.id);
  const chance = knowsCop ? 1 : 0.55 + (p.rel >= 35 ? 0.3 : 0);
  if (!rng.chance(chance)) return ok('"I keep my head down when detectives walk by. Try me another day."');
  d.known = true;
  let extra = '';
  if (MOTIVES[d.motive].crooked && !d.proof.includes(`word ${p.id}`)) {
    const rumors = d.proof.filter(q => q.startsWith('word ')).length;
    if (rumors < CASE.maxRumors) d.proof.push(`word ${p.id}`);
    else extra = ' You already have enough street rumors—you will need hard proof (a payoff, a rival detective, or a broker dossier) to expose them.';
  }
  const others = sleuths(sim).filter(o => o !== d).map(o => ` ${together(sim, d, o) ? 'Thick with' : 'Can\'t stand'} ${nameOfSleuth(o)}.`).join('');
  return ok(`${MOTIVES[d.motive].rumor} ${nameOfSleuth(d)}: ${MOTIVES[d.motive].label.toLowerCase()}.${others}${extra}`);
}

// ---------- taking one out ----------
/** They are off the case, by violence or by the book, and somebody else comes in time. */
export function remove(sim: Sim, id: number, how: 'violence' | 'exposed'): Result {
  const x = of(sim), d = sleuth(sim, id); if (!d) return no('Gone already.');
  x.list = x.list.filter(o => o !== d); x.due.push(sim.state.day + CASE.replace); if (x.collar === d.id + 1) x.collar = 0;
  if (how === 'exposed') { sim.say(`${nameOfSleuth(d)} has been suspended. It is all over the papers`, 'good'); sim.report(`A city detective was suspended for taking money`); return ok('No shots, no sirens. Somebody new will have the desk in a couple of weeks.'); }
  for (let i = 0; i < sim.state.heat.length; i++) sim.state.heat[i] = clamp(sim.state.heat[i] + (i === d.district ? CASE.outcry : CASE.outcry / 2), 0, 100);
  sim.state.bribedUntil.fill(0); x.last = sim.now(); sim.report(`Detective ${d.first} ${d.last} was cut down. Police are out in force`);
  for (const o of sleuths(sim)) { o.lean = clamp(o.lean + (together(sim, o, d) ? 50 : 20), 0, 100); }
  sim.say(`${nameOfSleuth(d)} is out of it. Every precinct is turning the city over`, 'bad'); return ok('It is done.');
}
export const hasHardProof = (d: Sleuth) => d.proof.some(q => !q.startsWith('word '));
export const canExpose = (d: Sleuth) => MOTIVES[d.motive].crooked && d.proof.length >= CASE.proof && hasHardProof(d);
export const expose = (sim: Sim, id: number): Result => {
  const d = sleuth(sim, id);
  if (d && canExpose(d)) return remove(sim, id, 'exposed');
  if (d && MOTIVES[d.motive].crooked && d.proof.length >= CASE.proof && !hasHardProof(d)) return no('Street rumors alone will not hold up. You need hard proof: a payoff, a rival detective, or a broker dossier.');
  return no(`You need ${CASE.proof} things against them (including at least 1 hard proof).`);
};
export const hitOdds = (who: number) => (who ? CASE.own + (who > 1 ? CASE.second : 0) : CASE.odds);
/** Sends a corner crew, or up to two of the player's own people, after one. */
export function sendAfter(sim: Sim, id: number, corner: number, who: number[] = []): Result {
  const d = sleuth(sim, id); if (!d) return no('Gone already.'); if (d.hit) return no('Somebody is already on it.');
  if (who.length) { const free = handsFor(sim).map(p => p.id); if (who.length > 2 || who.some(w => !free.includes(w))) return no('They can\'t go.'); }
  else {
    const c = crewsFor(sim).find(q => q.corner === corner), why = c ? wont(sim, c) : 'Nobody there'; if (why) return no(`${why}.`);
    if (sim.state.dirty < CASE.hit) return no(`They want ${money(CASE.hit)} for that.`); sim.state.dirty -= CASE.hit;
  }
  d.hit = { at: sim.now() + CASE.hours, corner, who: [...who] }; return ok('"Consider it looked into."');
}
function strike(sim: Sim, d: Sleuth) {
  const h = d.hit!; d.hit = null;
  const rng = new Rng(hashSeed(`hit ${sim.state.seed} ${sim.state.day} ${d.id}`));
  if (rng.chance(hitOdds(h.who.length))) { remove(sim, d.id, 'violence'); return; }
  d.lean = 100; d.stage = 2; d.rel = -50; d.met = true;
  const p = h.who.length ? sim.state.people[h.who[0]] : null; if (p?.crew) { if (rng.chance(0.5)) arrest(sim, p); else wound(sim, p, 45, 'going after a detective'); }
  sim.say(`It went wrong. ${nameOfSleuth(d)} walked away from it, and knows who sent them`, 'bad');
}

// ---------- time ----------
/** Goes through the place they watched. Somewhere with nothing in it is left alone. */
function search(sim: Sim, d: Sleuth, lot: number) {
  d.move = null; d.lean = 0; d.stage = 0; const b = sim.bizAt(lot); if (!b || b.faction !== 0) return;
  // What is lying about, and not all of it: some walks off before it is counted.
  const found = loseCash(sim, lot), cash = Math.round(found * CASE.seized); sim.state.dirty += found - cash; let n = 0;
  for (const k of ITEM_KEYS) if (ITEMS[k].illegal) { const q = Math.min(b.store[k], CASE.haul - n); b.store[k] -= q; n += q; }
  if (!cash && !n) { sim.say(`${nameOfSleuth(d)} searched ${sim.lotName(lot)} and found nothing`, 'good'); return; }
  b.closedUntil = sim.now() + CASE.shut; sim.report(`Police searched ${sim.lotName(lot)}`);
  sim.say(`${nameOfSleuth(d)} searched ${sim.lotName(lot)}${cash ? `, took ${money(cash)}` : ''}${n ? ` and ${n} items` : ''}. Shut for two days.`, 'bad');
}
/** Pressure: they stand outside a place, and ask around about the player. */
function press(sim: Sim, d: Sleuth) {
  d.stage = 2; d.visit = null; d.met = true; const lot = doorstep(sim, d); d.move = { kind: 'watch', lot, until: sim.now() + CASE.watch, price: 0 };
  sim.say(`${nameOfSleuth(d)} is watching ${sim.lotName(lot)} and asking around about you`, 'bad');
  const rng = new Rng(hashSeed(`asking ${sim.state.seed} ${sim.state.day} ${d.id}`)), known = sim.state.people.filter(p => p.job === 'owner' && p.rel > 0 && !p.crew);
  for (const p of rng.shuffle(known).slice(0, 3)) sim.feel(p, -1, 'A detective was asking about you');
}
/** The move their motive makes, once watching has not been enough. */
function move(sim: Sim, d: Sleuth, lot: number) {
  if (d.motive === 'crusader') { search(sim, d, lot); return; }
  const until = sim.now() + CASE.answer, who = nameOfSleuth(d);
  if (d.motive === 'take') { d.move = { kind: 'price', lot, until, price: priceOf(sim, d) }; sim.say(`${who} wants ${money(d.move.price)} to look elsewhere. You have a day`, 'bad'); }
  else if (d.motive === 'climber') { d.move = { kind: 'name', lot, until, price: 0 }; sim.say(`${who} wants a bigger name than yours. Give them a gang within a day, or they take you in`, 'bad'); }
  else { d.move = { kind: 'job', lot, until, price: 0 }; sim.say(`${who} has a job for you: a bag to pick up, ${money(CASE.job)}, and all is forgotten`); }
}
function expire(sim: Sim, d: Sleuth) {
  const m = d.move!;
  if (m.kind === 'watch') { if (d.lean >= CASE.warn) move(sim, d, m.lot); else { d.move = null; d.stage = 1; sim.say(`${nameOfSleuth(d)} has stopped watching`, 'good'); } return; }
  if (m.kind === 'price') { d.refused++; search(sim, d, m.lot); }
  else if (m.kind === 'name') { d.move = null; d.stage = 0; d.lean = 0; of(sim).collar = d.id + 1; sim.say(`${nameOfSleuth(d)} has a warrant and is coming for you`, 'bad'); }
  else { d.move = null; d.stage = 2; d.lean = CASE.press; }
}

/** Feeds forensic findings (prints, CCTV tapes, casings, blood) directly into the local City Detective's pressure. */
export function noteForensics(sim: Sim, district: number, pressure: number) {
  if (pressure <= 0) return;
  of(sim).last = sim.now();
  const all = sleuths(sim); if (!all.length) return;
  const d = all.reduce((a, q) => (Math.abs(q.district - district) < Math.abs(a.district - district) ? q : a));
  const eased = paidOff(sim, district) ? 0.5 : 1;
  for (const q of [d, ...partners(sim, d)]) {
    q.lean = clamp(q.lean + pressure * EYE[q.motive] * eased * (q === d ? 1 : 0.5), 0, 100);
  }
}

export const detective = {
  fresh: (): Cases => ({ count: 0, list: [], made: 0, used: [], due: [], thefts: [], last: -999, complained: -99, told: {}, warned: -99, split: [], collar: 0 }),
  ready(sim) { staff(sim); },
  crime(sim, district, amount) {
    of(sim).last = sim.now(); const all = sleuths(sim); if (!all.length || amount <= 0) return;
    // Whoever has that precinct hears of it, and tells their partners.
    const d = all.reduce((a, q) => (Math.abs(q.district - district) < Math.abs(a.district - district) ? q : a)), eased = paidOff(sim, district) ? 0.5 : 1;
    for (const q of [d, ...partners(sim, d)]) q.lean = clamp(q.lean + amount * CASE.crime * EYE[q.motive] * eased * (q === d ? 1 : 0.5) / Math.max(1, all.length - 1), 0, 100);
  },
  hour(sim) {
    for (const d of [...sleuths(sim)]) {
      if (d.hit && sim.now() >= d.hit.at) { strike(sim, d); if (!sleuth(sim, d.id)) continue; }
      if (d.visit && sim.now() >= d.visit.until) d.visit = null;
      if (d.move && sim.now() >= d.move.until) expire(sim, d);
    }
  },
  day(sim) {
    const x = of(sim), s = sim.state; staff(sim);
    const hot = s.heat.some(h => h >= CASE.hot), quiet = clean(sim);
    const rngDay = new Rng(hashSeed(`sleuth-gangs ${s.seed} ${s.day}`));
    sleuths(sim).forEach((d, i) => {
      // Clear stale gang links if that gang is gone.
      if (d.backedBy && outfitOf(sim, d.backedBy).gone) d.backedBy = 0;
      if (d.focusGang && outfitOf(sim, d.focusGang).gone) d.focusGang = 0;

      // Crooked detectives (take / crew) can be put on payroll by rich Clean-Fronts or Old-School gangs.
      if (MOTIVES[d.motive].crooked && !d.backedBy && rngDay.chance(0.22)) {
        const sponsor = GANGS.find(g => !outfitOf(sim, g).gone && s.gangCash[g] >= 1600 && (activePrinciple(sim, g) === 'whitecollar' || activePrinciple(sim, g) === 'oldschool') && shopsOf(sim, g).length > 0);
        if (sponsor) {
          s.gangCash[sponsor] -= 350;
          d.backedBy = sponsor;
        }
      }

      // Straight detectives (crusader / climber) split attention toward loud hard-drug gangs or gangs with police snitches!
      if (!MOTIVES[d.motive].crooked) {
        const loudGang = GANGS.filter(g => !outfitOf(sim, g).gone).sort((a, b) => {
          const score = (g: Gang) => {
            const hard = gangOpsOf(sim, g).rackets.some(r => RACKETS[r].hard) ? 25 : 0;
            const snitch = filesOf(sim, g).some(f => f.snitch === 'cops') ? 30 : 0;
            return hard + snitch + gangFedFile(sim, g);
          };
          return score(b) - score(a);
        })[0];
        const hasSnitch = loudGang ? filesOf(sim, loudGang).some(f => f.snitch === 'cops') : false;
        const isHard = loudGang ? gangOpsOf(sim, loudGang).rackets.some(r => RACKETS[r].hard) : false;
        if (loudGang && (hasSnitch || isHard || gangFedFile(sim, loudGang) >= 45)) {
          d.focusGang = loudGang;
          // Investigating a loud rival gang pulls heat off the player.
          d.lean = Math.max(0, d.lean - 5);
          if (rngDay.chance(hasSnitch ? 0.25 : 0.1)) {
            const nabbed = pinchLeader(sim, d, loudGang, 72, hasSnitch && rngDay.chance(0.45));
            if (nabbed) bumpGangFed(sim, loudGang, 4);
          }
        } else {
          d.focusGang = 0;
        }
      }

      d.lean = clamp(d.lean + (hot ? CASE.daily * EYE[d.motive] : quiet ? -CASE.cool * 2 : -CASE.cool), 0, 100);
      // The first call, spread over several days so they do not turn up on day one or all together.
      if (!d.met && !d.visit && !d.move && s.day >= CASE.hello + i * 4) call(sim, d, 'hello', doorstep(sim, d));
      if (d.move) return;
      if (d.stage && d.lean < CASE.ease) { d.stage = 0; if (d.met) sim.say(`${nameOfSleuth(d)} seems to have lost interest`, 'good'); }
      else if (!d.stage && d.lean >= CASE.warn) { d.stage = 1; call(sim, d, 'warn', doorstep(sim, d)); }
      else if (d.stage && s.day >= CASE.from && d.lean >= CASE.press && places(sim).length) press(sim, d);
    });
    const where = sore(sim)[0], d = sleuths(sim).find(q => q.met && q.rel >= 0);
    if (where !== undefined && d && quiet && places(sim).length && s.day - x.warned >= CASE.rest) {
      const b = targetsIn(sim, where).find(b => s.hostility[b.faction] >= CASE.sore)!; x.warned = s.day;
      sim.say(`${nameOfSleuth(d)}: "The ${sim.factionName(b.faction as Gang)} have been asking about your places. Watch your doors."`);
    }
  },
} satisfies Feature<Cases>;
