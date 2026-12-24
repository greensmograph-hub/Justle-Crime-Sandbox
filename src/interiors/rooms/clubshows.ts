import * as M from '../../render/models';
import type { Shape } from '../../render/shape';
import { BALCONY } from '../../world/interior';
import type { Kit, Side, Spot } from '../kit';
import { gaming, PLACES } from '../../render/gaming';
import type { Guests, Style } from './clublayout';

/**
 * What a club puts on besides a DJ: a live band, a cabaret, or a card room. Each takes the DJ's place at the far end, or
 * under the balcony, and goes with any of the looks.
 */
const DEEP = 2.4;
/** A show is what the room is for, so it may go past the room's share of detail: up to this many triangles on the floor before another piece is started. */
const FULL = 10600;

/** A raised stage against a wall, `len` along it. Returns a spot whose floor is the boards, or null where it won't go. */
function stage(k: Kit, side: 'front' | 'right', len: number, q: Style, h = 0.32): Spot | null {
  const wall = side === 'front' ? k.w : k.d;
  for (let t = 0; t < 24; t++) {
    // From the middle of the wall outward.
    const a = (wall - len) / 2 + (t % 2 ? 1 : -1) * Math.ceil(t / 2) * 0.3;
    if (a < 0 || a + len > wall + 0.001) continue;
    const [u0, v0, u1, v1] = side === 'front' ? [a, 0, a + len, DEEP] : [k.w - DEEP, a, k.w, a + len];
    if (!k.free(u0, v0, u1, v1)) continue;
    k.claim(u0, v0, u1, v1); k.block(u0, v0, u1, v1, 1.2);
    k.box(u0, 0, v0, u1, h, v1, k.flat(0x17141c), k.paint('grain', q.wood));
    const s = k.frame(side, a, 0, len, DEEP);
    s.face(0, h - 0.06, len, h - 0.02, DEEP + 0.008, k.flat(q.trim, 1));
    return k.upstairs(h).frame(side, a, 0, len, DEEP);
  }
  return null;
}

/** A bar of lamps across the front of the stage. */
function rig(k: Kit, s: Spot, q: Style, y: number) {
  s.box(0.05, y, DEEP - 0.14, s.w - 0.05, y + 0.07, DEEP - 0.07, k.paint('metal', 0x6a6c76), undefined, false);
  for (let i = 0; i < 4; i++) { const x = 0.3 + (i * (s.w - 0.6)) / 3; s.art.tube(x, y, DEEP - 0.1, x, y - 0.17, DEEP - 0.24, 0.06, k.flat(0x24262a), 0.09, 6); s.art.tube(x, y - 0.165, DEEP - 0.235, x, y - 0.18, DEEP - 0.25, 0.08, k.flat(q.lights[i % 3], 1), 0.08, 6, true); }
}

/** A guitar slung at the waist of somebody standing at x, z. */
function guitar(k: Kit, a: Shape, x: number, z: number, body: number, long = false) {
  const p = k.flat(body, 0.7), y = 0.98, f = z + 0.2;
  M.disc(a, x + 0.07, y - 0.04, f, 0.17, 0, f + 0.005, p, 10); M.disc(a, x - 0.07, y + 0.05, f - 0.002, 0.12, 0, f + 0.004, p, 10);
  M.disc(a, x + 0.03, y - 0.02, f + 0.008, 0.045, 0, f + 0.01, k.flat(0x141216), 8);
  const tx = x - (long ? 0.55 : 0.45), ty = y + (long ? 0.42 : 0.34);
  a.tube(x - 0.08, y + 0.06, f + 0.01, tx, ty, f + 0.01, 0.022, k.paint('grain', 0x3a241a), 0.018, 4); a.tube(tx, ty, f + 0.01, tx - 0.09, ty + 0.07, f + 0.01, 0.034, k.flat(0xe8e0c8), 0.028, 4);
  a.tube(x + 0.2, y - 0.08, f, x - 0.14, y + 0.46, z + 0.1, 0.012, k.flat(0x1c1a20), 0.012, 3);
}

