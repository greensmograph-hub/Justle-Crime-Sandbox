import { Rng } from '../core/rng';
import { inStrip, type Airport } from './airport';
import { footing, frontStep } from './backdoors';
import { CURB, ROAD_HALF, frontDoors, type Block, type City, type Strip } from './city';
import { BANK_OUT, BORE, crossingOf, inLake } from './country';

/**
 * The county's grass, weeds and bushes: where each one stands. They are only there to be looked at, so nothing is saved
 * and nothing bumps into them, and a county from an older save grows them too. They draw from their own random numbers.
 */
export const PLANTS = ['grass', 'meadow', 'dry', 'weed', 'daisy', 'thistle', 'fern', 'bush', 'berry', 'reed'] as const;
export type PlantKind = (typeof PLANTS)[number];
export interface Plant { kind: PlantKind; x: number; y: number; z: number; /** Height and width in metres. */ h: number; w: number; /** 0 to 1, which picks its colour. */ tint: number; flip: boolean }

/** How tall each grows at least and at most, and its width for a metre of height. */
const SIZE: Record<PlantKind, [number, number, number]> = {
  grass: [0.28, 0.5, 1.5], meadow: [0.42, 0.72, 1.1], dry: [0.4, 0.75, 1], weed: [0.25, 0.5, 1.3], daisy: [0.25, 0.4, 1.2],
  thistle: [0.45, 0.75, 0.8], fern: [0.35, 0.6, 1.5], bush: [0.55, 1.05, 1.35], berry: [0.5, 0.9, 1.3], reed: [0.6, 1.1, 0.7],
};
/** What grows in each sort of place, listed as often as it should turn up. */
const MIX = {
  verge: ['grass', 'grass', 'grass', 'meadow', 'dry', 'dry', 'weed', 'weed', 'daisy', 'thistle'],
  meadow: ['grass', 'grass', 'meadow', 'meadow', 'meadow', 'dry', 'weed', 'daisy', 'thistle', 'bush'],
  wood: ['grass', 'meadow', 'fern', 'fern', 'fern', 'weed', 'bush', 'bush', 'berry'],
  lawn: ['grass', 'grass', 'grass', 'weed', 'daisy'],
  shore: ['reed', 'reed', 'reed', 'meadow'],
} as const satisfies Record<string, readonly PlantKind[]>;
type Ground = keyof typeof MIX;

const grow = (s: Strip, g: number): Strip => ({ x0: s.x0 - g, x1: s.x1 + g, z0: s.z0 - g, z1: s.z1 + g });
const CELL = 16;
/** Rectangles filed by where they are, so a spot is only held against the ones near it. */
function patchwork() {
  const cells = new Map<number, Strip[]>(), key = (i: number, j: number) => i * 4096 + j;
  return {
    add(s: Strip) { for (let i = Math.floor(s.x0 / CELL); i <= Math.floor(s.x1 / CELL); i++) for (let j = Math.floor(s.z0 / CELL); j <= Math.floor(s.z1 / CELL); j++) { const k = key(i, j), c = cells.get(k); if (c) c.push(s); else cells.set(k, [s]); } },
    has: (x: number, z: number) => !!cells.get(key(Math.floor(x / CELL), Math.floor(z / CELL)))?.some(s => inStrip(s, x, z)),
  };
}

