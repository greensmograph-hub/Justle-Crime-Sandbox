import { askAbout, floorOfClub, kindName, knownSpots, spotName, spotPoint } from '../sim/nightlife';
import type { Screen } from './features';
import type { Row } from './panel';

const where = (n: number) => (n < 0 ? 'in the basement' : n ? `floor ${n + 1}` : 'at street level');
/** Asking people where to go, and the list of clubs on the phone's Map page. */
export const nightlifeScreen: Screen = {
  talk: (g, p, a) => [{ label: 'Know a good place to go out?', off: g.sim.state.x.nightlife.asked[p.id] === g.sim.state.day, run: () => askAbout(g.sim, p, a.x, a.z) }],
  page: {
    Map(g) {
      const { sim } = g, list = knownSpots(sim), rows: Row[] = [{ h: 'Places to go out', tone: 'you', n: list.length }];
      if (!list.length) return [...rows, { p: 'None yet. Ask people, read the flyers, or listen for music at night.' }];
      for (const l of list) rows.push({ label: spotName(sim, l), note: `${kindName(l)}, ${where(floorOfClub(sim, l))}`, run: () => { g.waypoint = { ...spotPoint(sim, l.id), label: spotName(sim, l) }; return 'Marked on your map.'; } });
      return rows;
    },
  },
};
