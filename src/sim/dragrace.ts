import { clamp, type Rng } from '../core/rng';

/**
 * A quarter mile, a quarter of a minute: two cars side by side from a standing start. This is only the driving, the same
 * for the player and for whoever is in the other lane. Who meets whom, and for what, is in src/sim/racing.ts.
 *
 * Hold the revs in the band, drop the clutch on green, change up just before the red, and use the one boost well.
 */
export interface Machine { /** m/s². */ power: number; /** m/s. */ top: number; grip: number; bike: boolean }
export const STRIP = {
  /** Meters. */ long: 400, /** How fast each gear goes, against the car's top speed. */ gears: [0.3, 0.5, 0.7, 0.88, 1.15], /** And how hard it pulls. */ pull: [1.12, 0.98, 0.85, 0.74, 0.64],
  /** The revs to hold before the start, and the slack to either side. */ hold: 0.62, slack: 0.08, /** The best place to change up. */ shift: [0.88, 0.985] as const,
  /** Seconds a clean change takes, and a rough one. */ quick: 0.16, slow: 0.62, /** m/s a clean change gives. */ kick: 0.45,
  /** Seconds of boost, and how much harder it pulls. */ boost: 2.4, extra: 0.42, /** Seconds of bouncing off the red line an engine takes before it goes. */ blow: 1.7,
  /** The lights: seconds until the first, between them, and about how long the green keeps everybody waiting. */ lamps: [1.4, 0.7] as const, wait: 0.8,
};
export type Move = 'launch' | 'bog' | 'spin' | 'foul' | 'clean' | 'early' | 'late' | 'boost' | 'blown' | 'done';
/** What a car has to race with. On the strip a big engine counts for less than out in the streets, so the driver decides more. */
export const machine = (s: Machine): Machine => ({ power: 8 * (s.power / 8) ** 0.42, top: 31 * (s.top / 31) ** 0.42, grip: s.grip, bike: s.bike });
/** One car on the strip. */
export class Runner {
  x = 0; v = 0; gear = 0; /** 0 to a little over 1, where the red starts. */ revs = 0.18; /** The pedal, which only matters before the start. */ gas = false;
  out = false; foul = false; blown = false; /** When it crossed the line, in seconds from the green light. */ finish = 0; /** Seconds of the current change, wheelspin and boost left. */ change = 0; spin = 0; boosting = 0; boosts = 1;
  /** How long it has bounced off the red line in all. */ strain = 0; /** How well the start went and every change, 0 to 1. */ marks: number[] = []; /** What has just happened, for sounds and for the crowd. */ news: Move[] = []; private bog = 0;
  /** `steady` below 1 is a tired pair of hands: the bands to hit are that much narrower. */
  constructor(readonly car: Machine, readonly steady = 1) {}
  /** Where the revs should be right now, before the start and at each change. */
  get band(): readonly [number, number] { const s = STRIP.slack * this.steady, [a, b] = STRIP.shift; return this.out ? [b - (b - a) * Math.min(1, this.steady), b] : [STRIP.hold - s, STRIP.hold + s]; }
  /** Drops the clutch the first time, and changes up from then on. `lit` is whether the light is green. */
  clutch(lit: boolean) {
    if (this.foul || this.blown || this.finish) return;
    if (!this.out) {
      this.out = true; if (!lit) { this.foul = true; this.news.push('foul'); return; }
      const off = this.revs - STRIP.hold, bad = Math.max(0, Math.abs(off) - STRIP.slack * this.steady), hot = off > 0;
      this.marks.push(clamp(1 - bad * 4, 0, 1)); if (bad && hot) { this.spin = clamp(bad * 7 * (15 / this.car.grip) ** 2, 0.25, 1.8); this.news.push('spin'); } else if (bad) { this.bog = clamp(bad * 4.5, 0.2, 1.4); this.news.push('bog'); } else this.news.push('launch');
      return;
    }
    if (this.change > 0 || this.gear >= STRIP.gears.length - 1) return;
    const [from, to] = this.band, r = this.revs, clean = r >= from && r <= to;
    this.marks.push(clean ? 1 : r > to ? 0.45 : clamp(1 - (from - r) * 3, 0, 0.9)); this.gear++; this.change = clean ? STRIP.quick : STRIP.slow; if (clean) this.v += STRIP.kick; this.news.push(clean ? 'clean' : r > to ? 'late' : 'early');
  }
  nitro() { if (!this.out || this.foul || this.blown || this.finish || !this.boosts) return; this.boosts--; this.boosting = STRIP.boost; if (!this.gear) this.spin = Math.max(this.spin, 0.9); this.news.push('boost'); }
  /** `t` is the time since the green light, below zero before it. */
  step(dt: number, t: number) {
    const { car } = this, S = STRIP;
    if (!this.out) { this.revs = clamp(this.revs + (this.gas ? 0.95 - this.revs * 0.35 : -0.85) * dt, 0.18, 1.03); return; }
    const geared = this.v / (car.top * S.gears[this.gear]); let a = 0;
    if (this.change > 0) this.change -= dt;
    else if (!this.foul && !this.blown && !this.finish) {
      const r = Math.max(geared, this.gear ? 0.2 : 0.42), full = r <= 0.85 ? 0.3 + (0.7 * r) / 0.85 : 1 - (r - 0.85) * 0.5; a = r >= 1 ? 0 : car.power * full * S.pull[this.gear];
      if (this.boosting > 0) a *= 1 + S.extra; if (this.spin > 0) a *= 0.42; if (this.bog > 0) a *= 0.45;
      if (r >= 1 && this.gear < S.gears.length - 1) { this.strain += dt; if (this.strain > S.blow) { this.blown = true; this.boosting = 0; this.news.push('blown'); } }
    }
    this.spin = Math.max(0, this.spin - dt); this.bog = Math.max(0, this.bog - dt); this.boosting = Math.max(0, this.boosting - dt);
    a -= 0.5 * car.power * (this.v / car.top) ** 2 + (this.foul || this.blown || this.finish ? 4.5 : 0);
    const was = this.x; this.v = Math.max(0, this.v + a * dt); this.x += this.v * dt;
    // The needle bounces on the red line, and jumps while the wheels spin.
    const want = this.spin > 0 ? Math.max(0.9, geared) : geared; this.revs += (clamp(want, 0.18, 1.04) - this.revs) * Math.min(1, dt * (this.spin > 0 ? 9 : 16));
    if (!this.finish && !this.foul && this.x >= S.long) { this.finish = t - (this.x - S.long) / Math.max(1, this.v); if (this.x === was) this.finish = t; this.news.push('done'); }
  }
  /** Whether it is out of the race, or over the line. */
  get over() { return this.foul || this.blown || this.finish > 0; }
}

