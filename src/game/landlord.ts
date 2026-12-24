import type { Play } from './features';
import type { Game } from './game';

/** The till rings when rent comes in. The rules are in src/sim/landlord.ts. */
const heard = new WeakMap<Game, number>();
export const landlordPlay: Play = {
  step(g) {
    const n = g.sim.state.stats.rentIn ?? 0, was = heard.get(g);
    if (n === was) return;
    heard.set(g, n); if (was !== undefined && n > was) g.sfx('cash', 0.6);
  },
};
