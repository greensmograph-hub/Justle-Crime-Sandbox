import type { Sfx } from '../audio';
import { FURN, type FurnKind } from '../sim/data';
import type { Task } from '../sim/craft';
import { GROW } from '../sim/grow';

const clamp = (v: number, a = 0, b = 1) => (v < a ? a : v > b ? b : v);
/** The rules of one job by hand, without any drawing. `score` is how well it went, 0 to 1, and counts once `done` is set. */
export abstract class Job {
  /** The tool, across and down, 0 to 1. */ x = 0.5; y = 0.5; held = false; done = false; score = 0; sounds: Sfx[] = [];
  private dx = 0; private dy = 0;
  /** `hand` is how steady the player is: 1 is normal, lower makes every target smaller. */
  constructor(readonly hand = 1, protected random: () => number = Math.random) {}
  /** Mouse movement, in pixels. */
  slide(dx: number, dy: number) { if (!this.done) { this.x = clamp(this.x + dx / 700); this.y = clamp(this.y + dy / 380); } }
  /** Keys held down: -1, 0 or 1 each way. */
  nudge(dx: number, dy: number) { this.dx = dx; this.dy = dy; }
  /** A key pressed once, for jobs that move in steps. True if it was wanted. */
  hit(_code: string): boolean { return false; }
  press(down: boolean) { if (this.done || down === this.held) return; this.held = down; this.tap(down); }
  step(dt: number) { if (this.done) return; this.slide(this.dx * 420 * dt, this.dy * 260 * dt); this.run(dt); }
  protected tap(_down: boolean) { /* only some jobs care */ }
  protected abstract run(dt: number): void;
  protected finish(score: number) { this.done = true; this.held = false; this.score = clamp(score); this.sounds.push(score > 0.6 ? 'done' : 'pickup'); }
}

/** Places for a plant in the planter, across the bed. */
export const PLANTS = [0.2, 0.5, 0.8];
const COLS = 30;
/** Pours soil or water along the planter. The whole bed has to reach the band, and anything over it is waste. */
export class Pour extends Job {
  readonly level: number[]; readonly band: [number, number]; left = 1; /** After the soil: seeds pressed so far, as places across the bed. */ seeds: number[] = []; stage: 'pour' | 'press' = 'pour'; poured = 0;
  constructor(readonly what: 'soil' | 'water', hand = 1, random: () => number = Math.random) {
    super(hand, random); this.x = 0.08;
    // Soil goes into an empty bed. Water goes onto one that dried out unevenly.
    const a = random() * 6, slack = 0.13 * (0.5 + hand / 2); this.band = [0.68 - slack, 0.68 + slack];
    this.level = Array.from({ length: COLS }, (_, i) => (what === 'soil' ? 0.03 : 0.16 + 0.12 * Math.sin(a + i * 0.33)));
  }
  protected run(dt: number) {
    if (this.stage === 'press') return;
    if (this.held && this.left > 0) {
      this.left = Math.max(0, this.left - dt / 9); this.sounds.push('pour');
      this.level.forEach((v, i) => { const d = (this.x - (i + 0.5) / COLS) * 9; this.level[i] = Math.min(1.1, v + dt * 0.95 * Math.exp(-d * d)); });
    }
    // Heaps slump, and water spreads faster than soil.
    const k = Math.min(0.4, dt * (this.what === 'soil' ? 2.5 : 5)), was = this.level.slice(); this.level.forEach((v, i) => { this.level[i] = v + k * ((was[Math.max(0, i - 1)] + was[Math.min(COLS - 1, i + 1)]) / 2 - v); });
    if (this.left > 0 && (this.held || Math.min(...this.level) < this.band[0])) return;
    this.poured = this.level.filter(v => v >= this.band[0] && v <= this.band[1]).length / COLS;
    if (this.what === 'water') this.finish(this.poured); else { this.stage = 'press'; this.held = false; this.sounds.push('pin'); }
  }
  /** Each press sets a seed. The closer to its mark, the better. */
  protected tap(down: boolean) {
    if (!down || this.stage !== 'press') return;
    this.seeds.push(this.x); this.sounds.push('drop'); if (this.seeds.length < PLANTS.length) return;
    const room = 0.05 * (0.5 + this.hand / 2), free = [...this.seeds]; let hits = 0;
    for (const p of PLANTS) { const i = free.reduce((b, s, k) => (Math.abs(s - p) < Math.abs(free[b] - p) ? k : b), 0), off = Math.abs(free[i] - p); free.splice(i, 1); hits += clamp(1.4 - off / room); }
    this.finish(this.poured * 0.5 + (hits / PLANTS.length) * 0.5);
  }
}

