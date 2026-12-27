import { surface } from './hillSurface';
import { Rng } from '../core/rng';
import { CURB, ROAD_HALF, SEA, isWater, shoreRect, walkways, type Block, type City, type Footway, type Strip } from '../world/city';
import { mouth, round } from './country';
import type { CityBuilder } from './cityKit';
import type { Colliders } from '../game/physics';
import type { Paint } from './mesh';
import { Shape } from './shape';
import { letters } from './sights';

/** Water, hillside and bridges, for the maps that have them. */
type V3 = [number, number, number];
const BANK = 0.5;
const QUAY: Paint = { tex: 'panel', scale: 3, color: 0xb0aca4 }, ROCK: Paint = { tex: 'panel', scale: 4, color: 0x8a7458 };
const SLOPE: Paint = { tex: 'grass', scale: 5, color: 0xc0b888 }, TOP: Paint = { tex: 'grass', scale: 5 };

/** The grid as tiles, road and block alike, with what stands on each. */
function tiles(city: City) {
  const axis = (at: number[]) => at.flatMap((a, i): [number, number][] => (i + 1 < at.length ? [[a - ROAD_HALF, a + ROAD_HALF], [a + ROAD_HALF, at[i + 1] - ROAD_HALF]] : [[a - ROAD_HALF, a + ROAD_HALF]]));
  const xs = axis(city.roadX), zs = axis(city.roadZ), key = (s: Strip) => `${s.x0},${s.z0}`;
  const water = new Set(city.water.map(key)), high = new Set(city.high.map(key));
  return zs.map(([z0, z1]) => xs.map(([x0, x1]) => { const s = { x0, x1, z0, z1 }; return { ...s, kind: water.has(key(s)) ? 'water' : high.has(key(s)) ? 'hill' : 'land' }; }));
}
export function sheet(m: CityBuilder, s: Strip, y: number, step: number, tile: number, paint: Paint) {
  for (let x = s.x0; x < s.x1 - 0.01; x += step) for (let z = s.z0; z < s.z1 - 0.01; z += step) {
    const w = Math.min(step, s.x1 - x), d = Math.min(step, s.z1 - z);
    m.quad([x, y, z + d], [w, 0, 0], [0, 0, -d], w / tile, d / tile, paint);
  }
}
const inside = (list: Strip[], x: number, z: number) => list.some(s => x > s.x0 && x < s.x1 && z > s.z0 && z < s.z1);
export const floor = (city: City, x: number, z: number) => (inside(city.water, x, z) ? SEA : 0);

/** What is left of a strip once others are taken out of it. */
function without(s: Strip, holes: Strip[]): Strip[] {
  let left = [s];
  for (const h of holes) left = left.flatMap(a => {
    if (a.x1 <= h.x0 || a.x0 >= h.x1 || a.z1 <= h.z0 || a.z0 >= h.z1) return [a];
    const x0 = Math.max(a.x0, h.x0), x1 = Math.min(a.x1, h.x1);
    return [{ ...a, x1: h.x0 }, { ...a, x0: h.x1 }, { x0, x1, z0: a.z0, z1: h.z0 }, { x0, x1, z0: h.z1, z1: a.z1 }].filter(r => r.x1 - r.x0 > 0.01 && r.z1 - r.z0 > 0.01);
  });
  return left;
}

/** A bank or sea wall, kept below the deck wherever a bridge's footway crosses it. */
function bank(m: CityBuilder, city: City, walls: Colliders, s: Strip, y: number, paint: Paint) {
  const open = without(s, walkways(city));
  for (const r of open) { m.box(r.x0, SEA, r.z0, r.x1, y, r.z1, paint); walls.add(r.x0, r.z0, r.x1, r.z1, 0, paint === ROCK ? 60 : 2); }
  for (const r of without(s, open)) m.box(r.x0, SEA, r.z0, r.x1, -0.3, r.z1, paint);
}

