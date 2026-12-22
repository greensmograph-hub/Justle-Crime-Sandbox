import { Rng, clamp, dist2 } from '../core/rng';
import { makeNamer, ordinal } from './names';

/** City layout as plain data. Nothing here knows about rendering. Units are metres; +x is east, +z is south. */
export const NX = 7, NZ = 7;
export const ROAD_HALF = 5, SIDEWALK = 3, CURB = 0.15, GROUND_FLOOR = 3.6, FLOOR = 3.2, SHOP_DEPTH = 7;

export type DistrictKind = 'downtown' | 'oldtown' | 'projects' | 'industrial' | 'rowhouse';
export type BizKind = 'corner' | 'garden' | 'print' | 'bar' | 'diner' | 'laundry' | 'pawn' | 'garage' | 'barber' | 'phones' | 'video' | 'bank' | 'home';
export type Facing = 0 | 1 | 2 | 3; // north, south, west, east

export interface District { id: number; name: string; kind: DistrictKind; x: number; z: number }
export interface Corner { id: number; i: number; j: number; x: number; z: number; name: string; district: number; adj: number[] }
export interface Block { id: number; i: number; j: number; x0: number; z0: number; x1: number; z1: number; district: number; kind: 'built' | 'park' | 'lot' }
export interface Lot {
  id: number; block: number; x0: number; z0: number; x1: number; z1: number;
  face: Facing; floors: number; style: number; tint: number; corner: number;
  biz: BizKind | null; name: string;
}
export interface Strip { x0: number; z0: number; x1: number; z1: number }
export interface Spot { x: number; z: number; yaw: number }
export interface Prop { kind: 'lamp' | 'tree' | 'bin' | 'crate' | 'bench' | 'hydrant'; x: number; z: number; s: number }
export interface City {
  seed: number; districts: District[]; corners: Corner[]; blocks: Block[]; lots: Lot[]; alleys: Strip[];
  parked: Spot[]; props: Prop[]; gangs: string[]; roadX: number[]; roadZ: number[]; home: number;
  /** Open road edges, as pairs of corner ids. */
  edges: [number, number][];
}

/** Local frame of a lot: u runs right along the front as seen from the street, v runs into the building. */
export function lotFrame(l: Lot) {
  const w = l.face < 2 ? l.x1 - l.x0 : l.z1 - l.z0, d = l.face < 2 ? l.z1 - l.z0 : l.x1 - l.x0;
  const [ox, oz, rx, rz, nx, nz] = ([
    [l.x1, l.z0, -1, 0, 0, 1], [l.x0, l.z1, 1, 0, 0, -1],
    [l.x0, l.z0, 0, 1, 1, 0], [l.x1, l.z1, 0, -1, -1, 0],
  ] as const)[l.face];
  return { w, d, rx, rz, nx, nz, at: (u: number, v: number): [number, number] => [ox + rx * u + nx * v, oz + rz * u + nz * v] };
}
/** Yaw that looks out of the shop toward the street. Yaw 0 looks along -z. */
export const outwardYaw = (l: Lot) => [0, Math.PI, Math.PI / 2, -Math.PI / 2][l.face];
export function lotPoint(l: Lot, v: number): { x: number; z: number } {
  const f = lotFrame(l), [x, z] = f.at(f.w / 2, v);
  return { x, z };
}
export const shopDepth = (l: Lot) => Math.min(SHOP_DEPTH, lotFrame(l).d - 1);