/** Something on the plant that shears can reach. Buds are what you are here for; the leaves around them are not. */
export interface Sprig { x: number; y: number; bud: boolean; size: number; turn: number; cut: boolean }
/** Trims a plant: snip every leaf and leave the buds alone. */
export class Trim extends Job {
  readonly sprigs: Sprig[] = []; nicks = 0; time = 0; readonly reach: number;
  constructor(hand = 1, random: () => number = Math.random) {
    super(hand, random); this.reach = 0.062 * (0.6 + 0.4 * hand);
    const put = (x: number, y: number, bud: boolean) => { if (this.sprigs.every(s => Math.hypot((s.x - x) * 2, s.y - y) > 0.12)) this.sprigs.push({ x, y, bud, size: 0.8 + random() * 0.4, turn: random() * 6.28, cut: false }); };
    for (const p of PLANTS) for (let i = 0; i < 3; i++) put(p + (random() - 0.5) * 0.05, 0.2 + i * 0.2, true);
    for (let tries = 0; tries < 400 && this.sprigs.length < 23; tries++) { const p = PLANTS[tries % 3], side = random() < 0.5 ? -1 : 1; put(p + side * (0.04 + random() * 0.09), 0.12 + random() * 0.66, false); }
  }
  get leaves() { return this.sprigs.filter(s => !s.bud && !s.cut).length; }
  /** Where a sprig is now: plants sway a little. */
  at(s: Sprig) { return { x: s.x + Math.sin(this.time * 1.3 + s.x * 5) * 0.012 * (1 - s.y), y: s.y }; }
  /** What the shears would cut right now. */
  get under() {
    let best: Sprig | null = null, d = this.reach; for (const s of this.sprigs) if (!s.cut) { const p = this.at(s), k = Math.hypot((p.x - this.x) * 2, p.y - this.y); if (k < d) { d = k; best = s; } }
    return best;
  }
  protected run(dt: number) { this.time += dt; }
  protected tap(down: boolean) {
    if (!down) return;
    const s = this.under; this.sounds.push('snip'); if (!s) return;
    s.cut = true; if (s.bud) { this.nicks++; this.sounds.push('slip'); }
    // Buds wilt while you dither, but only after a generous while.
    if (!this.leaves) this.finish(1 - this.nicks * 0.2 - Math.max(0, this.time - 25) * 0.02);
  }
}

/** Keeps the heat inside a band that wanders. */
export class Heat extends Job {
  heat = 0.15; mark = 0.5; time = 0; good = 0; readonly half: number; private speed = 0; private phase: number;
  static readonly LONG = 10; static readonly WARM = 2;
  constructor(hand = 1, random: () => number = Math.random) { super(hand, random); this.half = 0.11 * (0.5 + hand / 2); this.phase = random() * 6.28; }
  get inside() { return Math.abs(this.heat - this.mark) <= this.half; }
  protected run(dt: number) {
    this.time += dt; this.mark = 0.55 + 0.2 * Math.sin(this.phase + this.time * 0.62) + 0.08 * Math.sin(this.phase * 2 + this.time * 1.5);
    this.speed += ((this.held ? 0.55 : -0.5) - this.speed) * Math.min(1, dt * 3.2); this.heat = clamp(this.heat + this.speed * dt);
    if (this.held) this.sounds.push('pour');
    // The first seconds are for finding the band.
    if (this.time > Heat.WARM && this.inside) this.good += dt;
    if (this.time >= Heat.LONG) this.finish((this.good / (Heat.LONG - Heat.WARM)) * 1.12);
  }
}

/**
 * The first jar off the still. It runs cloudy and then clears: swing the good jar under the spout once it does. Early lets
 * the bad stuff in; late only wastes a little, so when in doubt, wait.
 */
