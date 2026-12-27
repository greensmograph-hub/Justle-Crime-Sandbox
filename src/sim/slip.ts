import { clamp, wrapAngle, type Rng } from '../core/rng';

/**
 * The last stretch out of the country: cross a yard the federal agents are walking, staying out of what they can see.
 * Containers, trucks and pillars hide you. Plain numbers, so it can be tested; src/render/slip.ts draws it.
 *
 * The yard runs from `z = 0`, where you come in, to `z = -LONG`, where your ride is. A yaw of 0 looks down the yard
 * (towards -z), as it does everywhere else in the game.
 */
export type Route = 'ticket' | 'jet' | 'ship';
export type Cover = 'container' | 'crates' | 'truck' | 'cart' | 'pillar' | 'counter' | 'machine';
export interface Box { x0: number; x1: number; z0: number; z1: number; h: number; is: Cover }
/** A place on an agent's round, and which way they look while they stand there. */
export interface Post { x: number; z: number; look: number }
export interface Yard { boxes: Box[]; rounds: Post[][]; /** Walked as well when they are sure something is up. */ extra: Post[]; goal: { x: number; z: number } }

export const SLIP = {
  wide: 10, long: 36, start: { x: 0, z: -1.2 }, /** How near the goal counts. */ there: 1.6,
  walk: 2.6, hurry: 4.3, /** Hurrying is heard this near. */ heard: 5.5,
  agent: 1.55, pause: 2.6, sweep: 0.75,
  range: 7.6, half: 0.55, /** Seen this near whichever way they face. */ close: 1.5,
  /** How long somebody who saw you keeps looking. */ hold: 2,
  bottle: { throw: 7.5, heard: 13, hold: 4.5 },
};

const box = (is: Cover, x: number, z: number, w: number, d: number, h = 2.4): Box => ({ is, x0: x - w / 2, x1: x + w / 2, z0: z - d / 2, z1: z + d / 2, h });
const DOWN = 0, BACK = Math.PI, LEFT = Math.PI / 2, RIGHT = -Math.PI / 2;
const post = (x: number, z: number, look: number): Post => ({ x, z, look });
/** The same three lines of cover and rounds for every way out, dressed differently. `tall` and `small` are what stands there. */
function yard(tall: Cover, small: Cover, mid: Cover, goalX: number): Yard {
  return {
    boxes: [
      box(tall, -4, -7, 6, 2.2), box(small, 5.4, -7.6, 2.6, 2.2, 1.9),
      box(small, -4.8, -15, 2.6, 2.4, 1.9), box(tall, 3.8, -15.8, 6, 2.4),
      box(mid, -0.6, -19.6, 2.2, 2.6, 2.1),
      box(tall, -6.4, -24.6, 5.6, 2.2), box(tall, 5.6, -25, 5.6, 2.2),
      box(small, -0.5, -28.6, 3, 1.6, 1.9),
    ],
    rounds: [
      [post(-7.5, -11.2, BACK), post(7.5, -11.2, BACK)],
      [post(7.5, -20.4, LEFT), post(-7.5, -19.6, RIGHT)],
      [post(-6, -31.2, BACK), post(4.5, -31.8, BACK)],
    ],
    extra: [post(8.6, -3.5, LEFT), post(8.6, -22, DOWN)],
    goal: { x: goalX, z: -SLIP.long + 1.6 },
  };
}
export const YARDS: Record<Route, Yard> = {
  ship: yard('container', 'crates', 'truck', 2.5),
  jet: yard('truck', 'crates', 'cart', -2.5),
  ticket: yard('counter', 'machine', 'pillar', 0),
};

