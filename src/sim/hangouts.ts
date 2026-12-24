import { money } from '../core/money';
import { Rng, dist2 } from '../core/rng';
import { makeNamer } from '../world/names';
import { lotOf, lotPoint, onLot } from '../world/city';
import { hangoutRooms, mainRoom, placeLevel, planOf, type UnitKind } from '../world/interior';
import type { Feature } from './features';
import { fieldOffice } from './feds';
import { computers } from './hacking';
import { crewsHere, isHideout, type CornerCrew } from './rivals';
import type { Person, Result, Sim } from './sim';
import { knownCrew, seeCrew } from './unlocks';

/**
 * Where small crews hang around, and the second sort of crew. Corner crews spend their evenings at a pool hall. Hustle crews
 * hold no corner and do digital and production work (see rough.ts): they sit in a gaming den, and are found on the local
 * board on a computer, or by walking into the den. What is in the street and the rooms is in src/game/hangouts.ts.
 */
export type Hang = 'poolhall' | 'gameden';
export const HANGOUTS: Record<Hang, string> = { poolhall: 'Pool hall', gameden: 'Gaming den' };
export interface Hangs { /** By place id, or -1 where the city has no room for one. */ hall: number; den: number; /** The day somebody last posted where the player could see. */ posted: number }
export const HUSTLE = { handles: ['nullpigeon', 'dialtone', 'paperjam'], /** Days between posts on the board that the player is told about. */ remind: 3, /** Floor space a room should have. */ space: 40 };

const of = (sim: Sim) => sim.state.x.hangouts;
export const hallOf = (sim: Sim) => of(sim)?.hall ?? -1;
export const denOf = (sim: Sim) => of(sim)?.den ?? -1;
export const hangoutAt = (sim: Sim, place: number): Hang | null => { const x = of(sim); return !x || place < 0 ? null : x.hall === place ? 'poolhall' : x.den === place ? 'gameden' : null; };
/** Where a crew hangs around indoors, or -1. */
export const hangoutFor = (sim: Sim, c: CornerCrew) => (c.hustle ? denOf(sim) : hallOf(sim));
/** Added to what is said about a corner crew. */
export const hallText = (sim: Sim) => (hallOf(sim) < 0 ? '' : `. Evenings they're at the pool hall, ${sim.directions(lotOf(hallOf(sim)))}`);
export const hustlers = (sim: Sim) => crewsHere(sim).filter(c => c.hustle);

// ---------- the local board ----------
const boss = (sim: Sim, c: CornerCrew): Person => sim.state.people[c.boss];
/** Somebody looking for work whom the player has not answered. Only a computer shows the board. */
export const posting = (sim: Sim) => (computers(sim).length ? hustlers(sim).find(c => !knownCrew(sim, c.corner)) ?? null : null);
export const postText = (sim: Sim, c: CornerCrew) => {
  const lines = ['"Things on wires, things in boxes. Cheap. No questions, no refunds."', '"We copy, we print, we dig. Cash only, and we were never here."', '"Got a problem that lives on a server? Got one that lives in a filing cabinet?"'];
  return `${c.hustle}: ${lines[Math.max(0, HUSTLE.handles.indexOf(c.hustle!)) % lines.length]}`;
};
export function answer(sim: Sim, c: CornerCrew): Result {
  if (!c.hustle || c.state !== 'here') return { ok: false, text: 'The post is gone.' };
  seeCrew(sim, c.corner); const p = boss(sim, c);
  return { ok: true, text: denOf(sim) < 0 ? `${p.first} writes back.` : `${p.first} writes back: "Den's ${sim.directions(lotOf(denOf(sim)))}. After noon. Bring the money, ${money(120)} at least."` };
}

