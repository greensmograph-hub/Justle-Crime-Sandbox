import * as M from '../../render/models';
import type { RoomKind } from '../../world/interior';
import type { Decorator, Kit, Side, Skin } from '../kit';

/** The insides of City Hall, the church, the power station, the clock tower and the lighthouse. */
export const LANDMARK_SKINS: Partial<Record<RoomKind, Skin>> = {
  rotunda: { wall: { tex: 'panel', color: 0xe8dcc4, scale: 2.4 }, floor: { tex: 'tiles', color: 0xd8ccb8, scale: 1.8 }, ceil: { tex: 'plaster', color: 0xece4d0, scale: 3 }, glow: 0.9 },
  chamber: { wall: { tex: 'wood', color: 0x9a7050, scale: 2.4 }, floor: { tex: 'fabric', color: 0x6a2c34, scale: 1.5 }, ceil: { tex: 'plaster', color: 0xe4d8c0, scale: 3 }, glow: 0.82 },
  nave: { wall: { tex: 'panel', color: 0xe0d4bc, scale: 3 }, floor: { tex: 'tiles', color: 0xc8b8a4, scale: 2.4 }, ceil: { tex: 'wood', color: 0x8a6a4c, scale: 3 }, glow: 0.72 },
  turbine: { wall: { tex: 'brick', color: 0xc8b8a8, scale: 3 }, floor: { tex: 'tiles', color: 0xa89888, scale: 2 }, ceil: { tex: 'metal', color: 0x788088, scale: 4 }, glow: 0.75 },
  clockroom: { wall: { tex: 'brick', color: 0xb8988a, scale: 3 }, floor: { tex: 'wood', color: 0xa88868, scale: 2 }, ceil: { tex: 'wood', color: 0x6a5240, scale: 2 }, glow: 0.7 },
  lighthouse: { wall: { tex: 'plaster', color: 0xe4e8e4, scale: 3 }, floor: { tex: 'wood', color: 0xb09878, scale: 2 }, glow: 0.85 },
};
const GLASS = [0xd87848, 0x5c90d0, 0xd0b850, 0x68a868, 0xb05878];

/** A pointed window of coloured panes, lit from outside. x is its middle along the wall. */
function stained(k: Kit, side: Side, x: number, y: number, w: number, h: number, seed: number) {
  const a = k.frame(side, x - w / 2, 0, w, 0.1).art, lead = a.flat(0x2c2826), stone = a.tex('panel', 0xd0c4ac, 2), s = 0.13, p = w * 0.75, H = y + h;
  a.quad([-s, y - s, 0.02], [w + s, y - s, 0.02], [w + s, H, 0.02], [-s, H, 0.02], stone); a.quad([-s, H, 0.02], [w + s, H, 0.02], [w / 2, H + p + s, 0.02], [w / 2, H + p + s, 0.02], stone);
  for (let j = 0; j < 4; j++) for (let i = 0; i < 2; i++) a.face((i * w) / 2 + 0.02, y + (j * h) / 4 + 0.02, ((i + 1) * w) / 2 - 0.02, y + ((j + 1) * h) / 4 - 0.02, 0.04, a.flat(GLASS[(seed + i * 2 + j * 3) % 5], 1));
  a.quad([0, H, 0.04], [w, H, 0.04], [w / 2, H + p, 0.04], [w / 2, H + p, 0.04], a.flat(GLASS[(seed + 1) % 5], 1)); a.box(w / 2 - 0.02, y, 0.03, w / 2 + 0.02, H + p * 0.8, 0.07, lead, lead, false);
}

