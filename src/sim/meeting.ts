import { money } from '../core/money';
import { clubSize } from '../world/nightspots';
import { Rng } from '../core/rng';
import { fear, mindOf, opinion, remember, vassal } from './bosses';
import { GANGS, type Gang } from './data';
import type { Feature } from './features';
import { expose, holdOf, holding, secretOf } from './leverage';
import { allianceNow } from './alliance';
import { backed } from './rise';
import { lotOf, lotPoint } from '../world/city';
import { placeLevel, planOf } from '../world/interior';
import { fieldOffice } from './feds';
import { bossOf, fell, fighting, isHideout, low, outfitOf, person, seal, startWar, the, type Temper } from './rivals';
import type { Result, Sim } from './sim';
import { warNow } from './war';

/**
 * The bosses' meeting. It is called rarely, over something that concerns everybody, with a few days' notice to work on them.
 * It is held in the evening in one of the big rooms in town: the table itself is set up by src/game/meeting.ts.
 * Each boss votes for their own reasons. It is how the city can be won without finishing anybody off, and it can also be a trap.
 */
export type Motion = 'seat' | 'head' | 'truce' | 'corners' | 'supply' | 'hit' | 'you';
export const MEET = {
  /** Days a war has been on before the first one, days of notice, and days between one and the next. */ settle: 4, notice: 3, apart: 12,
  /** Daily odds of one being called once there is something to talk about, and the heat that counts as something. */ odds: 0.25, heat: 40, rise: 40,
  /** What a boss wants to vote the player's way, before temper, and the fear at which a threat works. */ bribe: 2000, scare: 45,
  /** How long what is agreed lasts, and what each boss in on the shared order is worth to the player a day. */ lasts: 10, share: 150,
  /** The hour the table is open from, and how wide and long a room has to be to hold it. */ from: 20, wide: 8, long: 9,
};
const BRIBE: Record<Temper, number> = { greedy: 0.6, careful: 1, hothead: 1.3, proud: 2 };
export interface Meeting {
  motion: Motion; /** Whom a `hit` is about, or 0. */ on: Gang | 0; day: number;
  /** The room it is held in, by place number, and the building's front, to find it by. */ place: number; x: number; z: number;
  /** Bosses whose vote the player already has, and those whose vote no longer counts. */ pledged: Gang[]; silenced: Gang[];
  /** The player is at the table. */ seated: boolean; backed: Gang | 0; /** A boss means to have the player killed there, or 0. */ trap: Gang | 0;
}
export interface Meetings {
  now: Meeting | null; next: number; /** 0: the player is only talked about. 1: they have a seat. 2: they head the table. */ standing: 0 | 1 | 2;
  supply: { from: Gang[]; until: number } | null; leave: { on: Gang; from: Gang[]; until: number } | null;
  /** The last vote, in words. */ last: string;
}
const of = (sim: Sim): Meetings => sim.state.x.meeting;
export const meetingNow = (sim: Sim) => of(sim).now;
export const place = (sim: Sim) => of(sim).standing;
/** Whether the player heads the table, which leaves no boss against them. */
export const head = (sim: Sim) => of(sim)?.standing === 2;
/** Bosses who leave the player to deal with this gang as they like. */
export const allowed = (sim: Sim, q: Gang, on: Gang) => { const l = of(sim).leave; return !!l && l.on === on && sim.state.day < l.until && l.from.includes(q); };
const ok = (text: string): Result => ({ ok: true, text }), no = (text: string): Result => ({ ok: false, text });
const say = (sim: Sim, text: string, tone: 'good' | 'bad' | 'info' = 'info') => { sim.report(text); sim.say(text, tone); };
const bossName = (sim: Sim, g: Gang) => { const b = bossOf(outfitOf(sim, g)); return b ? sim.name(person(sim, b)) : 'Their boss'; };

/** Who sits at the table: every boss still standing. Those who work for the player vote as told. */
export const table = (sim: Sim) => GANGS.filter(g => !outfitOf(sim, g).gone && !!bossOf(outfitOf(sim, g)));
export function motionText(sim: Sim, m: Motion, on: Gang | 0) {
  return { seat: 'Whether you get a seat at the table', head: 'Whether you head the table', truce: 'A truce all round', corners: 'Everybody keeps the corners they have',
    supply: 'One order to the cartel, shared', hit: `Leave to go after ${on ? low(sim, on) : 'a gang'}`, you: 'Leave to go after you' }[m];
}

