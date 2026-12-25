import { away } from './crew';
import { unitOf } from '../world/interior';
import { ASSIGN, FURN, type FurnKind } from './data';
import type { Feature } from './features';
import { shiftOf, working } from './schedule';
import type { Biz, Furn, Person, Sim } from './sim';

/**
 * Who works on what, and how many people a place can hide. A worker's place and role are the crew fields on the person;
 * this adds which machines and racks there are theirs. With nothing chosen they look after all of them.
 */
export interface Job { /** The place it was chosen for. A move forgets it. */ post: number; /** A whole production chain, by id. */ chain?: string; /** Single machines and racks, by furniture id. */ at?: number[]; /** Taken off every station, and waiting to be put somewhere. */ idle?: boolean }
export interface CrewWork { jobs: Record<string, Job>; /** Places already reported as crowded. */ told: number[] }

export const isMachine = (f: Furn) => !!FURN[f.kind].recipe;
export const isRack = (f: Furn) => f.kind === 'shelf' || f.kind === 'safe';

export const jobOf = (sim: Sim, p: Person): Job | null => { const j = sim.state.x.posts.jobs[p.id]; return j && j.post === p.post ? j : null; };
/** How many machines one worker can look after. */
export const HANDFUL = 5;
/** Whether this machine is one the worker looks after: one of theirs to do, and among the few they can get round to. */
export function looksAfter(sim: Sim, p: Person, f: Furn) {
  if (!assigned(sim, p, f)) return false;
  if (p.crew !== 'operator' || !isMachine(f)) return true;
  // Workers on at the same time share a room out between them, in the order they were taken on.
  const at = shiftOf(sim, p), mates = sim.state.people.filter(q => q.crew === 'operator' && q.post === p.post && (q === p || at === 'all' || [at, 'all'].includes(shiftOf(sim, q))));
  const taken = new Set<number>();
  for (const q of mates) {
    let n = 0;
    for (const o of sim.state.furn) if (n < HANDFUL && !taken.has(o.id) && isMachine(o) && assigned(sim, q, o)) { if (q === p && o === f) return true; taken.add(o.id); n++; }
    // Room for one more: a piece not yet standing in the room would be theirs.
    if (q === p) return n < HANDFUL && !sim.state.furn.includes(f);
  }
  return false;
}
/** Whether the job they were given covers this machine. */
export function assigned(sim: Sim, p: Person, f: Furn) {
  if (f.lot !== p.post) return false;
  const j = jobOf(sim, p); if (!j) return true;
  if (j.idle) return false;
  if (j.chain) return ASSIGN.chains.find(c => c.id === j.chain)?.makes.includes(f.kind) ?? true;
  const picked = (j.at ?? []).filter(id => sim.state.furn.some(o => o.id === id && o.lot === p.post && isMachine(o)));
  return picked.includes(f.id);
}
/** The racks a worker fetches from and stores on: the ones chosen, or every rack in the place. */
export function racksOf(sim: Sim, p: Person): Furn[] {
  const all = sim.state.furn.filter(f => f.lot === p.post && isRack(f)), picked = all.filter(f => jobOf(sim, p)?.at?.includes(f.id));
  return picked.length ? picked : all;
}
export function giveChain(sim: Sim, p: Person, chain: string | null) {
  if (chain) sim.state.x.posts.jobs[p.id] = { post: p.post, chain }; else delete sim.state.x.posts.jobs[p.id];
}
/** Adds or takes away one machine or rack. Taking the last one away goes back to everything. */
export function toggleStation(sim: Sim, p: Person, id: number) {
  const here = sim.state.furn.filter(f => f.lot === p.post), j = jobOf(sim, p);
  // Starting from a chain keeps its machines, so the click changes one thing only.
  const was = new Set(j?.chain ? here.filter(f => isMachine(f) && assigned(sim, p, f)).map(f => f.id) : j?.at ?? []);
  if (was.has(id)) was.delete(id); else was.add(id);
  const at = [...was].filter(i => here.some(f => f.id === i));
  if (at.length) sim.state.x.posts.jobs[p.id] = { post: p.post, at }; else delete sim.state.x.posts.jobs[p.id];
}
/** An operator posted here who has a planter to look after waters it. */
export const waters = (sim: Sim, f: Furn) => sim.state.people.some(p => p.crew === 'operator' && working(sim, p) && looksAfter(sim, p, f));

/** Crew on duty at a place, by day or by night, whichever half has more of them. Anybody off duty is somewhere else. */
export function onDuty(sim: Sim, lot: number) {
  const all = sim.state.people.filter(p => p.crew && p.crew !== 'idle' && p.post === lot && !away(sim, p)), [day, night] = (['night', 'day'] as const).map(not => all.filter(p => shiftOf(sim, p) !== not));
  return night.length > day.length ? night : day;
}
/** How many can work at a place before the comings and goings stand out. A busy gambling room hides a couple more. */
export function roomForCrew(sim: Sim, b: Biz): number {
  const unit = unitOf(sim.city, b.lot), kind = sim.kind(b);
  const base = unit ? ASSIGN.units[unit.kind] : ASSIGN.shops[kind] ?? ASSIGN.shop;
  return base + (sim.state.furn.some(f => f.lot === b.lot && FURN[f.kind].game) ? ASSIGN.tables : 0);
}
/** Places of the player's with more people than they can hide, and how many too many. */
export function crowded(sim: Sim): { b: Biz; over: number }[] {
  return sim.state.biz.filter(b => b.faction === 0).map(b => ({ b, over: onDuty(sim, b.lot).length - roomForCrew(sim, b) })).filter(c => c.over > 0);
}
export const chainText = (kinds: FurnKind[]) => kinds.map(k => FURN[k].name.toLowerCase()).join(', then ');

export const posts = {
  fresh: (): CrewWork => ({ jobs: {}, told: [] }),
  day(sim) {
    const s = sim.state, w = s.x.posts, now = crowded(sim);
    for (const c of now) if (!w.told.includes(c.b.lot)) sim.say(`Too many of your people around ${sim.lotName(c.b.lot)}. The agents will notice. Move some, or give them the day off`, 'bad');
    w.told = now.map(c => c.b.lot);
    for (const id of Object.keys(w.jobs)) if (!s.people[+id]?.crew) delete w.jobs[id];
  },
} satisfies Feature<CrewWork>;