/** The band: drums at the back, amps, two guitars and somebody singing, with the name of the night behind them. */
function band(k: Kit, s: Spot, q: Style, high: number) {
  const a = s.art, m = s.w / 2, W = s.w;
  s.face(0, 0, W, high - 0.36, 0.02, k.paint('cloth', q.leather, 0.9));
  // The banner: a ring with a bolt through it, and bunting of lit bulbs.
  const y = Math.min(2.05, high - 0.75); M.disc(a, m, y, 0.04, 0.5, 0.42, 0.045, k.flat(q.trim, 1), 18); M.disc(a, m, y, 0.035, 0.42, 0, 0.04, k.flat(0x141218), 18);
  const bolt = k.flat(q.lights[0], 1); a.quad([m - 0.02, y - 0.02, 0.05], [m + 0.12, y - 0.02, 0.05], [m + 0.2, y + 0.38, 0.05], [m + 0.04, y + 0.38, 0.05], bolt); a.quad([m - 0.2, y - 0.38, 0.05], [m - 0.1, y - 0.38, 0.05], [m + 0.1, y + 0.02, 0.05], [m - 0.12, y + 0.02, 0.05], bolt);
  for (let x = 0.2; x < W - 0.1; x += 0.36) s.face(x, high - 0.5 - (Math.round(x / 0.36) % 2) * 0.08, x + 0.07, high - 0.43 - (Math.round(x / 0.36) % 2) * 0.08, 0.05, k.flat(q.lights[Math.round(x / 0.36) % 3], 1));
  M.drumKit(a.at(m - 0.7, 0, 0.1), q.rope);
  s.sitter(m, 0.3, 'guest', 0, 1, 0.5);
  // Stacks behind the two guitars.
  for (const x of [0.12, W - 0.86]) { if (Math.abs(x + 0.37 - m) < 1.1) continue; M.amp(a, x, 0, 0.08); M.amp(a, x, 0.73, 0.08); }
  const left = Math.max(0.55, m - 1.45), right = Math.min(W - 0.55, m + 1.45);
  for (const [x, c, long] of [[left, 0xc02a30, false], [right, 0xe0a020, true]] as const) { s.person(x, 1.45, 'guest'); guitar(k, a, x, 1.45, c, long); }
  s.person(m, 1.8, 'guest'); M.microphone(a, m, 0, 2.05); M.microphone(a, left + 0.05, 0, 1.9);
  // Wedges along the front, leaning back at the players, and leads across the boards.
  const black = k.flat(0x1c1a20), grille = k.paint('cloth', 0x54504a, 0.3);
  for (const x of [m - 1.2, m + 0.6]) { if (x < 0.1 || x + 0.6 > W - 0.1) continue; a.quad([x, 0.26, 2.14], [x + 0.6, 0.26, 2.14], [x + 0.6, 0.04, 1.98], [x, 0.04, 1.98], grille); a.face(x, 0, x + 0.6, 0.26, 2.3, black); a.quad([x, 0.26, 2.3], [x + 0.6, 0.26, 2.3], [x + 0.6, 0.26, 2.14], [x, 0.26, 2.14], black); }
  for (const x of [left, right]) a.tube(x, 0.015, 1.5, x < m ? 0.4 : W - 0.4, 0.015, 0.5, 0.012, black, 0.012, 3);
  // The speakers at the two ends.
  for (const x of [0.02, W - 0.52]) M.speaker(a, x, 1.85, 0.5, 1.15, 0.45);
  rig(k, s, q, high - 0.3);
  k.light(k.w / 2, BALCONY, 2.2, 0.6);
}

