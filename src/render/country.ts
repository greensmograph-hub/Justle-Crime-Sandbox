import { relief } from './hillSurface';
import { Rng } from '../core/rng';
import { TERMINAL, type Airport } from '../world/airport';
import { BACK_W } from '../world/backdoors';
import { DOOR_H } from '../world/interior';
import { LIVERY, baggageTrain, cone, fuelTruck, jet, lightPlane, pickup, shuttle, stairTruck, windsock } from './airfield';
import { CURB, ROAD_HALF, SEA, lotFrame, shoreRect, type Block, type City, type Lot, type Strip } from '../world/city';
import { BANK_OUT, BORE, DECK, SPAN_OUT, TUNNEL, bore, crossingOf, inward, shoreOf, type Country, type Crop } from '../world/country';
import { lotHeight } from '../world/city';
import type { Colliders } from '../game/physics';
import { CityBuilder, flatPaint } from './cityKit';
import { CALM } from './water';
import type { MeshBuilder, Paint } from './mesh';
import { Shape } from './shape';
import { letters } from './sights';
import type { Hills } from './hills';
import { sheet } from './terrain';

/** The county outside town: its roads, fields, woods, lake and barns, the hills or the river round it, and the tunnel or bridge at both ends. */
export const countyGrass = 0xd8d8b0;
const GRASS: Paint = { tex: 'grass', scale: 5, color: countyGrass }, DIRT: Paint = { tex: 'plaster', scale: 4, color: 0x84694c }, PLANK: Paint = { tex: 'wood', scale: 2, color: 0xa09080 };
const CROPS: Record<Crop, { ground: Paint; row: Paint; tall: number; wide: number; gap: number }> = {
  corn: { ground: { tex: 'plaster', scale: 4, color: 0x77603e }, row: { tex: 'leaves', scale: 1.6, color: 0xb8c060 }, tall: 1.9, wide: 0.5, gap: 1.7 },
  greens: { ground: { tex: 'plaster', scale: 4, color: 0x6c5236 }, row: { tex: 'leaves', scale: 1, color: 0x78b050 }, tall: 0.35, wide: 0.7, gap: 1.7 },
  hay: { ground: { tex: 'grass', scale: 4, color: 0xe8d078 }, row: { tex: 'grass', scale: 2, color: 0xe8d078 }, tall: 0, wide: 0, gap: 0 },
  soil: { ground: { tex: 'plaster', scale: 4, color: 0x6c5236 }, row: { tex: 'plaster', scale: 2, color: 0x5c4630 }, tall: 0.18, wide: 0.8, gap: 1.7 },
};
/** Tells the shader that this is ground, which it opens over the basement the player is in. The same number as in cityMesh.ts. */
const CUT = 2;
/** How far the hills reach past the last road. */
const DEEP = 110;
/** Half the width of the mouth's frame, and how high the road's ceiling and the whole front are. */
export const FRAME = BORE + 2.2; const CEILING = 4.9, FRONT = 7.4;
/** Half the width of the gap the road leaves in whatever runs along the edge. */
const gapOf = (city: City) => (crossingOf(city) === 'bridge' ? BORE + 0.5 : FRAME);
/** The stretch along a gate's side of town that the crossing needs clear. */
export const mouth = (city: City, side: number): [number, number] | null => { const g = city.country?.gates[0]; return g && g.side === side ? [g.t - gapOf(city), g.t + gapOf(city)] : null; };
/** A stretch from a to b with the mouth of the crossing cut out. */
export const round = (a: number, b: number, gap: [number, number] | null): [number, number][] => (gap && gap[1] > a && gap[0] < b ? ([[a, gap[0]], [gap[1], b]] as [number, number][]).filter(([p, q]) => q - p > 0.1) : [[a, b]]);
/** All the ground the county covers, hills and all. */
export const countyArea = (c: Country): Strip => ({ x0: c.roadX[0] - DEEP, x1: c.roadX[c.roadX.length - 1] + DEEP, z0: c.roadZ[0] - DEEP, z1: c.roadZ[c.roadZ.length - 1] + DEEP });

