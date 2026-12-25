import { pastBosses } from '../sim/endings';
import { money } from '../sim/sim';
import type { Screen } from './features';

const count = (n: number, what: string) => `${n} ${what}${n === 1 ? '' : 's'}`;
/** Who the player is, once they have handed over. Nothing shows before that. */
export const handoverScreen: Screen = {
  page: {
    Empire: g => {
      const b = g.sim.state.x.handover.boss; if (!b) return [];
      return [{ h: 'Who runs it', tone: 'you', n: `${b.first} ${b.last}` }, { p: `You took over on day ${b.since}.` },
        ...pastBosses(g.sim).map(r => ({ p: `${r.title} on day ${r.days}, with ${count(r.places.length, 'place')}, ${count(r.corners, 'corner')} and ${money(r.money.made)} made.` }))];
    },
  },
};