/** A desk where somebody works the sound, and a table of the band's shirts and records. */
export function soundAndMerch(k: Kit, q: Style, guests: Guests) {
  const desk = k.against(1.5, 1.3, 1, 0.3, ['back', 'left', 'front']);
  if (desk && k.drawn < FULL) {
    const a = desk.art; desk.box(0.1, 0, 0.6, 1.4, 0.82, 1.2, k.flat(0x1c1a22), k.flat(0x2a2a30));
    a.quad([0.2, 0.96, 0.7], [1.3, 0.96, 0.7], [1.3, 0.84, 1.1], [0.2, 0.84, 1.1], k.flat(0x3a3c44));
    for (let i = 0; i < 9; i++) { const x = 0.26 + i * 0.12, t = 0.2 + ((i * 5) % 7) * 0.09; a.box(x, 0.93 - t * 0.12, 0.7 + t * 0.4, x + 0.035, 0.965 - t * 0.12, 0.74 + t * 0.4, k.flat(i % 4 ? 0xe8e8e0 : 0xd83a30, 0.9)); a.box(x, 0.962, 0.72, x + 0.035, 0.975, 0.75, k.flat(q.lights[i % 3], 1)); }
    desk.person(0.75, 0.3, 'staff');
  }
  const stall = k.against(1.7, 0.9, 2.2, 0.6, ['front', 'left', 'back']);
  if (stall && k.drawn < FULL) {
    stall.box(0.05, 0, 0.3, 1.65, 0.78, 0.85, k.paint('cloth', q.rope, 1), k.paint('grain', q.wood));
    // Shirts pinned up behind, and records stacked on the table.
    for (let i = 0; i < 3; i++) { const x = 0.12 + i * 0.52, c = k.flat([0x1c1a20, 0xe8e4dc, q.rope][i], 0.7); stall.face(x + 0.08, 1.2, x + 0.38, 1.72, 0.03, c); stall.face(x, 1.52, x + 0.46, 1.72, 0.031, c); stall.face(x + 0.16, 1.42, x + 0.3, 1.56, 0.04, k.flat(q.lights[i % 3], 1)); }
    for (let i = 0; i < 5; i++) stall.art.box(0.18 + i * 0.29, 0.78, 0.45, 0.4 + i * 0.29, 0.8 + (i % 3) * 0.025, 0.72, k.flat([0xd83a30, 0x3060b0, 0xe8e0c8, 0x2f9a58, 0xe0a020][i]));
    if (guests(1)) stall.person(0.9, 1.25, 'guest', true);
  }
}

/** Red velvet and gilt: a grand piano, somebody singing in the spotlight, and on a wide stage a double bass. */
function revue(k: Kit, s: Spot, look: string, q: Style, high: number) {
  const a = s.art, W = s.w, velvet = k.paint('cloth', look === 'rave' ? 0x4a2060 : 0x9a1c2c, 0.35), gold = k.flat(0xd8b050, 0.9), top = high - 0.34;
  M.curtain(a, 0.05, W - 0.05, 0.02, top, 0.07, velvet);
  for (const x of [0, W - 0.5]) M.curtain(a, x, x + 0.5, 0.02, top, DEEP - 0.14, velvet);
  // The valance, scalloped, with a gilt rail over it and pillars either side.
  M.curtain(a, 0, W, top - 0.2, top + 0.14, DEEP - 0.1, velvet);
  const n = Math.round(W / 0.55); for (let i = 0; i < n; i++) M.disc(a, ((i + 0.5) * W) / n, top - 0.2, DEEP - 0.08, W / n / 2, 0, DEEP - 0.075, k.flat(look === 'rave' ? 0x3a1850 : 0x7a1422), 10);
  s.box(0, top + 0.14, DEEP - 0.16, W, top + 0.2, DEEP - 0.04, gold, undefined, false);
  for (const x of [0.06, W - 0.06]) a.lathe(x, DEEP - 0.06, [[0.07, 0], [0.07, 0.08], [0.045, 0.14], [0.04, top - 0.1], [0.075, top], [0, top + 0.02]], gold, 8);
  for (let x = 0.3; x < W - 0.2; x += 0.42) { a.lathe(x, DEEP - 0.04, [[0.055, 0], [0.04, 0.06], [0, 0.07]], k.flat(0x2a2228), 6); s.face(x - 0.025, 0.03, x + 0.025, 0.08, DEEP - 0.008, k.flat(0xffe8b0, 1)); }
  // The piano and whoever plays it.
  M.grandPiano(a.at(0.2, 0, 0.45)); M.stool(a, 0.95, 0.2, 0.48, q.seat); s.sitter(0.95, 0.22, 'staff', 0, 1, 0.48);
  // The singer, in a pool of light, under a lamp on the rail.
  const m = Math.max(2.35, W * 0.64);
  a.lathe(m, 1.45, [[0.5, 0.006], [0, 0.008]], k.flat(0xfff0c0, 1), 16); a.lathe(m, 1.45, [[0.62, 0.004], [0.5, 0.006]], k.flat(0xc8a060, 0.8), 16);
  s.person(m, 1.45, 'dancer'); M.microphone(a, m, 0, 1.75);
  a.tube(m, top + 0.14, DEEP - 0.1, m, top - 0.05, DEEP - 0.3, 0.07, k.flat(0x24262a), 0.11, 8); a.tube(m, top - 0.045, DEEP - 0.295, m, top - 0.06, DEEP - 0.31, 0.1, k.flat(0xfff0c0, 1), 0.1, 8, true);
  if (W >= 4.2) {
    const x = W - 0.55, wood = k.paint('grain', 0x8a4a28);
    M.disc(a, x, 0.55, 0.9, 0.32, 0, 0.93, wood, 12); M.disc(a, x, 0.98, 0.9, 0.22, 0, 0.925, wood, 12); a.tube(x, 0.2, 0.93, x, 1.95, 0.93, 0.025, k.flat(0x1c1418), 0.018, 5); a.tube(x, 0, 0.9, x, 0.25, 0.9, 0.01, k.flat(0xb0b4bc), 0.01, 4);
    s.person(x - 0.3, 0.75, 'staff');
  }
  k.light(k.w / 2, BALCONY, 2.2, 0.6);
}

