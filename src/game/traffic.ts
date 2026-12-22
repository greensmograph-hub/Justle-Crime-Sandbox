import { clamp, dist2, wrapAngle } from '../core/rng';
import { groundHeight } from '../world/city';
import { KINDS, SPECS, bounce, driveCar, road, sway, type CarKind, type Motion, type Pedals } from './carPhysics';
import { swing, trunk, turnHinges, type Hinge } from './carDoors';
import { joltCargo } from './cargo';
import type { Game } from './game';
import type { Ride } from '../sim/needs';

export interface Car extends Motion {
  /** Which of its kind's skins it wears. */ color: number; mode: 'parked' | 'traffic' | 'player' | /** Driven by somebody to a place of their choosing. */ 'route' | /** One of the crew is driving a route. */ 'crew'; /** The points still to drive through. */ path?: { x: number; z: number }[]; from: number; to: number; next: number; leg: 0 | 1; stuck: number;
  /** Running without its key. */ stolen: boolean; /** Somebody saw it being taken. */ seen?: boolean; /** The door lock has been beaten. */ open: boolean; /** Seconds of alarm left. */ alarm: number;
  /** Shoved, and sliding until it comes to rest. */ knocked: boolean; /** Seconds until the next hit counts. */ dent: number; /** Doors and trunk, while any of them is open. */ hinges: Hinge[] | null; /** Paid for, so it is nobody else's. */ bought?: boolean; /** Belongs to the crew: the id of a van in sim/routes.ts. */ crew?: number; /** Crates to draw in the back. */ boxes?: number;
}
/** Smoke and tyre marks, kept as plain numbers for the renderer. */
export interface Puff { x: number; y: number; z: number; vx: number; vy: number; vz: number; age: number; life: number; dark: boolean; /** Against the size of tyre smoke. */ size?: number }
export interface Mark { x: number; y: number; z: number; yaw: number; len: number; t: number }
const LANE = 2, PUFFS = 60, MARKS = 260;
/** Plain cars fill the streets; the rest turn up now and then. */
const MIX: CarKind[] = ['sedan', 'hatch', 'cruiser', 'wagon', 'sedan', 'coupe', 'hatch', 'taxi', 'van', 'cruiser', 'pickup', 'sedan', 'truck', 'wagon', 'hatch', 'offroad', 'cruiser', 'sedan', 'police', 'van', 'hatch', 'vintage', 'pickup', 'taxi', 'wagon', 'coupe', 'limo', 'sedan', 'icecream', 'cruiser', 'hatch', 'wreck', 'offroad', 'sedan', 'van', 'riot', 'wagon'];
const DRIVEN = MIX.filter(k => k !== 'wreck');
/** Longer than this a car needs a free space beside it to park. */
const LONG = 5.1;

