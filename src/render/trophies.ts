import { FURN, type TrophyKind } from '../sim/data';
import * as M from './models';
import type { Shape } from './shape';

const TAU = Math.PI * 2;
/** Pieces that are only for show, 60 to 1,300 triangles each. They stand like all furniture: back at z = 0, front toward you. */
export function trophies(a: Shape, kind: TrophyKind) {
  const { w, d, h } = FURN[kind], c = w / 2, m = d / 2, gold = a.flat(0xe8b83c), brass = a.flat(0xb89040), chrome = a.flat(0xa4aab0), dark = a.flat(0x24242a), wood = a.tex('grain', 0x7a4a30, 1), deep = a.tex('grain', 0x52302a, 1), marble = a.flat(0xe6e2da);
  /** A pillar or cabinet to stand something on, with a small brass plate. */
  const plinth = (top: number, p = deep, x0 = 0, x1 = w, z1 = d) => { a.block(x0, 0, 0, x1, 0.08, z1, p); a.block(x0 + 0.03, 0.08, 0.03, x1 - 0.03, top - 0.05, z1 - 0.03, p); a.block(x0, top - 0.05, 0, x1, top, z1, p); a.face((x0 + x1) / 2 - 0.09, top * 0.72, (x0 + x1) / 2 + 0.09, top * 0.72 + 0.055, z1 - 0.026, brass); };
  /** A head and shoulders. */
  const head = (x: number, y: number, z: number, k: number, p = marble) => {
    a.lathe(x, z, [[0.1 * k, y], [0.17 * k, y + 0.12 * k], [0.18 * k, y + 0.17 * k], [0.075 * k, y + 0.25 * k], [0.06 * k, y + 0.33 * k]], p, 10, 1.15, 0.75); a.blob(x, y + 0.43 * k, z + 0.01 * k, 0.082 * k, 0.12 * k, 0.1 * k, p, 3, 0.02, 10, 7);
    a.taper([x - 0.012 * k, y + 0.39 * k, x + 0.012 * k, y + 0.46 * k], z + 0.09 * k, [x - 0.016 * k, y + 0.39 * k, x + 0.016 * k, y + 0.41 * k], z + 0.13 * k, p); for (const s of [-1, 1]) a.blob(x + s * 0.083 * k, y + 0.43 * k, z, 0.014 * k, 0.03 * k, 0.02 * k, p, 2, 0, 5, 3);
  };
  switch (kind) {
    case 'armchair': {
      const p = a.tex('fabric', 0x6e2c22, 0.6), stud = a.flat(0xc09a50); for (const x of [0.09, w - 0.09]) for (const z of [0.09, d - 0.09]) a.tube(x, 0, z, x, 0.12, z, 0.022, deep, 0.032, 7);
      a.cushion(0.04, 0.1, 0.04, w - 0.04, 0.3, d - 0.04, p, 0.04); a.cushion(0.17, 0.28, 0.2, w - 0.17, 0.47, d - 0.02, p, 0.07, 0.03); a.cushion(0.1, 0.28, 0.02, w - 0.1, h - 0.03, 0.24, p, 0.09, 0.02);
      for (const x of [0.02, w - 0.19]) { a.cushion(x, 0.12, 0.08, x + 0.17, 0.62, d - 0.03, p, 0.07, 0.02); for (let i = 0; i < 6; i++) a.tube(x + 0.085, 0.2 + i * 0.065, d - 0.035, x + 0.085, 0.2 + i * 0.065, d - 0.022, 0.009, stud, 0.005, 5, true); }
      for (let r = 0; r < 3; r++) for (let i = 0; i < 4 - (r % 2); i++) a.tube(0.24 + (r % 2) * 0.077 + i * 0.155, 0.6 + r * 0.13, 0.232, 0.24 + (r % 2) * 0.077 + i * 0.155, 0.6 + r * 0.13, 0.25, 0.014, a.flat(0x50201a), 0.008, 6, true);
      break;
    }
    case 'hatstand': {
      a.lathe(c, m, [[0.21, 0], [0.2, 0.03], [0.07, 0.07], [0.025, 0.14], [0.022, 0.9], [0.035, 0.94], [0.022, 0.98], [0.02, h - 0.08], [0.034, h - 0.04], [0, h]], deep, 10);
      for (let i = 0; i < 6; i++) { const k = (i / 6) * TAU, x = Math.cos(k), z = Math.sin(k), y = h - 0.18 - (i % 2) * 0.22; a.tube(c, y, m, c + x * 0.15, y + 0.07, m + z * 0.15, 0.012, deep, 0.012, 5); a.tube(c + x * 0.15, y + 0.07, m + z * 0.15, c + x * 0.17, y + 0.12, m + z * 0.17, 0.014, brass, 0.016, 5, true); }
      for (const [i, col, band] of [[0, 0x3a3632, 0x141414], [2, 0x8a7450, 0x3a2a1a], [3, 0x54585e, 0x801c1c]] as const) { const k = (i / 6) * TAU, x = c + Math.cos(k) * 0.13, z = m + Math.sin(k) * 0.13, y = h - 0.14 - (i % 2) * 0.22, p = a.flat(col); a.lathe(x, z, [[0.115, y + 0.01], [0.118, y], [0.07, y + 0.012], [0.07, y + 0.03], [0.066, y + 0.09], [0.045, y + 0.105], [0, y + 0.095]], [p, p, a.flat(band), p], 10); }
      break;
    }
    case 'chess': {
      M.roundTable(a, c, m, 0.38, 0.72, wood); const s = 0.056, x0 = c - 4 * s, z0 = m - 4 * s, y = 0.735; a.block(x0 - 0.025, 0.72, z0 - 0.025, x0 + 8 * s + 0.025, y, z0 + 8 * s + 0.025, deep); const lt = a.flat(0xe6d6b0), dk = a.flat(0x4a3022);
      for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) a.quad([x0 + i * s, y + 0.001, z0 + (j + 1) * s], [x0 + (i + 1) * s, y + 0.001, z0 + (j + 1) * s], [x0 + (i + 1) * s, y + 0.001, z0 + j * s], [x0 + i * s, y + 0.001, z0 + j * s], (i + j) % 2 ? lt : dk);
      const men: [number, number, number, number][] = [[4, 0, 0, 0.19], [3, 0, 0, 0.17], [0, 0, 0, 0.1], [7, 1, 0, 0.12], [5, 2, 0, 0.12], [1, 1, 0, 0.075], [2, 2, 0, 0.075], [6, 1, 0, 0.075], [4, 3, 0, 0.075], [4, 7, 1, 0.19], [3, 6, 1, 0.17], [0, 7, 1, 0.1], [2, 5, 1, 0.12], [1, 6, 1, 0.075], [3, 4, 1, 0.075], [6, 6, 1, 0.075], [7, 5, 1, 0.075]];
      for (const [i, j, side, t] of men) { const p = a.flat(side ? 0xf0e6cc : 0x2a201c); a.lathe(x0 + (i + 0.5) * s, z0 + (j + 0.5) * s, [[0.02, y], [0.018, y + 0.012], [0.008, y + t * 0.55], [0.015, y + t * 0.75], [0, y + t]], p, 6); } break;
    }
    case 'goldphone': {
      plinth(0.85, marble); const y = 0.85; a.loft([0.09, 0.07, w - 0.09, d - 0.07], y, [0.14, 0.09, w - 0.14, d - 0.17], y + 0.16, gold); M.disc(a.at(0, 0, 0), c, y + 0.09, d - 0.105, 0.075, 0.03, d - 0.095, a.flat(0xf6d468), 12); for (let i = 0; i < 9; i++) { const k = i * 0.58 + 0.4; a.tube(c + Math.cos(k) * 0.055, y + 0.09 + Math.sin(k) * 0.055, d - 0.103, c + Math.cos(k) * 0.055, y + 0.09 + Math.sin(k) * 0.055, d - 0.09, 0.009, a.flat(0x7a5a18), 0.009, 5, true); }
      for (const s of [-1, 1]) { a.tube(c + s * 0.09, y + 0.16, m - 0.03, c + s * 0.09, y + 0.22, m - 0.03, 0.012, gold, 0.014, 6); a.lathe(c + s * 0.13, m - 0.03, [[0.034, y + 0.2], [0.04, y + 0.225], [0.03, y + 0.27], [0, y + 0.28]], gold, 9); } a.tube(c - 0.12, y + 0.26, m - 0.03, c + 0.12, y + 0.26, m - 0.03, 0.02, gold, 0.02, 8);
      a.lathe(c, m, [[0.2, y + 0.002], [0.2, y + 0.012], [0, y + 0.013]], a.tex('fabric', 0x6a1c30, 0.3), 12); a.at(0, 0, 0).face(c - 0.07, y + 0.31, c + 0.07, h - 0.02, 0.05, brass); break;
    }
    case 'photos': {
      const frames = [0x2a2422, 0x9a7a48, 0x5a3a28, 0xb8bcc0], skin = [0x8a5a3c, 0xd8a880, 0x5c3a28, 0xc89068, 0xe8c4a0]; let n = 0; a.block(0.02, 0.98, 0, w - 0.02, h, 0.012, a.flat(0x6a4c34));
      for (const [x, y, fw, fh] of [[0.06, 1.48, 0.4, 0.42], [0.5, 1.55, 0.3, 0.35], [0.84, 1.44, 0.44, 0.46], [1.32, 1.56, 0.22, 0.3], [0.08, 1.06, 0.3, 0.36], [0.42, 1.04, 0.5, 0.42], [0.96, 1.04, 0.26, 0.34], [1.26, 1.06, 0.28, 0.42]] as const) {
        const q = a.at(0, 0, 0.012), who = fw > 0.38 ? 3 : 1; M.picture(q, x, y, fw, fh, a.flat(frames[n % 4]), a.flat([0x8a9aa0, 0xb0a078, 0x70828c, 0xa08c80][n % 4]));
        for (let i = 0; i < who; i++) { const px = x + fw * (who > 1 ? 0.28 + i * 0.22 : 0.5), r = fh * (who > 1 ? 0.075 : 0.12), py = y + fh * (0.55 + (i % 2) * 0.05); M.disc(q, px, py, 0.033, r, 0, 0.034, a.flat(skin[(n + i * 2) % 5]), 8); q.quad([px - r * 1.7, y + 0.045, 0.032], [px + r * 1.7, y + 0.045, 0.032], [px + r * 0.9, py - r, 0.032], [px - r * 0.9, py - r, 0.032], a.flat([0x3a3a44, 0x8a2c30, 0x2c4a6a, 0x4a5a38][(n + i) % 4])); }
        n++;
      }
      for (let i = 0; i < 3; i++) a.tube(0.3 + i * 0.5, 0, 0.03, 0.3 + i * 0.5, 1, 0.012, 0.014, deep, 0.014, 5); break;
    }
    case 'framedbat': {
      a.block(0, 1.15, 0, w, h, 0.03, deep); a.face(0.05, 1.2, w - 0.05, h - 0.05, 0.034, a.tex('fabric', 0x7a1c24, 0.3)); for (const [x0, y0, x1, y1] of [[0, 1.15, w, 1.2], [0, h - 0.05, w, h], [0, 1.2, 0.05, h - 0.05], [w - 0.05, 1.2, w, h - 0.05]]) a.block(x0, y0, 0.03, x1, y1, d, wood);
      const y = 1.5, p = a.tex('grain', 0xd8b078, 0.6), n: [number, number][] = [[0.13, 0.026], [0.15, 0.015], [0.5, 0.017], [0.78, 0.034], [1.02, 0.036], [1.08, 0.024]]; for (let i = 1; i < n.length; i++) a.tube(n[i - 1][0], y, 0.055, n[i][0], y, 0.055, n[i - 1][1], i < 3 ? a.flat(0x2a2422) : p, n[i][1], 9, i === n.length - 1);
      for (const x of [0.3, 0.9]) a.block(x - 0.015, y - 0.055, 0.03, x + 0.015, y - 0.02, 0.085, brass); a.face(c - 0.13, 1.25, c + 0.13, 1.32, 0.038, brass); for (const x of [0.12, w - 0.12]) a.tube(x, 0, 0.05, x, 1.16, 0.02, 0.016, deep, 0.016, 5); break;
    }
    case 'guncase': {
      a.block(0, 0, 0, w, 0.5, d - 0.03, wood); for (const x of [0.04, c + 0.01]) M.cupboard(a, x, 0.06, x + c - 0.05, 0.46, d - 0.03, wood, true, x < 0.1); a.box(0.03, 0.5, 0, w - 0.03, h - 0.08, 0.03, a.tex('fabric', 0x2c4a34, 0.3)); for (const x of [0, w - 0.05]) a.block(x, 0.5, 0, x + 0.05, h - 0.08, d, wood); a.block(0, h - 0.08, 0, w, h, d, wood);
      for (const y of [0.66, 1.42]) a.block(0.05, y, 0.03, w - 0.05, y + 0.05, 0.13, deep);
      for (let i = 0; i < 5; i++) { const x = 0.17 + i * 0.19, z = 0.14, long = i % 2 ? 1.62 : 1.72; a.tube(x, 0.98, z, x, long, z, 0.013, a.flat(0x30343a), 0.011, 6, true); a.block(x - 0.022, 0.82, z - 0.03, x + 0.022, 1.02, z + 0.03, a.flat(0x3c4046)); a.taper([x - 0.02, 0.84, x + 0.02, 0.94], z - 0.02, [x - 0.02, 0.88, x + 0.02, 0.96], z + 0.03, wood); a.block(x - 0.022, 0.55, z - 0.045, x + 0.022, 0.84, z + 0.05, a.tex('grain', i % 2 ? 0x9a6238 : 0x4a2e20, 0.7), undefined, 0.014); if (i !== 2) a.block(x - 0.017, 1.05, z - 0.005, x + 0.017, 1.3, z + 0.03, a.tex('grain', i % 2 ? 0x9a6238 : 0x4a2e20, 0.7), undefined, 0.01); }
      for (const x of [0.05, c, w - 0.05]) a.tube(x, 0.5, d - 0.012, x, h - 0.08, d - 0.012, 0.012, deep, 0.012, 4); break;
    }
    case 'rug': {
      const r = a.tex('fabric', 0x7a1f2a, 0.5), b = a.tex('fabric', 0x20304e, 0.5), g = a.tex('fabric', 0xc8a058, 0.5), flat = (x: number, z: number, y: number, p = r) => a.quad([x, y, d - z], [w - x, y, d - z], [w - x, y, z], [x, y, z], p); flat(0.07, 0, 0.006, b); flat(0.17, 0.1, 0.008, g); flat(0.2, 0.13, 0.01, r); flat(0.42, 0.35, 0.012, b); flat(0.45, 0.38, 0.014, r);
      const star = (x: number, z: number, q: number, y: number, p = g) => a.quad([x, y, z + q], [x + q * 1.4, y, z], [x, y, z - q], [x - q * 1.4, y, z], p); star(c, m, 0.42, 0.016); star(c, m, 0.36, 0.018, b); star(c, m, 0.2, 0.02); star(c, m, 0.12, 0.021, r);
      for (const x of [0.3, w - 0.3]) for (let i = 0; i < 6; i++) star(x, 0.3 + i * 0.24, 0.07, 0.013); for (let i = 0; i < 8; i++) for (const z of [0.24, d - 0.24]) star(0.52 + i * 0.223, z, 0.055, 0.013);
      for (let i = 0; i < 24; i++) for (const s of [0, 1]) { const z = 0.03 + (i * (d - 0.06)) / 23; a.quad([s ? w - 0.07 : 0, 0.005, z + 0.018], [s ? w : 0.07, 0.005, z + 0.018], [s ? w : 0.07, 0.005, z - 0.018], [s ? w - 0.07 : 0, 0.005, z - 0.018], a.flat(0xe0d4b0)); } break;
    }
    case 'modelship': {
      plinth(0.8); const y = 0.86, hull = a.tex('grain', 0x7a4426, 0.4), sail = a.flat(0xf0e8d4), rope = a.flat(0x4a3828); for (const x of [0.32, 0.76]) a.block(x, 0.8, m - 0.07, x + 0.03, y + 0.03, m + 0.07, deep);
      const ribs: [number, number, number][] = [[0.12, 0.012, 0.15], [0.24, 0.07, 0.115], [0.45, 0.09, 0.1], [0.7, 0.085, 0.105], [0.9, 0.06, 0.14]];
      for (let i = 1; i < ribs.length; i++) { const [x0, b0, t0] = ribs[i - 1], [x1, b1, t1] = ribs[i]; for (const s of [-1, 1]) { const A = [x0, y, m], B = [x1, y, m], C = [x1, y + t1, m + s * b1], D = [x0, y + t0, m + s * b0]; if (s > 0) a.quad(A, B, C, D, hull); else a.quad(B, A, D, C, hull); } a.quad([x0, y + t0 - 0.01, m + b0], [x1, y + t1 - 0.01, m + b1], [x1, y + t1 - 0.01, m - b1], [x0, y + t0 - 0.01, m - b0], a.tex('grain', 0xc89a60, 0.3)); }
      a.block(0.78, y + 0.1, m - 0.06, 0.91, y + 0.19, m + 0.06, hull); a.quad([0.9, y, m + 0.005], [0.9, y + 0.14, m + 0.06], [0.9, y + 0.14, m - 0.06], [0.9, y, m - 0.005], hull); a.tube(0.14, y + 0.14, m, 0.02, y + 0.21, m, 0.007, deep, 0.004, 5);
      for (const [x, t, k] of [[0.32, 0.56, 0.9], [0.54, 0.65, 1], [0.76, 0.5, 0.75]] as const) { a.tube(x, y + 0.08, m, x, y + t, m, 0.008, deep, 0.005, 5); for (let i = 0; i < 3; i++) { const y0 = y + 0.17 + i * 0.15 * k, y1 = y0 + 0.13 * k, u0 = (0.17 - i * 0.03) * k, u1 = u0 - 0.025; for (const s of [0, 1]) { const A = [x - 0.03, y0, m + u0], B = [x - 0.03, y0, m - u0], C = [x + 0.004, y1, m - u1], D = [x + 0.004, y1, m + u1]; if (s) a.quad(A, B, C, D, sail); else a.quad(B, A, D, C, sail); } a.tube(x, y1, m - u1, x, y1, m + u1, 0.005, rope, 0.005, 4); } for (const s of [-1, 1]) a.tube(x, y + t - 0.04, m, x + 0.05, y + 0.1, m + s * 0.075, 0.002, rope, 0.002, 3); }
      break;
    }
    case 'engine': {
      const block = a.tex('steel', 0x8a2a24, 0.8); for (const x of [0.12, w - 0.16]) { a.block(x, 0, 0.08, x + 0.04, 0.05, d - 0.08, dark); a.block(x, 0.05, m - 0.03, x + 0.04, 0.4, m + 0.03, dark); } a.loft([0.14, m - 0.14, w - 0.14, m + 0.14], 0.3, [0.1, m - 0.18, w - 0.1, m + 0.18], 0.44, dark); a.block(0.1, 0.42, m - 0.18, w - 0.1, 0.68, m + 0.18, block);
      for (const s of [-1, 1]) { const z = m + s * 0.17; a.block(0.1, 0.66, z - 0.09, w - 0.1, 0.78, z + 0.09, chrome); a.cushion(0.12, 0.78, z - 0.07, w - 0.12, 0.86, z + 0.07, chrome, 0.03, 0.01); for (let i = 0; i < 4; i++) { const x = 0.2 + i * 0.165; a.tube(x, 0.7, z + s * 0.08, x, 0.58, z + s * 0.15, 0.022, chrome, 0.022, 7); a.tube(x, 0.58, z + s * 0.15, x + 0.05, 0.46, z + s * 0.15, 0.022, chrome, 0.022, 7); a.tube(x, 0.86, z, x, 0.88, z, 0.012, dark, 0.012, 5, true); a.tube(x, 0.86, z, c, 0.93, m, 0.006, a.flat(0xc83020), 0.006, 4); } a.tube(0.18, 0.45, z + s * 0.15, w - 0.1, 0.45, z + s * 0.15, 0.03, chrome, 0.03, 8, true); }
      a.block(0.26, 0.76, m - 0.07, w - 0.26, 0.95, m + 0.07, chrome); a.lathe(c, m, [[0.06, 0.94], [0.06, 1], [0.17, 1], [0.175, 1.02], [0.175, 1.07], [0.17, 1.09], [0.03, 1.1], [0.02, h], [0, h]], [dark, chrome, chrome, dark, chrome], 14);
      const side = a.at(0.1, 0, m, -Math.PI / 2); for (const [x, y, r] of [[0, 0.5, 0.09], [0.1, 0.66, 0.05], [-0.09, 0.7, 0.045]]) M.disc(side, x, y, 0.03, r, 0, 0.05, chrome, 12); break;
    }
    case 'strongdoor': {
      a.block(0.1, 0, 0.02, w - 0.1, 0.12, d - 0.02, dark); const y = 0.93, q = a.tex('steel', 0xb8bcc0, 0.8), s = a.tex('steel', 0x8c9094, 0.8), r = 0.75; const f = d - 0.1;
      M.disc(a, c, y, 0.12, r, r, f, s, 24); M.disc(a, c, y, f, r, r * 0.94, f + 0.02, chrome, 24); M.disc(a, c, y, f + 0.02, r * 0.94, r * 0.62, f + 0.02, q, 24); M.disc(a, c, y, f + 0.02, r * 0.62, r * 0.58, f, dark, 24); M.disc(a, c, y, f, r * 0.58, 0, f + 0.01, s, 24); M.disc(a.back(w, 0.24), c, y, 0.12, r, 0, 0.12, s, 24);
      for (let i = 0; i < 12; i++) { const k = (i / 12) * TAU; a.tube(c + Math.cos(k) * 0.58, y + Math.sin(k) * 0.58, f + 0.015, c + Math.cos(k) * 0.58, y + Math.sin(k) * 0.58, f + 0.045, 0.036, chrome, 0.03, 8, true); }
      for (let i = 0; i < 5; i++) { const k = (i / 5) * TAU + 0.3; a.tube(c, y, d - 0.03, c + Math.cos(k) * 0.24, y + Math.sin(k) * 0.24, d - 0.03, 0.016, brass, 0.016, 6); a.blob(c + Math.cos(k) * 0.26, y + Math.sin(k) * 0.26, d - 0.03, 0.03, 0.03, 0.03, brass, i, 0, 7, 4); } a.tube(c, y, f, c, y, d - 0.005, 0.05, brass, 0.04, 10, true); a.tube(c - 0.26, y + 0.3, f, c - 0.26, y + 0.3, f + 0.05, 0.05, dark, 0.045, 10, true); break;
    }
    case 'neonsign': {
      a.block(0.1, 0, 0, w - 0.1, 0.05, d, dark); for (const x of [0.2, w - 0.2]) a.tube(x, 0.05, 0.12, x, 1.1, 0.12, 0.018, dark, 0.018, 6); a.block(0, 1.02, 0.08, w, h, 0.16, dark, undefined, 0.02);
      const pink = a.flat(0xff5a9a, 1), blue = a.flat(0x50d8ff, 1), yellow = a.flat(0xffd050, 1), z = 0.2, run = (p: number[], q: typeof pink, r = 0.013) => { for (let i = 2; i < p.length; i += 2) a.tube(p[i - 2], p[i - 1], z, p[i], p[i + 1], z, r, q, r, 6, true); };
      run([0.05, 1.07, w - 0.05, 1.07, w - 0.05, h - 0.05, 0.05, h - 0.05, 0.05, 1.07], blue, 0.01); run([0.18, 1.78, 0.5, 1.78, 0.34, 1.5, 0.18, 1.78], pink); run([0.34, 1.5, 0.34, 1.24], pink); run([0.24, 1.22, 0.44, 1.22], pink); run([0.24, 1.67, 0.44, 1.67], yellow, 0.01); run([0.4, 1.7, 0.52, 1.9], yellow, 0.007);
      for (const [x, s] of [[0.62, [0, 0, 0, 1, 0.8, 1, 0.8, 0.55, 0, 0.55, 1, 0.5, 1, 0, 0, 0]], [0.82, [0, 0, 0.5, 1, 1, 0]], [0.82, [0.2, 0.36, 0.8, 0.36]], [1.02, [0, 0, 0, 1, 1, 1, 1, 0.55, 0, 0.55, 1, 0]]] as [number, number[]][]) run(s.map((v, i) => (i % 2 ? 1.36 + v * 0.3 : x + v * 0.15)), pink); run([0.62, 1.24, 1.15, 1.24], blue); break;
    }
    case 'bigwheel': {
      a.block(0.2, 0, 0.02, w - 0.2, 0.07, d, deep); for (const s of [-1, 1]) a.tube(c + s * 0.3, 0.06, 0.2, c, 1.12, 0.14, 0.03, deep, 0.025, 7); const y = 1.12, n = 20, r = 0.56, z = 0.28; M.disc(a, c, y, 0.22, r + 0.03, r + 0.03, z + 0.01, wood, 24); M.disc(a, c, y, z + 0.01, r + 0.03, r, z + 0.01, brass, 24); M.disc(a.back(w, 0.44), c, y, 0.22, r + 0.03, 0, 0.22, wood, 24);
      const col = [0xc02830, 0xf0ece0, 0x24242a, 0xe8b83c, 0x2a5a9a]; for (let i = 0; i < n; i++) { const k = (i / n) * TAU, e = ((i + 1) / n) * TAU, P = (q: number, t: number) => [c + Math.cos(q) * t, y + Math.sin(q) * t, z]; a.quad(P(k, r), P(e, r), P(e, 0.16), P(k, 0.16), a.flat(col[i % 5])); a.tube(c + Math.cos(k) * (r + 0.01), y + Math.sin(k) * (r + 0.01), z, c + Math.cos(k) * (r + 0.01), y + Math.sin(k) * (r + 0.01), z + 0.05, 0.008, chrome, 0.008, 4, true); }
      M.disc(a, c, y, z, 0.17, 0.05, z + 0.05, brass, 14); M.disc(a, c, y, z + 0.05, 0.05, 0, z + 0.07, gold, 10); a.tube(c, y + r - 0.02, z + 0.06, c, h - 0.02, z - 0.02, 0.006, a.flat(0xc02830), 0.028, 5, true); break;
    }
    case 'citykey': {
      plinth(0.95, deep); a.cushion(0.06, 0.95, 0.05, w - 0.06, 1.04, d - 0.05, a.tex('fabric', 0x26407a, 0.4), 0.04, 0.03); a.block(0.05, 0.95, 0.03, w - 0.05, h, 0.05, a.tex('fabric', 0x26407a, 0.4)); const y = 1.27, z = 0.085;
      for (let i = 0; i < 12; i++) { const k = (i / 12) * TAU, e = ((i + 1) / 12) * TAU; a.tube(0.16 + Math.cos(k) * 0.065, y + Math.sin(k) * 0.065, z, 0.16 + Math.cos(e) * 0.065, y + Math.sin(e) * 0.065, z, 0.016, gold, 0.016, 6); } a.tube(0.225, y, z, 0.5, y, z, 0.016, gold, 0.014, 8, true); for (const [x, l] of [[0.42, 0.075], [0.46, 0.055], [0.49, 0.08]]) a.block(x - 0.012, y - l, z - 0.01, x + 0.012, y, z + 0.01, gold); a.tube(0.24, y, z, 0.26, y, z, 0.026, gold, 0.026, 8, true); a.tube(0.44, 1.09, m, 0.16, 1.09, m + 0.05, 0.012, a.flat(0xf0ece0), 0.012, 6, true); break;
    }
    case 'beertap': {
      // A length of bar with a barrel under it and three taps on a brass column.
      a.block(0.02, 0, 0.04, w - 0.02, 0.98, d - 0.08, wood); M.panelled(a, 0.08, 0.1, w - 0.08, 0.9, d - 0.08, 0.015, 0.06, wood); a.block(0, 0.98, 0, w, 1.04, d, deep); a.tube(0.02, 0.14, d - 0.03, w - 0.02, 0.14, d - 0.03, 0.02, brass, 0.02, 8, true);
      for (const x of [c - 0.22, c + 0.22]) a.lathe(x, m, [[0.06, 1.04], [0.055, 1.06], [0.032, 1.08], [0.03, 1.3]], brass, 10); a.tube(c - 0.34, 1.33, m, c + 0.34, 1.33, m, 0.05, gold, 0.05, 12, true);
      for (const [i, col] of [[-1, 0x7a1c24], [0, 0x1c3a2a], [1, 0x20242c]] as const) { const x = c + i * 0.22; a.tube(x, 1.33, m + 0.04, x, 1.31, m + 0.13, 0.016, brass, 0.014, 7); a.tube(x, 1.31, m + 0.13, x, 1.24, m + 0.14, 0.014, brass, 0.01, 7, true); a.lathe(x, m + 0.02, [[0.012, 1.37], [0.014, 1.42], [0.028, 1.46], [0.03, 1.55], [0.018, 1.59], [0, 1.6]], a.flat(col), 8); }
      a.block(c - 0.3, 1.04, m + 0.06, c + 0.3, 1.055, m + 0.2, chrome); break;
    }
    case 'bust': plinth(1.05, marble); a.lathe(c, m, [[0.12, 1.05], [0.12, 1.08], [0.07, 1.1], [0.09, 1.16]], a.flat(0x3a3a40), 10); head(c, 1.14, m, 1.12); break;
    case 'fishtank': {
      a.block(0, 0, 0, w, 0.72, d - 0.03, deep); for (let i = 0; i < 3; i++) M.cupboard(a, 0.04 + i * 0.51, 0.06, 0.53 + i * 0.51, 0.66, d - 0.03, deep, true); const y0 = 0.72, y1 = h - 0.08, water = a.flat(0x2a86a8, 1), back = a.flat(0x185a80, 1); a.box(0.03, y0, 0.03, w - 0.03, y0 + 0.07, d - 0.02, a.flat(0xe0c890, 1)); a.face(0.03, y0, w - 0.03, y1, 0.04, back); a.quad([0.03, y0, 0.04], [0.03, y0, d - 0.03], [0.03, y1, d - 0.03], [0.03, y1, 0.04], water); a.quad([w - 0.03, y0, d - 0.03], [w - 0.03, y0, 0.04], [w - 0.03, y1, 0.04], [w - 0.03, y1, d - 0.03], water);
      for (const x of [0.01, w - 0.04]) for (const z of [0.01, d - 0.04]) a.box(x, y0, z, x + 0.03, y1, z + 0.03, dark); a.block(0, y1, 0, w, h, d, dark); a.box(0.06, y1 - 0.015, 0.06, w - 0.06, y1 - 0.003, d - 0.06, a.flat(0xe8f8ff, 1), undefined, true); a.quad([0.03, y1 - 0.05, 0.05], [w - 0.03, y1 - 0.05, 0.05], [w - 0.03, y1 - 0.05, 0.045], [0.03, y1 - 0.05, 0.045], chrome);
      for (const [x, z, t, col] of [[0.2, 0.2, 0.42, 0x3a9a4a], [0.3, 0.12, 0.3, 0x58b050], [1.3, 0.18, 0.46, 0x2c8a5a], [1.42, 0.28, 0.25, 0x70b848], [0.95, 0.12, 0.2, 0xc85a80]]) for (let i = 0; i < 6; i++) a.leaf(x, y0 + 0.06, z, i * 1.1, 0.05, 0.05, t * (0.7 + (i % 3) * 0.15), 0, a.flat(col, 0.95)); a.blob(0.62, y0 + 0.1, 0.2, 0.13, 0.09, 0.1, a.flat(0x6a6870, 0.9), 4, 0.25, 8, 5); a.lathe(1.05, 0.3, [[0.05, y0 + 0.07], [0.055, y0 + 0.14], [0.03, y0 + 0.17], [0, y0 + 0.17]], a.flat(0xc89058, 0.9), 7);
      for (const [x, y, z, s, col] of [[0.45, 1.12, 0.3, 1, 0xff8a28], [0.75, 1.26, 0.2, -1, 0xffd040], [1.12, 1.08, 0.32, 1, 0xf0f0f0], [0.95, 1.2, 0.34, -1, 0xff5a50], [0.32, 1.28, 0.24, 1, 0x60c0ff], [1.3, 1.3, 0.3, -1, 0xff8a28]] as const) { const p = a.flat(col, 1); a.blob(x, y, z, 0.055, 0.032, 0.014, p, 1, 0, 8, 5); for (const e of [0.006, -0.006]) { const A = [x - s * 0.045, y, z + e], B = [x - s * 0.09, y - 0.035, z + e], C = [x - s * 0.08, y, z + e], D = [x - s * 0.09, y + 0.035, z + e]; if (s * e > 0) a.quad(A, D, C, B, p); else a.quad(A, B, C, D, p); } a.tube(x + s * 0.035, y + 0.008, z + 0.01, x + s * 0.035, y + 0.008, z + 0.016, 0.006, dark, 0.006, 5, true); }
      break;
    }
    case 'grandclock': {
      a.block(0, 0, 0, w, 0.1, d, wood); a.block(0.04, 0.1, 0.02, w - 0.04, 0.55, d - 0.03, wood); M.panelled(a, 0.08, 0.14, w - 0.08, 0.5, d - 0.03, 0.015, 0.05, wood); a.block(0.08, 0.55, 0.03, w - 0.08, 1.5, 0.09, deep); for (const x of [0.08, w - 0.13]) a.block(x, 0.55, 0.09, x + 0.05, 1.5, d - 0.06, wood); a.block(0.03, 1.5, 0.02, w - 0.03, 1.95, d - 0.03, wood); a.block(0, 1.93, 0, w, 1.99, d, wood);
      a.taper([0.05, 1.99, w - 0.05, h - 0.03], 0.04, [0.05, 1.99, w - 0.05, h - 0.03], d - 0.08, wood); a.lathe(c, m, [[0.02, h - 0.03], [0.026, h - 0.012], [0, h + 0.02]], brass, 8); M.disc(a, c, 1.72, d - 0.03, 0.18, 0.165, d - 0.01, brass, 18); M.clock(a.at(0, 0, d - 0.055), c, 1.72, 0.165, 0xb89040);
      a.tube(c, 1.48, 0.17, c + 0.03, 0.82, 0.17, 0.006, brass, 0.006, 4); M.disc(a, c + 0.032, 0.78, 0.165, 0.075, 0, 0.19, gold, 14); for (const [x, y] of [[c - 0.09, 1.05], [c + 0.1, 1.2]]) { a.tube(x, 1.48, 0.15, x, y, 0.15, 0.002, brass, 0.002, 3); a.can(x, 0.15, 0.022, y - 0.16, y, brass, brass, 8); } break;
    }
    case 'statue': {
      plinth(0.7, marble); const p = a.tex('steel', 0x9a6a3a, 0.7), y = 0.7; a.can(c, m, 0.26, y, y + 0.05, p, p, 12); for (const s of [-1, 1]) { a.tube(c + s * 0.1, y + 0.08, m, c + s * 0.075, y + 0.72, m, 0.055, p, 0.085, 8); a.block(c + s * 0.1 - 0.05, y + 0.05, m - 0.08, c + s * 0.1 + 0.05, y + 0.12, m + 0.17, p, undefined, 0.02); }
      a.lathe(c, m, [[0.2, y + 0.42], [0.175, y + 0.7], [0.155, y + 0.86], [0.2, y + 1.12], [0.17, y + 1.2], [0.06, y + 1.25], [0.055, y + 1.3]], p, 10, 1, 0.68); a.blob(c, y + 1.39, m + 0.01, 0.078, 0.11, 0.092, p, 3, 0.03, 9, 6); a.lathe(c, m, [[0.14, y + 1.45], [0.142, y + 1.462], [0.085, y + 1.466], [0.08, y + 1.55], [0.05, y + 1.575], [0, y + 1.565]], p, 12);
      a.tube(c - 0.2, y + 1.13, m, c - 0.29, y + 0.88, m + 0.03, 0.052, p, 0.042, 7); a.tube(c - 0.29, y + 0.88, m + 0.03, c - 0.15, y + 0.75, m + 0.12, 0.042, p, 0.034, 7); a.tube(c + 0.2, y + 1.13, m, c + 0.29, y + 0.95, m + 0.12, 0.052, p, 0.042, 7); a.tube(c + 0.29, y + 0.95, m + 0.12, c + 0.24, y + 1.13, m + 0.29, 0.042, p, 0.034, 7); a.blob(c + 0.235, y + 1.16, m + 0.3, 0.04, 0.045, 0.04, p, 5, 0.1, 7, 4); break;
    }
  }
}
