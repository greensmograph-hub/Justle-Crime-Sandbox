import type { MiniGame, Outcome } from '../game/minigame';
import type { Walk } from '../sim/leaving';

const EYES = { away: ['Looking away', 'Walk'], turning: ['Heads turning…', 'Get ready to stop'], watching: ['THEY ARE LOOKING', 'Stand still'] } as const;
/** The last stretch past the agents: hold to walk, let go when they look. The rules are `Walk` in sim/leaving.ts. */
export class WalkOut implements MiniGame {
  readonly still = true; private held = new Set<string>(); private end = 0; private out: Outcome | null = null; private beat = 0; private was = 'away';
  private box!: HTMLElement; private eyes!: HTMLElement; private cue!: HTMLElement; private go!: HTMLElement; private heat!: HTMLElement;
  constructor(readonly walk: Walk, private place: string, private sound: (n: 'tick' | 'step' | 'deny' | 'siren' | 'done' | 'chime') => void) {}
  mount(el: HTMLElement) {
    const make = (c: string, text = '', into: HTMLElement = el) => { const e = document.createElement('div'); e.className = c; e.textContent = text; into.append(e); return e; };
    this.box = el; make('ui-title', `The last stretch: ${this.place}`);
    this.eyes = make('walkout-eyes'); this.cue = make('ui-hint');
    const bar = (label: string, c = '') => { make('ui-hint', label); const fill = document.createElement('i'); make(`ui-bar ${c}`).append(fill); return fill; };
    this.go = bar('How far'); this.heat = bar('How sure they are', 'walkout-heat');
    const hint = make('ui-hint'); hint.innerHTML = 'Hold <kbd>W</kbd> <kbd>Space</kbd> or the mouse to walk &nbsp; <kbd>Esc</kbd> Turn back';
    this.draw();
  }
  key(code: string, down: boolean) { if (code === 'KeyW' || code === 'ArrowUp' || code === 'Space' || code === 'Mouse0') { if (down) this.held.add(code); else this.held.delete(code); } }
  move() {}
  step(dt: number): Outcome | null {
    if (!this.out) {
      const walking = this.held.size > 0, r = this.walk.step(dt, walking);
      if (walking && (this.beat -= dt) <= 0) { this.beat = 0.45; this.sound('step'); }
      if (this.walk.look !== this.was) { this.was = this.walk.look; if (this.was === 'turning') this.sound('tick'); else if (this.was === 'watching') this.sound('deny'); }
      if (r) { this.out = r; this.sound(r === 'won' ? 'chime' : 'siren'); }
    }
    this.draw();
    // Hold the last picture for a moment, so the result can be read.
    return this.out && (this.end += dt) > 0.8 ? this.out : null;
  }
  private draw() {
    const w = this.walk, [eyes, cue] = this.out === 'won' ? ['You are through', ''] : this.out === 'lost' ? ['"Sir. Stop right there."', ''] : EYES[w.look];
    this.box.dataset.look = this.out ?? w.look; this.eyes.textContent = eyes; this.cue.textContent = cue;
    this.go.style.width = `${Math.min(100, w.at * 100)}%`; this.heat.style.width = `${Math.min(100, w.seen * 100)}%`;
  }
}
