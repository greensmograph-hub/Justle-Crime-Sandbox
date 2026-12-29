import type * as THREE from 'three';
import { Rng } from '../core/rng';
import { fobCabinet } from '../world/fobs';
import { MeshBuilder, type Paint } from '../render/mesh';
import { cashRegister, counterStools, holding, type Holds } from '../render/models';
import { isStation, WALL, clip, depthAt, houseOf, lotFrame, lotHeight, shopFrom, shopSpan, skeleton, slice, streetShop, vacant, within, type Pt, type City, type BizKind } from '../world/city';
import { slantOf, slantPanes, windowsOf } from '../world/facade';
import { DOOR_H, levelY, hangoutRooms, liftOf, wardOffices, type Level, type Plan, type Rect, type Room, type RoomKind } from '../world/interior';
import { Kit, type Decorator, type PersonSpot, type Side, type Skin } from './kit';
import { boardUp, decayFlats, decayWall, type Card } from './decay';
import { clearFor, drawDamage, stateOf, windowState, type Hurt } from './damage';
import { neglected } from '../world/rundown';
import { keepsOwn, type Theme } from '../sim/decor';
import { CLUB_THEMES } from './themes';
import { HOMES, HOME_SKINS } from './rooms/homes';
import { WORK, WORK_SKINS } from './rooms/work';
import { NIGHTLIFE, NIGHTLIFE_SKINS } from './rooms/nightlife';
import { SERVICE, SERVICE_SKINS } from './rooms/service';
import { shopDetail } from './rooms/shopDetail';
import { shopFittings } from './rooms/shopFittings';
import { dinerStools, shopFixtures, shopLook, shopSpot, shopStyle } from './rooms/shopfront';
import { spotsFor, type Furnishing } from '../sim/burglary';
import { SIZE } from '../render/breakables';
import type { Fixture, SiteKind } from '../sim/breaking';
import { equipmentOf, hasEquipment } from '../sim/shopfit';
import { shopBlocked } from '../world/fixtures';
import { SHOPS, SHOP_SKINS } from './rooms/shops';
import { HALLS, HALL_SKINS } from './rooms/halls';
import { LANDMARKS, LANDMARK_SKINS } from './rooms/landmarks';
import { HANGOUTS, HANGOUT_SKINS } from './rooms/hangouts';
import { PRECINCT, PRECINCT_SKINS } from './rooms/precinct';
import { AIRPORT_ROOMS, AIRPORT_SKINS } from './rooms/airport';
import { STORAGE_ROOMS, STORAGE_SKINS } from './rooms/storage';
import { BARN_SKINS, barnClutter, barnShell } from './rooms/barn';

const DECOR = { ...HOMES, ...WORK, ...NIGHTLIFE, ...SHOPS, ...SERVICE, ...LANDMARKS, ...HALLS, ...HANGOUTS, ...PRECINCT, ...AIRPORT_ROOMS, ...STORAGE_ROOMS }, SKINS: Partial<Record<string, Skin | Skin[]>> = { ...HOME_SKINS, ...WORK_SKINS, ...NIGHTLIFE_SKINS, ...SHOP_SKINS, ...SERVICE_SKINS, ...LANDMARK_SKINS, ...HALL_SKINS, ...HANGOUT_SKINS, ...PRECINCT_SKINS, ...AIRPORT_SKINS, ...STORAGE_SKINS, barn: BARN_SKINS };
const TALL_LOOK: Record<string, string> = { loft: 'skyloft', open: 'openplan' };
const PLAIN: Skin = { wall: { tex: 'plaster' }, floor: { tex: 'wood' }, glow: 0.8 };
/** A solid box in lot coordinates. */
export interface Solid { u0: number; v0: number; u1: number; v1: number; y0: number; y1: number }
/** A piece of furniture or a rack that can be searched. `id` is its own among all those of its building. */
export interface Cache { kind: Furnishing; x: number; y: number; z: number; place: number; room: RoomKind; id: number; /** Only from the far side of this line, the staff side of a counter: how far a point is past it is (x - px) * nx + (z - pz) * nz. */ behind?: { px: number; pz: number; nx: number; nz: number } }
/** A thing that can be smashed, see src/sim/breaking.ts. It is drawn on its own, so that breaking it does not rebuild the floor. */
export interface Breakable {
  biz: BizKind; site: SiteKind; /** Which one of that kind, such as the lot of a shop, and which of its pieces. */ id: number; i: number; kind: Fixture;
  /** Its frame: where its back left corner stands, and where a metre along it and a metre out from it go. */ ox: number; oy: number; oz: number; ax: number; az: number; bx: number; bz: number; glow: number;
  /** The space it takes, in the world. */ x0: number; y0: number; z0: number; x1: number; y1: number; z1: number;
}
export interface Built { breakables: Breakable[]; caches: Cache[]; geometry: THREE.BufferGeometry; solids: Solid[]; people: PersonSpot[]; /** Ceiling lamps, in lot metres. */ lamps: Kit['lamps']; /** Ceiling lamps the damage has put out, in lot metres. */ busted: Kit['busted']; cars: Kit['cars']; sinks: Kit['sinks']; triangles: number }
/** Rooms whose fittings are a bank's or nobody's to go through. */
const NOT_SEARCHED: RoomKind[] = ['vault', 'stairs', 'hut', 'storage', 'storehall', 'storedesk'];
/** Rooms where what stands on shelves is goods rather than somebody's belongings. */
const GOODS_ROOMS: RoomKind[] = ['stock', 'warehouse', 'lockup', 'boiler', 'electrical', 'laundry', 'passage', 'staff', 'loft'];
/** Fronts nearer than this are one piece of furniture. */
const SAME = 1.3;
/** Triangles a floor may use before its rooms start drawing things more simply. */
const FULL = 5200, /** The one floor of City Hall is big, and worth looking at. */ GRAND = 9000, size = (r: Rect) => (r.u1 - r.u0) * (r.v1 - r.v0) + 8;
/** Past this many triangles a floor gets no more wear. */
const CROWDED = 11600;
const HALF = 0.06, LANDING = 0.6;
export const STEPS = 16, TREAD = 0.28;

