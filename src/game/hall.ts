import { buyer, roomFor } from '../sim/hall';
import type { Person } from '../sim/sim';
import { contact, runs } from '../sim/smuggling';
import { lotOf } from '../world/city';
import { mainRoom, placeLevel, placeY, roomsOf } from '../world/interior';
import { VIAS } from '../world/landings';
import type { Actor } from './actors';
import type { Play } from './features';
import type { Game } from './game';
import { settle, spotsIn } from './missions';

/** Seconds until somebody who ran or was knocked down is back at work. */
const AWAY = 90;
interface Staff { think: number; away: Map<number, number> }
const games = new WeakMap<Game, Staff>();
const of = (g: Game) => { let s = games.get(g); if (!s) games.set(g, s = { think: 0, away: new Map() }); return s; };

/** The dockmaster and the buyer are in the hall, and the station master is in the freight office, whenever that floor is there. */
function staff(g: Game, s: Staff) {
  for (const via of VIAS) {
    const place = roomFor(g.sim, via), lot = lotOf(place), n = placeLevel(g.city, place); if (place < 0 || !g.interiors.active.get(lot)?.floors.has(n)) continue;
    const who: [Person, string][] = via === 'sea' ? [[contact(g.sim, 'sea'), 'dockmaster'], [buyer(g.sim), 'hall steward']] : [[contact(g.sim, 'rail'), 'station master']], out = who.filter(([p]) => {
      const a = g.crowd.list.find(o => o.person === p); if (a && (a.mode === 'down' || a.mode === 'flee')) s.away.set(p.id, AWAY);
      return !(a && a.place === place) && !(a && a.mode === 'down') && !(s.away.get(p.id)! > 0);
    }); if (!out.length) continue;
    // The hall steward works out of the office, where there is one. Everybody else is out on the floor.
    const l = g.city.lots[lot], y = placeY(g.city, place), office = roomsOf(g.city, place).find(r => r.kind === 'office');
    for (const [p, role] of out) {
      const taken = g.crowd.list.filter(a => a.place === place), q = spotsIn(g, l, (role === 'hall steward' && office) || mainRoom(g.city, place), y, who.length + taken.length).find(q => taken.every(a => Math.hypot(a.x - q.x, a.z - q.z) > 0.7));
      if (q) settle(g, p, lot, n, place, role, q, y, Math.atan2(q.x - g.player.x, q.z - g.player.z));
    }
  }
}
/** Which way in this person runs, if the player is standing with them in their room, where business is done. */
export const atPost = (g: Game, a: Actor) => { const via = a.person && runs(g.sim, a.person); return via && a.mode === 'stand' && a.place === roomFor(g.sim, via) ? via : null; };

export const hallPlay: Play = {
  step(g, dt) {
    const s = of(g); for (const [id, t] of s.away) if (t <= dt) s.away.delete(id); else s.away.set(id, t - dt);
    if ((s.think -= dt) <= 0) { s.think = 0.5; staff(g, s); }
  },
};
