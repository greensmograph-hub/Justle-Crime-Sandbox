import { money } from '../core/money';
import { clamp } from '../core/rng';
import { GANGS, type Gang } from './data';
import type { Bend, Feature } from './features';
import type { Person, Result, Sim } from './sim';
import { is } from './persona';
import { atPeace, shopsOf } from './rivals';
import { bodyOf, polish, resting, slips, toughFor } from './wellbeing';

/**
 * Crew who learn, get hurt, go to jail, become captains, and can die for good. Anybody who has ever been on the payroll has
 * a record here, by id, and it waits for them if they come back. Work teaches them, and each level is one skill of the
 * player's choosing. From level 6 somebody can be made a captain, whose perk covers the whole outfit.
 */
export type Skill = 'quick' | 'tough' | 'careful' | 'talker' | 'solid';
export type Deed = 'sales' | 'batches' | 'nights' | 'shifts' | 'fights' | 'arrests';
export type Post = 'books' | 'closer' | 'enforcer' | 'eyes' | 'mouthpiece' | 'foreman' | 'veteran';
export interface Member {
  /** Learned since the last level. */ xp: number; level: number; /** Levels not yet turned into a skill. */ points: number; skills: Partial<Record<Skill, number>>; deeds: Partial<Record<Deed, number>>;
  /** 0 to 100. Below CREW.fit they can't work. */ health: number; /** A doctor is looking after them. */ doctor: boolean;
  /** When they get out of jail, or 0. */ jail: number; /** The district whose precinct has them. Not in older saves. */ held?: number; captain: Post | null;
}
export interface Lost { id: number; day: number; how: string; /** Days of support the family still has coming, 0 if they get none. */ support: number; /** Whether they were ever offered it. */ asked: boolean }
export interface Outfit { members: Record<number, Member>; lost: Lost[] }

export const CREW = {
  /** What the first level takes. Each one after takes half as much again, up to the highest level. */ first: 40, more: 1.5, top: 9, /** Steps in one skill. */ steps: 3, /** The level that makes a captain. */ captain: 6,
  learn: { sale: 2, batch: 4, night: 30, shift: 14, raid: 40, job: 40 },
  /** Extra pay for each level and for a captain, and the share paid to somebody who can't work. */ raise: 0.02, rank: 0.25, away: 0.5,
  fit: 50, /** Health back in an hour, alone and with a doctor. */ heal: 1.2, care: 5, /** Odds that somebody who goes down never gets up. */ dies: 0.35,
  /** Health lost in a raid that was beaten back, and in one that was not. */ won: [5, 40] as const, beaten: [40, 130] as const, /** By a runner who meets a rival gang, and how often that happens at full hostility, for each sale. */ jumped: [35, 130] as const, jump: 0.006,
  /** How often a runner stopped by police is arrested. */ arrest: 0.08, /** Hours inside: the first time, more for each time before, and at most. */ term: 30, again: 18, most: 96,
  bail: 150, bailLevel: 40, bailAgain: 80, /** A captain is a bigger catch, so bail is this much more. */ bailCaptain: 3, /** What a family gets each day, and for how long. */ support: 40, days: 10,
};
export const SKILLS: Record<Skill, { label: string; note: string; bend: Partial<Record<Bend, number>> }> = {
  quick: { label: 'Quick hands', note: 'Runners carry 8% more, operators get 2% more from each batch', bend: { work: 1.08 } },
  tough: { label: 'Tough', note: 'Fights 20% harder and gets hurt less', bend: { fight: 1.2 } },
  careful: { label: 'Careful', note: 'Draws 12% less heat, so police stop them less', bend: { heat: 0.88 } },
  talker: { label: 'Smooth talker', note: 'Runners get 3% more for what they sell', bend: {} },
  solid: { label: 'Solid', note: 'Asks for 6% less pay, and is far less likely to inform', bend: { wage: 0.94, rat: 0.6 } },
};
export const SKILL_KEYS = Object.keys(SKILLS) as Skill[];
/** `all` covers the whole outfit, as long as the captain is on their feet and free. `needs` is what they must have lived through first. */
export const POSTS: Record<Post, { label: string; note: string; needs: [Deed, number][]; all: Partial<Record<Bend, number>> }> = {
  books: { label: 'Bookkeeper', note: 'Your places launder 25% more, and the bank takes 20% more a day', needs: [['batches', 20], ['nights', 8]], all: { launder: 1.25, deposit: 1.2 } },
  closer: { label: 'Closer', note: 'Businesses cost 10% less, and supplies 5% less', needs: [['sales', 50]], all: { property: 0.9, cost: 0.95 } },
  enforcer: { label: 'Enforcer', note: 'All your crew fight 25% harder, threats bring 25% more and protection 15% more', needs: [['fights', 2]], all: { fight: 1.25, scare: 1.25, protection: 1.15 } },
  eyes: { label: 'Spotter', note: 'Crimes draw 15% less heat, and you hear of raids 3 hours sooner', needs: [['shifts', 8], ['sales', 80]], all: { heat: 0.85 } },
  mouthpiece: { label: 'Mouthpiece', note: 'Bribes, fines and bail cost 30% less', needs: [['sales', 60], ['nights', 12]], all: { bribe: 0.7, fine: 0.7 } },
  foreman: { label: 'Foreman', note: 'All your crew get 10% more done', needs: [['batches', 30]], all: { work: 1.1 } },
  veteran: { label: 'Old hand', note: 'Your crew serve half the time in jail and hardly ever inform', needs: [['arrests', 1]], all: { rat: 0.4 } },
};
export const POST_KEYS = Object.keys(POSTS) as Post[];
const DEEDS: Record<Deed, (n: number) => string> = {
  sales: n => `${n} sales as a runner`, batches: n => `${n} batches as an operator`, nights: n => `${n} nights running tables or a club`, shifts: n => `${n} days on guard`, fights: n => `${n} ${n === 1 ? 'fight' : 'fights'}`, arrests: n => `${n} ${n === 1 ? 'arrest' : 'arrests'}`,
};

