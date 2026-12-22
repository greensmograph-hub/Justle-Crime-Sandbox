import type { Item } from '../sim/data';
import * as M from './models';
import type { Paint } from './mesh';
import type { Shape } from './shape';

/** The box every load travels in, in metres: wide, deep, and how high its walls stand. */
export const LOAD_W = 0.52, LOAD_H = 0.36;
const W = LOAD_W, IN = 0.022, BED = 0.24;

/** An open box with real walls and something to stand the goods on (26). */
function tray(a: Shape, p: Paint, inner: Paint, bed: Paint = inner, h = LOAD_H, floor = BED) {
  a.quad([0, 0, W], [W, 0, W], [W, h, W], [0, h, W], p); a.quad([W, 0, 0], [0, 0, 0], [0, h, 0], [W, h, 0], p); a.quad([W, 0, W], [W, 0, 0], [W, h, 0], [W, h, W], p); a.quad([0, 0, 0], [0, 0, W], [0, h, W], [0, h, 0], p);
  const i = IN, o = W - IN; for (const [A, B, C, D] of [[[0, W], [W, W], [o, o], [i, o]], [[W, W], [W, 0], [o, i], [o, o]], [[W, 0], [0, 0], [i, i], [o, i]], [[0, 0], [0, W], [i, o], [i, i]]]) {
    a.quad([A[0], h, A[1]], [B[0], h, B[1]], [C[0], h, C[1]], [D[0], h, D[1]], { ...p, scale: 0.5 }, 1.05); a.quad([D[0], floor, D[1]], [C[0], floor, C[1]], [C[0], h, C[1]], [D[0], h, D[1]], inner, 0.75);
  }
  a.quad([i, floor, o], [o, floor, o], [o, floor, i], [i, floor, i], bed, 0.7); a.quad([0, 0, 0], [W, 0, 0], [W, 0, W], [0, 0, W], p);
}
/** Flaps hanging open around a cardboard box. */
function flaps(a: Shape, p: Paint) {
  const h = LOAD_H, f = 0.11, d = h - 0.05; for (const [A, B, C, D] of [[[0, h, W], [W, h, W], [W, d, W + f], [0, d, W + f]], [[W, h, 0], [0, h, 0], [0, d, -f], [W, d, -f]]]) { a.quad(D, C, B, A, p); a.quad(A, B, C, D, p, 0.8); }
}
const cells = (nx: number, nz: number, f: (x: number, z: number, i: number) => void) => { const w = W - IN * 2; for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) f(IN + (w * (i + 0.5)) / nx, IN + (w * (j + 0.5)) / nz, j * nx + i); };