/** The name of where the road goes, on a green board over it, facing whoever comes to it. */
function nameBoard(m: CityBuilder, city: City, i: 0 | 1, at: (t0: number, q0: number, t1: number, q1: number) => Strip, y: number) {
  const g = city.country!.gates[i], [ix, iz] = inward(g), c = at(0, -0.05, 0, -0.05), f = new Shape(m, c.x0, y - 5.9, c.z0, iz * -1, ix, -ix, -iz, 0, false, false);
  f.box(-3.6, 5.3, 0, 3.6, 6.5, 0.12, flatPaint(0x1c5c3c, 0.25)); f.face(-3.5, 5.4, 3.5, 5.46, 0.13, flatPaint(0xffffff, 0.4)); f.face(-3.5, 6.34, 3.5, 6.4, 0.13, flatPaint(0xffffff, 0.4));
  letters(f, (i ? 'City center' : city.country!.name).toUpperCase(), 0, 5.62, 0.15, 0.6, flatPaint(0xffffff, 0.7));
}
/** One end of a bridge: the deck runs out over the water on piers, between rails and steel frames, until the fog has it. */
function bridge(m: CityBuilder, city: City, i: 0 | 1, road: Paint, walls: Colliders) {
  const g = city.country!.gates[i], grid = i ? city.country! : city, at = (t0: number, q0: number, t1: number, q1: number) => shoreRect(grid, g.side, g.t + t0, q0, g.t + t1, q1);
  const block = (t0: number, q0: number, t1: number, q1: number, y0: number, y1: number, p: Paint) => { const s = at(t0, q0, t1, q1); m.box(s.x0, y0, s.z0, s.x1, y1, s.z1, p); if (y0 === SEA) m.water?.solid(s.x0, s.z0, s.x1, s.z1); };
  const stop = (t0: number, q0: number, t1: number, q1: number, y1: number) => { const s = at(t0, q0, t1, q1); walls.add(s.x0, s.z0, s.x1, s.z1, 0, y1); };
  const stone: Paint = { tex: 'panel', scale: 3, color: 0xb8b2a6 }, steel: Paint = { tex: 'steel', color: 0x9a5a3c, scale: 3 }, lamp = flatPaint(0xffc070, 1), H = BORE;
  sheet(m, at(-H, 0, H, SPAN_OUT), 0, 12, 5, road);
  for (let q = 1; q < SPAN_OUT - 4; q += 7) block(-0.08, q, 0.08, q + 3.4, 0, 0.015, flatPaint(0xc8a840));
  // In short pieces, as the fog is worked out at the corners of each one.
  for (let q = 0; q < SPAN_OUT; q += 12) {
    const to = Math.min(SPAN_OUT, q + 12);
    for (const e of [-1, 1]) {
      const side = (a: number, b: number, q0: number, q1: number, y0: number, y1: number, p: Paint) => block(e < 0 ? -b : a, q0, e < 0 ? -a : b, q1, y0, y1, p);
      side(H, H + 0.45, q, to, -0.9, 0.3, stone); for (const y of [0.7, 1.1]) side(H + 0.15, H + 0.3, q, to, y, y + 0.1, steel);
      for (let p = q + 1; p < to; p += 4) side(H + 0.16, H + 0.3, p, p + 0.14, 0.3, 1.1, steel);
      side(H + 0.5, H + 0.9, q + 5, q + 6.6, SEA, -0.1, stone);
    }
  }
  // A frame over the road every so often, with a lamp on each leg.
  for (let q = 0; q < SPAN_OUT - 4; q += q ? 30 : 34) {
    for (const e of [-1, 1]) { block(e * (H + 0.25) - 0.25, q, e * (H + 0.25) + 0.25, q + 0.6, SEA, 7.3, steel); block(e * (H - 0.08) - 0.1, q + 0.15, e * (H - 0.08) + 0.1, q + 0.45, 4.6, 4.9, lamp); const l = at(e * H, q + 0.3, e * H, q + 0.3); m.water?.light(l.x0, 4.75, l.z0, 0xffc070); }
    block(-H - 0.5, q, H + 0.5, q + 0.6, 6.7, 7.3, steel);
  }
  nameBoard(m, city, i, at, 5.9);
  // Rails hold whoever is on the deck. The far end is further out than anybody gets before the screen fades.
  for (const e of [-1, 1]) stop(e < 0 ? -H - 0.9 : H, 0, e < 0 ? -H : H + 0.9, DECK + 1, 2);
  stop(-H, DECK, H, DECK + 1, 3);
}
/** What the police put across a bridge while they are after the player, where its road can be travelled no further. */
export function roadblock(m: CityBuilder, city: City, i: 0 | 1) {
  const g = city.country!.gates[i], grid = i ? city.country! : city, block = (t0: number, t1: number, y0: number, y1: number, p: Paint) => { const s = shoreRect(grid, g.side, g.t + t0, DECK - 0.4, g.t + t1, DECK); m.box(s.x0, y0, s.z0, s.x1, y1, s.z1, p); };
  block(-BORE, BORE, 0.6, 1.1, { tex: 'hazard', scale: 0.6 }); for (const t of [-BORE + 0.6, -1.5, 1.5, BORE - 0.6]) { block(t - 0.08, t + 0.08, 0, 0.6, flatPaint(0x303030)); block(t - 0.12, t + 0.12, 1.1, 1.35, flatPaint(t < 0 ? 0xe03020 : 0x3060e0, 1)); }
}

