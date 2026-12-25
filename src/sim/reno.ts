import { money } from '../core/money';
import { lotOf, lotPoint } from '../world/city';
import { BIZ, ITEMS, ITEM_KEYS, type Item } from './data';
import { decorPlaces, hasPaid, themeOf, wornAt, type Theme } from './decor';
import { memberOf } from './crew';
import { emptyFlat, flatAt, landOf, needsRepair, repaired, tidy } from './landlord';
import type { Feature } from './features';
import { assignments, wallsKey } from './repairs';
import { dark, inPlace } from './lease';
import { leave } from './porch';
import { working } from './schedule';
import type { Crate, Person, Result, Sim } from './sim';
import { count, listGoods, type Goods } from './upgrades';

/**
 * Renovation jobs: a new look for a place takes materials and labor. The look is picked on the phone, the materials are
 * carried in, taken off the racks or sent round, and then somebody does the work, one wall at a time and the floor last: the
 * player by hand, or crew posted there. While work is under way the place is closed to customers.
 * A repair to a flat in the player's apartment building is the same kind of job, see landlord.ts, which reads `finish` for
 * how well a place was done.
 */
export const RENO = {
  /** Four walls and the floor. */ steps: 5,
  /** Hours one new hand takes over a step, in a small and in the biggest place, and how much each level adds. */ hours: [3, 7], level: 0.2, /** More than this many get in each other's way. */ hands: 2,
  /** Hours a coat takes to set before the player can do the next one. */ set: 3,
  /** Part of the materials a skilled worker leaves over, for each level above the first. */ spare: 0.08,
  /** Somebody who thinks less of the player than this may talk about what is on the racks, and the odds each step. */ trust: 25, talks: 0.25,
  /** What having it all sent round costs on top of the goods. */ delivery: 40,
};
export interface Reno {
  /** The look on its way, or null to put back what the place came with. */ theme: string | null;
  needs: Goods; need: Goods;
  /** Everything has been brought in at least once. */ stocked?: boolean;
  /** Steps done, with part steps by crew. */ done: number;
  /** When the player can do the next step by hand. */ again: number;
  /** Hired labor has been paid for. */ hired?: boolean;
  /** How well each finished step was done, added up, and the best level of anybody who worked on it. */ quality: number; best: number;
}
export interface Renos { jobs: Record<number, Reno>; /** How well each place was last done up, 0 to 1. */ finish: Record<number, number>; /** The day materials were last lifted off each building site. */ lifted: Record<number, number> }

const ok = (text: string): Result => ({ ok: true, text }), no = (text: string): Result => ({ ok: false, text });
const kinds = (g: Goods) => (Object.keys(g) as Item[]).filter(k => g[k]! > 0);
export const jobAt = (sim: Sim, place: number): Reno | undefined => sim.state.x?.reno?.jobs[place];
/** Walls and floor done so far, 0 to 5. */
export const stepOf = (j: Reno) => Math.min(RENO.steps, Math.floor(j.done + 1e-9));
export const lookName = (id: string | null) => (id === REPAIR ? 'Repairs' : themeOf(id ?? undefined)?.name ?? 'As it came');
export const REPAIR = 'repair';
/** Where work can be going on: the player's own places, and the flats they let. */
const worked = (sim: Sim, place: number) => decorPlaces(sim).includes(place) || !!flatAt(sim, place);
/** Where materials are kept: the place's own racks, or those at home for a flat. */
const racks = (sim: Sim, place: number) => sim.bizAt(place) ?? sim.bizAt(sim.city.home)!;

/** How much more than an ordinary place this one takes, from its floor space. */
const size = (sim: Sim, place: number) => Math.min(2, Math.max(0.5, sim.space(place) / 60));
export function needsFor(sim: Sim, place: number, id: string | null): Goods {
  if (id !== null && hasPaid(sim, place, id)) return {};
  // A flat that has only had something broken takes less than one that was let go.
  const base = id === REPAIR ? (flatAt(sim, place)?.fixed ? { lumber: 2, pipes: 2 } : { lumber: 4, bricks: 5, pipes: 3 }) : id === null ? { paint: 4 } : themeOf(id)!.needs, k = size(sim, place);
  return Object.fromEntries(Object.entries(base).map(([item, n]) => [item, Math.max(1, Math.round(n! * k))]));
}
export const stepHours = (sim: Sim, place: number) => RENO.hours[0] + (RENO.hours[1] - RENO.hours[0]) * ((size(sim, place) - 0.5) / 1.5);