const nave: Decorator = k => {
  const mid = k.w / 2, oak = k.paint('wood', 0x9a6a44), stone = k.paint('panel', 0xd8ccb4, 2), gold = k.flat(0xe0b850, 1), s = k.shape(), red = k.paint('cloth', 0x8a2430);
  // Pews on both sides of an aisle, all facing the altar at the far end.
  for (let r = 0; r < 9; r++) for (const side of [0, 1]) {
    const v = 2.3 + r * 1.12, u0 = side ? mid + 0.85 : 0.75, u1 = side ? k.w - 0.75 : mid - 0.85;
    k.box(u0, 0.4, v, u1, 0.46, v + 0.42, oak, oak, true); k.box(u0, 0.4, v - 0.06, u1, 0.95, v, oak, oak, true); for (const u of [u0 - 0.05, u1]) k.box(u, 0, v - 0.08, u + 0.05, 1, v + 0.44, oak); k.claim(u0, v - 0.1, u1, v + 0.9);
    if (k.rng.chance(0.3)) k.person(u0 + 0.5 + k.rng.next() * (u1 - u0 - 1), v + 0.2, 'guest', 0, 1, 0.46);
  }
  k.box(mid - 0.6, 0.021, 0.8, mid + 0.6, 0.035, k.d - 3.9, red);
  // The altar on two steps, with a cross behind it.
  k.box(1.2, 0, k.d - 3.9, k.w - 1.2, 0.1, k.d, stone, stone, true); k.box(1.7, 0.1, k.d - 3.4, k.w - 1.7, 0.2, k.d, stone, stone, true);
  k.box(mid - 1.1, 0.2, k.d - 1.9, mid + 1.1, 1.25, k.d - 1.1, stone, stone, true); k.box(mid - 0.5, 1.25, k.d - 1.95, mid + 0.5, 1.265, k.d - 1.05, k.paint('cloth', 0xe8e0cc)); k.box(mid - 0.5, 0.6, k.d - 1.92, mid + 0.5, 1.26, k.d - 1.9, k.paint('cloth', 0xe8e0cc));
  k.box(mid - 0.09, 3.1, k.d - 0.16, mid + 0.09, 5.9, k.d - 0.02, gold); k.box(mid - 0.8, 4.75, k.d - 0.16, mid + 0.8, 4.95, k.d - 0.02, gold);
  for (const u of [-0.9, -0.72, 0.72, 0.9]) M.candle(s, mid + u, 1.25, k.d - 1.5, 0xf0c070); for (const u of [-2.1, 2.1]) { s.lathe(mid + u, k.d - 1.5, [[0.2, 0.2], [0.05, 0.28], [0.04, 1.5], [0.13, 1.56], [0.13, 1.6]], gold, 8); M.candle(s, mid + u, 1.6, k.d - 1.5, 0xf0c070); }
  k.person(mid - 1.3, k.d - 4.3, 'staff', 0, -1);
  // Lectern, font, organ and a stand of votive candles.
  k.box(mid + 2.2, 0.1, k.d - 3.5, mid + 2.7, 1.35, k.d - 3.1, oak, oak, true); s.lathe(1.1, 1.2, [[0.34, 0], [0.3, 0.12], [0.14, 0.25], [0.14, 0.7], [0.42, 0.92], [0.42, 1.02], [0.32, 1.02], [0, 0.94]], stone, 10); k.claim(0.6, 0.7, 1.6, 1.7);
  k.box(k.w - 1.6, 0, 0.5, k.w - 0.5, 0.8, 1, k.flat(0x2c2826), undefined, true); for (let j = 0; j < 3; j++) for (let i = 0; i < 6; i++) if (k.rng.chance(0.8)) M.candle(s, k.w - 1.5 + i * 0.18, 0.8, 0.58 + j * 0.15, k.rng.pick([0xf0c070, 0xe06050, 0xe8a050]));
  { const o = k.frame('left', k.d - 3.3, 0, 2, 1), a = o.art; o.box(0, 0, 0, 2, 1.2, 0.8, oak); o.face(0.3, 0.95, 1.7, 1.12, 0.82, k.paint('keys', 0xf0ece0)); for (let i = 0; i < 11; i++) { const h = 3.1 + Math.abs(i - 5) * 0.28; a.tube(0.14 + i * 0.172, 1.2, 0.35, 0.14 + i * 0.172, h, 0.35, 0.07, k.flat(0xc8ccd0), 0.07, 7, true); } }
  // Piers along the walls, tie beams, windows and hanging lamps.
  for (const v of [0.2, 3.1, 6, 8.9, 11.8]) for (const u of [0, k.w - 0.3]) k.box(u, 0, v, u + 0.3, k.ceil, v + 0.4, stone, stone, true);
  for (const v of [3.3, 6.2, 9.1, 12]) k.box(0, k.ceil - 0.45, v - 0.12, k.w, k.ceil - 0.15, v + 0.12, k.paint('wood', 0x6a4a34, 2));
  let n = 0; for (const v of [1.7, 4.7, 7.6, 10.5]) { stained(k, 'left', v, 2.6, 1, 3.4, n++); stained(k, 'right', v, 2.6, 1, 3.4, n++); }
  for (const v of [4.7, 10.5]) for (const u of [mid - 2.2, mid + 2.2]) { k.light(u, v, k.ceil - 0.05, 1.3); s.tube(u, 4.3, v, u, k.ceil, v, 0.012, k.flat(0x2a2624), 0.012, 3); s.lathe(u, v, [[0.05, 3.85], [0.3, 3.95], [0.34, 4.15], [0.06, 4.3]], k.flat(0xffe0a0, 1), 8); }
  { const a = k.frame('front', mid - 1.4, 0, 2.8, 0.1).art; M.disc(a, 1.4, 6.2, 0.02, 1.4, 1.2, 0.1, stone, 16); for (let i = 0; i < 8; i++) { const t = (i / 8) * Math.PI * 2, q = ((i + 1) / 8) * Math.PI * 2; a.quad([1.4 + Math.cos(t) * 1.2, 6.2 + Math.sin(t) * 1.2, 0.05], [1.4 + Math.cos(q) * 1.2, 6.2 + Math.sin(q) * 1.2, 0.05], [1.4, 6.2, 0.05], [1.4, 6.2, 0.05], a.flat(GLASS[i % 5], 1)); } }
};

