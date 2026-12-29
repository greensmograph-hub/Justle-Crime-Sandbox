import type { GameKind } from '../sim/data';
import * as M from './models';
import type { Shape } from './shape';

/** Where somebody sits or stands at a table, in the piece's own frame: x along its front, z from its back. dx and dz are the way they face, and seat is its height, or 0 on their feet. */
export interface Place { x: number; z: number; dx: number; dz: number; seat: number; /** Height of what they stand on. */ y?: number }
const at = (x: number, z: number, dx: number, dz: number, seat = 0): Place => ({ x, z, dx, dz, seat });
export const PLACES: Record<GameKind, { players: Place[]; dealer?: Place }> = {
  cardtable: { players: [at(1.05, 1.82, 0, -1, 0.48), at(1.05, 0.28, 0, 1, 0.48), at(0.28, 1.05, 1, 0, 0.48), at(1.82, 1.05, -1, 0, 0.48)] },
  slots: { players: [at(0.375, 0.95, 0, -1, 0.6)] },
  blackjack: { players: [at(0.3, 1.32, 0.6, -0.8, 0.66), at(0.83, 1.62, 0.15, -1, 0.66), at(1.37, 1.62, -0.15, -1, 0.66), at(1.9, 1.32, -0.6, -0.8, 0.66)], dealer: at(1.1, 0.25, 0, 1) },
  roulette: { players: [at(0.95, 1.82, 0, -1), at(1.5, 1.82, 0, -1), at(2.05, 1.82, 0, -1), at(1.5, 0.28, 0, 1), at(2.2, 0.28, 0, 1)], dealer: at(0.6, 0.27, 0, 1) },
  dicetable: { players: [at(0.55, 1.82, 0, -1), at(1.05, 1.82, 0, -1), at(1.55, 1.82, 0, -1), at(2.05, 1.82, 0, -1), at(0.55, 0.28, 0, 1), at(2.05, 0.28, 0, 1)], dealer: at(1.3, 0.27, 0, 1) },
  bookdesk: { players: [at(0.5, 1.2, 0, -1), at(1.2, 1.2, 0, -1)], dealer: at(0.85, 0.3, 0, 1) },
};
/** Where the bartender of a house bar stands. */
export const BARTENDER: Place = at(1.2, 0.5, 0, 1);
const CHIPS = [0xd03a34, 0x3868c8, 0x2f9a58, 0xf0ece0, 0x26262a], FELT = 0x2a7a4e;

/** A few chips in a pile (under 40 triangles). */
function chips(a: Shape, x: number, y: number, z: number, n: number, color: number) { a.lathe(x, z, [[0.022, y], [0.022, y + n * 0.007], [0, y + n * 0.007]], [a.flat(CHIPS[color % 5]), a.flat(M.shade(CHIPS[color % 5], 1.25))], 7); }
function card(a: Shape, x: number, y: number, z: number, turn: number, up = false) { const c = a.at(x, y, z, turn), p = a.flat(up ? 0xf8f4ea : 0xa03038); c.quad([-0.03, 0.002, 0.044], [0.03, 0.002, 0.044], [0.03, 0.002, -0.044], [-0.03, 0.002, -0.044], p); if (up) c.quad([-0.012, 0.003, 0.014], [0.012, 0.003, 0.014], [0.012, 0.003, -0.014], [-0.012, 0.003, -0.014], a.flat(turn > 0 ? 0xc02a30 : 0x202024)); }
/** Half a table top with a straight dealer's side: a fan of `n` slices, flat, with a padded rim. */
function fan(a: Shape, cx: number, cz: number, rx: number, rz: number, y: number, felt: number, n = 10) {
  const p = a.tex('fabric', felt, 0.5), rim = a.flat(0x4a2a1c), P = (t: number, k: number, h: number): [number, number, number] => [cx - Math.cos(t) * rx * k, h, cz + Math.sin(t) * rz * k];
  for (let i = 0; i < n; i++) { const s = (i / n) * Math.PI, e = ((i + 1) / n) * Math.PI; a.quad([cx, y, cz], P(s, 0.92, y), P(e, 0.92, y), [cx, y, cz], p); a.quad(P(s, 0.92, y), P(s, 0.96, y + 0.035), P(e, 0.96, y + 0.035), P(e, 0.92, y), rim); a.quad(P(s, 1, y - 0.07), P(e, 1, y - 0.07), P(e, 0.96, y + 0.035), P(s, 0.96, y + 0.035), rim); a.quad(P(s, 0.8, y - 0.22), P(e, 0.8, y - 0.22), P(e, 1, y - 0.07), P(s, 1, y - 0.07), a.flat(0x2e1a12)); }
  a.quad([cx + rx, y - 0.07, cz], [cx - rx, y - 0.07, cz], [cx - rx, y + 0.01, cz], [cx + rx, y + 0.01, cz], rim);
}

