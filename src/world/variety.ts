import type { Rng } from '../core/rng';
import type { MapKind } from './terrain';
import type { CityType } from './types';
import { BIG, CURB, DOCK_DEPTH, SIDEWALK, lotFrame, lotPoint, shoreRect, type Avenue, type BizKind, type Block, type City, type DistrictKind, type Dock, type Facing, type Landmark, type LandmarkKind, type Lot, type Prop, type PropKind, type Strip } from './city';

/**
 * What makes one city look and live unlike the next: which landmarks it has, how it mixes its buildings, and the things
 * people and animals do in its streets. All of it hangs off the `variety` option, so a city from before it stays as it was.
 */

/** Shops that came with variety, by district, on top of the older ones. */
export const FLOORS_NEW: Record<DistrictKind, [number, number]> = { downtown: [6, 14], oldtown: [2, 5], projects: [4, 9], industrial: [1, 3], rowhouse: [2, 3], suburb: [1, 2] };
export const MIX_NEW: Record<DistrictKind, [BizKind, number][]> = {
  downtown: [['gym', 2], ['liquor', 1], ['arcade', 1]], oldtown: [['records', 2], ['tattoo', 2], ['liquor', 1], ['arcade', 1]], projects: [['liquor', 2], ['tattoo', 1], ['gym', 1], ['arcade', 1]],
  industrial: [['gym', 1], ['liquor', 1]], rowhouse: [['liquor', 1], ['records', 1], ['gym', 1]], suburb: [],
};
/** Landmarks and groups of buildings that take most of a block. The compounds share theirs with a row of ordinary buildings. */
export const COMPOUNDS = ['canopy', 'garage', 'strip', 'site'] as const;
export type Compound = (typeof COMPOUNDS)[number];
export const isCompound = (k: LandmarkKind): k is Compound => (COMPOUNDS as readonly string[]).includes(k);
interface Wish { kind: LandmarkKind; where: DistrictKind[] }
const SIGNATURE: Record<CityType, LandmarkKind[]> = { metro: ['theater', 'museum'], border: ['market', 'arch'], resort: ['ferris', 'theater'], mill: ['mill', 'watertower'], capital: ['capitol', 'museum'], oldport: ['market', 'observatory'] };
const SETTING: Record<MapKind, LandmarkKind> = { classic: 'fountain', coast: 'ferris', river: 'arch', forks: 'observatory', islands: 'market', hills: 'observatory' };
const HOMES_OF: Partial<Record<LandmarkKind, DistrictKind[]>> = { theater: ['downtown', 'oldtown'], museum: ['downtown', 'oldtown'], capitol: ['downtown'], mill: ['industrial', 'projects'], market: ['oldtown', 'rowhouse', 'projects'], observatory: ['rowhouse', 'suburb', 'oldtown'], ferris: ['oldtown', 'downtown', 'rowhouse'], arch: ['downtown', 'oldtown'], fountain: ['downtown', 'oldtown', 'rowhouse'], watertower: ['suburb', 'industrial', 'rowhouse'] };
/** What this city wants beyond the older landmarks, most wanted first. A bigger city gets further down the list. */
export function wishes(type: CityType, map: MapKind, size: number): Wish[] {
  const mark = (kind: LandmarkKind): Wish => ({ kind, where: HOMES_OF[kind] ?? [] }), [a, b] = SIGNATURE[type], c = [SETTING[map], 'fountain', 'watertower'].find(k => k !== a && k !== b) as LandmarkKind;
  const list: Wish[] = [
    { kind: 'canopy', where: ['rowhouse', 'suburb', 'industrial'] }, mark(a), { kind: 'garage', where: ['downtown', 'oldtown'] }, mark(c), mark(b), { kind: 'strip', where: ['suburb', 'rowhouse'] },
    { kind: 'site', where: ['downtown', 'projects', 'industrial'] }, { kind: 'canopy', where: ['projects', 'oldtown', 'industrial'] },
    { kind: 'garage', where: ['downtown', 'projects'] }, { kind: 'strip', where: ['suburb', 'projects'] }, { kind: 'canopy', where: ['suburb', 'downtown', 'rowhouse'] },
  ];
  if (b !== 'watertower' && c !== 'watertower') list.push(mark('watertower'));
  return list.slice(0, size >= BIG ? 12 : size > 5 ? 8 : 3);
}
export const TITLES: Partial<Record<LandmarkKind, string>> = { theater: 'Palace Theater', museum: 'Museum', capitol: 'Capitol', mill: 'Textile Mill', market: 'Market Hall', observatory: 'Observatory', ferris: 'Wheel', arch: 'Gate', fountain: 'Fountain', watertower: 'Water Tower', canopy: 'Gas Station', garage: 'Parking', strip: 'Plaza', site: 'Building Site' };

