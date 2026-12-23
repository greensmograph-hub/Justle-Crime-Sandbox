import type { HangKind } from '../sim/data';
import type { Place } from './gaming';
import * as M from './models';
import type { Shape } from './shape';

const at = (x: number, z: number, dx: number, dz: number, seat = 0): Place => ({ x, z, dx, dz, seat });
/** Where players stand or sit at each piece of a pool hall or gaming den, as PLACES in gaming.ts. */
export const HANG_PLACES: Record<HangKind, Place[]> = {
  pooltable: [at(0.22, 1.1, 1, 0), at(2.68, 1.1, -1, 0)],
  punchbag: [at(0.55, 1.15, 0, -1)],
  arcade: [at(0.45, 1.3, 0, -1)],
  gamedesk: [at(0.6, 1.15, 0, -1, 0.48)],
};

/** The pieces of a pool hall or gaming den. */
export function hangout(a: Shape, kind: HangKind) {
  switch (kind) {
    // The lamp hangs from a ceiling about 2.7 up.
    case 'pooltable': M.poolTable(a.at(0.45, 0, 0.45), 2, 1.3, 0x8a5038, 0x2f8a58, 2.7, seeded()); break;
    case 'punchbag': {
      const steel = a.flat(0x3a3c40), hide = a.flat(0x8a2a24), band = a.flat(0x24242a);
      a.block(0.15, 0, 0.05, 0.95, 0.05, 0.55, steel, undefined, 0.01); a.tube(0.2, 0, 0.15, 0.2, 2.1, 0.15, 0.035, steel, 0.035, 7); a.tube(0.2, 2.08, 0.15, 0.55, 2.08, 0.5, 0.025, steel, 0.025, 6);
      a.tube(0.55, 1.75, 0.5, 0.55, 2.08, 0.5, 0.008, band, 0.008, 4); a.lathe(0.55, 0.5, [[0, 0.72], [0.15, 0.75], [0.17, 0.9], [0.17, 1.6], [0.14, 1.74], [0, 1.76]], hide, 10); for (const y of [0.95, 1.5]) a.lathe(0.55, 0.5, [[0.173, y], [0.173, y + 0.07]], band, 10); break;
    }
    case 'arcade': M.arcade(a.at(0.09, 0, 0), 0x28407a, 0x182030, 0xffd040, seeded()); break;
    case 'gamedesk': {
      M.table(a, 1.2, 0.65, 0.74, a.tex('grain', 0xd8c8a8, 1), a.flat(0x8a8c90), true);
      M.crt(a, 0.36, 0.74, 0.04, a.tex('screen', 0x80ffc0, 0, 1)); M.keyboard(a, 0.36, 0.74, 0.45); M.mouse(a, 0.86, 0.74, 0.47); a.block(0.05, 0.74, 0.08, 0.27, 1.16, 0.45, a.flat(0x2a2e36), undefined, 0.01); a.face(0.08, 1.04, 0.24, 1.08, 0.453, a.flat(0x40ff90, 1));
      M.officeChair(a.at(0.83, 0, 1.38, Math.PI), 0x34383e); break;
    }
  }
}
/** The same scatter every time a room is rebuilt. */
function seeded() { let s = 41; return () => { s = (Math.imul(s, 48271) + 11) >>> 0; return (s % 65536) / 65536; }; }
