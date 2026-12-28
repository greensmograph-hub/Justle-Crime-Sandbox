import type { Sfx } from '../audio';
import { SPECS } from '../game/carPhysics';
import type { Game } from '../game/game';
import type { MiniGame, Outcome } from '../game/minigame';
import { Spray, Timing, carAt, enterBay, freshen, rebuild, sprayIt, timeIt, tryOn } from '../game/tune';
import { keepRide } from '../game/needs';
import type { Car } from '../game/traffic';
import { jobsLeft, needs } from '../sim/carworth';
import { offerFor } from '../sim/dealing';
import { FIX, fitted, partsCost, takeParts } from '../sim/fixup';
import type { Biz } from '../sim/sim';
import { bare, beat, boltOn, dented, fitGlass, lends, outside } from '../game/gear';
import { me } from '../sim/needs';
import { money } from '../sim/sim';
import { FINISHES, GEAR_KEYS, NEONS, PAINTS, PARTS, PART_KEYS, RIMS, STRIPES, TINTS, TUNE, chopOnly, fitPart, fits, lookPrice, newPaint, partPrice, restyle, tunePrice, tuneStyle, tuneUp, works, type Color, type Look, type Part, type Tune } from '../sim/tune';
import type { Screen } from './features';
import type { Action, Panel, Row, View } from './panel';
import { TONES } from './tone';

/** Working on the player's own car: the workshop screen with the car beside it, and the two jobs by hand. Rules are in src/sim/tune.ts. */
const css = (hex: number) => `#${hex.toString(16).padStart(6, '0')}`;
const lookOf = (t: Tune | undefined): Look => ({ paint: t?.paint, finish: t?.finish, coat: t?.coat, stripe: t?.stripe, rims: t?.rims, tint: t?.tint, neon: t?.neon });

/** A row of colors to pick from. The first box is the way it came. */
function swatches(panel: Panel, name: string, list: readonly Color[], at: number | undefined, none: string, pick: (i: number | undefined) => void): Row {
  const box = document.createElement('div'); box.className = 'swatches'; box.setAttribute('role', 'group'); box.setAttribute('aria-label', name);
  const add = (label: string, color: string | null, i: number | undefined) => {
    const b = document.createElement('button'); b.title = label; b.setAttribute('aria-label', `${name}: ${label}`); b.setAttribute('aria-pressed', String(at === i)); if (color) b.style.background = color; else b.className = 'none';
    b.onclick = () => panel.act(() => { pick(i); return ''; }); box.append(b);
  };
  add(none, null, undefined); list.forEach((c, i) => add(c.name, css(c.hex), i)); return { el: box };
}