/** Towers that stand over a downtown: how many, and how many floors, by the size of the city. */
export const towersOf = (size: number): { n: number; floors: [number, number] } => (size >= BIG ? { n: 7, floors: [20, 34] } : size > 5 ? { n: 4, floors: [15, 24] } : { n: 1, floors: [14, 17] });
/** Picks downtown lots with room for a tower, spread over the blocks, and makes them tall. */
export function raise(rng: Rng, size: number, lots: Lot[], blocks: Block[], downtown: (b: Block) => boolean) {
  const { n, floors } = towersOf(size), fit = rng.shuffle(lots.filter(l => blocks[l.block].kind === 'built' && downtown(blocks[l.block]) && !l.slant && !l.biz && !l.mark && lotFrame(l).w >= 10.5 && lotFrame(l).w <= 20 && lotFrame(l).d >= 12)), used = new Map<number, number>(), done: Lot[] = [];
  for (const most of [1, 2]) for (const l of fit) {
    if (done.length >= n) break; if (l.crown || (used.get(l.block) ?? 0) >= most) continue;
    l.floors = rng.int(floors[0], floors[1]); l.crown = rng.int(1, 5); used.set(l.block, (used.get(l.block) ?? 0) + 1); done.push(l);
  }
  return done;
}

/** Something people or animals do at one place. `yaw` is the way they look, and `n` the most there can be. */
export type Doing = 'cart' | 'news' | 'busker' | 'bench' | 'chess' | 'hoop' | 'cookout' | 'cafe' | 'bus' | 'smoke' | 'camp' | 'stretch' | 'sweep' | 'carwash' | 'photo' | 'payphone' | 'hustle' | 'preach' | 'fish' | 'haul' | 'dig' | 'garden' | 'mural' | 'pump' | 'dogs' | 'jog' | 'browse' | 'protest' | /* the looks of a block, see blockScene.ts */ 'jam' | 'hang' | 'meet' | 'vendor' | 'oils' | 'loiter' | 'rave' | 'stoop' | 'cards' | 'backyard' | 'foodline';
export type Critter = 'pigeons' | 'gulls' | 'sparrows' | 'crows' | 'rats' | 'cat' | 'dog';
export interface Doings { kind: Doing; x: number; z: number; yaw: number; n: number }
export interface Critters { kind: Critter; x: number; z: number; n: number }
export interface Life { spots: Doings[]; animals: Critters[] }

const YAW = [0, Math.PI, Math.PI / 2, -Math.PI / 2] as const;
/** Yaw of a facing: north looks along -z. */
export const yawOf = (f: Facing) => YAW[f];

