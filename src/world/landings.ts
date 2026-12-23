import { CURB, DOCK_DEPTH, PLATFORM, ROAD_HALF, shoreRect, stationStairs, type City, type Strip } from './city';

/** Where goods from out of town come in: the station platform, and the end of one of the piers. */
export type Via = 'rail' | 'sea';
export const VIAS: Via[] = ['rail', 'sea'];
export interface Place { x: number; y: number; z: number; yaw: number }
/** How high the track lies, how much higher the platform is, and how far from the track's centre the platform runs. */
export const DECK = 6.6, PLATFORM_Y = DECK + 0.95, PLATFORM_IN = 2.75, PLATFORM_OUT = 5.6;
/** The railway police's gun lockers, along the platform from the station's centre: where they start, how long and how deep they are. */
export const LOCKERS = { q: -15.6, long: 3.2, deep: 0.55, tall: 1.95 };
export interface Landing {
  /** Where a driver stops to pick things up, and what the nearest room for the person who runs it is measured from. */ contact: Place;
  /** Where crates are set down, in order. */ slots: Place[];
  /** The ground it covers. Whatever is left here gets cleared away. */ zone: Strip; y: number;
}
export interface Station extends Landing { /** The gate at the foot of the stairs, and where you come out at the top. */ foot: Place; top: Place; /** In front of the lockers, one spot for each. */ lockers: Place[] }
export interface Pier extends Landing { /** Metres from the quay to the end of the pier, and the middle of it along the shore. */ out: number; t: number; /** From metres along the shore from the pier's middle, and metres out from the quay, to the world. */ at(u: number, q: number): [number, number] }

const facing = (dx: number, dz: number) => Math.atan2(-dx, -dz);
const stations = new WeakMap<City, Station>(), piers = new WeakMap<City, Pier>();

export function stationOf(city: City): Station {
  let s = stations.get(city); if (s) return s;
  const r = city.rail, st = stationStairs(r), z = r.axis === 'z', gate = z ? st.z0 : st.x0;
  /** p runs across the line from its centre, on the side the stairs are, and q along it from the middle of the station. */
  const at = (p: number, q: number, y: number, dp: number, dq: number): Place => (z ? { x: r.at + p, y, z: r.station + q, yaw: facing(dp, dq) } : { x: r.station + q, y, z: r.at + p, yaw: facing(dq, dp) });
  const a = at(PLATFORM_IN, -PLATFORM / 2, 0, 0, 1), b = at(PLATFORM_OUT, PLATFORM / 2, 0, 0, 1);
  // Clear of the columns that hold up the track, and of whatever else stands on the pavement.
  const free = (list: Place[]) => list.find(q => !city.props.some(o => Math.abs(o.x - q.x) < 0.9 && Math.abs(o.z - q.z) < 0.9)) ?? list[0], ps = [1.25, 1.6, 1], g = gate - r.station;
  s = {
    contact: free([-2.6, -3.4, -4.2, -5].map(q => at(ROAD_HALF + 1.7, g + q, CURB, 1, 0))), foot: free([-1, -1.3, -1.6].flatMap(q => ps.map(p => at(ROAD_HALF + p, g + q, CURB, 0, 1)))), top: at(4.1, 4, PLATFORM_Y, -1, 0.6), y: PLATFORM_Y,
    slots: [0, 1, 2, 3, 4, 5, 6, 7].map(i => at(i % 2 ? 4.9 : 4, 7.4 + (i >> 1) * 1.1, PLATFORM_Y, 0, 1)),
    lockers: [0, 1, 2, 3, 4].map(i => at(PLATFORM_OUT - 0.15 - LOCKERS.deep, LOCKERS.q + ((i + 0.5) * LOCKERS.long) / 5, PLATFORM_Y, 1, 0)),
    zone: { x0: Math.min(a.x, b.x), x1: Math.max(a.x, b.x), z0: Math.min(a.z, b.z), z1: Math.max(a.z, b.z) },
  };
  stations.set(city, s); return s;
}

export function pierOf(city: City): Pier {
  let s = piers.get(city); if (s) return s;
  const { side } = city.dock, on = side < 2, light = city.landmarks.find(l => l.kind === 'lighthouse')?.block;
  // The pier with the lighthouse has no room for another boat at its end.
  const p = city.dock.piers.find(q => q.block !== light) ?? city.dock.piers[0], t = on ? (p.x0 + p.x1) / 2 : (p.z0 + p.z1) / 2, out = on ? p.z1 - p.z0 : p.x1 - p.x0;
  const at = (u: number, q: number): [number, number] => { const k = shoreRect(city, side, t + u, DOCK_DEPTH + q, t + u, DOCK_DEPTH + q); return [k.x0, k.z0]; };
  const [ox, oz] = at(0, 0), [sx, sz] = at(0, 1), spot = (u: number, q: number, dir: number): Place => { const [x, z] = at(u, q); return { x, y: CURB, z, yaw: facing((sx - ox) * dir, (sz - oz) * dir) }; };
  s = { contact: spot(-4.6, -3.2, -1), slots: [0, 1, 2, 3, 4, 5, 6, 7].map(i => spot(-1.1 + (i % 2) * 1.1, out - 2 - (i >> 1) * 1.1, 1)), zone: { x0: p.x0, x1: p.x1, z0: p.z0, z1: p.z1 }, y: CURB, out, t, at };
  piers.set(city, s); return s;
}
export const landingOf = (city: City, via: Via): Landing => (via === 'rail' ? stationOf(city) : pierOf(city));
/** Whether a point is on the station platform, up above the street. */
export function onPlatform(city: City, p: { x: number; y: number; z: number }) { const { zone: k } = stationOf(city); return p.y > PLATFORM_Y - 1 && p.y < PLATFORM_Y + 3 && p.x > k.x0 && p.x < k.x1 && p.z > k.z0 && p.z < k.z1; }
