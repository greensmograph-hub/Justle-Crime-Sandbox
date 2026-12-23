import { Rng } from '../core/rng';
import { backDoor, backStep } from './backdoors';
import { CURB, ROAD_HALF, SIDEWALK, groundHeight, lotFrame, onLot, streetShop, type City, type DistrictKind, type Lot } from './city';

/** Flat things on the ground. The order is the order of the pictures in `src/render/decals.ts`. */
export const MARKS = ['crack', 'web', 'pothole', 'patch', 'oil', 'drips', 'puddle', 'manhole', 'drain', 'skid', 'newspaper', 'flyers', 'cans', 'butts', 'glass', 'cardboard', 'leaves', 'weeds', 'grime', 'wrappers', 'chalk', 'gravel', 'survey', 'paint', 'stain', 'trash'] as const;
export type MarkKind = (typeof MARKS)[number];
/** One mark: its middle, its size in metres, and which way it is turned. `shade` is 0 to 1 and varies its colour and strength. */
export interface Mark { kind: MarkKind; x: number; z: number; y: number; w: number; d: number; turn: number; shade: number }
export type HeapKind = 'bags' | 'boxes' | 'tyres' | 'bottles';
/** A few small solid-looking things against a wall. People walk through them, so nothing here can block a way. */
export interface Heap { kind: HeapKind; x: number; z: number; turn: number; block: number; seed: number }

/** How neglected each kind of district is. Downtown has street sweepers, and the works and the projects have been forgotten. */
export const DIRT: Record<DistrictKind, number> = { downtown: 0.06, suburb: 0.08, rowhouse: 0.32, oldtown: 0.58, projects: 1.05, industrial: 1.15 };
type Mix = [MarkKind, number][];
/** What blows about, and what is wrong with the ground, by district. */
const LOOSE: Record<DistrictKind, Mix> = {
  suburb: [['leaves', 8], ['newspaper', 1]],
  downtown: [['butts', 3], ['flyers', 1], ['leaves', 1]], rowhouse: [['leaves', 6], ['wrappers', 1], ['butts', 1], ['newspaper', 1]],
  oldtown: [['trash', 2], ['newspaper', 3], ['flyers', 4], ['butts', 3], ['wrappers', 3], ['cans', 2], ['leaves', 1]],
  projects: [['trash', 5], ['wrappers', 4], ['cans', 4], ['glass', 3], ['newspaper', 3], ['cardboard', 3], ['butts', 2], ['flyers', 2]],
  industrial: [['trash', 3], ['cardboard', 4], ['gravel', 4], ['cans', 2], ['glass', 1], ['newspaper', 1], ['wrappers', 1]],
};
const WORN: Record<DistrictKind, Mix> = {
  suburb: [['crack', 3], ['weeds', 1], ['stain', 1]],
  downtown: [['survey', 2], ['crack', 1]], rowhouse: [['stain', 2], ['crack', 4], ['chalk', 2], ['weeds', 2]], oldtown: [['stain', 4], ['crack', 4], ['web', 2], ['puddle', 1], ['paint', 1], ['weeds', 1]],
  projects: [['stain', 8], ['web', 4], ['crack', 4], ['weeds', 4], ['puddle', 2], ['chalk', 1], ['paint', 1]], industrial: [['stain', 7], ['oil', 4], ['web', 3], ['drips', 3], ['weeds', 3], ['puddle', 2], ['gravel', 2], ['paint', 1]],
};
const ROAD: Record<DistrictKind, Mix> = {
  suburb: [['patch', 3], ['leaves', 3], ['crack', 1]],
  downtown: [['patch', 3], ['survey', 2]], rowhouse: [['patch', 4], ['crack', 3], ['leaves', 1]], oldtown: [['patch', 4], ['web', 3], ['drips', 2], ['puddle', 1]],
  projects: [['web', 4], ['pothole', 3], ['patch', 3], ['skid', 2], ['puddle', 1]], industrial: [['pothole', 4], ['oil', 3], ['skid', 3], ['web', 3], ['drips', 3], ['gravel', 2]],
};
/** Usual size of each, in metres. */
const SIZE: Record<MarkKind, [w: number, d: number]> = {
  crack: [2.2, 1.6], web: [2.2, 2.2], pothole: [1.3, 1.1], patch: [2.4, 1.6], oil: [1.7, 1.5], drips: [0.7, 2.6], puddle: [2.2, 1.6], manhole: [0.85, 0.85], drain: [0.9, 0.5], skid: [1.8, 5], newspaper: [0.8, 0.8], flyers: [1.4, 1.4], cans: [1.1, 1.1], butts: [0.9, 0.9],
  glass: [1.0, 1.0], cardboard: [1.2, 0.9], leaves: [1.9, 1.9], weeds: [1.4, 1.0], grime: [3, 0.8], wrappers: [1.2, 1.2], chalk: [1.0, 2.6], gravel: [2.0, 1.6], survey: [1.0, 1.6], paint: [1.3, 1.3], stain: [3.6, 3.2], trash: [2.0, 1.6],
};

