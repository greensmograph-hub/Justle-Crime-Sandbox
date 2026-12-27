import { Rng, clamp, hashSeed } from '../core/rng';
import { money } from '../core/money';
import { openAt, securityOf } from './burglary';
import { CASH, type Gang } from './data';
import type { Feature } from './features';
import { jobDone } from './rise';
import { low, outfitOf, type CornerCrew } from './rivals';
import { ROUGH, WORK, carried, giveBack, laidUp, lend, odds, refuses, spareGear, traced, wentWrong, type Gear, type Outing } from './rough';
import { hasBack } from './shipments';
import type { Biz, Person, Result, Sim } from './sim';
import { knownCrew } from './unlocks';

/**
 * Scores: money somebody who trusts the player knows about, sitting in a real place. A gang's cash at one of its shops, or
 * what a shopkeeper has put by. The player can watch the place first, then take it themself or send a corner crew, who ring
 * from the spot and are told what to do. What the player sees of it is in src/ui/scores.ts and src/game/scores.ts.
 */
export type ScoreKind = 'stash' | 'takings';
export interface Score {
  id: number; kind: ScoreKind; lot: number; /** Whose stash it is, or 0. */ gang: Gang | 0; /** Who told the player. */ from: number;
  /** What they said is there, and whether they had it wrong. */ said: number; short: boolean; /** It has been watched: the player knows what is really there and who minds it. */ watched: boolean;
  /** A paid watcher reports then. */ watch?: number; until: number; /** The player means to go themself. */ mine?: boolean;
}
export type Call = 'door' | 'guard' | 'more' | 'short' | 'police';
export type Choice = 'go' | 'wait' | 'all' | 'walk';
export interface Run extends Outing {
  score: Score; /** The hour they next ring, give up waiting for an answer, or finish. */ next: number; stage: 'out' | 'call' | 'in';
  call?: Call; /** The phone has rung for it. */ rung?: boolean; /** What the choices made so far do to the odds, and to the take. */ edge: number; mult: number;
}
export interface Scores { list: Score[]; runs: Run[]; /** The day each person last had something. */ told: Record<number, number>; /** The day of the last tip. */ last: number; /** Places hit lately, and the day. */ hit: Record<number, number> }
export const SCORES = {
  /** Trust at which somebody tells the player, and at which they send word on their own. Days before they hear of another. */ trust: 35, friend: 55, again: 5, gossip: 0.18,
  /** Most that wait at once, hours a tip is good for, and the odds it is wrong. What is left when it is. */ open: 2, hours: 72, wrong: 0.15, left: 0.3,
  /** What they can be worth. */ stash: [400, 1200] as [number, number], takings: [150, 600] as [number, number], least: 100,
  /** Metres somebody hears things from, days a place is left alone after, and what paying to have it watched costs and takes. */ near: 320, rest: 8, watch: 40, wait: 2,
  /** Hours to get there, to answer, and to finish. */ travel: 1, answer: 3, work: 1,
  /** A crew's share of a score is the rest of this. */ share: 0.7,
  /** What minding the place takes off a crew's chance, and what knowing all about it adds. */ guarded: 0.1, known: 0.08,
};
const ok = (text: string): Result => ({ ok: true, text }), no = (text: string): Result => ({ ok: false, text });
const of = (sim: Sim): Scores => sim.state.x.scores;
const nice = (n: number) => Math.round(n / 10) * 10;

// ---------- what is there ----------
const bizOf = (sim: Sim, q: Score) => sim.bizAt(q.lot);
/** The money the place really has, whatever was said. */
const pot = (sim: Sim, kind: ScoreKind, gang: Gang | 0, b: Biz | undefined) => (kind === 'stash' ? (gang && !outfitOf(sim, gang).gone && b?.faction === gang ? sim.state.gangCash[gang] : 0) : b && b.faction !== 0 ? b.till : 0);
export const there = (sim: Sim, q: Score) => nice(Math.min(q.said * (q.short ? SCORES.left : 1), pot(sim, q.kind, q.gang, bizOf(sim, q))));
/** Somebody is minding it: the gang's people posted there, or a shop with an alarm. */
export const guarded = (sim: Sim, q: Score) => (q.kind === 'stash' ? outfitOf(sim, q.gang as Gang).members.some(m => m.post === q.lot && !m.cell) : securityOf(sim.city, q.lot) >= 2);
export const title = (sim: Sim, q: Score) => (q.kind === 'stash' ? `Cash ${low(sim, q.gang as Gang)} keep at ${sim.lotName(q.lot)}` : `What is put by at ${sim.lotName(q.lot)}`);
export const scoreAt = (sim: Sim, lot: number) => of(sim).list.find(q => q.lot === lot);
export const runFor = (sim: Sim, id: number) => of(sim).runs.find(r => r.score.id === id);
const drop = (sim: Sim, q: Score) => { const x = of(sim); x.list = x.list.filter(o => o.id !== q.id); };
/** The money changes hands. */
function lift(sim: Sim, q: Score, n: number) {
  const b = bizOf(sim, q)!; if (q.kind === 'stash') sim.state.gangCash[q.gang as Gang] = Math.max(0, sim.state.gangCash[q.gang as Gang] - n); else b.till = Math.max(0, b.till - n);
  of(sim).hit[q.lot] = sim.state.day;
}

