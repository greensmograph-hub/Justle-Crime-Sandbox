import { dripsOf, holesOf, stateOf, type State } from '../interiors/damage';
import { hurtIn } from '../sim/repairs';
import { lotFrame } from '../world/city';
import { spotOf, type Spot } from '../world/damage';
import { floorY, planOf } from '../world/interior';
import type { Play } from './features';
import type { Game } from './game';
import { puff, type PuffKind } from './juice';

/**
 * What broken things do while somebody is near: sparks, drips, crumbling plaster. Only the floors that are loaded and
 * close by do anything, a few bits at a time, out of the one pool in src/render/juice.ts. Looks only.
 */
const NEAR = 11;

/** A point by a spot: `a` along what it is against, `h` off the floor, `out` from it. */
export function bySpot(g: Game, lot: number, s: Spot, a: number, h: number, out: number) {
  const [x, z] = lotFrame(g.city.lots[lot]).at(s.u - s.dv * a + s.du * out, s.v + s.du * a + s.dv * out);
  return { x, y: floorY(g.city, lot, s.level) + h, z };
}
/** Everything broken or repaired on the loaded floors of the building the player is at, with its spot. */
export function hurtNear(g: Game): { lot: number; s: Spot; kind: string; state: State; key: string; done: number }[] {
  const lit = g.interiors.lit; if (!lit) return [];
  const lot = lit.lot.id, floors = g.interiors.active.get(lot)?.floors; if (!floors) return [];
  return (hurtIn(g.sim, lot) ?? []).flatMap(w => {
    const s = w.kind === 'windows' ? null : spotOf(g.city, lot, w.area, w.kind); if (!s || !floors.has(s.level)) return [];
    const p = bySpot(g, lot, s, 0, 1, 0);
    return Math.hypot(p.x - g.player.x, p.z - g.player.z) < NEAR && Math.abs(p.y - 1 - g.player.y) < 3.5 ? [{ lot, s, kind: w.kind, state: stateOf(w), key: `${lot}:${w.area}:${w.kind}`, done: w.done }] : [];
  });
}
/** Where water is falling near the player, from the ceiling under a leaking roof. */
export function leaksNear(g: Game) {
  const lit = g.interiors.lit; if (!lit) return [];
  const lot = lit.lot.id, floors = g.interiors.active.get(lot)?.floors, roof = hurtIn(g.sim, lot)?.find(w => w.kind === 'leak'), state = roof && stateOf(roof), top = g.city.lots[lot].floors - 1;
  if (!floors?.has(top) || !state || state === 'clean' || state === 'fair') return [];
  const level = planOf(g.city, lot).levels.find(v => v.n === top)!, f = lotFrame(g.city.lots[lot]);
  return dripsOf(g.city, lot, level).slice(0, state === 'bad' ? 1 : 99).flatMap((q, i) => {
    const [x, z] = f.at(q.u, q.v), y = floorY(g.city, lot, top);
    return Math.hypot(x - g.player.x, z - g.player.z) < NEAR && Math.abs(y - g.player.y) < 3.5 ? [{ x, z, y, ceil: y + level.ceil - (state === 'broken' ? 0.15 : 0.04), /** A bucket or the floor. */ floor: y + (state === 'bad' || i < 2 ? 0.2 : 0.035), key: `${lot}:drip:${i}` }] : [];
  });
}

/** The area back out of an effect's key. */
const areaOf = (key: string) => { const a = key.split(':')[1]; return a === 'common' || a === 'basement' || a === 'roof' ? a : Number(a); };
/** A number from 0 to 1 that always belongs to the same thing. */
const own = (n: number) => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
export const lampSeed = (q: { x: number; y: number; z: number }) => own(q.x * 3.1 + q.z * 7.7 + q.y * 1.3);
/**
 * How brightly a damaged lamp burns just now, 0 to 1. With the power gone most are dead and the rest catch for a moment at
 * a time. A botched fuse box leaves one that mostly burns and now and then stutters.
 */
export function flicker(seed: number, t: number, dead: boolean): number {
  if (dead && seed < 0.55) return 0;
  const beat = t * (0.7 + seed) + seed * 40, burst = own(Math.floor(beat / 1.6) + seed * 13), stutter = own(Math.floor(t * 17) + seed * 91) > 0.45 ? 1 : 0.1;
  if (dead) return burst > 0.62 ? stutter : 0;
  return burst > 0.72 ? stutter : 1;
}

