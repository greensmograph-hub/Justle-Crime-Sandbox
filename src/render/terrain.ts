import { Rng } from '../core/rng';
import { ROAD_HALF, SEA, shoreRect, type Block, type City, type Strip } from '../world/city';
import { mouth, round } from './country';
import type { CityBuilder } from './cityKit';
import type { Colliders } from '../game/physics';
import type { Paint } from './mesh';
import { Shape } from './shape';

/** Water, hillside and bridges, for the maps that have them. */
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

/** Roads and yards where there is land, water and banks where there isn't, and the outer sea wall. */
export function ground(m: CityBuilder, city: City, walls: Colliders, road: Paint) {
  const grid = tiles(city), { dock } = city;
  const wall = (s: Strip, y: number) => { m.box(s.x0, SEA, s.z0, s.x1, y, s.z1, QUAY); walls.add(s.x0, s.z0, s.x1, s.z1, 0, 2); };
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
        if (!(i % 2 && j % 2)) mound(m, t, 2.6, Math.min(t.x1 - t.x0, t.z1 - t.z0) * 0.3);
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
  mound(m, b, h, inset);
  const top = { x0: b.x0 + inset, x1: b.x1 - inset, z0: b.z0 + inset, z1: b.z1 - inset };
  for (let n = rng.int(1, 3); n > 0; n--) {
    const w = rng.range(5, 8), d = rng.range(5, 7), x = rng.range(top.x0 + 1, top.x1 - w - 1), z = rng.range(top.z0 + 1, top.z1 - d - 1), tall = rng.range(3.5, 7);
    m.box(x, h, z, x + w, h + tall, z + d, { tex: 'sidingWin', scale: 3, color: rng.pick([0xd8c8b0, 0xa8b8c0, 0xc09080]) }, { tex: 'roof' });
  }
  pines(m, b, h, inset, rng, 16);
}
export function pines(m: CityBuilder, b: Strip, h: number, inset: number, rng: Rng, count: number) {
  const f = new Shape(m, 0, 0, 0, 1, 0, 0, 1, 0, false, false), pine: Paint = { tex: 'leaves', scale: 2, color: 0x6a8a60 };
  for (let n = 0; n < count; n++) {
    // Up one of the four slopes, at the height the slope has there.
    const side = rng.int(0, 3), up = rng.range(0.1, 0.85), along = rng.range(0.12, 0.88), g = inset * up;
    const x = side < 2 ? b.x0 + (b.x1 - b.x0) * along : side === 2 ? b.x0 + g : b.x1 - g, z = side > 1 ? b.z0 + (b.z1 - b.z0) * along : side === 0 ? b.z0 + g : b.z1 - g;
    const y = 1.6 + (h - 1.6) * up - 0.4, r = rng.range(1, 1.9), t = y + r * 2.8, tip = [x, t, z];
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
        mound(m, s, h, inset); pines(m, s, h, inset, rng, near < 10 ? 14 : 7);
        t += w - (cut ? 0 : rng.range(2, 8));
      }
    }
  }
}
