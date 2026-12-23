import { CURB, FLOOR, GROUND_FLOOR, lotFrame, skeleton, type Lot } from '../world/city';
import { BACK_W } from '../world/backdoors';
import { DOOR_H } from '../world/interior';
import type { Colliders } from '../game/physics';
import { COURSED, SILLS, baysOf, signSpan } from '../world/facade';
import type { Rng } from '../core/rng';
import type { MeshBuilder } from './mesh';
import * as M from './models';
import { Shape } from './shape';
import type { Layer } from './textures';

/** A frame over a building: x along its front, z out toward the street, so the back of the lot is at z = -d. */
export function overLot(m: MeshBuilder, l: Lot, lite: boolean) { const f = lotFrame(l), [x, z] = f.at(0, 0); return new Shape(m, x, 0, z, f.rx, f.rz, -f.nx, -f.nz, 0, lite, false); }

/** What goes round a back door: a frame, a tin canopy on brackets with a caged lamp under it, a step and a bell. Under 150 triangles. */
export function dressBack(m: MeshBuilder, l: Lot, u: number, lite: boolean) {
  const f = lotFrame(l), [x, z] = f.at(u, f.d), a = new Shape(m, x, CURB, z, -f.rx, -f.rz, f.nx, f.nz, 0, lite, false), h = BACK_W / 2, frame = a.flat(0x3c4044), tin = a.tex('metal', [0x8a8e90, 0x7a5a4a, 0x5a6e66][l.id % 3], 1.2);
  for (const s of [-1, 1]) a.box(s * (h + 0.05) - 0.05, 0, 0, s * (h + 0.05) + 0.05, DOOR_H + 0.1, 0.07, frame); a.box(-h, DOOR_H, 0, h, DOOR_H + 0.1, 0.07, frame);
  a.quad([-h - 0.25, DOOR_H + 0.2, 0.85], [h + 0.25, DOOR_H + 0.2, 0.85], [h + 0.25, DOOR_H + 0.5, 0], [-h - 0.25, DOOR_H + 0.5, 0], tin); a.quad([-h - 0.25, DOOR_H + 0.48, 0], [h + 0.25, DOOR_H + 0.48, 0], [h + 0.25, DOOR_H + 0.18, 0.85], [-h - 0.25, DOOR_H + 0.18, 0.85], tin);
  if (lite) return;
  a.box(-h - 0.25, DOOR_H + 0.12, 0.83, h + 0.25, DOOR_H + 0.21, 0.86, tin); for (const s of [-1, 1]) a.tube(s * (h + 0.15), DOOR_H - 0.15, 0, s * (h + 0.15), DOOR_H + 0.22, 0.7, 0.018, frame, 0.018, 4);
  a.box(h + 0.2, 1.72, 0, h + 0.3, 1.82, 0.1, frame); a.blob(h + 0.25, 1.68, 0.13, 0.06, 0.09, 0.06, a.flat(0xffd890, 1), 0, 0, 6, 4); for (const s of [-1, 1]) a.tube(h + 0.25 + s * 0.08, 1.78, 0.13, h + 0.25 + s * 0.08, 1.56, 0.13, 0.008, frame, 0.008, 3);
  a.box(-h - 0.24, 1.15, 0, -h - 0.16, 1.27, 0.03, a.flat(0xd0ccc0)); a.box(-h - 0.215, 1.19, 0.03, -h - 0.185, 1.22, 0.04, a.flat(0x8a2820));
}

