import { shopCentre, shopDepth, shopFrom, shopLevel, shopSpan, type Lot } from './city';
import type { Rect } from './interior';

/** The front machines in a laundromat, one every 0.9 m. */
export const washers = (l: Lot) => Math.max(1, Math.floor((shopDepth(l) - 4.05) / 0.9));
/**
 * Floor taken up by the fixtures that are always drawn in front of a shop's counter, in the lot's u and v. The player's
 * furniture can't go there. The fixtures themselves are in src/interiors/rooms/shopfront.ts, and a test keeps the two in step.
 */
export function shopBlocked(l: Lot): Rect[] {
  const [a, b] = shopSpan(l), z = shopFrom(l), D = z + shopDepth(l), right = (d: number, v1 = D - 3.25): Rect[] => [{ u0: b - d, u1: b, v0: z + 0.8, v1 }];
  switch (l.biz) {
    case 'bar': case 'diner': return [{ u0: a + 1.5, u1: b, v0: D - 3, v1: D - 2.6 }];
    case 'laundry': return [{ u0: a, u1: a + 0.8, v0: 0.8, v1: 0.8 + washers(l) * 0.9 }];
    case 'corner': case 'garden': case 'phones': return right(0.7);
    case 'video': return right(0.4);
    case 'barber': return right(0.35);
    case 'print': return right(0.8);
    case 'garage': return right(0.75, Math.min(D - 3.25, 3.15));
    default: return [];
  }
}

/** How a business meets the street: plate glass, a dark pub front, a roller door, dressed stone, a wall with slit windows, or a house front. */
export type FrontKind = 'glass' | 'pub' | 'roller' | 'stone' | 'blank' | 'house';
export const frontKind = (l: Lot): FrontKind => {
  switch (l.biz) { case 'bar': return 'pub'; case 'garage': case 'chop': return 'roller'; case 'bank': return 'stone'; case 'miner': case 'clicks': case 'render': return 'blank'; case 'home': return 'house'; default: return 'glass'; }
};
/** The way in from the pavement, in the middle of the shop. Wide shops have a pair of doors. */
export function shopDoor(l: Lot) {
  const kind = frontKind(l), glazed = (kind === 'glass' || kind === 'stone') && !shopLevel(l), [a, b] = shopSpan(l), wide = b - a > 8 && glazed;
  return { u: shopCentre(l), w: wide ? 1.9 : 1.15, pair: wide, glazed };
}
