import { Rng } from '../core/rng';
import { MARKS, SIDEWALK, lotFrame, type Block, type City, type DistrictKind, type Facing, type Lot, type Prop, type Strip } from './city';
import { stationGround } from './precinct';

/**
 * Car lots: the business that stands outdoors. A lot is not a building and is not in `city.lots`, so nothing is renumbered.
 * It is worked out from the city every time, never saved, and fits into whatever open ground is left on the lot blocks and
 * beside the parks' landmarks, so new games and older saves get the same buildings as before.
 */
export type Tier = 0 | 1 | 2;
export const TIERS = [
  { name: 'Junk lot', hours: [8, 20], sells: 'Beaters for cash, no questions asked' },
  { name: 'Used car lot', hours: [9, 21], sells: 'Decent cars, cash or bank' },
  { name: 'Dealership', hours: [10, 19], sells: 'The nicest cars, bank money only' },
] as const;
/** Width along the road and depth, the full size and a tighter one for older cities. */
const SIZE: [number, number][][] = [[[22, 19], [18, 16]], [[28, 21], [22, 18]], [[32, 28], [26, 25], [23, 22]]];
export const AISLE = 3.5, /** From the middle of the drive aisle to the middle of a car beside it. */ OUT = 5.9, ROW = 3.3;

export interface CarLot extends Strip { tier: Tier; block: number; face: Facing; name: string }
/** A place for a car, in the lot's own u and v. `side` -1 and 1 point the nose at the aisle from either side, 0 at the road. */
export interface Bay { u: number; v: number; side: -1 | 0 | 1; inside?: boolean; /** On the turning platform. */ turn?: boolean }
/** The turning platform in the showroom: how far left of the middle and in from the back, and how high its top is. */
export const PLATFORM = { u: 2.7, v: 5.2, high: 0.3 };
/** How far round the platform has come after this many seconds, the same as turnDisplay in render/carLotPieces.ts. */
export const turnOf = (seconds: number) => (seconds * Math.PI) / 18;

export const carLotsOf = (city: City): CarLot[] => city.carLots ?? [];
export const frameOf = (l: CarLot) => lotFrame(l as unknown as Lot);
export const onCarLot = (l: CarLot, x: number, z: number, more = 0) => x > l.x0 - more && x < l.x1 + more && z > l.z0 - more && z < l.z1 + more;
/** A rectangle of the lot's own ground, as the city sees it. */
export function rectOf(l: CarLot, u0: number, v0: number, u1: number, v1: number): Strip {
  const f = frameOf(l), [ax, az] = f.at(u0, v0), [bx, bz] = f.at(u1, v1);
  return { x0: Math.min(ax, bx), x1: Math.max(ax, bx), z0: Math.min(az, bz), z1: Math.max(az, bz) };
}
/** The office trailer, or the showroom: u0, v0, u1, v1. */
export function officeOf(l: CarLot): [number, number, number, number] {
  const { w, d } = frameOf(l);
  return l.tier === 2 ? [1, d - 10, w - 1, d - 0.5] : [w / 2 - 4, d - (l.tier ? 4.4 : 3.8), w / 2 + 4, d - 0.6];
}
/** Where cars stand: the showroom's two first, so it is never empty, then nearest the road first. */
export function baysOf(l: CarLot): Bay[] {
  const { w, d } = frameOf(l), office = officeOf(l)[1], out: Bay[] = [], cap = l.tier === 0 ? 6 : 8;
  for (let v = 3; v + 1.1 <= office - (l.tier === 2 ? 0.8 : 0) && out.length < cap; v += ROW) for (const side of [-1, 1] as const) out.push({ u: w / 2 + side * OUT, v, side: side < 0 ? 1 : -1 });
  if (l.tier === 2) out.unshift({ u: w / 2 - PLATFORM.u, v: d - PLATFORM.v, side: 0, inside: true, turn: true }, { u: w / 2 + 2, v: d - PLATFORM.v, side: 0, inside: true });
  return out;
}
/** Where a car in a bay stands in the street, and which way it faces. */
export function bayPoint(l: CarLot, b: Bay): { x: number; z: number; yaw: number } {
  const f = frameOf(l), [x, z] = f.at(b.u, b.v), dx = b.side ? f.rx * b.side : -f.nx, dz = b.side ? f.rz * b.side : -f.nz;
  return { x, z, yaw: Math.atan2(-dx, -dz) };
}
/** The lot's ground, or the one that includes this spot. */
export const carLotAt = (city: City, x: number, z: number, more = 0) => carLotsOf(city).find(l => onCarLot(l, x, z, more));