// ---------- the vote ----------
/** Above zero is a vote for it. */
export function lean(sim: Sim, g: Gang): number {
  const m = of(sim).now!, o = outfitOf(sim, g), t = o.temper;
  if (vassal(sim, g) || holding(sim, g) || m.pledged.includes(g)) return m.motion === 'you' ? -100 : 100;
  const view = opinion(sim, g).total, scared = fear(sim, g), war = o.war ? 15 : 0, feud = GANGS.some(q => q !== g && !outfitOf(sim, q).gone && fighting(sim, g, q)) ? 20 : 0;
  const n: Record<Motion, number> = {
    seat: view + (scared - 40) / 2 + (t === 'proud' ? -10 : t === 'greedy' ? 5 : 0),
    head: view - HEAD_WANTS + (scared - 45) / 2 + (t === 'proud' ? -15 : 0),
    truce: 5 + feud + war + view / 3 + (t === 'careful' ? 20 : t === 'hothead' ? -20 : 0),
    corners: view / 2 + (t === 'careful' ? 15 : t === 'greedy' ? -15 : 0) + (scared - 40) / 3,
    supply: view / 2 + (t === 'greedy' ? 25 : t === 'proud' ? -10 : 5),
    hit: m.on === g ? -100 : view / 2 + (m.on && fighting(sim, g, m.on) ? 30 : -10) + (t === 'greedy' ? 10 : t === 'careful' ? -10 : 0),
    you: -view - (scared >= MEET.scare ? 30 : 0) - 15 + (t === 'hothead' ? 15 : t === 'careful' ? -10 : 0),
  };
  return Math.round(n[m.motion]);
}
/** What a boss has to think of the player, on top of being willing, to have them over everybody. */
const HEAD_WANTS = 20;
export const voters = (sim: Sim) => table(sim).filter(g => !of(sim).now?.silenced.includes(g));
export const tally = (sim: Sim) => { const v = voters(sim), yes = v.filter(g => lean(sim, g) > 0); return { yes, no: v.filter(g => !yes.includes(g)) }; };
/** Half carries it. Heading the table takes every boss. */
export function carries(sim: Sim) { const t = tally(sim), m = of(sim).now!; return m.motion === 'head' ? !t.no.length && !!t.yes.length : t.yes.length > 0 && t.yes.length >= t.no.length; }

// ---------- working on them ----------
const open = (sim: Sim, g: Gang): string | null => (!of(sim).now ? 'There is no meeting.' : !voters(sim).includes(g) || vassal(sim, g) || holding(sim, g) || of(sim).now!.pledged.includes(g) ? 'There is nothing to ask them for.' : null);
const pledge = (sim: Sim, g: Gang, text: string) => { of(sim).now!.pledged.push(g); return ok(text); };
/** Cash buys the smaller motions. Putting somebody over everybody takes trust, fear, a favor or a secret. */
export const forSale = (sim: Sim) => of(sim).now?.motion !== 'head';
export const bribePrice = (sim: Sim, g: Gang) => Math.round(MEET.bribe * BRIBE[outfitOf(sim, g).temper] / 100) * 100;
export const tooProud = (sim: Sim, g: Gang) => outfitOf(sim, g).temper === 'proud' && opinion(sim, g).total < 0;
export function bribe(sim: Sim, g: Gang): Result {
  const why = open(sim, g); if (why) return no(why); if (!forSale(sim)) return no('"Money doesn\'t buy that chair."'); const n = bribePrice(sim, g); if (sim.state.dirty < n) return no(`It would take ${money(n)}.`);
  if (tooProud(sim, g)) return no('"Do I look like I can be bought?"');
  sim.state.dirty -= n; sim.state.gangCash[g] += n; return pledge(sim, g, '"Consider my hand raised."');
}
export function callFavor(sim: Sim, g: Gang): Result {
  const why = open(sim, g), h = holdOf(sim, g); if (why) return no(why); if (h.favors < 1) return no('They don\'t owe you one.');
  h.favors--; return pledge(sim, g, '"I owe you. You have my vote."');
}
export function threaten(sim: Sim, g: Gang): Result {
  const why = open(sim, g); if (why) return no(why);
  if (fear(sim, g) >= MEET.scare) return pledge(sim, g, '"...All right. My vote."');
  remember(sim, g, 'threatened'); return no('"You come to me with that? Get out."');
}

