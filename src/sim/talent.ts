import { money } from '../core/money';
import { Rng } from '../core/rng';
import { FURN, TALENT, type FurnKind } from './data';
import { tierOutput } from './tiers';
import { stow } from './cash';
import { arrivesKnowing, type Skill } from './crew';
import type { Feature } from './features';
import { comfort, managerOf } from './gambling';
import type { Furn, Person, Result, Role, Sim } from './sim';
import { knownCrew } from './unlocks';
import type { CornerCrew } from './rivals';
import { laidUp } from './rough';
import { crewFull, JOBS, startsOnDays, within } from './schedule';

/**
 * The player's own pool hall and gaming den. A pool table makes a place of theirs a hall, an arcade cabinet or a LAN desk
 * makes it a den, and either can share the room with tables, a club or machines. It takes a little money, and people who
 * want work turn up at it. The player watches them for a few nights, then signs them on: muscle from the hall, hustlers
 * and hackers from the den. What is in the room is in src/game/talent.ts, the screen in src/ui/talent.ts.
 */
export type Venue = 'hall' | 'den';
export type Trade = 'muscle' | 'hustler' | 'hacker';
export type Catch = 'thief' | 'talker' | null;
export const VENUE: Record<Venue, string> = { hall: 'pool hall', den: 'gaming den' };
export const TRADES: Record<Trade, { label: string; role: Role; skill: Skill; note: string }> = {
  muscle: { label: 'Muscle', role: 'guard', skill: 'tough', note: 'Guards a door and fights' },
  hustler: { label: 'Hustler', role: 'runner', skill: 'talker', note: 'Runs goods and talks the price up' },
  hacker: { label: 'Hacker', role: 'hacker', skill: 'careful', note: 'Keeps people out of your computers' },
};
export const GRADES = ['Green', 'Solid', 'Sharp'];
export interface Prospect { who: number; lot: number; trade: Trade; grade: number; catch: Catch; /** How many times the player has had a look at them. */ seen: number; came: number; /** The day they were last stood a game. */ played: number }
export interface Spot { open: boolean; /** Players this hour. */ crowd: number; /** Taken since it opened, and last night. */ take: number; last: number }
export interface Talent { spots: Record<string, Spot>; waiting: Prospect[]; /** Signed on with something wrong, and the day it shows. */ late: { who: number; catch: Exclude<Catch, null>; due: number }[] }

const ok = (text: string): Result => ({ ok: true, text }), no = (text: string): Result => ({ ok: false, text });
const of = (sim: Sim): Talent => sim.state.x.talent;
const venueOf = (k: FurnKind) => FURN[k].hang?.at;
export const piecesIn = (sim: Sim, lot: number, v: Venue) => sim.state.furn.filter(f => f.lot === lot && venueOf(f.kind) === v);
/** The places of the player's that are a hall or a den. */
export const spotLots = (sim: Sim, v: Venue) => [...new Set(sim.state.furn.filter(f => venueOf(f.kind) === v).map(f => f.lot))].filter(l => sim.bizAt(l)?.faction === 0);
export const spotAt = (sim: Sim, lot: number, v: Venue): Spot => (of(sim).spots[`${v}:${lot}`] ??= { open: true, crowd: 0, take: 0, last: 0 });
/** The pieces in use: only a couple, unless somebody is in charge. */
export const inUse = (sim: Sim, lot: number, v: Venue): Furn[] => { const all = piecesIn(sim, lot, v); return managerOf(sim, lot) ? all : all.slice(0, TALENT.alone); };
export const isHours = (hour: number, v: Venue) => hour >= TALENT.opens[v] || hour < TALENT.closes;
export function whyClosed(sim: Sim, lot: number, v: Venue): string | null {
  const b = sim.bizAt(lot); if (!b || b.faction !== 0) return 'Not yours';
  if (sim.isClosed(b)) return 'Shut down';
  if (!spotAt(sim, lot, v).open) return 'Closed by you';
  const h = TALENT.opens[v]; return isHours(sim.state.hour, v) ? null : `Opens at ${h === 12 ? 'noon' : `${h - 12} pm`}`;
}
export const waitingAt = (sim: Sim, lot: number, v: Venue) => of(sim).waiting.filter(p => p.lot === lot && (p.trade === 'muscle') === (v === 'hall'));
export const prospectOf = (sim: Sim, who: number) => of(sim).waiting.find(p => p.who === who);
/** What the player has made out so far. */
export const gradeKnown = (p: Prospect) => p.seen >= TALENT.grade;
export const catchKnown = (sim: Sim, p: Prospect) => p.seen >= TALENT.catch - (sim.has(p.lot, 'camera') ? 1 : 0);
export const signPrice = (p: Prospect) => TALENT.sign[gradeKnown(p) ? p.grade : 1];

