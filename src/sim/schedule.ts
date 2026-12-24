import type { BizKind } from '../world/city';
import type { RoomKind } from '../world/interior';
import { away } from './crew';
import { BANK_HOURS } from './data';
import { watching } from './pressure';
import type { Feature } from './features';
import type { Person, Result, Role, Sim } from './sim';

/**
 * One timetable for everybody. Every kind of job has its hours in the tables here, and whoever has none of their own is worked
 * out from who they are and what time it is, so nothing is saved about them. Only the shifts given to crew are kept.
 * What it looks like in the street is in src/game/schedule.ts.
 */
export type Hours = readonly [from: number, to: number];
export type Shift = 'day' | 'night' | 'all';
export interface Shifts { /** By person. Nobody listed works around the clock, which is what everybody did in older saves. */ crew: Record<number, Shift> }

/** Whether a time of day falls inside these hours, which may run past midnight. */
export const within = (hour: number, [a, b]: Hours) => { const h = ((hour % 24) + 24) % 24; return b - a >= 24 || (a < b ? h >= a && h < b : h >= a || h < b); };
/** Hours from one time of day until another comes round. */
export const until = (hour: number, to: number) => (((to - hour) % 24) + 24) % 24;
export const clock = (h: number) => `${((h + 11) % 12) + 1} ${h % 24 < 12 ? 'AM' : 'PM'}`;

/** When each kind of business is open. */
export const HOURS: Record<BizKind, [number, number]> = {
  corner: [6, 23], garden: [8, 18], print: [9, 18], diner: [6, 22], laundry: [7, 23], pawn: [10, 19], garage: [8, 19], barber: [9, 19], phones: [10, 20],
  video: [11, 24], streetwear: [11, 20], jewelry: [10, 18], miner: [9, 21], clicks: [9, 21], render: [9, 21], bank: [BANK_HOURS[0], BANK_HOURS[1]], checks: [9, 21], home: [0, 24],
  gas: [0, 24], liquor: [10, 24], gym: [6, 23], tattoo: [12, 22], records: [10, 21], arcade: [11, 24], gallery: [11, 23], cycles: [9, 20],
  // The night trades open in the early evening and shut in the small hours.
  bar: [17, 3], chop: [18, 4],
};
/** Everybody else with a job to be at. */
export const JOBS = {
  office: [9, 17], sergeant: [7, 23], candidate: [9, 21], clerk: [6, 22], gang: [10, 22], corner: [8, 2], /** A crew's day on their corner, and their night at the pool hall. */ street: [8, 18], hall: [18, 2], /** Hustle crews keep later hours, and stay in. */ den: [12, 4], cleaner: [18, 23],
} satisfies Record<string, Hours>;
/** The two halves of a day for crew. Whoever runs tables or a club comes in at night before it opens. */
export const SHIFTS: Record<Shift, { label: string; hours: Hours }> = { day: { label: 'Days', hours: [8, 20] }, night: { label: 'Nights', hours: [20, 8] }, all: { label: 'Around the clock', hours: [0, 24] } };
const LATE: Hours = [17, 5];
export const SCHEDULE = {
  /** Pay for half a day, against a whole one. */ pay: 0.6,
  /** Heat from what crew do in the dark, when there are fewer to see it. */ dark: 0.75, night: [20, 6] as Hours,
  /** Odds of a break-in at a place where somebody other than a guard is at work, and what each of them adds to beating off a raid, for up to two. */ staffed: 0.7, stands: 0.08,
};

// ---------- crew ----------
/** What somebody on the payroll works. Anybody who might join starts on days. */
export const shiftOf = (sim: Sim, p: Person): Shift => (p.crew ? sim.state.x.schedule.crew[p.id] ?? 'all' : 'day');
export const hoursOf = (sim: Sim, p: Person, role: Role | null = p.crew): Hours => { const s = shiftOf(sim, p); return s === 'night' && role === 'manager' ? LATE : SHIFTS[s].hours; };
/** Whether it is their time to work. A day off is a day off. */
export const onClock = (sim: Sim, p: Person, hour = sim.state.hour) => within(hour, hoursOf(sim, p));
/** At work this minute: on their shift, free and on their feet. */
export const working = (sim: Sim, p: Person) => !!p.crew && !away(sim, p) && onClock(sim, p);
/** Hours until they are next at work, 0 while they are. */
export const dueIn = (sim: Sim, p: Person) => (onClock(sim, p) ? 0 : until(sim.state.hour, hoursOf(sim, p)[0]));
/** How much of the payroll somebody takes up: half a place for half a day. */
export const share = (sim: Sim, p: Person) => (shiftOf(sim, p) === 'all' ? 1 : 0.5);
export const crewUsed = (sim: Sim) => sim.crew().reduce((n, p) => n + share(sim, p), 0);
/** Whether there is no room for even one more on half days. */
export const crewFull = (sim: Sim) => crewUsed(sim) + 0.5 > sim.crewCap();
/** A new face starts on days. Whoever puts somebody on the payroll calls this. */
export const startsOnDays = (sim: Sim, p: Person) => { sim.state.x.schedule.crew[p.id] = 'day'; };
/** Moves somebody to another shift. Working around the clock takes up a whole place. */
export function setShift(sim: Sim, p: Person, to: Shift): Result {
  if (!p.crew) return { ok: false, text: `${p.first} doesn't work for you.` };
  if (to === 'day' && p.crew === 'manager') return { ok: false, text: `Tables and clubs only run at night. Take ${p.first} off that first.` };
  const was = shiftOf(sim, p); if (to === was) return { ok: true, text: `${p.first} works ${shiftText(sim, p)}.` };
  if (to === 'all' && was !== 'all' && crewUsed(sim) + 0.5 > sim.crewCap()) return { ok: false, text: 'Around the clock takes up two shifts, and you have no room for another. Hold more corners first.' };
  if (to === 'all') delete sim.state.x.schedule.crew[p.id]; else sim.state.x.schedule.crew[p.id] = to;
  return { ok: true, text: `${p.first} works ${shiftText(sim, p)} now.` };
}
/** Tables and clubs only run at night, so somebody on days who is put in charge of one changes over. */
export const suits = (sim: Sim, p: Person, role: Role) => { if (role === 'manager' && shiftOf(sim, p) === 'day') sim.state.x.schedule.crew[p.id] = 'night'; };
export const shiftText = (sim: Sim, p: Person) => { const s = shiftOf(sim, p), [a, b] = hoursOf(sim, p); return s === 'all' ? 'around the clock' : `${s === 'day' ? 'days' : 'nights'}, ${clock(a)} to ${clock(b)}`; };
/** Whether somebody is at work, for lists and cards. Nothing for whoever never goes home. */
export const clockText = (sim: Sim, p: Person) => (shiftOf(sim, p) === 'all' || p.crew === 'idle' ? '' : onClock(sim, p) ? `on until ${clock(hoursOf(sim, p)[1])}` : `off until ${clock(hoursOf(sim, p)[0])}`);

