import { WALL, lotFrame, own, skeleton, type City, type Lot, type Prop, type Strip } from './city';

/**
 * Back doors. Most buildings have one, out of the staff room behind the stairs and into the yard. Which ones, and where,
 * follows from what stands behind them, so nothing is stored and saved cities have them too.
 */
export const BACK_W = 1.1, BACK_KEY = (lot: number) => lot * 10000 + 9997;
type Ground = Pick<City, 'lots' | 'props' | 'landmarks'> & { parked: readonly { x: number; z: number }[] };
/** Where the room behind the stairs starts. A lift takes some of it. */
export const staffRoom = (l: Lot) => (l.floors >= 5 ? 4.5 : 2.87);
/** The ground just outside a back door that has to stay empty. */
export function backStep(l: Lot, u: number, deep = 1.7, side = 0.8): Strip { const f = lotFrame(l), [a, b] = f.at(u - side, f.d + 0.03), [c, d] = f.at(u + side, f.d + deep); return { x0: Math.min(a, c), x1: Math.max(a, c), z0: Math.min(b, d), z1: Math.max(b, d) }; }
const FLAT = new Set<Prop['kind']>(['vent', 'lights', 'pallet']);
/** The ground a prop takes up, near enough. */
export function footing(p: Prop, g = 0): Strip {
  const wide = p.kind === 'fence' ? (p.fence === 'gate' || p.fence === 'shutgate' ? p.s / 2 : p.fence === 'chain' ? 1.34 : 1.5) : p.kind === 'container' ? 3.2 : p.kind === 'pool' ? 2.2 : p.kind === 'wreck' ? 2.2 : p.kind === 'hoop' ? 1.2 : p.kind === 'tree' ? 0.3 : 1.1, deep = p.kind === 'fence' ? 0.12 : p.kind === 'container' ? 1.4 : wide, turned = (p.face ?? 0) > 1, w = (turned ? deep : wide) + g, d = (turned ? wide : deep) + g;
  return { x0: p.x - w, x1: p.x + w, z0: p.z - d, z1: p.z + d };
}
export const meets = (a: Strip, b: Strip) => a.x0 < b.x1 && a.x1 > b.x0 && a.z0 < b.z1 && a.z1 > b.z0;

/** How far along each building its back door is, by lot. */
export function backDoors(c: Ground): Map<number, number> {
  const out = new Map<number, number>();
  for (const l of c.lots) {
    if (l.grown || l.mark || l.slant || l.civic || own(l, 77) > 0.88) continue;
    const { w } = lotFrame(l), a = staffRoom(l) + BACK_W / 2 + 0.2, b = w - WALL - BACK_W / 2 - 0.2, mid = (a + b) / 2; if (b < a || skeleton(l).back - skeleton(l).s0 < 2) continue;
    const near = c.props.filter(p => !FLAT.has(p.kind) && p.x > l.x0 - 6 && p.x < l.x1 + 6 && p.z > l.z0 - 6 && p.z < l.z1 + 6);
    for (const u of [mid, (mid + a) / 2, (mid + b) / 2, a, b]) {
      const s = backStep(l, u);
      if (c.lots.some(o => o !== l && meets(s, o)) || near.some(p => meets(s, footing(p))) || c.parked.some(p => Math.hypot(p.x - (s.x0 + s.x1) / 2, p.z - (s.z0 + s.z1) / 2) < 3.4)
        || c.landmarks.some(m => m.y < 1 && meets(s, m.w && m.d ? { x0: m.x - m.w / 2, x1: m.x + m.w / 2, z0: m.z - m.d / 2, z1: m.z + m.d / 2 } : { x0: m.x - 4, x1: m.x + 4, z0: m.z - 4, z1: m.z + 4 }))) continue;
      out.set(l.id, u); break;
    }
  }
  return out;
}
const known = new WeakMap<City, Map<number, number>>();
/** How far along the back of a building its back door is, or undefined if it has none. */
export function backDoor(city: City, lot: number): number | undefined { let m = known.get(city); if (!m) known.set(city, (m = backDoors(city))); return m.get(lot); }