/** A flag on a standing pole. */
function flag(k: Kit, u: number, v: number, cloth: number, y = 0) {
  const s = k.shape(), brass = k.flat(0xd0a850, 1);
  s.lathe(u, v, [[0.22, y], [0.18, y + 0.08], [0.04, y + 0.14]], brass, 8); s.tube(u, y, v, u, y + 2.7, v, 0.025, brass, 0.025, 6); s.blob(u, y + 2.74, v, 0.06, 0.08, 0.06, brass, 1, 0, 6, 4);
  k.box(u + 0.02, y + 1.55, v - 0.015, u + 0.55, y + 2.66, v + 0.015, k.paint('cloth', cloth)); k.box(u + 0.02, y + 2, v - 0.02, u + 0.55, y + 2.2, v + 0.02, k.paint('cloth', 0xe8e0cc));
}
/** A round stone column with a foot and a head. */
function column(k: Kit, u: number, v: number, h: number) {
  const stone = k.paint('panel', 0xf0e8d4, 2), s = k.shape(); k.box(u - 0.36, 0, v - 0.36, u + 0.36, 0.22, v + 0.36, stone); s.lathe(u, v, [[0.32, 0.22], [0.26, 0.4], [0.22, h - 0.5], [0.3, h - 0.3], [0.34, h - 0.22]], stone, 10); k.box(u - 0.38, h - 0.22, v - 0.38, u + 0.38, h, v + 0.38, stone);
  k.block(u - 0.3, v - 0.3, u + 0.3, v + 0.3, 2.4); k.claim(u - 0.4, v - 0.4, u + 0.4, v + 0.4);
}
/** A tall window with a stone surround, lit from outside. x is its middle along the wall. */
function tall(k: Kit, side: Side, x: number, y: number, w: number, h: number) {
  const a = k.frame(side, x - w / 2, 0, w, 0.1).art, stone = a.tex('panel', 0xe8dcc4, 2), bar = a.flat(0xd8ccb0);
  a.face(-0.12, y - 0.12, w + 0.12, y + h + 0.12, 0.02, stone); a.face(0, y, w, y + h, 0.035, a.flat(0xb8d4e4, 1));
  a.box(w / 2 - 0.025, y, 0.03, w / 2 + 0.025, y + h, 0.07, bar, bar, false); for (let i = 1; i < 4; i++) a.box(0, y + (i * h) / 4, 0.03, w, y + (i * h) / 4 + 0.04, 0.07, bar, bar, false);
}

