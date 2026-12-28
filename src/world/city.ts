import type { Atm } from './atms';
import { Rng, clamp, dist2 } from '../core/rng';
import { makeNamer, ordinal } from './names';
import type { CarLot } from './carlots';
import { shapeOf, type CityType } from './types';
import { backDoorsOf, backStep, footing, frontStep, meets } from './backdoors';
import { backyards } from './backyards';
import { backGardens, yards } from './yards';
import { dealBrands, type BrandId } from './brands';
import { FLOORS_NEW, MIX_NEW, TITLES, enliven, isCompound, raise, wishes, type Compound, type Life } from './variety';
import { BANK_OUT, FILLS, addCountry, inBore, inLake, outOfTown, type Country } from './country';
import { carve, quaySpan, terrain, type MapKind } from './terrain';

/** City layout as plain data. Nothing here knows about rendering. Units are metres; +x is east, +z is south. */
/** Blocks along each side of a city unless a new game asks for another size. */
export const GRID = 7;
export const ROAD_HALF = 5, SIDEWALK = 3, CURB = 0.15, GROUND_FLOOR = 3.6, FLOOR = 3.2, SHOP_DEPTH = 7;

export type DistrictKind = 'downtown' | 'oldtown' | 'projects' | 'industrial' | 'rowhouse' | 'suburb';
export type BizKind = 'corner' | 'garden' | 'print' | 'bar' | 'diner' | 'laundry' | 'pawn' | 'garage' | 'barber' | 'phones' | 'video' | 'streetwear' | 'jewelry' | 'chop' | 'miner' | 'clicks' | 'render' | 'bank' | 'checks' | 'gas' | 'liquor' | 'gym' | 'tattoo' | 'records' | 'arcade' | 'gallery' | 'cycles' | 'home';
export type Facing = 0 | 1 | 2 | 3; // north, south, west, east

export interface District { id: number; name: string; kind: DistrictKind; x: number; z: number }
export interface Corner { id: number; i: number; j: number; x: number; z: number; name: string; district: number; adj: number[]; /** Out in the county: the roads that meet here. Nobody holds a crossroads out there, so `adj` stays empty. */ roads?: number[]; /** Streets from here that are walled off just now, by the corner at their far end. Set while playing (sim/rundown.ts), never saved. */ shut?: number[] }
export interface Block { id: number; i: number; j: number; x0: number; z0: number; x1: number; z1: number; district: number; kind: 'built' | 'park' | 'lot' | 'dock' | 'water' | 'hill' | /** Only out in the county. */ 'field' | 'wood' | 'lake'; cut?: Cut; /** Paved over for one of the big public buildings. */ plaza?: true; /** The part that a gas station, a garage, a row of shops or a building site stands on. */ yard?: Strip }
/** Centre line of an avenue that crosses a block: a point on it and its unit normal. */
export interface Cut { x: number; z: number; nx: number; nz: number }
export interface Lot {
  id: number; block: number; x0: number; z0: number; x1: number; z1: number;
  face: Facing; floors: number; style: number; tint: number; corner: number;
  biz: BizKind | null; name: string;
  /** Set on the buildings beside an avenue: the lot is only the part of its rectangle on the near side of this line. */
  slant?: Slant;
  /** Set on the few landmarks you can go inside. */
  mark?: Marked;
  /** The self-storage building, see storage.ts. */ storage?: boolean;
  /** The lobby that was Central Booking before the station house went up. It is still planned as it was then. */
  former?: true;
  /** A police station or a clinic, in the lobby of a tall building. Nothing that can be owned changes. */
  civic?: Civic;
  /** On banks: a small branch rather than the main bank. */ branch?: boolean;
  /** The chain it belongs to. */ brand?: BrandId; /** What the building was laid out for, where a gallery has since moved in. */ was?: BizKind;
  /** A building that went up on a construction site during the game, see growth.ts. */ grown?: Grown;
  /** On houses with a front garden: how far they stand back from the pavement. */ yard?: number;
  /** A barn: a shed under a high roof, out on a farm. */ barn?: true;
  /** The salt contact holds court in this building's cellar club. */
  salt?: boolean;
  /** A club that is not in a cellar, see nightspots.ts. */ nightspot?: 'street' | 'warehouse' | 'supper';
  /** A club that has its whole floor. */ bigClub?: boolean;
  /** On skyscrapers: which top they have. */ crown?: number;
  /** On banks and check cashers: 0 a poor neighbourhood, 1 ordinary, 2 money. */ wealth?: Wealth;
}
export type Civic = 'police' | 'clinic';
export type GrownKind = 'commercial' | 'residential' | 'industrial';
/** `in` holds the places somebody has moved into. The rest of a new building stands empty. */
export interface Grown { kind: GrownKind; in: Set<number> }
/** A place in a new building that nobody has moved into yet. */
export const vacant = (l: Lot, place: number) => !!l.grown && !l.grown.in.has(place);
export type Wealth = 0 | 1 | 2;
export const wealthOf = (kind: DistrictKind): Wealth => (kind === 'downtown' ? 2 : kind === 'projects' || kind === 'industrial' ? 0 : 1);
/** Landmarks with rooms: half their width, how far their front and back are from the middle, how many floors, and the height of their walls. */
export const MARKS = { clocktower: { half: 3.4, front: 3.4, back: 3.4, floors: 7, h: 31 }, church: { half: 5, front: 6, back: 12, floors: 1, h: 14 }, powerplant: { half: 11, front: 2, back: 9, floors: 1, h: 12 }, lighthouse: { half: 1.6, front: 1.6, back: 1.6, floors: 1, h: 13.2 }, cityhall: { half: 13, front: 8, back: 10, floors: 1, h: 11 },
  theater: { half: 8, front: 9, back: 11, floors: 1, h: 12 }, museum: { half: 10, front: 7, back: 9, floors: 1, h: 9 }, capitol: { half: 9, front: 8, back: 10, floors: 1, h: 14 }, mill: { half: 10, front: 6, back: 8, floors: 1, h: 9 }, market: { half: 11, front: 8, back: 8, floors: 1, h: 8 }, observatory: { half: 6.5, front: 6.5, back: 6.5, floors: 1, h: 8 }, terminal: { half: 14, front: 9.5, back: 9.5, floors: 1, h: 4.6 }, precinct: { half: 8, front: 8.5, back: 8.5, floors: 1, h: 7.6 }, substation: { half: 6, front: 6, back: 6, floors: 1, h: 5.4 } } as const;

export type Marked = keyof typeof MARKS;
/** A line across a lot, in its u and v. Inside is where a * u + b * v <= c. (a, b) is a unit vector and b is never negative. */
export interface Slant { a: number; b: number; c: number }
export interface Strip { x0: number; z0: number; x1: number; z1: number }
export interface Spot { x: number; z: number; yaw: number; /** A car that is always of this kind. */ kind?: 'police' }
export type PropKind = 'lamp' | 'tree' | 'bin' | 'crate' | 'bench' | 'hydrant' | 'payphone' | 'news' | 'mailbox' | 'dumpster' | 'barrel' | 'cone' | 'pallet' | 'busstop' | 'atm' | 'container' | 'bollard' | 'bush' | 'fence' | Flavor;
/** Things that came with variety. They are drawn in src/render/flavor.ts. */
export type Flavor = 'foodcart' | 'newsstand' | 'stall' | 'cafe' | 'bikes' | 'planter' | 'clock' | 'vent' | 'lights' | 'statue' | 'fountainlet' | 'gazebo' | 'chess' | 'hoop' | 'grill' | 'picnic' | 'tent' | 'firebarrel' | 'wreck' | 'portaloo' | 'postbox' | 'hedge' | 'pool' | 'shed' | 'washline';
export type FenceKind = 'rails' | 'picket' | 'chain' | 'slabs' | 'brick' | /** Across an alley as wide as the prop's `s`, standing open or shut for good. */ 'gate' | 'shutgate';
/** `face` is the side a prop's front looks toward; `tint` picks its colour. */
export interface Prop { kind: PropKind; x: number; z: number; s: number; face?: Facing; tint?: number; fence?: FenceKind; /** A lamp whose post something else draws, as on the car lots. */ bare?: boolean }
/** A diagonal street between two corners, crossing one block. Also listed in `edges` and `adj`. */
export interface Avenue { a: number; b: number; block: number }
/** Elevated line along one street: axis 'z' runs north to south at x = at. The station is centred at `station` along the axis. */
export interface Rail { axis: 'x' | 'z'; at: number; line: number; columns: { x: number; z: number }[]; station: number }
export type LandmarkKind = 'clocktower' | 'church' | 'obelisk' | 'gasholder' | 'powerplant' | 'lighthouse' | 'mast' | 'crane' | 'theater' | 'museum' | 'capitol' | 'mill' | 'market' | 'observatory' | 'ferris' | 'arch' | 'fountain' | 'watertower' | 'cityhall' | 'precinct' | 'substation' | Compound;
/** `y` is the height the landmark stands on. */
export interface Landmark { kind: LandmarkKind; name: string; x: number; z: number; y: number; block: number; /** On compounds: the ground it covers. */ w?: number; d?: number; /** How far the obelisk's paving reaches, where something stands close by. */ paved?: number }
/** An advert board. x, z is the middle of its face and y its lower edge. */
export interface Billboard { x: number; z: number; y: number; w: number; h: number; face: Facing; ad: number; block: number }
/** The outline of a building in a sharp corner beside an avenue. `lot` is the building itself. */
export interface Wedge { block: number; poly: Pt[]; floors: number; style: number; tint: number; lot: number }
export type Pt = [number, number];
/** Quay on one side of the city, spanning t0 to t1 along that side. */
export interface Dock { side: Facing; t0: number; t1: number; piers: (Strip & { block: number })[] }
export interface City {
  /** Worked out on every load, see carlots.ts. */ carLots?: CarLot[]; /** And atms.ts. */ atms?: Atm[];
  seed: number; districts: District[]; corners: Corner[]; blocks: Block[]; lots: Lot[]; alleys: Strip[];
  parked: Spot[]; props: Prop[]; gangs: string[]; roadX: number[]; roadZ: number[]; home: number;
  /** Open road edges, as pairs of corner ids. Avenue edges join corners that differ in both i and j. */
  edges: [number, number][];
  avenues: Avenue[]; rail: Rail; landmarks: Landmark[]; billboards: Billboard[]; wedges: Wedge[]; dock: Dock;
  map: MapKind;
  /** Tiles of water and hillside inside the grid, and the road edges that are bridges. */
  water: Strip[]; high: Strip[]; bridges: [number, number][];
  /** Wooded hills stand all round, past every side but the quay's. */
  ringed: boolean;
  /** What sort of city it is, and what goes on in its streets. Only on cities made with variety. */
  type?: CityType; life?: Life;
  /** The land outside town, on cities made with it. */
  country?: Country;
}

