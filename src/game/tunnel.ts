import { DECK, bore, crossingOf, inBore, inward, outOfTown } from '../world/country';
import { SPECS } from './carPhysics';
import type { Car } from './traffic';
import type { Play } from './features';
import type { Game } from './game';
import { bringAlong } from './dolly';
import { clockText } from './taxi';

/**
 * The way between town and the county: a tunnel or a bridge, whichever `crossingOf` says. Going in at one end brings the
 * player out of the other, and the clock moves on.
 */
export const TUNNEL_RIDE = { /** Hours it takes, by car, by bicycle and on foot. */ car: 1 / 3, bicycle: 0.75, foot: 1.5 };
/**
 * In metres from the mouth: how far a car or a taxi goes before it is on its way, how far somebody walking gets before
 * they are, if they don't have to say so, and where each comes out on the other side. On a bridge the screen fades well
 * before its end could be seen, and both sides are far enough out to be seen driving or walking off it.
 */
export const CROSS = { tunnel: { go: 8, walk: Infinity, arrive: 2.5, footArrive: 1, cab: 7 }, bridge: { go: 24, walk: 32, arrive: 14, footArrive: 10, cab: 24 } };
/** What it is called here. */
export const crossingName = (g: Game) => crossingOf(g.city);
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
  const c = g.driving, there = end ? 0 : 1, far = CROSS[crossingOf(g.city)], at = comingOut(g, there, c ? far.arrive : far.footArrive, c ? 1.9 : 3.4), p = g.player, how = c ? (SPECS[c.kind].pedal ? 'bicycle' : 'car') : 'foot';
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

/**
 * The patrol cars that stand behind the police barrier at each end of a bridge while the player is wanted. They are only
 * there to be seen, lights going: nobody can get as far as them.
 */
const posted = new WeakMap<Game, Car[]>();
/** Where they stand: metres past the barrier, across the road, and how far each is turned from facing back to land. */
const PATROL: readonly [deep: number, across: number, turn: number][] = [[2.4, -2.2, 1.15], [3.2, 2.2, -1.15], [8.5, 1.4, 0.2]];
function patrol(g: Game) {
  const want = !!g.city.country && g.wanted > 0 && crossingOf(g.city) === 'bridge', cars = posted.get(g);
  if (want === !!cars) return;
  if (cars) { g.traffic.decor = g.traffic.decor.filter(c => !cars.includes(c)); posted.delete(g); return; }
  posted.set(g, ([0, 1] as const).flatMap(end => PATROL.map(([deep, across, turn]) => { const q = comingOut(g, end, DECK + deep, across); /* The deck goes on under them, though past its end the ground counts as water. Not 'parked', or the light bars stay dark, and not 'traffic', whose headlight beams would lie on the water. */ return Object.assign(g.traffic.dress(q.x, q.z, q.yaw + turn, 0, 'police'), { y: 0, mode: 'crew' as const }); })));
}

export const tunnelPlay: Play = {
  step(g) {
    patrol(g);
    if (!g.city.country || g.drone.on || g.flung || g.riding) return;
    const c = g.driving, q = c ?? g.player, at = depth(g, q.x, q.z), w = ways.get(g) ?? { told: false }; ways.set(g, w);
    if (!at || at.deep < 2) { if (!at) w.told = false; return; }
    const name = crossingOf(g.city), far = CROSS[name];
    if (shut(g)) { if (!w.told) { w.told = true; g.sfx('deny'); g.hooks.toast(`The police have shut the ${name}. Lose them first`, 'bad'); } return; }
    // On a bridge it takes heading out over the water: whoever has just arrived and stands still, or turns back, stays.
    const [ix, iz] = inward(g.city.country!.gates[at.end]), v = c ?? g.body, out = name === 'tunnel' || v.vx * ix + v.vz * iz > 0.1;
    if (out && at.deep > (c ? far.go : far.walk)) through(g, at.end);
  },
  targets(g, _near, out) {
    if (g.driving || g.riding || g.drone.on) return; const p = g.player, at = depth(g, p.x, p.z); if (!at) return;
    const [ix, iz] = inward(g.city.country!.gates[at.end]), there = at.end ? 'town' : g.city.country!.name, name = crossingOf(g.city);
    out.push({ x: p.x + ix * 1.4, y: p.y + 1.4, z: p.z + iz * 1.4, reach: 2.4, label: shut(g) ? `The police have shut the ${name}` : `Walk ${name === 'bridge' ? 'over' : 'through'} to ${there} (1.5 hours)`, act: () => { if (!through(g, at.end)) g.sfx('deny'); } });
  },
};
