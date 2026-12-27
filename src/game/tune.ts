import type { PerspectiveCamera } from 'three';
import { clamp } from '../core/rng';
import { dexterity, me, tire } from '../sim/needs';
import type { Biz } from '../sim/sim';
import { PAINTS, TUNE, newPaint, restyle, tuneUp, type Look } from '../sim/tune';
import { BenchView } from '../ui/tune';
import { lotOf, lotPoint } from '../world/city';
import { fitted } from '../sim/fixup';
import { keepRide } from './needs';
import { SPECS } from './carPhysics';
import { Job } from './craftRules';
import type { Game } from './game';
import type { Car } from './traffic';

/** A car being looked over or worked on: at a shop it is shown inside the garage, anywhere else where it stands. */
export interface Bay { car: Car; lot: number; /** Which way the open side is, for the view. */ out: number; t: number; /** Shown inside the garage set instead of where it stands. */ garage?: boolean }

/** The player's own car, if it is parked in front of this shop. */
export function carAt(g: Game, b: Biz): Car | null {
  const c = g.traffic.bought(), q = lotPoint(g.city.lots[lotOf(b.lot)], 0);
  return c && g.driving !== c && c.mode === 'parked' && Math.hypot(c.x - q.x, c.z - q.z) < TUNE.near ? c : null;
}
export function enterBay(g: Game, b: Biz, car: Car) {
  const l = g.city.lots[lotOf(b.lot)]; g.bay = { car, lot: b.lot, out: Math.atan2(car.x - (l.x0 + l.x1) / 2, car.z - (l.z0 + l.z1) / 2), t: g.bay?.t ?? 0, garage: true }; g.traffic.shown = car;
}
/** Tries a look on, without paying for it. */
export function tryOn(g: Game, look: Look) { const r = me(g.sim).ride; if (g.bay && r) g.bay.car.tune = { parts: r.tune?.parts, tuned: r.tune?.tuned, ...look, coat: newPaint(r.tune ?? {}, look) ? TUNE.hiredCoat : r.tune?.coat }; }
/** How near things are drawn on foot. */
const EYE = 0.06;
export function closeUp(camera: PerspectiveCamera) { if (camera.near !== EYE) { camera.near = EYE; camera.updateProjectionMatrix(); } }
/** The car goes back to wearing only what has been paid for. */
export function leaveBay(g: Game) { if (!g.bay) return; if (g.bay.car.bought) g.bay.car.tune = me(g.sim).ride?.tune; g.bay = null; g.traffic.shown = null; }

/** Swings slowly from one end of the car to the other, on the side away from the shop. The panel covers the left, so the car stands right of the middle. */
export function bayCamera(g: Game, camera: PerspectiveCamera, dt: number, panel: boolean) {
  const b = g.bay!, c = b.car, s = SPECS[c.kind]; b.t += dt;
  const a = b.out + Math.sin(b.t * 0.32) * 1.15, far = Math.max(3.8, s.len + 1.4), hy = 0.75, up = 0.24, cp = Math.cos(up), bx = Math.sin(a) * cp, by = Math.sin(up), bz = Math.cos(a) * cp;
  const room = Math.max(2.2, g.walls.ray(c.x, c.y + hy, c.z, bx, by, bz, far + 0.35) - 0.35);
  camera.position.set(c.x + bx * room, c.y + hy + by * room, c.z + bz * room); camera.rotation.set(panel ? -up : -up - 0.2, a + (panel ? 0.3 : 0), 0); camera.fov = 52;
  // Anything between the view and the car, such as a parasol or a passer-by, is cut out of the picture.
  camera.near = Math.max(EYE, room - s.len / 2 - 1.1); camera.updateProjectionMatrix();
}

