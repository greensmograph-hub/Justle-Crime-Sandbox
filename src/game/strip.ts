import { clamp } from '../core/rng';
import { Job } from './craftRules';

/** One thing to take off: where it is on the picture, 0 to 1, what has to be off first, and what it says when it isn't. */
export interface Piece { name: string; x: number; y: number; after: string[]; why: string }
const CAR: Piece[] = [
  { name: 'Hood', x: 0.21, y: 0.4, after: [], why: '' }, { name: 'Battery', x: 0.13, y: 0.56, after: ['Hood'], why: 'The hood is over it' }, { name: 'Engine', x: 0.27, y: 0.6, after: ['Hood', 'Battery', 'Exhaust'], why: 'It is still wired and bolted to the rest' },
  { name: 'Doors', x: 0.5, y: 0.56, after: [], why: '' }, { name: 'Seats', x: 0.6, y: 0.4, after: ['Doors'], why: 'They only come out through the doors' }, { name: 'Stereo', x: 0.41, y: 0.4, after: ['Battery'], why: 'The wires are still live' },
  { name: 'Exhaust', x: 0.68, y: 0.8, after: [], why: '' }, { name: 'Wheels', x: 0.82, y: 0.76, after: ['Exhaust', 'Engine'], why: 'It has to roll until the heavy parts are out' },
];
const BIKE: Piece[] = [
  { name: 'Seat', x: 0.62, y: 0.34, after: [], why: '' }, { name: 'Battery', x: 0.6, y: 0.55, after: ['Seat'], why: 'It sits under the seat' }, { name: 'Tank', x: 0.44, y: 0.36, after: ['Seat'], why: 'Its bolts are under the seat' },
  { name: 'Exhaust', x: 0.68, y: 0.76, after: [], why: '' }, { name: 'Engine', x: 0.46, y: 0.63, after: ['Battery', 'Tank', 'Exhaust'], why: 'Not with the tank, the battery and the exhaust on' }, { name: 'Wheels', x: 0.84, y: 0.7, after: ['Engine'], why: 'It falls over without them' },
];
/** Takes a car apart. Point at a part, hold to undo it and let go before the bolt shears. What is still in the way of it has to come off first. */
export class Strip extends Job {
  readonly pieces: Piece[]; /** How well each came off, 0 to 1. */ off = new Map<string, number>(); /** The one being undone, and how far. */ on: Piece | null = null; turn = 0; /** Times something was forced out of order, and what it said. */ wrong = 0; says = ''; /** Since the last slip. */ since = 9; readonly band: [number, number]; private click = 0;
  constructor(readonly bike: boolean, hand = 1, random: () => number = Math.random) { super(hand, random); this.pieces = bike ? BIKE : CAR; const half = 0.1 * (0.5 + hand / 2); this.band = [0.74 - half, 0.74 + half]; }
  get under(): Piece | null { let best: Piece | null = null, near = 0.2; for (const p of this.pieces) { if (this.off.has(p.name)) continue; const d = Math.hypot(this.x - p.x, (this.y - p.y) * 0.6); if (d < near) { near = d; best = p; } } return best; }
  free(p: Piece) { return p.after.every(n => this.off.has(n)); }
  /** 1 to 8 point at a part. */
  hit(code: string) { const p = /^Digit[1-8]$/.test(code) ? this.pieces[+code.slice(5) - 1] : undefined; if (!p || this.held || this.off.has(p.name)) return false; this.x = p.x; this.y = p.y; return true; }
  protected tap(down: boolean) {
    if (down) { const p = this.under; if (!p) return; if (!this.free(p)) { this.wrong++; this.since = 0; this.says = p.why; this.sounds.push('slip'); return; } this.says = ''; this.on = p; this.turn = 0; return; }
    if (this.on && this.turn > 0.12) this.pull(); this.on = null;
  }
  private pull() {
    const [a, b] = this.band, v = this.turn, miss = v < a ? (a - v) / 0.4 : v > b ? (v - b) / 0.14 : 0; this.off.set(this.on!.name, clamp(1 - miss, 0, 1)); this.on = null; this.turn = 0; this.sounds.push(miss < 0.5 ? 'pin' : 'ram');
    if (this.off.size === this.pieces.length) this.finish([...this.off.values()].reduce((n, q) => n + q, 0) / this.pieces.length - this.wrong * 0.1);
  }
  protected run(dt: number) { this.since += dt; if (!this.held || !this.on) return; this.turn += dt * 0.95; if ((this.click -= dt) <= 0) { this.click = 0.12; this.sounds.push('tick'); } if (this.turn >= 1) this.pull(); }
}