export const DOCK_DEPTH = 36, ADS = 12;
/** From this many blocks a side a city has skyscrapers. */
export const BIG = 9;
/** Signed distance from an avenue's centre line. */
export const offCut = (c: Cut, x: number, z: number) => (x - c.x) * c.nx + (z - c.z) * c.nz;
/** The part of a polygon where a*x + b*z >= c. */
export function clip(poly: Pt[], a: number, b: number, c: number): Pt[] {
  const out: Pt[] = [];
  poly.forEach((p, i) => {
    const q = poly[(i + 1) % poly.length], dp = p[0] * a + p[1] * b - c, dq = q[0] * a + q[1] * b - c;
    if (dp >= 0) out.push(p);
    if (dp >= 0 !== dq >= 0) { const t = dp / (dp - dq); out.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]); }
  });
  return out;
}
export const rectPoly = (s: Strip): Pt[] => [[s.x0, s.z0], [s.x1, s.z0], [s.x1, s.z1], [s.x0, s.z1]];
/** The piece of a rectangle on one side (1 or -1) of an avenue, at least `gap` from its centre line. */
export const besideCut = (s: Strip, c: Cut, side: number, gap: number) => clip(rectPoly(s), c.nx * side, c.nz * side, (c.x * c.nx + c.z * c.nz) * side + gap);
/** Rectangle on the waterfront: t runs along the shore, q runs out to sea from the edge of the last street. */
export function shoreRect(c: { roadX: number[]; roadZ: number[] }, side: Facing, t0: number, q0: number, t1: number, q1: number): Strip {
  const X0 = c.roadX[0] - ROAD_HALF, X1 = c.roadX[c.roadX.length - 1] + ROAD_HALF, Z0 = c.roadZ[0] - ROAD_HALF, Z1 = c.roadZ[c.roadZ.length - 1] + ROAD_HALF;
  return [{ x0: t0, x1: t1, z0: Z0 - q1, z1: Z0 - q0 }, { x0: t0, x1: t1, z0: Z1 + q0, z1: Z1 + q1 }, { x0: X0 - q1, x1: X0 - q0, z0: t0, z1: t1 }, { x0: X1 + q0, x1: X1 + q1, z0: t0, z1: t1 }][side];
}
const mid = (s: Strip) => ({ x: (s.x0 + s.x1) / 2, z: (s.z0 + s.z1) / 2 });
export const lotHeight = (l: Lot) => GROUND_FLOOR + (l.floors - 1) * FLOOR;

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
/** Walls are this thick on the street side, and a service passage this wide runs beside every shop to the stairs. */
export const WALL = 0.35, PASSAGE = 2.6;
/** A police station house, the full one or a small one. */
export const isStation = (l: Lot) => l.mark === 'precinct' || l.mark === 'substation';
/** Depths of the shared skeleton at the back of every building: the corridor from c0 to c1, then stairs, lift and back rooms from s0. */
export function skeleton(l: Lot) {
  // Slanted buildings have their stairs right behind the street door instead, where they are deepest.
  if (l.slant || (l.mark && !isStation(l))) return { c0: WALL, c1: 1.75, s0: 1.87, s1: 2.32, back: 5.42, u: core(l) };
  const { d } = lotFrame(l), s0 = d - 3.9; return { c0: s0 - 1.52, c1: s0 - 0.12, s0, s1: s0 + 0.45, back: d - WALL, u: 0 };
}
/** How far along the front the stairs start. They keep to the square end of a slanted building, which may be on the right. */
export const core = (l: Lot) => (l.slant && l.slant.a < 0 ? lotFrame(l).w - 3.1 : 0);
/** How far back a lot goes at u, leaving `gap` before the slanted wall. */
export const depthAt = (l: Lot, u: number, gap = 0) => { const { d } = lotFrame(l); return l.slant ? Math.min(d, (l.slant.c - gap - l.slant.a * u) / l.slant.b) : d; };
/** Whether a point in a lot's u and v is on the near side of its slanted wall. */
export const within = (l: Lot, u: number, v: number, gap = 0) => !l.slant || l.slant.a * u + l.slant.b * v <= l.slant.c - gap;
/** Whether a point in the city is in a building. */
export function onLot(l: Lot, x: number, z: number) {
  if (!(x > l.x0 && x < l.x1 && z > l.z0 && z < l.z1)) return false;
  if (!l.slant) return true;
  const f = lotFrame(l), [ox, oz] = f.at(0, 0); return within(l, (x - ox) * f.rx + (z - oz) * f.rz, (x - ox) * f.nx + (z - oz) * f.nz);
}
/** Cuts a box in a lot's u and v into strips that stop inside the thickness of the slanted wall. Buildings without one get their box back whole. */
export function slice(l: Lot, u0: number, v0: number, u1: number, v1: number, put: (u0: number, v0: number, u1: number, v1: number) => void) {
  const s = l.slant; if (!s || s.a * (s.a > 0 ? u1 : u0) + s.b * v1 <= s.c) { put(u0, v0, u1, v1); return; }
  const step = WALL / Math.abs(s.a), on = (s.c - s.b * v1) / s.a, k = Math.sign(s.a), far = k > 0 ? u1 : u0; let t = k > 0 ? u0 : u1;
  if ((on - t) * k > 0) { put(Math.min(t, on), v0, Math.max(t, on), v1); t = on; }
  while ((far - t) * k > 1e-6) { const n = k > 0 ? Math.min(far, t + step) : Math.max(far, t - step), end = (s.c - s.a * n) / s.b; if (end <= v0) return; put(Math.min(t, n), v0, Math.max(t, n), Math.min(v1, end)); t = n; }
}
/** Slanted buildings are measured from their square end: this turns a stretch t0 to t1 from there into u. */
export const fromCore = (l: Lot, t0: number, t1: number): [number, number] => (core(l) ? [lotFrame(l).w - t1, lotFrame(l).w - t0] : [t0, t1]);
/** Where the side room of a slanted building starts, past the stairs, and the shops that fit in one. */
export const SIDE = 2.87, TIP_SHOP = 5.5, TIP_BACK = 1.6;
/** A corner shop starts past a passage that leads from the hall to its back rooms. */
export const SHOP_SIDE = 4.3;
/** How far from the square end a slanted building is still this deep inside. */
export const reachOf = (l: Lot, deep: number) => { const s = l.slant!, { w } = lotFrame(l); return Math.min(w - WALL, core(l) ? w - (s.c - WALL - s.b * deep) / s.a : (s.c - WALL - s.b * deep) / s.a); };
/** The stretch of the front that a shop takes up. */
export const shopSpan = (l: Lot): [number, number] => (l.slant ? fromCore(l, SHOP_SIDE, Math.min(SHOP_SIDE + 9.5, reachOf(l, TIP_SHOP + TIP_BACK))) : [layout(l).a, layout(l).b]);
/** The room in the tip past a corner shop: where it starts and how far its way in reaches, from the square end. Null when nobody could squeeze through. */
export function tipRoom(l: Lot): [number, number] | null { const [a, b] = shopSpan(l), t0 = SHOP_SIDE + b - a + 0.12, far = reachOf(l, TIP_SHOP + 0.12) - 0.3; return far - t0 > 1.4 ? [t0, far] : null; }
/** From the front of the shop floor to its back wall. */
export const shopDepth = (l: Lot) => (l.slant ? TIP_SHOP : layout(l).deep);
export const shopCentre = (l: Lot) => { const [a, b] = shopSpan(l); return (a + b) / 2; };
/** Anything that can be owned has a place id: the lot's own id for its main ground-floor room, plus 1000 for each further unit. */
export const lotOf = (place: number) => place % 1000;
/** Big residential and office buildings open into a lobby instead of a passage. */
export const hasLobby = (l: Lot) => !l.storage && !streetShop(l) && !l.slant && !l.mark && l.floors >= 5;
/** Where the door from the street to the stairs stands. */
export const entryU = (l: Lot) => (hasLobby(l) || l.mark || openBarn(l) ? lotFrame(l).w / 2 : core(l) + 1.4);
/** Barns a save holds on to as they were inside, with rooms and a cellar, because the player has something in them. */
const oldBarns = new WeakSet<Lot>();
export const keepOldBarn = (l: Lot, on = true) => { if (on) oldBarns.add(l); else oldBarns.delete(l); };
/** A barn that is one open floor under a high roof, with wide doors, stalls and a hayloft. */
export const openBarn = (l: Lot) => !!l.barn && !oldBarns.has(l);
/** How wide its doors are. */
export const BARN_DOOR = 4.4;