/** The entrance hall: a counter for the clerk, columns, the city seal in the floor and somewhere to wait. Widths are measured from the middle. */
const rotunda: Decorator = k => {
  const mid = k.w / 2, s = k.shape(), oak = k.paint('wood', 0x8a5c3c), stone = k.paint('panel', 0xd8ccb4, 2), gold = k.flat(0xd8b458, 1), navy = 0x2c4468;
  // The seal: rings let into the floor in front of the chamber.
  for (const [r, c, h] of [[1.7, 0x2c4468, 0.021], [1.45, 0xd8b458, 0.024], [1.3, 0xe8e0cc, 0.027], [0.6, 0x2c4468, 0.03]] as const) s.lathe(mid, 3.5, [[r, h], [0, h + 0.001]], k.flat(c, 0.85), 24);
  for (let i = 0; i < 8; i++) { const t = (i / 8) * Math.PI * 2; s.tube(mid, 0.035, 3.5, mid + Math.cos(t) * 1.15, 0.035, 3.5 + Math.sin(t) * 1.15, 0.05, gold, 0.005, 4); }
  for (const du of [-3.4, 3.4]) for (const v of [2, 5.6]) column(k, mid + du, v, k.ceil);
  // The doorway to the chamber, framed, with the city's name plate over it.
  for (const du of [-1.75, 1.5]) k.box(mid + du, 0, k.d - 0.16, mid + du + 0.25, 3.4, k.d, stone, stone, true); k.box(mid - 1.95, 3.4, k.d - 0.22, mid + 1.95, 3.75, k.d, stone); k.box(mid - 1.2, 3.85, k.d - 0.08, mid + 1.2, 4.35, k.d, k.paint('cloth', navy)); M.disc(k.frame('back', mid, 0, 0.1, 0.1).art, 0, 5.2, 0.03, 0.55, 0.42, 0.08, gold, 20); M.disc(k.frame('back', mid, 0, 0.1, 0.1).art, 0, 5.2, 0.05, 0.4, 0, 0.05, k.flat(navy, 0.9), 20);
  flag(k, mid - 2.6, k.d - 0.45, 0xa83038); flag(k, mid + 2.1, k.d - 0.45, navy);
  // The clerk's counter on the left, with a gate at neither end: the clerk is spoken to across it.
  k.claim(3.4, 2.6, 8.6, 5.2); k.box(3.8, 0, 3.4, 8.2, 1.02, 3.95, oak, oak, true); k.box(3.7, 1.02, 3.32, 8.3, 1.09, 4.03, k.paint('panel', 0x44505c, 1.5));
  for (let u = 4; u < 8; u += 1.05) k.box(u, 0.16, 3.37, u + 0.85, 0.86, 3.4, k.paint('wood', 0x6a442c));
  M.papers(s, 4.3, 1.09, 3.5, 0.06); M.papers(s, 7.2, 1.09, 3.55, 0.02); M.deskLamp(s, 7.7, 1.09, 3.75, 0x3a6a4a);
  for (let i = 0; i < 4; i++) { const b = k.frame('left', 3.3 + i * 0.75, 0, 0.7, 0.45); b.box(0, 0, 0, 0.7, 1.6, 0.45, k.paint('steel', 0x8a9086, 1.2)); for (let j = 0; j < 4; j++) b.box(0.2, 0.25 + j * 0.38, 0.45, 0.5, 0.3 + j * 0.38, 0.47, k.flat(0x2c2e30), undefined, false); }
  k.claim(0, 3, 0.6, 6.4);
  // Benches to wait on, a ballot box on the right, the ward map and portraits of those who held the chair.
  for (const v of [2.1, 3.6, 5.1]) { const u0 = k.w - 8.2, u1 = k.w - 5; k.box(u0, 0.4, v, u1, 0.47, v + 0.45, oak, oak, true); k.box(u0, 0.47, v - 0.06, u1, 0.95, v, oak, oak, true); for (const u of [u0, u1 - 0.07]) k.box(u, 0, v, u + 0.07, 0.4, v + 0.45, k.flat(0x3c3430)); k.claim(u0, v - 0.1, u1, v + 0.8); if (k.rng.chance(0.6)) k.person(u0 + 0.5 + k.rng.next() * 2.2, v + 0.22, 'guest', 0, 1, 0.47); }
  k.box(k.w - 3, 0, 3, k.w - 2.2, 0.9, 3.6, oak, oak, true); k.box(k.w - 2.95, 0.9, 3.05, k.w - 2.25, 1.35, 3.55, k.paint('steel', 0x4c6a8a, 1)); k.box(k.w - 2.8, 1.35, 3.26, k.w - 2.4, 1.365, 3.34, k.flat(0x1a1c20)); k.claim(k.w - 3.2, 2.8, k.w - 2, 3.8);
  { const b = k.frame('right', 1.4, 0, 2.4, 0.08); b.box(0, 1, 0, 2.4, 2.7, 0.06, oak, oak, false); b.face(0.12, 1.12, 2.28, 2.58, 0.07, k.paint('poster', 0xd8e4d0)); }
  for (const u of [1.4, 3, k.w - 4.4, k.w - 2.8]) { const a = k.frame('back', u, 0, 0.9, 0.1).art; a.face(0, 2, 0.9, 3.2, 0.03, gold); a.face(0.08, 2.08, 0.82, 3.12, 0.045, k.flat(k.rng.pick([0x3a2c28, 0x28323c, 0x34302a]), 0.8)); M.disc(a, 0.45, 2.75, 0.06, 0.17, 0, 0.06, k.flat(0xc89878, 0.8), 10); a.face(0.2, 2.12, 0.7, 2.52, 0.06, k.flat(0x1c2028, 0.8)); }
  // Tall windows either side of the doors, plants, a guard and somebody with a file.
  for (const u of [3, 6, k.w - 6, k.w - 3]) tall(k, 'front', u, 1.4, 1.3, 3.4);
  for (const [u, v] of [[0.7, 0.7], [k.w - 0.7, 0.7], [mid - 2.6, 0.7], [mid + 2.6, 0.7], [k.w - 0.7, k.d - 0.7]]) { s.lathe(u, v, [[0.2, 0], [0.28, 0.5], [0.24, 0.52], [0, 0.46]], k.flat(0x8a4a34), 8); s.blob(u, 0.95, v, 0.34, 0.5, 0.34, k.flat(0x3c6a40), 1, 0, 8, 5); k.block(u - 0.28, v - 0.28, u + 0.28, v + 0.28, 1.2); }
  k.person(mid + 2.4, 1.3, 'staff', -1, 0); k.person(k.w - 2.6, 4.3, 'worker', 0, -1);
  for (const du of [-6.5, 0, 6.5]) { const u = mid + du; k.light(u, 3.5, k.ceil - 0.05, 1.4); s.tube(u, 4.9, 3.5, u, k.ceil, 3.5, 0.015, gold, 0.015, 4); s.lathe(u, 3.5, [[0.06, 4.55], [0.42, 4.72], [0.46, 4.9], [0.08, 5.02]], k.flat(0xffe8b0, 1), 10); }
};

