import { hangoutFor, hangoutAt, HANGOUTS } from '../sim/hangouts';
import { riseOf } from '../sim/rise';
import { laidUp } from '../sim/rough';
import { guestsNow, spotLots } from '../sim/talent';
import type { Actor } from './actors';
import { JOBS, within } from '../sim/schedule';
import { knownCrew, seeCrew } from '../sim/unlocks';
import { lotOf } from '../world/city';
import { mainRoom, placeLevel, placeY } from '../world/interior';
import type { Play } from './features';
import type { Game } from './game';
import { spotsIn } from './missions';
import { unseen } from './schedule';

/** Crews in the pool hall and the gaming den, whenever that floor is there. Who they are is in src/sim/hangouts.ts. */
const games = new WeakMap<Game, { think: number }>();
/** Metres within which the player has met whoever is in the room. */
const MET = 7;

function seat(g: Game) {
  const { sim } = g, away = visit(g);
  for (const c of sim.state.x.rivals.crews) {
    const place = hangoutFor(sim, c), key = `hang${c.corner}`; if (place < 0) continue;
    const lot = lotOf(place), n = placeLevel(g.city, place), there = g.crowd.list.filter(a => a.kept === key), here = c.state === 'here' && !laidUp(sim, c) && !away.has(c.corner) && within(sim.state.hour, c.hustle ? JOBS.den : JOBS.hall);
    if (!here) { if (there.length && !there.some(a => a.mode === 'fight') && (c.state !== 'here' || there.every(a => unseen(g, a)))) g.crowd.list = g.crowd.list.filter(a => a.kept !== key); continue; }
    for (const a of there) a.title = !a.person ? 'one of the crew' : a.person.met ? sim.name(a.person) : 'the crew leader';
    if (there.length || !g.interiors.active.get(lot)?.floors.has(n)) continue;
    const y = placeY(g.city, place), taken = g.crowd.list.filter(a => a.place === place);
    const spots = spotsIn(g, g.city.lots[lot], mainRoom(g.city, place), y, taken.length + 8).filter(q => taken.every(a => Math.hypot(a.x - q.x, a.z - q.z) > 1.1)).slice(0, 2 + (riseOf(sim, c)?.stage ?? 0));
    spots.forEach((q, i) => {
      const a = g.crowd.goon(q.x, q.z, 0, lot); Object.assign(a, { y, floor: y, nest: `${lot}:${n}`, place, kept: key, yaw: Math.random() * 6, title: i ? 'one of the crew' : 'the crew leader' });
      if (!i) g.crowd.name(a, c.boss, c.hustle ? 'blade' : c.taste === 'fists' ? 'bat' : 'blade', false);
    });
  }
}
/** The corner crew spending the evening at a pool hall of the player's: two of them, round the table. Returns their corners. */
function visit(g: Game): Set<number> {
  const { sim } = g, out = new Set<number>(), keys = new Set<string>();
  for (const place of spotLots(sim, 'hall')) {
    const c = guestsNow(sim, place); if (!c) continue;
    out.add(c.corner); const key = `guest${c.corner}`, lot = lotOf(place), n = placeLevel(g.city, place); keys.add(key);
    const there = g.crowd.list.filter(a => a.kept === key);
    for (const a of there) a.title = !a.person ? 'one of the crew' : a.person.met ? sim.name(a.person) : 'the crew leader';
    if (there.length || !g.interiors.active.get(lot)?.floors.has(n)) continue;
    const y = placeY(g.city, place), taken = g.crowd.list.filter(a => a.nest === `${lot}:${n}`), table = sim.state.furn.find(f => f.lot === place && f.kind === 'pooltable'), at = table ? g.furnPoint(table) : g.player;
    const spots = spotsIn(g, g.city.lots[lot], mainRoom(g.city, place), y, taken.length + 24).filter(q => taken.every(a => Math.hypot(a.x - q.x, a.z - q.z) > 1.1))
      .sort((a, b) => Math.hypot(a.x - at.x, a.z - at.z) - Math.hypot(b.x - at.x, b.z - at.z));
    spots.filter((q, i) => spots.slice(0, i).every(o => Math.hypot(o.x - q.x, o.z - q.z) > 0.9)).slice(0, 2).forEach((q, i) => {
      const a = g.crowd.goon(q.x, q.z, 0, lot); Object.assign(a, { y, floor: y, nest: `${lot}:${n}`, place, kept: key, yaw: Math.atan2(-(at.x - q.x), -(at.z - q.z)), title: i ? 'one of the crew' : 'the crew leader' });
      if (!i) g.crowd.name(a, c.boss, c.taste === 'fists' ? 'bat' : 'blade', false);
    });
  }
  // Once the evening is over they leave, out of sight.
  const gone = (a: Actor) => !!a.kept?.startsWith('guest') && !keys.has(a.kept) && a.mode !== 'fight' && unseen(g, a);
  if (g.crowd.list.some(gone)) g.crowd.list = g.crowd.list.filter(a => !gone(a));
  return out;
}
/** Walking in is one way to meet them. */
function meet(g: Game) {
  const { sim, player: p } = g;
  for (const c of sim.state.x.rivals.crews) {
    if (c.state !== 'here' || knownCrew(sim, c.corner)) continue;
    const a = g.crowd.list.find(q => (q.kept === `hang${c.corner}` || q.kept === `guest${c.corner}`) && q.person && q.mode !== 'down'); if (!a || Math.abs(a.y - p.y) > 1.5 || Math.hypot(a.x - p.x, a.z - p.z) > MET || !g.walls.clear(p.x, p.z, a.x, a.z, a.y)) continue;
    const where = hangoutAt(sim, a.place!); seeCrew(sim, c.corner); g.hooks.toast(c.hustle ? `${sim.name(a.person!)}, "${c.hustle}" online. A hustle crew, for hire` : `${sim.name(a.person!)} runs a small crew, for hire. They spend evenings at ${where ? `the ${HANGOUTS[where].toLowerCase()}` : 'your pool hall now and then'}`, 'info');
  }
}
export const hangoutsPlay: Play = {
  step(g, dt) {
    let s = games.get(g); if (!s) games.set(g, s = { think: 0 });
    if ((s.think -= dt) > 0) return; s.think = 0.5; seat(g); meet(g);
  },
};
