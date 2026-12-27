import { CARTELS, accountOf, contactOf, meetLot, type CartelId } from '../sim/cartel';
import { deliver, due } from '../sim/sparkle';
import { lotOf, lotPoint } from '../world/city';
import { placeY, planOf } from '../world/interior';
import type { Actor } from './actors';
import type { Play } from './features';
import type { Game } from './game';
import { settle, spotsIn } from './missions';

const live = new WeakMap<Game, { t: number; at: Map<CartelId, Actor> }>();
const of = (g: Game) => { let s = live.get(g); if (!s) live.set(g, (s = { t: 0, at: new Map() })); return s; };

/** Where a person is, if that is somewhere with a night crowd: a club, or a bar. Never the player's own place. */
export function venueOf(g: Game, a: Actor): { lot: number; building: number; kind: 'club' | 'bar'; crowd: number } | null {
  const r = g.roomAt(a.x, a.z, a.y); if (!r) return null;
  const club = r.kind === 'club', lot = r.lot >= 0 ? r.lot : r.building, b = g.sim.bizAt(lot);
  if (b?.faction === 0 || !(club || (r.kind === 'shop' && b && g.sim.kind(b) === 'bar'))) return null;
  const crowd = g.crowd.list.filter(o => o.mode !== 'down' && o.kind !== 'cop' && Math.abs(o.y - a.y) < 1.5 && Math.hypot(o.x - a.x, o.z - a.z) < 12).length;
  return { lot, building: r.building, kind: club ? 'club' : 'bar', crowd };
}

/** The cartel's contact waits in a hotel lobby, and a promoter's order can be left at the door of their place. */
export const sparklePlay: Play = {
  step(g, dt) {
    const s = of(g); if ((s.t -= dt) > 0) return; s.t = 0.5;
    for (const id of Object.keys(CARTELS) as CartelId[]) {
      if (!accountOf(g.sim, id).met) continue;
      const lot = meetLot(g.sim), l = g.city.lots[lot];
      if (!g.interiors.active.get(lot)?.floors.has(0)) { s.at.delete(id); continue; }
      const old = s.at.get(id); if (old && g.crowd.list.includes(old)) continue; if (old) continue; // hurt or run off: back next time the floor loads
      const level = planOf(g.city, lot).levels.find(k => k.n === 0)!, room = level.rooms.find(r => r.kind === 'lobby') ?? level.rooms[0], y = placeY(g.city, lot), p = contactOf(g.sim, id);
      const taken = g.crowd.list.filter(o => o.nest === `${lot}:0`), q = spotsIn(g, l, room, y, 1 + taken.length).find(q => taken.every(o => Math.hypot(o.x - q.x, o.z - q.z) > 0.7));
      if (q) { const o = lotPoint(l, 0); s.at.set(id, settle(g, p, lot, 0, -1, 'contact', q, y, Math.atan2(-(o.x - q.x), -(o.z - q.z)))); }
    }
  },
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
  home(g) { live.delete(g); },
};
