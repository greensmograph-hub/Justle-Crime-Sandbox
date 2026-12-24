import { SPECS, type CarKind } from '../game/carPhysics';
import type { City, Landmark } from './city';

/** The shape of a parking garage, in metres: its ramps' strip at the back, a deck's height and the slab under it. */
export const DECKS = { ramp: 4.4, high: 3.1, slab: 0.3 };
/** At each end of the back row, the way on to and off the ramps, which nothing is parked across. */
const LANE = 4.2;
/** What is left up on the decks: the street's own cars, short enough for a space. */
const KINDS: CarKind[] = ['sedan', 'hatch', 'coupe', 'wagon', 'pickup', 'offroad', 'sedan', 'hatch', 'vintage', 'van', 'wagon'];

const found = new WeakMap<City, Landmark[]>();
export const garagesOf = (c: City) => { let list = found.get(c); if (!list) found.set(c, list = c.landmarks.filter(l => l.kind === 'garage')); return list; };
/** The parking garage that this place is inside, on any of its floors. */
export function garageAt(c: City, x: number, z: number): Landmark | undefined {
  for (const l of garagesOf(c)) if (Math.abs(x - l.x) < l.w! / 2 && Math.abs(z - l.z) < l.d! / 2) return l;
}

/** The posts that hold the decks up, from the middle of the garage. The way in is left clear. */
export function columnsOf(l: Landmark): [number, number][] {
  const W = l.w! / 2, D = l.d! / 2, back = D - DECKS.ramp, n = Math.max(3, Math.round((W * 2) / 9)), out: [number, number][] = [];
  for (let i = 0; i <= n; i++) { const u = -W + 0.3 + (i * (W * 2 - 0.6)) / n; for (const v of [-D + 0.3, 0, back - 0.35, D - 0.35]) if (Math.abs(u) >= 3.4 || v >= -D + 1) out.push([u, v]); }
  return out;
}

export interface Stall { x: number; y: number; z: number; yaw: number; kind: CarKind; color: number }
/**
 * The cars left on the decks. Each stands in its painted space, moved over a little where a post is in the way. A space
 * with no room for any car stays empty, and so does one across the way to a ramp. Worked out from the city alone, so it is the same every time a save is loaded.
 */
export function stallsOf(city: City, l: Landmark): Stall[] {
  const W = l.w! / 2, D = l.d! / 2, back = D - DECKS.ramp, posts = columnsOf(l), out: Stall[] = [];
  const rng = (i: number) => ((city.seed ^ (i * 2654435761)) >>> 0) % 100;
  for (let k = 1; k <= 3; k++) {
    const h = k * DECKS.high, taken: [number, number, number, number][] = [];
    for (let u = -W + 2.6, i = 0; u < W - 2; u += 2.7, i++) for (const [v, turned] of [[-D + 2.6, false], [back - 2.9, true]] as const) {
      if (rng(i * 7 + k * 31 + (turned ? 3 : 0)) >= (k === 3 ? 22 : 46)) continue;
      const first = KINDS[rng(i * 11 + k * 5 + (turned ? 1 : 0)) % KINDS.length];
      let put = false;
      for (const kind of [first, 'hatch'] as CarKind[]) {
        const w = SPECS[kind].wide / 2 + 0.05, len = SPECS[kind].len / 2 + 0.05;
        for (const dv of [0, 0.3, -0.3, 0.6, -0.6]) for (const du of [0, 0.15, -0.15, 0.3, -0.3]) {
          const a = u + du, b = v + dv, clear = (x0: number, z0: number, x1: number, z1: number) => a + w <= x0 || a - w >= x1 || b + len <= z0 || b - len >= z1;
          if (put || a - w < -W + 0.2 || a + w > W - 0.2 || b - len < -D + 0.2 || (turned && Math.abs(a) + w > W - LANE) || !posts.every(([x, z]) => clear(x - 0.3, z - 0.3, x + 0.3, z + 0.3)) || !taken.every(t => clear(...t))) continue;
          put = true; taken.push([a - w, b - len, a + w, b + len]);
          out.push({ x: l.x + a, y: l.y + h, z: l.z + b, yaw: turned ? 0 : Math.PI, kind, color: rng(i * 13 + k + (turned ? 2 : 0)) });
        }
        if (put) break;
      }
    }
  }
  return out;
}
