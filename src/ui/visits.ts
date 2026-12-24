import { askIn, visitAt } from '../game/visits';
import type { Screen } from './features';

/** The talk at somebody's door. */
export const visitsScreen: Screen = {
  talk(g, p, a) {
    const v = visitAt(g); if (!v || v.actor !== a || v.invited) return [];
    return [{ label: 'Can I come in?', note: 'Asked in, you can be there without breaking in', run: () => askIn(g, p) }];
  },
};
