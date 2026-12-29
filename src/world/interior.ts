import { Rng } from '../core/rng';
import { BAY_H, CURB, FLOOR, GROUND_FLOOR, PASSAGE, SHOP_SIDE, SIDE, TIP_SHOP, WALL, baysIn, besideId, besideShop, depthAt, entryU, fromCore, hasLobby, lotFrame, reachOf, shopSpan, within, highBay, isWorks, BAY_CEIL, houseOf, frontDoors, tallOf, isSnug, type Tall, lotHeight, lotOf, isWhole, isDockHall, own, openBarn, shopCentre, shedOf, shedOffice, shedUnits, shopDepth, shopFrom, shopLevel, skeleton, streetShop, tipRoom, type City, type Lot } from './city';
import { TERMINAL } from './airport';
import { backSecurity, entrySecurity, fitReaders } from './fobs';
import { supperFloor } from './nightspots';
import { BACK_KEY, BACK_W, backDoorsOf, staffRoom, stationBackDoor } from './backdoors';
import { styleOf } from './facade';
import { shopBlocked } from './fixtures';

/**
 * Floor plans. Every building is planned from the city seed alone, so nothing here is stored or loaded: a floor is
 * worked out when somebody gets near it. A plan is only rectangles and the openings between them, in the lot's own
 * u and v. Walls, collision and furniture are all derived from that.
 */
export type RoomKind =
  | 'shop' | 'stock' | 'vault' | 'lobby' | 'passage' | 'corridor' | 'stairs' | 'hut' | 'staff'
  | 'living' | 'studio' | 'kitchen' | 'bath' | 'bedroom' | 'study' | 'loft' | 'penthouse'
  | 'office' | 'manager' | 'executive' | 'meeting' | 'breakroom' | 'warehouse' | 'club' | 'boiler' | 'electrical' | 'laundry' | 'lockup'
  | 'nave' | 'turbine' | 'clockroom' | 'lighthouse' | 'foyer' | 'auditorium' | 'capitolhall' | 'gallery' | 'millhall' | 'markethall' | 'dome'
  | 'rotunda' | 'chamber' | 'ward'
  | 'concourse' | 'checkpoint' | 'baggage'
  | 'storage' | 'storehall' | 'storedesk'
  | 'frontdesk' | 'squadroom' | 'captain' | 'interrogation' | 'armory';
export type UnitKind = 'flat' | 'studio' | 'loft' | 'penthouse' | 'office' | 'warehouse' | 'lockup' | 'club' | 'storage';
/** Place ids of offices that came with dividing the floors. */
export const suiteId = (l: Lot, level: number, i: number) => 400000 + level * 10000 + i * 1000 + l.id;
/** The place id of the club under a building. It has a number of its own, so the flats upstairs keep theirs. */
export const cellarClub = (lot: number) => 99000 + lot;
export interface Rect { u0: number; v0: number; u1: number; v1: number }
export interface Room extends Rect { kind: RoomKind; /** Height of the balcony, in a club that has one. */ deck?: number; /** Place id of the unit or shop it belongs to, or -1 for shared space. */ place: number; /** Height of the ceiling, where it is not that of the floor. */ high?: number; /** The one open floor of a barn: no ceiling, only the roof. */ barn?: true; /** The part of a large club behind the stairs, and the front part that opens into it. */ annex?: boolean; open?: boolean }
export type DoorType = 'street' | 'back' | 'shop' | 'inner' | 'staff' | 'unit' | 'roof' | /** The door of a storage unit, which rolls up. */ 'rollup' | /** From the stairs onto a floor that needs a fob. */ 'stair';
/** An opening in a wall. `along` is the way the wall runs. Without a type it is an open archway. */
export interface Opening { u: number; v: number; along: 'u' | 'v'; w: number; h: number; type: DoorType | null; place: number; key: number }
export interface Level { n: number; y: number; ceil: number; rooms: Room[]; openings: Opening[] }
export interface Unit { /** A kind of its own within `kind`, with its own name and price. */ grade?: 'house' | 'duplex' | Tall; place: number; kind: UnitKind; level: number; name: string; /** The first suite of the run this one is open to. One tenant has them all. */ with?: number }
export type Use = 'homes' | 'offices' | 'lofts';
export interface Plan { lot: Lot; use: Use; levels: Level[]; units: Map<number, Unit>; basement: boolean; lift: boolean; low: number; /** Units there would be if shops and warehouses did not take up their floor, for saves from before they did. */ gone: Map<number, UnitKind> }

export const DOOR_H = 2.15, OPEN = 9;
/** Offices under this are let. The rest stand empty, and can be bought. */
export const rented = (l: Lot, place: number) => own(l, place) < 0.75;
/** The floors one firm would fill, were this a building of offices. Level 1 is the second floor. */
export const firmFloors = (l: Lot) => (l.floors < 4 || l.mark || l.civic || l.former || l.slant || isWhole(l) || own(l, 7) >= 0.6 ? null : { from: 1, to: Math.min(l.floors - 1, 2 + Math.floor(own(l, 10) * 6)) });
/** A firm's double doors, and how deep a row of private rooms is along the windows. */
export const FIRM_DOOR = 1.8, ROW = 3;
/** The places in each city where a council member has their office. Filled in once a game is made or loaded, and furnished to match. */
export const wardOffices = new WeakMap<City, Set<number>>();
/** Rooms fitted out as somewhere a crew hangs around, by place id. Which they are is in the save, see sim/hangouts.ts. */
export const hangoutRooms = new WeakMap<City, Map<number, 'poolhall' | 'gameden'>>();
/** Rooms where the player's own furniture never goes, because the fittings are built in. */
const FITTED: RoomKind[] = ['kitchen', 'bath'];
export const levelY = (n: number) => (n < 0 ? CURB - 3 : n === 0 ? CURB : GROUND_FLOOR + (n - 1) * FLOOR);
export const levelAt = (y: number) => (y < -0.6 ? -1 : y < 2.9 ? 0 : Math.floor((y - GROUND_FLOOR + 0.7) / FLOOR) + 1);

const cache = new WeakMap<City, Map<number, Plan>>();
export function planOf(city: City, lotId: number): Plan {
  let m = cache.get(city); if (!m) cache.set(city, (m = new Map()));
  let p = m.get(lotId); if (!p) { m.set(lotId, (p = city.lots[lotId].storage ? storagePlan(city.lots[lotId]) : city.lots[lotId].mark ? marked(city.lots[lotId]) : city.lots[lotId].slant ? slanted(city, city.lots[lotId]) : plan(city, city.lots[lotId]))); fitReaders(p); fitClubDoors(p); }
  return p;
}
/** Adds swinging interior doors to partitioned washrooms inside cellar/warehouse/supper clubs. */
function fitClubDoors(p: Plan) {
  for (const level of p.levels) {
    for (const r of level.rooms) {
      if (r.kind !== 'club') continue;
      const wash = clubFixed(p.lot, r).wash;
      if (!wash) continue;
      const gap0 = wash.v1 - 1.25, gap1 = wash.v1 - 0.3;
      level.openings.push({ u: wash.u1 + 0.06, v: (gap0 + gap1) / 2, along: 'v', w: gap1 - gap0, h: 2.15, type: 'inner', place: -1, key: p.lot.id * 10000 + (level.n + 2) * 100 + 88 });
    }
  }
}
/** Works a building out again, after `settle`. */
export const replan = (city: City, lotId: number) => { cache.get(city)?.delete(lotId); };
export const unitOf = (city: City, place: number): Unit | undefined => planOf(city, lotOf(place)).units.get(place);
export const placeLevel = (city: City, place: number) => unitOf(city, place)?.level ?? (place < 1000 ? shopLevel(city.lots[place]) : 0);
/** Where a floor of a building really is. A cellar with a two-storey club in it is dug deeper than the rest. */
export const floorY = (city: City, lot: number, n: number) => planOf(city, lot).levels.find(l => l.n === n)?.y ?? levelY(n);
export const placeY = (city: City, place: number) => floorY(city, lotOf(place), placeLevel(city, place));
export const roomsOf = (city: City, place: number) => planOf(city, lotOf(place)).levels.find(l => l.n === placeLevel(city, place))!.rooms.filter(r => r.place === place);
/** The biggest room of a place: where people stand, loot lies and deliveries make sense. */
export const mainRoom = (city: City, place: number) => roomsOf(city, place).reduce((a, b) => (area(b) > area(a) ? b : a));
/** How much deeper a two-storey club is dug, how high its balcony is, and how far that comes out from the street wall. */
export const HALL_OFFICE = { w: 4.5, small: 3.5, d: 6 };
export const CLUB_DROP = 2.4, DECK = 2.55, BALCONY = 2.6, WASH = { w: 3.4, d: 3 }, STAIR = { w: 1.25, run: 3.3 };
/** Cellars that stay one storey, and ones with no corner free for a washroom, because of what is in a game saved before either. */
const low = new WeakSet<Lot>(), unwashed = new WeakSet<Lot>();
export const keepClub = (l: Lot, wash: boolean) => { low.add(l); if (!wash) unwashed.add(l); };
/** The washroom and the balcony stairs built into a club, in the lot's u and v. */
export function clubFixed(l: Lot, r: Room): { wash: Rect | null; stairs: Rect | null } {
  return { wash: unwashed.has(l) || r.annex ? null : washAt(r), stairs: r.deck ? { u0: r.u1 - STAIR.w, u1: r.u1, v0: r.v0 + BALCONY, v1: r.v0 + BALCONY + STAIR.run } : null };
}
export const washAt = (r: Rect): Rect => ({ u0: r.u0, u1: r.u0 + WASH.w, v0: r.v1 - WASH.d, v1: r.v1 });
/** How high the floor of a hayloft is, and how big one stall is: along the side wall, and out from it. */
export const LOFT = 2.55, STALL = { w: 2.2, d: 2.4 };
/** What is built into a barn, in the lot's u and v: the hayloft across the back, the stairs up to it on the left and stalls down the right. */
export function barnFixed(l: Lot, r: Room) {
  const depth = r.v1 - r.v0, loft: Rect = { u0: r.u0, u1: r.u1, v0: r.v1 - Math.min(5, Math.max(3.4, depth * 0.34)), v1: r.v1 };
  const stairs: Rect = { u0: r.u0, u1: r.u0 + STAIR.w, v0: loft.v0 - STAIR.run, v1: loft.v0 };
  const n = Math.max(1, Math.min(3, Math.floor((loft.v0 - r.v0 - 1) / STALL.w)));
  const stalls: Rect[] = Array.from({ length: n }, (_, i) => ({ u0: r.u1 - STALL.d, u1: r.u1, v0: loft.v0 - (i + 1) * STALL.w, v1: loft.v0 - i * STALL.w }));
  return { loft, stairs, stalls, all: [stairs, ...stalls] };
}
const area = (r: Rect) => (r.u1 - r.u0) * (r.v1 - r.v0);

