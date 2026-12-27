import { clamp } from '../core/rng';
import { Job } from './craftRules';

/** The size of the picture the hands work on, in its own pixels. Places below are 0 to 1 of it. */
export const PW = 700, PH = 500;
export type Spot = [number, number];
/**
 * One thing done with the hands. `bolts`: hold each and let go in the green. `terminals`: the same, black lead first.
 * `star`: five wheel nuts, crossing over each time. `drag`: take hold and pull the way it goes. `snip`: cut each wire.
 * `hoist`: pull the chain, and let it settle between pulls. `saw`: run the blade to and fro along the pipe.
 */
export interface Step { kind: 'bolts' | 'terminals' | 'star' | 'drag' | 'snip' | 'hoist' | 'saw'; say: string; at: Spot[]; dir?: Spot; /** What comes off when it is done. */ frees?: string }
/** One section of the car: where it is on the picture, what has to be off first, what it says when it isn't, its share of the pay, and the work. */
export interface Piece { name: string; x: number; y: number; after: string[]; why: string; share: number; steps: Step[] }

const bolts = (say: string, ...at: Spot[]): Step => ({ kind: 'bolts', say, at });
const drag = (say: string, at: Spot, dir: Spot, frees?: string): Step => ({ kind: 'drag', say, at: [at], dir, frees });
/** Five nuts round the hub, the first at the top, going clockwise. */
export const NUTS: Spot[] = [0, 1, 2, 3, 4].map(i => [0.5 + (Math.sin(i * Math.PI * 0.4) * 84) / PW, 0.5 - (Math.cos(i * Math.PI * 0.4) * 84) / PH]);
const wheelSteps = (n: number): Step[] => Array.from({ length: n }, (_, i) => [
  { kind: 'star', say: 'Loosen the nuts in a star: cross over each time', at: NUTS } as Step, drag('Take hold of the tire and pull the wheel off', [0.5, 0.5], [0, 1], `wheel${i}`),
]).flat();

