import { dist2, wrapAngle } from '../core/rng';
import { CAR_COLORS, type Pose } from '../render/dynamic';
import type { Game } from './game';

export interface Car extends Pose { speed: number; mode: 'parked' | 'traffic' | 'player'; from: number; to: number; next: number; leg: 0 | 1; stuck: number; stolen: boolean }
const LANE = 2;

/** Parked cars, traffic that keeps to its lane, and the car you are driving. */
export class Traffic {
  cars: Car[] = [];
  constructor(private g: Game) {
    g.city.parked.forEach((s, i) => this.cars.push({ ...s, color: CAR_COLORS[(i * 7 + g.city.seed) % CAR_COLORS.length], speed: 0, mode: 'parked', from: 0, to: 0, next: 0, leg: 0, stuck: 0, stolen: false }));
    for (let i = 0; i < 22; i++) {
      const [a, b] = g.city.edges[Math.floor(Math.random() * g.city.edges.length)], flip = Math.random() < 0.5, c: Car = { x: 0, z: 0, yaw: 0, color: CAR_COLORS[i % CAR_COLORS.length], speed: 7, mode: 'traffic', from: flip ? a : b, to: flip ? b : a, next: 0, leg: 1, stuck: 0, stolen: false };
      this.choose(c);
      const A = g.city.corners[c.from], B = g.city.corners[c.to], [ox, oz] = this.lane(c.from, c.to), t = 0.2 + Math.random() * 0.6;
      c.x = A.x + (B.x - A.x) * t + ox; c.z = A.z + (B.z - A.z) * t + oz; c.yaw = Math.atan2(-(B.x - A.x), -(B.z - A.z));
      this.cars.push(c);
    }
    const s = g.sim.state.car; if (s) this.cars.push({ ...s, speed: 0, mode: 'parked', from: 0, to: 0, next: 0, leg: 0, stuck: 0, stolen: true });
  }
  private lane(a: number, b: number): [number, number] {
    const A = this.g.city.corners[a], B = this.g.city.corners[b], l = Math.hypot(B.x - A.x, B.z - A.z);
    return [(-(B.z - A.z) / l) * LANE, ((B.x - A.x) / l) * LANE];
  }
  private choose(c: Car) { const o = this.g.city.corners[c.to].adj.filter(n => n !== c.from); c.next = o[Math.floor(Math.random() * o.length)] ?? c.from; }
  update(dt: number) {
    const { city, player: p } = this.g;
    for (const c of this.cars) {
      if (c.mode !== 'traffic') continue;
      // Leg 1 runs down the block to the stop line; leg 0 crosses the junction into the next lane.
      const A = city.corners[c.from], B = city.corners[c.to], [ox, oz] = this.lane(c.from, c.to), l = Math.hypot(B.x - A.x, B.z - A.z), ux = (B.x - A.x) / l, uz = (B.z - A.z) / l;
      const tx = c.leg ? B.x - ux * 6 + ox : A.x + ux * 6 + ox, tz = c.leg ? B.z - uz * 6 + oz : A.z + uz * 6 + oz, dx = tx - c.x, dz = tz - c.z, d = Math.hypot(dx, dz);
      if (d < 1.2 || (c.leg && dx * ux + dz * uz < 0)) { if (c.leg) { c.from = c.to; c.to = c.next; c.leg = 0; this.choose(c); } else c.leg = 1; continue; }
      let want = c.leg ? 8.5 : 5;
      const fx = -Math.sin(c.yaw), fz = -Math.cos(c.yaw);
      if (dist2(c.x, c.z, p.x, p.z) < 90 * 90) {
        const blocked = (x: number, z: number, half: number) => { const rx = x - c.x, rz = z - c.z, f = rx * fx + rz * fz; return f > 0.5 && f < 7.5 && Math.abs(rx * fz - rz * fx) < half; };
        if (blocked(p.x, p.z, 1.6) || this.cars.some(o => o !== c && o.mode !== 'parked' && blocked(o.x, o.z, 1.5)) || this.g.crowd.list.some(a => a.mode !== 'down' && blocked(a.x, a.z, 1.2))) want = 0;
      }
      c.stuck = want ? 0 : c.stuck + dt; if (c.stuck > 6) want = 3;
      c.speed += (want - c.speed) * Math.min(1, dt * (want < c.speed ? 5 : 1.5));
      c.yaw += wrapAngle(Math.atan2(-dx, -dz) - c.yaw) * Math.min(1, dt * 4);
      c.x += (dx / d) * c.speed * dt; c.z += (dz / d) * c.speed * dt;
    }
  }
  /** Arcade handling: grip fades with speed, the handbrake lets go of it. */
  drive(c: Car, throttle: number, steer: number, brake: boolean, dt: number) {
    const g = this.g;
    c.speed += throttle * (c.speed * throttle < 0 ? 22 : 9) * dt;
    c.speed *= Math.exp(-dt * (brake ? 2.6 : throttle ? 0.32 : 0.9));
    c.speed = Math.max(-7, Math.min(24, c.speed));
    c.yaw -= steer * Math.min(1, Math.abs(c.speed) / 5) * Math.sign(c.speed || 1) * (brake ? 2.5 : 1.75) * dt;
    const fx = -Math.sin(c.yaw), fz = -Math.cos(c.yaw);
    c.x += fx * c.speed * dt; c.z += fz * c.speed * dt;
    let bump = false;
    for (const o of [1.15, -1.15]) {
      const q = { x: c.x + fx * o, z: c.z + fz * o }, bx = q.x, bz = q.z;
      if (g.walls.resolve(q, 0.95, 0)) { c.x += q.x - bx; c.z += q.z - bz; bump = true; }
      for (const e of this.cars) {
        if (e === c) continue;
        const d = Math.hypot(q.x - e.x, q.z - e.z);
        if (d < 2.1 && d > 0.01) { const k = (2.1 - d) / d; c.x += (q.x - e.x) * k * 0.6; c.z += (q.z - e.z) * k * 0.6; e.x -= (q.x - e.x) * k * 0.4; e.z -= (q.z - e.z) * k * 0.4; bump = true; }
      }
    }
    if (bump) { const hit = Math.abs(c.speed); c.speed *= 0.55; if (hit > 9) { g.sfx('hit'); g.hurtPlayer(Math.round((hit - 8) * 0.9)); } }
    if (Math.abs(c.speed) > 4) for (const a of g.crowd.list) if (a.mode !== 'down' && dist2(a.x, a.z, c.x + fx * 1.4, c.z + fz * 1.4) < 1.7) g.crowd.hurt(a, Math.abs(c.speed) * 6, true);
  }
}
