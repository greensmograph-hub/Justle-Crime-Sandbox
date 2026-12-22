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

export const newJob = (task: Task, hand: number): Job => (task === 'sow' ? new Pour('soil', hand) : task === 'water' ? new Pour('water', hand) : task === 'trim' ? new Trim(hand) : task === 'heat' ? new Heat(hand) : new Fill(task === 'weigh', hand));
const TITLE: Record<Task, string> = { sow: 'Planting', water: 'Watering', trim: 'Trimming', heat: 'Heat', fill: 'Filling', weigh: 'Jarring' };
/** What the player is asked to do, by machine. */
export const VERB: Partial<Record<FurnKind, string>> = { planter: 'Plant by hand', still: 'Watch the heat yourself', oven: 'Bake it yourself', vaper: 'Fill them by hand', bottler: 'Bottle by hand', dryer: 'Jar it by hand' };
export const titleOf = (task: Task, kind: FurnKind) => (kind === 'planter' ? TITLE[task] : `${FURN[kind].name}: ${TITLE[task].toLowerCase()}`);
