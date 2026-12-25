import type { Sfx } from '../audio';
import { TONES } from './tone';
import type { MiniGame } from '../game/minigame';
import { LEADS, Scan, SlimJim, Sweep, WireUp, type Job } from '../game/theft';

const W = 520, H = 230, INK = '#fff', DIM = 'rgba(255,255,255,.55)', FAINT = 'rgba(255,255,255,.18)';
/** Each lead has its own colour and dashes, so the tangle can be followed either way. */
const DASH: number[][] = [[], [12, 7], [3, 6], [18, 5, 3, 5], [], [7, 4]], SHADE = [TONES.bad, TONES.bank, TONES.you, TONES.cash, TONES.gang1, '#e8e8e8'];

/** Shows a car theft job in black and white, and passes the mouse and keys to it. */
export class HotWire implements MiniGame {
  private g!: CanvasRenderingContext2D; private bar!: HTMLElement; private hint!: HTMLElement; private t = 0; private said = ''; private quit = false;
  private clock?: HTMLElement; private second = 0;
  constructor(readonly job: Job, private play: (n: Sfx) => void) {}
  mount(el: HTMLElement) {
    const door = this.job instanceof SlimJim, cv = document.createElement('canvas'), k = Math.min(2, devicePixelRatio || 1);
    el.innerHTML = `<div class="theft"><div class="ui-title">${this.job instanceof Sweep ? 'Find the tracker' : this.job instanceof Scan ? 'Fob scanner' : door ? 'Slim jim' : 'Under the dash'}</div><div class="slips"></div><div class="ui-hint"></div></div>`;
    cv.width = W * k; cv.height = H * k; cv.setAttribute('aria-hidden', 'true'); this.g = cv.getContext('2d')!; this.g.scale(k, k);
    this.bar = el.querySelector('.slips')!; this.hint = el.querySelector('.ui-hint')!; this.hint.before(cv);
    if (this.job instanceof Sweep) { const c = document.createElement('div'); c.className = 'countdown'; c.innerHTML = '<small>It calls home in</small><b></b><span><i></i></span>'; cv.before(c); this.clock = c; el.querySelector('.theft')!.classList.add('timed'); }
    this.draw();
  }
  /** The time left, in figures big enough to read while watching the signal. It reddens, ticks faster and shakes near the end. */
  private count(job: Sweep) {
    const c = this.clock!, s = Math.ceil(job.left), last = job.left <= 5 && !job.done;
    (c.querySelector('i') as HTMLElement).style.transform = `scaleX(${job.left / Sweep.TIME})`;
    c.className = `countdown${job.done === 'won' ? ' safe' : job.left <= 8 ? ' low' : ''}${last ? ' last' : ''}`;
    // Twice a second once it is nearly out.
    const beat = last ? Math.ceil(job.left * 2) : s * 2; if (beat === this.second || job.done) return;
    if (this.second) this.play(last ? 'pin' : 'tick'); this.second = beat; c.querySelector('b')!.textContent = String(s);
  }
  key(code: string, down: boolean) {
    const dir = code === 'KeyA' || code === 'ArrowLeft' ? -1 : code === 'KeyD' || code === 'ArrowRight' ? 1 : 0;
    // Browsers keep the first Escape for themselves while they hold the mouse, so E stops too.
    if (code === 'KeyE') this.quit = down; else if (dir) this.job.nudge(down ? dir : 0); else if (code === 'Space' || code === 'Mouse0') this.job.press(down);
  }
  move(dx: number) { this.job.slide(dx); }
  step(dt: number) { this.t += dt; const o = this.job.step(dt); for (const s of this.job.sounds.splice(0)) this.play(s); if (this.clock) this.count(this.job as Sweep); this.draw(); return this.quit && !this.job.done ? 'quit' : o; }

