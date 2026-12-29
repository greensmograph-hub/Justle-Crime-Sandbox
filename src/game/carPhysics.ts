import { clamp } from '../core/rng';
import { isBike, isPedaled, KIND } from '../render/vehicles';
import type { Harm } from '../sim/damage';
import { PART_KEYS, boostOf, type Tune } from '../sim/tune';

/**
 * How cars drive: heavy, softly sprung and quick to swing their tail out, like a late 90s car chase game.
 * Each axle has its own grip. The back one loses it to the handbrake, to spinning wheels and to speed.
 */
export const KINDS = ['sedan', 'coupe', 'hatch', 'wagon', 'van', 'cruiser', 'taxi', 'police', 'truck', 'icecream', 'riot', 'vintage', 'pickup', 'limo', 'offroad', 'roadster', 'sportbike', 'steambike', 'oldbike', 'citybike', 'racebike', 'tow', 'boxtruck', 'ambulance', 'armored', 'lowrider', 'compact', 'gt', 'minivan', 'hearse', 'trail', 'luxsuv', 'wedge', 'executive', 'roundback'] as const; // saves count along this list: only add at the end
/** A wreck is scenery. It can be shoved but not driven. */
export type CarKind = (typeof KINDS)[number] | 'wreck';
export interface CarSpec {
  name: string; /** Metres. */ len: number; wide: number; tall: number; /** Wheel centres from the middle, front and back, and their radius. */ front: number; back: number; wheel: number;
  /** m/s². */ power: number; /** m/s. */ top: number; grip: number; /** 1 is a saloon. */ mass: number; /** How far the body leans. */ soft: number; /** 0 easy to steal, 1 hard. */ lock: number; /** Two wheels: it leans into a bend and can throw you. */ bike: boolean; /** No engine, only legs: nothing on it burns fuel, makes smoke or sets off an alarm. */ pedal: boolean; /** m/s² on the brakes, when they are not the usual ones. */ stop?: number;
}
/** Sizes come from the models, so what you see is what you hit. */
const spec = (kind: CarKind, name: string, power: number, top: number, grip: number, mass: number, soft: number, lock: number): CarSpec => { const { len, wide, tall, front, back, r } = KIND[kind]; return { name, len, wide, tall, front, back, wheel: r, power, top, grip, mass, soft, lock, bike: isBike(kind), pedal: isPedaled(kind) }; };
export const SPECS: Record<CarKind, CarSpec> = {
  sedan: spec('sedan', 'saloon', 7.6, 30, 14.9, 1, 1.1, 0.35), coupe: spec('coupe', 'muscle car', 9.8, 36, 15.4, 1.05, 0.95, 0.8), hatch: spec('hatch', 'hatchback', 7.2, 28, 15.5, 0.75, 0.95, 0.1),
  wagon: spec('wagon', 'estate', 7.1, 28, 14.7, 1.05, 1.15, 0.3), van: spec('van', 'van', 6.2, 25, 13.7, 1.5, 1.45, 0.45), cruiser: spec('cruiser', 'big saloon', 7.8, 31, 14.3, 1.2, 1.35, 0.4),
  taxi: spec('taxi', 'taxi', 7.8, 30, 14.4, 1.2, 1.3, 0.4), police: spec('police', 'police car', 9.4, 35, 15.4, 1.25, 1, 0.9), truck: spec('truck', 'step van', 5.6, 23, 13.4, 1.9, 1.5, 0.5),
  icecream: spec('icecream', 'ice cream truck', 5.4, 22, 13.3, 1.9, 1.6, 0.3), riot: spec('riot', 'riot van', 6.6, 26, 13.9, 2.3, 1.3, 1), vintage: spec('vintage', 'old timer', 5.8, 24, 13.8, 0.95, 1.4, 0),
  pickup: spec('pickup', 'pickup', 8.2, 30, 14.2, 1.2, 1.2, 0.45), limo: spec('limo', 'limousine', 7, 30, 14, 1.6, 1.35, 0.95), offroad: spec('offroad', 'off-roader', 7.8, 28, 14.3, 1.35, 1.45, 0.65), wreck: spec('wreck', 'wreck', 0, 1, 14, 0.9, 1, 1),
  tow: spec('tow', 'tow truck', 7.1, 26, 14, 1.65, 1.25, 0.45), boxtruck: spec('boxtruck', 'box truck', 5.1, 22, 13.4, 2.1, 1.55, 0.5),
  ambulance: spec('ambulance', 'ambulance', 7, 28, 14, 1.8, 1.35, 0.45), armored: spec('armored', 'armored cash truck', 5.6, 23, 13.9, 2.5, 1.2, 1),
  lowrider: spec('lowrider', 'lowrider', 7.3, 29, 14.7, 1.34, 1.03, 0.5),
  compact: spec('compact', 'sports compact', 10.6, 37, 16, 0.88, 0.88, 0.68), gt: spec('gt', 'grand tourer', 10.1, 41, 16.2, 1.18, 0.86, 0.95),
  minivan: spec('minivan', 'minivan', 6.9, 27, 14, 1.42, 1.25, 0.4), hearse: spec('hearse', 'hearse', 6.8, 26, 14, 1.58, 1.3, 0.56),
  trail: spec('trail', 'trail SUV', 7.3, 28, 14.1, 1.62, 1.43, 0.52), luxsuv: spec('luxsuv', 'luxury SUV', 8.2, 32, 14.6, 1.71, 1.32, 0.88),
  wedge: spec('wedge', 'street wedge', 10.8, 40, 16.2, 1.04, 0.85, 0.88),
  executive: spec('executive', 'executive sedan', 8.5, 34, 15.2, 1.51, 1.12, 0.84),
  roundback: spec('roundback', 'roundback sedan', 7.1, 28, 14.3, 1.08, 1.06, 0.32),
  // Bicycles. `lock` is not used: they have chains instead of wires.
  oldbike: spec('oldbike', 'old bicycle', 2.7, 8.6, 8.5, 0.12, 0.5, 0), citybike: spec('citybike', 'city bicycle', 3.3, 10, 9.2, 0.12, 0.5, 0), racebike: spec('racebike', 'road racer', 4.1, 12, 9.8, 0.11, 0.5, 0),
  roadster: spec('roadster', 'street bike', 9, 32, 15.2, 0.4, 0.7, 0.15), sportbike: spec('sportbike', 'sport bike', 11.5, 39, 16.2, 0.4, 0.55, 0.6), steambike: spec('steambike', 'steam bike', 7.6, 28, 14.8, 0.55, 0.8, 0.4),
};

