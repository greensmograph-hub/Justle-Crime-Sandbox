import type { Sfx } from '../audio';
import type { MiniGame, Outcome } from '../game/minigame';
import type { Slip } from '../sim/slip';

/** The window of the last stretch: the yard, drawn by src/render/slip.ts, with how sure they are and who has noticed. The rules are in sim/slip.ts. */
const W = 960, H = 540;
export type Projector = (x: number, y: number, z: number) => [number, number];
const UP = ['KeyW', 'ArrowUp'], DOWN = ['KeyS', 'ArrowDown'], LEFT = ['KeyA', 'ArrowLeft'], RIGHT = ['KeyD', 'ArrowRight'];
export class SlipWindow implements MiniGame {
  readonly still = true; readonly picture: CanvasRenderingContext2D; private box: HTMLCanvasElement; private hint!: HTMLElement;
  private held = new Set<string>(); private end = 0; private out: Outcome | null = null; private beat = 0; private told = ''; private clock = 0;
  constructor(readonly slip: Slip, private place: string, readonly company: { look: number; first: string }[], private sound: (n: Sfx, volume?: number) => void) {
    this.box = document.createElement('canvas'); this.box.width = W; this.box.height = H; this.box.setAttribute('role', 'img'); this.box.setAttribute('aria-label', `Slipping past federal agents to ${place}`); this.picture = this.box.getContext('2d')!;
  }
  mount(el: HTMLElement) {
    el.innerHTML = '<div class="slip"><div class="ui-title"></div><div class="ui-hint keys"><kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> move <kbd>Shift</kbd> hurry, but they hear it <kbd>E</kbd> throw a bottle <kbd>Esc</kbd> turn back</div><div class="ui-hint says"></div></div>';
    el.querySelector('.ui-title')!.textContent = `Slip past them: ${this.place}`;
    el.querySelector('.ui-title')!.after(this.box); this.hint = el.querySelector('.says')!;
  }
  key(code: string, down: boolean) {
    if (down) { this.held.add(code); if (code === 'KeyE' && !this.out && !this.slip.toss()) this.sound('deny'); } else this.held.delete(code);
  }
  move() {}
  step(dt: number): Outcome | null {
    this.clock += dt;
    if (!this.out) {
      const any = (keys: string[]) => (keys.some(k => this.held.has(k)) ? 1 : 0), hurry = this.held.has('ShiftLeft') || this.held.has('ShiftRight');
      const r = this.slip.step(dt, { x: any(RIGHT) - any(LEFT), z: any(DOWN) - any(UP), hurry });
      if (this.slip.walking && (this.beat -= dt) <= 0) { this.beat = this.slip.hurrying ? 0.27 : 0.45; this.sound('step', this.slip.hurrying ? 1 : 0.5); }
      for (const c of this.slip.cues.splice(0)) this.sound(c === 'spotted' ? 'deny' : c === 'smash' ? 'crash' : c === 'throw' ? 'click' : 'tick', c === 'smash' ? 0.5 : 1);
      if (r) { this.out = r; this.sound(r === 'won' ? 'chime' : 'siren'); }
    }
    const say = this.advice(); if (say !== this.told) this.hint.textContent = this.told = say;
    // Hold the last picture for a moment, so the result can be read.
    return this.out && (this.end += dt) > 1.4 ? this.out : null;
  }
  private advice() {
    const s = this.slip;
    return this.out === 'won' ? 'You are through' : this.out === 'lost' ? '"Sir. Stop right there."' : s.watched ? 'They see you. Get behind something' : s.seen > 0.4 ? 'They are looking for you. Stay hidden'
      : s.agents.some(a => a.hold > 0) ? 'Something has their attention' : `Stay out of the light they watch. The green lines are your way out.${s.bottles ? '' : ' The bottle is gone.'}`;
  }
  /** Everything over the picture. Called once the yard has been drawn. */
  paint(at: Projector) {
    const s = this.slip, g = this.picture; g.imageSmoothingEnabled = true; g.textAlign = 'center'; g.textBaseline = 'middle';
    const text = (t: string, x: number, y: number, size: number, color = '#fff') => { g.font = `${size}px "Jersey 10", sans-serif`; g.fillStyle = 'rgba(0,0,0,.8)'; g.fillText(t, x + 3, y + 3); g.fillStyle = color; g.fillText(t, x, y); };
    for (const a of s.agents) if (a.seeing || a.hold > 0) { const [x, y] = at(a.x, 2.5, a.z); text(a.seeing ? '!' : '?', x, y - (a.seeing ? Math.abs(Math.sin(this.clock * 12)) * 5 : 0), a.seeing ? 64 : 48, a.seeing ? '#ff3a2a' : '#ffb02e'); }
    const [gx, gy] = at(s.yard.goal.x, 3.6, s.yard.goal.z); if (gy > 40) text('YOUR WAY OUT', Math.max(90, Math.min(W - 90, gx)), gy, 26, '#8fffb8'); else text('▲ YOUR WAY OUT', W / 2, 74, 24, '#8fffb8');
    const [px, py] = at(s.x, 2.4, s.z); text('YOU', px, py, 22, '#bfe4ff');
    // How sure they are.
    g.fillStyle = 'rgba(0,0,0,.65)'; g.fillRect(W / 2 - 170, 14, 340, 34);
    g.fillStyle = '#2a2c34'; g.fillRect(W / 2 - 160, 34, 320, 8); g.fillStyle = s.seen > 0.6 ? '#ff3a2a' : '#ffb02e'; g.fillRect(W / 2 - 160, 34, 320 * s.seen, 8);
    text(s.seen >= 1 ? 'MADE' : s.watched ? 'THEY SEE YOU' : s.seen > 0 ? 'SUSPICIOUS' : 'UNSEEN', W / 2, 24, 22, s.watched ? '#ff6a5a' : s.seen > 0 ? '#ffd08a' : '#cfd6e0');
    // Red creeps in from the edges as they close on you.
    if (s.seen > 0) { const v = g.createRadialGradient(W / 2, H / 2, H * 0.35, W / 2, H / 2, W * 0.6); v.addColorStop(0, 'rgba(200,20,10,0)'); v.addColorStop(1, `rgba(200,20,10,${0.6 * s.seen})`); g.fillStyle = v; g.fillRect(0, 0, W, H); }
    if (this.out) { g.fillStyle = 'rgba(0,0,0,.45)'; g.fillRect(0, H / 2 - 56, W, 112); text(this.out === 'won' ? 'YOU SLIPPED THEM' : 'STOP RIGHT THERE', W / 2, H / 2, 72, this.out === 'won' ? '#8fffb8' : '#ff4a3a'); }
  }
}
