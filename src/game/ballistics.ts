/**
 * Bullets. A shot is a round that takes time to get there, drops as it goes and stops at the first wall or body.
 * Everyone who shoots uses this: the player, the police, gangs and raiders.
 */
import { WEAPONS, type WeaponId } from '../sim/arms';
import type { Actor } from './actors';
import type { Game } from './game';

export const GRAVITY = 9.8;
/** Metres a second, the distance the sights are set to, the field of view down them, and how far the top of the sights stands above the grip. */
export interface Ballistic { speed: number; zero: number; fov: number; sight: number; scope?: boolean }
export const BALLISTICS: Partial<Record<WeaponId, Ballistic>> = {
  pistol: { speed: 130, zero: 25, fov: 52, sight: 0.087 },
  snub: { speed: 105, zero: 15, fov: 56, sight: 0.077 },
  shotgun: { speed: 95, zero: 12, fov: 60, sight: 0.092 },
  smg: { speed: 140, zero: 25, fov: 52, sight: 0.102 },
  rifle: { speed: 240, zero: 60, fov: 26, sight: 0.112, scope: true },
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
  /** From where the eye is to where the muzzle is drawn. The tracer starts there and joins the true path. */
  off: [number, number, number];
}
export interface Impact { x: number; y: number; z: number; t: number; blood: boolean }

/** A new round along a direction, lifted so that it crosses the line of sight at the distance the sights are set to. */
export function round(x: number, y: number, z: number, yaw: number, pitch: number, b: Ballistic, more: Pick<Round, 'reach' | 'atPlayer' | 'damage' | 'head'> & { off?: Round['off'] }): Round {
  const up = pitch + (GRAVITY * b.zero) / (2 * b.speed * b.speed), c = Math.cos(up);
  return { x, y, z, vx: -Math.sin(yaw) * c * b.speed, vy: Math.sin(up) * b.speed, vz: -Math.cos(yaw) * c * b.speed, far: 0, off: [0, 0, 0], ...more };
}

/** How far along a step (0 to 1) it passes through an upright body, or -1 if it misses. */
function through(x: number, y: number, z: number, sx: number, sy: number, sz: number, who: { x: number; y: number; z: number }, wide: number, low: number, high: number): number {
  const flat = sx * sx + sz * sz, t = flat ? Math.max(0, Math.min(1, ((who.x - x) * sx + (who.z - z) * sz) / flat)) : 0;
  const h = y + sy * t - who.y;
  return Math.hypot(x + sx * t - who.x, z + sz * t - who.z) < wide && h > low && h < high ? t : -1;
}

/** Moves every round on, and settles what it runs into. */
export function flyRounds(g: Game, dt: number) {
  for (const s of g.impacts) s.t += dt;
  g.impacts = g.impacts.filter(s => s.t < 0.16);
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
    const x = r.x + sx * stop, y = r.y + sy * stop, z = r.z + sz * stop, far = r.far + len * stop;
    const soft = Math.max(0, Math.min(1, (far / r.reach - FALLOFF.from) / (1 - FALLOFF.from))), force = r.atPlayer ? 1 : 1 - soft * (1 - FALLOFF.to);
    if (far > r.reach) return false;
    if (who) hits.set(who, (hits.get(who) ?? 0) + (Math.abs(y - who.y - HEAD.at) < HEAD.size ? r.head : r.damage) * force);
    if (flyer) drone++;
    if (you) hurt += r.damage;
    const floor = !who && !you && !flyer && !wall && r.vy < 0 && y < g.ground(x, z);
    if (who || you || flyer || wall || floor) { if (!you) g.impacts.push({ x, y: floor ? g.ground(x, z) : y, z, t: 0, blood: !!who }); return false; }
    r.x = x; r.y = y; r.z = z; r.far = far; r.vy -= GRAVITY * dt;
    return true;
  });
  if (drone) { const d = g.police; d.hp -= Math.min(30, drone * 15); g.sfx('hit'); if (d.hp <= 0) { d.on = false; d.wait = 60; g.setWanted(2); g.hooks.toast('Police drone down', 'good'); } }
  for (const [a, n] of hits) g.crowd.hurt(a, Math.round(n), true);
  if (hurt) g.hurtPlayer(hurt);
}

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
  const off: Round['off'] = [(-Math.sin(yaw)) * 0.5, 0, (-Math.cos(yaw)) * 0.5];
  const spec = WEAPONS[gun];
  g.rounds.push(round(a.x, y, a.z, yaw, pitch, b, { reach: spec.reach * 1.2, atPlayer: true, damage: onTarget ? damage : 0, head: 0, off }));
  for (let i = 1; i < Math.min(5, spec.pellets); i++) g.rounds.push(round(a.x, y, a.z, yaw + (Math.random() - 0.5) * 0.12, pitch + (Math.random() - 0.5) * 0.08, b, { reach: spec.reach, atPlayer: true, damage: 0, head: 0, off }));
}
