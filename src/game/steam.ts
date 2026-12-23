import { CURB, type City } from '../world/city';
import { litter } from '../world/litter';
import type { Point } from './acoustics';
import type { Emitter } from './hums';

/**
 * Steam from the pavement grates and some of the manholes. Each has its own rhythm: a burst of a few seconds, then a
 * long quiet spell of a different length every time. It is all worked out from the clock, so a quiet one costs nothing.
 */
export interface Vent extends Point { /** Half the opening's width. */ r: number; seed: number }
const SPELL = 34, known = new WeakMap<City, Vent[]>();
/** A number from 0 to 1 that always belongs to the same pair. */
const own = (a: number, b: number) => { const x = Math.sin(a * 127.1 + b * 311.7 + 17.3) * 43758.5453; return x - Math.floor(x); };

export function ventsOf(city: City): Vent[] {
  let v = known.get(city); if (v) return v;
  const grates = city.props.filter(p => p.kind === 'vent').map(p => ({ x: p.x, y: CURB, z: p.z, r: 0.4 }));
  // Two manholes in three stay cold.
  const covers = litter(city).marks.filter(m => m.kind === 'manhole').map(m => ({ x: m.x, y: m.y ?? 0, z: m.z, r: 0.3 })).filter(m => own(m.x, m.z) < 0.34);
  known.set(city, v = [...grates, ...covers].map(p => ({ ...p, seed: own(p.z, p.x) }))); return v;
}
/** When the burst that belongs to this moment starts and stops, in seconds. It may be over, or still to come. */
export function burst(v: Vent, now: number): { from: number; to: number } {
  const t = now / SPELL + v.seed * 7, n = Math.floor(t), from = (n - v.seed * 7 + 0.55 * own(v.seed, n)) * SPELL; return { from, to: from + 4 + 6 * own(n, v.seed) };
}
export const clock = () => performance.now() / 1000;

/** The hiss of the ones blowing near the player. */
export function steamSounds(city: City, ear: Point, into: Emitter[]) {
  const now = clock(); ventsOf(city).forEach((v, i) => {
    if (Math.abs(v.x - ear.x) > 18 || Math.abs(v.z - ear.z) > 18) return; const b = burst(v, now); if (now < b.from || now > b.to) return;
    into.push({ id: `sv${i}`, loop: 'hiss', x: v.x, y: v.y + 0.2, z: v.z, level: 0.05 * Math.min(1, (now - b.from) / 0.8, (b.to - now) / 1.2), ref: 1.6, reach: 18, rate: 0.9 + 0.3 * v.seed });
  });
}