// ---------- how much room a business takes ----------
/** What a business wants: how wide and how deep its shop floor is, in metres, and how often it is up a floor in an office suite instead of on the street. */
interface Size { w: [number, number]; d: [number, number]; up?: number }
const ALL = 99, SIZES: Partial<Record<BizKind, Size>> = {
  // Counters with a few customers at a time.
  jewelry: { w: [4.8, 6], d: [6.3, 7.2], up: 0.35 }, barber: { w: [4.8, 6.4], d: [6.2, 7.4], up: 0.25 }, phones: { w: [4.8, 7], d: [6.2, 7.8], up: 0.3 }, pawn: { w: [5, 6.6], d: [6.6, 9.2] },
  // Shops to walk around in. Launderettes are long and narrow.
  print: { w: [5.6, 8], d: [6.4, 7.8], up: 0.3 }, laundry: { w: [5.2, 6.8], d: [8.6, 11.4] }, video: { w: [6.2, 9.4], d: [7.4, 9.4] }, streetwear: { w: [5.4, 10], d: [7.4, 11.4], up: 0.2 }, corner: { w: [5.2, 7.4], d: [6.4, 8.4] },
  liquor: { w: [5.4, 8], d: [6.4, 9] }, tattoo: { w: [4.8, 6.6], d: [6.4, 8.4], up: 0.25 }, records: { w: [5.6, 8.4], d: [7, 9.4] }, arcade: { w: [7, 12], d: [8, 11.4] }, gym: { w: [9, 16], d: [ALL, ALL] }, gas: { w: [9, 13], d: [ALL, ALL] },
  diner: { w: [7.5, 13], d: [6.6, 8.4] }, bar: { w: [5.8, 10.5], d: [8.6, 11.4] },
  // Offices full of machines, and sheds with as much floor as they can get.
  clicks: { w: [7, 12], d: [7, 11.4], up: 1 }, render: { w: [6.5, 10.5], d: [6.5, 9.2], up: 1 }, garden: { w: [10, 17], d: [ALL, ALL] }, garage: { w: [12, 20], d: [ALL, ALL] }, chop: { w: [12, 20], d: [ALL, ALL] }, miner: { w: [9, 18], d: [ALL, ALL] },
};
/** Grocers are supermarkets, and mini marts lie in between. The rest of the corner stores are small. */
const sizeOf = (l: Lot): Size | undefined => ((l.was ?? l.biz) !== 'corner' ? SIZES[(l.was ?? l.biz)!] : /Grocery/.test(l.name) ? { w: [11, 18], d: [ALL, ALL] } : /Mart/.test(l.name) ? { w: [7.4, 10], d: [7.4, 9.4] } : SIZES.corner);
/** Buildings a save from before sizes differed holds on to, because the player has things in them. And those in the industrial parts of town. Both are kept beside the city, not in it, so a city is still what its seed makes it. */
const settled = new WeakSet<Lot>(), sheds = new WeakSet<Lot>();
export const settle = (l: Lot) => { settled.add(l); };
export const isSettled = (l: Lot) => settled.has(l);
/** Buildings a save from before offices were divided holds on to, because something in it points at a room in them. */
const whole = new WeakSet<Lot>();
export const keepWhole = (l: Lot) => { whole.add(l); };
/** Body shops and chop shops are in warehouse spaces: the shop floor goes up two floors, unless a save holds something of the player's up there. */
const lowBay = new WeakSet<Lot>();
export const keepLowBay = (l: Lot, on = true) => { if (on) lowBay.add(l); else lowBay.delete(l); };
export const highBay = (l: Lot) => (l.biz === 'garage' || l.biz === 'chop') && !l.slant && !l.mark && !l.civic && !l.former && l.floors > 1 && !lowBay.has(l);
/** Buildings that are a warehouse and nothing else: a body shop has the whole front, with nobody living over it. See sim/bodyshops.ts. */
const works = new WeakSet<Lot>();
export const keepWorks = (l: Lot) => { works.add(l); };
export const isWorks = (l: Lot) => works.has(l);
/** Height of the ceiling in one. */
export const BAY_CEIL = GROUND_FLOOR + 2.9;
/** Gives a building the big ground floor of a warehouse, or takes it away. */
export const makeShed = (l: Lot, on = true) => { if (on) sheds.add(l); else sheds.delete(l); };
export const isWhole = (l: Lot) => whole.has(l);
/** Buildings a save holds on to as they were before houses and the tallest penthouses were re-planned, because something in it points at a room there. */
const plain = new WeakSet<Lot>();
export const keepPlain = (l: Lot, on = true) => { if (on) plain.add(l); else plain.delete(l); };
/** A house in a suburb is one family's, or a duplex split down the middle into two. Those with a business in them are planned as shops. So is building 0, whose place id would read as none. */
export type House = 'single' | 'duplex';
export const houseOf = (l: Lot): House | null => (!l.yard || !l.id || l.biz || l.slant || l.mark || l.civic || l.floors > 2 || plain.has(l) ? null : l.floors === 2 && own(l, 41) < 0.55 ? 'duplex' : 'single');
/** How the penthouse of a tall enough building is laid out: loft ceilings two floors high, with rooms or open plan. Null for one of the old kind. */
export type Tall = 'loft' | 'open';
export const tallOf = (l: Lot): Tall | null => { if (l.floors < 5 || l.slant || l.mark || plain.has(l)) return null; const r = own(l, 42); return r < 0.2 ? null : r < 0.6 ? 'loft' : 'open'; };
/** Tall penthouses a save holds on to with the one or two bedrooms they had, because the player has things there. */
const snug = new WeakSet<Lot>();
export const keepSnug = (l: Lot) => { snug.add(l); };
export const isSnug = (l: Lot) => snug.has(l);
/** The front doors of a building. A house's open straight into a home, whose lock they carry. `place` is -1 for a door into shared space. */
export function frontDoors(l: Lot): { u: number; place: number; key: number }[] {
  const house = houseOf(l), first = { u: entryU(l), place: house ? l.id : -1, key: l.id * 10000 + 9999 };
  return house === 'duplex' ? [first, { u: lotFrame(l).w - entryU(l), place: besideId(l, 7), key: l.id * 10000 + 9996 }] : [first];
}
/** A number from 0 to 1 that belongs to this building, for each `n`. Doesn't touch the city's own random numbers. */
export const own = (l: Lot, n: number) => new Rng((Math.imul(l.id + 1, 0x2545f491) ^ Math.imul(n + 1, 0x9e3779b1) ^ Math.floor(l.tint * 0xffffff)) >>> 0).next();
/** The floor a business is on: 0 for the street, 1 for an office suite one floor up. */
export const shopLevel = (l: Lot): 0 | 1 => (l.biz && !l.slant && !l.mark && l.floors > 1 && !settled.has(l) && own(l, 0) < (SIZES[l.was ?? l.biz]?.up ?? 0) ? 1 : 0);
/** Whether there is a shop with a front of its own on the street. */
export const streetShop = (l: Lot) => !!l.biz && !shopLevel(l);
/** Narrowest room worth letting, and narrowest worth having at all. */
const LET = 4, NOOK = 1.8, BACK = 2;
interface Layout { /** The shop floor, along the front. */ a: number; b: number; /** Where it starts, from the street, and how deep it is. */ from: number; deep: number; /** What is left beside it, and whether that is the shop's own storeroom or space for somebody else. */ rest: [number, number] | null; store: boolean }
function layout(l: Lot): Layout {
  const end = lotFrame(l).w - WALL, up = shopLevel(l) > 0, start = up ? WALL : PASSAGE, front = up ? WALL : 0, full = skeleton(l).c0 - 0.12 - front, size = l.biz && !settled.has(l) ? sizeOf(l) : undefined;
  if (works.has(l)) return { a: PASSAGE, b: end, from: 0, deep: full, rest: null, store: false };
  if (!size) return { a: PASSAGE, b: end, from: 0, deep: full > 9 ? SHOP_DEPTH : full, rest: null, store: false };
  const pick = ([p, q]: [number, number], n: number) => p + (q - p) * own(l, n), room = end - start;
  // The width first. What is left over is let to somebody else, or is the shop's own storeroom if it is too narrow for that.
  let W = pick(size.w, 1), deep = Math.min(full, pick(size.d, 2)), rest = room - W - 0.12;
  if (rest < LET && room - LET - 0.12 >= size.w[0]) { W = room - LET - 0.12; rest = LET; }
  const store = rest < LET && rest >= NOOK && !up && full >= 5.3 + BACK + 0.12; if (rest < LET && !store) { W = room; rest = 0; }
  if (full - deep < BACK + 0.12) deep = store || (size.d[0] < full - BACK - 0.12 && own(l, 3) < 0.5) ? full - BACK - 0.12 : full;
  // Shops keep to the end by the stairs or to the far one.
  const far = rest > 0 && own(l, 4) < 0.4, a = far ? end - W : start;
  return { a, b: a + W, from: front + (up ? full - deep : 0), deep, rest: rest > 0 ? (far ? [start, a - 0.12] : [a + W + 0.12, end]) : null, store };
}
/** How far from the street wall the shop floor starts. Only suites upstairs start further in, behind a workroom with the windows. */
export const shopFrom = (l: Lot) => (l.slant ? 0 : layout(l).from);
/** What is left of the floor beside a shop. */
export const besideShop = (l: Lot) => (l.biz && !l.slant ? layout(l) : null);
/** Rooms that came with these sizes have numbers of their own, so everything that was there before keeps its own. */
export const besideId = (l: Lot, n: number) => 80000 + n * 1000 + l.id;

/** How an industrial building without a shop uses its ground floor: one hall two floors high, a row of small units, or one open floor. */
export type Shed = 'hall' | 'row' | 'floor';
/** The building by the pier that is the longshoremen's hall: one big warehouse with its office. Which it is is in the save, see sim/hall.ts. */
const dockHalls = new WeakSet<Lot>();
export const keepDockHall = (l: Lot) => { dockHalls.add(l); };
export const isDockHall = (l: Lot) => dockHalls.has(l);
export const shedOf = (l: Lot): Shed | null => { if (l.storage) return null; if (dockHalls.has(l)) return l.floors > 1 ? 'hall' : 'floor'; if (!sheds.has(l) || l.biz || l.slant || l.mark || settled.has(l)) return null; const r = own(l, 5); return l.floors > 1 && r < 0.6 ? 'hall' : lotFrame(l).w - WALL - PASSAGE >= 10.5 && r > 0.55 ? 'row' : 'floor'; };
/** The units in the row, along the front. Halls and open floors are one. A long hall has an office above its far end, over a lower part. */
export function shedUnits(l: Lot): [number, number][] {
  const end = lotFrame(l).w - WALL, W = end - PASSAGE, n = shedOf(l) === 'row' ? Math.min(4, Math.floor((W + 0.12) / 5.2)) : 1, w = (W - (n - 1) * 0.12) / n; return Array.from({ length: n }, (_, i) => [PASSAGE + i * (w + 0.12), PASSAGE + i * (w + 0.12) + w]);
}
export const shedOffice = (l: Lot): number | null => { const end = lotFrame(l).w - WALL; return !dockHalls.has(l) && shedOf(l) === 'hall' && end - PASSAGE >= 14 ? end - 5 : null; };
export const BAY_H = 2.6;
/** The big doors onto the street, wide enough for crates and pallets. One for each unit. */
export function baysIn(l: Lot): { u: number; w: number; place: number; key: number }[] {
  if (openBarn(l)) return [{ u: lotFrame(l).w / 2, w: BARN_DOOR, place: l.id, key: l.id * 10000 + 9990 }];
  if (!shedOf(l) || l.nightspot) return []; const office = shedOffice(l);
  return shedUnits(l).map(([a, b], i) => ({ u: a + ((office ?? b) - a) / 2, w: b - a > 8 ? 3 : 2.4, place: i ? besideId(l, i) : l.id, key: l.id * 10000 + 9990 + i }));
}

const FLOORS: Record<DistrictKind, [number, number]> = { downtown: [5, 13], oldtown: [2, 5], projects: [4, 9], industrial: [1, 3], rowhouse: [2, 3], suburb: [1, 2] };
const MIX: Record<DistrictKind, [BizKind, number][]> = {
  downtown: [['bar', 3], ['diner', 3], ['print', 2], ['barber', 1], ['corner', 2], ['phones', 2], ['jewelry', 2], ['streetwear', 1], ['render', 1]],
  oldtown: [['bar', 3], ['diner', 2], ['barber', 2], ['pawn', 2], ['corner', 3], ['laundry', 1], ['video', 2], ['streetwear', 2], ['jewelry', 1]],
  projects: [['corner', 4], ['laundry', 2], ['barber', 2], ['pawn', 1], ['diner', 1], ['video', 1], ['phones', 1], ['streetwear', 1], ['clicks', 1]],
  industrial: [['garage', 3], ['garden', 2], ['print', 2], ['bar', 1], ['chop', 2], ['miner', 1], ['render', 1], ['clicks', 1]],
  rowhouse: [['corner', 3], ['garden', 2], ['diner', 1], ['laundry', 1], ['barber', 1], ['video', 1]],
  suburb: [['corner', 2], ['garden', 2], ['diner', 1], ['barber', 1]],
};
export const SUFFIX: Record<BizKind, string[]> = {
  corner: ['Deli', 'Mini Mart', 'Grocery'], garden: ['Garden Supply', 'Hydro & Seed'], print: ['Print & Copy', 'Paper Co'], phones: ['Phones & Pagers', 'Electronics', 'Net Cafe'], video: ['Video Rental', 'Video & Games'],
  bar: ['Tavern', 'Lounge', 'Bar'], diner: ['Diner', 'Grill', 'Kitchen'], laundry: ['Laundromat', 'Wash & Fold'],
  pawn: ['Pawn', 'Cash & Gold'], garage: ['Auto', 'Body Shop'], barber: ['Barbers', 'Cuts'], bank: ['Savings Bank'], checks: ['Check Cashing', 'Money Express', 'Cash Advance'],
  streetwear: ['Threads', 'Drip', 'Outfitters'], jewelry: ['Jewelers', 'Gold & Ice'], chop: ['Auto Salvage', 'Used Parts'], miner: ['Data Works', 'Hash House'], clicks: ['Web Marketing', 'Traffic Co'], render: ['Render House', 'Digital FX'],
  gas: ['Gas'], liquor: ['Liquors', 'Wine & Spirits', 'Bottle Shop'], gym: ['Gym', 'Iron House', 'Boxing Club'], tattoo: ['Tattoo', 'Ink & Steel'], records: ['Records', 'Vinyl'], arcade: ['Arcade', 'Fun Palace'], gallery: ['Gallery'], cycles: ['Cycles', 'Bikes'], home: ['Your place'],
};

