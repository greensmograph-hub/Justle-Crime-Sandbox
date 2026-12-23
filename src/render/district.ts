import { houseOf, FLOOR, GROUND_FLOOR, lotFrame, skeleton, streetShop, type DistrictKind, type Lot } from '../world/city';
import { baysOf, signSpan } from '../world/facade';
import { brandOf } from '../world/brands';
import type { CityType } from '../world/types';
import type { Colliders } from '../game/physics';
import type { Rng } from '../core/rng';
import { emblem } from './flavor';
import type { MeshBuilder } from './mesh';
import * as M from './models';
import { overLot } from './rooftops';
import type { Layer } from './textures';

/** Wall colours that belong to a type of city. Districts it doesn't name keep the usual ones. */
export const PALETTES: Partial<Record<CityType, Partial<Record<DistrictKind, number[]>>>> = {
  border: { oldtown: [0xd8a070, 0xe0c090, 0xc87850, 0xd8b8a0], rowhouse: [0xe0b888, 0xd09070, 0xe8d0a0, 0xb8a888], suburb: [0xe8d4b0, 0xd8b890, 0xe0c8a8], downtown: [0xd8c8a8, 0xc8a888, 0xb8a898] },
  resort: { oldtown: [0xf0b8b0, 0xa8d8d0, 0xf4e0a8, 0xb8c8e8, 0xf0c8a0], rowhouse: [0xf8d0c0, 0xb0e0d0, 0xf0e8b0, 0xc8d0f0], downtown: [0xe8e8e8, 0xb8dce0, 0xf0d8c8], suburb: [0xf4e4d0, 0xc8e4dc, 0xf0d0c8, 0xf4ecc0] },
  mill: { oldtown: [0x8a4c3c, 0x7a5444, 0x9a6450, 0x6c4840], projects: [0x9a6a54, 0x8a7c70, 0x7a5c50], downtown: [0x9a8c7c, 0x8a5c4c, 0x7c8084], rowhouse: [0xa8604c, 0x8c8478, 0xa09070] },
  capital: { downtown: [0xe8e0cc, 0xd8d0bc, 0xb0b8bc, 0xe4dcd0], oldtown: [0xd8c8a8, 0xc8b8a0, 0xb88870, 0xe0d4bc] },
  oldport: { oldtown: [0x9a7a68, 0x7c8890, 0xb09880, 0x8a6458], rowhouse: [0x8aa0a8, 0xc8c0b0, 0x7c8c88, 0xb8a088], industrial: [0x7c8488, 0x946450, 0x6c7c78] },
};
const top = (l: Lot) => GROUND_FLOOR + (l.floors - 1) * FLOOR;

