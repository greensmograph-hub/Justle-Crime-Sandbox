import { Rng } from '../../core/rng';
import type { Paint } from '../../render/mesh';
import { brandOf } from '../../world/brands';
import { shopDepth, shopFrom, shopLevel, shopSpan, type BizKind, type Lot, vacant } from '../../world/city';
import { COUNTER, casherSafe, tellerDrawers } from '../../world/interior';
import { shopBlocked, washers } from '../../world/fixtures';
import type { Kit } from '../kit';
import type { Zone } from './props';
import { spotsFor, type ShopSpot } from '../../sim/burglary';

/**
 * The parts of a shop that are drawn with the street and are always there: walls, counter, back wall and one or two big
 * pieces that say what the place is from across the road. Keep a shop's fixtures under 150 triangles, and list solid
 * ones that stand in front of the counter in `shopBlocked`. `plan` tells the room decorators what floor is left.
 */

/** What sort of corner store or bar this one is. Follows the name over the door where the name says. */
export interface Style { v: 0 | 1 | 2; accent: number; pad: number; rng: Rng }
const NAMED: [RegExp, 0 | 1 | 2][] = [
  [/Deli|Seed|Electronics|Rental|Tavern|Diner|Laundromat|Pawn|Auto|Barbers|Copy/, 0], [/Mini Mart|Garden|Net Cafe|Games|Lounge|Grill|Fold|Gold|Body|Cuts|Paper/, 1], [/Grocery|Pagers|Bar$|Kitchen/, 2],
];
export function shopStyle(l: Lot): Style {
  const rng = new Rng((Math.imul(l.id + 1, 7919) ^ Math.floor(l.tint * 0xffffff)) >>> 0), any = rng.int(0, 2) as 0 | 1 | 2;
  const own = brandOf(l); if (own) return { v: own.v, accent: own.board, pad: own.pad, rng };
  return { v: NAMED.find(([r]) => r.test(l.name))?.[1] ?? any, accent: rng.pick([0xc84034, 0x2f7a5a, 0x2f5a98, 0xd89030, 0x8a4a88, 0x30888c]), pad: rng.pick([0xa83830, 0x2f6a5a, 0x3a5088, 0x8a5a30, 0x7a3a5a]), rng };
}

