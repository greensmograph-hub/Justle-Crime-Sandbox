import { dist2 } from '../core/rng';
import { ask, leanFor, payer } from '../sim/collect';
import { lotOf, lotPoint } from '../world/city';
import type { Job, Result } from '../sim/sim';
import type { Actor } from './actors';
import { say } from './chatter';
import type { Play } from './features';
import type { Game } from './game';
import { outside } from './rivals';

/** What people do about being asked for money, out in the world. The rules are in src/sim/collect.ts. */
export function demand(g: Game, j: Job, how: 'ask' | 'lean'): Result & { loud?: boolean } {
  const p = payer(g.sim, j), r = (how === 'lean' ? leanFor : ask)(g.sim, j);
  if (r.what === 'pays') return { ok: true, text: r.text };
  if (r.what === 'stalls' || r.what === 'refuses') return { ok: false, text: r.text };
  g.hooks.toast(r.text, 'bad');
  const them: Actor | undefined = g.crowd.list.find(a => !!p && a.person?.id === p.id && a.mode !== 'down');
  if (r.what === 'fights' && them) {
    // They keep it up for a while, then think better of it.
    them.mode = 'fight'; them.temper = 15; them.windup = 0; them.hold = 0.6;
  } else if (r.what === 'police') g.setWanted(Math.max(g.wanted, 1));
  return { ok: false, text: r.text, loud: true };
}
/** A gang that wants money sends one of theirs to the door. Done asking, it sends two, and one has a bat. */
function arrive(g: Game) {
  const x = g.sim.state.x.poach, d = x.door; if (!d) return; delete x.door;
  const at = lotPoint(g.city.lots[lotOf(d.lot)], 0); if (dist2(at.x, at.z, g.player.x, g.player.z) > 30 ** 2) return;
  const violent = d.step === 'violent';
  (violent ? [-0.7, 0.7] : [0]).forEach((side, i) => {
    const a = outside(g, d.lot, side, d.gang, 'collect'); a.yaw = Math.atan2(a.x - g.player.x, a.z - g.player.z); if (violent) { if (!i) a.arms = 'bat'; a.wronged = true; a.mode = 'fight'; }
    if (!i) say(g, a, violent ? 'Wrong corner!' : 'You owe us for that.', 'alarm');
  });
}
export const collectPlay: Play = {
  step(g) {
    arrive(g);
    if (g.crowd.list.some(a => a.kept === 'collect')) g.crowd.list = g.crowd.list.filter(a => a.kept !== 'collect' || a.mode === 'down' || dist2(a.x, a.z, g.player.x, g.player.z) < 60 ** 2);
  },
};