export interface Body { /** Doors on hinges or rails. */ doors: number; /** A trunk lid or tailgate. */ trunk: boolean }
function carPieces({ doors, trunk }: Body): Piece[] {
  const door = (i: number): Step[] => [bolts('Undo both hinge bolts', [0.34, 0.34], [0.34, 0.66]), drag('Lift the door up off its pins', [0.56, 0.5], [0, -1], `door${i}`)];
  const list: Piece[] = [
    { name: 'Hood', x: 0.25, y: 0.42, after: [], why: '', share: 1, steps: [bolts('Undo the hinge bolts at the back of the hood', [0.34, 0.36], [0.66, 0.36]), drag('Lift the hood away', [0.5, 0.58], [0, -1], 'hood')] },
    { name: 'Battery', x: 0.16, y: 0.55, after: ['Hood'], why: 'The hood is over it', share: 0.8, steps: [{ kind: 'terminals', say: 'Undo the clamps: black lead first', at: [[0.62, 0.42], [0.38, 0.42]] }, drag('Lift the battery out', [0.5, 0.6], [0, -1], 'battery')] },
    { name: 'Engine', x: 0.3, y: 0.62, after: ['Hood', 'Battery', 'Exhaust'], why: 'It is still wired and bolted to the rest', share: 3, steps: [bolts('Undo the four engine mounts', [0.3, 0.4], [0.7, 0.4], [0.3, 0.66], [0.7, 0.66]), { kind: 'hoist', say: 'Pull the chain. Let the engine stop swinging between pulls', at: [[0.82, 0.5]], frees: 'engine' }] },
    { name: 'Doors', x: 0.48, y: 0.55, after: [], why: '', share: 2, steps: Array.from({ length: doors }, (_, i) => door(i)).flat() },
    { name: 'Seats', x: 0.6, y: 0.42, after: ['Doors'], why: 'They only come out through the doors', share: 1, steps: [bolts('Undo the floor bolts', [0.3, 0.68], [0.45, 0.72], [0.6, 0.68], [0.75, 0.72]), drag('Drag the seats out', [0.5, 0.45], [-1, 0], 'seats')] },
    { name: 'Stereo', x: 0.4, y: 0.4, after: ['Battery'], why: 'The wires are still live', share: 0.8, steps: [{ kind: 'snip', say: 'Cut the three wires behind the stereo', at: [[0.35, 0.68], [0.5, 0.72], [0.65, 0.68]] }, drag('Pull the plug and slide it out of the dash', [0.5, 0.42], [0, 1], 'stereo')] },
    { name: 'Exhaust', x: 0.68, y: 0.78, after: [], why: '', share: 0.8, steps: [{ kind: 'saw', say: 'Hold, and saw to and fro across the pipe', at: [[0.5, 0.5]], frees: 'exhaust' }] },
  ];
  if (trunk) list.push({ name: 'Trunk', x: 0.85, y: 0.45, after: [], why: '', share: 0.6, steps: [bolts('Undo the trunk hinges', [0.34, 0.38], [0.66, 0.38]), drag('Lift the lid off', [0.5, 0.6], [0, -1], 'trunk')] });
  list.push({ name: 'Wheels', x: 0.8, y: 0.74, after: ['Exhaust', 'Engine'], why: 'It has to roll until the heavy parts are out', share: 2, steps: wheelSteps(4) });
  return list;
}
function bikePieces(): Piece[] {
  return [
    { name: 'Seat', x: 0.62, y: 0.4, after: [], why: '', share: 0.6, steps: [bolts('Undo the seat bolts', [0.36, 0.56], [0.64, 0.56]), drag('Lift the seat off', [0.5, 0.45], [0, -1], 'seat')] },
    { name: 'Battery', x: 0.6, y: 0.55, after: ['Seat'], why: 'It sits under the seat', share: 0.8, steps: [{ kind: 'terminals', say: 'Undo the clamps: black lead first', at: [[0.62, 0.42], [0.38, 0.42]] }, drag('Lift the battery out', [0.5, 0.6], [0, -1], 'battery')] },
    { name: 'Tank', x: 0.45, y: 0.4, after: ['Seat'], why: 'Its bolts are under the seat', share: 1, steps: [bolts('Undo the tank bolts', [0.34, 0.6], [0.66, 0.6]), drag('Lift the tank off', [0.5, 0.45], [0, -1], 'tank')] },
    { name: 'Exhaust', x: 0.68, y: 0.72, after: [], why: '', share: 1, steps: [{ kind: 'saw', say: 'Hold, and saw to and fro across the pipe', at: [[0.5, 0.5]], frees: 'exhaust' }] },
    { name: 'Engine', x: 0.46, y: 0.65, after: ['Battery', 'Tank', 'Exhaust'], why: 'Not with the tank, the battery and the exhaust on', share: 3, steps: [bolts('Undo the four engine mounts', [0.34, 0.4], [0.66, 0.4], [0.34, 0.64], [0.66, 0.64]), { kind: 'hoist', say: 'Pull the chain. Let the engine stop swinging between pulls', at: [[0.82, 0.5]], frees: 'engine' }] },
    { name: 'Wheels', x: 0.82, y: 0.72, after: ['Engine'], why: 'It falls over without them', share: 2, steps: [bolts('Undo the axle nut', [0.5, 0.5]), drag('Roll the front wheel out', [0.62, 0.5], [-1, 0], 'wheel0'), bolts('Undo the axle nut', [0.5, 0.5]), drag('Roll the back wheel out', [0.38, 0.5], [1, 0], 'wheel1')] },
  ];
}

/** How far a pull has to go, in pixels, and how fast is a yank. */
export const PULL = 140, YANK = 1500;
const PULLS = 6, SETTLE = 0.35, SAW = 1100, BIND = 2200, NEAR = 46;
interface State { step: number; /** Bolts, nuts or wires done in this step. */ done: Set<number> }
/** A bolt let go this far outside the green is damaged, and mashing the same mistake counts once in this long. */
const SPOIL = 0.25, AGAIN = 1.2;