/** The council chamber: the raised bench the members sit at, the mayor's chair above it, a lectern and rows for the public. */
const chamber: Decorator = k => {
  const mid = k.w / 2, s = k.shape(), oak = k.paint('wood', 0x8a5c3c), dark = k.paint('wood', 0x5a3a28), gold = k.flat(0xd8b458, 1), navy = 0x2c4468, seat = k.paint('cloth', 0x2c4a3a);
  const bench = k.d - 2.9;
  // The dais, and on it a bench that bends round in three runs, with a chair and a microphone for every member.
  k.box(0.6, 0, bench - 0.5, k.w - 0.6, 0.22, k.d, dark, dark, true); k.claim(0.4, bench - 1.2, k.w - 0.4, k.d);
  const places: [number, number][] = [[mid - 4, bench - 0.1], [mid - 2.75, bench + 0.3], [mid - 1.45, bench + 0.55], [mid + 1.45, bench + 0.55], [mid + 2.75, bench + 0.3], [mid + 4, bench - 0.1]];
  for (const [u, v] of places) {
    k.box(u - 0.6, 0.22, v, u + 0.6, 1.05, v + 0.3, oak, oak, true); k.box(u - 0.65, 1.05, v - 0.06, u + 0.65, 1.11, v + 0.36, dark); k.box(u - 0.38, 0.4, v - 0.02, u + 0.38, 0.86, v, dark);
    k.box(u - 0.28, 0.62, v + 0.55, u + 0.28, 0.7, v + 1.05, seat); k.box(u - 0.28, 0.7, v + 0.98, u + 0.28, 1.55, v + 1.08, seat);
    s.tube(u + 0.18, 1.11, v + 0.14, u + 0.18, 1.34, v + 0.2, 0.012, k.flat(0x1c1e22), 0.012, 4); s.blob(u + 0.18, 1.36, v + 0.2, 0.03, 0.04, 0.03, k.flat(0x1c1e22), 1, 0, 6, 4); M.papers(s, u - 0.3, 1.11, v + 0.04, 0.02);
  }
  k.box(mid - 0.8, 0.22, bench + 0.75, mid + 0.8, 1.45, bench + 1.1, oak, oak, true); k.box(mid - 0.86, 1.45, bench + 0.7, mid + 0.86, 1.52, bench + 1.16, dark);
  k.box(mid - 0.34, 0.9, bench + 1.45, mid + 0.34, 2.15, bench + 1.6, k.paint('cloth', 0x6a2c34)); M.disc(k.frame('back', mid, 0, 0.1, 0.1).art, 0, 3.55, 0.03, 0.95, 0.75, 0.09, gold, 28); M.disc(k.frame('back', mid, 0, 0.1, 0.1).art, 0, 3.55, 0.05, 0.73, 0, 0.05, k.flat(navy, 0.9), 28);
  for (const du of [-1.9, 1.35]) flag(k, mid + du, k.d - 0.4, du < 0 ? 0xa83038 : navy, 0.22);
  k.person(mid, bench + 1.35, 'staff', 0, -1, 0.7);
  // The lectern where the public speaks, the clerk's table below it and a rail that keeps the two sides apart.
  k.box(mid - 0.3, 0, bench - 2, mid + 0.3, 1.15, bench - 1.65, oak, oak, true); k.box(mid - 0.36, 1.15, bench - 2.04, mid + 0.36, 1.2, bench - 1.6, dark);
  for (const [a, b] of [[0.9, mid - 1.1], [mid + 1.1, k.w - 0.9]]) { k.box(a, 0.82, bench - 2.5, b, 0.9, bench - 2.4, dark); for (let u = a; u <= b; u += 0.45) k.box(u, 0, bench - 2.48, u + 0.06, 0.82, bench - 2.42, oak); k.block(a, bench - 2.5, b, bench - 2.4, 0.95); }
  // Seats for the public, either side of the aisle.
  for (let r = 0; r < 3; r++) for (const side of [0, 1]) {
    const v = 2.1 + r * 1.15, u0 = side ? mid + 1.1 : 1, u1 = side ? k.w - 1 : mid - 1.1; if (v + 0.6 > bench - 2.7) continue;
    k.box(u0, 0.4, v, u1, 0.47, v + 0.45, oak, oak, true); k.box(u0, 0.47, v - 0.07, u1, 0.96, v, oak, oak, true); for (const u of [u0 - 0.06, u1]) k.box(u, 0, v - 0.09, u + 0.06, 1, v + 0.47, dark); k.claim(u0, v - 0.1, u1, v + 0.9);
    for (let n = 0; n < 2; n++) if (k.rng.chance(0.35)) k.person(u0 + 0.5 + n * (u1 - u0 - 1), v + 0.22, 'guest', 0, 1, 0.47);
  }
  // Pilasters and tall windows down both sides, and two chandeliers.
  for (const u of [0, k.w - 0.18]) for (const v of [0.3, 3.3, 6.3, k.d - 0.6]) k.box(u, 0, v, u + 0.18, k.ceil, v + 0.35, k.paint('panel', 0xe0d4b8, 2));
  for (const v of [2, 5, 8]) if (v < k.d - 1) { tall(k, 'left', v, 2.2, 1.1, 2.8); tall(k, 'right', v, 2.2, 1.1, 2.8); }
  for (const v of [3, bench - 0.4]) { k.light(mid, v, 4.6, 1.5); s.tube(mid, 4.6, v, mid, k.ceil, v, 0.02, gold, 0.02, 4); for (let i = 0; i < 8; i++) { const t = (i / 8) * Math.PI * 2, u = mid + Math.cos(t) * 0.8, w = v + Math.sin(t) * 0.8; s.tube(mid, 4.7, v, u, 4.55, w, 0.015, gold, 0.015, 4); M.candle(s, u, 4.55, w, 0xfff0c0); } }
};

