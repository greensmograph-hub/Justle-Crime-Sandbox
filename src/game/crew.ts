import { working } from '../sim/schedule';
import { FURN, type FurnKind } from '../sim/data';
import type { Person } from '../sim/sim';
import { lotFrame, lotOf } from '../world/city';
import { placeLevel, placeY, roomsOf } from '../world/interior';
import { onRoad } from '../sim/routes';
import { withYou } from '../sim/flash';
import type { Actor } from './actors';
import type { Play } from './features';
import type { Game } from './game';
import { held, walks } from './posts';

/** Most crew to show in one place, so a full house stays light. */
const SHOWN = 4;
/** The machine an operator likes to stand by, or a manager's table, and otherwise anywhere free. */
const by = (g: Game, p: Person) => g.sim.furnIn(p.post).filter(f => (p.crew === 'manager' ? FURN[f.kind].game : p.crew === 'operator' ? FURN[f.kind].recipe : p.crew === 'hacker' ? f.kind === 'computer' : f.kind === 'shelf'));
const STAND: FurnKind = 'cooler';

/** Somewhere to stand at their post with nothing in the way, facing the room. */
function spotFor(g: Game, p: Person, taken: { u: number; v: number }[]): { u: number; v: number } | null {
  const near = by(g, p)[0], rooms = roomsOf(g.city, p.post); let best: { u: number; v: number } | null = null, least = Infinity;
  for (const r of rooms) for (let u = r.u0 + 0.7; u < r.u1 - 0.6; u += 0.4) for (let v = r.v0 + 0.7; v < r.v1 - 0.6; v += 0.4) {
    const d = near ? Math.abs(Math.hypot(u - near.u, v - near.v) - 1.1) : Math.hypot(u - (r.u0 + r.u1) / 2, v - (r.v0 + r.v1) / 2);
    if (d >= least || taken.some(q => Math.hypot(q.u - u, q.v - v) < 0.9) || !g.sim.fits(p.post, STAND, u, v, 0)) continue;
    least = d; best = { u, v };
  }
  return best;
}
/**
 * Everybody on the payroll who works indoors is there to be seen and talked to, while the floor they work on is loaded.
 * In the game, `walkersApart` leaves whoever goes round at their work to posts.ts, so that nobody is drawn twice.
 */
export function seatCrew(g: Game, walkersApart = false) {
  const { crowd, sim, city } = g, here = (a: Actor) => !!a.person?.crew && a.kind === 'resident';
  crowd.list = crowd.list.filter(a => !here(a) || (walkersApart && held(g, a)) || a.kept === 'driver' || a.mode === 'down' || (a.person!.post === a.place && a.person!.crew !== 'guard' && working(sim, a.person!)));
  for (const p of sim.crew()) {
    if (p.crew === 'guard' || (walkersApart && walks(p)) || !working(sim, p) || onRoad(sim, p) || withYou(sim, p) || p.post < 0 || crowd.list.some(a => a.person === p)) continue;
    const lot = lotOf(p.post), n = placeLevel(city, p.post); if (!g.interiors.active.get(lot)?.floors.has(n) || sim.bizAt(p.post)?.status !== 'owned') continue;
    const f = lotFrame(city.lots[lot]), [ox, oz] = f.at(0, 0), mates = crowd.list.filter(a => here(a) && a.place === p.post); if (mates.length >= SHOWN) continue;
    const q = spotFor(g, p, [...mates, g.player].map(a => ({ u: (a.x - ox) * f.rx + (a.z - oz) * f.rz, v: (a.x - ox) * f.nx + (a.z - oz) * f.nz }))); if (!q) continue;
    const [x, z] = f.at(q.u, q.v), y = placeY(city, p.post), a = crowd.make('resident', x, z, p, lot);
    const m = by(g, p)[0], [tx, tz] = m ? f.at(m.u, m.v) : f.at(q.u, q.v - 1);
    Object.assign(a, { y, floor: n ? y : null, nest: `${lot}:${n}`, role: 'crew', place: p.post, yaw: Math.atan2(-(tx - x), -(tz - z)) }); a.rest = a.yaw;
  }
}

const next = new WeakMap<Game, number>();
/** Crew who learn, get hurt, go to jail and become captains. */
export const crewPlay: Play = {
  step(g, dt) { const t = (next.get(g) ?? 0) - dt; next.set(g, t > 0 ? t : 0.7); if (t <= 0) seatCrew(g, true); },
};