/** The bar of a gambling house: a shelf of bottles on the wall side, the bartender's gap, and a counter with glasses. */
export function houseBar(a: Shape, tier: 1 | 2 | 3 = 2) {
  if (tier !== 2) for (const x of [0.053, 2.25]) a.box(x, 0.056, 1.089, x + 0.095, 1.03, 1.192, a.flat(tier === 3 ? 0xe0af4c : 0x805438));
  const wood = a.tex('grain', 0x6a4030, 1), top = a.tex('grain', tier === 1 ? 0xca9760 : tier === 3 ? 0x432224 : 0x8a5840, 1), dark = a.flat(0x221e28), brass = a.flat(0xd8a83c);
  a.block(0, 0, 0, 2.4, 0.9, 0.24, dark, wood, 0.015); a.face(0.04, 0.96, 2.36, 1.9, 0.03, a.flat(0x3a2a48, 0.9)); for (const y of [1.3, 1.62]) a.block(0.04, y, 0.02, 2.36, y + 0.03, 0.2, wood, wood, 0.006);
  for (let i = 0; i < 12; i++) { const x = 0.22 + (i % 6) * 0.39, y = i < 6 ? 0.9 : 1.33, h = 0.23 + (i % 3) * 0.025; a.lathe(x, 0.11, [[0.045, y], [0.045, y + h * 0.6], [0.015, y + h * 0.78], [0.015, y + h]], a.flat([0x2f6a3c, 0xb87830, 0xd0e0e0, 0x7a2a20, 0x3050a0][(i * 7) % 5]), 4); }
  a.block(0, 0, 0.78, 2.4, 1.03, 1.14, dark, undefined, 0.02); a.block(-0.02, 1.03, 0.72, 2.42, 1.09, 1.24, wood, top, 0.02); for (let i = 0; i < 4; i++) M.panelled(a, 0.05 + i * 0.59, 0.16, 0.6 + i * 0.59, 0.9, 1.142, 0.015, 0.06, wood);
  if (tier === 3) a.box(0.148, 0.936, 1.12, 2.25, 1.006, 1.185, brass);
  if (tier !== 2) for (const x of [0.1, 2.3]) a.tube(x, 0.2, 1.141, x, 0.2, 1.24, 0.025, brass, 0.025, 5);
  a.tube(0.05, 0.2, 1.24, 2.35, 0.2, 1.24, 0.02, brass, 0.02, 6); for (let i = 0; i < 5; i++) a.lathe(0.3 + i * 0.43, 1.06 - (i % 2) * 0.12, [[0.026, 1.09], [0.034, 1.2], [0, 1.17]], a.flat(0xe0a840, 0.9), 5);
  M.bottle(a, 1.95, 1.09, 0.9, 0x7a4a1c, 0xf0e4c0, 0.28);
}

