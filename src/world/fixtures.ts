import { PASSAGE, WALL, lotFrame, shopDepth, type Lot } from './city';
import type { Rect } from './interior';

/** Floor taken up by the fixtures that are always drawn in a shop, in the lot's u and v. The player's furniture can't go there. */
export function shopBlocked(l: Lot): Rect[] {
  const a = PASSAGE, b = lotFrame(l).w - WALL, D = shopDepth(l);
  switch (l.biz) {
    case 'bar': case 'diner': return [{ u0: a + 1.5, u1: b, v0: D - 3.3, v1: D - 2.9 }];
    case 'laundry': return [{ u0: a, u1: a + 0.8, v0: 0.8, v1: D - 2.1 }];
    case 'corner': case 'garden': case 'video': case 'phones': return [{ u0: b - 0.7, u1: b, v0: 0.8, v1: D - 3.2 }];
    default: return [];
  }
}
