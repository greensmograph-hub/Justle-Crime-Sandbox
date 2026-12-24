import { bore, inBore, inward, outOfTown } from '../world/country';
import { SPECS } from './carPhysics';
import type { Play } from './features';
import type { Game } from './game';
import { bringAlong } from './dolly';
import { clockText } from './taxi';

/** The tunnel between town and the county. Going in one end brings the player out of the other, and the clock moves on. */
export const TUNNEL_RIDE = { /** Hours it takes, by car, by bicycle and on foot. */ car: 1 / 3, bicycle: 0.75, foot: 1.5, /** How far in a car has to be, in metres, before it is on its way. */ deep: 8 };
interface Way { /** Said that it is shut, and not again until they back out. */ told: boolean }
const ways = new WeakMap<Game, Way>();

/** How far into the tunnel somebody is, and which end that is. Null outside it. */
export function depth(g: Game, x: number, z: number): { end: 0 | 1; deep: number } | null {
  const end = inBore(g.city, x, z); if (end === null) return null;
  const s = bore(g.city, end), [dx, dz] = inward(g.city.country!.gates[end]); return { end, deep: dx > 0 ? x - s.x0 : dx < 0 ? s.x1 - x : dz > 0 ? z - s.z0 : s.z1 - z };
}
/** A place just inside a mouth, in the right-hand lane, looking out. */
export function comingOut(g: Game, end: 0 | 1, deep = 2.5, lane = 1.9) {
  const s = bore(g.city, end, 0, 0), [ix, iz] = inward(g.city.country!.gates[end]), yaw = Math.atan2(ix, iz); return { x: s.x0 + ix * deep + Math.cos(yaw) * lane, z: s.z0 + iz * deep - Math.sin(yaw) * lane, yaw };
}
/** Whether the police let anybody through. */
export const shut = (g: Game) => g.wanted > 0;
export function through(g: Game, end: 0 | 1) {
  if (shut(g)) return false;
  const c = g.driving, there = end ? 0 : 1, at = comingOut(g, there, c ? 2.5 : 1, c ? 1.9 : 3.4), p = g.player, how = c ? (SPECS[c.kind].pedal ? 'bicycle' : 'car') : 'foot';
  g.sim.advance(TUNNEL_RIDE[how]);
  if (c) Object.assign(c, at, { y: 0, speed: 0, vx: 0, vz: 0 }); Object.assign(p, at, { y: 0, vy: 0, lag: 0, pitch: 0 }); g.body.vx = g.body.vz = 0; g.carYaw = c ? c.yaw : null;
  if (!c) bringAlong(g);
  arriveOver(g); return true;
}
/** The other side, once the player has been moved there. Whoever was about stays behind, and here there are people and cars of its own. */
export function arriveOver(g: Game) {
  const p = g.player; g.crowd.list = []; g.target = null; g.interiors.update(p); g.traffic.resettle();
  const { name } = g.city.country!; g.hooks.fade(`${outOfTown(g.city, p.x) ? name : g.city.districts[g.corner().district].name}\n${clockText(g.sim.state.hour)}`); g.hooks.save();
}

export const tunnelPlay: Play = {
  step(g) {
    if (!g.city.country || g.drone.on || g.flung) return;
    const c = g.driving, at = c && depth(g, c.x, c.z), w = ways.get(g) ?? { told: false }; ways.set(g, w);
    if (!at || at.deep < 2) { if (!at) w.told = false; return; }
    if (shut(g)) { if (!w.told) { w.told = true; g.sfx('deny'); g.hooks.toast('The police have shut the tunnel. Lose them first', 'bad'); } return; }
    if (at.deep > TUNNEL_RIDE.deep) through(g, at.end);
  },
  targets(g, _near, out) {
    if (g.driving || g.riding || g.drone.on) return; const p = g.player, at = depth(g, p.x, p.z); if (!at) return;
    const [ix, iz] = inward(g.city.country!.gates[at.end]), there = at.end ? 'town' : g.city.country!.name;
    out.push({ x: p.x + ix * 1.4, y: p.y + 1.4, z: p.z + iz * 1.4, reach: 2.4, label: shut(g) ? 'The police have shut the tunnel' : `Walk through to ${there} (1.5 hours)`, act: () => { if (!through(g, at.end)) g.sfx('deny'); } });
  },
};
