import { ROAD_HALF, SIDEWALK, blockAt, lotFrame, type BizKind, type City, type Lot } from '../world/city';
import type { Biz, Sim } from './sim';

/**
 * What a block that lives on Brick loses: shops pull down their gates, and streets are walled off with concrete. Both follow
 * from the look of the block (scenes.ts), so nothing here is saved and both go again as the look wears off.
 */
export const RUNDOWN = { /** The level of the look at which the first gate comes down, and the first street is closed. */ gates: 30, streets: 50, /** The share of plain shops gated when the look is all the way. */ most: 0.8, second: 75, walk: 55 };
const chipLevel = (sim: Sim, corner: number) => { const s = sim.state.x.corners.scenes?.[corner]; return s?.good === 'chip' ? s.level : 0; };

/** How far gone the blocks a lot stands among are: the worst of the Brick corners within a short walk. */
export function levelAt(sim: Sim, lot: Lot) {
  const all = sim.state.x.corners.scenes; let worst = 0;
  for (const k in all) { const s = all[+k], c = sim.city.corners[+k]; if (s.good === 'chip' && s.level > worst && Math.abs(c.x - (lot.x0 + lot.x1) / 2) < RUNDOWN.walk && Math.abs(c.z - (lot.z0 + lot.z1) / 2) < RUNDOWN.walk) worst = s.level; }
  return worst;
}
/** Everyday shops. Nothing here is the only place to get something the game needs: see `spare`. */
const PLAIN = new Set<BizKind>(['corner', 'diner', 'laundry', 'video', 'barber', 'phones', 'streetwear', 'jewelry', 'records', 'arcade', 'tattoo', 'gym', 'liquor', 'print', 'garden', 'pawn']);
const own = (seed: number, lot: number) => (Math.imul(seed ^ Math.imul(lot + 7, 0x9e3779b1), 0x85ebca6b) >>> 0) / 0x1_0000_0000;

/**
 * Whether a shop stands behind its gate. Never one the player has a hand in, has got to know the keeper of, or has a job
 * with, and never when the city has hardly any others of its trade.
 */
export function shuttered(sim: Sim, b: Biz): boolean {
  if (b.status !== 'free' || b.faction !== -1) return false;
  const lot = sim.city.lots[b.lot]; if (!lot) return false;
  const level = levelAt(sim, lot); if (level < RUNDOWN.gates || !lot.biz || !PLAIN.has(lot.biz)) return false;
  if (own(sim.city.seed, b.lot) >= (RUNDOWN.most * level) / 100) return false;
  const keeper = sim.state.people[b.owner]; if (keeper && (keeper.met || keeper.rel !== 0)) return false;
  if (sim.state.jobs.some(j => !j.done && (j.target === b.lot || j.giver === b.owner))) return false;
  return spare(sim.city, lot);
}
const counts = new WeakMap<City, Map<BizKind, number>>();
function spare(city: City, lot: Lot) {
  let n = counts.get(city);
  if (!n) { counts.set(city, n = new Map()); for (const l of city.lots) if (l.biz) n.set(l.biz, (n.get(l.biz) ?? 0) + 1); }
  return (n.get(lot.biz!) ?? 0) >= 4;
}

/** A street closed to cars, by the corners at its ends. */
export type Closure = [a: number, b: number];
const near = (ax: number, az: number, bx: number, bz: number, x: number, z: number) => { const dx = bx - ax, dz = bz - az, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1))); return Math.hypot(x - ax - dx * t, z - az - dz * t); };
/** How many corners can be got to from one, going round whatever is closed. */
function reach(city: City, from: number, closed: ReadonlySet<string>) {
  const seen = new Set([from]), todo = [from];
  while (todo.length) { const a = todo.pop()!; for (const b of city.corners[a].roads ?? city.corners[a].adj) if (!seen.has(b) && !closed.has(`${Math.min(a, b)}:${Math.max(a, b)}`)) { seen.add(b); todo.push(b); } }
  return seen.size;
}

/**
 * The streets walled off just now. Only plain streets between buildings or parks: never a bridge or an avenue, one with a
 * garage, gas station or parking lot on it, one the player's places, car or jobs are on, or one without which some corner
 * could no longer be reached. Each end keeps at least two other ways out.
 */
export function closures(sim: Sim): Closure[] {
  const x = sim.state.x.corners.scenes; if (!x) return [];
  const city = sim.city, rough = Object.keys(x).map(Number).filter(c => chipLevel(sim, c) >= RUNDOWN.streets).sort((a, b) => a - b); if (!rough.length) return [];
  const marked = new Set(city.landmarks.filter(m => m.w).map(m => m.block));
  const keep: { x: number; z: number }[] = [], door = (id: number) => { const l = city.lots[id % 1000]; if (l) { const f = lotFrame(l), [px, pz] = f.at(f.w / 2, -SIDEWALK); keep.push({ x: px, z: pz }); } };
  for (const b of sim.owned()) door(b.lot);
  for (const j of sim.state.jobs) if (!j.done) door(j.target);
  const car = sim.state.car; if (car) keep.push(car);
  const out: Closure[] = [], closed = new Set<string>(), ways = (id: number) => (city.corners[id].roads ?? city.corners[id].adj).filter(n => !closed.has(`${Math.min(id, n)}:${Math.max(id, n)}`)).length;
  for (const id of rough) {
    const c = city.corners[id], want = chipLevel(sim, id) >= RUNDOWN.second ? 2 : 1, order = [...c.adj].sort((a, b) => own(city.seed + id, a) - own(city.seed + id, b));
    let got = 0;
    for (const n of order) {
      if (got >= want) break;
      const d = city.corners[n], key = `${Math.min(id, n)}:${Math.max(id, n)}`;
      if (closed.has(key) || (Math.abs(c.x - d.x) > 0.1 && Math.abs(c.z - d.z) > 0.1) || Math.hypot(c.x - d.x, c.z - d.z) < 30 || ways(id) < 3 || ways(n) < 3) continue;
      const mx = (c.x + d.x) / 2, mz = (c.z + d.z) / 2, side = ROAD_HALF + 1, sides = Math.abs(c.x - d.x) < 0.1 ? [blockAt(city, mx - side, mz), blockAt(city, mx + side, mz)] : [blockAt(city, mx, mz - side), blockAt(city, mx, mz + side)];
      if (sides.some(b => !b || (b.kind !== 'built' && b.kind !== 'park') || b.cut || b.yard || marked.has(b.id))) continue;
      if (keep.some(p => near(c.x, c.z, d.x, d.z, p.x, p.z) < ROAD_HALF + SIDEWALK + 1)) continue;
      const all = reach(city, id, closed); closed.add(key);
      if (reach(city, id, closed) < all) { closed.delete(key); continue; }
      out.push([id, n]); got++;
    }
  }
  return out;
}

/** Walls streets off for everything that finds its way along them, and opens all the others again. */
export function shutStreets(city: City, list: readonly Closure[]) {
  for (const c of city.corners) c.shut = undefined;
  for (const [a, b] of list) { (city.corners[a].shut ??= []).push(b); (city.corners[b].shut ??= []).push(a); }
}
export const isShut = (city: City, a: number, b: number) => !!city.corners[a].shut?.includes(b);
