import './lockpick.css';
import { TONES } from './tone';
import { AuctionRules, REGULARS, stepAt, type AuctionSound } from '../game/auction';
import type { MiniGame, Outcome } from '../game/minigame';
import type { Thing } from '../sim/storage';
import { css } from '../render/signkit';

const W = 420, H = 190;
/** Bidding at the door of a storage unit. */
export class Auction implements MiniGame {
  readonly rules: AuctionRules; private g!: CanvasRenderingContext2D; private note!: HTMLElement; private hint!: HTMLElement; private end = 0;
  private shake = 0; private slam = 9; private flash = 0; private coins: { x: number; y: number; vx: number; vy: number }[] = [];
  /** A sale goes on whatever the hour. */ readonly still = true;
  constructor(private place: string, private things: Thing[], cash: number, private sound: (n: AuctionSound) => void, private turn: (dx: number, dy: number) => void) { this.rules = new AuctionRules(things, cash); }
  mount(el: HTMLElement) {
    const make = (c: string, html: string) => { const e = document.createElement('div'); e.className = c; e.innerHTML = html; el.append(e); return e; };
    make('ui-title', '').textContent = this.place;
    const cv = document.createElement('canvas'); cv.width = W; cv.height = H; cv.className = 'lock-view'; cv.setAttribute('role', 'img'); cv.setAttribute('aria-label', 'The bidding'); el.append(cv); this.g = cv.getContext('2d')!;
    this.note = make('lock-tries', ''); this.hint = make('ui-hint', '');
    this.draw();
  }
  key(code: string, down: boolean) {
    if (!down) return; const r = this.rules;
    if (code === 'Space' || code === 'Mouse0') r.bid(); else if (code === 'KeyF') r.bid(3); else if (code === 'KeyX') r.pass();
  }
  /** The player can still look about while they bid. */
  move(dx: number, dy: number) { this.turn(dx, dy); }
  step(dt: number): Outcome | null {
    const r = this.rules, was = r.leader, price = r.price; r.step(dt);
    for (const s of r.sounds.splice(0)) { this.sound(s); if (s === 'bid') this.shake = 1; if (s === 'gavel') { this.slam = 0; this.shake = 1.6; if (r.leader === -1) this.burst(); } }
    if (r.leader === -1 && (was !== -1 || r.price !== price)) this.flash = 1;
    this.shake = Math.max(0, this.shake - dt * 3); this.flash = Math.max(0, this.flash - dt * 2.5); this.slam += dt;
    for (const c of this.coins) { c.x += c.vx * dt; c.y += c.vy * dt; c.vy += 320 * dt; }
    this.draw();
    if (r.state === 'won' || r.state === 'lost') return (this.end += dt) > 1.4 ? r.state : null;
    return null;
  }
  private burst() { for (let i = 0; i < 40; i++) this.coins.push({ x: W / 2, y: 60, vx: (Math.random() - 0.5) * 320, vy: -80 - Math.random() * 180 }); }
  private draw() {
    const { g, rules: r } = this, dx = this.shake ? Math.round(Math.sin(performance.now() / 17) * 3 * this.shake) : 0;
    const box = (c: string, x: number, y: number, w: number, h: number) => { g.fillStyle = c; g.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h)); };
    const text = (t: string, x: number, y: number, size: number, c: string) => { g.fillStyle = c; g.font = `700 ${size}px "Arial Narrow", Arial, sans-serif`; g.textAlign = 'center'; g.fillText(t, x, y, W - 10); };
    g.clearRect(0, 0, W, H); g.save(); g.translate(dx, 0);
    if (r.state === 'look') {
      text('A LOOK FROM THE DOORWAY', W / 2, 30, 18, '#e8e4d8'); text(String(Math.ceil(r.look)), W / 2, 82, 46, TONES.goal);
      const seen = this.things.filter(t => !t.hidden).map(t => t.name);
      seen.slice(0, 6).forEach((n, i) => text(n, W / 4 + (i % 2) * (W / 2), 112 + Math.floor(i / 2) * 22, 14, '#b8b4a8'));
      if (seen.length > 6) text(`and ${seen.length - 6} more`, W / 2, 182, 13, '#8a867c');
    } else {
      text(`$${r.price}`, W / 2, 44 - this.flash * 3, 38 + Math.round(this.flash * 8), r.leader === -1 ? TONES.cash : '#e8e4d8');
      text(r.leader === -1 ? 'YOUR BID' : r.leader === -2 ? 'NO BIDS YET' : `${r.bidders[r.leader].name.toUpperCase()} HAS IT`, W / 2, 62, 13, r.leader === -1 ? TONES.cash : '#b8b4a8');
      r.bidders.forEach((b, i) => {
        const x = 70 + i * 140, up = Math.max(0, 1 - b.raised / 0.5) * 22, c = css(b.out ? 0x55534e : REGULARS[i].colour);
        box(c, x - 16, 124, 32, 34); box(b.out ? '#6a665e' : '#d8a888', x - 9, 108, 18, 16);
        if (!b.out) { box('#8a6a48', x + 18, 116 - up, 4, 30); box(r.leader === i ? TONES.goal : '#e8e4d8', x + 10, 100 - up, 20, 18); }
        text(b.name, x, 174, 14, b.out ? '#77736a' : '#e8e4d8'); if (b.out) text('OUT', x, 186, 11, '#c3352b');
        if (b.said > 0) { g.globalAlpha = Math.min(1, b.said); text(b.say.length > 24 ? b.say.slice(0, 24) : b.say, x, 88, 12, '#f2e6c9'); if (b.say.length > 24) text(b.say.slice(24), x, 101, 12, '#f2e6c9'); g.globalAlpha = 1; }
      });
      if (r.slam < 0.5 || r.state !== 'open') { const k = Math.min(1, r.slam / 0.12); g.save(); g.translate(W - 46, 46); g.rotate(-1.1 + k * 1.1); box('#8a5a38', -30, -4, 40, 8); box('#a8703f', 4, -16, 18, 32); g.restore(); }
      for (const c of this.coins) box('#f0c848', c.x, c.y, 5, 5);
    }
    g.restore();
    const note = r.state === 'won' ? 'SOLD to you' : r.state === 'lost' ? (r.leader >= 0 ? `Sold to ${r.bidders[r.leader].name}` : 'No sale') : r.calls === 1 ? 'Going once...' : r.calls === 2 ? 'Going twice...' : `You have $${r.cash}`;
    if (this.note.textContent !== note) { this.note.textContent = note; this.note.classList.toggle('cash', r.state === 'won'); this.note.classList.toggle('bad', r.state === 'lost' || r.calls === 2); }
    const hint = r.state === 'look' ? '<kbd>Space</kbd> Start the bidding &nbsp; <kbd>Esc</kbd> Walk away' : r.passed ? 'You are sitting this one out' : r.leader === -1 ? 'You are high. Wait for the hammer' : r.can() ? `<kbd>Space</kbd> Bid $${r.next()} &nbsp; <kbd>F</kbd> Jump to $${Math.min(r.cash, r.next(3))} &nbsp; <kbd>X</kbd> Sit out` : `The next bid, $${r.price + stepAt(r.price)}, is more than you have`;
    if (this.hint.innerHTML !== hint) this.hint.innerHTML = hint;
  }
}
