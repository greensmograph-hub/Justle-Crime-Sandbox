import type { Sfx } from '../audio';
import { clamp } from '../core/rng';
import { Driver, Runner, STRIP, winner, type Lane, type Move } from '../sim/dragrace';
import { fresh, type Harm } from '../sim/damage';
import type { Tune } from '../sim/tune';
import { SPECS, type CarKind } from './carPhysics';
import type { Car, Mark, Puff } from './traffic';

/**
 * One race as it is played or watched: the lights, both cars and everything they throw up. It knows nothing of the city.
 * The rules of the driving are in src/sim/dragrace.ts, the picture in src/render/strip.ts and the window in src/ui/race.ts.
 */
export interface Side { name: string; lane: Lane; kind: CarKind; color: number; tune?: Tune; harm?: Harm; damage?: number; /** How a rider looks. */ look: number }
/** Meters between the middles of the two lanes, seconds to look at the end of it, and the most smoke and fire at once. */
export const LANES = 4.2, TAIL = 2.6;
const PUFFS = 90;
/** Who counts as close, in meters between them, and as a close finish. */
export const CLOSE = 6, PHOTO = 3;
/** What each thing sounds like. */
const NOISE: Partial<Record<Move, [Sfx, number]>> = { launch: ['screech', 1], spin: ['screech', 1.4], clean: ['shift', 1], early: ['shift', 0.6], late: ['shift', 0.7], boost: ['whoosh', 1], blown: ['crash', 1], foul: ['deny', 1] };
export const SAID: Record<Move, string> = { launch: 'Perfect start', bog: 'Bogged down', spin: 'Wheelspin', foul: 'Jumped the start', clean: 'Clean shift', early: 'Too early', late: 'Too late', boost: 'Boost', blown: 'The engine is gone', done: '' };
export class Drag {
  /** Seconds since the green light, below zero before it. */ t: number; readonly runs: [Runner, Runner]; readonly cars: [Car, Car]; private drivers: (Driver | null)[]; puffs: Puff[] = []; marks: Mark[] = [];
  /** Who has won, once somebody has, and since when. */ won: 0 | 1 | null = null; private since = 0; /** Shake of the view, and the kick of the last shift. */ shake = 0; kick = 0; /** How wild the crowd is, 0 to 1. */ roar = 0.15; /** The last thing the player did, and how long ago. */ said: { is: Move; ago: number } | null = null;
  sounds: [Sfx, number][] = []; clock = 0; private smoke = 0;
  /** It was won by next to nothing. */ photo = false;
  /** Noise the crowd and their cars are about to make, and in how many seconds. */ private cues: [number, Sfx, number][] = []; private half = false; private stretch = false; private lit = 0; /** Seconds the last amber burns, different every time. */ private wait: number;
  /** `mine` is whether the player drives the first car, or only looks on. */
  constructor(readonly sides: [Side, Side], readonly mine: boolean, private random: () => number = Math.random, steady = 1) {
    this.wait = STRIP.wait * (0.6 + random()); this.t = -(STRIP.lamps[0] + STRIP.lamps[1] * 2 + this.wait); this.runs = [new Runner(sides[0].lane.car, mine ? steady : 1), new Runner(sides[1].lane.car)]; const rng = { next: random };
    this.drivers = sides.map((s, i) => (i === 0 && mine ? null : new Driver(this.runs[i], s.lane.skill, rng))); this.cars = [carFor(sides[0], LANES / 2), carFor(sides[1], -LANES / 2)];
  }
  /** Ambers lit so far, up to 3, or 4 once it is green. */
  get lamps() { return this.t >= 0 ? 4 : clamp(Math.floor((this.t + this.wait) / STRIP.lamps[1]) + 3, 0, 3); }
  get done() { return this.won !== null && this.since > TAIL; }
  gas(down: boolean) { if (this.mine) this.runs[0].gas = down; }
  clutch() { if (this.mine && this.won === null) this.runs[0].clutch(this.t >= 0); }
  boost() { if (this.mine && this.won === null) this.runs[0].nitro(); }
  /** How the driving went, 0 to 1. */
  hands(i: 0 | 1 = 0) { const m = this.runs[i].marks; return m.length ? m.reduce((a, b) => a + b, 0) / m.length : 0; }
  /** How far apart they were, in words. */
  get by(): string { const [a, b] = this.runs; if (a.finish && b.finish) { const d = Math.abs(a.finish - b.finish); return d < 0.08 ? 'by a nose' : `by ${d.toFixed(2)} seconds`; } const n = Math.abs(a.x - b.x); return n > 6 ? `by ${Math.round(n)} meters` : 'by a car length'; }
  step(dt: number) {
    this.clock += dt; this.t += dt; if (this.said) this.said.ago += dt; this.shake = Math.max(0, this.shake - dt * 1.6); this.kick = Math.max(0, this.kick - dt * 3.5);
    if (this.lamps !== this.lit) { this.lit = this.lamps; this.sounds.push([this.lit === 4 ? 'done' : 'tick', 1]); if (this.lit === 4) this.start(); }
    // Short steps, so that a slow computer runs the same race.
    const n = Math.max(1, Math.ceil(dt / (1 / 120))), h = dt / n; for (let k = 0; k < n; k++) { const t = this.t - dt + h * (k + 1); this.runs.forEach((r, i) => { this.drivers[i]?.step(h, t); r.step(h, t); }); }
    this.runs.forEach((r, i) => { for (const m of r.news.splice(0)) this.heard(m, i); this.place(i, dt); });
    if (this.won === null) { this.won = winner(...this.runs); if (this.won !== null) this.finished(); else this.building(); } else this.since += dt;
    this.cues = this.cues.filter(q => (q[0] -= dt) > 0 || (this.sounds.push([q[1], q[2]]), false));
    // The crowd is quick to get loud and slow to settle.
    const want = this.mood(); this.roar += (want - this.roar) * Math.min(1, dt * (want > this.roar ? 2.5 : 0.6));
    for (const q of this.puffs) { q.age += dt; q.x += q.vx * dt; q.y += q.vy * dt; q.z += q.vz * dt; } this.puffs = this.puffs.filter(q => q.age < q.life);
  }
  /** Meters between the two cars. */
  get gap() { return Math.abs(this.runs[0].x - this.runs[1].x); }
  /** How far down the strip the leader is, 0 to 1. */
  get far() { return clamp(Math.max(this.runs[0].x, this.runs[1].x) / STRIP.long, 0, 1); }
  /** How loud the crowd wants to be: a hush for the lights, then louder all the way down, and louder still when it is close. */
  private mood() {
    if (this.won !== null) return this.photo ? 1 : 0.9;
    if (this.t <= 0) return 0.2 + 0.25 * Math.max(this.runs[0].revs, this.runs[1].revs);
    return 0.45 + 0.3 * this.far + (this.gap < CLOSE ? 0.25 * this.far : 0);
  }
  private start() {
    this.roar = 1; this.shake = Math.max(this.shake, 0.55); this.sounds.push(['cheer', 1.2]); this.cues.push([0.1, 'horn', 0.7], [0.45, 'horn', 0.45]);
    // Both sets of tires smoke off the line, however well they are handled.
    this.cars.forEach(c => { const s = SPECS[c.kind], side = s.bike ? 0 : s.wide / 2 - 0.15; for (const e of side ? [-1, 1] : [0]) for (let k = 0; k < 4; k++) this.puff(c.x + e * side, 0.1, c.z + s.back + 0.2 + k * 0.25, { size: 1.1 + k * 0.2, vz: 1.2 + k * 0.5, life: 1.5 }); });
  }
  private building() {
    if (!this.half && this.far > 0.5) { this.half = true; this.cues.push([0, 'horn', 0.4]); if (this.gap < CLOSE) this.cues.push([0.2, 'cheer', 0.6]); }
    if (!this.stretch && this.far > 0.74) { this.stretch = true; if (this.gap < CLOSE) { this.sounds.push(['cheer', 1]); this.cues.push([0.25, 'horn', 0.6], [0.7, 'horn', 0.5]); } }
    // Side by side at speed, everything rattles.
    if (this.gap < CLOSE && Math.min(this.runs[0].v, this.runs[1].v) > 30) this.shake = Math.max(this.shake, 0.18 + 0.2 * this.far);
  }
  private finished() {
    this.photo = this.gap < PHOTO && this.far > 0.9 && !this.runs.some(r => r.foul || r.blown); this.roar = 1; this.shake = Math.max(this.shake, this.photo ? 0.9 : 0.6); this.sounds.push(['cheer', 1.3]);
    this.cues.push([0.15, 'horn', 0.8], [0.5, 'horn', 0.6], [1.05, 'horn', 0.5], [0.9, 'cheer', this.photo ? 1.1 : 0.7]); if (this.photo) this.cues.push([0.35, 'whistle', 0.8]);
  }
  private puff(x: number, y: number, z: number, o: Partial<Puff>) { if (this.puffs.length < PUFFS) this.puffs.push({ x, y, z, vx: (this.random() - 0.5) * 1.4, vy: 0.5 + this.random() * 0.6, vz: 0, age: 0, life: 1.3, dark: false, ...o }); }
  private heard(m: Move, i: number) {
    const own = i === 0, s = NOISE[m]; if (s && (own || m === 'blown' || m === 'spin')) this.sounds.push([s[0], s[1] * (own ? 1 : 0.4)]);
    if (own && this.mine && m !== 'done') this.said = { is: m, ago: 0 }; if (!own) return;
    if (m === 'launch' || m === 'spin') this.shake = 1; if (m === 'clean' || m === 'late' || m === 'early') { this.kick = m === 'clean' ? 1 : 0.5; this.shake = Math.max(this.shake, 0.3); } if (m === 'boost') this.shake = 0.8; if (m === 'blown') this.shake = 1;
  }
  /** Moves the model to where the runner is, sits it back under power, and burns what there is to burn. */
  private place(i: number, dt: number) {
    const c = this.cars[i], r = this.runs[i], s = SPECS[c.kind], was = c.speed; c.z = -r.x; c.speed = r.v; c.vz = -r.v; c.turnF += (r.v / s.wheel) * dt; c.turnR += (Math.max(r.v, r.spin > 0 ? 22 : 0) / s.wheel) * dt; c.braking = r.over; c.skid = r.spin > 0 ? 1 : 0;
    const pull = clamp((r.v - was) / Math.max(dt, 1e-3), -9, 9), nose = s.bike ? (r.spin > 0 || (r.gear === 0 && r.out && !r.over) ? 0.1 : 0) : 0; c.pitch += ((pull / 9) * 0.05 + nose - c.pitch) * Math.min(1, dt * 7); if (!r.out) c.y = Math.sin(this.clock * (30 + r.revs * 60)) * 0.004 * r.revs;
    const back = c.z + s.len / 2, puff = (x: number, y: number, z: number, o: Partial<Puff>) => this.puff(x, y, z, o);
    if ((this.smoke -= dt) <= 0) {
      this.smoke = 0.035;
      this.runs.forEach((q, k) => {
        const o = this.cars[k], w = SPECS[o.kind], end = o.z + w.back, side = w.bike ? 0 : w.wide / 2 - 0.15;
        if (q.spin > 0) for (const e of side ? [-1, 1] : [0]) puff(o.x + e * side, 0.1, end + 0.3, { size: 1.5, vz: 1.8, life: 1.7 });
        // Brakes locking up past the line.
        if (q.over && q.v > 12) for (const e of side ? [-1, 1] : [0]) puff(o.x + e * side, 0.1, end + 0.2, { size: 0.9, vz: -q.v * 0.3, life: 0.9 });
        if (q.blown && q.v > 2) puff(o.x, 0.7, o.z - w.len * 0.35, { dark: true, size: 1.7, vz: -q.v * 0.6, life: 1.6 });
      });
    }
    if (r.boosting > 0) puff(c.x + (s.bike ? 0.2 : s.wide * 0.28), s.bike ? 0.42 : 0.32, back + 0.12, { kind: 'flame', size: 0.36 + this.random() * 0.2, vz: -r.v + 5, vy: 0, vx: 0, life: 0.13 });
    if (r.change > 0 && r.change > STRIP.quick - 0.05 && r.marks.at(-1) === 1) puff(c.x + (s.bike ? 0.2 : s.wide * 0.28), s.bike ? 0.42 : 0.32, back + 0.1, { kind: 'flame', size: 0.3, vz: -r.v, vy: 0, vx: 0, life: 0.09 });
  }
}
/** A car to look at, that belongs to no street. */
export function carFor(s: Pick<Side, 'kind' | 'color' | 'tune' | 'harm' | 'damage'>, x: number, z = 0, yaw = 0): Car {
  return { kind: s.kind, x, z, yaw, color: s.color, tune: s.tune, vx: 0, vz: 0, spin: 0, speed: 0, steer: 0, y: 0, pitch: 0, roll: 0, vy: 0, vp: 0, vr: 0, turnF: x, turnR: z, skid: 0, braking: false, reversing: false, damage: s.damage ?? 0, harm: s.harm ?? fresh(),
    mode: 'traffic', from: 0, to: 0, next: 0, leg: 0, stuck: 0, stolen: true, open: false, alarm: 0, knocked: false, dent: 0, hinges: null };
}