/** The evening an hour belongs to: after midnight it is still the one before. */
const eveningOf = (sim: Sim) => sim.state.day - (sim.state.hour < TALENT.closes ? 1 : 0);
/** The corner crew that picked this pool hall of the player's for an evening, if one did. The same all evening, and nothing to save. */
export function guestsOn(sim: Sim, lot: number, evening = eveningOf(sim)): CornerCrew | null {
  const i = spotLots(sim, 'hall').indexOf(lot); if (i < 0) return null;
  const free = sim.state.x.rivals.crews.filter(c => c.state === 'here' && !c.hustle && !laidUp(sim, c));
  const rng = new Rng((sim.state.seed ^ Math.imul(evening + 7, 2654435761) ^ Math.imul(lot + 1, 40503)) >>> 0); rng.next();
  if (i >= free.length || !rng.chance(TALENT.crew)) return null;
  return free[(rng.int(0, free.length - 1) + i) % free.length];
}
/** Who is at the pool hall right now. They come once their day on the corner is done. */
export const guestsNow = (sim: Sim, lot: number) => (within(sim.state.hour, JOBS.hall) && !whyClosed(sim, lot, 'hall') ? guestsOn(sim, lot) : null);

// ---------- what the player does ----------
export function standGame(sim: Sim, p: Prospect): Result {
  if (p.played === sim.state.day) return no('You have had a game with them today.'); if (sim.state.dirty < TALENT.game) return no(`A game on you costs ${money(TALENT.game)}.`);
  sim.state.dirty -= TALENT.game; p.played = sim.state.day; p.seen++; const who = sim.state.people[p.who]; who.met = true; sim.feel(who, 3, 'You stood them a game');
  return ok(catchKnown(sim, p) ? (p.catch ? `You have seen enough. ${p.catch === 'thief' ? 'Their hands go places they should not.' : 'They ask too many questions, and write nothing down where you can see.'}` : `You have seen enough. Nothing wrong with ${who.first}.`) : gradeKnown(p) ? `${who.first} is ${GRADES[p.grade].toLowerCase()}. Keep watching to know the rest.` : `You learn a little about ${who.first}.`);
}
export function sign(sim: Sim, p: Prospect): Result {
  const who = sim.state.people[p.who], cost = signPrice(p), T = TRADES[p.trade];
  if (who.crew) return no(`${who.first} works for you already.`); if (crewFull(sim)) return no('Hold more corners to run a bigger crew.'); if (sim.state.dirty < cost) return no(`You need ${money(cost)}.`);
  sim.state.dirty -= cost; who.met = true; who.crew = 'idle'; who.post = p.lot; startsOnDays(sim, who); sim.assign(who, T.role, p.lot); sim.feel(who, 8, 'You gave them a start');
  arrivesKnowing(sim, who, [1, 2, 4][p.grade], T.skill, p.grade);
  const t = of(sim); t.waiting = t.waiting.filter(q => q !== p); if (p.catch) t.late.push({ who: who.id, catch: p.catch, due: sim.state.day + sim.rng.int(...TALENT.after) });
  return ok(`${who.first} is on the payroll, for ${money(sim.wage(who))} a day.`);
}
export function turnAway(sim: Sim, p: Prospect): Result { const t = of(sim); t.waiting = t.waiting.filter(q => q !== p); return ok(`${sim.state.people[p.who].first} finishes the game and goes.`); }