// ---------- setting up ----------
/** A ground floor warehouse, or failing that a loft, that nobody has a claim on, as close to a point as there is one. */
function room(sim: Sim, x: number, z: number, not: number): number {
  const { city, state: s } = sim, office = fieldOffice(sim);
  for (const [kinds, least] of [[['warehouse'], HUSTLE.space], [['warehouse', 'loft'], 0]] as [UnitKind[], number][]) {
    let best = -1, near = Infinity;
    for (const l of city.lots) {
      // The first lot's warehouse has a number its own door does not know.
      if (!l.id || l.grown || l.id === city.home || l.slant || l.mark || (not >= 0 && l.id === lotOf(not))) continue;
      const q = lotPoint(l, 0), d = dist2(q.x, q.z, x, z); if (d >= near || s.crates.some(c => onLot(l, c.x, c.z))) continue;
      for (const u of planOf(city, l.id).units.values()) {
        if (!kinds.includes(u.kind) || u.level < 0 || u.place === office || sim.bizAt(u.place) || isHideout(sim, u.place) || placeLevel(city, u.place) !== u.level) continue;
        const r = mainRoom(city, u.place); if (r.kind !== u.kind || (r.u1 - r.u0) * (r.v1 - r.v0) < least) continue;
        best = u.place; near = d + u.level * 1e3;
      }
    }
    if (best >= 0) return best;
  }
  return -1;
}
/** Hustle crews are people like the corner crews, added once to every city, saved games included. */
function arrive(sim: Sim) {
  const x = of(sim), { state: s, city } = sim, r = s.x.rivals, mid = (l: { x: number; z: number }[]) => ({ x: l.reduce((n, q) => n + q.x, 0) / l.length, z: l.reduce((n, q) => n + q.z, 0) / l.length });
  const corners = r.crews.filter(c => !c.hustle).map(c => city.corners[c.corner]), home = lotPoint(city.lots[city.home], 0);
  if (x.hall < 0) { const q = corners.length ? mid(corners) : home; x.hall = room(sim, q.x, q.z, x.den); }
  if (x.den < 0) {
    const down = city.corners.filter(c => ['downtown', 'oldtown'].includes(city.districts[c.district].kind)), q = down.length ? mid(down) : home;
    x.den = room(sim, q.x, q.z, x.hall);
  }
  hangoutRooms.set(city, new Map(([[x.hall, 'poolhall'], [x.den, 'gameden']] as [number, Hang][]).filter(([p]) => p >= 0)));
  if (x.den < 0 || r.crews.some(c => c.hustle)) return;
  const rng = new Rng(s.seed ^ 0x2c9f1a3), names = makeNamer(rng), lot = lotOf(x.den), at = lotPoint(city.lots[lot], 0);
  // Each counts as living in a district of its own near the den, under a number no corner crew has.
  const free = city.corners.filter(c => !c.roads && !r.crews.some(q => q.corner === c.id)).sort((a, b) => dist2(a.x, a.z, at.x, at.z) - dist2(b.x, b.z, at.x, at.z));
  HUSTLE.handles.slice(0, free.length).forEach((handle, i) => {
    const id = s.people.length;
    s.people.push({ id, first: names.first(), last: names.surname(), family: 20000 + id, job: 'gang', lot: x.den, rel: 0, favors: 0, progress: 0, links: [], memory: [], met: false, chatDay: -1, leanDay: -9, look: rng.int(0, 1e6), crew: null, post: -1 });
    r.crews.push({ corner: free[i].id, lot, boss: id, hustle: handle, taste: 'money', paid: false, calm: false, lead: -9, stash: -1, state: 'here' });
  });
}

export const hangouts = {
  fresh: (): Hangs => ({ hall: -1, den: -1, posted: -9 }),
  ready: arrive,
  day(sim) {
    const x = of(sim), c = posting(sim); if (!c || sim.state.day - x.posted < HUSTLE.remind) return;
    x.posted = sim.state.day; sim.say(`New on the local board. Open a computer to read it: ${c.hustle}`, 'info');
  },
} satisfies Feature<Hangs>;
