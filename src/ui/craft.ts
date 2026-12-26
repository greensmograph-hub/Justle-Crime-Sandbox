import type { Sfx } from '../audio';
import { Cut, Fill, Harvest, FirstJar, Heat, Knead, Lay, Load, Mist, PLANTS, Pack, Pour, Roll, Trim, type Job } from '../game/craftRules';
import type { MiniGame, Outcome } from '../game/minigame';
import type { Task } from '../sim/craft';
import type { FurnKind } from '../sim/data';
import { sprayHours } from '../sim/grow';
import type { Screen } from './features';
import { TONES } from './tone';

/** Growing and making goods by hand. */
export const craftScreen: Screen = {};

const W = 520, H = 230, INK = '#fff', DIM = 'rgba(255,255,255,.55)';
const HINT: Record<Task, string> = {
  sow: 'Pour an even bed, up to the band', water: 'Water the whole bed, up to the band', trim: 'Snip every leaf. Leave the buds alone', heat: 'Hold to heat. Stay inside the band', jar: 'The first jar runs cloudy. Swap jars once it runs clear',
  fill: 'Hold to pour. Let go at the line: it drips on a little', weigh: 'Hold to drop buds in. Let go at the line',
  knead: 'Fold as each ring closes on the clay', cut: 'Start at the top of the dashed line and hold to draw the blade down it', pack: 'Fill the mould. Every chunk has a place', harvest: 'Lift each crystal when its ring lights. Later and it clouds', load: 'Drop a dose as an empty chamber comes under the chute',
  mist: 'Hold and sweep a light mist over every leaf. Keep it moving, or they burn',
  roll: 'Hold and roll it over the wall. Dip at the tray when it runs dry', lay: 'Set each piece as it passes over its place',
};
const KEYS: Record<Task, string> = { sow: '<kbd>Mouse</kbd> move', water: '<kbd>Mouse</kbd> move', trim: '<kbd>Mouse</kbd> or <kbd>WASD</kbd> move', heat: '', jar: '', fill: '', weigh: '', knead: '', cut: '<kbd>Mouse</kbd> or <kbd>WASD</kbd> move', pack: '<kbd>Mouse</kbd> or <kbd>A</kbd><kbd>D</kbd> move <kbd>W</kbd> turn', harvest: '<kbd>Mouse</kbd> or <kbd>A</kbd><kbd>D</kbd> move', load: '', mist: '<kbd>Mouse</kbd> or <kbd>WASD</kbd> move', roll: '<kbd>Mouse</kbd> or <kbd>WASD</kbd> move', lay: '' };
const PRESS: Partial<Record<Task, string>> = { trim: 'snip', knead: 'fold', pack: 'drop', harvest: 'lift', load: 'drop a dose', lay: 'set it', mist: 'pump, then hold', jar: 'swap jars' };
/** Shows a job by hand and passes the mouse and keys to it. */
export class CraftView implements MiniGame {
  private g!: CanvasRenderingContext2D; private note!: HTMLElement; private hint!: HTMLElement; private t = 0; private end = 0; private quit = false; private said = ''; private keys = new Set<string>(); private hush = 0; private shake = 0; private bits: { x: number; y: number; vx: number; vy: number; t: number; c: string }[] = []; /** When each bag was sealed, and when a bud last landed. */ private sealed: number[] = []; private landed = -9;
  constructor(readonly job: Job, private task: Task, private kind: FurnKind, private title: string, private play: (n: Sfx, v?: number) => void, /** The color going on the wall. */ private tint = '#e8e4f0') {}
  mount(el: HTMLElement) {
    el.innerHTML = '<div class="craft"><div class="ui-title"></div><div class="ui-hint"></div><canvas role="img"></canvas><div class="ui-hint keys"></div></div>';
    el.querySelector('.ui-title')!.textContent = this.title; this.note = el.querySelector('.ui-hint')!; this.hint = el.querySelector('.keys')!;
    this.hint.innerHTML = `${KEYS[this.task]} <kbd>Click</kbd> or <kbd>Space</kbd> ${PRESS[this.task] ?? 'hold'} <kbd>E</kbd> leave it`;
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
    this.fx(dt);
    for (const s of this.job.sounds.splice(0)) if (s !== 'pour') { this.play(s); this.react(s); } else if (this.hush <= 0) { this.hush = 0.16; this.play(s); }
    this.draw(); if (this.quit && !this.job.done) return 'quit';
    // Hold the last picture for a moment, so the result can be read.
    return this.job.done && (this.end += dt) > 0.8 ? 'won' : null;
  }