/** Gives the flat walls above the shops some depth: ledges, a cornice, piers or window sills, a fire escape, air conditioners and pipes. */
export function dressFront(m: MeshBuilder, l: Lot, plain: Layer, win: Layer, color: number, rng: Rng, lite: boolean, board = !!l.biz) {
  const a = overLot(m, l, lite), { w, d } = lotFrame(l), G = GROUND_FLOOR, H = G + (l.floors - 1) * FLOOR, bays = baysOf(l), step = w / bays, brick = COURSED.has(plain), trim = brick ? rng.pick([0xd8d0c0, 0xb8ac98, 0xe4ddd0, M.shade(color, 1.25)]) : M.shade(color, 1.12), stone = a.tex('panel', trim, 3), iron = a.flat(0x2e3032);
  /** A ledge along the front, seen from the street: its face, its top and its underside. */
  const ledge = (x0: number, x1: number, y0: number, y1: number, z: number, p = stone) => { a.face(x0, y0, x1, y1, z, p); a.quad([x0, y1, z], [x1, y1, z], [x1, y1, 0], [x0, y1, 0], p); a.quad([x0, y0, 0], [x1, y0, 0], [x1, y0, z], [x0, y0, z], p); for (const [x, s] of [[x0, -1], [x1, 1]]) if (s < 0) a.quad([x, y0, 0], [x, y0, z], [x, y1, z], [x, y1, 0], p); else a.quad([x, y0, z], [x, y0, 0], [x, y1, 0], [x, y1, z], p); };
  // The coping around the roof is a real step: you can stand on it.
  const e = 0.12, t = 0.3, h = 0.32, lid = a.tex('panel', M.shade(trim, 0.95), 3); for (const [x0, z0, x1, z1] of [[-0.02, -t, w + 0.02, e], [-0.02, -d - 0.04, w + 0.02, -d + t], [-0.02, -d + t, t, -t], [w - t, -d + t, w + 0.02, -t]]) a.box(x0, H - 0.02, z0, x1, H + h, z1, lid, lid, false);
  if (board) { const [p, q] = signSpan(l); a.box(p - 0.05, 3.07, 0, q + 0.05, 4.03, 0.25, a.flat(0x2a2826)); } // the board that the shop sign is painted on, out past the pilasters
  if (l.floors > 1) {
    { const y = l.biz ? 4.02 : G - 0.12; ledge(-0.01, w + 0.01, y, y + 0.2, l.biz ? 0.3 : 0.14); } // over the shop sign, where there is one
    if (brick) {
      ledge(-0.04, w + 0.04, H - 0.3, H + 0.02, 0.42); ledge(-0.01, w + 0.01, H - 0.75, H - 0.62, 0.1); const n = lite ? 0 : bays * 2; for (let i = 0; i < n; i++) { const x = ((i + 0.5) * w) / n; a.taper([x - 0.08, H - 0.68, x + 0.08, H - 0.3], 0, [x - 0.08, H - 0.42, x + 0.08, H - 0.3], 0.34, stone); }
      const steps = l.floors < 8 && !lite; for (let k = 1; k < l.floors; k++) { const y = G + (k - 1) * FLOOR; for (let i = 0; i < bays; i++) { const c = (i + 0.5) * step, [half, sill] = SILLS[win] ?? [0, 0], r = step * half, s0 = y + sill, s1 = s0 + 0.12; if (steps && half) { a.face(c - r, s0, c + r, s1, 0.12, stone); a.quad([c - r, s1, 0.12], [c + r, s1, 0.12], [c + r, s1, 0], [c - r, s1, 0], stone); a.quad([c - r, s0, 0], [c + r, s0, 0], [c + r, s0, 0.12], [c - r, s0, 0.12], stone); }
        if (rng.chance(0.09) && win !== 'loftWin') { a.box(c - 0.32, y + 0.78, 0, c + 0.32, y + 1.2, 0.36, a.flat(0xc8c4b8)); a.face(c - 0.28, y + 0.82, c + 0.28, y + 1.16, 0.375, a.tex('grille', 0xa8a498, 0.5)); } } }
    } else {
      ledge(-0.02, w + 0.02, H - 0.5, H + 0.02, 0.2); const p = a.tex(plain, M.shade(color, 1.06), 3), deep = plain === 'metal' ? 0.1 : win === 'tower' ? 0.16 : 0.22; for (let i = 0; i <= bays; i++) { const c = Math.min(w - 0.16, Math.max(0.16, i * step)); if (win === 'tower' && i % 2 && i < bays) continue; a.face(c - 0.16, G + 0.1, c + 0.16, H - 0.5, deep, p); a.quad([c + 0.16, G + 0.1, deep], [c + 0.16, G + 0.1, 0], [c + 0.16, H - 0.5, 0], [c + 0.16, H - 0.5, deep], p); a.quad([c - 0.16, G + 0.1, 0], [c - 0.16, G + 0.1, deep], [c - 0.16, H - 0.5, deep], [c - 0.16, H - 0.5, 0], p); }
      if (win === 'panelWin' && l.floors < 9) for (let k = 1; k < l.floors; k++) if (rng.chance(0.12)) { const y = G + (k - 1) * FLOOR, c = (rng.int(0, bays - 1) + 0.28) * step; a.box(c - 0.32, y + 1.02, 0, c + 0.32, y + 1.42, 0.38, a.flat(0xc8c4b8)); a.face(c - 0.28, y + 1.06, c + 0.28, y + 1.38, 0.395, a.tex('grille', 0xa8a498, 0.5)); }
      if (l.floors > 8) for (let k = 4; k < l.floors - 2; k += 5) ledge(-0.01, w + 0.01, G + k * FLOOR - 0.12, G + k * FLOOR + 0.12, deep + 0.05);
    }
    if (l.floors < 9) { const x = w - 0.1, z = 0.08; a.tube(x, l.biz ? 4.2 : 0.2, z, x, H - 0.3, z, 0.055, a.flat(0x5a5c5a), 0.055, 5); a.box(x - 0.12, H - 0.5, 0.0, x + 0.12, H - 0.25, 0.2, a.flat(0x5a5c5a)); }
    // Fire escapes on the older blocks.
    if (brick && l.floors > 2 && l.floors < 7 && l.tint > 0.45) {
      const x0 = w / 2 - 1.7, x1 = w / 2 + 1.7, D = 1.1, grate = a.tex('grille', 0x54585a, 0.5); for (let k = 1; k < l.floors; k++) {
        const y = G + (k - 1) * FLOOR + 0.45; a.box(x0, y, 0.05, x1, y + 0.06, D, grate, grate); for (const r of [0.5, 0.95]) { a.tube(x0, y + r, D, x1, y + r, D, 0.022, iron, 0.022, 4); for (const x of [x0, x1]) a.tube(x, y + r, 0, x, y + r, D, 0.022, iron, 0.022, 4); } for (let i = 0; i <= (lite ? 0 : 8); i++) { const x = x0 + ((x1 - x0) * i) / 8; a.tube(x, y, D, x, y + 0.95, D, i % 8 ? 0.012 : 0.028, iron, i % 8 ? 0.012 : 0.028, 3); } for (const x of [x0 + 0.2, x1 - 0.2]) a.tube(x, y - 0.75, 0, x, y, D - 0.1, 0.028, iron, 0.028, 4);
        if (k > 1) { const s = k % 2 ? 1 : -1, c = w / 2, lo = c - s * 1.1, hi = c + s * 0.9, b = y - FLOOR; for (const z of [0.5, 0.95]) a.tube(lo, b + 0.06, z, hi, y + 0.02, z, 0.03, iron, 0.03, 4); for (let i = 1; i < 9 && !lite; i++) { const q = i / 9, x = lo + (hi - lo) * q, Y = b + 0.06 + (FLOOR - 0.06) * q; a.box(x - 0.09, Y, 0.5, x + 0.09, Y + 0.02, 0.95, iron); } } else { for (const x of [x0 + 0.3, x0 + 0.7]) a.tube(x, y - 0.35, D - 0.05, x, y + 1.0, D - 0.05, 0.02, iron, 0.02, 4); for (let i = 0; i < 4; i++) a.tube(x0 + 0.3, y - 0.25 + i * 0.3, D - 0.05, x0 + 0.7, y - 0.25 + i * 0.3, D - 0.05, 0.015, iron, 0.015, 3); }
      }
    }
  }
}

