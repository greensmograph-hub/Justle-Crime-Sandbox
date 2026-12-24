import { DOLLY, buyDolly, dolliesOwned, filled, loadOf, pushed, whereabouts } from '../sim/dolly';
import type { Game } from '../game/game';
import { money } from '../sim/sim';
import type { BizKind } from '../world/city';
import type { Screen } from './features';
import type { Row } from './panel';

/** On sale among the tools of the shops that have them. */
export function dollyRows(g: Game, kind: BizKind): Row[] {
  const { sim } = g, own = dolliesOwned(sim); if (!DOLLY.at.includes(kind)) return [];
  return [{ icon: 'handtruck', label: own ? `Hand truck: ${own} owned` : 'Hand truck', note: `${money(DOLLY.price)} · Moves ${DOLLY.holds} crates at once, on foot`, off: own >= DOLLY.most, run: () => buyDolly(sim, g.ahead(0.7), g.player.yaw) }];
}
export const dollyScreen: Screen = {
  page: {
    Bag: g => {
      const { sim } = g, list = sim.state.x.dolly.list; if (!list.length) return [];
      return [{ h: 'Hand trucks', tone: 'plain' }, ...list.map((t): Row => {
        const load = loadOf(sim, t), at = whereabouts(sim, t), mine = t === pushed(sim);
        return { icon: 'handtruck', label: mine ? 'The one you are pushing' : `Parked at ${at.text}. Mark it on the map`, note: load.length ? load.map(c => sim.heldName(c).toLowerCase()).join(', ') : 'Empty', off: mine, run: () => { g.waypoint = { x: t.x, z: t.z, label: 'Your hand truck' }; return 'Marked on your map.'; } };
      })];
    },
  },
  hud: g => { const t = pushed(g.sim); return t ? [{ text: `Hand truck ${filled(g.sim, t)} / ${DOLLY.holds} · Click or G to let go` }] : []; },
};