const ok = (text: string): Result => ({ ok: true, text }), no = (text: string): Result => ({ ok: false, text });
const fresh = (): Member => ({ xp: 0, level: 1, points: 0, skills: {}, deeds: {}, health: 100, doctor: false, jail: 0, captain: null });
const NEW: Readonly<Member> = Object.freeze(fresh());
const roll = (sim: Sim, [a, b]: readonly [number, number]) => sim.rng.range(a, b);
const mine = (sim: Sim): Outfit => sim.state.x.crew;
/** What is known about somebody's work. Read only: `keep` is the one to change. */
export const memberOf = (sim: Sim, p: Person): Readonly<Member> => mine(sim).members[p.id] ?? NEW;
const keep = (sim: Sim, p: Person): Member => (mine(sim).members[p.id] ??= fresh());

// ---------- who can work ----------
export const inJail = (sim: Sim, p: Person) => memberOf(sim, p).jail > 0;
export const isHurt = (sim: Sim, p: Person) => memberOf(sim, p).health < CREW.fit;
/** In jail or too badly hurt to work. */
export const laidUp = (sim: Sim, p: Person): boolean => inJail(sim, p) || isHurt(sim, p);
/** A captain out running a scheme, which takes all their time. See schemes.ts. */
export const scheming = (sim: Sim, p: Person): boolean => sim.state.x.schemes.run?.who === p.id;
/** Not there to be counted on: laid up, sent home to sleep, or busy with a scheme. */
export const away = (sim: Sim, p: Person): boolean => laidUp(sim, p) || resting(sim, p) || scheming(sim, p);
/** A captain of this kind who is free and on their feet. */
export const captainFor = (sim: Sim, post: Post): Person | undefined => {
  const { members } = mine(sim); for (const id in members) if (members[id].captain === post) { const p = sim.state.people[id]; if (p.crew && !away(sim, p)) return p; }
  return undefined;
};
/** A few words on how somebody is, or an empty string when there is nothing to say. */
export function plight(sim: Sim, p: Person): string {
  const m = memberOf(sim, p); if (m.jail) return `in jail for ${Math.max(1, Math.ceil(m.jail - sim.now()))}h`;
  return m.health < CREW.fit ? `badly hurt, back in ${hoursToFit(m)}h` : scheming(sim, p) ? 'busy with a scheme' : resting(sim, p) ? `asleep, back in ${Math.max(1, Math.ceil(bodyOf(sim, p).off - sim.now()))}h` : '';
}
export const hoursToFit = (m: Readonly<Member>) => Math.max(1, Math.ceil((CREW.fit - m.health) / (m.doctor ? CREW.care : CREW.heal)));

