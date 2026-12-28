import { isWeed } from '../sim/packaging';
import { clamp } from '../core/rng';
import { beatOut, bodywork, newWheel } from '../sim/damage';
import { jobsLeft, locked } from '../sim/carworth';
import { offerFor } from '../sim/dealing';
import { fitted } from '../sim/fixup';
import { me } from '../sim/needs';
import { money } from '../core/money';
import { keepRide } from './needs';
import { isStraight } from '../sim/straight';
import { contraband } from '../sim/laws';
import { arrestTerms, dexterity, tire } from '../sim/needs';
import type { Biz } from '../sim/sim';
import { ITEMS } from '../sim/data';
import { TUNE, grade, works } from '../sim/tune';
import { MendView } from '../ui/mend';
import { lotOf, lotPoint } from '../world/city';
import { SPECS } from './carPhysics';
import { Job } from './craftRules';
import type { Play } from './features';
import type { Game } from './game';
import type { Car } from './traffic';
import { leaveBay } from './tune';

/** The working parts of the player's car out in the street, and the two repairs by hand. What they cost is in src/sim/tune.ts. */

/** Driving with the scanner on. */
export const listening = (g: Game) => grade(g.driving?.tune, 'scanner') > 0;

// ---------- an arrest by the car ----------
/** How near the car has to be to count as the player's when police go over it, in meters. */
const SEARCH = 25;
/** Police go over the car the player is in or beside. They take what they would off the player, less what is hidden. Says what happened, or nothing if there was nothing to find. */
export function searchCar(g: Game): string {
  const c = g.driving ?? g.lastCar, s = g.sim.state, terms = arrestTerms(g.sim); if (!c || c !== g.lastCar || Math.hypot(c.x - g.player.x, c.z - g.player.z) > SEARCH) return '';
  const wants = s.trunk.filter(q => (q.item ? terms.takes === 'all' || (terms.takes === 'illegal' && contraband(g.sim, q.item)) : terms.takes === 'all')); if (!wants.length) return '';
  // The hottest goods go into the hiding place first, and of those the biggest crates.
  const worth = (q: typeof wants[number]) => (q.item && contraband(g.sim, q.item) ? 1e6 : 0) + (q.item ? ITEMS[q.item].price * q.n : 0), hidden = [...wants].sort((a, b) => worth(b) - worth(a)).slice(0, TUNE.hidden[grade(c.tune, 'stash')]);
  const gone = wants.filter(q => !hidden.includes(q)); s.trunk = s.trunk.filter(q => !gone.includes(q));
  for (const q of gone) if (q.item && isWeed(q.item)) g.sim.bump('weedSeized', q.n);
  const n = (k: number) => `${k} crate${k > 1 ? 's' : ''}`;
  return gone.length ? `They searched your car and took ${n(gone.length)}${hidden.length ? `, but missed the ${n(hidden.length)} you had hidden` : ''}.` : `They searched your car and missed the ${n(hidden.length)} you had hidden.`;
}

