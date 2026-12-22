import { dist2 } from '../core/rng';
import { captainOf, runOf, waitsAt } from '../sim/schemes';
import { lotPoint, outwardYaw } from '../world/city';
import type { Actor } from './actors';
import type { Play } from './features';
import type { Game } from './game';

const KEY = 'scheme', NEAR = 48, FAR = 62;
const next = new WeakMap<Game, number>();
/** Where a captain who needs an answer waits: on the pavement, beside a shop's window. */
export function meetingPoint(g: Game) {
  const r = runOf(g.sim); if (!r?.asks) return null; const l = g.city.lots[waitsAt(g.sim, r)], o = lotPoint(l, -1.2), yaw = outwardYaw(l), w = Math.min(l.x1 - l.x0, l.z1 - l.z0), side = Math.min(3, Math.max(1.6, w / 2 - 0.6));
  return { x: o.x - Math.cos(yaw) * side, z: o.z + Math.sin(yaw) * side, yaw, lot: l.id };
}
export const isWaiting = (g: Game, a: Actor) => a.kept === KEY && a.person?.id === runOf(g.sim)?.who;

/** The captain who runs a scheme stands near what it is about while they wait for an answer. */
export const schemesPlay: Play = {
  step(g, dt) {
    const t = (next.get(g) ?? 0) - dt; next.set(g, t > 0 ? t : 0.6); if (t > 0) return;
    const q = meetingPoint(g), r = runOf(g.sim), p = g.player, there = g.crowd.list.find(a => a.kept === KEY), d2 = q ? dist2(q.x, q.z, p.x, p.z) : Infinity;
    // Once they have their answer they leave as soon as the player steps away.
    if (there) { if (there.mode === 'down' || (q && there.person?.id === r!.who && d2 < FAR * FAR && dist2(there.x, there.z, q.x, q.z) < 9)) return; if (q ? d2 > 81 || there.person?.id !== r!.who : dist2(there.x, there.z, p.x, p.z) > 64) g.crowd.list = g.crowd.list.filter(a => a !== there); return; }
    if (!q || d2 > NEAR * NEAR) return;
    const who = captainOf(g.sim, r!), at = { x: q.x, z: q.z }; g.crowd.list = g.crowd.list.filter(a => a.person !== who); g.walls.resolve(at, 0.35, 0.15);
    const a = g.crowd.make('civ', at.x, at.z, who); a.kept = KEY; a.yaw = a.rest = q.yaw; a.hp = 90;
  },
};
