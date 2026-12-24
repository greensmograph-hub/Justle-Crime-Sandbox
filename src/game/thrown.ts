import type { PerspectiveCamera } from 'three';
import { clamp } from '../core/rng';
import type { Body } from '../render/people';
import type { Game } from './game';

/** The player, off a motorcycle: through the air, flat on the road for a moment, then up again. */
export interface Flung { t: number; x: number; y: number; z: number; vx: number; vy: number; vz: number; /** The way they were thrown. */ yaw: number; /** When they came down, or 0 while still in the air. */ landed: number; /** What is left of the bike, to look back at. */ bike: { x: number; z: number } }

/** Seconds spent flat, then getting up. */
const LIE = 0.9, RISE = 0.6;
/** How far over the figure turns about its hips: face down. */
const FLAT = Math.PI / 2, HIPS = 0.9;

/** Sends the rider on the way the bike was going, up and over the bars. */
export function fling(g: Game, bike: { x: number; z: number; y: number }, vx: number, vz: number) {
  const v = Math.hypot(vx, vz) || 1, ux = vx / v, uz = vz / v, fast = clamp(v * 0.65, 3, 11), aside = 1.2;
  g.flung = { t: 0, x: bike.x, y: bike.y + 0.3, z: bike.z, vx: ux * fast - uz * aside, vz: uz * fast + ux * aside, vy: clamp(2.6 + v * 0.14, 3, 5.5), yaw: Math.atan2(-ux, -uz), landed: 0, bike };
}

export function flungStep(g: Game, dt: number) {
  const f = g.flung!, p = g.player; f.t += dt;
  if (!f.landed || Math.hypot(f.vx, f.vz) > 0.05) {
    const n = Math.max(1, Math.ceil((Math.hypot(f.vx, f.vz) * dt) / 0.2));
    for (let i = 0; i < n; i++) {
      const q = { x: f.x + (f.vx * dt) / n, z: f.z + (f.vz * dt) / n }, bx = q.x, bz = q.z;
      // Into a wall they stop, and fall back off it.
      if (g.walls.resolve(q, 0.4, 0)) { const dx = q.x - bx, dz = q.z - bz, d = Math.hypot(dx, dz); if (d > 1e-6) { const into = Math.min(0, (f.vx * dx + f.vz * dz) / d) * 1.3; f.vx -= (dx / d) * into; f.vz -= (dz / d) * into; } }
      f.x = q.x; f.z = q.z;
    }
    const floor = g.ground(f.x, f.z);
    if (!f.landed) { f.vy -= 9.8 * dt; f.y += f.vy * dt; if (f.y <= floor && f.vy < 0) { f.y = floor; f.landed = f.t; f.vy = 0; g.sfx('drop'); } }
    else { f.y = floor; const slow = Math.exp(-dt * 5); f.vx *= slow; f.vz *= slow; } // sliding to a stop
  }
  p.x = f.x; p.z = f.z; p.y = g.ground(f.x, f.z); p.lag = 0;
  if (f.landed && f.t >= f.landed + LIE + RISE) {
    p.yaw = Math.atan2(-(f.bike.x - f.x), -(f.bike.z - f.z)); p.pitch = -0.3; g.flung = null;
  }
}

/** The figure to draw while it lasts. */
export function flungBody(f: Flung, you: Partial<Body>, self: Body): Body {
  const down = f.landed ? f.t - f.landed : 0, up = clamp((down - LIE) / RISE, 0, 1);
  // Over forwards in the air, flat on landing, and back onto their feet.
  const tumble = f.landed ? FLAT * (1 - up) : Math.min(FLAT * 1.15, 0.5 + f.t * 2.6), sunk = f.landed ? (HIPS - 0.14) * (1 - up) : 0;
  return Object.assign(self, you, { x: f.x, y: f.y - sunk, z: f.z, yaw: f.yaw, tumble, pose: { raise: f.landed ? 0 : 1 }, mode: 'stand' });
}

/** Watches them go from behind, looking at wherever they are. */
export function flungCamera(g: Game, camera: PerspectiveCamera, dt: number) {
  const f = g.flung!, hx = f.x, hy = f.y + 0.9, hz = f.z, back = 4.6, bx = Math.sin(f.yaw), bz = Math.cos(f.yaw), l = Math.hypot(1, 0.42);
  const room = Math.max(0.5, Math.min(back, g.walls.ray(hx, hy, hz, bx / l, 0.42 / l, bz / l, back + 0.35) - 0.35)), k = 1 - Math.exp(-dt * 9), c = camera.position;
  c.set(c.x + (hx + (bx / l) * room - c.x) * k, c.y + (hy + (0.42 / l) * room - c.y) * k, c.z + (hz + (bz / l) * room - c.z) * k);
  camera.rotation.set(Math.atan2(hy - c.y, Math.hypot(hx - c.x, hz - c.z)), Math.atan2(c.x - hx, c.z - hz), 0);
}