/** Builds one floor of one building as a single mesh and a list of solid boxes. `owned` says which places are the player's, and `worn` what they have put on one's walls and floor. */
export function buildLevel(city: City, plan: Plan, level: Level, owned: (place: number) => boolean, worn: (place: number) => Theme | undefined = () => undefined, /** A side on its own, while a place is being done up: 0 to 3 are walls, 4 the floor and ceiling. */ coat: (place: number, side: number) => Theme | undefined = worn, /** Places somebody has seen to, which are not run down. */ tidy: (place: number) => boolean = () => false, /** What is broken in an apartment house. Null where the building is not one, and wear decides about boards. */ hurt: Hurt[] | null = null, /** The player's own building: its shared rooms show their dirt, which mops off, and none of the old wear. */ swept = false): Built {
  const l = plan.lot, f = lotFrame(l), k = skeleton(l), m = new MeshBuilder(), solids: Solid[] = [], people: PersonSpot[] = [], lamps: Kit['lamps'] = [], busted: Kit['busted'] = [], cars: Kit['cars'] = [], sinks: Kit['sinks'] = [], caches: Cache[] = [], breakables: Breakable[] = [];
  const solid = (u0: number, y0: number, v0: number, u1: number, y1: number, v1: number) => { slice(l, u0, v0, u1, v1, (a, b, c, d) => solids.push({ u0: a, v0: b, u1: c, v1: d, y0, y1 })); };
  const P = (u: number, h: number, v: number): [number, number, number] => { const [x, z] = f.at(u, v); return [x, h, z]; };
  const box = (u0: number, y0: number, v0: number, u1: number, y1: number, v1: number, p: Paint, top = p) => { const [ax, az] = f.at(u0, v0), [bx, bz] = f.at(u1, v1); m.box(Math.min(ax, bx), y0, Math.min(az, bz), Math.max(ax, bx), y1, Math.max(az, bz), p, top); solid(u0, y0, v0, u1, y1, v1); };
  const y = level.y, flatTop = y + level.ceil, roof = level.n === l.floors, lowest = level.n === plan.low;
  // A house has no way onto its roof, so its stairs end on the top floor. A duplex's second stair has no basement under it.
  const house = houseOf(l), last = (!!house && level.n === l.floors - 1) || (isStation(l) && !level.n), under = plan.levels.find(q => q.n === level.n - 1);
  const bottom = (r: Room) => lowest || !under?.rooms.some(q => q.kind === 'stairs' && Math.abs(q.u0 - r.u0) < 0.01);
  const glass = [...windowsOf(city, l, level.n, false).map(p => ({ ...p, v0: 0, v1: 0 })), ...(l.slant ? [] : windowsOf(city, l, level.n, true)).map(p => ({ ...p, v0: 1, v1: 1 }))];
  const cut = l.slant, S = cut && slantOf(l), slantGlass = cut ? slantPanes(city, l, level.n) : [];

  // Blown fuses put out every lamp, and a dead boiler is cold wherever it is drawn.
  const outOf = (kind: Hurt['kind']) => { const w = hurt?.find(q => q.kind === kind); return w ? stateOf(w) : undefined; }, fuses = outOf('fuses'), boiler = outOf('boiler');
  let layoutOffset = 0;
  let area = level.rooms.reduce((n, r) => n + size(r), 0); const cabinet = fobCabinet(plan);
  // Wear goes on once everything else is in, so it takes nothing from the furniture and is the first to be left out of a crowded floor.
  const shopTrim: (() => void)[] = [];
  const wear: (() => void)[] = [];
  for (const r of level.rooms) {
    // A list of skins gives each building its own look, and each unit in it. Lists of one length stay matched across the rooms of a unit.
    // The council clerk works on the ground floor of the clock tower, so its back room is an office.
    // A council member's office is furnished as one, whatever the room was built as.
    const office = r.place >= 0 && wardOffices.get(city)?.has(r.place) && r.kind !== 'kitchen' && r.kind !== 'bath', hang = r.kind === 'warehouse' || r.kind === 'loft' ? hangoutRooms.get(city)?.get(r.place) : undefined, look = hang ?? (r.barn ? 'barn' : office ? (r.kind === 'bedroom' || r.kind === 'study' || r.kind === 'meeting' ? 'office' : 'ward') : l.mark === 'clocktower' && !level.n && r.kind === 'staff' ? 'office' : house && r.kind === 'corridor' ? 'househall' : l.storage && r.kind === 'corridor' ? 'storehall' : r.kind === 'penthouse' ? TALL_LOOK[plan.units.get(r.place)?.grade ?? ''] ?? r.kind : r.kind), found = SKINS[look] ?? PLAIN, own = r.kind === 'club' && l.nightspot && l.nightspot !== 'street' ? (l.nightspot === 'warehouse' && l.bigClub ? { ...CLUB_THEMES[2], glow: 0.62 } : CLUB_THEMES[l.nightspot === 'supper' ? 1 : 2]) : Array.isArray(found) ? found[((city.seed ^ Math.imul((r.place < 0 ? l.id : plan.units.get(r.place)?.with ?? r.place) + 1, 0x9e3779b1)) >>> 8) % found.length] : found, lookUp = r.kind === 'shop' && !streetShop(l) ? shopLook(l) : null, base: Skin = lookUp ? { ...lookUp, ceil: { tex: 'white', color: lookUp.ceil ?? 0xd8d2c4 } } : own, done = r.place >= 0 && !keepsOwn(r.kind), theme = done ? coat(r.place, 4) : undefined, club = r.kind === 'club', skin: Skin = theme ? { wall: theme.wall, floor: theme.floor, ceil: (club && theme.ceil) || base.ceil, glow: (club && theme.glow) || base.glow } : base, glow = skin.glow, wall: Paint = { ...skin.wall, glow }, baked = r.kind === 'shop' && !lookUp, shaft = r.kind === 'stairs' || r.kind === 'hut';
    // Halls reach up through the floor above, and have its windows too.
    const top = y + (r.high ?? level.ceil), bands = r.high ? [[y, flatTop], [flatTop, top]] : [[y, top]], panes = r.high ? [...glass, ...windowsOf(city, l, level.n + 1, false).map(p => ({ ...p, v0: 0, v1: 0 }))] : glass;
    const decay = !(swept && r.place < 0) && neglected(city, l, r, q => owned(q) || tidy(q)) ? new Rng((city.seed ^ Math.imul(l.id * 64 + (level.n + 1) * 4096 + level.rooms.indexOf(r) + 3, 0x2545f491)) >>> 0) : null;
    const W = r.u1 - r.u0, D = r.v1 - r.v0, up = (h: number): [number, number, number] => [0, h, 0], R = (n: number): [number, number, number] => [f.rx * n, 0, f.rz * n], N = (n: number): [number, number, number] => [f.nx * n, 0, f.nz * n];
    // Four walls, each cut into strips around its openings. Side: which edge, where it sits, and which way it faces.
    const sides: ['u' | 'v' | 's', number, number, number, 1 | -1][] = [['u', r.v0, r.u0, r.u1, -1], ['u', r.v1, r.u0, r.u1, 1], ['v', r.u0, r.v0, r.v1, -1], ['v', r.u1, r.v0, r.v1, 1]];
    // The slanted wall cuts the others short, and is one more itself: its position along the wall is in metres from its left end, seen from outside.
    if (cut && S) {
      const c = cut.c - WALL; for (const s of sides) { if (s[0] === 'v') s[3] = Math.min(s[3], depthAt(l, s[1], WALL)); else { const end = (c - cut.b * s[1]) / cut.a; if (cut.a > 0) s[3] = Math.min(s[3], end); else s[2] = Math.max(s[2], end); } }
      const on = clip(corners(r), -cut.a, -cut.b, -c).filter(([u, v]) => Math.abs(cut.a * u + cut.b * v - c) < 0.001).map(([u, v]) => (u - S.u) * S.du + (v - S.v) * S.dv); if (on.length > 1) sides.push(['s', 0, Math.min(...on), Math.max(...on), 1]);
    }
    for (let n = 0; n < sides.length; n++) {
      const [axis, at, a, b, dir] = sides[n]; if (b - a < 0.01) continue;
      const coated = done ? coat(r.place, Math.min(3, n)) : undefined, side: Paint = coated ? { ...coated.wall, glow } : done ? { ...base.wall, glow } : wall;
      const street = axis === 'u' && dir < 0 && r.v0 <= WALL + 0.01, rear = axis === 's' || (!cut && axis === 'u' && dir > 0 && r.v1 >= k.back - 0.01), thick = street ? WALL : HALF;
      interface Hole { a: number; b: number; y0: number; y1: number; door: boolean; /** Whether there is wall thickness to show, or two rooms that simply meet. */ deep: boolean }
      const holes: Hole[] = [];
      for (const o of level.openings) if (o.along === axis) {
        const [c, s] = axis === 'u' ? [o.u, o.v] : [o.v, o.u], lo = Math.max(a, c - o.w / 2), hi = Math.min(b, c + o.w / 2);
        if (Math.abs(s - at) < 0.2 && hi - lo > 0.05) holes.push({ a: lo, b: hi, y0: y, y1: Math.min(top, y + o.h), door: true, deep: Math.abs(s - at) > 0.02 });
      }
      if (street || rear) for (const g of axis === 's' ? slantGlass.map(p => ({ ...p, v0: 1 })) : panes) if (g.v0 === (rear ? 1 : 0)) { const lo = Math.max(a, g.u0), hi = Math.min(b, g.u1); if (hi - lo > 0.2) holes.push({ a: lo, b: hi, y0: Math.max(y, g.y0), y1: Math.min(top, g.y1), door: false, deep: true }); }
      holes.sort((p, q) => p.a - q.a);
      const flip = axis === 's' || (axis === 'u') === (dir < 0), dirv = axis === 's' ? along : axis === 'u' ? R : N, at3 = (t: number, h: number, off = 0) => (axis === 's' ? P(S!.u + S!.du * t - cut!.a * (WALL - off), h, S!.v + S!.dv * t - cut!.b * (WALL - off)) : axis === 'u' ? P(t, h, at + dir * off) : P(at + dir * off, h, t));
      const panel = (p: number, q: number, h0: number, h1: number, paint = side) => { if (q - p < 0.01 || h1 - h0 < 0.01 || baked) return; const s = paint.scale || 3, n = q - p; m.quad(at3(flip ? q : p, h0), dirv(flip ? -n : n), up(h1 - h0), n / s, (h1 - h0) / level.ceil, paint, axis === 'u' ? 0.95 : axis === 's' ? 0.9 : 0.84, (h0 - y) / level.ceil); };
      const block = (p: number, q: number, y0 = y, y1 = top + 0.3) => { if (q - p < 0.01 || axis === 's') return; const o = at + dir * thick, lo = Math.min(at, o), hi = Math.max(at, o); if (axis === 'u') solid(p, y0, lo, q, y1, hi); else solid(lo, y0, p, hi, y1, q); };
      let s = a;
      for (const [low, high] of bands) { let t = a; for (const h of holes) {
        if (h.y0 >= high - 0.01 || h.y1 <= low) continue;
        panel(t, h.a, low, high); panel(h.a, h.b, h.y1, high); panel(h.a, h.b, low, h.y0); t = Math.max(t, h.b);
        if (h.door) { block(s, h.a); if (h.y1 < top) block(h.a, h.b, h.y1); s = Math.max(s, h.b); }
        // The thickness of the wall, seen inside the opening.
        if (h.deep && !baked) {
          const deep = (street || rear ? WALL : HALF) * dir, over = axis === 's' ? out(deep) : axis === 'u' ? N(deep) : R(deep), H = up(h.y1 - h.y0), trim: Paint = { tex: 'white', color: h.door ? 0x6a5a48 : 0xd8d4c8, glow }, back: [number, number, number] = [-over[0], 0, -over[2]];
          // Each reveal faces the middle of the opening.
          const [near, far] = flip ? [h.b, h.a] : [h.a, h.b];
          m.quad(at3(near, h.y0), over, H, 1, 1, trim, 0.7); m.quad(at3(far, h.y0, Math.abs(deep)), back, H, 1, 1, trim, 0.8);
          if (!h.door) { const n = h.b - h.a; m.quad(at3(near, h.y0), dirv(flip ? -n : n), over, 1, 1, trim, 1); m.quad(at3(near, h.y1, Math.abs(deep)), dirv(flip ? -n : n), back, 1, 1, trim, 0.5); const mid = (h.y0 + h.y1) / 2; m.quad(at3(near, mid - 0.03, WALL * 0.8), dirv(flip ? -n : n), up(0.06), 1, 1, trim, 0.7); }
        }
      }
      panel(t, b, low, high); } block(s, b);
      // Boards go only where the windows really are smashed in, on a clean wall or not. A repair shows how it was done.
      const pane = hurt?.find(w => w.kind === 'windows' && w.area === (r.place >= 0 ? r.place : level.n < 0 ? 'basement' : 'common'));
      if (pane && !baked && axis !== 's') {
        const from = (x: number) => (flip ? b - x : a + x), rough = new Rng((city.seed ^ Math.imul(l.id * 64 + (level.n + 1) * 4096 + n + 11, 0x2545f491)) >>> 0), state = stateOf(pane);
        const card: Card = (x0, x1, h0, h1, off, paint, mirror = false, tilt = 0) => { const e = dirv(from(x1) - from(x0)); m.quad(at3(from(x0), h0, -off), [e[0], tilt, e[2]], up(h1 - h0), mirror ? -1 : 1, 1, paint, 0.95); };
        for (const h of holes) if (!h.door) {
          const at = { ...h, a: flip ? b - h.b : h.a - a, b: flip ? b - h.a : h.b - a };
          if (state !== 'broken') { windowState(rough, card, b - a, at, state, glow); continue; }
          boardUp(rough, card, b - a, at, glow);
          // The glass lies where it fell.
          for (let i = 0; i < 9; i++) { const t = from(rough.range(at.a, at.b)), size = rough.range(0.04, 0.13), e = dirv(size), over = dirv === along ? out(-dir) : axis === 'u' ? N(-dir) : R(-dir), far = rough.range(0.06, 0.5), turn = rough.range(-0.6, 0.6); m.quad(at3(t, y + 0.028 + i * 0.0005, -far), [e[0], 0, e[2]], [(over[0] * size) * 0.7 + e[0] * turn, 0, (over[2] * size) * 0.7 + e[2] * turn], 1, 1, { tex: 'white', color: rough.pick([0xc8e4f0, 0x90b8c8, 0xe8f4ff]), glow: 0.9 }); }
        }
      }
      if (decay && !baked && axis !== 's') {
        // Measured from the left as somebody in the room sees it.
        const from = (x: number) => (flip ? b - x : a + x), left = holes.map(h => ({ ...h, a: flip ? b - h.b : h.a - a, b: flip ? b - h.a : h.b - a }));
        wear.push(() => decayWall(decay, (x0, x1, h0, h1, off, paint, mirror = false, tilt = 0) => { const n = from(x1) - from(x0), e = dirv(n); m.quad(at3(from(x0), h0, -off), [e[0], tilt, e[2]], up(h1 - h0), mirror ? -1 : 1, 1, paint, 0.95); }, b - a, y, top, left, glow, !hurt));
      }
    }
    // Floor and ceiling. The stairwell only has a floor where nothing leads down, and no ceiling at all.
    const [e0, e1, e2, e3] = [r.u0 - HALF, r.v0 === 0 ? 0 : r.v0 - (r.v0 <= WALL + 0.01 ? WALL : HALF), r.u1 + HALF, r.v1 + HALF], floor: Paint = { ...skin.floor, glow: glow * 0.9 }, fs = floor.scale || 3;
    const deck = (u0: number, v0: number, u1: number, v1: number) => cut ? sheet({ u0, v0, u1, v1 }, y + 0.02, floor, fs, 1, true) : m.quad(P(u0, y + 0.02, v0), R(u1 - u0), N(v1 - v0), (u1 - u0) / fs, (v1 - v0) / fs, floor);
    if (!shaft || bottom(r)) { if (!baked) deck(e0, e1, e2, e3); solid(e0, y - 0.3, e1, e2, y, e3); }
    else { deck(r.u0, r.v0 - HALF, r.u1, k.s1); solid(r.u0 - HALF, y - 0.3, r.v0 - HALF, r.u1 + HALF, y, k.s1); }
    if (!baked && !r.barn && (r.kind !== 'stairs' || last)) { const c: Paint = { ...(skin.ceil ?? { tex: 'white', color: 0xc8c2b4 }), glow: glow * 0.75 }, cs = c.scale || 2; if (cut) sheet(r, top, c, cs, 0.8, false); else m.quad(P(r.u0, top, r.v1), R(W), N(-D), W / cs, D / cs, c, 0.8); }
    if (r.kind === 'stairs') { if (last) rail(r); else stairs(r); } if (r.kind === 'hut') hut(r);
    if (decay && r.kind !== 'stairs' && !r.barn) wear.push(() => decayFlats(decay, m, P, R, N, r, y, top, glow, (u, v) => within(l, u, v, WALL), !shaft));
    if (r.kind !== 'hut') {
      const kit = new Kit(r, level, plan, new Rng((city.seed ^ Math.imul(l.id * 64 + level.n * 4096 + level.rooms.indexOf(r) + 7, 0x85ebca6b)) >>> 0), m, f, solid, glass, r.place >= 0 && owned(r.place) && level.n === (plan.units.get(r.place)?.level ?? level.n));
      if (r.kind === 'shop') { if (baked) kit.claim(0, 0, W, 1); if (l.biz !== 'home') kit.claim(0, D - 2.45, W, D); }
      kit.out = { power: fuses === 'broken', boiler, fuses };
      // Nothing is stood in front of a thing that wants repairing, so it can be seen and got at.
      if (hurt) for (const q of clearFor(city, l.id, level, hurt, r)) kit.claim(...q);
      // Shop equipment goes in first, so that everything else finds room round it. The player's own shop has none.
      if (r.kind === 'shop' && r.place === l.id && hasEquipment(l.biz) && !owned(r.place) && !vacant(l, r.place)) equip(kit, r);
      if (r.kind === 'club' && r.place >= 0 && !owned(r.place)) equipClub(kit, r);
      // The caretaker's key cabinet hangs where nothing else is put in front of it.
      if (cabinet?.level === level && within(l, cabinet.u, cabinet.v, 0) && inRect(r, cabinet.u, cabinet.v)) {
        const { u, v } = cabinet, cu = u - r.u0; kit.claim(cu - 0.45, D - 0.7, cu + 0.45, D);
        const [ax, az] = f.at(u - 0.25, v - 0.1), [bx, bz] = f.at(u + 0.25, v), [cx, cz] = f.at(u + 0.12, v - 0.12), [dx, dz] = f.at(u + 0.18, v - 0.1);
        m.box(Math.min(ax, bx), y + 1.05, Math.min(az, bz), Math.max(ax, bx), y + 1.65, Math.max(az, bz), { tex: 'metal', color: 0xa8382c, glow: glow * 0.9 }); m.box(Math.min(cx, dx), y + 1.5, Math.min(cz, dz), Math.max(cx, dx), y + 1.56, Math.max(cz, dz), { tex: 'white', color: 0x60e080, glow: 1 });
      }
      // The way from a back door to the hall stays clear.
      for (const o of level.openings) if (o.type === 'back' && o.u > r.u0 && o.u < r.u1 && r.v1 >= k.back - 0.01) { const u = o.u - r.u0, c = W / 2; kit.claim(u - 0.6, 0, u + 0.6, D); kit.claim(Math.min(u, c) - 0.5, 0, Math.max(u, c) + 0.5, 1); m.quad(P(o.u - o.w / 2, y + 0.02, r.v1 + HALF), R(o.w), N(WALL - HALF), 0.6, 0.2, { tex: 'panel', color: 0x8a867c, glow: glow * 0.9 }); }
      // Each room gets its share of the floor's detail by size, and what one leaves over goes to the next.
      // Keep the same furnishing budget in later rooms when a decorator trades mesh detail for trim.
      kit.layoutOffset = layoutOffset;
      kit.limit = kit.drawn + (Math.max(0, (l.mark === 'cityhall' || isStation(l) ? GRAND : FULL) - kit.drawn) * size(r)) / area; area -= size(r);
      // Where nobody has moved in there are bare rooms, apart from what is built in, under one plain lamp.
      const bare = r.place >= 0 && vacant(l, r.place) && !owned(r.place) && r.kind !== 'kitchen' && r.kind !== 'bath';
      const from = m.mark; kit.glow = glow; if (r.barn) barnShell(kit); kit.skin = theme && !CLUB_THEMES.some(t => t.wall === theme.wall) ? base : skin; if (lookUp) fittings(r); if (bare) { if (!r.barn) kit.lamp(); } else { const found = holding(() => (look === 'barn' ? (kit.bare ? undefined : barnClutter) : (DECOR as Partial<Record<string, Decorator>>)[look])?.(kit)); if (!l.mark && !NOT_SEARCHED.includes(r.kind)) keepCaches(r, found); if (r.kind === 'shop' && r.place === l.id && l.biz && !vacant(l, r.place)) shopCaches(r, kit); } lamps.push(...kit.lamps); busted.push(...kit.busted); cars.push(...kit.cars); sinks.push(...kit.sinks); // Nobody at City Hall comes to work in a hard hat.
      layoutOffset = kit.layoutOffset;
      people.push(...kit.people.filter(p => within(l, p.u, p.v, WALL + 0.3)).map(p => (l.mark === 'cityhall' && p.role === 'worker' ? { ...p, role: 'staff' as const } : p)));
      // Draw after decorating so the stools do not spend the shop’s prop budget.
      if (r.kind === 'shop' && r.place === l.id && l.biz === 'diner' && !vacant(l, l.id)) {
        const seats = counterStools(kit.shape(), shopStyle(l).pad);
        dinerStools(l, seats);
      }
      if (r.kind === 'shop' && r.place === l.id && l.biz && l.biz !== 'home' && !vacant(l, r.place)) {
        const art = kit.shape();
        shopTrim.push(() => {
          const start = m.mark;
          kit.fittings?.();
          for (const draw of kit.trim) if (m.triangles < 11100) draw();
          if (m.triangles < CROWDED) shopDetail(kit, art);
          // Last, so that the newer fittings take only what the counter trim leaves of the budget.
          shopFittings(kit, art);
          cropRoom(start);
        });
      }
      // Fittings with a fixed place don't know about the slanted wall, so what would stick out through it is cut off there.
      cropRoom(from);
      function cropRoom(mark: number) {
        if (cut && !within(l, cut.a > 0 ? r.u1 : r.u0, r.v1, WALL)) { const [ox, oz] = f.at(0, 0), a = cut.a * f.rx + cut.b * f.nx, b = cut.a * f.rz + cut.b * f.nz, c = cut.c - WALL + 0.02 + a * ox + b * oz; m.crop(mark, a, b, c); }
      }
    }
  }
  for (const put of wear) if (m.triangles < CROWDED) put();
  if (hurt?.length) drawDamage(city, l.id, level, m, hurt, y, 0.8);
  if (plan.lift && !roof) {
    // Lift doors on the corridor. The shaft behind them is never seen.
    const steel: Paint = { tex: 'metal', color: 0xb8bcc4, glow: 0.8 }, q = liftOf(l), eu = -q.dv, ev = q.du;
    const plate = (a: number, b: number, y0: number, h: number, w: number, p: Paint) => m.quad(P(q.u + q.du * 0.015 + eu * a, y0, q.v + q.dv * 0.015 + ev * a), [(f.rx * eu + f.nx * ev) * (b - a), 0, (f.rz * eu + f.nz * ev) * (b - a)], [0, h, 0], w, 1, p);
    plate(-0.59, -0.01, y, DOOR_H, 0.4, steel); plate(0.01, 0.59, y, DOOR_H, 0.4, steel);
    plate(-0.26, 0.24, y + DOOR_H + 0.08, 0.18, 1, { tex: 'white', color: 0xffb040, glow: 1 }); if (!cut) plate(0.67, 0.77, y + 1.05, 0.16, 1, { tex: 'white', color: 0xffe0a0, glow: 1 });
  }
  for (const draw of shopTrim) draw();
  return { geometry: m.build(), solids, people, lamps, busted, cars, sinks, triangles: m.triangles, caches, breakables };

  /** The two pieces that can be smashed, against a side wall in the customers' half, or wherever else there is room. */
  function equip(kit: Kit, r: Room) {
    for (const q of shopBlocked(l)) kit.claim(q.u0 - r.u0, q.v0 - r.v0, q.u1 - r.u0, q.v1 - r.v0);
    equipmentOf(l.biz!).forEach(({ kind }, i) => {
      const { w, d, h } = SIZE[kind], sides: Side[] = i ? ['right', 'left'] : ['left', 'right'];
      // A small shop may have no clear wall: then it stands free, and as a last resort just inside the door, to one side.
      const spot = kit.against(w, d, h, 0.35, sides) ?? kit.against(w, d, h, 0, sides) ?? kit.middle(w, d, 0.25) ?? kit.frame('left', i * (w + 0.1), i ? kit.w - d : 0, w, d);
      const [ox, oz] = spot.at(0, 0), [ax, az] = spot.at(1, 0), [bx, bz] = spot.at(0, 1), [cx, cz] = spot.at(w, d);
      breakables.push({ biz: l.biz!, site: 'shop', id: l.id, i, kind, ox, oy: y, oz, ax: ax - ox, az: az - oz, bx: bx - ox, bz: bz - oz, glow: kit.glow, x0: Math.min(ox, cx), y0: y, z0: Math.min(oz, cz), x1: Math.max(ox, cx), y1: y + h, z1: Math.max(oz, cz) });
    });
  }

  /** Breakable DJ rig and bar cooler inside NPC cellar/warehouse/supper clubs. */
  function equipClub(kit: Kit, r: Room) {
    (['jukebox', 'cooler'] as const).forEach((kind, i) => {
      const { w, d, h } = SIZE[kind], sides: Side[] = i ? ['right', 'left'] : ['left', 'right'];
      const spot = kit.against(w, d, h, 0.35, sides) ?? kit.against(w, d, h, 0, sides) ?? kit.middle(w, d, 0.25) ?? kit.frame('left', i * (w + 0.1), i ? kit.w - d : 0, w, d);
      const [ox, oz] = spot.at(0, 0), [ax, az] = spot.at(1, 0), [bx, bz] = spot.at(0, 1), [cx, cz] = spot.at(w, d);
      breakables.push({ biz: 'bar', site: 'club', id: r.place, i, kind, ox, oy: y, oz, ax: ax - ox, az: az - oz, bx: bx - ox, bz: bz - oz, glow: kit.glow, x0: Math.min(ox, cx), y0: y, z0: Math.min(oz, cz), x1: Math.max(ox, cx), y1: y + h, z1: Math.max(oz, cz) });
    });
  }

  function keepCaches(r: Room, found: ReturnType<typeof holding>) {
    for (const h of found) {
      const kind: Holds = h.kind === 'rack' && !GOODS_ROOMS.includes(r.kind) ? 'cupboard' : h.kind, [ox, oz] = f.at(0, 0), u = (h.x - ox) * f.rx + (h.z - oz) * f.rz, v = (h.x - ox) * f.nx + (h.z - oz) * f.nz;
      // A shop's shelves already have their goods out to be taken, so only the furniture in it is searched.
      if (r.kind === 'shop' && (kind === 'rack' || h.kind === 'rack' || l.biz === 'bank' || l.biz === 'home')) continue;
      if (!within(l, u, v, WALL) || caches.some(c => c.kind === kind && Math.hypot(c.x - h.x, c.z - h.z) < SAME)) continue;
      // Furniture in the shop itself has numbers of its own, so that the rest of the building keeps theirs.
      const n = r.kind === 'shop' ? 500 + caches.filter(c => c.room === 'shop').length : caches.filter(c => c.room !== 'shop').length;
      caches.push({ kind, x: h.x, y: h.y, z: h.z, place: r.place, room: r.kind, id: (level.n + 1) * 1000 + n });
    }
  }

  /** The register, the drawer, the safe and the rest, round the counter. */
  function shopCaches(r: Room, kit: Kit) {
    const u0 = streetShop(l) ? shopSpan(l)[0] : r.u0, v0 = streetShop(l) ? shopFrom(l) : r.v0;
    spotsFor(l.biz!).forEach((kind, i) => {
      const q = shopSpot(l, kind), [x, z] = f.at(u0 + q.u, v0 + q.v), [px, pz] = f.at(u0 + q.u, v0 + q.v - 0.05);
      // The search point is centred on the staff edge, 10 cm beyond the drawer.
      if (kind === 'register') cashRegister(kit.shape().at(u0 - r.u0 + q.u - 0.2, 1.05, v0 - r.v0 + q.v - 0.48));
      caches.push({ kind, x, y: y + q.y, z, place: r.place, room: 'shop', id: (level.n + 1) * 1000 + 900 + i, ...(q.behind ? { behind: { px, pz, nx: f.nx, nz: f.nz } } : {}) });
    });
  }

  /** The counter and shelves of a business that is up a floor. Those on the street are drawn with the street. */
  function fittings(r: Room) {
    shopFixtures(l, {
      box: (u0, v0, u1, v1, y0, y1, side, over = side, hard = false, detailOnly = false) => { const [ax, az] = f.at(r.u0 + u0, r.v0 + v0), [bx, bz] = f.at(r.u0 + u1, r.v0 + v1); if (!detailOnly) m.box(Math.min(ax, bx), y + y0, Math.min(az, bz), Math.max(ax, bx), y + y1, Math.max(az, bz), side, over); if (hard) solid(r.u0 + u0, y + y0, r.v0 + v0, r.u0 + u1, y + y1, r.v0 + v1); },
      face: (ua, va, ub, vb, y0, y1, p) => { const [ax, az] = f.at(r.u0 + ua, r.v0 + va), [bx, bz] = f.at(r.u0 + ub, r.v0 + vb), n = Math.hypot(ub - ua, vb - va); m.quad([ax, y + y0, az], [bx - ax, 0, bz - az], [0, y1 - y0, 0], p.scale ? n / p.scale : 1, p.scale ? (y1 - y0) / p.scale : 1, p, 0.95); },
    });
  }
  function corners(r: Rect): Pt[] { return [[r.u0, r.v0], [r.u1, r.v0], [r.u1, r.v1], [r.u0, r.v1]]; }
  /** Directions along the slanted wall and out through it. */
  function along(n: number): [number, number, number] { return [(f.rx * S!.du + f.nx * S!.dv) * n, 0, (f.rz * S!.du + f.nz * S!.dv) * n]; }
  function out(n: number): [number, number, number] { return [(f.rx * cut!.a + f.nx * cut!.b) * n, 0, (f.rz * cut!.a + f.nz * cut!.b) * n]; }
  /** A floor or ceiling that stops at the slanted wall. */
  function sheet(r: Rect, h: number, p: Paint, scale: number, shade: number, up: boolean) {
    const pts = clip(corners(r), -cut!.a, -cut!.b, -(cut!.c - WALL + 0.02)); if (pts.length < 3) return; if (!up) pts.reverse();
    m.pen(p); const n = pts.map(([u, v]) => { const [x, y, z] = P(u, h, v); return m.vert(x, y, z, u / scale, v / scale, shade); }); for (let i = 2; i < n.length; i++) m.tri(n[0], n[i - 1], n[i]);
  }
  /** Two flights that turn back on themselves: up on the left, down on the right. Down to a cellar dug deep, that twice over. */
  function stairs(r: Room) {
    const all = levelY(level.n + 1) - y, turns = all > 4 ? 2 : 1, H = all / turns, half = STEPS / 2, rise = H / STEPS, thick = Math.max(0.24, rise + 0.02), mid = r.v0 + 0.45 + 7 * TREAD, post = r.u0 + 1.15, tread: Paint = { tex: 'panel', color: 0xb8b0a4, glow: 0.7 }, edge: Paint = { tex: 'white', color: 0x8a8478, glow: 0.7 };
    for (let t = 0; t < turns; t++) {
      const y0 = y + t * H;
      // Where one pair of flights ends and the next begins, the landing is at the corridor end.
      if (t) box(r.u0, y0 - 0.24, r.v0, r.u1, y0, k.s1, edge, tread);
      for (let i = 0; i < half - 1; i++) {
        const a = k.s1 + i * TREAD, h = y0 + (i + 1) * rise; box(r.u0, h - thick, a, post, h, a + TREAD, edge, tread);
        const b = mid - (i + 1) * TREAD, g = y0 + (half + 1 + i) * rise; box(post + 0.1, g - thick, b, r.u1, g, b + TREAD, edge, tread);
      }
      box(r.u0, y0 + half * rise - 0.24, mid, r.u1, y0 + half * rise, r.v1, edge, tread);
      // The wall between the flights starts at the underside of the stairs beside it. Any lower and it hangs in the face of somebody turning on the landing a floor below.
      // At the turn half way up a deep shaft it starts a step later, to leave room to get round.
      for (let i = t ? 1 : 0; i < half - 1; i++) box(post, y0 + (i + 1) * rise - 0.24, k.s1 + i * TREAD, post + 0.1, y0 + H - 0.3, k.s1 + (i + 1) * TREAD, { tex: 'plaster', glow: 0.7, scale: 3 });
    }
    // A shaft that deep is closed all the way up, above where the cellar's own walls stop.
    if (turns > 1) for (const [a0, b0, a1, b1] of [[r.u0, r.v0 - 0.12, r.u1, r.v0], [r.u0 - HALF, r.v0, r.u0, r.v1], [r.u1, r.v0, r.u1 + HALF, r.v1], [r.u0, r.v1, r.u1, r.v1 + HALF]]) solid(a0, y + level.ceil, b0, a1, y + all, b1);
    m.quad(P(post - 0.3, y + level.ceil + 0.2, r.v1 - 0.02), [f.rx * 0.7, 0, f.rz * 0.7], [0, 0.12, 0], 1, 1, { tex: 'white', color: 0xe8f0ff, glow: 1 });
    // The walls of the shaft carry on through the thickness of the floor above.
    const wall: Paint = { tex: 'plaster', glow: 0.6 }, g = all - level.ceil; if (g > 0.01) {
      m.quad(P(r.u0, flatTop, r.v0), [f.nx * (r.v1 - r.v0), 0, f.nz * (r.v1 - r.v0)], [0, g, 0], 1, 0.1, wall, 0.8); m.quad(P(r.u1, flatTop, r.v1), [-f.nx * (r.v1 - r.v0), 0, -f.nz * (r.v1 - r.v0)], [0, g, 0], 1, 0.1, wall, 0.8); m.quad(P(r.u0, flatTop, r.v1), [f.rx * (r.u1 - r.u0), 0, f.rz * (r.u1 - r.u0)], [0, g, 0], 1, 0.1, wall, 0.9);
      m.quad(P(r.u1, flatTop, r.v0 - HALF), [-f.rx * (r.u1 - r.u0), 0, -f.rz * (r.u1 - r.u0)], [0, g, 0], 1, 0.1, wall, 0.9);
    }
  }
  /** The top of the stairs: a landing with a rail on the open side. */
  function rail(r: Room) {
    const post = r.u0 + 1.15;
    const grey: Paint = { tex: 'panel', color: 0xb0a89c, glow: 0.7 };
    // The landing stops short of the half landing below it: anybody walking down there needs the headroom.
    const end = k.s1 + LANDING;
    box(r.u0, y - 0.24, k.s1, post, y, end, grey); box(r.u0, y, end - 0.05, post, y + 0.95, end, grey); 
    // Only a corner post on the open side: a rail along it would stand dead in line with the middle of the door.
    box(post, y, end - 0.1, post + 0.1, y + 0.95, end, grey);
  }
  /** The same in the hut on a flat roof, with the roof itself as something to stand on. */
  function hut(r: Room) {
    rail(r);
    const h = lotHeight(l); solid(0, h - 0.3, 0, f.w, h, r.v0 - HALF); solid(r.u1 + HALF, h - 0.3, r.v0 - HALF, f.w, h, f.d); solid(0, h - 0.3, r.v0 - HALF, r.u0 - HALF, h, f.d); solid(0, h - 0.3, r.v1 + HALF, f.w, h, f.d);
  }
}
export const inRect = (r: Rect, u: number, v: number, g = 0) => u > r.u0 - g && u < r.u1 + g && v > r.v0 - g && v < r.v1 + g;
