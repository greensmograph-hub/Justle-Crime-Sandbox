import type { Sfx } from '../audio';

/**
 * The rules of the alarm keypad, without any drawing. The four keys of the code are worn, so which ones is no secret, only
 * their order. After each try the pad shows which places were right.
 */
export class KeypadRules {
  readonly code: number[]; readonly worn: number[]; entry: number[] = []; /** Past tries, with which places were right. */ past: { keys: number[]; right: boolean[] }[] = [];
  state: 'open' | 'won' | 'lost' = 'open'; sounds: Sfx[] = [];
  constructor(readonly tries: number, random: () => number = Math.random) {
    const all = [1, 2, 3, 4, 5, 6, 7, 8, 9]; for (let i = all.length - 1; i > 0; i--) { const j = Math.floor(random() * (i + 1)); [all[i], all[j]] = [all[j], all[i]]; }
    this.code = all.slice(0, 4); this.worn = [...this.code].sort((a, b) => a - b);
  }
  /** Keys already found to be right are filled in by themselves. */
  private fill() { for (;;) { const i = this.entry.length, hit = this.past.find(p => p.right[i]); if (i < 4 && hit) this.entry.push(hit.keys[i]); else return; } }
  type(n: number) {
    if (this.state !== 'open' || !this.worn.includes(n) || this.entry.includes(n)) return;
    this.fill(); if (this.entry.includes(n)) return; this.entry.push(n); this.sounds.push('tick'); this.fill();
    if (this.entry.length < 4) return;
    const right = this.entry.map((k, i) => k === this.code[i]); this.past.push({ keys: this.entry, right }); this.entry = [];
    if (right.every(Boolean)) { this.state = 'won'; this.sounds.push('unlock'); } else if (this.past.length >= this.tries) { this.state = 'lost'; this.sounds.push('snap'); } else this.sounds.push('slip');
  }
  erase() { if (this.state === 'open' && this.entry.pop() !== undefined) this.sounds.push('tick'); }
}
