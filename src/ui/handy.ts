import './handy.css';
import type { Sfx } from '../audio';
import { BOARD, HELP, SLIPS, TITLES, type Ev, type Game as Kind, type Repair } from '../game/handyRules';
import type { MiniGame, Outcome } from '../game/minigame';
import { TONES } from './tone';

const W = BOARD.w, H = BOARD.h, INK = '#f4f1ea', DARK = '#0d0e11', WIRES = ['#ff4d4d', '#3fa8ff', '#ffd23f', '#35d07f'];
interface Bit { x: number; y: number; vx: number; vy: number; t: number; life: number; c: string; s: number; fall: number; spin: number }
interface Word { x: number; y: number; t: number; text: string; c: string }
/** A board or a screw that has come away and is falling out of the picture. */
interface Loose { x: number; y: number; vx: number; vy: number; a: number; va: number; w: number; h: number; c: string }
const DUST: Record<Kind, string[]> = { boards: ['#c89a68', '#8a6844', '#e8d0a8'], boiler: ['#ffb040', '#ff6a2a', '#fff2b0'], fusebox: ['#fff2b0', '#8fd8ff', '#ffffff'], hinges: ['#c8a878', '#d8d8d8', '#8a7a68'], flood: ['#7cc0ff', '#bfe4ff', '#3f7ab0'], patch: ['#e8e4d8', '#bcb4a4', '#8a8478'] };
/** What each stage sounds like while the button is working, and when something comes right. */
export const WORK: Record<string, Sfx> = { pry: 'crackle', screws: 'crank', pressure: 'pour', lift: 'rattle', pump: 'pour', wipe: 'step', spread: 'step', seek: 'drip' };
export const RIGHT: Record<string, Sfx> = { pry: 'snap', wipe: 'done', valves: 'latch', pressure: 'unlock', pilot: 'whoosh', pull: 'pin', wires: 'click', lift: 'latch', screws: 'pin', latch: 'shut', seek: 'chime', crank: 'unlock', pump: 'done', spread: 'done' };

/** Shows one of the repair games, with all the noise and mess that goes with the work. */
export class Handy implements MiniGame {
  private g!: CanvasRenderingContext2D; private head!: HTMLElement; private note!: HTMLElement; private steps!: HTMLElement;
  private t = 0; private end = 0; private quit = false; private keys = new Set<string>(); private shake = 0; private flash = 0; private flashC = INK; private bits: Bit[] = []; private words: Word[] = []; private loose: Loose[] = []; private shown = new Set<number>(); private starred = 0;
  constructor(readonly rules: Repair, private title: string, private play: (n: Sfx, v?: number) => void) {}

  mount(el: HTMLElement) {
    el.innerHTML = '<div class="handy"><div class="ui-title"></div><div class="handy-steps"></div><div class="ui-hint"></div><canvas class="handy-view" role="img"></canvas><div class="ui-hint"></div><div class="ui-hint keys"><kbd>Mouse</kbd> or <kbd>WASD</kbd> move &nbsp; <kbd>Click</kbd> or <kbd>Space</kbd> work &nbsp; <kbd>E</kbd> leave it</div></div>';
    const q = (s: string) => el.querySelector<HTMLElement>(s)!;
    q('.ui-title').textContent = this.title; this.steps = q('.handy-steps'); [this.head, this.note] = [...el.querySelectorAll<HTMLElement>('.ui-hint')];
    const cv = el.querySelector('canvas')!, k = Math.min(2, devicePixelRatio || 1); cv.width = W * k; cv.height = H * k; cv.setAttribute('aria-label', this.title); this.g = cv.getContext('2d')!; this.g.scale(k, k);
    this.steps.replaceChildren(...this.rules.stages.map(() => document.createElement('span'))); this.captions(); this.draw();
  }
  private captions() {
    const r = this.rules; this.head.textContent = TITLES[r.stage]; this.note.textContent = HELP[r.stage];
    [...this.steps.children].forEach((c, i) => (c.className = i < r.at || r.state === 'won' ? 'done' : i === r.at ? 'on' : ''));
  }
  key(code: string, down: boolean) {
    if (code === 'KeyE') { if (down) this.quit = true; return; }
    if (code === 'Space' || code === 'Mouse0') { this.rules.press(down); return; }
    if (down && this.rules.stage === 'crank') { if (code === 'KeyA' || code === 'ArrowLeft') this.rules.tap('left'); if (code === 'KeyD' || code === 'ArrowRight') this.rules.tap('right'); return; }
    if (down) this.keys.add(code); else this.keys.delete(code);
  }
  move(dx: number, dy: number) { this.rules.move(dx * 0.9, dy * 0.9); }
  step(dt: number): Outcome | null {
    const r = this.rules; this.t += dt;
    const k = (a: string, b: string) => (this.keys.has(a) || this.keys.has(b) ? 1 : 0), dx = k('KeyD', 'ArrowRight') - k('KeyA', 'ArrowLeft'), dy = k('KeyS', 'ArrowDown') - k('KeyW', 'ArrowUp');
    if (dx || dy) r.move(dx * 240 * dt, dy * 240 * dt);
    r.step(dt);
    for (const e of r.events.splice(0)) this.react(e);
    this.fx(dt); this.draw();
    if (this.quit && r.state === 'open') return 'quit';
    if (r.state === 'open') return null;
    // The stars go up one at a time, and the picture holds long enough to enjoy them.
    this.end += dt;
    while (this.starred < r.stars && this.end > 0.45 + this.starred * 0.28) { this.starred++; this.play('pin', 0.9); this.spray(W / 2 + (this.starred - 2) * 56, H / 2 + 26, 14, ['#ffd23f', '#fff2b0', INK], 160); this.shake = Math.max(this.shake, 0.12); }
    return this.end > (r.state === 'won' ? 1.9 : 1.1) ? r.state : null;
  }