// ---------- who sees to it ----------
/** Crew posted at a place and on shift. They pick up a brush. */
export function painters(sim: Sim, place: number): Person[] {
  // In the apartment building, whoever has got to this flat on their round of it.
  if (flatAt(sim, place)) return Object.entries(assignments(sim)).filter(([who, key]) => +who >= 0 && key === wallsKey(place)).map(([who]) => sim.state.people[+who]);
  return sim.state.people.filter(p => p.crew && p.crew !== 'idle' && p.post === place && p.id !== landOf(sim).super && working(sim, p)).sort((a, b) => memberOf(sim, b).level - memberOf(sim, a).level).slice(0, RENO.hands);
}
const pace = (sim: Sim, team: Person[]) => team.reduce((n, p) => n + 1 + RENO.level * (memberOf(sim, p).level - 1), 0);
/** Hours until the crew there would be done, or null with nobody to do it. */
export function hoursLeft(sim: Sim, place: number): number | null {
  const j = jobAt(sim, place); if (!j) return null; const rate = pace(sim, painters(sim, place));
  return rate ? Math.ceil(((RENO.steps - j.done) * stepHours(sim, place)) / rate - 1e-6) : null;
}
/** Work has begun and is not finished, so nobody is let in. */
export const closedForWork = (sim: Sim, place: number) => { const j = jobAt(sim, place); return !!j && j.done > 0; };