/** Whether a rectangle of floor in a place is clear of walls, counters, built-in fittings and doorways. */
export function floorFree(city: City, place: number, r: Rect): boolean {
  const p = planOf(city, lotOf(place)), level = p.levels.find(l => l.n === placeLevel(city, place))!, room = level.rooms.find(q => q.place === place && r.u0 > q.u0 + 0.02 && r.u1 < q.u1 - 0.02 && r.v0 > q.v0 + 0.02 && r.v1 < q.v1 - 0.02);
  if (!room || FITTED.includes(room.kind) || !within(p.lot, r.u0, r.v1, WALL + 0.05) || !within(p.lot, r.u1, r.v1, WALL + 0.05)) return false;
  if (room.barn && barnFixed(p.lot, room).all.some(b => hits(b, r))) return false;
  if (room.kind === 'club' && Object.values(clubFixed(p.lot, room)).some(b => b && hits(b, r))) return false;
  if (room.kind === 'shop' && ((!level.n && r.v0 < 0.7) || (p.lot.biz !== 'home' && r.v1 > room.v1 - 2.5) || shopBlocked(p.lot).some(b => hits(b, r)))) return false;
  return level.openings.every(o => !o.type || !hits(clearance(o), r));
}
export const hits = (a: Rect, b: Rect) => a.u0 < b.u1 && a.u1 > b.u0 && a.v0 < b.v1 && a.v1 > b.v0;
/** Floor that has to stay empty for a door to be usable. */
export function clearance(o: Opening, deep = 0.85): Rect {
  const h = o.w / 2, s = o.type ? deep : 0.35;
  return o.along === 'u' ? { u0: o.u - h, u1: o.u + h, v0: o.v - s, v1: o.v + s } : { u0: o.u - s, u1: o.u + s, v0: o.v - h, v1: o.v + h };
}

/** Where the lift is: a point on its doors, the way they face, and where it lets you out. */
export function liftOf(l: Lot) {
  const k = skeleton(l); if (!l.slant) return { u: 3.61, v: k.c1, du: 0, dv: -1, outU: 3.6, outV: k.c1 - 0.6 };
  const left = !k.u, u = left ? WALL : k.u + 2.75, s = left ? 1 : -1; return { u, v: 1.06, du: s, dv: 0, outU: u + s * 0.6, outV: 1.06 };
}

/** A barn is one room from the dirt to the rafters. The wide doors are at the front and a small one gives onto the fields. */
function barnPlan(city: City, l: Lot): Plan {
  const { w, d } = lotFrame(l), y = levelY(0), level: Level = { n: 0, y, ceil: lotHeight(l) - y, rooms: [{ kind: 'warehouse', u0: WALL, v0: WALL, u1: w - WALL, v1: d - WALL, place: l.id, barn: true }], openings: [] };
  for (const b of baysIn(l)) level.openings.push({ u: b.u, v: WALL / 2, along: 'u', w: b.w, h: BAY_H, type: 'unit', place: b.place, key: b.key });
  for (const q of backDoorsOf(city, l.id)) level.openings.push({ u: q.u, v: d - WALL / 2, along: 'u', w: BACK_W, h: DOOR_H, type: 'back', place: l.id, key: q.key });
  const p: Plan = { lot: l, use: 'lofts', levels: [level], units: new Map([[l.id, { place: l.id, kind: 'warehouse', level: 0, name: '' }]]), basement: false, lift: false, low: 0, gone: new Map() };
  name(p); return p;
}