/** What gives a district's buildings their own cut, on top of the ledges and pipes every building has. */
export function dressDistrict(m: MeshBuilder, l: Lot, kind: DistrictKind, plain: Layer, color: number, rng: Rng, lite: boolean) {
  const a = overLot(m, l, lite), { w, d } = lotFrame(l), G = GROUND_FLOOR, H = top(l), bays = baysOf(l), step = w / bays, iron = a.flat(0x2a2c30), pale = a.tex('panel', 0xd8d0c0, 3), up = l.floors > 1, tone = (k: number) => M.shade(color, k), brand = brandOf(l), sign = streetShop(l) ? signSpan(l) : null, covers = (x: number, half: number) => !!sign && x + half > sign[0] - 0.1 && x - half < sign[1] + 0.1;
  if (brand && streetShop(l)) { const [p, q] = signSpan(l), mid = l.floors > 2 && Math.abs(q - 0.7 - w / 2) < 2.4 && Math.abs(p + 0.7 - w / 2) > Math.abs(q - 0.7 - w / 2), s = a.at(brand.biz === 'gas' ? p - 1 : mid ? p + 0.7 : q - 0.7, brand.biz === 'gas' ? 3.2 : 4.05, 0.75); s.box(-0.6, -0.08, -0.72, 0.6, 0, 0.6, iron); emblem(s, brand.emblem, brand.ink); }
  if (l.yard) { house(a, l, w, d, plain, color, rng, lite); return; }
  switch (kind) {
    case 'downtown': {
      if (!up) break;
      // Fins the whole way up on some, a lit band and a stone base on others, and a canopy over the lobby.
      const how = l.id % 3; if (how === 0) for (let i = 1; i < bays; i++) a.box(i * step - 0.09, G + 0.2, 0, i * step + 0.09, H + 1.5, 0.42, pale); else if (how === 1) { a.box(0, H - 0.2, 0, w, H + 0.15, 0.6, pale); a.face(0.2, H - 0.12, w - 0.2, H + 0.06, 0.61, a.flat([0x60c8ff, 0xffc060, 0xff6090][l.id % 9 % 3], 1)); } else for (let k = 1; k < Math.min(l.floors, 9); k += 3) a.box(0, G + k * FLOOR - 0.16, 0, w, G + k * FLOOR + 0.16, 0.36, a.tex(plain, tone(1.15), 3));
      if (!l.biz) { const c = w / 2; a.box(c - 1.5, 2.95, 0, c + 1.5, 3.12, 1.7, iron); a.face(c - 1.4, 2.98, c + 1.4, 3.09, 1.71, a.flat(0xffe8b8, 1)); for (const x of [c - 1.4, c + 1.4]) a.tube(x, 3.1, 1.6, x, 4.4, 0.05, 0.02, iron, 0.02, 4); }
      if (l.floors > 6 && l.id % 4 === 1 && w > 9) { const x = w - 0.5; a.box(x - 0.1, G + 1.5, 0, x + 0.1, Math.min(H, G + 14), 1.15, a.flat(0x24242a)); for (const s of [-1, 1]) { const f = s > 0 ? a.at(x + 0.11, 0, 1.1, Math.PI / 2) : a.at(x - 0.11, 0, 0.05, -Math.PI / 2); const Y = Math.min(H, G + 14) - 0.6, n = Math.floor((Y - G - 1.8) / 1.25); for (let i = 0; i < n; i++) f.face(0.2, Y - 1.05 - i * 1.25, 0.85, Y - i * 1.25, 0.01, a.flat(i % 2 ? 0xff5a48 : 0xffd060, 1)); } }
      break;
    }
    case 'oldtown': {
      if (!up) break;
      // A stepped or arched gable front over the cornice, shutters, and a sign on a bracket.
      const how = l.id % 4, c = w / 2, wall = a.tex(plain, color, 3), stone = pale;
      if (how === 0) for (let i = 0; i < 3; i++) { const r = w * (0.34 - i * 0.1); a.box(c - r, H + 0.3 + i * 0.75, -0.35, c + r, H + 1.05 + i * 0.75, 0.05, wall, stone); }
      else if (how === 1) { const n = 7, R = w * 0.3; for (let i = 0; i < n; i++) { const k = (i / n) * Math.PI, q = ((i + 1) / n) * Math.PI, P = (t: number, z: number) => [c + Math.cos(t) * R, H + 0.3 + Math.sin(t) * 1.6, z]; a.quad(P(k, 0.05), P(q, 0.05), [c, H + 0.3, 0.05], [c, H + 0.3, 0.05], wall); a.quad(P(q, -0.35), P(k, -0.35), [c, H + 0.3, -0.35], [c, H + 0.3, -0.35], wall); a.quad(P(k, 0.08), P(k, -0.38), P(q, -0.38), P(q, 0.08), stone); } M.disc(a, c, H + 0.95, 0.06, 0.36, 0, 0.06, a.flat(0xf4ecd8, 0.9), 12); }
      if (how > 1 && !lite && plain !== 'metal') { const s = a.flat([0x3a5a48, 0x6a3a30, 0x34506a, 0x5a5048][l.id % 16 >> 2]); for (let k = 1; k < Math.min(l.floors, 5); k++) for (let i = 0; i < bays; i++) for (const e of [-1, 1]) { const x = (i + 0.5) * step + e * step * 0.36, y = G + (k - 1) * FLOOR; a.box(x - 0.17, y + 0.75, 0, x + 0.17, y + 2.25, 0.07, s, s, false); } }
      if (l.biz && rng.chance(0.7)) { const x = Math.min(w - 0.5, signSpan(l)[0] + 0.3), y = 4.7, s = a.flat([0x7a2a24, 0x24503c, 0x24365a, 0x6a4a18][l.id % 4]); a.tube(x, y + 0.9, 0, x, y + 0.9, 1.25, 0.03, iron, 0.03, 4); a.box(x - 0.05, y, 0.35, x + 0.05, y + 0.8, 1.15, s, s, true); a.at(x + 0.055, y, 1.15, Math.PI / 2).face(0.1, 0.12, 0.7, 0.68, 0, a.flat(0xf0d890, 0.9)); a.at(x - 0.055, y, 0.35, -Math.PI / 2).face(0.1, 0.12, 0.7, 0.68, 0, a.flat(0xf0d890, 0.9)); }
      if (!lite && l.id % 5 === 2 && l.floors > 2) for (let i = 0; i < bays; i++) { const x = (i + 0.5) * step, y = G + FLOOR + 0.3; a.box(x - 0.55, y, 0, x + 0.55, y + 0.08, 0.5, iron); for (let j = 0; j <= 6; j++) a.tube(x - 0.5 + j / 6, y, 0.47, x - 0.5 + j / 6, y + 0.55, 0.47, 0.012, iron, 0.012, 3); a.box(x - 0.52, y + 0.53, 0.45, x + 0.52, y + 0.57, 0.49, iron); a.box(x - 0.4, y + 0.08, 0.2, x + 0.4, y + 0.3, 0.42, a.tex('leaves', 0xf0c0c0, 0.6)); }
      break;
    }
    case 'projects': {
      if (!up) break;
      // Balconies in stacks, dishes, and a painted wall here and there.
      const rail = a.tex('steel', [0x5a7a8a, 0x8a6a5a, 0x6a7a60][l.id % 3], 1.2); if (l.id % 3) for (let i = l.id % 2; i < bays; i += 2) for (let k = 1; k < l.floors; k++) { const x = (i + 0.5) * step, y = G + (k - 1) * FLOOR; if (k === 1 && covers(x, 1.2)) continue; if (lite) { a.quad([x - 1.2, y - 0.08, 0], [x + 1.2, y - 0.08, 0], [x + 1.2, y - 0.08, 1], [x - 1.2, y - 0.08, 1], pale); a.face(x - 1.2, y - 0.08, x + 1.2, y + 0.95, 1, rail); continue; } a.box(x - 1.2, y - 0.08, 0, x + 1.2, y + 0.06, 1, pale, pale); a.box(x - 1.2, y + 0.06, 0.94, x + 1.2, y + 0.95, 1, rail, rail, false); if (!lite) { for (const s of [-1.2, 1.14]) a.box(x + s, y + 0.06, 0, x + s + 0.06, y + 0.95, 0.94, rail, rail, false); const r = rng.next(); if (r < 0.25) a.box(x - 0.9, y + 0.5, 1.0, x + 0.1, y + 1.0, 1.02, a.tex('cloth', rng.pick([0xe8e0d0, 0xc85a4a, 0x5a80b8, 0xe0c060]), 1)); else if (r < 0.4) M.disc(a.at(x + 0.8, y + 1.15, 1), 0, 0, 0.16, 0.36, 0, 0, a.flat(0xd8d8d4), 9); } }
      if (l.id % 7 === 3) mural(a.at(w, 0, 0, Math.PI / 2), d, Math.min(H, 13), l.id); break;
    }
    case 'industrial': {
      // Sawtooth roofs, stacks and pipes, and a big painted number.
      const back = skeleton(l).s0 - 1.6; if (l.id % 3 === 0 && back > 5 && w > 9) { const n = 3, W = (w - 0.8) / n, glass = a.tex('panelWin', 0xc8d8d8, 1.6, 0.35), r = a.tex('metal', tone(0.9), 3); for (let i = 0; i < n; i++) { const x0 = 0.4 + i * W, x1 = x0 + W; a.quad([x0, H, -0.6], [x1, H, -0.6], [x0, H + 1.9, -0.6], [x0, H + 1.9, -0.6], r); a.quad([x1, H, -back], [x0, H, -back], [x0, H + 1.9, -back], [x0, H + 1.9, -back], r); a.quad([x0, H, -back], [x0, H, -0.6], [x0, H + 1.9, -0.6], [x0, H + 1.9, -back], glass); a.quad([x1, H, -0.6], [x1, H, -back], [x0, H + 1.9, -back], [x0, H + 1.9, -0.6], r); } }
      else if (l.id % 3 === 1) { const x = w - 1.6, s = a.tex('brick', 0xa06850, 2.5); a.lathe(x, -2, [[0.75, H], [0.55, H + 6.5], [0.68, H + 6.6], [0.68, H + 7], [0.4, H + 7]], s, 9); a.tube(x - 2.4, H + 0.7, -2, x - 0.6, H + 1.4, -2, 0.3, a.tex('steel', 0x9a9c98, 1.5), 0.3, 8); }
      if (!lite) { a.tube(0.3, G - 0.5, 0.25, w - 0.3, G - 0.5, 0.25, 0.11, a.tex('steel', 0x8a7a50, 1), 0.11, 6); for (let x = 0.8; x < w; x += 2.4) a.box(x - 0.05, G - 0.7, 0, x + 0.05, G - 0.3, 0.38, iron); } break;
    }
    case 'rowhouse': {
      if (!up) break;
      // Bay windows on two floors, and a little gable over every other house.
      const x = w * 0.68, bay = a.tex('panel', 0xe8e4d8, 2), glass = a.flat(0x6a8298, 0.7), n = Math.min(l.floors, 3); if (l.id % 3 !== 1) for (let k = covers(x, 1.1) ? 2 : 1; k < n; k++) { const y = G + (k - 1) * FLOOR + 0.35, F = [[x - 1.1, 0], [x - 0.65, 0.75], [x + 0.65, 0.75], [x + 1.1, 0]]; for (let i = 0; i < 3; i++) { const [p, q] = [F[i], F[i + 1]], at = (u: number, h: number, o = 0) => { const L = Math.hypot(q[0] - p[0], q[1] - p[1]), nx = -(q[1] - p[1]) / L, nz = (q[0] - p[0]) / L; return [p[0] + (q[0] - p[0]) * u - nx * -o * -1, y + h, p[1] + (q[1] - p[1]) * u + nz * o]; }; a.quad(at(0, 0), at(1, 0), at(1, 2.5), at(0, 2.5), bay); for (const [v0, v1] of lite ? [[0.6, 2.1]] : [[0.6, 1.32], [1.4, 2.1]]) a.quad(at(0.14, v0, 0.02), at(0.86, v0, 0.02), at(0.86, v1, 0.02), at(0.14, v1, 0.02), glass); } a.quad([F[0][0], y + 2.5, 0], [F[1][0], y + 2.5, 0.75], [F[2][0], y + 2.5, 0.75], [F[3][0], y + 2.5, 0], a.tex('shingle', 0x7a7674, 1.5)); a.quad([F[3][0], y, 0], [F[2][0], y, 0.75], [F[1][0], y, 0.75], [F[0][0], y, 0], bay); }
      if (l.id % 2) { const c = w / 2, r = w * 0.36, s = a.tex('shingle', [0x8a5a50, 0x5a6874, 0x74706a][l.id % 3], 1.8), g = a.tex(plain, color, 3); a.quad([c - r, H + 0.3, 0.1], [c + r, H + 0.3, 0.1], [c, H + 2.2, 0.1], [c, H + 2.2, 0.1], g); a.quad([c + r + 0.2, H + 0.2, 0.35], [c + r + 0.2, H + 0.2, -1.6], [c, H + 2.3, -1.6], [c, H + 2.3, 0.35], s); a.quad([c - r - 0.2, H + 0.2, -1.6], [c - r - 0.2, H + 0.2, 0.35], [c, H + 2.3, 0.35], [c, H + 2.3, -1.6], s); if (!lite) a.quad([c + r, H + 0.3, -1.6], [c - r, H + 0.3, -1.6], [c, H + 2.2, -1.6], [c, H + 2.2, -1.6], g); if (!lite) M.disc(a, c, H + 1.15, 0.12, 0.34, 0, 0.12, a.flat(0xffe0a0, 0.6), 10); }
      if (!l.biz) { const e = l.slant ? 0 : 1.4; a.box(e - 0.9, 2.62, 0, e + 0.9, 2.74, 0.95, bay); for (const s of [-0.82, 0.82]) a.tube(e + s, 0.15, 0.86, e + s, 2.62, 0.86, 0.05, bay, 0.05, 6); } break;
    }
  }
}

