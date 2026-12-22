import type { Sfx } from '../audio';
import { clamp } from '../core/rng';

/** The rules of the two bank games, without any drawing. `skill` is how steady the hands are, 1 being normal. */
export const MISTAKES = 3;
abstract class Work {
  strikes = 0; /** Seconds since the last mistake. */ slipped = 9; state: 'open' | 'won' | 'lost' = 'open'; sounds: Sfx[] = []; t = 0;
  protected strike(noise: Sfx) { this.strikes++; this.slipped = 0; if (this.strikes >= MISTAKES) { this.state = 'lost'; this.sounds.push('snap'); } else this.sounds.push(noise); }
  protected win() { this.state = 'won'; this.sounds.push('unlock'); }
  step(dt: number) { if (this.state !== 'open') return; this.t += dt; this.slipped += dt; this.tick(dt); }
  protected abstract tick(dt: number): void;
}

/** One wire of the alarm. Its test light goes dark for part of every beat. */
export interface Wire { beat: number; at: number; cut: boolean }
/** Every wire carries a test pulse. Cut each one while its light is dark. A live wire bites. */
export class AlarmWork extends Work {
  readonly wires: Wire[]; at = 0; readonly dark: number;
  constructor(skill = 1, random: () => number = Math.random) {
    super(); this.dark = clamp(0.4 * skill, 0.2, 0.5);
    this.wires = Array.from({ length: 5 }, () => ({ beat: 1.15 + random() * 0.9, at: random(), cut: false }));
  }
  lit(i: number) { const w = this.wires[i]; return !w.cut && (this.t / w.beat + w.at) % 1 > this.dark; }
  select(i: number) { const n = clamp(i, 0, this.wires.length - 1); if (n !== this.at && this.state === 'open') { this.at = n; this.sounds.push('tick'); } }
  cut() {
    const w = this.wires[this.at]; if (this.state !== 'open' || w.cut) return;
    if (this.lit(this.at)) { this.strike('slip'); return; }
    w.cut = true; if (this.wires.every(x => x.cut)) this.win(); else this.sounds.push('pin');
  }
  protected tick() { /* the lights run on `t` */ }
}

/** Depths, 0 to 1, where the bit comes through one plate and grabs the next. */
export const PLATES = [0.3, 0.63];
/** Push the drill while the bit is cool. It grabs as it comes through each plate, and has to be let go at once. */
export class DrillWork extends Work {
  depth = 0; heat = 0; push = false; /** Seconds the bit has been grabbing, or null. */ grab: number | null = null;
  readonly speed: number; readonly slack: number; private warm: number; private spent = false; private next = 0; private noise = 0;
  constructor(knows = false, skill = 1) { super(); this.speed = knows ? 0.17 : 0.135; this.slack = 0.6 * clamp(skill, 0.55, 1.3); this.warm = 0.36 / clamp(skill, 0.7, 1.3); }
  press(down: boolean) {
    if (this.state !== 'open' || down === this.push) return; this.push = down;
    if (down) return; this.spent = false; if (this.grab !== null) { this.grab = null; this.next++; this.sounds.push('pin'); }
  }
  private jam() { this.spent = true; this.grab = null; this.heat = Math.min(this.heat, 0.55); this.strike('slip'); }
  protected tick(dt: number) {
    if (!this.push || this.spent) { this.heat = Math.max(0, this.heat - dt * 0.6); return; }
    if ((this.noise -= dt) <= 0) { this.noise = 0.16; this.sounds.push('crank'); }
    this.heat += dt * this.warm;
    // A jam at a plate leaves the bit where it is, so the same plate grabs again.
    if (this.grab !== null) { if ((this.grab += dt) > this.slack) this.jam(); return; }
    this.depth = Math.min(1, this.depth + dt * this.speed);
    if (this.depth >= 1) { this.win(); return; }
    if (this.next < PLATES.length && this.depth >= PLATES[this.next]) { this.depth = PLATES[this.next]; this.grab = 0; this.sounds.push('tick'); }
    else if (this.heat >= 1) this.jam();
  }
}

/** Ways round the dial for each of the three numbers: 1 is right, -1 left. */
export const TURNS = [1, -1, 1] as const;
/** How far apart two numbers on a 100 dial are, the short way round. */
export const apart = (a: number, b: number) => { const d = Math.abs(a - b) % 100; return Math.min(d, 100 - d); };
/**
 * A safe's dial. Turn it the right way for each number and creep: the wheels click and the needle jumps as the number
 * comes up. Stop there and set it. A wrong set is a mistake, and nothing here makes a noise anyone outside can hear.
 */
export class SafeWork extends Work {
  pos = 0; stage = 0; /** What the fingers feel, 0 to 1. */ feel = 0; readonly code: number[]; readonly slack: number; readonly reach: number;
  private way = 0; private held = 0; private dir = 0;
  constructor(skill = 1, random: () => number = Math.random) {
    super(); this.slack = 2 * clamp(skill, 0.7, 1.3); this.reach = 13 * clamp(skill, 0.7, 1.3);
    const code: number[] = []; let at = 0; for (let i = 0; i < 3; i++) { at = (at + TURNS[i] * (22 + Math.floor(random() * 56)) + 100) % 100; code.push(at); } this.code = code;
  }
  /** A turning key goes down (1 or -1) or comes up (0). A tap moves one number. */
  hold(dir: -1 | 0 | 1) { if (this.state !== 'open' || dir === this.dir) return; this.dir = dir; this.held = 0; if (dir) this.turn(dir); }
  /** Turns by this much. `quick` hands feel very little. */
  turn(by: number, quick = false) {
    if (this.state !== 'open' || !by) return; const was = this.pos, want = TURNS[this.stage], target = this.code[this.stage];
    this.pos = (this.pos + by + 100) % 100; this.way = Math.sign(by);
    if (this.way !== want) { this.feel = 0; if (Math.floor(was / 4) !== Math.floor(this.pos / 4)) this.sounds.push('tick'); return; }
    const d = apart(this.pos, target), near = Math.max(0, 1 - d / this.reach) * (quick ? 0.3 : 1); this.feel = Math.max(this.feel, near * near);
    if (!quick && d <= this.slack && apart(was, target) > this.slack) this.sounds.push('pin'); else if (Math.floor(was / 4) !== Math.floor(this.pos / 4)) this.sounds.push('tick');
  }
  set() {
    if (this.state !== 'open') return;
    if (apart(this.pos, this.code[this.stage]) > this.slack) { this.strike('slip'); return; }
    this.feel = 0; if (++this.stage >= this.code.length) { this.stage = this.code.length - 1; this.done = true; this.win(); } else this.sounds.push('latch');
  }
  /** All three are in. */
  done = false;
  protected tick(dt: number) {
    this.feel = Math.max(0, this.feel - dt * 0.9);
    if (this.dir && (this.held += dt) > 0.3) { const fast = this.held > 1.4; this.turn(this.dir * dt * (fast ? 34 : 9), fast); }
  }
}