export function openWorkshop(g: Game, panel: Panel, lot: number, says = '') {
  const { sim } = g, b = sim.bizAt(lot)!, car = carAt(g, b); if (!car) return;
  enterBay(g, b, car); let want = lookOf(me(sim).ride!.tune);
  const bike = SPECS[car.kind].bike, chop = sim.kind(b) === 'chop', set = (l: Partial<Look>) => { want = { ...want, ...l }; tryOn(g, want); };
  tryOn(g, want);
  panel.open((): View => {
    const t = me(sim).ride?.tune ?? {}, cash = sim.state.dirty, cost = lookPrice(sim, b, bike, want), paint = newPaint(t, want), hand = lookPrice(sim, b, bike, want, true);
    const changed = (['paint', 'finish', 'stripe', 'rims', 'tint', 'neon'] as const).some(k => want[k] !== t[k] && !(k === 'finish' && want.paint === undefined));
    const buy = (): Action[] => [
      { label: cost ? `Have it done · ${money(cost)}` : changed ? 'Take it off' : 'Nothing changed yet', main: true, off: !changed || cash < cost, run: () => { keepRide(g); const r = restyle(sim, b, bike, want); freshen(g); if (r.ok) set(lookOf(me(sim).ride!.tune)); return r; } },
      ...(paint ? [{ label: `Spray it yourself · ${money(hand)}`, note: 'You only pay for the paint', off: cash < hand, run: () => { const look = want; panel.close(); sprayIt(g, b, car, look); } }] : []),
    ];
    const rows: Row[] = [
      { h: 'Paint', tone: 'you', n: want.paint === undefined ? 'As it came' : PAINTS[want.paint].name },
      swatches(panel, 'Paint', PAINTS, want.paint, 'As it came', i => set(i === undefined ? { paint: undefined, finish: undefined } : { paint: i, finish: want.finish ?? 0 })),
      ...(want.paint !== undefined ? [{ seg: FINISHES.map((f, i): Action => ({ label: f.name, on: (want.finish ?? 0) === i, run: () => { set({ finish: i }); return ''; } })) } as Row] : []),
    ];
    if (!bike) rows.push({ h: 'Stripes', tone: 'you', n: want.stripe === undefined ? 'None' : STRIPES[want.stripe].name }, swatches(panel, 'Stripes', STRIPES, want.stripe, 'None', i => set({ stripe: i })));
    const rims = RIMS.map((r, i) => ({ r, i })).filter(q => !bike || q.r.cut === 0);
    rows.push({ h: 'Rims', tone: 'you', n: want.rims === undefined ? 'As they came' : RIMS[want.rims].name }, swatches(panel, 'Rims', rims.map(q => q.r), want.rims === undefined ? undefined : rims.findIndex(q => q.i === want.rims), 'As they came', i => set({ rims: i === undefined ? undefined : rims[i].i })));
    if (!bike) rows.push({ h: 'Window tint', tone: 'you', n: want.tint === undefined ? 'Clear' : TINTS[want.tint].name }, swatches(panel, 'Window tint', TINTS, want.tint, 'Clear', i => set({ tint: i })));
    if (chop || t.neon !== undefined) rows.push({ h: 'Neon', tone: 'you', n: want.neon === undefined ? 'None' : NEONS[want.neon].name }, swatches(panel, 'Neon', chop ? NEONS : [NEONS[t.neon!]], chop || want.neon === undefined ? want.neon : 0, 'None', i => set({ neon: chop || i === undefined ? i : t.neon })), { tip: 'Shows best after dark.' });
    const more = Math.round(tuneStyle({ ...want, coat: paint ? TUNE.hiredCoat : t.coat }) - tuneStyle(t));
    rows.push({ h: 'The new look', tone: 'goal', n: more ? `Style ${more > 0 ? '+' : ''}${more}` : undefined }, ...buy());
    const part = (p: Part): Action => {
      const at = t.parts?.[p] ?? 0, next = PARTS[p].steps[at], street = !!next && chopOnly(p, at + 1) && !chop, price = next ? partPrice(sim, b, bike, p, at + 1) : 0;
      return { label: next ? `${next.name} · ${money(price)}` : `${PARTS[p].name}: the best there is`, note: next ? street ? 'Not street legal. Chop shops fit it' : PARTS[p].name === next.name ? next.does[0].toUpperCase() + next.does.slice(1) : `${PARTS[p].name}, ${next.does}` : PARTS[p].steps[at - 1].does, off: !next || street || cash < price, run: () => { const r = fitPart(sim, b, bike, p); tryOn(g, want); return r; } };
    };
    rows.push({ h: 'Parts', tone: 'net' }, ...PART_KEYS.map(part), { h: 'Extras', tone: 'net' }, ...GEAR_KEYS.filter(p => fits(p, bike)).map(part), { tip: 'Police who arrest you by your car search the trunk. What is in a hidden compartment stays there, the most illegal crates first.' });
    const now = t.tuned ?? 0, price = tunePrice(sim, b, bike);
    rows.push({ h: 'Tune-up', tone: 'net', n: `${Math.round(now * 100)}%` }, { label: `Have them tune the engine · ${money(price)}`, note: `Sets it to ${TUNE.hiredTune * 100}%`, off: cash < price || now >= TUNE.hiredTune, run: () => { const r = tuneUp(sim, b, bike); tryOn(g, want); return r; } },
      { label: 'Tune it yourself', note: 'Free, and it can end up better than theirs', off: now > 0.99, run: () => { panel.close(); timeIt(g, b, car); } }, { tip: 'A well tuned engine pulls up to 6% harder. New engine parts have to be tuned again.' });
    return { title: `Your ${SPECS[car.kind].name}`, tone: 'you', skin: 'bay', close: 'Done', single: true, sub: `${sim.lotName(b.lot)} · You have ${money(cash)} cash`, rows };
  }, says);
}

