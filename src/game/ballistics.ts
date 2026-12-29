/**
 * Bullets. A shot is a round that takes time to get there, drops as it goes and stops at the first wall or body.
 * Everyone who shoots uses this: the player, the police, gangs and raiders.
 */
import { WEAPONS, type WeaponId } from '../sim/arms';
import type { Actor } from './actors';
import type { Game } from './game';
import { SPECS } from './carPhysics';
import type { Car } from './traffic';
import { TUNE, grade } from '../sim/tune';
import { inTheWay, strike } from './breaking';

export const GRAVITY = 9.8;
/** Metres a second, the distance the sights are set to, the field of view down them, and how far the top of the sights stands above the grip. */
export interface Ballistic { speed: number; zero: number; fov: number; sight: number; scope?: boolean }
export const BALLISTICS: Partial<Record<WeaponId, Ballistic>> = {
  pistol: { speed: 130, zero: 25, fov: 52, sight: 0.087 },
  snub: { speed: 105, zero: 15, fov: 56, sight: 0.077 },
  magnum: { speed: 175, zero: 30, fov: 50, sight: 0.085 },
  shotgun: { speed: 95, zero: 12, fov: 60, sight: 0.092 },
  smg: { speed: 140, zero: 25, fov: 52, sight: 0.102 },
  rifle: { speed: 240, zero: 60, fov: 26, sight: 0.112, scope: true },
  carbine: { speed: 220, zero: 45, fov: 46, sight: 0.11 },
};
export const ballistic = (id: WeaponId | null): Ballistic => (id && BALLISTICS[id]) || BALLISTICS.pistol!;
/** Aiming: how much of a gun's own stray is left, what shooting from the hip adds (and adds again on the move), and how fast you walk. */
/** How much of a moving player's speed somebody shooting at them allows for. Walking does not shake them; sprinting can. */
const LEAD = 0.65;
export const AIM = { stray: 0.35, hip: 0.012, moving: 0.018, walk: 0.6 };
/** A round keeps its full force this far along its reach, and this much of it at the end. */
export const FALLOFF = { from: 0.6, to: 0.7 };
/** Half the width of a body, and where a head is. */
const BODY = 0.38, HEAD = { at: 1.6, size: 0.2 };

export interface Round {
  x: number; y: number; z: number; vx: number; vy: number; vz: number;
  /** Metres flown, and the most it will fly. */ far: number; reach: number;
  /** Fired at the player, or by them. */ atPlayer: boolean;
  damage: number; head: number;
  /** From where the round starts to where the muzzle is drawn. The tracer starts there and joins the true path. */
  off: [number, number, number]; /** Where the player's eye was, for one of theirs. */ from?: [number, number, number];
  /** What it does to a car it hits, whether or not it was on target. */ bite: number; /** Set by the view once it has shown it. */ drawn?: boolean;
}
/** A gun going off, at its muzzle, for the flash and the smoke. */
export interface Shot { x: number; y: number; z: number; yaw: number; pitch: number; mine: boolean; casing: boolean }
/** A round landing, and the way it was travelling. */
export interface Impact { x: number; y: number; z: number; dx: number; dy: number; dz: number; on: 'solid' | 'body' | 'car' | 'glass' }
/** Queues the view has not got round to are not let grow, which matters only where there is no view. */
export const queue = <T>(list: T[], item: T) => { if (list.length >= 24) list.shift(); list.push(item); };

/** A new round along a direction, lifted so that it crosses the line of sight at the distance the sights are set to. */
export function round(x: number, y: number, z: number, yaw: number, pitch: number, b: Ballistic, more: Pick<Round, 'reach' | 'atPlayer' | 'damage' | 'head'> & { off?: Round['off']; from?: Round['off']; bite?: number }): Round {
  const up = pitch + (GRAVITY * b.zero) / (2 * b.speed * b.speed), c = Math.cos(up);
  return { x, y, z, vx: -Math.sin(yaw) * c * b.speed, vy: Math.sin(up) * b.speed, vz: -Math.cos(yaw) * c * b.speed, far: 0, off: [0, 0, 0], bite: more.damage, ...more };
}

