import type { Sfx } from '../audio';
import { clamp } from '../core/rng';

/** Difficulty tiers for Circuit Bypass, mirroring lockpicking GRADES. */
export interface BreakerGrade {
  name: string;
  switches: number;
  speed: number;
  /** Size of the safe green low-load window (0..1). */
  window: number;
  tries: number;
}

export const BREAKER_GRADES: Record<'cheap' | 'standard' | 'commercial' | 'highsec', BreakerGrade> = {
  cheap: { name: 'Old fuse panel', switches: 3, speed: 0.55, window: 0.42, tries: 3 },
  standard: { name: 'Building breaker', switches: 4, speed: 0.72, window: 0.35, tries: 3 },
  commercial: { name: 'Commercial switchgear', switches: 5, speed: 0.9, window: 0.29, tries: 3 },
  highsec: { name: 'High-security distribution panel', switches: 6, speed: 1.08, window: 0.24, tries: 2 },
};

const CIRCUIT_NAMES = ['LIGHTS', 'CAMERAS', 'FOB LOCKS', 'ALARMS', 'BACKUP', 'MAIN BUS'];

export interface BreakerSwitch {
  label: string;
  phase: number;
  rate: number;
  off: boolean;
}

/**
 * Circuit Bypass mini-game rules:
 * Each breaker carries an oscillating load wave. Flip every switch OFF while its load drops into the green safe zone.
 * Flipping during a spike trips a fault; running out of tries blows the breaker loudly!
 */
export class CircuitRules {
  readonly switches: BreakerSwitch[];
  readonly window: number;
  at = 0;
  strikes = 0;
  t = 0;
  state: 'open' | 'won' | 'lost' = 'open';
  sounds: Sfx[] = [];

  constructor(readonly grade: BreakerGrade, steady = 1, random: () => number = Math.random) {
    this.window = clamp(grade.window * clamp(steady, 0.6, 1.3), 0.16, 0.55);
    this.switches = Array.from({ length: grade.switches }, (_, i) => ({
      label: CIRCUIT_NAMES[i % CIRCUIT_NAMES.length],
      phase: random() * Math.PI * 2,
      rate: grade.speed * (0.85 + random() * 0.45),
      off: false,
    }));
  }

  /** Current normalized load (0 = calm/green, 1 = surge/red) on switch `i`. */
  load(i: number): number {
    const sw = this.switches[i];
    if (sw.off) return 0;
    return 0.5 + 0.5 * Math.sin(this.t * sw.rate * Math.PI * 2 + sw.phase);
  }

  safe(i: number): boolean {
    return !this.switches[i].off && this.load(i) <= this.window;
  }

  select(i: number) {
    if (this.state !== 'open') return;
    const n = clamp(i, 0, this.switches.length - 1);
    if (n !== this.at) { this.at = n; this.sounds.push('tick'); }
  }

  flip() {
    if (this.state !== 'open') return;
    const sw = this.switches[this.at];
    if (sw.off) return;
    if (this.safe(this.at)) {
      sw.off = true;
      if (this.switches.every(s => s.off)) { this.state = 'won'; this.sounds.push('unlock'); }
      else {
        this.sounds.push('pin');
        const next = this.switches.findIndex(s => !s.off);
        if (next >= 0) this.at = next;
      }
    } else {
      this.strikes++;
      if (this.strikes >= this.grade.tries) { this.state = 'lost'; this.sounds.push('snap'); }
      else this.sounds.push('slip');
    }
  }

  step(dt: number) {
    if (this.state !== 'open') return;
    this.t += dt;
  }
}