// ---------- the job ----------
function fromRacks(sim: Sim, place: number) {
  const j = jobAt(sim, place), b = racks(sim, place); if (!j) return 0; let n = 0;
  for (const k of kinds(j.need)) n += take(j, k, b.store[k], a => { b.store[k] -= a; });
  return n;
}
function take(j: Reno, k: Item, have: number, spend: (n: number) => void) {
  const n = Math.max(0, Math.min(have, j.need[k] ?? 0)); if (!n) return 0;
  spend(n); j.need[k]! -= n; if (!j.need[k]) delete j.need[k]; return n;
}
/** Crates of what is still wanted that are standing inside the place go straight to the job. */
function fromFloor(sim: Sim, place: number) {
  const j = jobAt(sim, place); if (!j || !count(j.need)) return 0; let n = 0; const used = new Set<Crate>();
  for (const c of sim.state.crates) {
    if (!c.item || !j.need[c.item] || !inPlace(sim, place, c)) continue;
    n += take(j, c.item, c.n, a => { c.n -= a; }); if (c.n <= 0) used.add(c);
  }
  if (used.size) sim.state.crates = sim.state.crates.filter(c => !used.has(c));
  return n;
}
/** Counts a job the first time everything for it is in. */
function stocked(sim: Sim, place: number) { const j = jobAt(sim, place); if (j && !j.stocked && !count(j.need)) { j.stocked = true; sim.bump('renoStocked'); } }
/** Why a look can't be planned here, or null. */
export function cantPlan(sim: Sim, place: number, id: string | null): string | null {
  if (!decorPlaces(sim).includes(place) && !(flatAt(sim, place)?.fixed && emptyFlat(sim, place))) return flatAt(sim, place) ? 'Repair it, and do it while nobody lives there.' : 'You need to own or rent the place.';
  if (id !== null && !themeOf(id)) return 'No such look.';
  const j = jobAt(sim, place); if (j) return j.done > 0 ? 'Finish the work that is under way first.' : j.theme === id ? 'That is the plan already.' : count(j.needs) > count(j.need) ? 'Call the planned job off first.' : null;
  return (wornAt(sim, place)?.id ?? null) === id ? 'Already like that.' : null;
}
export function planLook(sim: Sim, place: number, id: string | null): Result {
  const why = cantPlan(sim, place, id); if (why) return no(why);
  return start(sim, place, id);
}
export function planRepair(sim: Sim, place: number): Result {
  if (!needsRepair(sim, place)) return no('Nothing needs repair.'); if (jobAt(sim, place)) return no('Work is planned here already.');
  return start(sim, place, REPAIR);
}
function start(sim: Sim, place: number, id: string | null): Result {
  const needs = needsFor(sim, place, id);
  sim.state.x.reno.jobs[place] = { theme: id, needs, need: { ...needs }, done: 0, again: 0, quality: 0, best: 0 };
  sim.bump('renoPlanned'); fromRacks(sim, place); fromFloor(sim, place); stocked(sim, place);
  const { need } = jobAt(sim, place)!;
  return ok(count(need) ? `${lookName(id)} ${id === REPAIR ? 'are' : 'is'} planned. It takes ${listGoods(need)}.` : `${lookName(id)} ${id === REPAIR ? 'are' : 'is'} planned and everything is here. Do it yourself, or post crew here.`);
}
/** Hands over what the player holds, what stands on the floor and what lies on the racks. */
export function deliver(sim: Sim, place: number): Result {
  const j = jobAt(sim, place); if (!j) return no('No work is planned here.'); if (!count(j.need)) return no('It has everything it needs.');
  let n = fromRacks(sim, place) + fromFloor(sim, place);
  for (const k of kinds(j.need)) n += take(j, k, sim.carrying(k), a => sim.spend(k, a));
  if (!n) return no(`It still needs ${listGoods(j.need)}.`);
  stocked(sim, place);
  return ok(count(j.need) ? `Added ${n}. Still needs ${listGoods(j.need)}.` : 'That is everything. Work can start.');
}
/** The crates it would take to send round what is missing, and the price with delivery. Null if the shops can't fill it. */
export function order(sim: Sim, place: number): { lines: { item: Item; n: number; from: number }[]; cost: number } | null {
  const j = jobAt(sim, place); if (!j || !count(j.need)) return null;
  const lines: { item: Item; n: number; from: number }[] = []; let cost = RENO.delivery;
  for (const item of kinds(j.need)) {
    // Marble comes off the boats, and no shop carries it.
    if (item === 'marble') continue;
    // Goods already on their way are not ordered twice.
    const coming = sim.state.crates.reduce((n, c) => n + (c.porch?.lot === place && c.item === item ? c.n : 0), 0);
    let want = j.need[item]! - coming; if (want <= 0) continue;
    const shops = sim.state.biz.filter(b => b.faction <= 0 && b.status !== 'shut' && !sim.offline(b) && BIZ[sim.kind(b)].sells.includes(item) && sim.spare(b, item) > 0).sort((a, b) => sim.shelfPrice(a, item) - sim.shelfPrice(b, item));
    for (const b of shops) { const n = Math.min(want, sim.spare(b, item)); lines.push({ item, n, from: b.lot }); cost += n * sim.shelfPrice(b, item); want -= n; if (!want) break; }
    if (want) return null;
  }
  return lines.length ? { lines, cost } : null;
}
/** Has the missing materials left outside the place, where they can be stolen like any order. */
export function sendRound(sim: Sim, place: number): Result {
  const o = order(sim, place); if (!o) return no('Nothing to send, or the shops are out of it.');
  if (sim.state.dirty < o.cost) return no(`You need ${money(o.cost)} in cash.`);
  sim.state.dirty -= o.cost; sim.bump('renoSent'); sim.bump('paidSupplies', o.cost);
  const door = lotPoint(sim.city.lots[lotOf(place)], -1.6);
  o.lines.forEach((l, i) => {
    const b = sim.bizAt(l.from)!; b.till += l.n * sim.shelfPrice(b, l.item) * 0.4; b.stock[l.item]! -= l.n;
    for (let left = l.n; left > 0; left -= ITEMS[l.item].crate) {
      const c: Crate = { id: sim.state.nextId++, item: l.item, furn: null, n: Math.min(left, ITEMS[l.item].crate), x: door.x + ((i % 3) - 1) * 0.6, y: 0.15, z: door.z };
      sim.state.crates.push(c); leave(sim, c, place);
    }
  });
  return ok(`Paid ${money(o.cost)}. It is outside ${sim.lotName(place)}. Carry it in.`);
}
/** Calls a job off. Walls already done go back, and materials that were handed over go on the racks. */
export function callOff(sim: Sim, place: number): Result {
  const j = jobAt(sim, place), b = racks(sim, place); if (!j) return no('No work is planned here.');
  // Whatever has already gone up on the walls is spent.
  const left = 1 - j.done / RENO.steps;
  for (const k of kinds(j.needs)) b.store[k] += Math.floor((j.needs[k]! - (j.need[k] ?? 0)) * left);
  delete sim.state.x.reno.jobs[place];
  return ok('Called off. What was not used is on the racks.');
}
/** Why the player can't do a step by hand now, or null. */
export function cantWork(sim: Sim, place: number): string | null {
  const j = jobAt(sim, place); if (!j) return 'No work is planned here.'; if (count(j.need)) return `It still needs ${listGoods(j.need)}.`;
  if (dark(sim, place)) return 'There is no power here.';
  return j.again > sim.now() ? `Let that set for ${Math.max(1, Math.ceil(j.again - sim.now()))}h` : null;
}
/** The player did a wall or the floor. `score` is how well it went, 0 to 1. */
export function workStep(sim: Sim, place: number, score: number): Result {
  const why = cantWork(sim, place); if (why) return no(why);
  const j = jobAt(sim, place)!, was = stepOf(j);
  sim.bump('renoByHand'); j.done = was + 1; j.quality += score; j.again = sim.now() + RENO.set;
  if (stepOf(j) >= RENO.steps) { finish(sim, place); return ok('Done. It looks good in here.'); }
  return ok(`${stepOf(j) < 4 ? `Wall ${stepOf(j)} of 4 done` : 'Walls done. The floor is next'}. Let it set for ${RENO.set} hours, or post crew here.`);
}
function finish(sim: Sim, place: number) {
  const j = jobAt(sim, place)!, d = sim.state.x.decor;
  if (j.theme === REPAIR) { delete sim.state.x.reno.jobs[place]; repaired(sim, place); return; }
  if (j.theme === null) delete d.on[place]; else d.on[place] = j.theme;
  sim.state.x.reno.finish[place] = Math.min(1, j.quality / RENO.steps);
  // A skilled hand wastes less.
  const b = racks(sim, place); if (j.best > 1) for (const k of kinds(j.needs)) b.store[k] += Math.floor(j.needs[k]! * RENO.spare * (j.best - 1));
  delete sim.state.x.reno.jobs[place];
  sim.bump('built'); sim.bump('renovated'); sim.say(`${lookName(j.theme)} finished at ${sim.lotName(place)}`, 'good');
}
/** Work by somebody else: `add` steps of it, done this well by somebody of this level. */
export function advance(sim: Sim, place: number, add: number, quality: number, best: number) {
  const j = jobAt(sim, place); if (!j || count(j.need)) return;
  const was = stepOf(j); j.done += Math.min(RENO.steps - j.done, add); j.best = Math.max(j.best, best);
  j.quality += (stepOf(j) - was) * quality;
  if (stepOf(j) >= RENO.steps) finish(sim, place);
}
/** Fills a job from the racks and the floor, and counts the rest as bought and brought in. */
export function supply(sim: Sim, place: number) {
  const j = jobAt(sim, place); if (!j) return;
  fromRacks(sim, place); fromFloor(sim, place); j.need = {}; stocked(sim, place);
}
/** Somebody working among the goods may talk about them. */
function gossip(sim: Sim, place: number, team: Person[]) {
  const b = sim.bizAt(place); if (!b) return; const hot = ITEM_KEYS.some(k => ITEMS[k].illegal && b.store[k] >= 1); if (!hot) return;
  const loose = team.find(p => p.rel < RENO.trust); if (!loose || !sim.rng.chance(RENO.talks)) return;
  sim.crime(sim.district(place), 3); sim.say(`${loose.first} saw what you keep at ${sim.lotName(place)}, and has been talking`, 'bad');
}

