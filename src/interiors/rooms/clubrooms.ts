import * as M from '../../render/models';
import { BALCONY, clubFixed, type Rect } from '../../world/interior';
import type { Paint } from '../../render/mesh';
import type { Kit } from '../kit';
import { booth } from './props';

/** The built parts of a cellar club: its washroom, VIP rooms and balcony. Everything is in room metres. */
const WALL = 0.12, DOOR = 2.15;
const local = (k: Kit, r: Rect): Rect => ({ u0: r.u0 - k.room.u0, u1: r.u1 - k.room.u0, v0: r.v0 - k.room.v0, v1: r.v1 - k.room.v0 });
const solid = (k: Kit, u0: number, y0: number, v0: number, u1: number, y1: number, v1: number, p: Paint) => k.box(u0, y0, v0, u1, y1, v1, p, p, true);

/** A walled washroom in the corner by the way in: two stalls, a basin and a mirror, with a doorway in its side wall. */
function washroom(k: Kit, r: Rect, way: number) {
  const h = Math.min(2.7, k.ceil), wall = k.paint('plaster', 0x5a5064, 3), tile = k.paint('tiles', 0xc0d8d8, 0.8), gap0 = r.v1 - 1.25, gap1 = r.v1 - 0.3, x = r.u1;
  k.claim(r.u0, r.v0, r.u1 + WALL, r.v1); // Nothing stands between its doorway and the way in.
  k.claim(r.u1, gap0 - 0.2, Math.max(r.u1 + 1.1, way), r.v1);
  solid(k, r.u0, 0, r.v0 - WALL, x + WALL, h, r.v0, wall);
  solid(k, x, 0, r.v0, x + WALL, h, gap0, wall); solid(k, x, 0, gap1, x + WALL, h, r.v1, wall); solid(k, x, DOOR, gap0, x + WALL, h, gap1, wall);
  // Where the room goes on up past it, it has a ceiling of its own.
  if (k.ceil > h + 0.01) solid(k, r.u0, h - 0.1, r.v0 - WALL, x + WALL, h, r.v1, wall);
  k.box(r.u0, 0.02, r.v0, x, 0.03, r.v1, tile);
  // Stalls along the side wall of the club.
  const s = k.frame('left', r.v0 + 0.05, 0, 2.9, 1.4), green = k.paint('wood', 0x708a80, 1.5), white = k.flat(0xe8e8e0);
  for (const a of [0, 0.95, 1.9]) s.box(a, 0.1, 0, a + 0.05, 2.05, 1.4, green);
  for (const a of [0.27, 1.22]) { M.toilet(s.art.at(a, 0, 0.02), white); s.solid(a, 0, 0, a + 0.42, 0.42, 0.66); }
  M.basin(s.art.at(2.12, 0, 0), 0.6, 0.44, white); s.solid(2.1, 0, 0, 2.75, 0.85, 0.42); s.face(2.1, 1.15, 2.75, 1.85, 0.04, k.flat(0xa8c4d0, 0.9));
  k.light((r.u0 + r.u1) / 2, (r.v0 + r.v1) / 2, h - 0.35, 0.8); k.box((r.u0 + r.u1) / 2 - 0.25, h - 0.14, (r.v0 + r.v1) / 2 - 0.25, (r.u0 + r.u1) / 2 + 0.25, h - 0.11, (r.v0 + r.v1) / 2 + 0.25, k.flat(0xfff4dc, 1));
  // The sign over the doorway.
  k.box(x + WALL, 2.22, gap0 + 0.2, x + WALL + 0.03, 2.42, gap1 - 0.2, k.flat(0x40c0ff, 1));
}

/**
 * A walled room for guests who pay to be apart, against the back of the floor `k` stands on, from u0 to u1. Its doorway is
 * in the side wall at `door`, and it has a long window to look out of. It gets a booth, and people in it if `guests` says so.
 */
function vipRoom(k: Kit, u0: number, u1: number, d: number, door: 'left' | 'right', guests: (n: number) => number) {
  const h = Math.min(2.6, k.ceil), wall = k.paint('cloth', 0x5a1830, 0.8), gold = k.flat(0xd8b050, 1), x = door === 'left' ? u0 : u1 - WALL, far = door === 'left' ? u1 - WALL : u0;
  k.claim(u0, 0, u1, d); k.claim(door === 'left' ? u0 - 0.8 : u1, d - 1.5, door === 'left' ? u0 : u1 + 0.8, d);
  solid(k, far, 0, 0, far + WALL, h, d, wall);
  solid(k, x, 0, 0, x + WALL, h, d - 1.3, wall); solid(k, x, 0, d - 0.25, x + WALL, h, d, wall); solid(k, x, DOOR, d - 1.3, x + WALL, h, d - 0.25, wall);
  solid(k, u0, 0, d, u1, 1.05, d + WALL, wall); solid(k, u0, 2, d, u1, h, d + WALL, wall);
  for (const u of [u0, (u0 + u1) / 2 - 0.04, u1 - 0.08]) solid(k, u, 1.05, d, u + 0.08, 2, d + WALL, wall);
  k.box(u0, 1.05, d - 0.01, u1, 1.09, d + WALL + 0.01, gold); k.box(x - 0.01, DOOR, d - 1.3, x + WALL + 0.01, DOOR + 0.07, d - 0.25, gold);
  if (k.ceil > h + 0.01) solid(k, u0, h - 0.08, 0, u1, h, d + WALL, wall);
  k.light((u0 + u1) / 2, d / 2, h - 0.4, 0.8); k.box((u0 + u1) / 2 - 0.15, h - 0.12, d / 2 - 0.15, (u0 + u1) / 2 + 0.15, h - 0.09, d / 2 + 0.15, k.flat(0xffc880, 1));
  if (k.bare) return;
  const c = k.frame('front', (u0 + u1) / 2 - 0.95, 0.02, 1.9, 1.2); booth(k, c, 0x8a2a48, 0x2a2630);
  for (let i = guests(2); i--;) c.sitter(i ? c.w - 0.3 : 0.3, c.d * 0.55, 'guest', i ? -1 : 1, 0, 0.45);
}

