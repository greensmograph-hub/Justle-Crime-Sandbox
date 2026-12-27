/** Where a place's moonshine goes: how much of each run is bottled as fake top shelf, aged in oak or sold as it is. */
import { setSplit, shares, splitOf, splits, type Use } from '../sim/shine';
import type { Game } from '../game/game';
import type { Sim } from '../sim/sim';
import type { Screen } from './features';
import type { Panel, Row, View } from './panel';

/** Places of the player's where there is a choice to make: a still, and a table or an oak barrel to feed. */
export const splitPlaces = (sim: Sim) => sim.state.biz.filter(b => b.faction === 0 && splits(sim, b.lot) && sim.state.furn.some(f => f.lot === b.lot && (f.kind === 'bottler' || f.kind === 'oakbarrel')));
const words = (sim: Sim, lot: number) => { const q = shares(sim, lot); return `${100 - q.bottle - q.age}% plain · ${q.age}% aged · ${q.bottle}% bottled`; };

function card(g: Game, lot: number, back: () => void): View {
  const { sim } = g, q = splitOf(sim, lot), has = (k: 'bottler' | 'oakbarrel') => sim.state.furn.some(f => f.lot === lot && f.kind === k);
  const seg = (use: Use): Row => ({ seg: [0, 25, 50, 75, 100].map(n => ({ label: `${n}%`, on: q[use] === n, run: () => { setSplit(sim, lot, use, n); } })) });
  const rows: Row[] = [
    { p: words(sim, lot) },
    { h: 'Bottle as top shelf', tone: 'cash' }, ...(has('bottler') ? [seg('bottle')] : [{ p: 'No bottling table here.' }]),
    { h: 'Age in oak', tone: 'bank' }, ...(has('oakbarrel') ? [seg('age')] : [{ p: 'No oak barrel here.' }]),
    { tip: 'The rest stays on the racks to sell plain, to shops and on your corners. Operators only bottle and age what is set aside, and runners leave it for them. What you load by hand is up to you.' },
  ];
  return { title: 'Share out the run', sub: sim.lotName(lot), tone: 'cash', leave: { label: 'Back', run: back }, rows };
}
export function openSplit(g: Game, panel: Panel, lot: number) { const was = panel.view; panel.open(() => card(g, lot, () => { if (was) panel.open(was); })); }

export const shineScreen: Screen = {
  page: { Empire(g, panel) {
    const at = splitPlaces(g.sim); if (!at.length) return [];
    return [{ h: 'Moonshine', tone: 'cash' }, ...at.map(b => ({ label: `Share out the run at ${g.sim.lotName(b.lot)}`, note: words(g.sim, b.lot), run: () => openSplit(g, panel, b.lot) }))];
  } },
};
