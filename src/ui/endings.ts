import type { Game } from '../game/game';
import { endingsOpen } from '../sim/endings';
import { ROUTES, planOf } from '../sim/leaving';
import { WAYS_OUT, windowOpen } from '../sim/war';
import type { Screen } from './features';
import type { Row } from './panel';

/** The ways out on the phone. Nothing shows until something has opened them. */
export function wayRows(g: Game): Row[] {
  const { sim } = g; if (!endingsOpen(sim)) return [];
  return WAYS_OUT.flatMap((way): Row[] => {
    const off = way.off?.(sim);
    if (way.choices && !off) return [{ h: way.label, tone: 'goal' }, { p: way.note }, ...way.choices(sim).map(c => ({ label: c.label, note: c.note, off: c.off, run: () => c.take(sim) }))];
    return [{ label: way.label, note: off ?? way.note, off: !!off, run: () => way.take(sim) }];
  });
}
export const endingsScreen: Screen = {
  hud(g) { const x = planOf(g.sim); return x?.out && x.route ? [{ text: `Your way out: ${ROUTES[x.route].where}`, tone: 'goal' }] : []; },
  // After a war they are listed under it, on the Rivals page. Opened by anything else, they are here.
  page: { Empire: g => { const x = g.sim.state.x.endings; if (!endingsOpen(g.sim) || windowOpen(g.sim)) return []; return [{ h: 'Ways out', tone: 'goal' }, { p: x.open!.why }, ...wayRows(g)]; } },
};
