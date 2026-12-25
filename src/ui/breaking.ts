import { callingIn } from '../game/breaking';
import type { Screen } from './features';

/** While somebody is on the phone about the damage, how long there is left. */
export const breakingScreen: Screen = {
  hud: g => { const t = callingIn(g); if (t === null) return []; const s = Math.ceil(t); return [{ text: `Police being called  0:${String(s).padStart(2, '0')}`, tone: 'bad' }]; },
};