/** A council member's office in the ward: their desk under the city's flag, chairs for whoever has come to complain, the ward on the wall. */
const ward: Decorator = k => {
  const oak = k.paint('wood', 0x8a5c3c), navy = 0x2c4468, s = k.shape(), gold = k.flat(0xd8b458, 1);
  // The middle of the floor stays clear: that is where the member stands.
  k.claim(k.w / 2 - 0.55, k.d / 2 - 0.55, k.w / 2 + 0.55, k.d / 2 + 0.55);
  const desk = k.against(1.8, 1.5, 1.1, 0.3, ['back', 'left', 'right']); if (desk) { desk.box(0.1, 0.72, 0.7, 1.7, 0.79, 1.4, oak); for (const x of [0.14, 1.26]) desk.box(x, 0, 0.74, x + 0.4, 0.72, 1.36, k.paint('wood', 0x6a442c)); desk.box(0.65, 0.45, 0.12, 1.15, 0.53, 0.58, k.paint('cloth', 0x6a2c34)); desk.box(0.65, 0.53, 0.08, 1.15, 1.25, 0.18, k.paint('cloth', 0x6a2c34)); M.deskLamp(desk.art, 0.35, 0.79, 1.05, 0x3a6a4a); M.papers(desk.art, 0.75, 0.79, 0.85, 0.08); M.papers(desk.art, 1.25, 0.79, 0.9, 0.03); desk.box(0.7, 0.79, 1.28, 1.1, 0.88, 1.38, gold, undefined, false); }
  const poles = k.against(0.7, 0.5, 2.8, 0, ['back', 'left', 'right']); if (poles) { const a = poles.art; a.tube(0.1, 0, 0.25, 0.1, 2.3, 0.25, 0.022, a.flat(0xd0a850, 1), 0.022, 6); a.box(0.12, 1.35, 0.24, 0.62, 2.28, 0.27, a.tex('fabric', navy, 0.5), undefined, false); a.box(0.12, 1.75, 0.23, 0.62, 1.93, 0.28, a.tex('fabric', 0xe8e0cc, 0.5), undefined, false); poles.solid(0, 0, 0.1, 0.25, 2, 0.4); }
  const map = k.against(1.8, 0.07, 2, 0, ['left', 'right', 'back']); if (map) { map.box(0, 0.95, 0, 1.8, 2.25, 0.05, oak, oak, false); map.face(0.08, 1.03, 1.72, 2.17, 0.06, k.paint('poster', 0xd0e0c8)); for (let i = 0; i < 6; i++) M.disc(map.art, 0.3 + k.rng.next() * 1.2, 1.2 + k.rng.next() * 0.8, 0.065, 0.025, 0, 0.065, k.flat(k.rng.pick([0xd04030, 0x3060c0, 0xe0b030]), 1), 6); }
  for (let i = 0; i < 3; i++) { const c = k.against(0.55, 0.55, 0.9, 0.25, ['front', 'left', 'right']); if (!c) break; c.box(0.06, 0.4, 0.06, 0.49, 0.47, 0.49, k.paint('cloth', 0x4c5864)); c.box(0.06, 0.47, 0.02, 0.49, 0.95, 0.09, k.paint('cloth', 0x4c5864)); for (const [x, z] of [[0.08, 0.08], [0.42, 0.08], [0.08, 0.42], [0.42, 0.42]]) c.box(x, 0, z, x + 0.05, 0.4, z + 0.05, k.flat(0x2a2c30), undefined, false); if (i === 0 && k.rng.chance(0.6)) c.sitter(0.27, 0.3, 'guest', 0, 1, 0.47); }
  const file = k.against(1, 0.45, 1.4, 0.2); if (file) { file.box(0, 0, 0, 1, 1.35, 0.45, k.paint('steel', 0x7a8078, 1.2)); for (let j = 0; j < 3; j++) for (const x of [0.12, 0.62]) file.box(x, 0.25 + j * 0.42, 0.45, x + 0.26, 0.3 + j * 0.42, 0.47, k.flat(0x2c2e30), undefined, false); M.papers(file.art, 0.3, 1.35, 0.1, 0.1); }
  k.hang(0.7, 1.4, 2.2, k.paint('poster', 0xf0e8d0), ['left', 'right', 'back'], gold); k.hang(0.55, 1.5, 2.1, k.paint('poster', 0xe8d8c8));
  s.lathe(0.4, 0.4, [[0.16, 0], [0.22, 0.4], [0, 0.36]], k.flat(0x8a4a34), 8); s.blob(0.4, 0.75, 0.4, 0.26, 0.4, 0.26, k.flat(0x3c6a40), 1, 0, 7, 4);
  k.lamp(k.w / 2, k.d / 2, 0.9, 0.4);
};

