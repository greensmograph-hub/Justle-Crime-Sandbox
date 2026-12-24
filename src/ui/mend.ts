import type { Sfx } from '../audio';
import { Dents, Wheel } from '../game/gear';
import type { MiniGame, Outcome } from '../game/minigame';
import { TONES } from './tone';

const W = 520, H = 230;
/** Draws hammering out dents and bolting on a wheel, and passes the mouse and keys to them. The rules are in src/game/gear.ts. */
export class MendView implements MiniGame {
  private g!: CanvasRenderingContext2D; private note!: HTMLElement; private end = 0; private quit = false; private keys = new Set<string>();
  constructor(readonly job: Dents | Wheel, private play: (n: Sfx, v?: number) => void) {}
  mount(el: HTMLElement) {
    const dents = this.job instanceof Dents;
    el.innerHTML = `<div class="craft"><div class="ui-title">${dents ? 'Panel beating' : 'Change a wheel'}</div><div class="ui-hint"></div><canvas role="img"></canvas><div class="ui-hint keys">${dents ? '<kbd>Click</kbd> or <kbd>Space</kbd> swing the hammer' : '<kbd>Mouse</kbd> or <kbd>1</kbd> to <kbd>5</kbd> pick a nut <kbd>Click</kbd> or <kbd>Space</kbd> hold to tighten'} <kbd>E</kbd> leave it</div></div>`;
    this.note = el.querySelector('.ui-hint')!; const cv = el.querySelector('canvas')!, k = Math.min(2, devicePixelRatio || 1); cv.setAttribute('aria-label', dents ? 'A dented door' : 'A wheel with five nuts'); cv.width = W * k; cv.height = H * k; this.g = cv.getContext('2d')!; this.g.scale(k, k); this.draw();
  }
  key(code: string, down: boolean) {
    if (code === 'KeyE') { this.quit ||= down; return; } if (code === 'Space' || code === 'Mouse0') { this.job.press(down); return; } if (down && this.job.hit(code)) return;
    if (down) this.keys.add(code); else this.keys.delete(code); const k = (a: string, b: string) => (this.keys.has(a) || this.keys.has(b) ? 1 : 0);
    this.job.nudge(k('KeyD', 'ArrowRight') - k('KeyA', 'ArrowLeft'), k('KeyS', 'ArrowDown') - k('KeyW', 'ArrowUp'));
  }
  move(dx: number, dy: number) { this.job.slide(dx, dy); }
  step(dt: number): Outcome | null {
    this.job.step(dt); for (const s of this.job.sounds.splice(0)) this.play(s, s === 'ram' ? 0.6 : 1); this.draw();
    if (this.quit && !this.job.done) return 'quit'; return this.job.done && (this.end += dt) > 1 ? 'won' : null;
  }
  private box(c: string, x: number, y: number, w: number, h: number) { this.g.fillStyle = c; this.g.fillRect(x, y, w, h); }
  private ring(x: number, y: number, r: number, c: string, lw: number, from = 0, to = 7) { const { g } = this; g.beginPath(); g.arc(x, y, r, from, to); g.strokeStyle = c; g.lineWidth = lw; g.stroke(); }
  private disc(x: number, y: number, r: number, c: string | CanvasGradient) { const { g } = this; g.beginPath(); g.arc(x, y, r, 0, 7); g.fillStyle = c; g.fill(); }
  private say(text: string) { const { job } = this, all = job.done ? `${Math.round(job.score * 100)}%${job.score > 0.85 ? ', perfect' : ''}` : text; if (this.note.textContent === all) return; this.note.textContent = all; this.note.className = `ui-hint${job.done ? ` says ${job.score > 0.5 ? 'cash' : 'bad'}` : ''}`; }
  private draw() { const { g } = this, bg = g.createLinearGradient(0, 0, 0, H); bg.addColorStop(0, '#1b1d22'); bg.addColorStop(1, '#0d0e11'); g.fillStyle = bg; g.fillRect(0, 0, W, H); if (this.job instanceof Dents) this.dents(this.job); else this.wheel(this.job); }
  private dents(j: Dents) {
    const { g } = this; this.say(`Swing as the ring meets the dent. ${Dents.BLOWS - j.blows.length} blows to go`);
    // A door panel: its skin, the crease along it, the handle and the gap round it.
    const skin = g.createLinearGradient(0, 24, 0, 206); skin.addColorStop(0, '#8d949e'); skin.addColorStop(0.45, '#626873'); skin.addColorStop(1, '#3d4149'); g.fillStyle = skin; g.beginPath(); g.roundRect(22, 22, 476, 186, 14); g.fill(); g.strokeStyle = '#08090b'; g.lineWidth = 3; g.stroke();
    this.box('rgba(255,255,255,.2)', 24, 66, 472, 2); this.box('rgba(0,0,0,.35)', 24, 68, 472, 2); this.box('#17181b', 424, 82, 52, 13); this.box('#a9b0ba', 427, 84, 46, 5);
    j.spots.forEach((s, i) => {
      const x = s.x * W, y = s.y * H, deep = 1 - j.out(i), r = 25; if (deep > 0.04) { const d = g.createRadialGradient(x - 5, y - 7, 2, x, y, r); d.addColorStop(0, `rgba(8,9,11,${0.85 * deep})`); d.addColorStop(0.7, `rgba(20,22,26,${0.5 * deep})`); d.addColorStop(0.86, `rgba(255,255,255,${0.3 * deep})`); d.addColorStop(1, 'rgba(255,255,255,0)'); this.disc(x, y, r, d); }
      if (i !== j.at || j.done) return;
      const good = Math.abs(j.due) < 0.09; this.ring(x, y, r + 4, 'rgba(255,255,255,.7)', 2); this.ring(x, y, r + 4 + Math.max(-12, (j.due / j.beat) * 52), good ? TONES.cash : TONES.goal, good ? 6 : 4);
      // The hammer comes down with each blow.
      const up = Math.min(1, j.since * 5); g.save(); g.translate(x + 40 + up * 14, y - 30 - up * 18); g.rotate(-0.7 + up * 0.55); this.box('#7a5a34', -4, 0, 8, 58); this.box('#c3c8cf', -20, -12, 34, 16); this.box('#80868f', -20, 0, 34, 4); g.restore();
    });
    j.blows.forEach((b, i) => this.box(b > 0.4 ? TONES.cash : TONES.bad, 152 + i * 18, 214, 14, 5)); for (let i = j.blows.length; i < Dents.BLOWS; i++) this.box('rgba(255,255,255,.18)', 152 + i * 18, 214, 14, 5);
  }
  private wheel(j: Wheel) {
    const { g } = this, cx = 190, cy = 115, R = 62, under = j.held ? j.on : j.under; this.say(j.crooked ? 'Side by side pulls it crooked. Go across' : 'Go across from the last nut, and stop in the green');
    this.disc(cx, cy, 106, '#0a0a0b'); this.ring(cx, cy, 98, '#1d1e21', 8); const rim = g.createRadialGradient(cx - 20, cy - 26, 8, cx, cy, 84); rim.addColorStop(0, '#a7aeb8'); rim.addColorStop(1, '#4a4f58'); this.disc(cx, cy, 82, rim); this.disc(cx, cy, 18, '#24262b');
    for (let i = 0; i < Wheel.NUTS; i++) { // holes between the nuts, then the nuts
      const h = -Math.PI / 2 + ((i + 0.5) * Math.PI * 2) / Wheel.NUTS; this.disc(cx + Math.cos(h) * 54, cy + Math.sin(h) * 54, 13, '#17181b');
      const p = Wheel.place(i), x = cx + p.x * R * 0.72, y = cy + p.y * R * 0.72, v = j.set[i], turn = i === j.on ? j.turn * 5 : (v ?? 0) * 5; g.save(); g.translate(x, y); g.rotate(turn); g.beginPath(); for (let k = 0; k < 6; k++) g.lineTo(Math.cos((k * Math.PI) / 3) * 13, Math.sin((k * Math.PI) / 3) * 13); g.closePath(); g.fillStyle = v === undefined ? '#d7dce2' : v > 0.4 ? TONES.cash : TONES.bad; g.fill(); g.strokeStyle = '#08090b'; g.lineWidth = 2; g.stroke(); g.restore();
      g.fillStyle = '#0d0e11'; g.font = 'bold 13px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(String(i + 1), x, y + 1);
      if (i === under && !j.done) this.ring(x, y, 19, j.fair(i) ? '#fff' : TONES.bad, 3);
    }
    if (!j.done) { const x = cx + (j.x - 0.5) * 3 * R, y = cy + (j.y - 0.5) * 2.6 * R; this.box('#fff', x - 1, y - 7, 2, 14); this.box('#fff', x - 7, y - 1, 14, 2); }
    // How tight this one is.
    const x = 350, w = 140, [a, b] = j.band; this.box('#08090b', x - 3, 96, w + 6, 34); this.box('rgba(255,255,255,.12)', x, 99, w, 28); this.box(TONES.cash, x + a * w, 99, (b - a) * w, 28); this.box(TONES.bad, x + b * w, 99, (1 - b) * w, 28); this.box('#fff', x + (j.on >= 0 ? j.turn : 0) * w - 2, 92, 4, 42);
    g.fillStyle = 'rgba(255,255,255,.75)'; g.font = '13px sans-serif'; g.textAlign = 'left'; g.fillText('Loose', x, 146); g.textAlign = 'right'; g.fillText('Stripped', x + w, 146); g.textAlign = 'left';
  }
}
