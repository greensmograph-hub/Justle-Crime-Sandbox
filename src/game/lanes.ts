import { ROAD_HALF, type City } from '../world/city';
import { roadsAt } from '../world/country';

/** Driving by the rules: on the right, round the block instead of across the road, and up to the curb on the side the door is on. Taxis use it. */
export type Spot = { x: number; z: number };
/** One direction of one street: from corner `a` to corner `b`, and how far along it something is. */
export interface Lane { a: number; b: number; along: number; len: number; x: number; z: number; ux: number; uz: number }
/** Metres right of the middle of the road: driving, and pulled up at the curb. */
export const LANE = 2, KERB = ROAD_HALF - 1.3;
/** Metres from a corner where a turn starts and ends, and the least from a corner that a car stops. */
const TURN = 6, CLEAR = 10;

const lane = (city: City, a: number, b: number, p: Spot): Lane & { off: number } => {
  const A = city.corners[a], B = city.corners[b], len = Math.hypot(B.x - A.x, B.z - A.z), ux = (B.x - A.x) / len, uz = (B.z - A.z) / len, along = Math.max(0, Math.min(len, (p.x - A.x) * ux + (p.z - A.z) * uz));
  return { a, b, along, len, x: A.x, z: A.z, ux, uz, off: Math.hypot(p.x - A.x - ux * along, p.z - A.z - uz * along) };
};
/** A point of a street, `out` metres to the right of its middle. */
export const pointOn = (l: Lane, along = l.along, out = LANE): Spot => ({ x: l.x + l.ux * along - l.uz * out, z: l.z + l.uz * along + l.ux * out });
export const yawOf = (l: Lane) => Math.atan2(-l.ux, -l.uz);
const nearest = (city: City, p: Spot, cost: (l: Lane & { off: number }) => number) => { let best!: Lane, low = Infinity; for (const c of city.corners) for (const b of roadsAt(c)) { const l = lane(city, c.id, b, p), n = cost(l); if (n < low) { low = n; best = l; } } return best; };
/** The street a car is on, in the direction it faces. */
export const laneOf = (city: City, c: Spot & { yaw: number }) => nearest(city, c, l => l.off + 8 * (1 + Math.sin(c.yaw) * l.ux + Math.cos(c.yaw) * l.uz));
/** The street in front of a door, in the direction that has the door on its right. */
export const laneAt = (city: City, door: Spot) => nearest(city, door, l => l.off + ((door.x - l.x) * -l.uz + (door.z - l.z) * l.ux >= 0 ? 0 : 0.5));
export const stopRange = (l: Lane): [number, number] => (l.len > CLEAR * 2 ? [CLEAR, l.len - CLEAR] : [l.len / 2, l.len / 2]);

/** The streets to take from one lane to another, both included. It only turns round in the road at a dead end, or when there is no other way. */
function streets(city: City, from: Lane, to: Lane): [number, number][] {
  const n = city.corners.length, key = (a: number, b: number) => a * n + b, far = new Map<number, number>(), back = new Map<number, number>(), done = new Set<number>(), goal = key(to.a, to.b), first = key(from.a, from.b);
  const spread = (k: number, d: number) => {
    const a = Math.floor(k / n), b = k % n, B = city.corners[b];
    for (const c of roadsAt(B)) { const C = city.corners[c], q = key(b, c), e = d + Math.hypot(C.x - B.x, C.z - B.z) + (c === a && roadsAt(B).length > 1 ? 400 : 0); if (e < (far.get(q) ?? Infinity)) { far.set(q, e); back.set(q, k); } }
  };
  spread(first, 0);
  for (;;) {
    let at = -1, low = Infinity; for (const [k, d] of far) if (!done.has(k) && d < low) { low = d; at = k; }
    if (at < 0 || at === goal) break; done.add(at); spread(at, low);
  }
  const out = [goal]; for (let k = back.get(goal); k !== undefined && out.length < 400; k = k === first ? undefined : back.get(k)) out.push(k);
  return out.reverse().map(k => [Math.floor(k / n), k % n]);
}
/** The points to drive through from where a car is to a place in a lane. The last is `out` metres from the middle of the road. */
export function drive(city: City, c: Spot & { yaw: number }, to: Lane, out = KERB): Spot[] {
  const at = laneOf(city, c), end = pointOn(to, to.along, out), path: Spot[] = [], add = (l: Lane, along: number) => path.push(pointOn(l, along));
  if (at.a === to.a && at.b === to.b && to.along > at.along + 6) { if (to.along - at.along > 20) { add(at, at.along + 8); add(at, to.along - 9); } path.push(end); return path; }
  const way = streets(city, at, to).map(([a, b]) => lane(city, a, b, end));
  if (at.along + 8 < at.len - TURN) add(at, at.along + 8);
  way.forEach((l, i) => {
    const was = way[i - 1]; if (!was) return;
    // Straight on there is nothing to slow down for.
    if (was.ux * l.ux + was.uz * l.uz < 0.98) { add(was, was.len - TURN); add(l, TURN); }
  });
  if (to.along - 9 > TURN) add(to, to.along - 9); path.push(end); return path;
}
export const lengthOf = (c: Spot, path: Spot[]) => path.reduce((n, q, i) => { const p = i ? path[i - 1] : c; return n + Math.hypot(q.x - p.x, q.z - p.z); }, 0);
