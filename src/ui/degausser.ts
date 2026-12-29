import type { Sfx } from '../audio';
import type { DegausserRules } from '../game/degausser';
import type { MiniGame, Outcome } from '../game/minigame';
import { TONES } from './tone';

/** PSX-styled view for the Backroom CCTV Tape Degausser mini-game. */
export class DegausserView implements MiniGame {
  private body!: HTMLElement;
  private end = 0;
  private quit = false;

  constructor(readonly rules: DegausserRules, private play: (n: Sfx) => void) {}

  mount(el: HTMLElement) {
    el.innerHTML = `<div class="theft" style="min-width:420px">
      <div class="ui-title">${this.rules.grade.name} · Tape Degausser</div>
      <div class="dg-body" style="padding:10px 6px"></div>
      <div class="ui-hint"></div>
    </div>`;
    this.body = el.querySelector('.theft')!;
    this.draw();
  }

  key(code: string, down: boolean) {
    if (code === 'KeyE') { this.quit = down; return; }
    if (code === 'Space' || code === 'Mouse0') this.rules.holding = down;
    else if (code === 'KeyA' || code === 'ArrowLeft') this.rules.moveDir = down ? -1 : this.rules.moveDir < 0 ? 0 : this.rules.moveDir;
    else if (code === 'KeyD' || code === 'ArrowRight') this.rules.moveDir = down ? 1 : this.rules.moveDir > 0 ? 0 : this.rules.moveDir;
  }

  move(dx: number) {
    this.rules.nudge(dx / 380);
  }

  step(dt: number): Outcome | null {
    this.rules.step(dt);
    for (const s of this.rules.sounds.splice(0)) this.play(s);
    this.draw();
    if (this.quit && this.rules.state === 'open') return 'quit';
    return this.rules.state === 'open' ? null : (this.end += dt) > 0.5 ? this.rules.state : null;
  }

  private draw() {
    const r = this.rules, body = this.body.querySelector('.dg-body')!;
    const bandL = Math.round((r.target - r.band / 2) * 100), bandW = Math.round(r.band * 100);
    const curX = Math.round(r.cursor * 100), prog = Math.round(r.progress * 100), tamp = Math.round(r.tamper * 100);
    const good = r.inBand();
    body.innerHTML = `
      <div style="font-size:15px;margin-bottom:4px;display:flex;justify-content:space-between">
        <span>Erase progress: <b style="color:${TONES.cash}">${prog}%</b></span>
        <span>Tamper: <b style="color:${tamp > 60 ? TONES.bad : '#ccc'}">${tamp}%</b></span>
      </div>
      <div style="height:10px;background:#1a1a1a;border:1px solid #555;margin-bottom:12px">
        <div style="height:100%;width:${prog}%;background:${TONES.cash}"></div>
      </div>
      <div style="position:relative;height:36px;background:#111;border:2px solid ${r.holding ? (good ? TONES.cash : TONES.bad) : '#666'};margin-bottom:10px">
        <div style="position:absolute;top:0;bottom:0;left:${bandL}%;width:${bandW}%;background:rgba(80,255,120,.26);border-left:2px solid ${TONES.cash};border-right:2px solid ${TONES.cash}"></div>
        <div style="position:absolute;top:-3px;bottom:-3px;left:calc(${curX}% - 4px);width:8px;background:${r.holding ? (good ? '#fff' : TONES.bad) : TONES.goal};border:1px solid #000"></div>
      </div>
      <div style="height:8px;background:#1a1a1a;border:1px solid #555">
        <div style="height:100%;width:${tamp}%;background:${TONES.bad}"></div>
      </div>`;
    const hint = this.body.querySelector('.ui-hint')!;
    hint.innerHTML = r.state === 'won'
      ? 'Tape wiped clean!'
      : r.state === 'lost'
        ? 'Tamper alarm tripped!'
        : `Track the green sweet spot with <kbd>A</kbd><kbd>D</kbd> or mouse and hold <kbd>Space</kbd> / click to wipe. <kbd>E</kbd> stop`;
  }
}
