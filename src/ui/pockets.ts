import './pockets.css';
import type { Sfx } from '../audio';
import type { MiniGame, Outcome } from '../game/minigame';
import type { PocketRules, Slot } from '../game/pockets';
import { FINDS } from '../sim/street';
import { icon } from './icons';
import { TONES } from './tone';

const W = 420, H = 190, EDGE = 74, FLOOR = 172, L = 24, R = W - 24;
const MOODS = { busy: ['Not paying attention', TONES.cash], stir: ['They are about to look', TONES.bank], alert: ['On their guard. Freeze!', TONES.bad] } as const;
/** A cut-away pocket or bag. Things are only shapes until the hand has touched them. */
export class PocketView implements MiniGame {
  private g!: CanvasRenderingContext2D; private bar!: HTMLElement; private mood!: HTMLElement; private says!: HTMLElement; private end = 0; private t = 0; private jolt = 0; private quit = false; private pics = new Map<string, HTMLImageElement>();
  constructor(readonly rules: PocketRules, private bag: boolean, private name: string, private play: (n: Sfx, v?: number) => void, private each: () => void) {}
  mount(el: HTMLElement) {
    el.innerHTML = `<div class="pocket"><div class="ui-title"></div><div class="mood"></div><canvas role="img" aria-label="Inside the ${this.bag ? 'bag' : 'pocket'}"></canvas><div class="ui-bar"><i></i></div><div class="says"></div><div class="ui-hint"><kbd>Mouse</kbd> or <kbd>A</kbd><kbd>D</kbd> Feel around<br><kbd>Click</kbd> or <kbd>Space</kbd> Hold to ease it out. Stay on it<br><kbd>E</kbd> Walk away with what you have</div></div>`;
    el.querySelector('.ui-title')!.textContent = `${this.name ? `${this.name}'s` : 'Their'} ${this.bag ? 'bag' : 'pocket'}`;
    const cv = el.querySelector('canvas')!, k = Math.min(2, devicePixelRatio || 1); cv.width = W * k; cv.height = H * k; this.g = cv.getContext('2d')!; this.g.scale(k, k); this.g.imageSmoothingEnabled = false;
    this.bar = el.querySelector('.ui-bar i')!; this.mood = el.querySelector('.mood')!; this.says = el.querySelector('.says')!;
    for (const s of this.rules.slots) { const i = new Image(); i.src = icon(s.thing.kind); this.pics.set(s.thing.kind, i); }
    this.draw();
  }
  key(code: string, down: boolean) {
    const dir = code === 'KeyA' || code === 'ArrowLeft' ? -1 : code === 'KeyD' || code === 'ArrowRight' ? 1 : 0;
    if (code === 'KeyE') this.quit ||= down; else if (dir) this.rules.nudge(down ? dir : 0); else if (code === 'Space' || code === 'Mouse0') this.rules.press(down);
  }
  move(dx: number) { this.rules.slide(dx); }
  step(dt: number): Outcome | null {
    const r = this.rules; this.t += dt; r.step(dt); this.each(); this.jolt = Math.max(0, this.jolt - dt * 4);
    for (const s of r.sounds.splice(0)) { this.play(s, s === 'tick' ? 0.5 : 1); if (s === 'drop') this.jolt = 1; }
    this.draw(); if (this.quit && r.state === 'open') return 'quit';
    return r.outcome && (this.end += dt) > (r.outcome === 'lost' ? 0.35 : 0.5) ? r.outcome : null;
  }
  private draw() {
    const { g, rules: r } = this, X = (v: number) => L + v * (R - L), at = r.under, s = r.lifting ?? (at >= 0 ? r.slots[at] : null), [said, tone] = r.state === 'lost' ? ['They felt that!', TONES.bad] : r.state === 'won' ? ['Picked clean', TONES.cash] : MOODS[r.mood];
    g.clearRect(0, 0, W, H); g.save(); if (this.jolt) g.translate(Math.sin(this.t * 80) * 4 * this.jolt, 0);
    // The cloth, darker inside, with a stitched hem along the opening. It pulls tight while they are on their guard.
    const tight = r.mood === 'alert' ? 5 : 0, cloth = this.bag ? '#3c2c26' : '#28303e';
    g.fillStyle = '#0c0c0c'; g.beginPath(); g.moveTo(L - 14, EDGE); g.lineTo(R + 14, EDGE); g.lineTo(R + 6 - tight, FLOOR + 8); g.lineTo(L - 6 + tight, FLOOR + 8); g.closePath(); g.fill(); g.strokeStyle = cloth; g.lineWidth = 9; g.stroke();
    for (const q of r.slots) if (!q.taken) this.thing(q, X(q.x), q === s);
    g.fillStyle = cloth; g.fillRect(L - 18, EDGE - 5, R - L + 36, 8); g.setLineDash([7, 5]); g.strokeStyle = tone; g.lineWidth = 1.5; g.beginPath(); g.moveTo(L - 14, EDGE - 1); g.lineTo(R + 14, EDGE - 1); g.stroke(); g.setLineDash([]);
    this.hand(X(r.hand), r.lifting ? r.lifting.lift : 0);
    g.restore();
    this.bar.style.width = `${Math.round(r.notice * 100)}%`; this.bar.style.background = r.notice > 0.66 ? TONES.bad : r.notice > 0.33 ? TONES.bank : TONES.cash;
    if (this.mood.textContent !== said) { this.mood.textContent = said; this.mood.style.setProperty('--tone', tone); }
    const text = s?.felt ? FINDS[s.thing.kind].name : 'Nothing under your fingers'; if (this.says.textContent !== text) this.says.textContent = text;
  }
  private thing(q: Slot, x: number, on: boolean) {
    const { g } = this, size = 48, y = FLOOR - 44 - q.lift * 62, i = this.pics.get(q.thing.kind)!, w = q.half * 2 * (R - L);
    if (on) { g.fillStyle = 'rgba(255,255,255,.14)'; g.fillRect(x - w / 2, FLOOR + 1, w, 4); }
    if (q.felt) { if (i.complete) g.drawImage(i, Math.round(x - size / 2), Math.round(y), size, size); }
    else { g.fillStyle = '#262626'; g.beginPath(); g.ellipse(x, FLOOR - 16, w / 2, 17, 0, 0, 7); g.fill(); g.fillStyle = '#6a6a6a'; g.font = '20px "Jersey 10", sans-serif'; g.textAlign = 'center'; g.fillText('?', x, FLOOR - 10); }
  }
  /** Two fingers from above, pinched while they hold something. */
  private hand(x: number, lift: number) {
    const { g, rules: r } = this, shake = r.lifting ? Math.sin(this.t * 38) * (1.4 - r.ease.steady) * 3 : 0, tip = (r.holding ? FLOOR - 26 : FLOOR - 48) - lift * 62, gap = r.holding ? 4 : 9; x += shake;
    g.lineCap = 'round'; for (const [c, w] of [['#0a0a0a', 15], ['#c98f6a', 11]] as const) { g.strokeStyle = c; g.lineWidth = w; for (const d of [-1, 1]) { g.beginPath(); g.moveTo(x + d * 9, -8); g.lineTo(x + d * 12, tip - 34); g.lineTo(x + d * gap, tip); g.stroke(); } }
    g.fillStyle = '#e8b892'; for (const d of [-1, 1]) g.fillRect(x + d * gap - 3, tip - 3, 6, 6);
  }
}