// ---------- learning ----------
export const nextLevel = (level: number) => Math.round(CREW.first * CREW.more ** (level - 1));
/** Somebody did a piece of work and learned from it. */
export function learn(sim: Sim, p: Person, xp: number, deed?: Deed) {
  const m = keep(sim, p); if (deed) m.deeds[deed] = (m.deeds[deed] ?? 0) + 1;
  if (m.level >= CREW.top) return;
  m.xp += xp * (is(p, 'grafter') ? 1.2 : is(p, 'idler') ? 0.8 : 1);
  while (m.level < CREW.top && m.xp >= nextLevel(m.level)) {
    m.xp -= nextLevel(m.level); m.level++; m.points++;
    sim.say(m.level === CREW.captain ? `${sim.name(p)} is ready to become a captain` : `${sim.name(p)} reached level ${m.level}. Pick what they get better at`, 'good');
  }
  if (m.level >= CREW.top) m.xp = 0;
}
export function teach(sim: Sim, p: Person, k: Skill): Result {
  const m = keep(sim, p), n = m.skills[k] ?? 0;
  if (!p.crew) return no(`${p.first} doesn't work for you.`); if (m.points < 1) return no(`${p.first} has more to learn first.`); if (n >= CREW.steps) return no(`${p.first} can't get any better at that.`);
  m.points--; m.skills[k] = n + 1; return ok(`${p.first} is getting better. ${SKILLS[k].label} ${n + 1} of ${CREW.steps}.`);
}

// ---------- captains ----------
/** What is still missing before somebody can take a post, or null. */
export function missing(sim: Sim, p: Person, post: Post): string | null {
  const m = memberOf(sim, p), { needs } = POSTS[post]; if (needs.some(([d, n]) => (m.deeds[d] ?? 0) >= n)) return null;
  return `Needs ${needs.map(([d, n]) => `${DEEDS[d](n)} (${m.deeds[d] ?? 0} so far)`).join(' or ')}`;
}
/** There is one captain for each post, and nobody changes theirs. */
export function promote(sim: Sim, p: Person, post: Post): Result {
  const m = keep(sim, p), lack = missing(sim, p, post);
  if (!p.crew) return no(`${p.first} doesn't work for you.`); if (m.captain) return no(`${p.first} is a captain already.`);
  if (m.level < CREW.captain) return no(`${p.first} has to reach level ${CREW.captain} first.`); if (lack) return no(`${lack}.`);
  if (sim.crew().some(q => q !== p && memberOf(sim, q).captain === post)) return no('Somebody else has that job.');
  m.captain = post; sim.bump('captains'); sim.feel(p, 8, 'You made them a captain', false); sim.report(`${sim.name(p)} is somebody in this town now`);
  return ok(`${p.first} is your ${POSTS[post].label.toLowerCase()}. ${POSTS[post].note}.`);
}

