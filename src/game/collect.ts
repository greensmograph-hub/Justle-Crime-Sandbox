import { dist2 } from '../core/rng';
import { ask, leanFor, payer } from '../sim/collect';
import type { Job, Result } from '../sim/sim';
import type { Actor } from './actors';
import type { Play } from './features';
import type { Game } from './game';
import { outside } from './rivals';

/** What people do about being asked for money, out in the world. The rules are in src/sim/collect.ts. */
export function demand(g: Game, j: Job, how: 'ask' | 'lean'): Result & { loud?: boolean } {
  const p = payer(g.sim, j), lot = j.target, r = (how === 'lean' ? leanFor : ask)(g.sim, j);
  if (r.what === 'pays') return { ok: true, text: r.text };
  if (r.what === 'stalls' || r.what === 'refuses') return { ok: false, text: r.text };
  g.hooks.toast(r.text, 'bad');
  const them: Actor | undefined = g.crowd.list.find(a => !!p && a.person?.id === p.id && a.mode !== 'down');
  if (r.what === 'fights' && them) {
    // They keep it up for a while, then think better of it.
    them.mode = 'fight'; them.temper = 15; them.windup = 0; them.hold = 0.6;
  } else if (r.what === 'police') g.setWanted(Math.max(g.wanted, 1));
  else if (r.what === 'gang' && r.gang && r.step) {
    for (const side of [-0.7, 0.7]) { const a = outside(g, lot, side, r.gang, 'collect'); a.arms = 'bat'; if (r.step === 'violent') { a.wronged = true; a.mode = 'fight'; } }
  }
  return { ok: false, text: r.text, loud: true };
}
export const collectPlay: Play = {
  step(g) {
    if (g.crowd.list.some(a => a.kept === 'collect')) g.crowd.list = g.crowd.list.filter(a => a.kept !== 'collect' || a.mode === 'down' || dist2(a.x, a.z, g.player.x, g.player.z) < 60 ** 2);
  },
};