// ---------- where they go ----------
const PREFER: DistrictKind[][] = [['industrial', 'projects', 'oldtown'], ['rowhouse', 'oldtown', 'projects', 'suburb'], ['downtown', 'suburb', 'rowhouse', 'oldtown']];
const meet = (a: Strip, b: Strip, gap: number) => a.x0 < b.x1 + gap && a.x1 > b.x0 - gap && a.z0 < b.z1 + gap && a.z1 > b.z0 - gap;
/** Whether a road runs along this side of a block. */
function road(city: City, b: Block, face: Facing): boolean {
  const at = (i: number, j: number) => city.corners.find(c => c.i === i && c.j === j);
  const [p, q] = face === 0 ? [at(b.i, b.j), at(b.i + 1, b.j)] : face === 1 ? [at(b.i, b.j + 1), at(b.i + 1, b.j + 1)] : face === 2 ? [at(b.i, b.j), at(b.i, b.j + 1)] : [at(b.i + 1, b.j), at(b.i + 1, b.j + 1)];
  return !!p && !!q && p.adj.includes(q.id);
}
/** Everything on a block that a lot has to keep clear of. */
function solid(city: City, b: Block): Strip[] {
  const out: Strip[] = city.lots.filter(l => l.block === b.id).map(l => (l.mark === 'precinct' || l.mark === 'substation' ? stationGround(l) : l));
  for (const m of city.landmarks) {
    if (m.block !== b.id || m.kind === 'mast' || m.kind === 'precinct' || m.kind === 'substation') continue;
    const k = m.kind in MARKS ? MARKS[m.kind as keyof typeof MARKS] : null, hx = m.w ? m.w / 2 : k ? k.half : 7, z0 = m.d ? m.d / 2 : k ? k.front : 7, z1 = m.d ? m.d / 2 : k ? k.back : 7;
    out.push({ x0: m.x - hx, x1: m.x + hx, z0: m.z - z0, z1: m.z + z1 });
  }
  return out;
}
/** A lot of this size against one side of a block, at one end or the middle of it. */
function rects(city: City, b: Block, w: number, d: number): { r: Strip; face: Facing }[] {
  const out: { r: Strip; face: Facing }[] = [], x0 = b.x0 + SIDEWALK, x1 = b.x1 - SIDEWALK, z0 = b.z0 + SIDEWALK, z1 = b.z1 - SIDEWALK;
  for (const face of [0, 1, 2, 3] as const) {
    if (!road(city, b, face)) continue;
    const along = face < 2 ? x1 - x0 : z1 - z0, across = face < 2 ? z1 - z0 : x1 - x0; if (along < w || across < d) continue;
    for (const t of [(along - w) / 2, 0, along - w]) out.push({ face, r: face < 2 ? { x0: x0 + t, x1: x0 + t + w, z0: face ? z1 - d : z0, z1: face ? z1 : z0 + d } : { z0: z0 + t, z1: z0 + t + w, x0: face === 3 ? x1 - d : x0, x1: face === 3 ? x1 : x0 + d } });
  }
  return out;
}
const NAMES: string[][] = [
  ['Rust Acre', 'Rust Creek', 'Rust Belt', 'Rust Hollow', 'Rusty Gear', 'Rusty Dog'],
  ['Easy Ride', 'Honest Ray\u2019s', 'Deal Town', 'Green Flag', 'Top Dollar', 'Lucky Miles'],
  ['ARC Meridian', 'ARC Crestline', 'ARC Halcyon', 'ARC Sterling', 'ARC Vantage', 'ARC Aurelle'],
];
const KIND = ['Auto Salvage', 'Used Cars', 'Motors'];

/**
 * Puts the lots on the city, clears their ground and lights them. Call after the station houses. Draws from its own random
 * numbers, and does nothing the second time.
 */