/** A round table under a long cloth, with a lamp on it and chairs on the side away from the stage. */
function supper(k: Kit, u: number, v: number, q: Style, facing: 'right' | 'front', guests: Guests) {
  const s = k.frame('back', u, k.d - v - 1.2, 1.2, 1.2), a = s.art, m = 0.68, cloth = k.paint('cloth', 0xe8e0d0, 0.8);
  a.lathe(m, m, [[0.4, 0.03], [0.34, 0.66], [0.37, 0.74], [0, 0.745]], cloth, 12); s.solid(m - 0.32, 0, m - 0.32, m + 0.32, 0.75, m + 0.32);
  a.lathe(m, m, [[0.06, 0.745], [0.012, 0.77], [0.012, 0.92]], k.flat(0xd8b050, 0.9), 5); a.lathe(m, m, [[0.11, 0.9], [0.06, 1.02], [0, 1.02]], k.flat(q.lights[0], 1), 8);
  M.bottle(a, m + 0.17, 0.745, m + 0.08, 0x2f6a3c, 0xe8e0c8, 0.24);
  // Facing +x for a stage at the far end, +z for one against the street wall.
  const seats: [number, number, number, number, number, number][] = facing === 'right' ? [[0, m + 0.2, Math.PI / 2, 0.22, m, 0], [m - 0.2, 0, 0, m, 0.22, 1]] : [[m - 0.2, 0, 0, m, 0.22, 0], [0, m + 0.2, Math.PI / 2, 0.22, m, 1]];
  for (const [x, z, turn, sx, sz, side] of seats) {
    M.cafeChair(a.at(x, 0, z, turn), q.seat);
    if (guests(1)) { const [dx, dz] = facing === 'right' ? (side ? [0.4, 1] : [1, 0]) : (side ? [1, 0.4] : [0, 1]); s.sitter(sx, sz, 'guest', dx, dz, 0.48); }
  }
}

/** Rows of supper tables spreading back from the stage. */
function house(k: Kit, q: Style, facing: 'right' | 'front', from: number, mid: number, guests: Guests) {
  let n = 0; const max = Math.min(7, Math.round((k.w * k.d) / 26));
  for (let row = 0; row < 3; row++) for (const off of [-0.85, 0.85, -2.55, 2.55]) {
    if (n >= max || k.drawn >= FULL) return;
    const u = facing === 'right' ? from - 1.5 - row * 1.75 : mid + off - 0.6, v = facing === 'right' ? mid + off - 0.6 : from + row * 1.75;
    if (!k.free(u - 0.25, v - 0.25, u + 1.45, v + 1.45)) continue;
    k.claim(u, v, u + 1.2, v + 1.2); supper(k, u, v, q, facing, guests); n++;
  }
}