export class FirstJar extends Job {
  time = 0; /** When it runs clear, in seconds. */ readonly clear: number; /** When the jars were swapped, or 0. */ swapped = 0; readonly room: number; private drip = 0;
  static readonly LONG = 11;
  constructor(hand = 1, random: () => number = Math.random) { super(hand, random); this.clear = 3.5 + random() * 3; this.room = 0.9 * (0.5 + hand / 2); }
  /** How cloudy what comes out is, 1 to 0, with a waver so that counting alone is no good. */
  get cloudy() { const left = (this.clear - this.time) / this.clear; return clamp(left <= 0 ? 0 : 0.12 + 0.88 * left + 0.07 * Math.sin(this.time * 7)); }
  protected tap(down: boolean) {
    if (!down || this.swapped) return;
    this.swapped = this.time; this.sounds.push('pin');
    const off = this.time - this.clear;
    this.finish(off < 0 ? 1 + off / (this.room * 2.5) : 1 - Math.max(0, off - this.room) * 0.12);
  }
  protected run(dt: number) {
    this.time += dt;
    if ((this.drip -= dt) <= 0) { this.drip = 0.45; this.sounds.push('drip'); }
    // Left alone, it all runs into one jar.
    if (this.time >= FirstJar.LONG) this.finish(0);
  }
}

/** Fills five containers to the line, one after another. `lumpy` drops pieces of different sizes instead of a stream. */
export class Fill extends Job {
  readonly level = [0, 0, 0, 0, 0]; at = 0; readonly line: number[]; readonly slack: number; /** Still falling after you let go. */ tail = 0; private flow = 0; private wait = 0; private rest = 0; /** Size of the last lump. */ lump = 0; marks: number[] = [];
  constructor(readonly lumpy: boolean, hand = 1, random: () => number = Math.random) { super(hand, random); this.line = this.level.map(() => 0.62 + random() * 0.24); this.slack = (lumpy ? 0.1 : 0.07) * (0.5 + hand / 2); }
  private pouring = 0; static readonly FASTEST = 0.07;
  protected tap(down: boolean) { if (down) { this.rest = 0; this.wait = 0; this.pouring = 0; } else if (!this.lumpy) this.tail = this.flow * 0.1; }
  protected run(dt: number) {
    const i = this.at; let add = 0;
    if (this.held && this.lumpy) { // The longer the hand stays on the scoop the faster they come, so the last ones need watching.
      this.pouring += dt;
      if ((this.wait -= dt) <= 0) { this.wait = Math.max(Fill.FASTEST, 0.3 - this.pouring * 0.09); add = this.lump = 0.03 + this.random() * 0.09; this.sounds.push('tick'); } }
    else if (this.held) { this.flow = Math.min(0.62, this.flow + dt * 0.5); add = this.flow * dt; this.sounds.push('pour'); }
    else { add = Math.min(this.tail, dt * 0.25); this.tail -= add; this.flow = 0; }
    this.level[i] = Math.min(1, this.level[i] + add);
    // A short rest with something in it means this one is finished. Tapping again before that tops it up.
    if (this.held && this.level[i] < 1) return;
    if (this.level[i] < 0.3 || (this.rest += dt) < 0.55) return;
    this.held = false; this.rest = 0; this.tail = 0; this.flow = 0;
    this.marks.push(clamp(1.5 - Math.abs(this.level[i] - this.line[i]) / this.slack / 2)); this.sounds.push(this.marks[i] > 0.5 ? 'pin' : 'slip');
    if (++this.at >= this.level.length) { this.at = this.level.length - 1; this.finish(this.marks.reduce((a, c) => a + c, 0) / this.marks.length); }
  }
}

/** Folds clay in time: press as each ring closes on it. The beat speeds up. */
export class Knead extends Job {
  readonly beats: number[] = []; readonly marks: (number | null)[] = []; time = 0; stray = 0; readonly room: number; static readonly COUNT = 14;
  constructor(hand = 1, random: () => number = Math.random) {
    super(hand, random); this.room = 0.13 * (0.5 + hand / 2); let t = 1.6;
    // Now and then a beat is held back, so counting alone is not enough.
    for (let i = 0; i < Knead.COUNT; i++) { this.beats.push(t); this.marks.push(null); t += (1 - 0.028 * i) * (i > 2 && random() < 0.25 ? 1.5 : 1); }
  }
  get folds() { return this.marks.filter(m => m !== null && m > 0).length; }
  protected tap(down: boolean) {
    if (!down) return;
    const i = this.beats.findIndex((b, k) => this.marks[k] === null && Math.abs(b - this.time) <= this.room * 1.5);
    if (i < 0) { this.stray++; this.sounds.push('slip'); return; }
    this.marks[i] = clamp(1.5 - Math.abs(this.beats[i] - this.time) / this.room); this.sounds.push(this.marks[i]! > 0.5 ? 'hit' : 'drop');
  }
  protected run(dt: number) {
    this.time += dt; this.beats.forEach((b, i) => { if (this.marks[i] === null && this.time > b + this.room * 1.5) this.marks[i] = 0; });
    if (this.marks.every(m => m !== null)) this.finish(this.marks.reduce<number>((a, m) => a + m!, 0) / Knead.COUNT - this.stray * 0.06);
  }
}