/** One end of the crossing. A tunnel has a concrete front, two lit walls and a road that goes off into the dark. */
export function crossing(m: CityBuilder, city: City, i: 0 | 1, road: Paint, walls: Colliders) { (crossingOf(city) === 'bridge' ? bridge : tunnel)(m, city, i, road, walls); }
function tunnel(m: CityBuilder, city: City, i: 0 | 1, road: Paint, walls: Colliders) {
  const g = city.country!.gates[i], grid = i ? city.country! : city, at = (t0: number, q0: number, t1: number, q1: number) => shoreRect(grid, g.side, g.t + t0, q0, g.t + t1, q1);
  const block = (t0: number, q0: number, t1: number, q1: number, y0: number, y1: number, p: Paint, solid = true) => { const s = at(t0, q0, t1, q1); m.box(s.x0, y0, s.z0, s.x1, y1, s.z1, p); if (solid) walls.add(s.x0, s.z0, s.x1, s.z1, y0 < 0 ? 0 : y0, Math.max(y1, 60)); };
  const stone: Paint = { tex: 'panel', scale: 3, color: 0xb8b2a6 }, tile: Paint = { tex: 'tiles', scale: 1.6, color: 0xd8d4c0 }, lamp = flatPaint(0xffc070, 1), s = bore(city, i); sheet(m, s, 0, 24, 5, road);
  for (const e of [-1, 1]) {
    const [a, b] = e < 0 ? [-FRAME, -BORE] : [BORE, FRAME], [p, q] = e < 0 ? [-BORE, -BORE + 0.05] : [BORE - 0.05, BORE];
    block(a, 0, b, TUNNEL + 0.6, SEA, FRONT, stone); block(p, 0.5, q, TUNNEL, 0, 3, tile, false); for (let d = 1.2; d < TUNNEL - 2; d += 2.8) block(e < 0 ? p : p - 0.06, d, e < 0 ? q + 0.06 : q, d + 1.3, 3.3, 3.5, lamp, false);
  }
  block(-BORE, 0, BORE, TUNNEL + 0.6, CEILING, FRONT, stone, false); block(-BORE, TUNNEL, BORE, TUNNEL + 0.6, SEA, CEILING, flatPaint(0x050506)); block(-FRAME - 0.3, -0.35, FRAME + 0.3, 0, FRONT - 0.5, FRONT + 0.3, stone, false);
  if (!m.dry) {
    // Keep the lintel visible. Start the turf on top of the sealed roof,
    // with no vertex inside the bore. The bank runs down behind the back wall.
    const [ux, uz] = inward(g), origin = at(0, 0, 0, 0);
    const a = new Shape(m, origin.x0, 0, origin.z0, -uz, ux, -ux, -uz, 0, false, false);
    const grass: Paint = { tex: 'grass', scale: 5, color: 0xdbe2b4 };
    const end = TUNNEL + .6;
    if (!i) sheet(m, at(-FRAME, end, FRAME, 160), 0, 24, 5, grass);
    const depths = [1, 5, 10, end, 18, 22, 27, 32, 37];
    const rng = new Rng(city.seed ^ 0x5f1c), shift = rng.range(-500, 500);
    const rows = depths.map(d => Array.from({length: 7}, (_, k) => {
      const u = (k - 3) / 3, t = u * FRAME;
      const n = relief(origin.x0 + ux*d - uz*t + shift, origin.z0 + uz*d + ux*t);
      const ridge = Math.min(1,(d-1)/10) * (1-u*u) * (3.4 + 1.3*n);
      const y = d <= end ? FRONT + ridge : (FRONT + ridge) * (1-u*u) * (37-d)/(37-end);
      return [t,y,-d];
    }));
    for (let k = 1; k < rows.length; k++) {
      const p = rows[k-1], q = rows[k];
      // Point both corner diagonals up the bank. Otherwise the last
      // triangle at the lip would lie flat on the concrete roof.
      for (let j = 0; j < 6; j++) {
        if (k === 1 && j === 5) a.quad(p[j+1], q[j+1], q[j], p[j], grass);
        else a.quad(p[j], p[j+1], q[j+1], q[j], grass);
      }
      if (depths[k-1] === end) {
        a.quad(p[0], q[0], q[0], [-FRAME,0,-end], stone);
        a.quad(p[6], [FRAME,0,-end], [FRAME,0,-end], q[6], stone);
      }
    }
  }
  // The name over the mouth, and stripes on both posts.
  nameBoard(m, city, i, at, 5.9);
  const [ix, iz] = inward(g), c = at(0, -0.05, 0, -0.05), f = new Shape(m, c.x0, 0, c.z0, iz * -1, ix, -ix, -iz, 0, false, false);
  for (const e of [-1, 1]) f.box(e * (BORE + 0.35) - 0.3, 0, 0, e * (BORE + 0.35) + 0.3, 2.4, 0.1, { tex: 'hazard', scale: 0.6 });
}

