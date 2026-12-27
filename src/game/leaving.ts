import { dist2 } from '../core/rng';
import { ROUTES, caught, depart, hardness, party, planOf, type Route } from '../sim/leaving';
import { Slip } from '../sim/slip';
import { pierOf } from '../world/landings';
import { CURB } from '../world/city';
import { SlipWindow } from '../ui/slip';
import { airfieldOf } from './airport';
import type { Play } from './features';
import type { Game } from './game';

/** Leaving the country in the street: setting out, the people watching where you leave from, and boarding. */
const KEPT = 'agents', NEAR = 55;
export function boardingSpot(g: Game, route: Route) {
  if (route === 'ship') return pierOf(g.city).slots[0];
  const q = airfieldOf(g)!.spots[route === 'jet' ? 'pilot' : 'clerk'];
  return { x: q.x, y: CURB, z: q.z };
}
/** The last stretch, played out: across the yard without being seen. Getting through ends the game. */
export function board(g: Game) {
  const x = planOf(g.sim); if (!x?.out || !x.route) return;
  if (g.wanted) { g.hooks.toast('Not with police after you. Lose them first', 'bad'); g.sfx('deny'); return; }
  const route = x.route, slip = new Slip(g.sim.rng, route, hardness(g.sim));
  const company = party(g.sim).map(id => { const p = g.sim.state.people[id]; return { look: p.look, first: p.first }; });
  g.startMini(new SlipWindow(slip, ROUTES[route].where, company, (n, v) => g.sfx(n, v)), o => {
    if (o === 'won') { g.sfx('done'); g.hooks.fade(ROUTES[route].gone); depart(g.sim); }
    else if (o === 'lost') { caught(g.sim); g.hooks.toast('A hand on your shoulder. You tear loose, but your passage is gone', 'bad'); g.setWanted(2); }
  });
}
const clocks = new WeakMap<Game, number>();
export const leavingPlay: Play = {
  step(g, dt) {
    const x = planOf(g.sim), out = x?.out && x.route ? x.route : null;
    if (out && !x!.told) {
      // The way back is kept as it was before setting out.
      x!.out = false; g.hooks.keepCopy?.(); x!.out = x!.told = true;
      const q = boardingSpot(g, out); g.waypoint = { x: q.x, z: q.z, label: 'Your way out' };
      g.hooks.toast('They are looking for you. Lose them and get there', 'bad'); g.setWanted(1);
    }
    const t = (clocks.get(g) ?? 0) - dt; if (t > 0) { clocks.set(g, t); return; } clocks.set(g, 0.5);
    const there = g.crowd.list.filter(a => a.kept === KEPT), q = out && boardingSpot(g, out);
    if (!q || dist2(q.x, q.z, g.player.x, g.player.z) > NEAR * NEAR) { if (there.length) g.crowd.list = g.crowd.list.filter(a => a.kept !== KEPT); return; }
    // On the pier they stand between the player and the ship, on its boards.
    if (!there.length) for (const i of [0, 1]) {
      const pier = pierOf(g.city), [x, z] = pier.at(i ? -2.4 : 2.2, pier.out - 6 - i * 3), at = out === 'ship' ? { x, z } : { x: q.x + (i ? -3.5 : 4), z: q.z + (i ? 4 : 2.5) }, dx = at.x - q.x, dz = at.z - q.z; g.walls.resolve(at, 0.4, CURB);
      const a = g.crowd.make('cop', at.x, at.z, null); Object.assign(a, { kept: KEPT, title: 'a federal agent', yaw: Math.atan2(dx, dz), rest: Math.atan2(dx, dz) });
    }
  },
  targets(g, near, out) {
    const x = planOf(g.sim); if (!x?.out || !x.route) return;
    const q = boardingSpot(g, x.route);
    // At the airfield you talk to the clerk or the pilot instead, see ui/airport.ts.
    if (x.route === 'ship' && near(q.x, q.z, 3)) out.push({ x: q.x, y: q.y + 0.9, z: q.z, label: 'Go aboard', act: () => board(g), reach: 3 });
  },
  markers(g) {
    const x = planOf(g.sim); if (!x?.out || !x.route) return [];
    const q = boardingSpot(g, x.route); return [{ x: q.x, y: q.y + 2.4, z: q.z, kind: 'mark' }];
  },
};
