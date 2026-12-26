import type { Play } from './features';

/** After a sentence the player is let out at the police station and told what became of everything. The rules are in src/sim/prison.ts. */
export const prisonPlay: Play = {
  step(g) {
    const x = g.sim.state.x.prison; if (!x.unread) return; x.unread = false;
    // An arrest has put them at the station already. A plea is made on the phone, from wherever they are.
    if (x.last?.plea) g.turnedIn(`${x.last.years} ${x.last.years === 1 ? 'year' : 'years'} in federal prison.`);
    g.hooks.released();
  },
};