function plan(city: City, l: Lot): Plan {
  if (openBarn(l)) return barnPlan(city, l);
  const rng = new Rng((city.seed ^ Math.imul(l.id + 1, 0x9e3779b1)) >>> 0), { w } = lotFrame(l), style = styleOf(city, l), k = skeleton(l), R = w - WALL;
  const basement = city.blocks[l.block].kind !== 'dock', lift = l.floors >= 5;
  const use: Use = l.grown ? ({ commercial: 'offices', residential: 'homes', industrial: 'lofts' } as const)[l.grown.kind] : l.crown ? 'offices' : style === 'industrial' ? 'lofts' : style === 'downtown' && rng.chance(0.6) ? 'offices' : style === 'oldtown' && rng.chance(0.3) ? 'lofts' : 'homes';
  const p: Plan = { lot: l, use, levels: [], units: new Map(), basement, lift, low: basement ? -1 : 0, gone: new Map() };
  let units = 0, level!: Level, ghost = false, quiet = false;
  const room = (kind: RoomKind, u0: number, v0: number, u1: number, v1: number, place = -1): Room => { const r = { kind, u0, v0, u1, v1, place }; if (!ghost) level.rooms.push(r); return r; };
  const door = (type: DoorType | null, u: number, v: number, along: 'u' | 'v', wide = type === 'unit' ? 1.05 : 0.95, h = type ? DOOR_H : OPEN, place = -1) => { if (!ghost) level.openings.push({ u, v, along, w: wide, h, type, place, key: l.id * 10000 + (level.n + 1) * 100 + level.openings.length }); };
  const unit = (kind: UnitKind, place = 0) => { const id = place || l.id + 1000 * ++units; if (ghost) { if (!quiet) p.gone.set(id, kind); } else p.units.set(id, { place: id, kind, level: level.n, name: '' }); return id; };
  /** Goes through the motions of planning something that is not there any more, so that everything after it keeps its number. */
  const skip = (f: () => void) => { ghost = true; f(); ghost = false; };
  /** The same for what a penthouse took the place of, which no save from before shops came in sizes could point at. */
  const hush = (f: () => void) => { quiet = true; skip(f); quiet = false; };
  /** Joins two rooms that share an edge into one open space. */
  const merge = (a: Room, b: Room, h = OPEN) => {
    if (Math.abs(a.v1 - b.v0) < 0.01) { const lo = Math.max(a.u0, b.u0), hi = Math.min(a.u1, b.u1); door(null, (lo + hi) / 2, a.v1, 'u', hi - lo, h); }
    else { const lo = Math.max(a.v0, b.v0), hi = Math.min(a.v1, b.v1); door(null, a.u1, (lo + hi) / 2, 'v', hi - lo); }
  };
  const front = k.c0 - 0.12, bx = staffRoom(l);
  /** A large club goes on round behind the stairs: the corridor stops short, and what was behind it opens off the hall. */
  const annex = (hall: Room, id: number) => {
    for (const r of level.rooms) if (r.kind === 'corridor') r.u1 = bx - 0.12;
    const back = room('club', bx, k.c0, R, k.back, id); back.annex = true; hall.open = true;
    door(null, (Math.max(bx, hall.u0) + R) / 2, front + 0.06, 'u', R - Math.max(bx, hall.u0) - 0.6, level.ceil - 0.25);
    door('inner', bx - 0.06, (k.c0 + k.c1) / 2, 'v', 0.95, DOOR_H, id);
  };
  /** The doors to the yard, on the ground floor. */
  const backWay = (to: Level) => { for (const q of backDoorsOf(city, l.id)) to.openings.push({ u: q.u, v: lotFrame(l).d - WALL / 2, along: 'u', w: BACK_W, h: DOOR_H, type: 'back', place: q.place, key: q.key }); };

  /** A home between the façade and the corridor: a kitchen strip and bathroom by the door, living space at the windows. */
  const home = (kind: UnitKind, u0: number, u1: number, place = 0, tall: Tall | null = null) => {
    const id = unit(kind, place), W = u1 - u0, s = front - 2.3, b = u1 - 2;
    const kit = room('kitchen', u0, s, b - 0.12, front, id), bath = room('bath', b, s + 0.12, u1, front, id);
    door('unit', (kit.u0 + kit.u1) / 2, k.c0 - 0.06, 'u', 1.05, DOOR_H, id); door('inner', b - 0.06, (bath.v0 + bath.v1) / 2, 'v', 0.8);
    if (tall && !isSnug(l)) return suite(id, tall, u0, u1, s, merge, kit);
    const main: RoomKind = kind === 'loft' ? 'loft' : kind === 'penthouse' ? 'penthouse' : W < 6.6 ? 'studio' : 'living';
    const beds = main === 'loft' || main === 'studio' ? 0 : W > 11 && tall !== 'open' ? 2 : 1, um = beds === 2 ? u0 + W * 0.46 : beds ? u0 + W * (tall === 'open' ? 0.68 : 0.56) : u1;
    // Loft ceilings go up through the floor above, over everything along the windows.
    const high = tall ? level.ceil + FLOOR : undefined;
    if (tall && !ghost) p.units.get(id)!.grade = tall;
    const live = room(main, u0, WALL, um, s, id); live.high = high; merge(live, kit, tall ? level.ceil : OPEN);
    if (beds) {
      const mid = beds === 2 ? (um + u1) / 2 : u1, bed = room('bedroom', um + 0.12, WALL, mid, s, id); bed.high = high; door('inner', um + 0.06, s - 0.85, 'v', 0.85);
      if (beds === 2) { room(kind === 'penthouse' ? 'study' : 'bedroom', mid + 0.12, WALL, u1, s, id).high = high; door('inner', mid + 0.06, WALL + 0.95, 'v', 0.85); }
    }
  };
  /**
   * The living side of a penthouse with loft ceilings: two to four bedrooms in a column on one or both sides of a great
   * room, each with its own door into it. A column has one at the windows and one behind it where there is depth.
   */
  const suite = (id: number, tall: Tall, u0: number, u1: number, s: number, join: typeof merge, kit: Room) => {
    if (!ghost) p.units.get(id)!.grade = tall;
    const W = u1 - u0, deep = s - WALL >= 4.8, grand = W >= 13.4, want = tall === 'open' ? (grand ? 4 : 3) : grand ? 3 : 2;
    // Both sides need the width, and two on a side need the depth.
    const sides = W >= 11 && (want > 2 || !deep) ? 2 : 1, beds = Math.min(want, sides * (deep ? 2 : 1)), cw = Math.min(3.8, Math.max(3, (W - 5.2) / sides));
    const a = u0 + (sides > 1 ? cw + 0.12 : 0), b = u1 - cw - 0.12, high = level.ceil + FLOOR;
    const live = room('penthouse', a, WALL, b, s, id); live.high = high; join(live, kit, level.ceil);
    for (let i = 0, left = beds; i < sides; i++) {
      const right = i === 0, n = Math.min(left - (sides - 1 - i), deep ? 2 : 1), from = right ? u1 - cw : u0, door_u = right ? b + 0.06 : a - 0.06, half = (WALL + s) / 2; left -= n;
      for (let k = 0; k < n; k++) {
        const v0 = n > 1 && k ? half + 0.06 : WALL, v1 = n > 1 && !k ? half - 0.06 : s;
        room('bedroom', from, v0, from + cw, v1, id).high = high;
        door('inner', door_u, n > 1 ? (v0 + v1) / 2 : s - 0.85, 'v', 0.85);
      }
    }
  };
  const split = (u0: number, u1: number, min: number, put: (a: number, b: number, i: number) => void) => { const n = Math.max(1, Math.floor((u1 - u0 + 0.12) / min)), W = (u1 - u0 - (n - 1) * 0.12) / n; for (let i = 0; i < n; i++) put(u0 + i * (W + 0.12), u0 + i * (W + 0.12) + W, i); };
  const intoHall = (r: Room, type: DoorType = 'inner', place = -1, u = (r.u0 + r.u1) / 2) => door(type, u, r.v0 > k.c1 ? k.s0 - 0.06 : k.c0 - 0.06, 'u', type === 'unit' ? 1.05 : 0.95, DOOR_H, place);
  const open = (n: number, ceil: number) => {
    level = { n, y: levelY(n), ceil, rooms: [], openings: [] }; p.levels.push(level);
    room('stairs', WALL, k.s0, 2.75, k.back); room('corridor', WALL, k.c0, R, k.c1); door(null, 1.55, k.s0 - 0.06, 'u', 2.4);
  };

  if (basement) {
    open(-1, 2.7);
    const club = !l.nightspot && (l.biz === 'bar' ? rng.chance(0.7) : !l.biz && style !== 'rowhouse' && style !== 'suburb' && rng.chance(0.08));
    if (club) {
      const hall = room('club', WALL, WALL, R, front, unit('club', cellarClub(l.id)));
      // Some of the roomier ones go down two storeys, with a balcony round the back.
      if (!low.has(l) && R - WALL >= 10 && front - WALL >= 7 && own(l, 43) < 0.55) { level.y -= CLUB_DROP; hall.high = level.ceil + CLUB_DROP; hall.deck = DECK; }
      const clubDoorU = Math.min(hall.u1 - 0.75, Math.max(hall.u0 + WASH.w + 0.85, w * 0.62));
      intoHall(hall, 'inner', cellarClub(l.id), clubDoorU); intoHall(room('boiler', 2.87, k.s0, R, k.back), 'staff');
    }
    else if (l.biz === 'bank') {
      // The strongroom takes the place of the storage cages. The numbers those had stay unused, so every flat upstairs keeps its own.
      const cages = Math.max(1, Math.floor((R - WALL + 0.12) / 3.4)) - 1 - (use === 'homes' && l.floors > 2 ? 1 : 0); units += Math.max(0, cages);
      intoHall(room('boiler', WALL, WALL, WALL + 2.6, front), 'staff'); intoHall(room('vault', WALL + 2.72, WALL, R, front), 'staff'); intoHall(room('electrical', 2.87, k.s0, R, k.back), 'staff');
    } else {
      const cells: RoomKind[] = ['boiler', ...(use === 'homes' && l.floors > 2 ? ['laundry'] as const : []), 'lockup', 'lockup', 'lockup'];
      split(WALL, R, 3.4, (a, b, i) => { const kind = cells[Math.min(i, cells.length - 1)], id = kind === 'lockup' ? unit('lockup') : -1; intoHall(room(kind, a, WALL, b, front, id), id < 0 ? kind === 'boiler' ? 'staff' : 'inner' : 'unit', id); });
      intoHall(room('electrical', 2.87, k.s0, R, k.back), 'staff');
    }
  }

  /**
   * A house in a suburb, as a walk up is built. A single family's has the front door into the living room, the kitchen
   * at the back with a door to the yard, and bedrooms upstairs. A duplex is the same split down the middle, with a
   * front door and a stair at each end. There is no way up onto a pitched roof.
   */
  const house = houseOf(l);
  if (house) {
    const two = l.floors > 1, halves: [number, number][] = house === 'duplex' ? [[WALL, w / 2 - 0.06], [w / 2 + 0.06, R]] : [[WALL, R]], doors = frontDoors(l);
    for (let n = 0; n < l.floors; n++) {
      level = { n, y: levelY(n), ceil: n ? 2.9 : 3.1, rooms: [], openings: [] }; p.levels.push(level);
      halves.forEach(([a, b], i) => {
        const id = n ? doors[i].place : unit('flat', doors[i].place);
        if (!n) p.units.get(id)!.grade = house === 'duplex' ? 'duplex' : 'house';
        // The stair is against the outer wall, with the hall in front of it.
        const s0 = i ? b - 2.4 : a, k0 = i ? a : a + 2.52, k1 = i ? b - 2.52 : b;
        room('stairs', s0, k.s0, s0 + 2.4, k.back); room('corridor', a, k.c0, b, k.c1, id); door(null, s0 + 1.2, k.s0 - 0.06, 'u', 2.4);
        const inner = (r: Room) => intoHall(r, 'inner', id), arch = (r: Room, wide: number) => door(null, (r.u0 + r.u1) / 2, r.v0 > k.c1 ? k.s0 - 0.06 : k.c0 - 0.06, 'u', Math.min(wide, r.u1 - r.u0 - 0.3));
        if (!n) {
          // A bungalow has its bedroom beside the living room, and its bathroom beside the kitchen.
          const m = two ? b : a + (b - a) * 0.58;
          arch(room('living', a, WALL, m, front, id), 2.6); if (!two) inner(room('bedroom', m + 0.12, WALL, b, front, id));
          arch(room('kitchen', k0, k.s0, two ? k1 : k1 - 2.5, k.back, id), 1.6); if (!two) inner(room('bath', k1 - 2.38, k.s0, k1, k.back, id));
          level.openings.push({ u: doors[i].u, v: WALL / 2, along: 'u', w: 1.2, h: DOOR_H, type: 'street', place: id, key: doors[i].key });
        } else if (house === 'duplex') {
          inner(room('bedroom', a, WALL, b, front, id)); inner(room('bath', k0, k.s0, k1, k.back, id));
        } else {
          const count = b - a > 10.2 ? 3 : 2; split(a, b, (b - a + 0.12) / count - 0.01, (u0, u1, j) => inner(room(j === 2 ? 'study' : 'bedroom', u0, WALL, u1, front, id)));
          inner(room('bath', k0, k.s0, k0 + 2.3, k.back, id)); inner(room('bedroom', k0 + 2.42, k.s0, k1, k.back, id));
        }
      });
    }
    backWay(p.levels.find(q => q.n === 0)!);
    name(p); return p;
  }

  const shed = shedOf(l), shop = streetShop(l), divide = !isWhole(l);
  // Over some shops in the older and busier parts of town, the next floor or two are offices, with homes above them.
  const business = divide && shop && use !== 'offices' && l.biz !== 'home' && (style === 'downtown' || style === 'oldtown') && l.floors > 2 && own(l, 6) < 0.65 ? (l.floors >= 5 ? 2 : 1) : 0;
  const beside = besideShop(l), rest = beside?.rest, up = shopLevel(l);
  /** Space to let beside a business: homes, offices or a workshop, as in the rest of the building. */
  const lease = (u0: number, u1: number, kind = use) => split(u0, u1, kind === 'homes' ? 5.4 : kind === 'offices' ? 9 : 7, (a, b, i) => {
    const id = besideId(l, i); if (kind === 'homes') home(b - a < 6.6 ? 'studio' : 'flat', a, b, id); else intoHall(room(kind === 'offices' ? 'office' : 'warehouse', a, WALL, b, front, unit(kind === 'offices' ? 'office' : 'warehouse', id)), 'unit', id);
  });
  open(0, shop ? 2.75 : 3.1);
  if (shop) {
    const D = shopDepth(l), [a, b] = shopSpan(l), high = highBay(l) ? BAY_CEIL - level.y : undefined; room('shop', a, 0, b, D, l.id).high = high; door(null, shopCentre(l), 0, 'u', b - a);
    door('staff', b - 0.9, D + 0.06, 'u');
    if (k.c0 - D > 1) {
      const back = room('stock', a, D + 0.12, b, front, l.id); back.high = high; intoHall(back, 'staff', -1, a + 1);
      // A strip too narrow to let is the shop's own storeroom, open to the one behind.
      if (rest && beside!.store) { const side = room('stock', rest[0], WALL, rest[1], front, l.id), v0 = back.v0, w = back.v1 - v0; door(null, rest[0] < a ? side.u1 + 0.06 : b + 0.06, v0 + w / 2, 'v', w); }
    }
    if (rest && !beside!.store) lease(...rest);
  }
  if (hasLobby(l)) { const r = room('lobby', WALL, WALL, R, k.c0); merge(r, level.rooms[1]); door('street', w / 2, WALL / 2, 'u', 1.2); }
  else if (isDockHall(l)) {
    // The longshoremen's hall has the whole ground floor, back to the yard: the warehouse, and beside it the office and the men's room.
    // The corridor stops at the stairs, or it would run through the warehouse.
    for (const r of level.rooms) if (r.kind === 'corridor') r.u1 = 2.75;
    const lobby = room('passage', WALL, WALL, 2.75, k.c0); merge(lobby, level.rooms[1]); door('street', entryU(l), WALL / 2, 'u', 1.2);
    const id = unit('warehouse', l.id), a = R - (w < 14 ? HALL_OFFICE.small : HALL_OFFICE.w), mid = WALL + HALL_OFFICE.d, main = room('warehouse', 2.87, WALL, a - 0.12, k.back, id);
    door('unit', 2.81, (WALL + k.c0) / 2, 'v', 1.05, DOOR_H, id); if (l.floors > 1) main.high = levelY(1) + 2.9 - level.y;
    room('office', a, WALL, R, mid, id); door('inner', a - 0.06, mid - 1.2, 'v'); room('breakroom', a, mid + 0.12, R, k.back, id); door('inner', a - 0.06, mid + 1.2, 'v');
    for (const b of baysIn(l)) level.openings.push({ u: b.u, v: WALL / 2, along: 'u', w: b.w, h: BAY_H, type: 'unit', place: b.place, key: b.key });
    // The back door opens into the warehouse.
    backWay(level); for (const o of level.openings) if (o.type === 'back') o.place = id;
  } else {
    const r = room('passage', WALL, WALL, PASSAGE - 0.15, k.c0); merge(r, level.rooms[1]); door('street', entryU(l), WALL / 2, 'u', 1.2);
    if (l.nightspot === 'street' || l.nightspot === 'warehouse') {
      // A club has the ground floor, off the way in. A warehouse hall keeps its height.
      const id = unit('club', cellarClub(l.id)), hall = room('club', PASSAGE, WALL, R, front, id);
      if (shed === 'hall') hall.high = levelY(1) + 2.9 - level.y;
      if (l.bigClub) annex(hall, id);
      else intoHall(hall, 'inner', id, Math.min(hall.u1 - 0.75, Math.max(hall.u0 + WASH.w + 0.85, hall.u0 + (hall.u1 - hall.u0) * 0.62)));
    } else if (up) lease(PASSAGE, R);
    else if (shed) {
      const units = shedUnits(l), office = shedOffice(l);
      units.forEach(([a, b], i) => {
        const id = unit('warehouse', i ? besideId(l, i) : l.id), main = room('warehouse', a, WALL, office ? office - 0.12 : b, front, id); intoHall(main, 'unit', id, i ? undefined : a + 1.2);
        if (shed === 'hall') main.high = levelY(1) + 2.9 - level.y;
        if (office) { room('warehouse', office, WALL, b, front, id); door(null, office - 0.06, (WALL + front) / 2, 'v', front - WALL - 1, level.ceil - 0.25); }
      });
      for (const b of baysIn(l)) level.openings.push({ u: b.u, v: WALL / 2, along: 'u', w: b.w, h: BAY_H, type: 'unit', place: b.place, key: b.key });
    } else if (!l.biz) {
      if (use === 'lofts') intoHall(room('warehouse', PASSAGE, WALL, R, front, unit('warehouse', l.id)), 'unit', l.id);
      else home(R - PASSAGE < 5 ? 'studio' : 'flat', PASSAGE, R, l.id);
    }
  }
  if (!isDockHall(l)) { if (!(l.bigClub && (l.nightspot === 'street' || l.nightspot === 'warehouse'))) intoHall(room('staff', bx, k.s0, R, k.back), 'staff'); backWay(level); }

  /**
   * A floor of offices. It is divided into suites where there is room for more than one. The suites there were before keep
   * their numbers and the new ones get numbers of their own, as do all of them where homes stood. The top floor stays one firm's, with its meeting room.
   * A let suite may have private rooms walled off along its windows, and two may be open to each other. A firm with a run of
   * floors has all of each of them open, behind double doors. Empty offices are left as they were, since the player can buy one.
   */
  const suites = (top: boolean, numbered = true) => {
    const W = R - WALL, was = Math.max(1, Math.floor((W + 0.12) / 9)), n = divide && !top && !ghost ? Math.max(was, Math.min(3, Math.floor((W + 0.12) / 4.4))) : was, each = (W - (n - 1) * 0.12) / n;
    const run = use === 'offices' ? firmFloors(l) : null, firm = !!run && level.n >= run.from && level.n <= run.to;
    const all = Array.from({ length: n }, (_, i) => {
      const a = WALL + i * (each + 0.12), id = unit('office', numbered && i < was ? 0 : suiteId(l, level.n, i)), taken = !ghost && divide && !l.civic && !l.former && (firm || rented(l, id));
      return { a, b: a + each, id, taken, row: taken && !top && front - WALL >= ROW + 3.4 && (firm || own(l, id + 20) >= 0.3), lead: 0 };
    });
    // Which suites are open to the one before.
    if (!top) for (let i = 1; i < n; i++) { const p = all[i - 1], q = all[i]; if (p.taken && q.taken && (firm || (!p.lead && own(l, p.id + 31) < 0.5))) q.lead = p.lead || p.id; }
    all.forEach((q, i) => {
      const { a, b, id } = q, W = b - a, open = q.lead || all[i + 1]?.lead, wide = each > 8.6 && !q.row && !open, m = wide ? b - 3.6 : b, v0 = q.row ? WALL + ROW + 0.12 : WALL;
      room(top ? 'executive' : 'office', a, v0, m, front, id);
      door('unit', (a + m) / 2, k.c0 - 0.06, 'u', firm && q.taken ? FIRM_DOOR : 1.05, DOOR_H, id);
      if (wide) { room('meeting', m + 0.12, WALL, b, front, id); door('inner', m + 0.06, front - 1.1, 'v'); }
      if (q.row) {
        // A firm has as many as fit, the first of them its conference room. A smaller tenant has a manager, and somewhere to meet if there is width.
        const cells = firm ? Math.max(1, Math.floor((W + 0.12) / (i ? 3 : 4.2))) : W >= 6.2 ? 2 : 1, cell = (W - (cells - 1) * 0.12) / cells;
        for (let c = 0; c < cells; c++) {
          const u0 = !firm && cells === 2 ? a + c * 3.22 : a + c * (cell + 0.12), u1 = !firm && cells === 2 ? (c ? b : a + 3.1) : u0 + cell;
          room((firm ? !i && !c : !!c) ? 'meeting' : 'manager', u0, WALL, u1, v0 - 0.12, id); door('inner', (u0 + u1) / 2, v0 - 0.06, 'u', firm ? 1.1 : 0.95);
        }
      }
      if (q.lead) {
        p.units.get(id)!.with = q.lead;
        // What is left of the wall between them is a short stub at each end.
        const from = Math.max(v0, all[i - 1].row ? WALL + ROW + 0.12 : WALL) + 0.5, to = front - 0.5; door(null, a - 0.06, (from + to) / 2, 'v', to - from);
      }
    });
  };

  // A tall enough building's penthouse starts a floor lower and goes up through the top one.
  const smart = l.floors > 2 && (use === 'offices' ? rng.chance(0.5) : style === 'downtown' || (l.floors > 4 && rng.chance(0.5))), tall = smart ? tallOf(l) : null;
  for (let n = 1; n < l.floors; n++) {
    open(n, 2.9);
    // The longshoremen's hall and a body shop's warehouse reach up through the next floor, so only the landing is left there.
    if (n === 1 && (isDockHall(l) || isWorks(l))) {
      level.rooms = level.rooms.filter(r => r.kind === 'stairs'); level.openings = level.openings.filter(o => o.u < 2.75);
      room('corridor', WALL, k.c0, 2.75, k.c1); door(null, 1.55, k.s0 - 0.06, 'u', 2.4);
      skip(() => { if (use === 'offices') suites(false); else split(WALL, R, 5.4, (a, b) => home(b - a < 6.6 ? 'studio' : 'flat', a, b)); split(bx, R, 4, () => { unit('studio'); }); });
      continue;
    }
    if (l.nightspot === 'supper' && n === supperFloor(l)) {
      // A supper club takes the whole floor, with its staff room behind the stairs.
      const id = unit('club', cellarClub(l.id)), hall = room('club', WALL, WALL, R, front, id);
      if (l.bigClub) annex(hall, id);
      else { intoHall(hall, 'inner', id, Math.min(hall.u1 - 0.75, Math.max(hall.u0 + WASH.w + 0.85, w * 0.62))); intoHall(room('staff', bx, k.s0, R, k.back), 'staff'); }
      continue;
    }
    const top = n === l.floors - 1 && n > 1, lofty = !!tall && n === l.floors - 2;
    // An office suite for a business takes this floor over, or a warehouse below reaches up through it.
    const taken = n === 1 && (up > 0 || shed === 'hall' || highBay(l)), normal = () => {
      if (use === 'offices') suites(top);
      else if (use === 'lofts' || (top && style === 'oldtown' && rng.chance(0.4))) split(WALL, R, 12, (a, b) => home('loft', a, b));
      else split(WALL, R, 5.4, (a, b) => home(b - a < 6.6 ? 'studio' : 'flat', a, b));
    }, rooms = () => {
      // What would have been where a penthouse goes keeps its numbers to itself.
      if (lofty) { hush(normal); home('penthouse', WALL, R, 0, tall); }
      else if (smart && top) { if (tall) hush(normal); else home('penthouse', WALL, R); }
      else normal();
    };
    // A floor over a shop that is let as offices: the homes that would have been there keep their numbers to themselves.
    const let_ = !taken && !top && n <= business;
    if (taken || let_) skip(rooms); else rooms();
    if (let_) suites(false, false);
    if (taken && up) {
      const [a, b] = shopSpan(l), v0 = shopFrom(l); room('shop', a, v0, b, front, l.id); door('shop', a + 0.62, k.c0 - 0.06, 'u', 1.02, DOOR_H, l.id);
      if (v0 > WALL + 0.1) { room('stock', a, WALL, b, v0 - 0.12, l.id); door('staff', b - 0.9, v0 - 0.06, 'u'); }
      if (rest) lease(...rest, 'offices');
    }
    if (taken && shed && !l.nightspot && shedOffice(l)) { const id = besideId(l, 9); intoHall(room('office', shedOffice(l)!, WALL, R, front, unit('office', id)), 'unit', id); }
    // Behind the stairs: small studios in homes, a kitchen for office workers, a plant room anywhere too narrow.
    const studios = () => split(bx, R, 4, (a, b) => { const id = unit('studio'); intoHall(room('studio', a, k.s0, b, k.back, id), 'unit', id); }), narrow = R - bx < 4;
    if (use !== 'offices' && !narrow && ((taken && up) || let_)) skip(studios); // a floor with a business on it is an office floor right through
    if (use === 'offices' || (((taken && up) || let_) && !narrow)) intoHall(room('breakroom', bx, k.s0, R, k.back));
    else if (narrow) intoHall(room('staff', bx, k.s0, R, k.back), 'staff');
    else studios();
  }

  // The stairs come out in a hut on the roof.
  level = { n: l.floors, y: lotHeight(l), ceil: 2.4, rooms: [], openings: [] }; p.levels.push(level);
  room('hut', WALL, k.s0, 2.75, k.back); door('roof', 1.55, k.s0 - 0.06, 'u', 1.05);

  name(p); return p;
}
function name(p: Plan) {
  const letter = new Map<number, number>();
  for (const u of p.units.values()) { const i = letter.get(u.level) ?? 0; letter.set(u.level, i + 1); u.name = `${u.level < 0 ? 'B' : u.level + 1}${String.fromCharCode(65 + i)}`; }
}