// ---------- by hand ----------
/** Hammers dents out to a rhythm: a ring closes on the dent, and the hammer wants to land as it gets there. */
export class Dents extends Job {
  static readonly BLOWS = 12; static readonly EACH = 3;
  /** How well each blow landed, 0 to 1. */ blows: number[] = []; /** Until the next one is due, in seconds. */ due = 1.4; /** Since the last blow. */ since = 9; readonly spots: { x: number; y: number }[];
  constructor(hand = 1, random: () => number = Math.random) { super(hand, random); this.spots = Array.from({ length: Dents.BLOWS / Dents.EACH }, (_, i) => ({ x: 0.17 + i * 0.19 + (random() - 0.5) * 0.08, y: 0.4 + random() * 0.28 })); }
  /** Seconds between blows. It gets quicker. */
  get beat() { return 0.82 - 0.025 * this.blows.length; }
  get at() { return Math.min(this.spots.length - 1, Math.floor(this.blows.length / Dents.EACH)); }
  /** How far one dent has been beaten out, 0 to 1. */
  out(i: number) { return this.blows.slice(i * Dents.EACH, (i + 1) * Dents.EACH).reduce((a, b) => a + b, 0) / Dents.EACH; }
  private land(good: number) {
    this.blows.push(good); this.since = 0; this.due += this.beat; if (this.blows.length >= Dents.BLOWS) this.finish(this.blows.reduce((a, b) => a + b, 0) / Dents.BLOWS);
  }
  protected tap(down: boolean) {
    // Swinging in the first half of the wait does nothing, so one slip does not eat the next blow as well.
    if (!down || this.due > this.beat * 0.5) return; const good = clamp(1.3 - Math.abs(this.due) / (0.13 * (0.5 + this.hand / 2)), 0, 1); this.sounds.push(good > 0.4 ? 'ram' : 'slip'); this.land(good);
  }
  protected run(dt: number) { this.since += dt; this.due -= dt; if (this.due < -0.2) this.land(0); }
}
/** Bolts a wheel on. Nuts go on across from each other, never two side by side, and each wants to be tight without being forced. */
export class Wheel extends Job {
  static readonly NUTS = 5;
  /** How tight each nut is: undefined until it is done. */ set: (number | undefined)[] = Array(Wheel.NUTS).fill(undefined); /** The nut being turned, and how tight it is so far. */ on = -1; turn = 0; last = -1; /** Nuts done beside the last one, which sets the wheel crooked. */ crooked = 0; readonly band: [number, number];
  constructor(hand = 1, random: () => number = Math.random) { super(hand, random); const half = 0.085 * (0.5 + hand / 2); this.band = [0.76 - half, 0.76 + half]; }
  static place(i: number) { const a = -Math.PI / 2 + (i * Math.PI * 2) / Wheel.NUTS; return { x: Math.cos(a), y: Math.sin(a) }; }
  /** The nut nearest the wrench that still has to be done. */
  get under() { let best = -1, near = 9; for (let i = 0; i < Wheel.NUTS; i++) { if (this.set[i] !== undefined) continue; const p = Wheel.place(i), d = Math.hypot((this.x - 0.5) * 3 - p.x, (this.y - 0.5) * 2.6 - p.y); if (d < near) { near = d; best = i; } } return best; }
  /** Whether a nut may come next without pulling the wheel crooked. */
  fair(i: number) { const d = Math.abs(i - this.last); return this.last < 0 || (d !== 1 && d !== Wheel.NUTS - 1) || !this.set.some((v, j) => v === undefined && Math.abs(j - this.last) !== 1 && Math.abs(j - this.last) !== Wheel.NUTS - 1); }
  hit(code: string) { const i = +code.slice(5) - 1; if (!/^Digit[1-5]$/.test(code) || this.held || this.set[i] !== undefined) return false; const p = Wheel.place(i); this.x = 0.5 + p.x / 3; this.y = 0.5 + p.y / 2.6; return true; }
  protected tap(down: boolean) {
    if (down) { this.on = this.under; this.turn = 0; return; } if (this.on < 0) return;
    if (this.turn < 0.12) { this.on = -1; return; } // only touched
    this.tighten(this.turn);
  }
  private tighten(v: number) {
    const i = this.on, [a, b] = this.band, off = v < a ? (a - v) / 0.35 : v > b ? (v - b) / 0.12 : 0; if (!this.fair(i)) { this.crooked++; this.sounds.push('slip'); } else this.sounds.push(off < 0.5 ? 'pin' : 'slip');
    this.set[i] = clamp(1 - off, 0, 1); this.last = i; this.on = -1; if (this.set.every(q => q !== undefined)) this.finish(this.set.reduce<number>((n, q) => n + q!, 0) / Wheel.NUTS - this.crooked * 0.15);
  }
  private click = 0;
  protected run(dt: number) { if (!this.held || this.on < 0) return; this.turn += dt * 0.62; if ((this.click -= dt) <= 0) { this.click = 0.14; this.sounds.push('tick'); } if (this.turn >= 1) this.tighten(1); }
}

/** Energy a repair takes. */
const EFFORT = 5;
/** Runs a repair with the car in view: in the garage if a shop has lent its tools, and otherwise where the car stands. */
function mend(g: Game, c: Car, job: Dents | Wheel, after: (score: number) => string, back?: () => void, garage = false) {
  g.bay = { car: c, lot: -1, out: Math.atan2(g.player.x - c.x, g.player.z - c.z), t: 0, garage }; g.traffic.shown = c;
  g.startMini(new MendView(job, (n, v) => g.sfx(n, v)), o => {
    leaveBay(g); if (o !== 'won') { if (o === 'quit') back?.(); return; } tire(g.sim, EFFORT); g.hooks.toast(after(job.score), job.score > 0.5 ? 'good' : 'bad'); back?.();
  });
}
/** Whether a car's body can still be hammered straight. */
export const dented = (c: Car) => !c.harm.burnt && !c.harm.fire && Math.min(bodywork(c.damage, c.harm), c.damage - locked(c)) > 0.03;
export const bare = (c: Car) => (c.harm.burnt || SPECS[c.kind].bike ? -1 : c.harm.tires.findIndex(t => t >= 1));
export function beat(g: Game, c: Car, back?: () => void) { mend(g, c, new Dents(dexterity(g.sim)), n => { c.damage = beatOut(c.damage, c.harm, n, locked(c)); return n > 0.85 ? 'You can hardly tell it was hit' : n > 0.5 ? 'Straighter than it was' : 'You made as many dents as you took out'; }, back, true); }
export function boltOn(g: Game, c: Car, back?: () => void, garage = false) {
  const i = bare(c); if (i < 0) return;
  mend(g, c, new Wheel(dexterity(g.sim)), n => { c.damage = newWheel(c.damage, c.harm, i, n); g.traffic.look(c, c.harm); return n > 0.6 ? 'The wheel is on tight' : 'It is on, but it wobbles'; }, back, garage);
}
/** New glass and wheels, with the wheel nuts done up by hand. */
export function fitGlass(g: Game, c: Car, back?: () => void) {
  mend(g, c, new Wheel(dexterity(g.sim)), n => { fitted(c, 'glass', n); g.traffic.look(c, c.harm); keepRide(g); return n > 0.6 ? 'New glass in, and the wheels are on tight' : 'New glass in, but a wheel wobbles'; }, back, true);
}
/** The car a garage could look at: the one the player drives now or bought, parked in front. */
export function outside(g: Game, b: Biz): Car | null {
  const q = lotPoint(g.city.lots[lotOf(b.lot)], 0);
  return [g.lastCar, g.traffic.bought()].find(c => !!c && c !== g.driving && c.mode === 'parked' && Math.hypot(c.x - q.x, c.z - q.z) < TUNE.near) ?? null;
}
/** Whether they lend the player their tools for this car. A shop that keeps to the law wants to see papers. */
export const lends = (g: Game, b: Biz, c: Car) => works(g.sim, b) && (!!c.bought || !isStraight(g.sim, b));

