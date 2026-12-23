import { dist2 } from '../core/rng';
import { SIDEWALK, lotFrame, lotOf, type City, type Lot } from '../world/city';

/**
 * Where goods change hands with a gang: in the open ground behind a building, out of sight of the street, where one or two of
 * theirs wait with a car. Never at a shop's front door. src/game/deliveries.ts puts them there.
 */
export interface Yard {
  /** The building it is behind. */ lot: number;
  /** Where whoever takes the goods stands. */ x: number; z: number;
  /** Where their car is, and which way it points: along the back wall. */ car: { x: number; z: number; yaw: number };
  /** Where a crate for the player is left. */ crate: { x: number; z: number };
}
/** The ground that has to be clear, along the back wall and out from it, and how far out each thing is. */
export const YARD = { wide: 3, near: 0.5, far: 4.6, stand: 1.4, car: 3.2 };
/** How far each kind of thing reaches, so nothing stands in the way. */
const REACH: Partial<Record<string, number>> = { fence: 2.3, container: 5, dumpster: 1.4, tree: 1.2 };

function behind(city: City, l: Lot): Yard | null {
  const b = city.blocks[l.block]; if (l.slant || l.mark || l.id === city.home || b.kind !== 'built' || b.cut || b.yard) return null;
  const f = lotFrame(l), at = (u: number, v: number) => { const [x, z] = f.at(u, f.d + v); return { x, z }; };
  for (const u of [f.w / 2, f.w / 2 - 2.5, f.w / 2 + 2.5]) {
    const p = at(u - YARD.wide, YARD.near), q = at(u + YARD.wide, YARD.far), x0 = Math.min(p.x, q.x), x1 = Math.max(p.x, q.x), z0 = Math.min(p.z, q.z), z1 = Math.max(p.z, q.z);
    // Off the pavement, and clear of every building, car and thing.
    if (x0 < b.x0 + SIDEWALK || x1 > b.x1 - SIDEWALK || z0 < b.z0 + SIDEWALK || z1 > b.z1 - SIDEWALK) continue;
    if (city.lots.some(o => x0 < o.x1 && x1 > o.x0 && z0 < o.z1 && z1 > o.z0)) continue;
    const off = (t: { x: number; z: number }, r: number) => Math.hypot(Math.max(x0 - t.x, 0, t.x - x1), Math.max(z0 - t.z, 0, t.z - z1)) >= r;
    if (!city.props.every(t => off(t, REACH[t.kind] ?? 0.8)) || !city.parked.every(t => off(t, 2.6))) continue;
    return { lot: l.id, ...at(u + 0.6, YARD.stand), car: { ...at(u, YARD.car), yaw: Math.atan2(-f.rx, -f.rz) }, crate: at(u - 0.8, YARD.stand) };
  }
  return null;
}
const found = new WeakMap<City, Map<number, Yard>>();
function yards(city: City): Map<number, Yard> {
  let m = found.get(city);
  if (!m) found.set(city, m = new Map(city.lots.flatMap(l => { const y = behind(city, l); return y ? [[l.id, y] as const] : []; })));
  return m;
}
/** The yard behind a building, or behind the nearest building that has room for one. */
export function yardBy(city: City, lot: number): Yard {
  const all = yards(city), own = all.get(lotOf(lot)); if (own) return own;
  const l = city.lots[lotOf(lot)], x = (l.x0 + l.x1) / 2, z = (l.z0 + l.z1) / 2;
  return [...all.values()].reduce((a, b) => (dist2(b.x, b.z, x, z) < dist2(a.x, a.z, x, z) ? b : a));
}