/** How far along the ray from a point, in a direction, before it meets cover. At most `far`. */
export function reach(boxes: Box[], x: number, z: number, dx: number, dz: number, far: number): number {
  let best = far;
  for (const b of boxes) {
    let t0 = 0, t1 = best;
    if (Math.abs(dx) < 1e-9) { if (x < b.x0 || x > b.x1) continue; } else { const a = (b.x0 - x) / dx, c = (b.x1 - x) / dx; t0 = Math.max(t0, Math.min(a, c)); t1 = Math.min(t1, Math.max(a, c)); }
    if (Math.abs(dz) < 1e-9) { if (z < b.z0 || z > b.z1) continue; } else { const a = (b.z0 - z) / dz, c = (b.z1 - z) / dz; t0 = Math.max(t0, Math.min(a, c)); t1 = Math.min(t1, Math.max(a, c)); }
    if (t0 <= t1) best = t0;
  }
  return best;
}
export const yawTo = (dx: number, dz: number) => Math.atan2(-dx, -dz);
/** Whether somebody standing at `a`, facing `yaw`, sees the point. */
export function sees(boxes: Box[], a: { x: number; z: number; yaw: number }, x: number, z: number, range: number): boolean {
  const dx = x - a.x, dz = z - a.z, d = Math.hypot(dx, dz);
  if (d > range || (d > SLIP.close && Math.abs(wrapAngle(yawTo(dx, dz) - a.yaw)) > SLIP.half)) return false;
  return d < 0.01 || reach(boxes, a.x, a.z, dx / d, dz / d, d) >= d - 0.05;
}

/** Where somebody is on their round after `t` seconds of it: walking to the next post, or stood there looking about. */
export function onRound(round: Post[], t: number): { x: number; z: number; yaw: number; walking: boolean } {
  const legs = round.map((p, i) => { const q = round[(i + 1) % round.length], d = Math.hypot(q.x - p.x, q.z - p.z); return { p, q, walk: d / SLIP.agent, yaw: yawTo(q.x - p.x, q.z - p.z) }; });
  let s = t % legs.reduce((n, l) => n + l.walk + SLIP.pause, 0);
  for (const l of legs) {
    if (s < l.walk) { const k = s / l.walk; return { x: l.p.x + (l.q.x - l.p.x) * k, z: l.p.z + (l.q.z - l.p.z) * k, yaw: l.yaw, walking: true }; }
    s -= l.walk;
    if (s < SLIP.pause) {
      // Turn to the way they watch, look one side and the other, and turn to go.
      const turn = Math.min(1, s / 0.5), back = Math.min(1, (SLIP.pause - s) / 0.5), next = legs[(legs.indexOf(l) + 1) % legs.length].yaw;
      const watch = l.q.look + Math.sin((s / SLIP.pause) * Math.PI * 2) * SLIP.sweep;
      const yaw = turn < 1 ? l.yaw + wrapAngle(watch - l.yaw) * turn : back < 1 ? next + wrapAngle(watch - next) * back : watch;
      return { x: l.q.x, z: l.q.z, yaw, walking: false };
    }
    s -= SLIP.pause;
  }
  return { x: round[0].x, z: round[0].z, yaw: legs[0].yaw, walking: false };
}

export interface Agent { round: Post[]; /** How far into their round. It stands still while something has their eye. */ t: number; x: number; z: number; yaw: number; walking: boolean; seeing: boolean; hold: number; to: { x: number; z: number } }
export interface Steer { x: number; z: number; hurry: boolean }
export type Cue = 'spotted' | 'heard' | 'throw' | 'smash';
export class Slip {
  readonly yard: Yard; readonly agents: Agent[];
  x = SLIP.start.x; z = SLIP.start.z; yaw = 0; walking = false; hurrying = false;
  /** How sure they are of you, from 0 to 1. */ seen = 0;
  bottles = 1; bottle: { x: number; z: number; from: { x: number; z: number }; t: number } | null = null;
  readonly cues: Cue[] = [];
  private calm = 9;
  /** `hard` is 1 for a quiet night. */
  constructor(rng: Rng, readonly route: Route, readonly hard: number) {
    this.yard = YARDS[route];
    const rounds = hard >= 1.2 ? [...this.yard.rounds, this.yard.extra] : this.yard.rounds;
    this.agents = rounds.map(round => { const t = rng.range(0, 20); return { round, t, seeing: false, hold: 0, to: { x: 0, z: 0 }, ...onRound(round, t) }; });
  }
  get range() { return SLIP.range * (0.85 + 0.15 * this.hard); }
  get watched() { return this.agents.some(a => a.seeing); }

