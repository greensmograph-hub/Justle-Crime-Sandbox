/**
 * The crew as pieces on the floor of the Empire page: how each one is doing in a word and a colour, which station each
 * has, and what dropping one somewhere does. No DOM in here, so it is tested on its own.
 */
import { CREW, away, memberOf } from '../sim/crew';
import { FURN, type FurnKind } from '../sim/data';
import { fatigueOf } from '../sim/needs';
import { HANDFUL, isMachine, jobOf } from '../sim/posts';
import { setShift, shiftOf, working, type Shift } from '../sim/schedule';
import type { Person, Result, Role, Sim } from '../sim/sim';
import { bodyOf, resting } from '../sim/wellbeing';
import { FLEET, giveKeys, vanOf, haul } from '../sim/routes';
import type { Level } from './stations';

export const ROLE_WORD: Record<Role, string> = { idle: 'Off', guard: 'Guard', runner: 'Runner', operator: 'Operator', manager: 'Manager', hacker: 'Cyber' };
const ROLES: Role[] = ['guard', 'runner', 'operator', 'manager', 'hacker', 'idle'];
const RANK: Record<Level, number> = { bad: 0, bank: 1, cash: 2, you: 3 };

export interface Mood { level: Level; emoji: string; word: string }
export function mood(sim: Sim, p: Person): Mood {
  const m = memberOf(sim, p), b = bodyOf(sim, p), tired = fatigueOf(b.energy), say = (level: Level, emoji: string, word: string): Mood => ({ level, emoji, word });
  if (m.jail) return say('bad', '🚔', 'In jail');
  if (m.health < CREW.fit) return say('bad', '🩹', 'Too hurt');
  if (b.waiting) return say('bank', '💬', 'Wants a word');
  if (m.health < 100) return say('bank', '🩹', 'Hurt');
  if (tired) return say('bank', '😴', tired === 2 ? 'Worn out' : 'Tired');
  if (m.points) return say('cash', '⭐', 'Skill ready');
  if (m.level >= CREW.captain && !m.captain) return say('cash', '⭐', 'Captain ready');
  if (resting(sim, p)) return say('you', '🌙', 'Night off');
  if (away(sim, p)) return say('you', '👤', 'Away');
  return say('you', '👤', p.crew === 'idle' ? 'Day off' : working(sim, p) ? 'On shift' : 'Off shift');
}
/** Trouble first, then whatever is ready, then everybody else. */
export const byUrgency = (sim: Sim, list: Person[]) => [...list].sort((a, b) => RANK[mood(sim, a).level] - RANK[mood(sim, b).level]);

/** An operator taken off every station, waiting to be put somewhere. One nobody has chosen for looks after any five. */
export const unassigned = (sim: Sim, p: Person) => p.crew === 'idle' || (p.crew === 'operator' && !!jobOf(sim, p)?.idle);
const hold = (sim: Sim, p: Person) => { sim.state.x.posts.jobs[p.id] = { post: p.post, idle: true }; };

/** Puts somebody on a job at a place. Whatever they had been picked for is forgotten when either changes. */
export function place(sim: Sim, p: Person, role: Role, lot: number) {
  if (p.post !== lot || p.crew !== role) delete sim.state.x.posts.jobs[p.id];
  sim.assign(p, role, lot);
}
/** Dropped on a place in the list: same work, new building, no stations. */
export function move(sim: Sim, p: Person, lot: number): Result {
  if (p.post === lot) return { ok: true, text: `${p.first} is at ${sim.lotName(lot)} already.` };
  place(sim, p, p.crew ?? 'idle', lot); if (p.crew === 'operator') hold(sim, p);
  return { ok: true, text: `${p.first} moved to ${sim.lotName(lot)}.` };
}
/** The machines of these kinds that are theirs by choice. */
const picked = (sim: Sim, p: Person) => jobOf(sim, p)?.at?.filter(id => sim.state.furn.some(f => f.id === id && f.lot === p.post && isMachine(f))) ?? [];

