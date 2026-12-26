import type { Game } from '../game/game';
import { endingsOpen } from '../sim/endings';
import { ROUTES, planOf } from '../sim/leaving';
import { WAYS_OUT, windowOpen, type WayChoice, type WayOut } from '../sim/war';
import type { Screen } from './features';
import type { Row } from './panel';

/** A choice that warns is opened in place, and nothing happens before a second yes. */
const picking = new WeakMap<Game, string>();
function pick(g: Game, way: string, c: WayChoice): Row[] {
  const key = `${way} ${c.label}`;
  if (!c.warn || c.off || picking.get(g) !== key) return [{ label: c.label, note: c.note, off: c.off, run: () => { if (!c.warn) return c.take(g.sim); picking.set(g, key); } }];
  return [{ h: 'No going back', tone: 'bad' }, { p: c.warn },
    { label: `Yes: ${c.label}`, main: true, tone: 'bad', note: 'There is no undoing it', run: () => { picking.delete(g); const done = c.take(g.sim); if (done.ok) g.crowd.list = g.crowd.list.filter(q => q.person?.job !== 'gone'); return done; } },
    { label: 'Not yet', run: () => { picking.delete(g); } }];
}
/** Why a way out cannot be taken just now, if it cannot. */
export const wayShut = (g: Game, way: WayOut) => (g.wanted ? 'Not while the police are after you' : way.off?.(g.sim));
/** The ways out on the phone. Nothing shows until something has opened them. */
export function wayRows(g: Game, only?: string): Row[] {
  const { sim } = g; if (!endingsOpen(sim)) return [];
  return WAYS_OUT.filter(way => !only || way.label === only).flatMap((way): Row[] => {
    const off = wayShut(g, way);
    if (way.choices && !off) return [{ h: way.label, tone: 'goal' }, { p: way.note }, ...way.choices(sim).flatMap(c => pick(g, way.label, c))];
    return [{ label: way.label, note: off ?? way.note, off: !!off, run: () => way.take(sim) }];
  });
}
export const endingsScreen: Screen = {
  hud(g) { const x = planOf(g.sim); return x?.out && x.route ? [{ text: `Your way out: ${ROUTES[x.route].where}`, tone: 'goal' }] : []; },
  // After a war they are listed under it, on the Rivals page. Opened by anything else, they are here.
  page: { Empire: g => { const x = g.sim.state.x.endings; if (!endingsOpen(g.sim) || windowOpen(g.sim)) return []; return [{ h: 'Ways out', tone: 'goal' }, { p: x.open!.why }, ...wayRows(g)]; } },
};
