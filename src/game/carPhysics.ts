import { clamp } from '../core/rng';

/**
 * How cars drive: heavy, softly sprung and quick to swing their tail out, like a late 90s car chase game.
 * Each axle has its own grip. The back one loses it to the handbrake, to spinning wheels and to speed.
 */
export const KINDS = ['sedan', 'coupe', 'hatch', 'wagon', 'van'] as const;
export type CarKind = (typeof KINDS)[number];
export interface CarSpec {
  name: string; /** Metres. */ len: number; wide: number; tall: number; /** Wheel centres from the middle, front and back, and their radius. */ front: number; back: number; wheel: number;
  /** m/s². */ power: number; /** m/s. */ top: number; grip: number; /** 1 is a saloon. */ mass: number; /** How far the body leans. */ soft: number; /** 0 easy to steal, 1 hard. */ lock: number;
}
export const SPECS: Record<CarKind, CarSpec> = {
  sedan: { name: 'sedan', len: 4.7, wide: 1.8, tall: 1.4, front: 1.4, back: 1.35, wheel: 0.33, power: 7.6, top: 30, grip: 14.9, mass: 1, soft: 1.1, lock: 0.35 },
  coupe: { name: 'coupe', len: 4.6, wide: 1.86, tall: 1.28, front: 1.42, back: 1.32, wheel: 0.35, power: 9.6, top: 35, grip: 15.7, mass: 1, soft: 0.85, lock: 0.8 },
  hatch: { name: 'hatchback', len: 3.9, wide: 1.68, tall: 1.4, front: 1.22, back: 1.2, wheel: 0.3, power: 7, top: 27, grip: 15.5, mass: 0.75, soft: 0.95, lock: 0.1 },
  wagon: { name: 'SUV', len: 4.6, wide: 1.86, tall: 1.72, front: 1.38, back: 1.35, wheel: 0.38, power: 7.4, top: 28, grip: 14.4, mass: 1.35, soft: 1.35, lock: 0.65 },
  van: { name: 'van', len: 5, wide: 1.92, tall: 2.05, front: 1.62, back: 1.45, wheel: 0.35, power: 6.2, top: 25, grip: 13.7, mass: 1.5, soft: 1.45, lock: 0.45 },
};

export interface Motion {
  kind: CarKind; x: number; z: number; yaw: number; /** World velocity, and turning speed in radians a second, left positive. */ vx: number; vz: number; spin: number;
  /** Forward speed, m/s. */ speed: number; /** Front wheel angle, right positive. */ steer: number;
  /** Body on its springs. */ y: number; pitch: number; roll: number; vy: number; vp: number; vr: number;
  /** How far the wheels have turned. */ turnF: number; turnR: number;
  /** 0 to 1, how hard the back tyres are sliding. */ skid: number; braking: boolean; reversing: boolean; /** 0 to 1. */ damage: number;
}
export interface Pedals { gas: number; steer: number; handbrake: boolean; burnout: boolean }

const STEP = 1 / 120;
/** Side force from a tyre: climbs to a peak, then fades once it lets go. `x` is slip as a share of the peak. */
const tyre = (x: number, keep = 0.78) => { const a = Math.abs(x); return Math.sign(x) * (a < 1 ? a * (1.5 - 0.5 * a * a) : Math.max(keep, 1 - 0.12 * (a - 1))); };