// ---------- hurt, and worse ----------
/** Takes health off somebody. True if it killed them. */
export function wound(sim: Sim, p: Person, amount: number, how: string): boolean {
  const m = keep(sim, p), was = m.health, dead = 1 - 0.2 * (m.skills.tough ?? 0);
  m.health = Math.max(0, m.health - amount * toughFor(sim, p) * (1 - 0.12 * (m.skills.tough ?? 0)));
  if (m.health > 0) { if (was >= CREW.fit && m.health < CREW.fit) { m.doctor = false; sim.say(`${sim.name(p)} was badly hurt ${how}`, 'bad'); } return false; }
  if (sim.rng.chance(CREW.dies * dead)) { bury(sim, p, how); return true; }
  m.health = 5; m.doctor = false; sim.say(`${sim.name(p)} was nearly killed ${how}`, 'bad'); return false;
}
/** Somebody is gone for good. The people close to them hold it against the player. */
function bury(sim: Sim, p: Person, how: string) {
  const s = sim.state, O = mine(sim);
  O.lost.unshift({ id: p.id, day: s.day, how, support: 0, asked: false });
  for (const l of p.links) { const q = s.people[l.id]; if (l.good) sim.feel(q, q.family === p.family ? -14 : -6, `${p.first} died working for you`, false); }
  vanish(sim, p);
  sim.bump('lost'); sim.report(`${sim.name(p)} was killed ${how}`); sim.say(`${sim.name(p)} was killed ${how}`, 'bad');
}
/** Takes somebody out of the city's people: dead, or gone on to be the player (handover.ts). Their id stays taken. */
export function vanish(sim: Sim, p: Person) {
  const s = sim.state;
  p.crew = null; p.post = -1; p.job = 'gone'; p.met = false; p.favors = 0; delete mine(sim).members[p.id];
  // Nobody can be introduced to them, ask after them or owe them anything any more, but the family is still a family.
  for (const q of s.people) q.links = q.links.filter(l => l.id !== p.id); p.links = [];
  s.jobs = s.jobs.filter(j => { if (j.giver === p.id && j.kind === 'deliver') s.bag.parcel = Math.max(0, s.bag.parcel - 1); return j.giver !== p.id; });
  if (s.x.feds.rat === p.id) { s.x.feds.rat = -1; s.x.feds.hint = false; }
}
export const kinOf = (sim: Sim, l: Lost) => { const p = sim.state.people[l.id]; return sim.state.people.filter(q => q.family === p.family && q.job !== 'gone'); };
/** Pay the family for a while, or stop. */
export function supportFamily(sim: Sim, l: Lost): Result {
  const p = sim.state.people[l.id]; if (l.asked) return no('That is settled.');
  if (sim.state.dirty < CREW.support) return no(`You need ${money(CREW.support)} for the first day.`);
  l.asked = true; l.support = CREW.days - 1; sim.state.dirty -= CREW.support; for (const q of kinOf(sim, l)) sim.feel(q, 6, `You look after ${p.first}'s family`, false);
  return ok(`The ${p.last} family gets ${money(CREW.support)} a day for ${CREW.days} days.`);
}
export const doctorCost = (sim: Sim, p: Person) => Math.round((80 + 2 * (100 - memberOf(sim, p).health)) / 10) * 10;
export function callDoctor(sim: Sim, p: Person): Result {
  const m = keep(sim, p), cost = doctorCost(sim, p); if (m.health > 95) return no(`${p.first} is fine.`); if (m.doctor) return no('The doctor is already there.'); if (m.jail) return no('Not while they are inside.');
  if (sim.state.dirty < cost) return no(`You need ${money(cost)}.`);
  sim.state.dirty -= cost; m.doctor = true; sim.feel(p, 3, 'You paid for a doctor', false); return ok(`A doctor who asks no questions is with ${p.first}.`);
}
/** After a raid nobody but these guards was there for. Some may not have lived through it. */
export function fought(sim: Sim, guards: Person[], won: boolean, where: string) {
  for (const p of guards) { learn(sim, p, CREW.learn.raid, 'fights'); wound(sim, p, roll(sim, won ? CREW.won : CREW.beaten) / Math.sqrt(sim.bend('fight', p)), `defending ${where}`); }
}

// ---------- jail ----------
export const bailCost = (sim: Sim, p: Person) => { const m = memberOf(sim, p); return Math.round(((CREW.bail + CREW.bailLevel * (m.level - 1) + CREW.bailAgain * Math.max(0, (m.deeds.arrests ?? 1) - 1)) * (m.captain ? CREW.bailCaptain : 1) * sim.bend('fine')) / 10) * 10; };
/** The district whose police have them: where they worked when they were taken in. */
export const heldIn = (sim: Sim, p: Person) => memberOf(sim, p).held ?? sim.district(p.post);
/** Police take somebody in. */
export function arrest(sim: Sim, p: Person) {
  const m = keep(sim, p); if (m.jail || !p.crew) return;
  const term = Math.min(CREW.most, CREW.term + CREW.again * (m.deeds.arrests ?? 0)) * (captainFor(sim, 'veteran') ? 0.5 : 1);
  m.deeds.arrests = (m.deeds.arrests ?? 0) + 1; m.jail = sim.now() + term; m.held = sim.district(p.post); sim.say(`${sim.name(p)} was arrested. ${money(bailCost(sim, p))} bail, or ${Math.round(term)} hours inside`, 'bad');
}
export function bail(sim: Sim, p: Person): Result {
  const m = keep(sim, p), cost = bailCost(sim, p); if (!m.jail) return no(`${p.first} is free.`);
  if (sim.state.dirty < cost) return no(`Bail is ${money(cost)} in cash.`);
  sim.state.dirty -= cost; m.jail = 0; sim.feel(p, 6, 'You bailed them out', false); return ok(`${p.first} is out, and won't forget it.`);
}
/** The case against them is lost, and with it everything the police had on them. See `loseCase` in precinct.ts. */
export function acquit(sim: Sim, p: Person) { const m = keep(sim, p); m.jail = 0; m.deeds.arrests = 0; sim.feel(p, 12, 'You made their case go away', false); }