/** A balcony along the back, a straight stair up to it at the right-hand end, and VIP rooms upstairs. */
function balcony(k: Kit, deck: number, stairs: Rect, guests: (n: number) => number) {
  const steel = k.paint('metal', 0x44404c, 2), wood = k.paint('wood', 0x5a3c30), brass = k.flat(0xd8b050, 0.9), B = BALCONY, end = stairs.u0;
  k.claim(stairs.u0 - 0.1, stairs.v0 - 0.1, stairs.u1, stairs.v1 + 0.9); k.claim(stairs.u0 - 0.9, stairs.v1 - 0.2, stairs.u0, stairs.v1 + 1.1);
  solid(k, 0, deck - 0.16, 0, k.w, deck, B, steel); k.box(0, deck, 0, k.w, deck + 0.015, B, wood);
  k.box(0, deck - 0.12, B, k.w, deck - 0.07, B + 0.02, k.flat(0xff3a80, 1));
  // The stair: the first step is the one furthest from the balcony.
  const n = 12, run = (stairs.v1 - stairs.v0) / n;
  for (let i = 0; i < n; i++) { const v = stairs.v1 - (i + 1) * run; solid(k, stairs.u0, 0, v, stairs.u1, ((i + 1) * deck) / n, v + run, steel); }
  k.shape().tube(stairs.u0 + 0.04, 0.95, stairs.v1, stairs.u0 + 0.04, deck + 0.95, stairs.v0, 0.03, brass, 0.03, 6);
  for (const i of [0, 4, 8]) { const v = stairs.v1 - (i + 0.5) * run; k.box(stairs.u0 + 0.02, ((i + 1) * deck) / n, v - 0.02, stairs.u0 + 0.06, ((i + 1) * deck) / n + 0.9, v + 0.02, brass); }
  // The rail, which stops where the stair comes up.
  solid(k, 0, deck + 0.9, B - 0.07, end, deck + 0.98, B - 0.01, brass);
  for (let u = 0.02; u < end; u += 0.62) k.box(u, deck, B - 0.06, u + 0.04, deck + 0.9, B - 0.02, brass);
  for (let u = 2.2; u < k.w - 0.5; u += 4.4) k.light(u, B * 0.45, deck - 0.45, 0.9);

  const up = k.upstairs(deck), left = k.w >= 10, right = k.w >= 15.5;
  up.claim(end - 0.2, 0, k.w, B);
  if (left) vipRoom(up, 0, 3.4, B - 0.2, 'right', guests);
  if (right) vipRoom(up, end - 4.2, end - 0.8, B - 0.2, 'left', guests);
  // Somewhere to stand with a drink and look down.
  for (let u = 4.6, i = 0; u + 0.7 < (right ? end - 5.2 : end - 0.8); u += 2.2, i++) {
    const a = up.shape(); a.lathe(u + 0.35, 1.15, [[0.22, 0], [0.04, 0.05], [0.04, 1.02], [0.34, 1.04], [0.34, 1.08], [0, 1.08]], k.flat(0x2a2630), 10); up.block(u + 0.2, 1, u + 0.5, 1.3, 1.1);
    M.bottle(a, u + 0.35, 1.08, 1.15, 0x2f6a3c, 0xe8e0c8, 0.26);
    if (!k.bare && i < 4 && guests(1)) up.person(u - 0.15, 1.3, 'guest', 0.3, 1);
  }
  for (const u of [4, k.w / 2, k.w - 2]) up.lamp(u, 1.2, 0.3, 0.3, 0xb070ff);
}

/** Builds what is fixed in this club, and claims its floor. `guests(n)` says how many of up to n more there is room for. */
export function clubRooms(k: Kit, way: number, guests: (n: number) => number) {
  const fixed = clubFixed(k.plan.lot, k.room);
  if (fixed.wash) washroom(k, local(k, fixed.wash), way);
  if (k.room.deck && fixed.stairs) balcony(k, k.room.deck, local(k, fixed.stairs), guests);
  // A roomy club on one floor keeps a room or two apart for the big spenders.
  else if (!k.bare && k.w >= 10 && k.d >= 7 && k.rng.chance(0.7)) {
    const bouncer = (u: number) => { if (guests(1)) k.person(u, 3.55, 'staff', 0, 1); };
    vipRoom(k, k.w - 3.6, k.w, 3, 'left', guests); bouncer(k.w - 3.95);
    if (k.w >= 17) { vipRoom(k, 0, 3.6, 3, 'right', guests); bouncer(3.95); }
  }
}
