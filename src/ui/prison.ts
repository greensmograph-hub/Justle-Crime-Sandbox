import type { Game } from '../game/game';
import { charges, keeperNote, keeperOf, pickKeeper, sentence, span } from '../sim/prison';
import { stageOf } from '../sim/feds';
import { standIns } from '../sim/standin';
import { windowOpen } from '../sim/war';
import type { Screen } from './features';
import type { Row } from './panel';

/** What the player sees of federal prison. The rules are in src/sim/prison.ts. */
const mattered = (g: Game) => stageOf(g.sim) >= 3 || windowOpen(g.sim);

/** On the Feds page once a warrant is near: what an arrest would cost, and who looks after things. */
export function timeRows(g: Game): Row[] {
  const { sim } = g, served = sim.state.x.prison.served, past: Row[] = served ? [{ p: `You have done ${span(served)} inside.` }] : [];
  if (!mattered(g)) return past;
  const years = sentence(sim), keeper = keeperOf(sim);
  const rows: Row[] = [{ h: 'If they take you', tone: 'bad', n: years ? `${span(years)}` : 'No prison' },
    { p: years ? `${charges(sim).map(c => c.label).join(', ')}. The years pass, the court takes part of your bank and the town moves on without you.` : 'Nothing on you is heavy enough for prison. An arrest costs you a day and part of your bank.' }];
  if (years) {
    if (!keeper) rows.push({ p: 'Nobody on your crew could look after things. Expect to lose a lot.' });
    else rows.push(...standIns(sim).slice(0, 4).map(({ p }) => ({ label: `${sim.name(p)} looks after things`, note: keeperNote(sim, p), on: keeper === p, run: () => pickKeeper(sim, p) })));
  }
  return [...rows, ...past];
}

export const prisonScreen: Screen = {
  hud: g => (mattered(g) && g.sim.state.x.feds.indicted && sentence(g.sim) ? [{ text: `An arrest now means ${span(sentence(g.sim))} in prison`, tone: 'bad' }] : []),
};