/** Parked cars, traffic that keeps to its lane, and the car you are driving. */
export class Traffic {
  cars: Car[] = []; puffs: Puff[] = []; marks: Mark[] = []; clock = 0;
  private nextMark = 0; private lastMark: { x: number; z: number }[] = []; private puffAt = 0;
  constructor(private g: Game) {
    g.city.parked.forEach((s, i) => {
      let kind = MIX[(i * 5 + g.city.seed) % MIX.length]; if (SPECS[kind].len > LONG && g.city.parked.some(o => o !== s && dist2(o.x, o.z, s.x, s.z) < 64)) kind = 'sedan';
      this.cars.push(this.make(s.x, s.z, s.yaw, i * 7 + g.city.seed, kind));
    });
    // 22 drivers in a city of 7 by 7 blocks, and the same crowding at other sizes.
    const drivers = Math.round((22 * (g.city.roadX.length - 1) * (g.city.roadZ.length - 1)) / 49);
    for (let i = 0; i < drivers; i++) {
      const [a, b] = g.city.edges[Math.floor(Math.random() * g.city.edges.length)], flip = Math.random() < 0.5, c = this.make(0, 0, 0, i, DRIVEN[(i * 5 + g.city.seed) % DRIVEN.length]);
      Object.assign(c, { speed: 7, mode: 'traffic', from: flip ? a : b, to: flip ? b : a, leg: 1 });
      this.choose(c);
      const A = g.city.corners[c.from], B = g.city.corners[c.to], [ox, oz] = this.lane(c.from, c.to), t = 0.2 + Math.random() * 0.6;
      c.x = A.x + (B.x - A.x) * t + ox; c.z = A.z + (B.z - A.z) * t + oz; c.yaw = Math.atan2(-(B.x - A.x), -(B.z - A.z)); c.y = 0;
      this.cars.push(c);
    }
    const own = g.sim.state.x.needs.ride; if (own) { this.cars = this.cars.filter(c => c.mode !== 'parked' || dist2(c.x, c.z, own.x, own.z) > 20); this.mine(own, own); } // whoever used to park there finds somewhere else
    const s = g.sim.state.car; if (s) this.cars.push(Object.assign(this.make(s.x, s.z, s.yaw, s.color, KINDS[s.kind ?? 0] ?? 'sedan'), { stolen: true, open: true, damage: s.damage ?? 0, seen: !!s.seen }));
  }
  private make(x: number, z: number, yaw: number, color: number, kind: CarKind): Car {
    return { kind, x, z, yaw, color, vx: 0, vz: 0, spin: 0, speed: 0, steer: 0, y: groundHeight(this.g.city, x, z), pitch: 0, roll: 0, vy: 0, vp: 0, vr: 0, turnF: x, turnR: z, skid: 0, braking: false, reversing: false, damage: 0,
      mode: 'parked', from: 0, to: 0, next: 0, leg: 0, stuck: 0, stolen: false, open: false, alarm: 0, knocked: false, dent: 0, hinges: null };
  }
  /** The car the player paid for, if there is one. */
  bought() { return this.cars.find(c => c.bought); }
  private mine(r: Ride, at: { x: number; z: number; yaw: number }) { const c = Object.assign(this.make(at.x, at.z, at.yaw, r.color, r.kind as CarKind), { stolen: true, open: true, bought: true, damage: r.damage }); this.cars.push(c); return c; }
  /** The nearest parked car whose place at the kerb the player's own could take. */
  kerb(kind: string): Car | undefined {
    const p = this.g.player, old = this.bought(), space = (c: Car) => SPECS[kind as CarKind].len <= LONG || !this.cars.some(o => o !== c && o !== old && o.mode === 'parked' && dist2(o.x, o.z, c.x, c.z) < 64);
    return this.cars.filter(c => c.mode === 'parked' && !c.stolen && !c.open && !c.knocked && dist2(c.x, c.z, p.x, p.z) > 36).sort((a, b) => dist2(a.x, a.z, p.x, p.z) - dist2(b.x, b.z, p.x, p.z)).find(space);
  }
  /** Parks the player's own car in that place. */
  bring(r: Ride, spot: Car): Car { const old = this.bought(); this.cars = this.cars.filter(c => c !== spot && c !== old); return this.mine(r, spot); }
  /** Leaves a car by the kerb with its key in it, in the first gap from here along the street. */
  leave(x: number, z: number, yaw: number, kind: CarKind): Car {
    const fx = -Math.sin(yaw), fz = -Math.cos(yaw), room = SPECS[kind].len + 1; let at = 0;
    for (const t of [0, 5, -5, 10, -10, 15]) if (!this.cars.some(o => o.mode === 'parked' && dist2(o.x, o.z, x + fx * t, z + fz * t) < room * room)) { at = t; break; }
    const c = Object.assign(this.make(x + fx * at, z + fz * at, yaw, Math.floor(x + z) & 7, kind), { stolen: true, open: true }); this.cars.push(c); return c;
  }
  /** Puts a car at the kerb, or null when another one is in the way. */
  park(x: number, z: number, yaw: number, kind: CarKind, color = 0): Car | null { if (this.cars.some(o => o.mode !== 'traffic' && dist2(o.x, o.z, x, z) < 23)) return null; const c = this.make(x, z, yaw, color, kind); this.cars.push(c); return c; }
  private lane(a: number, b: number): [number, number] {
    const A = this.g.city.corners[a], B = this.g.city.corners[b], l = Math.hypot(B.x - A.x, B.z - A.z);
    return [(-(B.z - A.z) / l) * LANE, ((B.x - A.x) / l) * LANE];
  }
  private choose(c: Car) { const o = this.g.city.corners[c.to].adj.filter(n => n !== c.from); c.next = o[Math.floor(Math.random() * o.length)] ?? c.from; }

