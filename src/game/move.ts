import { pushPace } from './dolly';
import { FALL } from './game';
import type { PerspectiveCamera } from 'three';
import type { Surface } from '../audio';
import { SPECS } from './carPhysics';
import { dist2 } from '../core/rng';
import { isStation, SEA, blockAt, groundHeight, isWater } from '../world/city';
import type { RoomKind } from '../world/interior';
import { stationGround } from '../world/precinct';
import type { Game, Input } from './game';
import { ENERGY, fatigue, fleet, tire } from '../sim/needs';
import { tooTired } from './needs';
import type { Car } from './traffic';

import { AIM, ballistic } from './ballistics';
import { inSlot } from '../sim/arms';

/** The player on foot: how they move and what they see. */
const HARD = new Set<RoomKind>(['boiler', 'electrical', 'warehouse', 'stock', 'lockup', 'stairs', 'staff', 'hut', 'turbine', 'lighthouse']), TILED = new Set<RoomKind>(['kitchen', 'bath', 'lobby', 'passage', 'club', 'laundry', 'breakroom', 'vault', 'penthouse', 'nave']);
/** What somebody is walking on, for footsteps. */
export function surfaceAt(g: Game, p: { x: number; y: number; z: number }): Surface {
  const r = g.roomAt(p.x, p.z, p.y);
  if (r) return HARD.has(r.kind) ? 'concrete' : TILED.has(r.kind) || (r.kind === 'shop' && !['home', 'bar'].includes(g.city.lots[r.building].biz!)) ? 'tile' : 'wood';
  if (p.y > 1) return 'concrete';
  const b = blockAt(g.city, p.x, p.z); if (!b) return groundHeight(g.city, p.x, p.z) ? 'concrete' : 'asphalt';
  const inner = p.x > b.x0 + 2.5 && p.x < b.x1 - 2.5 && p.z > b.z0 + 2.5 && p.z < b.z1 - 2.5;
  // The station house's cars stand on tarmac, in the Memorial park as anywhere.
  const tarmac = g.city.lots.some(l => { if (!isStation(l)) return false; const q = stationGround(l); return p.x > q.x0 && p.x < q.x1 && p.z > q.z0 && p.z < q.z1; });
  return tarmac ? 'asphalt' : inner && b.kind === 'park' ? 'grass' : inner && b.kind === 'lot' ? 'asphalt' : 'concrete';
}
/** One frame on foot. */
export function walkStep(g: Game, i: Input, dt: number) {
  g.carYaw = null; const pace = pushPace(g);
  // Behind a hand truck there is no running, jumping or ducking.
  if (pace !== null) i = { ...i, run: false, jump: false, crouch: false };
  g.body.step(g.player, i, dt, {
    walls: g.walls, laden: !!g.sim.state.hand || pace !== null, pace: pace ?? (g.aiming ? AIM.walk : 1), tired: fatigue(g.sim), fleet: fleet(g.sim), effort: w => tire(g.sim, ENERGY[w]), refuse: w => tooTired(g, w), ground: (x, z) => g.ground(x, z),
    sea: SEA, water: (x, z) => !g.interiors.at(x, z) && isWater(g.city, x, z),
    splash: () => { g.sfx('drop'); g.hooks.toast('In the water. Jump beside a bank to climb out', 'bad'); },
    push: p => { for (const c of g.traffic.cars) if (p.y > -1 && dist2(p.x, p.z, c.x, c.z) < 9) carPush(g, c); },
    foot: v => g.hooks.sfx('step', v, surfaceAt(g, g.player)), hurt: n => { g.hurtPlayer(n); g.sfx('drop'); },
  });
}
function carPush(g: Game, c: Car) {
  // The car as a turned box: work in its own frame, then push the player out of the nearest side.
  const p = g.player, dx = p.x - c.x, dz = p.z - c.z, cs = Math.cos(c.yaw), sn = Math.sin(c.yaw), lx = dx * cs - dz * sn, lz = dx * sn + dz * cs, W = SPECS[c.kind].wide / 2 + 0.35, L = SPECS[c.kind].len / 2 + 0.35;
  if (Math.abs(lx) >= W || Math.abs(lz) >= L || p.y > 1.4) return;
  let nx = lx, nz = lz; if (W - Math.abs(lx) < L - Math.abs(lz)) nx = Math.sign(lx || 1) * W; else nz = Math.sign(lz || 1) * L;
  p.x = c.x + nx * cs + nz * sn; p.z = c.z - nx * sn + nz * cs;
}
const LENS = 72, CALM = !!globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
const lens = (camera: PerspectiveCamera, fov: number) => { if (Math.abs(camera.fov - fov) > 0.02) { camera.fov = fov; camera.updateProjectionMatrix(); } };
/** The lens for every view that is not on foot. */
export const plainLens = (camera: PerspectiveCamera) => lens(camera, LENS);
/** The view on foot: the eyes, moved by the stride, landings, leaning into turns and recoil. The aim itself never moves. */
export function walkCamera(g: Game, camera: PerspectiveCamera) {
  const p = g.player, b = g.body, k = CALM ? 0 : 1, gait = b.gait * k, side = Math.sin(p.bob) * (0.006 + 0.012 * gait) * Math.min(1, gait * 2) * (1 - 0.7 * g.ads);
  const up = Math.min(p.y + p.lag + b.eye - (1 + Math.cos(p.bob * 2)) * 0.018 * gait * (1 - 0.7 * g.ads) + b.dip * (CALM ? 0.4 : 1), b.roof - 0.1);
  camera.position.set(p.x + Math.cos(p.yaw) * side, up, p.z - Math.sin(p.yaw) * side);
  camera.rotation.set(p.pitch + k * (b.dip * 0.22 + b.nod) + b.recoil, p.yaw, k * (b.lean + Math.sin(p.bob) * 0.0035 * gait));
  if (g.fallen) {
    // Over backwards: slowly as the knees go, then fast, with one small bounce off the floor.
    const t = Math.min(1, g.fallen.t / FALL.hit), after = Math.max(0, g.fallen.t - FALL.hit), drop = t * t, bounce = after < 0.3 ? Math.sin((after / 0.3) * Math.PI) * 0.06 : 0;
    const back = Math.max(0, Math.min(0.7, g.walls.ray(p.x, p.y + 0.6, p.z, Math.sin(p.yaw), 0, Math.cos(p.yaw), 1) - 0.25)) * drop;
    camera.position.set(p.x + Math.sin(p.yaw) * back, up + (p.y + 0.24 - up) * drop + bounce, p.z + Math.cos(p.yaw) * back);
    camera.rotation.set(p.pitch + (0.55 - p.pitch) * drop, p.yaw, (k ? 1.1 : 0.2) * drop);
  }
  // Down the sights the view closes in.
  const open = LENS + k * b.rush * 8;
  lens(camera, open + (ballistic(inSlot(g.sim, g.weapon)).fov - open) * g.ads);
}