/**
 * Dirt and litter for a whole city, worked out from its seed with random numbers of its own, so nothing else about the
 * city changes. It gathers where it would: at the foot of walls, in gutters, round bins, bus stops, bars and corner
 * shops, in alleys and yards, with oil where cars stand. How much there is follows `DIRT`.
 */
export function litter(city: City): { marks: Mark[]; heaps: Heap[] } {
  const rng = new Rng(city.seed ^ 0x71c94a3b), marks: Mark[] = [], heaps: Heap[] = [];
  const kindAt = (x: number, z: number) => city.districts.reduce((a, b) => ((b.x - x) ** 2 + (b.z - z) ** 2 < (a.x - x) ** 2 + (a.z - z) ** 2 ? b : a)).kind;
  const CELL = 24, grid = new Map<string, Lot[]>(), cell = (x: number, z: number) => `${Math.floor(x / CELL)},${Math.floor(z / CELL)}`;
  for (const l of city.lots) for (let i = Math.floor(l.x0 / CELL); i <= Math.floor(l.x1 / CELL); i++) for (let j = Math.floor(l.z0 / CELL); j <= Math.floor(l.z1 / CELL); j++) { const k = `${i},${j}`, a = grid.get(k); if (a) a.push(l); else grid.set(k, [l]); }
  const taken = (x: number, z: number) => (grid.get(cell(x, z)) ?? []).some(l => onLot(l, x, z));
  /** Lays a mark down if it lies flat: all of it at one height, and none of it under a building. */
  const lay = (kind: MarkKind, x: number, z: number, turn = rng.next() * Math.PI * 2, k = rng.range(0.8, 1.25)) => {
    const [w, d] = [SIZE[kind][0] * k, SIZE[kind][1] * k], c = Math.cos(turn), s = Math.sin(turn), y = groundHeight(city, x, z);
    for (const [u, v] of [[-1, -1], [1, -1], [1, 1], [-1, 1], [0, 0]]) { const px = x + (u * w * c + v * d * s) * 0.46, pz = z + (v * d * c - u * w * s) * 0.46; if (groundHeight(city, px, pz) !== y || taken(px, pz)) return; }
    marks.push({ kind: city.life && kind === 'chalk' ? 'paint' : kind, x, z, y, w, d, turn, shade: rng.next() }); // the chalk is a hopscotch, and nobody here plays that
  };
  /** How many of something to put down when `n` is the average. */
  const count = (n: number) => Math.floor(n) + (rng.chance(n % 1) ? 1 : 0);
  const loose = (area: DistrictKind, x: number, z: number) => lay(rng.weighted(LOOSE[area]), x, z);

  // Along every building: grime at the foot of its walls, and whatever the wind has left there.
  for (const l of city.lots) {
    const area = city.districts[city.blocks[l.block].district].kind, dirt = DIRT[area], f = lotFrame(l), shop = streetShop(l);
    for (const [len, at, turn] of [
      [f.w, (t: number, out: number) => f.at(t, -out), Math.atan2(f.nx, f.nz) + Math.PI], [f.w, (t: number, out: number) => f.at(t, f.d + out), Math.atan2(f.nx, f.nz)],
      [f.d, (t: number, out: number) => f.at(-out, t), Math.atan2(f.rx, f.rz) + Math.PI], [f.d, (t: number, out: number) => f.at(f.w + out, t), Math.atan2(f.rx, f.rz)],
    ] as const) {
      const front = len === f.w && at(0, 1)[0] === f.at(0, -1)[0] && at(0, 1)[1] === f.at(0, -1)[1];
      for (let t = 1.6; t < len - 1.5; t += 3) if (rng.chance(Math.min(0.85, dirt * (front ? 0.55 : 0.8)))) { const [x, z] = at(t + rng.range(-0.3, 0.3), 0.42); lay('grime', x, z, turn + Math.PI, 1); }
      for (let n = count((dirt * len * (front ? 0.3 : 0.5))); n > 0; n--) { const [x, z] = at(rng.range(0.8, len - 0.8), rng.range(0.6, 1.1)); if (front && shop && rng.chance(0.4)) continue; loose(area, x, z); }
      // Bags and boxes go out at the back and down the side, never in front of a door.
      if (!front && rng.chance(dirt * 0.36)) {
        const [x, z] = at(rng.range(1.5, len - 1.5), 0.62); if (taken(x, z) || groundHeight(city, x, z) !== CURB || city.props.some(p => Math.abs(p.x - x) < 1.6 && Math.abs(p.z - z) < 1.6)) continue;
        heaps.push({ kind: rng.weighted<HeapKind>(area === 'industrial' ? [['tyres', 4], ['boxes', 3], ['bags', 1]] : area === 'projects' ? [['bags', 5], ['boxes', 2], ['bottles', 2], ['tyres', 1]] : [['bags', 4], ['boxes', 3], ['bottles', 1]]), x, z, turn, block: l.block, seed: rng.int(1, 1e6) });
      }
    }
    // Smokers and takeaways outside bars, diners and corner shops. Even downtown has some of it.
    if (l.biz === 'bar' || l.biz === 'diner' || l.biz === 'corner') { const [x, z] = f.at(rng.range(2, f.w - 1), -rng.range(0.8, 2)); lay(l.biz === 'bar' ? 'butts' : rng.pick(['wrappers', 'butts'] as const), x, z); if (rng.chance(dirt)) loose(area, x + rng.range(-1.5, 1.5), z + rng.range(-1.5, 1.5)); }
    if (l.biz === 'garage' || l.biz === 'chop') for (let n = 0; n < 2; n++) { const [x, z] = f.at(rng.range(2, f.w - 1), -rng.range(1.2, 2)); lay('oil', x, z); }
  }

  for (const b of city.blocks) {
    if (b.kind === 'water' || b.kind === 'hill') continue;
    const area = city.districts[b.district].kind, dirt = b.kind === 'dock' ? 1.1 : DIRT[area], mix = b.kind === 'dock' ? 'industrial' as const : area, W = b.x1 - b.x0, D = b.z1 - b.z0;
    /** A point on the pavement round the block, `q` metres in from the kerb. */
    const kerb = (q: number): [number, number] => { const s = rng.int(0, 3), t = rng.next(); return s < 2 ? [b.x0 + t * W, s ? b.z1 - q : b.z0 + q] : [s === 2 ? b.x0 + q : b.x1 - q, b.z0 + t * D]; };
    for (let n = count(((W + D) / 2.4) * dirt); n > 0; n--) { const [x, z] = kerb(rng.range(0.5, SIDEWALK - 0.6)); if (rng.chance(0.55)) loose(mix, x, z); else lay(rng.weighted(WORN[mix]), x, z, undefined, rng.range(0.8, 1.5)); }
    if (area === 'downtown' && rng.chance(0.7)) { const [x, z] = kerb(1.5); lay('survey', x, z); }
    // The middle of a block, behind the buildings, where nobody sweeps.
    const inner = b.kind === 'lot' ? 60 : b.kind === 'dock' ? 60 : b.kind === 'park' ? 0 : 100;
    for (let n = count(inner * Math.max(0.12, dirt)); n > 0; n--) { const x = rng.range(b.x0 + SIDEWALK + 1, b.x1 - SIDEWALK - 1), z = rng.range(b.z0 + SIDEWALK + 1, b.z1 - SIDEWALK - 1); if (rng.chance(0.45)) loose(mix, x, z); else lay(rng.weighted(b.kind === 'lot' ? ROAD[mix] : WORN[mix]), x, z, undefined, rng.range(0.9, 1.8)); }
  }

  // Things that people miss when they throw, drop while they wait, or that fall from a tree.
  for (const p of city.props) {
    const area = kindAt(p.x, p.z), dirt = DIRT[area], by = (r: number): [number, number] => { const a = rng.next() * 6.283; return [p.x + Math.cos(a) * r, p.z + Math.sin(a) * r]; };
    if (p.kind === 'bin' || p.kind === 'dumpster') for (let n = count(0.25 + dirt * 1.6); n > 0; n--) lay(rng.pick(['wrappers', 'cans', 'newspaper'] as const), ...by(rng.range(0.7, 1.6)));
    else if (p.kind === 'busstop' || p.kind === 'payphone') { if (rng.chance(0.3 + dirt)) lay('butts', ...by(1)); if (rng.chance(dirt)) loose(area, ...by(1.4)); }
    else if (p.kind === 'tree') { if (rng.chance(area === 'downtown' ? 0.25 : 0.6)) lay('leaves', ...by(rng.range(0.4, 1.5))); }
    else if (p.kind === 'barrel') { if (rng.chance(0.7)) lay('oil', ...by(0.6)); }
    else if (p.kind === 'container' || p.kind === 'pallet') { if (rng.chance(0.6)) lay(rng.pick(['cardboard', 'gravel', 'drips'] as const), ...by(3.4)); }
  }
  for (const c of city.parked) { const dirt = DIRT[kindAt(c.x, c.z)]; if (rng.chance(0.15 + dirt * 0.6)) lay(rng.chance(0.6) ? 'drips' : 'oil', c.x, c.z, c.yaw); }

  // Alleys collect everything.
  for (const a of city.alleys) { const W = a.x1 - a.x0, D = a.z1 - a.z0; for (let n = count(Math.max(W, D) * (0.08 + 0.6 * DIRT[kindAt((a.x0 + a.x1) / 2, (a.z0 + a.z1) / 2)])); n > 0; n--) { const x = rng.range(a.x0 + 1, a.x1 - 1), z = rng.range(a.z0 + 1, a.z1 - 1), area = kindAt(x, z); if (rng.chance(0.6)) loose(area, x, z); else lay(rng.weighted(WORN[area]), x, z); } }

  // Roads: covers and drains everywhere, because every street has them, and damage where nobody mends it.
  for (const [i, j] of city.edges) {
    const A = city.corners[i], B = city.corners[j], len = Math.hypot(B.x - A.x, B.z - A.z), ux = (B.x - A.x) / len, uz = (B.z - A.z) / len, yaw = Math.atan2(ux, uz), at = (t: number, q: number): [number, number] => [A.x + ux * t - uz * q, A.z + uz * t + ux * q];
    lay('manhole', ...at(rng.range(12, len - 12), rng.pick([-1.7, 1.7])), rng.next() * 6, 1);
    for (const t of [11, len - 11]) for (const q of [-1, 1]) if (rng.chance(0.6)) lay('drain', ...at(t, q * (ROAD_HALF - 0.32)), yaw + Math.PI / 2, 1);
    for (let t = rng.range(8, 14); t < len - 8;) { const area = kindAt(...at(t, 0)), dirt = DIRT[area]; lay(rng.weighted(ROAD[area]), ...at(t, rng.range(-3.6, 3.6)), rng.chance(0.75) ? yaw + rng.range(-0.15, 0.15) : undefined); t += rng.range(4, 8) / Math.max(0.22, dirt); }
    // The gutter.
    for (let t = 9; t < len - 9; t += 4) for (const q of [-1, 1]) { const [x, z] = at(t + rng.range(-1.5, 1.5), q * (ROAD_HALF - rng.range(0.55, 0.8))), area = kindAt(x, z); if (rng.chance(DIRT[area] * 0.8)) loose(area, x, z); }
  }
  // Nothing is dumped in front of a back door.
  const steps = city.lots.flatMap(l => { const u = backDoor(city, l.id); return u === undefined ? [] : [backStep(l, u, 1.8, 1.1)]; });
  return { marks, heaps: heaps.filter(h => !steps.some(s => h.x > s.x0 && h.x < s.x1 && h.z > s.z0 && h.z < s.z1)) };
}