export function placeCarLots(city: City): CarLot[] {
  if (city.carLots) return city.carLots;
  const out: CarLot[] = (city.carLots = []), rng = new Rng((city.seed ^ 0x0ca2107) >>> 0), taken: Strip[] = [];
  const home = city.lots[city.home], far = (b: Block) => Math.hypot((b.x0 + b.x1) / 2 - (home.x0 + home.x1) / 2, (b.z0 + b.z1) / 2 - (home.z0 + home.z1) / 2);
  const open = city.blocks.filter(b => (b.kind === 'lot' || b.kind === 'park') && !b.cut && !b.plaza && b.x0 < city.roadX[city.roadX.length - 1]);
  // The biggest first, while there is still room.
  for (const tier of [2, 1, 0] as const) {
    const rank = (b: Block) => { const n = PREFER[tier].indexOf(city.districts[b.district].kind); return (n < 0 ? 9 : n) * 1000 + (b.kind === 'park' ? 100 : 0) + far(b); };
    let found: { b: Block; r: Strip; face: Facing } | undefined;
    for (const [w, d] of SIZE[tier]) for (const b of [...open].sort((a, b) => rank(a) - rank(b))) {
      if (found) break;
      const hit = rects(city, b, w, d).find(q => ![...solid(city, b), ...taken].some(s => meet(q.r, s, 1)) && !(city.dock.piers.some(p => p.block === b.id)));
      if (hit) found = { b, ...hit };
    }
    if (!found) continue;
    const { b, r, face } = found, lot: CarLot = { ...r, tier, block: b.id, face, name: `${rng.pick(NAMES[tier])} ${KIND[tier]}` };
    out.push(lot); taken.push(r); clear(city, lot);
  }
  out.sort((a, b) => a.tier - b.tier);
  return out;
}

/** Takes away whatever grew or stood there, and on the way in, and puts up the fence and the light poles. */
function clear(city: City, l: CarLot) {
  const { w, d, at } = frameOf(l), drive = rectOf(l, w / 2 - 4.5, -SIDEWALK - 1, w / 2 + 4.5, 0);
  const inside = (p: { x: number; z: number }) => onCarLot(l, p.x, p.z, 1) || (p.x > drive.x0 && p.x < drive.x1 && p.z > drive.z0 && p.z < drive.z1);
  city.props.splice(0, city.props.length, ...city.props.filter(p => !inside(p)));
  city.parked.splice(0, city.parked.length, ...city.parked.filter(p => !inside(p)));
  city.billboards.splice(0, city.billboards.length, ...city.billboards.filter(p => !inside(p)));
  if (city.life) { city.life.spots = city.life.spots.filter(p => !inside(p)); city.life.animals = city.life.animals.filter(p => !inside(p)); }
  const prop = (kind: Prop['kind'], u: number, v: number, more: Partial<Prop> = {}) => { const [x, z] = at(u, v); city.props.push({ kind, x, z, s: 1, ...more }); };
  const along = (face: boolean) => ((l.face < 2) === face ? 1 : 3) as Facing;
  /** Chain link from one end of a side to the other, in whole panels. */
  const run = (from: number, to: number, fixed: number, front: boolean) => {
    const n = Math.max(1, Math.round((to - from) / 2.68)), step = (to - from) / n;
    for (let i = 0; i < n; i++) { const t = from + (i + 0.5) * step; prop('fence', front ? t : fixed, front ? fixed : t, { fence: 'chain', face: along(front) }); }
  };
  if (l.tier < 2) { run(0, d, 0.1, false); run(0, d, w - 0.1, false); run(0, w, d - 0.1, true); }
  if (l.tier === 0) { run(0, w / 2 - 4, 0.1, true); run(w / 2 + 4, w, 0.1, true); prop('barrel', 1.2, d - 1.4); prop('barrel', 2, d - 1.2); prop('crate', w - 1.5, d - 1.5); }
  for (const u of [0.7, w - 0.7]) for (const v of [0.8, l.tier === 2 ? d - 11 : d - 1]) prop('lamp', u, v, { bare: true });
  if (l.tier === 0 && city.life) { const [x, z] = at(w / 2 + 5, d - 4.6); city.life.animals.push({ kind: 'dog', x, z, n: 1 }); }
}

