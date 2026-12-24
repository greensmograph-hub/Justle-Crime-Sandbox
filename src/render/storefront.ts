import { Rng } from '../core/rng';
import { brandOf } from '../world/brands';
import { shopSpan, type Lot } from '../world/city';
import { frontKind, shopDoor } from '../world/fixtures';
import { DOOR_H } from '../world/interior';
import type { Paint } from './mesh';

/** Edges of a slab worth drawing: left, right, top, bottom. */
type Edges = '' | 'l' | 'r' | 'lr' | 't' | 'b' | 'tb' | 'lrt' | 'lrtb';
/** Where a shop front is drawn: metres from the shop's own left wall, up from the pavement, and in from the building line. */
export interface FrontSink {
  /** An upright slab with a street side and a shop side. */
  slab(u0: number, y0: number, u1: number, y1: number, v0: number, v1: number, out: Paint, inn: Paint, edges: Edges): void;
  /** One pane. All the glass in the city is a single draw call, see glass.ts. */
  glass(u0: number, y0: number, u1: number, y1: number, v: number, color: number, alpha: number): void;
  /** Something solid. People can see and shoot through `clear` ones, but not walk through them. */
  solid(u0: number, y0: number, u1: number, y1: number, v0: number, v1: number, clear: boolean): void;
}
const AWNED = new Set(['corner', 'garden', 'diner', 'barber', 'laundry', 'video', 'print', 'streetwear', 'pawn', 'liquor', 'records', 'cycles']);
export const hasAwning = (l: Lot) => !!l.biz && AWNED.has(l.biz);
/** The front's depth, and the top of the opening it fills. */
export const FRONT_V0 = -0.03, FRONT_V1 = 0.15, FRONT_TOP = 2.75;

