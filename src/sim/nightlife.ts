import { lotOf, lotPoint, type Lot } from '../world/city';
import { addressOf } from '../world/address';
import { cellarClub, planOf, unitOf } from '../world/interior';
import { NIGHTSPOT, clubSize } from '../world/nightspots';
import type { Feature } from './features';
import type { Person, Result, Sim } from './sim';

/**
 * Which clubs the player has heard of. A club goes on the map once they have heard its music at night, been inside, read a
 * flyer for it, or had somebody tell them. Worked out for any city, so an older save learns its cellar clubs the same way.
 */
export interface Nightlife { known: number[]; /** The day each person was last asked. */ asked: Record<number, number> }
const of = (sim: Sim): Nightlife => sim.state.x.nightlife;

const spots = new WeakMap<Sim, Lot[]>();
/** Every building with a club in it that is not the player's own making. */
export function clubSpots(sim: Sim): Lot[] {
  let list = spots.get(sim); if (!list) spots.set(sim, (list = sim.city.lots.filter(l => unitOf(sim.city, cellarClub(l.id))?.kind === 'club')));
  return list;
}
export const kindName = (l: Lot) => (l.nightspot ? (clubSize(l) === 'large' ? `Large ${NIGHTSPOT[l.nightspot].toLowerCase()}` : NIGHTSPOT[l.nightspot]) : 'Cellar club');
export const spotName = (sim: Sim, l: Lot) => (l.nightspot ? l.name : `the cellar club at ${l.name || addressOf(sim.city, l.id).text}`);
export const knows = (sim: Sim, l: Lot) => of(sim).known.includes(l.id) || sim.bizAt(cellarClub(l.id))?.faction === 0;
export const knownSpots = (sim: Sim) => clubSpots(sim).filter(l => knows(sim, l));
/** Where its floor is, counting the street as 0. */
export const floorOfClub = (sim: Sim, l: Lot) => planOf(sim.city, l.id).units.get(cellarClub(l.id))!.level;

/** Puts a club on the map. `how` is how the player found out, and the message starts with it. */
export function learnSpot(sim: Sim, l: Lot, how: string): boolean {
  if (knows(sim, l)) return false;
  of(sim).known.push(l.id); sim.say(`${how} ${spotName(sim, l)}. It's on your map`, 'good'); return true;
}

/** Whether this person would know of somewhere. It depends on who they are, and they warm to the question as trust grows. */
const goesOut = (p: Person) => ((p.id * 2654435761) >>> 0) % 100 < 45 + Math.max(0, p.rel);
/** The nearest club to a person that the player has not heard of. */
export function nextFor(sim: Sim, x: number, z: number): Lot | undefined {
  const far = (l: Lot) => { const q = lotPoint(l, 0); return Math.hypot(q.x - x, q.z - z); };
  return clubSpots(sim).filter(l => !knows(sim, l)).sort((a, b) => far(a) - far(b))[0];
}
export function askAbout(sim: Sim, p: Person, x: number, z: number): Result {
  const x_ = of(sim), day = sim.state.day;
  if (x_.asked[p.id] === day) return { ok: false, text: 'You asked them already today.' };
  x_.asked[p.id] = day;
  if (p.rel < 0) return { ok: false, text: `${p.first}: "Not with you, I don't."` };
  const l = nextFor(sim, x, z); if (!l) return { ok: true, text: `${p.first}: "You know all the places I do."` };
  if (!goesOut(p)) return { ok: true, text: `${p.first}: "Me? I'm in bed by ten."` };
  of(sim).known.push(l.id);
  const where = l.nightspot === 'supper' ? 'Take the lift, floor ' + (floorOfClub(sim, l) + 1) : l.nightspot ? 'You can walk right in' : 'Down the stairs inside';
  return { ok: true, text: `${p.first}: "Try ${spotName(sim, l)}. ${where}." It's on your map.` };
}

export const nightlife = { fresh: (): Nightlife => ({ known: [], asked: {} }) } satisfies Feature<Nightlife>;
/** The place a mark on the map should point to. */
export const spotPoint = (sim: Sim, id: number) => lotPoint(sim.city.lots[lotOf(id)], 0);
