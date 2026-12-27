import { Rng } from '../core/rng';
import type { Good } from '../sim/corners';
import { backDoorsOf } from './backdoors';
import { ROAD_HALF, SIDEWALK, baysIn, blockAt, entryU, lotFrame, type Block, type City, type Lot } from './city';
import { shopDoor } from './fixtures';
import type { Doing } from './variety';

/**
 * Where the extras go that make the block round a corner look like what sells there: tents and rusted cars, a park jam and
 * tuner cars, street vendors. Laid out from the city's seed alone, so it comes out the same after loading. Nothing stands
 * on a road, in an alley or across a door or driveway, and on the pavement it all keeps to the kerb or the walls, which
 * leaves the middle, where people walk, clear. Each piece has the level (see sim/scenes.ts) at which it turns up.
 */
export type ExtraKind = 'wreck' | 'tuner' | 'show' | 'tent' | 'tarp' | 'trash' | 'barrel' | 'boombox' | 'mat' | 'rack' | 'cds' | 'oils' | 'truck' | 'dj' | 'table' | 'crate' | 'chair';
/** Width across the front, depth, and whether people and cars bump into it. */
export const SIZES: Record<ExtraKind, [w: number, d: number, solid: boolean]> = {
  wreck: [1.9, 4.6, true], tuner: [1.9, 4.4, true], show: [1.9, 4.4, true], tent: [2.1, 1.9, true], tarp: [1.7, 0.7, true], trash: [1.3, 0.7, false], barrel: [0.6, 0.6, true],
  boombox: [0.8, 0.4, false], mat: [2.6, 2.6, false], rack: [1.7, 0.6, true], cds: [1.5, 0.7, true], oils: [1.3, 0.7, true],
  // A food truck, the DJ's table and speakers, a card table, and what people sit on.
  truck: [2.1, 5.1, true], dj: [3, 0.9, true], table: [0.8, 0.8, true], crate: [0.36, 0.36, false], chair: [0.46, 0.46, false],
};
/** `yaw` is the way it faces, as for people: 0 looks along -z. */
export interface Extra { kind: ExtraKind; x: number; z: number; yaw: number; at: number; tint: number; /** Only out after dark. */ night?: true }
/** `on` is the piece, by its place in `items`, that the spot is about: without it nobody turns up. */
export interface ExtraSpot { kind: Doing; x: number; z: number; yaw: number; n: number; at: number; on?: number }
/** Where the seats are round a spot, as [across, out, what it is, how high]: people sit where the layout puts the seats. */
export const SEATING: Record<'stoop' | 'cards', [u: number, v: number, kind: 'crate' | 'chair', high: number][]> = {
  stoop: [[-0.8, 0, 'crate', 0.36], [0, 0.04, 'chair', 0.46], [0.8, 0, 'crate', 0.36]],
  cards: [[-0.98, 0, 'chair', 0.46], [0.98, 0, 'crate', 0.36], [0, 0.98, 'chair', 0.46], [0, -0.98, 'crate', 0.36]],
};
/** A place `u` across and `v` out from a spot that faces `yaw`. */
export const beside = (s: { x: number; z: number; yaw: number }, u: number, v: number) => { const fx = -Math.sin(s.yaw), fz = -Math.cos(s.yaw); return { x: s.x + fz * u + fx * v, z: s.z - fx * u + fz * v }; };
export interface ExtraBeast { kind: 'cat' | 'dog'; x: number; z: number; n: number; at: number }
/** A seat or table of the city's that makes way for a barrel fire or a concrete barrier, by its place in `city.props`. */
export interface Swap { prop: number; to: 'barrel' | 'barrier'; at: number }
export interface Layout { items: Extra[]; spots: ExtraSpot[]; beasts: ExtraBeast[]; swaps: Swap[] }
export interface Keep { x: number; z: number; r: number }
/** How far from the corner pavement is dressed, and how far off an empty lot or a park may be. */
export const REACH = { from: 8, to: 40, open: 70, swap: 48 };
/** How much room the city's own things take, round their middle. */
const BULK: Partial<Record<string, number>> = { hoop: 3, gazebo: 2.6, pool: 2.4, container: 3.2, wreck: 2.6, busstop: 2, fence: 1.6, fountainlet: 2.4, statue: 2.2, stall: 1.6, foodcart: 1.4, newsstand: 1.4, picnic: 1.1, shed: 1.5, dumpster: 1.3 };
const SEATS = new Set(['cafe', 'chess', 'picnic', 'bench']);
const yawTo = (dx: number, dz: number) => Math.atan2(-dx, -dz);
/** Half the room something takes along x and along z. */
export function halves(kind: ExtraKind, yaw: number): [number, number] { const [w, d] = SIZES[kind]; return Math.abs(Math.sin(yaw)) > 0.7 ? [d / 2, w / 2] : [w / 2, d / 2]; }