/** Back to talking to whoever lent the tools. */
const back = (g: Game, p: Parameters<NonNullable<Screen['shop']>>[2]) => () => { const a = g.crowd.list.find(q => q.person === p); if (a && !g.fallen && !g.cuffing) g.hooks.talk(a); };
/** The jobs that make a car bought used worth more. The hammer is in the rows above. */
function fixRows(g: Game, b: Biz, c: Car, panel: Panel, reopen: () => void): Row[] {
  const { sim } = g, ride = me(sim).ride!, left = jobsLeft(ride), parts = partsCost(sim), tune = tunePrice(sim, b, false);
  const note = parts ? `${FIX.parts} car parts, ${money(parts)} for the ones you are short` : `${FIX.parts} of your car parts`;
  const start = (go: () => void, extra = 0) => () => {
    if (sim.state.dirty < parts + extra) return 'Not enough cash.';
    const r = takeParts(sim); if (!r.ok) return r; sim.state.dirty -= extra; panel.close(); go(); return '';
  };
  const rows: Row[] = [{ h: 'Fix it up to sell', tone: 'goal', n: `${money(offerFor(ride, 'private'))} now` }, { p: `Still to do: ${left.join(', ')}.` }];
  if (needs(ride, 'glass')) rows.push({ label: `New glass and wheels \u00b7 ${money(parts)}`, note: `${note}, then tighten the nuts`, off: sim.state.dirty < parts, run: start(() => fitGlass(g, c, reopen)) });
  if (needs(ride, 'engine')) rows.push({ label: `Rebuild and tune the engine yourself \u00b7 ${money(parts)}`, note, off: sim.state.dirty < parts, run: start(() => rebuild(g, b, c)) },
    { label: `Have them rebuild it \u00b7 ${money(parts + tune)}`, note: 'Parts and their tune-up', off: sim.state.dirty < parts + tune, run: () => { if (sim.state.dirty < parts + tune) return 'Not enough cash.'; const r = takeParts(sim); if (!r.ok) return r; sim.state.dirty -= tune; fitted(c, 'engine'); keepRide(g); return 'The engine is rebuilt.'; } });
  if (needs(ride, 'paint')) rows.push({ tip: 'The rust and the odd panel need a respray: choose a paint under Work on your car.' });
  return rows;
}

export const tuneScreen: Screen = {
  shop(g, b, p, panel) {
    const { sim } = g, ride = me(sim).ride, rows: Row[] = [], c = outside(g, b);
    if (c && lends(g, b, c)) {
      const reopen = back(g, p), pay = (n: number, go: () => void) => () => { if (sim.state.dirty < n) return 'Not enough cash.'; sim.state.dirty -= n; panel.close(); go(); return ''; }, body = dented(c), off = bare(c) >= 0;
      if (body || off) rows.push({ h: `Fix the ${SPECS[c.kind].name} yourself`, tone: 'you', n: `${Math.round((1 - c.damage) * 100)}% condition` });
      if (body) rows.push({ label: `Hammer the dents out · ${money(TUNE.filler)}`, note: 'You pay for the filler. A straighter car sells for more', off: sim.state.dirty < TUNE.filler, run: pay(TUNE.filler, () => beat(g, c, reopen)) });
      if (off) rows.push({ label: `Put a wheel on · ${money(TUNE.wheel)}`, note: 'Tighten the nuts across from each other', off: sim.state.dirty < TUNE.wheel, run: pay(TUNE.wheel, () => boltOn(g, c, reopen, true)) });
    }
    if (c?.bought && ride && c.rough?.todo && lends(g, b, c)) rows.push(...fixRows(g, b, c, panel, back(g, p)));
    if (!ride || !works(sim, b)) return rows;
    const near = !!carAt(g, b), name = SPECS[ride.kind as keyof typeof SPECS].name;
    return [...rows, { h: 'Your car', tone: 'you' }, { icon: 'car', label: `Work on your ${name}`, note: near ? 'Paint, rims, parts, sound, armor and a tune-up' : 'Park it out front first', off: !near, run: () => openWorkshop(g, panel, b.lot) }];
  },
};