/** Somebody who comes onto the payroll already knowing the work, see talent.ts. */
export function arrivesKnowing(sim: Sim, p: Person, level: number, skill: Skill, steps: number) { const m = keep(sim, p); m.level = Math.max(m.level, level); if (steps) m.skills[skill] = Math.max(m.skills[skill] ?? 0, steps); }

// ---------- at work ----------
/** What a runner keeps of the price, as a share. */
export const cutOf = (sim: Sim, p: Person) => 0.85 + 0.03 * (memberOf(sim, p).skills.talker ?? 0) + polish(sim, p);
/** Goods an operator gets out of a batch on top of what the machine gives. Somebody tired spoils a few, so it can be less than nothing. */
export function extraFrom(sim: Sim, p: Person, units: number) { const n = units * (0.02 * (memberOf(sim, p).skills.quick ?? 0) + (captainFor(sim, 'foreman') ? 0.03 : 0)) + slips(sim, p, units); return n ? Math.max(-units, Math.floor(n + sim.rng.next())) : 0; }
/** Whether a runner is set upon by a gang that hates the player. */
export function ambushed(sim: Sim, p: Person, corner: number): boolean {
  const s = sim.state, by = sim.control(corner), g = by > 0 ? (by as Gang) : GANGS.reduce((a, b) => (s.hostility[b] > s.hostility[a] ? b : a));
  if (s.hostility[g] < 40 || atPeace(sim, g) || !shopsOf(sim, g).length || !sim.rng.chance((s.hostility[g] / 100) * CREW.jump)) return false;
  learn(sim, p, CREW.learn.raid / 2, 'fights'); sim.say(`The ${sim.factionName(g)} jumped ${p.first} and took the goods`, 'bad'); wound(sim, p, roll(sim, CREW.jumped) / Math.sqrt(sim.bend('fight', p)), `by the ${sim.factionName(g)}`); return true;
}

export const crew = {
  fresh: (): Outfit => ({ members: {}, lost: [] }),
  hour(sim) {
    const { members } = mine(sim);
    for (const id in members) {
      const m = members[id], p = sim.state.people[id];
      if (m.jail && sim.now() >= m.jail) { m.jail = 0; if (p.crew) { sim.feel(p, -5, 'You let them sit in jail', false); sim.say(`${sim.name(p)} is out of jail`); } }
      if (m.health < 100) { const low = m.health < CREW.fit; m.health = clamp(m.health + (m.doctor ? CREW.care : CREW.heal), 0, 100); if (m.health >= 100) m.doctor = false; if (low && m.health >= CREW.fit && p.crew) sim.say(`${sim.name(p)} is back on their feet`, 'good'); }
    }
  },
  day(sim) {
    const s = sim.state;
    for (const p of sim.crew()) if ((p.crew === 'guard' || p.crew === 'hacker') && !away(sim, p)) learn(sim, p, CREW.learn.shift, 'shifts');
    for (const l of mine(sim).lost) if (l.support > 0) {
      const p = s.people[l.id];
      if (s.dirty < CREW.support) { l.support = 0; for (const q of kinOf(sim, l)) sim.feel(q, -8, `You stopped paying ${p.first}'s family`, false); sim.say(`You couldn't pay the ${p.last} family`, 'bad'); continue; }
      s.dirty -= CREW.support; if (!--l.support) for (const q of kinOf(sim, l)) sim.feel(q, 8, `You kept your word to ${p.first}'s family`, false);
    }
  },
  shift: away,
  // Every captain can look after one more.
  crewRoom: sim => sim.crew().filter(p => memberOf(sim, p).captain && !laidUp(sim, p)).length,
  bend(sim, what, p) {
    let n = 1; const { members } = mine(sim);
    if (p?.crew) {
      const m = memberOf(sim, p); for (const k in m.skills) n *= (SKILLS[k as Skill].bend[what] ?? 1) ** m.skills[k as Skill]!;
      if (what === 'wage') n *= (1 + CREW.raise * (m.level - 1)) * (m.captain ? 1 + CREW.rank : 1) * (laidUp(sim, p) ? CREW.away : 1);
      // Somebody left in a cell has time to think about a deal.
      if (what === 'rat' && m.jail) n *= 1.6;
    }
    for (const id in members) { const post = members[id].captain, f = post && POSTS[post].all[what]; if (f) { const c = sim.state.people[id]; if (c.crew && !away(sim, c)) n *= f; } }
    return n;
  },
} satisfies Feature<Outfit>;