  /** Where the work is being done, on the canvas. */
  private spot(): [number, number] {
    const j = this.job;
    if (j instanceof Pour) return [40 + j.x * 440, j.stage === 'press' || this.task === 'sow' ? 134 : 120];
    if (j instanceof Trim) return [j.x * W, 8 + j.y * 210];
    if (j instanceof Fill) return [60 + j.at * 100, 206 - j.level[j.at] * 120];
    if (j instanceof Harvest) return [60 + j.rod * 100, 120];
    if (j instanceof Cut) return [40 + j.x * 440, 24 + Math.max(0, Math.min(1, j.reach)) * 180];
    if (j instanceof Heat) return [112, 110];
    if (j instanceof FirstJar) return [260, j.swapped ? 170 : 110];
    if (j instanceof Roll) return [j.x * W, 20 + j.y * 190];
    if (j instanceof Mist) return [j.x * W, j.y * H];
    if (j instanceof Lay) return [76 + (j.off.length % 5) * 92, j.off.length < 5 ? 110 : 168];
    return [W / 2, j instanceof Load ? 60 : 170];
  }
  private spray(n: number, colors: string[], x: number, y: number) {
    for (let i = 0; i < n && this.bits.length < 60; i++) { const a = Math.random() * 6.283, v = 40 + Math.random() * 110; this.bits.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 70, t: 0.45 + Math.random() * 0.25, c: colors[i % colors.length] }); }
  }
  /** Each sound a job makes has something to see with it. A slip also jolts the picture. */
  private react(s: Sfx) {
    const [x, y] = this.spot();
    if (this.kind === 'bagger') {
      // Crumbs jump as buds land, and the heat sealer claps shut on a bag that's done.
      if (s === 'tick') { this.landed = this.t; this.spray(3, ['#8fbc5a', '#587f3a', '#f0a850'], x, Math.min(y, 190)); return; }
      const j = this.job as Fill;
      if (j.marks.length > this.sealed.length) { const i = this.sealed.push(this.t) - 1; this.play('shut', 0.5); this.spray(j.marks[i] > 0.5 ? 6 : 3, j.marks[i] > 0.5 ? ['#c8ffb0', '#50d070'] : ['#8fbc5a', '#587f3a'], 60 + i * 100, 86); this.shake = Math.max(this.shake, 0.1); }
    }
    if (s === 'snip') this.spray(7, ['#5fa843', '#3f7a30', '#a6d86a'], x, y);
    else if (s === 'drop') { this.spray(8, this.task === 'sow' ? ['#7a5638', '#4c3322'] : ['#c8c4b8', '#8a8578'], x, y); this.shake = Math.max(this.shake, 0.08); }
    else if (s === 'pin' || s === 'hit' || s === 'snap') this.spray(9, ['#fff2b0', '#ffffff', TONES.cash], x, y);
    else if (s === 'slip') this.shake = 0.22;
    else if (s === 'done') { this.spray(24, ['#fff2b0', '#ffffff', TONES.cash], W / 2, H / 2); this.shake = 0.18; }
    else if (s === 'pickup' && this.job.done) this.shake = 0.12;
  }
  private fx(dt: number) {
    this.shake = Math.max(0, this.shake - dt);
    for (let i = this.bits.length - 1; i >= 0; i--) { const b = this.bits[i]; if ((b.t -= dt) <= 0) { this.bits.splice(i, 1); continue; } b.vy += 420 * dt; b.x += b.vx * dt; b.y += b.vy * dt; }
  }
  /** The result, slammed down like a rubber stamp. */
  private stamp(score: number) {
    const { g } = this, k = Math.min(1, this.end / 0.14), c = score > 0.6 ? TONES.cash : score > 0.3 ? TONES.bank : TONES.bad, word = score > 0.85 ? 'PERFECT' : score > 0.6 ? 'GOOD' : score > 0.3 ? 'FAIR' : 'SLOPPY';
    g.save(); g.translate(W / 2, H / 2); g.rotate(-0.14); g.scale(2.4 - 1.4 * k, 2.4 - 1.4 * k); g.globalAlpha = k;
    g.font = '44px "Jersey 10", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; const w = g.measureText(word).width + 34;
    g.fillStyle = 'rgba(8,9,11,.82)'; g.fillRect(-w / 2, -28, w, 56); g.strokeStyle = c; g.lineWidth = 4; g.strokeRect(-w / 2, -28, w, 56); g.lineWidth = 1.5; g.strokeRect(-w / 2 + 6, -22, w - 12, 44);
    g.fillStyle = c; g.fillText(word, 0, 3); g.restore();
  }
  private draw() {
    const { job: j, g } = this, bg = g.createLinearGradient(0, 0, 0, H); bg.addColorStop(0, '#1b1d22'); bg.addColorStop(1, '#0d0e11'); g.globalAlpha = 1; g.fillStyle = bg; g.fillRect(0, 0, W, H); g.lineCap = 'round'; g.lineJoin = 'round';
    g.save(); if (this.shake > 0) g.translate((Math.random() - 0.5) * this.shake * 34, (Math.random() - 0.5) * this.shake * 34);
    if (j instanceof Pour) this.bed(j); else if (j instanceof Trim) this.plants(j); else if (j instanceof Heat) this.fire(j); else if (j instanceof FirstJar) this.firstJar(j); else if (j instanceof Fill) { if (this.kind === 'bagger') this.bags(j); else this.jars(j); }
    else if (j instanceof Knead) this.clay(j); else if (j instanceof Cut) this.slab(j); else if (j instanceof Pack) this.mould(j); else if (j instanceof Harvest) this.tank(j); else if (j instanceof Load) this.press(j); else if (j instanceof Roll) this.wall(j); else if (j instanceof Lay) this.laying(j); else if (j instanceof Mist) this.misting(j);
    for (const b of this.bits) this.box(b.c, b.x - 2, b.y - 2, 4, 4);
    g.restore(); g.textBaseline = 'alphabetic'; if (j.done) this.stamp(j.score);
    const text = j.done ? `${Math.round(j.score * 100)}%${j.score > 0.85 ? ', perfect' : ''}` : j instanceof Pour && j.stage === 'press' ? `Press a seed into each mark, ${PLANTS.length - j.seeds.length} left` : j instanceof Trim ? `${HINT.trim}. ${j.leaves} to go` : j instanceof Pack ? `${HINT.pack}, ${j.queue.length} to go` : j instanceof Cut ? `${HINT.cut}. ${Cut.CUTS - j.marks.length} to go` : j instanceof Harvest ? `${HINT.harvest}. ${j.left} to go` : j instanceof Load ? `${HINT.load}. Cartridge ${j.round + 1} of ${Load.ROUNDS}` : j instanceof Roll ? `${HINT.roll}. ${Math.round(j.share * 100)}% covered` : j instanceof Lay ? `${HINT.lay}. ${Lay.PIECES - j.off.length} to go` : j instanceof Mist ? (j.pumps < Mist.PUMPS ? `Pump the bottle: ${Mist.PUMPS - j.pumps} more. E puts it back, no can used` : j.scorched ? 'Too much in one spot. Those leaves are burning' : `${HINT.mist}. ${Math.round(j.cover * 100)}% misted`) : HINT[this.task];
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

  /** Three plants, the spray bottle, and what has landed on the leaves. */
  private misting(j: Mist) {
    const { g } = this;
    this.box('#4a3322', 0, 212, W, 18); for (const p of PLANTS) this.line([[p * W, 214], [p * W, 36]], '#6f8f45', 6);
    for (const l of j.leaves) {
      const x = l.x * W, y = l.y * H, wet = l.dose >= Mist.WET, soaked = l.dose >= Mist.SOAKED;
      // Dry leaves are dull, misted ones brighten and bead, soaked ones brown.
      this.fan(x, y + 8, 17, ((x * 7) % 11) / 11 - 0.5, soaked ? '#9a6a2c' : wet ? '#72c850' : '#3d6b30');
      if (soaked) this.box('#4a2a10', x - 3, y - 2, 5, 4); else if (wet) { this.box('#d8f8ff', x - 4, y - 4, 3, 3); if ((Math.floor(this.t * 6) + Math.floor(x)) % 9 === 0) this.box('#ffffff', x + 3, y - 8, 2, 6); }
    }
    this.box('rgba(255,255,255,.18)', W - 84, 12, 72, 8); this.box(j.tank > 0.25 ? '#3fb8a0' : TONES.bad, W - 84, 12, 72 * j.tank * (j.pumps / Mist.PUMPS), 8);
    g.font = '20px "Jersey 10", sans-serif'; g.textAlign = 'left'; g.fillStyle = TONES.cash; g.fillText(`${sprayHours(j.cover)}h saved`, 14, 22);
    if (j.done) return;
    const pumping = j.pumps < Mist.PUMPS, x = pumping ? W / 2 : j.x * W, y = pumping ? 120 : j.y * H;
    if (j.held && !pumping && j.tank > 0) for (let i = 0; i < 18; i++) { const a = i * 2.4 + this.t * 9, r = j.reach * ((i * 0.37 + this.t * 2) % 1); this.box(i % 3 ? '#bfeee4' : '#ffffff', x + Math.cos(a) * r, y + Math.sin(a) * r, 3, 3); }
    // The bottle hangs below and to the side of its nozzle; the trigger or the pump moves with the button.
    g.save(); g.translate(x + (x > W / 2 ? 26 : -26), y + 22);
    this.box('#dfe4ea', -16, 0, 32, 46); this.box('#3fb8a0', -16, 14, 32, 22); this.box('#2a2d33', -9, -12, 18, 12);
    this.box('#9aa0a8', -4, pumping && !j.held ? -30 : -20, 8, pumping && !j.held ? 18 : 8); this.box(TONES.goal, -12, pumping && !j.held ? -34 : -24, 24, 6);
    g.restore();
  }

  /** A bare wall, the paint tray and the roller. */
  private wall(j: Roll) {
    const x0 = Roll.WALL * W, w = W - x0 - 10, h = 190, y0 = 20, cw = w / Roll.COLS, ch = h / Roll.ROWS;
    this.box('#8d887c', x0, y0, w, h);
    for (let i = 0; i < j.coat.length; i++) if (j.coat[i]) this.box(this.tint, x0 + (i % Roll.COLS) * cw, y0 + Math.floor(i / Roll.COLS) * ch, cw + 0.5, ch + 0.5);
    this.box('#3a3d44', 12, y0 + h - 46, x0 - 26, 46); this.box(this.tint, 16, y0 + h - 30, x0 - 34, 26);
    const x = j.x * W, y = y0 + j.y * h, lift = j.held ? 0 : -6;
    this.line([[x, y + lift], [x, y + 26 + lift], [x + 8, y + 52 + lift]], '#b8bcc0', 4); this.box(this.tint, x - 24, y - 9 + lift, 48, 18); this.box('rgba(0,0,0,.25)', x - 24, y + 4 + lift, 48, 5);
    this.box('#0d0e11', 12, 12, x0 - 26, 8); this.box(this.tint, 12, 12, (x0 - 26) * j.load, 8);
  }
  /** Two courses of five, going down one at a time. */
  private laying(j: Lay) {
    const { g } = this, w = 84, h = 52, at = (i: number): [number, number] => [34 + (i % 5) * 92, i < 5 ? 84 : 142];
    this.box('#4a4038', 14, 78, W - 28, 122);
    for (let i = 0; i < Lay.PIECES; i++) { const [x, y] = at(i); g.strokeStyle = DIM; g.lineWidth = 1; g.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1); if (i < j.off.length) { this.box(this.tint, x + j.off[i] * 14, y, w, h); this.box('rgba(0,0,0,.2)', x + j.off[i] * 14, y + h - 6, w, 6); } }
    const n = j.off.length; if (j.done || n >= Lay.PIECES) return;
    // The piece in hand swings over the outline of where it belongs.
    const [x] = at(n); this.box(this.tint, x + j.swing * 34, 30, w, 34); g.setLineDash([5, 4]); g.strokeStyle = TONES.cash; g.lineWidth = 2; g.strokeRect(x, 27, w, 40); g.setLineDash([]);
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
  /** The spout, the slop bucket and the good jar. What comes out goes from murky to clear. */
  private firstJar(j: FirstJar) {
    const { g } = this, c = j.cloudy, x = 260, drip = `rgb(${Math.round(225 - 20 * c)},${Math.round(235 - 40 * c)},${Math.round(245 - 170 * c)})`;
    // The copper pot and its arm.
    g.fillStyle = '#c87a45'; g.beginPath(); g.arc(92, 108, 62, 0, 7); g.fill(); this.box('#e8a070', 56, 70, 8, 70); this.box('#8a4e28', 34, 128, 116, 6);
    this.line([[92, 48], [92, 30], [x, 30], [x, 62]], '#c87a45', 10); this.box('#8a4e28', x - 10, 60, 20, 8);
    for (let i = 0; i < 9; i++) { const f = 16 * (0.7 + 0.3 * Math.sin(this.t * 17 + i * 2.1)), fx = 48 + i * 11; g.fillStyle = i % 2 ? '#3a8cff' : '#8ad0ff'; g.beginPath(); g.moveTo(fx - 5, 192); g.quadraticCurveTo(fx, 192 - f * 1.6, fx + 5, 192); g.fill(); }
    for (let i = 0; i < 5; i++) { const k = (this.t * 0.6 + i * 0.2) % 1; g.globalAlpha = (1 - k) * 0.3; g.fillStyle = INK; g.beginPath(); g.arc(92 + Math.sin(i * 3 + this.t) * 16, 46 - k * 30, 5 + k * 8, 0, 7); g.fill(); } g.globalAlpha = 1;
    // The stream and its drops.
    this.box(drip, x - 2, 68, 4, 70); for (let i = 0; i < 4; i++) { const k = (this.t * 2.2 + i * 0.25) % 1; this.box(drip, x - 4, 72 + k * 62, 8, 9); }
    if (c > 0.05) for (let i = 0; i < 6; i++) this.box('rgba(110,120,40,.8)', x - 4 + ((i * 5) % 8), 72 + ((this.t * 90 + i * 23) % 62), 2, 2);
    // Bucket and jar slide across as they are swapped, with a little overshoot.
    const k = j.swapped ? Math.min(1.12, (j.time - j.swapped + this.end) * 6) : 0, s = k > 1 ? 1 - (k - 1) : k, bx = x - 130 * s, jx = x + 120 * (1 - s);
    g.fillStyle = '#5a6068'; g.beginPath(); g.moveTo(bx - 34, 146); g.lineTo(bx - 26, 208); g.lineTo(bx + 26, 208); g.lineTo(bx + 34, 146); g.fill(); this.box('#8a9260', bx - 29, 158, 58, 8);
    this.box('rgba(200,220,235,.16)', jx - 24, 140, 48, 68); if (j.swapped) this.box(j.score > 0.6 ? '#e8f0e0' : '#c8c470', jx - 24, 208 - Math.min(52, k * 46), 48, Math.min(52, k * 46));
    this.line([[jx - 24, 140], [jx - 24, 208], [jx + 24, 208], [jx + 24, 140]], INK, 3); this.box('#9aa0a8', jx - 26, 132, 52, 8);
    // A dipped sample, big enough to judge by.
    this.box('#08090b', 392, 62, 74, 112); this.box(drip, 402, 82, 54, 82); this.line([[402, 72], [402, 164], [456, 164], [456, 72]], INK, 3);
    if (c > 0.05) for (let i = 0; i < 14; i++) { g.globalAlpha = c; this.box('#6a7020', 406 + ((i * 17) % 46), 86 + ((i * 29 + this.t * 12) % 72), 4, 4); } g.globalAlpha = 1;
    g.font = '20px "Jersey 10", sans-serif'; g.textAlign = 'center'; g.fillStyle = c > 0.4 ? TONES.bad : c > 0.05 ? TONES.goal : TONES.cash; g.fillText(c > 0.4 ? 'Cloudy' : c > 0.05 ? 'Clearing' : 'Clear', 429, 196);
    this.box('rgba(255,255,255,.18)', 20, 218, W - 40, 6); this.box(INK, 20, 218, (W - 40) * Math.min(1, j.time / FirstJar.LONG), 6);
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
  /** Five zip bags on the table. Each swells as buds drop in, and the sealer claps it shut. */
  private bags(j: Fill) {
    const { g } = this, base = 206, tall = 120, wide = 62;
    this.box('#4a4e56', 0, base, W, 6); this.box('#33363c', 0, base + 6, W, 18);
    for (let i = 0; i < j.level.length; i++) {
      const cx = 60 + i * 100, lvl = j.level[i], on = i === j.at && !j.done, m = j.marks[i], when = this.sealed[i] ?? -9, age = this.t - when, mark = base - j.line[i] * tall;
      // It wobbles as each bud lands, and hops when it is sealed.
      const jolt = on ? Math.max(0, 1 - (this.t - this.landed) * 7) : 0, hop = age < 0.3 ? Math.sin((age / 0.3) * Math.PI) : 0, w = wide + lvl * 8 + jolt * 7, top = base - tall - hop * 10, x = cx - w / 2;
      g.save(); g.translate(0, -hop * 6);
      g.fillStyle = 'rgba(200,230,240,.13)'; g.beginPath(); g.moveTo(cx - wide / 2, top); g.quadraticCurveTo(x - 6, base - 30, x + 4, base); g.lineTo(x + w - 4, base); g.quadraticCurveTo(x + w + 6, base - 30, cx + wide / 2, top); g.closePath(); g.fill(); g.strokeStyle = on ? INK : DIM; g.lineWidth = on ? 3 : 2; g.stroke();
      for (let k = 0; k < Math.floor(lvl * 34); k++) { const a = (k * 0.618 + 0.2) % 1; g.fillStyle = ['#6f9a48', '#8fbc5a', '#587f3a'][k % 3]; g.beginPath(); g.arc(x + 9 + a * (w - 18), base - 6 - (k / 34) * (tall - 4) - jolt * (k % 3), 7, 0, 7); g.fill(); }
      this.line([[x + 9, top + 14], [x + 7, base - 12]], 'rgba(255,255,255,.3)', 4);
      // The zip strip, open until the bag is sealed.
      this.box('#50d070', cx - wide / 2 - 2, top - (m === undefined ? 5 : 1), wide + 4, 4); if (m !== undefined) this.box('#2f9a50', cx - wide / 2 - 2, top + 3, wide + 4, 3);
      g.restore();
      const c = m === undefined ? TONES.goal : m > 0.5 ? TONES.cash : TONES.bad; g.setLineDash(m === undefined ? [6, 5] : []); this.line([[x - 8, mark], [x + w + 8, mark]], c, 3); g.setLineDash([]);
      if (m !== undefined) {
        // The sealer's bar comes down hot, then lifts away.
        if (age < 0.28) { const down = Math.min(1, age / 0.08); this.box('#c04838', x - 8, top - 26 + down * 20, w + 16, 12); g.globalAlpha = 1 - age / 0.28; this.box('#ffd070', x - 10, top - 6, w + 20, 7); g.globalAlpha = 1; }
        else { const pop = Math.max(0, 1 - (age - 0.28) * 6); g.font = `${20 + Math.round(pop * 12)}px "Jersey 10", sans-serif`; g.textAlign = 'center'; g.fillStyle = c; g.fillText(m > 0.85 ? 'TIGHT' : m > 0.5 ? 'OK' : lvl > j.line[i] ? 'Over' : 'Short', cx, base - tall - 16); }
      }
      if (on) { this.box('#e0a878', cx - 15, 6, 30, 18); for (let k = 0; k < 3; k++) this.box('#c98f60', cx - 13 + k * 10, 22, 7, 9); if (j.held) { g.fillStyle = '#8fbc5a'; g.beginPath(); g.arc(cx, 34 + ((this.t * 4) % 1) * Math.max(10, base - lvl * tall - 40), 5 + j.lump * 40, 0, 7); g.fill(); } }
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
  /** A Brick on the block, seen from above, with its scored lines and the blade. */
  private slab(j: Cut) {
    const { g } = this, x0 = 40, w = 440, X = (v: number) => x0 + v * w, Y = (down: number) => 24 + down * 180;
    this.box('#6e4d30', 12, 8, W - 24, H - 16); for (let i = 0; i < 9; i++) this.box('rgba(0,0,0,.14)', 12, 20 + i * 23, W - 24, 2);
    this.box('#e8402a', x0, Y(0), w, 180); this.box('rgba(255,255,255,.25)', x0, Y(0), w, 4); this.box('rgba(0,0,0,.3)', x0, Y(1) - 6, w, 6);
    for (let i = 0; i < 90; i++) this.box(i % 2 ? '#c8341f' : '#ff6a48', x0 + ((i * 83) % (w - 6)), Y(0) + 6 + ((i * 47) % 164), 4, 3);
    const path = (cut: number, from: number, to: number): [number, number][] => Array.from({ length: 21 }, (_, k) => { const d = from + ((to - from) * k) / 20; return [X(j.line(cut, d)), Y(d)]; });
    for (let i = 0; i < Cut.CUTS; i++) {
      // A finished cut is a gap right through, as crooked as the score it followed.
      if (i < j.marks.length) { this.line(path(i, 0, 1), '#3a1c10', 7); g.font = '20px "Jersey 10", sans-serif'; g.textAlign = 'center'; g.fillStyle = j.marks[i] > 0.5 ? TONES.cash : TONES.bad; g.fillText(j.marks[i] > 0.5 ? 'Clean' : 'Ragged', X(j.line(i, 0)), 19); continue; }
      const on = i === j.at && !j.done; g.setLineDash([7, 6]); this.line(path(i, 0, 1), on ? INK : 'rgba(255,255,255,.35)', on ? 3 : 2); g.setLineDash([]);
      if (on && j.deep > 0) this.line(path(i, 0, j.deep), '#3a1c10', 6);
    }
    if (j.done) return;
    const x = X(j.x), y = Y(Math.max(-0.1, Math.min(1.1, j.reach)));
    if (!j.held) { g.beginPath(); g.arc(X(j.line(j.at, j.deep)), Y(j.deep), 9, 0, 7); g.strokeStyle = TONES.goal; g.lineWidth = 2; g.stroke(); }
    g.save(); g.translate(x, y); g.rotate(0.35);
    g.fillStyle = '#dfe4ea'; g.beginPath(); g.moveTo(0, 4); g.lineTo(-7, -18); g.lineTo(-7, -46); g.lineTo(5, -46); g.lineTo(5, -8); g.closePath(); g.fill(); this.line([[0, 4], [5, -8], [5, -46]], '#0a0a0a', 2);
    this.box('#1a1a1c', -9, -78, 16, 32); this.box(TONES.goal, -9, -50, 16, 4); g.restore();
    const left = 1 - j.time / Cut.LIMIT; this.box('rgba(255,255,255,.18)', W - 26, 40, 8, 164); this.box(left > 0.25 ? INK : TONES.bad, W - 26, 40 + 164 * (1 - left), 8, 164 * left);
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
  /** A chilled tank with crystals growing down strings from five rods, and tongs above them. */
  private tank(j: Harvest) {
    const { g } = this, X = (i: number) => 60 + i * 100;
    this.box('rgba(90,170,220,.16)', 16, 62, W - 32, 150); this.line([[16, 62], [W - 16, 62]], 'rgba(190,230,255,.5)', 2); this.line([[14, 40], [14, 214], [W - 14, 214], [W - 14, 40]], '#8a9098', 4);
    for (let i = 0; i < 9; i++) { const x = 30 + ((i * 61) % 460), y = 206 - ((this.t * (14 + (i % 3) * 7) + i * 37) % 138); this.box('rgba(200,235,255,.3)', x, y, 3, 3); }
    for (let i = 0; i < Harvest.RODS; i++) {
      const x = X(i), c = j.on(i); this.box('#6a7078', x - 34, 30, 68, 7); this.line([[x, 36], [x, 104]], DIM, 1);
      if (!c) continue;
      const s = j.size(c), r = 6 + Math.min(1.25, s) * 26, cloud = j.time - c.peak > j.room, ripe = j.ripe(c);
      this.gem(x, 104 + r * 0.5, r, cloud ? '#8a8692' : '#e06ce0', cloud ? '#b8b4c0' : '#ffd0ff');
      // The ring closes in on the crystal as it nears full size.
      g.strokeStyle = ripe ? TONES.cash : cloud ? TONES.bad : 'rgba(255,255,255,.3)'; g.lineWidth = ripe ? 4 : 1.5; g.beginPath(); g.arc(x, 104 + r * 0.5, ripe ? r + 8 : 40 + Math.max(0, 1 - s) * 22, 0, 7); g.stroke();
    }
    const x = X(j.rod), dip = j.held ? 22 : 0; this.line([[x - 14, 8 + dip], [x, 24 + dip], [x + 14, 8 + dip]], TONES.goal, 4); this.line([[x - 40, 222], [x + 40, 222]], TONES.goal, 3);
    g.font = '20px "Jersey 10", sans-serif'; g.textAlign = 'right'; g.fillStyle = INK; g.fillText(`${j.got} / ${Harvest.COUNT}`, W - 22, 24);
  }
  private gem(x: number, y: number, r: number, c: string, lit: string) {
    const { g } = this, shape = (pts: number[][], fill: string) => { g.fillStyle = fill; g.beginPath(); pts.forEach(([a, b], i) => (i ? g.lineTo(x + a * r, y + b * r) : g.moveTo(x + a * r, y + b * r))); g.closePath(); g.fill(); };
    shape([[0, -1], [0.62, -0.4], [0.5, 0.55], [0, 1], [-0.55, 0.45], [-0.6, -0.45]], c); shape([[0, -1], [0.12, 0.1], [-0.6, -0.45]], lit); shape([[0.12, 0.1], [0.5, 0.55], [0, 1]], 'rgba(0,0,0,.28)');
  }
  /** A cartridge of six chambers turning under the chute, and the inhalers it has filled. */
  private press(j: Load) {
    const { g } = this, cx = W / 2, cy = 142, R = 60, disc = (x: number, y: number, r: number, c: string) => { g.fillStyle = c; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); };
    disc(cx, cy, R + 24, '#5c6268'); disc(cx, cy, R + 20, '#3a3e44'); disc(cx, cy, 12, '#8a9098');
    for (let i = 0; i < Load.CHAMBERS; i++) {
      const a = ((i - j.turn) / Load.CHAMBERS) * 6.283 - 1.571, x = cx + Math.cos(a) * R, y = cy + Math.sin(a) * R, m = j.chambers[i];
      disc(x, y, 18, '#14151a'); if (m !== null) { this.gem(x, y, 8 + m * 7, '#e06ce0', '#ffd0ff'); }
    }
    const { at, off } = j.under, lined = off <= j.room && j.chambers[at] === null;
    this.box('#8a9098', cx - 20, 4, 40, 36); this.box('#6a7078', cx - 9, 40, 18, 12); this.box(lined ? TONES.cash : DIM, cx - 24, 52, 48, 3); this.gem(cx, 22, 11, '#e06ce0', '#ffd0ff');
    if (j.held) this.box('#e06ce0', cx - 4, 56, 8, 14);
    // Finished inhalers stand in a row.
    for (let i = 0; i < Load.ROUNDS; i++) { const x = 36 + i * 46, done = i < j.round || (j.done && j.chambers.every(c => c !== null)); g.globalAlpha = done ? 1 : 0.25; this.box('#c8ccd4', x, 130, 18, 52); this.box('#8c98a8', x, 170, 34, 16); this.box('#e06ce0', x + 3, 140, 12, 22); this.box('#4a4e56', x + 2, 122, 14, 8); g.globalAlpha = 1; }
    g.font = '20px "Jersey 10", sans-serif'; g.textAlign = 'right'; g.fillStyle = INK; g.fillText(`${j.marks.length} / ${Load.CHAMBERS * Load.ROUNDS}`, W - 16, 56); if (j.spilt) { g.fillStyle = TONES.bad; g.fillText(`${j.spilt} spilt`, W - 16, 78); }
    const left = 1 - j.time / Load.LIMIT; this.box('rgba(255,255,255,.18)', W - 26, 92, 10, 122); this.box(left > 0.25 ? INK : TONES.bad, W - 26, 92 + 122 * (1 - left), 10, 122 * left);
  }
}
