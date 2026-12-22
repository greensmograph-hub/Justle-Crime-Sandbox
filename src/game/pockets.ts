import type { Sfx } from '../audio';
import { clamp } from '../core/rng';
import { FINDS, type Thing } from '../sim/street';
import type { Outcome } from './minigame';

export interface Slot { thing: Thing; /** Middle, 0 to 1 across the opening. */ x: number; /** Half its width. */ half: number; /** 0 resting, 1 out. */ lift: number; /** The hand has touched it, so the player knows what it is. */ felt: boolean; taken: boolean }
export interface Ease { /** 0 to 0.8, how much they have their guard up. */ wary: number; /** 1 rested, down to 0.6 worn out. */ steady: number; /** 0 to 1, practice. */ touch: number }
export type Mood = 'busy' | 'stir' | 'alert';
/**
 * The rules of picking a pocket, without any drawing. A hand feels along the opening and eases one thing out at a time. Things slip
 * sideways while they come up, so the hand has to stay with them. Now and then the mark stirs, then stops and takes notice, and
 * anything that moves while they do is felt. What is out is the player's; they can walk away whenever they like.
 */
export class PocketRules {
  readonly slots: Slot[]; hand = 0.5; /** 0 to 1. At 1 they feel it. */ notice: number; mood: Mood = 'busy'; state: 'open' | 'won' | 'lost' = 'open'; sounds: Sfx[] = []; /** Things that came out since anybody asked. */ out: Thing[] = [];
  holding = false; private on = -1; private drift = 0; private t = 0; private left: number; private dir = 0; private moved = 0; private spent = false;
  constructor(things: Thing[], readonly ease: Ease, private rand: () => number = Math.random) {
    this.notice = ease.wary * 0.3; this.left = 1.6 + rand();
    // Spread along the opening with random gaps, in random order.
    const mix = [...things]; for (let i = mix.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [mix[i], mix[j]] = [mix[j], mix[i]]; }
    const wide = mix.reduce((n, q) => n + FINDS[q.kind].wide, 0), k = Math.min(1, 0.9 / (wide || 1)), gaps = mix.map(() => 0.2 + rand()), sum = gaps.reduce((a, b) => a + b, 0.4), spare = 0.96 - wide * k; let x = 0.02;
    this.slots = mix.map((thing, i) => { const w = FINDS[thing.kind].wide * k; x += (gaps[i] / sum) * spare; const s = { thing, x: x + w / 2, half: w / 2, lift: 0, felt: false, taken: false }; x += w; return s; });
  }
  /** The thing under the hand, or -1. */
  get under() { return this.slots.findIndex(s => !s.taken && Math.abs(s.x - this.hand) <= s.half); }
  get lifting() { return this.holding && this.on >= 0 ? this.slots[this.on] : null; }
  slide(dx: number) { this.shift(dx * 0.0013); }
  nudge(dir: number) { this.dir = dir; }
  private shift(d: number) { if (this.state !== 'open') return; const was = this.hand; this.hand = clamp(was + d, 0.01, 0.99); this.moved += Math.abs(this.hand - was); }
  press(down: boolean) {
    if (this.state !== 'open' || down === this.holding) return;
    this.holding = down; this.on = -1; this.spent = false; if (!down) return;
    this.on = this.under; if (this.on >= 0) this.drift = (this.rand() - 0.5) * 0.12; else this.spent = true;
  }
  step(dt: number) {
    if (this.state !== 'open') return;
    this.t += dt; const { wary, steady, touch } = this.ease;
    if (this.dir) this.shift(this.dir * dt * (this.lifting ? 0.32 : 0.45));
    const i = this.under; if (i >= 0 && !this.slots[i].felt) { this.slots[i].felt = true; this.sounds.push('tick'); }
    // The mark: busy, then a stir that warns, then on their guard.
    if ((this.left -= dt) <= 0) {
      this.mood = this.mood === 'busy' ? 'stir' : this.mood === 'stir' ? 'alert' : 'busy';
      this.left = this.mood === 'busy' ? (2 + this.rand() * 2.2) * (1 - wary * 0.4) : this.mood === 'stir' ? (0.55 + touch * 0.2) * steady * (1 - wary * 0.25) : 0.9 + this.rand() * 0.7 + wary * 0.6;
      if (this.mood === 'stir') this.sounds.push('slip');
    }
    const s = this.lifting, alert = this.mood === 'alert'; let felt = this.moved * (alert ? 1.1 : 0.05); this.moved = 0;
    if (s) {
      const spec = FINDS[s.thing.kind];
      // It works its way sideways, more so in a tired hand.
      this.drift += (this.rand() - 0.5) * dt * 2.4; this.drift = clamp(this.drift, -0.16, 0.16); if (s.x < 0.06) this.drift = Math.abs(this.drift); else if (s.x > 0.94) this.drift = -Math.abs(this.drift);
      s.x = clamp(s.x + this.drift * dt * (1.5 - touch * 0.45) * (2.2 - 1.2 * steady), 0.02, 0.98); s.lift += dt / (spec.heft * (1.15 - touch * 0.3));
      felt += dt * (alert ? 0.75 : 0.08 * (1 + wary)) * spec.noise ** 0.5;
      if (Math.abs(s.x - this.hand) > s.half * 0.5 + 0.035 * steady) { s.lift = 0; this.holding = false; this.on = -1; this.sounds.push('drop'); felt += 0.13 * spec.noise; }
      else if (s.lift >= 1) { s.taken = true; s.lift = 1; this.holding = false; this.on = -1; this.out.push(s.thing); this.sounds.push('pickup'); }
    } else if (this.holding && this.spent) { this.spent = false; felt += 0.03; }
    for (const q of this.slots) if (q !== s && !q.taken && q.lift > 0) q.lift = Math.max(0, q.lift - dt * 0.35); // slides back down
    this.notice = Math.max(0, this.notice + felt + (alert || s ? 0 : -0.045 * dt));
    if (this.notice >= 1) { this.notice = 1; this.state = 'lost'; this.sounds.push('deny'); } else if (this.slots.every(q => q.taken)) { this.state = 'won'; this.sounds.push('done'); }
  }
  get outcome(): Outcome | null { return this.state === 'open' ? null : this.state; }
}