type Surface = Omit<Paint, 'glow'>;
export interface Look { wall: Surface; floor: Surface; back?: Surface; ceil?: number; glow: number }
const PLAIN = [0xe8dcc0, 0xc8d8cc, 0xd8c0b8, 0xc4ccd8], LOOKS: Partial<Record<BizKind, Look[]>> = {
  bar: [{ wall: { tex: 'wood', color: 0xb08060, scale: 2.4 }, floor: { tex: 'wood', color: 0xa88868 }, ceil: 0x7a5a44, glow: 0.62 }, { wall: { tex: 'plaster', color: 0x7a5068 }, floor: { tex: 'wood', color: 0x80604c }, ceil: 0x3a2a38, glow: 0.58 }, { wall: { tex: 'brick', color: 0xc08870, scale: 3 }, floor: { tex: 'wood', color: 0xb89878 }, ceil: 0x5a4a40, glow: 0.7 }],
  diner: [{ wall: { tex: 'tiles', color: 0xf0f4ec, scale: 1.6 }, floor: { tex: 'tiles', color: 0xffe0d8, scale: 2 }, glow: 1 }, { wall: { tex: 'panel', color: 0xe8b890 }, floor: { tex: 'tiles', color: 0xb89880, scale: 2 }, glow: 0.9 }, { wall: { tex: 'plaster', color: 0xf0d8a0 }, floor: { tex: 'wood', color: 0xe0c8a8 }, glow: 0.92 }],
  laundry: [{ wall: { tex: 'tiles', color: 0xc8e8f0, scale: 1.8 }, floor: { tex: 'tiles', color: 0xe8f0f0, scale: 2.4 }, glow: 1 }, { wall: { tex: 'plaster', color: 0xf0e8a8 }, floor: { tex: 'tiles', color: 0xa8c0c8, scale: 2.4 }, glow: 0.98 }],
  barber: [{ wall: { tex: 'plaster', color: 0xe8e4d8 }, floor: { tex: 'tiles', color: 0xf8f8f8, scale: 1.8 }, glow: 0.98 }, { wall: { tex: 'plaster', color: 0x88a8b8 }, floor: { tex: 'wood', color: 0xc0a088 }, glow: 0.9 }, { wall: { tex: 'wood', color: 0xc89870, scale: 2.4 }, floor: { tex: 'tiles', color: 0xd0c8c0, scale: 1.8 }, glow: 0.88 }],
  pawn: [{ wall: { tex: 'panel', color: 0xc8b898 }, floor: { tex: 'cloth', color: 0x6a5a50, scale: 1.6 }, glow: 0.78 }, { wall: { tex: 'plaster', color: 0xd8c070 }, floor: { tex: 'tiles', color: 0xb0a890 }, glow: 0.88 }],
  garage: [{ wall: { tex: 'brick', color: 0xd8d8d8, scale: 3 }, floor: { tex: 'asphalt', color: 0xd8d8d8 }, glow: 0.8 }, { wall: { tex: 'metal', color: 0xb8c4cc, scale: 3 }, floor: { tex: 'sidewalk', color: 0xb8b8b4 }, glow: 0.78 }],
  phones: [{ wall: { tex: 'plaster', color: 0xd8e4f0 }, floor: { tex: 'cloth', color: 0x505c74, scale: 1.6 }, glow: 1 }, { wall: { tex: 'plaster', color: 0x5a6890 }, floor: { tex: 'tiles', color: 0x8890a8 }, ceil: 0x303850, glow: 0.72 }, { wall: { tex: 'panel', color: 0xe8e8e8 }, floor: { tex: 'tiles', color: 0xe8ecf0 }, glow: 1 }],
  video: [{ wall: { tex: 'plaster', color: 0x7080c0 }, floor: { tex: 'cloth', color: 0x5a3a6a, scale: 1.6 }, glow: 0.92 }, { wall: { tex: 'plaster', color: 0xd89048 }, floor: { tex: 'cloth', color: 0x34406a, scale: 1.6 }, glow: 0.9 }],
  garden: [{ wall: { tex: 'siding', color: 0xd0e0c0, scale: 2.4 }, floor: { tex: 'sidewalk', color: 0xc0bcb0 }, glow: 0.95 }, { wall: { tex: 'wood', color: 0xd0c0a0, scale: 2.4 }, floor: { tex: 'paving', color: 0xd8d0c8 }, glow: 0.92 }],
  print: [{ wall: { tex: 'plaster', color: 0xe8ecf0 }, floor: { tex: 'cloth', color: 0x7a8090, scale: 1.6 }, glow: 1 }, { wall: { tex: 'brick', color: 0xe0d0c0, scale: 3 }, floor: { tex: 'wood', color: 0xc8b8a0 }, glow: 0.92 }],
  streetwear: [{ wall: { tex: 'brick', color: 0xe8e4e0, scale: 3 }, floor: { tex: 'sidewalk', color: 0xc8c8c8 }, glow: 1 }, { wall: { tex: 'plaster', color: 0x4a4a58 }, floor: { tex: 'wood', color: 0xb8a088 }, ceil: 0x2a2a32, glow: 0.85 }],
  jewelry: [{ wall: { tex: 'panel', color: 0xe8dcd0, scale: 2.8 }, floor: { tex: 'cloth', color: 0x6a3a4a, scale: 1.6 }, glow: 1 }, { wall: { tex: 'plaster', color: 0x3a5a5a }, floor: { tex: 'tiles', color: 0xe8e4dc, scale: 3 }, glow: 0.95 }],
  chop: [{ wall: { tex: 'metal', color: 0xa8a49c, scale: 3 }, floor: { tex: 'asphalt', color: 0xc8c8c8 }, glow: 0.74 }],
  miner: [{ wall: { tex: 'metal', color: 0x8894a4, scale: 3 }, floor: { tex: 'sidewalk', color: 0x9098a0 }, ceil: 0x30343c, glow: 0.7 }],
  clicks: [{ wall: { tex: 'plaster', color: 0xa8b8c0 }, floor: { tex: 'cloth', color: 0x4a5460, scale: 1.6 }, glow: 0.82 }],
  render: [{ wall: { tex: 'plaster', color: 0x5a6074 }, floor: { tex: 'cloth', color: 0x343a4c, scale: 1.6 }, ceil: 0x282c38, glow: 0.8 }],
  checks: [{ wall: { tex: 'plaster', color: 0xd8d0a8 }, floor: { tex: 'tiles', color: 0xc8c0b0, scale: 2 }, glow: 0.98 }],
  gas: [{ wall: { tex: 'panel', color: 0xf0ece0, scale: 2.8 }, floor: { tex: 'tiles', color: 0xe0e4e0, scale: 2 }, glow: 1 }],
  liquor: [{ wall: { tex: 'wood', color: 0xb88860, scale: 2.4 }, floor: { tex: 'tiles', color: 0xb8a898, scale: 2 }, glow: 0.88 }, { wall: { tex: 'plaster', color: 0xe0c880 }, floor: { tex: 'wood', color: 0xb09070 }, glow: 0.95 }],
  gym: [{ wall: { tex: 'brick', color: 0xd8ccc4, scale: 3 }, floor: { tex: 'cloth', color: 0x34363c, scale: 1.6 }, glow: 0.92 }, { wall: { tex: 'plaster', color: 0x5a6a80 }, floor: { tex: 'cloth', color: 0x2a2c34, scale: 1.6 }, glow: 0.86 }],
  tattoo: [{ wall: { tex: 'plaster', color: 0x6a3038 }, floor: { tex: 'tiles', color: 0x504c50, scale: 2 }, ceil: 0x2a2428, glow: 0.84 }, { wall: { tex: 'brick', color: 0xb8a8a0, scale: 3 }, floor: { tex: 'wood', color: 0x8a6a54 }, ceil: 0x343034, glow: 0.86 }],
  records: [{ wall: { tex: 'wood', color: 0xc89868, scale: 2.4 }, floor: { tex: 'rug', color: 0xd89868, scale: 3 }, glow: 0.88 }, { wall: { tex: 'plaster', color: 0x486a78 }, floor: { tex: 'wood', color: 0xa88868 }, glow: 0.86 }],
  cycles: [{ wall: { tex: 'brick', color: 0xe0d8d0, scale: 3 }, floor: { tex: 'wood', color: 0xb89a78, scale: 2.4 }, glow: 0.98 }, { wall: { tex: 'plaster', color: 0x8ab0a0 }, floor: { tex: 'sidewalk', color: 0xc8c4bc }, glow: 0.98 }],
  gallery: [{ wall: { tex: 'plaster', color: 0xf4f0e8 }, floor: { tex: 'wood', color: 0xc8a070, scale: 2.4 }, glow: 0.98 }],
  arcade: [{ wall: { tex: 'plaster', color: 0x34285a }, floor: { tex: 'rug', color: 0x7050b0, scale: 2.4 }, ceil: 0x181428, glow: 0.62 }],
  bank: [{ wall: { tex: 'panel', color: 0xf0e4c8, scale: 2.8 }, floor: { tex: 'tiles', color: 0xf0e8dc, scale: 4 }, glow: 0.98 }],
};
/** Walls, floor and brightness of a shop. Costs nothing: the same quads with other surfaces. */
export function shopLook(l: Lot): Look {
  const plain: Surface = { tex: 'plaster', color: PLAIN[l.id % 4] }, set = l.biz && LOOKS[l.biz];
  const own = brandOf(l); if (own) { const wall: Surface = { tex: own.biz === 'streetwear' ? (own.v ? 'plaster' : 'brick') : own.v === 0 ? 'tiles' : own.v === 1 ? 'panel' : 'plaster', color: own.wall, scale: own.v === 0 && own.biz !== 'streetwear' ? 1.6 : 3 }; return { wall, floor: { tex: own.v === 1 && own.biz === 'streetwear' ? 'wood' : 'tiles', color: own.floor, scale: 2 }, glow: own.wall < 0x606070 ? 0.84 : 0.97 }; }
  if (set) { const s = shopStyle(l); return set[(l.biz === 'bar' || set.length > s.v ? s.v : s.rng.int(0, set.length - 1))]; }
  return l.biz === 'home' ? { wall: plain, floor: { tex: 'wood' }, glow: 0.95 } : l.biz === 'corner' ? { wall: plain, floor: { tex: 'tiles' }, glow: 1 } : { wall: plain, floor: { tex: 'tiles' }, back: { tex: 'shelf' }, glow: 0.95 };
}