/** What a station takes: a machine kind, the racks, a computer, the tables, the club bar, the door or the roaming bar. */
export function takes(station: string): Role | null {
  if (station === 'auto' || station.startsWith('m-')) return 'operator';
  if (station.startsWith('pc-')) return 'hacker';
  return station === 'rack' ? 'runner' : station === 'house' || station === 'club' ? 'manager' : station === 'door' ? 'guard' : null;
}
export function drop(sim: Sim, p: Person, station: string, lot: number): Result {
  const role = takes(station); if (!role) return { ok: false, text: 'Nobody can be put on that.' };
  place(sim, p, role, lot);
  const at = sim.lotName(lot);
  if (station === 'auto') { delete sim.state.x.posts.jobs[p.id]; return { ok: true, text: `${p.first} looks after any ${HANDFUL} machines at ${at}.` }; }
  if (station.startsWith('m-')) {
    const kind = station.slice(2) as FurnKind, mine = picked(sim, p), others = sim.state.people.filter(q => q !== p && q.crew === 'operator' && q.post === lot).flatMap(q => picked(sim, q));
    // Machines nobody else was picked for come first.
    const more = sim.state.furn.filter(f => f.lot === lot && f.kind === kind && !mine.includes(f.id)).sort((a, b) => +others.includes(a.id) - +others.includes(b.id)).slice(0, HANDFUL - mine.length);
    if (!more.length) { if (!mine.length) hold(sim, p); return { ok: false, text: mine.length >= HANDFUL ? `${p.first} has ${HANDFUL} machines already.` : `${p.first} is on those already.` }; }
    sim.state.x.posts.jobs[p.id] = { post: lot, at: [...mine, ...more.map(f => f.id)] };
    return { ok: true, text: `${p.first} is on the ${FURN[kind].name.toLowerCase()}.` };
  }
  return { ok: true, text: `${p.first} is on it: ${ROLE_WORD[role].toLowerCase()} at ${at}.` };
}
/** Who wears a badge on a station. */
export function badges(sim: Sim, station: string, lot: number): Person[] {
  const role = takes(station); if (!role) return [];
  const here = sim.state.people.filter(p => p.crew === role && p.post === lot);
  if (station === 'auto') return here.filter(p => !jobOf(sim, p));
  if (!station.startsWith('m-')) return here;
  return here.filter(p => picked(sim, p).some(id => sim.state.furn.find(f => f.id === id)?.kind === station.slice(2)));
}
/** A click on a badge takes them off it. */
export function lift(sim: Sim, p: Person, station: string): Result {
  if (station.startsWith('m-')) {
    const at = picked(sim, p).filter(id => sim.state.furn.find(f => f.id === id)?.kind !== station.slice(2));
    if (at.length) sim.state.x.posts.jobs[p.id] = { post: p.post, at }; else hold(sim, p);
  } else if (station === 'auto') hold(sim, p);
  else place(sim, p, 'idle', p.post);
  return { ok: true, text: `${p.first} is unassigned.` };
}
/** One click on the role: the next one round. A new operator waits to be placed. */
export function cycleRole(sim: Sim, p: Person): Result {
  const to = ROLES[(ROLES.indexOf(p.crew ?? 'idle') + 1) % ROLES.length];
  place(sim, p, to, p.post < 0 ? sim.city.home : p.post); if (to === 'operator') hold(sim, p);
  return { ok: true, text: `${p.first}: ${ROLE_WORD[to].toLowerCase()}.` };
}
export function cycleShift(sim: Sim, p: Person): Result {
  const order: Shift[] = ['day', 'night', 'all'], was = shiftOf(sim, p), next = order[(order.indexOf(was) + 1) % 3];
  // Tables only run at night, so a manager goes past days.
  return setShift(sim, p, next === 'day' && p.crew === 'manager' ? 'night' : next);
}
/** One click on a runner's vehicle: the next free one, then none. */
export function cycleVan(sim: Sim, p: Person): Result {
  const mine = vanOf(sim, p), choices = haul(sim).vans.filter(v => v.driver < 0 || v.driver === p.id);
  if (!choices.length) return { ok: false, text: 'No vehicle free. Garages and chop shops sell them.' };
  const i = mine ? choices.indexOf(mine) : -1, next = choices[i + 1];
  if (next) return giveKeys(sim, next, p);
  return mine ? giveKeys(sim, mine, null) : { ok: false, text: 'No vehicle free.' };
}
export const vanRoom = (kind: string) => FLEET[kind]?.room ?? 0;

/** Fills what is empty from the hands standing spare: computer, tables, door, racks, then the machines. Picks stay. */
export function autoAssign(sim: Sim, lot: number): Result {
  const has = (kinds: (k: FurnKind) => boolean) => sim.state.furn.some(f => f.lot === lot && kinds(f.kind));
  const spare = sim.crew().filter(p => p.post === lot && unassigned(sim, p) && !away(sim, p));
  const open: string[] = [];
  const need = (station: string, when: boolean) => { if (when && !badges(sim, station, lot).length) open.push(station); };
  const pc = sim.state.furn.find(f => f.lot === lot && f.kind === 'computer');
  if (pc) need(`pc-${pc.id}`, true);
  need('house', has(k => !!FURN[k].game)); need('club', !has(k => !!FURN[k].game) && has(k => !!FURN[k].club));
  need('door', true); need('rack', has(k => !!FURN[k].stores));
  let n = 0;
  for (const p of spare) {
    const station = open.shift() ?? (has(k => !!FURN[k].recipe) ? 'auto' : null);
    if (!station) break;
    drop(sim, p, station, lot); n++;
  }
  return { ok: n > 0, text: n ? `Put ${n} to work.` : spare.length ? 'Nothing here needs another pair of hands.' : 'Nobody here is standing spare.' };
}