/** Draws a blade down the scored lines of a Brick, one after another. The scores wander, so the hand has to follow them. */
export class Cut extends Job {
  static readonly CUTS = 4; static readonly TOP = 0.15; static readonly BOTTOM = 0.85; static readonly LIMIT = 28;
  /** How straight each finished cut came out. */ readonly marks: number[] = []; time = 0; /** How far down the line in hand the blade has got, 0 to 1. */ deep = 0; readonly room: number;
  private good = 0; private readonly bends: number[];
  constructor(hand = 1, random: () => number = Math.random) {
    super(hand, random); this.room = 0.022 * (0.5 + hand / 2); this.x = 0.2; this.y = Cut.TOP;
    this.bends = Array.from({ length: Cut.CUTS }, () => random() * 6.28);
  }
  get at() { return Math.min(this.marks.length, Cut.CUTS - 1); }
  /** Where a scored line runs, across the board, at a share of the way down it. */
  line(cut: number, down: number) { return (cut + 1) / (Cut.CUTS + 1) + 0.035 * Math.sin(this.bends[cut] + down * 5); }
  /** How far down the Brick the blade is held. */
  get reach() { return (this.y - Cut.TOP) / (Cut.BOTTOM - Cut.TOP); }
  get inside() { return Math.abs(this.x - this.line(this.at, this.deep)) <= this.room; }
  private end() { this.finish(this.marks.reduce((a, m) => a + m, 0) / Cut.CUTS); }
  protected run(dt: number) {
    this.time += dt; if (this.time >= Cut.LIMIT) { this.end(); return; }
    // The blade only bites where it already is: a hand that jumps ahead has to come back. Brick is stiff, so it goes at its own pace.
    const ahead = this.reach - this.deep;
    if (!this.held || ahead <= 0 || ahead > 0.25) return;
    const step = Math.min(ahead, dt * 0.55, 1 - this.deep); if (this.inside) this.good += step; this.deep += step;
    if (this.sounds.length === 0 && Math.floor(this.deep * 8) !== Math.floor((this.deep - step) * 8)) this.sounds.push(this.inside ? 'tick' : 'slip');
    if (this.deep < 1 - 1e-6) return;
    this.marks.push(clamp(this.good * 1.08)); this.sounds.push(this.marks[this.marks.length - 1] > 0.5 ? 'snap' : 'drop');
    this.deep = 0; this.good = 0; this.held = false; if (this.marks.length >= Cut.CUTS) this.end();
  }
}

