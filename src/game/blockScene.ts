import { Rng } from '../core/rng';
import { PAINTS, RIMS, STRIPES, NEONS } from '../sim/tune';
import { sceneOf } from '../sim/scenes';
import type { Habit as Good } from '../sim/corners';
import { CURB, groundHeight, lotFrame, shopSpan, streetShop } from '../world/city';
import { closures, isShut, shutStreets, shuttered } from '../sim/rundown';
import { outOfTown } from '../world/country';
import { halves, layoutOf, SIZES, type Extra, type ExtraBeast, type ExtraSpot, type Keep, type Layout, type Swap } from '../world/blockScene';
import type { Critters, Doings } from '../world/variety';
import { moreBeasts } from './animals';
import { swing, trunk } from './carDoors';
import { standsOf } from './corners';
import type { Play } from './features';
import type { Game } from './game';
import type { Box } from './physics';
import { pickRadio } from '../audio';
import type { Emitter } from './hums';
import { moreSpots } from './life';
import type { Car } from './traffic';
import { FOOD_TRUCKS, foodTruckStyle } from '../render/foodTrucks';

/**
 * Puts the looks of blocks round the player into the world, from src/world/blockScene.ts and src/sim/scenes.ts, and takes
 * them away again. Nothing comes or goes where the player is looking. None of it is saved: it follows from what is.
 */
const NEAR = 95, FAR = 115, /** Most corners dressed at once, nearest first. */ MOST = 3, /** Anything closer than this and in front counts as looked at. */ SIGHT = 75;
type Piece = { id: number; corner: number; good: Good } & ({ what: 'item'; it: Extra; box?: Box; car?: Car } | { what: 'spot'; it: ExtraSpot } | { what: 'beast'; it: ExtraBeast } | { what: 'swap'; it: Swap });
interface Live { pieces: Map<string, Piece>; /** Gates down and streets walled off, with what stops a car or a person there. */ gates: Map<number, Box>; walls: Map<string, { bits: Bit[]; boxes: Box[] }>; layouts: Map<string, Layout>; think: number; at: { x: number; z: number } | null; next: number; told: Set<string>; /** Changes whenever a piece comes or goes. */ version: number }
const games = new WeakMap<Game, Live>();
const live = (g: Game) => { let s = games.get(g); if (!s) games.set(g, s = { pieces: new Map(), gates: new Map(), walls: new Map(), layouts: new Map(), think: 0, at: null, next: 0, told: new Set(), version: 0 }); return s; };
const NEWS: Record<Good, (name: string) => string> = { chip: n => `${n} is going to seed`, vapes: n => `There is a party on ${n}`, weed: n => `A street market has set up on ${n}` };

const eyeOf = (g: Game) => (g.drone.on ? g.drone : g.player);
/** A concrete barrier of a closed street. `yaw` as it is drawn. */
export interface Bit { x: number; z: number; yaw: number }
/**
 * The barriers across one end of a closed street, `from` its corner toward the other. One end is walled from kerb to kerb.
 * The other has a way round through it, a second row behind a gap, so that no car can be shut in.
 */
