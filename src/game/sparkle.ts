import { deliver, due } from '../sim/sparkle';
import { lotOf, lotPoint } from '../world/city';
import type { Actor } from './actors';
import type { Play } from './features';
import type { Game } from './game';

/** Where a person is, if that is somewhere with a night crowd: a club, or a bar. Never the player's own place. */
export function venueOf(g: Game, a: Actor): { lot: number; building: number; kind: 'club' | 'bar'; crowd: number } | null {
  const r = g.roomAt(a.x, a.z, a.y); if (!r) return null;
  const club = r.kind === 'club', lot = r.lot >= 0 ? r.lot : r.building, b = g.sim.bizAt(lot);
  if (b?.faction === 0 || !(club || (r.kind === 'shop' && b && g.sim.kind(b) === 'bar'))) return null;
  const crowd = g.crowd.list.filter(o => o.mode !== 'down' && o.kind !== 'cop' && Math.abs(o.y - a.y) < 1.5 && Math.hypot(o.x - a.x, o.z - a.z) < 12).length;
  return { lot, building: r.building, kind: club ? 'club' : 'bar', crowd };
}

/** A promoter's order can be left at the door of their place. */
export const sparklePlay: Play = {
  targets(g, near, out) {
    for (const key of Object.keys(g.sim.state.x.sparkle.residency)) {
      const lot = Number(key); if (!due(g.sim, lot)) continue;
      const q = lotPoint(g.city.lots[lotOf(lot)], 0); if (!near(q.x, q.z, 3)) continue;
      out.push({ x: q.x, y: 1.35, z: q.z, label: "Leave tonight's Sparkle at the door", act: () => { if (g.say(deliver(g.sim, lot, lotOf(lot)))) g.sfx('cash'); } });
    }
  },
  markers(g) {
    return Object.keys(g.sim.state.x.sparkle.residency).map(Number).filter(lot => due(g.sim, lot)).map(lot => { const q = lotPoint(g.city.lots[lotOf(lot)], 0); return { x: q.x, y: 2.2, z: q.z, kind: 'drop' as const }; });
  },
};