/** Plant, tanks and clutter on a flat roof, clear of the hut over the stairs. `busy` roofs already carry something large. */
export function roofGear(m: MeshBuilder, l: Lot, plain: Layer, color: number, rng: Rng, walls: Colliders | null, busy: boolean, lite: boolean) {
  const a = overLot(m, l, lite), f = lotFrame(l), { w, d } = f, H = GROUND_FLOOR + (l.floors - 1) * FLOOR, back = skeleton(l).s0 - 1.8, steel = a.tex('steel', 0xa8acae, 1.6), dark = a.flat(0x2a2c2e), solid = (x0: number, v0: number, x1: number, v1: number, h: number) => { const [p, q] = f.at(x0, v0), [r, s] = f.at(x1, v1); walls?.add(p, q, r, s, H, H + h); };
  if (w < 7 || busy) return;
  const on = (x: number, v: number) => a.at(x, H, -v);
  if (rng.chance(l.floors > 2 && l.floors < 8 ? 0.3 : 0.06) && d > 9) { // a water tank on stilts
    const x = w * 0.72, v = Math.min(back - 0.6, d * 0.62), q = on(x, v), t = a.tex('wood', 0xb09470, 2); for (const [i, j] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { q.tube(i, 0, j, i * 0.9, 2.1, j * 0.9, 0.09, dark, 0.09, 5); q.tube(i, 0.3, j, i ? -j * 0.95 * (i * j > 0 ? 1 : -1) : 0, 1.9, j, 0.03, dark, 0.03, 3); } q.box(-1.3, 2.05, -1.3, 1.3, 2.2, 1.3, dark); q.lathe(0, 0, [[1.5, 2.2], [1.42, 4.7], [1.65, 4.65], [0.12, 5.6], [0, 5.65]], [t, t, a.tex('roof', 0x9a8c80, 2), dark], 14); for (const h of [2.6, 3.4, 4.2]) q.lathe(0, 0, [[1.52 - (h - 2.2) * 0.032, h], [1.52 - (h - 2.2) * 0.032, h + 0.07]], dark, 14); solid(x - 1.2, v - 1.2, x + 1.2, v + 1.2, 5);
  }
  if (rng.chance(0.75)) { // air handling
    const x = rng.range(0.35, 0.5) * w, v = d * rng.range(0.22, 0.34), q = on(x, v), W = rng.range(1.7, 2.4), n = W > 2 ? 2 : 1; q.box(-W / 2, 0, -0.7, W / 2, 0.16, 0.7, dark); q.block(-W / 2, 0.16, -0.7, W / 2, 1.35, 0.7, steel, undefined, 0.03); for (const g of [q.at(0, 0, 0.7), q.at(0, 0, -0.7, Math.PI)]) g.face(-W / 2 + 0.12, 0.32, W / 2 - 0.12, 1.2, 0.02, a.tex('grille', 0x8a9094, 0.9)); for (let i = 0; i < n; i++) { const c = n > 1 ? (i - 0.5) * W * 0.5 : 0; q.lathe(c, 0, [[0.48, 1.35], [0.48, 1.5], [0.42, 1.5], [0.42, 1.38], [0, 1.4]], [steel, steel, dark, dark], 12); for (let k = 0; k < 3; k++) q.tube(c - Math.cos(k * 1.05) * 0.4, 1.44, -Math.sin(k * 1.05) * 0.4, c + Math.cos(k * 1.05) * 0.4, 1.44, Math.sin(k * 1.05) * 0.4, 0.035, steel, 0.035, 3); }
    q.block(W / 2, 0.4, -0.3, W / 2 + 1.3, 0.95, 0.3, steel, undefined, 0.02); q.block(W / 2 + 0.8, 0, -0.3, W / 2 + 1.36, 0.95, 0.3, steel, undefined, 0.02); solid(x - W / 2, v - 0.7, x + W / 2 + 1.36, v + 0.7, 1.4);
  }
  for (let i = 0, n = rng.int(1, 3); i < n; i++) { const q = on(w * rng.range(0.4, 0.92), d * rng.range(0.42, 0.55)); if (rng.chance(0.5)) q.lathe(0, 0, [[0.09, 0], [0.09, 0.55], [0.18, 0.6], [0.14, 0.75], [0, 0.8]], steel, 7); else { q.tube(0, 0, 0, 0, 0.6, 0, 0.07, dark, 0.07, 6); q.tube(0, 0.6, 0, 0, 0.72, 0.18, 0.07, dark, 0.07, 6); } }
  if (COURSED.has(plain) && rng.chance(0.6)) { const q = on(w - 0.95, d * 0.15), b = a.tex('brick', color, 2.5); q.block(-0.45, 0, -0.35, 0.45, 1.5, 0.35, b, dark, 0.02); q.block(-0.52, 1.4, -0.42, 0.52, 1.55, 0.42, a.tex('panel', 0xc8c0b0, 2), undefined, 0.02); for (const x of [-0.2, 0.2]) q.lathe(x, 0, [[0.13, 1.55], [0.11, 1.95], [0.08, 1.95], [0.08, 1.7]], a.flat(0xa85a40), 7); solid(w - 1.4, d * 0.15 - 0.35, w - 0.5, d * 0.15 + 0.35, 1.5); }
  if (rng.chance(0.4)) { const q = on(w * 0.55, 1.1); q.tube(0, 0, 0, 0, 2.8, 0, 0.025, dark, 0.02, 4); for (let k = 0; k < 5; k++) q.tube(-0.5 + k * 0.06, 2.2 + k * 0.12, 0, 0.5 - k * 0.06, 2.2 + k * 0.12, 0, 0.012, dark, 0.012, 3); }
  if (rng.chance(0.3)) { const q = on(w * 0.82, 1.4).at(0, 0, 0, rng.range(-0.6, 0.6)); q.tube(0, 0, 0, 0, 0.7, 0, 0.035, dark, 0.035, 5); M.disc(q, 0, 0.95, 0.28, 0.5, 0, 0.05, a.flat(0xe4e4e0), 12); M.disc(q.at(0, 0, 0.03, Math.PI), 0, 0.95, -0.25, 0.5, 0, 0, a.flat(0xa8acae), 12); q.tube(0, 0.55, 0.15, 0, 0.95, 0.5, 0.015, dark, 0.03, 4); }
}