/** The same car with the work done to it, worked out once for each set of parts. */
const made = new Map<string, CarSpec>();
export function specWith(kind: CarKind, t: Tune | undefined): CarSpec {
  if (!t?.parts && !t?.tuned) return SPECS[kind];
  const key = `${kind} ${[...PART_KEYS, 'armor' as const].map(p => t.parts?.[p] ?? 0).join('')} ${t.tuned ?? 0}`, had = made.get(key); if (had) return had;
  const s = SPECS[kind], b = boostOf(t), out = { ...s, power: s.power * b.power, top: s.top * b.top, grip: s.grip * b.grip, soft: s.soft * b.soft, stop: STOP * b.stop };
  if (made.size > 40) made.clear(); made.set(key, out); return out;
}

export interface Motion {
  kind: CarKind; x: number; z: number; yaw: number; /** World velocity, and turning speed in radians a second, left positive. */ vx: number; vz: number; spin: number;
  /** Forward speed, m/s. */ speed: number; /** Front wheel angle, right positive. */ steer: number;
  /** Body on its springs. */ y: number; pitch: number; roll: number; vy: number; vp: number; vr: number;
  /** How far the wheels have turned. */ turnF: number; turnR: number;
  /** 0 to 1, how hard the back tyres are sliding. */ skid: number; braking: boolean; reversing: boolean; /** 0 to 1. */ damage: number; /** Where the damage is. A car without it has all its tires. */ harm?: Harm; /** A motorcycle lying on its side. */ down?: boolean; /** A bicycle in the middle of a hop: how high, and how fast it is rising. */ air?: number; rise?: number;
}
export interface Pedals { gas: number; steer: number; handbrake: boolean; burnout: boolean; /** How hard the rider of a bicycle pushes, against an easy pace. */ effort?: number }

