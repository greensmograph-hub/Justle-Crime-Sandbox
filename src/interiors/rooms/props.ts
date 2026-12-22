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
/** Round-the-table seating for two, facing each other along x. Give it 1.7 by 0.7 (56). */
export function table(k: Kit, s: Spot, seat: number, top = 0xffffff, high = false) {
  const h = high ? 1.05 : 0.74, m = s.w / 2, q = s.d / 2, low = high ? 0.7 : 0.45;
  s.box(m - 0.38, h - 0.05, q - 0.35, m + 0.38, h, q + 0.35, k.paint('wood', top)); s.box(m - 0.06, 0, q - 0.06, m + 0.06, h - 0.05, q + 0.06, k.flat(0x2c2a2a));
  for (const x of [0, s.w - 0.4]) { s.box(x, 0, q - 0.2, x + 0.4, low, q + 0.2, k.flat(seat)); if (!high) s.box(x ? s.w - 0.07 : 0, low, q - 0.2, x ? s.w : 0.07, 0.95, q + 0.2, k.flat(seat)); }
  s.face(m - 0.05, h, m + 0.05, h + 0.14, q, k.flat(0xe8c070, 1));
}
/** Somebody on one of the two seats of a `table`. */
export const atTable = (s: Spot, role: Role, n: number, high = false) => { const m = n % 2; s.sitter(m ? s.w - 0.22 : 0.22, s.d / 2, role, m ? -1 : 1, 0, high ? 0.7 : 0.45); };
/** Somebody on one of the two benches of a `booth`. */
export const atBooth = (s: Spot, role: Role, n: number) => { const m = n % 2; s.sitter(m ? s.w - 0.3 : 0.3, s.d * 0.55, role, m ? -1 : 1, 0, 0.45); };
/** A fixed booth: two padded benches and a table. The wall end is z = 0. Give it 1.9 wide (54). */
export function booth(k: Kit, s: Spot, pad: number, top = 0xe8e4dc) {
  const p = k.paint('cloth', pad), q = s.d;
  for (const x of [0, s.w - 0.5]) { s.box(x, 0, 0, x + 0.5, 0.45, q, p); s.box(x ? s.w - 0.12 : 0, 0.45, 0, x ? s.w : 0.12, 1.15, q, p); }
  s.box(0.6, 0.7, 0.05, s.w - 0.6, 0.76, q, k.flat(top)); s.box(s.w / 2 - 0.05, 0, q / 2 - 0.05, s.w / 2 + 0.05, 0.7, q / 2 + 0.05, k.flat(0x8a8c90)); s.face(s.w / 2 - 0.06, 0.76, s.w / 2 + 0.06, 0.94, 0.1, k.flat(0xc83828));
}
/** Give it 0.9 by 0.6 (30). */
export function jukebox(k: Kit, s: Spot) { s.box(0, 0, 0, 0.9, 1.25, 0.55, k.paint('wood', 0xa05a40)); s.box(0.1, 1.25, 0, 0.8, 1.5, 0.5, k.flat(0xf0a050, 1)); s.face(0.12, 0.75, 0.78, 1.2, 0.57, k.paint('covers', 0xffffff, undefined, 1)); s.face(0.12, 0.12, 0.78, 0.65, 0.57, k.paint('awning', 0xc89048)); for (const x of [0.02, 0.8]) s.face(x, 0.1, x + 0.08, 1.2, 0.58, k.flat(0x60e0c0, 1)); }
/** An upright arcade machine. Give it 0.75 by 0.8 (32). */
export function arcade(k: Kit, s: Spot) { const c = k.rng.pick([0x7a2838, 0x28407a, 0x2c2c34, 0x3a6a4a]); s.box(0, 0, 0, 0.75, 0.95, 0.75, k.flat(c)); s.box(0, 0.95, 0, 0.75, 1.85, 0.45, k.flat(c)); s.face(0.08, 1.05, 0.67, 1.5, 0.47, k.flat(0x182030, 1)); s.face(0.05, 1.6, 0.7, 1.82, 0.47, k.flat(k.rng.pick([0xffd040, 0x60e0ff, 0xff6090]), 1)); for (let i = 0; i < 3; i++) { const x = 0.14 + k.rng.next() * 0.4, y = 1.1 + k.rng.next() * 0.3; s.face(x, y, x + 0.08, y + 0.05, 0.49, k.flat([0xff5050, 0x60ff80, 0xffe050][i], 1)); } }
/** A pool table with a lamp hung over it. Give it 2.3 by 1.3 (52). */
export function pool(k: Kit, s: Spot) {
  s.box(0, 0.55, 0, 2.3, 0.85, 1.3, k.paint('wood', 0x8a5038), k.paint('cloth', 0x2f8a58, undefined, 0.9)); for (const x of [0.15, 1.85]) s.box(x, 0, 0.2, x + 0.3, 0.55, 1.1, k.paint('wood', 0x6a3c2c));
  for (let i = 0; i < 5; i++) { const x = 0.3 + k.rng.next() * 1.6, z = 0.25 + k.rng.next() * 0.8; s.face(x, 0.85, x + 0.07, 0.92, z, k.flat([0xf4f0e4, 0xd83a30, 0xe8b830, 0x3050a0, 0x181818][i], 1)); }
  s.box(0.55, k.ceil - 0.85, 0.4, 1.75, k.ceil - 0.65, 0.9, k.flat(0x2f6a48, 0.9), k.flat(0x1c3a2a), false);
}
/** A television on a wall bracket (16). */
export function telly(k: Kit, s: Spot, x = 0, y = 1.75) { s.box(x, y, 0.05, x + 0.75, y + 0.55, 0.5, k.flat(0x26262a), undefined, false); s.face(x + 0.06, y + 0.06, x + 0.69, y + 0.49, 0.52, k.flat(k.rng.pick([0x4a9a60, 0x5a90c8, 0xc89060]), 1)); s.face(x + 0.2, y + 0.12, x + 0.4, y + 0.3, 0.54, k.flat(0xe8e0c8, 1)); }
/** A plant in a tub (34). */
export const plant = (k: Kit, s: Spot | null, h = 1.4) => { if (!s) return; const leaf = k.paint('leaves', 0xffffff, 0.8); s.box(0.12, 0, 0.12, 0.38, 0.38, 0.38, k.flat(0x9a5a40)); s.box(0.06, 0.5, 0.06, 0.44, h - 0.3, 0.44, leaf, undefined, false); s.box(0.15, h - 0.3, 0.12, 0.36, h, 0.36, leaf, undefined, false); s.box(0.22, 0.38, 0.22, 0.28, 0.5, 0.28, k.flat(0x5a4030), undefined, false); };
/** A tall glass-fronted drinks fridge, w metres wide (14 or so). */
export function fridge(k: Kit, s: Spot, brand = 0xc83828) { s.box(0, 0, 0, s.w, 1.95, 0.65, k.flat(0xd8dcdc)); s.face(0.05, 0.15, s.w - 0.05, 1.65, 0.67, k.paint('bottles', 0xd8f0ff, 0.9, 1)); s.face(0.02, 1.68, s.w - 0.02, 1.92, 0.67, k.flat(brand, 1)); for (let x = 0; x <= s.w - 0.05; x += 0.9) s.face(x, 0.1, x + 0.05, 1.68, 0.69, k.flat(0x8a9090)); }
/** Two-sided shelving you can see over (10). */
export const gondola = (k: Kit, s: Spot, tex: 'shelf' | 'covers' = 'shelf', color = 0xffffff, h = 1.35) => s.box(0, 0, 0, s.w, h, s.d, k.paint(tex, color, h), k.flat(0xb8b0a0));
/** A glass display case with something lit inside (14). */
export function showcase(k: Kit, s: Spot, tex: 'covers' | 'shelf' | 'white' = 'covers', color = 0xffffff) { s.box(0, 0, 0, s.w, 1, s.d, k.flat(0x4a4a50), k.flat(0xa8c8d0)); s.face(0.05, 0.4, s.w - 0.05, 0.95, s.d + 0.02, k.paint(tex, color, 1, 1)); s.face(0.02, 0.92, s.w - 0.02, 0.98, s.d + 0.03, k.flat(0xf0fcff, 1)); }
/** A desk with a chunky monitor, and maybe somebody at it. Give it 1.1 by 1.2 (46). */
export function terminal(k: Kit, s: Spot, busy = 0.5) { s.box(0, 0.68, 0, 1.1, 0.74, 0.6, k.paint('wood', 0xd8c8a8)); s.box(0, 0, 0, 1.1, 0.68, 0.08, k.flat(0x8a8c90)); s.box(0.3, 0.74, 0.05, 0.8, 1.16, 0.45, k.flat(0xd8d0b8), undefined, false); s.face(0.36, 0.8, 0.74, 1.1, 0.46, k.flat(k.rng.pick([0x3060b0, 0x20a070, 0x181c28, 0xd0d0e0]), 1)); s.box(0.33, 0, 0.75, 0.77, 0.46, 1.15, k.flat(0x34383e)); maybe(k, s, 0.55, 1.35, busy, 'guest', true); }
/** Two toilet cubicles and a basin, open at the front. Give it 2.9 by 1.4 (118). */
export function toilets(k: Kit, s: Spot) {
  const wall = k.paint('wood', 0x708a80, 1.5), white = k.flat(0xe8e8e0);
  for (const x of [0, 0.95, 1.9]) s.box(x, 0, 0, x + 0.05, 2.05, 1.4, wall);
  for (const x of [0.27, 1.22]) { s.box(x, 0, 0.12, x + 0.42, 0.42, 0.65, white, k.flat(0x8a9a9c)); s.box(x, 0.42, 0, x + 0.42, 0.85, 0.16, white, undefined, false); }
  s.face(0, 0, 2.9, 2.05, 0.02, k.paint('tiles', 0xc0d8d8, 0.8)); s.box(2.1, 0.7, 0, 2.75, 0.85, 0.42, white); s.face(2.1, 1.15, 2.75, 1.85, 0.04, k.flat(0xa8c4d0, 0.9)); s.box(0, 2.05, 1.3, 1.95, 2.25, 1.4, k.flat(0x2a3a3a), undefined, false); s.face(0.8, 2.08, 1.15, 2.22, 1.42, k.flat(0xf0f0e0, 1));
}