// ---------- at the table ----------
export const canSit = (sim: Sim) => !!of(sim).now && sim.state.day === of(sim).now!.day && sim.state.hour >= MEET.from;
/** How many people with guns the player can bring: guards, and one for every 20 of a backed crew's muscle. */
export const armed = (sim: Sim) => sim.crew().filter(p => p.crew === 'guard').length + Math.floor(backed(sim).filter(q => !q.c.hustle && q.r.standing === 'with').reduce((n, q) => n + q.r.shape.muscle, 0) / 20);
export function sit(sim: Sim): Result {
  const m = of(sim).now; if (!m || !canSit(sim)) return no(`They sit down on the night, from ${MEET.from - 12} PM.`); if (m.seated) return no('You are at the table.');
  m.seated = true;
  if (!m.trap) return ok('Everybody is here. Nobody takes their coat off.');
  // The shooting itself happens in the room.
  const g = m.trap; of(sim).now = null; of(sim).next = sim.state.day + MEET.apart;
  remember(sim, g, 'noise'); startWar(sim, g, `It was a set-up. ${bossName(sim, g)} had guns waiting at the table`);
  return no('It\'s a setup!');
}
/** Somebody started something at the table: it is over, and nobody who came forgives it. */
export function broken(sim: Sim): void {
  const t = of(sim); if (!t.now) return; t.now = null; t.next = sim.state.day + MEET.apart;
  for (const g of table(sim)) if (!vassal(sim, g)) startWar(sim, g, `The meeting ended in blood. ${the(sim, g)} blame you`);
}