/** Where fixtures go: metres from the shop's own left wall, from the pavement, and up from the floor. */
export interface Fixtures {
  box(u0: number, v0: number, u1: number, v1: number, y0: number, y1: number, side: Paint, top?: Paint, solid?: boolean, detailOnly?: boolean): void;
  /** An upright rectangle that runs from a to b, left to right as its viewer sees it. */
  face(ua: number, va: number, ub: number, vb: number, y0: number, y1: number, p: Paint): void;
}
/** The staff door is in the back wall, this far from the right. */
const STAFF = 1.5;
export { COUNTER };
const room = (l: Lot) => ({ W: shopSpan(l)[1] - shopSpan(l)[0], D: shopDepth(l) });

/** Shared by the fixed collision boxes and the nearby room mesh. */
export function dinerStools(l: Lot, place: (u: number, v: number) => void) {
  const { W, D } = room(l), n = Math.min(6, Math.floor((W - 2.2) / 1.2));
  for (let i = 0; i < n; i++) place(1.6 + i * (W - 2.6) / Math.max(1, n - 1), D - 3);
}

export function barStools(l: Lot, place: (u: number, v: number) => void) {
  const { W, D } = room(l), n = Math.min(8, Math.floor((W - 2.2) / 1.1));
  for (let i = 0; i < n; i++) place(1.6 + i * (W - 2.6) / Math.max(1, n - 1), D - 3);
}