/** The wall between a shop and the pavement: windows with something in them, a frame, and a gap for the door. At most 400 triangles. */
export function storefront(l: Lot, o: FrontSink, glow: number, wall: Paint) {
  const [a0, a1] = shopSpan(l), W = a1 - a0, d = shopDoor(l), c = d.u - a0, kind = frontKind(l), rng = new Rng(Math.imul(l.id + 3, 0x9e3779b1) >>> 0), A = FRONT_V0, B = FRONT_V1, H = FRONT_TOP;
  const P = (tex: Paint['tex'], color = 0xffffff, scale?: number, g = 0): Paint => ({ tex, color, scale, glow: g }), F = (color: number, g = 0): Paint => ({ tex: 'white', color, glow: g });
  const inn: Paint = { ...wall, glow }, g0 = c - d.w / 2, g1 = c + d.w / 2, J = 0.08;
  const frame = rng.pick(kind === 'pub' ? [0x8a5440, 0x4a7058, 0x744464] : kind === 'stone' ? [0x6a5a30] : kind === 'glass' ? [0x2a2c30, 0x8a9094, 0x5a3a28, 0x2f4a40, 0xc8c4b8] : [0x3a3e42, 0x5a5048]), own = brandOf(l), trim = F(own?.board ?? frame), trimIn = F(own?.board ?? frame, glow * 0.8);
  const bar = (u0: number, y0: number, u1: number, y1: number, e: Edges, v0 = A + 0.02, v1 = B - 0.02) => o.slab(u0, y0, u1, y1, v0, v1, trim, trimIn, e);
  const base = (u0: number, u1: number, y0: number, y1: number, p: Paint, e: Edges) => o.slab(u0, y0, u1, y1, A, B, p, inn, e);
  // The door frame, with glass or a panel over it.
  bar(g0 - J, 0, g0, H, 'lr'); bar(g1, 0, g1 + J, H, 'lr'); bar(g0, DOOR_H, g1, DOOR_H + 0.07, 'tb');
  o.solid(g0, DOOR_H, g1, H, A, B, false);
  if (kind === 'glass' || kind === 'stone' || kind === 'pub') { o.glass(g0, DOOR_H + 0.07, g1, H, 0.06, 0xb8d0d4, 0.3); bar(g0, H - 0.05, g1, H, 'b'); } else base(g0, g1, DOOR_H + 0.07, H, wallOut(), '');
  const sides: [number, number][] = [[0, g0 - J + 0.02], [g1 + J - 0.02, W]]; // tucked behind the door frame, so no light shows between them

  function wallOut(): Paint { return kind === 'blank' ? P('panel', [0x9aa0a4, 0x7a8088, 0xa89c8c][l.id % 3], 2.75) : kind === 'house' ? P('brick', [0xb87a60, 0xc8a888, 0x8a6a5c][l.id % 3], 3) : P('metal', [0x8a9698, 0xa08870, 0x708070][l.id % 3], 2); }
  /** A run of windows with a wall below them, bars between, and an optional band of small panes above. */
  const windows = (a: number, b: number, sill: number, head: number, step: number, below: Paint, over: Paint, tint = 0xa8c8cc, alpha = 0.2) => {
    base(a, b, 0, sill, below, 't'); if (H - head > 0.02) base(a, b, head, H, over, 'b');
    const n = Math.max(1, Math.min(4, Math.round((b - a) / step))), w = (b - a) / n;
    for (let i = 0; i < n; i++) { if (i) bar(a + i * w - 0.03, sill, a + i * w + 0.03, head, 'lr'); o.glass(a + i * w, sill, a + (i + 1) * w, head, 0.06, tint, alpha); }
    o.solid(a, 0, b, sill, A, B, false); o.solid(a, sill, b, head, 0, 0.12, true); if (H - head > 0.02) o.solid(a, head, b, H, A, B, false);
    return { n, w };
  };
  switch (kind) {
    case 'glass': {
      const sill = { jewelry: 0.85, pawn: 0.7, diner: 0.75, streetwear: 0.18, laundry: 0.35, gas: 0.3, gym: 0.12, tattoo: 0.8, arcade: 0.6, cycles: 0.2 }[l.biz as string] ?? 0.45, below = own ? P('tiles', own.wall, 1) : l.biz === 'diner' || l.biz === 'laundry' ? P('tiles', [0xd8e4e4, 0xe0b0a0, 0xb0c8b8][l.id % 3], 1) : rng.chance(0.5) ? P('panel', frame, 1.4) : P('brick', 0xb08870, 3);
      for (const [a, b] of sides) {
        const { n, w } = windows(a, b, sill, 2.3, 1.7, below, trim), side = a === 0 ? 0 : 1;
        // Goods in the window, on a low stage that is solid.
        const show = (tex: Paint['tex'], h: number, scale: number, color = 0xffffff, v = 0.28) => { const m = Math.min(b - a - 0.2, 5.4), u = a + (b - a - m) / 2; o.slab(u, 0, u + m, sill + h, v, v + 0.25, P(tex, color, scale, Math.max(glow, 0.9)), P('wood', 0xb09070, 1.4, glow), 'lrt'); o.solid(u, 0, u + m, sill + h, v, v + 0.25, false); };
        switch (l.biz) {
          case 'corner': show(side ? 'shelf' : 'crate', 0.45, side ? 1.2 : 0.7); break;
          case 'gas': show(side ? 'crate' : 'shelf', 0.5, 1.1); break;
          case 'liquor': show('bottles', 0.55, 0.9); break;
          case 'gallery': show('art', 0.9, 1.1); break;
          case 'records': show('covers', 0.6, 0.6); break;
          case 'tattoo': o.slab(a, sill, b, sill + 0.5, 0.08, 0.1, P('curtain', 0x8a2430, 1, glow), inn, 't'); break;
          case 'arcade': o.slab(a, 2, b, 2.3, 0.08, 0.1, F(0xb040ff, 1), F(0x40d0ff, 1), 'b'); break;
          case 'garden': show('leaves', 0.5, 0.9); break;
          case 'video': show('covers', 0.6, 1.1); break;
          case 'phones': show('covers', 0.4, 0.8, 0xc0d8ff); break;
          case 'jewelry': show('jewels', 0.3, 0.6); break;
          case 'pawn': show(side ? 'tools' : 'jewels', 0.45, 0.9); break;
          case 'print': show('poster', 0.75, 0.75); break;
          case 'streetwear': for (let i = 0; i < Math.min(2, n); i++) { // Mannequins, one a window, two at most.
            const u = a + (i + 0.5) * w, top = P('cloth', rng.pick([0xc83a3a, 0xe8e4dc, 0x2a2a30, 0x3a62a8, 0xd0a030]), undefined, 0.95), body = F(0xd8d0c4, 0.9), legs = P('cloth', rng.pick([0x2c3446, 0x5a5648, 0x1e1e22]), undefined, 0.9);
            o.slab(u - 0.15, 0.2, u + 0.15, 0.98, 0.34, 0.5, legs, legs, ''); o.slab(u - 0.25, 0.98, u + 0.25, 1.55, 0.32, 0.52, top, top, 'lrt'); o.slab(u - 0.09, 1.6, u + 0.09, 1.86, 0.34, 0.5, body, body, ''); o.slab(u - 0.35, 0, u + 0.35, 0.2, 0.2, 0.62, F(0xe8e8e8, glow), F(0xe8e8e8, glow), 't'); o.solid(u - 0.35, 0, u + 0.35, 1.8, 0.2, 0.62, false); } break;
          case 'diner': case 'barber': case 'laundry': { // A half-height net or a painted band, so people inside show over it.
            o.slab(a, sill, b, sill + (l.biz === 'barber' ? 0.35 : 0.12), 0.08, 0.1, l.biz === 'barber' ? P('curtain', 0xe8e0d0, 1, glow) : F(own?.board ?? 0xd8503c), inn, 't'); break; }
        }
        // Bars over a pawnbroker's glass.
        if (l.biz === 'pawn') { const k = Math.min(12, Math.floor((b - a) / 0.32)); for (let i = 1; i < k; i++) { const u = a + ((b - a) * i) / k; o.slab(u - 0.015, sill, u + 0.015, 2.3, 0.01, 0.02, F(0x202226), F(0x202226), ''); } }
      }
      // A neon tube beside the door says open.
      if (rng.chance(0.7)) { const u = g1 + J + 0.2, neon = F(rng.pick([0xff4060, 0x40d0ff, 0x60ff90]), 1), dark = F(0x181a1e); o.slab(u, 1.72, u + 0.62, 2, 0.09, 0.11, neon, dark, ''); o.slab(u + 0.04, 1.76, u + 0.58, 1.96, 0.075, 0.09, dark, dark, ''); for (let i = 0; i < 4; i++) o.slab(u + 0.09 + i * 0.125, 1.8, u + 0.16 + i * 0.125, 1.92, 0.06, 0.075, F(0xfff0e0, 1), dark, ''); }
      break;
    }
    case 'pub':
      for (const [a, b] of sides) {
        const { n, w } = windows(a, b, 1.1, 2.15, 1.7, P('wood', frame, 1.1), P('wood', frame, 1.1), rng.pick([0xc89040, 0x6a9060, 0xa05848]), 0.45);
        for (let i = 0; i < n; i++) bar(a + i * w, 1.62, a + (i + 1) * w, 1.66, '', 0.03, 0.09);
        o.slab(a + 0.15, 0.2, b - 0.15, 0.95, A - 0.015, A, P('wood', 0xc89870, 1.1), trim, 'lrtb');
      }
      for (const u of [g0 - 0.32, g1 + 0.2]) o.slab(u, 1.75, u + 0.12, 2.05, -0.16, -0.04, F(0xffd890, 1), F(0x3a3028), 'lrtb'); // lanterns
      break;
    case 'stone': {
      const stone = P('panel', 0xe0d4b8, 2.75);
      for (const [a, b] of sides) {
        const n = Math.max(1, Math.round((b - a) / 2.2)), w = (b - a) / n;
        for (let i = 0; i < n; i++) { const u = a + i * w, e = Math.min(0.5, w * 0.22); windows(u + e, u + w - e, 0.8, 2.4, 9, stone, stone, 0x90a8b0, 0.32); for (const [p, q] of [[u, u + e], [u + w - e, u + w]]) { base(p, q, 0, H, stone, 'lr'); o.solid(p, 0, q, H, A, B, false); } for (let k = 1; k < 5; k++) { const x = u + e + ((w - 2 * e) * k) / 5; o.slab(x - 0.015, 0.8, x + 0.015, 2.4, 0, 0.02, F(0x24262a), F(0x24262a), ''); } }
      }
      for (const u of [g0 - J - 0.3, g1 + J]) o.slab(u, 0, u + 0.3, H, -0.2, A, stone, stone, 'lr'); // pilasters
      break;
    }
    case 'roller': {
      const [a, b] = sides[0], bay = Math.min(b - a - 0.3, 4), r0 = a + (b - a - bay) / 2, metal = wallOut();
      base(a, r0, 0, H, metal, ''); base(r0 + bay, b, 0, H, metal, ''); base(r0, r0 + bay, 2.45, H, P('hazard', 0xffffff, 0.6), 'b'); o.solid(a, 0, b, H, A, B, false);
      // The bay door, down. It is one picture, panes and all.
      o.slab(r0, 0, r0 + bay, 2.45, 0.04, 0.1, l.id % 2 ? { tex: 'garage', color: rng.pick([0xe8e4dc, 0xc89080, 0x90a8b8]) } : { tex: 'rollup' }, P('metal', 0xb0b4b8, 1.2, glow), '');
      windows(sides[1][0], sides[1][1], 1.05, 2.1, 1.2, metal, metal, 0x90a8a0, 0.35); break;
    }
    case 'blank': {
      const p = wallOut();
      for (const [a, b] of sides) { windows(a, b, 1.75, 2.2, 1.5, p, p, 0x202830, 0.75); const u = a + (b - a) * 0.5; o.slab(u - 0.4, 0.3, u + 0.4, 0.8, A - 0.03, A, P('grille', 0xa0a4a8), F(0x303338), 'lrt'); }
      o.slab(g1 + J + 0.12, 1.1, g1 + J + 0.28, 1.4, A - 0.03, A, F(0x26282c), F(0x26282c), 'lrtb'); o.slab(g1 + J + 0.15, 1.3, g1 + J + 0.25, 1.36, A - 0.045, A - 0.03, F(0x50ff90, 1), F(0x26282c), ''); break; // keypad
    }
    case 'house': {
      const p = wallOut();
      for (const [a, b] of sides) {
        const w = Math.min(1.5, b - a - 0.5), m = (a + b) / 2, u0 = m - w / 2, u1 = m + w / 2; base(a, u0, 0, H, p, 'r'); base(u1, b, 0, H, p, 'l'); o.solid(a, 0, u0, H, A, B, false); o.solid(u1, 0, b, H, A, B, false);
        windows(u0, u1, 0.85, 2.1, 9, p, p, 0xa8c0c8, 0.25); bar(u0, 1.45, u1, 1.5, 'tb'); o.slab(u0 - 0.1, 0.78, u1 + 0.1, 0.85, A - 0.08, A, F(0xc8c0b0), F(0xc8c0b0), 'lrtb');
        for (const x of [u0, u1 - 0.3]) o.slab(x, 0.85, x + 0.3, 2.1, 0.17, 0.19, P('curtain', 0xd8c8a8, 1, glow), P('curtain', 0xd8c8a8, 1, glow), '');
      }
    }
  }
}
