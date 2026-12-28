/** Scores on foot: watching a place from the street, taking the money from its back room, and the phone ringing when a crew is out. */
import { lotFrame, lotPoint } from '../world/city';
import { doorOf } from '../sim/missions';
import { openAt } from '../sim/burglary';
import { meetRoom } from '../sim/sitdown';
import { ready, reveal, takeScore, guarded, type Score } from '../sim/scores';
import type { Play } from './features';
import type { Game } from './game';

/** Seconds of looking that tell the player what they want to know, and how close they need to be. */
const LOOK = { seconds: 8, near: 22 };
const looked = new WeakMap<Game, Record<number, number>>();
/** Where the money sits. */
export function scoreSpot(g: Game, q: Score) {
  if (q.x !== undefined) return { x: q.x, z: q.z! };
  const r = meetRoom(g.sim, q.lot)!, [x, z] = lotFrame(g.city.lots[q.lot]).at((r.u0 + r.u1) / 2, (r.v0 + r.v1) / 2);
  return { x, z };
}
function take(g: Game, q: Score) {
  const minded = guarded(g.sim, q) && q.kind !== 'takings', b = g.sim.bizAt(q.lot)!, seen = q.kind === 'takings' && openAt(g.sim.kind(b), g.sim.state.hour) && !g.sim.isClosed(b), r = takeScore(g.sim, q); if (!g.say(r)) return;
  g.sfx(q.kind === 'spoil' ? 'drop' : 'cash'); g.commit(6);
  // In opening hours somebody behind the counter calls it in.
  if (seen) g.setWanted(Math.max(g.wanted, 1));
  if (minded) { const p = g.player, a = g.crowd.make('goon', p.x + Math.sin(p.yaw) * 2, p.z + Math.cos(p.yaw) * 2, null, q.lot); a.y = p.y; a.mode = 'fight'; a.arms = 'pistol'; if (q.gang) a.gang = q.gang; a.hold = 1.4; g.hooks.toast('One of theirs saw you', 'bad'); }
  g.hooks.save();
}
export const scoresPlay: Play = {
  step(g, dt) {
    const x = g.sim.state.x.scores, p = g.player;
    for (const q of x.list) {
      if (q.watched) continue; const at = q.x === undefined ? lotPoint(g.city.lots[q.lot], 1.6) : { x: q.x, z: q.z! }; if (Math.hypot(at.x - p.x, at.z - p.z) > LOOK.near) continue;
      const all = looked.get(g) ?? {}; looked.set(g, all); if ((all[q.id] = (all[q.id] ?? 0) + dt) >= LOOK.seconds) reveal(g.sim, q);
    }
    const r = x.runs.find(o => o.stage === 'call' && !o.rung);
    if (r && !g.mini && !g.fallen && !g.driving && g.hooks.call) { r.rung = true; g.sfx('tick'); g.hooks.call(r.score.id); }
  },
  targets(g, near, out) {
    const p = g.player, here = g.roomAt(p.x, p.z, p.y)?.building;
    for (const q of g.sim.state.x.scores.list) {
      if (!ready(g.sim, q) || (q.x === undefined && q.lot !== here)) continue; const s = scoreSpot(g, q);
      if (near(s.x, s.z, 2.4)) out.push({ x: s.x, y: p.y + 1.1, z: s.z, label: q.kind === 'spoil' ? 'Cut their product' : q.kind === 'truck' ? 'Take a crate' : 'Take the money', act: () => take(g, q) });
    }
  },
  markers(g) {
    return g.sim.state.x.scores.list.filter(q => q.mine).map(q => { const here = q.x !== undefined || g.roomAt(g.player.x, g.player.z, g.player.y)?.building === q.lot; return here ? { ...scoreSpot(g, q), y: g.player.y + 1.8, kind: 'pickup' as const } : { ...doorOf(g.sim, q.lot), y: 2.2, kind: 'mark' as const }; });
  },
};