/** Somebody else at the wheel. Skill runs from 0 to 1: how fast they are off the line, how near the red they change, and how rarely they jump the start. */
export class Driver {
  private react: number; private aim: number[]; private hold: number; private at: number; private jump: number; private held = 0;
  constructor(readonly r: Runner, readonly skill: number, rng: Pick<Rng, 'next'>) {
    const loose = 1 - clamp(skill, 0, 1), dice = () => rng.next() * 2 - 1;
    this.react = 0.15 + 0.5 * loose * (0.5 + 0.5 * rng.next()); this.hold = STRIP.hold + dice() * (0.05 + 0.3 * loose);
    this.aim = STRIP.gears.map(() => 0.945 + dice() * 0.03 - loose * 0.25 * rng.next() + loose * 0.13 * rng.next()); this.at = skill > 0.35 ? (rng.next() < skill ? 2 : 1) : Math.floor(rng.next() * 5);
    this.jump = rng.next() < 0.05 * loose ? -0.1 : 9;
  }
  step(dt: number, t: number) {
    const { r } = this; if (!r.out) { r.gas = r.revs < this.hold; if (t >= this.react || t >= this.jump) r.clutch(t >= 0); return; }
    if (r.over || r.change > 0) return; const aim = this.aim[r.gear]; this.held = r.revs > 0.985 ? this.held + dt : 0;
    if (r.gear === this.at && r.boosts && r.revs > 0.3 && r.spin <= 0) r.nitro();
    if (r.gear < STRIP.gears.length - 1 && (aim < 0.985 ? r.revs >= aim : this.held > (aim - 0.985) * 6)) r.clutch(true);
  }
}

/** Who won: the first over the line, or whoever was still in it. Null while it runs. */
export function winner(a: Runner, b: Runner): 0 | 1 | null {
  if (a.foul && !b.foul) return 1; if (b.foul && !a.foul) return 0; if (a.foul) return 0;
  if (a.finish && b.finish) return a.finish <= b.finish ? 0 : 1;
  if (a.finish) return 0; if (b.finish) return 1; if (a.blown && b.blown) return a.x >= b.x ? 0 : 1; return null;
}
export interface Lane { car: Machine; skill: number }
/** The whole race at once, for the ones nobody watches. */
export function runRace(a: Lane, b: Lane, rng: Pick<Rng, 'next'>, dt = 1 / 30) {
  const x = new Runner(a.car), y = new Runner(b.car), p = new Driver(x, a.skill, rng), q = new Driver(y, b.skill, rng); let won: 0 | 1 | null = null;
  for (let t = -1.2; t < 45 && won === null; t += dt) { p.step(dt, t); q.step(dt, t); x.step(dt, t); y.step(dt, t); won = winner(x, y); }
  return { won: won ?? 0, a: x, b: y };
}
/** Seconds a car takes over the strip with somebody of this skill in it, on an ordinary run. */
export function timeOf(car: Machine, skill: number): number {
  const r = new Runner(car), even = { next: () => 0.5 }, d = new Driver(r, skill, even); let t = -1.2;
  for (; t < 45 && !r.finish && !r.blown; t += 1 / 30) { d.step(1 / 30, t); r.step(1 / 30, t); }
  return r.finish || 45;
}
