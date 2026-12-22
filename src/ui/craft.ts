import type { Sfx } from '../audio';
import { Catch, Fill, Heat, Knead, PLANTS, Pack, Pour, Trim, Tune, type Job } from '../game/craftRules';
import type { MiniGame, Outcome } from '../game/minigame';
import type { Task } from '../sim/craft';
import type { FurnKind } from '../sim/data';
import type { Screen } from './features';
import { TONES } from './tone';

/** Growing and making goods by hand. */
export const craftScreen: Screen = {};

const W = 520, H = 230, INK = '#fff', DIM = 'rgba(255,255,255,.55)';
const HINT: Record<Task, string> = {
  sow: 'Pour an even bed, up to the band', water: 'Water the whole bed, up to the band', trim: 'Snip every leaf. Leave the buds alone', heat: 'Hold to heat. Stay inside the band',
  fill: 'Hold to pour. Let go at the line: it drips on a little', weigh: 'Hold to drop buds in. Let go at the line',
  knead: 'Fold as each ring closes on the clay', pack: 'Fill the mould. Every chunk has a place', catch: 'Catch the falling light. Dodge the black soot', tune: 'Listen, then play it back',
};
const KEYS: Record<Task, string> = { sow: '<kbd>Mouse</kbd> move', water: '<kbd>Mouse</kbd> move', trim: '<kbd>Mouse</kbd> or <kbd>WASD</kbd> move', heat: '', fill: '', weigh: '', knead: '', pack: '<kbd>Mouse</kbd> or <kbd>A</kbd><kbd>D</kbd> move <kbd>W</kbd> turn', catch: '<kbd>Mouse</kbd> or <kbd>A</kbd><kbd>D</kbd> move', tune: '<kbd>Mouse</kbd> or <kbd>A</kbd><kbd>D</kbd> choose, or <kbd>1</kbd> to <kbd>4</kbd>' };
const PRESS: Partial<Record<Task, string>> = { trim: 'snip', knead: 'fold', pack: 'drop', tune: 'ring' };
/** The four bells: a colour, a shape and a number each. */
const BELLS = [TONES.bank, TONES.gang1, TONES.gang2, TONES.net];
/** Shows a job by hand and passes the mouse and keys to it. */
export class CraftView implements MiniGame {
  private g!: CanvasRenderingContext2D; private note!: HTMLElement; private hint!: HTMLElement; private t = 0; private end = 0; private quit = false; private said = ''; private keys = new Set<string>(); private hush = 0;
  constructor(readonly job: Job, private task: Task, private kind: FurnKind, private title: string, private play: (n: Sfx, v?: number) => void) {}
  mount(el: HTMLElement) {
    el.innerHTML = '<div class="craft"><div class="ui-title"></div><div class="ui-hint"></div><canvas role="img"></canvas><div class="ui-hint keys"></div></div>';
    el.querySelector('.ui-title')!.textContent = this.title; this.note = el.querySelector('.ui-hint')!; this.hint = el.querySelector('.keys')!;
    this.hint.innerHTML = `${KEYS[this.task]} ${this.task === 'catch' ? '' : `<kbd>Click</kbd> or <kbd>Space</kbd> ${PRESS[this.task] ?? 'hold'}`} <kbd>E</kbd> leave it`;
    const cv = el.querySelector('canvas')!, k = Math.min(2, devicePixelRatio || 1); cv.width = W * k; cv.height = H * k; cv.setAttribute('aria-label', this.title); this.g = cv.getContext('2d')!; this.g.scale(k, k); this.draw();
  }
  key(code: string, down: boolean) {
    // Browsers keep the first Escape for themselves while they hold the mouse, so E leaves too.
    if (code === 'KeyE') { if (down) this.quit = true; return; }
    if (code === 'Space' || code === 'Mouse0') { this.job.press(down); return; }
    if (down && this.job.hit(code)) return;
    if (down) this.keys.add(code); else this.keys.delete(code);
    const k = (a: string, b: string) => (this.keys.has(a) || this.keys.has(b) ? 1 : 0); this.job.nudge(k('KeyD', 'ArrowRight') - k('KeyA', 'ArrowLeft'), k('KeyS', 'ArrowDown') - k('KeyW', 'ArrowUp'));
  }
  move(dx: number, dy: number) { this.job.slide(dx, dy); }
  step(dt: number): Outcome | null {
    this.t += dt; this.hush -= dt; this.job.step(dt);
    for (const s of this.job.sounds.splice(0)) if (s !== 'pour') this.play(s); else if (this.hush <= 0) { this.hush = 0.16; this.play(s); }
    this.draw(); if (this.quit && !this.job.done) return 'quit';
    // Hold the last picture for a moment, so the result can be read.
    return this.job.done && (this.end += dt) > 0.8 ? 'won' : null;
  }