/** A load of goods in the box or sack it comes in, 0.52 square from a corner at 0, 0, so that you can tell what it is without a label (40 to 330). */
export function load(a: Shape, item: Item) {
  const card = a.tex('carton'), dark = a.flat(0x4a3824), steel = a.flat(0xb8bcc0), wood = a.tex('grain', 0xd0b080, 0.6), box = (bed = dark) => { tray(a, card, a.flat(0xa88454), bed); flaps(a, a.flat(0xb48c58)); }, slats = () => tray(a, { ...wood, scale: 0.4 }, a.flat(0x9a7a50), dark);
  const bin = (color: number, bed: Paint = a.flat(0x1c1c1e)) => tray(a, a.flat(color), a.flat(M.shade(color, 0.7)), bed);
  switch (item) {
    case 'kit': bin(0x34383a, a.flat(0x3a2a1c)); cells(2, 2, (x, z, i) => { a.lathe(x, z, [[0.07, BED], [0.09, 0.35], [0, 0.34]], [a.flat(0xb06040), a.flat(0x3a2a1c)], 7); for (let k = 0; k < 4; k++) a.leaf(x, 0.34, z, k * 1.57 + i, 0.09, 0.05, 0.1, 0.04, a.flat(0x6aa844)); }); break;
    case 'snacks': box(); cells(4, 2, (x, z, i) => { const c = [0xd83a2a, 0xf0b020, 0x3a78c8, 0x50a040][(i * 3) % 4]; a.at(x, 0, z, i % 2 ? 0.12 : -0.1).cushion(-0.052, BED, -0.04, 0.052, 0.4, 0.05, a.flat(c), 0.04, 0.02); }); break;
    case 'sugar': M.sack(a, 0.02, 0, 0.05, 0.5, 0.21, 0.47, 0xe8e0cc); M.sack(a, 0.04, 0.2, 0.03, 0.49, 0.41, 0.46, 0xf0e8d8); a.face(0.16, 0.27, 0.38, 0.35, 0.468, a.flat(0x3a6ab0)); break;
    case 'paper': box(); for (const x of [0.03, 0.265]) for (let i = 0; i < 3; i++) { const y = BED + i * 0.055; a.block(x, y, 0.08, x + 0.225, y + 0.05, 0.44, a.flat(i % 2 ? 0x4a78a8 : 0xf0ece0), a.flat(0xf6f2e6), 0.006); } break;
    case 'ink': box(); cells(3, 2, (x, z) => { a.can(x, z, 0.065, BED, 0.4, a.flat(0x2f7a50), a.flat(0xc0c4c4), 9); a.lathe(x, z, [[0.067, 0.29], [0.067, 0.35]], a.flat(0xf0ece0), 9); }); break;
    case 'cards': box(); for (const x of [0.03, 0.19, 0.35]) { a.block(x, BED, 0.05, x + 0.14, 0.33, 0.47, a.flat(0xd8dce4), a.flat(0xeef0f4), 0.006); a.box(x - 0.002, BED, 0.22, x + 0.142, 0.336, 0.3, a.flat(0x3a68a8)); } break;
    case 'shells': bin(0x5a6068); cells(5, 3, (x, z, i) => a.at(x, BED, z, (i % 3) * 0.2 - 0.2).block(-0.03, 0, -0.055, 0.03, 0.12 + (i % 4) * 0.016, 0.055, a.flat([0x2c2e33, 0xb8bcc4, 0x4a6a90][i % 3]), undefined, 0.012)); break;
    case 'discs': box(); cells(3, 3, (x, z) => { const k = a.flat(0x222428); a.can(x, z, 0.066, BED, BED + 0.02, k, k, 9); a.lathe(x, z, [[0.062, BED + 0.02], [0.062, 0.36], [0.012, 0.362], [0.01, 0.41], [0, 0.415]], [a.flat(0xb8a8e0), a.flat(0xe4e0f4), k, k], 9); }); break;
    case 'weed': case 'edibles': case 'parts': { const c = { weed: 0x6f9a48, edibles: 0xc07a48, parts: 0x6a8a70 }[item]; bin(item === 'parts' ? 0x3a5a88 : 0x2a2c30); cells(3, 2, (x, z, i) => { a.at(x, 0, z, (i % 3) * 0.3).cushion(-0.075, BED, -0.09, 0.075, 0.37 + (i % 2) * 0.04, 0.09, item === 'weed' ? a.tex('leaves', 0xdcecb8, 0.25) : a.flat(i % 2 ? c : M.shade(c, 0.85)), 0.05, 0.02); }); break; }
    case 'clay': bin(0x5a4a40, a.flat(0x7a3a22)); cells(3, 2, (x, z, i) => a.blob(x, 0.31, z, 0.08, 0.075, 0.09, a.flat([0xd8683a, 0xb84f2c, 0xe88048][i % 3], 0.5), i, 0.25, 6, 4)); break;
    case 'slab': slats(); for (let i = 0; i < 6; i++) { const x = 0.04 + (i % 2) * 0.23, y = BED + (i >> 1) * 0.055; a.block(x, y, 0.05, x + 0.21, y + 0.05, 0.47, a.flat(i % 2 ? 0xb8563a : 0xa04628), undefined, 0.01); } break;
    case 'brick': box(); for (let i = 0; i < 8; i++) { const x = 0.05 + (i % 4) * 0.108, z = 0.05 + (i >> 2) * 0.215; a.block(x, BED, z, x + 0.098, 0.38, z + 0.2, a.flat(0xe8402a, 0.35), undefined, 0.008); a.box(x - 0.002, BED, z + 0.07, x + 0.1, 0.383, z + 0.13, a.flat(0xf0ece0)); } break;
    case 'neon': box(); for (let i = 0; i < 6; i++) { const x = 0.07 + i * 0.076; a.tube(x, 0.32 + (i % 2) * 0.05, 0.05, x, 0.32 + (i % 2) * 0.05, 0.47, 0.022, a.flat([0x9ad0e8, 0xe0a0c8, 0xd8d8b0][i % 3], 0.4), 0.022, 7, true); } break;
    case 'shimmer': case 'sparkle': bin(item === 'sparkle' ? 0x3a2050 : 0x2c3048); cells(4, 3, (x, z, i) => { a.lathe(x, z, [[0.036, BED], [0.036, 0.37], [0, 0.37]], a.flat(item === 'shimmer' ? [0xc0a0ff, 0xa8b8ff][i % 2] : [0xff80e8, 0xffd860, 0x80f0ff][i % 3], 1), 7); a.lathe(x, z, [[0.03, 0.37], [0.03, 0.4], [0, 0.4]], item === 'shimmer' ? dark : steel, 7); }); break;
    case 'jars': slats(); cells(3, 3, (x, z) => a.lathe(x, z, [[0.058, BED - 0.06], [0.06, 0.36], [0.048, 0.38], [0.054, 0.38], [0.054, 0.41], [0, 0.412]], [a.flat(0x6f9a48), a.flat(0xc0d0b8), steel, steel, steel], 8)); break;
    case 'vapes': case 'burners': case 'ids': { box(); const c = { vapes: [0x60b8b0, 0xd06a90, 0xe0c050], burners: [0x303640, 0x50607a, 0x8a3a3a], ids: [0x88a8d0, 0xd8dce4, 0xc0d0b0] }[item]; cells(4, 3, (x, z, i) => { a.block(x - 0.05, BED, z - 0.065, x + 0.05, 0.34 + (i % 3) * 0.025, z + 0.065, a.flat(c[i % 3]), undefined, 0.006); a.quad([x - 0.03, 0.345 + (i % 3) * 0.025, z + 0.04], [x + 0.03, 0.345 + (i % 3) * 0.025, z + 0.04], [x + 0.03, 0.345 + (i % 3) * 0.025, z - 0.02], [x - 0.03, 0.345 + (i % 3) * 0.025, z - 0.02], a.flat(0xf0ece0)); }); break; }
    case 'hooch': bin(0x8a3a30); cells(3, 3, (x, z) => a.lathe(x, z, [[0.055, BED - 0.1], [0.058, 0.37], [0.04, 0.4], [0.042, 0.4], [0.042, 0.425], [0, 0.427]], [a.flat(0xdcd8b8), a.flat(0xece8cc), steel, steel, steel], 8)); break;
    case 'topshelf': slats(); cells(3, 2, (x, z) => M.bottle(a, x, BED - 0.08, z, 0x7a4a1c, 0xf0e4c0, 0.32)); break;
    case 'sheets': box(); a.block(0.06, BED, 0.06, 0.46, 0.38, 0.46, a.flat(0xe0e8dc), a.flat(0xa8c4a4), 0.005); for (let i = 0; i < 6; i++) { const x = 0.085 + (i % 2) * 0.185, z = 0.09 + Math.floor(i / 2) * 0.12; a.quad([x, 0.386, z + 0.1], [x + 0.165, 0.386, z + 0.1], [x + 0.165, 0.386, z], [x, 0.386, z], a.flat(0x5c8a62)); } break;
    case 'bootlegs': box(); for (let r = 0; r < 2; r++) for (let i = 0; i < 9; i++) { const x = 0.04 + i * 0.05, z = 0.05 + r * 0.22; a.box(x, BED, z, x + 0.042, 0.39, z + 0.2, a.flat([0xb04a90, 0x3a4a9a, 0xd0a030, 0x2a2a30, 0x4a9a80][(i * 2 + r) % 5]), a.flat(0xe8e8ec)); } break;
    case 'hot': bin(0x2c2e30); a.at(0.03, BED, 0.06, 0.1).block(0, 0, 0, 0.26, 0.11, 0.2, a.flat(0x3a3c42), undefined, 0.012); M.disc(a.at(0.03, BED, 0.06, 0.1), 0.18, 0.055, 0.205, 0.04, 0, 0.23, a.flat(0x6a8ab0), 9); a.at(0.3, BED, 0.05, -0.15).block(0, 0, 0, 0.18, 0.16, 0.3, a.flat(0xb8bcc4), undefined, 0.015); a.at(0.06, BED, 0.3, -0.1).block(0, 0, 0, 0.22, 0.14, 0.16, a.flat(0x8a6a40), undefined, 0.01); break;
    case 'tees': case 'knockoffs': box(); for (const [x, z] of [[0.03, 0.03], [0.27, 0.03], [0.03, 0.27], [0.27, 0.27]]) for (let i = 0; i < 4; i++) a.block(x, BED + i * 0.04, z, x + 0.22, BED + i * 0.04 + 0.037, z + 0.22, a.tex('fabric', item === 'tees' ? 0xf0f0ec : [0xe05a7a, 0x2e2e36, 0xe0b840, 0x4a8ab0][(i + Math.round(x * 9 + z * 5)) % 4], 0.4), undefined, 0.014); break;
    case 'stones': slats(); a.quad([0.03, 0.3, 0.49], [0.49, 0.3, 0.49], [0.49, 0.3, 0.03], [0.03, 0.3, 0.03], a.flat(0x1c2030)); cells(5, 4, (x, z, i) => a.lathe(x, z, [[0, 0.3], [0.03, 0.335], [0.018, 0.35], [0, 0.35]], a.flat([0xa8e0f0, 0xf0f4f8, 0xe8a0b8, 0xa0e8b8][i % 4], 0.8), 5)); break;
    case 'sims': box(); cells(4, 3, (x, z, i) => { a.box(x - 0.05, BED, z - 0.07, x + 0.05, 0.36, z + 0.07, a.flat(0xd8b840), a.flat(0xf4ecd0)); a.quad([x - 0.025, 0.364, z + 0.03], [x + 0.025, 0.364, z + 0.03], [x + 0.025, 0.364, z - 0.03], [x - 0.025, 0.364, z - 0.03], a.flat(i % 2 ? 0xc08a30 : 0x3a78b0)); }); break;
    case 'gold': slats(); for (let i = 0; i < 6; i++) { const x = 0.05 + (i % 3) * 0.15, z = 0.05 + Math.floor(i / 3) * 0.22; a.loft([x, z, x + 0.12, z + 0.2], BED, [x + 0.02, z + 0.02, x + 0.1, z + 0.18], 0.32, a.flat(0xf0bc38, 0.7)); } a.loft([0.12, 0.15, 0.24, 0.36], 0.32, [0.14, 0.17, 0.22, 0.34], 0.4, a.flat(0xf0bc38, 0.7)); break;
    case 'chains': slats(); a.quad([0.03, 0.3, 0.49], [0.49, 0.3, 0.49], [0.49, 0.3, 0.03], [0.03, 0.3, 0.03], a.flat(0x3a1420)); for (let r = 0; r < 4; r++) for (let i = 0; i < 8; i++) { const k = (i / 8) * 6.28, q = ((i + 1) / 8) * 6.28, x = 0.15 + (r % 2) * 0.22, z = 0.15 + (r >> 1) * 0.22; a.tube(x + Math.cos(k) * 0.08, 0.312, z + Math.sin(k) * 0.09, x + Math.cos(q) * 0.08, 0.312, z + Math.sin(q) * 0.09, 0.012, a.flat(0xf0cc50, 0.7), 0.012, 4); } break;
    case 'carparts': bin(0x4a4e54); M.tyre(a, 0.2, BED - 0.06, 0.2, 0.17, 0.14); a.tube(0.36, 0.3, 0.06, 0.42, 0.42, 0.46, 0.035, steel, 0.035, 8, true); a.tube(0.12, 0.29, 0.44, 0.34, 0.34, 0.44, 0.05, a.flat(0x9a4030), 0.05, 8, true); break;
    case 'whisky': slats(); cells(3, 2, (x, z) => M.bottle(a, x, BED - 0.08, z, 0xb06a24, 0x2f4a38, 0.34)); a.face(0.1, 0.08, 0.42, 0.2, W + 0.004, a.flat(0x2f4a38)); break;
    case 'cigars': box(); for (const [x, z, y] of [[0.03, 0.04, 0], [0.27, 0.04, 0], [0.03, 0.27, 0], [0.27, 0.27, 0], [0.06, 0.06, 0.07]]) { a.block(x, BED + y, z, x + 0.22, BED + y + 0.065, z + 0.2, a.tex('grain', 0x9a6438, 0.5), undefined, 0.006); a.quad([x + 0.05, BED + y + 0.068, z + 0.15], [x + 0.17, BED + y + 0.068, z + 0.15], [x + 0.17, BED + y + 0.068, z + 0.05], [x + 0.05, BED + y + 0.068, z + 0.05], a.flat(0xf0dca0)); } break;
    case 'watches': bin(0x2a2430, a.flat(0x4a1c28)); cells(4, 3, (x, z, i) => { a.box(x - 0.012, BED, z - 0.055, x + 0.012, 0.29, z + 0.055, a.flat(i % 2 ? 0x3a2418 : 0xb8bcc0)); a.lathe(x, z, [[0.034, 0.285], [0.034, 0.31], [0, 0.311]], [a.flat(i % 3 ? 0xe8c860 : 0xc8ccd0, 1), a.flat(0xf4f0e4, 1)], 9); }); break;
    case 'guns': tray(a, a.tex('grain', 0x5a6a48, 0.5), a.flat(0x3a4430), a.flat(0x8a7a58)); for (let i = 0; i < 4; i++) { const p = a.at(0.06 + (i % 2) * 0.22, BED, 0.08 + (i >> 1) * 0.22); p.block(0, 0.02, 0, 0.17, 0.065, 0.045, a.flat(0x3a3e46), undefined, 0.006); p.block(0.11, 0.02, 0.03, 0.165, 0.06, 0.14, a.flat(0x2a2422), undefined, 0.006); } a.face(0.12, 0.1, 0.4, 0.2, W + 0.004, a.flat(0xe0dcc8)); break;
    case 'parcel': a.block(0.03, 0, 0.08, 0.49, 0.28, 0.44, a.tex('carton', 0xf0d8b0), undefined, 0.012); a.box(0.225, -0.002, 0.076, 0.295, 0.284, 0.444, a.flat(0xd8c49a)); a.quad([0.33, 0.286, 0.36], [0.46, 0.286, 0.36], [0.46, 0.286, 0.26], [0.33, 0.286, 0.26], a.flat(0xf4f1e8)); break;
    case 'loot': bin(0x23272c); cells(4, 2, (x, z, i) => { const h = 0.34 + (i % 3) * 0.03; a.block(x - 0.052, BED, z - 0.1, x + 0.052, h, z + 0.1, a.flat(0x7fa070), a.flat(0xa8c498), 0.004); a.box(x - 0.054, BED, z - 0.02, x + 0.054, h + 0.003, z + 0.02, a.flat(0xf0ece0)); }); break;
    case 'drill': bin(0x3a3d42); a.block(0.05, BED, 0.16, 0.3, 0.42, 0.36, a.flat(0xe0902a), a.flat(0xf0a84a), 0.02); a.tube(0.3, 0.33, 0.26, 0.38, 0.33, 0.26, 0.06, a.flat(0x24262a), 0.045, 9, true); a.tube(0.38, 0.33, 0.26, 0.56, 0.33, 0.26, 0.022, steel, 0.016, 7, true); a.box(0.12, 0.42, 0.22, 0.24, 0.47, 0.3, a.flat(0x24262a)); break;
    case 'strongbox': a.block(0.04, 0, 0.09, 0.48, 0.32, 0.43, a.flat(0x4c545e), a.flat(0x5e6772), 0.014); a.block(0.03, 0.2, 0.08, 0.49, 0.225, 0.44, a.flat(0x30363d), undefined, 0.004); for (const x of [0.12, 0.36]) a.box(x, 0, 0.428, x + 0.04, 0.32, 0.445, a.flat(0x30363d)); a.block(0.22, 0.13, 0.42, 0.3, 0.22, 0.46, a.flat(0xc8a040), undefined, 0.008); a.tube(0.18, 0.335, 0.26, 0.34, 0.335, 0.26, 0.012, a.flat(0xb8bcc0), 0.012, 6, true); break;
    case 'file': a.block(0.05, 0, 0.1, 0.47, 0.09, 0.42, a.flat(0xd8b878), a.flat(0xe4c88c), 0.006); a.block(0.07, 0.09, 0.12, 0.45, 0.12, 0.4, a.flat(0xf0ece0), a.flat(0xf6f2e6), 0.004); a.face(0.12, 0.02, 0.4, 0.07, 0.422, a.flat(0xa83a2a)); break;
    default: M.carton(a, 0, 0, 0, W, 0.44, W);
  }
}
/** Furniture on its way to a room: a taped carton with a label and an arrow (about 40). */
export function flatPack(a: Shape) {
  M.carton(a, 0, 0, 0, W, 0.44, W, 0xf4e4c8); a.box(0.23, 0, -0.003, 0.29, 0.444, W + 0.003, a.flat(0xd0b888)); a.face(0.33, 0.24, 0.48, 0.36, W + 0.005, a.flat(0xf0ece0)); for (const x of [0.06, 0.13]) { a.face(x, 0.24, x + 0.018, 0.33, W + 0.005, a.flat(0x3a2c1c)); a.quad([x - 0.018, 0.33, W + 0.005], [x + 0.036, 0.33, W + 0.005], [x + 0.009, 0.37, W + 0.005], [x + 0.009, 0.37, W + 0.005], a.flat(0x3a2c1c)); }
}
