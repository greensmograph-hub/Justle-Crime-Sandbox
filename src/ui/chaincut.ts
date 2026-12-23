import './lockpick.css';
import { TONES } from './tone';
import type { MiniGame, Outcome } from '../game/minigame';
import { ChainRules, LINKS, SLIPS, WELD, type ChainSound } from '../game/chaincut';

const W = 336, H = 150, L = 48, R = 288, Y = 74;
/** Cutting the landlord's chain with bolt cutters. */
export class ChainCut implements MiniGame {
  readonly rules = new ChainRules(); private g!: CanvasRenderingContext2D; private note!: HTMLElement; private end = 0; private shake = 0;
  constructor(private place: string, private sound: (n: ChainSound) => void) {}
  mount(el: HTMLElement) {
    const make = (c: string, html: string) => { const e = document.createElement('div'); e.className = c; e.innerHTML = html; el.append(e); return e; };
    make('ui-title', '').textContent = this.place;
    const cv = document.createElement('canvas'); cv.width = W; cv.height = H; cv.className = 'lock-view'; cv.setAttribute('role', 'img'); cv.setAttribute('aria-label', 'Bolt cutters on a chain'); el.append(cv); this.g = cv.getContext('2d')!;
    this.note = make('lock-tries', '');
    make('ui-hint', 'Close the jaws on the bright weld, then pump the handles until the link snaps.');
    make('ui-hint', '<kbd>Click</kbd> or <kbd>Space</kbd> Bite, then tap fast &nbsp; <kbd>Esc</kbd> Give up');
    this.draw();
  }
  key(code: string, down: boolean) { if (down && (code === 'Space' || code === 'Mouse0')) this.rules.press(); }
  move() {}
  step(dt: number): Outcome | null {
    const r = this.rules; r.step(dt);
    for (const s of r.sounds.splice(0)) { this.sound(s); if (s === 'slip' || s === 'snap' || s === 'pin') this.shake = 1; }
    this.shake = Math.max(0, this.shake - dt * 3); this.draw();
    if (r.state === 'open') return null;
    return (this.end += dt) > 0.55 ? r.state : null;
  }
  private draw() {
    const { g, rules: r } = this, dx = this.shake ? Math.round(Math.sin(performance.now() / 18) * 4 * this.shake) : 0;
    const box = (c: string, x: number, y: number, w: number, h: number) => { g.fillStyle = c; g.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h)); };
    g.clearRect(0, 0, W, H); g.save(); g.translate(dx, 0);
    // The chain, and the links still to go.
    g.lineWidth = 5;
    for (let i = 0; i < 12; i++) { g.strokeStyle = i % 2 ? '#6d7076' : '#9a9da3'; g.strokeRect(4 + i * 28, i % 2 ? Y - 6 : Y - 11, 32, i % 2 ? 12 : 22); }
    for (let i = 0; i < LINKS; i++) box(i < r.cut ? TONES.cash : '#3c3c3c', W / 2 - 30 + i * 22, 8, 16, 8);
    if (r.state !== 'won') {
      const x = L + r.weld * (R - L), half = WELD * (R - L);
      box(TONES.goal, x - half, Y - 2, half * 2, 4);
      // Two jaws from above and below, closing as the pressure builds.
      const j = L + (r.biting ? r.weld : r.jaws) * (R - L), gap = r.biting ? 16 * (1 - r.pressure) : 26;
      for (const s of [-1, 1]) { g.fillStyle = '#c3352b'; g.beginPath(); g.moveTo(j, Y + s * gap); g.lineTo(j - 12, Y + s * (gap + 22)); g.lineTo(j + 12, Y + s * (gap + 22)); g.fill(); box('#5a5a5a', j - 4, s < 0 ? Y - gap - 56 : Y + gap + 22, 8, 34); }
      if (r.biting) { box('#0c0c0c', L, H - 12, R - L, 8); box(TONES.cash, L, H - 12, (R - L) * Math.min(1, r.pressure), 8); }
    }
    g.restore();
    const left = SLIPS - r.slips, text = r.state === 'won' ? 'The chain drops' : r.state === 'lost' ? 'The cutters slipped' : `Link ${r.cut + 1} of ${LINKS} · ${left} ${left === 1 ? 'miss' : 'misses'} left`;
    if (this.note.textContent !== text) { this.note.textContent = text; this.note.classList.toggle('cash', r.state === 'won'); this.note.classList.toggle('bad', r.state === 'lost' || left === 1); }
  }
}