// ---------- by hand ----------
/** Sprays one side of the car. It wants even sweeps: stay in one spot and the paint runs, hurry and it is thin. */
export class Spray extends Job {
  static readonly COLS = 36; static readonly ROWS = 12;
  /** How much paint each square has, where 1 is just right. */ readonly coat = new Float32Array(Spray.COLS * Spray.ROWS); /** Squares that want paint. */ readonly body: boolean[]; /** Where it ran: a column, a row, and how far it has crept down. */ runs: { i: number; j: number; down: number }[] = [];
  /** Paint left in the can, 0 to 1. */ can = 1; private hiss = 0;
  constructor(readonly bike: boolean, hand = 1, random: () => number = Math.random) {
    super(hand, random); this.x = 0.03; this.y = 0.6;
    this.body = Array.from({ length: this.coat.length }, (_, n) => Spray.wants(bike, ((n % Spray.COLS) + 0.5) / Spray.COLS, (Math.floor(n / Spray.COLS) + 0.5) / Spray.ROWS));
  }
  /** The shape being painted: a car from the side with its glass and wheels masked, or a motorcycle's tank and tail. */
  static wants(bike: boolean, x: number, y: number): boolean {
    if (bike) return ((x - 0.4) / 0.27) ** 2 + ((y - 0.5) / 0.32) ** 2 < 1 || (x > 0.6 && x < 0.93 && y > 0.4 - (x - 0.6) * 0.4 && y < 0.72 - (x - 0.6) * 0.7);
    for (const w of [0.2, 0.79]) if (((x - w) / 0.085) ** 2 + ((y - 0.92) / 0.26) ** 2 < 1) return false;
    if (y > 0.42) return x > 0.03 && x < 0.97 && y < 0.92;
    return y > 0.1 && x > 0.28 + (0.42 - y) * 0.3 && x < 0.8 - (0.42 - y) * 0.25 && (y < 0.19 || Math.abs(x - 0.54) < 0.016);
  }
  /** Share of the body with enough on it. */
  get covered() { let n = 0, all = 0; this.body.forEach((b, i) => { if (!b) return; all++; if (this.coat[i] >= 0.6) n++; }); return n / all; }
  protected run(dt: number) {
    for (const r of this.runs) r.down = Math.min(1, r.down + dt * 0.5);
    if (!this.held) { if (this.can < 0.98 && this.covered > 0.985) this.done1(); return; }
    this.can = Math.max(0, this.can - dt / 15); if ((this.hiss -= dt) <= 0) { this.hiss = 0.16; this.sounds.push('pour'); }
    const { COLS, ROWS } = Spray, shake = (1.1 - Math.min(1.1, this.hand)) * 0.03, px = this.x + (this.random() - 0.5) * shake, py = this.y + (this.random() - 0.5) * shake;
    for (let j = 0; j < ROWS; j++) for (let i = 0; i < COLS; i++) {
      const n = j * COLS + i; if (!this.body[n]) continue; const dx = (i + 0.5) / COLS - px, dy = ((j + 0.5) / ROWS - py) * 0.42, d = (dx * dx + dy * dy) / 0.0034; if (d > 5) continue;
      const was = this.coat[n]; this.coat[n] = was + dt * 3.4 * Math.exp(-d); if (was < 2.4 && this.coat[n] >= 2.4) { this.runs.push({ i, j, down: 0 }); if (this.runs.length % 4 === 1) this.sounds.push('drip'); }
    }
    if (this.can <= 0) this.done1();
  }
  private done1() { this.finish(clamp((this.covered - 0.25) / 0.72, 0, 1) - Math.min(0.6, this.runs.length * 0.02)); }
}
/** Sets the timing of four cylinders by ear: the needle swings over the gauge, and each is locked where it is stopped. */
export class Timing extends Job {
  static readonly CYLINDERS = 4;
  /** Where the needle is, and where it runs smoothly, 0 to 1. */ needle = 0; readonly spot: number[]; /** How well each was set, 0 to 1. */ set: number[] = []; time = 0; /** Since the last one was locked. */ since = 9; readonly half: number; private phase = 0;
  constructor(hand = 1, random: () => number = Math.random) { super(hand, random); this.half = 0.085 * (0.5 + hand / 2); this.spot = Array.from({ length: Timing.CYLINDERS }, () => 0.18 + random() * 0.64); this.phase = random() * 6; }
  /** How rough it sounds and shakes, 1 to 0. */
  get rough() { const n = this.set.reduce((a, b) => a + b, 0); return 1 - n / Timing.CYLINDERS; }
  protected tap(down: boolean) {
    if (!down || this.since < 0.35) return; const off = Math.abs(this.needle - this.spot[this.set.length]), good = clamp(1.25 - off / this.half / 1.6, 0, 1);
    this.set.push(good); this.since = 0; this.sounds.push(good > 0.4 ? 'pin' : 'slip'); if (this.set.length >= Timing.CYLINDERS) this.finish(1 - this.rough);
  }
  protected run(dt: number) { this.time += dt; this.since += dt; this.phase += dt * (1.7 + this.set.length * 0.42); this.needle = 0.5 + 0.5 * Math.sin(this.phase); if (this.time > 45) this.finish(1 - this.rough); }
}

/** Energy a job on the car takes. */
const EFFORT = 5;
/** Runs one of the jobs with the car in view, then opens the workshop again to show how it came out. */
function byHand(g: Game, b: Biz, car: Car, job: Spray | Timing, color: string, after: (score: number) => ReturnType<typeof restyle>) {
  enterBay(g, b, car);
  g.startMini(new BenchView(job, color, (n, v) => g.sfx(n, v)), o => {
    let says = ''; if (o === 'won') { tire(g.sim, EFFORT); const r = after(job.score); if (!g.say(r)) says = r.text; }
    leaveBay(g); if (o === 'won' || o === 'quit') { if (!g.fallen && !g.cuffing && carAt(g, b)) g.hooks.workshop(b.lot, says); }
  });
}
export function sprayIt(g: Game, b: Biz, car: Car, look: Look) {
  const bike = SPECS[car.kind].bike; byHand(g, b, car, new Spray(bike, dexterity(g.sim)), `#${PAINTS[look.paint!].hex.toString(16).padStart(6, '0')}`, score => { keepRide(g); const r = restyle(g.sim, b, bike, look, score); freshen(g); return r; });
}
/** The car in the street takes on what was paid for on the papers. */
export function freshen(g: Game) { const c = g.traffic.bought(), r = me(g.sim).ride; if (!c || !r) return; c.damage = r.damage; c.rough = r.rough; g.traffic.look(c, c.harm); }
/** An engine rebuild: the parts go in, and the player tunes it. */
export function rebuild(g: Game, b: Biz, car: Car) {
  byHand(g, b, car, new Timing(dexterity(g.sim)), '', score => { fitted(car, 'engine'); keepRide(g); return tuneUp(g.sim, b, SPECS[car.kind].bike, score); });
}
export function timeIt(g: Game, b: Biz, car: Car) { byHand(g, b, car, new Timing(dexterity(g.sim)), '', score => tuneUp(g.sim, b, SPECS[car.kind].bike, score)); }
