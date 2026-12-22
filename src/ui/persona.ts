import { QUIRKS, seenOf } from '../sim/persona';
import type { Screen } from './features';

/** What the player has noticed about somebody. */
export const personaScreen: Screen = {
  about(g, p) {
    const seen = seenOf(g.sim, p);
    return [{ h: 'What they are like', tone: 'you' }, ...seen.map(q => ({ p: `${QUIRKS[q].label}: ${(p.crew ? QUIRKS[q].crew : QUIRKS[q].note).toLowerCase()}.` })), ...(seen.length < 2 ? [{ p: seen.length ? 'There is more to them. Talk again another day.' : 'You can\'t read them yet. Stop and talk.' }] : [])];
  },
};