/** A painted end wall: big plain shapes, different on every building. */
function mural(a: ReturnType<typeof overLot>, w: number, h: number, n: number) {
  const C = [[0x2a6a8a, 0xf0b040, 0xe05a4a, 0xf4ecd8], [0x5a2a6a, 0xf08050, 0x40b0a0, 0xf8e070], [0x1f4a3a, 0xe8c050, 0xd84a3a, 0xf0e8d8]][n % 3], x0 = 0.8, x1 = w - 0.8, y0 = 0.6, y1 = h - 1, z = 0.05, X = (k: number) => x0 + (x1 - x0) * k, Y = (k: number) => y0 + (y1 - y0) * k;
  a.face(x0, y0, x1, y1, z, a.flat(C[0])); M.disc(a, X(0.68), Y(0.7), z + 0.03, Math.min(x1 - x0, y1 - y0) * 0.2, 0, z + 0.03, a.flat(C[1]), 18); for (let i = 0; i < 4; i++) a.quad([X(i * 0.24), y0, z + 0.02 + i * 0.012], [X(i * 0.24 + 0.4), y0, z + 0.02 + i * 0.012], [X(i * 0.24 + 0.2), Y(0.34 + ((i * 7 + n) % 4) * 0.09), z + 0.02 + i * 0.012], [X(i * 0.24 + 0.2), Y(0.34 + ((i * 7 + n) % 4) * 0.09), z + 0.02 + i * 0.012], a.flat(C[2 + (i % 2)]));
  // A bird over the hills.
  for (const s of [-1, 1]) a.quad([X(0.32), Y(0.78), z + 0.09], [X(0.32) + s * 1.3, Y(0.78) + 0.9, z + 0.09], [X(0.32) + s * 0.5, Y(0.78) + 0.25, z + 0.09], [X(0.32), Y(0.78) + 0.12, z + 0.09], a.flat(C[3]));
}