/** A square bar from one point to another. */
function bar(m: CityBuilder, a: V3, b: V3, r: number, paint: Paint) {
  const d: V3 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], len = Math.hypot(...d), up = Math.abs(d[1]) > len * 0.99;
  // Two directions square to the bar and to each other.
  let u: V3 = up ? [1, 0, 0] : [-d[2], 0, d[0]]; const k = r / Math.hypot(...u); u = [u[0] * k, u[1] * k, u[2] * k];
  const v: V3 = [(d[1] * u[2] - d[2] * u[1]) / len, (d[2] * u[0] - d[0] * u[2]) / len, (d[0] * u[1] - d[1] * u[0]) / len];
  const c = ([[-1, -1], [1, -1], [1, 1], [-1, 1]] as const).map(([i, j]): V3 => [u[0] * i + v[0] * j, u[1] * i + v[1] * j, u[2] * i + v[2] * j]);
  c.forEach((p, i) => { const q = c[(i + 1) % 4]; m.quad([a[0] + p[0], a[1] + p[1], a[2] + p[2]], [q[0] - p[0], q[1] - p[1], q[2] - p[2]], d, 1, 1, paint, 0.9); });
}
/** Chain link between two edges, seen from both sides. It is a cut-out picture, so it costs no more than a wall. */
function net(m: CityBuilder, p: V3, along: V3, up: V3, v0: number) {
  const u = Math.hypot(...along) / LINK, v = Math.hypot(...up) / LINK;
  m.quad(p, along, up, u, v, NET, 0.9, v0);
  m.quad([p[0] + along[0], p[1] + along[1], p[2] + along[2]], [-along[0], -along[1], -along[2]], up, u, v, NET, 0.9, v0);
}
const LINK = 0.8, NET: Paint = { tex: 'mesh', tint: 5, color: 0xd8dce0 }, PIPE: Paint = { tex: 'steel', color: 0x8c9296, scale: 3 };
const CONCRETE: Paint = { tex: 'panel', scale: 3, color: 0xa8a49a }, THICK = 0.22, KERB = CURB + 0.45, SPRING = 1.75, RISE = 1.15, CAGE = 3;
const TAGS = ['ZEPHYR', 'KOLT 9', 'RUZE', 'MELLO', 'VOLTA', 'BOOM'], INKS = [0xff3f98, 0x30d8ff, 0x7cff50, 0xff7a20, 0x202024, 0xf0f0e8];

