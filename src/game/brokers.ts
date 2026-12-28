/** Places the three information brokers inside their venues during their hours, and unlocks the city broker's office door. */
import { brokerName, brokerPlace, of as brokersOf, type BrokerTier } from '../sim/brokers';
import { lotOf, lotPoint } from '../world/city';
import { placeLevel, placeY, roomsOf, type Lock } from '../world/interior';
import type { Actor } from './actors';
import type { Play } from './features';
import type { Game } from './game';
import { spotsIn } from './missions';

interface Live { t: number; at: Map<BrokerTier, { actor: Actor; place: number }> }
const games = new WeakMap<Game, Live>(), tiers = new WeakMap<Actor, BrokerTier>();
const liveOf = (g: Game) => { let s = games.get(g); if (!s) games.set(g, s = { t: 0, at: new Map() }); return s; };
export const brokerTierOf = (a: Actor): BrokerTier | undefined => tiers.get(a);

/** The Tier 2 city broker's office unit door is unlocked during their office hours. */
export function brokerOpen(g: Game, k: Lock): boolean {
  if (k.kind !== 'unit') return false;
  return brokersOf(g.sim).list.some(b => b.tier === 2 && brokerPlace(g.sim, b) === k.place);
}

function sync(g: Game, s: Live) {
  const { sim } = g, here = new Set(g.crowd.list);
  for (const b of brokersOf(sim).list) {
    const place = brokerPlace(sim, b), cur = s.at.get(b.tier);
    const lot = place >= 0 ? lotOf(place) : -1, level = place >= 0 ? placeLevel(sim.city, place) : 0;
    const loaded = place >= 0 && !!g.interiors.active.get(lot)?.floors.has(level);
    if (cur && (!loaded || cur.place !== place || !here.has(cur.actor))) {
      if (here.has(cur.actor) && cur.actor.mode === 'stand') g.crowd.list = g.crowd.list.filter(o => o !== cur.actor);
      s.at.delete(b.tier);
    }
    if (!loaded || s.at.has(b.tier)) continue;
    const l = sim.city.lots[lot], room = roomsOf(sim.city, place)[0]; if (!room) continue;
    const y = placeY(sim.city, place), taken = g.crowd.list.filter(o => o.nest === `${lot}:${level}`);
    const q = spotsIn(g, l, room, y, 2 + taken.length).find(pt => taken.every(o => Math.hypot(o.x - pt.x, o.z - pt.z) > 0.7));
    if (!q) continue;
    const o = lotPoint(l, 0), yaw = Math.atan2(-(o.x - q.x), -(o.z - q.z));
    const a = g.crowd.make('civ', q.x, q.z, null, lot);
    Object.assign(a, { y, yaw, rest: yaw, look: b.look, nest: `${lot}:${level}`, place, role: 'broker', title: brokerName(b), first: b.first, mode: 'stand' });
    tiers.set(a, b.tier); s.at.set(b.tier, { actor: a, place });
  }
}

export const brokersPlay: Play = {
  step(g, dt) {
    const s = liveOf(g); if ((s.t -= dt) > 0) return;
    s.t = 0.5; sync(g, s);
  },
};