type Cells = [number, number][];
/** Clay chunks to pack, each of four squares, as [across, up]. */
const CHUNKS: Cells[] = [[[0, 0], [1, 0], [2, 0], [3, 0]], [[0, 0], [1, 0], [0, 1], [1, 1]], [[0, 0], [1, 0], [2, 0], [1, 1]], [[0, 0], [1, 0], [2, 0], [0, 1]], [[0, 0], [1, 0], [2, 0], [2, 1]], [[0, 0], [1, 0], [1, 1], [2, 1]], [[1, 0], [2, 0], [0, 1], [1, 1]]];
const settle = (c: Cells): Cells => { const x = Math.min(...c.map(p => p[0])), y = Math.min(...c.map(p => p[1])); return c.map(([a, b]) => [a - x, b - y] as [number, number]).sort((p, q) => p[1] - q[1] || p[0] - q[0]); };
const turned = (c: Cells) => settle(c.map(([x, y]) => [y, -x]));
/** Packs chunks into a mould from above. The set always fits exactly, in the order it comes. */
export class Pack extends Job {
  static readonly W = 6; static readonly H = 4;
  /** Which chunk fills each square, from the bottom left, or -1. */ readonly mould: number[] = Array(Pack.W * Pack.H).fill(-1);
  /** Chunks still to come, the first one in hand, and where each would fit. */ readonly queue: { cells: Cells; home: { cells: Cells; x: number } }[] = []; time = 0; readonly limit: number; wasted = 0; private n = 0;
  constructor(hand = 1, random: () => number = Math.random) {
    super(hand, random); this.limit = 45 * (0.5 + hand / 2);
    for (let tries = 0; !this.queue.length && tries < 500; tries++) this.queue.push(...(this.cut() ?? []));
  }
  /** Cuts a full mould into chunks, in an order they can be dropped in. Null when a cut leaves gaps or chunks hook under each other. */
  private cut() {
    const { W, H } = Pack, grid = Array(W * H).fill(-1) as number[], parts: { cells: Cells; x: number; y: number }[] = [];
    for (let at = 0; at < W * H; at++) {
      if (grid[at] >= 0) continue; const x0 = at % W, y0 = Math.floor(at / W), fits: Cells[] = [];
      for (const c of CHUNKS) { let t = settle(c); for (let r = 0; r < 4; r++) { const o = t[0][0]; if (t.every(([x, y]) => { const a = x0 + x - o, b = y0 + y; return a >= 0 && a < W && b < H && grid[b * W + a] < 0; })) fits.push(t); t = turned(t); } }
      if (!fits.length) return null;
      const t = fits[Math.floor(this.random() * fits.length)], o = t[0][0]; for (const [x, y] of t) grid[(y0 + y) * W + x0 + x - o] = parts.length; parts.push({ cells: t, x: x0 - o, y: y0 });
    }
    const left = new Set(parts.keys()), order: number[] = [];
    while (left.size) {
      const free = [...left].filter(i => parts[i].cells.every(([x, y]) => { for (let b = parts[i].y + y - 1; b >= 0; b--) { const o = grid[b * W + parts[i].x + x]; if (o !== i && left.has(o)) return false; } return true; }));
      if (!free.length) return null; const i = free[Math.floor(this.random() * free.length)]; left.delete(i); order.push(i);
    }
    return order.map(i => { let cells = parts[i].cells; for (let r = Math.floor(this.random() * 4); r > 0; r--) cells = turned(cells); return { cells, home: { cells: parts[i].cells, x: parts[i].x } }; });
  }
  get wide() { return this.queue.length ? Math.max(...this.queue[0].cells.map(c => c[0])) + 1 : 1; }
  get col() { return Math.min(Pack.W - this.wide, Math.floor(this.x * (Pack.W - this.wide + 1))); }
  set col(c: number) { this.x = (clamp(c, 0, Pack.W - this.wide) + 0.5) / (Pack.W - this.wide + 1); }
  get filled() { return this.mould.filter(v => v >= 0).length / this.mould.length; }
  /** How high the chunk in hand would come to rest. */
  get rest() {
    let y = Pack.H; const free = (h: number) => this.queue[0].cells.every(([a, b]) => h + b >= Pack.H || this.mould[(h + b) * Pack.W + this.col + a] < 0);
    while (y > 0 && free(y - 1)) y--; return y;
  }
  hit(code: string) {
    if (this.done) return false;
    if (code === 'KeyA' || code === 'ArrowLeft') this.col--; else if (code === 'KeyD' || code === 'ArrowRight') this.col++;
    else if (code === 'KeyW' || code === 'KeyR' || code === 'ArrowUp') { const c = this.col; this.queue[0].cells = turned(this.queue[0].cells); this.col = c; this.sounds.push('tick'); } else return false;
    return true;
  }
  protected tap(down: boolean) {
    if (!down) return;
    const { cells } = this.queue[0], y = this.rest, c = this.col;
    // Whatever sticks out of the mould is sliced off and lost.
    for (const [a, b] of cells) if (y + b < Pack.H) this.mould[(y + b) * Pack.W + c + a] = this.n; else this.wasted++;
    this.n++; this.queue.shift(); this.sounds.push('drop'); this.x = 0.5; if (!this.queue.length) this.finish(this.filled);
  }
  protected run(dt: number) { this.time += dt; if (this.time >= this.limit) this.finish(this.filled); }
}