/** The same seed, size, map, type and home always build the same city. `homeKind` asks for a home in that kind of district. */
export function generateCity(seed: number, size = GRID, map: MapKind = 'classic', ring = true, banks = false, type: CityType = 'metro', homeKind: DistrictKind | null = null, variety = false, fenced = false, country = false, airport = false): City {
  // Whoever comes from the suburbs still has them in town. Everybody else finds them out in the county.
  const moved = country && homeKind !== 'suburb', made = townOf(seed, size, map, ring, banks, type, homeKind, variety, fenced, moved); return country ? addCountry(made, airport) : made;
}
function townOf(seed: number, size: number, map: MapKind, ring: boolean, banks: boolean, type: CityType, homeKind: DistrictKind | null, variety: boolean, fenced: boolean, moved: boolean): City {
  const city = layCity(seed, size, map, ring, banks, type, homeKind, variety, false, fenced, moved);
  if (!variety || city.landmarks.some(m => m.kind === 'cityhall')) return city;
  // The newer landmarks can take every open block, so such a city is laid out again with one held back for City Hall,
  // unless that would leave the player no home in the neighborhood they asked for.
  const held = layCity(seed, size, map, ring, banks, type, homeKind, variety, true, fenced, moved);
  return !homeKind || held.districts[held.corners[held.lots[held.home].corner].district].kind === homeKind ? held : city;
}
function layCity(seed: number, size: number, map: MapKind, ring: boolean, banks: boolean, type: CityType, homeKind: DistrictKind | null, variety: boolean, holdSquare: boolean, fenced: boolean, moved: boolean): City {
  const NX = size, NZ = size;
  const FL = variety ? FLOORS_NEW : FLOORS, MX = variety ? Object.fromEntries(Object.entries(MIX).map(([k, v]) => [k, [...v, ...MIX_NEW[k as DistrictKind]]])) as typeof MIX : MIX;
  const rng = new Rng(seed), names = makeNamer(rng), plan = shapeOf(type, FL, MX), floorsOf = plan?.floors ?? FL, mixOf = plan?.mix ?? MX;
  /** Everything variety adds draws from here. */
  const more = new Rng(seed ^ 0x6c62272e);

  const axis = (n: number) => {
    const at = [0];
    for (let i = 0; i < n; i++) at.push(at[i] + rng.range(56, 82));
    const mid = at[n] / 2;
    return at.map(v => v - mid);
  };
  const roadX = axis(NX), roadZ = axis(NZ);

  // Districts: scattered centres, each with a character. Every kind but one is guaranteed to appear.
  const kinds = plan ? rng.shuffle([...plan.kinds]) : rng.shuffle<DistrictKind>(['downtown', 'oldtown', 'projects', 'industrial', 'rowhouse', rng.pick(['oldtown', 'projects', 'rowhouse'] as const)]);
  const suburbs = !variety ? 0 : size >= BIG ? 2 : 1; for (let i = 0; i < suburbs; i++) kinds.push(moved ? FILLS[i % FILLS.length] : 'suburb');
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
  // With eight districts one can end up as a sliver at the edge. A downtown always gets the middle, where there is room for its offices.
  if (plan || variety) { const mid = districts.reduce((p, q) => (dist2(p.x, p.z, 0, 0) < dist2(q.x, q.z, 0, 0) ? p : q)), town = districts.find(d => d.kind === 'downtown')!; [mid.kind, town.kind] = [town.kind, mid.kind]; }
  // Suburbs lie as far out as the city goes.
  if (suburbs && !moved) {
    const out = districts.filter(d => d.kind !== 'downtown').sort((p, q) => dist2(q.x, q.z, 0, 0) - dist2(p.x, p.z, 0, 0)).slice(0, suburbs);
    for (const d of out) if (d.kind !== 'suburb') { const o = districts.find(q => q.kind === 'suburb' && !out.includes(q)); if (o) [d.kind, o.kind] = [o.kind, d.kind]; }
  }
  const districtAt = (x: number, z: number) =>
    districts.reduce((b, d) => (dist2(x, z, d.x, d.z) < dist2(x, z, b.x, b.z) ? d : b)).id;

  const cid = (i: number, j: number) => j * (NX + 1) + i;
  const sx = roadX.map(() => names.street()), corners: Corner[] = [];
  for (let j = 0; j <= NZ; j++) for (let i = 0; i <= NX; i++)
    corners.push({ id: cid(i, j), i, j, x: roadX[i], z: roadZ[j], name: `${sx[i]} & ${ordinal(j + 1)}`, district: districtAt(roadX[i], roadZ[j]), adj: [] });

  // The big shapes come first, from their own random stream: an avenue, a rail line, a waterfront and landmarks.
  const shape = new Rng(seed ^ 0x5bd1e995), avenues: Avenue[] = [], cuts = new Map<number, Cut>(), onAvenue = new Set<number>();
  let slant = shape.pick([1, -1]), run = shape.int(3, 5), ai = shape.int(0, NX - run), aj = shape.int(0, NZ - run);
  // The rail line, its stop and the quay side are settled first, because the land has to leave them room.
  const axisOf = shape.pick(['x', 'z'] as const), across = axisOf === 'z' ? roadX : roadZ, along = axisOf === 'z' ? roadZ : roadX;
  const line = shape.int(2, across.length - 3), stop = shape.int(2, along.length - 4);
  // The quay goes on a side the rail line does not cross.
  const land = new Rng(seed ^ 0x7f4a7c15), SPAN = quaySpan(map, size);
  const side = land.pick(axisOf === 'z' ? [2, 3] as const : [0, 1] as const), quay = map === 'islands' ? land.pick([0, size - SPAN]) : land.int(0, size - SPAN);
  const cells = terrain(map, seed, { n: size, side, span: SPAN, first: quay, line, stop, ring });
  const dry = (i: number, j: number) => cells[j * NX + i] === 'land';
  if (map !== 'classic') {
    // The avenue only runs where there is ground for all of it, and is as long as that allows.
    const runs: [number, number, number, number][] = [];
    for (let r = Math.min(5, size); r >= 2 && !runs.length; r--) for (const s of [1, -1]) for (let i = 0; i + r <= NX; i++) for (let j = 0; j + r <= NZ; j++)
      if (Array.from({ length: r }, (_, k) => dry(i + k, s > 0 ? j + k : j + r - 1 - k)).every(Boolean)) runs.push([s, r, i, j]);
    if (runs.length) [slant, run, ai, aj] = land.pick(runs); else run = 0;
  }
  for (let k = 0; k < run; k++) {
    const i = ai + k, j = slant > 0 ? aj + k : aj + run - 1 - k, a = slant > 0 ? cid(i, j) : cid(i, j + 1), b = slant > 0 ? cid(i + 1, j + 1) : cid(i + 1, j);
    const A = corners[a], B = corners[b], len = Math.hypot(B.x - A.x, B.z - A.z);
    avenues.push({ a, b, block: j * NX + i }); onAvenue.add(a).add(b);
    cuts.set(j * NX + i, { x: A.x, z: A.z, nx: -(B.z - A.z) / len, nz: (B.x - A.x) / len });
  }
  const inAvenue = (x: number, z: number, gap: number) => {
    for (const [id, c] of cuts) { const i = id % NX, j = Math.floor(id / NX); if (x > roadX[i] && x < roadX[i + 1] && z > roadZ[j] && z < roadZ[j + 1] && Math.abs(offCut(c, x, z)) < gap) return true; }
    return false;
  };

  const rail: Rail = { axis: axisOf, at: across[line], line, columns: [], station: (along[stop] + along[stop + 1]) / 2 };
  for (let k = 0; k + 1 < along.length; k++) {
    const from = along[k] + 11, to = along[k + 1] - 11, n = Math.round((to - from) / 13);
    for (let m = 0; m <= n; m++) for (const side of [-1, 1]) {
      const p = rail.at + side * (ROAD_HALF + 0.45), q = from + ((to - from) * m) / n, [x, z] = axisOf === 'z' ? [p, q] : [q, p];
      if (!inAvenue(x, z, ROAD_HALF + 0.6)) rail.columns.push({ x, z });
    }
  }

  const landmarks: Landmark[] = [], reserved = new Map<number, LandmarkKind>();
  const civic = shape.shuffle<LandmarkKind>(['clocktower', 'church', 'obelisk']), works = shape.shuffle<LandmarkKind>(['gasholder', 'powerplant']);
  for (const id of shape.shuffle(Array.from({ length: NX * NZ }, (_, n) => n))) {
    if (reserved.size >= 4) break;
    const i = id % NX, j = Math.floor(id / NX);
    if (cuts.has(id) || cells[id] !== 'land' || [...reserved.keys()].some(o => Math.abs((o % NX) - i) + Math.abs(Math.floor(o / NX) - j) < 3)) continue;
    const d = districts[districtAt((roadX[i] + roadX[i + 1]) / 2, (roadZ[j] + roadZ[j + 1]) / 2)], kind = (d.kind === 'industrial' ? works : civic).pop();
    if (!kind) continue;
    reserved.set(id, kind);
    const title = { clocktower: 'Clock Tower', church: 'Cathedral', obelisk: 'Memorial', gasholder: 'Gasworks', powerplant: 'Power Station' }[kind as 'church'];
    landmarks.push({ kind, name: `${d.name} ${title}`, x: (roadX[i] + roadX[i + 1]) / 2, z: (roadZ[j] + roadZ[j + 1]) / 2, y: CURB, block: id });
  }

  const compounds = new Map<number, Compound>(), marksAt = (id: number) => [id % NX, Math.floor(id / NX)];
  // City Hall is built last, so here its square has to be held back from everything before it.
  const square = !holdSquare ? undefined : Array.from({ length: NX * NZ }, (_, id) => id).filter(id => {
    const [i, j] = marksAt(id); return !cuts.has(id) && cells[id] === 'land' && !reserved.has(id) && roadX[i + 1] - roadX[i] - ROAD_HALF * 2 >= MARKS.cityhall.half * 2 + 10 && roadZ[j + 1] - roadZ[j] - ROAD_HALF * 2 >= MARKS.cityhall.front + MARKS.cityhall.back + 16;
  }).sort((a, b) => { const off = (id: number) => { const [i, j] = marksAt(id); return dist2((roadX[i] + roadX[i + 1]) / 2, (roadZ[j] + roadZ[j + 1]) / 2, 0, 0); }; return off(a) - off(b); })[0];
  if (variety) for (const w of wishes(type, map, size)) {
    const taken = [...reserved.keys(), ...compounds.keys(), ...(square === undefined ? [] : [square])], open = more.shuffle(Array.from({ length: NX * NZ }, (_, n) => n)).filter(id => !cuts.has(id) && cells[id] === 'land' && !taken.includes(id)), [NI, NJ] = [NX, NZ];
    const kindAt = (id: number) => { const [i, j] = marksAt(id); return districts[districtAt((roadX[i] + roadX[i + 1]) / 2, (roadZ[j] + roadZ[j + 1]) / 2)].kind; }, apart = (id: number, g: number) => taken.every(o => { const [a, b] = marksAt(o), [i, j] = marksAt(id); return Math.max(Math.abs(a - i), Math.abs(b - j)) >= g; });
    const id = open.find(o => w.where.includes(kindAt(o)) && apart(o, 2)) ?? open.find(o => w.where.includes(kindAt(o))) ?? open.find(o => apart(o, 2) && marksAt(o)[0] < NI && marksAt(o)[1] < NJ); if (id === undefined) continue;
    if (isCompound(w.kind)) { compounds.set(id, w.kind); continue; }
    const [i, j] = marksAt(id), d = districts[districtAt((roadX[i] + roadX[i + 1]) / 2, (roadZ[j] + roadZ[j + 1]) / 2)];
    reserved.set(id, w.kind); landmarks.push({ kind: w.kind, name: `${d.name} ${TITLES[w.kind]}`, x: (roadX[i] + roadX[i + 1]) / 2, z: (roadZ[j] + roadZ[j + 1]) / 2, y: CURB, block: id });
  }

  // Streets: a grid with some interior roads closed into alleys, never leaving a corner with fewer than three.
  const key = (a: number, b: number) => `${a}-${b}`, { open, bridges, water, high } = carve(cells, size, roadX, roadZ, ROAD_HALF, map, seed);
  for (const [a, b] of open.values()) { corners[a].adj.push(b); corners[b].adj.push(a); }
  const alleys: Strip[] = [];
  for (const [a, b] of rng.shuffle([...open.values()])) {
    if (alleys.length >= Math.round((11 * NX * NZ) / (GRID * GRID))) break;
    const A = corners[a], B = corners[b], vertical = A.i === B.i;
    if (vertical ? A.i === 0 || A.i === NX : A.j === 0 || A.j === NZ) continue;
    if (A.adj.length < 4 || B.adj.length < 4 || onAvenue.has(a) || onAvenue.has(b) || bridges.some(v => v.includes(a) && v.includes(b))) continue;
    A.adj = A.adj.filter(n => n !== b); B.adj = B.adj.filter(n => n !== a);
    open.delete(key(a, b));
    alleys.push(vertical
      ? { x0: A.x - ROAD_HALF, x1: A.x + ROAD_HALF, z0: A.z + ROAD_HALF, z1: B.z - ROAD_HALF }
      : { x0: A.x + ROAD_HALF, x1: B.x - ROAD_HALF, z0: A.z - ROAD_HALF, z1: A.z + ROAD_HALF });
  }

  for (const v of avenues) { corners[v.a].adj.push(v.b); corners[v.b].adj.push(v.a); }

  const blocks: Block[] = [], lots: Lot[] = [], props: Prop[] = [], parked: Spot[] = [], billboards: Billboard[] = [], wedges: Wedge[] = [];
  const nearestCorner = (x: number, z: number) => corners.reduce((b, c) => (dist2(x, z, c.x, c.z) < dist2(x, z, b.x, b.z) ? c : b)).id;
  for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) {
    const b: Block = {
      id: blocks.length, i, j, x0: roadX[i] + ROAD_HALF, x1: roadX[i + 1] - ROAD_HALF, z0: roadZ[j] + ROAD_HALF, z1: roadZ[j + 1] - ROAD_HALF,
      district: 0, kind: 'built',
    };
    b.district = districtAt((b.x0 + b.x1) / 2, (b.z0 + b.z1) / 2);
    const r = rng.next();
    const mark = reserved.get(b.id), cut = cuts.get(b.id);
    if (cut) b.cut = cut;
    else if (mark) b.kind = mark === 'gasholder' || mark === 'powerplant' || mark === 'mill' ? 'lot' : 'park';
    else if (compounds.has(b.id)) { /* built, on its own plan below */ }
    else if (b.id === square) b.kind = 'park';
    else if (r < 0.07) b.kind = 'park'; else if (r < (variety ? 0.09 : 0.13)) b.kind = 'lot';
    if (mark && ['theater', 'museum', 'capitol', 'market', 'fountain', 'arch', 'ferris'].includes(mark)) b.plaza = true;
    const under = cells[b.id]; if (under !== 'land') b.kind = under;
    blocks.push(b);
    if (under !== 'land') continue;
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
      if (cut) { const fit = trim({ x0: lx0, z0: lz0, x1: lx1, z1: lz1 }, face, cut); if (!fit) return null; ({ x0: lx0, z0: lz0, x1: lx1, z1: lz1 } = fit); }
      const [f0, f1] = floorsOf[kind];
      const l: Lot = {
        id: lots.length, block: b.id, x0: lx0, z0: lz0, x1: lx1, z1: lz1, face, floors: rng.int(f0, f1),
        style: rng.int(0, 2), tint: rng.next(), corner: 0, biz: null, name: '',
      };
      const p = lotPoint(l, 0);
      l.corner = nearestCorner(p.x, p.z);
      if (rng.chance(variety && size < GRID ? 0.52 : 0.34)) l.biz = rng.weighted(mixOf[kind]);
      lots.push(l); return l;
    };
    /** Houses in their own gardens, in two rows back to back, with a drive beside each. */
    const houses = (b: Block) => {
      const n = Math.max(2, Math.floor((x1 - x0) / 14.2)), w = (x1 - x0) / n, S = 4.8, D = 11.4;
      for (const face of [0, 1] as const) for (let k = 0; k < n; k++) {
        const hx = x0 + k * w + 0.5, hw = Math.min(w - 4.4, 12.5), z = face ? z1 - S - D : z0 + S, l = add(hx, z, hx + hw, z + D, face); if (!l) continue;
        l.yard = S; l.biz = more.chance(0.14) ? more.weighted(mixOf.suburb) : null; if (more.chance(0.6)) parked.push({ x: face ? hx + hw + 1.95 : hx + hw + 1.95, z: face ? b.z1 - SIDEWALK - 4.4 : b.z0 + SIDEWALK + 4.4, yaw: face ? Math.PI : 0 });
      }
    };
    /** A gas station, a garage, a row of shops or a building site at the north end of the block, and ordinary buildings along the south. */
    const compound = (what: Compound, b: Block, depth: number) => {
      split(x0, x1, (p, q) => add(p, z1 - depth, q, z1, 1));
      const y: Strip = { x0, x1, z0, z1: z1 - depth - 2.6 }, cx = (x0 + x1) / 2, deep = y.z1 - y.z0, d = districts[b.district]; b.yard = y;
      const set = (z: number, w: number, dd: number, name = `${d.name} ${TITLES[what]}`) => landmarks.push({ kind: what, name, x: cx, z, y: CURB, block: b.id, w, d: dd });
      if (what === 'canopy') { const l = add(cx - 8, y.z1 - 11.6, cx + 8, y.z1 - 0.4, 0)!; l.floors = 1; l.biz = 'gas'; set(z0 + 5.6, 14, 7.4); for (const [x, z] of [[cx - 3.4, z0 + 2.7], [cx + 3.6, z0 + 8.5]]) if (more.chance(0.7)) parked.push({ x, z, yaw: Math.PI / 2 }); for (const s of [-1, 1]) if (x1 - x0 > 46) parked.push({ x: cx + s * 14.5, z: y.z1 - 4, yaw: 0 }); }
      else if (what === 'strip') {
        const n = Math.max(3, Math.floor((x1 - x0) / 11.5)), w = (x1 - x0) / n, trades = more.shuffle<BizKind>(['diner', 'liquor', 'video', 'laundry', 'gym', 'phones', 'arcade', 'tattoo']);
        for (let k = 0; k < n; k++) { const l = add(x0 + k * w, y.z1 - 11.4, x0 + (k + 1) * w, y.z1, 0)!; l.floors = 1; l.biz = trades[k % trades.length]; } set(z0 + 1.4, 3, 1.2);
        for (let x = x0 + 5; x < x1 - 3; x += 3.3) if (more.chance(0.5) && Math.abs(x - cx) > 3) parked.push({ x, z: z0 + Math.min(4, deep - 16), yaw: 0 });
      } else if (what === 'garage') { const w = Math.min(38, x1 - x0 - 1), dd = Math.min(25, deep - 1); set(z0 + 0.5 + dd / 2, w, dd); for (let x = cx - w / 2 + 2.4; x < cx + w / 2 - 2; x += 3.1) if (more.chance(0.5) && Math.abs(x - cx) > 4) parked.push({ x, z: z0 + 4.2, yaw: 0 }); }
      else set(z0 + 1 + Math.min(20, deep - 2) / 2, Math.min(30, x1 - x0 - 2), Math.min(20, deep - 2));
    };
    const split = (a: number, c: number, put: (p: number, q: number) => unknown) => {
      const n = Math.max(1, Math.round((c - a) / rng.range(11, 15))), w = (c - a) / n;
      for (let k = 0; k < n; k++) put(a + k * w + (k && rng.chance(0.25) ? 1.6 : 0), a + (k + 1) * w);
    };
    const depth = clamp((z1 - z0) * 0.32, 11, 17), special = compounds.get(b.id);
    if (special) { compound(special, b, depth); continue; }
    if (kind === 'suburb' && !cut) { houses(b); continue; }
    split(x0, x1, (p, q) => add(p, z0, q, z0 + depth, 0));
    split(x0, x1, (p, q) => add(p, z1 - depth, q, z1, 1));
    const iz0 = z0 + depth + 1.8, iz1 = z1 - depth - 1.8;
    if (iz1 - iz0 >= 9.2) { add(x0, iz0, x0 + 13, iz1, 2); add(x1 - 13, iz0, x1, iz1, 3); }
    if (cut) wedges.push(...fillTips(b, cut, lots, shape, floorsOf[kind]));
    props.push({ kind: 'crate', x: (x0 + x1) / 2 + rng.range(-4, 4), z: (z0 + z1) / 2, s: 1.2 });
    for (let t = 0; t < 3; t++) props.push({ kind: 'bin', x: rng.range(x0, x1), z: rng.pick([b.z0 + 0.9, b.z1 - 0.9]), s: 1 });
    if (kind === 'rowhouse' || kind === 'oldtown')
      for (let x = b.x0 + 9; x < b.x1 - 6; x += 13) for (const z of [b.z0 + 0.9, b.z1 - 0.9]) if (rng.chance(0.5)) props.push({ kind: 'tree', x, z, s: rng.range(0.6, 0.9) });
  }

  // Kerbside parking along open streets.
  for (const [a, b] of open.values()) {
    if (bridges.some(v => v.includes(a) && v.includes(b))) continue;
    const A = corners[a], B = corners[b], vertical = A.i === B.i, len = vertical ? B.z - A.z : B.x - A.x;
    for (let t = 14; t < len - 14; t += 7) for (const side of [-1, 1]) if (rng.chance(0.13))
      parked.push(vertical ? { x: A.x + side * 4, z: A.z + t, yaw: side > 0 ? 0 : Math.PI } : { x: A.x + t, z: A.z + side * 4, yaw: side > 0 ? -Math.PI / 2 : Math.PI / 2 });
  }

  // Waterfront: quay blocks past the last street.
  let shore = side < 2 ? roadX : roadZ, first = quay, dockSide: Facing = side;
  if (map === 'classic') { dockSide = shape.pick(axisOf === 'z' ? [2, 3] as const : [0, 1] as const); shore = dockSide < 2 ? roadX : roadZ; first = shape.int(0, shore.length - 5); }
  const t0 = shore[first] + ROAD_HALF, t1 = shore[first + SPAN] - ROAD_HALF, dock: Dock = { side: dockSide, t0, t1, piers: [] };
  const at = (a: number, q0: number, c: number, q1: number) => shoreRect({ roadX, roadZ }, dockSide, a, q0, c, q1), point = (t: number, q: number) => mid(at(t, q, t, q));
  const inland = ([1, 0, 3, 2] as const)[dockSide], seaward = dockSide, wharf = names.district();
  const pierAt = shape.shuffle(Array.from({ length: SPAN }, (_, k) => k)).slice(0, 2), craneAt = shape.int(0, SPAN - 1);
  for (let k = 0; k < SPAN; k++) {
    const a = k ? shore[first + k] : t0, c = k < SPAN - 1 ? shore[first + k + 1] : t1, r = at(a, 0, c, DOCK_DEPTH), m = mid(r);
    const b: Block = { id: blocks.length, i: dockSide < 2 ? first + k : dockSide === 2 ? -1 : NX, j: dockSide > 1 ? first + k : dockSide === 0 ? -1 : NZ, ...r, district: districtAt(m.x, m.z), kind: 'dock' };
    blocks.push(b);
    // Warehouses face the city, with gaps in line with the streets so the quay stays reachable.
    const l0 = shore[first + k] + ROAD_HALF + 3, l1 = shore[first + k + 1] - ROAD_HALF - 3, w = (l1 - l0 - 5) / 2;
    for (const u of [l0, l0 + w + 5]) {
      const s = at(u, SIDEWALK, u + w, SIDEWALK + 13), l: Lot = { id: lots.length, block: b.id, ...s, face: inland, floors: shape.int(1, 3), style: shape.int(0, 2), tint: shape.next(), corner: 0, biz: null, name: '' }, p = lotPoint(l, 0);
      l.corner = nearestCorner(p.x, p.z);
      if (shape.chance(0.6)) l.biz = shape.weighted(mixOf.industrial);
      lots.push(l);
    }
    const put = (kind: PropKind, t: number, q: number, s = 1, face: Facing = seaward) => { const p = point(t, q); props.push({ kind, ...p, s, face, tint: shape.next() }); };
    const centre = (l0 + l1) / 2, pier = pierAt.includes(k), hoist = k === craneAt;
    if (hoist) landmarks.push({ kind: 'crane', name: `${wharf} Crane`, ...point(centre + 11, 26.6), y: CURB, block: b.id });
    for (let t = l0 + 4; t < l1 - 3; t += 7.4) for (const q of [21.5, 25]) if (shape.chance(0.62) && !(hoist && Math.abs(t - centre - 11) < 9)) put('container', t, q, shape.chance(0.35) ? 2 : 1);
    for (let t = a + 3; t < c - 1; t += 6) if (!pier || Math.abs(t - centre) > 5) put('bollard', t, DOCK_DEPTH - 0.8);
    for (const t of [l0 + 2, l1 - 2]) put('lamp', t, 31);
    for (let n = 0; n < 5; n++) put(shape.pick(['pallet', 'barrel', 'crate'] as const), shape.range(l0, l1), shape.range(17.4, 18.6));
    if (pier) {
      const out = shape.range(28, 42), end = pierAt[0] === k;
      dock.piers.push({ ...at(centre - 3.5, DOCK_DEPTH, centre + 3.5, DOCK_DEPTH + out), block: b.id });
      for (let q = DOCK_DEPTH + 6; q < DOCK_DEPTH + out - 8; q += 11) { put('lamp', centre - 2.9, q); put(shape.pick(['crate', 'barrel', 'pallet'] as const), centre + 2.4, q + shape.range(1, 6), 0.9); }
      if (end) landmarks.push({ kind: 'lighthouse', name: `${wharf} Light`, ...point(centre, DOCK_DEPTH + out - 3.4), y: CURB, block: b.id });
    }
  }

  // Avenue street furniture and parking.
  for (const v of avenues) {
    const A = corners[v.a], B = corners[v.b], cut = cuts.get(v.block)!, b = blocks[v.block], len = Math.hypot(B.x - A.x, B.z - A.z), dx = (B.x - A.x) / len, dz = (B.z - A.z) / len;
    for (let t = 15; t < len - 15; t += 7.5) for (const s of [-1, 1]) {
      const x = A.x + dx * t, z = A.z + dz * t, e = s * (ROAD_HALF + 0.8), n = Math.round(t / 7.5);
      const px = x + cut.nx * e, pz = z + cut.nz * e;
      if (px > b.x0 + 1 && px < b.x1 - 1 && pz > b.z0 + 1 && pz < b.z1 - 1) props.push({ kind: n % 2 ? 'lamp' : 'tree', x: px, z: pz, s: n % 2 ? 1 : 0.8 });
      if (shape.chance(0.3)) parked.push({ x: x + cut.nx * s * 4, z: z + cut.nz * s * 4, yaw: s > 0 ? Math.atan2(-dx, -dz) : Math.atan2(dx, dz) });
    }
  }

  // Anything the older rules put on an avenue, against a rail column or inside a landmark goes.
  const stair = stationStairs(rail), hit = (s: Strip, x: number, z: number, g: number) => x > s.x0 - g && x < s.x1 + g && z > s.z0 - g && z < s.z1 + g;
  const blocked = (x: number, z: number, g: number) => inAvenue(x, z, ROAD_HALF + g) || hit(stair, x, z, g) || rail.columns.some(c => dist2(x, z, c.x, c.z) < (0.4 + g) ** 2)
    || landmarks.some(l => (l.w ? Math.abs(x - l.x) < l.w / 2 + 0.8 + g && Math.abs(z - l.z) < l.d! / 2 + 0.8 + g : l.kind !== 'crane' && l.kind !== 'lighthouse' && dist2(x, z, l.x, l.z) < (13.5 + g) ** 2));
  const lotsOf = new Map<number, Lot[]>();
  for (const l of lots) (lotsOf.get(l.block) ?? lotsOf.set(l.block, []).get(l.block)!).push(l);
  const wedgeStrips = wedges.map(w => ({ x0: Math.min(...w.poly.map(p => p[0])), x1: Math.max(...w.poly.map(p => p[0])), z0: Math.min(...w.poly.map(p => p[1])), z1: Math.max(...w.poly.map(p => p[1])) }));
  const keep = props.filter(p => !blocked(p.x, p.z, 0.4) && !wedgeStrips.some(w => p.kind !== 'lamp' && hit(w, p.x, p.z, 0)));
  props.length = 0; props.push(...keep);
  const cars = parked.filter(c => !landmarks.some(l => !l.w && dist2(c.x, c.z, l.x, l.z) < 14 ** 2) && !avenues.some(v => { const b = blocks[v.block], o = Math.abs(offCut(b.cut!, c.x, c.z)); return hit(b, c.x, c.z, 5) && (o < 3.9 || (o > 4.1 && o < 8)); }));
  parked.length = 0; parked.push(...cars);

  if (variety) raise(more, size, lots, blocks, b => districts[b.district].kind === 'downtown');

  // Denser street life, by district: kerbside furniture, back-yard clutter and adverts.
  let ad = shape.int(0, ADS - 1);
  for (const b of blocks) {
    if (b.kind === 'dock' || b.kind === 'water' || b.kind === 'hill') continue;
    const kind = districts[b.district].kind, here = props.filter(p => hit(b, p.x, p.z, 0)), mine = lotsOf.get(b.id) ?? [];
    const drop = (k: PropKind, x: number, z: number, room: number, face: Facing) => {
      if (blocked(x, z, room * 0.6) || mine.some(l => hit(l, x, z, 0.7)) || here.some(p => dist2(p.x, p.z, x, z) < (room + 0.6) ** 2)) return false;
      const p: Prop = { kind: k, x, z, s: 1, face, tint: shape.next() }; here.push(p); props.push(p); return true;
    };
    const kerb = (k: PropKind, room = 0.8) => {
      for (let n = 0; n < 4; n++) {
        const f = shape.int(0, 3) as Facing, u = f < 2 ? shape.range(b.x0 + 5, b.x1 - 5) : shape.range(b.z0 + 5, b.z1 - 5);
        const [x, z] = [[u, b.z0 + 0.8], [u, b.z1 - 0.8], [b.x0 + 0.8, u], [b.x1 - 0.8, u]][f];
        if (!mine.some(l => { const d = lotPoint(l, 0); return dist2(d.x, d.z, x, z) < 6.5; }) && drop(k, x, z, room, f)) return;
      }
    };
    if (shape.chance(0.75)) kerb('payphone');
    if (shape.chance(0.45)) kerb('payphone');
    for (let n = shape.int(1, 3); n > 0; n--) kerb('news', 0.6);
    if (shape.chance(0.5)) kerb('mailbox', 0.6);
    if (shape.chance(kind === 'downtown' ? 0.5 : 0.28)) kerb('busstop', 2.2);
    for (let n = shape.int(0, 2); n > 0; n--) kerb('bin', 0.6);
    if (shape.chance(0.3)) { const n = shape.int(2, 4); for (let q = 0; q < n; q++) kerb('cone', 0.5); }
    if (b.kind === 'built') for (let n = 0, want = kind === 'industrial' ? 9 : 5; n < want; n++)
      drop(shape.pick(kind === 'industrial' ? ['barrel', 'pallet', 'dumpster', 'crate'] as const : ['dumpster', 'crate', 'barrel', 'bin'] as const), shape.range(b.x0 + 17, b.x1 - 17), shape.range(b.z0 + 15, b.z1 - 15), 1.4, shape.int(0, 1) as Facing);
    for (const l of mine) {
      const f = lotFrame(l);
      if (l.floors > 4 || f.w < 9.5 || l.yard || !shape.chance(kind === 'rowhouse' ? 0.05 : 0.15)) continue;
      const [x, z] = f.at(f.w / 2, 0.8);
      billboards.push({ x, z, y: lotHeight(l) + 1.1, w: 8, h: 4, face: l.face, ad: ad++ % ADS, block: b.id });
    }
    if (b.kind === 'lot' && !reserved.has(b.id)) {
      const m = mid(b), face = shape.int(0, 3) as Facing;
      billboards.push({ ...m, y: 4.2, w: 10, h: 5, face, ad: ad++ % ADS, block: b.id });
    }
  }
  const tallest = lots.reduce((p, q) => (q.floors > p.floors ? q : p)), roof = mid(tallest); if (tallest.crown) tallest.crown = 6; // the mast is its top
  landmarks.push({ kind: 'mast', name: 'Channel 9 Tower', ...roof, y: lotHeight(tallest), block: tallest.block });

  // Home sits near the middle; the essentials are guaranteed to be close enough to walk to.
  const byHome = lots.filter(l => !l.crown && l.biz !== 'gas').sort((p, q) => {
    const a = lotPoint(p, 0), c = lotPoint(q, 0);
    return a.x ** 2 + a.z ** 2 - c.x ** 2 - c.z ** 2;
  });
  const wanted = homeKind ? byHome.filter(l => districts[corners[l.corner].district].kind === homeKind) : [], among = wanted.length > 5 ? wanted : byHome, homeLot = among[rng.int(0, 5)];
  homeLot.biz = 'home'; homeLot.name = 'Your place';
  const hp = lotPoint(homeLot, 0);
  const near = lots.filter(l => l !== homeLot && !l.crown && l.biz !== 'gas' && !l.yard).sort((p, q) => {
    const a = lotPoint(p, 0), c = lotPoint(q, 0);
    return dist2(a.x, a.z, hp.x, hp.z) - dist2(c.x, c.z, hp.x, hp.z);
  });
  const forced = new Set<number>();
  (['bar', 'garden', 'corner', 'diner', 'print', 'laundry', 'pawn', 'garage', 'bank', 'phones', 'chop', 'streetwear', 'clicks', 'miner', 'render', 'jewelry', ...(variety ? ['liquor', 'gym', 'tattoo', 'records', 'arcade'] as const : [])] as BizKind[]).forEach((k, n) => {
    const l = near.slice(n < 3 ? 0 : n < 10 ? 6 : 6 + (n - 9) * 5).find(l2 => !forced.has(l2.id)) ?? near.find(l2 => !forced.has(l2.id))!;
    l.biz = k; forced.add(l.id);
  });
  // In a small city every corner needs a shop on it, or there would be too few to win it with.
  if (variety && size < GRID) for (const c of corners) { const by = lots.filter(l => l.corner === c.id && l !== homeLot); if (by.length && !by.some(l => l.biz)) { const l = more.pick(by.filter(q => !q.crown)) ?? by[0]; l.biz = more.weighted(mixOf[districts[c.district].kind]); } }
  for (const l of lots) if (l.biz && l.biz !== 'home') l.name = l.biz === 'bank' ? 'City Savings Bank' : `${rng.chance(0.5) ? names.first() + "'s" : sx[corners[l.corner].i]} ${rng.pick(SUFFIX[l.biz])}`;

  // The corner buildings join the list last and draw their own random numbers, so everybody else's address stays the same.
  const tip = new Rng(seed ^ 0x2f6e2b1), tipNames = makeNamer(tip);
  for (const w of wedges) for (const o of wedges) if (w !== o && w.block === o.block) apart(w, o);
  for (const w of wedges.splice(0)) {
    const l = slanted(w, blocks[w.block], cuts.get(w.block)!); if (!l) continue; // a few are too thin for stairs, and stay open pavement
    wedges.push(w);
    l.id = w.lot = lots.length; const p = lotPoint(l, 0); l.corner = nearestCorner(p.x, p.z);
    const [a, c] = shopSpan(l); if (c - a > 5.2) { l.biz = tip.weighted(mixOf[districts[blocks[w.block].district].kind]); l.name = `${tip.chance(0.5) ? tipNames.first() + "'s" : sx[corners[l.corner].i]} ${tip.pick(SUFFIX[l.biz])}`; }
    lots.push(l);
  }

  if (variety) dealBrands(more, lots);
  for (const m of landmarks) if (m.kind in MARKS) {
    const mark = m.kind as Marked, k = MARKS[mark]; lots.push({ id: lots.length, block: m.block, x0: m.x - k.half, x1: m.x + k.half, z0: m.z - k.front, z1: m.z + k.back, face: 0, floors: k.floors, style: 0, tint: 0.5, corner: nearestCorner(m.x, m.z), biz: null, name: m.name, mark });
  }

  for (const l of lots) if (blocks[l.block].kind === 'dock' || (districts[blocks[l.block].district].kind === 'industrial' && !l.crown)) sheds.add(l);
  props.push(...yards(seed, blocks, districts, lots, props, parked, blocked));
  props.push(...backGardens(seed, blocks, districts, lots, props, blocked));
  // Lamps along the bridges.
  for (const [a, b] of bridges) {
    const A = corners[a], B = corners[b], vertical = A.i === B.i;
    for (const t of [0.3, 0.7]) for (const s of [-1, 1]) props.push({ kind: 'lamp', x: vertical ? A.x + s * (ROAD_HALF - 0.4) : A.x + (B.x - A.x) * t, z: vertical ? A.z + (B.z - A.z) * t : A.z + s * (ROAD_HALF - 0.4), s: 1 });
  }
  const gangs = [names.gang(), names.gang(), names.gang(), names.gang()];
  civicLobbies(lots, blocks, homeLot);
  moneyHouses(seed, size, lots, blocks, districts, corners, homeLot, banks);
  cityHallSite(blocks, lots, landmarks, props, parked, billboards, nearestCorner);
  let life: Life | undefined;
  if (variety) {
    // Nothing grows between the street and the front of a landmark.
    for (let i = props.length - 1; i >= 0; i--) { const p = props[i]; if ((p.kind === 'tree' || p.kind === 'bush') && landmarks.some(m => m.y < 1 && m.kind !== 'crane' && m.kind !== 'lighthouse' && Math.abs(p.x - m.x) < 9 && p.z < m.z && p.z > m.z - 30 && p.z > roadZ[blocks[m.block].j] + ROAD_HALF + SIDEWALK)) props.splice(i, 1); }
    // The square before City Hall is a public one like any other, and its steps are kept clear.
    const hall = landmarks.find(m => m.kind === 'cityhall'), { half, front } = MARKS.cityhall;
    if (hall) blocks[hall.block].plaza = true;
    const taken = hall ? (x: number, z: number, g: number) => blocked(x, z, g) || (Math.abs(x - hall.x) < half + 2 + g && z > hall.z - front - 7 - g && z < hall.z) : blocked;
    const made = enliven(more, { seed, type, blocks, lots, alleys, props, parked, landmarks, avenues, dock, roadX, roadZ, kindOf: b => districts[b.district].kind, blocked: taken }); props.push(...made.props); life = made.life;
    if (fenced) props.push(...backyards({ seed, blocks, districts, lots, props, parked, landmarks, spots: life.spots, blocked }));
  }
  // Nothing in a yard stands in the way of a house's doors.
  const steps = lots.filter(houseOf).flatMap(l => [...backDoorsOf({ lots } as City, l.id).map(q => backStep(l, q.u, 1.2, 0.6)), ...frontDoors(l).map(q => frontStep(l, q.u, l.yard!))]);
  for (let i = props.length - 1; i >= 0; i--) if (props[i].kind !== 'vent' && props[i].kind !== 'lights' && steps.some(s => meets(s, footing(props[i])))) props.splice(i, 1);
  return { seed, districts, corners, blocks, lots, alleys, parked, props, gangs, roadX, roadZ, home: homeLot.id, edges: [...open.values(), ...avenues.map((v): [number, number] => [v.a, v.b])],
    avenues, rail, landmarks, billboards, wedges, dock, map, water, high, bridges,
    ringed: ring && (map === 'hills' || map === 'forks'), ...(life ? { type, life } : {}) };
}

