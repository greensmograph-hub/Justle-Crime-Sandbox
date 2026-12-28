import { hashSeed } from '../core/rng';
import { lotFrame, shopSpan, streetShop, type BizKind, type City, type Facing, type Lot } from './city';

/** A cash machine in a shop front. Known by the lot it is on: there is never more than one. */
export interface Atm { lot: number; x: number; z: number; face: Facing }

export const ATMS = {
  /** Metres between two that are not at a bank, how many a city has at most, how far out from the wall its middle stands. */ apart: 110, most: 12, out: 0.19,
  /** How far in from the end of the shop front, so that it keeps clear of the door. */ edge: 0.55,
};
/** Who has a machine let into the front wall. */
const HOSTS: BizKind[] = ['gas', 'liquor', 'corner', 'bar', 'diner', 'laundry', 'video'];
/** The way out of a front, for each facing. */
export const OUTWARD = [[0, -1], [0, 1], [-1, 0], [1, 0]] as const;

/**
 * Worked out from the finished city with dice of its own, so that saved games keep their streets and get machines too.
 * Every bank has one. The rest go to shops, spread out. Call after everything that takes a lot over.
 */
export function placeAtms(city: City): Atm[] {
  const out: Atm[] = [];
  const at = (l: Lot): Atm | null => {
    const f = lotFrame(l), [a, b] = shopSpan(l); if (b - a < 3.4) return null;
    for (const u of [a + ATMS.edge, b - ATMS.edge]) {
      const [x, z] = f.at(u, -ATMS.out);
      if (!city.props.some(p => Math.abs(p.x - x) < 1.1 && Math.abs(p.z - z) < 1.1)) return { lot: l.id, x, z, face: l.face };
    }
    return null;
  };
  // By what a lot was built as, so a shop that has since moved does not move the machine.
  const built = (l: Lot) => (l.was ?? l.biz) as BizKind;
  const fit = city.lots.filter(l => l.id < 1000 && l.biz && streetShop(l) && !l.slant && !l.grown && !l.mark);
  const order = (l: Lot) => hashSeed(`atm ${city.seed} ${l.id}`);
  for (const l of fit.filter(l => built(l) === 'bank')) { const q = at(l); if (q) out.push(q); }
  for (const l of fit.filter(l => HOSTS.includes(built(l))).sort((a, b) => order(a) - order(b))) {
    if (out.length >= ATMS.most) break;
    const q = at(l); if (q && out.every(o => Math.hypot(o.x - q.x, o.z - q.z) >= ATMS.apart)) out.push(q);
  }
  for (const q of out) city.props.push({ kind: 'atm', x: q.x, z: q.z, s: 1, face: q.face });
  return (city.atms = out);
}
