import type { Sfx } from '../audio';
import { clamp } from '../core/rng';

/** Difficulty tiers for Backroom CCTV Tape Degausser, mirroring lockpicking GRADES. */
export interface DvrGrade {
  name: string;
  /** Width of the magnetic sweet spot (0..1). */
  band: number;
  /** How fast the sweet spot drifts. */
  drift: number;
  /** Progress per second while erasing inside the sweet spot. */
  wipeRate: number;
  /** Tamper buildup per second while erasing outside the sweet spot. */
  tamperRate: number;
}

export const DVR_GRADES: Record<'vhs' | 'dual' | 'digital' | 'vault', DvrGrade> = {
  vhs: { name: 'VHS tape deck', band: 0.28, drift: 0.22, wipeRate: 0.34, tamperRate: 0.45 },
  dual: { name: 'Dual-reel CCTV recorder', band: 0.23, drift: 0.32, wipeRate: 0.29, tamperRate: 0.55 },
  digital: { name: 'Digital DVR unit', band: 0.18, drift: 0.42, wipeRate: 0.25, tamperRate: 0.68 },
  vault: { name: 'Encrypted security server', band: 0.14, drift: 0.52, wipeRate: 0.22, tamperRate: 0.8 },
};

/**
 * Tape Degausser mini-game rules:
 * Keep the magnetic wipe head (cursor) inside the drifting sweet spot while holding Space/Click to erase footage.
 * Holding outside the sweet spot builds tamper; maxing tamper trips a loud chirp!
 */
export class DegausserRules {
  cursor = 0.5;
  target = 0.5;
  vel = 0.22;
  progress = 0;
  tamper = 0;
  holding = false;
  moveDir = 0;
  readonly band: number;
  state: 'open' | 'won' | 'lost' = 'open';
  sounds: Sfx[] = [];
  private tickSfx = 0;
  private dirTimer = 0;

  constructor(readonly grade: DvrGrade, steady = 1, private random: () => number = Math.random) {
    this.band = clamp(grade.band * clamp(steady, 0.65, 1.3), 0.1, 0.4);
    this.vel = (random() < 0.5 ? -1 : 1) * grade.drift;
  }

  inBand(): boolean {
    return Math.abs(this.cursor - this.target) <= this.band / 2;
  }

  nudge(dx: number) {
    if (this.state !== 'open') return;
    this.cursor = clamp(this.cursor + dx, 0.05, 0.95);
  }

  step(dt: number) {
    if (this.state !== 'open') return;
    if (this.moveDir) this.cursor = clamp(this.cursor + this.moveDir * dt * 0.65, 0.05, 0.95);

    this.dirTimer -= dt;
    if (this.dirTimer <= 0) {
      this.dirTimer = 0.7 + this.random() * 1.1;
      const sign = this.random() < 0.5 ? -1 : 1;
      this.vel = sign * this.grade.drift * (0.75 + this.random() * 0.5);
    }
    this.target += this.vel * dt;
    const half = this.band / 2 + 0.04;
    if (this.target < half) { this.target = half; this.vel = Math.abs(this.vel); }
    if (this.target > 1 - half) { this.target = 1 - half; this.vel = -Math.abs(this.vel); }

    if (this.holding) {
      if (this.inBand()) {
        this.progress = Math.min(1, this.progress + dt * this.grade.wipeRate);
        this.tamper = Math.max(0, this.tamper - dt * 0.18);
        if ((this.tickSfx -= dt) <= 0) { this.tickSfx = 0.22; this.sounds.push('tick'); }
        if (this.progress >= 1) { this.state = 'won'; this.sounds.push('unlock'); }
      } else {
        this.tamper = Math.min(1, this.tamper + dt * this.grade.tamperRate);
        if ((this.tickSfx -= dt) <= 0) { this.tickSfx = 0.2; this.sounds.push('slip'); }
        if (this.tamper >= 1) { this.state = 'lost'; this.sounds.push('snap'); }
      }
    } else {
      this.tamper = Math.max(0, this.tamper - dt * 0.25);
    }
  }
}