const FLOORS: Record<DistrictKind, [number, number]> = { downtown: [5, 13], oldtown: [2, 5], projects: [4, 9], industrial: [1, 3], rowhouse: [2, 3] };
const MIX: Record<DistrictKind, [BizKind, number][]> = {
  downtown: [['bar', 3], ['diner', 3], ['print', 2], ['barber', 1], ['corner', 2], ['phones', 2]],
  oldtown: [['bar', 3], ['diner', 2], ['barber', 2], ['pawn', 2], ['corner', 3], ['laundry', 1], ['video', 2]],
  projects: [['corner', 4], ['laundry', 2], ['barber', 2], ['pawn', 1], ['diner', 1], ['video', 1], ['phones', 1]],
  industrial: [['garage', 3], ['garden', 2], ['print', 2], ['bar', 1]],
  rowhouse: [['corner', 3], ['garden', 2], ['diner', 1], ['laundry', 1], ['barber', 1], ['video', 1]],
};
const SUFFIX: Record<BizKind, string[]> = {
  corner: ['Deli', 'Mini Mart', 'Grocery'], garden: ['Garden Supply', 'Hydro & Seed'], print: ['Print & Copy', 'Paper Co'], phones: ['Phones & Pagers', 'Electronics', 'Net Cafe'], video: ['Video Rental', 'Video & Games'],
  bar: ['Tavern', 'Lounge', 'Bar'], diner: ['Diner', 'Grill', 'Kitchen'], laundry: ['Laundromat', 'Wash & Fold'],
  pawn: ['Pawn', 'Cash & Gold'], garage: ['Auto', 'Body Shop'], barber: ['Barbers', 'Cuts'], bank: ['Savings Bank'], home: ['Your place'],
};