/** The roads out there, the grass past the last of them and the hills all round. */
export function county(m: CityBuilder, marks: MeshBuilder, city: City, road: Paint, walls: Colliders, hills: Hills) {
  const c = city.country!, rng = new Rng(city.seed ^ 0x2be411), H = ROAD_HALF, X = c.roadX, Z = c.roadZ, line = (x0: number, z0: number, x1: number, z1: number) => marks.quad([x0, 0.02, z1], [x1 - x0, 0, 0], [0, 0, z0 - z1], 1, 1, { tex: 'line', color: 0xf0d060 });
  for (const z of Z) { sheet(m, { x0: X[0] - H, x1: X[X.length - 1] + H, z0: z - H, z1: z + H }, 0, 24, 5, road); for (let i = 1; i < X.length; i++) for (let x = X[i - 1] + 8; x < X[i] - 8; x += 7) line(x, z - 0.08, x + 3.4, z + 0.08); }
  for (const x of X) for (let j = 1; j < Z.length; j++) { sheet(m, { x0: x - H, x1: x + H, z0: Z[j - 1] + H, z1: Z[j] - H }, 0, 24, 5, road); for (let z = Z[j - 1] + 8; z < Z[j] - 8; z += 7) line(x - 0.08, z, x + 0.08, z + 3.4); }
  // Dark earth just under all of it, or the sky shows through the seams. Not under the lake, which lies lower.
  const wet = city.blocks.find(b => b.kind === 'lake'); for (const s of around({ x0: X[0] - H, x1: X[X.length - 1] + H, z0: Z[0] - H, z1: Z[Z.length - 1] + H }, wet ? [wet] : [])) sheet(m, s, -0.08, 40, 8, { tex: 'asphalt', color: 0x74746c, tint: CUT });
  const gate = c.gates[1], wet_ = crossingOf(city) === 'bridge';
  for (const side of [0, 1, 2, 3] as const) {
    const onX = side < 2, lo = (onX ? X[0] : Z[0]) - H, hi = (onX ? X[X.length - 1] : Z[Z.length - 1]) + H, gap: [number, number] | null = side === gate.side ? [gate.t - gapOf(city), gate.t + gapOf(city)] : null, far = onX ? DEEP : 0;
    // How far past each end of this side the grass and hills go: nowhere over the river, which is the whole west side.
    const west = wet_ && onX ? 0 : 1;
    if (wet_ && side === 2) {
      const q = shoreRect(c, side, lo - SPAN_OUT, BANK_OUT, hi + SPAN_OUT, SPAN_OUT); m.water?.add(q, CALM);
      for (const [a, b] of round(lo, hi, gap)) { sheet(m, shoreRect(c, side, a, 0, b, BANK_OUT), 0, 40, 6, GRASS); const s = shoreRect(c, side, a, BANK_OUT, b, BANK_OUT + 1); m.water?.solid(s.x0, s.z0, s.x1, s.z1); m.box(s.x0, SEA, s.z0, s.x1, 1, s.z1, { tex: 'panel', scale: 3, color: 0xb0aca4 }); walls.add(s.x0, s.z0, s.x1, s.z1, 0, 2); }
      continue;
    }
    // Under the tunnel's front there is no grass, or it would lie on the road.
    for (const [a, b] of round(lo - far * west, hi + far, gap)) sheet(m, shoreRect(c, side, a, 0, b, DEEP), 0, 40, 6, GRASS); if (gap) sheet(m, shoreRect(c, side, gap[0], TUNNEL + 0.6, gap[1], DEEP), 0, 40, 6, GRASS);
    for (const [a, b] of round(lo - 5, hi + 5, gap)) {
      const s = shoreRect(c, side, a, 4, b, 5); walls.add(s.x0, s.z0, s.x1, s.z1, 0, 60);
      for (let t = a; t < b - 1; t += 3) { const p = shoreRect(c, side, t, 4, t + 0.16, 4.16), r = shoreRect(c, side, t, 4.05, Math.min(b, t + 3), 4.12); m.box(p.x0, 0, p.z0, p.x1, 1.15, p.z1, PLANK); for (const y of [0.45, 0.9]) m.box(r.x0, y, r.z0, r.x1, y + 0.13, r.z1, PLANK); }
    }
    if (m.dry) continue;
    for (const [near, deep, tall] of [[6, 46, 13], [40, 100, 28]] as const) for (const [a, b] of round(lo - (onX ? deep * west : 0), hi + (onX ? deep : 0), gap && [gap[0] - 0.4, gap[1] + 0.4])) for (let t = a; t < b - 6;) {
      let w = Math.min(b - t, rng.range(36, 60)); if (b - t - w < 14) w = b - t; const s = shoreRect(c, side, t, near + rng.range(0, 3), t + w, deep), h = rng.range(tall * 0.6, tall), inset = Math.min(s.x1 - s.x0, s.z1 - s.z0) * rng.range(0.26, 0.36); hills.add(s, h, inset, rng, near < 10 ? 18 : 9); t += w - (b - t - w < 1 ? 0 : rng.range(1, 5));
    }
  }
}

