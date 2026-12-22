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
