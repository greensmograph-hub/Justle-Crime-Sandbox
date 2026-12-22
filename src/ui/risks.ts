/** Power while you are carrying a machine around, so you know before you put it down. */
import { drawOf, powerCap, powerFree } from '../sim/power';
import type { Screen } from './features';

export const risksScreen: Screen = {
  hud(g) {
    const s = g.sim.state, k = s.hand?.furn, p = g.player; if (!k || !drawOf(k) || g.driving) return [];
    const r = g.roomAt(p.x, p.z, p.y); if (!r || g.sim.bizAt(r.lot)?.status !== 'owned') return [{ text: `Needs ${drawOf(k)} kW` }];
    return [{ text: `Needs ${drawOf(k)} kW · ${powerFree(g.sim, r.lot)} of ${powerCap(g.sim, r.lot)} free here`, tone: drawOf(k) > powerFree(g.sim, r.lot) ? 'bad' : 'cash' }];
  },
};