  update(dt: number) {
    const { city, player: p } = this.g; this.clock += dt;
    for (const c of this.cars) {
      if (c.dent > 0) c.dent -= dt;
      if (c.alarm > 0) { const was = c.alarm; c.alarm -= dt; const d = Math.sqrt(dist2(c.x, c.z, p.x, p.z)); if (Math.floor(was / 0.8) !== Math.floor(c.alarm / 0.8) && d < 60) this.g.sfx('horn', 1 - d / 62); }
      if (c.mode === 'player') continue;
      if (c.knocked) { this.slide(c, dt); continue; }
      if (c.mode === 'route') { this.driven(c, dt); continue; }
      if (c.mode !== 'traffic') continue;
      // Leg 1 runs down the block to the stop line; leg 0 crosses the junction into the next lane.
      const A = city.corners[c.from], B = city.corners[c.to], [ox, oz] = this.lane(c.from, c.to), l = Math.hypot(B.x - A.x, B.z - A.z), ux = (B.x - A.x) / l, uz = (B.z - A.z) / l;
      const tx = c.leg ? B.x - ux * 6 + ox : A.x + ux * 6 + ox, tz = c.leg ? B.z - uz * 6 + oz : A.z + uz * 6 + oz, dx = tx - c.x, dz = tz - c.z, d = Math.hypot(dx, dz);
      if (d < 1.2 || (c.leg && dx * ux + dz * uz < 0)) { if (c.leg) { c.from = c.to; c.to = c.next; c.leg = 0; this.choose(c); } else c.leg = 1; continue; }
      let want = c.leg ? 8.5 : 5;
      const s = SPECS[c.kind], close = dist2(c.x, c.z, p.x, p.z) < 90 * 90; if (close && this.blocked(c)) want = 0;
      c.stuck = want ? 0 : c.stuck + dt; if (c.stuck > 6) want = 3;
      const was = c.speed, turn = wrapAngle(Math.atan2(-dx, -dz) - c.yaw) * Math.min(1, dt * 4);
      c.speed += (want - c.speed) * Math.min(1, dt * (want < c.speed ? 5 : 1.5)); c.braking = want < c.speed - 0.5;
      c.yaw += turn; c.spin = turn / Math.max(dt, 1e-3);
      c.vx = (dx / d) * c.speed; c.vz = (dz / d) * c.speed; c.x += c.vx * dt; c.z += c.vz * dt;
      c.steer += (clamp((-c.spin * (s.front + s.back)) / Math.max(2, c.speed), -0.5, 0.5) - c.steer) * Math.min(1, dt * 8);
      c.turnF += (c.speed / s.wheel) * dt; c.turnR = c.turnF;
      if (close) { road.fill(0); sway(c, s, clamp((c.speed - was) / Math.max(dt, 1e-3), -8, 8), -c.spin * c.speed, dt); }
    }
    for (const q of this.puffs) { q.age += dt; q.x += q.vx * dt; q.y += q.vy * dt; q.z += q.vz * dt; }
    if (this.puffs.length && this.puffs[0].age > this.puffs[0].life) this.puffs = this.puffs.filter(q => q.age < q.life);
  }
  /** Somebody drives this car along the streets through these points, and parks at the last one. */
  send(c: Car, path: { x: number; z: number }[]) { c.mode = 'route'; c.path = path.slice(); c.stuck = 0; c.knocked = false; swing(c, () => true, false); }
  private driven(c: Car, dt: number) {
    const path = c.path!, p = this.g.player;
    while (path.length > 1 && dist2(c.x, c.z, path[0].x, path[0].z) < 6) path.shift();
    const dx = path[0].x - c.x, dz = path[0].z - c.z, d = Math.hypot(dx, dz);
    if (path.length === 1 && d < 0.4) { c.mode = 'parked'; c.path = undefined; c.speed = c.vx = c.vz = c.spin = c.steer = 0; c.braking = false; return; }
    let left = d; for (let i = 1; i < path.length; i++) left += Math.hypot(path[i].x - path[i - 1].x, path[i].z - path[i - 1].z);
    // Quick down the street, slow into a corner and gently to a stop.
    let want = Math.min(12, 1 + Math.sqrt(8 * left), path.length > 1 && d < 10 ? 5 : 12);
    const fx = -Math.sin(c.yaw), fz = -Math.cos(c.yaw), s = SPECS[c.kind];
    const blocked = (x: number, z: number, half: number) => { const rx = x - c.x, rz = z - c.z, f = rx * fx + rz * fz; return f > 0.5 && f < 6 && Math.abs(rx * fz - rz * fx) < half; };
    if (blocked(p.x, p.z, 1.4) || this.cars.some(o => o !== c && o.mode !== 'parked' && blocked(o.x, o.z, 1.4))) want = 0;
    c.stuck = want ? 0 : c.stuck + dt; if (c.stuck > 3) want = 3; // they don't wait long
    const was = c.speed, turn = wrapAngle(Math.atan2(-dx, -dz) - c.yaw) * Math.min(1, dt * 6), m = Math.min(d, c.speed * dt);
    c.speed += (want - c.speed) * Math.min(1, dt * (want < c.speed ? 5 : 1.8)); c.braking = want < was - 0.5;
    c.yaw += turn; c.spin = turn / Math.max(dt, 1e-3);
    c.vx = (dx / (d || 1)) * c.speed; c.vz = (dz / (d || 1)) * c.speed; c.x += (dx / (d || 1)) * m; c.z += (dz / (d || 1)) * m; c.y = groundHeight(this.g.city, c.x, c.z);
    c.turnF += (c.speed / s.wheel) * dt; c.turnR = c.turnF;
  }
  /** Somebody or something is right in front of this car. */
  blocked(c: Car) {
    const p = this.g.player, fx = -Math.sin(c.yaw), fz = -Math.cos(c.yaw), ahead = (x: number, z: number, half: number) => { const rx = x - c.x, rz = z - c.z, f = rx * fx + rz * fz; return f > 0.5 && f < 7.5 && Math.abs(rx * fz - rz * fx) < half; };
    return ahead(p.x, p.z, 1.6) || this.cars.some(o => o !== c && o.mode !== 'parked' && ahead(o.x, o.z, 1.5)) || this.g.crowd.list.some(a => a.mode !== 'down' && ahead(a.x, a.z, 1.2));
  }
  /** A car of the crew's, wherever it is. */
  crewCar(id: number, x: number, z: number, yaw: number, kind: CarKind, color: number): Car { const c = Object.assign(this.make(x, z, yaw, color, kind), { stolen: true, open: true, crew: id }); this.cars.push(c); return c; }
  /** Eases a crew car towards where the simulation has it. Returns how far off it still is. */
  follow(c: Car, x: number, z: number, dt: number): number {
    const s = SPECS[c.kind], dx = x - c.x, dz = z - c.z, d = Math.hypot(dx, dz), k = 1 - Math.exp(-dt * 2.6), was = c.speed;
    if (d > 30) { Object.assign(c, { x, z, speed: 0, vx: 0, vz: 0, y: groundHeight(this.g.city, x, z), pitch: 0, roll: 0 }); return 0; } // time was skipped
    // Rolling back a little is fine; otherwise the nose points where it goes.
    const v = (d * k) / Math.max(dt, 1e-3), turn = v > 0.5 ? wrapAngle(Math.atan2(-dx, -dz) - c.yaw) * Math.min(1, dt * 5) : 0;
    c.x += dx * k; c.z += dz * k; c.vx = (dx * k) / Math.max(dt, 1e-3); c.vz = (dz * k) / Math.max(dt, 1e-3); c.speed = v; c.yaw = wrapAngle(c.yaw + turn); c.spin = turn / Math.max(dt, 1e-3); c.braking = v < was - 0.03;
    c.steer += (clamp((-c.spin * (s.front + s.back)) / Math.max(2, v), -0.5, 0.5) - c.steer) * Math.min(1, dt * 8); c.turnF += (v / s.wheel) * dt; c.turnR = c.turnF;
    if (dist2(c.x, c.z, this.g.player.x, this.g.player.z) < 8100) { this.wheels(c); sway(c, s, clamp((v - was) / Math.max(dt, 1e-3), -6, 6), -c.spin * v, dt); if (c.damage > 0.55) this.trail(c, dt); }
    return d;
  }
  /** The first free place at the kerb, from here along the street. */
  gap(c: Car, x: number, z: number, yaw: number) {
    const fx = -Math.sin(yaw), fz = -Math.cos(yaw), own = SPECS[c.kind].len / 2;
    for (const t of [0, 6, -6, 12, -12, 18, -18, 24, -24]) { const at = { x: x + fx * t, z: z + fz * t }; if (!this.cars.some(o => o !== c && o.mode !== 'traffic' && dist2(o.x, o.z, at.x, at.z) < (own + SPECS[o.kind].len / 2 + 0.5) ** 2)) return at; }
    return { x, z };
  }
  /** Moves doors and trunks. Called with the picture, so they also move behind an open panel. */
  hinges(dt: number) {
    const p = this.g.player;
    for (const c of this.cars) if (c.hinges) turnHinges(c, dt, () => { const d = dist2(c.x, c.z, p.x, p.z); if (d < 400) this.g.sfx('door', 1 - Math.sqrt(d) / 21); });
  }
  /** A car nobody is steering: it slides, spins and stops. */
  private slide(c: Car, dt: number) {
    const s = SPECS[c.kind], sn = Math.sin(c.yaw), cs = Math.cos(c.yaw); let u = -c.vx * sn - c.vz * cs, w = c.vx * cs - c.vz * sn;
    const less = (v: number, by: number) => Math.sign(v) * Math.max(0, Math.abs(v) - by * dt), was = u; u = less(u, 5); w = less(w, 9);
    c.vx = -u * sn + w * cs; c.vz = -u * cs - w * sn; c.spin = less(c.spin, 4); c.speed = u;
    c.x += c.vx * dt; c.z += c.vz * dt; c.yaw += c.spin * dt; c.turnF += (u / s.wheel) * dt; c.turnR = c.turnF;
    for (const o of ends(c)) this.wall(c, o);
    this.wheels(c); sway(c, s, (u - was) / Math.max(dt, 1e-3), clamp(w, -8, 8), dt);
    if (Math.hypot(c.vx, c.vz) < 0.15 && Math.abs(c.spin) < 0.05 && Math.abs(c.vr) + Math.abs(c.vp) + Math.abs(c.vy) < 0.02) { c.knocked = false; c.vx = c.vz = c.spin = c.speed = 0; }
  }
  /** Finds the road under each wheel, so kerbs rock the body. */
  private wheels(c: Car) {
    const s = SPECS[c.kind], fx = -Math.sin(c.yaw), fz = -Math.cos(c.yaw), rx = -fz, rz = fx, half = s.wide / 2 - 0.15;
    [[s.front, -half], [s.front, half], [-s.back, -half], [-s.back, half]].forEach(([f, r], i) => { road[i] = groundHeight(this.g.city, c.x + fx * f + rx * r, c.z + fz * f + rz * r); });
  }
  /** Keeps one end of a car out of the walls. Returns how hard it hit. */
  private wall(c: Car, o: number): number {
    const r = SPECS[c.kind].wide / 2, fx = -Math.sin(c.yaw), fz = -Math.cos(c.yaw), q = { x: c.x + fx * o, z: c.z + fz * o }, bx = q.x, bz = q.z;
    if (!this.g.walls.resolve(q, r, 0)) return 0;
    const dx = q.x - bx, dz = q.z - bz, d = Math.hypot(dx, dz); if (d < 1e-6) return 0;
    c.x += dx; c.z += dz;
    return bounce(c, o, dx / d, dz / d);
  }
  /** One frame of the player's car. */
  drive(c: Car, pedals: Pedals, dt: number) {
    const g = this.g, s = SPECS[c.kind], n = Math.max(1, Math.ceil((Math.hypot(c.vx, c.vz) * dt) / 0.4));
    let hit = 0;
    this.wheels(c);
    for (let i = 0; i < n; i++) {
      driveCar(c, s, pedals, dt / n);
      for (const o of ends(c)) {
        hit = Math.max(hit, this.wall(c, o));
        for (const e of this.cars) {
          if (e === c || dist2(e.x, e.z, c.x, c.z) > 50) continue;
          const reach = s.wide / 2 + SPECS[e.kind].wide / 2;
          for (const oe of ends(e)) {
            const qx = c.x - Math.sin(c.yaw) * o, qz = c.z - Math.cos(c.yaw) * o, ex = e.x - Math.sin(e.yaw) * oe, ez = e.z - Math.cos(e.yaw) * oe, dx = qx - ex, dz = qz - ez, d = Math.hypot(dx, dz);
            if (d >= reach || d < 0.01) continue;
            const nx = dx / d, nz = dz / d, me = s.mass, it = SPECS[e.kind].mass, k = (reach - d) / (me + it), vx = c.vx, vz = c.vz;
            c.x += nx * k * it; c.z += nz * k * it; e.x -= nx * k * me; e.z -= nz * k * me;
            hit = Math.max(hit, bounce(c, o, nx, nz, e.vx, e.vz, it / (me + it))); bounce(e, oe, -nx, -nz, vx, vz, me / (me + it));
            e.knocked = true; if (!e.stolen && e.mode === 'parked' && hit > 4 && e.alarm <= 0) e.alarm = 9;
          }
        }
      }
    }
    if (hit > 3.5 && c.dent <= 0) {
      c.dent = 0.35; g.sfx('crash', clamp(hit / 13, 0.25, 1)); c.damage = Math.min(1, c.damage + (hit - 3.5) * 0.013 / s.mass);
      for (let i = 0; i < 4; i++) this.puff(c.x - Math.sin(c.yaw) * s.front, 0.6, c.z - Math.cos(c.yaw) * s.front, true, 0.5);
      if (hit > 10) swing(c, trunk, true, 5); // the lid flies up
      joltCargo(g, c, hit);
      if (hit > 12) g.hurtPlayer(Math.round((hit - 11) * 1.6));
    }
    this.trail(c, dt); this.runOver(c);
  }
  private runOver(c: Car) {
    const v = Math.hypot(c.vx, c.vz), s = SPECS[c.kind]; if (v < 3.5) return;
    const cs = Math.cos(c.yaw), sn = Math.sin(c.yaw);
    for (const a of this.g.crowd.list) {
      if (a.mode === 'down' || a.y > 1) continue;
      const dx = a.x - c.x, dz = a.z - c.z; if (dx * dx + dz * dz > 12 || dx * c.vx + dz * c.vz < 0) continue;
      if (Math.abs(dx * cs - dz * sn) < s.wide / 2 + 0.2 && Math.abs(dx * sn + dz * cs) < s.len / 2 + 0.25) { this.g.crowd.hurt(a, v * 7, true); c.vx *= 0.93; c.vz *= 0.93; this.g.sfx('hit'); }
    }
  }
  private puff(x: number, y: number, z: number, dark: boolean, life: number) {
    const r = () => Math.random() - 0.5;
    if (this.puffs.length >= PUFFS) this.puffs.shift();
    this.puffs.push({ x: x + r() * 0.3, y, z: z + r() * 0.3, vx: r() * 0.9, vy: 0.5 + Math.random() * 0.6, vz: r() * 0.9, age: 0, life: life * (0.8 + Math.random() * 0.4), dark });
  }
  /** A thin wisp off something cooking. */
  wisp(x: number, y: number, z: number) { this.puff(x, y, z, false, 1.6); const q = this.puffs[this.puffs.length - 1]; q.size = 0.3; q.vx *= 0.15; q.vz *= 0.15; q.vy *= 0.6; }
  /** Tyre smoke, black lines on the road, and steam from a wrecked engine. */
  private trail(c: Car, dt: number) {
    const s = SPECS[c.kind], fx = -Math.sin(c.yaw), fz = -Math.cos(c.yaw), half = s.wide / 2 - 0.15; this.puffAt -= dt;
    if (c.skid > 0.3) for (const side of [0, 1]) {
      const k = side ? half : -half, x = c.x - fx * s.back - fz * k, z = c.z - fz * s.back + fx * k, last = this.lastMark[side];
      if (this.puffAt <= 0 && c.skid > 0.45) this.puff(x, 0.2, z, false, 0.9);
      if (last) {
        const dx = x - last.x, dz = z - last.z, d = Math.hypot(dx, dz);
        if (d > 0.45) { if (d < 3) { this.marks[this.nextMark] = { x: (x + last.x) / 2, y: groundHeight(this.g.city, x, z) + 0.03, z: (z + last.z) / 2, yaw: Math.atan2(-dx, -dz), len: d + 0.08, t: this.clock }; this.nextMark = (this.nextMark + 1) % MARKS; } this.lastMark[side] = { x, z }; }
      } else this.lastMark[side] = { x, z };
    } else this.lastMark = [];
    if (c.damage > 0.55 && this.puffAt <= 0 && Math.random() < c.damage) this.puff(c.x + fx * s.front * 1.2, 0.95, c.z + fz * s.front * 1.2, c.damage > 0.85, 1.4);
    if (this.puffAt <= 0) this.puffAt = 0.05;
  }
}
/** Where a car's collision circles sit along its length. Long ones have a third in the middle. */
const ends = (c: Car): number[] => { const s = SPECS[c.kind], o = s.len / 2 - s.wide / 2; return s.len > 5.2 ? [o, -o, 0] : [o, -o]; };