/** A crystal growing on one of the rods in the tank. `peak` is when it is at its best. */
export interface Crystal { born: number; peak: number; rod: number; mark: number | null }
/** Lifts each crystal out of the bath when it is full grown: early and it is small, late and it clouds over. */
export class Harvest extends Job {
  readonly crystals: Crystal[] = []; time = 0; readonly room: number; static readonly RODS = 5; static readonly COUNT = 10;
  constructor(hand = 1, random: () => number = Math.random) {
    super(hand, random); this.room = 0.2 * (0.5 + hand / 2); let peak = 2.4; const born = [0, 0, 0, 0, 0];
    // Peaks come one at a time, and never twice running on the same rod, so that every one can be reached.
    for (let i = 0, rod = 2; i < Harvest.COUNT; i++) {
      rod = (rod + 1 + Math.floor(random() * (Harvest.RODS - 1))) % Harvest.RODS; peak = Math.max(peak, born[rod] + 1.6);
      this.crystals.push({ born: born[rod], peak, rod, mark: null }); born[rod] = peak + 0.3; peak += 1.05 + random() * 0.45;
    }
  }
  get rod() { return Math.min(Harvest.RODS - 1, Math.floor(this.x * Harvest.RODS)); }
  set rod(n: number) { this.x = (clamp(n, 0, Harvest.RODS - 1) + 0.5) / Harvest.RODS; }
  /** The crystal hanging on a rod now, if it has started to grow. */
  on(rod: number) { const c = this.crystals.find(k => k.rod === rod && k.mark === null); return c && this.time >= c.born ? c : null; }
  /** How grown a crystal is: 1 is full size, and past that it is clouding. */
  size(c: Crystal) { return (this.time - c.born) / (c.peak - c.born); }
  ripe(c: Crystal) { return Math.abs(this.time - c.peak) <= this.room; }
  get got() { return this.crystals.filter(c => c.mark !== null && c.mark > 0).length; }
  get left() { return this.crystals.filter(c => c.mark === null).length; }
  hit(code: string) {
    if (code === 'KeyA' || code === 'ArrowLeft') this.rod--; else if (code === 'KeyD' || code === 'ArrowRight') this.rod++; else return false;
    return true;
  }
  protected tap(down: boolean) {
    if (!down) return;
    const c = this.on(this.rod); if (!c) return;
    c.mark = clamp(1.5 - Math.abs(this.time - c.peak) / this.room); this.sounds.push(c.mark > 0.5 ? 'pin' : 'slip');
  }
  protected run(dt: number) {
    this.time += dt;
    for (const c of this.crystals) if (c.mark === null && this.time > c.peak + this.room * 2) { c.mark = 0; this.sounds.push('slip'); }
    if (!this.left) this.finish(this.crystals.reduce((a, c) => a + c.mark!, 0) / Harvest.COUNT);
  }
}

/** Fills the chambers of inhaler cartridges: each turns past the chute, and a dose drops when you press. */
export class Load extends Job {
  static readonly CHAMBERS = 6; static readonly ROUNDS = 3; static readonly LIMIT = 24;
  /** How well each chamber of the cartridge in the press was filled, or null while empty. */ chambers: (number | null)[] = Array(Load.CHAMBERS).fill(null);
  /** How far the cartridge has turned, in chambers. */ turn = 0; time = 0; round = 0; spilt = 0; readonly marks: number[] = []; readonly room: number; private rest = 0;
  constructor(hand = 1, random: () => number = Math.random) { super(hand, random); this.room = 0.2 * (0.5 + hand / 2); this.turn = random(); }
  /** Chambers a second: each cartridge turns faster than the last. */
  get speed() { return 1.5 + this.round * 0.35; }
  /** The chamber nearest the chute, and how far off it is. */
  get under() { const n = Math.round(this.turn); return { at: ((n % Load.CHAMBERS) + Load.CHAMBERS) % Load.CHAMBERS, off: Math.abs(this.turn - n) }; }
  protected tap(down: boolean) {
    if (!down || this.rest > 0) return;
    const { at, off } = this.under;
    // Between two chambers it goes on the bench, and a full one overflows.
    if (off > this.room * 1.5 || this.chambers[at] !== null) { this.spilt++; this.sounds.push('slip'); return; }
    const mark = clamp(1.5 - off / this.room); this.chambers[at] = mark; this.marks.push(mark); this.sounds.push(mark > 0.5 ? 'pin' : 'drop');
    if (this.chambers.every(c => c !== null)) this.rest = 0.5;
  }
  private end() { this.finish(this.marks.reduce((a, m) => a + m, 0) / (Load.CHAMBERS * Load.ROUNDS) - this.spilt * 0.05); }
  protected run(dt: number) {
    this.time += dt;
    // A full cartridge is capped and swapped for an empty one.
    if (this.rest > 0) { if ((this.rest -= dt) > 0) return; this.rest = 0; this.sounds.push('snap'); if (this.round + 1 >= Load.ROUNDS) { this.end(); return; } this.round++; this.chambers = this.chambers.map(() => null); }
    this.turn += this.speed * dt; if (this.time >= Load.LIMIT) this.end();
  }
}