/** Moves a car under power. Collisions are left to the caller. */
export function driveCar(c: Motion, s: CarSpec, p: Pedals, dt: number) {
  const n = Math.max(1, Math.ceil(dt / STEP)), h = dt / n; for (let i = 0; i < n; i++) tick(c, s, p, h);
}
function tick(c: Motion, s: CarSpec, p: Pedals, dt: number) {
  const sn = Math.sin(c.yaw), cs = Math.cos(c.yaw);
  let u = -c.vx * sn - c.vz * cs, w = c.vx * cs - c.vz * sn; // forward and rightward speed
  const v = Math.hypot(u, w), half = s.grip / 2, base = s.front + s.back;

  // Steering: full lock when slow, less with speed, and the wheel falls towards the slide so it can be caught.
  const lock = Math.min(0.62, (base * s.grip * 1.4) / Math.max(1, u * u) + 0.17) + (p.handbrake ? 0.2 : 0), slide = u > 4 ? Math.atan2(w, u) : 0;
  const want = clamp(p.steer * lock + clamp(slide, -0.6, 0.6) * (p.handbrake ? 0.1 : p.steer * slide < 0 ? Math.min(1.1, 0.3 + Math.abs(slide) * 2) : p.steer ? 0.62 : 0.9), -0.72, 0.72), rate = (p.steer ? 3.6 : 5) * dt;
  c.steer += clamp(want - c.steer, -rate, rate);

  // Pedals.
  c.braking = p.gas * u < -0.6 && !p.burnout; c.reversing = p.gas < 0 && u <= 0.6;
  const power = s.power * (1 - c.damage * 0.45);
  let drive = 0, slow = 0.25 + 0.0035 * u * u, spinning = 0;
  if (p.burnout && u > -1) { drive = power * 0.95 * Math.max(0, 1 - u / (s.top * 0.6)); spinning = Math.max(0, 1 - u / 16); }
  else if (c.braking) slow += 11.5;
  else if (p.gas > 0) drive = power * p.gas * Math.max(0, 1 - (u / s.top) ** 2) + 0.0035 * u * u;
  else if (p.gas < 0) drive = -power * 0.7 * Math.max(0, 1 + u / 9);
  else slow += 1.3;
  if (p.handbrake) { slow += 3; drive *= 0.35; }

  // Side grip, axle by axle.
  const soft = Math.max(Math.abs(u), 4), cd = Math.cos(c.steer), sd = Math.sin(c.steer);
  const slipF = ((w - c.spin * s.front) * cd - u * sd) / soft, slipR = (w + c.spin * s.back) / soft;
  // Foot down with the wheel turned pushes the tail out, but not so far that it cannot be held.
  const tail = p.gas > 0 ? 0.22 * Math.abs(p.steer) * clamp((v - 6) / 6, 0, 1) * clamp(1.3 - Math.abs(slide) * 4, 0, 1) : 0;
  const loose = p.handbrake ? 0.26 : 1 - 0.78 * spinning, used = clamp(Math.abs(drive) / (half * 1.9), 0, p.steer ? 0.55 : 0.25);
  const Fy = -tyre(slipF / 0.13) * half * 1.06, Ry = -tyre(slipR / 0.16, 0.93) * half * 0.9 * loose * (1 - tail) * Math.sqrt(1 - used * used);

  const ax = drive - Fy * sd, ay = Fy * cd + Ry;
  u += ax * dt; w += ay * dt;
  const drop = Math.min(Math.abs(u), slow * dt); u -= Math.sign(u) * drop;
  c.spin += ((-s.front * Fy * cd + s.back * Ry) / (s.front * s.back * 0.82)) * dt; c.spin *= Math.exp(-dt * (p.handbrake ? 0.4 : 1.3 + 9 * Math.max(0, Math.abs(slide) - 0.22)));
  if (v < 0.6 && !drive) { const k = Math.exp(-dt * 8); w *= k; c.spin *= k; } // come to rest

  c.vx = -u * sn + w * cs; c.vz = -u * cs - w * sn;
  c.x += c.vx * dt; c.z += c.vz * dt; c.yaw += c.spin * dt; c.speed = u;
  const slip = clamp((Math.abs(slipR) - 0.13) * 3.2, 0, 1) * clamp((v - 2) / 5, 0, 1);
  c.skid = Math.max(slip, spinning * 0.9, p.handbrake ? clamp(v / 12, 0, 0.8) : 0, c.braking ? clamp((v - 9) / 14, 0, 0.6) : 0);
  c.turnF += (u / s.wheel) * dt; c.turnR += ((p.handbrake ? 0 : spinning ? Math.max(u, 24 * spinning) : u) / s.wheel) * dt;
  sway(c, s, ax - Math.sign(u) * (slow > 2 ? slow : 0), ay, dt);
}

/** The road under each wheel, front left, front right, back left, back right. Set by the caller. */
export const road = [0, 0, 0, 0];
/** Leans the body on its springs: back under power, nose down on the brakes, outwards in a bend. */
export function sway(c: Motion, s: CarSpec, ax: number, ay: number, dt: number) {
  const [a, b, d, e] = road, y = (a + b + d + e) / 4, pitch = (a + b - d - e) / 2 / (s.front + s.back) + clamp(ax * 0.0062 * s.soft, -0.09, 0.09), roll = (b + e - a - d) / 2 / s.wide + clamp(ay * 0.0085 * s.soft, -0.15, 0.15);
  c.vy += ((y - c.y) * 190 - c.vy * 11) * dt; c.vp += ((pitch - c.pitch) * 95 - c.vp * 6.5) * dt; c.vr += ((roll - c.roll) * 80 - c.vr * 6) * dt;
  c.y += c.vy * dt; c.pitch += c.vp * dt; c.roll += c.vr * dt;
}

/** One contact, at a point `o` metres ahead of the middle, with a surface facing (nx, nz) and moving at (sx, sz). Returns how hard it hit. */
export function bounce(c: Motion, o: number, nx: number, nz: number, sx = 0, sz = 0, share = 1): number {
  const sn = Math.sin(c.yaw), cs = Math.cos(c.yaw), arm = o * (cs * nx - sn * nz); // turning left moves the nose left
  const hit = -((c.vx - c.spin * o * cs - sx) * nx + (c.vz + c.spin * o * sn - sz) * nz);
  if (hit <= 0) return 0;
  const j = (hit * 1.22 * share) / (1 + (arm * arm) / 1.9);
  c.vx += nx * j; c.vz += nz * j; c.spin -= (arm * j) / 1.9; c.vr += arm * 0.02 * j; c.vp += Math.min(1.2, hit * 0.07) * -Math.sign(o || 1);
  return hit;
}