// ---------- the nights ----------
function arrive(sim: Sim, rng: Rng, lot: number, v: Venue) {
  const t = of(sim), here = waitingAt(sim, lot, v), pieces = inUse(sim, lot, v);
  if (here.length >= TALENT.waiting || !rng.chance(Math.min(TALENT.most, TALENT.turns + pieces.length * TALENT.each))) return;
  const taken = new Set([...t.waiting.map(p => p.who), ...sim.state.x.gambling.regulars.map(r => r.who)]);
  const free = sim.state.people.filter(p => p.job === 'street' && !p.crew && p.lot >= 0 && !taken.has(p.id) && p.rel > -15); if (!free.length) return;
  const who = rng.pick(free), trade: Trade = v === 'hall' ? 'muscle' : rng.weighted([['hustler', pieces.filter(f => f.kind === 'arcade').length], ['hacker', pieces.filter(f => f.kind === 'gamedesk').length]] as [Trade, number][]);
  const bag = v === 'hall' && sim.has(lot, 'punchbag') ? 1 : 0;
  t.waiting.push({ who: who.id, lot, trade, grade: rng.weighted([[0, 55], [1, 32], [2, 13]] as [number, number][]), catch: rng.chance(TALENT.bad) ? (rng.chance(0.6) ? 'thief' : 'talker') : null, seen: bag, came: sim.state.day, played: -1 });
  sim.say(`A new face at your ${VENUE[v]}, ${sim.lotName(lot)}: ${sim.name(who)}, looking for work`, 'info');
}
function close(sim: Sim, rng: Rng, lot: number, v: Venue, s: Spot) {
  let take = Math.round(s.take); s.take = 0; s.crowd = 0;
  const b = sim.bizAt(lot)!, watched = sim.guards(b).length > 0;
  if (!watched && take > 0 && rng.chance(sim.has(lot, 'camera') ? TALENT.watched : TALENT.trouble)) {
    sim.say(v === 'hall' ? `A fight broke out at your pool hall, ${sim.lotName(lot)}. The night's takings went in the confusion.` : `Somebody jimmied the coin boxes at your gaming den, ${sim.lotName(lot)}. The night's takings are gone.`, 'bad'); take = 0;
  }
  s.last = take; if (take > 0) { const where = stow(sim, lot, take); sim.bump('earned', take); sim.say(`Your ${VENUE[v]} at ${sim.lotName(lot)} took ${money(take)}. It is ${where} there.`, 'good'); }
  for (const p of waitingAt(sim, lot, v)) p.seen++;
  // Crews the player knows spend an evening at their tables now and then, and think better of them for it.
  // At a pool hall it is whoever was in the room. A den has no corner crews, so a hustle crew may have looked in.
  const guests = v === 'hall' ? guestsOn(sim, lot, sim.state.day - 1) : null;
  if (v === 'hall' ? !!guests : rng.chance(TALENT.visit)) {
    const known = (guests ? [guests] : sim.state.x.rivals.crews.filter(c => c.state === 'here' && c.hustle)).filter(c => knownCrew(sim, c.corner));
    if (known.length) { const q = sim.state.people[rng.pick(known).boss]; sim.feel(q, TALENT.trust, `A night at your ${VENUE[v]}`); sim.say(`${sim.name(q)}'s crew spent the evening at your ${VENUE[v]}`, 'info'); }
  }
}
function hourly(sim: Sim) {
  const { rng } = sim, h = Math.floor(sim.state.hour + 1e-6) % 24;
  for (const v of ['hall', 'den'] as Venue[]) for (const lot of spotLots(sim, v)) {
    const s = spotAt(sim, lot, v);
    if (h === TALENT.closes) { if (s.take > 0 || s.open) close(sim, rng, lot, v, s); continue; }
    if (whyClosed(sim, lot, v)) { s.crowd = 0; continue; }
    if (h === TALENT.opens[v]) arrive(sim, rng, lot, v);
    s.crowd = 0;
    for (const f of inUse(sim, lot, v)) { const g = FURN[f.kind].hang!; for (let i = 0; i < g.seats; i++) if (rng.chance(Math.min(0.9, 0.55 + comfort(sim, lot)))) { s.crowd++; s.take += Math.round(g.fee * tierOutput(f.kind, f.tier)); } }
  }
}
function daily(sim: Sim) {
  const t = of(sim), s = sim.state;
  t.waiting = t.waiting.filter(p => !s.people[p.who].crew && s.people[p.who].job === 'street' && s.day - p.came <= TALENT.stay && piecesIn(sim, p.lot, p.trade === 'muscle' ? 'hall' : 'den').length && sim.bizAt(p.lot)?.faction === 0);
  for (const l of [...t.late]) {
    if (l.due > s.day) continue; t.late = t.late.filter(q => q !== l);
    const p = s.people[l.who]; if (!p.crew) continue; p.crew = null;
    if (l.catch === 'thief') { const n = Math.min(TALENT.take, Math.floor(s.dirty)); s.dirty -= n; sim.say(`${sim.name(p)}, who you signed on, is gone, and ${money(n)} of yours with them`, 'bad'); }
    else { s.x.feds.file += TALENT.file; sim.say(`${sim.name(p)}, who you signed on, was seen getting into a government car. They won't be back.`, 'bad'); }
  }
}
export const talent = {
  fresh: (): Talent => ({ spots: {}, waiting: [], late: [] }),
  hour: hourly, day: daily,
} satisfies Feature<Talent>;
/** Everybody waiting, for the phone. */
export const allWaiting = (sim: Sim): (Prospect & { person: Person })[] => of(sim).waiting.map(p => ({ ...p, person: sim.state.people[p.who] }));
