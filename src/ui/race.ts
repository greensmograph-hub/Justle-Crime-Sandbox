import type { Sfx } from '../audio';
import type { MiniGame, Outcome } from '../game/minigame';
import { CLOSE, SAID, type Drag } from '../game/race';
import { STRIP, type Move } from '../sim/dragrace';
import { TONES } from './tone';

/** The window of a race: the strip itself, drawn by src/render/strip.ts, with the rev gauge, the lights and the names over it. */
const W = 960, H = 430, GOOD: Move[] = ['launch', 'clean', 'boost'];
const OFF = '#3a3d44', from = Math.PI * 0.75, sweep = Math.PI * 1.5, at = (revs: number) => from + sweep * Math.min(1, revs / 1.06);
export class RaceView implements MiniGame {
  readonly still = true; readonly picture: CanvasRenderingContext2D; private box: HTMLCanvasElement; private hint!: HTMLElement; private pedals = new Set<string>(); private over: Outcome | null = null; private told = '';
  constructor(readonly race: Drag, private play: (n: Sfx, v?: number) => void) { this.box = document.createElement('canvas'); this.box.width = W; this.box.height = H; this.box.setAttribute('role', 'img'); this.picture = this.box.getContext('2d')!; }
  mount(el: HTMLElement) {
    const { sides, mine } = this.race; el.innerHTML = `<div class="race"><div class="ui-title"></div><div class="ui-hint keys">${mine ? '<kbd>W</kbd> hold the revs <kbd>Space</kbd> go, then change up <kbd>Shift</kbd> boost' : '<kbd>E</kbd> look away'}</div><div class="ui-hint says"></div></div>`;
    el.querySelector('.ui-title')!.textContent = `${sides[0].name} against ${sides[1].name}`; this.box.setAttribute('aria-label', `A race: ${sides[0].name} against ${sides[1].name}`); el.querySelector('.ui-title')!.after(this.box); this.hint = el.querySelector('.says')!;
  }
  key(code: string, down: boolean) {
    const { race } = this; if (!race.mine) { if (down && (code === 'KeyE' || code === 'Space' || code === 'Enter')) this.over = 'quit'; return; }
    if (code === 'KeyW' || code === 'ArrowUp') { if (down) this.pedals.add(code); else this.pedals.delete(code); race.gas(this.pedals.size > 0); return; }
    if (!down) return; if (race.won !== null && (code === 'Space' || code === 'KeyE' || code === 'Enter')) { if (this.after > 0.7) this.over = race.won ? 'lost' : 'won'; return; }
    if (code === 'Space' || code === 'Mouse0') race.clutch(); else if (code === 'ShiftLeft' || code === 'ShiftRight' || code === 'KeyF') race.boost();
  }
  move() {}
  private after = 0;
  step(dt: number): Outcome | null {
    const { race } = this; race.step(dt); if (race.won !== null) this.after += dt; for (const [s, v] of race.sounds.splice(0)) this.play(s, v); const say = this.advice(); if (say !== this.told) this.hint.textContent = this.told = say;
    return this.over ?? (race.done ? (race.won ? 'lost' : 'won') : null);
  }
  private advice() {
    const { race } = this, r = race.runs[0]; if (race.won !== null) { const w = race.sides[race.won].name; return `${w} ${w === 'You' ? 'win' : 'wins'} ${race.by}`; } if (!race.mine) return '';
    if (!r.out) return race.t < 0 ? 'Keep the needle in the green, and wait for the light' : 'Go!'; if (r.foul) return 'You went before the light'; if (r.blown) return 'The engine let go. Too long in the red'; return r.gear < STRIP.gears.length - 1 ? 'Change up when the needle is in the green' : r.boosts ? 'Top gear. Use the boost' : 'Top gear. Hold on';
  }
  /** Everything over the picture. Called once the strip has been drawn. */
  paint() {
    const { race, picture: g } = this, [a, b] = race.runs; g.imageSmoothingEnabled = true; const font = (n: number) => { g.font = `${n * 1.25}px "Jersey 10", sans-serif`; };
    const text = (s: string, x: number, y: number, c = '#fff', align: CanvasTextAlign = 'left') => { g.textAlign = align; g.fillStyle = 'rgba(0,0,0,.75)'; g.fillText(s, x + 2, y + 2); g.fillStyle = c; g.fillText(s, x, y); };
    // How far along both are.
    g.fillStyle = 'rgba(0,0,0,.6)'; g.fillRect(180, 14, 600, 22); g.fillStyle = 'rgba(255,255,255,.25)'; g.fillRect(192, 24, 576, 2); g.fillStyle = '#fff'; g.fillRect(766, 18, 3, 14);
    for (const [r, c] of [[b, TONES.goal], [a, TONES.you]] as const) { g.fillStyle = c; g.beginPath(); g.arc(192 + 576 * Math.min(1, r.x / STRIP.long), 25, 7, 0, 7); g.fill(); }
    font(16); text(race.sides[0].name, 192, 54, TONES.you); text(race.sides[1].name, 768, 54, TONES.goal, 'right');
    // Neck and neck, it says so.
    if (race.won === null && race.far > 0.6 && race.gap < CLOSE && Math.floor(race.clock * 4) % 2 === 0) { font(24); text('Neck and neck', W / 2, 62, TONES.goal, 'center'); }
    if (race.won !== null) this.confetti();
    this.lights(); if (race.mine) this.dial(); else { font(20); text(`${Math.round(a.v * 3.6)} km/h`, 20, H - 20, TONES.you); text(`${Math.round(b.v * 3.6)} km/h`, W - 20, H - 20, TONES.goal, 'right'); }
    const s = race.said; if (s && s.ago < 1.1 && SAID[s.is] && race.won === null) { g.globalAlpha = Math.min(1, (1.1 - s.ago) * 3); font(34 + Math.max(0, 0.15 - s.ago) * 80); text(SAID[s.is], W / 2, 150, GOOD.includes(s.is) ? TONES.cash : TONES.bad, 'center'); g.globalAlpha = 1; }
    if (race.won !== null) { font(52); const you = race.mine; text(you ? (race.won ? 'You lose' : 'You win') : `${race.sides[race.won].name} wins`, W / 2, 165, you && race.won ? TONES.bad : TONES.cash, 'center'); font(20); text(race.by, W / 2, 195, '#fff', 'center'); if (race.photo) { font(26 + Math.max(0, 0.3 - this.after) * 40); text('Photo finish!', W / 2, 228, TONES.goal, 'center'); } }
  }
  /** Bits of paper thrown over the finish, unless it was the player who lost. */
  private confetti() {
    const { race, picture: g } = this; if (race.mine && race.won) return; const t = this.after;
    for (let i = 0; i < 90; i++) { const x = ((i * 0.6180339) % 1) * W + Math.sin(t * 3 + i) * 18, y = -40 - ((i * 0.3819661) % 1) * 190 + t * (130 + (i % 7) * 22); if (y < 0 || y > H) continue; g.fillStyle = [TONES.you, TONES.goal, TONES.cash, '#fff'][i % 4]; g.fillRect(x, y, 6, 3 + 6 * Math.abs(Math.sin(t * 7 + i))); }
  }
  private lights() {
    const { race, picture: g } = this; if (race.t > 1.3) return; g.globalAlpha = Math.min(1, (1.3 - race.t) * 3); g.fillStyle = 'rgba(8,8,10,.88)'; g.beginPath(); g.roundRect(W / 2 - 92, 70, 184, 48, 8); g.fill();
    for (let i = 0; i < 4; i++) { const on = i < 3 ? race.lamps > i && race.lamps < 4 : race.lamps === 4; g.fillStyle = !on ? OFF : i < 3 ? '#ffb02e' : TONES.cash; g.shadowColor = g.fillStyle; g.shadowBlur = on ? 18 : 0; g.beginPath(); g.arc(W / 2 - 66 + i * 44, 94, 15, 0, 7); g.fill(); } g.shadowBlur = 0; g.globalAlpha = 1;
  }
  private dial() {
    const { race, picture: g } = this, r = race.runs[0], x = 112, y = H - 100, R = 78, arc = (a: number, b: number, c: string, w: number, q = R) => { g.beginPath(); g.arc(x, y, q, at(a), at(b)); g.strokeStyle = c; g.lineWidth = w; g.stroke(); };
    g.fillStyle = 'rgba(8,8,10,.82)'; g.beginPath(); g.arc(x, y, 94, 0, 7); g.fill(); arc(0, 1.06, OFF, 10); arc(STRIP.shift[1], 1.06, TONES.bad, 10);
    const band = !r.out || r.gear < STRIP.gears.length - 1 ? r.band : null, inside = !!band && r.revs >= band[0] && r.revs <= band[1]; if (band) arc(band[0], band[1], TONES.cash, inside ? 18 : 12);
    for (let i = 0; i <= 8; i++) { const q = at(i / 8), c = Math.cos(q), s = Math.sin(q); g.strokeStyle = '#fff'; g.lineWidth = i % 2 ? 1.5 : 3; g.beginPath(); g.moveTo(x + c * 64, y + s * 64); g.lineTo(x + c * (i % 2 ? 58 : 54), y + s * (i % 2 ? 58 : 54)); g.stroke(); }
    const n = at(r.revs) + (r.revs > 1 ? Math.sin(race.clock * 60) * 0.03 : 0); g.strokeStyle = inside ? TONES.cash : TONES.goal; g.lineWidth = 5; g.lineCap = 'round'; g.beginPath(); g.moveTo(x - Math.cos(n) * 12, y - Math.sin(n) * 12); g.lineTo(x + Math.cos(n) * 70, y + Math.sin(n) * 70); g.stroke(); g.lineCap = 'butt'; g.fillStyle = '#d7dce2'; g.beginPath(); g.arc(x, y, 8, 0, 7); g.fill();
    g.textAlign = 'center'; g.fillStyle = '#fff'; g.font = `${46 + race.kick * 14}px "Jersey 10", sans-serif`; g.fillText(r.out ? String(r.gear + 1) : 'N', x, y + 54); g.font = '19px "Jersey 10", sans-serif'; g.fillText(`${Math.round(r.v * 3.6)} km/h`, x, y + 76);
    // The bottle, which empties as it burns.
    const full = r.boosts ? 1 : r.boosting / STRIP.boost, bx = 222, by = H - 122; g.fillStyle = 'rgba(8,8,10,.82)'; g.beginPath(); g.roundRect(bx, by, 26, 100, 8); g.fill(); g.fillStyle = TONES.you; if (full > 0) { g.beginPath(); g.roundRect(bx + 4, by + 4 + 92 * (1 - full), 18, 92 * full, 5); g.fill(); } g.fillStyle = '#c3c8cf'; g.fillRect(bx + 8, by - 9, 10, 9); g.fillStyle = '#fff'; g.font = '19px "Jersey 10", sans-serif'; g.textAlign = 'left'; g.fillText('Boost', bx + 33, H - 26);
  }
  /** What the engines sound like, for src/audio.ts. */
  get noise() { const { race } = this, [a, b] = race.runs, off = race.won !== null ? 0.6 : 1, near = 1 / (1 + Math.abs(a.x - b.x) / 14), one = (r: typeof a) => ({ revs: r.blown ? 0.1 : r.revs, loud: r.blown ? 0.2 : off * (0.7 + 0.3 * (r.boosting > 0 ? 1.3 : r.revs)), skid: r.spin > 0 ? 1 : 0 }); return [{ ...one(a), pan: 0 }, { ...one(b), loud: one(b).loud * near, pan: Math.max(-0.8, Math.min(0.8, (b.x - a.x) / 25)) }]; }
}