/** How wide a storage unit is made, how deep a row of them, the aisle between two rows, and the way through from it. */
export const STORE_PLAN = { unit: 2.5, deep: 2.9, aisle: 1.5, way: 1.5, desk: 3.8 };
/**
 * Self storage: on every floor a corridor of numbered roll-up doors. Two rows face each other across an aisle, with a way
 * through to the hall by the stairs, and a few more stand behind them. The office is inside the street door.
 */
function storagePlan(l: Lot): Plan {
  const { w } = lotFrame(l), k = skeleton(l), R = w - WALL, front = k.c0 - 0.12, P = STORE_PLAN;
  const p: Plan = { lot: l, use: 'lofts', levels: [], units: new Map(), basement: false, lift: true, low: 0, gone: new Map() }; let level!: Level, units = 0, count = 0;
  const room = (kind: RoomKind, u0: number, v0: number, u1: number, v1: number, place = -1): Room => { const r = { kind, u0, v0, u1, v1, place }; level.rooms.push(r); return r; };
  const door = (type: DoorType | null, u: number, v: number, along: 'u' | 'v', wide: number, place = -1, h = type ? DOOR_H : OPEN) => { level.openings.push({ u, v, along, w: wide, h, type, place, key: l.id * 10000 + (level.n + 1) * 100 + level.openings.length }); };
  /** A row of units from u0 to u1, with their doors in the wall at `at`. */
  const row = (u0: number, u1: number, v0: number, v1: number, at: number) => {
    const n = Math.floor((u1 - u0 + 0.12) / (P.unit + 0.12)); if (n < 1) return;
    const W = (u1 - u0 - (n - 1) * 0.12) / n;
    for (let i = 0; i < n; i++) {
      const a = u0 + i * (W + 0.12), id = l.id + 1000 * ++units;
      p.units.set(id, { place: id, kind: 'storage', level: level.n, name: `${level.n + 1}${String(++count).padStart(2, '0')}` });
      room('storage', a, v0, a + W, v1, id); door('rollup', a + W / 2, at, 'u', Math.min(1.9, W - 0.3), id);
    }
  };
  for (let n = 0; n < l.floors; n++) {
    level = { n, y: levelY(n), ceil: n ? 2.9 : 3.1, rooms: [], openings: [] }; p.levels.push(level); count = 0;
    room('stairs', WALL, k.s0, 2.75, k.back); room('corridor', WALL, k.c0, R, k.c1); door(null, 1.55, k.s0 - 0.06, 'u', 2.4);
    const two = front - WALL >= 2 * 2 + P.aisle + 0.24, deep = two ? Math.min(P.deep, (front - WALL - P.aisle - 0.24) / 2) : 0;
    const from = n ? WALL : WALL + P.desk + 0.12;
    if (!n) { room('storedesk', WALL, WALL, WALL + P.desk, front); door('street', entryU(l), WALL / 2, 'u', 1.2); door(null, WALL + P.desk / 2, front + 0.06, 'u', 2); }
    if (two) {
      const a0 = WALL + deep + 0.12, a1 = a0 + P.aisle, v0 = a1 + 0.12;
      row(from, R, WALL, WALL + deep, a0 - 0.06);
      room('storehall', from, a0, R, a1);
      // The way through to the hall takes one unit's place, by the stairs.
      room('storehall', from, a1, from + P.way, front); door(null, from + P.way / 2, a1, 'u', P.way); door(null, from + P.way / 2, front + 0.06, 'u', P.way - 0.2);
      row(from + P.way + 0.12, R, v0, front, v0 - 0.06);
      if (!n) door(null, from - 0.06, (a0 + a1) / 2, 'v', P.aisle);
    } else row(from, R, WALL, front, front + 0.06);
    row(2.87, R, k.s0, k.back, k.s0 - 0.06);
  }
  level = { n: l.floors, y: lotHeight(l), ceil: 2.4, rooms: [], openings: [] }; p.levels.push(level);
  room('hut', WALL, k.s0, 2.75, k.back); door('roof', 1.55, k.s0 - 0.06, 'u', 1.05);
  return p;
}

