export const LINKS = 3, SLIPS = 3, WELD = 0.09;
export type ChainSound = 'tick' | 'pin' | 'slip' | 'snap' | 'unlock';
/**
 * The rules of cutting a chain, without any drawing. The jaws sway along the link: close them on the weld, then work the
 * handles with quick presses until it snaps. Three links, and three misses lose your grip for good.
 */
export class ChainRules {
  cut = 0; slips = 0; t = 0; weld: number; biting = false; pressure = 0; state: 'open' | 'won' | 'lost' = 'open'; sounds: ChainSound[] = [];
  constructor(private random: () => number = Math.random) { this.weld = this.pick(); }
  private pick() { return 0.2 + this.random() * 0.6; }
  /** Where the jaws are along the link, 0 to 1. Each link sways a little faster. */
  get jaws() { const q = (this.t * (0.55 + this.cut * 0.15)) % 2; return q < 1 ? q : 2 - q; }
  press() {
    if (this.state !== 'open') return;
    if (!this.biting) {
      if (Math.abs(this.jaws - this.weld) <= WELD) { this.biting = true; this.pressure = 0.15; this.sounds.push('tick'); }
      else if (++this.slips >= SLIPS) { this.state = 'lost'; this.sounds.push('snap'); } else this.sounds.push('slip');
      return;
    }
    this.pressure += 0.17; this.sounds.push('tick');
    if (this.pressure < 1) return;
    this.biting = false; this.pressure = 0; this.weld = this.pick();
    if (++this.cut >= LINKS) { this.state = 'won'; this.sounds.push('unlock'); } else this.sounds.push('pin');
  }
  step(dt: number) {
    if (this.state !== 'open') return;
    if (this.biting) this.pressure = Math.max(0.05, this.pressure - dt * 0.4); else this.t += dt;
  }
}
