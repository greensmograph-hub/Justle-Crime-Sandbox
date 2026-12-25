/**
 * The rogue agent in the War For The City story: while the war is on, Kroll drinks outside a bar with two friends, where the
 * player can put them down. The story is in src/sim/plots/growHouse.ts.
 */
import { dist2 } from '../core/rng';
import { AGENT, krollDown } from '../sim/plots/growHouse';
import { warNow } from '../sim/war';
import { lotPoint } from '../world/city';
import type { Play } from './features';
import type { Game } from './game';
import { outside } from './rivals';

const NEAR = 45, FAR = 62, SIGHT = 12, KEY = 'kroll', FRIENDS = 'krollside';
const spot = (g: Game) => { const a = g.sim.state.x.scenario.agent; return a && !a.down && warNow(g.sim) ? a : null; };
export function krollOut(g: Game) {
  const a = spot(g), there = g.crowd.list.filter(q => q.kept === KEY || q.kept === FRIENDS), q = a && lotPoint(g.city.lots[a.lot], 0), d = q ? Math.hypot(q.x - g.player.x, q.z - g.player.z) : Infinity;
  if (a && there.some(m => m.kept === KEY && m.mode === 'down')) { krollDown(g.sim); return; }
  if (!a || d > FAR) { g.crowd.list = g.crowd.list.filter(m => (m.kept !== KEY && m.kept !== FRIENDS) || m.mode === 'down'); return; }
  if (!there.length && d < NEAR) {
    for (const [i, side] of [-4.2, -5.6, -7].entries()) { const m = outside(g, a.lot, side, 0, i ? FRIENDS : KEY, 2 + (i % 2)); m.arms = 'pistol'; m.title = i ? 'a friend of Kroll' : AGENT.name; if (!i) m.hp = 130; }
    return;
  }
  // They know why somebody would come this close.
  for (const m of there) if (m.mode === 'stand' && Math.abs(m.y - g.player.y) < 1.5 && dist2(m.x, m.z, g.player.x, g.player.z) < SIGHT ** 2 && g.weapon && !g.sheltered()) m.mode = 'fight';
}
const thinking = new WeakMap<Game, number>();
export const krollPlay: Play = {
  step(g, dt) { const t = (thinking.get(g) ?? 0) - dt; if (t > 0) { thinking.set(g, t); return; } thinking.set(g, 0.5); krollOut(g); },
  markers(g) { const a = spot(g); if (!a) return []; const q = lotPoint(g.city.lots[a.lot], -2); return [{ x: q.x, y: 2.4, z: q.z, kind: 'mark' }]; },
};