/** The landmarks you can go inside. Each is one big room, except for the clock tower, which has a stair up past its keepers' rooms to the back of the clock. */
function marked(l: Lot): Plan {
  if (l.mark === 'precinct') return stationHouse(l);
  if (l.mark === 'substation') return smallStation(l);
  if (l.mark === 'terminal') return terminal(l);
  const { w, d } = lotFrame(l), k = skeleton(l), R = w - WALL, B = d - WALL, p: Plan = { lot: l, use: 'offices', levels: [], units: new Map(), basement: false, lift: false, low: 0, gone: new Map() }; let level!: Level;
  const open = (n: number, ceil: number) => { level = { n, y: levelY(n), ceil, rooms: [], openings: [] }; p.levels.push(level); }, room = (kind: RoomKind, u0: number, v0: number, u1: number, v1: number) => { level.rooms.push({ kind, u0, v0, u1, v1, place: -1 }); };
  const door = (type: DoorType | null, u: number, v: number, along: 'u' | 'v', wide = 0.95) => { level.openings.push({ u, v, along, w: wide, h: type ? DOOR_H : OPEN, type, place: -1, key: l.id * 10000 + (level.n + 1) * 100 + level.openings.length }); };
  open(0, { precinct: 3.1, clocktower: 3.1, church: 8.6, powerplant: 11.2, lighthouse: 2.5, theater: 9.4, museum: 7.2, capitol: 11.6, mill: 7.4, market: 7, observatory: 6.6, cityhall: 6.4, terminal: 4.2 }[l.mark!]); door('street', entryU(l), WALL / 2, 'u', 1.2);
  if (l.mark === 'church') room('nave', WALL, WALL, R, B);
  else if (l.mark === 'lighthouse') room('lighthouse', WALL, WALL, R, B);
  else if (l.mark === 'theater') { const v = 4.6; room('foyer', WALL, WALL, R, v); room('auditorium', WALL, v + 0.12, R, B); for (const u of [2.6, w - 2.6]) door('inner', u, v + 0.06, 'u', 1.3); }
  else if (l.mark === 'museum' || l.mark === 'capitol' || l.mark === 'mill' || l.mark === 'market' || l.mark === 'observatory') room(({ museum: 'gallery', capitol: 'capitolhall', mill: 'millhall', market: 'markethall', observatory: 'dome' } as const)[l.mark], WALL, WALL, R, B);
  else if (l.mark === 'cityhall') {
    // The entrance hall right across the front, with the council chamber behind it between the records office and the mayor's.
    const F = 7, a = 6.6, b = w - 6.6; room('rotunda', WALL, WALL, R, F); room('office', WALL, F + 0.12, a - 0.12, B); room('chamber', a, F + 0.12, b, B); room('executive', b + 0.12, F + 0.12, R, B);
    door(null, w / 2, F + 0.06, 'u', 3); door('inner', 3.4, F + 0.06, 'u', 1.1); door('inner', w - 3.4, F + 0.06, 'u', 1.1);
  }
  else if (l.mark === 'powerplant') {
    const c = R - 4.6; room('turbine', WALL, WALL, c - 0.12, B); room('office', c, WALL, R, 5.4); room('electrical', c, 5.52, R, B); door('staff', c - 0.06, 3.6, 'v'); door('staff', c - 0.06, 8, 'v');
  } else {
    for (let n = 0; n < l.floors; n++) {
      if (n) open(n, 2.9); room('stairs', WALL, k.s0, 2.75, k.back); room('corridor', WALL, k.c0, R, k.c1); room((['staff', 'breakroom', 'office', 'lockup', 'study', 'electrical', 'lockup'] as const)[n], SIDE, k.s0, R, B);
      door(null, 1.55, k.s0 - 0.06, 'u', 2.4); door('inner', 4.6, k.s0 - 0.06, 'u');
    }
    open(l.floors, 6.6); room('hut', WALL, k.s0, 2.75, k.back); room('clockroom', WALL, WALL, R, k.c1); room('clockroom', SIDE, k.s0, R, B); door(null, 1.55, k.s0 - 0.06, 'u', 1.4); door(null, (SIDE + R) / 2, k.s0 - 0.06, 'u', R - SIDE);
  }
  return p;
}