// ---------- where ----------
export interface Hall { place: number; x: number; z: number }
/** The large venues: warehouses and large clubs with room for a long table, that are neither the player's nor anybody's home. */
export function halls(sim: Sim): Hall[] {
  const { city } = sim, office = fieldOffice(sim), out: Hall[] = [], small: Hall[] = [];
  let large = false;
  for (const l of city.lots) {
    if (!l.id || l.id === city.home || l.slant || l.mark || sim.bizAt(l.id)?.faction === 0) continue;
    const at = lotPoint(l, 0), size = clubSize(l); large ||= size === 'large';
    for (const level of planOf(city, l.id).levels) for (const r of level.rooms) {
      if ((r.kind !== 'warehouse' && r.kind !== 'club') || r.annex || r.place < 0 || r.place === office || isHideout(sim, r.place) || placeLevel(city, r.place) !== level.n) continue;
      const a = r.u1 - r.u0, b = r.v1 - r.v0; // A large club is long and narrow, but has the floor for it.
      if (Math.min(a, b) < (size === 'large' ? 7 : MEET.wide) || Math.max(a, b) < MEET.long || out.some(q => q.place === r.place) || small.some(q => q.place === r.place)) continue;
      (r.kind === 'warehouse' || size === 'large' ? out : small).push({ place: r.place, ...at });
    }
  }
  // A game from before there were large clubs makes do with the smaller ones that have the floor for it.
  return large ? out : [...out, ...small];
}
/** The room picked turned out to be too full. Somewhere else, the same night. */
export function moveMeeting(sim: Sim): { x: number; z: number; label: string } | null {
  const m = of(sim).now; if (!m) return null; const rooms = halls(sim).filter(q => q.place !== m.place); if (!rooms.length) return null;
  // Each try is another room, so it can't go back and forth between two full ones.
  Object.assign(m, rooms[(rooms.findIndex(q => q.place > m.place) + rooms.length) % rooms.length]);
  say(sim, `They moved the meeting. It is at ${venue(sim)} now`); return { x: m.x, z: m.z, label: 'The bosses\' meeting' };
}
/** Where it is, in words. */
export const venue = (sim: Sim) => { const m = of(sim).now!; return `${sim.lotName(lotOf(m.place))}, ${sim.directions(lotOf(m.place))}`; };
/** Side with one boss in front of the others. Their vote is yours, and anyone feuding with them takes note. */
export function back_(sim: Sim, g: Gang): Result {
  const m = of(sim).now; if (!m?.seated || m.backed) return no(m?.backed ? 'You have already picked a side.' : 'You are not at the table.');
  const why = open(sim, g); if (why) return no(why); if (!forSale(sim)) return no('A show of support doesn\'t buy that chair.'); m.backed = g;
  for (const q of table(sim)) if (q !== g && !vassal(sim, q) && fighting(sim, g, q)) remember(sim, q, 'sided');
  return pledge(sim, g, `${bossName(sim, g)} nods. "That's noted."`);
}
/** Put a boss's secret on the table. They lose their say, and everything that comes with it getting out. */
export function callOut(sim: Sim, g: Gang): Result {
  const m = of(sim).now; if (!m?.seated) return no('You are not at the table.'); if (!secretOf(sim, g) || m.silenced.includes(g)) return no('You have nothing on them.');
  m.silenced.push(g); m.pledged = m.pledged.filter(q => q !== g); expose(sim, g); return ok(`The table goes quiet. Nobody is listening to ${bossName(sim, g)} tonight.`);
}
export function walkOut(sim: Sim): Result {
  const t = of(sim); if (!t.now?.seated) return no('You are not at the table.'); for (const g of voters(sim)) if (!vassal(sim, g)) remember(sim, g, 'walkedOut');
  t.now = null; t.next = sim.state.day + MEET.apart; return ok('You push your chair back and leave. Nothing is agreed.');
}
/** Whether the player has enough people to take the whole table. */
export const canStrike = (sim: Sim) => !!of(sim).now?.seated && armed(sim) >= 2;
export function massacre(sim: Sim): Result {
  if (!canStrike(sim)) return no('You did not bring enough people.'); const t = of(sim), there = table(sim).filter(g => !vassal(sim, g));
  t.now = null; t.next = Number.MAX_SAFE_INTEGER; t.standing = 0; t.supply = null; t.leave = null;
  for (const g of there) { const b = bossOf(outfitOf(sim, g)); if (b) fell(sim, b.who); }
  for (const g of there) if (!outfitOf(sim, g).gone) startWar(sim, g, `${the(sim, g)} will not forgive what you did at the table`);
  for (let d = 0; d < sim.state.heat.length; d++) sim.state.heat[d] = 100;
  say(sim, 'Nobody who sat down with you got up. The whole city knows who did it', 'bad'); return ok('It is over in seconds.');
}
export function vote(sim: Sim): Result {
  const t = of(sim), m = t.now; if (!m) return no('There is no meeting.');
  const passed = carries(sim) && !(m.motion === 'head' && !m.seated) && !(m.motion === 'seat' && !m.seated), { yes } = tally(sim), free = yes.filter(g => !vassal(sim, g)), count = `${yes.length} for, ${voters(sim).length - yes.length} against`;
  t.now = null; t.next = sim.state.day + MEET.apart; t.last = `${motionText(sim, m.motion, m.on)}: ${passed ? 'carried' : 'thrown out'}, ${count}.`;
  if (passed) {
    if (m.motion === 'seat') t.standing = 1;
    if (m.motion === 'head') t.standing = 2;
    if (m.motion === 'truce' || m.motion === 'head') for (const a of yes) for (const b of yes) delete sim.state.x.rivals.feuds[`${Math.min(a, b)}-${Math.max(a, b)}`];
    // What they agree while the player is away is between themselves: it doesn't tie the player to anybody.
    if (m.seated && (m.motion === 'truce' || m.motion === 'head')) for (const g of free) seal(sim, g, 'peace', 0);
    if (m.seated && m.motion === 'corners') for (const g of free) seal(sim, g, 'turf', 0);
    if (m.seated && m.motion === 'supply') t.supply = { from: free, until: sim.state.day + MEET.lasts };
    if (m.motion === 'hit' && m.on) t.leave = { on: m.on, from: free, until: sim.state.day + MEET.lasts };
    if (m.motion === 'you') for (const g of free) startWar(sim, g, `The table has decided. ${the(sim, g)} are coming for you`);
  }
  say(sim, t.last, passed === (m.motion !== 'you') ? 'good' : 'bad'); return ok(t.last);
}
/** A player with a seat picks what is put to the table. */
export function motions(sim: Sim): { motion: Motion; on: Gang | 0 }[] {
  if (!of(sim).standing) return [];
  return [...(['truce', 'corners', 'supply', 'head'] as Motion[]).map(motion => ({ motion, on: 0 as const })), ...table(sim).filter(g => !vassal(sim, g)).map(g => ({ motion: 'hit' as Motion, on: g }))];
}
export function propose(sim: Sim, motion: Motion, on: Gang | 0): Result {
  const m = of(sim).now; if (!m || !motions(sim).some(q => q.motion === motion && q.on === on)) return no('That is not yours to put to them.');
  if (m.motion === 'you') return no('Tonight they are here to talk about you.');
  if (m.motion !== motion || m.on !== on) { m.motion = motion; m.on = on; m.pledged = []; } return ok(`${motionText(sim, motion, on)}. It goes on the table.`);
}