// ---------- hearing of one ----------
/** What this person could tell the player about today, or null. The same every time it is asked in a day. */
function heard(sim: Sim, p: Person): Omit<Score, 'id' | 'until' | 'watched'> | null {
  const x = of(sim), s = sim.state; if (p.crew || p.lot < 0 || p.job === 'gone' || p.job === 'gang') return null;
  if (x.list.length + x.runs.length >= SCORES.open || x.last === s.day || s.day - (x.told[p.id] ?? -99) < SCORES.again) return null;
  const rng = new Rng(hashSeed(`score ${s.seed} ${s.day} ${p.id}`)), corner = (lot: number) => sim.city.corners[sim.city.lots[lot % 1000].corner], here = corner(p.lot);
  const taken = new Set([...x.list, ...x.runs.map(r => r.score)].map(q => q.lot));
  const fit = s.biz.flatMap(b => {
    if (b.lot >= 1000 || b.status === 'shut' || b.faction === 0 || b.owner === p.id || taken.has(b.lot) || s.day - (x.hit[b.lot] ?? -99) < SCORES.rest) return [];
    if (['bank', 'checks', 'home'].includes(sim.kind(b)) || !hasBack(sim, b.lot)) return [];
    const at = corner(b.lot); if (Math.hypot(at.x - here.x, at.z - here.z) > SCORES.near) return [];
    const kind: ScoreKind = b.faction > 0 ? 'stash' : 'takings', gang = (b.faction > 0 ? b.faction : 0) as Gang | 0;
    return pot(sim, kind, gang, b) >= SCORES[kind][0] ? [{ b, kind, gang }] : [];
  });
  if (!fit.length) return null; const { b, kind, gang } = rng.pick(fit), [lo, hi] = SCORES[kind];
  return { kind, lot: b.lot, gang, from: p.id, said: nice(Math.min(rng.int(lo, hi), pot(sim, kind, gang, b))), short: rng.chance(SCORES.wrong) };
}
export const knowsScore = (sim: Sim, p: Person) => p.rel >= SCORES.trust && !!heard(sim, p);
function add(sim: Sim, got: NonNullable<ReturnType<typeof heard>>): Score {
  const x = of(sim), s = sim.state, q: Score = { ...got, id: s.nextId++, watched: false, until: sim.now() + SCORES.hours };
  x.list.push(q); x.told[q.from] = s.day; x.last = s.day; return q;
}
const words = (sim: Sim, q: Score) => (q.kind === 'stash' ? `${low(sim, q.gang as Gang)} keep cash in the back at ${sim.directions(q.lot)}. About ${money(q.said)}, I hear` : `${sim.directions(q.lot)} hasn't taken money to the bank in a while. About ${money(q.said)} in the back`);
export function tip(sim: Sim, p: Person): Result {
  if (p.rel < SCORES.trust) return no('"I don\'t know what you mean."'); const got = heard(sim, p); if (!got) return no('"Nothing I\'d send you after."');
  const q = add(sim, got), w = words(sim, q); return ok(`"${w[0].toUpperCase()}${w.slice(1)}. You didn't hear it from me."`);
}

// ---------- looking into it ----------
export function reveal(sim: Sim, q: Score) {
  if (q.watched) return; q.watched = true; delete q.watch;
  const n = there(sim, q), minded = guarded(sim, q);
  sim.say(`${sim.lotName(q.lot)}: ${n < q.said * 0.7 ? `there is less than you heard, about ${money(n)}` : `about ${money(n)} there`}. ${minded ? (q.kind === 'stash' ? 'Somebody of theirs minds it' : 'It has an alarm') : 'Nobody much minds it'}`, 'info');
}
export function payWatch(sim: Sim, q: Score): Result {
  if (q.watched) return no('You have seen enough.'); if (q.watch) return no('Somebody is watching it already.'); if (sim.state.dirty < SCORES.watch) return no(`It costs ${money(SCORES.watch)}.`);
  sim.state.dirty -= SCORES.watch; q.watch = sim.now() + SCORES.wait; return ok(`Somebody will sit on it. You'll hear in ${SCORES.wait} hours.`);
}