/** The cage over a stretch of footway: round hoops with chain link over them, a pipe along the top and a rail on each side. */
function cage(m: CityBuilder, city: City, walls: Colliders, s: Footway) {
  const onX = s.span === 'x', from = onX ? s.x0 : s.z0, to = onX ? s.x1 : s.z1, lo = onX ? s.z0 : s.x0, hi = onX ? s.z1 : s.x1;
  const mid = (lo + hi) / 2, half = (hi - lo) / 2 - THICK / 2, rng = new Rng(city.seed + Math.round(from * 7 + lo * 13));
  /** q runs along the bridge and c across the footway, whichever way the bridge goes. It is turned about for one that runs north, so faces still point outward. */
  const at = (q: number, c: number, y: number): V3 => (onX ? [q, y, mid + c] : [mid - c, y, q]);
  const step = (a: V3, b: V3): V3 => [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
  // Up one side, over the top and down the other.
  const shape: [number, number][] = [[-half, KERB], ...Array.from({ length: 7 }, (_, i): [number, number] => [-half * Math.cos((i / 6) * Math.PI), SPRING + RISE * Math.sin((i / 6) * Math.PI)]), [half, KERB]];
  const bays = Math.max(1, Math.round((to - from) / 3)), bay = (to - from) / bays;
  for (let n = 0; n <= bays; n++) {
    const q = from + n * bay + (n === 0 ? 0.06 : n === bays ? -0.06 : 0);
    for (let i = 1; i < shape.length; i++) bar(m, at(q, ...shape[i - 1]), at(q, ...shape[i]), 0.055, PIPE);
    if (n % 6 === 3) { const [x, y, z] = at(q, 0, SPRING + RISE - 0.2); m.box(x - 0.12, y, z - 0.12, x + 0.12, y + 0.12, z + 0.12, { tex: 'white', color: 0xffc070, glow: 1 }); }
  }
  for (let n = 0; n < bays; n++) {
    const q = from + n * bay, r = q + bay;
    let v = 0;
    for (let i = 1; i < shape.length; i++) { const a = at(q, ...shape[i - 1]), up = step(a, at(q, ...shape[i])); net(m, a, step(a, at(r, ...shape[i - 1])), up, v); v += Math.hypot(...up) / LINK; }
    bar(m, at(q, 0, SPRING + RISE), at(r, 0, SPRING + RISE), 0.05, PIPE);
    for (const e of [-1, 1]) {
      bar(m, at(q, e * half, SPRING), at(r, e * half, SPRING), 0.04, PIPE);
      bar(m, at(q, e * (half - 0.22), CURB + 0.95), at(r, e * (half - 0.22), CURB + 0.95), 0.04, PIPE);
      bar(m, at(q + 0.3, e * half, CURB + 0.95), at(q + 0.3, e * (half - 0.22), CURB + 0.95), 0.025, PIPE);
    }
    // Years of feet, and now and then somebody's name.
    if (rng.chance(0.6)) { const c = rng.range(-0.4, 0.4), p = at(q + 0.3, c - 0.5, CURB + 0.012); m.quad(p, step(p, at(q + 0.3, c + 0.5, CURB + 0.012)), step(p, at(q + 2, c - 0.5, CURB + 0.012)), 1, 1, { tex: 'stain', tint: 5, color: 0x4a4640 }); }
    if (rng.chance(0.3)) {
      const e = rng.chance(0.5) ? 1 : -1, [x, , z] = at(q + bay / 2, e * (half - THICK / 2 - 0.02), 0), [nx, nz] = onX ? [0, -e] : [e, 0];
      letters(new Shape(m, x, CURB + 0.08, z, nz, -nx, nx, nz, 0, false, false), rng.pick(TAGS), 0, 0, 0, 0.3, { tex: 'white', color: rng.pick(INKS) });
    }
  }
  for (const c of [lo, hi - THICK]) for (let q = from; q < to - 0.01; q += 6) {
    const r = Math.min(to, q + 6), [x0, z0, x1, z1] = onX ? [q, c, r, c + THICK] : [c, q, c + THICK, r];
    m.box(x0, CURB, z0, x1, KERB, z1, CONCRETE);
  }
  for (const c of [lo, hi - THICK]) { const b = onX ? walls.add(from, c, to, c + THICK, 0, CAGE) : walls.add(c, from, c + THICK, to, 0, CAGE); b.clear = true; }
}

/** The footways along the outer sides of the bridges: a concrete deck on posts, caged along the bridge, and fenced wherever else there is water beyond. */
function footway(m: CityBuilder, city: City, walls: Colliders) {
  const all = walkways(city), slab: Paint = { tex: 'sidewalk', scale: 3, color: 0xbab4a8 };
  all.forEach((s, n) => {
    for (const r of without(s, all.slice(0, n))) m.box(r.x0, -0.3, r.z0, r.x1, CURB, r.z1, slab);
    const long = s.x1 - s.x0 > s.z1 - s.z0;
    for (let q = (long ? s.x0 : s.z0) + 1.5; q < (long ? s.x1 : s.z1) - 0.5; q += 8) {
      const x = long ? q : (s.x0 + s.x1) / 2, z = long ? (s.z0 + s.z1) / 2 : q;
      m.box(x - 0.3, SEA, z - 0.3, x + 0.3, -0.3, z + 0.3, CONCRETE);
    }
    if (s.span) return cage(m, city, walls, s);
    // Each edge of a corner piece in half metre steps, joined into runs of fence.
    for (const [alongX, at, out] of [[true, s.z0, -1], [true, s.z1, 1], [false, s.x0, -1], [false, s.x1, 1]] as const) {
      const lo = alongX ? s.x0 : s.z0, hi = alongX ? s.x1 : s.z1, steps = Math.ceil((hi - lo) / 0.5), step = (hi - lo) / steps;
      const wet = (k: number) => { const q = lo + (k + 0.5) * step, p = at + out * 0.2; return k < steps && isWater(city, alongX ? q : p, alongX ? p : q); };
      for (let k = 0, run = -1; k <= steps; k++) {
        if (wet(k)) { if (run < 0) run = k; continue; }
        if (run < 0) continue;
        const a = lo + run * step, b = lo + k * step, p0 = out < 0 ? at : at - THICK, p1 = p0 + THICK, p = (p0 + p1) / 2, v = (q: number, y: number): V3 => (alongX ? [q, y, p] : [p, y, q]);
        const [x0, z0, x1, z1] = alongX ? [a, p0, b, p1] : [p0, a, p1, b];
        m.box(x0, CURB, z0, x1, KERB, z1, CONCRETE);
        net(m, v(a, KERB), alongX ? [b - a, 0, 0] : [0, 0, b - a], [0, SPRING - KERB, 0], 0);
        bar(m, v(a, SPRING), v(b, SPRING), 0.05, PIPE);
        for (let q = a; q < b; q += 2.5) bar(m, v(q + 0.06, KERB), v(q + 0.06, SPRING), 0.05, PIPE);
        bar(m, v(b - 0.06, KERB), v(b - 0.06, SPRING), 0.05, PIPE);
        walls.add(x0, z0, x1, z1, 0, CAGE).clear = true;
        run = -1;
      }
    }
  });
}

/** Roads and yards where there is land, water and banks where there isn't, and the outer sea wall. */
export function ground(m: CityBuilder, city: City, walls: Colliders, road: Paint) {
  const grid = tiles(city), { dock } = city;
  const wall = (s: Strip, y: number) => bank(m, city, walls, s, y, QUAY);
  grid.forEach((row, j) => row.forEach((t, i) => {
    if (t.kind === 'water') {
      sheet(m, t, SEA, 40, 8, { tex: 'water' });
      // A bank wall on each side that meets something else.
      if (row[i - 1] && row[i - 1].kind !== 'water') wall({ ...t, x1: t.x0 + BANK }, 0.9);
      if (row[i + 1] && row[i + 1].kind !== 'water') wall({ ...t, x0: t.x1 - BANK }, 0.9);
      if (grid[j - 1] && grid[j - 1][i].kind !== 'water') wall({ ...t, z1: t.z0 + BANK }, 0.9);
      if (grid[j + 1] && grid[j + 1][i].kind !== 'water') wall({ ...t, z0: t.z1 - BANK }, 0.9);
    } else {
      sheet(m, t, 0, 24, 5, road);
      if (t.kind === 'hill') {
        walls.add(t.x0, t.z0, t.x1, t.z1, 0, 60);
        // Blocks are drawn with their own mesh; the strips where a road used to be are drawn here.
        if (!(i % 2 && j % 2)) surface(m, city.seed, t, 2.6);
      }
    }
  }));
  // The sea wall round the outside, wherever the edge is land.
  const last = grid.length - 1;
  for (const side of [0, 1, 2, 3] as const) for (let k = 0; k <= last; k++) {
    const t = side < 2 ? grid[side ? last : 0][k] : grid[k][side === 2 ? 0 : last];
    if (t.kind === 'water') continue;
    let [a, b] = side < 2 ? [t.x0, t.x1] : [t.z0, t.z1];
    if (side < 2) { if (k === 0) a -= 1; if (k === last) b += 1; }
    for (const [t0, t1] of side === dock.side ? [[a, Math.min(b, dock.t0)], [Math.max(a, dock.t1), b]] : round(a, b, mouth(city, side))) if (t1 - t0 > 0.1) {
        const r = shoreRect(city, side, t0, 0, t1, 1);
        if (!city.ringed || side === dock.side) wall(r, 1);
        // Against the hills the wall holds them back, and nobody climbs over it.
        else { m.box(r.x0, 0, r.z0, r.x1, 2.6, r.z1, ROCK); walls.add(r.x0, r.z0, r.x1, r.z1, 0, 60); }
      }
  }
  if (city.ringed) range(m, city, grid);
  footway(m, city, walls);
  // Bridges: a deck with some depth to it, and a steel frame over the middle.
  const steel: Paint = { tex: 'steel', color: 0x9a5a3c, scale: 3 };
  for (const [a, b] of city.bridges) {
    const A = city.corners[a], B = city.corners[b], along = A.i !== B.i, H = ROAD_HALF;
    const box = (p0: number, y0: number, q0: number, p1: number, y1: number, q1: number, paint: Paint) => (along ? m.box(q0, y0, A.z + p0, q1, y1, A.z + p1, paint) : m.box(A.x + p0, y0, q0, A.x + p1, y1, q1, paint));
    const from = (along ? A.x : A.z) + H, to = (along ? B.x : B.z) - H, len = to - from;
    for (const s of [-1, 1]) {
      const p = s < 0 ? -H - 0.35 : H;
      box(p, -0.8, from, p + 0.35, -0.05, to, steel);
      for (const q of [from + len * 0.2, from + len * 0.8]) box(p, SEA, q - 0.5, p + 0.35, 7.5, q + 0.5, steel);
      box(p + 0.08, 6.6, from + len * 0.2, p + 0.27, 7, from + len * 0.8, steel);
      for (let q = from + len * 0.3; q < from + len * 0.75; q += len * 0.1) box(p + 0.12, 0.8, q - 0.06, p + 0.23, 6.6, q + 0.06, steel);
    }
    for (const q of [from + len * 0.2, from + len * 0.8]) box(-H, 6.6, q - 0.35, H, 7.3, q + 0.35, steel);
  }
}

/** A flat-topped mound with sloping sides over a low rock face. */
export function mound(m: CityBuilder, s: Strip, h: number, inset: number) {
  const foot = Math.min(1.6, h * 0.5), x0 = s.x0 + inset, x1 = s.x1 - inset, z0 = s.z0 + inset, z1 = s.z1 - inset;
  const f = new Shape(m, 0, 0, 0, 1, 0, 0, 1, 0, false, false);
  m.box(s.x0, 0, s.z0, s.x1, foot, s.z1, ROCK, SLOPE);
  const lo = foot + 0.02;
  f.quad([s.x0, lo, s.z1], [s.x1, lo, s.z1], [x1, h, z1], [x0, h, z1], SLOPE);
  f.quad([s.x1, lo, s.z0], [s.x0, lo, s.z0], [x0, h, z0], [x1, h, z0], SLOPE);
  f.quad([s.x1, lo, s.z1], [s.x1, lo, s.z0], [x1, h, z0], [x1, h, z1], SLOPE);
  f.quad([s.x0, lo, s.z0], [s.x0, lo, s.z1], [x0, h, z1], [x0, h, z0], SLOPE);
  f.quad([x0, h, z1], [x1, h, z1], [x1, h, z0], [x0, h, z0], TOP);
}

/** A hillside block: a tall mound with a few houses on top and pines round it. */
export function hill(m: CityBuilder, city: City, b: Block) {
  const rng = new Rng(city.seed + b.id * 977 + 5), h = rng.range(8, 16), inset = Math.min(b.x1 - b.x0, b.z1 - b.z0) * rng.range(0.24, 0.32);
  const height = surface(m, city.seed, b, h, inset);
  const top = { x0: b.x0 + inset, x1: b.x1 - inset, z0: b.z0 + inset, z1: b.z1 - inset };
  for (let n = rng.int(1, 3); n > 0; n--) {
    const w = rng.range(5, 8), d = rng.range(5, 7), x = rng.range(top.x0 + 1, top.x1 - w - 1), z = rng.range(top.z0 + 1, top.z1 - d - 1), tall = rng.range(3.5, 7);
    m.box(x, h, z, x + w, h + tall, z + d, { tex: 'sidingWin', scale: 3, color: rng.pick([0xd8c8b0, 0xa8b8c0, 0xc09080]) }, { tex: 'roof' });
  }
  pines(m, b, height, inset, rng, 16);
}
export function pines(m: CityBuilder, b: Strip, height: (x: number, z: number) => number, inset: number, rng: Rng, count: number) {
  const f = new Shape(m, 0, 0, 0, 1, 0, 0, 1, 0, false, false), pine: Paint = { tex: 'leaves', scale: 2, color: 0x6a8a60 };
  for (let n = 0; n < count; n++) {
    // Up one of the four slopes, at the height the slope has there.
    const side = rng.int(0, 3), up = rng.range(0.1, 0.85), along = rng.range(0.12, 0.88), g = inset * up;
    const x = side < 2 ? b.x0 + (b.x1 - b.x0) * along : side === 2 ? b.x0 + g : b.x1 - g, z = side > 1 ? b.z0 + (b.z1 - b.z0) * along : side === 0 ? b.z0 + g : b.z1 - g;
    const y = height(x,z) - 0.4, r = rng.range(1, 1.9), t = y + r * 2.8, tip = [x, t, z];
    f.quad([x - r, y, z + r], [x + r, y, z + r], tip, tip, pine); f.quad([x + r, y, z - r], [x - r, y, z - r], tip, tip, pine);
    f.quad([x + r, y, z + r], [x + r, y, z - r], tip, tip, pine); f.quad([x - r, y, z - r], [x - r, y, z + r], tip, tip, pine);
  }
}

/** The wooded range outside town, past every side but the quay's. A river runs out through it, and so does the railway. */
function range(m: CityBuilder, city: City, grid: (Strip & { kind: string })[][]) {
  const rng = new Rng(city.seed ^ 0x51e2a7), last = grid.length - 1, DEEP = 160, { dock, rail } = city;
  const X0 = city.roadX[0] - ROAD_HALF, X1 = city.roadX[city.roadX.length - 1] + ROAD_HALF, Z0 = city.roadZ[0] - ROAD_HALF, Z1 = city.roadZ[city.roadZ.length - 1] + ROAD_HALF;
  for (const side of [0, 1, 2, 3] as const) {
    if (side === dock.side) continue;
    const onX = side < 2, lo = onX ? X0 : Z0, hi = onX ? X1 : Z1;
    /** t runs along this side and q away from town. */
    const at = (t0: number, q0: number, t1: number, q1: number) => shoreRect(city, side, t0, q0, t1, q1);
    const gaps: [number, number][] = [];
    for (let k = 0; k <= last; k++) {
      const t = side < 2 ? grid[side ? last : 0][k] : grid[k][side === 2 ? 0 : last], [a, b] = onX ? [t.x0, t.x1] : [t.z0, t.z1];
      if (t.kind === 'water') { sheet(m, at(a, 0, b, DEEP), SEA, 40, 8, { tex: 'water' }); gaps.push([a, b]); } else for (const [p, q] of round(a, b, mouth(city, side))) sheet(m, at(p, 1, q, DEEP), 0, 40, 6, TOP);
    }
    // The corner beyond the end of this side, shared with its neighbour unless that is the sea.
    if (onX) for (const [a, b, next] of [[X0 - DEEP, X0, 2], [X1, X1 + DEEP, 3]] as const) if (dock.side !== next) sheet(m, at(a, 0, b, DEEP), 0, 40, 6, TOP);
    if ((rail.axis === 'z') === onX) gaps.push([rail.at - 8, rail.at + 8]);
    const way = mouth(city, side); if (way) gaps.push(way);
    for (const [near, far, tall] of [[2, 40, 14], [36, 92, 26]] as const) {
      for (let t = lo - (onX && dock.side !== 2 ? far : 0), end = hi + (onX && dock.side !== 3 ? far : 0); t < end - 12;) {
        let w = rng.range(34, 58);
        const cut = gaps.filter(([a, b]) => b > t && a < t + w).sort((p, q) => p[0] - q[0])[0];
        if (cut) { if (cut[0] - t < 14) { t = cut[1]; continue; } w = cut[0] - t; }
        const s = at(t, near + rng.range(0, 6), t + w, far), h = rng.range(tall * 0.6, tall), inset = Math.min(s.x1 - s.x0, s.z1 - s.z0) * rng.range(0.26, 0.36);
        const height = surface(m, city.seed, s, h); pines(m, s, height, inset, rng, near < 10 ? 14 : 7);
        t += w - (cut ? 0 : rng.range(2, 8));
      }
    }
  }
}
