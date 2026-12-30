import { lotOf, lotPoint, vacant } from '../world/city';
import { planOf, unitOf, type UnitKind } from '../world/interior';
import { tenantOf } from '../world/tenants';
import { specOf } from './data';
import type { Feature } from './features';
import { flatAt, rentalOf } from './landlord';
import { habit, outHours, within } from './schedule';
import type { Person, Sim } from './sim';

/**
 * Where people live, and whether they are in. Everybody who is on the street and not in a shop or a gang has one home in
 * the building they are from, so it can be knocked on. They are in outside the hours they are out, and somebody the
 * player has been sent to waits in. What happens at the door is in src/game/visits.ts.
 */
export interface Visits { /** By person the player was sent to: how long they stay in, and whether the door has been answered. */ waiting: Record<number, { until: number; seen: boolean }> }
export const VISITS = { /** Hours somebody waits in after a contact says to go and see them. */ wait: 36, /** From this hour to that a stranger does not open. */ late: [23, 7] as const, /** Trust that gets somebody to open late, and to ask the player in. */ night: 10, invite: 5, /** Trust below this gets the door kept shut. */ cold: -8 };
const HOMES: ReadonlySet<UnitKind> = new Set<UnitKind>(['flat', 'studio', 'loft', 'penthouse']);

/** Whether a place is somebody's home, as opposed to a firm's rooms, a store or the player's own. */
export function isHome(sim: Sim, place: number): boolean {
  const u = unitOf(sim.city, place); return !!u && HOMES.has(u.kind) && !tenantOf(sim.city, place) && !sim.bizAt(place);
}
/** The buildings with homes in them, nearest first from each building somebody is from. */
const near = new WeakMap<Sim['city'], Map<number, number[]>>();
// What was built as a home never changes, so it is worked out once. Who has taken it since is asked every time.
const rooms = new WeakMap<Sim['city'], Map<number, number[]>>();
function built(sim: Sim, lot: number): number[] {
  let m = rooms.get(sim.city); if (!m) rooms.set(sim.city, (m = new Map()));
  let all = m.get(lot);
  if (!all) m.set(lot, (all = [...planOf(sim.city, lot).units.values()].filter(u => HOMES.has(u.kind) && !tenantOf(sim.city, u.place)).map(u => u.place).sort((a, b) => a - b)));
  return all.filter(place => !sim.bizAt(place) && !flatAt(sim, place) && !vacant(sim.city.lots[lot], place));
}
/** The building somebody lives in: the one they are from, or the nearest with homes where that is all offices and stores. */
export function homeLotOf(sim: Sim, p: Person): number {
  const rented = rentalOf(sim, p.id); if (rented !== null) return lotOf(rented);
  if (built(sim, p.lot).length) return p.lot;
  let m = near.get(sim.city); if (!m) near.set(sim.city, (m = new Map()));
  let list = m.get(p.lot);
  if (!list) { const at = lotPoint(sim.city.lots[p.lot], 0), far = (id: number) => { const q = lotPoint(sim.city.lots[id], 0); return (q.x - at.x) ** 2 + (q.z - at.z) ** 2; }; m.set(p.lot, (list = sim.city.lots.filter(l => !l.grown && !l.mark && !l.slant).map(l => l.id).sort((a, b) => far(a) - far(b)))); }
  return list.find(id => built(sim, id).length) ?? p.lot;
}
/** The home of somebody, or null for whoever has none the player could call at. */
export function livesAt(sim: Sim, p: Person): number | null {
  if (p.job !== 'street' || p.crew) return null;
  const rented = rentalOf(sim, p.id); if (rented !== null) return rented;
  const homes = built(sim, homeLotOf(sim, p));
  return homes.length ? homes[Math.floor(habit(p.id, 9) * homes.length)] : null;
}
/** Everybody who lives in a place. */
export const residentsOf = (sim: Sim, place: number): Person[] => sim.state.people.filter(p => p.job === 'street' && !p.crew && homeLotOf(sim, p) === lotOf(place) && livesAt(sim, p) === place);
export const awaited = (sim: Sim, p: Person) => (sim.state.x.visits.waiting[p.id]?.until ?? 0) > sim.now() && !p.crew;
export const isIn = (sim: Sim, p: Person) => !p.crew && (awaited(sim, p) || !within(sim.state.hour, outHours(p)));
/** Whether somebody who is expecting the player lives on this floor. */
export const awaitedOn = (sim: Sim, lot: number, n: number) => Object.keys(sim.state.x.visits.waiting).some(id => { const p = sim.state.people[+id], place = p && awaited(sim, p) ? livesAt(sim, p) : null; return place !== null && lotOf(place) === lot && unitOf(sim.city, place)!.level === n; });
/** Whether somebody who is expecting the player lives in this building (temporarily buzzes the lobby/entry door open). */
export const awaitedIn = (sim: Sim, lot: number) => Object.keys(sim.state.x.visits.waiting).some(id => { const p = sim.state.people[+id], place = p && awaited(sim, p) ? livesAt(sim, p) : null; return place !== null && lotOf(place) === lot; });
/** Somebody has been told the player is coming, so they stay in. */
export function expectAt(sim: Sim, p: Person) { if (livesAt(sim, p) !== null) sim.state.x.visits.waiting[p.id] = { until: sim.now() + VISITS.wait, seen: false }; }
/** Where to knock, in words: the address and the door. */
export function whereLives(sim: Sim, p: Person): string | null {
  const place = livesAt(sim, p); if (place === null) return null;
  const u = unitOf(sim.city, place)!; return `${sim.directions(homeLotOf(sim, p))}, ${specOf(u).label.toLowerCase()} ${u.name}`;
}

export const visits = {
  fresh: (): Visits => ({ waiting: {} }),
  hour(sim) { const { waiting } = sim.state.x.visits; for (const id in waiting) if (waiting[id].until <= sim.now() || sim.state.people[id]?.crew) delete waiting[id]; },
} satisfies Feature<Visits>;