/** A hoop of candles hung from the ceiling. */
function chandelier(k: Kit, u: number, v: number) {
  if (k.drawn >= FULL) return;
  const a = k.shape(), y = Math.min(k.ceil, 3.8) - 0.55, gold = k.flat(0xd8b050, 0.9);
  a.tube(u, y + 0.25, v, u, k.ceil, v, 0.012, gold, 0.012, 4); a.lathe(u, v, [[0.05, y - 0.08], [0.09, y], [0.03, y + 0.1], [0.02, y + 0.25]], gold, 8); a.lathe(u, v, [[0.38, y - 0.02], [0.41, y], [0.38, y + 0.02], [0.35, y], [0.38, y - 0.02]], gold, 12);
  for (let i = 0; i < 6; i++) { const t = (i / 6) * Math.PI * 2, x = u + Math.cos(t) * 0.38, z = v + Math.sin(t) * 0.38; a.tube(u, y + 0.08, v, x, y + 0.02, z, 0.008, gold, 0.008, 3); a.tube(x, y + 0.02, z, x, y + 0.12, z, 0.014, k.flat(0xf4f0e4), 0.014, 4); a.lathe(x, z, [[0.022, y + 0.12], [0.012, y + 0.17], [0, y + 0.19]], k.flat(0xffe8a0, 1), 5); }
}

/** The cashier's cage: a counter with brass bars up to a lit sign, money on the desk and a safe behind. */
function cage(k: Kit, s: Spot, q: Style) {
  const a = s.art, W = s.w, D = 1.5, wood = k.paint('grain', q.wood), brass = k.flat(0xd8b050, 0.9), H = Math.min(k.ceil, 3) - 0.3;
  s.box(0, 0, D - 0.4, W, 1.1, D, wood, k.paint('grain', 0x8a5840));
  for (let i = 0; i < Math.floor(W / 0.7); i++) M.panelled(a, 0.08 + i * 0.7, 0.14, 0.62 + i * 0.7, 0.96, D + 0.004, 0.015, 0.06, wood);
  for (let x = 0.1, i = 0; x < W - 0.05; x += 0.17, i++) if (Math.abs(x - W / 2) > 0.3 || i % 2) a.tube(x, Math.abs(x - W / 2) > 0.3 ? 1.1 : 1.45, D - 0.08, x, H - 0.4, D - 0.08, 0.011, brass, 0.011, 4);
  for (const y of [1.45, H - 0.4]) s.box(0, y, D - 0.11, W, y + 0.035, D - 0.05, brass, undefined, false);
  s.box(0, H - 0.36, D - 0.14, W, H - 0.02, D - 0.02, k.flat(0x1c140e), undefined, false);
  for (let x = W / 2 - 0.6, i = 0; i < 7; x += 0.18, i++) s.face(x, H - 0.28, x + 0.12, H - 0.1, D - 0.012, k.flat(i % 2 ? 0xffd860 : 0xfff0b0, 1));
  for (let i = 0; i < 7; i++) a.box(0.2 + i * 0.22, 1.1, D - 0.3, 0.36 + i * 0.22, 1.12 + ((i * 3) % 5) * 0.015, D - 0.2, k.flat(0x86b078), k.flat(0xb8d0a0));
  // The safe, with its wheel.
  s.box(0.15, 0, 0.02, 0.95, 1.2, 0.55, k.paint('steel', 0x4a5058), undefined, false); M.disc(a, 0.55, 0.75, 0.55, 0.14, 0.1, 0.58, k.flat(0xc8ccd0), 12);
  for (let i = 0; i < 3; i++) { const t = (i / 3) * Math.PI; a.tube(0.55 - Math.cos(t) * 0.12, 0.75 - Math.sin(t) * 0.12, 0.575, 0.55 + Math.cos(t) * 0.12, 0.75 + Math.sin(t) * 0.12, 0.575, 0.012, k.flat(0xc8ccd0), 0.012, 4); }
  s.person(W / 2, 0.75, 'staff');
}

