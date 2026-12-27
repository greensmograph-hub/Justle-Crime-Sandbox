import { carLotsOf } from '../world/carlots';
import { Rng, dist2 } from '../core/rng';
import { isStation, SIDEWALK, lotOf, lotPoint, type Block } from '../world/city';
import { addressOf } from '../world/address';
import { placeLevel, placeY, planOf, type Rect } from '../world/interior';
import { stationGround } from '../world/precinct';
import { fieldOffice } from './feds';
import { crewAt, isHideout } from './rivals';
import type { Sim } from './sim';

/**
 * Where gangs sit down to talk: at a table in the back room of a shop or in a warehouse, and now and then on a bench out in a park or
 * a square. Never on a pavement, and never in front of anybody's door. The table itself is set up by src/game/sitdown.ts.
 */
export type Venue = 'backroom' | 'warehouse' | 'park' | 'plaza';
export interface Meet {
  venue: Venue; /** The shop or warehouse it is in, or -1 outdoors. */ place: number;
  /** The table outdoors. Indoors, the building's front, to find it by. */ x: number; z: number;
}
/** How often each kind of place is picked, against the others. */
const ODDS: Record<Venue, number> = { backroom: 4, warehouse: 4, park: 1, plaza: 1 };
/** A room has to be this wide and this big for a table with people round it, and warehouses are full of racks and machines. test/sitdown.test.ts checks that every one of them has the floor free. */
const WIDE = 3, ROOM = { stock: 20, warehouse: 55 };
/** Metres a table outdoors keeps from the road, from any building, and from anything standing on the grass. */
export const CLEAR = { edge: SIDEWALK + 3.5, building: 6, thing: 2.4 };
/** They choose from this many of each kind, those that are the shortest way for both sides. */
const PICK = 10;

const roomy = (r: Rect, most: number) => Math.min(r.u1 - r.u0, r.v1 - r.v0) >= WIDE && (r.u1 - r.u0) * (r.v1 - r.v0) >= most;
/** The room the table goes in. */
export const meetRoom = (sim: Sim, place: number) => planOf(sim.city, lotOf(place)).levels.find(l => l.n === 0)!.rooms.filter(r => r.place === place && (r.kind === 'stock' || r.kind === 'warehouse')).sort((a, b) => (b.u1 - b.u0) * (b.v1 - b.v0) - (a.u1 - a.u0) * (a.v1 - a.v0))[0];

/** Back rooms and warehouses on the ground floor that belong to neither side. */
function indoors(sim: Sim): Meet[] {
  const { city } = sim, office = fieldOffice(sim), out: Meet[] = [];
  for (const l of city.lots) {
    // The first lot's warehouse has a number its own door does not know, so nobody could be let in.
    if (!l.id || l.id === city.home || l.slant || l.mark) continue;
    const at = lotPoint(l, 0), b = sim.bizAt(l.id), shop = l.biz && l.biz !== 'bank' && l.biz !== 'checks' && b?.faction === -1 && b.status === 'free' && sim.control(l.corner) <= 0 && !crewAt(sim, l.corner);
    // In a building with offices let over a workshop, both can carry one number. `placeLevel` keeps to rooms that are where their number says.
    for (const r of planOf(city, l.id).levels.find(k => k.n === 0)!.rooms) {
      if (r.place < 0 || (r.kind !== 'stock' && r.kind !== 'warehouse') || !roomy(r, ROOM[r.kind]) || meetRoom(sim, r.place) !== r) continue;
      if (r.kind === 'stock' && shop) out.push({ venue: 'backroom', place: r.place, ...at });
      if (r.kind === 'warehouse' && r.place !== office && !sim.bizAt(r.place) && !isHideout(sim, r.place) && placeLevel(city, r.place) === 0) out.push({ venue: 'warehouse', place: r.place, ...at });
    }
  }
  return out;
}
/** A clear piece of grass in a park, or null if it is too full. The same park has the same spot every time. */
function clearing(sim: Sim, b: Block): { x: number; z: number } | null {
  const { city } = sim, rng = new Rng(city.seed ^ Math.imul(b.id + 1, 0x51ed270b)), e = CLEAR.edge;
  for (let t = 0; t < 60; t++) {
    const x = rng.range(b.x0 + e, b.x1 - e), z = rng.range(b.z0 + e, b.z1 - e), off = (l: { x0: number; x1: number; z0: number; z1: number }) => Math.max(l.x0 - x, x - l.x1, l.z0 - z, z - l.z1);
    if (city.lots.some(l => off(isStation(l) ? stationGround(l) : l) < CLEAR.building) || carLotsOf(city).some(l => off(l) < CLEAR.building) || city.landmarks.some(m => dist2(m.x, m.z, x, z) < 64) || city.billboards.some(m => dist2(m.x, m.z, x, z) < 36)) continue;
    if (city.props.every(p => dist2(p.x, p.z, x, z) > CLEAR.thing ** 2)) return { x, z };
  }
  return null;
}
function outdoors(sim: Sim): Meet[] {
  return sim.city.blocks.flatMap(b => { const at = b.kind === 'park' && !b.plaza ? clearing(sim, b) : null; return at ? [{ venue: sim.city.landmarks.some(m => m.block === b.id) ? 'plaza' as const : 'park' as const, place: -1, ...at }] : []; });
}
/** Every place in town two gangs could meet. */
export const venues = (sim: Sim): Meet[] => [...indoors(sim), ...outdoors(sim)];

/** Picks somewhere at random, not too far out of the way for either side. `not` is a place to leave out. */
export function pickVenue(sim: Sim, from: number, not?: Meet): Meet | null {
  const a = lotPoint(sim.city.lots[lotOf(from)], 0), h = lotPoint(sim.city.lots[sim.city.home], 0), far = (m: Meet) => Math.max(dist2(m.x, m.z, a.x, a.z), dist2(m.x, m.z, h.x, h.z));
  const all = venues(sim).filter(m => !not || m.x !== not.x || m.z !== not.z), kinds = (Object.keys(ODDS) as Venue[]).map(v => all.filter(m => m.venue === v).sort((p, q) => far(p) - far(q)).slice(0, PICK)).filter(l => l.length);
  return kinds.length ? sim.rng.pick(sim.rng.weighted(kinds.map(l => [l, ODDS[l[0].venue]] as const))) : null;
}

/** Where it is, to go after "in" or "at" and the like: "in the back room of Lucky's, 214 Delancey St". */
export function venueName(sim: Sim, m: Meet): string {
  const { city } = sim, near = <T extends { x: number; z: number }>(l: T[]) => l.reduce((p, q) => (dist2(q.x, q.z, m.x, m.z) < dist2(p.x, p.z, m.x, m.z) ? q : p));
  if (m.venue === 'backroom') return `in the back room of ${sim.directions(m.place)}`;
  if (m.venue === 'warehouse') return `in the warehouse at ${addressOf(city, lotOf(m.place)).text}`;
  return m.venue === 'park' ? `in the park at ${near(city.corners).name}` : `in the square by ${near(city.landmarks).name}`;
}
/** How to get to the table. */
export const wayIn = (m: Meet) => (m.place < 0 ? 'Look for the bench on the grass.' : 'Go in at the street door. The door from the hall is open for you.');
/** What they wait at. */
export const seatWord = (m: Meet) => (m.place < 0 ? 'bench' : 'table');
export const meetY = (sim: Sim, m: Meet) => (m.place < 0 ? null : placeY(sim.city, m.place));
