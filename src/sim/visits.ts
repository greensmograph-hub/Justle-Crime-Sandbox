import { lotOf, lotPoint, vacant, type BizKind } from '../world/city';
import { fobFrom } from '../world/fobs';
import { planOf, unitOf, type UnitKind } from '../world/interior';
import { tenantOf } from '../world/tenants';
import { specOf } from './data';
import type { Feature } from './features';
import { flatAt, rentalOf } from './landlord';
import { is } from './persona';
import { habit, outHours, within } from './schedule';
import type { Person, Sim } from './sim';

/**
 * Where people live, and whether they are in. Everybody who is on the street and not in a shop or a gang has one home in
 * the building they are from, so it can be knocked on. They are in outside the hours they are out, and somebody the
 * player has been sent to waits in (either at home or at a nearby open public venue). What happens at the door and at
 * public meetups is in src/game/visits.ts.
 */
export interface Visits { /** By person the player was sent to: how long they wait, whether they have been met, and an optional public venue lot instead of their home. */ waiting: Record<number, { until: number; seen: boolean; venue?: number }> }
export const VISITS = { /** Hours somebody waits after a contact says to go and see them. */ wait: 36, /** From this hour to that a stranger does not open. */ late: [23, 7] as const, /** Trust that gets somebody to open late, and to ask the player in. */ night: 10, invite: 5, /** Trust below this gets the door kept shut. */ cold: -8 };
const HOMES: ReadonlySet<UnitKind> = new Set<UnitKind>(['flat', 'studio', 'loft', 'penthouse']);
const DAY_VENUES: readonly BizKind[] = ['diner', 'corner', 'laundry', 'barber', 'arcade', 'bar'];
const NIGHT_VENUES: readonly BizKind[] = ['bar', 'diner', 'arcade', 'corner'];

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
/** Public venue lot where an introduced ped is waiting to meet the player, or null if meeting at home. */
export const meetingVenue = (sim: Sim, p: Person): number | null => {
  if (!awaited(sim, p)) return null;
  const v = sim.state.x.visits.waiting[p.id]?.venue;
  return v !== undefined ? v : null;
};
/** The building lot where the player should go to meet an introduced ped (public venue if set, otherwise their home). */
export const meetingLot = (sim: Sim, p: Person): number => meetingVenue(sim, p) ?? homeLotOf(sim, p);
export const isIn = (sim: Sim, p: Person) => !p.crew && ((awaited(sim, p) && meetingVenue(sim, p) === null) || !within(sim.state.hour, outHours(p)));
/** Whether somebody who is expecting the player at home lives on this floor. */
export const awaitedOn = (sim: Sim, lot: number, n: number) => Object.keys(sim.state.x.visits.waiting).some(id => { const p = sim.state.people[+id], place = p && awaited(sim, p) && meetingVenue(sim, p) === null ? livesAt(sim, p) : null; return place !== null && lotOf(place) === lot && unitOf(sim.city, place)!.level === n; });
/** Whether somebody who is expecting the player at home lives in this building (temporarily buzzes the lobby/entry door open). */
export const awaitedIn = (sim: Sim, lot: number) => Object.keys(sim.state.x.visits.waiting).some(id => { const p = sim.state.people[+id], place = p && awaited(sim, p) && meetingVenue(sim, p) === null ? livesAt(sim, p) : null; return place !== null && lotOf(place) === lot; });

/** Picks a nearby open public spot (diner, bar, arcade, etc.) for a meetup, or null to meet at home. */
function pickVenue(sim: Sim, p: Person): number | null {
  const home = homeLotOf(sim, p), lockedHome = fobFrom(sim.city.lots[home]) !== null;
  const chance = lockedHome ? 0.85 : is(p, 'discreet') || is(p, 'timid') ? 0.35 : is(p, 'loudmouth') || is(p, 'brave') || is(p, 'crooked') || is(p, 'generous') || is(p, 'idler') ? 0.75 : 0.6;
  if (!sim.rng.chance(chance)) return null;
  const h = sim.state.hour, pref = h >= 18 || h < 7 ? NIGHT_VENUES : DAY_VENUES;
  const at = lotPoint(sim.city.lots[home], 0);
  const candidates = sim.state.biz
    .filter(b => b.status !== 'shut' && !sim.afterHours(b) && pref.includes(sim.kind(b)) && lotOf(b.lot) === b.lot)
    .map(b => {
      const q = lotPoint(sim.city.lots[b.lot], 0);
      const dist = Math.hypot(q.x - at.x, q.z - at.z);
      const rank = pref.indexOf(sim.kind(b));
      return { lot: b.lot, score: dist + rank * 45 };
    })
    .filter(c => c.score < 360)
    .sort((a, b) => a.score - b.score);
  if (!candidates.length) return null;
  return candidates[Math.min(candidates.length - 1, Math.floor(sim.rng.next() * Math.min(3, candidates.length)))].lot;
}

/** Somebody has been told the player is coming, so they wait either at a nearby public spot or at home. */
export function expectAt(sim: Sim, p: Person) {
  if (livesAt(sim, p) === null) return;
  const venue = pickVenue(sim, p);
  sim.state.x.visits.waiting[p.id] = { until: sim.now() + VISITS.wait, seen: false, ...(venue !== null ? { venue } : {}) };
}
/** Where to knock, in words: the address and the door. */
export function whereLives(sim: Sim, p: Person): string | null {
  const place = livesAt(sim, p); if (place === null) return null;
  const u = unitOf(sim.city, place)!; return `${sim.directions(homeLotOf(sim, p))}, ${specOf(u).label.toLowerCase()} ${u.name}`;
}
/** Where an introduced ped is waiting to meet (public venue if chosen, otherwise home). */
export function whereToMeet(sim: Sim, p: Person): { text: string; public: boolean } | null {
  const venue = meetingVenue(sim, p);
  if (venue !== null) return { text: `${sim.lotName(venue)} (${sim.directions(venue)})`, public: true };
  const home = whereLives(sim, p);
  return home ? { text: home, public: false } : null;
}

export const visits = {
  fresh: (): Visits => ({ waiting: {} }),
  hour(sim) { const { waiting } = sim.state.x.visits; for (const id in waiting) if (waiting[id].until <= sim.now() || sim.state.people[id]?.crew) delete waiting[id]; },
} satisfies Feature<Visits>;