  step(dt: number, steer: Steer): 'won' | 'lost' | null {
    this.move(dt, steer);
    if (this.bottle && (this.bottle.t += dt) >= 0.55 && this.bottle.t - dt < 0.55) {
      this.cues.push('smash');
      for (const a of this.agents) if (Math.hypot(a.x - this.bottle.x, a.z - this.bottle.z) < SLIP.bottle.heard) { a.hold = SLIP.bottle.hold; a.to = this.bottle; }
    }
    let rate = 0;
    for (const a of this.agents) {
      const was = a.seeing; a.seeing = sees(this.yard.boxes, a, this.x, this.z, this.range);
      const d = Math.hypot(this.x - a.x, this.z - a.z);
      if (a.seeing) { rate = Math.max(rate, (0.45 + 1.1 * Math.max(0, 1 - d / this.range)) * this.hard); a.hold = SLIP.hold; a.to = { x: this.x, z: this.z }; if (!was) this.cues.push('spotted'); }
      else if (this.hurrying && d < SLIP.heard) { if (a.hold <= 0) this.cues.push('heard'); a.hold = Math.max(a.hold, 1.4); a.to = { x: this.x, z: this.z }; }
      if (a.hold > 0) {
        a.hold -= dt; a.walking = false;
        const turn = wrapAngle(yawTo(a.to.x - a.x, a.to.z - a.z) - a.yaw); a.yaw += clamp(turn, -3 * dt, 3 * dt);
      } else {
        a.t += dt; const q = onRound(a.round, a.t);
        a.x = q.x; a.z = q.z; a.walking = q.walking; a.yaw += clamp(wrapAngle(q.yaw - a.yaw), -5 * dt, 5 * dt);
      }
    }
    if (rate) { this.calm = 0; this.seen += rate * dt; }
    else if ((this.calm += dt) > 0.6) this.seen = Math.max(0, this.seen - dt * 0.25);
    if (this.seen >= 1) { this.seen = 1; return 'lost'; }
    return Math.hypot(this.x - this.yard.goal.x, this.z - this.yard.goal.z) < SLIP.there ? 'won' : null;
  }
  private move(dt: number, { x, z, hurry }: Steer) {
    const l = Math.hypot(x, z); this.walking = l > 0; this.hurrying = l > 0 && hurry; if (!l) return;
    const v = (hurry ? SLIP.hurry : SLIP.walk) * dt / l, r = 0.35;
    this.yaw = yawTo(x, z);
    // One axis at a time, so you slide along whatever you walk into.
    const blocked = (px: number, pz: number) => this.yard.boxes.some(b => px > b.x0 - r && px < b.x1 + r && pz > b.z0 - r && pz < b.z1 + r);
    const nx = clamp(this.x + x * v, -SLIP.wide + r, SLIP.wide - r); if (!blocked(nx, this.z)) this.x = nx;
    const nz = clamp(this.z + z * v, -SLIP.long + r, -r); if (!blocked(this.x, nz)) this.z = nz;
  }
  /** One bottle, thrown the way you face, to turn heads. */
  toss(): boolean {
    if (!this.bottles) return false; this.bottles--;
    const dx = -Math.sin(this.yaw), dz = -Math.cos(this.yaw), d = Math.max(0, reach(this.yard.boxes, this.x, this.z, dx, dz, SLIP.bottle.throw) - 0.2);
    this.bottle = { x: clamp(this.x + dx * d, -SLIP.wide, SLIP.wide), z: clamp(this.z + dz * d, -SLIP.long, 0), from: { x: this.x, z: this.z }, t: 0 };
    this.cues.push('throw'); return true;
  }
}