const turbine: Decorator = k => {
  const s = k.shape(), steel = k.paint('steel', 0x8a9298, 1.6), dark = k.flat(0x2c3034), yellow = k.flat(0xd8a82c), stone = k.paint('panel', 0xb8b0a4, 2), at = [1.2, 8.6];
  // Two turbine halls' worth of machine: a stepped casing, a generator, and the shaft between them.
  for (const u of at) {
    const v = 5.6, L = 6; k.box(u - 0.2, 0, v - 1.2, u + L + 0.2, 0.5, v + 1.2, stone, stone, true); k.claim(u - 0.8, v - 1.9, u + L + 0.8, v + 1.9); const y = 1.55, g = k.paint('steel', 0x4c7a68, 1.6);
    for (const [a, b, r, q] of [[0, 0.5, 0.45, 0.8], [0.5, 1.5, 0.8, 1.05], [1.5, 2.6, 1.05, 0.7]] as const) s.tube(u + a, y, v, u + b, y, v, r, g, q, 14, a === 0); s.tube(u + 2.6, y, v, u + 3.3, y, v, 0.2, steel, 0.2, 8); s.tube(u + 3.3, y, v, u + 5.8, y, v, 1, g, 1, 14, true);
    for (const a of [0.5, 1.5, 2.55, 3.35, 4.5, 5.7]) s.tube(u + a - 0.05, y, v, u + a + 0.05, y, v, a > 3 ? 1.08 : a === 1.5 ? 1.14 : 0.9, dark, a > 3 ? 1.08 : a === 1.5 ? 1.14 : 0.9, 14, true);
    k.box(u + 0.2, 0.5, v - 0.7, u + 2.4, 1.1, v + 0.7, steel, steel, true); k.box(u + 3.4, 0.5, v - 0.9, u + 5.7, 1, v + 0.9, steel, steel, true); k.block(u, v - 0.9, u + L, v + 0.9, 2.4); 
    s.tube(u + 1, 2.4, v, u + 1, 8.4, v, 0.3, k.paint('steel', 0xc8ccd0, 1.6), 0.3, 10); s.tube(u + 1, 8.4, v, u + 1, 8.4, k.d, 0.3, k.paint('steel', 0xc8ccd0, 1.6), 0.3, 10); M.valve(s, u + 1, 3.2, v - 0.32, 0.24);
    for (const [a, b, c, d] of [[u - 0.6, v - 1.7, u + L + 0.6, v - 1.7], [u - 0.6, v + 1.7, u + L + 0.6, v + 1.7]]) { for (const h of [0.55, 1.05]) s.tube(a, h, b, c, h, d, 0.025, yellow, 0.025, 5); for (let i = 0; i <= 5; i++) { const x = a + ((c - a) * i) / 5; s.tube(x, 0, b, x, 1.05, b, 0.025, yellow, 0.025, 5); } k.block(a, b - 0.03, c, b + 0.03, 1.05); }
  }
  // An overhead crane on rails, gauges on the wall, tall windows and hanging lamps.
  for (const v of [0.35, k.d - 0.6]) k.box(0, 8.8, v, k.w, 9.1, v + 0.25, dark); k.box(6.9, 9.1, 0.35, 7.6, 9.6, k.d - 0.35, yellow); s.tube(7.25, 5.4, 5, 7.25, 9.1, 5, 0.02, dark, 0.02, 4); s.block(7.1, 5, 4.85, 7.4, 5.4, 5.15, yellow);
  for (let i = 0; i < 4; i++) { const u = 1.8 + i * 3.9, a = k.frame('back', u, 0, 1.6, 0.1).art; a.face(-0.1, 3.4, 1.7, 7.7, 0.02, k.flat(0x3c4044)); for (let p = 0; p < 3; p++) for (let q = 0; q < 6; q++) a.face(p * 0.54, 3.5 + q * 0.69, p * 0.54 + 0.5, 4.13 + q * 0.69, 0.04, k.flat((i + p + q) % 5 ? 0xb8ccd4 : 0x8aa0ac, 1)); }
  for (const u of [3, 7.2, 11.4]) for (const v of [2.6, 8.2]) if (u < k.w - 0.5) { k.light(u, v, k.ceil - 0.05, 1.3); s.tube(u, 7.4, v, u, k.ceil, v, 0.015, dark, 0.015, 3); s.lathe(u, v, [[0.42, 6.9], [0.1, 7.3], [0.05, 7.4]], dark, 8); k.box(u - 0.2, 6.92, v - 0.2, u + 0.2, 6.96, v + 0.2, k.flat(0xfff0c8, 1)); }
  const desk = k.against(2.4, 0.8, 2, 0.7, ['left', 'front']); if (desk) { desk.box(0, 0, 0, 2.4, 2, 0.45, k.paint('steel', 0x6c8078, 1.4)); for (let i = 0; i < 6; i++) { M.disc(desk.art, 0.25 + i * 0.38, 1.6, 0.46, 0.13, 0, 0.46, k.flat(0xf0ecd8, 1), 10); desk.face(0.16 + i * 0.38, 1.05, 0.34 + i * 0.38, 1.2, 0.46, k.flat(i % 3 ? 0x60d070 : 0xe05040, 1)); } desk.person(1.2, 0.8, 'worker', true); }
  for (let i = 0; i < 4; i++) { const b = k.against(0.6, 0.6, 0.9, 0.3); if (b) { M.drum(b.art, 0.3, 0.3, k.rng.pick([0x3a6a9a, 0xb84030, 0x606468])); b.solid(0.02, 0, 0.02, 0.58, 0.88, 0.58); } }
  const w = k.middle(0.6, 0.6, 0.8); if (w) w.person(0.3, 0.3, 'worker');
};