/** How far along a step (0 to 1) it passes through an upright body, or -1 if it misses. */
function through(x: number, y: number, z: number, sx: number, sy: number, sz: number, who: { x: number; y: number; z: number }, wide: number, low: number, high: number): number {
  const flat = sx * sx + sz * sz, t = flat ? Math.max(0, Math.min(1, ((who.x - x) * sx + (who.z - z) * sz) / flat)) : 0;
  const h = y + sy * t - who.y;
  return Math.hypot(x + sx * t - who.x, z + sz * t - who.z) < wide && h > low && h < high ? t : -1;
}

/** Kinds that are a box from end to end, with windows only up front. */
const BOXY = new Set(['van', 'truck', 'icecream', 'riot', 'boxtruck', 'ambulance', 'armored']);
/** Where a bonnet or boot stands against the roof, and how high a tire reaches. */
const WAIST = 0.64, TIRE = 0.6;

export interface CarHit { c: Car; /** How far along the step, 0 to 1. */ t: number; lx: number; lz: number; pane?: number; low?: boolean }

/** Where a step (sx, sy, sz) first meets a car: its body up to the waist, or the cab above it. A smashed window lets rounds through. */
export function throughCar(c: Car, x: number, y: number, z: number, sx: number, sy: number, sz: number): CarHit | null {
  const s = SPECS[c.kind], sn = Math.sin(c.yaw), cs = Math.cos(c.yaw), ox = x - c.x, oz = z - c.z, base = c.y;
  // The step in the car's own terms: across it (right positive) and along it (tail positive).
  const from = [ox * cs - oz * sn, y - base, ox * sn + oz * cs], by = [sx * cs - sz * sn, sy, sx * sn + sz * cs];
  const box = (y0: number, y1: number, z0: number, z1: number) => {
    const lo = [-s.wide / 2, y0, z0], hi = [s.wide / 2, y1, z1]; let t0 = 0, t1 = 1, face = -1;
    for (let i = 0; i < 3; i++) {
      if (Math.abs(by[i]) < 1e-9) { if (from[i] < lo[i] || from[i] > hi[i]) return null; continue; }
      const a = (lo[i] - from[i]) / by[i], b = (hi[i] - from[i]) / by[i];
      if (Math.min(a, b) > t0) { t0 = Math.min(a, b); face = i; }
      t1 = Math.min(t1, Math.max(a, b)); if (t0 > t1) return null;
    }
    // A round that starts inside one is somebody leaning on the car, not a hit.
    return face < 0 ? null : { t: t0, face, lx: from[0] + by[0] * t0, ly: from[1] + by[1] * t0, lz: from[2] + by[2] * t0 };
  };
  // The tow boom sits above the pickup cab. It is not a taller windshield.
  const height = c.kind === 'tow' ? SPECS.pickup.tall : s.tall;
  const boxy = BOXY.has(c.kind) || s.bike, L = s.len / 2, waist = c.kind === 'wreck' ? height * 0.8 : height * (boxy ? 1 : WAIST);
  const body = box(0, waist, -L, L), cab = !boxy && c.kind !== 'wreck' ? box(waist, height, -s.len * 0.18, s.len * 0.22) : null;
  const q = cab && (!body || cab.t < body.t) ? cab : body; if (!q) return null;
  // The window on the face it came in by: 0 front, 1 back, 2 left, 3 right.
  const glassy = !s.bike && (q === cab || (boxy && q.ly > s.tall * WAIST && q.lz < -s.len / 4)), pane = !glassy || q.face === 1 ? undefined : q.face === 2 ? (q.lz < 0 ? 0 : 1) : q.lx < 0 ? 2 : 3;
  if (pane !== undefined && c.harm.glass[pane] >= 2 && q === cab) return body ? { c, t: body.t, lx: body.lx, lz: body.lz } : null;
  return { c, t: q.t, lx: q.lx, lz: q.lz, pane, low: q.ly < TIRE };
}