// ---------- going yourself ----------
/** The player takes it, standing in the back room. */
export function takeScore(sim: Sim, q: Score): Result {
  const s = sim.state, n = there(sim, q); if (n < 1) { drop(sim, q); return no('There is nothing here. Somebody moved it.'); }
  if (s.hand) return no('Your hands are full.');
  const b = bizOf(sim, q)!, district = sim.district(q.lot), open = openAt(sim.kind(b), s.hour) && !sim.isClosed(b);
  lift(sim, q, n); drop(sim, q);
  if (n >= CASH.bagMin) { const a = Math.min(n, CASH.bag); s.hand = { item: 'cash', furn: null, n: a }; s.dirty += n - a; } else s.dirty += n;
  sim.bump('earned', n); sim.bump('scores'); sim.crime(district, 8);
  if (q.kind === 'stash') traced(sim, q.gang as Gang); else if (open && b.owner >= 0) sim.feel(s.people[b.owner], -30, 'You robbed the place');
  return ok(n >= CASH.bagMin ? `${money(n)} in a duffel. Get it somewhere safe.` : `${money(n)} into your pockets.`);
}

// ---------- sending a crew ----------
export const crewsFor = (sim: Sim) => sim.state.x.rivals.crews.filter(c => c.state === 'here' && !c.hustle && knownCrew(sim, c.corner));
/** Why a crew won't go on it now, or null. */
export function wont(sim: Sim, c: CornerCrew): string | null {
  if (c.hustle) return 'They don\'t do that kind of work';
  const why = refuses(sim, c, 'rob'); return why;
}
export function chance(sim: Sim, c: CornerCrew, q: Score, has: Gear[] = [], edge = 0) {
  return clamp(odds(sim, c, 'rob', has) - (guarded(sim, q) ? SCORES.guarded : 0) + (q.watched ? SCORES.known : 0) + edge, 0.08, ROUGH.most);
}
export function sendOn(sim: Sim, c: CornerCrew, q: Score, has: Gear[] = []): Result {
  const why = wont(sim, c), s = sim.state, spare = spareGear(sim); if (why) return no(`${why}.`);
  for (const k of has) if (!spare[k]) return no('You no longer have that to lend.');
  s.dirty -= WORK.rob.cost;
  const r: Run = { corner: c.corner, work: 'rob', gang: q.gang, where: -1, gun: null, swing: null, car: null, phones: false, score: q, next: sim.now() + SCORES.travel, stage: 'out', edge: 0, mult: 1 };
  lend(sim, r, has, spare); of(sim).runs.push(r); drop(sim, q);
  return ok('"We\'ll ring you from there."');
}
/** What they say on the phone. */
export function said(sim: Sim, r: Run): string {
  const at = sim.lotName(r.score.lot);
  return r.call === 'guard' ? `"There's somebody in there we didn't know about."` : r.call === 'more' ? `"There's more here than you heard. We could be in there a while."`
    : r.call === 'short' ? `"There's hardly anything here. About ${money(there(sim, r.score))}."` : r.call === 'police' ? `"Patrol car sitting right outside ${at}."` : `"We're outside ${at}. Say the word."`;
}
export function choices(r: Run): { key: Choice; label: string; note: string }[] {
  const walk = { key: 'walk' as const, label: 'Walk away', note: 'Nothing gained. You get your things back' }, wait = { key: 'wait' as const, label: 'Wait it out', note: `${SCORES.wait} hours longer, a little riskier` };
  return r.call === 'guard' ? [{ key: 'go', label: 'Go in anyway', note: 'Riskier' }, wait, walk] : r.call === 'police' ? [wait, { key: 'go', label: 'Go now', note: 'Much riskier' }, walk]
    : r.call === 'more' ? [{ key: 'go', label: 'Take what you came for', note: 'As planned' }, { key: 'all', label: 'Take the lot', note: 'Half as much again, and riskier' }, walk]
    : [{ key: 'go', label: r.call === 'short' ? 'Take what there is' : 'Go', note: 'As planned' }, walk];
}
const EDGE: Record<Call, Partial<Record<Choice, number>>> = { door: {}, short: {}, guard: { go: -0.12, wait: -0.04 }, police: { go: -0.18, wait: -0.02 }, more: { all: -0.14 } };
const boss = (sim: Sim, r: Run) => sim.state.people[sim.state.x.rivals.crews.find(c => c.corner === r.corner)!.boss];
export function answerCall(sim: Sim, r: Run, choice: Choice): Result {
  if (r.stage !== 'call' || !r.call || !choices(r).some(c => c.key === choice)) return no('The line is dead.');
  if (choice === 'walk') { const x = of(sim); x.runs = x.runs.filter(o => o !== r); giveBack(sim, r); if (r.score.until > sim.now()) x.list.push({ ...r.score, watched: true }); return ok('"Your call. We were never here."'); }
  r.edge += EDGE[r.call][choice] ?? 0; if (choice === 'all') r.mult = 1.5;
  r.stage = 'in'; r.next = sim.now() + SCORES.work + (choice === 'wait' ? SCORES.wait : 0); delete r.call; delete r.rung;
  return ok(choice === 'wait' ? '"We\'ll sit tight."' : '"Going."');
}
/** What they find when they get there. */
function ring(sim: Sim, r: Run) {
  const q = r.score, rng = new Rng(hashSeed(`call ${sim.state.seed} ${q.id}`)), room = pot(sim, q.kind, q.gang, bizOf(sim, q));
  r.call = q.short && !q.watched ? 'short' : guarded(sim, q) && !q.watched ? 'guard' : rng.chance(0.25) ? 'police' : !q.short && room > q.said * 1.5 && rng.chance(0.4) ? 'more' : 'door';
  r.stage = 'call'; r.next = sim.now() + SCORES.answer;
}
function finish(sim: Sim, c: CornerCrew, r: Run) {
  const q = r.score, s = sim.state, p = sim.state.people[c.boss], x = of(sim), rough = s.x.rough;
  if (there(sim, q) < 1) { giveBack(sim, r); sim.say(`${p.first}: the money at ${sim.lotName(q.lot)} was gone`, 'info'); return; }
  const good = sim.rng.chance(clamp(chance(sim, c, q, carried(r), r.edge) + sim.rng.range(-ROUGH.luck, ROUGH.luck), 0.05, 0.95));
  if (!good) { jobDone(sim, c, false); wentWrong(sim, c, r); if (q.gang) traced(sim, q.gang); return; }
  const take = nice(Math.min(there(sim, q) * r.mult, pot(sim, q.kind, q.gang, bizOf(sim, q)))), mine = Math.round((take * SCORES.share) / 5) * 5;
  lift(sim, q, take); giveBack(sim, r); s.dirty += mine; sim.bump('earned', mine); sim.bump('scores'); sim.crime(sim.district(q.lot), 6); rough.done[c.corner] = (rough.done[c.corner] ?? 0) + 1; jobDone(sim, c, true); sim.feel(p, 3, 'A score for you went well');
  x.hit[q.lot] = s.day; sim.say(`${p.first} cleared ${sim.lotName(q.lot)}. Your end is ${money(mine)}`, 'good'); if (q.gang) traced(sim, q.gang);
}