/** Everything growing wild in the county. */
export function wilds(city: City): Plant[] {
  const c = city.country; if (!c) return [];
  const rng = new Rng(city.seed ^ 0x6a09e667), out: Plant[] = [], bare = patchwork();
  const H = ROAD_HALF, X = c.roadX, Z = c.roadZ, area: Strip = { x0: X[0] - H, x1: X[X.length - 1] + H, z0: Z[0] - H, z1: Z[Z.length - 1] + H };
  const lots = city.lots.filter(l => l.x0 > c.west), props = city.props.filter(p => p.x > c.west), blocks = city.blocks.filter(b => b.x0 > c.west);

  // What must stay bare: buildings and the way to their doors, drives, whatever stands about, and where cars are left.
  for (const l of lots) {
    bare.add(grow(l, l.barn ? 1.6 : 0.9));
    for (const q of frontDoors(l)) bare.add(frontStep(l, q.u, l.barn ? 7 : l.yard ?? 4, l.barn ? 1.8 : 1));
    // The drive runs from the road up beside the house, as `gardens` in cityMesh.ts lays it.
    if (l.yard) { const far = l.yard + 8, b = city.blocks[l.block], z0 = l.face ? b.z1 - 3 - far : b.z0 + 3; bare.add({ x0: l.x1, x1: l.x1 + 3.9, z0, z1: z0 + far }); }
  }
  for (const p of props) if (p.kind !== 'tree' && p.kind !== 'bush' && p.kind !== 'hedge' && p.kind !== 'fence') bare.add(grow(footing(p), 0.5));
  // Fences, hedges and trunks take only their own ground, so that the growth can crowd up to them.
  for (const p of props) if (p.kind === 'fence' || p.kind === 'hedge' || p.kind === 'tree') bare.add(grow(footing(p), 0.05));
  for (const q of city.parked) if (q.x > c.west) bare.add({ x0: q.x - 2.6, x1: q.x + 2.6, z0: q.z - 2.6, z1: q.z + 2.6 });
  for (const f of c.farms) {
    for (const s of [...f.dirt, ...f.fields]) bare.add(grow(s, 0.4));
    if (f.silo) bare.add({ x0: f.silo.x - 3, x1: f.silo.x + 3, z0: f.silo.z - 3, z1: f.silo.z + 3 });
  }
  const field: Airport | undefined = c.airport;
  if (field) {
    const b = city.blocks[field.block];
    for (const s of [field.freight, field.runway, field.terminal, field.tower, field.hangar, field.gate]) bare.add(grow(s, 1));
    bare.add({ x0: field.terminal.x0 - 4.5, x1: field.gate.x1 + 3.5, z0: b.z0, z1: field.airside.z0 + 1 }); bare.add({ x0: field.hangar.x0 - 4.5, x1: field.hangar.x1 + 2.5, z0: field.hangar.z0 - 8.5, z1: field.hangar.z1 + 1 });
    for (const p of Object.values(field.spots)) bare.add({ x0: p.x - 1.5, x1: p.x + 1.5, z0: p.z - 1.5, z1: p.z + 1.5 });
  }

  // Where a bridge leads out, the river runs along the whole west side, and only the bank beside the road is left.
  if (crossingOf(city) === 'bridge') bare.add({ x0: area.x0 - 30, x1: area.x0 - BANK_OUT + 0.3, z0: area.z0 - 30, z1: area.z1 + 30 });

  // House blocks keep a pavement round them, and the block of shops is tarmac from side to side.
  const lawns = blocks.filter(b => b.kind === 'built' && !b.yard), wild = blocks.filter(b => b.kind !== 'built');
  const inside = (b: Block, x: number, z: number, g: number) => x > b.x0 + g && x < b.x1 - g && z > b.z0 + g && z < b.z1 - g;
  /** The ground at a spot, or nothing where nothing may grow. */
  const ground = (x: number, z: number): { y: number; on: Ground } | null => {
    if (bare.has(x, z)) return null;
    const b = blocks.find(q => inside(q, x, z, 0));
    if (b) {
      if (b.kind === 'built') return city.life && !b.yard && inside(b, x, z, 3.3) ? { y: CURB, on: 'lawn' } : null;
      if (b.kind === 'lake') {
        if (inStrip(grow(c.jetty, 2), x, z) || inLake(c, x, z)) return null;
        // Reeds crowd the water's edge.
        const wet = [[1.6, 0], [-1.6, 0], [0, 1.6], [0, -1.6]].some(([dx, dz]) => inLake(c, x + dx, z + dz));
        return { y: CURB, on: wet ? 'shore' : 'meadow' };
      }
      return { y: CURB, on: b.kind === 'wood' ? 'wood' : field?.block === b.id ? 'lawn' : 'meadow' };
    }
    if (inStrip(area, x, z) && (X.some(r => Math.abs(x - r) < H + 0.5) || Z.some(r => Math.abs(z - r) < H + 0.5))) return null;
    return { y: 0, on: 'verge' };
  };
  const plant = (x: number, z: number, only?: readonly PlantKind[], scale = 1): PlantKind | null => {
    const g = ground(x, z); if (!g) return null;
    const list: readonly PlantKind[] = only ?? MIX[g.on], kind = rng.pick([...list]), [lo, hi, wide] = SIZE[kind], h = rng.range(lo, hi) * scale * (g.on === 'lawn' ? 0.7 : 1);
    out.push({ kind, x, y: g.y, z, h, w: h * wide * rng.range(0.85, 1.15), tint: rng.next(), flip: rng.chance(0.5) });
    return kind;
  };
  /** A patch of one kind of plant with a few others among it, thick in the middle. */
  const clump = (x: number, z: number, n: number, r: number) => {
    const g = ground(x, z); if (!g) return;
    const lead = rng.pick([...MIX[g.on]]) as PlantKind;
    for (let i = 0; i < n; i++) { const a = rng.range(0, Math.PI * 2), d = r * rng.next(); plant(x + Math.cos(a) * d, z + Math.sin(a) * d, i === 0 || rng.chance(0.55) ? [lead] : undefined, 1.1 - (d / r) * 0.35); }
  };
  /** Clumps spread over a piece of ground, one to so many square metres. */
  const spread = (s: Strip, each: number, n: [number, number], r = 1.3) => { for (let k = Math.round(((s.x1 - s.x0) * (s.z1 - s.z0)) / each); k > 0; k--) clump(rng.range(s.x0, s.x1), rng.range(s.z0, s.z1), rng.int(n[0], n[1]), r * rng.range(0.6, 1.5)); };

  for (const b of wild) if (b.kind === 'wood') spread(b, 7, [3, 8]); else if (b.kind === 'lake') spread(b, 6, [3, 8]); else if (field?.block === b.id) spread(b, 60, [2, 4]); else spread(b, 6, [3, 8]);
  for (const b of lawns) spread(b, 40, [1, 4], 0.8);
  // Verges: from the edge of the outermost roads to where the hills begin, save where the road goes on out of the county.
  const gate = c.gates[1], wide = 6.5;
  for (const side of [0, 1, 2, 3] as const) {
    const onX = side < 2, s: Strip = onX ? { x0: area.x0 - wide, x1: area.x1 + wide, z0: side ? area.z1 : area.z0 - wide, z1: side ? area.z1 + wide : area.z0 } : { x0: side === 2 ? area.x0 - wide : area.x1, x1: side === 2 ? area.x0 : area.x1 + wide, z0: area.z0, z1: area.z1 };
    if (side === gate.side) { const q = BORE + 4; bare.add(onX ? { x0: gate.t - q, x1: gate.t + q, z0: s.z0, z1: s.z1 } : { x0: s.x0, x1: s.x1, z0: gate.t - q, z1: gate.t + q }); }
    spread(s, 4.5, [2, 7]);
  }
  // Thicker round the foot of every tree and along every fence and hedge.
  for (const p of props) {
    if (p.kind === 'tree') for (let i = rng.int(3, 7); i > 0; i--) { const a = rng.range(0, Math.PI * 2), d = rng.range(0.4, 2.2); plant(p.x + Math.cos(a) * d, p.z + Math.sin(a) * d); }
    else if (p.kind === 'fence' || p.kind === 'hedge') { const along = (p.face ?? 0) < 2; for (let i = rng.int(2, 4); i > 0; i--) { const t = rng.range(-1.1, 1.1), d = rng.range(0.15, 0.7) * (rng.chance(0.5) ? 1 : -1); plant(p.x + (along ? t : d), p.z + (along ? d : t), undefined, 0.95); } }
  }
  return out;
}

