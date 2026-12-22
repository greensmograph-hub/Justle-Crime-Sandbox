import type { Sfx } from '../audio';
import type { KeypadRules } from '../game/keypad';
import type { MiniGame, Outcome } from '../game/minigame';
import { TONES } from './tone';

/** Draws the alarm keypad and passes the keys on. `left` is the seconds before the alarm sounds, or null. */
export class KeypadView implements MiniGame {
  private body!: HTMLElement; private said = ''; private at = 0; private drift = 0; private end = 0; private quit = false;
  constructor(readonly pad: KeypadRules, private left: () => number | null, private play: (n: Sfx) => void) {}
  mount(el: HTMLElement) {
    el.innerHTML = '<div class="theft"><div class="ui-title">Alarm keypad</div><div class="pad"></div><div class="ui-hint"></div></div>';
    this.body = el.querySelector('.theft')!; this.draw();
  }
  key(code: string, down: boolean) {
    if (code === 'KeyE') { this.quit = down; return; }
    if (!down) return;
    const digit = /^(Digit|Numpad)([1-9])$/.exec(code);
    if (digit) this.pad.type(+digit[2]); else if (code === 'Backspace') this.pad.erase();
    else if (code === 'KeyA' || code === 'ArrowLeft') this.at = (this.at + 3) % 4; else if (code === 'KeyD' || code === 'ArrowRight') this.at = (this.at + 1) % 4;
    else if (code === 'Space' || code === 'Mouse0') this.pad.type(this.pad.worn[this.at]);
  }
  move(dx: number) { this.drift += dx; if (Math.abs(this.drift) > 55) { this.at = (this.at + (dx > 0 ? 1 : 3)) % 4; this.drift = 0; } }
  step(dt: number): Outcome | null {
    for (const s of this.pad.sounds.splice(0)) this.play(s); this.draw();
    if (this.quit && this.pad.state === 'open') return 'quit';
    return this.pad.state === 'open' ? null : (this.end += dt) > 0.5 ? this.pad.state : null;
  }
  private draw() {
    const p = this.pad, t = this.left(), key = `${p.past.length}|${p.entry}|${this.at}|${p.state}|${t === null ? '' : Math.ceil(t)}`; if (key === this.said) return; this.said = key;
    const cell = (s: string, style = '') => `<span style="display:inline-block;min-width:2em;margin:2px;padding:2px 6px;border:2px solid rgba(255,255,255,.35);text-align:center;${style}">${s}</span>`;
    // A right place is filled and ticked, so it reads without colour.
    const past = p.past.map(r => `<div>${r.keys.map((k, i) => cell(r.right[i] ? `${k} ✓` : `${k}`, r.right[i] ? `background:${TONES.cash};color:#000;` : '')).join('')}</div>`).join('');
    const now = p.state === 'open' ? `<div>${[0, 1, 2, 3].map(i => cell(p.entry[i]?.toString() ?? '·', 'border-style:dashed;')).join('')}</div>` : '';
    this.body.querySelector('.pad')!.innerHTML = `<div style="font-size:24px;text-align:center">${past}${now}<div style="margin-top:8px">${p.worn.map((k, i) => cell(String(k), i === this.at ? `border-color:${TONES.goal};` : '')).join('')}</div></div>`;
    const hint = this.body.querySelector('.ui-hint')!;
    hint.innerHTML = p.state === 'won' ? 'Disarmed' : p.state === 'lost' ? 'The alarm!' : `Find the order of the worn keys. Number keys, or <kbd>A</kbd><kbd>D</kbd> and <kbd>Space</kbd>. ${p.tries - p.past.length} tries left${t === null ? '' : `, <b>${Math.ceil(t)}s</b> before the alarm`}. <kbd>E</kbd> stop`;
  }
}