  private react(e: Ev) {
    const c = DUST[this.rules.game], what = e.what ?? '';
    if (e.t === 'work') { this.play(WORK[what] ?? 'tick', what === 'seek' ? 0.25 + 0.75 * this.rules.heat : 0.45); this.spray(e.x, e.y, 2, c, 70); this.shake = Math.max(this.shake, 0.03); return; }
    if (e.t === 'tick') { this.play('tick', 0.7); this.spray(e.x, e.y, 3, c, 60); return; }
    if (e.t === 'stage') { this.captions(); this.play('latch', 0.6); this.shown.clear(); this.loose = []; this.flash = 0.25; this.flashC = INK; return; }
    if (e.t === 'good') {
      if (e.text !== 'NEXT') { this.play(RIGHT[what] ?? 'pin'); if (this.rules.combo > 2) this.play('tick', 1); }
      this.spray(e.x, e.y, 16 + Math.min(16, this.rules.combo * 3), [...c, TONES.cash], 170); this.shake = Math.max(this.shake, 0.1); this.flash = 0.16; this.flashC = TONES.cash;
      if (e.text) this.words.push({ x: e.x, y: e.y - 14, t: 0, text: e.text, c: TONES.cash });
      if (what === 'pry') this.fling(e.y);
      return;
    }
    if (e.t === 'bad') {
      this.play(what === 'pry' ? 'glass' : this.rules.game === 'fusebox' ? 'crackle' : 'slip'); if (what === 'pry') this.cracks.push([e.x, e.y]);
      this.spray(e.x, e.y, 22, this.rules.game === 'fusebox' ? ['#8fd8ff', '#ffffff', '#ffd23f'] : [TONES.bad, ...c], 210); this.shake = 0.35; this.flash = 0.35; this.flashC = this.rules.game === 'fusebox' ? '#bfe8ff' : TONES.bad;
      if (e.text) this.words.push({ x: e.x, y: e.y - 14, t: 0, text: e.text, c: TONES.bad });
      return;
    }
    this.captions(); this.shake = 0.4;
    if (e.t === 'won') { this.play('done'); this.play('cheer', 0.5); this.flash = 0.4; this.flashC = INK; for (let x = 40; x < W; x += 50) this.spray(x, -4, 9, ['#ffd23f', '#35d07f', '#3fa8ff', '#ff6ab0', INK], 130, 2.2); }
    else { this.play('crash', 0.6); this.flash = 0.5; this.flashC = TONES.bad; }
  }
  private cracks: [number, number][] = [];
  private fling(y: number) {
    const b = Math.max(0, Math.min(2, Math.round((y - 66) / 66)));
    if (this.shown.has(b) || this.rules.items.filter(q => Math.abs(q.y - (66 + b * 66)) < 20).some(q => !q.done)) return;
    this.shown.add(b); this.play('drop'); this.loose.push({ x: W / 2, y: 66 + b * 66, vx: (Math.random() - 0.5) * 90, vy: -120, a: 0, va: (Math.random() - 0.5) * 4, w: 280, h: 30, c: ['#9a7a58', '#7c6044', '#8c6a48'][b] });
  }
  private spray(x: number, y: number, n: number, colors: string[], speed: number, life = 0.7) {
    for (let i = 0; i < n && this.bits.length < 220; i++) { const a = Math.random() * 6.283, v = speed * (0.3 + Math.random() * 0.7); this.bits.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - speed * 0.5, t: 0, life: life * (0.6 + Math.random() * 0.6), c: colors[i % colors.length], s: 2 + Math.random() * 3.5, fall: 420, spin: Math.random() * 8 }); }
  }
  private fx(dt: number) {
    this.shake = Math.max(0, this.shake - dt); this.flash = Math.max(0, this.flash - dt);
    for (let i = this.bits.length - 1; i >= 0; i--) { const b = this.bits[i]; if ((b.t += dt) > b.life) { this.bits.splice(i, 1); continue; } b.vy += b.fall * dt; b.x += b.vx * dt; b.y += b.vy * dt; }
    for (let i = this.words.length - 1; i >= 0; i--) if ((this.words[i].t += dt) > 0.9) this.words.splice(i, 1);
    for (const p of this.loose) { p.vy += 640 * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.a += p.va * dt; }
  }

  // ---------- drawing ----------
  private box(c: string, x: number, y: number, w: number, h: number) { this.g.fillStyle = c; this.g.fillRect(x, y, w, h); }
  private dot(c: string, x: number, y: number, r: number) { const { g } = this; g.fillStyle = c; g.beginPath(); g.arc(x, y, Math.max(0, r), 0, 7); g.fill(); }
  private line(pts: number[][], c: string, w = 2) { const { g } = this; g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.strokeStyle = c; g.lineWidth = w; g.stroke(); }
  private text(s: string, x: number, y: number, size: number, c: string, edge = true) { const { g } = this; g.font = `${size}px "Jersey 10", sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; if (edge) { g.lineWidth = 4; g.strokeStyle = DARK; g.strokeText(s, x, y); } g.fillStyle = c; g.fillText(s, x, y); }
  /** A ring that fills as something comes along, with the share of it that is enough marked. */
  private ring(x: number, y: number, r: number, v: number, c: string, mark?: number) {
    const { g } = this, at = (k: number) => -Math.PI / 2 + Math.PI * 2 * k;
    g.lineWidth = 5; g.strokeStyle = 'rgba(8,9,11,.6)'; g.beginPath(); g.arc(x, y, r, 0, 7); g.stroke();
    g.strokeStyle = c; g.beginPath(); g.arc(x, y, r, at(0), at(Math.min(1, v))); g.stroke();
    if (mark !== undefined) this.line([[x + Math.cos(at(mark)) * (r - 6), y + Math.sin(at(mark)) * (r - 6)], [x + Math.cos(at(mark)) * (r + 6), y + Math.sin(at(mark)) * (r + 6)]], INK, 3);
  }
  private bar(x: number, y: number, w: number, v: number, c: string, label: string) { this.box('rgba(8,9,11,.7)', x - 2, y - 2, w + 4, 12); this.box(c, x, y, w * Math.max(0, Math.min(1, v)), 8); this.text(label, x + w / 2, y - 10, 14, INK); }
  /** An upright gauge with a green band on it. */
  private gauge(x: number, label: string) {
    const r = this.rules, y = 36, h = 190, Y = (v: number) => y + h - v * h;
    this.box(DARK, x - 4, y - 4, 40, h + 8); this.box('#23262d', x, y, 32, h); this.box('rgba(53,208,127,.45)', x, Y(r.hi), 32, Y(r.lo) - Y(r.hi)); this.box(TONES.bad, x, Y(1), 32, 5);
    const inside = r.v >= r.lo && r.v <= r.hi; this.box(inside ? TONES.cash : INK, x - 6, Y(r.v) - 3, 44, 6);
    this.text(label, x + 16, y + h + 18, 16, INK);
  }

  private draw() {
    const { g, rules: r } = this, stage = r.stage;
    g.clearRect(0, 0, W, H); g.save(); if (this.shake > 0) g.translate((Math.random() - 0.5) * this.shake * 36, (Math.random() - 0.5) * this.shake * 36);
    this.box('#15171c', -20, -20, W + 40, H + 40);
    if (stage === 'pry' || stage === 'wipe') this.window_();
    else if (stage === 'pull' && (r.kind === 'fuses' || r.kind === 'sign')) this.fuses();
    else if (stage === 'wires') this.wires();
    else if (stage === 'lift' || stage === 'latch') this.doorway();
    else if (stage === 'screws') this.screws();
    else if (stage === 'seek' || stage === 'crank' || stage === 'pump') this.water();
    else if (stage === 'valves' || stage === 'pressure' || stage === 'pilot') this.boiler();
    else this.wall();
    for (const p of this.loose) { g.save(); g.translate(p.x, p.y); g.rotate(p.a); this.box(p.c, -p.w / 2, -p.h / 2, p.w, p.h); this.box('rgba(0,0,0,.3)', -p.w / 2, p.h / 2 - 5, p.w, 5); g.restore(); }
    for (const b of this.bits) { g.save(); g.globalAlpha = Math.min(1, (b.life - b.t) * 4); g.translate(b.x, b.y); g.rotate(b.spin + b.t * 9); this.box(b.c, -b.s / 2, -b.s / 2, b.s, b.s * 0.7); g.restore(); }
    for (const w of this.words) { const k = Math.min(1, w.t / 0.12); g.save(); g.globalAlpha = Math.min(1, (0.9 - w.t) * 3); this.text(w.text, Math.max(70, Math.min(W - 70, w.x)), Math.max(16, w.y - w.t * 34), 22 + (1 - k) * 18, w.c); g.restore(); }
    if (this.flash > 0) { g.globalAlpha = Math.min(0.55, this.flash * 1.4); this.box(this.flashC, -20, -20, W + 40, H + 40); g.globalAlpha = 1; }
    if (r.state === 'open') this.cursor();
    // Lives, as the slips still to spare, and the run of good work.
    for (let i = 0; i < SLIPS; i++) this.box(i < SLIPS - r.slips ? TONES.cash : '#4a2a2a', 10 + i * 14, 8, 10, 10);
    if (r.combo > 1 && r.state === 'open') this.text(`x${r.combo}`, W - 30, 18, 24 + Math.min(12, r.combo), TONES.goal);
    g.restore();
    if (r.state !== 'open') this.result();
  }
  private cursor() {
    const { rules: r, g } = this, { x, y, held } = r, s = r.stage; if (s === 'pilot' || s === 'latch' || s === 'pressure' || s === 'lift' || s === 'pump') return;
    g.save(); g.translate(x, y);
    if (s === 'pry') { g.rotate(held ? -0.55 - (r.heat * Math.sin(this.t * 60)) * 0.08 : -0.2); this.line([[2, 2], [30, 46]], DARK, 11); this.line([[2, 2], [30, 46]], '#c84a3a', 7); this.line([[-10, -6], [2, 2], [-4, 8]], '#c8ccd0', 6); }
    else if (s === 'screws') { g.rotate(0.6); this.box('#3a3d44', -6, 10, 12, 30); this.box(TONES.goal, -12, 30, 24, 22); this.line([[0, 0], [0, 12]], '#dfe4ea', 4); if (held) for (let i = 0; i < 3; i++) this.box(INK, -9 + ((this.t * 90 + i * 8) % 18), 12 + i * 3, 3, 2); }
    else if (s === 'wipe') { g.rotate(Math.sin(this.t * 14) * (held ? 0.3 : 0.05)); this.box('#e8d8a8', -20, -13, 40, 26); this.box('#c8b888', -20, 5, 40, 8); }
    else if (s === 'spread') { g.rotate(-0.4 + (held ? Math.sin(this.t * 16) * 0.2 : 0)); this.box('#c8ccd0', -24, -8, 48, 16); this.box('#e8e4d8', -20, -6, 40, 6); this.box('#8d6641', -5, 8, 10, 26); }
    else if (s === 'seek') { g.strokeStyle = INK; g.lineWidth = 3; g.beginPath(); g.arc(0, 0, 14 + Math.sin(this.t * (4 + r.heat * 16)) * r.heat * 4, 0, 7); g.stroke(); this.line([[10, 10], [30, 30]], INK, 6); this.ring(0, 0, 22, r.heat, r.heat > 0.85 ? TONES.cash : TONES.goal); }
    else { this.line([[0, -14], [0, -5]], INK, 2); this.line([[0, 5], [0, 14]], INK, 2); this.line([[-14, 0], [-5, 0]], INK, 2); this.line([[5, 0], [14, 0]], INK, 2); this.dot(held ? TONES.cash : INK, 0, 0, held ? 5 : 2); }
    g.restore();
  }
  private result() {
    const { g, rules: r } = this, won = r.state === 'won', k = Math.min(1, this.end / 0.16), word = !won ? 'BOTCHED' : r.stars === 3 ? 'FLAWLESS' : r.stars === 2 ? 'SOLID WORK' : 'IT’LL HOLD', c = won ? TONES.cash : TONES.bad;
    g.save(); g.fillStyle = `rgba(8,9,11,${0.55 * k})`; g.fillRect(0, 0, W, H); g.translate(W / 2, H / 2 - 22); g.rotate(-0.07); g.scale(2.6 - 1.6 * k, 2.6 - 1.6 * k);
    this.box('rgba(8,9,11,.9)', -120, -30, 240, 60); g.strokeStyle = c; g.lineWidth = 4; g.strokeRect(-120, -30, 240, 60); this.text(word, 0, 3, 46, c, false); g.restore();
    if (won) for (let i = 0; i < 3; i++) this.star(W / 2 + (i - 1) * 56, H / 2 + 36, i < this.starred ? 21 : 15, i < this.starred ? '#ffd23f' : '#3a3d44');
    for (const b of this.bits) this.box(b.c, b.x - 2, b.y - 2, b.s, b.s);
  }
  private star(x: number, y: number, r: number, c: string) { const { g } = this; g.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + (i * Math.PI) / 5, k = i % 2 ? r * 0.45 : r; g.lineTo(x + Math.cos(a) * k, y + Math.sin(a) * k); } g.closePath(); g.fillStyle = c; g.fill(); g.lineWidth = 2; g.strokeStyle = DARK; g.stroke(); }

  /** The window, with daylight coming in as the boards go. */
  private window_() {
    const { rules: r } = this, pry = r.stage === 'pry', left = pry ? r.items.filter(q => !q.done).length / 6 : 0, clean = pry ? 0 : r.items.filter(q => q.done).length / r.items.length;
    this.box('#5a4a3e', 0, 0, W, H); for (let y = 0; y < H; y += 30) this.line([[0, y], [W, y]], 'rgba(0,0,0,.18)', 2);
    this.box('#2a2420', 104, 22, 272, 226);
    const sky = this.g.createLinearGradient(0, 30, 0, 240); sky.addColorStop(0, '#9fd0ff'); sky.addColorStop(1, '#ffd9a0'); this.g.fillStyle = sky; this.g.fillRect(112, 30, 256, 210);
    // The city outside.
    for (let i = 0; i < 8; i++) { const h = 50 + ((i * 47) % 70); this.box('#4a5468', 112 + i * 32, 240 - h, 30, h); for (let y = 240 - h + 8; y < 232; y += 16) this.box('#ffd23f', 120 + i * 32, y, 5, 6); }
    this.box('#d8d0c0', 236, 30, 8, 210); this.box('#d8d0c0', 112, 132, 256, 8);
    for (const [x, y] of this.cracks) for (let i = 0; i < 7; i++) { const a = i * 0.9 + x, len = 22 + ((i * 31) % 40); this.line([[x, y], [x + Math.cos(a) * len * 0.5, y + Math.sin(a) * len * 0.5 + 4], [x + Math.cos(a + 0.2) * len, y + Math.sin(a + 0.2) * len]], 'rgba(255,255,255,.85)', 1.5); }
    if (!pry) {
      for (const q of r.items) if (!q.done) { this.g.globalAlpha = 0.85 * (1 - q.v); this.dot('#5a4a34', q.x, q.y, 34); this.dot('#3c3426', q.x + 8, q.y - 5, 18); this.g.globalAlpha = 1; }
      if (clean > 0.5) for (let i = 0; i < 6; i++) if ((Math.floor(this.t * 5) + i) % 3 === 0) this.star(132 + ((i * 97) % 216), 50 + ((i * 53) % 170), 6, INK);
      return;
    }
    // Light through the gaps.
    const { g } = this; g.save(); g.globalAlpha = (1 - left) * 0.22; g.fillStyle = '#fff2c0'; for (let i = 0; i < 4; i++) { g.beginPath(); g.moveTo(130 + i * 62, 40); g.lineTo(160 + i * 62, 40); g.lineTo(110 + i * 80, H); g.lineTo(40 + i * 80, H); g.fill(); } g.restore();
    for (let b = 0; b < 3; b++) {
      const pair = r.items.slice(b * 2, b * 2 + 2); if (pair.every(q => q.done)) continue;
      const y = 66 + b * 66, sag = pair[0].done ? 0.09 : pair[1].done ? -0.09 : 0;
      g.save(); g.translate(pair[0].done ? 348 : pair[1].done ? 132 : 240, y); g.rotate(-sag); const x = pair[0].done ? -236 : pair[1].done ? -44 : -140;
      this.box(['#9a7a58', '#7c6044', '#8c6a48'][b], x, -16, 280, 32); this.box('rgba(0,0,0,.3)', x, 11, 280, 5); for (let i = 0; i < 6; i++) this.line([[x + 20 + i * 44, -8 + (i % 3) * 7], [x + 44 + i * 44, -8 + (i % 3) * 7]], 'rgba(40,24,10,.45)', 1.5); g.restore();
    }
    for (const q of r.items) if (!q.done) { const up = q.v * 13; this.line([[q.x, q.y], [q.x, q.y - up]], '#c8ccd0', 4); this.dot(DARK, q.x, q.y - up, 8); this.dot('#aab0b8', q.x, q.y - up, 6); if (q.v > 0) this.ring(q.x, q.y - up, 13, q.v, TONES.cash); }
    this.bar(180, 254, 120, r.heat, r.heat > 0.7 ? TONES.bad : TONES.goal, 'GLASS');
    if (r.heat > 0.7) this.line([[232, 90], [250, 118], [238, 142]], `rgba(255,255,255,${(r.heat - 0.7) * 2.5})`, 2);
  }
  private boiler() {
    const { rules: r, g } = this, lit = r.stage === 'pilot' && r.done >= 1, warm = r.stage === 'valves' ? 0 : r.stage === 'pressure' ? r.v : 0.8;
    this.box('#2a2420', 0, 0, W, H); for (let y = 8; y < H; y += 24) for (let x = (y / 24) % 2 ? -20 : 0; x < W; x += 56) this.box('#3a302a', x, y, 52, 20);
    if (r.stage === 'valves') {
      this.line([[0, 140], [W, 140]], '#6a7078', 26); this.line([[0, 132], [W, 132]], '#8a9098', 5);
      for (const q of r.items) {
        this.dot(DARK, q.x, q.y, 44); this.dot(q.done ? '#2f8a55' : '#a8382c', q.x, q.y, 40); this.dot('#2a2d33', q.x, q.y, 26);
        const a = -Math.PI / 2 + q.v * Math.PI * 2; for (let i = 0; i < 4; i++) this.line([[q.x, q.y], [q.x + Math.cos(a + (i * Math.PI) / 2) * 38, q.y + Math.sin(a + (i * Math.PI) / 2) * 38]], '#dfe4ea', 5);
        this.dot(INK, q.x + Math.cos(a) * 38, q.y + Math.sin(a) * 38, 6);
        const t = -Math.PI / 2 + q.target! * Math.PI * 2; this.line([[q.x + Math.cos(t) * 46, q.y + Math.sin(t) * 46], [q.x + Math.cos(t) * 60, q.y + Math.sin(t) * 60]], TONES.cash, 8);
        if (q.done) this.text('SET', q.x, q.y + 68, 18, TONES.cash);
      }
      return;
    }
    this.box(DARK, 126, 24, 196, 232); this.box('#6a5a50', 132, 30, 184, 220); this.box('#857264', 132, 30, 24, 220); for (const y of [56, 224]) for (let x = 146; x < 310; x += 26) this.dot('#3a302a', x, y, 3);
    this.dot(DARK, 224, 96, 36); this.dot('#e8e4d8', 224, 96, 31); const p = -2.4 + warm * 4.8; this.line([[224, 96], [224 + Math.sin(p) * 26, 96 - Math.cos(p) * 26]], '#c82a2a', 4); this.dot(DARK, 224, 96, 5);
    this.box(DARK, 176, 156, 96, 58);
    const flame = lit ? 1 : r.stage === 'pressure' ? 0 : 0.14;
    for (let i = 0; i < 6 && flame; i++) { const h = 50 * flame * (0.7 + 0.3 * Math.sin(this.t * 19 + i * 2)), x = lit ? 186 + i * 15 : 224; g.fillStyle = i % 2 ? '#ff7a20' : '#4aa8ff'; g.beginPath(); g.moveTo(x - 9, 212); g.quadraticCurveTo(x, 212 - h * 1.8, x + 9, 212); g.fill(); }
    if (lit) { g.globalAlpha = 0.22 + 0.06 * Math.sin(this.t * 11); this.dot('#ff9420', 224, 190, 120); g.globalAlpha = 1; }
    if (r.stage === 'pressure') { this.gauge(380, 'PSI'); this.bar(70, 236, 100, r.done, TONES.cash, 'HOLD IT'); for (let i = 0; i < 5; i++) if (r.held) this.dot('rgba(255,255,255,.25)', 116 - i * 9, 120 - ((this.t * 60 + i * 17) % 80), 5 + i); }
    else if (!lit) this.strip('SPARK');
  }
  /** A needle going back and forth over the band to catch it in. */
  private strip(label: string) {
    const r = this.rules, x = 60, w = 360, y = 232, X = (v: number) => x + v * w;
    this.box(DARK, x - 4, y - 4, w + 8, 30); this.box('#23262d', x, y, w, 22); this.box('rgba(53,208,127,.6)', X(r.lo), y, (r.hi - r.lo) * w, 22);
    const inside = r.v >= r.lo && r.v <= r.hi; this.box(inside ? TONES.cash : INK, X(r.v) - 3, y - 9, 6, 40); this.text(label, X((r.lo + r.hi) / 2), y - 16, 18, TONES.cash);
  }
  private fuses() {
    const { rules: r } = this;
    this.box('#20242b', 0, 0, W, H); this.box(DARK, 50, 40, 380, 200); this.box('#6a7078', 56, 46, 368, 188); this.box('#4a5058', 66, 56, 348, 168);
    // Lights come back upstairs as the dead fuses come out.
    const bad = r.items.filter(q => q.want).length, out = r.items.filter(q => q.done).length;
    for (let i = 0; i < 12; i++) this.box(i < (out / bad) * 12 ? '#ffd23f' : '#23262d', 120 + i * 20, 14, 12, 16);
    for (const q of r.items) {
      if (q.done) { this.dot(DARK, q.x, q.y, 26); this.dot('#2a2d33', q.x, q.y, 14); this.dot(TONES.cash, q.x, q.y, 5); continue; }
      this.dot('#c8a860', q.x, q.y, 28); this.dot('#e8dcc0', q.x, q.y, 22); this.dot('#bfe0ea', q.x, q.y, 16);
      // A blown one has a black window and a broken strip.
      if (q.want) { this.dot('rgba(40,30,20,.85)', q.x + 2, q.y - 1, 13); this.line([[q.x - 11, q.y + 3], [q.x - 3, q.y - 2]], '#e8a840', 2); this.line([[q.x + 4, q.y + 2], [q.x + 11, q.y - 3]], '#e8a840', 2); if ((Math.floor(this.t * 9) + Math.floor(q.x)) % 13 === 0) this.star(q.x + 8, q.y - 10, 6, '#fff2b0'); }
      else this.line([[q.x - 11, q.y], [q.x - 4, q.y - 5], [q.x + 4, q.y + 5], [q.x + 11, q.y]], '#e8a840', 2.5);
    }
  }
  private wires() {
    const { rules: r } = this;
    this.box('#20242b', 0, 0, W, H); this.box(DARK, 66, 24, 108, 228); this.box('#4a5058', 72, 30, 96, 216); this.box(DARK, 306, 24, 108, 228); this.box('#4a5058', 312, 30, 96, 216);
    const curve = (x0: number, y0: number, x1: number, y1: number, c: string, live: boolean) => { const { g } = this; g.lineCap = 'round'; for (const [col, w] of [[DARK, 12], [c, 8]] as const) { g.strokeStyle = col; g.lineWidth = w; g.beginPath(); g.moveTo(x0, y0); g.bezierCurveTo(x0 + 90, y0 + 20, x1 - 90, y1 + 20, x1, y1); g.stroke(); } if (live) { const k = (this.t * 0.9 + y0 * 0.01) % 1; this.dot(INK, x0 + (x1 - x0) * k, y0 + (y1 - y0) * k + Math.sin(k * Math.PI) * 15, 3); } };
    for (let i = 0; i < 4; i++) { const a = r.items[i]; if (a.done) { const b = r.items[a.v]; curve(a.x, a.y, b.x, b.y, WIRES[a.color!], true); } }
    if (r.picked >= 0) { const a = r.items[r.picked]; curve(a.x, a.y, r.x, r.y, WIRES[a.color!], false); if ((Math.floor(this.t * 20) % 4) === 0) this.star(r.x, r.y, 9, '#fff2b0'); }
    r.items.forEach((q, i) => { this.dot(DARK, q.x, q.y, 17); this.dot(WIRES[q.color!], q.x, q.y, 13); this.dot(q.done ? INK : '#c8a860', q.x, q.y, 5); this.text(['A', 'B', 'C', 'D'][q.color!], i < 4 ? q.x - 34 : q.x + 34, q.y, 22, WIRES[q.color!]); });
  }
  /** The door in its frame, seen face on while it is hung and from above as it swings. */
  private doorway() {
    const { rules: r } = this, lift = r.stage === 'lift', vent = r.kind === 'vent';
    this.box('#4a4038', 0, 0, W, H); this.box('#2a2420', 0, 244, W, 26);
    if (lift) {
      const off = (r.v - (r.lo + r.hi) / 2) * 120, inside = r.v >= r.lo && r.v <= r.hi, y = 46 - off;
      this.box(DARK, 146, 36, 16, 210); this.box('#8d6641', 150, 40, 10, 204);
      this.box(vent ? '#8a949c' : '#a8825c', 168, y, 120, 190); this.box('rgba(0,0,0,.25)', 182, y + 16, 92, 70); this.box('rgba(0,0,0,.25)', 182, y + 100, 92, 70); this.dot('#e0c880', 272, y + 96, 6);
      for (const h of [80, 184]) { this.box('#c8ccd0', 156, h - 12, 8, 24); this.box(inside ? TONES.cash : TONES.goal, 164, h - 12 - off, 10, 24); this.line([[140, h], [186, h]], 'rgba(255,255,255,.35)', 1); }
      this.gauge(380, 'HEIGHT'); this.bar(50, 236, 80, r.done, TONES.cash, 'HOLD');
      return;
    }
    const open = r.done >= 1 ? 0 : (1 - r.v) * 0.9, w = 150 * Math.cos(open);
    this.box(DARK, 154, 30, 172, 214); this.box('#15110d', 162, 38, 156, 206); this.box('#a8825c', 164, 40, w, 202); this.box('rgba(0,0,0,.25)', 164 + w * 0.12, 56, w * 0.76, 74); this.box('rgba(0,0,0,.25)', 164 + w * 0.12, 146, w * 0.76, 74); this.dot('#e0c880', 164 + w * 0.86, 138, 6);
    if (r.done >= 1) this.text('SHUT', 240, 20, 26, TONES.cash); else this.strip('LATCH');
  }
  private screws() {
    const { rules: r } = this;
    this.box('#6a4e34', 0, 0, W, H); for (let y = 6; y < H; y += 18) this.line([[0, y], [W, y + ((y * 7) % 9) - 4]], 'rgba(40,24,10,.35)', 2);
    for (const x of [110, 290]) { this.box(DARK, x - 2, 46, 84, 178); this.box('#9aa0a8', x, 48, 80, 174); this.box('rgba(255,255,255,.18)', x + 4, 48, 10, 174); }
    for (const q of r.items) {
      const up = q.done ? 0 : Math.max(0, 1 - q.v) * 16, a = q.v * 14 + (r.held && Math.hypot(q.x - r.x, q.y - r.y) < 30 ? this.t * 3 : 0);
      this.dot(DARK, q.x, q.y, 17); if (up > 1) this.line([[q.x, q.y], [q.x + up * 0.5, q.y - up]], '#c8ccd0', 9);
      const x = q.x + up * 0.5, y = q.y - up; this.dot(q.done ? '#dfe4ea' : '#c8ccd0', x, y, 13); for (const s of [0, Math.PI / 2]) this.line([[x - Math.cos(a + s) * 9, y - Math.sin(a + s) * 9], [x + Math.cos(a + s) * 9, y + Math.sin(a + s) * 9]], '#3a3d44', 4);
      if (!q.done) this.ring(q.x, q.y, 25, q.v / 1.22, q.v > 1.05 ? TONES.bad : q.v >= 0.85 ? TONES.cash : TONES.goal, 0.85 / 1.22); else this.text('✓', q.x + 24, q.y - 18, 22, TONES.cash);
    }
  }
  private water() {
    const { rules: r, g } = this;
    this.box('#1e2228', 0, 0, W, H); for (let x = 0; x < W; x += 60) this.box('#262b32', x + 2, 0, 56, H);
    if (r.stage === 'seek') {
      for (const y of [80, 140, 200]) { this.line([[0, y], [W, y]], '#5a6470', 18); this.line([[0, y - 5], [W, y - 5]], '#7a8490', 3); for (let x = 50; x < W; x += 110) this.box('#444c56', x, y - 12, 10, 24); }
      const q = r.items[0], near = r.heat;
      if (q.done) for (let i = 0; i < 16; i++) { const k = (this.t * 1.6 + i / 16) % 1; this.dot('#7cc0ff', q.x + Math.sin(i * 7) * 26 * k, q.y + k * k * 70, 4 - k * 2); }
      else if (near > 0.75 && (this.t * 2) % 1 < 0.5) { const k = (this.t * 2) % 1; this.dot(`rgba(124,192,255,${(near - 0.75) * 3})`, q.x, q.y + 12 + k * 60, 3); }
    } else if (r.stage === 'crank') {
      const q = r.items[0], a = q.v * Math.PI * 5;
      this.line([[0, 145], [W, 145]], '#5a6470', 34); this.dot(DARK, 240, 145, 66); this.dot(q.done ? '#2f8a55' : '#a8382c', 240, 145, 60); this.dot('#1e2228', 240, 145, 44); for (let i = 0; i < 6; i++) this.line([[240, 145], [240 + Math.cos(a + (i * Math.PI) / 3) * 54, 145 + Math.sin(a + (i * Math.PI) / 3) * 54]], '#c8ccd0', 7); this.dot(INK, 240, 145, 10);
      // What is still getting out thins as the valve closes.
      for (let i = 0; i < Math.round(26 * (1 - q.v)); i++) { const k = (this.t * 1.8 + i * 0.13) % 1; this.dot('#7cc0ff', 330 + k * 90 + Math.sin(i) * 14, 150 + k * k * 110, 4); }
    } else {
      const top = 250 - r.v * 160;
      this.box('#3a3228', 40, 150, 60, 70); this.box('#4a4038', 110, 178, 40, 42);
      this.box('rgba(40,110,160,.75)', 0, top, W, H - top); g.beginPath(); for (let x = 0; x <= W; x += 16) g.lineTo(x, top + Math.sin(this.t * 5 + x * 0.05) * (r.held ? 5 : 2)); g.strokeStyle = '#bfe4ff'; g.lineWidth = 2; g.stroke();
      // What was floating down there.
      for (const [x, c] of [[70, '#c89058'], [220, '#e8e4d8'], [300, '#8a5a40']] as const) this.box(c, x + Math.sin(this.t + x) * 8, top - 6, 26, 12);
      this.box(DARK, 372, 160, 64, 66); this.box(r.stall ? TONES.bad : TONES.goal, 376, 164, 56, 58); this.line([[404, 164], [404, 120], [W, 110]], '#3a3d44', 12);
      if (r.held && !r.stall) for (let i = 0; i < 8; i++) { const k = (this.t * 4 + i / 8) % 1; this.dot('#7cc0ff', 404 + k * 76, 120 - k * 10, 3); }
      this.bar(360, 244, 90, r.heat, r.heat > 0.7 ? TONES.bad : TONES.goal, 'MOTOR'); this.bar(30, 34, 120, 1 - r.v, TONES.cash, `WATER ${Math.round(r.v * 100)}%`);
      if (r.stall) this.text('STALLED', 404, 145, 20, TONES.bad);
    }
  }
  /** A stretch of wall, floor or roof being put back. */
  private wall() {
    const { rules: r } = this, pull = r.stage === 'pull' || (r.kind === 'leak' && r.stage === 'seek'), roof = r.kind === 'leak', stairs = r.kind === 'stairs' || r.kind === 'storage';
    this.box(roof ? '#2a2c30' : stairs ? '#4a3a2c' : '#8d887c', 0, 0, W, H);
    for (let i = 0; i < 260; i++) this.box('rgba(0,0,0,.12)', (i * 97) % W, (i * 57) % H, 3, 3);
    if (r.stage === 'seek') { for (let y = 40; y < H; y += 46) this.line([[0, y], [W, y]], '#1a1c1f', 6); const q = r.items[0]; if (q.done || r.heat > 0.8) { this.g.globalAlpha = q.done ? 1 : (r.heat - 0.8) * 4; this.dot('#3f7ab0', q.x, q.y, 16); this.g.globalAlpha = 1; } return; }
    if (pull) {
      for (const q of r.items) {
        if (q.done) { this.dot('#1a1410', q.x, q.y, 24); continue; }
        const bad = !!q.want, wob = bad ? Math.sin(this.t * 7 + q.x) * 0.09 : 0; this.g.save(); this.g.translate(q.x, q.y); this.g.rotate(wob + (bad ? 0.22 : 0));
        this.box(stairs ? '#a8825c' : '#d8d2c4', -32, -22, 64, 44); this.box('rgba(0,0,0,.2)', -32, 14, 64, 8);
        // What is loose is split right across, and hangs crooked.
        if (bad) this.line([[-30, -14], [-8, 2], [4, -8], [30, 16]], DARK, 3); else for (const x of [-24, 24]) this.dot('#6a645a', x, -14, 3);
        this.g.restore();
      }
      return;
    }
    for (const q of r.items) { const k = Math.min(1, q.v); this.dot('#1a1410', q.x, q.y, 25); if (k) { this.g.globalAlpha = 0.35 + 0.65 * k; this.dot(roof ? '#14161a' : '#e8e4d8', q.x, q.y, 10 + 17 * k); this.g.globalAlpha = 1; } if (q.done) this.dot('rgba(255,255,255,.35)', q.x - 7, q.y - 7, 4); }
    this.bar(180, 252, 120, r.items.filter(q => q.done).length / r.items.length, TONES.cash, 'COVERED');
  }
}
