import './lockpick.css';
import { TONES } from './tone';
import type { MiniGame, Outcome } from '../game/minigame';
import { LockRules, TRIES, type Grade, type LockSound } from '../game/lockpick';

const W = 336, H = 150, LINE = 62, TOP = 14, KEYWAY = 118, REACH = 46;
/** Picking a lock, seen from the side: springs above, the line they have to clear, and the pick working underneath. */
export class LockPick implements MiniGame {
  readonly rules: LockRules; private g!: CanvasRenderingContext2D; private tries!: HTMLElement; private x = 0; private drift = 0; private shake = 0; private end = 0; private flash = 0; /** The end of a broken pick as it drops: 1 when it snaps, down to 0. */ private shard = 0; private shardX = 0;
  constructor(private grade: Grade, private place: string, private sound: (n: LockSound) => void, private picks: () => number, private broke: () => void) { this.rules = new LockRules(grade, Math.random, picks()); this.x = this.pinX(0); }
  private pinX(i: number) { const n = this.grade.pins, gap = Math.min(52, 270 / n); return Math.round(W / 2 + 14 + (i - (n - 1) / 2) * gap); }
  mount(el: HTMLElement) {
    const make = (t: string, c: string, html: string) => { const e = document.createElement(t); e.className = c; e.innerHTML = html; el.append(e); return e; };
    const title = make('div', 'ui-title', ''); title.textContent = this.place;
    const cv = document.createElement('canvas'); cv.width = W; cv.height = H; cv.className = 'lock-view'; cv.setAttribute('role', 'img'); cv.setAttribute('aria-label', 'The inside of the lock'); el.append(cv); this.g = cv.getContext('2d')!;
    this.tries = make('div', 'lock-tries', '');
    make('div', 'ui-hint', 'Find the pin that moves stiffly. Let go when its gap meets the line.');
    make('div', 'ui-hint', '<kbd>Mouse</kbd> or <kbd>A</kbd><kbd>D</kbd> Pick a pin &nbsp; <kbd>Click</kbd> or <kbd>Space</kbd> Hold to push &nbsp; <kbd>Esc</kbd> Give up');
    this.draw();
  }
  key(code: string, down: boolean) {
    const r = this.rules;
    if (code === 'Space' || code === 'Mouse0') r.press(down);
    else if (down && (code === 'KeyA' || code === 'ArrowLeft')) r.select(r.at - 1); else if (down && (code === 'KeyD' || code === 'ArrowRight')) r.select(r.at + 1);
  }
  move(dx: number) { this.drift += dx; while (Math.abs(this.drift) > 48) { const s = Math.sign(this.drift); this.drift -= s * 48; this.rules.select(this.rules.at + s); } }
  step(dt: number): Outcome | null {
    const r = this.rules; r.step(dt);
    for (const s of r.sounds.splice(0)) { this.sound(s === 'slip' ? 'snap' : s); if (s === 'slip' || s === 'snap') { this.shake = 1; this.shard = 1; this.shardX = this.x; this.broke(); } if (s === 'pin') this.flash = 1; }
    this.x += (this.pinX(r.at) - this.x) * Math.min(1, dt * 18); this.shake = Math.max(0, this.shake - dt * 3); this.flash = Math.max(0, this.flash - dt * 4); this.shard = Math.max(0, this.shard - dt * 2);
    this.draw();
    // Hold the last picture for a moment, so the result can be read.
    if (r.state === 'open') return null;
    return (this.end += dt) > 0.55 ? r.state : null;
  }
  private draw() {
    const { g, rules: r } = this, t = performance.now(), won = r.state === 'won', dx = this.shake ? Math.round(Math.sin(t / 18) * 4 * this.shake) : 0;
    const box = (c: string, x: number, y: number, w: number, h: number) => { g.fillStyle = c; g.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h)); };
    g.clearRect(0, 0, W, H); g.save(); g.translate(dx, 0);
    const n = r.pins.length, L = this.pinX(0) - 30, R = this.pinX(n - 1) + 26;
    // The body above the line, and the barrel below it, which turns once the last pin is set.
    box('#3c3c3c', L, TOP - 6, R - L, LINE - TOP + 6); box('#5a5a5a', L, LINE, R - L, KEYWAY - LINE); box('#0c0c0c', L - 8, KEYWAY - 16, R - L + 8, 18); box('#5a5a5a', L, KEYWAY + 2, R - L, 10);
    r.pins.forEach((p, i) => {
      const x = this.pinX(i) - 7, lift = p.rise * REACH, on = i === r.at, stiff = i === r.binding, tremble = stiff && on && r.push ? (Math.floor(t / 40) % 2 ? 1 : 0) : 0;
      const gap = LINE + p.line * REACH - lift; // where the two halves of the pin meet
      box('#0c0c0c', x - 2, TOP, 18, KEYWAY - 16 - TOP);
      const top = gap - 22; g.strokeStyle = '#9a9a9a'; g.lineWidth = 1; g.beginPath(); for (let k = 0; k <= 8; k++) { const y = TOP + ((top - TOP) * k) / 8; if (k) g.lineTo(x + (k % 2 ? 13 : 1), y); else g.moveTo(x + 7, y); } g.stroke();
      box('#8a8a8a', x + tremble, top, 14, 20); box(p.set ? TONES.cash : on ? TONES.goal : '#c99a2a', x + tremble, gap, 14, KEYWAY - 12 - lift - gap); // driver above, key pin below
      if (p.set) { box(TONES.cash, x + 3, 1, 8, 5); box(TONES.cash, x - 2, LINE - 1, 18, 2); }
    });
    // The line. It brightens when a pin catches.
    for (let x = L - 14; x < R + 14; x += 6) box(this.flash || won ? TONES.cash : TONES.bad, x, LINE - (this.flash ? 1 : 0), 4, this.flash ? 3 : 1);
    if (won) { g.strokeStyle = TONES.cash; g.lineWidth = 2; g.strokeRect(L - 3, LINE - 1, R - L + 6, KEYWAY - LINE + 15); }
    // The pick, which bends in once it has snapped.
    const lift = r.pins[r.at].set ? 0 : r.pins[r.at].rise * REACH * (r.push ? 1 : 0), y = KEYWAY - 9, px = this.x, lost = r.state === 'lost';
    g.strokeStyle = lost ? TONES.bad : '#ffffff'; g.lineWidth = 3; g.beginPath(); g.moveTo(0, y + 14); g.lineTo(L - 12, y + 2); if (lost) { g.lineTo(px - 40, y + 1); g.moveTo(px - 26, y + 7); g.lineTo(px - 8, y + 3); } else { g.lineTo(px - 12, y + 1); g.lineTo(px, y - 3 - lift); } g.stroke();
    if (this.shard) { const f = 1 - this.shard; box(TONES.bad, this.shardX - 2 + f * 14, y - 6 + f * f * 40, 9, 2); box('#ffffff', this.shardX + 8 + f * 22, y - 2 + f * f * 30, 3, 2); }
    g.restore();
    const have = this.picks(), left = Math.min(TRIES - r.slips, have), text = won ? 'Open' : lost ? (have ? 'The pick snapped' : 'That was your last pick') : `${left} ${left === 1 ? 'try' : 'tries'} left · ${have} ${have === 1 ? 'pick' : 'picks'} · ${this.grade.name}`; if (this.tries.textContent !== text) { this.tries.textContent = text; this.tries.classList.toggle('done', won || lost); this.tries.classList.toggle('cash', won); this.tries.classList.toggle('bad', lost || left === 1); }
  }
}
