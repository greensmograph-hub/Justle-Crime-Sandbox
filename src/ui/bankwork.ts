import type { Sfx } from '../audio';
import { AlarmWork, DrillWork, MISTAKES, PLATES } from '../game/bankwork';
import type { MiniGame, Outcome } from '../game/minigame';
import { TONES } from './tone';

const W = 520, H = 200, INK = '#fff', DIM = 'rgba(255,255,255,.5)', FAINT = 'rgba(255,255,255,.18)';
/** Draws the alarm cabinet and the drill, and passes the mouse and keys on. Sits at the bottom of the screen, so the room stays in view. */
export class BankWork implements MiniGame {
  private g!: CanvasRenderingContext2D; private slips!: HTMLElement; private hint!: HTMLElement; private said = ''; private t = 0; private end = 0; private drift = 0; private quit = false;
  constructor(readonly job: AlarmWork | DrillWork, private title: string, private play: (n: Sfx) => void) {}
  mount(el: HTMLElement) {
    const cv = document.createElement('canvas'), k = Math.min(2, devicePixelRatio || 1);
    el.innerHTML = '<div class="theft"><div class="ui-title"></div><div class="slips"></div><div class="ui-hint"></div></div>'; el.querySelector('.ui-title')!.textContent = this.title;
    cv.width = W * k; cv.height = H * k; cv.style.aspectRatio = `${W} / ${H}`; cv.setAttribute('aria-hidden', 'true'); this.g = cv.getContext('2d')!; this.g.scale(k, k);
    this.slips = el.querySelector('.slips')!; this.hint = el.querySelector('.ui-hint')!; this.hint.before(cv); this.draw();
  }
  key(code: string, down: boolean) {
    const j = this.job, dir = code === 'KeyA' || code === 'ArrowLeft' ? -1 : code === 'KeyD' || code === 'ArrowRight' ? 1 : 0, act = code === 'Space' || code === 'Mouse0';
    if (code === 'KeyE') { this.quit = down; return; }
    if (j instanceof DrillWork) { if (act) j.press(down); } else if (down) { if (dir) j.select(j.at + dir); else if (act) j.cut(); }
  }
  move(dx: number) { const j = this.job; if (!(j instanceof AlarmWork)) return; this.drift += dx; if (Math.abs(this.drift) > 55) { j.select(j.at + Math.sign(this.drift)); this.drift = 0; } }
  step(dt: number): Outcome | null {
    const j = this.job; this.t += dt; j.step(dt); for (const s of j.sounds.splice(0)) this.play(s); this.draw();
    if (this.quit && j.state === 'open') return 'quit';
    return j.state === 'open' ? null : (this.end += dt) > 0.5 ? j.state : null;
  }
  private text(s: string, x: number, y: number, c = INK) { const { g } = this; g.font = '20px "Jersey 10", sans-serif'; g.textAlign = 'center'; g.fillStyle = c; g.fillText(s, x, y); }
  private draw() {
    const { job: j, g } = this, shake = j.slipped < 0.3 ? Math.sin(this.t * 90) * 4 : 0; g.clearRect(0, 0, W, H); g.save(); g.translate(shake, 0);
    if (j instanceof AlarmWork) this.wires(j); else this.drill(j); g.restore();
    const hint = j.state === 'won' ? (j instanceof AlarmWork ? 'The line is dead' : 'It gives') : j.state === 'lost' ? (j instanceof AlarmWork ? 'The alarm!' : 'The bit snapped')
      : (j instanceof AlarmWork ? '<kbd>A</kbd><kbd>D</kbd> or mouse: choose a wire. <kbd>Space</kbd> cut it while its light is off' : j.grab !== null ? '<b>It is grabbing. Let go!</b>' : '<kbd>Space</kbd> or click, hold: drill. Let it cool, and let go when it grabs') + '. <kbd>E</kbd> stop';
    const key = `${hint}|${j.strikes}`; if (key === this.said) return; this.said = key;
    this.hint.innerHTML = hint; this.hint.className = `ui-hint${j.state === 'won' ? ' says cash' : j.state === 'lost' ? ' says bad' : ''}`;
    this.slips.innerHTML = Array.from({ length: MISTAKES }, (_, i) => `<i class="${i < j.strikes ? 'gone' : ''}"></i>`).join(''); this.slips.title = `${MISTAKES - j.strikes} tries left`;
  }
  private wires(j: AlarmWork) {
    const { g } = this, n = j.wires.length, X = (i: number) => 60 + (i * (W - 120)) / (n - 1);
    g.fillStyle = 'rgba(0,0,0,.45)'; g.fillRect(14, 8, W - 28, 184); g.strokeStyle = FAINT; g.lineWidth = 2; g.strokeRect(14, 8, W - 28, 184);
    j.wires.forEach((w, i) => {
      const x = X(i), on = j.lit(i), hot = i === j.at, line = (y0: number, y1: number) => { g.beginPath(); g.moveTo(x, y0); g.lineTo(x, y1); g.stroke(); };
      g.lineCap = 'butt'; g.strokeStyle = w.cut ? DIM : on ? TONES.bad : INK; g.lineWidth = 6; if (w.cut) { line(64, 100); line(122, 172); } else line(64, 172);
      // A lit lamp is a filled square, a dark one is hollow, so it reads without colour.
      g.lineWidth = 3; g.strokeStyle = w.cut ? TONES.cash : on ? TONES.bad : DIM; g.strokeRect(x - 13, 26, 26, 26); if (on) { g.fillStyle = TONES.bad; g.fillRect(x - 9, 30, 18, 18); }
      if (w.cut) this.text('Cut', x, 46, TONES.cash);
      if (hot) { g.strokeStyle = TONES.goal; g.lineWidth = 4; g.beginPath(); g.moveTo(x - 24, 98); g.lineTo(x - 6, 110); g.lineTo(x - 24, 122); g.moveTo(x + 24, 98); g.lineTo(x + 6, 110); g.lineTo(x + 24, 122); g.stroke(); }
    });
  }
  private drill(j: DrillWork) {
    const { g } = this, x0 = 190, x1 = 470, X = (d: number) => x0 + d * (x1 - x0), y = 82, on = j.push && j.state === 'open', jit = on ? Math.sin(this.t * 120) * (j.grab !== null ? 5 : 1.5) : 0, tip = X(j.depth);
    // Three plates of steel and what is behind them.
    [0, ...PLATES].forEach((d, i) => { const e = PLATES[i] ?? 1; g.fillStyle = ['#5c6066', '#4a4e54', '#383b40'][i]; g.fillRect(X(d), 24, X(e) - X(d), 116); g.fillStyle = '#0a0a0a'; g.fillRect(X(e) - 2, 24, 3, 116); });
    g.fillStyle = j.state === 'won' ? TONES.cash : FAINT; g.fillRect(x1 + 3, 24, 22, 116); g.fillStyle = '#0a0a0a'; g.fillRect(x0, y - 9, tip - x0, 18);
    // The bit glows from its tip as it heats up.
    g.strokeStyle = j.heat > 0.8 ? TONES.bad : j.heat > 0.55 ? TONES.goal : INK; g.lineWidth = 9; g.beginPath(); g.moveTo(tip - 150, y + jit * 0.4); g.lineTo(tip - 6, y); g.stroke(); g.beginPath(); g.moveTo(tip - 8, y - 6); g.lineTo(tip + 3, y); g.lineTo(tip - 8, y + 6); g.closePath(); g.fillStyle = g.strokeStyle; g.fill();
    g.strokeStyle = '#111'; g.lineWidth = 2; for (let k = 0; k < 9; k++) { const x = tip - 14 - ((k * 15 + (on ? this.t * 240 : 0)) % 132); g.beginPath(); g.moveTo(x - 4, y + 5); g.lineTo(x + 4, y - 5); g.stroke(); }
    g.fillStyle = TONES.goal; g.fillRect(tip - 232, y - 24 + jit, 84, 46); g.fillStyle = '#1a1a1a'; g.fillRect(tip - 214, y + 22 + jit, 22, 38); g.fillRect(tip - 150, y - 11 + jit, 12, 22);
    if (j.grab !== null) { g.strokeStyle = TONES.bad; g.lineWidth = 4; g.strokeRect(tip - 16, y - 28, 34, 56); }
    // Heat.
    this.text('Heat', 38, 182); g.fillStyle = FAINT; g.fillRect(70, 166, 420, 18); g.fillStyle = j.heat > 0.8 ? TONES.bad : j.heat > 0.55 ? TONES.goal : TONES.cash; g.fillRect(70, 166, 420 * Math.min(1, j.heat), 18); g.fillStyle = INK; g.fillRect(486, 162, 4, 26);
  }
}