/** Cuts pieces out of a rectangle and gives back what is left of it, as rectangles that never overlap. */
function around(s: Strip, holes: Strip[]): Strip[] {
  let out = [s]; for (const h of holes) out = out.flatMap(q => {
    const x0 = Math.max(q.x0, h.x0), x1 = Math.min(q.x1, h.x1), z0 = Math.max(q.z0, h.z0), z1 = Math.min(q.z1, h.z1); if (x1 <= x0 || z1 <= z0) return [q];
    return [{ ...q, z1: z0 }, { ...q, z0: z1 }, { x0: q.x0, x1: x0, z0, z1 }, { x0: x1, x1: q.x1, z0, z1 }].filter(r => r.x1 - r.x0 > 0.01 && r.z1 - r.z0 > 0.01);
  });
  return out;
}
/** A block with no pavement: a farm, a wood or the lake. */
export function wild(m: CityBuilder, city: City, b: Block, walls: Colliders) {
  const c = city.country!, rng = new Rng(city.seed + b.id * 733), flat = (s: Strip, p: Paint, y = CURB) => sheet(m, s, y, 40, p.scale ?? 4, { ...p, tint: CUT }), edge: Paint = { tex: 'plaster', scale: 3, color: 0x7a6444 };
  for (const [p, e] of [[[b.x1, 0, b.z0], [b.x0 - b.x1, 0, 0]], [[b.x0, 0, b.z1], [b.x1 - b.x0, 0, 0]], [[b.x0, 0, b.z0], [0, 0, b.z1 - b.z0]], [[b.x1, 0, b.z1], [0, 0, b.z0 - b.z1]]] as [number[], number[]][]) m.quad(p as [number, number, number], e as [number, number, number], [0, CURB, 0], 20, 0.1, edge, 0.8);
  if (b.kind === 'lake') {
    for (const p of shoreOf(b, c.lake)) m.flat(p, CURB, GRASS); m.water?.shape(c.lake, CALM);
    const mx = (b.x0 + b.x1) / 2, mz = (b.z0 + b.z1) / 2; c.lake.forEach((p, i) => { const q = c.lake[(i + 1) % c.lake.length], long = Math.hypot(q[0] - p[0], q[1] - p[1]), out = (q[1] - p[1]) * (mx - p[0]) - (q[0] - p[0]) * (mz - p[1]) > 0, [s, e] = out ? [q, p] : [p, q]; m.quad([s[0], SEA, s[1]], [e[0] - s[0], 0, e[1] - s[1]], [0, CURB - SEA, 0], long / 3, 0.6, DIRT, 0.75); });
    const j = c.jetty; m.box(j.x0, CURB - 0.15, j.z0, j.x1, CURB + 0.02, j.z1, PLANK); for (let z = j.z0 + 3; z < j.z1; z += 4) for (const x of [j.x0 + 0.1, j.x1 - 0.1]) { m.box(x - 0.09, SEA, z - 0.09, x + 0.09, 0.7, z + 0.09, PLANK); m.water?.solid(x - 0.09, z - 0.09, x + 0.09, z + 0.09); }
    return;
  }
  if (c.airport?.block === b.id) { airfield(m, c.airport, b, walls); return; }
  const farm = c.farms.find(f => f.block === b.id); if (!farm) { flat(b, { ...GRASS, color: 0x98a070 }); return; }
  for (const s of around(b, [...farm.dirt, ...farm.fields])) flat(s, GRASS); for (const s of farm.dirt) flat(s, DIRT);
  for (const s of farm.fields) {
    const k = CROPS[s.crop]; flat(s, k.ground); if (s.crop === 'hay') { // round bales, left where they fell
      const f = new Shape(m, 0, CURB, 0, 1, 0, 0, 1, 0, false, false); for (let n = Math.round(((s.x1 - s.x0) * (s.z1 - s.z0)) / 260); n > 0; n--) { const x = rng.range(s.x0 + 2, s.x1 - 2), z = rng.range(s.z0 + 2, s.z1 - 2); f.tube(x - 0.75, 0.8, z, x + 0.75, 0.8, z, 0.8, { tex: 'cloth', scale: 1, color: 0xd8b860 }, 0.8, 10, true); walls.add(x - 0.75, z - 0.7, x + 0.75, z + 0.7, 0, CURB + 1.5); }
      continue;
    }
    // Rows from end to end. Corn is two leaning sheets, so that it reads from the side and from above.
    for (let x = s.x0 + k.gap / 2; x < s.x1; x += k.gap) { const z0 = s.z0 + 0.4, d = s.z1 - s.z0 - 0.8; if (k.tall < 1) { m.box(x - k.wide / 2, CURB, z0, x + k.wide / 2, CURB + k.tall, z0 + d, k.row); continue; }
      for (const e of [-1, 1]) for (const back of [false, true]) { const p: [number, number, number] = [x + (e * k.wide) / 2, CURB, back ? z0 + d : z0]; m.quad(p, [0, 0, back ? -d : d], [-e * 0.15, k.tall, 0], d / 1.6, 1, k.row, back ? 0.82 : 0.95); } }
  }
  if (farm.silo) { const { x, z } = farm.silo, f = new Shape(m, 0, CURB, 0, 1, 0, 0, 1, 0, false, false), tin: Paint = { tex: 'metal', scale: 2, color: 0xc8ccd0 }; f.lathe(x, z, [[2.1, 0], [2.1, 9], [1.7, 10], [0.9, 10.7], [0, 11]], tin, 14); walls.add(x - 1.8, z - 1.8, x + 1.8, z + 1.8, 0, 11); }
}

