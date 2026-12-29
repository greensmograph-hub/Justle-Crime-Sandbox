import type { HangKind } from '../sim/data';
import type { Place } from './gaming';
import * as M from './models';
import { loom, studioScreen, studioTower, workFrame } from './equipmentFrames';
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
export function hangout(a: Shape, kind: HangKind, tier: 1 | 2 | 3 = 2) {
  const cheap = tier === 1, pro = tier === 3;
  const accent = cheap ? 0xe48e3c : pro ? 0x45e5e2 : 0xffd040;
  switch (kind) {
    // The lamp hangs from a ceiling about 2.7 up.
    case 'pooltable':
      if (cheap) a.box(0.56, 0.465, 0.541, 2.34, 0.568, 0.63, a.flat(0x714729));
      if (pro) for (const x of [0.58, 2.32]) a.loft([x - 0.105, 0.58, x + 0.105, 1.62], 0, [x - 0.06, 0.72, x + 0.06, 1.48], 0.57, a.flat(0xa17d43));
      M.poolTable(a.at(0.45, 0, 0.45), 2, 1.3, cheap ? 0xbb8a52 : pro ? 0x432723 : 0x8a5038, cheap ? 0x6a8648 : pro ? 0x1b526a : 0x2f8a58, 2.7, seeded()); break;
    case 'punchbag': {
      const steel = a.flat(0x3a3c40), hide = a.flat(cheap ? 0xa97a4b : pro ? 0x202637 : 0x8a2a24), band = a.flat(pro ? 0xd5a555 : 0x24242a);
      a.block(0.15, 0, 0.05, 0.95, 0.05, 0.55, steel, undefined, 0.01); a.tube(0.2, 0, 0.15, 0.2, 2.1, 0.15, 0.035, steel, 0.035, 7); a.tube(0.2, 2.08, 0.15, 0.55, 2.08, 0.5, 0.025, steel, 0.025, 6);
      a.tube(0.55, 1.75, 0.5, 0.55, 2.08, 0.5, 0.008, band, 0.008, 4); a.lathe(0.55, 0.5, [[0, 0.72], [0.15, 0.75], [0.17, 0.9], [0.17, 1.6], [0.14, 1.74], [0, 1.76]], hide, 10); for (const y of cheap ? [1.2] : pro ? [0.92, 1.06, 1.48] : [0.95, 1.5]) a.lathe(0.55, 0.5, [[0.173, y], [0.173, y + 0.07]], band, 10); break;
    }
    case 'arcade':
      if (tier !== 2) for (const x of [0.095, 0.749]) {
        if (cheap) a.box(x, 0.055, 0.566, x + 0.056, 0.744, 0.653, a.flat(0x8f602e));
        else a.block(x, 1.513, 0.1, x + 0.056, 1.816, 0.692, a.flat(0x263446));
      }
      M.arcade(a.at(0.09, 0, 0), cheap ? 0xaa8654 : pro ? 0x252c38 : 0x28407a, 0x182030, accent, seeded()); break;
    case 'gamedesk': {
      if (tier !== 2) workFrame(a, 1.2, 0.65, 0.74, tier, a.tex('grain', 0xcca567, 1), false);
      else M.table(a, 1.2, 0.65, 0.74, a.tex('grain', 0xd8c8a8, 1), a.flat(0x8a8c90), true);
      if (pro) studioScreen(a, 0.314, 0.74, 0.085, 0.586, a.tex('screen', accent, 0, 1));
      else if (!cheap) M.lcd(a, 0.324, 0.74, 0.15, a.tex('screen', 0x80ffc0, 0, 1), 0.566);
      else M.crt(a, 0.36, 0.74, 0.04, a.tex('screen', 0xffbe70, 0, 1));
      if (cheap) loom(a, 0.183, 0.65, 0.592, 0.663, 0.342);
      M.keyboard(a, 0.36, 0.74, 0.45); M.mouse(a, 0.86, 0.74, 0.47);
      if (pro) studioTower(a, 0.045, 0.74, 0.072, 0.23, 0.408, 0.39);
      else {
        a.block(0.05, 0.74, 0.08, 0.27, 1.16, 0.45, a.flat(cheap ? 0xb6a681 : 0x2a2e36), undefined, 0.01);
        a.face(0.08, 1.04, 0.24, 1.08, 0.453, a.flat(cheap ? 0xfa8c32 : 0x40ff90, 1));
      }
      M.officeChair(a.at(0.83, 0, 1.38, Math.PI), 0x34383e); break;
    }
  }
}
/** The same scatter every time a room is rebuilt. */
function seeded() { let s = 41; return () => { s = (Math.imul(s, 48271) + 11) >>> 0; return (s % 65536) / 65536; }; }