/** The always-drawn part of a shop. */
export function shopFixtures(l: Lot, o: Fixtures) {
  if (!l.biz || l.biz === 'home' || vacant(l, l.id)) return;
  const { W, D } = room(l), { v: kind, accent, pad, rng } = shopStyle(l), glow = shopLook(l).glow, E = W - STAFF, c0 = D - COUNTER, c1 = c0 + 0.6, lane = c0 - 0.85, up = shopLevel(l) > 0, L = up ? 1.35 : 0; // up a floor, the way in is in the back wall, left of the counter
  const P = (tex: Paint['tex'], color = 0xffffff, scale?: number, g = glow): Paint => ({ tex, color, scale, glow: g }), F = (color: number, g = glow): Paint => ({ tex: 'white', color, glow: g });
  const back = (u0: number, y0: number, u1: number, y1: number, p: Paint, out = 0.03) => { u0 = Math.max(u0, L); if (u1 - u0 > 0.05) o.face(u0, D - out, u1, D - out, y0, y1, p); };
  const front = (u0: number, y0: number, u1: number, y1: number, p: Paint) => o.face(u0, c0 - 0.02, u1, c0 - 0.02, y0, y1, p);
  const onLeft = (v0: number, y0: number, v1: number, y1: number, p: Paint, u = 0.03) => o.face(u, v0, u, v1, y0, y1, p), onRight = (v0: number, y0: number, v1: number, y1: number, p: Paint, u = W - 0.03) => o.face(u, v1, u, v0, y0, y1, p);
  const counter = (side: Paint, top: Paint, h = 1.05) => o.box(1.2, c0, W, c1, 0, h, side, top, true), till = (u = W * 0.72, h = 1.05) => o.box(u, c0 + 0.12, u + 0.4, c0 + 0.5, h, h + 0.28, F(0x4a4c50), F(0xc8c4b0), false, true);
  /** A lit sign over the back wall. */
  const sign = (color: number, ink = 0xfff4d8) => { back(0.3, 2.2, E, 2.62, F(color, 1), 0.05); for (let u = L + 0.7; u < Math.min(E - 0.8, L + 4.4); u += 0.62) back(u, 2.32, u + 0.44, 2.5, F(ink, 1), 0.07); };
  // Cash drawers on the staff side of the counter, and a check casher's little safe.
  for (const q of tellerDrawers(l)) { const u = q.u - shopSpan(l)[0]; o.face(u + 0.27, c1 + 0.02, u - 0.27, c1 + 0.02, 0.68, 0.98, F(0x8a9098)); o.face(u + 0.08, c1 + 0.04, u - 0.08, c1 + 0.04, 0.8, 0.84, F(0xe0c078)); }
  // The safe is a shell with its mouth to the counter. The door, and what is inside, are drawn live.
  if (l.biz === 'checks') { const s = casherSafe(l), u = s.u - shopSpan(l)[0], steel = F(0x3a4048), top = F(0x505862), dark = F(0x1a1c20);
    for (const x of [u - 0.36, u + 0.3]) o.box(x, D - 0.56, x + 0.06, D, 0, 0.92, steel, top, true); o.box(u - 0.3, D - 0.56, u + 0.3, D, 0.86, 0.92, steel, top, true); o.box(u - 0.3, D - 0.56, u + 0.3, D, 0, 0.14, steel, dark, true);
    o.face(u + 0.3, D - 0.04, u - 0.3, D - 0.04, 0.14, 0.86, dark); o.box(u - 0.3, D - 0.52, u + 0.3, D - 0.04, 0.48, 0.5, top, top); }
  spotFittings(l, o, glow);
  switch (l.biz) {
    case 'checks': {
      counter(P('panel', 0x8aa080, 1.4), F(0xd8d4c8)); sign(0x1f6a3a, 0xf0e070); front(1.2, 0.8, W, 0.9, F(0xf0c840, 1)); back(1.3, 1.2, Math.min(E, 3.6), 2.1, P('menu', 0xffffff, undefined, 1));
      // Thick glass over the counter, in a steel frame.
      const n = Math.max(2, Math.min(5, Math.floor((W - 1.2) / 1.2))), step = (W - 1.2) / n; for (let i = 0; i <= n; i++) { const u = Math.min(W - 0.06, 1.2 + i * step); o.box(u, c0 + 0.25, u + 0.06, c0 + 0.31, 1.05, 2.1, F(0x70767c)); }
      o.box(1.2, c0 + 0.25, W, c0 + 0.31, 2.1, 2.2, F(0x70767c)); break;
    }
    case 'bar': {
      counter(P('wood', [0xa86a48, 0x6a3a4a, 0xc09068][kind], 1.2), F([0x5a3628, 0x241c28, 0x3a3028][kind])); front(1.3, 0.12, W - 0.1, 0.18, F(0xc8a050));
      o.box(0.2, D - 0.45, E, D, 0, 0.9, P('wood', 0x8a5a40, 1.2), F(0x3a2820), true); back(0.3, 0.95, E - 0.1, 2.25, P('bottles', 0xffffff, 1.3, 0.95)); back(0.2, 2.28, E, 2.33, F(accent, 1), 0.06);
      barStools(l, (u, v) => o.box(u, v, u + 0.4, v + 0.4, 0, 0.72, F(pad), F(0x2a2424), true, true));
      o.box(W * 0.45, c0 + 0.2, W * 0.45 + 0.5, c0 + 0.3, 1.05, 1.4, F(0xd8b060), undefined, false, true); till(); break;
    }
    case 'diner': {
      counter(kind === 0 ? P('awning', 0xd8e0e4, 1) : P('wood', 0xd8b088, 1.2), F([0xe8e4dc, 0x5a4038, 0xb84a38][kind])); front(1.2, 0.86, W, 0.96, F(accent));
      const m = Math.min(1.5, E / 3); for (let i = 0; i < 2; i++) back(0.3 + i * (m + 0.1), 1.65, 0.3 + i * (m + 0.1) + m, 2.6, P('menu', 0xffffff, undefined, 1));
      // The pass through to the kitchen, lit from behind.
      const a = 0.6 + m * 2; if (E - a > 0.8) { back(a, 1.15, E, 1.95, F(0xffe0a0, 1)); back(a, 1.75, E, 1.95, F(0x4a4c50), 0.05); o.box(a, D - 0.3, E, D, 1.08, 1.15, F(0xb8bcc0)); }
      dinerStools(l, (u, v) => o.box(u, v, u + 0.4, v + 0.4, 0, 0.7, F(pad), F(0xd8d8d8), true, true));
      o.box(1.6, c0 + 0.12, 2.2, c0 + 0.5, 1.05, 1.42, F(0xe8d0a0, 1), F(0xc8ccd0), false, true); till(); break;
    }
    case 'laundry': {
      // One long box a side: the machines are painted along it, a door each.
      const n = washers(l), white = F(0xe0e4e4);
      counter(P('panel', 0xc8dce0, 2), F(0xe8ecec)); o.box(0, 0.8, 0.8, 0.8 + n * 0.9, 0, 1, white, F(0xc8d0d0), true); onLeft(0.8, 0.05, 0.8 + n * 0.9, 0.95, P('washer', 0xffffff, 0.9), 0.82);
      const m = Math.floor((E - 0.2) / 0.95); o.box(0.1, D - 0.5, 0.1 + m * 0.95, D, 0, 2, F(0xc8ccc8), undefined, true); for (const y of [0.05, 1.02]) back(0.1, y, 0.1 + m * 0.95, y + 0.95, P('washer', kind ? 0xffe0b8 : 0xd0e4ff, 0.95), 0.52);
      sign(accent); till(W * 0.72); break;
    }
    case 'barber': {
      counter(P('wood', 0xa87858, 1.2), F(0x2c2a2a)); back(0.3, 1.1, Math.min(E, 3), 2.1, P('bottles', 0xe0f0ff, 1.4)); back(E - 1.3, 1.15, E - 0.1, 2.3, P('menu', 0xffffff, undefined, 1)); till();
      onRight(0.9, 1.05, lane, 2.15, F(0xb8d4dc, 1)); o.box(W - 0.35, 0.9, W, lane, 0.82, 0.9, P('wood', 0xc09070), F(0xf0ece4), true); onRight(0.9, 2.2, lane, 2.28, F(0xfff4d8, 1));
      // The pole outside, on the pier beside the open front.
      if (up) break; o.box(-0.35, -0.24, -0.15, -0.04, 1.3, 2.1, P('awning', 0xf06050, 0.4, 1), F(0xe8e8e8), undefined, false, true); o.box(-0.38, -0.27, -0.12, 0, 2.1, 2.2, F(0xc8ccd0), undefined, false, true); o.box(-0.38, -0.27, -0.12, 0, 1.2, 1.3, F(0xc8ccd0), undefined, false, true); break;
    }
    case 'gallery': {
      // A plain desk by the back wall, and nothing on the walls that the owner might want.
      counter(F(0xe8e4dc), F(0x2c2a2a)); till(W * 0.72); back(0.4, 1.2, Math.min(E, 1.6), 2.2, P('art', 0xffffff, 1.2)); break;
    }
    case 'pawn': {
      counter(F(0x5a5650), F(0xb0ccd0)); front(1.3, 0.35, W - 0.1, 0.95, P('covers', 0xffe8a0, 1.1, 1)); back(0.2, 0.3, E, 2.1, P('shelf', 0xe0d0c0, 1.6)); sign(kind ? 0xc89020 : accent);
      // A cage over the counter, with a gap to talk through.
      const n = Math.min(20, Math.floor((W - 1.2) / 0.32)); for (let i = 0; i <= n; i++) { const u = 1.22 + (i * (W - 1.3)) / n; o.face(u, c0 + 0.3, u + 0.04, c0 + 0.3, Math.abs(u - W / 2) < 0.5 ? 1.75 : 1.05, 2.6, F(0x3a3a3c)); }
      till(W * 0.8); break;
    }
    case 'garage': {
      counter(P('metal', 0xb04838, 1.4), P('wood', 0x9a8068)); back(0.3, 1, Math.min(E, 4.6), 2.3, P('tools', 0xffffff, 1.4)); if (E > 6) back(4.9, 1, Math.min(E, 7.5), 2.3, P('shelf', 0xc0c8d0, 1.6)); till();
      o.box(0.3, D - 0.55, 1.5, D, 0, 0.95, P('metal', 0xc83c30, 0.6), F(0x2a2a2c), true, true); for (let i = 0; i < 3 && 1.65 + i * 0.75 < lane; i++) o.box(W - 0.75, 1 + i * 0.75, W - 0.1, 1.65 + i * 0.75, 0, 0.5 + ((i * 7 + l.id) % 4) * 0.22, P('panel', 0x3a3a3c, 0.22), F(0x1c1c1e), true, true); onRight(1, 1.6, Math.min(lane, 3.4), 2.5, P('poster', 0xf0c850)); break;
    }
    case 'phones': {
      counter(F(0x3a4458), F(0xb8d8e8)); front(1.3, 0.4, W - 0.1, 0.95, P('covers', 0xa0c8f0, 1.1, 1)); back(0.3, 0.8, E, 2.1, P('covers', [0xd0e4ff, 0x9098c8, 0xffffff][kind], 1.5)); sign([0x2060c0, 0x20a080, 0xe07020][kind]); till();
      o.box(W - 0.7, 0.8, W, lane, 0, kind === 1 ? 1 : 1.6, P('covers', 0xd8e0f0, 1.6), undefined, true); onRight(0.9, 2, lane - 0.1, 2.6, P('poster', accent, 1.4), W - 0.03); break;
    }
    case 'video': {
      counter(P('panel', 0x5060a0, 1.5), F(0xd8d0b8)); front(1.2, 0.8, W, 0.9, F(0xffd040, 1)); back(0.3, 0.3, E, 2.1, P('covers', 0xffffff, 1.6)); sign(kind ? 0xd06010 : 0x2030a0, 0xffe040); till();
      o.box(W - 0.4, 0.8, W, lane, 0, 1.9, P('covers', 0xffffff, 1.6), undefined, true); o.box(1.3, D - 2.2, 2.1, D - 1.6, 2.05, 2.6, F(0x26262a)); o.face(1.36, D - 2.22, 2.04, D - 2.22, 2.1, 2.55, F(rng.pick([0x5a90c8, 0xc86a50, 0x60a870]), 1)); break;
    }
    case 'garden': {
      counter(P('crate', 0xe8d8c0, 1.1), P('wood', 0xd8c0a0)); back(0.3, 0.9, Math.min(E, 3.4), 2.1, P('covers', 0xc8f0b0, 1.5)); if (E > 4) back(3.6, 0.2, E, 2.1, P('shelf', 0xb8d0a0, 1.6)); sign(0x2f7a3c); till();
      o.box(W - 0.7, 0.8, W, lane, 0, 0.7, P('wood', 0xb89870, 1.4), F(0x4a3628), true); for (let v = 0.9; v < Math.min(lane - 0.5, 4.2); v += 0.8) o.box(W - 0.62, v, W - 0.08, v + 0.6, 0.7, 1.15 + rng.next() * 0.45, P('leaves', rng.pick([0xffffff, 0xd8f0a0, 0xf0c8c0]), 0.8), undefined, false, true); onRight(0.9, 2.3, lane, 2.36, F(kind === 0 ? 0xe070ff : 0xfff0c0, 1)); break;
    }
    case 'print': {
      counter(P('panel', 0x98a8b8, 1.5), F(0xe8e8e4)); back(0.3, 1, Math.min(E, 3.3), 2.1, P('poster', 0xffffff, 0.75)); if (E > 4.2) back(3.6, 0.3, E, 2.1, P('crate', 0xf4f4f0, 0.5)); sign(kind === 1 ? 0x7a3020 : 0x1c80a0); till();
      const n = Math.min(3, Math.floor((lane - 0.8) / 1)); for (let i = 0; i < n; i++) { const v = 0.8 + i; o.box(W - 0.8, v, W, v + 0.85, 0, 1.05, F(0xd4d4cc), F(0x8a9094), true); onRight(v + 0.05, 0.85, v + 0.4, 1, F(0x50c070, 1), W - 0.82); onRight(v + 0.05, 0.2, v + 0.8, 0.3, F(0x5a5c60), W - 0.82); } break;
    }
    case 'bank': {
      counter(P('panel', 0xc8a878, 1.3), F(0x3a3430)); back(0.4, 0.3, E, 2.1, P('wood', 0xa87050, 2)); sign(0x1c3a5a, 0xe8c870); front(1.2, 0.12, W, 0.18, F(0xc8a050));
      const n = Math.max(2, Math.min(5, Math.floor((W - 1.2) / 1.7))), step = (W - 1.2) / n; for (let i = 0; i <= n; i++) { const u = Math.min(W - 0.08, 1.2 + i * step); o.box(u, c0, u + 0.08, c1, 1.05, 2, P('wood', 0x8a5a40)); }
      o.box(1.2, c0 + 0.25, W, c0 + 0.31, 1.9, 2, F(0xc8a050)); back(E / 2 - 0.3, 1.4, E / 2 + 0.3, 2, F(0xf4f0e0, 1), 0.05); back(E / 2 - 0.02, 1.7, E / 2 + 0.02, 1.95, F(0x181818), 0.07); back(E / 2, 1.68, E / 2 + 0.18, 1.72, F(0x181818), 0.07); break;
    }
    case 'corner': {
      counter(P('wood', 0xe0c8a0, 1.5), F(accent)); front(1.3, 0.3, Math.min(W - 0.1, 3.4), 0.95, P('covers', 0xfff0d0, 1)); back(0.3, 0.3, E, 2.1, P(kind === 2 ? 'shelf' : 'bottles', 0xffffff, 1.6)); sign(accent); till();
      if (kind === 2) { o.box(W - 0.7, 0.8, W, lane, 0, 0.75, P('crate', 0xffffff, 0.75), P('leaves', 0xffd080, 0.6), true); onRight(0.8, 1.2, lane, 2.1, P('shelf', 0xffffff, 1.4)); }
      else { const n = Math.max(1, Math.floor((lane - 0.8) / 0.9)); o.box(W - 0.7, 0.8, W, 0.8 + n * 0.9, 0, 2, F(0xd8dcdc), undefined, true); onRight(0.85, 0.15, 0.75 + n * 0.9, 1.65, P('bottles', 0xd8f0ff, 0.9, 1), W - 0.72); onRight(0.82, 1.7, 0.78 + n * 0.9, 1.95, F(accent, 1), W - 0.72); }
      break;
    }
    case 'streetwear': counter(F(0x26262c), P('wood', 0xd8c0a0)); back(0.2, 0.3, E, 2.1, P('cloth', 0x4a4a58, 1.5)); for (let u = 0.4, i = 0; u < E - 0.6; u += 0.8, i++) back(u, 1, u + 0.55, 1.75, P('cloth', [accent, 0xe8e4dc, 0x26262c][i % 3]), 0.05); sign(accent); till(); break;
    case 'jewelry': counter(P('wood', 0x6a3a34, 1.4), P('jewels', 0xffffff, 0.6, 1)); back(0.2, 0.6, E, 2, P('jewels', 0xffffff, 0.9, 1)); sign(0x3a2a30, 0xffd880); till(); break;
    case 'chop': counter(P('metal', 0x8a8c88, 1.4), P('metal', 0xa8a8a4)); back(0.2, 0.9, E, 2.2, P('tools', 0xffffff, 1.4)); sign(0xc8a020, 0x2a2824); till(); break;
    case 'miner': counter(P('metal', 0x3a4048, 1.4), F(0x24282e)); back(0.2, 0.1, E, 2.1, P('gpus', 0xffffff, 0.9, 1)); sign(0x1c2a24, 0x60ffa0); till(); break;
    case 'clicks': counter(F(0xb8c0c8), F(0x5a646e)); back(0.2, 0.3, E, 2.1, P('phoneGrid', 0xffffff, 0.9, 1)); sign(0x2f5a98); till(); break;
    case 'render': counter(F(0x3a4058), F(0x23273a)); back(0.2, 0.1, E * 0.45, 2.1, P('gpus', 0xa8c0ff, 0.9, 1)); back(E * 0.5, 0.9, E, 2, F(0x5080c0, 1)); sign(0x283048, 0x90c0ff); till(); break;
    case 'gas': { counter(P('panel', accent, 1.4), F(0xe8e4dc)); front(1.3, 0.3, Math.min(W - 0.1, 3.6), 0.95, P('covers', 0xfff0d0, 1)); back(0.2, 0.2, E * 0.55, 2.1, P('bottles', 0xd8f0ff, 0.9, 1)); back(E * 0.58, 0.9, E, 2.1, P('shelf', 0xffffff, 1.4)); sign(accent, brandOf(l)?.ink); till(); o.box(W * 0.45, c0 + 0.1, W * 0.45 + 0.5, c0 + 0.45, 1.05, 1.45, F(0xf0c040, 1), F(0xc8ccd0), false, true); break; }
    case 'liquor': { counter(P('wood', 0x7a4a30, 1.2), F(0x2a2420)); back(0.2, 0.2, E, 2.15, P('bottles', 0xffffff, 1.3, 0.95)); sign(0x8a1c24, 0xffd880); till(); const n = Math.min(14, Math.floor((W - 1.2) / 0.4)); for (let i = 0; i <= n; i++) { const u = 1.22 + (i * (W - 1.3)) / n; if (Math.abs(u - W / 2) > 0.5) o.face(u, c0 + 0.3, u + 0.03, c0 + 0.3, 1.05, 2.3, F(0x3a3a3c)); } break; }
    case 'gym': counter(P('metal', 0x3a3e44, 1.4), F(0xd8302a)); back(0.3, 1, Math.min(E, 3), 2.1, F(0xb8d0d8, 1)); back(Math.min(E, 3.2), 0.4, E, 2.1, P('cloth', 0xe8e4dc, 0.8)); sign(0xc82820, 0xffffff); till(); break;
    case 'tattoo': counter(P('panel', 0x2a2428, 1.4), F(0x8a2430)); front(1.3, 0.25, W - 0.1, 0.95, P('jewels', 0xe0d8ff, 0.7, 1)); back(0.3, 0.8, E, 2.1, P('covers', 0xf0e8e0, 0.8)); sign(0x1c1a20, 0xff4060); till(); break;
    case 'cycles': counter(P('wood', 0xa87a50, 1.2), P('metal', 0x9aa0a4)); back(0.2, 0.9, E * 0.55, 2.2, P('tools', 0xffffff, 1.4)); back(E * 0.6, 0.4, E, 2.1, P('shelf', 0xd8e0e8, 1.4)); sign(accent); till(); break;
    case 'records': counter(P('wood', 0xa87848, 1.2), F(0x3a2a24)); front(1.3, 0.2, W - 0.1, 0.95, P('covers', 0xffffff, 0.6)); back(0.2, 0.4, E, 2.1, P('covers', 0xf0e0d0, 0.6)); sign(accent); till(); break;
    case 'arcade': counter(F(0x2a2040), F(0x60d0ff, 1)); front(1.3, 0.3, W - 0.1, 0.95, P('covers', 0xffffff, 0.7, 1)); back(0.2, 0.4, E, 2.1, P('shelf', 0xf0a0ff, 1.2, 1)); sign(0x6020c0, 0x60ffe0); till(); break;
    default: counter(P('wood', 0xffffff, 1.5), F(0x6a5648));
  }
}
/** The part of the floor that can be furnished, either side of a clear way in to the counter. */
export interface Floor { all: Zone; left: Zone; right: Zone; s: Style }
/** Where a shop's own places to search are: metres from its left wall and from the pavement, and up from the floor. `behind` ones are worked from the staff side. */
export function shopSpot(l: Lot, kind: ShopSpot): { u: number; v: number; y: number; behind: boolean } {
  const { W, D } = room(l), c0 = D - COUNTER, c1 = c0 + 0.6, till = l.biz === 'pawn' ? W * 0.8 : W * 0.72;
  switch (kind) {
    case 'register': return { u: till + 0.2, v: c1, y: 1.2, behind: true };
    case 'counter': return { u: Math.max(1.7, W * 0.4), v: c1 + 0.05, y: 0.75, behind: true };
    case 'safe': return { u: W - 0.4, v: c1 + 0.3, y: 0.35, behind: true };
    case 'case': return { u: Math.max(1.7, W * 0.3), v: c0 - 0.05, y: 0.8, behind: false };
    case 'coinbox': return { u: 0.86, v: 1.3, y: 0.9, behind: false };
  }
}
/** Draws what there is to be seen of them: a drawer front and a small safe under the counter, and a glass case out front. */
function spotFittings(l: Lot, o: Fixtures, glow: number) {
  const F = (color: number): Paint => ({ tex: 'white', color, glow }), spots = spotsFor(l.biz!), c1 = room(l).D - COUNTER + 0.6;
  for (const kind of spots) {
    const q = shopSpot(l, kind);
    if (kind === 'counter') { o.face(q.u + 0.3, c1 + 0.02, q.u - 0.3, c1 + 0.02, 0.62, 0.9, F(0x8a6a4a)); o.face(q.u + 0.09, c1 + 0.035, q.u - 0.09, c1 + 0.035, 0.74, 0.78, F(0xe0c078)); }
    if (kind === 'safe') { o.box(q.u - 0.26, c1, q.u + 0.26, c1 + 0.36, 0, 0.55, F(0x3a4048), F(0x505862)); o.face(q.u + 0.1, c1 + 0.37, q.u - 0.1, c1 + 0.37, 0.2, 0.4, F(0xb8bcc0)); }
    if (kind === 'case') { o.face(q.u - 0.45, q.v + 0.02, q.u + 0.45, q.v + 0.02, 0.55, 1, F(0xb8d8e8)); o.face(q.u - 0.45, q.v + 0.01, q.u + 0.45, q.v + 0.01, 0.53, 0.55, F(0xc8a050)); }
    if (kind === 'coinbox') { o.box(0.8, q.v - 0.14, 0.86, q.v + 0.14, 0.75, 1.1, F(0xc83c30), F(0x8a2a24)); }
  }
}
/** Claims the fixtures and the ways through, then hands over what is left. */
export function plan(k: Kit, wide = 1.1): Floor {
  const l = k.plan.lot, s = shopStyle(l), W = k.w, end = k.d - COUNTER - (l.biz === 'bar' || l.biz === 'diner' ? 1.3 : 0.85), m = W / 2, taken = shopBlocked(l).map(r => ({ u0: r.u0 - shopSpan(l)[0], u1: r.u1 - shopSpan(l)[0], v0: r.v0 - shopFrom(l), v1: r.v1 - shopFrom(l) })).filter(r => r.v0 < end - 0.05);
  k.glow = shopLook(l).glow; s.rng = k.rng;
  let u0 = 0, u1 = W; for (const r of taken) { k.claim(r.u0, r.v0, r.u1, r.v1); if (r.u0 < 0.1) u0 = Math.max(u0, r.u1 + 0.85); else if (r.u1 > W - 0.15) u1 = Math.min(u1, r.u0 - 0.85); }
  k.claim(0, end, W, k.d); k.claim(m - wide / 2, 0, m + wide / 2, k.d);
  const z = (a: number, b: number): Zone => ({ u0: a, u1: b, v0: 1, v1: end });
  return { all: z(u0, u1), left: z(u0, m - wide / 2), right: z(m + wide / 2, u1), s };
}