const due = new WeakMap<Game, Map<string, number>>();
export const damageFxPlay: Play = {
  step(g) {
    let next = due.get(g); if (!next) due.set(g, (next = new Map()));
    const now = performance.now() / 1000;
    /** Runs `f` every so often, `from` to `to` seconds apart. The first time is a little after coming into reach. */
    const every = (key: string, from: number, to: number, f: () => void) => {
      const at = next!.get(key);
      if (at !== undefined && now < at) return;
      next!.set(key, now + (at === undefined ? Math.random() * from : from + Math.random() * (to - from)));
      if (at !== undefined) f();
    };
    for (const { lot, s, kind, state, key, done } of hurtNear(g)) {
      if (state === 'clean' || state === 'fair') continue;
      const broke = state === 'broken', floor = floorY(g.city, lot, s.level), throwAt = (a: number, h: number, out: number, what: PuffKind, ground = floor + 0.02) => puff(g, bySpot(g, lot, s, a, h, out), what, ground);
      if (kind === 'fuses') {
        // Sparks in fits: one spit, and sometimes a second right behind it. No sound, the box is dead to the ear until it is fixed.
        if (broke) { every(key, 0.35, 2.4, () => { throwAt((Math.random() - 0.5) * 0.4, 1.0 + Math.random() * 0.6, 0.17, 'zap'); if (Math.random() < 0.35) next!.set(key, now + 0.12); }); every(`${key}:smoke`, 1.5, 4, () => throwAt((Math.random() - 0.5) * 0.3, 1.75, 0.12, 'smoke')); }
        else every(key, 5, 14, () => throwAt(0.12, 0.58, 0.2, 'zap'));
      } else if (kind === 'boiler') every(key, broke ? 0.5 : 2.2, broke ? 1.3 : 3.2, () => (broke ? throwAt(0.71, 1.33, 0.22, 'drip', floor + 0.05) : throwAt(0.64, 0.6, 0.42, 'drip', floor + 0.2)));
      else if (kind === 'flood') {
        const water = floor + 0.04 + 0.26 * (1 - done);
        if (broke) { every(key, 0.09, 0.2, () => throwAt((Math.random() - 0.5) * 0.08, 1.05, 0.14, 'drip', water)); every(`${key}:spray`, 0.7, 1.8, () => throwAt(0, 1.08, 0.15, 'splash', water)); every(`${key}:sound`, 0.5, 1.1, () => g.sfx('drip', 0.6, bySpot(g, lot, s, 0, 0.2, 0.2))); }
        else every(key, 1.6, 2.8, () => { throwAt(0.02, 1.05, 0.16, 'drip', floor + 0.2); g.sfx('drip', 0.35, bySpot(g, lot, s, 0, 0.2, 0.2)); });
      } else if (broke && kind === 'holes') every(key, 1.2, 4.5, () => {
        const level = planOf(g.city, lot).levels.find(v => v.n === s.level)!, holes = holesOf(g.city, lot, level, s, areaOf(key)), q = holes[Math.floor(Math.random() * holes.length)];
        if (!q) return; throwAt(q.a + Math.random() * q.w, q.h + 0.05, 0.09, 'crumb'); if (Math.random() < 0.4) throwAt(q.a + q.w / 2, q.h + q.high / 2, 0.14, 'grit');
      });
      else if (broke && kind === 'door') every(key, 3, 9, () => throwAt(Math.random() < 0.5 ? -0.55 : 0.55, 1.6 + Math.random() * 0.4, 0.08, 'crumb'));
      else if (broke && kind === 'stairs') every(key, 4, 10, () => throwAt(0.5 + Math.random() * 0.4, 0.3, -0.3, 'crumb'));
      else if (broke && kind === 'storage') every(key, 6, 14, () => throwAt(-0.5 + Math.random(), 1.2, 0.2, 'crumb'));
      else if (broke && kind === 'vent') every(key, 2, 6, () => throwAt(0, 0.05, 0, 'leaf'));
      else if (broke && kind === 'leak') every(key, 0.5, 1.4, () => throwAt((Math.random() - 0.5) * 1.2, 1.4, (Math.random() - 0.5) * 0.9, 'drip'));
    }
    for (const q of leaksNear(g)) every(q.key, 0.7, 2.1, () => { puff(g, { x: q.x + 0.02, y: q.ceil, z: q.z }, 'drip', q.floor); if (Math.random() < 0.5) g.sfx('drip', 0.35, { x: q.x, y: q.y, z: q.z }); });
    // Dead lamps spit now and then as they try to catch.
    for (const q of g.interiors.lit?.busted ?? []) {
      if (lampSeed(q) < 0.7 || Math.hypot(q.x - g.player.x, q.z - g.player.z) > 8 || Math.abs(q.y - 2 - g.player.y) > 2) continue;
      every(`lamp:${q.x}:${q.y}:${q.z}`, 2.5, 8, () => puff(g, { x: q.x, y: q.y - 0.12, z: q.z }, 'zap', q.y - 3));
    }
  },
};