  private draw() {
    const { job, g } = this; g.clearRect(0, 0, W, H); g.lineCap = 'round'; g.lineJoin = 'round'; g.setLineDash([]);
    let hint: string;
    if (job instanceof SlimJim) { this.door(job); hint = '<kbd>A</kbd><kbd>D</kbd> or mouse: slide the rod. It shakes on the link. <kbd>Space</kbd> hold: pull up'; }
    else if (job instanceof WireUp) { if (job.cranking) this.gauge(job); else this.wires(job); hint = job.cranking ? '<kbd>Space</kbd> hold: crank. Let go in the green' : '<kbd>A</kbd><kbd>D</kbd> or mouse: choose an end. <kbd>Space</kbd> strip it. Find Battery and Ignition'; }
    else if (job instanceof Scan) { this.band(job); hint = `<kbd>A</kbd><kbd>D</kbd> or mouse: turn the dial to the peak. <kbd>Space</kbd> hold: copy. Part ${Math.min(job.got + 1, job.need)} of ${job.need}`; if (job instanceof Sweep) hint = `<kbd>A</kbd><kbd>D</kbd> or mouse: follow the signal. <kbd>Space</kbd> hold: jam it. Part ${Math.min(job.got + 1, job.need)} of ${job.need}`; }
    else return;
    hint = job.done === 'won' ? job instanceof SlimJim ? 'Unlocked' : job instanceof Sweep ? 'Tracker dead' : job instanceof Scan ? 'Fob copied' : 'She runs' : job.done === 'lost' ? job instanceof Sweep ? 'It called home!' : 'The alarm!' : hint + '. <kbd>E</kbd> give up';
    const key = `${hint}|${job.strikes}`; if (key === this.said) return; this.said = key;
    this.hint.innerHTML = hint; this.hint.className = `ui-hint${job.done === 'won' ? ' says cash' : job.done === 'lost' ? ' says bad' : ''}`; this.bar.innerHTML = [0, 1, 2].map(i => `<i class="${i < job.strikes ? 'gone' : ''}"></i>`).join(''); this.bar.title = `${3 - job.strikes} tries left`;
  }
  private line(pts: [number, number][], color = INK, width = 2, fill = '') {
    const { g } = this; g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); if (fill) { g.closePath(); g.fillStyle = fill; g.fill(); } g.strokeStyle = color; g.lineWidth = width; g.stroke();
  }
  /** A cut-away car door: window above, the lock link hidden in the panel below. */
  private door(j: SlimJim) {
    const { g } = this, sill = 96, x0 = 60, x1 = 460, shake = j.slipped < 0.35 ? Math.sin(this.t * 90) * 5 : 0, X = (v: number) => x0 + 30 + v * (x1 - x0 - 60);
    this.line([[x0, sill], [x0 + 62, 14], [x1 - 34, 14], [x1, sill]], DIM, 2, 'rgba(255,255,255,.07)');
    this.line([[x0, sill], [x1, sill], [x1 - 4, 214], [x0 + 10, 214]], DIM, 2, 'rgba(0,0,0,.45)');
    g.fillStyle = FAINT; g.fillRect(x1 - 74, sill + 22, 46, 12); // handle
    // The link shows itself only while the rod is on it, or once it lifts.
    const near = Math.max(j.feel, j.done === 'won' ? 1 : 0); g.globalAlpha = near ** 2 * 0.9;
    this.line([[X(j.link), sill + 66 - j.lift * 24], [X(j.link), 208]], TONES.cash, 3); g.beginPath(); g.arc(X(j.link), sill + 62 - j.lift * 24, 6, 0, 7); g.stroke(); g.globalAlpha = 1;
    const wob = j.feel * Math.sin(this.t * 55) * 5, x = X(j.rod) + shake, up = j.lift * 26;
    this.line([[x + wob * 0.6, 24 - up], [x, sill], [x - wob, sill + 74 - up]], INK, 5); this.line([[x - wob, sill + 74 - up], [x - wob - 11, sill + 66 - up]], INK, 4);
    g.fillStyle = INK; g.fillRect(x + wob * 0.6 - 9, 14 - up, 18, 16);
    // What the hand feels: a trace that shakes harder close to the link.
    g.beginPath(); for (let i = 0; i <= 120; i++) { const y = 200 + Math.sin(i * 0.9 + this.t * 30) * Math.sin(i * 0.31) * (1 + j.feel * 11); if (i) g.lineTo(x0 + 26 + i * 2.9, y); else g.moveTo(x0 + 26, y); } g.strokeStyle = j.feel > 0.6 ? TONES.cash : j.feel > 0.25 ? TONES.bank : DIM; g.lineWidth = 1.5; g.stroke();
  }
  /** The scanner's screen: a trace that stands up near the code, the dial under it, and how much has been copied. */
  private band(j: Scan) {
    const { g } = this, x0 = 40, x1 = W - 40, X = (v: number) => x0 + v * (x1 - x0), base = 130, shake = j.slipped < 0.35 ? Math.sin(this.t * 90) * 5 : 0;
    g.fillStyle = 'rgba(0,0,0,.45)'; g.fillRect(x0 - 12, 14, x1 - x0 + 24, base - 4);
    g.beginPath(); for (let i = 0; i <= 160; i++) { const y = base - 8 - Math.abs(Math.sin(i * 1.7 + this.t * 26) * Math.sin(i * 0.43 + this.t * 3)) * (6 + j.signal * 90); if (i) g.lineTo(x0 + (i * (x1 - x0)) / 160, y); else g.moveTo(x0, y); }
    g.strokeStyle = j.signal > 0.6 ? TONES.cash : j.signal > 0.25 ? TONES.bank : DIM; g.lineWidth = 1.5; g.stroke();
    this.line([[x0, 156], [x1, 156]], DIM, 2); this.line([[X(j.dial) + shake, 142], [X(j.dial) + shake, 170]], INK, 5);
    for (let i = 0; i < j.need; i++) { const w = (x1 - x0) / j.need, x = x0 + i * w; g.strokeStyle = DIM; g.lineWidth = 1.5; g.strokeRect(x + 3, 190, w - 6, 18); g.fillStyle = TONES.cash; g.fillRect(x + 3, 190, (w - 6) * (i < j.got || j.done === 'won' ? 1 : i === j.got ? j.copy : 0), 18); }
  }
  private wires(j: WireUp) {
    const { g } = this, n = j.ends.length, X = (i: number) => 50 + (i * (W - 100)) / (n - 1), top = 40, end = 186;
    g.font = '20px "Jersey 10", sans-serif'; g.textAlign = 'center';
    for (let pass = 0; pass < n; pass++) {
      const place = pass, lead = j.ends[place], a = X(lead), b = X(place), sway = (lead % 2 ? 1 : -1) * 46, done = j.joined.includes(place), hot = place === j.at;
      const path = () => { g.beginPath(); g.moveTo(a, top); g.bezierCurveTo(a + sway, top + 62, b - sway, end - 66, b, end); };
      g.setLineDash([]); path(); g.strokeStyle = '#0c0c0c'; g.lineWidth = 11; g.stroke();
      path(); g.setLineDash(DASH[lead]); g.strokeStyle = SHADE[lead]; g.lineWidth = 5; g.stroke(); g.setLineDash([]);
      const wrong = j.wrong === place && j.slipped < 0.5;
      const tip = wrong ? TONES.bad : done ? TONES.cash : INK; g.fillStyle = done || hot ? tip : 'rgba(0,0,0,.7)'; g.strokeStyle = done || hot ? tip : DIM; g.lineWidth = 2; g.beginPath(); g.rect(b - (hot ? 13 : 9) + (wrong ? Math.sin(this.t * 90) * 5 : 0), end, hot ? 26 : 18, 22); g.fill(); g.stroke();
      if (done) { g.fillStyle = '#000'; g.fillRect(b - 5, end + 9, 10, 4); }
      if (hot) this.line([[b - 7, 226], [b, 217], [b + 7, 226]], INK, 2);
    }
    for (let i = 0; i < n; i++) { const want = i < 2; g.font = '20px "Jersey 10", sans-serif'; const w = g.measureText(LEADS[i]).width + 12; g.fillStyle = want ? TONES.goal : 'rgba(0,0,0,.6)'; g.fillRect(X(i) - w / 2, 10, w, 24); g.fillStyle = want ? '#000' : '#cfcfcf'; g.fillText(LEADS[i], X(i), 27); }
  }
  private gauge(j: WireUp) {
    const { g } = this, cx = W / 2, cy = 196, r = 150, A = (v: number) => Math.PI * (1.08 + v * 0.84), arc = (from: number, to: number, c: string, w: number) => { g.beginPath(); g.arc(cx, cy, r, A(from), A(to)); g.strokeStyle = c; g.lineWidth = w; g.stroke(); };
    g.lineCap = 'butt'; arc(0, 1, FAINT, 16); arc(j.zone[0], j.zone[1], TONES.cash, 16);
    for (let i = 0; i <= 10; i++) { const a = A(i / 10), k = i % 5 ? 14 : 22; this.line([[cx + Math.cos(a) * (r - 12), cy + Math.sin(a) * (r - 12)], [cx + Math.cos(a) * (r - 12 - k), cy + Math.sin(a) * (r - 12 - k)]], DIM, 2); }
    const v = Math.min(1, j.revs + (j.turning ? Math.sin(this.t * 60) * 0.012 : 0)), a = A(v); this.line([[cx, cy], [cx + Math.cos(a) * (r + 6), cy + Math.sin(a) * (r + 6)]], INK, 4);
    g.fillStyle = INK; g.beginPath(); g.arc(cx, cy, 9, 0, 7); g.fill();
    g.font = '20px "Jersey 10", sans-serif'; g.textAlign = 'center'; g.fillText(j.slipped < 0.9 ? 'Flooded it' : j.turning ? 'Cranking' : 'Starter', cx, 226);
  }
}