interface Ground { seed: number; type: CityType; blocks: Block[]; lots: Lot[]; alleys: Strip[]; props: Prop[]; parked: readonly { x: number; z: number }[]; landmarks: Landmark[]; avenues: Avenue[]; dock: Dock; roadX: number[]; roadZ: number[]; kindOf: (b: Block) => DistrictKind; blocked: (x: number, z: number, g: number) => boolean }
/** Puts the things of a lively street in the city, and says who and what is to be found round them. Draws only from `rng`. */
export function enliven(rng: Rng, c: Ground): { props: Prop[]; life: Life } {
  const out: Prop[] = [], spots: Doings[] = [], animals: Critters[] = [];
  const spot = (kind: Doing, x: number, z: number, yaw = 0, n = 1) => { spots.push({ kind, x, z, yaw, n }); }, beast = (kind: Critter, x: number, z: number, n = 1) => { animals.push({ kind, x, z, n }); };
  const lotsIn = new Map<number, Lot[]>(); for (const l of c.lots) (lotsIn.get(l.block) ?? lotsIn.set(l.block, []).get(l.block)!).push(l);
  for (const b of c.blocks) {
    if (b.kind === 'water' || b.kind === 'hill') continue;
    const kind = c.kindOf(b), mine = lotsIn.get(b.id) ?? [], here = c.props.filter(p => p.x > b.x0 - 1 && p.x < b.x1 + 1 && p.z > b.z0 - 1 && p.z < b.z1 + 1), cars = c.parked.filter(p => p.x > b.x0 - 1 && p.x < b.x1 + 1 && p.z > b.z0 - 1 && p.z < b.z1 + 1), mark = c.landmarks.find(l => l.block === b.id && l.kind !== 'mast');
    const free = (x: number, z: number, r: number) => !c.blocked(x, z, r) && mine.every(l => x < l.x0 - r - 0.3 || x > l.x1 + r + 0.3 || z < l.z0 - r - 0.3 || z > l.z1 + r + 0.3) && here.every(p => Math.hypot(p.x - x, p.z - z) > r + 0.8) && cars.every(p => Math.hypot(p.x - x, p.z - z) > r + 2.2);
    const put = (k: PropKind, x: number, z: number, r: number, face: Facing = 0, tint = rng.next()): Prop | null => { if (!free(x, z, r)) return null; const p: Prop = { kind: k, x, z, s: 1, face, tint }; out.push(p); here.push(p); return p; };
    /** Along the kerb, facing the buildings, clear of doors, so that the walk past stays open. */
    const kerb = (k: PropKind, r: number, near?: Lot): Prop | null => {
      for (let t = 0; t < 7; t++) {
        const f = (near ? near.face : rng.int(0, 3)) as Facing, m = near ? lotPoint(near, 0) : null, u = m ? (f < 2 ? m.x : m.z) + rng.range(-4, 4) : f < 2 ? rng.range(b.x0 + 7, b.x1 - 7) : rng.range(b.z0 + 7, b.z1 - 7);
        const [x, z] = [[u, b.z0 + 0.8], [u, b.z1 - 0.8], [b.x0 + 0.8, u], [b.x1 - 0.8, u]][f]; const p = put(k, x, z, r, ([1, 0, 3, 2] as const)[f]); if (p) return p;
      }
      return null;
    };
    /** Anywhere inside, `m` metres in from the pavement. */
    const inside = (k: PropKind, r: number, m = 2, tries = 9): Prop | null => { for (let t = 0; t < tries; t++) { const p = put(k, rng.range(b.x0 + SIDEWALK + m, b.x1 - SIDEWALK - m), rng.range(b.z0 + SIDEWALK + m, b.z1 - SIDEWALK - m), r, rng.int(0, 3) as Facing); if (p) return p; } return null; };
    /** In front of a prop, `d` metres out along the way it faces. */
    const before = (p: Prop, d: number): [number, number] => { const [nx, nz] = ([[0, -1], [0, 1], [-1, 0], [1, 0]] as const)[p.face ?? 0]; return [p.x + nx * d, p.z + nz * d]; };
    const cx = (b.x0 + b.x1) / 2, cz = (b.z0 + b.z1) / 2;

    /** Places a two-stack loading bay (pallet + crate stack 4.4 m apart on a clear lane) and spawns loaders between them. */
    const placeHaul = (tries: number, margin: number, fixedYaw?: number): boolean => {
      const len = 4.4;
      for (let t = 0; t < tries; t++) {
        const x0 = rng.range(b.x0 + SIDEWALK + margin, b.x1 - SIDEWALK - margin);
        const z0 = rng.range(b.z0 + SIDEWALK + margin, b.z1 - SIDEWALK - margin);
        const face = (fixedYaw !== undefined ? undefined : rng.int(0, 3) as Facing);
        const yaw = fixedYaw ?? yawOf(face!);
        const fx = -Math.sin(yaw), fz = -Math.cos(yaw);
        const x1 = x0 + fx * len, z1 = z0 + fz * len;
        if (x1 < b.x0 + SIDEWALK + 1.5 || x1 > b.x1 - SIDEWALK - 1.5 || z1 < b.z0 + SIDEWALK + 1.5 || z1 > b.z1 - SIDEWALK - 1.5) continue;
        // Require start prop, end prop, and the entire walking lane between them to be completely clear.
        if (!free(x0, z0, 1.1) || !free(x1, z1, 1.1)) continue;
        if (!free(x0 + fx * 1.4, z0 + fz * 1.4, 0.8) || !free(x0 + fx * 2.2, z0 + fz * 2.2, 0.8) || !free(x0 + fx * 3.0, z0 + fz * 3.0, 0.8)) continue;
        const p0 = put('pallet', x0, z0, 0.9, face ?? 0);
        const p1 = p0 ? put('crate', x1, z1, 0.9, face ?? 0) : null;
        if (p0 && p1) { spot('haul', x0, z0, yaw, 2); return true; }
      }
      return false;
    };

    if (b.kind === 'dock') {
      const pier = c.dock.piers.find(p => p.block === b.id), on = c.dock.side < 2;
      if (pier) for (const t of [0.35, 0.6, 0.78]) { const e = rng.chance(0.5) ? 1 : -1, x = on ? (pier.x0 + pier.x1) / 2 + e * 2.6 : pier.x0 + (pier.x1 - pier.x0) * t, z = on ? pier.z0 + (pier.z1 - pier.z0) * t : (pier.z0 + pier.z1) / 2 + e * 2.6; spot('fish', x, z, on ? (e > 0 ? -Math.PI / 2 : Math.PI / 2) : e > 0 ? Math.PI : 0); }
      const s = shoreRect({ roadX: c.roadX, roadZ: c.roadZ }, c.dock.side, on ? cx : cz, DOCK_DEPTH - 4, on ? cx : cz, DOCK_DEPTH - 4); beast('gulls', s.x0, s.z0, 7);
      placeHaul(16, 2, yawOf(c.dock.side)) || placeHaul(12, 2);
      if (rng.chance(0.6)) beast('cat', cx + 6, cz); beast('rats', cx - 5, cz + 1, 2); continue;
    }
    if (b.kind === 'park') {
      const compact = !!mark, plaza = !!b.plaza;
      if (!compact) { const p = put(rng.pick(['statue', 'fountainlet', 'gazebo'] as const), cx, cz, 2.2, 0); if (p) { spot('photo', cx, b.z0 + SIDEWALK + 3, Math.PI, 2); beast('pigeons', cx + 3.5, cz - 3, 9); } }
      else beast('pigeons', cx + rng.range(-8, 8), b.z0 + 5, plaza ? 14 : 8);
      for (let n = 0; n < 2; n++) { const p = inside('chess', 1.2); if (p) spot('chess', p.x, p.z, yawOf(p.face!), 2); }
      const g = inside('grill', 1.8); if (g) { spot('cookout', g.x, g.z, yawOf(g.face!), 4); const q = put('picnic', g.x + 2.9, g.z, 1.2, 0); if (q) spot('bench', q.x, q.z - 0.66, Math.PI, 2); }
      if (kind === 'projects' || rng.chance(0.3)) { const h = inside('hoop', 3.2, 4); if (h) spot('hoop', h.x, h.z, yawOf(h.face!), 4); }
      const cart = kerb('foodcart', 1.3); if (cart) spot('cart', cart.x, cart.z, yawOf(cart.face!), 4);
      const [bx, bz] = [cx + rng.range(-9, 9), b.z1 - SIDEWALK - 2.2]; if (free(bx, bz, 1.5)) spot('busker', bx, bz, Math.PI, 5);
      spot('stretch', b.x0 + 9, cz + rng.range(-5, 5), 0, 4); spot('dogs', cx, cz, 0, 3); spot('jog', cx, cz, 0, 3); beast('sparrows', b.x1 - 8, b.z1 - 8, 6); if (rng.chance(0.5)) beast('crows', b.x0 + 7, b.z1 - 9, 3);
      for (const p of here) if (p.kind === 'bench') spot('bench', p.x, p.z, 0, 2);
      if (mark && (mark.kind === 'capitol' || mark.kind === 'clocktower' || mark.kind === 'museum') && rng.chance(mark.kind === 'capitol' ? 1 : 0.4)) spot('protest', cx - 9, b.z0 + 4.5, Math.PI, 7);
      if (mark) spot('photo', cx + rng.range(-5, 5), b.z0 + SIDEWALK + 1.2, Math.PI, 3);
      if (plaza) { for (const u of [b.x0 + 6, b.x1 - 6]) for (const v of [b.z0 + 6, b.z1 - 6]) put('planter', u, v, 0.9); spot('preach', cx + 11, b.z0 + 4, 0); }
      continue;
    }
    if (mark?.kind === 'canopy') { spot('pump', mark.x - 3.4, mark.z + 1.9, 0, 2); spot('smoke', mark.x + 7.6, mark.z + 6.6, 0, 2); }
    if (mark?.kind === 'site') spot('dig', mark.x, mark.z, 0, 4);
    if (mark?.kind === 'strip') { spot('smoke', cx + 6, mark.z + 5, 0, 2); beast('gulls', cx, mark.z - 2, 3); }
    if (b.kind === 'lot') { if (kind === 'projects' || kind === 'industrial') { const w = inside('wreck', 2.6, 4); if (w && rng.chance(0.6)) beast('cat', w.x + 1.9, w.z); const q = inside('firebarrel', 1.4, 5); if (q) spot('camp', q.x, q.z, 0, 4); } beast('crows', cx, cz, 4); continue; }

    // Streets with buildings on them.
    const shop = (...k: BizKind[]) => mine.filter(l => l.biz && k.includes(l.biz));
    if (kind === 'suburb') {
      for (const l of mine) if (l.yard) {
        const f = lotFrame(l), P = (u: number, v: number) => f.at(u, v); let [x, z] = P(f.w * 0.5 + 1.6, -l.yard - 0.35); put('postbox', x, z, 0.3, l.face);
        [x, z] = P(1.4, -1.1); put('hedge', x, z, 0.5, l.face); [x, z] = P(f.w - 1.4, -1.1); put('hedge', x, z, 0.5, l.face); if (rng.chance(0.5)) { [x, z] = P(rng.pick([1.8, f.w - 1.8]), -l.yard * 0.62); if (free(x, z, 0.7)) { const t: Prop = { kind: 'tree', x, z, s: rng.range(0.7, 1) }; out.push(t); here.push(t); } }
        const deed = rng.next(); [x, z] = P(f.w * 0.25, -2.6); if (deed < 0.16) spot('garden', x, z, yawOf(l.face) + Math.PI, 1); else if (deed < 0.26) spot('sweep', ...P(f.w * 0.5, -l.yard * 0.6), yawOf(l.face), 1); else if (deed < 0.36 && cars.some(p => Math.hypot(p.x - P(f.w + 2, -1)[0], p.z - P(f.w + 2, -1)[1]) < 3)) spot('carwash', ...P(f.w + 0.55, -1), yawOf(l.face) - Math.PI / 2, 1);
        const gx = P(f.w * 0.5, f.d + 2.6); if (rng.chance(0.75)) { const k = rng.pick(['pool', 'shed', 'grill', 'washline', 'gazebo', 'picnic'] as const), p = put(k, gx[0], gx[1], k === 'pool' ? 2 : 1.4, l.face); if (p?.kind === 'grill') spot('cookout', p.x, p.z, yawOf(l.face) + Math.PI, 4); }
        if (rng.chance(0.22)) beast('dog', ...P(f.w * 0.75, -2.4)); else if (rng.chance(0.2)) beast('cat', ...P(f.w * 0.3, -1.6));
      }
      beast('sparrows', cx, b.z0 + 5, 5); spot('dogs', cx, cz, 0, 2); if (rng.chance(0.5)) spot('jog', cx, cz, 0, 1); continue;
    }
    for (const l of shop('diner')) if (kind !== 'industrial' && rng.chance(0.75)) for (let n = 0; n < 2; n++) { const p = kerb('cafe', 0.75, l); if (p) spot('cafe', p.x, p.z, yawOf(p.face!), 2); }
    for (const l of shop('bar')) { const p = lotPoint(l, -0.7), f = lotFrame(l); spot('smoke', p.x + f.rx * 2.6, p.z + f.rz * 2.6, yawOf(l.face), 3); }
    for (const l of shop('jewelry', 'streetwear', 'video', 'records', 'phones')) if (rng.chance(0.6)) { const p = lotPoint(l, -0.9), f = lotFrame(l); spot('browse', p.x - f.rx * 2.2, p.z - f.rz * 2.2, yawOf(l.face) + Math.PI, 2); }
    if (kind === 'downtown') { for (let n = rng.int(2, 4); n > 0; n--) kerb('planter', 0.7); if (rng.chance(0.3)) kerb('clock', 0.6); for (const l of mine) if (l.floors > 7 && rng.chance(0.3)) { const p = lotPoint(l, -0.8), f = lotFrame(l); spot('smoke', p.x + f.rx * 3.4, p.z + f.rz * 3.4, yawOf(l.face), 2); } }
    if (kind === 'downtown' || kind === 'oldtown') { if (rng.chance(0.55)) { const p = kerb('foodcart', 1.3); if (p) spot('cart', p.x, p.z, yawOf(p.face!), 4); } if (rng.chance(0.45)) { const p = kerb('newsstand', 1.3); if (p) spot('news', p.x, p.z, yawOf(p.face!), 2); } if (rng.chance(0.5)) beast('pigeons', b.x0 + 1.6, cz, 7); }
    if (kind === 'oldtown' || kind === 'rowhouse' || kind === 'downtown') { if (rng.chance(0.7)) kerb('bikes', 1.1); }
    if (kind === 'oldtown' && rng.chance(0.35)) { const p = kerb('hydrant', 0.8); if (p) spot('hustle', p.x + (p.x < cx ? 1.1 : -1.1) * (p.face! > 1 ? 1 : 0), p.z + (p.z < cz ? 1.1 : -1.1) * (p.face! < 2 ? 1 : 0), yawOf(p.face!), 4); }
    for (let n = kind === 'downtown' ? 2 : kind === 'industrial' ? 1 : rng.int(0, 1); n > 0; n--) kerb('vent', 0.5);
    if (kind === 'projects') { const h = inside('hoop', 3, 14, 14); if (h) spot('hoop', h.x, h.z, yawOf(h.face!), 4); if (rng.chance(0.4)) inside('wreck', 2.4, 13); const q = inside('grill', 1.6, 13); if (q) spot('cookout', q.x, q.z, yawOf(q.face!), 4); inside('washline', 1.5, 13); }
    if (kind === 'rowhouse') { for (const k of ['washline', 'grill', 'shed'] as const) { const q = inside(k, 1.4, 13); if (q && k === 'grill') spot('cookout', q.x, q.z, yawOf(q.face!), 3); } for (const l of mine) if (!l.biz && rng.chance(0.12)) { const f = lotFrame(l); spot('sweep', ...f.at(f.w * 0.7, -0.9), yawOf(l.face), 1); } }
    if (kind === 'industrial') { placeHaul(14, 4); const q = inside('firebarrel', 1.3, 13); if (q) spot('camp', q.x, q.z, 0, 3); if (rng.chance(0.4)) kerb('portaloo', 0.8); }
    for (const p of here) {
      if (p.kind === 'busstop') spot('bus', p.x, p.z, p.face === undefined ? 0 : yawOf(p.face), 4);
      if (p.kind === 'payphone' && rng.chance(0.35)) spot('payphone', ...before(p, -0.75), yawOf(p.face ?? 0), 1);
      if (p.kind === 'dumpster') { if (rng.chance(kind === 'downtown' ? 0.25 : 0.6)) beast('rats', p.x + 1.2, p.z + 0.6, 2); if (rng.chance(0.25)) beast('cat', p.x - 1.3, p.z + 0.7); }
    }
  }
  // Alleys are out of the traffic, so there is room to live in them.
  for (const a of c.alleys) {
    const tall = a.z1 - a.z0 > a.x1 - a.x0, mx = (a.x0 + a.x1) / 2, mz = (a.z0 + a.z1) / 2, near = c.blocks.reduce((p, q) => { const d = (o: Block) => Math.hypot((o.x0 + o.x1) / 2 - mx, (o.z0 + o.z1) / 2 - mz); return d(q) < d(p) ? q : p; }), kind = c.kindOf(near), L = (tall ? a.z1 - a.z0 : a.x1 - a.x0) / 2 - 5;
    const clear = (x: number, z: number, r: number) => !c.blocked(x, z, r) && c.parked.every(p => Math.hypot(p.x - x, p.z - z) > r + 2.4) && c.props.every(p => Math.hypot(p.x - x, p.z - z) > r + 0.8);
    /** t runs along the alley from its middle, s across it. */
    const put = (k: PropKind, t: number, s: number, r: number, face: Facing) => { const x = tall ? mx + s : mx + t, z = tall ? mz + t : mz + s; if (!clear(x, z, r)) return null; const p: Prop = { kind: k, x, z, s: 1, face, tint: rng.next() }; out.push(p); return p; }, side = (s: number): Facing => (tall ? (s < 0 ? 3 : 2) : s < 0 ? 1 : 0), across: Facing = tall ? 3 : 1;
    if (kind === 'oldtown' || kind === 'downtown') {
      for (let t = -L; t <= L; t += 8) put('lights', t, 0, 0, across);
      if (rng.chance(0.5)) { for (let t = -L + 2; t < L; t += 5.2) for (const s of [-3.4, 3.4]) { if (!rng.chance(0.75)) continue; const p = put('stall', t, s, 1.4, side(s)); if (p && rng.chance(0.6)) spot('cart', p.x, p.z, yawOf(p.face!), 3); } }
      else for (let t = -L + 2; t < L; t += 3.4) for (const s of [-2.9, 2.9]) if (rng.chance(0.7)) { const p = put('cafe', t, s, 0.9, side(s)); if (p) spot('cafe', p.x, p.z, yawOf(p.face!), 2); }
      const [x, z] = tall ? [mx, mz + 1] : [mx + 1, mz]; spot('busker', x, z, 0, 5); beast('pigeons', x + 3, z - 3, 6);
    } else if (kind === 'projects' || kind === 'industrial') {
      const q = put('firebarrel', 1, 0.6, 1.2, 0); if (q) spot('camp', q.x, q.z, 0, 4); for (const [t, s] of [[-4, -3.2], [-7, 3.1], [5, 3.2], [8.5, -3.1]]) if (rng.chance(0.75)) put('tent', t, s, 1.4, side(s)); put('wreck', L - 2, -2.6, 2.4, across); beast('rats', mx + 1, mz + 3, 3); beast('cat', mx - 2, mz - 4); if (rng.chance(0.5)) spot('mural', tall ? a.x0 + 0.8 : mx, tall ? mz - 7 : a.z0 + 0.8, tall ? Math.PI / 2 : 0, 1);
    } else {
      for (let t = -L; t <= L; t += 6.5) for (const s of [-3.6, 3.6]) put(rng.pick(['planter', 'hedge'] as const), t, s, 0.7, side(s)); const p = put('chess', 3, 0, 1.2, 0); if (p) spot('chess', p.x, p.z, 0, 2); const h = put('hoop', -6, 0, 3, tall ? 1 : 3); if (h) spot('hoop', h.x, h.z, yawOf(h.face!), 3); beast('cat', mx + 2, mz + 6);
    }
  }
  return { props: out, life: { spots, animals } };
}
/** Whether a city was made with everything in this file. */
export const lively = (c: City) => !!c.life;
export { CURB };
