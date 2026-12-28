import { Rng, clamp } from '../core/rng';

/**
 * What a crash does to a car. `damage` is still the one number everything else goes by: cargo, engine power, style, prices.
 * This says where that damage is. Every part has a share of the number, a part only breaks when the damage so far covers it,
 * and whatever is left over is bodywork. So a garage's list of faults always adds up to exactly what it takes off the price.
 */
export interface Dent { /** Where on the car, -1 to 1: left to right and nose to tail. */ x: number; z: number; /** Metres pushed in. */ deep: number }
export interface Harm {
  dents: Dent[]; /** Windscreen, back window, left and right side: 0 whole, 1 cracked, 2 smashed. */ glass: number[];
  /** Front left, front right, back left, back right: 0 firm, 1 gone. In between it wobbles. */ tires: number[];
  /** Seconds the engine has been burning, 0 when it is not. */ fire: number; /** Burned out: a shell that never drives again without a repair. */ burnt: boolean; /** The spare wheel has been used. */ spent?: boolean;
}
export const fresh = (): Harm => ({ dents: [], glass: [0, 0, 0, 0], tires: [0, 0, 0, 0], fire: 0, burnt: false });

/** Shares of a car's worth: a cracked and a smashed window, a lost tire, and a fire. */
export const SHARE = { crack: 0.015, smash: 0.04, tire: 0.06, burnt: 0.3 };
export const FIRE = {
  /** Damage from which the engine can catch fire. */ from: 0.7, /** Odds at a hard knock, and each second of driving, once the car is done for. Less before that. */ knock: 0.3, second: 0.02,
  /** Seconds until it has burned out, and until the driver starts to get burned. */ length: 20, safe: 4, /** Health a second for whoever stays in. */ hurt: 5,
};
export const fireOdds = (damage: number, odds: number) => odds * clamp((damage - FIRE.from) / (1 - FIRE.from), 0, 1);
const DENTS = 8, DEEP = 0.34;

const count = (a: number[], of: number) => a.filter(v => v === of).length;
export const lostTires = (h: Harm) => h.tires.filter(t => t >= 1).length;
const parts = (h: Harm) => count(h.glass, 1) * SHARE.crack + count(h.glass, 2) * SHARE.smash + lostTires(h) * SHARE.tire + (h.burnt ? SHARE.burnt : 0);

function dent(h: Harm, x: number, z: number, deep: number, wide: number, long: number) {
  if (deep < 0.01) return;
  const near = h.dents.find(d => Math.hypot(((d.x - x) * wide) / 2, ((d.z - z) * long) / 2) < 0.5);
  if (near) { near.deep = Math.min(DEEP, near.deep + deep); return; }
  if (h.dents.length >= DENTS) h.dents.splice(h.dents.reduce((m, d, i, a) => (d.deep < a[m].deep ? i : m), 0), 1);
  h.dents.push({ x, z, deep: Math.min(DEEP, deep) });
}

export interface Size { len: number; wide: number; /** Wheel centres from the middle. */ front: number; back: number }
/** One knock at (x, z) on a car. `damage` already counts it. Says which windows broke, and which tires came off. */
export function batter(h: Harm, s: Size, damage: number, hit: number, x: number, z: number, canLose = true): { glass: number[]; tires: number[] } {
  const broke = { glass: [] as number[], tires: [] as number[] };
  dent(h, x, z, (hit - 3) * 0.017, s.wide, s.len);
  const spare = (n: number) => damage - parts(h) >= n - 1e-9;
  // The glass on the side that was hit cracks, and goes at the next hard one. A very hard one reaches the windscreen from anywhere.
  const end = Math.abs(z) > 0.8 ? (z < 0 ? 0 : 1) : x < 0 ? 2 : 3;
  for (const p of hit > 15 && end ? [end, 0] : [end]) {
    const next = h.glass[p] + 1; if (next > 2 || hit < (next === 1 ? 6.5 : 9) || !spare(next === 1 ? SHARE.crack : SHARE.smash - SHARE.crack)) continue;
    h.glass[p] = next; broke.glass.push(p);
  }
  // Each knock near a wheel works its tire looser.
  if (canLose && hit > 6) for (let i = 0; i < 4; i++) {
    if (h.tires[i] >= 1) continue;
    const away = Math.hypot(((x - (i % 2 ? 0.85 : -0.85)) * s.wide) / 2, (z * s.len) / 2 - (i < 2 ? -s.front : s.back)), loose = h.tires[i] + (hit - 6) * 0.1 * Math.max(0, 1 - away / 1.6);
    if (loose >= 1 && spare(SHARE.tire)) { h.tires[i] = 1; broke.tires.push(i); } else h.tires[i] = Math.min(0.95, loose);
  }
  return broke;
}
/** What a bullet does for each point of the gun's damage, how deep it dents, and how far it works a tire loose. */
export const BULLET = { damage: 0.0003, dent: 0.02, tire: 0.4 };
/** A bullet into a car at (x, z), through a window or low down by a wheel. Returns the damage now, and what it broke. */
export function shot(h: Harm, s: Size, damage: number, bite: number, x: number, z: number, at: { pane?: number; low?: boolean }, canLose: boolean) {
  const broke = { glass: -1, tire: -1 }; let more = bite * BULLET.damage;
  dent(h, x, z, BULLET.dent, s.wide, s.len);
  // Whatever breaks has to be covered by the damage, so a window or a tire brings its own share with it.
  const cover = (share: number) => { more = Math.max(more, parts(h) + share - damage); };
  const p = at.pane;
  if (p !== undefined && h.glass[p] < 2) { cover(h.glass[p] ? SHARE.smash - SHARE.crack : SHARE.crack); h.glass[p]++; broke.glass = p; }
  if (at.low && canLose) for (let i = 0; i < 4; i++) {
    if (h.tires[i] >= 1 || Math.hypot(((x - (i % 2 ? 0.85 : -0.85)) * s.wide) / 2, (z * s.len) / 2 - (i < 2 ? -s.front : s.back)) > 0.6) continue;
    h.tires[i] = Math.min(1, h.tires[i] + BULLET.tire); if (h.tires[i] >= 1) { cover(SHARE.tire); broke.tire = i; } break;
  }
  return { damage: Math.min(1, damage + more), ...broke };
}
/** The fire has taken everything that could burn. */
export function burnOut(h: Harm) { h.fire = 0; h.burnt = true; h.glass = [2, 2, 2, 2]; h.tires = [1, 1, 1, 1]; }