// ---------- time ----------
function flow(sim: Sim) {
  const x = of(sim), now = sim.now();
  for (const q of x.list) if (q.watch !== undefined && now >= q.watch) reveal(sim, q);
  for (const r of [...x.runs]) {
    const c = sim.state.x.rivals.crews.find(o => o.corner === r.corner);
    if (c?.state !== 'here' || laidUp(sim, c)) { x.runs = x.runs.filter(o => o !== r); giveBack(sim, r); continue; }
    if (now < r.next) continue;
    if (r.stage === 'out') ring(sim, r);
    else if (r.stage === 'call') {
      // Nobody picked up, so they make up their own minds.
      const first = choices(r)[0].key, go = c.taste === 'fists' || chance(sim, c, r.score, carried(r), r.edge + (EDGE[r.call!][first] ?? 0)) >= 0.5;
      sim.say(`You missed ${boss(sim, r).first}'s call. ${go ? 'They went ahead' : 'They walked away'}`, 'info'); answerCall(sim, r, go ? first : 'walk');
    } else { x.runs = x.runs.filter(o => o !== r); finish(sim, c, r); }
  }
}
function day(sim: Sim) {
  const x = of(sim), now = sim.now(), s = sim.state;
  x.list = x.list.filter(q => { if (q.until > now && there(sim, q) >= SCORES.least) return true; sim.say(`The money at ${sim.lotName(q.lot)} has moved on`, 'info'); return false; });
  // Friends send word on their own. Its own chance for each day, so the rest of the city goes on as it would have.
  const rng = new Rng(hashSeed(`word ${s.seed} ${s.day}`)); if (!rng.chance(SCORES.gossip)) return;
  const friends = s.people.filter(p => p.met && p.rel >= SCORES.friend && heard(sim, p)); if (!friends.length) return;
  const p = rng.pick(friends), q = add(sim, heard(sim, p)!); sim.say(`${sim.name(p)} sent word: ${words(sim, q)}. It is on your phone under Scores`, 'good');
}
export const scores = { fresh: (): Scores => ({ list: [], runs: [], told: {}, last: -1, hit: {} }), flow, day } satisfies Feature<Scores>;
