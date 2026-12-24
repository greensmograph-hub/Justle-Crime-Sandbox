import type { Sfx } from '../audio';
import type { MiniGame, Outcome } from '../game/minigame';
import { Strip } from '../game/strip';
import { TONES } from './tone';

const W = 520, H = 230;
/** Draws a car being taken apart, and passes the mouse and keys to it. The rules are in src/game/strip.ts. */
export class StripView implements MiniGame {
  private g!: CanvasRenderingContext2D; private note!: HTMLElement; private end = 0; private quit = false; private keys = new Set<string>();
  constructor(readonly job: Strip, private play: (n: Sfx, v?: number) => void) {}
  mount(el: HTMLElement) {
    el.innerHTML = `<div class="craft"><div class="ui-title">Take it apart</div><div class="ui-hint"></div><canvas role="img" aria-label="A car and its parts"></canvas><div class="ui-hint keys"><kbd>Mouse</kbd> or <kbd>1</kbd> to <kbd>${this.job.pieces.length}</kbd> pick a part <kbd>Click</kbd> or <kbd>Space</kbd> hold, and let go in the green <kbd>E</kbd> leave it</div></div>`;
    this.note = el.querySelector('.ui-hint')!; const cv = el.querySelector('canvas')!, k = Math.min(2, devicePixelRatio || 1); cv.width = W * k; cv.height = H * k; this.g = cv.getContext('2d')!; this.g.scale(k, k); this.draw();
  }
  key(code: string, down: boolean) {
    if (code === 'KeyE') { this.quit ||= down; return; } if (code === 'Space' || code === 'Mouse0') { this.job.press(down); return; } if (down && this.job.hit(code)) return;
    if (down) this.keys.add(code); else this.keys.delete(code); const k = (a: string, b: string) => (this.keys.has(a) || this.keys.has(b) ? 1 : 0);
    this.job.nudge(k('KeyD', 'ArrowRight') - k('KeyA', 'ArrowLeft'), k('KeyS', 'ArrowDown') - k('KeyW', 'ArrowUp'));
  }
  move(dx: number, dy: number) { this.job.slide(dx, dy); }
  step(dt: number): Outcome | null { this.job.step(dt); for (const s of this.job.sounds.splice(0)) this.play(s); this.draw(); if (this.quit && !this.job.done) return 'quit'; return this.job.done && (this.end += dt) > 1 ? 'won' : null; }
  private shape(points: number[][], fill: string) { const { g } = this; g.beginPath(); points.forEach(([x, y], i) => (i ? g.lineTo(x * W, y * H) : g.moveTo(x * W, y * H))); g.closePath(); g.fillStyle = fill; g.fill(); g.strokeStyle = '#08090b'; g.lineWidth = 2; g.stroke(); }
  private disc(x: number, y: number, r: number, c: string) { const { g } = this; g.beginPath(); g.arc(x * W, y * H, r, 0, 7); g.fillStyle = c; g.fill(); }
  private box(c: string, x: number, y: number, w: number, h: number) { this.g.fillStyle = c; this.g.fillRect(x * W, y * H, w * W, h * H); }
  private draw() {
    const { g, job: j } = this, has = (n: string) => !j.off.has(n), at = j.on ?? j.under; g.fillStyle = '#121317'; g.fillRect(0, 0, W, H); this.box('#1d1f24', 0, 0.9, 1, 0.1);
    const text = j.done ? `${Math.round(j.score * 100)}%${j.score > 0.85 ? ', not a bolt lost' : ''}` : j.since < 1.8 && j.says ? j.says : at ? `${at.name}. ${j.pieces.length - j.off.size} to go` : `Start with what is in the way of the rest. ${j.pieces.length - j.off.size} to go`;
    if (this.note.textContent !== text) { this.note.textContent = text; this.note.className = `ui-hint${j.done ? ` says ${j.score > 0.5 ? 'cash' : 'bad'}` : j.since < 1.8 && j.says ? ' says bad' : ''}`; }
    if (j.bike) this.bike(has); else this.car(has);
    j.pieces.forEach((p, i) => {
      if (j.off.has(p.name)) return; const x = p.x * W, y = p.y * H, hot = p === at && !j.done; g.beginPath(); g.arc(x, y, hot ? 14 : 11, 0, 7); g.fillStyle = hot ? '#fff' : 'rgba(10,11,13,.85)'; g.fill(); g.strokeStyle = hot && j.since < 0.5 ? TONES.bad : '#fff'; g.lineWidth = 2; g.stroke();
      g.fillStyle = hot ? '#0d0e11' : '#fff'; g.font = 'bold 13px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(String(i + 1), x, y + 1);
      if (p !== j.on) return; const [a, b] = j.band, arc = (from: number, to: number, c: string, w: number) => { g.beginPath(); g.arc(x, y, 24, -Math.PI / 2 + from * Math.PI * 2, -Math.PI / 2 + to * Math.PI * 2); g.strokeStyle = c; g.lineWidth = w; g.stroke(); };
      arc(0, 1, 'rgba(8,9,11,.9)', 10); arc(a, b, TONES.cash, 10); arc(b, 1, TONES.bad, 10); arc(0, j.turn, '#fff', 4);
    });
    [...j.off.values()].forEach((v, i) => { g.fillStyle = v > 0.5 ? TONES.cash : TONES.bad; g.fillRect(14 + i * 18, H - 13, 14, 5); });
    if (!j.done) { const x = j.x * W, y = j.y * H; g.fillStyle = '#fff'; g.fillRect(x - 1, y - 7, 2, 14); g.fillRect(x - 7, y - 1, 14, 2); }
  }
  private car(has: (n: string) => boolean) {
    const paint = '#7a828e', dark = '#24272d'; if (has('Exhaust')) this.box('#8b8f96', 0.36, 0.79, 0.56, 0.03);
    this.shape([[0.05, 0.52], [0.08, 0.46], [0.33, 0.43], [0.41, 0.2], [0.7, 0.2], [0.78, 0.42], [0.95, 0.46], [0.95, 0.76], [0.05, 0.76]], dark);
    if (has('Engine')) { this.box('#969ca5', 0.2, 0.52, 0.13, 0.18); for (let i = 0; i < 4; i++) this.box('#4d525a', 0.21 + i * 0.03, 0.48, 0.02, 0.05); } if (has('Battery')) this.box('#2f6fb0', 0.1, 0.52, 0.07, 0.11);
    if (has('Seats')) { this.box('#6b4a34', 0.49, 0.36, 0.035, 0.22); this.box('#6b4a34', 0.45, 0.53, 0.07, 0.07); this.box('#6b4a34', 0.63, 0.36, 0.035, 0.22); } if (has('Stereo')) { this.box('#15161a', 0.38, 0.45, 0.05, 0.08); this.box(TONES.cash, 0.386, 0.47, 0.035, 0.02); }
    if (has('Hood')) this.shape([[0.05, 0.52], [0.08, 0.46], [0.33, 0.43], [0.36, 0.52]], paint); if (has('Hood') || has('Engine')) this.shape([[0.05, 0.62], [0.1, 0.62], [0.1, 0.76], [0.05, 0.76]], paint);
    if (has('Doors')) { this.shape([[0.37, 0.46], [0.76, 0.46], [0.76, 0.75], [0.37, 0.75]], paint); this.box('#17181b', 0.43, 0.54, 0.04, 0.025); this.box('#17181b', 0.63, 0.54, 0.04, 0.025); this.box('#08090b', 0.565, 0.46, 0.004, 0.29); }
    this.shape([[0.78, 0.42], [0.95, 0.46], [0.95, 0.72], [0.78, 0.75]], paint); if (has('Wheels')) for (const x of [0.2, 0.82]) { this.disc(x, 0.78, 27, '#0a0a0b'); this.disc(x, 0.78, 15, '#a7aeb8'); } else for (const x of [0.2, 0.82]) this.box('#8a6c4c', x - 0.03, 0.76, 0.06, 0.14);
  }
  private bike(has: (n: string) => boolean) {
    const { g } = this; g.strokeStyle = '#4d525a'; g.lineWidth = 9; g.lineCap = 'round'; for (const [a, b, c, d] of [[0.2, 0.7, 0.33, 0.26], [0.33, 0.4, 0.6, 0.44], [0.6, 0.44, 0.8, 0.7], [0.36, 0.44, 0.46, 0.76], [0.46, 0.76, 0.8, 0.7]]) { g.beginPath(); g.moveTo(a * W, b * H); g.lineTo(c * W, d * H); g.stroke(); }
    if (has('Engine')) { this.box('#969ca5', 0.4, 0.52, 0.13, 0.22); for (let i = 0; i < 4; i++) this.box('#4d525a', 0.4, 0.55 + i * 0.045, 0.13, 0.015); } if (has('Battery')) this.box('#2f6fb0', 0.57, 0.48, 0.06, 0.12);
    if (has('Tank')) this.shape([[0.35, 0.4], [0.38, 0.28], [0.5, 0.28], [0.55, 0.4]], '#7a828e'); if (has('Seat')) this.shape([[0.54, 0.34], [0.74, 0.3], [0.76, 0.38], [0.55, 0.42]], '#15161a'); if (has('Exhaust')) this.box('#a7aeb8', 0.5, 0.75, 0.38, 0.045);
    if (has('Wheels')) for (const x of [0.2, 0.8]) { this.disc(x, 0.7, 36, '#0a0a0b'); this.disc(x, 0.7, 26, '#24272d'); this.disc(x, 0.7, 7, '#a7aeb8'); }
  }
}
