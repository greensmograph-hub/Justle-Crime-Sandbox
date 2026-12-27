import { ITEMS } from '../sim/data';
import { PICKS, buyPicks, picksOf, sellsPicks } from '../sim/picks';
import type { Game } from '../game/game';
import type { Person } from '../sim/sim';
import { money } from '../core/money';
import type { Screen } from './features';
import type { Row } from './panel';

function rows(g: Game, p: Person): Row[] {
  const { sim } = g; if (!sellsPicks(sim, p)) return [];
  const each = ITEMS.picks.price, buy = (n: number): Row => ({ icon: 'picks', label: n === 1 ? 'Buy a lock pick' : `Buy ${n} lock picks`, note: `${money(n * each)} · you have ${picksOf(sim)}`, off: sim.state.dirty < each, run: () => { const r = buyPicks(sim, p, n); if (r.ok) g.sfx('cash'); return r; } });
  return [{ h: 'Under the table', tone: 'bad' }, buy(1), buy(PICKS.bundle)];
}
/** Lock picks, offered by the few who sell them: see sim/picks.ts. */
export const picksScreen: Screen = { talk: (g, p) => rows(g, p), shop: (g, _b, p) => rows(g, p) };