/** The high roof of a barn: the walls go on up past the flat roof below, which is the floor of the hayloft, to a gable from front to back. */
export function barnTop(m: MeshBuilder, l: Lot, walls: Colliders | null, color: number, lite: boolean) {
  const f = lotFrame(l), [ox, oz] = f.at(0, 0), a = new Shape(m, ox, lotHeight(l), oz, f.rx, f.rz, -f.nx, -f.nz, 0, lite, false), { w, d } = f, up = 2.6, top = up + w * 0.26, board: Paint = { tex: 'siding', scale: 3, color }, tin: Paint = { tex: 'metal', scale: 2.4, color: 0x7c8488 }, trim = flatPaint(0xe8e4d8), c = w / 2, T = 0.12;
  // The Shape's front is the front of the lot, and the building runs back from it along -z.
  for (const [x0, x1] of [[0, T], [w - T, w]]) a.box(x0, -0.02, -d, x1, up, 0, board); for (const z of [0, -d + T]) {
    a.box(0, -0.02, z - T, w, up, z, board); a.quad([0, up, z], [w, up, z], [c, top, z], [c, top, z], board); a.quad([w, up, z - T], [0, up, z - T], [c, top, z - T], [c, top, z - T], board);
  }
  for (const s of [-1, 1]) { const e = c + s * (c + 0.5), y = up - 0.5 * 0.52, z0 = 0.45, z1 = -d - 0.45, P = (x: number, h: number, z: number): [number, number, number] => [x, h, z]; const [n, r] = s > 0 ? [z0, z1] : [z1, z0];
    a.quad(P(e, y + 0.1, n), P(e, y + 0.1, r), P(c, top + 0.12, r), P(c, top + 0.12, n), tin); a.quad(P(e, y, r), P(e, y, n), P(c, top, n), P(c, top, r), { ...PLANK, color: 0x806c54 }); }
  a.box(c - 1.1, 0.3, 0, c + 1.1, 2.4, 0.06, trim); a.box(c - 0.95, 0.45, 0.02, c + 0.95, 2.25, 0.09, { tex: 'wood', scale: 2, color: 0x8a5a44 }); a.tube(c, top - 0.35, 0, c, top - 0.35, 1.5, 0.09, PLANK, 0.09, 4);
  if (!walls) return; const H = lotHeight(l), solid = (u0: number, v0: number, u1: number, v1: number) => { const [x0, z0] = f.at(u0, v0), [x1, z1] = f.at(u1, v1); walls.add(x0, z0, x1, z1, H, H + up); }; solid(0, 0, T, d); solid(w - T, 0, w, d); solid(0, 0, w, T); solid(0, d - T, w, d);
}