function barriers(city: Game['city'], from: number, to: number, gap: boolean): Bit[] {
  const A = city.corners[from], B = city.corners[to], l = Math.hypot(B.x - A.x, B.z - A.z), ux = (B.x - A.x) / l, uz = (B.z - A.z) / l, yaw = Math.abs(ux) > 0.5 ? Math.PI / 2 : 0;
  const at = (across: number, along: number) => ({ x: A.x + ux * along - uz * across, z: A.z + uz * along + ux * across, yaw });
  return (gap ? [at(-4, 9), at(-2.05, 9), at(-0.1, 9), at(3.9, 12.5)] : [-4, -2, 0, 2, 4].map(a => at(a, 9)));
}
/** Walls off the streets the look of the blocks asks for and takes down what it no longer does, out of sight. */
function wall(g: Game, s: Live, now: boolean) {
  const { city } = g, want = new Map(closures(g.sim).map(([a, b]) => [`${a}:${b}`, [a, b] as const])), ends = (a: number, b: number) => [...barriers(city, a, b, false), ...barriers(city, b, a, true)];
  const p = g.player, inside = (bits: Bit[]) => bits.some(q => Math.hypot(q.x - p.x, q.z - p.z) < 6);
  let changed = false;
  for (const [key, had] of s.walls) if (!want.has(key) && (now || !had.bits.some(q => lookedAt(g, q)))) { g.walls.remove(had.boxes); s.walls.delete(key); changed = true; }
  for (const [key, [a, b]] of want) {
    if (s.walls.has(key)) continue; const bits = ends(a, b); if (!now && (inside(bits) || bits.some(q => lookedAt(g, q)))) continue;
    const boxes = bits.map(q => { const hx = q.yaw ? 0.3 : 0.95, hz = q.yaw ? 0.95 : 0.3; return g.walls.add(q.x - hx, q.z - hz, q.x + hx, q.z + hz, 0, 0.95); });
    s.walls.set(key, { bits, boxes }); changed = true;
  }
  const shut = [...s.walls.keys()].map(k => k.split(':').map(Number) as [number, number]);
  shutStreets(city, shut); if (!changed) return; s.version++;
  // Whoever was driving down there was only passing.
  const on = (a: number, b: number) => isShut(city, a, b); g.traffic.cars = g.traffic.cars.filter(c => !(c.mode === 'traffic' && !c.mark && !c.beat && !c.stolen && (on(c.from, c.to) || on(c.to, c.next))));
}
/** Brings down the gates of the shops that are shut behind one, and lifts the others, out of sight. */
function gate(g: Game, s: Live, now: boolean) {
  const e = eyeOf(g), want = new Set<number>();
  for (const b of g.sim.state.biz) { const l = g.city.lots[b.lot]; if (l && streetShop(l) && Math.abs(l.x0 - e.x) < FAR && Math.abs(l.z0 - e.z) < FAR && shuttered(g.sim, b)) want.add(b.lot); }
  const front = (lot: number) => { const f = lotFrame(g.city.lots[lot]), [a, b] = shopSpan(g.city.lots[lot]), [x, z] = f.at((a + b) / 2, -0.12); return { x, z, w: b - a, f, a, b }; };
  for (const [lot, box] of s.gates) if (!want.has(lot) && (now || !lookedAt(g, front(lot)))) { g.walls.remove([box]); s.gates.delete(lot); s.version++; }
  for (const lot of want) {
    if (s.gates.has(lot)) continue; const q = front(lot), p = g.player, r = g.roomAt(p.x, p.z, p.y); if (r?.lot === lot || (!now && lookedAt(g, q))) continue;
    const [x0, z0] = q.f.at(q.a, -0.22), [x1, z1] = q.f.at(q.b, -0.04);
    s.gates.set(lot, g.walls.add(Math.min(x0, x1), Math.min(z0, z1), Math.max(x0, x1), Math.max(z0, z1), 0, CURB + 2.9)); s.version++;
  }
}

/** Whether the player might see something there change. */
export function lookedAt(g: Game, q: { x: number; z: number }) { const e = eyeOf(g), dx = q.x - e.x, dz = q.z - e.z, d = Math.hypot(dx, dz); return d < 3 || (d < SIGHT && (dx * -Math.sin(e.yaw) + dz * -Math.cos(e.yaw)) / d > 0.25); }

/** Ground that is the player's: in front of their places, and where their own cars and bicycles stand. */
function theirs(g: Game, x: number, z: number): Keep[] {
  const out: Keep[] = [];
  for (const b of g.sim.owned()) { const l = g.sim.lot(b); if (Math.hypot((l.x0 + l.x1) / 2 - x, (l.z0 + l.z1) / 2 - z) > 80) continue; const f = lotFrame(l); for (let u = 1; u < f.w; u += 2) { const [px, pz] = f.at(u, -1.6); out.push({ x: px, z: pz, r: 1.9 }); } }
  return out;
}
function layoutFor(g: Game, s: Live, corner: number, good: Good): Layout {
  const c = g.city.corners[corner], mine = theirs(g, c.x, c.z), key = `${corner}${good}:${mine.length}`; let out = s.layouts.get(key); if (out) return out;
  // Where people walk up to buy stays clear.
  const stands = [corner, ...c.adj].flatMap(k => standsOf(g, k)).map(q => ({ x: q.x, z: q.z, r: 3.2 }));
  s.layouts.set(key, out = layoutOf(g.city, corner, good, [...mine, ...stands])); return out;
}