/** A likely look for a car that only has the number: one from an older save, or a worn one off a forecourt. It keeps its tires. */
export function harmFor(damage: number, seed: number): Harm {
  const h = fresh(), r = new Rng(seed * 7919 + 13); if (damage < 0.05) return h;
  for (let i = 0, n = Math.min(7, Math.ceil(damage * 8)); i < n; i++) { const end = r.chance(0.65); dent(h, end ? r.range(-0.9, 0.9) : r.chance(0.5) ? 1 : -1, end ? (i % 3 === 2 ? 1 : -1) : r.range(-0.8, 0.8), damage * r.range(0.12, 0.34), 1.8, 4.6); }
  if (damage > 0.3) h.glass[r.int(0, 3)] = 1; if (damage > 0.6) h.glass[r.int(0, 3)] = 2;
  return h;
}

// ---------- put right by hand ----------
/** Damage that is dents and scrapes, not something broken or missing. */
export const bodywork = (damage: number, h: Harm) => Math.max(0, damage - parts(h));
/** Hammers the dents out. A perfect job leaves only scrapes. Returns the damage now. */
export function beatOut(damage: number, h: Harm, score: number, keep = 0): number {
  const left = 1 - 0.95 * clamp(score, 0, 1); for (const d of h.dents) d.deep *= left; h.dents = h.dents.filter(d => d.deep > 0.02);
  // `keep` is damage that is paint or engine wear and the like, which a hammer does nothing for.
  const rest = Math.max(parts(h), keep); return Math.min(damage, rest + Math.max(0, damage - rest) * left);
}
/** Puts a wheel back on. One with badly set nuts is loose from the start. Returns the damage now. */
export function newWheel(damage: number, h: Harm, i: number, score: number): number { h.tires[i] = score > 0.6 ? 0 : 0.75 - score * 0.4; return Math.max(parts(h), damage - SHARE.tire); }

export interface Fault { what: string; /** Out of 1, like the damage. */ share: number }
const TIMES = ['', 'One', 'Two', 'Three', 'Four'];
/** What is wrong with a car, worst first, as a garage would list it. The shares add up to the damage. */
export function faults(damage: number, h?: Harm): Fault[] {
  const out: Fault[] = [], add = (what: string, share: number) => { if (share > 0.004) out.push({ what, share }); }; damage = clamp(damage, 0, 1);
  if (h) {
    const tires = lostTires(h), gone = count(h.glass, 2), cracked = count(h.glass, 1);
    if (h.burnt) add('Burned out', SHARE.burnt);
    if (tires) add(`${TIMES[tires]} ${tires > 1 ? 'tires' : 'tire'} missing`, tires * SHARE.tire);
    if (gone) add(gone === 4 ? 'All the glass smashed' : `${gone > 1 ? `${TIMES[gone]} sides of glass` : ['Windscreen', 'Back window', 'Left windows', 'Right windows'][h.glass.indexOf(2)]} smashed`, gone * SHARE.smash);
    if (cracked) add(cracked > 1 ? `Glass cracked on ${TIMES[cracked].toLowerCase()} sides` : `${['Windscreen', 'Back window', 'Left windows', 'Right windows'][h.glass.indexOf(1)]} cracked`, cracked * SHARE.crack);
  }
  const rest = damage - out.reduce((n, f) => n + f.share, 0);
  add(rest > 0.45 ? 'Bodywork and engine wrecked' : rest > 0.2 ? 'Bodywork caved in' : rest > 0.07 ? 'Dents' : 'Scrapes', rest);
  return out.sort((a, b) => b.share - a.share);
}
/** The faults in one line, for a note under a button. */
export const faultLine = (damage: number, h?: Harm) => faults(damage, h).map((f, i) => (i ? f.what.toLowerCase() : f.what)).join(', ');
