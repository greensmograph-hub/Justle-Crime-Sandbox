import { Rng } from '../core/rng';
import { readdress, addressOf } from './address';
import { SUFFIX, lotFrame, lotPoint, makeShed, type BizKind, type City, type GrownKind, type Landmark, type Lot } from './city';
import { planOf } from './interior';

/**
 * A construction site becomes a building. The new lot goes on the end of `city.lots`, so no other building, place id or
 * address changes. It covers only the ground the site's frame stood on, and is worked out from the city and the block, so
 * a save only has to say which sites are finished, and in what order.
 */
export const sites = (city: City): Landmark[] => city.landmarks.filter(m => m.kind === 'site');
export const siteKind = (city: City, block: number): GrownKind => { const k = city.districts[city.blocks[block].district].kind; return k === 'downtown' ? 'commercial' : k === 'industrial' ? 'industrial' : 'residential'; };
const FLOORS: Record<GrownKind, [number, number]> = { commercial: [5, 9], residential: [4, 6], industrial: [2, 3] };
const SHOPS: BizKind[] = ['diner', 'liquor', 'phones', 'gym', 'records', 'corner'];

/** Puts up the building on the site in this block, and takes the site away. Undefined if there is no site there. */
export function raiseSite(city: City, block: number): Lot | undefined {
  const at = city.landmarks.findIndex(m => m.kind === 'site' && m.block === block); if (at < 0) return;
  const m = city.landmarks[at], rng = new Rng((city.seed ^ Math.imul(block + 1, 0x6a09e667)) >>> 0), kind = siteKind(city, block), [f0, f1] = FLOORS[kind];
  const l: Lot = { id: city.lots.length, block, x0: m.x - m.w! / 2, x1: m.x + m.w! / 2, z0: m.z - m.d! / 2, z1: m.z + m.d! / 2, face: 0, floors: rng.int(f0, f1), style: rng.int(0, 2), tint: rng.next(), corner: 0, biz: null, name: '', grown: { kind, in: new Set() } };
  const door = lotPoint(l, 0), near = (q: { x: number; z: number }) => (q.x - door.x) ** 2 + (q.z - door.z) ** 2;
  l.corner = city.corners.reduce((a, b) => (near(b) < near(a) ? b : a)).id;
  city.lots.push(l); city.landmarks.splice(at, 1); readdress(city);
  if (city.life) city.life.spots = city.life.spots.filter(s => s.kind !== 'dig' || Math.hypot(s.x - m.x, s.z - m.z) > 1);
  if (kind === 'industrial') makeShed(l);
  if (kind === 'commercial') { l.biz = rng.pick(SHOPS); l.name = `${addressOf(city, l.id).street.replace(/ St$/, '')} ${rng.pick(SUFFIX[l.biz])}`; }
  // Cellars are nobody's home or office, so they are as finished as the rest of the shell.
  for (const u of planOf(city, l.id).units.values()) if (u.level < 0) l.grown!.in.add(u.place);
  return l;
}
/** Whether a point is inside the footprint of a building. */
export const inside = (l: Lot, x: number, z: number) => x > l.x0 && x < l.x1 && z > l.z0 && z < l.z1;
/** The pavement in front of a building's door. */
export function outFront(l: Lot): { x: number; z: number } { const f = lotFrame(l), [x, z] = f.at(f.w / 2, -1.4); return { x, z }; }
