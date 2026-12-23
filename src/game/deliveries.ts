import { canDeliver, deliver, goodsText, owedTo } from '../sim/barter';
import { GANGS } from '../sim/data';
import { low } from '../sim/rivals';
import { lotOf, lotPoint } from '../world/city';
import type { Play } from './features';

/** Goods promised at a sit-down are handed in at the gang's shop door, see src/sim/barter.ts. A crate in the hands counts. */
export const deliveriesPlay: Play = {
  markers: g => GANGS.flatMap(gang => { const d = owedTo(g.sim, gang); if (!d) return []; const q = lotPoint(g.city.lots[lotOf(d.lot)], -1.3); return [{ x: q.x, y: 2.2, z: q.z, kind: 'drop' as const }]; }),
  targets(g, near, out) {
    for (const gang of GANGS) {
      const d = owedTo(g.sim, gang); if (!d || !canDeliver(g.sim, gang)) continue;
      const q = lotPoint(g.city.lots[lotOf(d.lot)], -1.3); if (!near(q.x, q.z, 2.6) || g.player.y > 1.5) continue;
      out.push({ x: q.x, y: 1.1, z: q.z, reach: 2.6, label: `Hand ${low(g.sim, gang)} their ${goodsText(d.goods)}`, act: () => { const r = deliver(g.sim, gang); g.say(r); if (r.ok) g.sfx('latch'); } });
    }
  },
};