/** The airfield's terminal: one floor, planned in `TERMINAL`. */
function terminal(l: Lot): Plan {
  const { w, d } = lotFrame(l), R = w - WALL, B = d - WALL, T = TERMINAL, p: Plan = { lot: l, use: 'offices', levels: [], units: new Map(), basement: false, lift: false, low: 0, gone: new Map() };
  const level: Level = { n: 0, y: levelY(0), ceil: 4.2, rooms: [], openings: [] }; p.levels.push(level);
  const room = (kind: RoomKind, u0: number, v0: number, u1: number, v1: number) => { level.rooms.push({ kind, u0, v0, u1, v1, place: -1 }); };
  const door = (type: DoorType | null, u: number, v: number, wide: number, h = type ? DOOR_H : OPEN) => { level.openings.push({ u, v, along: 'u', w: wide, h, type, place: -1, key: l.id * 10000 + 100 + level.openings.length }); };
  room('concourse', WALL, WALL, R, T.hall); door('street', entryU(l), WALL / 2, 1.2);
  room('checkpoint', WALL, T.hall + 0.12, T.split, B); door(null, T.gate, T.hall + 0.06, 2.6, 2.8);
  room('baggage', T.split + 0.12, T.hall + 0.12, R, B); door(null, 19, T.hall + 0.06, 6, 2.8);
  level.openings.push({ u: T.gate, v: d - WALL / 2, along: 'u', w: BACK_W, h: DOOR_H, type: 'back', place: -1, key: BACK_KEY(l.id) });
  return p;
}

/**
 * Central Booking. The front desk and holding cell are inside the street door, the squad room and the captain's office
 * behind them, and the interrogation and locker rooms past the hall, with a door out to the cars. The armory is downstairs.
 */