export function generateCity(seed: number): City {
  const rng = new Rng(seed), names = makeNamer(rng);

  const axis = (n: number) => {
    const at = [0];
    for (let i = 0; i < n; i++) at.push(at[i] + rng.range(56, 82));
    const mid = at[n] / 2;
    return at.map(v => v - mid);
  };
  const roadX = axis(NX), roadZ = axis(NZ);

  // Districts: scattered centres, each with a character. Every kind but one is guaranteed to appear.
  const kinds = rng.shuffle<DistrictKind>(['downtown', 'oldtown', 'projects', 'industrial', 'rowhouse', rng.pick(['oldtown', 'projects', 'rowhouse'] as const)]);
  const districts: District[] = [];
  for (let k = 0; k < kinds.length; k++) {
    let best = { x: 0, z: 0 }, far = -1;
    for (let t = 0; t < 14; t++) {
      const x = rng.range(roadX[0], roadX[NX]), z = rng.range(roadZ[0], roadZ[NZ]);
      const d = Math.min(1e9, ...districts.map(o => dist2(x, z, o.x, o.z)));
      if (d > far) { far = d; best = { x, z }; }
    }
    districts.push({ id: k, name: names.district(), kind: kinds[k], ...best });
  }
  const districtAt = (x: number, z: number) =>
    districts.reduce((b, d) => (dist2(x, z, d.x, d.z) < dist2(x, z, b.x, b.z) ? d : b)).id;

  const cid = (i: number, j: number) => j * (NX + 1) + i;
  const sx = roadX.map(() => names.street()), corners: Corner[] = [];
  for (let j = 0; j <= NZ; j++) for (let i = 0; i <= NX; i++)
    corners.push({ id: cid(i, j), i, j, x: roadX[i], z: roadZ[j], name: `${sx[i]} & ${ordinal(j + 1)}`, district: districtAt(roadX[i], roadZ[j]), adj: [] });

  // Streets: a grid with some interior roads closed into alleys, never leaving a corner with fewer than three.
  const key = (a: number, b: number) => `${a}-${b}`, open = new Map<string, [number, number]>();
  for (const c of corners) {
    if (c.i < NX) open.set(key(c.id, c.id + 1), [c.id, c.id + 1]);
    if (c.j < NZ) open.set(key(c.id, c.id + NX + 1), [c.id, c.id + NX + 1]);
  }
  for (const [a, b] of open.values()) { corners[a].adj.push(b); corners[b].adj.push(a); }
  const alleys: Strip[] = [];
  for (const [a, b] of rng.shuffle([...open.values()])) {
    if (alleys.length >= 11) break;
    const A = corners[a], B = corners[b], vertical = A.i === B.i;
    if (vertical ? A.i === 0 || A.i === NX : A.j === 0 || A.j === NZ) continue;
    if (A.adj.length < 4 || B.adj.length < 4) continue;
    A.adj = A.adj.filter(n => n !== b); B.adj = B.adj.filter(n => n !== a);
    open.delete(key(a, b));
    alleys.push(vertical
      ? { x0: A.x - ROAD_HALF, x1: A.x + ROAD_HALF, z0: A.z + ROAD_HALF, z1: B.z - ROAD_HALF }
      : { x0: A.x + ROAD_HALF, x1: B.x - ROAD_HALF, z0: A.z - ROAD_HALF, z1: A.z + ROAD_HALF });
  }

  const blocks: Block[] = [], lots: Lot[] = [], props: Prop[] = [], parked: Spot[] = [];
  const nearestCorner = (x: number, z: number) => corners.reduce((b, c) => (dist2(x, z, c.x, c.z) < dist2(x, z, b.x, b.z) ? c : b)).id;
  for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) {
    const b: Block = {
      id: blocks.length, i, j, x0: roadX[i] + ROAD_HALF, x1: roadX[i + 1] - ROAD_HALF, z0: roadZ[j] + ROAD_HALF, z1: roadZ[j + 1] - ROAD_HALF,
      district: 0, kind: 'built',
    };
    b.district = districtAt((b.x0 + b.x1) / 2, (b.z0 + b.z1) / 2);
    const r = rng.next();
    if (r < 0.07) b.kind = 'park'; else if (r < 0.13) b.kind = 'lot';
    blocks.push(b);
    const kind = districts[b.district].kind;
    const x0 = b.x0 + SIDEWALK, x1 = b.x1 - SIDEWALK, z0 = b.z0 + SIDEWALK, z1 = b.z1 - SIDEWALK;

    for (const [px, pz] of [[b.x0 + 0.8, b.z0 + 0.8], [b.x1 - 0.8, b.z1 - 0.8], [(b.x0 + b.x1) / 2, b.z0 + 0.8], [(b.x0 + b.x1) / 2, b.z1 - 0.8]])
      props.push({ kind: 'lamp', x: px, z: pz, s: 1 });
    if (rng.chance(0.6)) props.push({ kind: 'hydrant', x: b.x0 + 0.8, z: rng.range(b.z0 + 6, b.z1 - 6), s: 1 });

    if (b.kind === 'park') {
      for (let t = 0; t < 16; t++) props.push({ kind: 'tree', x: rng.range(x0 + 1, x1 - 1), z: rng.range(z0 + 1, z1 - 1), s: rng.range(0.8, 1.5) });
      for (let t = 0; t < 4; t++) props.push({ kind: 'bench', x: rng.range(x0, x1), z: rng.pick([z0, z1]), s: 1 });
      continue;
    }
    if (b.kind === 'lot') {
      for (let x = x0 + 3; x < x1 - 2; x += 3.4) for (const z of [z0 + 4, z1 - 4]) if (rng.chance(0.45)) parked.push({ x, z, yaw: z < (z0 + z1) / 2 ? 0 : Math.PI });
      for (let t = 0; t < 5; t++) props.push({ kind: 'crate', x: rng.range(x0 + 2, x1 - 2), z: (z0 + z1) / 2 + rng.range(-2, 2), s: rng.range(0.8, 1.3) });
      continue;
    }

    const add = (lx0: number, lz0: number, lx1: number, lz1: number, face: Facing) => {
      const [f0, f1] = FLOORS[kind];
      const l: Lot = {
        id: lots.length, block: b.id, x0: lx0, z0: lz0, x1: lx1, z1: lz1, face, floors: rng.int(f0, f1),
        style: rng.int(0, 2), tint: rng.next(), corner: 0, biz: null, name: '',
      };
      const p = lotPoint(l, 0);
      l.corner = nearestCorner(p.x, p.z);
      if (rng.chance(0.34)) l.biz = rng.weighted(MIX[kind]);
      lots.push(l);
    };
    const split = (a: number, c: number, put: (p: number, q: number) => void) => {
      const n = Math.max(1, Math.round((c - a) / rng.range(11, 15))), w = (c - a) / n;
      for (let k = 0; k < n; k++) put(a + k * w + (k && rng.chance(0.25) ? 1.6 : 0), a + (k + 1) * w);
    };
    const depth = clamp((z1 - z0) * 0.32, 11, 17);
    split(x0, x1, (p, q) => add(p, z0, q, z0 + depth, 0));
    split(x0, x1, (p, q) => add(p, z1 - depth, q, z1, 1));
    const iz0 = z0 + depth + 1.8, iz1 = z1 - depth - 1.8;
    if (iz1 - iz0 >= 9) { add(x0, iz0, x0 + 13, iz1, 2); add(x1 - 13, iz0, x1, iz1, 3); }
    props.push({ kind: 'crate', x: (x0 + x1) / 2 + rng.range(-4, 4), z: (z0 + z1) / 2, s: 1.2 });
    for (let t = 0; t < 3; t++) props.push({ kind: 'bin', x: rng.range(x0, x1), z: rng.pick([b.z0 + 0.9, b.z1 - 0.9]), s: 1 });
    if (kind === 'rowhouse' || kind === 'oldtown')
      for (let x = b.x0 + 9; x < b.x1 - 6; x += 13) for (const z of [b.z0 + 0.9, b.z1 - 0.9]) if (rng.chance(0.5)) props.push({ kind: 'tree', x, z, s: rng.range(0.6, 0.9) });
  }

  // Kerbside parking along open streets.
  for (const [a, b] of open.values()) {
    const A = corners[a], B = corners[b], vertical = A.i === B.i, len = vertical ? B.z - A.z : B.x - A.x;
    for (let t = 14; t < len - 14; t += 7) for (const side of [-1, 1]) if (rng.chance(0.13))
      parked.push(vertical ? { x: A.x + side * 4, z: A.z + t, yaw: side > 0 ? 0 : Math.PI } : { x: A.x + t, z: A.z + side * 4, yaw: side > 0 ? -Math.PI / 2 : Math.PI / 2 });
  }

  // Home sits near the middle; the essentials are guaranteed to be close enough to walk to.
  const byHome = [...lots].sort((p, q) => {
    const a = lotPoint(p, 0), c = lotPoint(q, 0);
    return a.x ** 2 + a.z ** 2 - c.x ** 2 - c.z ** 2;
  });
  const homeLot = byHome[rng.int(0, 5)];
  homeLot.biz = 'home'; homeLot.name = 'Your place';
  const hp = lotPoint(homeLot, 0);
  const near = lots.filter(l => l !== homeLot).sort((p, q) => {
    const a = lotPoint(p, 0), c = lotPoint(q, 0);
    return dist2(a.x, a.z, hp.x, hp.z) - dist2(c.x, c.z, hp.x, hp.z);
  });
  const forced = new Set<number>();
  (['bar', 'garden', 'corner', 'diner', 'print', 'laundry', 'pawn', 'garage', 'bank', 'phones'] as BizKind[]).forEach((k, n) => {
    const l = near.slice(n < 3 ? 0 : 6).find(l2 => !forced.has(l2.id))!;
    l.biz = k; forced.add(l.id);
  });
  for (const l of lots) if (l.biz && l.biz !== 'home') l.name = l.biz === 'bank' ? 'City Savings Bank' : `${rng.chance(0.5) ? names.first() + "'s" : sx[corners[l.corner].i]} ${rng.pick(SUFFIX[l.biz])}`;

  return { seed, districts, corners, blocks, lots, alleys, parked, props, gangs: [names.gang(), names.gang()], roadX, roadZ, home: homeLot.id, edges: [...open.values()] };
}

export function blockAt(c: City, x: number, z: number): Block | null {
  for (const b of c.blocks) if (x >= b.x0 && x <= b.x1 && z >= b.z0 && z <= b.z1) return b;
  return null;
}
export function groundHeight(c: City, x: number, z: number): number {
  if (blockAt(c, x, z)) return CURB;
  for (const a of c.alleys) if (x >= a.x0 && x <= a.x1 && z >= a.z0 && z <= a.z1) return CURB;
  return 0;
}
export const nearestCornerId = (c: City, x: number, z: number) => {
  let b = 0, d = Infinity;
  for (const k of c.corners) { const q = dist2(x, z, k.x, k.z); if (q < d) { d = q; b = k.id; } }
  return b;
};
