import type { Sfx } from '../audio';
import { FURN, type FurnKind } from '../sim/data';
import type { Task } from '../sim/craft';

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

export interface Mote { x: number; y: number; speed: number; sway: number; phase: number; /** Soot, which spoils the jar. */ soot: boolean; gone: 'caught' | 'missed' | null; /** When it lets go of the tube. */ from: number }
/** Catches light as it falls off dying neon, and keeps out of the soot. */
export class Catch extends Job {
  readonly motes: Mote[] = []; time = 0; caught = 0; soiled = 0; readonly half: number; static readonly LIGHTS = 16; static readonly FLOOR = 0.86;
  constructor(hand = 1, random: () => number = Math.random) {
    super(hand, random); this.half = 0.065 * (0.5 + hand / 2); let x = 0.5;
    // Lights follow on from one another, so that every one of them can be reached.
    for (let i = 0; i < Catch.LIGHTS; i++) { x = clamp(x + (random() - 0.5) * 0.7, 0.1, 0.9); this.motes.push({ x, y: 0, speed: 0.36 + random() * 0.08, sway: random() * 0.05, phase: random() * 6.28, soot: false, gone: null, from: 0.4 + i * 0.72 }); if (i % 3 === 2) this.motes.push({ x: clamp(x + (random() < 0.5 ? -1 : 1) * (0.2 + random() * 0.2)), y: 0, speed: 0.4, sway: 0.02, phase: random() * 6.28, soot: true, gone: null, from: 0.4 + i * 0.72 }); }
  }
  at(m: Mote) { return m.x + Math.sin(m.phase + m.y * 7) * m.sway; }
  protected run(dt: number) {
    this.time += dt;
    for (const m of this.motes) {
      if (m.gone || this.time < m.from) continue; m.y += m.speed * dt; if (m.y < Catch.FLOOR) continue;
      const hit = Math.abs(this.at(m) - this.x) <= this.half; m.gone = hit ? 'caught' : 'missed'; if (hit && m.soot) { this.soiled++; this.sounds.push('slip'); } else if (hit) { this.caught++; this.sounds.push('pin'); }
    }
    if (this.motes.every(m => m.gone)) this.finish(this.caught / Catch.LIGHTS - this.soiled * 0.1);
  }
}

const NOTES: Sfx[] = ['note1', 'note2', 'note3', 'note4'];
/** The dome sings a short tune on four bells, and has to hear it back. Three rounds, each longer. */
export class Tune extends Job {
  readonly tune: number[]; round = 0; /** Notes given back so far this round. */ given = 0; singing = true; /** The bell sounding now, or -1. */ lit = -1; wrong = 0; private clock = -0.7; private step1 = 0; readonly pace: number; static readonly LONG = [3, 4, 5];
  constructor(hand = 1, random: () => number = Math.random) {
    super(hand, random); this.pace = 0.36 + 0.18 * hand; this.tune = []; while (this.tune.length < 5) { const n = Math.floor(random() * 4); if (this.tune.slice(-2).filter(v => v === n).length < 2) this.tune.push(n); }
  }
  get bell() { return Math.min(3, Math.floor(this.x * 4)); }
  set bell(n: number) { this.x = (clamp(n, 0, 3) + 0.5) / 4; }
  hit(code: string) {
    if (code === 'KeyA' || code === 'ArrowLeft') this.bell--; else if (code === 'KeyD' || code === 'ArrowRight') this.bell++;
    else if (/^Digit[1-4]$/.test(code)) { this.bell = Number(code[5]) - 1; this.press(true); this.press(false); } else return false;
    return true;
  }
  protected run(dt: number) {
    this.clock += dt;
    if (!this.singing) { if (this.clock > 0.3) this.lit = -1; return; }
    if (this.clock < 0) return;
    const i = Math.floor(this.clock / this.pace); if (i >= Tune.LONG[this.round]) { this.singing = false; this.lit = -1; this.given = 0; return; }
    if (i >= this.step1) { this.step1 = i + 1; this.sounds.push(NOTES[this.tune[i]]); } this.lit = this.clock % this.pace < this.pace * 0.75 ? this.tune[i] : -1;
  }
  protected tap(down: boolean) {
    if (!down || this.singing) return;
    this.lit = this.bell; this.clock = 0; this.sounds.push(NOTES[this.bell]);
    // A wrong note counts against you, and the dome sings the round again.
    if (this.bell !== this.tune[this.given]) { this.wrong++; this.sounds.push('slip'); if (this.wrong >= 4) { this.finish(this.round / 3 - 0.1); return; } this.again(); return; }
    if (++this.given < Tune.LONG[this.round]) return;
    if (++this.round >= Tune.LONG.length) { this.finish(1 - this.wrong * 0.2); return; } this.again();
  }
  private again() { this.singing = true; this.clock = -0.7; this.step1 = 0; }
}

const JOBS: Record<Task, (hand: number) => Job> = {
  sow: h => new Pour('soil', h), water: h => new Pour('water', h), trim: h => new Trim(h), heat: h => new Heat(h), fill: h => new Fill(false, h), weigh: h => new Fill(true, h),
  knead: h => new Knead(h), pack: h => new Pack(h), catch: h => new Catch(h), tune: h => new Tune(h),
};
export const newJob = (task: Task, hand: number): Job => JOBS[task](hand);
const TITLE: Record<Task, string> = { sow: 'Planting', water: 'Watering', trim: 'Trimming', heat: 'Heat', fill: 'Filling', weigh: 'Jarring', knead: 'Folding', pack: 'Packing the mould', catch: 'Catching light', tune: 'Tuning' };
/** What the player is asked to do, by machine. */
export const VERB: Partial<Record<FurnKind, string>> = { planter: 'Plant by hand', still: 'Watch the heat yourself', oven: 'Bake it yourself', vaper: 'Fill them by hand', bottler: 'Bottle by hand', dryer: 'Jar it by hand', kneader: 'Fold it by hand', kiln: 'Pack the mould yourself', trap: 'Catch the light yourself', dome: 'Tune it by ear' };
export const titleOf = (task: Task, kind: FurnKind) => (kind === 'planter' ? TITLE[task] : `${FURN[kind].name}: ${TITLE[task].toLowerCase()}`);