function stationHouse(l: Lot): Plan {
  const { w, d } = lotFrame(l), k = skeleton(l), R = w - WALL, front = k.c0 - 0.12, p: Plan = { lot: l, use: 'offices', levels: [], units: new Map(), basement: true, lift: false, low: -1, gone: new Map() }; let level!: Level;
  const room = (kind: RoomKind, u0: number, v0: number, u1: number, v1: number) => { level.rooms.push({ kind, u0, v0, u1, v1, place: -1 }); };
  const door = (type: DoorType | null, u: number, v: number, along: 'u' | 'v', wide = 0.95, h = type ? DOOR_H : OPEN) => { level.openings.push({ u, v, along, w: wide, h, type, place: -1, key: l.id * 10000 + (level.n + 1) * 100 + level.openings.length }); };
  const open = (n: number, ceil: number) => {
    level = { n, y: levelY(n), ceil, rooms: [], openings: [] }; p.levels.push(level);
    room('stairs', WALL, k.s0, 2.75, k.back); room('corridor', WALL, k.c0, R, k.c1); door(null, 1.55, k.s0 - 0.06, 'u', 2.4);
  };
  open(-1, 2.9);
  room('armory', WALL, WALL, R, front); door('inner', w / 2, k.c0 - 0.06, 'u', 1.2);
  room('electrical', 2.87, k.s0, R, k.back); door('staff', 6, k.s0 - 0.06, 'u');
  open(0, 3.1);
  const desk = 4.6, office = w - 5.2;
  room('frontdesk', WALL, WALL, R, desk); door('street', entryU(l), WALL / 2, 'u', 1.2);
  room('squadroom', WALL, desk + 0.12, office - 0.12, front); door(null, w / 2, desk + 0.06, 'u', 1.8, 2.4); door('inner', 6, k.c0 - 0.06, 'u');
  room('captain', office, desk + 0.12, R, front); door('inner', office - 0.06, front - 1.2, 'v');
  room('interrogation', 2.87, k.s0, 8.6, k.back); door('inner', 4.2, k.s0 - 0.06, 'u');
  room('staff', 8.72, k.s0, R, k.back); door('staff', 10.2, k.s0 - 0.06, 'u');
  level.openings.push({ u: stationBackDoor(w), v: d - WALL / 2, along: 'u', w: BACK_W, h: DOOR_H, type: 'back', place: -1, key: BACK_KEY(l.id) });
  return p;
}

/** A small station: the front desk and holding cell inside the street door, an interrogation room and a locker room past the hall. */
function smallStation(l: Lot): Plan {
  const { w, d } = lotFrame(l), k = skeleton(l), R = w - WALL, p: Plan = { lot: l, use: 'offices', levels: [], units: new Map(), basement: false, lift: false, low: 0, gone: new Map() };
  const level: Level = { n: 0, y: levelY(0), ceil: 3.1, rooms: [], openings: [] }; p.levels.push(level);
  const room = (kind: RoomKind, u0: number, v0: number, u1: number, v1: number) => { level.rooms.push({ kind, u0, v0, u1, v1, place: -1 }); };
  const door = (type: DoorType | null, u: number, v: number, along: 'u' | 'v', wide = 0.95) => { level.openings.push({ u, v, along, w: wide, h: type ? DOOR_H : OPEN, type, place: -1, key: l.id * 10000 + 100 + level.openings.length }); };
  room('frontdesk', WALL, WALL, R, k.c0 - 0.12); door('street', entryU(l), WALL / 2, 'u', 1.2);
  room('corridor', WALL, k.c0, R, k.c1); door(null, w / 2, k.c0 - 0.06, 'u', 1.8);
  room('interrogation', WALL, k.s0, 5.8, k.back); door('inner', 3.2, k.s0 - 0.06, 'u');
  room('staff', 5.92, k.s0, R, k.back); door('staff', 7.4, k.s0 - 0.06, 'u');
  level.openings.push({ u: stationBackDoor(w), v: d - WALL / 2, along: 'u', w: BACK_W, h: DOOR_H, type: 'back', place: -1, key: BACK_KEY(l.id) });
  return p;
}

/**
 * A building on a sharp corner. The street door opens on a small hall with the stairs right behind it, and one place takes
 * up the rest of each floor: a big room out to the tip, and two small ones behind the stairs. Rooms are planned as
 * rectangles that run past the slanted wall, and everything that uses them stops at the wall.
 */
function slanted(city: City, l: Lot): Plan {
  const rng = new Rng((city.seed ^ Math.imul(l.id + 1, 0x9e3779b1)) >>> 0), style = styleOf(city, l), k = skeleton(l), c = k.u;
  const use: Use = l.crown ? 'offices' : style === 'industrial' ? 'lofts' : style === 'downtown' && rng.chance(0.6) ? 'offices' : style === 'oldtown' && rng.chance(0.4) ? 'lofts' : 'homes';
  const p: Plan = { lot: l, use, levels: [], units: new Map(), basement: true, lift: l.floors >= 5, low: -1, gone: new Map() };
  let level!: Level, units = 0;
  const room = (kind: RoomKind, t0: number, v0: number, t1: number, v1: number, place = -1): Room => { const [u0, u1] = fromCore(l, t0, t1), r = { kind, u0, v0, u1, v1, place }; level.rooms.push(r); return r; };
  const door = (type: DoorType | null, u: number, v: number, along: 'u' | 'v', w = 0.95, place = -1) => { level.openings.push({ u, v, along, w, h: type ? DOOR_H : OPEN, type, place, key: l.id * 10000 + (level.n + 1) * 100 + level.openings.length }); };
  const at = (t: number) => fromCore(l, t, t)[0], deep = (t: number) => depthAt(l, at(t), WALL), behind = k.back + 0.12, tip = reachOf(l, WALL + 0.4);
  const open = (n: number, ceil: number) => {
    level = { n, y: levelY(n), ceil, rooms: [], openings: [] }; p.levels.push(level);
    level.rooms.push({ kind: 'stairs', u0: c + WALL, v0: k.s0, u1: c + 2.75, v1: k.back, place: -1 }, { kind: 'corridor', u0: c + WALL, v0: k.c0, u1: c + 2.75, v1: k.c1, place: -1 }); door(null, c + 1.55, k.s0 - 0.06, 'u', 2.4);
  };
  /** The big room, and what fits behind the stairs. */
  const fill = (main: RoomKind, place: number, extra: RoomKind[], type: DoorType, v0 = WALL) => {
    const back = Math.min(deep(SIDE), lotFrame(l).d - WALL), big = room(main, SIDE, v0, tip, back, place), end = Math.min(deep(WALL), lotFrame(l).d - WALL);
    if (type !== 'staff' || v0 === WALL) door(type, at(2.81), (WALL + k.c1) / 2, 'v', type === 'unit' ? 1.05 : 0.95, place);
    // How far down the shared wall there is room to walk through.
    const edge = deep(3.3) - 0.3; let v = behind;
    for (const kind of extra) {
      const last = kind === extra[extra.length - 1], v1 = last ? end : Math.min(end, v + 2); if (v1 - v < 1.5 || edge - v < 1.15) break;
      room(kind, WALL, v, 2.75, v1, place); const top = Math.min(v1, edge); door(kind === 'bath' ? 'inner' : null, at(2.81), kind === 'bath' ? v + 0.6 : (v + top) / 2, 'v', kind === 'bath' ? 0.8 : top - v); v = v1 + 0.12;
    }
    return big;
  };
  const unit = (kind: UnitKind, place = 0) => { const id = place || l.id + 1000 * ++units; p.units.set(id, { place: id, kind, level: level.n, name: '' }); return id; };

  open(-1, 2.7); fill('boiler', -1, ['electrical'], 'staff');
  open(0, l.biz ? 2.75 : 3.1); door('street', entryU(l), WALL / 2, 'u', 1.2);
  if (l.biz) {
    // The shop is square, and its stockroom wraps around behind it and into the tip.
    const [a, b] = shopSpan(l), wide = b - a, D = TIP_SHOP; level.rooms.push({ kind: 'shop', u0: a, v0: 0, u1: b, v1: D, place: l.id }); door(null, (a + b) / 2, 0, 'u', wide); door('staff', b - 0.9, D + 0.06, 'u');
    room('passage', SIDE, WALL, SHOP_SIDE - 0.12, D); door(null, at(2.81), (WALL + k.c1) / 2, 'v', 1.1); door('staff', at((SIDE + SHOP_SIDE - 0.12) / 2), D + 0.06, 'u');
    fill('stock', l.id, ['stock'], 'staff', D + 0.12);
    const more = tipRoom(l); if (more) { room('stock', more[0], WALL, tip, D, l.id); const [u0, u1] = fromCore(l, ...more); door(null, (u0 + u1) / 2, D + 0.06, 'u', u1 - u0); }
  } else if (use === 'lofts') fill('warehouse', unit('warehouse', l.id), ['warehouse'], 'unit');
  else fill(tip > 10 ? 'loft' : 'studio', unit(tip > 10 ? 'loft' : 'studio', l.id), ['bath', 'bedroom'], 'unit');
  for (let n = 1; n < l.floors; n++) {
    open(n, 2.9); const top = n === l.floors - 1 && n > 1, big = tip > 10;
    if (use === 'offices' && !(top && rng.chance(0.5))) fill(top ? 'executive' : 'office', unit('office'), ['breakroom'], 'unit');
    else { const kind: UnitKind = !big ? 'studio' : top && style === 'downtown' ? 'penthouse' : 'loft'; fill(kind as RoomKind, unit(kind), ['bath', 'bedroom'], 'unit'); }
  }
  level = { n: l.floors, y: lotHeight(l), ceil: 2.4, rooms: [], openings: [] }; p.levels.push(level);
  level.rooms.push({ kind: 'hut', u0: c + WALL, v0: k.s0, u1: c + 2.75, v1: k.back, place: -1 }); door('roof', c + 1.55, k.s0 - 0.06, 'u', 1.05);
  name(p); return p;
}

