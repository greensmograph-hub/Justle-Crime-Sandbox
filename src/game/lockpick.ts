import type { Lock } from '../world/interior';

/** How hard each lock is: pins, how fast a pin climbs, and how close to the line it has to be let go. */
export interface Grade { name: string; pins: number; speed: number; slack: number }
export const GRADES: Record<'easy' | 'plain' | 'good' | 'heavy' | 'high' | 'vault', Grade> = {
  easy: { name: 'Cheap padlock', pins: 3, speed: 0.5, slack: 0.075 }, plain: { name: 'Door lock', pins: 4, speed: 0.62, slack: 0.065 }, good: { name: 'Deadbolt', pins: 5, speed: 0.74, slack: 0.058 }, heavy: { name: 'Reinforced lock', pins: 6, speed: 0.8, slack: 0.054 }, high: { name: 'High security lock', pins: 7, speed: 0.86, slack: 0.048 }, vault: { name: 'Vault lock', pins: 6, speed: 0.86, slack: 0.05 },
};
export const gradeOf = (lock: Lock, unit: string): Grade => GRADES[lock.kind === 'vault' ? 'vault' : lock.kind !== 'unit' ? 'plain' : unit === 'lockup' ? 'easy' : ['loft', 'warehouse', 'penthouse', 'office'].includes(unit) ? 'good' : 'plain'];
/** The same lock under tired hands: the pins jump faster and there is less room to let go. */
export const shaky = (g: Grade, steady: number): Grade => (steady < 1 ? { ...g, speed: g.speed * (1.5 - steady / 2), slack: g.slack * steady } : g);

export interface Pin { /** How far it has to rise, 0 to 1. */ line: number; rise: number; set: boolean }
export type LockSound = 'tick' | 'pin' | 'slip' | 'snap' | 'unlock';
export const TRIES = 3;
/**
 * The rules of the lock game, without any drawing. One pin at a time binds. It climbs slowly while pushed, and sets if let
 * go at the line. The others spring straight up and mean nothing yet. Letting go too early or too late slips; a slip breaks the pick in use, and three slips end it.
 */
export class LockRules {
  readonly pins: Pin[]; at = 0; push = false; slips = 0; state: 'open' | 'won' | 'lost' = 'open'; sounds: LockSound[] = [];
  private order: number[]; private spent = false;
  /** `spare` is how many picks there are to break. Each slip takes one, and the game is over with the last. */
  constructor(readonly grade: Grade, random: () => number = Math.random, private spare = Infinity) {
    this.pins = Array.from({ length: grade.pins }, () => ({ line: 0.42 + random() * 0.42, rise: 0, set: false }));
    this.order = this.pins.map((_, i) => i); for (let i = this.order.length - 1; i > 0; i--) { const j = Math.floor(random() * (i + 1)); [this.order[i], this.order[j]] = [this.order[j], this.order[i]]; }
  }
  /** The pin that is stiff right now. */
  get binding() { return this.order.find(i => !this.pins[i].set) ?? -1; }
  select(i: number) { if (this.push || this.state !== 'open') return; const n = Math.max(0, Math.min(this.pins.length - 1, i)); if (n !== this.at) { this.at = n; this.sounds.push('tick'); } }
  press(down: boolean) {
    if (this.state !== 'open' || down === this.push) return;
    this.push = down; if (down) { this.spent = false; return; }
    const p = this.pins[this.at]; if (this.spent || p.set || this.at !== this.binding || p.rise < 0.12) return;
    if (Math.abs(p.rise - p.line) <= this.grade.slack) {
      p.set = true; p.rise = p.line; this.sounds.push('pin'); if (this.binding < 0) { this.state = 'won'; this.sounds.push('unlock'); }
    } else this.slip();
  }
  step(dt: number) {
    if (this.state !== 'open') return;
    this.pins.forEach((p, i) => {
      if (p.set) return;
      if (this.push && !this.spent && i === this.at) {
        const stiff = i === this.binding; p.rise = Math.min(1, p.rise + dt * (stiff ? this.grade.speed : 5));
        if (stiff && p.rise > p.line + this.grade.slack * 2.2) this.slip();
      } else p.rise = Math.max(0, p.rise - dt * 7);
    });
  }
  private slip() { this.spent = true; this.slips++; if (this.slips >= Math.min(TRIES, this.spare)) { this.state = 'lost'; this.sounds.push('snap'); } else this.sounds.push('slip'); }
}