// ---------- calling it ----------
/** What there is to meet about, if anything. */
function cause(sim: Sim): { motion: Motion; on: Gang | 0; why: string } | null {
  const s = sim.state, t = of(sim), at = table(sim).filter(g => !vassal(sim, g)); if (at.length < 2) return null;
  const dead = at.find(g => (mindOf(sim, g).deeds.find(e => e.is === 'killedBoss')?.day ?? -99) > s.day - 3);
  if (dead) return { motion: 'you', on: 0, why: 'A boss is dead, and they want to talk about who did it' };
  if (!t.standing && sim.corners(0) * 4 + sim.owned().length * 5 >= MEET.rise) return { motion: 'seat', on: 0, why: 'You have got too big to ignore' };
  if (at.some(a => at.some(b => a < b && fighting(sim, a, b)))) return { motion: 'truce', on: 0, why: 'Two of them are at war, and it is bad for business' };
  if (s.heat.reduce((n, h) => n + h, 0) / s.heat.length >= MEET.heat) return { motion: 'truce', on: 0, why: 'The police are everywhere, and somebody has to calm it down' };
  return t.standing ? { motion: 'truce', on: 0, why: 'It is time the table met' } : null;
}
export function call(sim: Sim, motion: Motion, on: Gang | 0, why: string, rng: Rng) {
  // Somebody who hates the player, and isn't scared or held, may mean to end it at the table.
  const sore = table(sim).find(g => !vassal(sim, g) && !holding(sim, g) && opinion(sim, g).total <= -50 && fear(sim, g) < MEET.scare && (outfitOf(sim, g).temper === 'hothead' || !!allianceNow(sim)?.members.includes(g)));
  const trap = sore && rng.chance(0.4) ? sore : 0, rooms = halls(sim); if (!rooms.length) return;
  of(sim).now = { motion, on, day: sim.state.day + MEET.notice, ...rng.pick(rooms), pledged: [], silenced: [], seated: false, backed: 0, trap };
  say(sim, `The bosses meet in ${MEET.notice} days, at ${venue(sim)}. ${why}`, motion === 'you' ? 'bad' : 'info');
  if (trap && rng.chance(0.6)) say(sim, `Your people don't like it. ${bossName(sim, trap)} has been asking who you will bring`, 'bad');
}
function day(sim: Sim) {
  const s = sim.state, t = of(sim), rng = new Rng(s.seed ^ Math.imul(s.day, 0x1b873593)), w = warNow(sim);
  if (t.supply) { if (s.day >= t.supply.until) t.supply = null; else { const n = t.supply.from.filter(g => !outfitOf(sim, g).gone).length * MEET.share; s.dirty += n; if (n) sim.bump('earned', n); } }
  // Once the war is over there is nothing left to meet about.
  if (!w) { t.now = null; return; }
  if (t.now) { if (s.day > t.now.day) vote(sim); return; }
  if (s.day - w.since < MEET.settle || s.day < t.next) return;
  const c = cause(sim); if (c && rng.chance(MEET.odds)) call(sim, c.motion, c.on, c.why, rng);
}
export const meeting = { fresh: (): Meetings => ({ now: null, next: 0, standing: 0, supply: null, leave: null, last: '' }), day } satisfies Feature<Meetings>;