const STEP = 1 / 120, /** What ordinary brakes do, and a bicycle's, in m/s². */ STOP = 11.5, PEDAL_STOP = 6.5;
/** A wheel running on its bare rim, against one with its tire. */
export const RIM = { /** Its size. */ size: 0.7, /** Grip its axle loses. */ grip: 0.5, /** Drive a back one loses. */ drive: 0.12, /** Drag in m/s², standing and for each m/s. */ drag: 0.2, scrape: 0.05, /** Radians the car steers towards it by itself. */ pull: 0.035 };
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

  // Off the ground nothing grips and nothing drives.
  if (c.air) { fly(c, dt); return; }
  const effort = s.pedal ? p.effort ?? 1 : 1, top = s.top * effort;
  const lost = c.harm?.tires.map(t => (t >= 1 ? 1 : 0)) ?? [0, 0, 0, 0], rims = lost[0] + lost[1] + lost[2] + lost[3];

  // Steering: full lock when slow, less with speed, and the wheel falls towards the slide so it can be caught.
  // A motorcycle is eased into a bend: less bar at speed, and it takes longer to get there.
  const lock = Math.min(0.62, (base * s.grip * (s.bike ? 1.05 : 1.4)) / Math.max(1, u * u) + (s.bike ? 0.09 : 0.17)) + (p.handbrake && !s.bike ? 0.2 : 0), slide = u > 4 ? Math.atan2(w, u) : 0;
  const want = clamp(p.steer * lock + clamp(slide, -0.6, 0.6) * (p.handbrake ? 0.1 : p.steer * slide < 0 ? Math.min(1.1, 0.3 + Math.abs(slide) * 2) : p.steer ? 0.62 : 0.9), -0.72, 0.72), rate = (s.pedal ? p.steer ? 3 : 4.5 : s.bike ? p.steer ? 1.7 : 3 : p.steer ? 3.6 : 5) * dt;
  c.steer += clamp(want - c.steer, -rate, rate);

  // Pedals.
  c.braking = p.gas * u < -0.6 && !p.burnout; c.reversing = p.gas < 0 && u <= 0.6;
  const power = c.harm?.burnt ? 0 : s.power * effort * (1 - c.damage * 0.45) * (1 - RIM.drive * (lost[2] + lost[3]));
  let drive = 0, slow = 0.25 + 0.0035 * u * u + rims * (RIM.drag + RIM.scrape * Math.abs(u)), spinning = 0;
  if (p.burnout && u > -1) { drive = power * 0.95 * Math.max(0, 1 - u / (s.top * 0.6)); spinning = Math.max(0, 1 - u / 16); }
  else if (c.braking) slow += s.stop ?? (s.pedal ? PEDAL_STOP : STOP);
  else if (p.gas > 0) drive = power * p.gas * Math.max(0, 1 - (u / top) ** 2) + 0.0035 * u * u;
  else if (p.gas < 0) drive = -power * 0.7 * Math.max(0, 1 + u / (s.pedal ? 1.6 : 9)); // feet push a bicycle back
  else slow += s.pedal ? 0.3 : 1.3; // a bicycle rolls on
  // Legs feel every slope: slower up, quicker down.
  if (s.pedal && Math.abs(u) > 0.5) drive -= 9.8 * clamp((road[0] + road[1] - road[2] - road[3]) / 2 / base, -0.25, 0.25);
  if (p.handbrake) { slow += 3; drive *= 0.35; }

  // Side grip, axle by axle.
  const soft = Math.max(Math.abs(u), 4), aim = c.steer + RIM.pull * (lost[1] + lost[3] - lost[0] - lost[2]) * clamp(u / 8, 0, 1), cd = Math.cos(aim), sd = Math.sin(aim);
  const slipF = ((w - c.spin * s.front) * cd - u * sd) / soft, slipR = (w + c.spin * s.back) / soft;
  // Foot down with the wheel turned pushes the tail out, but not so far that it cannot be held.
  const tail = p.gas > 0 && !s.bike ? 0.22 * Math.abs(p.steer) * clamp((v - 6) / 6, 0, 1) * clamp(1.3 - Math.abs(slide) * 4, 0, 1) : 0;
  const loose = p.handbrake ? s.bike ? 0.7 : 0.26 : 1 - 0.78 * spinning, used = s.bike ? 0 : clamp(Math.abs(drive) / (half * 1.9), 0, p.steer ? 0.55 : 0.25);
  const Fy = -tyre(slipF / 0.13) * half * 1.06 * (1 - (RIM.grip * (lost[0] + lost[1])) / 2), Ry = -tyre(slipR / 0.16, 0.93) * half * (s.bike ? 1.12 : 0.9) * (1 - (RIM.grip * (lost[2] + lost[3])) / 2) * loose * (1 - tail) * Math.sqrt(1 - used * used);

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

/** How fast a hop leaves the ground, in m/s: enough to clear a curb with room to spare. */
const HOP = 2.6;
export function hop(c: Motion): boolean { if (c.air || c.down) return false; c.air = 0.001; c.rise = HOP; return true; }
function fly(c: Motion, dt: number) {
  c.rise = (c.rise ?? 0) - 11 * dt; c.air = Math.max(0, (c.air ?? 0) + c.rise * dt); c.x += c.vx * dt; c.z += c.vz * dt; c.yaw += c.spin * 0.4 * dt; c.skid = 0; c.braking = false;
  c.pitch += (clamp(c.rise * 0.07, -0.12, 0.2) - c.pitch) * Math.min(1, dt * 12);
  if (!c.air) { c.air = c.rise = undefined; c.vy = -0.5; }
}
/** The road under each wheel, front left, front right, back left, back right. Set by the caller. */
export const road = [0, 0, 0, 0];
/** Leans the body on its springs: back under power, nose down on the brakes, outwards in a bend. */
export function sway(c: Motion, s: CarSpec, ax: number, ay: number, dt: number) {
  const [a, b, d, e] = road, y = (a + b + d + e) / 4, pitch = (a + b - d - e) / 2 / (s.front + s.back) + clamp(ax * 0.0062 * s.soft, -0.09, 0.09), roll = (b + e - a - d) / 2 / s.wide + clamp(ay * 0.0085 * s.soft, -0.15, 0.15);
  // A motorcycle leans into the bend instead of rolling out of it.
  // A bicycle also wavers from side to side when it hardly moves.
  const waver = s.pedal ? 0.07 * clamp(1 - Math.abs(c.speed) / 3.2, 0, 1) * clamp(Math.abs(c.speed) * 3, 0, 1) * Math.sin(c.turnF * 1.4) : 0, lean = s.bike ? waver - clamp(ay * 0.052, -0.55, 0.55) : roll;
  c.vy += ((y - c.y) * 190 - c.vy * 11) * dt; c.vp += ((pitch - c.pitch) * 95 - c.vp * 6.5) * dt; c.vr += ((lean - c.roll) * (s.bike ? 38 : 80) - c.vr * (s.bike ? 11 : 6)) * dt;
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
