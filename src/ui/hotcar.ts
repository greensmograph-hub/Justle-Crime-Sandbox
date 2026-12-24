/** How hot a stolen car is, above the health bar, and new plates for it at a shop that asks no questions. */
import { HOTCAR, sprayHot } from '../sim/hotcar';
import { ROUTES } from '../sim/routes';
import { isStraight } from '../sim/straight';
import { money } from '../core/money';
import { lotOf, lotPoint } from '../world/city';
import { stageOfCar, recordOf, yardOf } from '../game/hotcar';
import { SPECS } from '../game/carPhysics';
import type { Screen } from './features';

const SAYS = ['not reported yet', 'reported stolen', 'police are looking for it', 'every patrol wants it'];
export const hotcarScreen: Screen = {
  shop: (g, b) => {
    const { sim } = g; if (!['chop', 'garage'].includes(sim.kind(b)) || (b.faction !== 0 && (isStraight(sim, b) || !sim.canDeal(b)))) return [];
    const c = g.lastCar, q = lotPoint(g.city.lots[lotOf(b.lot)], 0); if (!c?.hot || c.bought || g.driving || Math.hypot(c.x - q.x, c.z - q.z) >= 18) return [];
    return [{ icon: 'car', label: 'Respray it and change the plates', note: c.hot.sprayed ? 'It has had new plates once already' : `${money(ROUTES.respray)} · Takes ${HOTCAR.respray} hours off its heat, once`, off: !!c.hot.sprayed || !!g.wanted || sim.state.dirty < ROUTES.respray, run: () => { const r = sprayHot(sim, c.hot!); if (r.ok) { c.seen = false; c.color += 1; g.traffic.look(c, c.harm); } return r; } }];
  },
  hud: g => {
    const c = g.driving ?? g.lastCar; if (!c || !recordOf(g, c)) return [];
    const stage = stageOfCar(g, c)!, yard = yardOf(g, c);
    return [{ text: `Stolen ${SPECS[c.kind].name}: ${yard ? `out of sight at ${g.sim.lotName(yard.lot)}` : SAYS[stage]}`, tone: stage >= 2 ? 'bad' : 'goal' }];
  },
};