/** The first car in the way of a step, not counting one the player is sitting in. */
function carInWay(g: Game, x: number, y: number, z: number, sx: number, sy: number, sz: number, stop: number): CarHit | null {
  let first: CarHit | null = null; const long = Math.hypot(sx, sz) + 5;
  for (const c of g.traffic.cars) {
    if (c === g.driving || Math.abs(c.x - x) > long || Math.abs(c.z - z) > long) continue;
    const q = throughCar(c, x, y, z, sx, sy, sz);
    if (q && q.t < stop) { stop = q.t; first = q; }
  }
  return first;
}

/** Moves every round on, and settles what it runs into. */
export function flyRounds(g: Game, dt: number) {
  if (!g.rounds.length) return;
  const hits = new Map<Actor, number>(); let drone = 0, hurt = 0;
  g.rounds = g.rounds.filter(r => {
    const sx = r.vx * dt, sy = r.vy * dt - (GRAVITY * dt * dt) / 2, sz = r.vz * dt, len = Math.hypot(sx, sy, sz);
    if (!len) return true;
    let stop = g.walls.ray(r.x, r.y, r.z, sx / len, sy / len, sz / len, len, 'clear') / len, wall = stop < 1;
    let who: Actor | null = null, you = false, flyer = false;
    if (r.atPlayer) {
      const car = g.driving, p = g.player;
      const t = car ? through(r.x, r.y, r.z, sx, sy, sz, { x: car.x, y: p.y, z: car.z }, 1.2, -0.2, 2) : through(r.x, r.y, r.z, sx, sy, sz, p, 0.4, -0.1, g.body.eye + 0.18);
      if (t >= 0 && t < stop) { stop = t; you = true; }
    } else {
      for (const a of g.crowd.list) {
        if (a.mode === 'down') continue;
        const t = through(r.x, r.y, r.z, sx, sy, sz, a, BODY, -0.2, 1.95);
        if (t >= 0 && t < stop) { stop = t; who = a; }
      }
      const d = g.police;
      if (d.on) { const t = Math.max(0, Math.min(1, ((d.x - r.x) * sx + (d.y - r.y) * sy + (d.z - r.z) * sz) / (len * len))); if (t < stop && Math.hypot(r.x + sx * t - d.x, r.y + sy * t - d.y, r.z + sz * t - d.z) < 0.6) { stop = t; who = null; flyer = true; } }
    }
    // Something that can be smashed stops the player's round, and takes it.
    const thing = r.atPlayer ? null : inTheWay(g, r.x, r.y, r.z, sx, sy, sz, stop);
    if (thing) { stop = thing.t; who = null; flyer = false; wall = true; }
    // A car in front of all that takes the round instead.
    const car = carInWay(g, r.x, r.y, r.z, sx, sy, sz, stop);
    if (car) { stop = car.t; who = null; you = flyer = false; wall = true; }
    const x = r.x + sx * stop, y = r.y + sy * stop, z = r.z + sz * stop, far = r.far + len * stop;
    const soft = Math.max(0, Math.min(1, (far / r.reach - FALLOFF.from) / (1 - FALLOFF.from))), force = r.atPlayer ? 1 : 1 - soft * (1 - FALLOFF.to);
    if (far > r.reach) return false;
    // Glass lets a round through, and keeps a hole to show for it.
    const pane = g.walls.ray(r.x, r.y, r.z, sx / len, sy / len, sz / len, len * stop);
    if (pane > 0.001 && pane < len * stop - 0.001) { const k = pane / len; queue(g.impacts, { x: r.x + sx * k, y: r.y + sy * k, z: r.z + sz * k, dx: sx / len, dy: sy / len, dz: sz / len, on: 'glass' }); }
    if (car) g.traffic.shoot(car.c, r.bite, car.lx, car.lz, car);
    else if (thing) strike(g, thing.q, r.damage * force);
    // The car the player is in takes it too.
    const ride = you && g.driving; if (ride) { const q = throughCar(ride, r.x, r.y, r.z, sx, sy, sz); g.traffic.shoot(ride, r.bite, q?.lx ?? 0, q?.lz ?? 0, q ?? {}); }
    if (who) hits.set(who, (hits.get(who) ?? 0) + (Math.abs(y - who.y - HEAD.at) < HEAD.size ? r.head : r.damage) * force);
    if (flyer) drone++;
    if (you) hurt += r.damage * TUNE.armor[grade(g.driving?.tune, 'armor')];
    const floor = !who && !you && !flyer && !wall && r.vy < 0 && y < g.ground(x, z);
    if (who || you || flyer || wall || floor) { if (!you) queue(g.impacts, { x, y: floor ? g.ground(x, z) : y, z, dx: sx / len, dy: sy / len, dz: sz / len, on: who ? 'body' : car || flyer ? 'car' : 'solid' }); return false; }
    r.x = x; r.y = y; r.z = z; r.far = far; r.vy -= GRAVITY * dt;
    return true;
  });
  if (drone) { const d = g.police; d.hp -= Math.min(30, drone * 15); g.sfx('hit'); if (d.hp <= 0) { d.on = false; d.wait = 60; g.setWanted(2); g.hooks.toast('Police drone down', 'good'); } }
  for (const [a, n] of hits) g.crowd.hurt(a, Math.round(n), true);
  if (hurt) g.hurtPlayer(hurt);
}