/** The airfield: the terminal, a fence whose one gate is the terminal's back door, a tower, a hangar, a runway, and everything that stands about on the apron. */
function airfield(m: CityBuilder, a: Airport, b: Block, walls: Colliders) {
  const flat = (s: Strip, p: Paint, y = CURB) => sheet(m, s, y, 40, p.scale ?? 4, { ...p, tint: CUT }), tarmac: Paint = { tex: 'asphalt', scale: 5, color: 0xa8a8a4 }, wall: Paint = { tex: 'panel', scale: 3, color: 0xc8c4b8 }, tin: Paint = { tex: 'metal', scale: 2.4, color: 0x8c969c }, glass = flatPaint(0x9ac8d8, 0.35), white = flatPaint(0xe8e8e0), red = flatPaint(0xb83c30), yellow = flatPaint(0xf0d060);
  const solid = (s: Strip, y0: number, y1: number, p: Paint, stop = true) => { m.box(s.x0, y0, s.z0, s.x1, y1, s.z1, p); if (stop) walls.add(s.x0, s.z0, s.x1, s.z1, 0, y1); };
  const t = a.terminal, s = a.airside, h = a.hangar, at = (u: number, v: number): [number, number] => [b.x0 + u, b.z0 + v];
  // Paving: the forecourt, the freight apron, the apron from the terminal to the hangar, and the runway, with grass round them.
  const paved = [a.freight, a.runway, { x0: t.x0 - 4, x1: b.x0 + 52, z0: b.z0, z1: t.z0 }, { x0: t.x0, x1: h.x0 - 4, z0: s.z0, z1: a.runway.z0 }, { x0: h.x0 - 4, x1: h.x1 + 2, z0: s.z0, z1: h.z1 }];
  for (const q of around(b, [...paved, t])) flat(q, { ...GRASS, color: 0xa8b080 }); for (const q of paved) flat(q, tarmac);
  for (let x = a.runway.x0 + 3; x < a.runway.x1 - 5; x += 9) { const z = (a.runway.z0 + a.runway.z1) / 2; m.box(x, CURB, z - 0.2, x + 4, CURB + 0.02, z + 0.2, white); }
  for (const [x0, z0, x1, z1] of [[a.freight.x0, a.freight.z0, a.freight.x1, a.freight.z0 + 0.2], [a.freight.x0, a.freight.z1 - 0.2, a.freight.x1, a.freight.z1], [a.freight.x0, a.freight.z0, a.freight.x0 + 0.2, a.freight.z1]]) m.box(x0, CURB, z0, x1, CURB + 0.02, z1, yellow);
  terminalShell(m, t);
  // Chain link posts and two rails round the airside. Along the north side it runs into the terminal at both ends.
  const run = (x0: number, z0: number, x1: number, z1: number) => { const along = x1 - x0 > z1 - z0, len = along ? x1 - x0 : z1 - z0; for (let d = 0; d < len; d += 3) m.box(along ? x0 + d : x0, CURB, along ? z0 : z0 + d, (along ? x0 + d : x0) + 0.12, CURB + 2.3, (along ? z0 : z0 + d) + 0.12, tin); for (const y of [0.5, 1.4, 2.2]) m.box(x0, CURB + y, z0, along ? x1 : x0 + 0.06, CURB + y + 0.06, along ? z0 + 0.06 : z1, tin); walls.add(x0, z0, along ? x1 : x0 + 0.15, along ? z0 + 0.15 : z1, 0, CURB + 2.3); };
  run(s.x0, s.z0, t.x0, s.z0); run(t.x1, s.z0, s.x1, s.z0); run(s.x0, s.z1, s.x1, s.z1); run(s.x0, s.z0, s.x0, s.z1); run(s.x1, s.z0, s.x1, s.z1);
  // The tower, with a dish and a beacon on top, and the open hangar.
  const w = a.tower; solid(w, CURB, 11, wall); solid({ x0: w.x0 - 0.8, x1: w.x1 + 0.8, z0: w.z0 - 0.8, z1: w.z1 + 0.8 }, 11, 13, glass, false); solid({ x0: w.x0 - 1, x1: w.x1 + 1, z0: w.z0 - 1, z1: w.z1 + 1 }, 13, 13.4, tin, false);
  { const f = new Shape(m, (w.x0 + w.x1) / 2, 0, (w.z0 + w.z1) / 2, 1, 0, 0, 1, 0, false, false); f.tube(0, 13.4, 0, 0, 16, 0, 0.08, tin, 0.04, 6); f.tube(-0.9, 14, 0.9, -0.9, 14.1, 1.05, 0.7, white, 0.75, 10, true); f.blob(0, 16.1, 0, 0.18, 0.18, 0.18, flatPaint(0xff3020, 1), 1, 0, 6, 4); }
  for (const q of [{ ...h, x1: h.x0 + 0.3 }, { ...h, x0: h.x1 - 0.3 }, { ...h, z0: h.z1 - 0.3 }]) solid(q, CURB, 6, tin); solid(h, 6, 6.3, tin, false);
  for (let x = h.x0 + 6; x < h.x1 - 2; x += 6) m.box(x - 0.6, 5.85, (h.z0 + h.z1) / 2 - 0.2, x + 0.6, 6, (h.z0 + h.z1) / 2 + 0.2, flatPaint(0xfff0c8, 1));
  // Posts with cameras on them, watching the gate and the freight.
  for (const [x, z] of [[a.gate.x1 + 2.2, s.z0 + 0.4], [a.freight.x0 - 0.6, a.freight.z0 + 1], [s.x0 + 1, s.z1 - 1]]) { solid({ x0: x - 0.08, x1: x + 0.08, z0: z - 0.08, z1: z + 0.08 }, CURB, 4.5, tin); m.box(x - 0.2, 4.5, z - 0.35, x + 0.2, 4.75, z + 0.2, white); m.box(x - 0.08, 4.55, z - 0.4, x + 0.08, 4.68, z - 0.35, red); }
  // Jets: one in the hangar with steps up to its door, one out on the apron. A light plane waits by the runway.
  jet(m, walls, (h.x0 + h.x1) / 2, (h.z0 + h.z1) / 2 - 0.2, Math.PI, LIVERY, true);
  jet(m, walls, ...at(44, 47.5), Math.PI, { ...LIVERY, belly: 0x6a1f28, stripe: 0xb8bcc4 }, false);
  lightPlane(m, walls, a.runway.x0 + 12, a.runway.z0 + 4);
  // Out on the apron: a tug and its carts of cases by the terminal, a fuel truck, a power cart, cones and chocks, and lines to taxi along.
  baggageTrain(m, walls, ...at(22, 40.3), new Rng(b.id * 911 + 5));
  fuelTruck(m, walls, ...at(20, 51));
  stairTruck(m, walls, ...at(52, 39));
  pickup(m, walls, ...at(15, 56), 0xf0d040);
  { const [x, z] = at(50.5, 49); solid({ x0: x - 0.7, x1: x + 0.7, z0: z - 0.5, z1: z + 0.5 }, CURB + 0.25, CURB + 1.1, flatPaint(0xe8b020)); for (const e of [-0.5, 0.5]) for (const f of [-0.5, 0.5]) m.box(x + e - 0.15, CURB, z + f - 0.1, x + e + 0.15, CURB + 0.3, z + f + 0.1, flatPaint(0x18181a)); }
  for (const [u, v] of [[36.4, 42], [51.6, 42], [36.4, 55], [51.6, 55], [33, 36.4], [27, 36.4], [23.5, 53.5], [16.5, 49]]) cone(m, ...at(u, v));
  for (const [u0, v0, u1, v1] of [[29.9, 35, 30.1, 41], [30, 40.9, 36, 41.1], [44 - 0.08, 56, 44 + 0.08, a.runway.z0 - b.z0]] as const) m.box(b.x0 + u0, CURB, b.z0 + v0, b.x0 + u1, CURB + 0.015, b.z0 + v1, yellow);
  // Windsocks by the runway and the forecourt.
  windsock(m, walls, ...at(60, a.runway.z0 - b.z0 - 3)); windsock(m, walls, ...at(5, 16));
  // Drums and crates in the corners, and benches and a shuttle van out front.
  for (const [u, v] of [[6.2, 36], [7, 36.2], [6.4, 37], [55, 57]]) { const [x, z] = at(u, v); new Shape(m, x, CURB, z).can(0, 0, 0.32, 0, 0.9, flatPaint(0x2c5c8c), tin); walls.add(x - 0.32, z - 0.32, x + 0.32, z + 0.32, 0, 1.1); }
  for (const u of [12, 27]) { const [x, z] = at(u, 13.2); solid({ x0: x - 1, x1: x + 1, z0: z - 0.25, z1: z + 0.25 }, CURB + 0.35, CURB + 0.45, PLANK); m.box(x - 0.9, CURB, z - 0.15, x - 0.8, CURB + 0.35, z + 0.15, tin); m.box(x + 0.8, CURB, z - 0.15, x + 0.9, CURB + 0.35, z + 0.15, tin); }
  shuttle(m, walls, ...at(13, 7));
}