// ---------- by hand ----------
const W = 520, H = 230;
/** Draws spraying and tuning, and passes the mouse and keys to them. */
export class BenchView implements MiniGame {
  private g!: CanvasRenderingContext2D; private note!: HTMLElement; private end = 0; private quit = false; private t = 0; private keys = new Set<string>();
  constructor(readonly job: Spray | Timing, private color: string, private play: (n: Sfx, v?: number) => void) {}
  mount(el: HTMLElement) {
    const spray = this.job instanceof Spray;
    el.innerHTML = `<div class="craft"><div class="ui-title">${spray ? 'Spray booth' : 'Under the hood'}</div><div class="ui-hint"></div><canvas role="img"></canvas><div class="ui-hint keys">${spray ? '<kbd>Mouse</kbd> or <kbd>WASD</kbd> move <kbd>Click</kbd> or <kbd>Space</kbd> hold to spray' : '<kbd>Click</kbd> or <kbd>Space</kbd> lock it'} <kbd>E</kbd> leave it</div></div>`;
    this.note = el.querySelector('.ui-hint')!; const cv = el.querySelector('canvas')!, k = Math.min(2, devicePixelRatio || 1); cv.setAttribute('aria-label', spray ? 'The side of the car' : 'A timing gauge'); cv.width = W * k; cv.height = H * k; this.g = cv.getContext('2d')!; this.g.scale(k, k); this.draw();
  }
  key(code: string, down: boolean) {
    if (code === 'KeyE') { this.quit ||= down; return; } if (code === 'Space' || code === 'Mouse0') { this.job.press(down); return; }
    if (down) this.keys.add(code); else this.keys.delete(code); const k = (a: string, b: string) => (this.keys.has(a) || this.keys.has(b) ? 1 : 0);
    this.job.nudge(k('KeyD', 'ArrowRight') - k('KeyA', 'ArrowLeft'), k('KeyS', 'ArrowDown') - k('KeyW', 'ArrowUp'));
  }
  move(dx: number, dy: number) { this.job.slide(dx, dy); }
  step(dt: number): Outcome | null {
    this.t += dt; this.job.step(dt); for (const s of this.job.sounds.splice(0)) this.play(s, s === 'pour' ? 0.5 : 1); this.draw();
    if (this.quit && !this.job.done) return 'quit'; return this.job.done && (this.end += dt) > 1 ? 'won' : null;
  }
  private box(c: string, x: number, y: number, w: number, h: number) { this.g.fillStyle = c; this.g.fillRect(x, y, w, h); }
  private say(text: string) { const { job } = this, all = job.done ? `${Math.round(job.score * 100)}%${job.score > 0.85 ? ', perfect' : ''}` : text; if (this.note.textContent === all) return; this.note.textContent = all; this.note.className = `ui-hint${job.done ? ` says ${job.score > 0.5 ? 'cash' : 'bad'}` : ''}`; }
  private draw() { const { g } = this, bg = g.createLinearGradient(0, 0, 0, H); bg.addColorStop(0, '#1b1d22'); bg.addColorStop(1, '#0d0e11'); g.fillStyle = bg; g.fillRect(0, 0, W, H); if (this.job instanceof Spray) this.spray(this.job); else this.timing(this.job); }
  private spray(j: Spray) {
    const { g } = this, { COLS, ROWS } = Spray, x0 = 20, y0 = 16, w = 440, h = 188, cw = w / COLS, ch = h / ROWS, X = (v: number) => x0 + v * w, Y = (v: number) => y0 + v * h;
    this.say(j.runs.length > 3 ? 'It is running. Keep moving' : `Even sweeps. ${Math.round(j.covered * 100)}% covered`);
    this.box('#23262c', 0, Y(0.97), W, H);
    if (!j.bike) { // glass behind paper, and the wheels
      g.fillStyle = '#b9a67e'; g.beginPath(); g.moveTo(X(0.355), Y(0.19)); g.lineTo(X(0.755), Y(0.19)); g.lineTo(X(0.8), Y(0.42)); g.lineTo(X(0.28), Y(0.42)); g.fill(); g.strokeStyle = '#8c7a55'; g.lineWidth = 1; for (let i = 0; i < 5; i++) { g.beginPath(); g.moveTo(X(0.34 + i * 0.1), Y(0.2)); g.lineTo(X(0.31 + i * 0.11), Y(0.42)); g.stroke(); }
      for (const v of [0.2, 0.79]) { g.fillStyle = '#0a0a0b'; g.beginPath(); g.arc(X(v), Y(0.93), 31, 0, 7); g.fill(); g.fillStyle = '#3a3d43'; g.beginPath(); g.arc(X(v), Y(0.93), 16, 0, 7); g.fill(); }
    } else { this.box('#2c2f35', X(0.05), Y(0.66), X(0.9) - X(0.05), 10); for (const v of [0.12, 0.88]) { g.strokeStyle = '#0a0a0b'; g.lineWidth = 9; g.beginPath(); g.arc(X(v), Y(0.86), 30, 0, 7); g.stroke(); } }
    // Primer first, then what has been sprayed, square by square.
    j.body.forEach((want, n) => {
      if (!want) return; const x = x0 + (n % COLS) * cw, y = y0 + Math.floor(n / COLS) * ch, c = j.coat[n]; this.box('#6d7076', x, y, cw + 0.6, ch + 0.6);
      g.globalAlpha = Math.min(1, c / 0.8); this.box(this.color, x, y, cw + 0.6, ch + 0.6); g.globalAlpha = 1; if (c > 1.7) { g.globalAlpha = Math.min(0.4, (c - 1.7) * 0.5); this.box('#fff', x, y, cw + 0.6, ch + 0.6); g.globalAlpha = 1; }
    });
    g.lineCap = 'round'; for (const r of j.runs) { const x = x0 + (r.i + 0.5) * cw, y = y0 + (r.j + 0.6) * ch, to = y + r.down * 26; for (const [c, lw] of [['rgba(0,0,0,.55)', 5], [this.color, 3]] as const) { g.strokeStyle = c; g.lineWidth = lw; g.beginPath(); g.moveTo(x, y); g.lineTo(x, to); g.stroke(); } }
    // The gun's mist, its aim, and the can.
    const px = X(j.x), py = Y(j.y); if (j.held) { const m = g.createRadialGradient(px, py, 2, px, py, 34); m.addColorStop(0, this.color); m.addColorStop(1, 'rgba(0,0,0,0)'); g.globalAlpha = 0.55; g.fillStyle = m; g.fillRect(px - 36, py - 36, 72, 72); g.globalAlpha = 1; }
    g.strokeStyle = '#fff'; g.lineWidth = 2; g.beginPath(); g.arc(px, py, 24, 0, 7); g.stroke(); this.box('#fff', px - 2, py - 2, 4, 4);
    this.box('#08090b', 482, 18, 20, 184); this.box(this.color, 484, 20 + 180 * (1 - j.can), 16, 180 * j.can); g.strokeStyle = 'rgba(255,255,255,.55)'; g.lineWidth = 1; g.strokeRect(482, 18, 20, 184);
  }
  private timing(j: Timing) {
    const { g } = this, cx = 176, cy = 176, r = 128, A = (v: number) => Math.PI * (1.08 + v * 0.84), arc = (a: number, b: number, c: string, lw: number) => { g.beginPath(); g.arc(cx, cy, r, A(Math.max(0, a)), A(Math.min(1, b))); g.strokeStyle = c; g.lineWidth = lw; g.stroke(); };
    const n = Math.min(j.set.length, Timing.CYLINDERS - 1), s = j.spot[n]; this.say(`Lock each cylinder where it runs smoothly. ${Timing.CYLINDERS - j.set.length} to go`);
    g.lineCap = 'butt'; arc(0, 1, 'rgba(255,255,255,.18)', 18); if (!j.done) { arc(s - j.half, s + j.half, TONES.cash, 18); arc(s - 0.008, s + 0.008, '#fff', 26); }
    g.strokeStyle = 'rgba(255,255,255,.55)'; g.lineWidth = 2; for (let i = 0; i <= 10; i++) { const a = A(i / 10), k = i % 5 ? 10 : 18; g.beginPath(); g.moveTo(cx + Math.cos(a) * (r - 14), cy + Math.sin(a) * (r - 14)); g.lineTo(cx + Math.cos(a) * (r - 14 - k), cy + Math.sin(a) * (r - 14 - k)); g.stroke(); }
    const a = A(j.needle); g.strokeStyle = TONES.goal; g.lineWidth = 5; g.beginPath(); g.moveTo(cx, cy); g.lineTo(cx + Math.cos(a) * (r + 8), cy + Math.sin(a) * (r + 8)); g.stroke(); g.fillStyle = '#fff'; g.beginPath(); g.arc(cx, cy, 9, 0, 7); g.fill();
    // Each cylinder jumps out of step until it is set.
    for (let i = 0; i < Timing.CYLINDERS; i++) {
      const x = 336 + i * 42, set = j.set[i], bad = set === undefined ? 1 : 1 - set, y = 70 + Math.sin(this.t * 14 + i * 1.57) * 18 + bad * Math.sin(this.t * 31 + i * 9) * 9; this.box('#08090b', x, 30, 32, 100); this.box('#8b939e', x + 3, y, 26, 24); this.box('#5c626c', x + 12, y + 24, 8, 130 - y - 24);
      this.box(set === undefined ? i === n && !j.done ? TONES.goal : 'rgba(255,255,255,.18)' : set > 0.4 ? TONES.cash : TONES.bad, x, 136, 32, 5);
    }
    g.beginPath(); for (let i = 0; i <= 80; i++) { const y = 184 + Math.sin(i * 0.5 - this.t * 12) * 11 + j.rough * Math.sin(i * 1.9 + this.t * 37) * Math.sin(i * 0.23) * 17; if (i) g.lineTo(336 + i * 2, y); else g.moveTo(336, y); } g.strokeStyle = j.rough < 0.3 ? TONES.cash : j.rough < 0.7 ? TONES.bank : TONES.bad; g.lineWidth = 2; g.stroke();
  }
}
