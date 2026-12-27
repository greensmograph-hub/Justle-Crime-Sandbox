import type { Sfx } from '../audio';
import type { MiniGame, Outcome } from '../game/minigame';
import { NUTS, PH, PW, type Piece, type Spot, type Step, type Strip } from '../game/strip';
import { layout, type BreakerScene, type Scene } from '../render/breaker';
import { CARWORK, spared } from '../sim/carwork';
import { TONES } from './tone';

/** The picture, with the list beside it. */
const W = 960, H = PH;
/** What the job is worth: the car's parts if every section comes off perfectly, and the good one hiding in it. */
export interface Worth { full: number; /** How many crates that is. */ crates: number; good?: { section: string; name: string }; /** The yard's share is already out. */ yard?: boolean }
interface Bit { x: number; y: number; vx: number; vy: number; life: number; color: string; size: number; fall: number }
const money = (n: number) => `$${Math.round(n)}`;

/**
 * The window of a car being taken apart: the car in the garage, drawn by src/render/breaker.ts, the work of the hands over
 * it and the list of what is off and what is left. The rules are in src/game/strip.ts.
 */
export class BreakerView implements MiniGame {
  readonly still = true; readonly scene: Scene; readonly picture: CanvasRenderingContext2D;
  private box: HTMLCanvasElement; private note: HTMLElement | null = null; private end = 0; private quit = false; private keys = new Set<string>(); private bits: Bit[] = []; private floats: { x: number; y: number; t: number; text: string; color: string }[] = []; private flash = 0; private seen = { off: 0, faults: 0, did: 0, progress: 0 }; private stage: BreakerScene | null = null;
  constructor(readonly job: Strip, car: Scene['car'], readonly worth: Worth, private play: (n: Sfx, v?: number) => void, private random: () => number = Math.random) {
    this.scene = { car, gone: job.gone, on: null, sub: 0, pulled: null, progress: 0, swing: 0, clock: 0, shake: 0 };
    this.box = document.createElement('canvas'); this.box.width = W; this.box.height = H; this.box.setAttribute('role', 'img'); this.box.setAttribute('aria-label', 'A car being taken apart in a garage, and the list of its parts'); this.picture = this.box.getContext('2d')!;
  }
  mount(el: HTMLElement) {
    el.innerHTML = `<div class="breaker"><div class="ui-title">Take it apart</div><div class="ui-hint says"></div><div class="ui-hint keys"><kbd>Mouse</kbd> or <kbd>WASD</kbd> move your hands <kbd>Click</kbd> or <kbd>Space</kbd> work <kbd>1</kbd> to <kbd>${this.job.pieces.length}</kbd> pick a section <kbd>Q</kbd> put it down <kbd>E</kbd> leave it</div></div>`;
    this.note = el.querySelector('.says')!; el.querySelector('.ui-title')!.after(this.box); this.tell();
  }
  key(code: string, down: boolean) {
    if (code === 'KeyE') { this.quit ||= down; return; } if (code === 'Space' || code === 'Mouse0') { this.job.press(down); return; } if (down && this.job.hit(code)) return;
    if (down) this.keys.add(code); else this.keys.delete(code); const k = (a: string, b: string) => (this.keys.has(a) || this.keys.has(b) ? 1 : 0);
    this.job.nudge(k('KeyD', 'ArrowRight') - k('KeyA', 'ArrowLeft'), k('KeyS', 'ArrowDown') - k('KeyW', 'ArrowUp'));
  }
  move(dx: number, dy: number) { this.job.slide(dx, dy); }
  step(dt: number): Outcome | null {
    const j = this.job, q = this.scene; j.step(dt); for (const s of j.sounds.splice(0)) this.play(s);
    const on = j.on, step = j.now, at = on ? j.state(on).step : 0; q.on = on?.name ?? null;
    q.sub = on?.name === 'Doors' || on?.name === 'Wheels' ? Math.floor(at / 2) : 0; q.pulled = step?.frees ?? null; q.progress = q.pulled ? j.progress : 0; q.swing = step?.kind === 'hoist' ? Math.max(0, 1 - j.swing / 0.7) : 0; q.clock += dt; q.shake = Math.max(0, q.shake - dt * 3.5);
    this.juice(dt); this.tell();
    if (this.quit && !j.done) return 'quit'; return j.done && (this.end += dt) > 2.6 ? 'won' : null;
  }
  // ---------- sparks, numbers and words ----------
  private burst(x: number, y: number, n: number, color: string, speed = 260, fall = 700, size = 3) {
    for (let i = 0; i < n; i++) { const a = this.random() * Math.PI * 2, v = speed * (0.3 + this.random() * 0.7); this.bits.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - speed * 0.3, life: 0.25 + this.random() * 0.35, color, size, fall }); }
  }
  private juice(dt: number) {
    const j = this.job, was = this.seen, x = j.x * PW, y = j.y * PH, step = j.now, did = j.did.size;
    if (did > was.did) { this.burst(x, y, 10, '#ffd27a'); this.scene.shake = Math.max(this.scene.shake, 0.35); }
    if (j.since < dt * 1.5 && j.says) { this.flash = 0.35; this.scene.shake = 1; if (/arcs/.test(j.says)) this.burst(x, y, 30, '#9fd4ff', 380); }
    if (j.faults.length > was.faults) { const cost = this.lost(j.faults.length) - this.lost(was.faults); this.floats.push({ x: Math.max(90, Math.min(PW - 90, x)), y: Math.max(80, y - 40), t: 0, text: cost ? `-${money(cost)}` : 'Damaged', color: TONES.bad }); }
    if (step?.kind === 'saw' && j.progress > was.progress) this.burst(x, step.at[0][1] * PH + 6, 3, this.random() < 0.5 ? '#ffd27a' : '#ff9a3c', 320);
    if (step?.kind === 'star' && j.bolt >= 0 && this.random() < 0.4) { const p = step.at[j.bolt]; this.burst(p[0] * PW, p[1] * PH, 1, '#ffd27a', 160); }
    if (j.off.size > was.off) { const name = [...j.off.keys()].at(-1)!, p = j.pieces.find(o => o.name === name)!, spoiled = j.faults.some(q => q.section === name); this.floats.push({ x: PW / 2, y: PH * 0.3, t: 0, text: `${name} off  +${money(this.price(p))}`, color: spoiled ? TONES.bank : TONES.cash }); this.play('cash'); }
    Object.assign(was, { off: j.off.size, faults: j.faults.length, did, progress: j.progress });
    for (const l of this.stage?.landed.splice(0) ?? []) { const lx = Math.max(20, Math.min(PW - 20, l.at[0] * PW)), ly = Math.max(20, Math.min(PH - 20, l.at[1] * PH)); this.burst(lx, ly, 16, '#8a8478', 150, 120, 7); this.burst(lx, ly, 8, '#ffd27a', 280); this.scene.shake = Math.max(this.scene.shake, l.key === 'engine' ? 1 : 0.55); this.play(l.key === 'engine' ? 'crash' : 'ram', 0.6); }
    this.flash = Math.max(0, this.flash - dt); for (const b of this.bits) { b.life -= dt; b.vy += b.fall * dt; b.x += b.vx * dt; b.y += b.vy * dt; } this.bits = this.bits.filter(b => b.life > 0); for (const f of this.floats) f.t += dt; this.floats = this.floats.filter(f => f.t < 1.4);
  }
  private total() { return this.job.pieces.reduce((n, p) => n + p.share, 0); }
  private price(p: Piece) { return (this.worth.full * p.share) / this.total(); }
  /** What so many mistakes take off the pay. */
  private lost(faults: number) { const n = this.worth.crates; return ((n - spared(n, faults)) * this.worth.full) / n; }
  private tell() {
    const j = this.job, step = j.now; if (!this.note) return;
    const bad = j.since < 1.8 && !!j.says, n = j.faults.length, cost = this.lost(n), text = j.done ? `A bare shell. ${n ? `${n} mistake${n > 1 ? 's' : ''}${cost ? ` cost you ${money(cost)}` : ''}` : 'Not a bolt lost'}` : bad ? j.says : step ? `${j.on!.name}: ${step.say}` : `Pick a section. ${j.pieces.length - j.off.size} to go`;
    if (this.note.textContent !== text) this.note.textContent = text; const cls = `ui-hint says${j.done ? (j.score > 0.5 ? ' cash' : ' bad') : bad ? ' bad' : ''}`; if (this.note.className !== cls) this.note.className = cls;
  }

  // ---------- drawing ----------
  /** Everything over the picture and beside it. Called once the garage has been drawn. */
  paint(stage: BreakerScene) {
    this.stage = stage; const g = this.picture, j = this.job, step = j.now; g.imageSmoothingEnabled = true; g.lineCap = 'round'; g.lineJoin = 'round';
    if (!j.on && !j.done) this.markers(g, stage); else if (step) this.work(g, step);
    for (const b of this.bits) { g.globalAlpha = Math.min(1, b.life * 4); g.fillStyle = b.color; g.fillRect(b.x - b.size / 2, b.y - b.size / 2, b.size, b.size); } g.globalAlpha = 1;
    if (this.flash > 0) { g.strokeStyle = TONES.bad; g.globalAlpha = this.flash / 0.35; g.lineWidth = 10; g.strokeRect(5, 5, PW - 10, PH - 10); g.globalAlpha = 1; }
    for (const f of this.floats) { g.globalAlpha = Math.min(1, (1.4 - f.t) * 2); this.text(g, f.text, f.x, f.y - f.t * 50, 34 + Math.max(0, 0.15 - f.t) * 60, f.color, 'center'); } g.globalAlpha = 1;
    if (!j.done) this.hand(g);
    this.list(g);
  }
  private text(g: CanvasRenderingContext2D, s: string, x: number, y: number, size: number, color: string, align: CanvasTextAlign = 'left') {
    g.font = `${size}px "Jersey 10", sans-serif`; g.textAlign = align; g.textBaseline = 'middle'; g.lineWidth = 4; g.strokeStyle = 'rgba(0,0,0,.85)'; g.strokeText(s, x, y); g.fillStyle = color; g.fillText(s, x, y);
  }
  private disc(g: CanvasRenderingContext2D, x: number, y: number, r: number, fill: string, line = '#08090b', w = 2) { g.beginPath(); g.arc(x, y, r, 0, 7); g.fillStyle = fill; g.fill(); if (w) { g.strokeStyle = line; g.lineWidth = w; g.stroke(); } }
  private markers(g: CanvasRenderingContext2D, stage: BreakerScene) {
    const j = this.job, L = layout(this.scene.car.kind), { s } = L, open = j.pieces.filter(p => !j.off.has(p.name));
    const bike: Record<string, [number, number, number]> = { Seat: [-0.2, 0.82, 0.4], Battery: [-0.2, 0.6, 0.2], Tank: [-0.2, 0.88, -0.2], Exhaust: [-0.2, 0.36, 0.7], Engine: [-0.2, 0.42, -0.05], Wheels: [-0.1, s.wheel, L.wheels[0].z] };
    const car: Record<string, [number, number, number]> = { Hood: [0, s.wheel * 2.6, L.bay - 0.3], Battery: [-s.wide / 2 + 0.3, s.wheel * 2.4, L.cowl - 0.15], Engine: [0.3, s.wheel * 1.8, L.bay], Doors: [-s.wide / 2, 0.8, L.door + 0.55], Seats: [-s.wide / 2, 1.15, L.door + 1.1], Stereo: [-s.wide / 3, 1.25, L.door + 0.25], Exhaust: [-s.wide / 3, 0.3, s.len / 2 - 0.5], Trunk: [0, 1.05, s.len / 2 - 0.35], Wheels: [-s.wide / 2, s.wheel, L.wheels[0].z] };
    const at = open.map(p => { const v = (L.bike ? bike : car)[p.name], [x, y] = stage.spot(...v); return { p, x: x * PW, y: y * PH }; });
    // Two marks on top of each other can't both be pointed at.
    for (let n = 0; n < 6; n++) for (const a of at) for (const b of at) { const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 1; if (a !== b && d < 52) { const k = (52 - d) / 2 / d; a.x -= (dx || 1) * k; a.y -= dy * k; b.x += (dx || 1) * k; b.y += dy * k; } }
    const under = j.under;
    for (const a of at) {
      a.x = Math.max(24, Math.min(PW - 24, a.x)); a.y = Math.max(24, Math.min(PH - 24, a.y)); a.p.x = a.x / PW; a.p.y = a.y / PH;
      const hot = a.p === under, free = j.free(a.p); if (hot) this.disc(g, a.x, a.y, 26, 'rgba(255,255,255,.18)', '#fff', 2);
      this.disc(g, a.x, a.y, 16, free ? (hot ? '#fff' : 'rgba(10,11,13,.85)') : 'rgba(10,11,13,.6)', free ? '#fff' : '#666b73', 2);
      this.text(g, String(j.pieces.indexOf(a.p) + 1), a.x, a.y + 1, 22, hot && free ? '#0d0e11' : free ? '#fff' : '#8a9099', 'center');
      if (hot) this.text(g, free ? a.p.name : `${a.p.name}: ${a.p.why}`, a.x, a.y - 34, 24, free ? '#fff' : TONES.bad, a.x > PW - 200 ? 'right' : a.x < 200 ? 'left' : 'center');
    }
  }
  /** A bolt or nut seen head on, turned by `turn` of a round. */
  private nut(g: CanvasRenderingContext2D, x: number, y: number, r: number, turn: number, fill: string) {
    g.beginPath(); for (let i = 0; i < 6; i++) { const a = turn * Math.PI * 2 + (i * Math.PI) / 3; g.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r); } g.closePath(); g.fillStyle = fill; g.fill(); g.strokeStyle = '#08090b'; g.lineWidth = 2; g.stroke();
    this.disc(g, x, y, r * 0.5, '#50545c', '#23252a', 2); g.strokeStyle = '#dfe3e8'; g.lineWidth = 3; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(turn * 6.28) * r * 0.45, y + Math.sin(turn * 6.28) * r * 0.45); g.stroke();
  }
  private ring(g: CanvasRenderingContext2D, x: number, y: number, r: number, from: number, to: number, color: string, w: number) { g.beginPath(); g.arc(x, y, r, -Math.PI / 2 + from * Math.PI * 2, -Math.PI / 2 + to * Math.PI * 2); g.strokeStyle = color; g.lineWidth = w; g.stroke(); }
  private work(g: CanvasRenderingContext2D, step: Step) {
    const j = this.job, px = (p: Spot): Spot => [p[0] * PW, p[1] * PH], did = j.did;
    if (step.kind === 'bolts' || step.kind === 'terminals') step.at.forEach((p, i) => {
      const [x, y] = px(p), turning = j.bolt === i; this.disc(g, x, y, 34, 'rgba(12,13,16,.7)', 'rgba(255,255,255,.35)', 2);
      if (did.has(i)) { this.disc(g, x, y, 11, '#050506', '#6a6e76', 3); this.ring(g, x, y, 28, 0, 1, TONES.cash, 3); return; }
      this.nut(g, x, y, 22, turning ? j.turn * 1.4 : 0, step.kind === 'terminals' ? (i ? '#c23a2c' : '#3a3d44') : '#b8bec6');
      if (step.kind === 'terminals') this.text(g, i ? '+' : '−', x, y - 50, 40, i ? '#ff7a6a' : '#fff', 'center');
      if (turning) { const [a, b] = j.band; this.ring(g, x, y, 42, 0, 1, 'rgba(8,9,11,.9)', 12); this.ring(g, x, y, 42, a, b, TONES.cash, 12); this.ring(g, x, y, 42, b, 1, TONES.bad, 12); this.ring(g, x, y, 42, 0, j.turn, '#fff', 5); }
    });
    else if (step.kind === 'star') {
      const cx = PW / 2, cy = PH / 2; this.disc(g, cx, cy, 122, 'rgba(14,15,18,.55)', '#d8dce2', 5); this.disc(g, cx, cy, 34, '#6a6e76', '#08090b', 3);
      step.at.forEach((p, i) => {
        const [x, y] = px(p); if (did.has(i)) { this.disc(g, x, y, 9, '#c9ced4', '#08090b', 2); this.ring(g, x, y, 22, 0, 1, TONES.cash, 3); return; }
        const spin = j.bolt === i ? j.turn : 0; this.nut(g, x, y, 20 + spin * 6, spin * 3, '#c4c9d0'); if (spin) this.ring(g, x, y, 32, 0, spin, '#fff', 4);
      });
      // The order so far draws the star.
      const order = [...did]; if (order.length > 1) { g.strokeStyle = 'rgba(69,227,107,.55)'; g.lineWidth = 3; g.beginPath(); order.forEach((i, n) => { const [x, y] = px(NUTS[i]); if (n) g.lineTo(x, y); else g.moveTo(x, y); }); g.stroke(); }
    } else if (step.kind === 'drag') {
      const [x, y] = px(step.at[0]), [dx, dy] = step.dir!, k = j.progress, hx = x + dx * k * 140, hy = y + dy * k * 140, ex = x + dx * 140, ey = y + dy * 140;
      g.setLineDash([10, 12]); g.lineDashOffset = -this.scene.clock * 40; g.strokeStyle = '#fff'; g.lineWidth = 5; g.beginPath(); g.moveTo(x, y); g.lineTo(ex, ey); g.stroke(); g.setLineDash([]);
      g.beginPath(); g.moveTo(ex + dx * 24, ey + dy * 24); g.lineTo(ex - dy * 18, ey + dx * 18); g.lineTo(ex + dy * 18, ey - dx * 18); g.closePath(); g.fillStyle = '#fff'; g.fill(); g.strokeStyle = '#08090b'; g.lineWidth = 2; g.stroke();
      this.disc(g, hx, hy, 30, 'rgba(12,13,16,.75)', '#fff', 3); this.ring(g, hx, hy, 40, 0, k, TONES.cash, 7); for (const o of [-10, 0, 10]) { g.strokeStyle = '#fff'; g.lineWidth = 4; g.beginPath(); g.moveTo(hx - 12, hy + o); g.lineTo(hx + 12, hy + o); g.stroke(); }
    } else if (step.kind === 'snip') {
      g.fillStyle = 'rgba(12,13,16,.8)'; g.beginPath(); g.roundRect(PW * 0.24, PH * 0.3, PW * 0.52, PH * 0.56, 14); g.fill(); g.fillStyle = '#2a2d34'; g.fillRect(PW * 0.3, PH * 0.34, PW * 0.4, PH * 0.14); g.fillStyle = TONES.cash; g.fillRect(PW * 0.34, PH * 0.39, PW * 0.16, PH * 0.035); this.disc(g, PW * 0.62, PH * 0.41, 16, '#b8bec6');
      step.at.forEach((p, i) => {
        const [x, y] = px(p), color = ['#e0463a', '#e8cc30', '#3a78d8'][i], sx = PW * (0.38 + i * 0.12), cut = did.has(i), bez = (a: Spot, b: Spot, c: Spot) => { g.beginPath(); g.moveTo(...a); g.quadraticCurveTo(...b, ...c); g.strokeStyle = '#08090b'; g.lineWidth = 12; g.stroke(); g.strokeStyle = color; g.lineWidth = 8; g.stroke(); };
        bez([sx, PH * 0.48], [sx + (x - sx) * 0.2, y - 60], [x, cut ? y - 22 : y]); bez([x, cut ? y + 22 : y], [x + (i - 1) * 40, y + 50], [sx + (i - 1) * 60, PH * 0.86]);
        if (cut) for (const e of [-22, 22]) this.disc(g, x, y + e, 5, '#e8a060', '#08090b', 1); else { g.setLineDash([4, 4]); this.ring(g, x, y, 18, 0, 1, '#fff', 2); g.setLineDash([]); }
      });
    } else if (step.kind === 'hoist') {
      const [x, y] = px(step.at[0]), top = y - 190, pull = Math.max(0, 1 - j.swing / 0.25) * 40, settled = Math.min(1, j.swing / 0.35);
      for (let i = 0; i * 18 + top < y + pull - 24; i++) { g.strokeStyle = '#c9ced4'; g.lineWidth = 5; g.beginPath(); g.ellipse(x, top + i * 18, i % 2 ? 3 : 8, 12, 0, 0, 7); g.stroke(); }
      this.disc(g, x, y + pull, 34, settled < 1 ? '#3a2a20' : 'rgba(12,13,16,.8)', settled < 1 ? TONES.goal : '#fff', 4); this.ring(g, x, y + pull, 44, 0, settled, settled < 1 ? TONES.goal : TONES.cash, 6); this.text(g, 'PULL', x, y + pull + 1, 24, '#fff', 'center');
      g.fillStyle = 'rgba(12,13,16,.8)'; g.fillRect(x - 74, top, 22, 190); g.fillStyle = TONES.cash; g.fillRect(x - 70, top + 4 + 182 * (1 - j.progress), 14, 182 * j.progress);
    } else {
      const [x, y] = px(step.at[0]), k = j.progress, grad = g.createLinearGradient(0, y - 26, 0, y + 26); grad.addColorStop(0, '#c9b7a4'); grad.addColorStop(0.45, '#8a6c58'); grad.addColorStop(1, '#3a2a20');
      g.fillStyle = 'rgba(12,13,16,.55)'; g.beginPath(); g.roundRect(x - 210, y - 74, 420, 148, 16); g.fill(); g.fillStyle = grad; g.fillRect(x - 185, y - 26, 370, 52); g.strokeStyle = '#08090b'; g.lineWidth = 3; g.strokeRect(x - 185, y - 26, 370, 52);
      g.fillStyle = '#0a0a0b'; g.fillRect(x - 4, y - 27, 8, 54 * Math.min(1, k)); g.fillStyle = TONES.cash; g.fillRect(x - 185, y + 44, 370 * Math.min(1, k), 10);
      const bx = Math.max(x - 170, Math.min(x + 170, j.x * PW)) - x, by = y - 27 + 54 * Math.min(1, k);
      g.fillStyle = '#d8dce2'; g.beginPath(); g.moveTo(x - 80 + bx, by - 10); for (let i = 0; i <= 16; i++) g.lineTo(x - 80 + bx + i * 10, by + (i % 2 ? 7 : 0)); g.lineTo(x + 80 + bx, by - 10); g.closePath(); g.fill(); g.strokeStyle = '#08090b'; g.lineWidth = 2; g.stroke();
      g.fillStyle = '#c8782a'; g.beginPath(); g.roundRect(x + 78 + bx, by - 24, 58, 26, 8); g.fill(); g.stroke();
    }
  }
  /** The hand, with whatever it holds. */
  private hand(g: CanvasRenderingContext2D) {
    const j = this.job, x = j.x * PW, y = j.y * PH, kind = j.now?.kind; g.strokeStyle = '#08090b'; g.lineWidth = 6; const cross = () => { g.beginPath(); g.moveTo(x, y - 11); g.lineTo(x, y + 11); g.moveTo(x - 11, y); g.lineTo(x + 11, y); g.stroke(); };
    cross(); g.strokeStyle = j.held ? TONES.goal : '#fff'; g.lineWidth = 2.5; cross();
    if (kind === 'snip') { g.strokeStyle = '#d8dce2'; g.lineWidth = 6; const open = j.held ? 0.1 : 0.4; for (const e of [-1, 1]) { g.beginPath(); g.moveTo(x + e * open * 30, y - 6); g.lineTo(x - e * 14, y + 34); g.stroke(); this.disc(g, x - e * 18, y + 44, 9, 'rgba(0,0,0,0)', '#c23a2c', 5); } }
  }
  private list(g: CanvasRenderingContext2D) {
    const j = this.job, x = PW, w = W - PW, row = Math.min(40, 340 / j.pieces.length); g.fillStyle = '#101115'; g.fillRect(x, 0, w, H); g.fillStyle = 'rgba(255,255,255,.14)'; g.fillRect(x, 0, 2, H);
    this.text(g, `${j.pieces.length - j.off.size} left, ${j.off.size} off`, x + 16, 22, 28, '#fff');
    j.pieces.forEach((p, i) => {
      const y = 46 + i * row, done = j.off.get(p.name), mine = j.on === p, free = j.free(p);
      g.fillStyle = mine ? 'rgba(255,255,255,.16)' : 'rgba(255,255,255,.045)'; g.fillRect(x + 10, y, w - 20, row - 4);
      if (done !== undefined) { g.fillStyle = done > 0.5 ? TONES.cash : TONES.bad; g.fillRect(x + 10, y, 5, row - 4); }
      const color = done !== undefined ? '#8a9099' : free ? '#fff' : '#62666e', mid = y + (row - 4) / 2;
      this.text(g, done !== undefined ? '✓' : String(i + 1), x + 26, mid, 22, done !== undefined ? (done > 0.5 ? TONES.cash : TONES.bad) : color, 'center'); this.text(g, p.name, x + 42, mid, 23, color);
      if (this.worth.good?.section === p.name) this.text(g, '★', x + w - 82, mid, 22, TONES.bank, 'center');
      this.text(g, money(this.price(p)), x + w - 18, mid, 23, done !== undefined ? TONES.cash : color, 'right');
    });
    const cost = this.lost(j.faults.length), bag = Math.max(0, j.pieces.reduce((n, p) => n + (j.off.has(p.name) ? this.price(p) : 0), 0) - cost);
    g.fillStyle = 'rgba(255,255,255,.14)'; g.fillRect(x + 10, H - 108, w - 20, 2);
    this.text(g, 'In the bag', x + 16, H - 86, 24, '#c3c8cf'); this.text(g, money(bag), x + w - 18, H - 84, 36, TONES.cash, 'right');
    if (j.faults.length) { this.text(g, `Mistakes ${j.faults.length}`, x + 16, H - 58, 22, TONES.bad); this.text(g, `-${money(cost)}`, x + w - 18, H - 58, 22, TONES.bad, 'right'); }
    else this.text(g, `Whole car ${money(this.worth.full)}${this.worth.yard ? ' after the yard' : ''}`, x + 16, H - 58, 20, '#8a9099');
    const ruined = 1 - j.faults.length * 0.1 < CARWORK.neat;
    if (this.worth.good) { this.text(g, `★ ${this.worth.good.name}`, x + 16, H - 34, 20, ruined ? '#8a9099' : TONES.bank); this.text(g, ruined ? 'ruined: too many mistakes' : 'comes out whole if you are neat', x + 16, H - 15, 18, ruined ? TONES.bad : '#8a9099'); }
  }
}