// ---------- locks and ways through ----------
/** What a locked door keeps you out of. `id` is unique to the place, and `lotOf(id)` still gives the building. */
export interface Lock { id: number; kind: 'unit' | 'stock' | 'vault' | 'shop' | 'fob' | 'entry' | 'entryFob'; place: number }
/** The lock on a door, or null if it never has one. Shop doors have one, though it is only used when the business is gone. */
export function lockOn(city: City, lot: number, o: Opening): Lock | null {
  // Opened by the building's fob and nothing else, see src/game/fob.ts.
  if (o.type === 'stair') return { id: 600000 + Math.floor(o.key / 100) % 100 * 1000 + lot, kind: 'fob', place: -1 };
  // The doors of a house go straight into a home, and lock like the door of any other.
  if (o.type === 'unit' || o.type === 'rollup' || ((o.type === 'street' || o.type === 'back') && o.place >= 0)) return { id: o.place, kind: 'unit', place: o.place };
  if (o.type === 'inner' && o.place >= 99000) return { id: o.place, kind: 'unit', place: o.place };
  if (o.type === 'street') {
    const sec = entrySecurity(city, city.lots[lot]);
    return sec ? { id: 700000 + lot, kind: sec === 'fob' ? 'entryFob' : 'entry', place: lot } : null;
  }
  if (o.type === 'back') {
    const sec = backSecurity(city, city.lots[lot]);
    return sec ? { id: 750000 + lot, kind: sec === 'fob' ? 'entryFob' : 'entry', place: lot } : null;
  }
  if (o.type === 'shop') return { id: 200000 + lot, kind: 'shop', place: lot };
  if (o.type !== 'staff') return null;
  const level = planOf(city, lot).levels.find(l => l.openings.includes(o)), back = level && level.rooms.find(r => (r.kind === 'stock' || r.kind === 'vault') && hits(clearance(o, 0.3), r));
  if (back) return { id: (back.kind === 'vault' ? 300000 : 100000) + lot, kind: back.kind as 'stock' | 'vault', place: lot };
  // Where a shop has no stockroom its staff door opens straight onto the floor, so it locks up with the front door.
  const floor = level && city.lots[lot].biz !== 'home' && level.n === 0 && level.rooms.find(r => r.kind === 'shop' && hits(clearance(o, 0.3), r));
  return floor ? { id: 200000 + lot, kind: 'shop', place: lot } : null;
}
// ---------- the bank ----------
/** The strongroom under a bank, or undefined for any other building. */
export const strongroom = (city: City, lot: number): Room | undefined => (city.lots[lot].biz === 'bank' ? planOf(city, lot).levels.find(l => l.n === -1)?.rooms.find(r => r.kind === 'vault') : undefined);
/** Where the steel boxes stand along the strongroom's front wall: the left edge of each, in room metres. */
export const BOX_W = 1.15, BOX_D = 0.6;
export function strongboxes(r: Rect, most = 6): number[] { const n = Math.min(most, Math.floor((r.u1 - r.u0 - 0.3) / (BOX_W + 0.1))), gap = (r.u1 - r.u0 - n * BOX_W) / (n + 1); return Array.from({ length: n }, (_, i) => gap + i * (BOX_W + gap)); }
/** A branch keeps fewer boxes than the main bank, and a poor one fewest. */
export const boxLimit = (l: Lot) => (l.branch ? 2 + (l.wealth ?? 0) : 6);
/** How far the front of a shop's counter stands from the back wall. */
export const COUNTER = 2.4;
/** The cash drawers on the staff side of a counter, in the lot's u and v. */
export function tellerDrawers(l: Lot): { u: number; v: number }[] {
  if (l.biz !== 'bank' && l.biz !== 'checks') return [];
  const [a, b] = shopSpan(l), n = l.biz === 'bank' && !l.branch ? 3 : 2, W = b - a, v = shopDepth(l) - COUNTER + 0.66;
  return Array.from({ length: n }, (_, i) => ({ u: a + 1.2 + ((W - 1.2) * (i + 0.5)) / n, v }));
}
/** A check casher's safe, against the back wall past the end of the counter. */
export const casherSafe = (l: Lot) => ({ u: shopSpan(l)[0] + 0.45, v: shopDepth(l) - 0.3 });
/** The cabinet of small cashbox drawers on a strongroom's right-hand wall: where each drawer is, in room metres, and its height off the floor. */
export const cashboxes = (r: Rect): { u: number; v: number; y: number }[] => Array.from({ length: 6 }, (_, i) => ({ u: r.u1 - r.u0 - 0.36, v: 1.85 + (i % 3) * 0.55, y: 0.75 + Math.floor(i / 3) * 0.45 }));
/** The gold tray in a strongroom: how far right of the middle, how far out from the boxes, and the height of its top. */
export const TRAY = { du: 0.3, v: 1.9, y: 0.78 };
/** The alarm cabinet, on the wall beside the door of the electrical room: its left edge and width in room metres. */
export const ALARM = { u: 0.12, w: 0.6, y0: 1, y1: 1.75 };
type At = { u: number; v: number };
/**
 * Where to walk next to get from one point on a floor to another, going through doors. Null stands for the street, or the yard behind.
 * `shut` says which openings can't be used. Returns null when there is no way, or none is needed.
 */
export function wayThrough(city: City, lot: number, n: number, from: At | null, to: At | null, shut: (o: Opening) => boolean): At | null {
  const level = planOf(city, lot).levels.find(l => l.n === n); if (!level) return null;
  const { rooms } = level, { d } = lotFrame(city.lots[lot]), away = (r: Rect, p: At) => Math.hypot(Math.max(r.u0 - p.u, 0, p.u - r.u1), Math.max(r.v0 - p.v, 0, p.v - r.v1)), OUT = rooms.length;
  const room = (p: At | null) => { if (!p || p.v < 0 || p.v > d) return OUT; let b = 0; for (let i = 1; i < rooms.length; i++) if (away(rooms[i], p) < away(rooms[b], p)) b = i; return b; };
  const a = room(from), b = room(to); if (a === b) return null;
  // Search back from the goal, so that the first link reached from the start is the next opening.
  const seen = new Set([b]), todo = [b], front = (o: Opening) => n === 0 && o.along === 'u' && (o.v < WALL || o.type === 'back');
  while (todo.length) {
    const c = todo.shift()!;
    for (const o of level.openings) {
      const box = clearance(o, 0.3), ends = rooms.flatMap((r, i) => (hits(r, box) ? [i] : [])); if (front(o)) ends.push(OUT);
      if (!ends.includes(c) || shut(o)) continue;
      for (const e of ends) if (!seen.has(e)) {
        if (e !== a) { seen.add(e); todo.push(e); continue; }
        const u = o.u, v = o.v === 0 ? 0.06 : o.v, r = rooms[c];
        const s = c === OUT ? (o.type === 'back' ? 1 : -1) : (o.along === 'u' ? (r.v0 + r.v1) / 2 > v : (r.u0 + r.u1) / 2 > u) ? 1 : -1, step = (k: number): At => (o.along === 'u' ? { u, v: v + k * s } : { u: u + k * s, v }), before = step(-0.8);
        if (!from) return before;
        // Line up with the doorway first, then go through it.
        const off = o.along === 'u' ? Math.abs(from.u - u) : Math.abs(from.v - v), far = o.along === 'u' ? (v - from.v) * s : (u - from.u) * s;
        return off < 0.3 || far < 0.3 || (!o.type && off < o.w / 2 - 0.4) ? step(0.9) : before;
      }
    }
  }
  return null;
}
