import * as M from '../../render/models';
import type { Kit, Role, Side, Spot } from '../kit';

/** Furniture and fittings shared by shops, bars and clubs. Counts in brackets are triangles. */

/** A piece by its front left corner in the room. `side` is the wall behind it, so 'back' faces the street. `w` runs along that wall. Null when the floor is taken. */
export function put(k: Kit, side: Side, u: number, v: number, w: number, d: number): Spot | null {
  const across = side === 'front' || side === 'back', u1 = u + (across ? w : d), v1 = v + (across ? d : w);
  if (!k.free(u, v, u1, v1)) return null;
  k.claim(u, v, u1, v1);
  return side === 'back' ? k.frame(side, u, k.d - v1, w, d) : side === 'front' ? k.frame(side, u, v, w, d) : side === 'left' ? k.frame(side, v, u, w, d) : k.frame(side, v, k.w - u1, w, d);
}
/** How much more furniture a very wide room needs than an ordinary one. */
export const scaled = (k: Kit) => Math.min(1.7, Math.max(1, k.w / 12));
export interface Zone { u0: number; v0: number; u1: number; v1: number }
/** Even rows of the same thing across part of a room, with walking room between them. Rooms wider than usual get more than `max`. */
export function rows(k: Kit, z: Zone, side: Side, w: number, d: number, gapU: number, gapV: number, f: (s: Spot, i: number) => void, max = 12) {
  const across = side === 'front' || side === 'back', [a, b] = across ? [w, d] : [d, w], nu = Math.floor((z.u1 - z.u0 + gapU) / (a + gapU)), nv = Math.floor((z.v1 - z.v0 + gapV) / (b + gapV));
  const pu = nu > 1 ? (z.u1 - z.u0 - nu * a) / (nu - 1) : 0, pv = nv > 1 ? (z.v1 - z.v0 - nv * b) / (nv - 1) : 0, cu = nu === 1 ? (z.u1 - z.u0 - a) / 2 : 0, cv = nv === 1 ? (z.v1 - z.v0 - b) / 2 : 0, most = max * scaled(k);
  let i = 0;
  for (let q = 0; q < nv; q++) for (let p = 0; p < nu && i < most; p++) { const s = put(k, side, z.u0 + cu + p * (a + pu), z.v0 + cv + q * (b + pv), w, d); if (s) f(s, i++); }
  return i;
}
/** Somebody with nothing in particular to do, more or less often. */
export const maybe = (k: Kit, s: Spot | null, x: number, z: number, chance: number, role: Role = 'guest', toWall = false) => { if (s && k.rng.chance(chance)) s.person(x, z, role, toWall); };
export const posters = (k: Kit, n: number, sides?: Side[]) => { for (let i = 0; i < n; i++) k.hang(0.62, 1.15, 2, k.paint('poster', k.rng.pick([0xf08060, 0x70c0c8, 0xf0c860, 0xb080c8, 0xf0f0e8, 0x90c878])), sides); };
/** A rectangle of glowing tube on a wall (8). */
export function tube(s: Spot, k: Kit, x0: number, y0: number, x1: number, y1: number, color: number, z = 0.05, t = 0.04) { const p = k.flat(color, 1); s.face(x0, y0, x1, y0 + t, z, p); s.face(x0, y1 - t, x1, y1, z, p); s.face(x0, y0, x0 + t, y1, z, p); s.face(x1 - t, y0, x1, y1, z, p); }
/** A bar sign in neon: a cocktail, a star, a pint or an arrow (up to 14). */
export function neon(k: Kit, sides?: Side[]) {
  const [c, d] = k.rng.pick([[0xff4a80, 0x50d0ff], [0xffb040, 0xff4a40], [0x60ff90, 0xffe060], [0xb070ff, 0xff70c0]]), n = k.rng.int(0, 2);
  for (const s of sides ?? k.rng.shuffle<Side>(['left', 'right'])) {
    const len = s === 'left' || s === 'right' ? k.d : k.w; if (len < 3) continue;
    const f = k.frame(s, 1 + k.rng.next() * (len - 2.4), 0, 0.9, 0.05), bar = (x0: number, y0: number, x1: number, y1: number, q: number) => f.face(x0, y0, x1, y1, 0.05, k.flat(q, 1));
    if (n === 0) { bar(0.1, 2.1, 0.8, 2.15, c); bar(0.2, 1.98, 0.7, 2.03, c); bar(0.3, 1.86, 0.6, 1.91, c); bar(0.43, 1.5, 0.47, 1.86, c); bar(0.25, 1.46, 0.65, 1.5, c); bar(0.62, 2.03, 0.7, 2.11, d); }
    else if (n === 1) { tube(f, k, 0.15, 1.5, 0.55, 2.05, c); bar(0.55, 1.62, 0.72, 1.66, c); bar(0.68, 1.62, 0.72, 1.92, c); bar(0.55, 1.88, 0.72, 1.92, c); bar(0.12, 2.05, 0.58, 2.13, d); }
    else { bar(0, 1.75, 0.9, 1.8, d); for (let i = 0; i < 4; i++) bar(0.08 + i * 0.22, 1.86, 0.2 + i * 0.22, 2.1, c); bar(0.05, 1.62, 0.85, 1.65, c); }
    return;
  }
}
/** Round-the-table seating for two, facing each other along x. Give it 1.7 by 0.7 (about 350). */
export function table(k: Kit, s: Spot, seat: number, top = 0xffffff, high = false) {
  const h = high ? 1.05 : 0.74, m = s.w / 2, q = s.d / 2, a = s.art; M.roundTable(a, m, q, 0.36, h, k.paint('wood', top)); s.solid(m - 0.3, 0, q - 0.3, m + 0.3, h, q + 0.3); M.candle(a, m, h, q);
  if (high) for (const x of [0.2, s.w - 0.2]) { M.stool(a, x, q, 0.72, seat); s.solid(x - 0.18, 0, q - 0.18, x + 0.18, 0.72, q + 0.18); }
  else { M.cafeChair(a.at(0, 0, q + 0.2, Math.PI / 2), seat); M.cafeChair(a.at(s.w, 0, q - 0.2, -Math.PI / 2), seat); for (const x of [0, s.w - 0.4]) s.solid(x, 0, q - 0.2, x + 0.4, 0.9, q + 0.2); }
}
/** Somebody on one of the two seats of a `table`. */
export const atTable = (s: Spot, role: Role, n: number, high = false) => { const m = n % 2; s.sitter(m ? s.w - 0.22 : 0.22, s.d / 2, role, m ? -1 : 1, 0, high ? 0.72 : 0.48); };
/** Somebody on one of the two benches of a `booth`. */
export const atBooth = (s: Spot, role: Role, n: number) => { const m = n % 2; s.sitter(m ? s.w - 0.3 : 0.3, s.d * 0.55, role, m ? -1 : 1, 0, 0.45); };
/** A fixed booth: two padded benches and a table. The wall end is z = 0. Give it 1.9 wide (54). */
export function booth(k: Kit, s: Spot, pad: number, top = 0xe8e4dc) {
  const p = k.paint('cloth', pad), q = s.d;
  for (const x of [0, s.w - 0.5]) { s.box(x, 0, 0, x + 0.5, 0.45, q, p); s.box(x ? s.w - 0.12 : 0, 0.45, 0, x ? s.w : 0.12, 1.15, q, p); }
  s.box(0.6, 0.7, 0.05, s.w - 0.6, 0.76, q, k.flat(top)); s.box(s.w / 2 - 0.05, 0, q / 2 - 0.05, s.w / 2 + 0.05, 0.7, q / 2 + 0.05, k.flat(0x8a8c90)); M.bottle(s.art, s.w / 2 - 0.05, 0.76, 0.14, 0xc83828, 0xf0ece0, 0.2); M.bottle(s.art, s.w / 2 + 0.05, 0.76, 0.14, 0xe0a830, 0xe0a830, 0.18);
}
/** Give it 0.9 by 0.6 (30). */
export function jukebox(k: Kit, s: Spot) { M.jukebox(s.art, k.paint('covers', 0xffffff, undefined, 1)); s.solid(0, 0, 0, 0.9, 1.4, 0.53); }
/** An upright arcade machine. Give it 0.75 by 0.8 (32). */
export function arcade(k: Kit, s: Spot) { M.arcade(s.art, k.rng.pick([0x7a2838, 0x28407a, 0x2c2c34, 0x3a6a4a]), 0x182030, k.rng.pick([0xffd040, 0x60e0ff, 0xff6090]), k.rnd); s.solid(0, 0, 0, 0.72, 1.86, 0.75); }
/** A pool table with a lamp hung over it. Give it 2.3 by 1.3 (52). */
export function pool(k: Kit, s: Spot) { M.poolTable(s.art, 2.3, 1.3, 0x8a5038, 0x2f8a58, k.ceil, k.rnd); s.solid(0, 0, 0, 2.3, 0.86, 1.3); }
/** A television on a wall bracket (16). */
export function telly(k: Kit, s: Spot, x = 0, y = 1.75) { s.art.tube(x + 0.38, y + 0.3, 0, x + 0.38, y + 0.1, 0.25, 0.02, k.flat(0x3a3c40)); M.tubeTv(s.art, x, y, 0.08, 0.75, k.flat(k.rng.pick([0x4a9a60, 0x5a90c8, 0xc89060]), 1), 0x26262a); }
/** A plant in a tub (34). */
export const plant = (k: Kit, s: Spot | null, h = 1.4) => { if (!s) return; M.plant(s.art, 0.25, 0.25, h, k.rng.pick([0x9a5a40, 0xd8d4c8, 0x3a3c40]), k.rnd); s.solid(0.08, 0, 0.08, 0.42, 1, 0.42); };
/** A tall glass-fronted drinks fridge, w metres wide (14 or so). */
export function fridge(k: Kit, s: Spot, brand = 0xc83828) { const a = s.art, m = k.flat(0x8a9090); s.box(0, 0, 0, s.w, 1.95, 0.6, k.paint('steel', 0xd8dcdc, 1.2)); s.face(0.05, 0.15, s.w - 0.05, 1.65, 0.61, k.paint('bottles', 0xd8f0ff, 0.9, 1)); a.block(0.01, 1.68, 0.58, s.w - 0.01, 1.93, 0.65, k.flat(brand, 1)); a.block(0, 0.02, 0.58, s.w, 0.13, 0.64, m); for (let x = 0; x <= s.w - 0.05; x += 0.9) { a.block(x, 0.13, 0.6, x + 0.05, 1.68, 0.65, m); if (x + 0.2 < s.w) a.tube(x + 0.1, 0.8, 0.67, x + 0.1, 1.2, 0.67, 0.012, k.flat(0xd0d4d8), 0.012, 5); } }
/** Two-sided shelving you can see over (10). */
export const gondola = (k: Kit, s: Spot, tex: 'shelf' | 'covers' = 'shelf', color = 0xffffff, h = 1.35) => { M.gondola(s.art, s.w, s.d, h, k.paint(tex, color)); s.solid(0, 0, 0, s.w, h, s.d); };
/** A glass display case with something lit inside (14). */
export function showcase(k: Kit, s: Spot, tex: 'covers' | 'shelf' | 'white' = 'covers', color = 0xffffff) { M.showcase(s.art, s.w, s.d, k.paint(tex, color)); s.solid(0, 0, 0, s.w, 1, s.d); }
/** A desk with a chunky monitor, and maybe somebody at it. Give it 1.1 by 1.2 (46). */
export function terminal(k: Kit, s: Spot, busy = 0.5) { const a = s.art; M.table(a, 1.1, 0.6, 0.74, k.paint('wood', 0xd8c8a8), k.flat(0x8a8c90), true); s.solid(0, 0, 0, 1.1, 0.74, 0.6); M.crt(a, 0.34, 0.74, 0.02, k.paint('screen', k.rng.pick([0x80a0ff, 0x80ffc0, 0xffffff]), undefined, 1)); M.keyboard(a, 0.32, 0.74, 0.42); M.mouse(a, 0.8, 0.74, 0.44); M.officeChair(a.at(0.78, 0, 1.2, Math.PI), 0x34383e); s.solid(0.33, 0, 0.75, 0.77, 0.5, 1.18); maybe(k, s, 0.55, 1.35, busy, 'guest', true); }
/** Two toilet cubicles and a basin, open at the front. Give it 2.9 by 1.4 (118). */
export function toilets(k: Kit, s: Spot) {
  const wall = k.paint('wood', 0x708a80, 1.5), white = k.flat(0xe8e8e0);
  for (const x of [0, 0.95, 1.9]) s.box(x, 0, 0, x + 0.05, 2.05, 1.4, wall);
  for (const x of [0.27, 1.22]) { M.toilet(s.art.at(x, 0, 0.02), white); s.solid(x, 0, 0, x + 0.42, 0.42, 0.66); }
  s.face(0, 0, 2.9, 2.05, 0.02, k.paint('tiles', 0xc0d8d8, 0.8)); M.basin(s.art.at(2.12, 0, 0), 0.6, 0.44, white); s.solid(2.1, 0, 0, 2.75, 0.85, 0.42); s.face(2.1, 1.15, 2.75, 1.85, 0.04, k.flat(0xa8c4d0, 0.9)); s.box(0, 2.05, 1.3, 1.95, 2.25, 1.4, k.flat(0x2a3a3a), undefined, false); s.face(0.8, 2.08, 1.15, 2.22, 1.42, k.flat(0xf0f0e0, 1));
}