/** Whether a box on the ground would be in somebody's way: a building, a door, a driveway, an alley, or anything already there. */
export function inTheWay(city: City, lots: readonly Lot[], x: number, z: number, hx: number, hz: number): string | null {
  if (lots.some(l => x + hx > l.x0 + 0.02 && x - hx < l.x1 - 0.02 && z + hz > l.z0 + 0.02 && z - hz < l.z1 - 0.02)) return 'building';
  if (city.alleys.some(a => x + hx > a.x0 - 0.3 && x - hx < a.x1 + 0.3 && z + hz > a.z0 - 0.3 && z - hz < a.z1 + 0.3)) return 'alley';
  for (const l of lots) {
    const f = lotFrame(l), [ox, oz] = f.at(0, 0), u = (x - ox) * f.rx + (z - oz) * f.rz, v = (x - ox) * f.nx + (z - oz) * f.nz, hu = Math.abs(f.rx) * hx + Math.abs(f.rz) * hz, hv = Math.abs(f.nx) * hx + Math.abs(f.nz) * hz;
    // From the front wall out across the pavement and the parking lane.
    if (v + hv > -(SIDEWALK + 2.5) && v - hv < 0.5) {
      const doors: [number, number][] = [l.biz && l.biz !== 'home' ? [shopDoor(l).u, shopDoor(l).w] : [entryU(l), 1.4], ...baysIn(l).map((b): [number, number] => [b.u, b.w + 0.4])];
      if (doors.some(([at, w]) => Math.abs(u - at) < w / 2 + hu + 0.35)) return 'door';
    }
    if (v + hv > f.d - 0.5 && v - hv < f.d + 3 && backDoorsOf(city, l.id).some(q => Math.abs(u - q.u) < 1 + hu)) return 'back door';
  }
  return null;
}