/**
 * City Hall stands on a square of its own: a park, or failing that a parking block, that nothing else has claimed, the
 * nearest to the middle of town. It joins the lists after everything else and draws no random numbers, so every address
 * stays what it was. A small city with no such block keeps its council where it used to meet.
 */
function cityHallSite(blocks: Block[], lots: Lot[], landmarks: Landmark[], props: Prop[], parked: Spot[], billboards: Billboard[], nearestCorner: (x: number, z: number) => number) {
  const { half, front, back, floors } = MARKS.cityhall, off = (b: Block) => { const m = { x: (b.x0 + b.x1) / 2, z: (b.z0 + b.z1) / 2 }; return m.x * m.x + m.z * m.z + (b.kind === 'lot' ? 1e7 : 0); };
  const block = blocks.filter(b => (b.kind === 'park' || b.kind === 'lot') && !b.cut && !landmarks.some(m => m.block === b.id) && b.x1 - b.x0 >= half * 2 + 10 && b.z1 - b.z0 >= front + back + 16).sort((a, b) => off(a) - off(b))[0];
  if (!block) return;
  const x = (block.x0 + block.x1) / 2, z = (block.z0 + block.z1) / 2;
  landmarks.push({ kind: 'cityhall', name: 'City Hall', x, z, y: CURB, block: block.id });
  lots.push({ id: lots.length, block: block.id, x0: x - half, x1: x + half, z0: z - front, z1: z + back, face: 0, floors, style: 0, tint: 0.5, corner: nearestCorner(x, z), biz: null, name: 'City Hall', mark: 'cityhall' });
  // The square in front is open: no fence round it, and nothing where the building and its steps are.
  const inBlock = (p: { x: number; z: number }) => p.x > block.x0 && p.x < block.x1 && p.z > block.z0 && p.z < block.z1;
  const clear = (p: { x: number; z: number }) => !(Math.abs(p.x - x) < half + 2 && p.z > z - front - 7 && p.z < z + back + 2);
  props.splice(0, props.length, ...props.filter(p => clear(p) && !(p.kind === 'fence' && inBlock(p))));
  parked.splice(0, parked.length, ...parked.filter(clear));
  billboards.splice(0, billboards.length, ...billboards.filter(b => b.block !== block.id));
}
/** Puts Central Booking and a clinic in the lobbies of the two tall buildings nearest home. Older saves get them too, since a lobby holds nothing of anybody's. */
function civicLobbies(lots: Lot[], blocks: Block[], home: Lot) {
  const hp = lotPoint(home, 0), far = (l: Lot) => { const p = lotPoint(l, 0); return dist2(p.x, p.z, hp.x, hp.z); };
  const free = lots.filter(l => hasLobby(l) && !l.biz && blocks[l.block].kind !== 'dock' && lotFrame(l).w >= 7).sort((a, b) => far(a) - far(b));
  const station = free[0]; if (!station) return;
  station.civic = 'police'; station.name = 'Central Booking';
  const clinic = free.find(l => l.block !== station.block) ?? free[1]; if (clinic) { clinic.civic = 'clinic'; clinic.name = 'Mercy Street Clinic'; }
}
/**
 * Gives every bank a wealth. New games also get small branch banks and check cashers, in buildings that had no business,
 * so that the rest of the city is laid out exactly as before.
 */
