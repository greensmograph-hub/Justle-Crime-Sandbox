/** Running into people in the street: whose turf you are on, which crew is on the corner, and which precinct's officers. */
import { nearestCornerId, lotPoint } from '../world/city';
import { seeCop, seeCrew, seeGang } from '../sim/unlocks';
import { laidUp } from '../sim/rough';
import type { Gang } from '../sim/data';
import type { Play } from './features';

/** How close a crew's shop has to be, in meters. */
const CREW = 18;
export const discoverPlay: Play = {
  step(g) {
    const { sim, city } = g, x = sim.state.x.unlocks; if (x.all) return;
    // The drone scouts too.
    const at = g.drone.on ? g.drone : g.player, corner = city.corners[nearestCornerId(city, at.x, at.z)], f = sim.control(corner.id);
    if (f > 0) seeGang(sim, f as Gang);
    for (const c of sim.state.x.rivals.crews) if (c.state === 'here' && !c.hustle && !x.crews.includes(c.corner) && !laidUp(sim, c)) { const p = lotPoint(city.lots[c.lot], -3); if (Math.hypot(p.x - at.x, p.z - at.z) < CREW) { seeCrew(sim, c.corner); g.hooks.toast(`${sim.name(sim.state.people[c.boss])} runs this corner. A small crew, for hire`, 'info'); } }
    // Precinct sergeants are only revealed when you get wanted, talk to an officer/sergeant, or buy precinct intel — not by walking or driving past patrol cops.
    if (g.wanted > 0) seeCop(sim, corner.district);
    for (const a of g.crowd.list) if (a.tagged && a.gang) seeGang(sim, a.gang);
  },
};