/** The footprint of each table and what of it is solid. */
const TABLES: { kind: 'blackjack' | 'roulette' | 'cardtable' | 'dicetable'; w: number; d: number; body: [number, number, number, number]; lamp: [number, number] }[] = [
  { kind: 'blackjack', w: 2.2, d: 1.9, body: [0.15, 0.4, 2.05, 1.35], lamp: [1.1, 0.95] },
  { kind: 'roulette', w: 2.5, d: 2.1, body: [0.1, 0.55, 2.4, 1.55], lamp: [1.25, 1.05] },
  { kind: 'cardtable', w: 2.1, d: 2.1, body: [0.45, 0.45, 1.65, 1.65], lamp: [1.05, 1.05] },
  { kind: 'dicetable', w: 2.6, d: 2.1, body: [0.25, 0.55, 2.35, 1.55], lamp: [1.3, 1.05] },
];
/** The card room's floor: gaming tables each under its own low lamp, with dealers and people playing, and slot machines round the walls. */
function cardFloor(k: Kit, q: Style, guests: Guests) {
  const first = k.rng.int(0, 3), max = Math.min(5, Math.max(2, Math.round((k.w * k.d) / 36)));
  let n = 0;
  for (let i = 0; n < max && i < max + 3 && k.drawn < FULL - 400; i++) {
    const t = TABLES[(first + i) % 4], c = k.middle(t.w, t.d, 0.6); if (!c) continue; n++;
    gaming(c.art, t.kind); c.solid(t.body[0], 0, t.body[1], t.body[2], 0.95, t.body[3]);
    const { players, dealer } = PLACES[t.kind];
    if (dealer && n <= 3) c.sitter(dealer.x, dealer.z, 'staff', dealer.dx, dealer.dz, 0);
    // One or two at every table, so the room looks busy without being full.
    const seat = k.rng.int(0, players.length - 1);
    for (let p = 0; p < 2; p++) { const at = players[(seat + p * 2) % players.length]; if (guests(1)) c.sitter(at.x, at.z, 'guest', at.dx, at.dz, at.seat); }
    M.pendant(c.art, t.lamp[0], 2.05, t.lamp[1], k.ceil, i % 2 ? 0x2f6a48 : q.rope, 0.32); c.art.lathe(t.lamp[0], t.lamp[1], [[0.1, 2.06], [0, 2.055]], k.flat(0xfff0c0, 1), 8);
    k.light(c.w / 2, k.d / 2, 2, 0.3);
  }
  for (let i = 0; i < 4 && k.drawn < FULL; i++) { const c = k.against(0.8, 1.2, 1.8, 0.4, ['front', 'left', 'back']); if (!c) break; gaming(c.art, 'slots'); c.solid(0, 0, 0, 0.75, 1.7, 0.55); if (i < 2 && guests(1)) c.sitter(0.375, 0.95, 'guest', 0, -1, 0.6); }
  // The odds, chalked up at a desk where somebody takes bets.
  const b = k.against(1.7, 1.6, 1.6, 0.2, ['front', 'left', 'back']);
  if (b && k.drawn < FULL) { gaming(b.art, 'bookdesk'); b.solid(0, 0, 0.56, 1.7, 1.05, 0.98); b.sitter(0.85, 0.3, 'staff', 0, 1, 0); if (guests(1)) b.sitter(0.5, 1.25, 'guest', 0, -1, 0); }
}

export type Show = 'dj' | 'live' | 'cabaret' | 'cards';
/** The end of the club where the eye goes: a stage for the band or the cabaret, or the card room's cage. False where nothing fits. */
export function headline(k: Kit, show: Exclude<Show, 'dj'>, look: string, q: Style) {
  const two = !!k.room.deck, high = two ? k.room.deck! - 0.16 - 0.32 : Math.min(k.ceil, 3.3) - 0.32;
  if (show === 'cards') {
    const c = k.against(Math.min(3.2, k.d - 1.4), 1.5, 2.4, 0.5, [two ? 'front' : 'right'] as Side[]); if (c) cage(k, c, q); return;
  }
  const side = two ? 'front' : 'right', len = Math.min(5, two ? Math.max(3.6, k.w * 0.3) : k.d - 0.6);
  const s = stage(k, side, len, q) ?? stage(k, side, 3.4, q); if (!s) return;
  if (show === 'live') band(k, s, q, high); else revue(k, s, look, q, high);
}
/** What fills the floor in front of it. `u1` is where the stage or cage begins, in a club of one storey. */
export function audience(k: Kit, show: Exclude<Show, 'dj' | 'live'>, q: Style, guests: Guests) {
  if (show === 'cards') return cardFloor(k, q, guests);
  if (k.room.deck) house(k, q, 'front', BALCONY + 1.1, k.w * 0.5, guests);
  else house(k, q, 'right', k.w - DEEP - 0.3, k.d * 0.45, guests);
  for (const u of [k.w * 0.34, k.w * 0.64]) chandelier(k, u, k.d * 0.52);
  if (guests(1)) k.person(k.w * 0.45, k.d * 0.62, 'staff', 1, 0);
}
