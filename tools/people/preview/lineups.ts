// Every gang side by side, or every street outfit in its colour sets. Run (await import('./lineups.ts')).gang(1) or .outfits(false).
import { lookFor, wear } from '../../../src/render/peopleLooks';
import { STREETWEAR, STREETWEAR_WOMEN } from '../../../src/render/streetwear';
import { GANGWEAR, nameGangs } from '../../../src/render/wardrobe';
import type { Model } from './preview';

type Sheet = (models: Model[], settings: Record<string, number | boolean>) => unknown;
const sheet = () => (window as Window & { sheet?: Sheet }).sheet!;
const stand = (look: Model['look'], i: number): Model => ({ look, seed: (i % 16 + .6) / 16, t: i * .23, yaw: (i % 2 ? -1 : 1) * .2, pose: { gaze: 1 } });

export const GANG_NAMES = Object.keys(GANGWEAR).slice(0, 8);
/** One gang: each of its outfits twice on men, then two women and the boss. */
export function gang(n: number) {
  nameGangs(GANG_NAMES);
  const name = GANG_NAMES[n - 1], looks = GANGWEAR[name].looks.length;
  const find = (first: string, role: string, top: number, from: number) => {
    for (let seed = from; ; seed += 7) {
      const k = lookFor({ seed, kind: 'goon', gang: n, role, first });
      const rack = GANGWEAR[name].looks[top], tops = [first === 'Rosa' ? rack.f?.top ?? rack.top : rack.top].flat();
      if (role || tops.includes(k.top)) return k;
    }
  };
  const men = Array.from({ length: looks * 2 }, (_, i) => find('Leon', '', i % looks, 101 + i * 977));
  while (men.length < 6) men.push(find('Leon', '', men.length % looks, 5003 + men.length * 977));
  const all = [...men, find('Rosa', '', 0, 31), find('Rosa', '', looks - 1, 4211), find('Leon', 'boss', 0, 77)];
  return sheet()(all.map(stand), { w: 1440, h: 300, cols: 9, tiles: true, high: 2.16, aim: .92 });
}
/** All sixteen outfits, two to a row, each in its four colour sets. */
export function outfits(female: boolean) {
  const all = (female ? STREETWEAR_WOMEN : STREETWEAR).flatMap((sets, i) => sets.map((clothes, j) =>
    stand(wear(lookFor({ seed: 71 + i * 13, kind: 'civ', first: female ? 'Rosa' : 'Leon' }), { hairKind: female ? 'long' : 'short', tall: 1, ...clothes, prop: 'none' }), i * 4 + j)));
  return sheet()(all, { w: 1440, h: 2160, cols: 8, tiles: true, high: 2.16, aim: .92 });
}
