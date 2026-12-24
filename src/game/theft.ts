import type { Sfx } from '../audio';
import { clamp } from '../core/rng';
import type { Outcome } from './minigame';

/** The rules of stealing a car, apart from how they are drawn: a slim jim for the door, then the wires under the dash. */
export abstract class Job {
  strikes = 0; /** Seconds since the last mistake. */ slipped = 9; /** To be played by whoever shows this. */ sounds: Sfx[] = []; protected over: Outcome | null = null; private wait = 0;
  protected held = false;
  /** Three mistakes set the alarm off. */
  protected strike(noise: Sfx) { this.strikes++; this.slipped = 0; this.sounds.push(noise); if (this.strikes >= 3) this.finish('lost', 0.5); }
  protected finish(o: Outcome, wait: number) { if (!this.over) { this.over = o; this.wait = wait; } }
  get done() { return this.over; }
  step(dt: number): Outcome | null { this.slipped += dt; if (this.over) return (this.wait -= dt) <= 0 ? this.over : null; this.tick(dt); return null; }
  /** Space and the left button are the same hold. */
  press(down: boolean) { if (this.over || down === this.held) return; this.held = down; this.hold(down); }
  protected abstract tick(dt: number): void;
  protected abstract hold(down: boolean): void;
  /** Mouse travel in pixels. */ abstract slide(dx: number): void;
  /** One step left or right on the keys, or 0 once let go. */ abstract nudge(dir: number): void;
}

/** Slide the rod along the bottom of the window until it trembles on the lock link, then pull up. */
export class SlimJim extends Job {
  /** 0 to 1 along the door. */ rod = 0.5; readonly link: number; readonly tight: number; /** 0 to 1, how far the link has lifted. */ lift = 0; /** 0 to 1, how close the rod feels. */ feel = 0;
  private dir = 0; private caught = false; private rub = 0;
  constructor(lock: number, rand: () => number = Math.random, steady = 1) {
    super(); this.tight = (0.034 - lock * 0.016) * steady;
    const x = 0.06 + rand() * 0.6; this.link = x > 0.36 ? x + 0.22 : x; // never where the rod starts
  }
  slide(dx: number) { if (!this.held) this.shift(dx * 0.0011); }
  nudge(dir: number) { this.dir = dir; }
  private shift(d: number) {
    this.rod = clamp(this.rod + d, 0, 1); this.rub += Math.abs(d);
    if (this.rub > 0.09) { this.rub = 0; if (this.feel > 0.05) this.sounds.push('step'); }
  }
  protected hold(down: boolean) {
    if (down) this.caught = Math.abs(this.rod - this.link) < this.tight;
    else if (this.lift > 0) { if (!this.caught && this.lift > 0.3) this.strike('deny'); this.lift = 0; }
  }
  protected tick(dt: number) {
    if (!this.held && this.dir) this.shift(this.dir * dt * 0.17);
    this.feel = Math.exp(-(((this.rod - this.link) / (this.tight * 2.6)) ** 2));
    if (!this.held) return;
    this.lift += dt * (this.caught ? 1.7 : 2.4);
    if (this.caught && this.lift >= 1) { this.lift = 1; this.sounds.push('done'); this.finish('won', 0.35); }
    else if (!this.caught && this.lift >= 0.45) { this.lift = 0; this.held = false; this.strike('drop'); }
  }
}