const clockroom: Decorator = k => {
  // The four faces glow through from the street side. Only the ones on a wall of this room are seen.
  const face = (side: Side, x: number) => { const a = k.frame(side, x - 2, 0, 4, 0.1).art, c = k.flat(0x2a2624); M.disc(a, 2, 4.4, 0.02, 1.95, 0, 0.02, k.flat(0xfff2c8, 1), 24); M.disc(a, 2, 4.4, 0.02, 2.1, 1.92, 0.12, c, 24); for (let i = 0; i < 12; i++) { const t = (i / 12) * Math.PI * 2; a.tube(2 + Math.sin(t) * 1.45, 4.4 + Math.cos(t) * 1.45, 0.06, 2 + Math.sin(t) * 1.8, 4.4 + Math.cos(t) * 1.8, 0.06, 0.05, c, 0.05, 3); } a.tube(2, 4.4, 0.08, 1.75, 5.9, 0.08, 0.06, c, 0.03, 4); a.tube(2, 4.4, 0.08, 1.05, 4.8, 0.08, 0.08, c, 0.04, 4); a.tube(2, 4.4, 0, 2, 4.4, 0.9, 0.06, k.flat(0xc09040), 0.06, 6); };
  k.light(k.w / 2, k.d / 2, k.ceil - 0.05, 1.3); if (k.room.v0 < 1) { face('front', k.w / 2); return; }
  face('right', k.d / 2); face('back', k.w / 2);
  const s = k.shape(), iron = k.flat(0x34383c), brass = k.flat(0xd0a04c), oak = k.paint('wood', 0x7a5a40), u = k.w / 2, v = 2.5;
  // The movement on its frame: toothed wheels, a drum for the weight, and the pendulum.
  k.claim(u - 1.2, v - 0.7, u + 1.2, v + 0.7); for (const a of [-0.95, 0.85]) for (const b of [-0.45, 0.35]) k.box(u + a, 0, v + b, u + a + 0.1, 2.1, v + b + 0.1, iron, iron); k.box(u - 1, 0.7, v - 0.5, u + 1, 0.82, v + 0.5, oak, oak, true); k.box(u - 1, 0, v - 0.5, u + 1, 0.12, v + 0.5, oak, oak, true); k.box(u - 1, 2.05, v - 0.5, u + 1, 2.15, v + 0.5, iron);
  const wheel = (x: number, y: number, z: number, r: number, n: number) => { s.tube(x, y, z - 0.03, x, y, z + 0.03, r, brass, r, 14, true); for (let i = 0; i < n; i++) { const t = (i / n) * Math.PI * 2; s.tube(x + Math.cos(t) * r * 0.95, y + Math.sin(t) * r * 0.95, z, x + Math.cos(t) * (r + 0.06), y + Math.sin(t) * (r + 0.06), z, 0.03, brass, 0.02, 3); } };
  wheel(u - 0.35, 1.45, v - 0.25, 0.5, 20); wheel(u + 0.4, 1.5, v - 0.18, 0.28, 12); wheel(u + 0.45, 1.2, v + 0.12, 0.4, 16); s.tube(u - 0.5, 1.35, v - 0.4, u - 0.5, 1.35, v + 0.4, 0.2, iron, 0.2, 10, true);
  s.tube(u, 2.05, v + 0.42, u, 0.35, v + 0.42, 0.02, iron, 0.02, 4); M.disc(s, u, 0.35, v + 0.42, 0.2, 0, 0.45 + v, brass, 12); s.tube(u, 2.15, v, u, 4.4, v, 0.05, iron, 0.05, 6);
  // The bell hangs above, from two beams.
  for (const z of [v - 0.5, v + 0.5]) k.box(0, 6, z - 0.1, k.w, 6.2, z + 0.1, oak); s.lathe(u, v, [[0.62, 4.75], [0.5, 4.95], [0.38, 5.4], [0.3, 5.7], [0.08, 5.85], [0.06, 6.1]], k.flat(0xb08a4c), 14);
  const b = k.against(1.1, 0.5, 0.9, 0.4, ['left', 'front', 'back']); if (b) { b.box(0, 0.75, 0, 1.1, 0.82, 0.5, oak); for (const x of [0.02, 1]) b.box(x, 0, 0.02, x + 0.08, 0.75, 0.48, oak); M.deskLamp(b.art, 0.2, 0.82, 0.2, 0x3a6a4a); M.papers(b.art, 0.6, 0.82, 0.1, 0.03); }
};

const lighthouse: Decorator = k => {
  const s = k.shape(), white = k.flat(0xd8d4c8), oak = k.paint('wood', 0xa07850), mid = k.w / 2;
  // The ladder on the far wall, through a hatch.
  for (const u of [-0.25, 0.25]) s.tube(mid + u, 0, k.d - 0.22, mid + u, k.ceil, k.d - 0.12, 0.025, white, 0.025, 6); for (let i = 1; i < 9; i++) s.tube(mid - 0.25, i * 0.28, k.d - 0.21, mid + 0.25, i * 0.28, k.d - 0.21, 0.018, white, 0.018, 5); k.box(mid - 0.42, k.ceil - 0.03, k.d - 0.75, mid + 0.42, k.ceil, k.d - 0.02, k.flat(0x1a1c20)); k.claim(mid - 0.5, k.d - 1.1, mid + 0.5, k.d);
  const d = k.against(0.9, 0.5, 0.9, 0.2, ['left', 'right']); if (d) { d.box(0, 0.7, 0, 0.9, 0.76, 0.5, oak); for (const x of [0.02, 0.8]) d.box(x, 0, 0.03, x + 0.07, 0.7, 0.47, oak); M.deskLamp(d.art, 0.15, 0.76, 0.18, 0xb83c30); M.papers(d.art, 0.45, 0.76, 0.1, 0.02); }
  const c = k.against(0.6, 0.36, 1.8, 0.1, ['right', 'left']); if (c) { M.shelving(c.art, 0.6, 0.34, 1.7, 4, 0x8a9094); c.solid(0, 0, 0, 0.6, 1.7, 0.34); for (let i = 0; i < 4; i++) M.bottle(c.art, 0.1 + i * 0.12, 0.645, 0.17, 0x8a5a2c); }
  k.lamp(mid, k.d * 0.4, 0.3, 0.3); k.hang(0.6, 1.3, 1.75, k.paint('poster', 0xe8f0f4), ['left', 'right'], oak);
};

export const LANDMARKS: Partial<Record<RoomKind, Decorator>> = { rotunda, chamber, ward, nave, turbine, clockroom, lighthouse };