function moneyHouses(seed: number, size: number, lots: Lot[], blocks: Block[], districts: District[], corners: Corner[], home: Lot, more: boolean) {
  const district = (l: Lot) => districts[corners[l.corner].district], main = lots.find(l => l.biz === 'bank');
  if (main) main.wealth = Math.max(1, wealthOf(district(main).kind)) as Wealth;
  if (!more) return;
  const rng = new Rng(seed ^ 0x51a7ca5), names = makeNamer(rng), used = new Set(main ? [district(main).id] : []);
  const pick = (kinds: DistrictKind[]) => {
    const fit = lots.filter(l => !l.biz && !l.slant && !l.mark && !l.civic && !hasLobby(l) && l !== home && blocks[l.block].kind !== 'dock' && lotFrame(l).w >= 9.5);
    const best = fit.filter(l => !used.has(district(l).id) && kinds.includes(district(l).kind)), next = fit.filter(l => !used.has(district(l).id));
    const from = best.length ? best : next.length ? next : fit; if (!from.length) return null;
    const l = from[rng.int(0, from.length - 1)]; used.add(district(l).id); l.wealth = wealthOf(district(l).kind); return l;
  };
  for (let i = 0; i < (size >= 9 ? 2 : 1); i++) { const l = pick(['oldtown', 'rowhouse', 'downtown']); if (l) { l.biz = 'bank'; l.branch = true; l.name = `City Savings, ${district(l).name}`; } }
  used.clear();
  for (let i = 0; i < 2; i++) { const l = pick(i ? ['oldtown', 'rowhouse', 'industrial'] : ['projects', 'industrial']); if (l) { l.biz = 'checks'; l.name = `${names.first()}'s ${rng.pick(SUFFIX.checks)}`; } }
}

