import type { Shape } from '../render/shape';
import type { Lot } from '../world/city';

/** Bicycles standing in a shop for sale. A room's mesh only has the racks; src/render/bicycles.ts draws what is on them. */
export interface Shown { x: number; y: number; z: number; yaw: number; grade: 0 | 1 | 2; /** What it looks like, as a number for `plainFit`. */ seed: number }
const rooms = new WeakMap<Lot, Shown[]>();
export const show = (l: Lot, list: Shown[]) => { rooms.set(l, list); };
export const shownIn = (l: Lot): readonly Shown[] => rooms.get(l) ?? [];

/** The height each tier's wheels stand at. */
export const TIERS = [0.06, 1.06];
/** A steel rack one bicycle long, with a second tier over the first if `two`. */
export function RACK(a: Shape, w: number, d: number, two: boolean) {
  const steel = a.tex('steel', 0x5a6068, 1), dark = a.flat(0x2a2c30), z = d / 2;
  for (const y of two ? TIERS : [TIERS[0]]) { for (const s of [-0.07, 0.04]) a.block(0.02, y - 0.05, z + s, w - 0.02, y + 0.015, z + s + 0.03, steel, undefined, 0.006); }
  for (const x of [0.03, w - 0.07]) { a.block(x, 0, 0.02, x + 0.04, 0.05, d - 0.02, dark, undefined, 0.006); if (two) { a.block(x, 0, 0.02, x + 0.04, TIERS[1], 0.06, steel, undefined, 0.006); a.block(x, TIERS[1] - 0.06, 0.02, x + 0.04, TIERS[1] - 0.01, z + 0.1, steel, undefined, 0.006); } }
}