/** Whether a solid piece can go down: nothing of the city's or the player's is there just now. */
function clearFor(g: Game, it: Extra) {
  const [hx, hz] = halves(it.kind, it.yaw); let hit = false;
  if (SIZES[it.kind][2]) g.walls.within(it.x - hx, it.z - hz, it.x + hx, it.z + hz, b => { if (b.y0 < CURB + 1 && b.y1 > CURB + 0.2 && b.x1 > it.x - hx + 0.05 && b.x0 < it.x + hx - 0.05 && b.z1 > it.z - hz + 0.05 && b.z0 < it.z + hz - 0.05) hit = true; });
  return !hit && !g.traffic.cars.some(c => c.mode === 'parked' && Math.abs(c.x - it.x) < hx + 1.6 && Math.abs(c.z - it.z) < hz + 1.6);
}
function showCar(g: Game, it: Extra): Car {
  const r = new Rng(Math.floor(it.tint * 1e7) + 3), kind = r.pick(['coupe', 'hatch', 'coupe', 'hatch', 'sedan', 'coupe'] as const), car = g.traffic.dress(it.x, it.z, it.yaw, r.int(0, 7), kind);
  car.tune = { paint: r.pick([4, 5, 7, 9, 10, 12, 13, 0, 3].filter(i => i < PAINTS.length)), stripe: r.chance(0.55) ? r.int(0, STRIPES.length - 1) : undefined, rims: r.int(0, RIMS.length - 1), neon: r.chance(0.75) ? r.int(0, NEONS.length - 1) : undefined };
  // At a meet the lids are up.
  if (it.kind === 'show' && r.chance(0.6)) swing(car, trunk, true, Infinity, 1);
  return car;
}
/** The step van's coats whose cab takes paint. The third has a livery of its own, gray with a red band, under any wrap. */
const PAINTABLE = [0, 1, 3];
/** A food truck is the step van the city already drives, painted to match one of the textured street-food wraps. */
function foodTruck(g: Game, it: Extra): Car {
  const car = g.traffic.dress(it.x, it.z, it.yaw, PAINTABLE[Math.floor(it.tint * 300) % PAINTABLE.length], 'truck'); car.tune = { paint: FOOD_TRUCKS[foodTruckStyle(it.tint)].paint % PAINTS.length }; return car;
}
function put(g: Game, s: Live, key: string, p: Piece) {
  if (p.what === 'item') {
    if (!clearFor(g, p.it)) return;
    const { it } = p, [hx, hz] = halves(it.kind, it.yaw);
    if (SIZES[it.kind][2]) p.box = g.walls.add(it.x - hx, it.z - hz, it.x + hx, it.z + hz, 0, CURB + (it.kind === 'tent' ? 1.1 : 1.35));
    if (it.kind === 'tuner' || it.kind === 'show') p.car = showCar(g, it);
    if (it.kind === 'truck') p.car = foodTruck(g, it);
    if (it.kind === 'wreck') g.traffic.scrap.push({ x: it.x, y: groundHeight(g.city, it.x, it.z), z: it.z, yaw: it.yaw, of: p });
  }
  s.pieces.set(key, p); s.version++;
}
function drop(g: Game, s: Live, key: string, p: Piece) {
  if (p.what === 'item') { if (p.box) g.walls.remove([p.box]); if (p.car) g.traffic.decor = g.traffic.decor.filter(c => c !== p.car); if (p.it.kind === 'wreck') g.traffic.scrap = g.traffic.scrap.filter(q => q.of !== p); }
  s.pieces.delete(key); s.version++;
}
const where = (g: Game, p: Piece): { x: number; z: number } => (p.what === 'swap' ? g.city.props[p.it.prop] : p.it);

