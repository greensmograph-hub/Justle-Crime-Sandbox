import { CARTELS, accountOf, contactOf, meetLot, type CartelId } from '../sim/cartel';
import { lotPoint } from '../world/city';
import { placeY, planOf } from '../world/interior';
import type { Actor } from './actors';
import type { Play } from './features';
import type { Game } from './game';
import { settle, spotsIn } from './missions';

const live = new WeakMap<Game, { t: number; at: Map<CartelId, Actor> }>();
const of = (g: Game) => { let s = live.get(g); if (!s) live.set(g, (s = { t: 0, at: new Map() })); return s; };

/** A cartel's contact waits where they do business: a hotel lobby, or the floor of a garage. */
export const cartelPlay: Play = {
  step(g, dt) {
    const s = of(g); if ((s.t -= dt) > 0) return; s.t = 0.5;
    for (const id of Object.keys(CARTELS) as CartelId[]) {
      if (!accountOf(g.sim, id).met) continue;
      const lot = meetLot(g.sim, id), l = g.city.lots[lot];
      if (!g.interiors.active.get(lot)?.floors.has(0)) { s.at.delete(id); continue; }
      if (s.at.has(id)) continue; // hurt or run off: back next time the floor loads
      const level = planOf(g.city, lot).levels.find(k => k.n === 0)!, room = level.rooms.find(r => r.kind === 'lobby' || r.kind === 'shop') ?? level.rooms[0], y = placeY(g.city, lot), p = contactOf(g.sim, id);
      const taken = g.crowd.list.filter(o => o.nest === `${lot}:0`), q = spotsIn(g, l, room, y, 1 + taken.length).find(q => taken.every(o => Math.hypot(o.x - q.x, o.z - q.z) > 0.7));
      if (q) { const o = lotPoint(l, 0); s.at.set(id, settle(g, p, lot, 0, -1, 'contact', q, y, Math.atan2(-(o.x - q.x), -(o.z - q.z)))); }
    }
  },
  home(g) { live.delete(g); },
};