  private draw() {
    const { job: j, g } = this, bg = g.createLinearGradient(0, 0, 0, H); bg.addColorStop(0, '#1b1d22'); bg.addColorStop(1, '#0d0e11'); g.globalAlpha = 1; g.fillStyle = bg; g.fillRect(0, 0, W, H); g.lineCap = 'round'; g.lineJoin = 'round';
    if (j instanceof Pour) this.bed(j); else if (j instanceof Trim) this.plants(j); else if (j instanceof Heat) this.fire(j); else if (j instanceof Fill) this.jars(j);
    else if (j instanceof Knead) this.clay(j); else if (j instanceof Pack) this.mould(j); else if (j instanceof Catch) this.lights(j); else if (j instanceof Tune) this.bells(j);
    const text = j.done ? `${Math.round(j.score * 100)}%${j.score > 0.85 ? ', perfect' : ''}` : j instanceof Pour && j.stage === 'press' ? `Press a seed into each mark, ${PLANTS.length - j.seeds.length} left` : j instanceof Trim ? `${HINT.trim}. ${j.leaves} to go` : j instanceof Pack ? `${HINT.pack}, ${j.queue.length} to go` : j instanceof Tune ? (j.singing ? `Listen. Round ${j.round + 1} of 3` : `Play it back, ${Tune.LONG[j.round] - j.given} left`) : HINT[this.task];
    if (text !== this.said) { this.said = text; this.note.textContent = text; this.note.className = `ui-hint${j.done ? ` says ${j.score > 0.3 ? 'cash' : 'bad'}` : ''}`; }
  }
  private box(c: string, x: number, y: number, w: number, h: number) { this.g.fillStyle = c; this.g.fillRect(x, y, w, h); }
  private line(pts: [number, number][], c: string, w = 2) { const { g } = this; g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.strokeStyle = c; g.lineWidth = w; g.stroke(); }
  /** The band to aim for: hatched, with a hard edge, so it reads without its colour. */
  private band(x: number, y: number, w: number, h: number, tone = TONES.cash) {
    const { g } = this; g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); g.globalAlpha = 0.5; for (let i = -h; i < w + h; i += 9) this.line([[x + i, y + h], [x + i + h, y]], tone, 2); g.restore();
    this.line([[x, y], [x + w, y]], tone, 2); this.line([[x, y + h], [x + w, y + h]], tone, 2);
  }
  /** Blades fanned out from a point, the way these plants grow. */
  private fan(x: number, y: number, size: number, turn: number, c: string) {
    const { g } = this; g.save(); g.translate(x, y); g.rotate(turn); g.fillStyle = c;
    for (let i = -2; i <= 2; i++) { g.save(); g.rotate(i * 0.55); const l = size * (1 - Math.abs(i) * 0.17); g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(l * 0.18, -l * 0.5, 0, -l); g.quadraticCurveTo(-l * 0.18, -l * 0.5, 0, 0); g.fill(); g.restore(); }
    g.restore();
  }

  /** The planter from the front, cut open. */
  private bed(j: Pour) {
    const { g } = this, x0 = 40, w = 440, top = 96, deep = 104, base = top + deep, n = j.level.length, X = (v: number) => x0 + v * w, Y = (v: number) => base - v * deep, soil = j.what === 'soil';
    this.box('#15110d', x0, top, w, deep); if (!soil) this.box('#4a3322', x0, Y(0.62), w, base - Y(0.62));
    const fill = (c: string) => { g.fillStyle = c; g.beginPath(); g.moveTo(x0, base); j.level.forEach((v, i) => { if (!i) g.lineTo(x0, Y(v)); g.lineTo(X((i + 0.5) / n), Y(v)); if (i === n - 1) g.lineTo(x0 + w, Y(v)); }); g.lineTo(x0 + w, base); g.fill(); };
    fill(soil ? '#5a3d28' : 'rgba(61,155,255,.55)');
    if (soil) for (let i = 0; i < 120; i++) { const a = (i * 0.618) % 1, v = ((i * 7) % 23) / 23, l = j.level[Math.min(n - 1, Math.floor(a * n))]; if (v < l - 0.05) this.box(i % 3 ? '#3f2a1a' : '#86603f', X(a), Y(v), 3, 3); }
    if (j.stage === 'pour') this.band(x0, Y(j.band[1]), w, Y(j.band[0]) - Y(j.band[1]));
    if (!soil) for (const p of PLANTS) { const dry = j.level[Math.floor(p * n)] < j.band[0]; this.line([[X(p), Y(0.6)], [X(p) + (dry ? 5 : 0), Y(0.6) - 66]], '#5f8a3a', 4); for (const [h, s] of [[22, 26], [44, 22], [66, 24]]) { this.fan(X(p), Y(0.6) - h, s, dry ? 1.9 : 0.9, dry ? '#8f9440' : '#5fae45'); this.fan(X(p), Y(0.6) - h, s, dry ? -1.9 : -0.9, dry ? '#7c8238' : '#4d9638'); } }
    for (const x of [x0 - 12, x0 + w]) this.box('#8d6641', x, top - 8, 12, deep + 16); this.box('#a87b50', x0 - 12, base, w + 24, 12); this.box('#6e4d30', x0 - 12, base + 10, w + 24, 4);
    const x = X(j.x);
    if (j.stage === 'press') {
      for (const p of PLANTS) { const y = Y(j.level[Math.floor(p * n)]); g.setLineDash([4, 5]); this.line([[X(p), y - 34], [X(p), y + 20]], TONES.goal, 2); g.setLineDash([]); g.beginPath(); g.ellipse(X(p), y, 14, 5, 0, 0, 7); g.strokeStyle = TONES.goal; g.stroke(); }
      for (const s of j.seeds) { const y = Y(j.level[Math.min(n - 1, Math.floor(s * n))]); g.fillStyle = '#e8d8a8'; g.beginPath(); g.ellipse(X(s), y + 7, 5, 7, 0, 0, 7); g.fill(); }
      if (!j.done) { this.box('#e0a878', x - 6, 28, 12, 34); this.box('#c98f60', x - 6, 56, 12, 6); g.fillStyle = '#e8d8a8'; g.beginPath(); g.ellipse(x, 68, 5, 7, 0, 0, 7); g.fill(); }
      return;
    }
    if (j.done) return;
    // The bag or can, tipping over while it pours, and what comes out of it.
    if (j.held && j.left > 0) for (let i = 0; i < 16; i++) { const k = (this.t * 3 + i / 16) % 1, y = 52 + k * (Y(j.level[Math.min(n - 1, Math.floor(j.x * n))]) - 52); this.box(soil ? (i % 2 ? '#7a5638' : '#4c3322') : '#7cc0ff', x + Math.sin(i * 9.1) * (soil ? 13 : 9) * (0.4 + k), y, soil ? 5 : 2, soil ? 5 : 9); }
    // It stays inside the picture at either end by facing the middle.
    g.save(); g.translate(x, 46); g.scale(j.x > 0.5 ? -1 : 1, 1); g.rotate(j.held ? -0.5 : -0.05);
    if (soil) { this.box('#d8cdb4', 2, -34, 62, 40); this.box('#4d9638', 2, -24, 62, 18); this.fan(33, -7, 15, 0, '#e8f0d0'); this.box('#b8ab8e', -2, -34, 6, 40); }
    else { this.box('#3d7f5a', 20, -28, 44, 34); this.box('#2f6446', 20, 0, 44, 6); this.line([[20, -2], [0, -14]], '#3d7f5a', 7); this.line([[-4, -20], [3, -9]], '#7fb89a', 6); this.line([[34, -28], [48, -40], [64, -22]], '#2f6446', 5); }
    g.restore();
    this.box('rgba(255,255,255,.18)', W - 84, 12, 72, 8); this.box(j.left > 0.25 ? INK : TONES.bad, W - 84, 12, 72 * j.left, 8);
  }
  private plants(j: Trim) {
    const { g } = this, X = (v: number) => v * W, Y = (v: number) => 8 + v * 210, sway = (p: number, y: number) => X(p + Math.sin(j.time * 1.3 + p * 5) * 0.012 * (1 - y)), hot = j.under;
    this.box('#4a3322', 0, 212, W, 18); for (const p of PLANTS) { this.line([[X(p), 214], [sway(p, 0.5), Y(0.5)], [sway(p, 0.08), Y(0.08)]], '#6f8f45', 6); for (const s of j.sprigs) if (!s.cut && Math.abs(s.x - p) < 0.15) { const q = j.at(s); this.line([[sway(p, Math.min(0.95, s.y + 0.08)), Y(s.y + 0.08)], [X(q.x), Y(q.y)]], '#6f8f45', 3); } }
    for (const s of j.sprigs) {
      if (s.cut) continue; const q = j.at(s), x = X(q.x), y = Y(q.y);
      if (!s.bud) { this.fan(x, y + 8, 25 * s.size, s.x > PLANTS.reduce((a, p) => (Math.abs(p - s.x) < Math.abs(a - s.x) ? p : a)) ? 0.9 : -0.9, '#3f7a30'); this.fan(x, y + 6, 17 * s.size, s.x > PLANTS.reduce((a, p) => (Math.abs(p - s.x) < Math.abs(a - s.x) ? p : a)) ? 0.9 : -0.9, '#5fa843'); }
      else for (let i = 0; i < 11; i++) { const a = i * 2.4 + s.turn, r = Math.sqrt(i) * 3.6; g.fillStyle = ['#a6d86a', '#7fc052', '#c8e88a'][i % 3]; g.beginPath(); g.arc(x + Math.cos(a) * r, y + Math.sin(a) * r * 1.25, 5.5, 0, 7); g.fill(); if (i % 3 === 0) this.line([[x + Math.cos(a) * r, y + Math.sin(a) * r], [x + Math.cos(a) * (r + 6), y + Math.sin(a) * (r + 6) - 2]], '#f0a850', 1.5); }
      if (s === hot && !j.done) { g.beginPath(); g.arc(x, y, 20, 0, 7); g.setLineDash(s.bud ? [4, 5] : []); g.strokeStyle = s.bud ? TONES.bad : INK; g.lineWidth = 2; g.stroke(); g.setLineDash([]); }
    }
    if (j.done) return;
    const x = X(j.x), y = Y(j.y), open = j.held ? 0.06 : 0.38; g.save(); g.translate(x, y); g.rotate(-0.6);
    for (const s of [-1, 1]) { g.save(); g.rotate(open * s); this.line([[0, -6], [0, 22]], '#0a0a0a', 8); this.line([[0, -6], [0, 22]], '#dfe4ea', 4); g.restore(); g.save(); g.rotate(-open * s); this.line([[0, 22], [s * 9, 46]], '#0a0a0a', 9); this.line([[0, 22], [s * 9, 46]], TONES.goal, 6); g.restore(); }
    g.fillStyle = INK; g.beginPath(); g.arc(0, 20, 3, 0, 7); g.fill(); g.restore();
  }
  private fire(j: Heat) {
    const { g } = this, x0 = 236, w = 262, y0 = 26, h = 150, Y = (v: number) => y0 + h - v * h, cx = 112, oven = this.kind === 'oven', hot = j.heat;
    // What is cooking, on the left, over a flame that answers the button.
    for (let i = 0; i < 7; i++) { const f = (j.held ? 34 : 9) * (0.7 + 0.3 * Math.sin(this.t * 17 + i * 2.1)), x = cx - 48 + i * 16; g.fillStyle = i % 2 ? '#ff9420' : '#ffcb2e'; g.beginPath(); g.moveTo(x - 7, 214); g.quadraticCurveTo(x, 214 - f * 1.6, x + 7, 214); g.fill(); }
    if (oven) {
      this.box('#c9c4b4', 34, 40, 156, 136); this.box('#17120f', 48, 66, 128, 88); g.globalAlpha = 0.15 + hot * 0.45; this.box('#ff7a28', 48, 66, 128, 88); g.globalAlpha = 1; this.box('#8a8578', 48, 52, 128, 6);
      this.box('#6a6e72', 58, 132, 108, 6); for (let i = 0; i < 4; i++) { const r = 6 + Math.min(1, j.time / Heat.LONG) * 12; this.box(hot > j.mark + j.half ? '#3a2416' : '#9a5f34', 62 + i * 26, 132 - r, 22, r); }
    } else {
      g.fillStyle = '#c87a45'; g.beginPath(); g.moveTo(62, 178); g.lineTo(56, 96); g.quadraticCurveTo(66, 58, 100, 48); g.lineTo(100, 26); g.lineTo(124, 26); g.lineTo(124, 48); g.quadraticCurveTo(158, 58, 168, 96); g.lineTo(162, 178); g.fill(); this.box('#e8a070', 68, 92, 8, 78); this.box('#8a4e28', 54, 108, 116, 5);
      this.line([[124, 34], [196, 44], [196, 150]], '#c87a45', 8); this.box('rgba(220,228,210,.35)', 184, 160, 26, 40); this.box('#e8e4c8', 184, 200 - 36 * Math.min(1, j.good / 7), 26, 36 * Math.min(1, j.good / 7));
      if (j.inside && this.t % 0.5 < 0.35) this.box('#e8e4c8', 194, 150 + (this.t % 0.5) * 30, 4, 7);
      for (let i = 0; i < Math.round(hot * 6); i++) { const k = (this.t * 0.7 + i * 0.17) % 1; g.globalAlpha = (1 - k) * 0.4; g.fillStyle = INK; g.beginPath(); g.arc(112 + Math.sin(i * 3 + this.t) * 12, 24 - k * 22, 5 + k * 6, 0, 7); g.fill(); } g.globalAlpha = 1;
    }
    this.box('#08090b', x0, y0, w, h); this.band(x0, Y(j.mark + j.half), w, j.half * 2 * h); const y = Y(hot), c = j.inside ? TONES.cash : hot > j.mark ? TONES.bad : TONES.you;
    this.box(c, x0, y - 2, w, 4); g.fillStyle = c; g.beginPath(); g.moveTo(x0 - 14, y - 9); g.lineTo(x0 - 1, y); g.lineTo(x0 - 14, y + 9); g.fill();
    g.font = '20px "Jersey 10", sans-serif'; g.fillStyle = INK; g.textAlign = 'left'; g.fillText(j.inside ? 'Just right' : hot > j.mark ? 'Too hot' : 'Too cold', x0, 200);
    this.box('rgba(255,255,255,.18)', x0, 210, w, 8); this.box(INK, x0, 210, w * Math.min(1, j.time / Heat.LONG), 8);
  }
  private jars(j: Fill) {
    const { g } = this, base = 206, tall = 120, vape = this.kind === 'vaper', wide = vape ? 38 : 56, tint = j.lumpy ? '#6f9a48' : vape ? '#d8a83c' : '#b8752c';
    this.box('#6e4d30', 0, base, W, 6); this.box('#4c3522', 0, base + 6, W, 18);
    for (let i = 0; i < j.level.length; i++) {
      const cx = 60 + i * 100, x = cx - wide / 2, lvl = j.level[i], top = base - lvl * tall, on = i === j.at && !j.done, mark = base - j.line[i] * tall;
      this.box('rgba(200,220,235,.13)', x, base - tall, wide, tall);
      if (j.lumpy) { for (let k = 0; k < Math.floor(lvl * 34); k++) { const a = (k * 0.618 + 0.2) % 1; g.fillStyle = ['#6f9a48', '#8fbc5a', '#587f3a'][k % 3]; g.beginPath(); g.arc(x + 8 + a * (wide - 16), base - 5 - (k / 34) * (tall - 4), 7, 0, 7); g.fill(); } }
      else { this.box(tint, x, top, wide, base - top); this.box('rgba(255,255,255,.35)', x, top, wide, 3); }
      this.box('rgba(255,255,255,.28)', x + 5, base - tall + 6, 4, tall - 14); this.line([[x, base - tall], [x, base], [x + wide, base], [x + wide, base - tall]], on ? INK : DIM, on ? 3 : 2);
      const m = j.marks[i], c = m === undefined ? TONES.goal : m > 0.5 ? TONES.cash : TONES.bad; g.setLineDash(m === undefined ? [6, 5] : []); this.line([[x - 9, mark], [x + wide + 9, mark]], c, 3); g.setLineDash([]);
      if (m !== undefined) { this.box(vape ? '#2c2e33' : '#b8bcc0', x - 2, base - tall - 12, wide + 4, 12); g.font = '20px "Jersey 10", sans-serif'; g.textAlign = 'center'; g.fillStyle = c; g.fillText(m > 0.5 ? 'OK' : lvl > j.line[i] ? 'Over' : 'Short', cx, base - tall - 20); }
      if (!on) continue;
      // The spout, or the hand dropping buds in.
      if (j.lumpy) { this.box('#e0a878', cx - 15, 6, 30, 18); for (let k = 0; k < 3; k++) this.box('#c98f60', cx - 13 + k * 10, 22, 7, 9); if (j.held) { g.fillStyle = '#8fbc5a'; g.beginPath(); g.arc(cx, 34 + ((this.t * 4) % 1) * Math.max(10, top - 40), 5 + j.lump * 40, 0, 7); g.fill(); } }
      else { this.box('#9aa0a8', cx - 9, 0, 18, 32); this.box('#c8ccd0', cx - 5, 32, 10, 12); if (j.held || j.tail > 0.002) this.box(tint, cx - (j.held ? 3 : 1), 44, j.held ? 6 : 2, Math.max(0, top - 44)); }
    }
  }
  /** A lump of ember clay on the slab, with rings closing in on it. */
  private clay(j: Knead) {
    const { g } = this, cx = 200, cy = 118, last = Math.max(-9, ...j.beats.filter((_, i) => (j.marks[i] ?? 0) > 0)), hit = Math.max(0, 1 - (j.time - last) * 4), sq = hit * 0.35;
    this.box('#33363c', 0, 178, W, 52); this.box('#4a4e56', 0, 178, W, 5);
    g.save(); g.translate(cx, 178); g.scale(1 + sq, 1 - sq); const n = j.folds;
    for (let i = 0; i < 5; i++) { g.fillStyle = ['#8a3a20', '#b04c28', '#d8683a', '#c05530', '#e88048'][(i + n) % 5]; g.beginPath(); g.ellipse(Math.sin(i * 2.1 + n) * 5, -12 - i * 21, 54 - Math.abs(i - 2) * 6, 16, 0, 0, 7); g.fill(); }
    for (let i = 0; i < 9; i++) { g.globalAlpha = 0.4 + 0.5 * Math.sin(this.t * 4 + i * 1.7); this.box('#ffcb70', Math.sin(i * 2.4) * 38, -14 - ((i * 23) % 88), 4, 4); } g.restore(); g.globalAlpha = 1;
    // The ring to meet stays put, and dashes; the closing ones are solid.
    g.setLineDash([7, 6]); g.beginPath(); g.arc(cx, cy, 72, 0, 7); g.strokeStyle = hit ? TONES.cash : TONES.goal; g.lineWidth = 3; g.stroke(); g.setLineDash([]);
    j.beats.forEach((b, i) => { const d = b - j.time; if (j.marks[i] !== null || d > 1.1) return; g.globalAlpha = Math.min(1, 1.3 - d); g.beginPath(); g.arc(cx, cy, Math.max(8, 72 + d * 95), 0, 7); g.strokeStyle = INK; g.lineWidth = Math.abs(d) < j.room ? 5 : 2.5; g.stroke(); g.globalAlpha = 1; });
    g.save(); g.translate(cx, 178 - 105 * (1 - sq) - 34 * (1 - hit)); this.box('#e0a878', -30, -26, 60, 24); for (let k = 0; k < 4; k++) this.box(k % 2 ? '#c98f60' : '#d49c6c', -30 + k * 15, -8, 14, 12); g.restore();
    for (let i = 0; i < j.marks.length; i++) { const m = j.marks[i], x = 350 + (i % 7) * 22, y = 70 + Math.floor(i / 7) * 34; if (m === null) { g.strokeStyle = DIM; g.lineWidth = 1.5; g.strokeRect(x, y, 14, 22); } else if (m > 0) this.box(m > 0.5 ? TONES.cash : TONES.bank, x, y + (m > 0.5 ? 0 : 10), 14, m > 0.5 ? 22 : 12); else this.line([[x + 1, y + 4], [x + 13, y + 18]], TONES.bad, 3); }
    g.font = '20px "Jersey 10", sans-serif'; g.textAlign = 'left'; g.fillStyle = INK; g.fillText(`${n} folds`, 350, 56);
  }
  /** The mould, cut open, with the next chunks waiting beside it. */
  private mould(j: Pack) {
    const { g } = this, s = 32, x0 = 118, base = 214, clay = ['#e06a3c', '#c04a2c', '#f0905a', '#a83c28', '#d87850', '#b85a38'];
    const brick = (x: number, y: number, c: string, size = s) => { this.box(c, x + 1, y + 1, size - 2, size - 2); this.box('rgba(255,255,255,.25)', x + 1, y + 1, size - 2, 3); this.box('rgba(0,0,0,.28)', x + 1, y + size - 4, size - 2, 3); };
    this.box('#0a0a0b', x0, base - Pack.H * s, Pack.W * s, Pack.H * s); for (let i = 1; i < Pack.W; i++) this.box('rgba(255,255,255,.07)', x0 + i * s, base - Pack.H * s, 1, Pack.H * s); for (let i = 1; i < Pack.H; i++) this.box('rgba(255,255,255,.07)', x0, base - i * s, Pack.W * s, 1);
    j.mould.forEach((v, i) => { if (v >= 0) brick(x0 + (i % Pack.W) * s, base - (Math.floor(i / Pack.W) + 1) * s, clay[v % 6]); });
    this.box('#7a8088', x0 - 14, base - Pack.H * s - 4, 14, Pack.H * s + 14); this.box('#7a8088', x0 + Pack.W * s, base - Pack.H * s - 4, 14, Pack.H * s + 14); this.box('#5c6268', x0 - 14, base, Pack.W * s + 28, 12);
    if (!j.done && j.queue.length) {
      const c = clay[(6 - j.queue.length + 6) % 6], y = j.rest; for (const [a, b] of j.queue[0].cells) { const x = x0 + (j.col + a) * s; g.setLineDash([4, 4]); g.strokeStyle = y + b < Pack.H ? INK : TONES.bad; g.lineWidth = 2; g.strokeRect(x + 3, base - (y + b + 1) * s + 3, s - 6, s - 6); g.setLineDash([]); brick(x + 4, 62 - b * 24, c, 24); }
      g.font = '20px "Jersey 10", sans-serif'; g.textAlign = 'left'; g.fillStyle = DIM; g.fillText('Next', 372, 34);
      j.queue.slice(1, 4).forEach((q, k) => { for (const [a, b] of q.cells) brick(376 + a * 13, 80 + k * 58 - b * 13, clay[(6 - j.queue.length + 7 + k) % 6], 13); });
    }
    const left = 1 - j.time / j.limit; this.box('rgba(255,255,255,.18)', 20, 40, 10, 174); this.box(left > 0.25 ? INK : TONES.bad, 20, 40 + 174 * (1 - left), 10, 174 * left);
  }
  /** Dying neon signs shedding light, and a jar underneath. */
  private lights(j: Catch) {
    const { g } = this, Y = (v: number) => 34 + v * 176, X = (v: number) => v * W, wide = j.half * W;
    for (let i = 0; i < 5; i++) { const c = BELLS[i % 4], x = 20 + i * 100, on = Math.sin(this.t * (9 + i * 3)) + Math.sin(this.t * 23 + i) > -0.9; g.globalAlpha = on ? 1 : 0.3; g.shadowColor = c; g.shadowBlur = on ? 14 : 0; this.line([[x, 22], [x + 24, 12], [x + 50, 24], [x + 80, 14]], c, 5); g.shadowBlur = 0; g.globalAlpha = 1; }
    j.motes.forEach((m, i) => {
      if (m.gone || j.time < m.from) return; const x = X(j.at(m)), y = Y(m.y);
      if (m.soot) { g.fillStyle = '#050505'; g.beginPath(); for (let k = 0; k < 9; k++) { const a = k * 0.7, r = k % 2 ? 8 : 13; g.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r); } g.closePath(); g.fill(); g.strokeStyle = TONES.bad; g.lineWidth = 2; g.stroke(); return; }
      const c = BELLS[i % 4], r = 11 + Math.sin(this.t * 12 + i) * 2.5; g.shadowColor = c; g.shadowBlur = 12; g.fillStyle = c; g.beginPath(); for (let k = 0; k < 8; k++) { const a = k * 0.785 + this.t, q = k % 2 ? r * 0.35 : r; g.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q); } g.fill(); g.shadowBlur = 0; this.box(INK, x - 2, y - 2, 4, 4);
    });
    const x = X(j.x), top = Y(Catch.FLOOR), h = H - top - 4; this.box('rgba(200,220,235,.15)', x - wide, top, wide * 2, h); const f = j.caught / Catch.LIGHTS; g.globalAlpha = 0.85; this.box('#c0a0ff', x - wide, top + h * (1 - f), wide * 2, h * f); g.globalAlpha = 1;
    this.line([[x - wide, top], [x - wide, top + h], [x + wide, top + h], [x + wide, top]], INK, 3); this.box(TONES.goal, x - wide - 5, top - 2, 10, 5); this.box(TONES.goal, x + wide - 5, top - 2, 10, 5);
    g.font = '20px "Jersey 10", sans-serif'; g.textAlign = 'right'; g.fillStyle = INK; g.fillText(`${j.caught} / ${Catch.LIGHTS}`, W - 12, 56); if (j.soiled) { g.fillStyle = TONES.bad; g.fillText(`${j.soiled} soot`, W - 12, 78); }
  }
  private bells(j: Tune) {
    const { g } = this; g.beginPath(); g.arc(W / 2, 214, 236, Math.PI, 0); g.fillStyle = 'rgba(160,200,255,.07)'; g.fill(); g.strokeStyle = 'rgba(200,225,255,.35)'; g.lineWidth = 2; g.stroke(); this.box('#4a4e56', 0, 214, W, 16);
    for (let i = 0; i < 4; i++) {
      const x = 74 + i * 124, y = 112, on = j.lit === i, c = BELLS[i], swing = on ? Math.sin(this.t * 26) * 0.12 : 0;
      this.line([[x, 24], [x, y - 40]], '#7a8088', 3); g.save(); g.translate(x, y - 42); g.rotate(swing); g.globalAlpha = on ? 1 : 0.42; if (on) { g.shadowColor = c; g.shadowBlur = 24; } g.fillStyle = c; g.beginPath(); g.moveTo(-10, 0); g.quadraticCurveTo(-20, 46, -38, 68); g.lineTo(38, 68); g.quadraticCurveTo(20, 46, 10, 0); g.fill(); g.shadowBlur = 0; g.globalAlpha = 1;
      g.fillStyle = '#0a0a0a'; g.beginPath(); if (!i) g.arc(0, 42, 10, 0, 7); else for (let k = 0; k < [0, 3, 4, 10][i]; k++) { const a = (k / [0, 3, 4, 10][i]) * 6.283 - 1.571, r = i === 3 && k % 2 ? 5 : 12; g.lineTo(Math.cos(a) * r, 42 + Math.sin(a) * r); } g.fill(); this.box(on ? INK : '#9aa0a8', -5, 68, 10, 9); g.restore();
      g.font = '20px "Jersey 10", sans-serif'; g.textAlign = 'center'; g.fillStyle = INK; g.fillText(String(i + 1), x, 172);
      if (!j.singing && !j.done && j.bell === i) { this.line([[x - 40, 180], [x + 40, 180]], TONES.goal, 4); this.line([[x - 7, 192], [x, 184], [x + 7, 192]], TONES.goal, 3); }
    }
    const n = Tune.LONG[Math.min(2, j.round)]; for (let i = 0; i < n; i++) { g.beginPath(); g.arc(W / 2 + (i - (n - 1) / 2) * 22, 204, 6, 0, 7); if (!j.singing && i < j.given) { g.fillStyle = TONES.cash; g.fill(); } else { g.strokeStyle = DIM; g.lineWidth = 2; g.stroke(); } }
  }
}