/** Brings what stands round the player in line with how the blocks look. `now` does it all at once, looked at or not. */
export function dressBlocks(g: Game, now = false) {
  const s = live(g), e = eyeOf(g), { sim, city } = g, hour = sim.state.hour, night = hour >= 20 || hour < 4;
  wall(g, s, now); gate(g, s, now);
  const corners = city.corners.map(c => ({ c: c.id, d: Math.hypot(c.x - e.x, c.z - e.z), had: false })).filter(q => q.d < FAR && !outOfTown(city, city.corners[q.c].x));
  for (const q of corners) q.had = [...s.pieces.values()].some(p => p.corner === q.c);
  const near = corners.map(q => ({ ...q, scene: sceneOf(sim, q.c) })).filter(q => q.scene && (q.d < NEAR || q.had)).sort((a, b) => a.d - b.d).slice(0, MOST);
  const want = new Map<string, Piece>();
  for (const { c, scene, d } of near) {
    const { good, level } = scene!, out = layoutFor(g, s, c, good), add = <W extends Piece['what']>(what: W, list: (Extra | ExtraSpot | ExtraBeast | Swap)[]) => list.forEach((it, i) => { if (level >= it.at && (night || !('night' in it && it.night))) want.set(`${c}${good}${what}${i}`, { id: 0, corner: c, good, what, it } as Piece); });
    add('item', out.items); add('spot', out.spots); add('beast', out.beasts); add('swap', out.swaps);
    const told = `${c}${good}`; if (d < 30 && level >= 35 && !s.told.has(told) && !now) { s.told.add(told); g.hooks.toast(NEWS[good](city.corners[c].name), good === 'chip' ? 'bad' : 'info'); g.sfx('pickup', 0.5); }
  }
  for (const [key, p] of [...s.pieces]) if (!want.has(key) && (now || !lookedAt(g, where(g, p)))) drop(g, s, key, p);
  for (const [key, p] of want) if (!s.pieces.has(key) && (now || !lookedAt(g, where(g, p)))) {
    // No crowd for a truck or a table that could not be put down.
    if (p.what === 'spot' && p.it.on !== undefined && !s.pieces.has(`${p.corner}${p.good}item${p.it.on}`)) continue;
    p.id = 1_000_000 + s.next++; put(g, s, key, p);
  }
}

/** Every piece that is out, for the picture and the tests. */
export function dressed(g: Game) {
  const s = live(g), all = [...s.pieces.values()];
  return { version: s.version, gates: [...s.gates.keys()], barriers: [...s.walls.values()].flatMap(w => w.bits), items: all.flatMap(p => (p.what === 'item' ? [{ ...p.it, corner: p.corner }] : [])), spots: all.flatMap(p => (p.what === 'spot' ? [p.it] : [])), beasts: all.flatMap(p => (p.what === 'beast' ? [p.it] : [])), swaps: all.flatMap(p => (p.what === 'swap' ? [p.it] : [])) };
}
moreSpots(g => {
  const at = new Map<number, Doings>(), swapped: { x: number; z: number }[] = [], off = new Set<number>();
  for (const p of games.get(g)?.pieces.values() ?? []) { if (p.what === 'spot') at.set(p.id, p.it); else if (p.what === 'swap') swapped.push(g.city.props[p.it.prop]); }
  // Nobody sits down to eat at a barrel fire.
  if (swapped.length) (g.city.life?.spots ?? []).forEach((o, i) => { if ((o.kind === 'cafe' || o.kind === 'chess' || o.kind === 'bench' || o.kind === 'cookout') && swapped.some(q => Math.hypot(q.x - o.x, q.z - o.z) < 1.6)) off.add(i); });
  return { at, off };
});
moreBeasts(g => new Map<number, Critters>([...(games.get(g)?.pieces.values() ?? [])].flatMap(p => (p.what === 'beast' ? [[p.id, p.it] as const] : []))));

/** The music and fires of the looks near a point. */
export function sceneSounds(g: Game, ear: { x: number; z: number }, into: Emitter[]) {
  const { hour, day, seed } = g.sim.state;
  for (const p of games.get(g)?.pieces.values() ?? []) {
    if (p.what !== 'item') continue; const { it } = p; if (Math.abs(it.x - ear.x) > 45 || Math.abs(it.z - ear.z) > 45) continue; const at = { id: `b${p.id}`, x: it.x, y: 1, z: it.z };
    if (it.kind === 'boombox' && hour >= 10 && p.good !== 'chip') into.push({ ...at, loop: pickRadio(seed, p.id * 19 + 3, day, hour), level: p.good === 'vapes' ? 0.34 : 0.26, ref: 2.8, reach: 45 });
    else if (it.kind === 'show' && it.tint < 0.35 && (hour >= 18 || hour < 4)) into.push({ ...at, loop: pickRadio(seed, p.id * 23 + 7, day, hour), level: 0.2, ref: 3, reach: 36 });
    else if (it.kind === 'barrel') into.push({ ...at, loop: 'boiler', level: 0.035, rate: 1.5, ref: 1.5, reach: 12 });
  }
}

export const blockScenePlay: Play = {
  step(g, dt) {
    const s = live(g), e = eyeOf(g), jumped = !s.at || Math.hypot(e.x - s.at.x, e.z - s.at.z) > 40; s.at = { x: e.x, z: e.z };
    if (!jumped && (s.think -= dt) > 0) return; s.think = 0.6; dressBlocks(g, jumped);
  },
};