/** Largest version of a lot that keeps a pavement's width from an avenue, or null if none is big enough to be a room. */
function trim(r: Strip, face: Facing, cut: Cut): Strip | null {
  const MIN = 9.2, DEEP = 11, W = face < 2 ? r.x1 - r.x0 : r.z1 - r.z0, D = face < 2 ? r.z1 - r.z0 : r.x1 - r.x0;
  let best: Strip | null = null, area = 0;
  for (let d = D; d >= Math.min(D, DEEP); d -= 1) for (let off = 0; W - off >= Math.min(W, MIN); off += 0.6) for (const end of [0, 1]) {
    if ((W - off) * d <= area) continue;
    const a = end ? off : 0, c = end ? 0 : off;
    const s = [{ ...r, x0: r.x0 + a, x1: r.x1 - c, z1: r.z0 + d }, { ...r, x0: r.x0 + a, x1: r.x1 - c, z0: r.z1 - d }, { ...r, z0: r.z0 + a, z1: r.z1 - c, x1: r.x0 + d }, { ...r, z0: r.z0 + a, z1: r.z1 - c, x0: r.x1 - d }][face];
    const o = rectPoly(s).map(([x, z]) => offCut(cut, x, z));
    if (Math.min(...o) >= ROAD_HALF + SIDEWALK || Math.max(...o) <= -ROAD_HALF - SIDEWALK) { best = s; area = (W - off) * d; }
  }
  return best;
}