/** The terminal from outside: four thin walls with its windows and doors left open, a flat roof, an awning and its signs. */
function terminalShell(m: CityBuilder, t: Strip) {
  const T = TERMINAL, wall: Paint = { tex: 'panel', scale: 3, color: 0xc8c4b8 }, tin: Paint = { tex: 'metal', scale: 2.4, color: 0x8c969c }, trim = flatPaint(0x22345c), TOP = 4.6, D = 0.06;
  // `u` runs from the east end westward, as inside.
  const X = (u: number) => t.x1 - u, part = (u0: number, u1: number, y0: number, y1: number, z0: number, z1: number, p: Paint) => m.box(X(u1), y0, z0, X(u0), y1, z1, p);
  const side = (z0: number, z1: number, holes: (readonly [number, number, number, number])[]) => {
    let u = 0; for (const [a, b, y0, y1] of holes) { if (a > u) part(u, a, CURB, TOP, z0, z1, wall); if (y0 > CURB) part(a, b, CURB, y0, z0, z1, wall); part(a, b, y1, TOP, z0, z1, wall); u = b; } part(u, T.w, CURB, TOP, z0, z1, wall);
  };
  const door = (u: number, w: number) => [u - w / 2, u + w / 2, CURB, CURB + DOOR_H] as const;
  const front = [...T.panes.map(([a, b]) => [a, b, CURB + T.sill, CURB + T.head] as const), door(T.front, 1.2)].sort((p, q) => p[0] - q[0]);
  side(t.z0, t.z0 + D, front); side(t.z1 - D, t.z1, [door(T.gate, BACK_W)]);
  m.box(t.x0, CURB, t.z0 + D, t.x0 + D, TOP, t.z1 - D, wall); m.box(t.x1 - D, CURB, t.z0 + D, t.x1, TOP, t.z1 - D, wall);
  // The roof and its lip, with the air plant on top.
  m.box(t.x0 - 0.3, TOP, t.z0 - 0.3, t.x1 + 0.3, TOP + 0.3, t.z1 + 0.3, tin);
  for (const [u, v] of [[5, 6], [19, 11]]) part(u, u + 3, TOP + 0.3, TOP + 1.1, t.z0 + v, t.z0 + v + 2, tin);
  // Frames and posts between the windows, seen from the road.
  for (const [a, b] of T.panes) for (const [u0, u1, y0, y1] of [[a - 0.08, b + 0.08, CURB + T.head, CURB + T.head + 0.1], [a - 0.08, b + 0.08, CURB + T.sill - 0.1, CURB + T.sill]] as const) part(u0, u1, y0, y1, t.z0 - 0.05, t.z0, trim);
  part(0, T.w, 3.05, 3.2, t.z0 - 1.8, t.z0, trim); for (const u of [1, 9, 19, 27]) part(u, u + 0.14, CURB, 3.05, t.z0 - 1.7, t.z0 - 1.56, tin);
  // Stripes either side of the gate, and the signs.
  for (const e of [-1, 1]) part(T.gate + e * 0.75 - 0.1, T.gate + e * 0.75 + 0.1, CURB, 2.6, t.z1, t.z1 + 0.04, { tex: 'hazard', scale: 0.6 });
  const f = new Shape(m, (t.x0 + t.x1) / 2, 0, t.z0, -1, 0, 0, -1, 0, false, false); f.box(-6, 3.55, 0, 6, 4.35, 0.08, trim); letters(f, 'COUNTY AIRFIELD', 0, 3.7, 0.1, 0.55, flatPaint(0xffffff, 0.7));
  const g = new Shape(m, X(T.gate), 0, t.z1, 1, 0, 0, 1, 0, false, false); g.box(-1.2, 2.5, 0, 1.2, 3.1, 0.08, trim); letters(g, 'GATE 1', 0, 2.62, 0.1, 0.36, flatPaint(0xffffff, 0.7));
}