/** Render-only ground, sampled on the same triangles as the visible hillside.
 * A positive pad marks a town block with a terraced toe and houses on top. */
export interface Hillside {
  bounds: Strip;
  pad: number;
  seed: number;
  height(x: number, z: number): number;
}

export function hillCover({bounds:s, pad, seed, height}: Hillside): Plant[] {
  const out: Plant[] = [], rng = new Rng(seed ^ 0x269f17);
  const count = (s.x1-s.x0)*(s.z1-s.z0)*(pad ? .66 : .26);
  for (let i=0; i<count; i++) {
    const x = rng.range(s.x0,s.x1), z = rng.range(s.z0,s.z1);
    const edge = Math.min(x-s.x0,s.x1-x,z-s.z0,s.z1-z);
    if (edge < .8 || (pad && (edge > pad-.8 || (edge > 2.35 && edge < 3.7)))) continue;
    const bed = pad && edge < 2.35;
    const kind = bed ? rng.pick(MIX.meadow) : rng.pick(MIX.wood);
    const [lo,hi,wide] = SIZE[kind], h = rng.range(lo,hi);
    out.push({kind,x,z,y:height(x,z),h,w:h*wide*rng.range(.85,1.15),tint:rng.next(),flip:rng.chance(.5)});
  }
  return out;
}
