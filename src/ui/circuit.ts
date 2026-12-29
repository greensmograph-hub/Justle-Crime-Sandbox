import type { Sfx } from '../audio';
import type { CircuitRules } from '../game/circuit';
import type { MiniGame, Outcome } from '../game/minigame';
import { TONES } from './tone';

/** PSX-styled canvas/HTML view for the Circuit Bypass breaker panel mini-game. */
export class CircuitView implements MiniGame {
  private body!: HTMLElement;
  private end = 0;
  private quit = false;
  private drift = 0;

  constructor(readonly rules: CircuitRules, private play: (n: Sfx) => void) {}

  mount(el: HTMLElement) {
    el.innerHTML = `<div class="theft" style="min-width:420px">
      <div class="ui-title">${this.rules.grade.name} · Circuit Bypass</div>
      <div class="cb-grid" style="display:flex;gap:10px;justify-content:center;padding:12px 6px"></div>
      <div class="ui-hint"></div>
    </div>`;
    this.body = el.querySelector('.theft')!;
    this.draw();
  }

  key(code: string, down: boolean) {
    if (code === 'KeyE') { this.quit = down; return; }
    if (!down) return;
    if (code === 'KeyA' || code === 'ArrowLeft') this.rules.select((this.rules.at + this.rules.switches.length - 1) % this.rules.switches.length);
    else if (code === 'KeyD' || code === 'ArrowRight') this.rules.select((this.rules.at + 1) % this.rules.switches.length);
    else if (code === 'Space' || code === 'Mouse0') this.rules.flip();
    else {
      const m = /^(Digit|Numpad)([1-6])$/.exec(code);
      if (m) { this.rules.select(+m[2] - 1); this.rules.flip(); }
    }
  }

  move(dx: number) {
    this.drift += dx;
    if (Math.abs(this.drift) > 55) {
      const n = this.rules.switches.length;
      this.rules.select((this.rules.at + (dx > 0 ? 1 : n - 1)) % n);
      this.drift = 0;
    }
  }

  step(dt: number): Outcome | null {
    this.rules.step(dt);
    for (const s of this.rules.sounds.splice(0)) this.play(s);
    this.draw();
    if (this.quit && this.rules.state === 'open') return 'quit';
    return this.rules.state === 'open' ? null : (this.end += dt) > 0.5 ? this.rules.state : null;
  }

  private draw() {
    const r = this.rules, grid = this.body.querySelector('.cb-grid')!;
    const safePct = Math.round(r.window * 100);
    grid.innerHTML = r.switches.map((sw, i) => {
      const load = r.load(i), pct = Math.round(load * 100), sel = i === r.at, safe = r.safe(i);
      const border = sw.off ? TONES.cash : sel ? TONES.goal : 'rgba(255,255,255,.28)';
      const barCol = sw.off ? '#3a4654' : safe ? TONES.cash : TONES.bad;
      return `<div style="width:62px;padding:6px 4px;border:2px solid ${border};background:${sel ? 'rgba(255,210,60,.12)' : 'rgba(0,0,0,.35)'};text-align:center">
        <div style="font-size:13px;color:${sw.off ? TONES.cash : '#fff'};margin-bottom:4px">${sw.label}</div>
        <div style="position:relative;height:86px;width:24px;margin:0 auto 6px;background:#111;border:1px solid #555;overflow:hidden">
          <div style="position:absolute;left:0;right:0;bottom:0;height:${safePct}%;background:rgba(80,255,120,.22);border-top:1px dashed ${TONES.cash}"></div>
          <div style="position:absolute;left:2px;right:2px;bottom:0;height:${pct}%;background:${barCol}"></div>
        </div>
        <div style="font-size:14px;color:${sw.off ? TONES.cash : safe ? TONES.cash : '#ccc'}">${sw.off ? 'OFF' : `[${i + 1}]`}</div>
      </div>`;
    }).join('');
    const hint = this.body.querySelector('.ui-hint')!;
    hint.innerHTML = r.state === 'won'
      ? 'Power cut silently!'
      : r.state === 'lost'
        ? 'Short circuit! Breaker blew loud!'
        : `Flip each switch when its load drops into the green zone. <kbd>A</kbd><kbd>D</kbd> select · <kbd>Space</kbd> or <kbd>1-${r.switches.length}</kbd> flip · ${r.grade.tries - r.strikes} faults left · <kbd>E</kbd> stop`;
  }
}
