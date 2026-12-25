import { pastBosses } from '../sim/endings';
import { money } from '../sim/sim';
import type { Screen } from './features';

/** Who the player is, once they have handed over. Nothing shows before that. */
export const handoverScreen: Screen = {
  page: {
    Empire: g => {
      const b = g.sim.state.x.handover.boss; if (!b) return [];
      return [{ h: 'Who runs it', tone: 'you', n: `${b.first} ${b.last}` }, { p: `You took over on day ${b.since}.` },
        ...pastBosses(g.sim).map(r => ({ mem: [r.title, `Day ${r.days}. ${r.places.length} places, ${r.corners} corners, ${money(r.money.made)} made by then`] as [string, string] }))];
    },
  },
};