/** A house's pitched roof, over all but the strip at the back where the stairs come out, with a porch and a chimney. */
export const ROOF_DEEP = 0.62;
function house(a: ReturnType<typeof overLot>, l: Lot, w: number, d: number, plain: Layer, color: number, rng: Rng, lite: boolean) {
  const H = top(l), z1 = 0.55, z0 = -(skeleton(l).s0 - 1.7), rise = 1.5 + (l.id % 3) * 0.45, c = (z0 + z1) / 2, tile = a.tex('shingle', [0x7a5a50, 0x5c646c, 0x8a7c68, 0x54605a][l.id % 4], 2), wall = a.tex(plain, color, 3), white = a.tex('panel', 0xf0ece0, 2), over = 0.35, y = H + 0.3;
  if (l.id % 3 === 0) { // hipped
    const r = Math.min(w * 0.3, 3); a.quad([-over, y, z1], [w + over, y, z1], [w - r, y + rise, c], [r, y + rise, c], tile); a.quad([w + over, y, z0], [-over, y, z0], [r, y + rise, c], [w - r, y + rise, c], tile); a.quad([w + over, y, z1], [w + over, y, z0], [w - r, y + rise, c], [w - r, y + rise, c], tile); a.quad([-over, y, z0], [-over, y, z1], [r, y + rise, c], [r, y + rise, c], tile);
  } else {
    a.quad([-over, y, z1], [w + over, y, z1], [w + over, y + rise, c], [-over, y + rise, c], tile); a.quad([w + over, y, z0], [-over, y, z0], [-over, y + rise, c], [w + over, y + rise, c], tile); a.quad([w, H, 0], [w, H, z0], [w, y + rise - 0.1, c], [w, y + rise - 0.1, c], wall); a.quad([0, H, z0], [0, H, 0], [0, y + rise - 0.1, c], [0, y + rise - 0.1, c], wall);
    if (l.id % 3 === 1 && w > 9) { const g = w * 0.68, r = 1.6; a.quad([g - r, y + 0.05, z1 - 0.1], [g + r, y + 0.05, z1 - 0.1], [g, y + 1.45, z1 - 0.1], [g, y + 1.45, z1 - 0.1], wall); a.quad([g + r + 0.2, y, z1 + 0.1], [g + r + 0.2, y, c], [g, y + 1.6, c], [g, y + 1.6, z1 + 0.1], tile); a.quad([g - r - 0.2, y, c], [g - r - 0.2, y, z1 + 0.1], [g, y + 1.6, z1 + 0.1], [g, y + 1.6, c], tile); a.face(g - 0.4, y + 0.2, g + 0.4, y + 0.85, z1 - 0.08, a.flat(0xffe0a0, 0.6)); }
  }
  a.quad([w + over, y - 0.02, z1], [-over, y - 0.02, z1], [-over, y - 0.02, 0], [w + over, y - 0.02, 0], white); a.box(-over, y - 0.16, z1 - 0.04, w + over, y, z1 + 0.02, white);
  { const x = w * (l.id % 2 ? 0.2 : 0.84), b = a.tex('brick', 0xb07860, 2); a.box(x - 0.35, H, c - 0.75, x + 0.35, y + rise + 0.75, c - 0.15, b, a.flat(0x2a2624)); }
  // The porch, over the front door, and steps to it.
  // A duplex's porch covers both its doors.
  const duplex = houseOf(l) === 'duplex', p = duplex ? w + 0.1 : Math.min(w - 0.3, 3.4 + (l.id % 3) * 2);
  a.quad([-0.1, 2.72, 2], [p, 2.72, 2], [p, 3.2, 0], [-0.1, 3.2, 0], tile); a.box(-0.1, 2.58, 1.86, p, 2.72, 2, white); a.quad([p, 2.6, 0], [-0.1, 2.6, 0], [-0.1, 2.6, 1.9], [p, 2.6, 1.9], white); for (let x = 0.05; x < p; x += Math.max(1.5, (p - 0.25) / 3)) a.box(x, 0.15, 1.8, x + 0.14, 2.6, 1.94, white); a.tube(0.12, 0.95, 1.87, 0.12, 0.95, 0.05, 0.03, white, 0.03, 4);
  if (!lite && !duplex && p > 5) { const s = a.at(p - 1.5, 0.15, 0.35); M.bench(s, 1.3, a.tex('grain', 0xd8d0c0, 1.2), true); } if (rng.chance(0.25)) { const f = a.at(p + 0.1, 2.4, 0.2); f.tube(0, 0, 0, 0.1, 0.9, 1.1, 0.02, white, 0.02, 4); f.quad([0.1, 0.3, 0.4], [0.1, 0.55, 1.05], [0.1, 0.95, 1.05], [0.1, 0.7, 0.4], a.flat([0xc83a3a, 0x3a5a9a, 0xe0b040][l.id % 3])); }
}
/** Keeps people on the roof out of the pitched part. */
export function houseWalls(l: Lot, walls: Colliders) { const f = lotFrame(l), H = top(l), v1 = skeleton(l).s0 - 1.7, [p, q] = f.at(-0.3, -0.5), [r, s] = f.at(f.w + 0.3, v1); walls.add(Math.min(p, r), Math.min(q, s), Math.max(p, r), Math.max(q, s), H, H + 1.6); }

