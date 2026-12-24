import { keeperOf } from '../sim/wholesale';
import { lotOf } from '../world/city';
import { mainRoom, placeLevel, placeY } from '../world/interior';
import type { Play } from './features';
import { settle, spotsIn } from './missions';

const thought = new WeakMap<object, number>();
/** Whoever runs a wholesaler is in it, whenever that floor is there. */
export const wholesalePlay: Play = {
  step(g, dt) {
    const t = (thought.get(g) ?? 0) - dt; if (t > 0) { thought.set(g, t); return; } thought.set(g, 0.5);
    g.sim.state.x.wholesale.rooms.forEach((place, i) => {
      const lot = lotOf(place), n = place < 0 ? 0 : placeLevel(g.city, place); if (place < 0 || !g.interiors.active.get(lot)?.floors.has(n)) return;
      const p = keeperOf(g.sim, i), a = g.crowd.list.find(o => o.person === p); if (a && (a.place === place || a.mode === 'down' || a.mode === 'flee')) return;
      const y = placeY(g.city, place), taken = g.crowd.list.filter(o => o.place === place);
      const q = spotsIn(g, g.city.lots[lot], mainRoom(g.city, place), y, 1 + taken.length).find(q => taken.every(o => Math.hypot(o.x - q.x, o.z - q.z) > 0.7));
      if (q) settle(g, p, lot, n, place, 'wholesaler', q, y, Math.atan2(q.x - g.player.x, q.z - g.player.z));
    });
  },
};
