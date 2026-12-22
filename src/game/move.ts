import type { PerspectiveCamera } from 'three';
import type { Surface } from '../audio';
import { SPECS } from './carPhysics';
import { dist2 } from '../core/rng';
import { blockAt, groundHeight } from '../world/city';
import type { RoomKind } from '../world/interior';
import type { Game, Input } from './game';
import { STEP } from './physics';
import type { Car } from './traffic';

/** The player on foot: how they move and what they see. */
const HEAVY = (k: { n: number } | null) => (k ? 0.82 : 1);
const HARD = new Set<RoomKind>(['boiler', 'electrical', 'warehouse', 'stock', 'lockup', 'stairs', 'staff', 'hut']), TILED = new Set<RoomKind>(['kitchen', 'bath', 'lobby', 'passage', 'club', 'laundry', 'breakroom', 'vault', 'penthouse']);
/** What the player is walking on, for footsteps. */
function surface(g: Game): Surface {
  const p = g.player, r = g.roomAt(p.x, p.z, p.y);
  if (r) return HARD.has(r.kind) ? 'concrete' : TILED.has(r.kind) || (r.kind === 'shop' && !['home', 'bar'].includes(g.city.lots[r.building].biz!)) ? 'tile' : 'wood';
  if (p.y > 1) return 'concrete';
  const b = blockAt(g.city, p.x, p.z); if (!b) return groundHeight(g.city, p.x, p.z) ? 'concrete' : 'asphalt';
  const inner = p.x > b.x0 + 2.5 && p.x < b.x1 - 2.5 && p.z > b.z0 + 2.5 && p.z < b.z1 - 2.5;
  return inner && b.kind === 'park' ? 'grass' : inner && b.kind === 'lot' ? 'asphalt' : 'concrete';
}
/** One frame on foot: walking, stairs, jumping, falling, and the bob and lag the camera reads. */
export function walkStep(g: Game, i: Input, dt: number) {
  const p = g.player, s = g.sim.state;
  g.carYaw = null;
  const l = Math.hypot(i.x, i.z) || 1, sp = (i.run ? 6.6 : 4) * HEAVY(s.hand) * (Math.hypot(i.x, i.z) > 0 ? 1 : 0), vx = (Math.cos(p.yaw) * i.x + Math.sin(p.yaw) * i.z) / l, vz = (-Math.sin(p.yaw) * i.x + Math.cos(p.yaw) * i.z) / l;
  p.x += vx * sp * dt; p.z += vz * sp * dt;
  g.walls.resolve(p, 0.35, p.y, STEP); for (const c of g.traffic.cars) { const d2 = dist2(p.x, p.z, c.x, c.z); if (d2 < 9 && p.y > -1) carPush(g, c); }
  const floor = g.walls.top(p.x, p.z, p.y, g.ground(p.x, p.z), STEP), was = p.y, ground = p.vy > -2.5 && (p.y <= floor + 0.02 || (p.vy <= 0 && p.y - floor < STEP * 0.8));
  if (i.jump && ground) p.vy = 5; else if (ground) { p.y = floor; p.vy = 0; p.lag += was - floor; }
  if (!ground || p.vy > 0) {
    p.vy -= 15 * dt; p.y += p.vy * dt;
    if (p.y <= floor && p.vy <= 0) { p.y = floor; if (p.vy < -11.5) { g.hurtPlayer((-p.vy - 11) * 11); g.sfx('drop'); } p.vy = 0; }
  }
  p.lag *= Math.exp(-dt * 14); if (Math.abs(p.lag) > 0.6) p.lag = 0;
  if (sp && ground) { p.bob += sp * dt * 1.9; if (p.bob > g.stepAt) { g.stepAt = p.bob + Math.PI; g.hooks.sfx('step', 1, surface(g)); } }
}
function carPush(g: Game, c: Car) {
  // The car as a turned box: work in its own frame, then push the player out of the nearest side.
  const p = g.player, dx = p.x - c.x, dz = p.z - c.z, cs = Math.cos(c.yaw), sn = Math.sin(c.yaw), lx = dx * cs - dz * sn, lz = dx * sn + dz * cs, W = SPECS[c.kind].wide / 2 + 0.35, L = SPECS[c.kind].len / 2 + 0.35;
  if (Math.abs(lx) >= W || Math.abs(lz) >= L || p.y > 1.4) return;
  let nx = lx, nz = lz; if (W - Math.abs(lx) < L - Math.abs(lz)) nx = Math.sign(lx || 1) * W; else nz = Math.sign(lz || 1) * L;
  p.x = c.x + nx * cs + nz * sn; p.z = c.z - nx * sn + nz * cs;
}
/** The view on foot. */
export function walkCamera(g: Game, camera: PerspectiveCamera) {
  const p = g.player; camera.position.set(p.x, p.y + p.lag + 1.6 + Math.sin(p.bob * 2) * 0.025, p.z); camera.rotation.set(p.pitch, p.yaw, 0);
}
