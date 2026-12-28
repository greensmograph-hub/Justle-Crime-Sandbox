import { ROAD_HALF, type City } from './city';

/**
 * Traffic lights, at every crossroads in town. They are worked out from the streets and never saved, so any game has them.
 * Traffic runs one way across at a time: east and west, then north and south, then an avenue where one comes in.
 */
export interface Arm { /** The way a driver heads coming up to the lights. */ ux: number; uz: number; /** Which turn it gets: 0 east and west, 1 north and south, 2 an avenue. */ group: number }
export interface Junction { id: number; x: number; z: number; arms: Arm[]; groups: number[]; /** Seconds it runs ahead, so the whole town doesn't change at once. */ offset: number }
export type Light = 'green' | 'amber' | 'red';

/** Seconds of each turn: green, then amber, then everything red while the middle clears. */
export const GREEN = 12, AMBER = 3, CLEAR = 1;
const TURN = GREEN + AMBER + CLEAR;
/** Metres from the middle of a crossroads to the stop line, which is just back from the zebra crossing. */
export const STOP = 8.4;
/** Nobody steps off the kerb with less green than this to go. */
const WALK = 5;

const made = new WeakMap<City, Map<number, Junction>>();
export function junctionsOf(city: City): Map<number, Junction> {
  let all = made.get(city); if (all) return all;
  made.set(city, (all = new Map()));
  for (const c of city.corners) {
    if (c.roads || c.adj.length < 4) continue;
    const arms = c.adj.map((n): Arm => { const from = city.corners[n], l = Math.hypot(c.x - from.x, c.z - from.z), ux = (c.x - from.x) / l, uz = (c.z - from.z) / l; return { ux, uz, group: Math.abs(ux) > 0.95 ? 0 : Math.abs(uz) > 0.95 ? 1 : 2 }; });
    const groups = [...new Set(arms.map(a => a.group))].sort();
    all.set(c.id, { id: c.id, x: c.x, z: c.z, arms, groups, offset: (Math.imul(c.id + 1, 2654435761) >>> 16) % (TURN * groups.length) });
  }
  return all;
}

/** What this group sees at time `t`, and how many seconds that lasts. */
export function lightAt(j: Junction, group: number, t: number): { light: Light; left: number } {
  const cycle = TURN * j.groups.length, into = (((t + j.offset - j.groups.indexOf(group) * TURN) % cycle) + cycle) % cycle;
  return into < GREEN ? { light: 'green', left: GREEN - into } : into < GREEN + AMBER ? { light: 'amber', left: GREEN + AMBER - into } : { light: 'red', left: cycle - into };
}

/**
 * How far a car at this spot, heading along (fx, fz), still has to run before it must stop for a light, or null when
 * nothing holds it. `front` is from its middle to its nose. Once over the line, or too close to amber to stop, it goes on.
 */
export function stopAhead(city: City, x: number, z: number, fx: number, fz: number, front: number, speed: number, t: number): number | null {
  for (const j of junctionsOf(city).values()) {
    const dx = j.x - x, dz = j.z - z; if (Math.abs(dx) > 45 || Math.abs(dz) > 45) continue;
    for (const a of j.arms) {
      if (fx * a.ux + fz * a.uz < 0.97) continue;
      const rest = dx * a.ux + dz * a.uz - STOP - front; if (rest < -0.8 || rest > 25 || Math.abs(dx * a.uz - dz * a.ux) > 3.6) continue;
      const { light } = lightAt(j, a.group, t);
      if (light === 'green' || (light === 'amber' && rest < (speed * speed) / 10)) return null;
      return rest;
    }
  }
  return null;
}

/** Whether somebody on foot at (x, z), making for (tx, tz), has to wait at the kerb. They cross along with the traffic that has the green. */
export function waitsToCross(city: City, x: number, z: number, tx: number, tz: number, t: number): boolean {
  const alongX = Math.abs(tx - x) > Math.abs(tz - z);
  for (const j of junctionsOf(city).values()) {
    const at = alongX ? x - j.x : z - j.z, to = alongX ? tx - j.x : tz - j.z, side = Math.abs(alongX ? z - j.z : x - j.x);
    // On the pavement beside this crossroads, at the kerb, with the road between here and there.
    if (at * to >= 0 || Math.abs(at) < ROAD_HALF - 0.1 || Math.abs(at) > ROAD_HALF + 2 || side < ROAD_HALF || side > ROAD_HALF + 3 || Math.abs(to) < ROAD_HALF) continue;
    const group = alongX ? 0 : 1; if (!j.groups.includes(group)) return false;
    const now = lightAt(j, group, t); return now.light !== 'green' || now.left < WALK;
  }
  return false;
}