/** Paints a wall with a roller. It runs dry, and is filled again from the tray on the left. */
export class Roll extends Job {
  static readonly COLS = 14; static readonly ROWS = 7; static readonly LIMIT = 40;
  readonly coat: boolean[] = Array(Roll.COLS * Roll.ROWS).fill(false); load = 1; time = 0; covered = 0; private dry = 0;
  /** Where the wall starts, across. Left of it is the tray. */ static readonly WALL = 0.17;
  constructor(hand = 1, random: () => number = Math.random) { super(hand, random); this.x = 0.2; }
  get share() { return this.covered / this.coat.length; }
  protected run(dt: number) {
    this.time += dt; this.dry -= dt;
    if (this.held && this.x < Roll.WALL) { if (this.load < 1) this.sounds.push('pour'); this.load = Math.min(1, this.load + dt * 2.5); }
    else if (this.held) {
      const cx = ((this.x - Roll.WALL) / (1 - Roll.WALL)) * Roll.COLS, cy = this.y * Roll.ROWS, r = 0.75 * (0.7 + 0.3 * this.hand);
      for (let j = 0; j < Roll.ROWS; j++) for (let i = 0; i < Roll.COLS; i++) {
        const at = j * Roll.COLS + i; if (this.coat[at] || Math.abs(i + 0.5 - cx) > r || Math.abs(j + 0.5 - cy) > r * 1.5) continue;
        if (this.load <= 0) { if (this.dry <= 0) { this.dry = 0.6; this.sounds.push('slip'); } continue; }
        this.coat[at] = true; this.covered++; this.load = Math.max(0, this.load - 1 / 30); if (this.covered % 6 === 0) this.sounds.push('drip');
      }
    }
    // Slow work sets unevenly.
    if (this.share >= 0.97 || this.time >= Roll.LIMIT) this.finish(this.share * (1 - Math.max(0, this.time - 16) / 80));
  }
}
/** Lays planks, bricks or tiles: each one swings over its place, and goes down where it is when you press. */
export class Lay extends Job {
  static readonly PIECES = 10; static readonly LIMIT = 40;
  /** How far off each piece went down, -1 to 1. */ readonly off: number[] = []; time = 0; private phase: number; private rest = 0; private total = 0;
  constructor(hand = 1, random: () => number = Math.random) { super(hand, random); this.phase = random() * 6.28; this.room = 0.2 * (0.5 + hand / 2); }
  readonly room: number;
  /** Where the piece in hand is, -1 to 1, with its place at 0. */
  get swing() { return Math.sin(this.phase); }
  protected tap(down: boolean) {
    if (!down || this.rest > 0) return;
    const off = this.swing, good = Math.max(0, Math.min(1, 1.4 - Math.abs(off) / this.room / 1.6)); this.off.push(off); this.total += good; this.rest = 0.2; this.sounds.push(good > 0.6 ? 'pin' : good > 0.2 ? 'hit' : 'slip');
    if (this.off.length >= Lay.PIECES) this.finish(this.total / Lay.PIECES);
  }
  protected run(dt: number) { this.time += dt; this.rest -= dt; this.phase += dt * (2.4 + this.off.length * 0.22); if (this.time >= Lay.LIMIT) this.finish(this.total / Lay.PIECES); }
}