/** Two corner buildings on one side of an avenue can meet at their tips. The one that loses less steps back from the avenue, so that they don't run into each other. */
function apart(w: Wedge, o: Wedge) {
  const box = (p: Pt[]) => { const x = p.map(q => q[0]), z = p.map(q => q[1]); return [Math.min(...x), Math.max(...x), Math.min(...z), Math.max(...z)]; }, [a0, a1, a2, a3] = box(w.poly), [b0, b1, b2, b3] = box(o.poly);
  const ox = Math.min(a1, b1) - Math.max(a0, b0) + 0.2, oz = Math.min(a3, b3) - Math.max(a2, b2) + 0.2; if (ox <= 0 || oz <= 0 || w.poly.length !== 3 || o.poly.length !== 3) return;
  const keep = (x: number, z: number) => Math.max(1 - ox / x, 1 - oz / z), kw = keep(a1 - a0, a3 - a2), ko = keep(b1 - b0, b3 - b2), [t, k] = kw >= ko ? [w, kw] : [o, ko];
  const at = t.poly.find(p => t.poly.some(q => q !== p && Math.abs(q[0] - p[0]) < 0.01) && t.poly.some(q => q !== p && Math.abs(q[1] - p[1]) < 0.01)); if (at) t.poly = t.poly.map(([x, z]): Pt => [at[0] + (x - at[0]) * k, at[1] + (z - at[1]) * k]);
}

/** The building on a sharp corner: the rectangle around it, facing the street its square end stands on, cut by the avenue. Null if the stairs don't fit. */
function slanted(w: Wedge, b: Block, cut: Cut): Lot | null {
  if (w.poly.length !== 3) return null;
  const xs = w.poly.map(p => p[0]), zs = w.poly.map(p => p[1]), box = { x0: Math.min(...xs), x1: Math.max(...xs), z0: Math.min(...zs), z1: Math.max(...zs) }, on = (p: number, q: number) => Math.abs(p - q) < 0.01;
  const face: Facing = on(box.z0, b.z0 + SIDEWALK) ? 0 : on(box.z1, b.z1 - SIDEWALK) ? 1 : on(box.x0, b.x0 + SIDEWALK) ? 2 : 3;
  const l: Lot = { id: 0, block: w.block, ...box, face, floors: w.floors, style: w.style, tint: w.tint, corner: 0, biz: null, name: '' }, f = lotFrame(l), side = Math.sign(offCut(cut, xs.reduce((n, x) => n + x, 0) / xs.length, zs.reduce((n, z) => n + z, 0) / zs.length));
  const nx = -cut.nx * side, nz = -cut.nz * side, [ox, oz] = f.at(0, 0), a = nx * f.rx + nz * f.rz, bv = nx * f.nx + nz * f.nz;
  l.slant = { a, b: bv, c: Math.max(...w.poly.map(([x, z]) => Math.min(nx * (x - ox) + nz * (z - oz), nx * (cut.x - ox) + nz * (cut.z - oz) - ROAD_HALF - SIDEWALK))) };
  const inner = a < 0 ? f.w - 2.81 : 2.81;
  return bv > 0.05 && Math.abs(a) > 0.05 && depthAt(l, inner, WALL) >= 5.5 && reachOf(l, WALL + 1.6) > SIDE + 1.6 ? l : null;
}

/** Flatiron buildings in the sharp corners an avenue leaves at both ends of a block. */
function fillTips(b: Block, cut: Cut, lots: Lot[], rng: Rng, [f0, f1]: [number, number]): Wedge[] {
  const out: Wedge[] = [], inner = { x0: b.x0 + SIDEWALK, x1: b.x1 - SIDEWALK, z0: b.z0 + SIDEWALK, z1: b.z1 - SIDEWALK };
  const middle = mid(b);
  for (const side of [-1, 1]) {
    const tri = besideCut(inner, cut, side, ROAD_HALF + SIDEWALK), near = lots.filter(l => { const m = mid(l); return l.block === b.id && offCut(cut, m.x, m.z) * side > 0; });
    if (tri.length < 3 || !near.length) continue;
    const box = { x0: Math.min(...near.map(l => l.x0)), x1: Math.max(...near.map(l => l.x1)), z0: Math.min(...near.map(l => l.z0)), z1: Math.max(...near.map(l => l.z1)) };
    // The square corner of the triangle tells which way its two sharp tips point.
    const east = tri.reduce((n, p) => n + p[0], 0) / tri.length > middle.x, south = tri.reduce((n, p) => n + p[1], 0) / tri.length > middle.z;
    const tips = [
      east ? clip(clip(tri, -1, 0, -(box.x0 - 1.4)), 1, 0, box.x0 - 22) : clip(clip(tri, 1, 0, box.x1 + 1.4), -1, 0, -(box.x1 + 22)),
      south ? clip(clip(tri, 0, -1, -(box.z0 - 1.4)), 0, 1, box.z0 - 22) : clip(clip(tri, 0, 1, box.z1 + 1.4), 0, -1, -(box.z1 + 22)),
    ];
    for (const poly of tips) {
      let area = 0; poly.forEach((p, i) => { const q = poly[(i + 1) % poly.length]; area += p[0] * q[1] - q[0] * p[1]; });
      if (poly.length >= 3 && Math.abs(area) / 2 > 32) out.push({ block: b.id, poly, floors: rng.int(Math.max(3, f0), Math.max(4, f1 + 1)), style: rng.int(0, 2), tint: rng.next(), lot: -1 });
    }
  }
  return out;
}

export const PLATFORM = 34;
/** Where the station's stairs stand on the pavement. */
export function stationStairs(r: Rail): Strip {
  const p0 = r.at + ROAD_HALF + 0.15, p1 = p0 + 1.1, q0 = r.station - 5, q1 = r.station + 5;
  return r.axis === 'z' ? { x0: p0, x1: p1, z0: q0, z1: q1 } : { x0: q0, x1: q1, z0: p0, z1: p1 };
}

export function blockAt(c: City, x: number, z: number): Block | null {
  for (const b of c.blocks) if (x >= b.x0 && x <= b.x1 && z >= b.z0 && z <= b.z1) return b;
  return null;
}
/** The level of the river and the sea. */
export const SEA = -1.6;
/** How far out from the middle of the road a bridge's footway reaches, and how far out it starts: just past the bank wall. */
export const WALKWAY = ROAD_HALF + 3.1;
const BESIDE = ROAD_HALF + 0.5;
/** A footway. The stretches along a bridge are caged over, and say which way they run. */
export type Footway = Strip & { span?: 'x' | 'z' };
const footways = new WeakMap<City, Footway[]>();
/**
 * The footways along the outer sides of the town's bridges, over the water. Worked out from the bridges and never saved,
 * so an older game gets them too and nothing in it moves. Where the side street at an end of a bridge is under water as
 * well, the footway carries on past the crossroads, so it can be got on to and two bridges in a row are joined.
 */
export function walkways(c: City): Footway[] {
  let out = footways.get(c);
  if (out) return out;
  footways.set(c, out = []);
  const H = ROAD_HALF, seen = new Set<string>(), list = out;
  const add = (s: Footway) => { const k = `${s.x0},${s.z0},${s.x1},${s.z1}`; if (!seen.has(k)) { seen.add(k); list.push(s); } };
  /** Sides of crossroads that got a footway, to fill in the outside of a bend. */
  const landed = new Map<number, [number, number][]>();
  // Past the edge of town the sea wall stands a metre out from the road, where inside it a bank wall is half that.
  const past = (x: number, z: number) => x < c.roadX[0] - H || x > c.roadX[c.roadX.length - 1] + H || z < c.roadZ[0] - H || z > c.roadZ[c.roadZ.length - 1] + H;
  for (const [a, b] of c.bridges) {
    const A = c.corners[a], B = c.corners[b], along = A.i !== B.i;
    for (const s of [-1, 1]) {
      /** p runs out from the middle of the road, to this side of it, and q along the road. */
      const rect = (p0: number, p1: number, q0: number, q1: number): Strip => {
        const [u, v] = [s * p0, s * p1].sort((m, n) => m - n);
        return along ? { x0: q0, x1: q1, z0: A.z + u, z1: A.z + v } : { x0: A.x + u, x1: A.x + v, z0: q0, z1: q1 };
      };
      const at = (q: number): [number, number] => (along ? [q, A.z + s * (H + 2)] : [A.x + s * (H + 2), q]);
      const from = Math.min(along ? A.x : A.z, along ? B.x : B.z), to = Math.max(along ? A.x : A.z, along ? B.x : B.z);
      const mid = at((from + to) / 2);
      if (!openWater(c, ...mid)) continue;
      add({ ...rect(past(...mid) ? H + 1 : BESIDE, WALKWAY, from + H, to - H), span: along ? 'x' : 'z' });
      for (const end of [A, B]) {
        const q = along ? end.x : end.z;
        if (!openWater(c, ...at(q))) continue;
        add(rect(H, WALKWAY, q - H, q + H));
        const sides = landed.get(end.id) ?? [];
        landed.set(end.id, sides); sides.push(along ? [0, s] : [s, 0]);
      }
    }
  }
  for (const [id, sides] of landed) {
    const k = c.corners[id];
    for (const [sx] of sides) for (const [, sz] of sides) if (sx && sz) {
      const [x0, x1] = [k.x + sx * H, k.x + sx * WALKWAY].sort((m, n) => m - n), [z0, z1] = [k.z + sz * H, k.z + sz * WALKWAY].sort((m, n) => m - n);
      add({ x0, x1, z0, z1 });
    }
  }
  return out;
}
const onWalkway = (c: City, x: number, z: number) => walkways(c).some(s => x >= s.x0 && x <= s.x1 && z >= s.z0 && z <= s.z1);
/** Whether there is water here: a river or channel inside the town, or the open sea past its edge, and no footway over it. */
export function isWater(c: City, x: number, z: number): boolean { return openWater(c, x, z) && !onWalkway(c, x, z); }
function openWater(c: City, x: number, z: number): boolean {
  if (c.country && inBore(c, x, z) !== null) return false;
  // Where a bridge leads to the county, the river runs along its whole west side.
  if (outOfTown(c, x)) return inLake(c.country!, x, z) || (!c.ringed && x < c.country!.roadX[0] - ROAD_HALF - BANK_OUT);
  const X0 = c.roadX[0] - ROAD_HALF, X1 = c.roadX[c.roadX.length - 1] + ROAD_HALF, Z0 = c.roadZ[0] - ROAD_HALF, Z1 = c.roadZ[c.roadZ.length - 1] + ROAD_HALF;
  const on = (s: Strip) => x >= s.x0 && x <= s.x1 && z >= s.z0 && z <= s.z1;
  if (x >= X0 && x <= X1 && z >= Z0 && z <= Z1) return c.water.some(on);
  if (on(shoreRect(c, c.dock.side, c.dock.t0, 0, c.dock.t1, DOCK_DEPTH + 0.5)) || c.dock.piers.some(on)) return false;
  // Past a hill-ringed edge there is land, not sea.
  if (!c.ringed) return true;
  return c.dock.side === 0 ? z < Z0 : c.dock.side === 1 ? z > Z1 : c.dock.side === 2 ? x < X0 : x > X1;
}
export function groundHeight(c: City, x: number, z: number): number {
  if (isWater(c, x, z)) return SEA;
  if (onWalkway(c, x, z)) return CURB;
  const b = blockAt(c, x, z);
  if (b) return b.cut && Math.abs(offCut(b.cut, x, z)) < ROAD_HALF ? 0 : CURB;
  for (const p of c.dock.piers) if (x >= p.x0 && x <= p.x1 && z >= p.z0 && z <= p.z1) return CURB;
  for (const a of c.alleys) if (x >= a.x0 && x <= a.x1 && z >= a.z0 && z <= a.z1) return CURB;
  return 0;
}
export const nearestCornerId = (c: City, x: number, z: number) => {
  let b = 0, d = Infinity;
  for (const k of c.corners) { const q = dist2(x, z, k.x, k.z); if (q < d) { d = q; b = k.id; } }
  return b;
};