export const LEADS = ['Battery', 'Ignition', 'Horn', 'Lights', 'Radio', 'Wipers'] as const;
/** Follow the battery and ignition leads down through the tangle, strip those two, then crank the engine until it catches. */
export class WireUp extends Job {
  /** ends[i] is the lead that comes out at place i along the bottom. */ readonly ends: number[]; at = 0; /** Places already joined. */ joined: number[] = []; /** The place just got wrong. */ wrong = -1;
  /** 0 to 1 on the rev gauge. */ revs = 0; readonly zone: [number, number];
  private pull = 0; private turn = 0;
  constructor(lock: number, rand: () => number = Math.random, steady = 1) {
    super(); this.ends = LEADS.slice(0, lock < 0.5 ? 5 : 6).map((_, i) => i);
    do for (let i = this.ends.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [this.ends[i], this.ends[j]] = [this.ends[j], this.ends[i]]; } while (this.ends[0] === 0 && this.ends[1] === 1);
    const from = 0.52 + rand() * 0.18; this.zone = [from, from + (0.2 - lock * 0.09) * steady];
  }
  get cranking() { return this.joined.length > 1; }
  get turning() { return this.held && this.cranking; }
  slide(dx: number) { this.pull += dx; if (Math.abs(this.pull) > 55) { this.nudge(Math.sign(this.pull)); this.pull = 0; } }
  nudge(dir: number) { if (dir && !this.cranking && !this.over) this.at = clamp(this.at + dir, 0, this.ends.length - 1); }
  protected hold(down: boolean) {
    if (this.cranking) { if (!down && this.revs >= this.zone[0] && this.revs <= this.zone[1]) { this.sounds.push('done'); this.finish('won', 0.45); } this.turn = 0; return; }
    if (!down || this.joined.includes(this.at)) return;
    const lead = this.ends[this.at];
    if (lead < 2) { this.joined.push(this.at); this.sounds.push('pickup'); if (this.cranking) this.held = false; } else { this.wrong = this.at; this.strike(lead === 2 ? 'horn' : 'deny'); }
  }
  protected tick(dt: number) {
    if (!this.cranking) return;
    if (!this.held) { this.revs = Math.max(0, this.revs - dt * 0.9); return; }
    this.revs += dt * (0.28 + this.revs * 0.75);
    if ((this.turn -= dt) <= 0) { this.turn = 0.32; this.sounds.push('crank'); }
    if (this.revs >= 1) { this.revs = 0; this.held = false; this.strike('deny'); } // flooded
  }
}

/**
 * A fob scanner, for anything that opens by key fob. Turn the dial until the signal peaks and hold to copy the code.
 * The code rolls after each part, so the dial has to find it again.
 */
export class Scan extends Job {
  /** 0 to 1 across the band. */ dial = 0.5; /** Parts of the code still needed, and those copied. */ readonly need: number; got = 0; /** 0 to 1 through the part being copied. */ copy = 0; /** 0 to 1, how strong the signal is here. */ signal = 0; at = 0;
  readonly tight: number; private dir = 0; private off = 0;
  constructor(lock: number, private rand: () => number = Math.random, steady = 1) {
    super(); this.need = lock < 0.7 ? 2 : 3; this.tight = (0.045 - lock * 0.02) * steady; this.roll();
  }
  /** The code moves to another part of the band, well away from the dial. */
  protected roll() { const x = 0.05 + this.rand() * 0.5; this.at = Math.abs(x - this.dial) < 0.2 ? x + 0.4 : x; }
  slide(dx: number) { if (!this.held) this.shift(dx * 0.0011); }
  nudge(dir: number) { this.dir = dir; }
  private shift(d: number) { this.dial = clamp(this.dial + d, 0, 1); }
  protected hold(down: boolean) { if (!down) this.copy = this.off = 0; }
  protected tick(dt: number) {
    if (!this.held && this.dir) this.shift(this.dir * dt * 0.2);
    this.signal = Math.exp(-(((this.dial - this.at) / (this.tight * 2.6)) ** 2));
    if (!this.held) return;
    if (Math.abs(this.dial - this.at) >= this.tight) { if ((this.off += dt) >= 0.4) { this.held = false; this.copy = this.off = 0; this.strike('deny'); } return; }
    if ((this.copy += dt / 1.1) < 1) return;
    this.held = false; this.copy = this.off = 0;
    if (++this.got >= this.need) { this.sounds.push('done'); this.finish('won', 0.45); } else { this.sounds.push('pickup'); this.roll(); }
  }
}

/** Feeling for a tracker with the same scanner, before it calls home. The signal is weaker, and the clock is running. */
export class Sweep extends Scan {
  static readonly TIME = 16; left = Sweep.TIME;
  constructor(lock: number, rand: () => number = Math.random, steady = 1) { super(lock, rand, steady); }
  protected tick(dt: number) { this.left = Math.max(0, this.left - dt); if (!this.left) { this.sounds.push('alert'); this.finish('lost', 0.5); return; } super.tick(dt); }
}