/** Takes a car apart. Pick a section, then do the work on it by hand. What is still in the way of it has to come off first. */
export class Strip extends Job {
  readonly pieces: Piece[]; /** How well each section came off, 0 to 1. */ off = new Map<string, number>(); /** Single parts that have come away, in order. */ gone: string[] = [];
  /** The section being worked on. */ on: Piece | null = null; /** The bolt being turned, or the nut spinning off, and how far. */ bolt = -1; turn = 0; /** How far the pull, the hoist or the saw has got. */ progress = 0;
  /** Times a section was forced out of order. */ wrong = 0; /** Every mistake, in order, and the section it was made on. Each one costs a crate of parts. */ faults: { section: string; why: string }[] = []; says = ''; /** Since the last slip. */ since = 9; /** Since the last pull on the chain. */ swing = 9; readonly band: [number, number];
  private states = new Map<string, State>(); private forced = new Set<string>(); private click = 0; private grab: Spot | null = null; private last: Spot = [0, 0]; private yanked = false; private nut = -1;
  constructor(readonly bike: boolean, hand = 1, random: () => number = Math.random, body: Body = { doors: 2, trunk: false }) { super(hand, random); this.pieces = bike ? bikePieces() : carPieces(body); const half = 0.1 * (0.5 + hand / 2); this.band = [0.74 - half, 0.74 + half]; }
  state(p: Piece): State { let s = this.states.get(p.name); if (!s) this.states.set(p.name, s = { step: 0, done: new Set() }); return s; }
  get now(): Step | null { return this.on && this.on.steps[this.state(this.on).step] || null; }
  /** Which bolts, nuts or wires of the step in hand are done. */
  get did(): ReadonlySet<number> { return this.on ? this.state(this.on).done : new Set(); }
  private dist(p: Spot) { return Math.hypot((this.x - p[0]) * PW, (this.y - p[1]) * PH); }
  /** The section the hand is over, when none is in hand. */
  get under(): Piece | null { let best: Piece | null = null, near = NEAR; for (const p of this.pieces) { if (this.off.has(p.name)) continue; const d = this.dist([p.x, p.y]); if (d < near) { near = d; best = p; } } return best; }
  free(p: Piece) { return p.after.every(n => this.off.has(n)); }
  /** A number picks a section up. Q puts it down again. */
  hit(code: string) {
    if (this.done) return false; if (code === 'KeyQ') { if (!this.on) return false; this.drop(); return true; }
    const p = /^Digit[1-9]$/.test(code) ? this.pieces[+code.slice(5) - 1] : undefined; if (!p || this.held || this.off.has(p.name)) return false; this.take(p); return true;
  }
  private drop() { this.on = null; this.bolt = this.nut = -1; this.turn = this.progress = 0; this.grab = null; this.held = false; }
  private take(p: Piece) {
    if (this.on === p) return; if (!this.free(p)) { if (!this.forced.has(p.name)) { this.forced.add(p.name); this.wrong++; this.faults.push({ section: p.name, why: p.why }); } this.slip(p.why); return; } this.drop(); this.says = ''; this.on = p;
  }
  private slip(why: string) { this.since = 0; this.says = why; this.sounds.push('slip'); }
  private fine(why: string) { if (why !== this.says || this.since > AGAIN) this.faults.push({ section: this.on!.name, why }); this.slip(why); }
  protected tap(down: boolean) {
    if (!this.on) { if (down) { const p = this.under; if (p) this.take(p); } return; }
    const step = this.now!, did = this.state(this.on).done, at = step.at.findIndex((p, i) => !did.has(i) && this.dist(p) < NEAR);
    if (!down) { if (this.bolt >= 0 && step.kind !== 'star' && this.turn > 0.12) this.loosen(); if (step.kind !== 'star') { this.bolt = -1; this.turn = 0; } if (step.kind === 'drag') { this.grab = null; this.progress = 0; } return; }
    if (step.kind === 'bolts' || step.kind === 'terminals') { if (at < 0) return; if (step.kind === 'terminals' && at === 1 && !did.has(0)) { this.fine('Black lead first, or the spanner arcs to the body'); this.sounds.push('crackle'); return; } this.says = ''; this.bolt = at; this.turn = 0; }
    else if (step.kind === 'star') {
      if (at < 0 || this.bolt >= 0) return; const gap = (at - this.nut + 5) % 5; if (did.size && gap !== 2 && gap !== 3) { this.fine('Not the one beside it. Cross over, like a star'); return; }
      this.says = ''; this.bolt = this.nut = at; this.turn = 0; this.sounds.push('crank');
    } else if (step.kind === 'drag') { if (at < 0 && this.dist(step.at[0]) >= NEAR * 1.6) return; this.grab = [this.x, this.y]; this.last = [this.x, this.y]; this.progress = 0; this.yanked = false; }
    else if (step.kind === 'snip') { if (at < 0) return; did.add(at); this.sounds.push('snip'); if (did.size === step.at.length) this.next(); }
    else if (step.kind === 'hoist') {
      if (this.swing < SETTLE) { this.fine('It swings. Let it settle before the next pull'); this.swing = 0; return; }
      this.says = ''; this.swing = 0; this.progress = Math.min(1, this.progress + 1 / PULLS); this.sounds.push('crank'); if (this.progress > 0.99) this.next();
    } else { this.last = [this.x, this.y]; this.yanked = false; }
  }
  /** A bolt comes undone. Too early or too late and it is damaged. */
  private loosen() {
    const [a, b] = this.band, v = this.turn, miss = v < a ? (a - v) / 0.4 : v > b ? (v - b) / 0.14 : 0, s = this.state(this.on!); s.done.add(this.bolt);
    if (miss > SPOIL) { this.faults.push({ section: this.on!.name, why: v < a ? 'Let go too soon and the thread stripped' : 'Held too long and the head rounded off' }); this.slip(this.faults.at(-1)!.why); this.sounds.push('ram'); } else { this.says = ''; this.sounds.push('pin'); }
    this.bolt = -1; this.turn = 0; if (s.done.size === this.now!.at.length) { this.held = false; this.next(); }
  }
  private next() {
    const p = this.on!, s = this.state(p), step = this.now!; if (step.frees) { this.gone.push(step.frees); this.sounds.push('drop'); }
    s.step++; s.done.clear(); this.bolt = this.nut = -1; this.turn = this.progress = 0; this.grab = null; this.held = false;
    if (s.step < p.steps.length) return;
    this.off.set(p.name, clamp(1 - this.faults.filter(q => q.section === p.name).length * 0.35, 0, 1)); this.on = null; if (this.since > AGAIN) this.says = '';
    if (this.off.size === this.pieces.length) this.finish(clamp(1 - this.faults.length * 0.1, 0, 1));
  }
  protected run(dt: number) {
    this.since += dt; this.swing += dt; const step = this.now; if (!step) return;
    if (step.kind === 'star') {
      if (this.bolt < 0) return; this.turn += dt * 3.2; if (this.turn < 1) return; const did = this.state(this.on!).done; did.add(this.bolt); this.bolt = -1; this.turn = 0; this.sounds.push('pin'); if (did.size === 5) this.next(); return;
    }
    if (!this.held) return;
    if (step.kind === 'bolts' || step.kind === 'terminals') { if (this.bolt < 0) return; this.turn += dt * 0.95; if ((this.click -= dt) <= 0) { this.click = 0.12; this.sounds.push('tick'); } if (this.turn >= 1) { this.loosen(); this.held = false; } return; }
    const moved = Math.hypot((this.x - this.last[0]) * PW, (this.y - this.last[1]) * PH), was = this.last; this.last = [this.x, this.y];
    if (step.kind === 'drag' && this.grab) {
      if (moved > YANK * Math.max(dt, 1 / 30) && !this.yanked) { this.yanked = true; this.fine('Easy. Yank it like that and you bend it'); }
      this.progress = clamp(((this.x - this.grab[0]) * PW * step.dir![0] + (this.y - this.grab[1]) * PH * step.dir![1]) / PULL, 0, 1); if (this.progress >= 1) this.next();
    } else if (step.kind === 'saw') {
      if (Math.abs(this.y - step.at[0][1]) * PH > 60 || Math.abs(this.x - step.at[0][0]) * PW > 170) return; const across = Math.abs(this.x - was[0]) * PW;
      if (across > BIND * Math.max(dt, 1 / 30)) { if (!this.yanked) { this.yanked = true; this.fine('The blade binds. Ease off'); } return; }
      this.progress += across / SAW; if (across > 1 && (this.click -= dt) <= 0) { this.click = 0.09; this.sounds.push('tick'); } if (this.progress >= 1) this.next();
    }
  }
}