/** The top of a skyscraper, in front of the hut its stairs come out in. 6 carries the city's mast and stays flat. */
export function crown(m: MeshBuilder, l: Lot, plain: Layer, win: Layer, color: number, walls: Colliders | null, lite: boolean) {
  const a = overLot(m, l, lite), f = lotFrame(l), { w } = f, H = top(l), deep = skeleton(l).s0 - 1.9, x0 = 0.9, x1 = w - 0.9, z0 = -deep, z1 = -0.9, cx = w / 2, cz = (z0 + z1) / 2, wall = a.tex(plain, color, 3), glass = { ...a.tex(win, color, 3.2, 0), glow: 0 }, iron = a.flat(0x3a3e44), lit = (c: number) => a.flat(c, 1), red = lit(0xff3a28);
  const tier = (k: number, y0: number, y1: number) => { const p = [x0 + (cx - x0) * k, z0 + (cz - z0) * k, x1 + (cx - x1) * k, z1 + (cz - z1) * k]; a.box(p[0], y0, p[1], p[2], y1, p[3], glass, wall); a.box(p[0] - 0.15, y1 - 0.35, p[1] - 0.15, p[2] + 0.15, y1, p[3] + 0.15, wall); return p; };
  if (l.crown === 6) return; let h = 0;
  switch (l.crown) {
    case 1: { tier(0, H, H + 6.4); tier(0.25, H + 6.4, H + 12.8); tier(0.5, H + 12.8, H + 17.6); a.loft([cx - 1.3, cz - 1.1, cx + 1.3, cz + 1.1], H + 17.6, [cx - 0.1, cz - 0.1, cx + 0.1, cz + 0.1], H + 23, a.tex('steel', 0x7ab0a0, 2)); a.tube(cx, H + 23, cz, cx, H + 32, cz, 0.12, iron, 0.03, 5); a.blob(cx, H + 32, cz, 0.2, 0.2, 0.2, red, 1, 0, 5, 3); h = 6.4; break; }
    case 2: { const p = [x0, z0, x1, z1]; a.loft(p, H, [x0, z0, x0 + 0.6, z1], H + 11, { ...glass }, wall); a.box(x0 - 0.05, H + 10.8, z0, x0 + 0.7, H + 11.2, z1, lit(0x70d0ff)); h = 5; break; }
    case 3: { tier(0, H, H + 4); a.lathe(cx, cz, [[Math.min(w, deep) * 0.42, H + 4], [Math.min(w, deep) * 0.42, H + 4.3], [Math.min(w, deep) * 0.36, H + 7], [Math.min(w, deep) * 0.2, H + 9], [0.2, H + 9.8], [0, H + 9.9]], a.tex('steel', 0xd8b060, 2), 14); a.tube(cx, H + 9.8, cz, cx, H + 15, cz, 0.09, iron, 0.03, 5); a.blob(cx, H + 15, cz, 0.18, 0.18, 0.18, red, 1, 0, 5, 3); h = 4; break; }
    case 4: { // a landing pad
      const r = Math.min(w / 2 - 0.4, deep / 2 - 0.3, 5.5); for (const s of [-1, 1]) for (const t of [-1, 1]) a.tube(cx + s * r * 0.6, H, cz + t * r * 0.6, cx + s * r * 0.7, H + 2.6, cz + t * r * 0.7, 0.16, iron, 0.16, 6); a.lathe(cx, cz, [[r - 0.2, H + 2.4], [r, H + 2.6], [r, H + 2.85], [0, H + 2.85]], [iron, iron, a.flat(0x4a4e54)], 16); const y = H + 2.87, Y = lit(0xf0d040), bar = (p: number, q: number, u: number, v: number) => a.quad([cx + p, y, cz + v], [cx + u, y, cz + v], [cx + u, y, cz + q], [cx + p, y, cz + q], Y); bar(-1, -1.2, -0.65, 1.2); bar(0.65, -1.2, 1, 1.2); bar(-0.65, -0.17, 0.65, 0.17); for (let i = 0; i < 8; i++) { const k = (i / 8) * Math.PI * 2; a.blob(cx + Math.cos(k) * (r - 0.3), y + 0.05, cz + Math.sin(k) * (r - 0.3), 0.09, 0.09, 0.09, i % 2 ? red : lit(0x60ff90), i, 0, 5, 3); } h = 2.85; break;
    }
    default: { tier(0, H, H + 5); for (let i = 0; i <= 6; i++) { const x = x0 + ((x1 - x0) * i) / 6; a.box(x - 0.14, H + 5, z1 - 0.3, x + 0.14, H + 9, z1, wall); } a.box(x0, H + 8.6, z1 - 0.3, x1, H + 9, z1, wall); a.box(x0 + 0.4, H + 5.6, z1 - 0.2, x1 - 0.4, H + 8.2, z1 - 0.05, lit([0xff5a70, 0x60a0ff, 0xffb040][l.id % 3])); h = 5; }
  }
  const [p, q] = f.at(x0, 0.9), [r, s] = f.at(x1, deep); walls?.add(Math.min(p, r), Math.min(q, s), Math.max(p, r), Math.max(q, s), H, H + h);
}