/** A patch of the canopy: where it is, and how much spray has landed on it. */
export interface Leaf { x: number; y: number; dose: number }
/** Pumps the bottle, then mists the leaves. An even pass over all of them is what counts; lingering burns them. */
export class Mist extends Job {
  static readonly PUMPS = 3; static readonly TANK = 6; static readonly LIMIT = 20;
  /** Enough on a patch to count, and so much that it burns. */ static readonly WET = 0.6; static readonly SOAKED = 3; static readonly BURN = 4;
  readonly leaves: Leaf[] = []; pumps = 0; tank = 1; time = 0; readonly reach: number;
  constructor(hand = 1, random: () => number = Math.random) {
    super(hand, random); this.x = 0.06; this.reach = 42 * (0.7 + 0.3 * hand);
    for (const p of PLANTS) for (let row = 0; row < 6; row++) for (let i = -2; i <= 2; i++) {
      const y = 0.2 + row * 0.125, x = p + i * 0.045;
      // Narrow at the top, wide in the middle, like the plant.
      if (Math.abs(i) <= (row === 0 ? 1 : 2)) this.leaves.push({ x: x + (random() - 0.5) * 0.008, y: y + (random() - 0.5) * 0.02, dose: 0 });
    }
  }
  get cover() { return this.leaves.filter(l => l.dose >= Mist.WET).length / this.leaves.length; }
  get soaked() { return this.leaves.filter(l => l.dose >= Mist.SOAKED).length; }
  get scorched() { return this.soaked >= Mist.BURN; }
  /** Whether any spray has left the bottle. */
  get used() { return this.tank < 1; }
  protected tap(down: boolean) {
    if (!down || this.pumps >= Mist.PUMPS) return;
    this.pumps++; this.sounds.push('latch');
    // The stroke that fills it does not also spray: that takes a fresh press.
    if (this.pumps >= Mist.PUMPS) { this.held = false; this.sounds.push('pin'); }
  }
  protected run(dt: number) {
    if (this.pumps < Mist.PUMPS) return;
    this.time += dt;
    if (this.held && this.tank > 0) {
      this.tank = Math.max(0, this.tank - dt / Mist.TANK); this.sounds.push('pour');
      for (const l of this.leaves) { const d = Math.hypot((l.x - this.x) * 520, (l.y - this.y) * 230) / this.reach; if (d < 1.6) l.dose += dt * 4 * Math.exp(-d * d * 1.6); }
    }
    if (this.tank <= 0 || this.cover >= 0.97 || (this.used && this.time >= Mist.LIMIT)) this.end();
  }
  private end() { this.finish(Math.min(1, this.cover / GROW.spray.full) * (this.scorched ? 0.35 : 1)); if (this.scorched) this.sounds.push('slip'); }
}

const JOBS: Record<Task, (hand: number) => Job> = {
  mist: h => new Mist(h),
  sow: h => new Pour('soil', h), water: h => new Pour('water', h), trim: h => new Trim(h), heat: h => new Heat(h), jar: h => new FirstJar(h), fill: h => new Fill(false, h), weigh: h => new Fill(true, h),
  knead: h => new Knead(h), cut: h => new Cut(h), pack: h => new Pack(h), harvest: h => new Harvest(h), load: h => new Load(h),
  roll: h => new Roll(h), lay: h => new Lay(h),
};
export const newJob = (task: Task, hand: number): Job => JOBS[task](hand);
const TITLE: Record<Task, string> = { sow: 'Planting', water: 'Watering', trim: 'Trimming', heat: 'Heat', jar: 'The first jar', fill: 'Filling', weigh: 'Jarring', knead: 'Folding', cut: 'Cutting', pack: 'Packing the mould', harvest: 'Harvesting crystals', load: 'Loading inhalers', mist: 'Spraying fertilizer', roll: 'Painting', lay: 'Laying' };
/** What the player is asked to do, by machine. */
export const VERB: Partial<Record<FurnKind, string>> = { planter: 'Plant by hand', still: 'Pour off the first jar', oven: 'Bake it yourself', vaper: 'Fill them by hand', bottler: 'Bottle by hand', bagger: 'Bag it by hand', dryer: 'Jar it by hand', kneader: 'Fold it by hand', cutting: 'Cut it yourself', kiln: 'Pack the mould yourself', trap: 'Harvest the crystals yourself', dome: 'Load the inhalers yourself' };
export const titleOf = (task: Task, kind: FurnKind) => (kind === 'planter' ? TITLE[task] : `${FURN[kind].name}: ${(kind === 'bagger' ? 'Bagging' : TITLE[task]).toLowerCase()}`);