/**
 * The break in the middle of a shift, as a time of day to start and one to end. It costs no work. Mates take theirs one after
 * the other, and somebody who never goes home has one twice a day.
 */
export function breakOf(sim: Sim, p: Person): { hours: Hours; meal: boolean } {
  const [from, to] = hoursOf(sim, p), all = shiftOf(sim, p) === 'all', start = all ? (within(sim.state.hour, [6, 18]) ? 11 : 23) : from + (to > from ? to - from : to + 24 - from) / 2 - 1, at = (start + (p.id % 4) * 0.75) % 24;
  return { hours: [at, (at + 0.75) % 24], meal: (p.id + sim.state.day) % 2 === 0 };
}
export const onBreak = (sim: Sim, p: Person) => working(sim, p) && within(sim.state.hour, breakOf(sim, p).hours);
/** Whether there is anybody at a place to see somebody off, by night: `[guards, others]`. Burglars come after dark. */
export const nightWatch = (sim: Sim, lot: number) => { let guards = 0, others = 0; for (const p of sim.state.people) if (p.crew && p.crew !== 'idle' && p.post === lot && !away(sim, p) && within(1, hoursOf(sim, p)) && watching(sim, p) < 0) p.crew === 'guard' ? guards++ : others++; return { guards, others }; };
/** Hands at a place right now, apart from the guards. */
export const handsAt = (sim: Sim, lot: number) => sim.state.people.reduce((n, p) => n + Number(!!p.crew && p.crew !== 'idle' && p.crew !== 'guard' && p.post === lot && working(sim, p)), 0);

// ---------- everybody else ----------
/** A number from 0 to 1 that stays with somebody, so that two people never keep quite the same hours. */
export const habit = (id: number, n = 0) => { let h = Math.imul((id + 1) ^ (n * 0x9e3779b1), 0x85ebca6b) >>> 0; h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35) >>> 0; return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
/** When somebody with no shop and no boss is out and about: early birds, most people, and those who live by night. */
export function outHours(p: { id: number }): Hours { const r = habit(p.id), late = habit(p.id, 1); return r < 0.2 ? [5 + Math.floor(late * 2), 15 + Math.floor(late * 4)] : r < 0.8 ? [8 + Math.floor(late * 3), 19 + Math.floor(late * 4)] : [15 + Math.floor(late * 4), (1 + Math.floor(late * 4)) % 24]; }
export const aboutText = (p: { id: number }) => { const [a, b] = outHours(p); return `out ${clock(a)} to ${clock(b)}`; };
/** How many are out on the pavements, against the busiest hour of the day, and the same for the roads. */
export const bustle = (hour: number) => { const h = hour % 24, at = [0.3, 0.25, 0.2, 0.2, 0.25, 0.4, 0.6, 0.85, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0.9, 0.75, 0.6, 0.45, 0.4], i = Math.floor(h); return at[i] + (at[(i + 1) % 24] - at[i]) * (h - i); };

/** Who is in a room of a building, by what they are there for. `id` tells the people of one room apart. */
export function inRoom(role: 'resident' | 'worker' | 'staff' | 'guest' | 'dancer', room: RoomKind | undefined, hour: number, id: number): boolean {
  const h = habit(id, 3);
  if (room === 'office' || room === 'manager') return within(hour - h * 0.75, JOBS.office) || (h > 0.9 && within(hour, JOBS.cleaner));
  // Homes empty out while people are at work, though somebody often stays in.
  if (role === 'resident') return h < 0.45 || !within(hour - h, [9, 17]);
  if (role === 'worker') return h < 0.25 || within(hour - h, [7, 19]);
  return true;
}

export const schedule = {
  fresh: (): Shifts => ({ crew: {} }),
  day(sim) { const { crew } = sim.state.x.schedule; for (const id in crew) if (!sim.state.people[id]?.crew) delete crew[id]; },
  bend: (sim, what, p) => (what === 'heat' && p?.crew && within(sim.state.hour, SCHEDULE.night) ? SCHEDULE.dark : 1),
} satisfies Feature<Shifts>;