export const reno = {
  fresh: (): Renos => ({ jobs: {}, finish: {}, lifted: {} }),
  flow(sim, hours) {
    const { jobs } = sim.state.x.reno;
    for (const key in jobs) {
      const place = Number(key), j = jobs[place]; if (count(j.need) || dark(sim, place)) continue;
      const team = painters(sim, place); if (!team.length) continue;
      const was = stepOf(j), add = (hours * pace(sim, team)) / stepHours(sim, place), best = Math.max(...team.map(p => memberOf(sim, p).level));
      advance(sim, place, add, Math.min(1, 0.55 + 0.15 * (Math.max(j.best, best) - 1)), best);
      const made = (jobAt(sim, place) ? stepOf(j) : RENO.steps) - was; if (!made) continue;
      sim.bump('renoByCrew', made); gossip(sim, place, team);
    }
  },
  hour(sim) {
    const { jobs } = sim.state.x.reno;
    for (const key in jobs) {
      const place = Number(key), j = jobs[place];
      // A place that is no longer the player's takes its job with it.
      if (!worked(sim, place)) { delete jobs[place]; continue; }
      if (count(j.need) && fromRacks(sim, place) + fromFloor(sim, place) && !count(j.need)) stocked(sim, place), sim.say(`Everything for ${j.theme === REPAIR ? 'the repairs' : lookName(j.theme).toLowerCase()} is at ${sim.lotName(place)}`);
    }
  },
  bend(sim, what, _p, lot) {
    if (lot === undefined || (what !== 'income' && what !== 'launder' && what !== 'nightlife')) return 1;
    return closedForWork(sim, lot) ? 0 : 1;
  },
} satisfies Feature<Renos>;

/** The look a side of a place shows: 0 to 3 are its walls and 4 its floor and ceiling. */
export function coatOf(sim: Sim, place: number, side: number): Theme | undefined {
  const j = jobAt(sim, place);
  return j && side < stepOf(j) ? themeOf(j.theme ?? undefined) : wornAt(sim, place);
}
/** Changes whenever any side of a place does, or a flat is repaired or let. */
export const coatKey = (sim: Sim, place: number) => { const j = jobAt(sim, place), on = `${wornAt(sim, place)?.id ?? ''}${tidy(sim, place) ? `+${emptyFlat(sim, place) ? 'empty' : 'let'}` : ''}`; return j && stepOf(j) ? `${on}>${j.theme}:${stepOf(j)}` : on; };
