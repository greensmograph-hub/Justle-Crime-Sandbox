import { buyerOf, dryBuyer } from '../sim/drybuyer';
import { lotPoint } from '../world/city';
import type { Actor } from './actors';
import type { Play } from './features';
import type { Game } from './game';

const NEAR = 60;
/** Who has been put out, and for which visit, so that one who is chased off does not pop straight back. */
const live = new WeakMap<Game, { a: Actor; visit: string; lot: number }>();

/** The pillow stuffer waits on the pavement while they have an offer out. */
export const dryBuyerPlay: Play = {
  step(g) {
    const q = dryBuyer(g.sim).offer, s = live.get(g), visit = q ? `${q.lot}:${q.until}` : '';
    if (s && s.visit !== visit) {
      // Done for now: they stroll off among everybody else.
      if (s.a.kept === 'drybuyer') { s.a.kept = undefined; s.a.title = undefined; s.a.pose = undefined; if (g.crowd.list.includes(s.a) && s.a.mode === 'stand') g.crowd.walkOff(s.a, s.lot); }
      live.delete(g);
    }
    if (!q) return;
    const at = lotPoint(g.city.lots[q.lot], -1.2), far = Math.hypot(at.x - g.player.x, at.z - g.player.z) > NEAR, p = buyerOf(g.sim)!;
    if (s && s.visit === visit) { if (far && !g.crowd.list.includes(s.a)) live.delete(g); return; }
    if (far || g.crowd.list.some(a => a.person === p)) return;
    const a = g.crowd.make('civ', at.x, at.z, p, q.lot), o = lotPoint(g.city.lots[q.lot], 0), yaw = Math.atan2(-(at.x - o.x), -(at.z - o.z));
    Object.assign(a, { kept: 'drybuyer', title: `${p.first}, the pillow stuffer`, yaw, rest: yaw, pose: { clip: 'wait' } });
    live.set(g, { a, visit, lot: q.lot });
  },
  markers(g) {
    const q = dryBuyer(g.sim).offer; if (!q) return [];
    const at = lotPoint(g.city.lots[q.lot], -1.2); return [{ x: at.x, y: 2.2, z: at.z, kind: 'meet' as const }];
  },
  home(g) { live.delete(g); },
};