/** How far in front of somebody, and how high, their muzzle is when they take aim. */
const MUZZLE = { ahead: 0.62, up: 1.43 };
/** Somebody else pulls the trigger. Whether it is on target is decided by the caller, and a player who moves or ducks can still beat it. */
export function fireAtPlayer(g: Game, a: Actor, gun: WeaponId, onTarget: boolean, damage: number) {
  const p = g.player, car = g.driving, b = ballistic(gun), y = a.y + 1.35;
  let tx = car ? car.x : p.x, tz = car ? car.z : p.z, ty = p.y + (car ? 1 : g.body.eye - 0.4);
  const lead = (Math.hypot(tx - a.x, tz - a.z) / b.speed) * LEAD, v = car ?? g.body; tx += v.vx * lead; tz += v.vz * lead;
  if (!onTarget) {
    // Wide of the mark, to one side or the other.
    const side = (Math.random() < 0.5 ? -1 : 1) * ((car ? 2 : 0.7) + Math.random() * 0.9), d = Math.hypot(tx - a.x, tz - a.z) || 1;
    const nx = -(tz - a.z) / d, nz = (tx - a.x) / d; tx += nx * side; tz += nz * side; ty += Math.random() * 0.7 - 0.2;
  }
  const flat = Math.hypot(tx - a.x, tz - a.z), yaw = Math.atan2(-(tx - a.x), -(tz - a.z));
  // The sights are set for some other distance, so the officer holds over or under for this one.
  const pitch = Math.atan2(ty - y, flat) + (GRAVITY * (flat - b.zero)) / (2 * b.speed * b.speed);
  // Where their hands hold the gun out, which is where the flash and the streak start.
  const off: Round['off'] = [-Math.sin(yaw) * MUZZLE.ahead, MUZZLE.up - 1.35, -Math.cos(yaw) * MUZZLE.ahead];
  const spec = WEAPONS[gun];
  queue(g.shots, { x: a.x + off[0], y: y + off[1], z: a.z + off[2], yaw, pitch, mine: false, casing: gun === 'pistol' || gun === 'smg' || gun === 'carbine' || gun === 'rifle' || gun === 'shotgun' });
  g.rounds.push(round(a.x, y, a.z, yaw, pitch, b, { reach: spec.reach * 1.2, atPlayer: true, damage: onTarget ? damage : 0, head: 0, off, bite: spec.damage }));
  const pelletDmg = onTarget && spec.pellets > 1 ? Math.max(2, Math.round(damage * 0.3)) : 0;
  for (let i = 1; i < Math.min(5, spec.pellets); i++) g.rounds.push(round(a.x, y, a.z, yaw + (Math.random() - 0.5) * 0.14, pitch + (Math.random() - 0.5) * 0.09, b, { reach: spec.reach, atPlayer: true, damage: pelletDmg, head: 0, off, bite: spec.damage }));
}