// ---------- in the street ----------
let half = 0, scan = 0, told = -99;
/** Whether the player's own system is playing loud, and from which car. */
function blaring(g: Game): Car | null { const c = g.traffic.bought(); return c && grade(c.tune, 'sound') >= TUNE.loud && (g.driving === c ? g.radio : c.loud) ? c : null; }
export const gearPlay: Play = {
  step(g, dt) {
    if (listening(g) && (scan -= dt) <= 0) { scan = 0.5; const p = g.player; for (const a of g.crowd.list) if (a.kind === 'cop' && !a.tagged && Math.hypot(a.x - p.x, a.z - p.z) < TUNE.scan) a.tagged = true; }
    // Neighbors put up with a loud car by day. At night they call it in.
    const c = blaring(g), h = g.sim.state.hour; if (!c || !(h >= TUNE.quiet[0] || h < TUNE.quiet[1])) { half = 0; return; }
    const d = g.city.corners.reduce((a, b) => ((a.x - c.x) ** 2 + (a.z - c.z) ** 2 <= (b.x - c.x) ** 2 + (b.z - c.z) ** 2 ? a : b)).district; if (!['suburb', 'rowhouse'].includes(g.city.districts[d].kind)) { half = 0; return; }
    const now = g.sim.now(); if (!half || now < half - 0.5) { half = now + 0.5; return; } if (now < half) return;
    half = now + 0.5; g.sim.crime(d, TUNE.noise / 2); if (now - told > 12 || now < told) { told = now; g.hooks.toast('Neighbors are calling the police about your music. T turns it off', 'bad'); }
  },
  targets(g, near, out) {
    // What is left to do on a car bought used, read off its windscreen.
    const own = g.traffic.bought(), ride = me(g.sim).ride;
    if (own && ride && g.driving !== own && own.mode === 'parked' && own.rough?.todo && !g.sim.state.hand) {
      const d = SPECS[own.kind].len / 2 - 0.3, q = { x: own.x - Math.sin(own.yaw) * d, y: own.y + 1, z: own.z - Math.cos(own.yaw) * d };
      if (near(q.x, q.z, 2)) out.push({ ...q, reach: 2, label: 'See what it still needs', act: () => { keepRide(g); g.hooks.toast(`Sells for ${money(offerFor(ride, 'private'))} as it stands. To do: ${jobsLeft(ride).join(', ')}`); } });
    }
    const c = g.lastCar; if (!c || c.mode !== 'parked' || c.harm.spent || c.harm.fire || g.sim.state.hand) return; const i = bare(c); if (i < 0) return;
    const s = SPECS[c.kind], x = ((i % 2 ? 1 : -1) * s.wide) / 2, z = i < 2 ? -s.front : s.back, sn = Math.sin(c.yaw), cs = Math.cos(c.yaw), q = { x: c.x + x * cs + z * sn, y: c.y + 0.4, z: c.z - x * sn + z * cs };
    if (near(q.x, q.z, 2.6)) out.push({ ...q, reach: 2.6, label: 'Put the spare wheel on', act: () => boltOn(g, c, () => { if (c.harm.tires[i] < 1) c.harm.spent = true; }) });
  },
  key(g, code) {
    const c = g.traffic.bought(); if (code !== 'KeyT' || g.driving || !c || !grade(c.tune, 'sound') || c.harm.burnt || Math.hypot(c.x - g.player.x, c.z - g.player.z) > 8) return false;
    c.loud = c.loud ? undefined : g.radio || 1; g.sfx('tick'); g.hooks.toast(c.loud ? 'Your speakers are on' : 'Your speakers are off'); return true;
  },
};