/** The tables and machines of a gambling house. Up to 1,300 triangles each with their seats. */
export function gaming(a: Shape, kind: GameKind, tier: 1 | 2 | 3 = 2) {
  const cheap = tier === 1, pro = tier === 3;
  const felt = cheap ? 0x7f8944 : pro ? 0x19596b : FELT;
  const wood = a.tex('grain', cheap ? 0xc3915a : pro ? 0x42241f : 0x7a4a30, 1), dark = a.flat(0x26222a), chrome = a.flat(0xc8ccd0), gold = a.flat(0xd8a83c), seats = PLACES[kind].players;
  switch (kind) {
    case 'cardtable': {
      const c = 1.05, y = 0.75; a.lathe(c, c, [[0.32, 0], [0.3, 0.05], [0.09, 0.1], [pro ? 0.225 : 0.08, 0.6], [0.3, 0.68]], wood, cheap ? 4 : 8); a.lathe(c, c, [[0.6, 0.67], [0.66, 0.72], [0.66, 0.77], [0.61, 0.78], [0.58, y], [0, y]], [wood, wood, a.flat(pro ? 0xc8964b : cheap ? 0x82512b : 0x3a2218), a.flat(pro ? 0xc8964b : cheap ? 0x82512b : 0x3a2218), a.tex('fabric', felt, 0.5)], 14);
      for (const s of seats) { const t = Math.atan2(s.dx, s.dz); M.woodChair(a.at(s.x - Math.cos(t) * 0.22 - Math.sin(t) * 0.22, 0, s.z + Math.sin(t) * 0.22 - Math.cos(t) * 0.22, t), wood, a.tex('fabric', 0x8a3030, 0.4)); const x = c - s.dx * 0.42, z = c - s.dz * 0.42; card(a, x - 0.035, y, z, t + 0.15); card(a, x + 0.03, y + 0.001, z, t - 0.12); chips(a, x + s.dz * 0.14 + 0.02, y, z + s.dx * 0.14, 5, Math.round(s.x * 3)); chips(a, x + s.dz * 0.19, y, z + s.dx * 0.19, 3, 3); }
      for (let i = 0; i < 5; i++) { chips(a, c + Math.cos(i * 1.9) * 0.07, y, c + 0.02 + Math.sin(i * 1.9) * 0.06, 2 + i, i); card(a, c - 0.15 + i * 0.075, y, c - 0.13, i % 2 ? 0.05 : -0.04, true); }
      M.bottle(a, 1.38, y, 0.76, 0x7a4a1c, 0xf0e4c0, 0.26); a.lathe(0.72, 1.36, [[0.045, y], [0.05, y + 0.02], [0.02, y + 0.012]], a.flat(0x9ab0b8), 7); break;
    }
    case 'slots': {
      const b = a.flat(cheap ? 0xa96e3c : pro ? 0x232c38 : 0xb02a38), l = a.flat(0xffd860, 1); a.block(0.04, 0, 0, 0.71, 0.62, 0.42, a.flat(0x3a2430), undefined, 0.02); a.block(0.02, 0.62, 0, 0.73, 1.38, 0.38, b, undefined, 0.03); a.block(0.06, 1.38, 0.03, 0.69, cheap ? 1.675 : 1.7, pro ? 0.403 : 0.36, gold, undefined, 0.05); a.face(0.1, 1.42, 0.65, 1.64, pro ? 0.418 : 0.364, a.flat(0xff5a40, 1)); for (let i = 0; i < 6; i++) a.face(0.13 + i * 0.085, 1.5, 0.175 + i * 0.085, 1.56, pro ? 0.43 : 0.368, l);
      a.quad([0.06, 0.62, 0.52], [0.69, 0.62, 0.52], [0.69, 0.76, 0.385], [0.06, 0.76, 0.385], chrome); a.block(0.05, 0.54, 0.38, 0.7, 0.62, 0.54, dark, undefined, 0.012); for (let i = 0; i < 4; i++) a.box(0.14 + i * 0.13, 0.66, 0.44, 0.22 + i * 0.13, 0.69, 0.49, a.flat([0xffd040, 0xff5040, 0x50e080, 0x50a0ff][i], 1));
      a.block(0.09, 0.84, 0.36, 0.66, 1.18, 0.395, gold, undefined, 0.012); for (let i = 0; i < 3; i++) { const x = 0.125 + i * 0.175; a.face(x, 0.88, x + 0.15, 1.14, 0.398, a.flat(0xfaf6ea, 1)); a.face(x + 0.045, 0.965, x + 0.105, 1.055, 0.401, a.flat([0xd02a30, 0xe0a020, 0xd02a30][i], 1)); a.face(x + 0.05, 1.09, x + 0.1, 1.13, 0.401, a.flat([0x3060c0, 0xd02a30, 0x30a050][i], 1)); a.face(x + 0.05, 0.89, x + 0.1, 0.93, 0.401, a.flat([0x30a050, 0x7030a0, 0xe0a020][i], 1)); }
      a.face(0.11, 1.008, 0.64, 1.014, 0.404, a.flat(0xff3030, 1)); a.tube(0.73, 0.9, 0.2, 0.77, 0.9, 0.2, 0.03, chrome, 0.03, 7, true); a.tube(0.765, 0.9, 0.2, 0.765, 1.24, 0.24, 0.012, chrome, 0.012, 5); a.blob(0.765, 1.27, 0.245, 0.035, 0.035, 0.035, a.flat(0xd02028), 1, 0, 7, 4);
      M.stool(a, seats[0].x, seats[0].z, 0.6, 0x8a2a34); break;
    }
    case 'blackjack': {
      const y = 0.92, cz = 0.52; fan(a, 1.1, cz, 1.05, 0.82, y, felt); if (tier === 2) a.block(0.75, 0, 0.56, 1.45, y - 0.2, 0.86, wood, undefined, 0.02);
      else a.loft([0.68, 0.54, 1.52, 0.91], 0, [pro ? 0.59 : 0.9, 0.55, pro ? 1.61 : 1.3, 0.88], y - 0.2, wood);
      a.box(0.6, 0, 0.5, 1.6, 0.05, 0.95, dark);
      a.block(0.8, y, cz + 0.02, 1.4, y + 0.03, cz + 0.13, dark, undefined, 0.006); for (let i = 0; i < 6; i++) a.tube(0.86 + i * 0.095, y + 0.035, cz + 0.03, 0.86 + i * 0.095, y + 0.035, cz + 0.12, 0.024, a.flat(CHIPS[i % 5]), 0.024, 6); a.block(1.55, y, cz + 0.06, 1.68, y + 0.09, cz + 0.27, a.flat(0x18181c), undefined, 0.01); card(a, 1.04, y, cz + 0.22, 0.04, true); card(a, 1.12, y, cz + 0.22, -0.04);
      for (const [i, s] of seats.entries()) { M.stool(a, s.x, s.z, 0.66, 0x7a2430); const x = 1.1 + (s.x - 1.1) * 0.62, z = cz + (s.z - cz) * 0.48; card(a, x - 0.03, y, z, 0.1, true); card(a, x + 0.02, y + 0.001, z - 0.02, -0.1, true); chips(a, x, y, z + 0.1, 3 + i, i); chips(a, x + 0.06, y, z + 0.11, 5 - i, i + 2); } break;
    }
    case 'roulette': {
      const y = 0.88, x = 0.6, z = 1.05, f = a.tex('fabric', felt, 0.5); a.block(0.05, y - 0.16, 0.55, 2.45, y - 0.03, 1.55, wood, undefined, 0.03); a.block(0.08, y - 0.03, 0.58, 2.42, y, 1.52, a.flat(pro ? 0xc8964b : cheap ? 0x82512b : 0x3a2218), f, 0.02); for (const px of [0.25, 2.1]) a.block(px, 0, 0.8, px + (cheap ? 0.117 : pro ? 0.31 : 0.2), y - 0.16, 1.3, wood, undefined, 0.02);
      // The wheel: a wooden bowl, a ring of red and black pockets, and the turret.
      a.lathe(x, z, [[0.42, y], [0.42, y + 0.07], [0.38, y + 0.08], [0.31, y + 0.035]], [wood, a.flat(0x8a5a38), a.tex('grain', 0xa86a40, 0.8)], 16); const N = 18; for (let i = 0; i < N; i++) { const s = (i / N) * Math.PI * 2, e = ((i + 1) / N) * Math.PI * 2, P = (t: number, r: number, h: number): [number, number, number] => [x + Math.cos(t) * r, h, z - Math.sin(t) * r]; a.quad(P(s, 0.2, y + 0.022), P(s, 0.31, y + 0.035), P(e, 0.31, y + 0.035), P(e, 0.2, y + 0.022), a.flat(i ? (i % 2 ? 0xc02a30 : 0x1c1c20) : 0x2f9a58)); }
      a.lathe(x, z, [[0.2, y + 0.022], [0.05, y + 0.05], [0.03, y + 0.1], [0.035, y + 0.115], [0, y + 0.13]], [a.tex('grain', 0x8a5030, 0.6), gold], 10); a.blob(x + 0.24, y + 0.042, z + 0.08, 0.011, 0.011, 0.011, a.flat(0xffffff), 1, 0, 5, 3);
      for (let i = 0; i < 12; i++) for (let j = 0; j < 3; j++) { const px = 1.16 + i * 0.095, pz = 0.78 + j * 0.13; a.quad([px, y + 0.002, pz + 0.12], [px + 0.085, y + 0.002, pz + 0.12], [px + 0.085, y + 0.002, pz], [px, y + 0.002, pz], a.flat((i + j) % 2 ? 0xc02a30 : 0x1c1c20)); }
      for (let i = 0; i < 4; i++) a.quad([1.16 + i * 0.285, y + 0.002, 1.33], [1.43 + i * 0.285, y + 0.002, 1.33], [1.43 + i * 0.285, y + 0.002, 1.2], [1.16 + i * 0.285, y + 0.002, 1.2], a.flat(i % 2 ? 0x1c1c20 : 0x236a44)); for (let i = 0; i < 9; i++) chips(a, 1.2 + ((i * 37) % 23) * 0.047, y + 0.002, 0.84 + (i % 4) * 0.13, 2 + (i % 4), i); for (let i = 0; i < 5; i++) chips(a, 1.06, y, 0.8 + i * 0.055, 9, i); break;
    }
    case 'dicetable': {
      // A deep felt tub with a padded rail, the two dice mid-throw, the stickman's stick and stacks along the rail.
      const y = 0.82, f = a.tex('fabric', felt, 0.5), rail = a.flat(pro ? 0xc8964b : cheap ? 0x82512b : 0x3a2218); for (const px of [0.4, 2.0]) a.block(px, 0, 0.8, px + (cheap ? 0.117 : pro ? 0.31 : 0.2), y - 0.14, 1.3, wood, undefined, 0.02);
      a.block(0.25, y - 0.14, 0.55, 2.35, y, 1.55, wood, f, 0.02); for (const [x0, z0, x1, z1] of [[0.25, 0.55, 2.35, 0.67], [0.25, 1.43, 2.35, 1.55], [0.25, 0.67, 0.37, 1.43], [2.23, 0.67, 2.35, 1.43]]) a.block(x0, y, z0, x1, y + 0.13, z1, wood, rail, 0.025);
      const line = a.flat(0xe8ecd8); for (const [x0, z0, x1, z1] of [[0.45, 1.3, 2.15, 1.315], [0.45, 0.78, 2.15, 0.795]]) a.quad([x0, y + 0.002, z1], [x1, y + 0.002, z1], [x1, y + 0.002, z0], [x0, y + 0.002, z0], line);
      for (let i = 0; i < 6; i++) { const x = 0.7 + i * 0.22; a.quad([x, y + 0.002, 0.97], [x + 0.17, y + 0.002, 0.97], [x + 0.17, y + 0.002, 0.84], [x, y + 0.002, 0.84], a.flat(i % 2 ? 0xc02a30 : 0x236a44)); }
      for (const [x, z, h] of [[1.72, 1.12, 0.002], [1.83, 1.19, 0.03]]) { a.box(x, y + h, z, x + 0.05, y + h + 0.05, z + 0.05, a.flat(0xd82a30)); a.face(x + 0.018, y + h + 0.018, x + 0.032, y + h + 0.032, z + 0.052, a.flat(0xffffff, 1)); }
      a.tube(1.3, y + 0.14, 0.66, 1.55, y + 0.015, 1.12, 0.01, a.flat(0xc89858), 0.01, 5);
      for (let i = 0; i < 8; i++) chips(a, 0.55 + i * 0.21, y + 0.13, 1.49, 3 + (i % 3), i); for (let i = 0; i < 5; i++) chips(a, 1.05 + i * 0.07, y, 0.72, 8, i); for (let i = 0; i < 6; i++) chips(a, 0.5 + ((i * 37) % 17) * 0.09, y + 0.002, 1.04 + (i % 3) * 0.08, 2 + (i % 3), i); break;
    }
    case 'bookdesk': {
      if (pro) a.box(0.12, 0.038, 0.902, 1.58, 0.093, 0.956, gold);
      if (tier !== 2) for (const x of [0.04, 1.58]) a.box(x, 0.014, 0.832, x + 0.08, 1.006, 0.961, pro ? gold : wood);
      const y = 1.05; a.block(0, 0, 0.62, 1.7, y - 0.05, 0.92, wood, undefined, 0.02); a.block(-0.02, y - 0.05, 0.56, 1.72, y, 0.98, a.flat(pro ? 0xc8964b : cheap ? 0x82512b : 0x3a2218), undefined, 0.015); for (let i = 0; i < 3; i++) M.panelled(a, 0.06 + i * 0.54, 0.1, 0.54 + i * 0.54, 0.92, 0.922, 0.015, 0.06, a.tex('grain', 0x8a5638, 1));
      for (let i = 0; i < 2; i++) M.phone(a, 0.12 + i * 0.32, y, 0.6, [0xb02a30, 0x2a2a2e][i]); M.papers(a, 0.75, y, 0.62, 0.03, 0.1); M.papers(a, 1.02, y, 0.64, 0.015, -0.15); a.block(1.3, y, 0.6, 1.6, y + 0.1, 0.82, a.flat(0x3a5a48), undefined, 0.01); for (let i = 0; i < 3; i++) a.box(0.8 + i * 0.03, y + 0.03, 0.86, 0.95 + i * 0.03, y + 0.045 + i * 0.012, 0.93, a.flat(0x86b078));
      // Tonight's odds, chalked on a board that stands on the end of the desk.
      a.block(1.14, y, 0.56, 1.68, y + 0.44, 0.595, wood, undefined, 0.01); a.face(1.17, y + 0.03, 1.65, y + 0.41, 0.6, a.flat(0x223c30)); for (let i = 0; i < 4; i++) { a.face(1.2, y + 0.33 - i * 0.085, 1.4 - (i % 2) * 0.05, y + 0.35 - i * 0.085, 0.603, a.flat(0xe8ecd8)); a.face(1.5, y + 0.33 - i * 0.085, 1.6, y + 0.35 - i * 0.085, 0.603, a.flat(i % 2 ? 0xf0c860 : 0xe8ecd8)); } break;
    }
  }
}