export function layoutOf(city: City, corner: number, good: Good, keep: readonly Keep[] = []): Layout {
  const out: Layout = { items: [], spots: [], beasts: [], swaps: [] }, c = city.corners[corner], r = new Rng((city.seed ^ Math.imul(corner + 11, 0x9e3779b1) ^ good.charCodeAt(0) * 0x51f1) >>> 0);
  const lots = city.lots.filter(l => (l.x0 + l.x1) / 2 > c.x - 110 && (l.x0 + l.x1) / 2 < c.x + 110 && (l.z0 + l.z1) / 2 > c.z - 110 && (l.z0 + l.z1) / 2 < c.z + 110);
  const near = <T extends { x: number; z: number }>(list: readonly T[], d: number) => list.filter(p => Math.abs(p.x - c.x) < d && Math.abs(p.z - c.z) < d);
  const props = near(city.props, 90), parked = near(city.parked, 90), marked = new Set(city.landmarks.filter(m => m.w).map(m => m.block));
  const taken: { x: number; z: number; hx: number; hz: number }[] = [];
  const free = (kind: ExtraKind, x: number, z: number, yaw: number) => {
    const [hx, hz] = halves(kind, yaw), clear = (px: number, pz: number, rad: number) => Math.hypot(Math.max(0, Math.abs(px - x) - hx), Math.max(0, Math.abs(pz - z) - hz)) > rad;
    return !inTheWay(city, lots, x, z, hx, hz) && taken.every(t => Math.abs(t.x - x) > t.hx + hx + 0.25 || Math.abs(t.z - z) > t.hz + hz + 0.25)
      && props.every(p => clear(p.x, p.z, BULK[p.kind] ?? 0.55)) && parked.every(p => clear(p.x, p.z, 2.3)) && keep.every(k => clear(k.x, k.z, k.r));
  };
  const add = (kind: ExtraKind, x: number, z: number, yaw: number, at: number): boolean => {
    if (!free(kind, x, z, yaw)) return false; const [hx, hz] = halves(kind, yaw); taken.push({ x, z, hx, hz }); out.items.push({ kind, x, z, yaw, at, tint: r.next() }); return true;
  };

  // ---- the pavements and kerbs that run away from the corner ----
  /** A place along one of them: `t` metres from the corner, `d` metres in from the edge of the pavement. Below nothing is the parking lane. */
  interface Edge { b: Block; at: (t: number, d: number) => { x: number; z: number }; /** Toward the road. */ out: number; /** The way a car parked there points. */ along: number; ux: number; uz: number }
  const edges: Edge[] = [];
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const b = blockAt(city, c.x + sx * (ROAD_HALF + 1.5), c.z + sz * (ROAD_HALF + 1.5)); if (!b || b.cut || (b.kind !== 'built' && b.kind !== 'park' && b.kind !== 'lot')) continue;
    const bx = sx > 0 ? b.x0 : b.x1, bz = sz > 0 ? b.z0 : b.z1;
    edges.push({ b, at: (t, d) => ({ x: bx + sx * d, z: c.z + sz * t }), out: yawTo(-sx, 0), along: sx > 0 ? 0 : Math.PI, ux: 0, uz: sz });
    edges.push({ b, at: (t, d) => ({ x: c.x + sx * t, z: bz + sz * d }), out: yawTo(0, -sz), along: sz > 0 ? -Math.PI / 2 : Math.PI / 2, ux: sx, uz: 0 });
  }
  /** Places along every edge, nearest the corner first but mixed. */
  const along = (step: number) => r.shuffle(edges.flatMap(e => Array.from({ length: Math.floor((REACH.to - REACH.from) / step) }, (_, i) => ({ e, t: REACH.from + i * step + r.range(0, step * 0.5) })))).sort((a, b) => Math.floor(a.t / 14) - Math.floor(b.t / 14));
  /** Against a building's blank stretch of front wall, facing the road. */
  const wall = (kind: ExtraKind, at: number): { e: Edge; t: number; x: number; z: number } | null => {
    const deep = SIZES[kind][1];
    for (const { e, t } of along(1.7)) { const q = e.at(t, SIDEWALK - deep / 2 - 0.06), behind = e.at(t, SIDEWALK + 0.6); if (lots.some(l => behind.x > l.x0 && behind.x < l.x1 && behind.z > l.z0 && behind.z < l.z1) && add(kind, q.x, q.z, e.out, at)) return { e, t, ...q }; }
    return null;
  };
  const kerb = (kind: ExtraKind, at: number) => {
    // Never where a lot, a gas station or a garage lets cars in and out.
    for (const { e, t } of along(5.2)) { if (e.b.kind === 'lot' || marked.has(e.b.id) || t < 9) continue; const q = e.at(t, -1); if (add(kind, q.x, q.z, e.along, at)) return q; }
    return null;
  };

  // ---- empty lots, parks and plazas close by ----
  const mid = (b: Block) => ({ x: (b.x0 + b.x1) / 2, z: (b.z0 + b.z1) / 2 }), dist = (p: { x: number; z: number }) => Math.hypot(p.x - c.x, p.z - c.z);
  const open = city.blocks.filter(b => (b.kind === 'lot' || b.kind === 'park') && !b.cut && !marked.has(b.id) && dist(mid(b)) < REACH.open).sort((a, b) => dist(mid(a)) - dist(mid(b)));
  /** The free spot in an open block that is nearest the corner, `m` metres in from its pavement. */
  const inside = (kind: ExtraKind, b: Block, at: number, yaw: number | null, m = 2) => {
    const tries = Array.from({ length: 40 }, () => ({ x: r.range(b.x0 + SIDEWALK + m, b.x1 - SIDEWALK - m), z: r.range(b.z0 + SIDEWALK + m, b.z1 - SIDEWALK - m) })).sort((a, z) => dist(a) - dist(z));
    for (const q of tries) { const face = yaw ?? yawTo(c.x - q.x, c.z - q.z); if (add(kind, q.x, q.z, face, at)) return { ...q, yaw: face }; }
    return null;
  };
  const spot = (kind: Doing, x: number, z: number, yaw: number, n: number, at: number) => out.spots.push({ kind, x, z, yaw, n, at });
  const front = (yaw: number, d: number): [number, number] => [-Math.sin(yaw) * d, -Math.cos(yaw) * d];
  /** A food truck at the kerb with its hatch to the pavement, and a line for it. */
  const curbTruck = (at: number) => {
    for (const { e, t } of along(3.7)) {
      if (e.b.kind === 'lot' || marked.has(e.b.id) || t < 10) continue; const q = e.at(t, -1.04), stand = e.at(t, 0.75); if (!add('truck', q.x, q.z, e.along, at)) continue;
      out.spots.push({ kind: 'foodline', x: stand.x, z: stand.z, yaw: e.out, n: 4, at, on: out.items.length - 1 }); return true;
    }
    return false;
  };
  /** The same out in a parking lot or a park, hatch toward the corner. */
  const yardTruck = (b: Block, at: number) => {
    const q = inside('truck', b, at, null, 3); if (!q) return false;
    // The hatch is on its right, so it stands side on to whoever comes up.
    const o = out.items[out.items.length - 1]; o.yaw = q.yaw + Math.PI / 2; const [hx, hz] = halves('truck', o.yaw), t = taken[taken.length - 1]; t.hx = hx + 1.4; t.hz = hz + 1.4;
    const stand = { x: o.x + Math.cos(o.yaw) * 2, z: o.z - Math.sin(o.yaw) * 2 };
    out.spots.push({ kind: 'foodline', x: stand.x, z: stand.z, yaw: yawTo(o.x - stand.x, o.z - stand.z), n: 4, at, on: out.items.length - 1 }); return true;
  };

  if (good === 'chip') {
    // ---- it runs down ----
    for (const at of [20, 45, 70, 90]) kerb('wreck', at);
    let k = 0; for (const at of [30, 55, 80]) { const b = open.filter(q => q.kind === 'lot')[k++ % Math.max(1, open.filter(q => q.kind === 'lot').length)]; if (b) inside('wreck', b, at, r.pick([0, Math.PI / 2, Math.PI, 0.4]), 1); }
    for (const [i, at] of [25, 40, 50, 65, 75, 88].entries()) { const b = open[i % Math.max(1, open.length)], q = b && inside('tent', b, at, null); if (q && i % 2 === 0) { const [fx, fz] = front(q.yaw, 2.2); if (add('barrel', q.x + fx, q.z + fz, 0, at)) spot('camp', q.x + fx, q.z + fz, 0, 3, at); } }
    for (const at of [18, 35, 58, 78]) wall('tarp', at);
    for (const at of [15, 22, 32, 42, 60, 72, 85]) wall('trash', at);
    for (const at of [38, 68]) { const q = wall('barrel', at); if (q) spot('loiter', q.x + q.e.ux * 0.9, q.z + q.e.uz * 0.9, q.e.out, 2, at); }
    for (const [i, at] of [20, 34, 48, 62, 76].entries()) {
      const home = out.items.filter(o => o.kind === 'trash' || o.kind === 'tent' || o.kind === 'wreck'); if (!home.length) break;
      const o = home[(i * 3) % home.length], [fx, fz] = front(o.yaw, 0.9); out.beasts.push({ kind: i % 2 ? 'dog' : 'cat', x: o.x + fx, z: o.z + fz, n: 1 + (i % 3 === 0 ? 1 : 0), at });
    }
    city.props.forEach((p, i) => {
      if (!SEATS.has(p.kind) || Math.hypot(p.x - c.x, p.z - c.z) > REACH.swap || keep.some(k => Math.hypot(k.x - p.x, k.z - p.z) < k.r)) return;
      out.swaps.push({ prop: i, to: p.kind === 'cafe' ? (r.chance(0.55) ? 'barrel' : 'barrier') : p.kind === 'chess' ? 'barrel' : 'barrier', at: r.int(20, 75) });
    });
  } else if (good === 'vapes') {
    // ---- it turns into a party ----
    // After dark a DJ sets up wherever there is most room, and a crowd comes.
    const floors = [...open].sort((a, b) => (b.x1 - b.x0) * (b.z1 - b.z0) - (a.x1 - a.x0) * (a.z1 - a.z0));
    // With no lot or park near enough, it goes round the back of the buildings.
    const nearby = city.blocks.filter(b => b.kind === 'built' && !b.cut && dist(mid(b)) < REACH.open).sort((a, b) => dist(mid(a)) - dist(mid(b)));
    rave: for (const b of [...floors, ...nearby]) for (let i = 0; i < 80; i++) {
      const q = { x: r.range(b.x0 + SIDEWALK + 2.5, b.x1 - SIDEWALK - 2.5), z: r.range(b.z0 + SIDEWALK + 2.5, b.z1 - SIDEWALK - 2.5) }, s = { ...q, yaw: r.int(0, 3) * Math.PI / 2 };
      // The floor in front of the table has to be clear as well.
      const floor = [-1.5, 0, 1.5].flatMap(u => [1.8, 3.2, 4.6].map(v => beside(s, u, v)));
      if (floor.some(p => p.x < b.x0 + 1 || p.x > b.x1 - 1 || p.z < b.z0 + 1 || p.z > b.z1 - 1 || !free('table', p.x, p.z, 0)) || !add('dj', s.x, s.z, s.yaw, 55)) continue;
      out.items[out.items.length - 1].night = true; out.spots.push({ kind: 'rave', x: s.x, z: s.z, yaw: s.yaw, n: 11, at: 55, on: out.items.length - 1 });
      for (const p of floor) taken.push({ ...p, hx: 0.8, hz: 0.8 });
      break rave;
    }
    // The jam goes in a park or plaza, else an empty lot, else against a wall.
    const yard = [...open].sort((a, b) => (b.kind === 'park' ? 1 : 0) - (a.kind === 'park' ? 1 : 0) || dist(mid(a)) - dist(mid(b)))[0];
    let floor = yard ? inside('mat', yard, 22, null, 3) : null;
    if (floor) {
      // The box stands at the back of the floor, or wherever there is room beside it.
      for (const turn of [Math.PI, Math.PI / 2, -Math.PI / 2, 0]) for (const d of [1.8, 2.3]) { const [fx, fz] = front(floor.yaw + turn, d); if (!out.items.some(i => i.kind === 'boombox')) add('boombox', floor.x + fx, floor.z + fz, floor.yaw, 22); }
      spot('jam', floor.x, floor.z, floor.yaw, 7, 22);
    }
    else { const q = wall('boombox', 22); if (q) spot('jam', q.x + q.e.ux * 2, q.z + q.e.uz * 2, q.e.out, 4, 22); }
    for (const at of [18, 30, 46, 60, 74, 88]) kerb('tuner', at);
    // A meet, in rows with their noses out, if there is a parking lot.
    const lot = open.find(b => b.kind === 'lot');
    if (lot) {
      const cx = (lot.x0 + lot.x1) / 2, cz = (lot.z0 + lot.z1) / 2; let n = 0;
      for (const [i, at] of [35, 40, 52, 58, 68, 80].entries()) { const q = inside('show', lot, at, i % 2 ? 0.35 : -0.35, 1); if (q && n++ % 2 === 0) spot('meet', q.x + (q.x < cx ? 2.2 : -2.2), q.z, q.x < cx ? Math.PI / 2 : -Math.PI / 2, 3, at); }
      if (n) spot('meet', cx, cz, 0, 4, 48);
    }
    for (const at of [20, 32, 50, 66, 82]) { for (const { e, t } of along(3.1)) { const q = e.at(t, SIDEWALK - 0.55); if (!free('trash', q.x, q.z, e.out)) continue; const [hx, hz] = halves('trash', e.out); taken.push({ x: q.x, z: q.z, hx, hz }); spot('hang', q.x, q.z, e.out, 3, at); break; } }
    for (const at of [36, 64]) curbTruck(at);
    // Sat out on milk crates and folding chairs against a wall, round a boombox.
    for (const at of [28, 52, 76]) for (const { e, t } of along(3.4)) {
      const q = e.at(t, SIDEWALK - 0.4), s = { ...q, yaw: e.out }, behind = e.at(t, SIDEWALK + 0.6); if (!lots.some(l => behind.x > l.x0 && behind.x < l.x1 && behind.z > l.z0 && behind.z < l.z1)) continue;
      const seats = SEATING.stoop.map(([u, v, kind]) => ({ ...beside(s, u, v), kind })), box = beside(s, 1.5, -0.05);
      if (seats.some(p => !free(p.kind, p.x, p.z, s.yaw)) || !free('boombox', box.x, box.z, s.yaw)) continue;
      for (const p of seats) add(p.kind, p.x, p.z, s.yaw, at); add('boombox', box.x, box.z, s.yaw, at); spot('stoop', s.x, s.z, s.yaw, 3, at); break;
    }
    // Round the back, out of sight of the road: cards at a table, and a few stood drinking.
    const backs = r.shuffle(edges.map(e => e.b).filter((b, i, all) => b.kind === 'built' && all.indexOf(b) === i));
    const behind = (need: number) => {
      const tries = backs.flatMap(b => Array.from({ length: 60 }, () => ({ x: r.range(b.x0 + SIDEWALK + need, b.x1 - SIDEWALK - need), z: r.range(b.z0 + SIDEWALK + need, b.z1 - SIDEWALK - need) }))).filter(q => dist(q) < REACH.open);
      return tries.sort((a, b) => dist(a) - dist(b)).find(q => !inTheWay(city, lots, q.x, q.z, need, need) && free('mat', q.x, q.z, 0));
    };
    for (const at of [34, 68]) {
      // Square to the walls, so that the four seats clear the table.
      const q = behind(1.4); if (!q) continue; const s = { ...q, yaw: Math.round(yawTo(c.x - q.x, c.z - q.z) / (Math.PI / 2)) * (Math.PI / 2) }; if (!add('table', q.x, q.z, s.yaw, at)) continue;
      const on = out.items.length - 1; for (const [u, v, kind] of SEATING.cards) { const p = beside(s, u, v); add(kind, p.x, p.z, yawTo(q.x - p.x, q.z - p.z), at); }
      out.spots.push({ kind: 'cards', x: q.x, z: q.z, yaw: s.yaw, n: 4, at, on }); taken.push({ ...q, hx: 1.6, hz: 1.6 });
    }
    for (const at of [44, 80]) { const q = behind(1.2); if (!q) continue; spot('backyard', q.x, q.z, yawTo(c.x - q.x, c.z - q.z), 4, at); taken.push({ ...q, hx: 1.3, hz: 1.3 }); }
  } else {
    // ---- the same street, with a market on it ----
    // Food trucks pull into the bigger lots, or up to the kerb where there are none.
    const lots2 = open.filter(q => q.kind === 'lot').sort((a, b) => (b.x1 - b.x0) * (b.z1 - b.z0) - (a.x1 - a.x0) * (a.z1 - a.z0));
    for (const [i, at] of [30, 62].entries()) { const b = lots2[i % Math.max(1, lots2.length)]; if (!(b && yardTruck(b, at))) curbTruck(at); }
    for (const at of [20, 50, 75]) { const q = wall('cds', at); if (q) spot('vendor', q.x + q.e.ux * 1.15, q.z + q.e.uz * 1.15, q.e.out, 2, at); }
    for (const at of [15, 30, 45, 60, 70, 85]) { const q = wall('rack', at); if (q && (at === 30 || at === 60)) spot('vendor', q.x + q.e.ux * 1.2, q.z + q.e.uz * 1.2, q.e.out, 2, at); }
    const perfume = wall('oils', 40);
    if (perfume) {
      const { e, t, x, z } = perfume;
      // His box goes right by the stand, on whichever side of it has room.
      for (const [dt, d] of [[1.25, 0.3], [-1.25, 0.3], [1.8, 0.3], [-1.8, 0.3], [0, 2.3], [2.4, 0.3], [-2.4, 0.3]]) { const q = e.at(t + dt, SIDEWALK - d); if (add('boombox', q.x, q.z, e.out, 40)) break; }
      spot('oils', x - e.ux * 1.05, z - e.uz * 1.05, e.out, 2, 40);
    }
    for (const [i, at] of [25, 65].entries()) { const e = edges[(i * 3 + corner) % Math.max(1, edges.length)]; if (e) spot('dogs', mid(e.b).x, mid(e.b).z, 0, 2, at); }
    for (const [i, at] of [35, 75].entries()) {
      const b = open[i]; let q: { x: number; z: number; yaw: number } | null = b ? inside('mat', b, at, null, 2) : null;
      if (q) out.items.pop(); // the spot was only wanted to stand on
      else for (const { e, t } of along(2.3)) { const s = e.at(t + 0.5, SIDEWALK - 0.45); if (!free('boombox', s.x, s.z, e.out)) continue; const [hx, hz] = halves('boombox', e.out); taken.push({ x: s.x, z: s.z, hx: hx + 1, hz: hz + 1 }); q = { ...s, yaw: e.out }; break; }
      if (q) spot('busker', q.x, q.z, q.yaw, b ? 4 : 1, at);
    }
  }
  return out;
}
