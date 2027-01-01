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

/** How high a duffel bag lies, to the top of the canvas. What is set on one rests about here. */
export const DUFFEL_H = 0.27;
/**
 * A duffel bag of money: a dark canvas barrel lying along the x axis, unzipped halfway with the bills showing, two webbing
 * handles standing over the opening and a shoulder strap trailing off one end (about 130). `banded` is bank money, still in
 * its paper bands; otherwise the bills are loose.
 */
function duffel(a: Shape, banded: boolean) {
  const cloth = a.tex('fabric', 0x6c74a4, 0.22), side = a.tex('fabric', 0x565d86, 0.22), strap = a.tex('fabric', 0x34323c, 0.1), steel = a.flat(0x9aa0a8), inside = a.flat(0x0c0c10);
  // The cross section: a soft flat-bottomed tube, taken round from the bottom at the front over to the bottom at the back.
  const RING: [number, number][] = [[0.37, 0], [0.42, 0.07], [0.41, 0.19], [0.335, DUFFEL_H], [0.185, DUFFEL_H], [0.11, 0.19], [0.1, 0.07], [0.15, 0]];
  // Along the bag: the ends draw in a little and the middle slumps.
  const AT: [number, number][] = [[-0.045, 0.7], [0.02, 0.97], [0.14, 1.03], [0.33, 0.98], [0.5, 0.96], [0.565, 0.68]];
  const at = (s: number, i: number): [number, number, number] => { const [x, k] = AT[s], [z, y] = RING[i]; return [x, y * k, 0.26 + (z - 0.26) * k]; };
  /** The stretch left open in the top, by station. */
  const open = (s: number) => s === 1 || s === 2;
  for (let s = 0; s < AT.length - 1; s++) {
    for (let i = 0; i < RING.length - 1; i++) { if (i === 3 && open(s)) continue; a.quad(at(s, i), at(s + 1, i), at(s + 1, i + 1), at(s, i + 1), i === 1 || i === 5 ? side : cloth, i < 2 || i > 4 ? 0.85 : 1); }
    a.quad(at(s, 7), at(s + 1, 7), at(s + 1, 0), at(s, 0), side, 0.6);
  }
  for (const [s, flip] of [[0, false], [AT.length - 1, true]] as const) for (const [p, q, r, t] of [[0, 1, 6, 7], [1, 2, 5, 6], [2, 3, 4, 5]]) {
    if (flip) a.quad(at(s, q), at(s, p), at(s, t), at(s, r), side, 0.8); else a.quad(at(s, p), at(s, q), at(s, r), at(s, t), side, 0.8);
  }
  // The dark inside of the opening, the lips of it, and the zipper shut over the rest.
  a.quad([0.02, 0.215, 0.33], [0.33, 0.215, 0.33], [0.33, 0.215, 0.19], [0.02, 0.215, 0.19], inside);
  for (const z of [0.183, 0.327]) a.box(0.02, 0.255, z, 0.33, 0.277, z + 0.012, strap);
  a.box(0.33, 0.262, 0.248, 0.5, 0.272, 0.272, strap); for (let x = 0.34; x < 0.49; x += 0.022) a.box(x, 0.272, 0.254, x + 0.01, 0.275, 0.266, steel); a.box(0.318, 0.262, 0.246, 0.342, 0.284, 0.274, steel);
  // Money heaped up out of the opening: stacks in their bands underneath, with a few loose bills on top unless it is bank money.
  const green = [a.flat(0xd2e6c0, 0.45), a.flat(0xb2d09e, 0.45), a.flat(0xecf2d8, 0.45)], edge = a.flat(0x6f9a60, 0.35), band = a.flat(0xf2ead0, 0.45);
  for (let i = 0; i < 9; i++) { const x = 0.035 + (i % 3) * 0.095 + (i > 5 ? 0.04 : 0), z = 0.195 + (Math.floor(i / 3) % 2) * 0.064, y = 0.222 + Math.floor(i / 6) * 0.036 + (i % 2) * 0.012; a.block(x, y, z, x + 0.084, y + 0.038, z + 0.06, edge, green[i % 3], 0.004); if (banded) a.box(x + 0.031, y, z - 0.002, x + 0.053, y + 0.041, z + 0.062, band); else a.quad([x + 0.028, y + 0.039, z + 0.044], [x + 0.056, y + 0.039, z + 0.044], [x + 0.056, y + 0.039, z + 0.016], [x + 0.028, y + 0.039, z + 0.016], edge); }
  if (!banded) for (let i = 0; i < 5; i++) {
    const x = 0.04 + i * 0.048, z = 0.205 + ((i * 3) % 4) * 0.02, y = 0.3 + (i % 3) * 0.007, tip = ((i % 3) - 1) * 0.01, turn = ((i % 2) - 0.5) * 0.028;
    a.quad([x, y - tip, z + 0.05 + turn], [x + 0.08, y + tip, z + 0.05 - turn], [x + 0.076, y + tip + 0.006, z - turn], [x - 0.004, y - tip + 0.006, z + turn], green[(i + 2) % 3]);
    a.quad([x + 0.026, y + 0.006, z + 0.034], [x + 0.052, y + 0.006, z + 0.034], [x + 0.05, y + 0.009, z + 0.016], [x + 0.024, y + 0.009, z + 0.016], edge);
  }
  // Webbing that runs round the bag, and the two handles that stand up from it.
  for (const x of [0.085, 0.385]) {
    for (const [z0, z1] of [[0.411, 0.42], [0.1, 0.109]]) a.box(x, 0.012, z0 - 0.002, x + 0.036, 0.2, z1 + 0.002, strap);
  }
  for (const [z, out] of [[0.34, 0.028], [0.18, -0.028]]) {
    const path: [number, number, number][] = [[0.103, 0.235, z], [0.13, 0.33, z + out], [0.2, 0.385, z + out * 1.4], [0.3, 0.385, z + out * 1.4], [0.375, 0.33, z + out], [0.403, 0.235, z]];
    for (let i = 1; i < path.length; i++) a.tube(...path[i - 1], ...path[i], 0.011, strap, 0.011, 4);
  }
  // Buckle and the shoulder strap, lying where it fell.
  a.box(0.55, 0.13, 0.235, 0.585, 0.17, 0.285, steel);
  const fall: [number, number, number][] = [[0.575, 0.14, 0.27], [0.62, 0.014, 0.33], [0.59, 0.01, 0.43], [0.47, 0.01, 0.465]];
  for (let i = 1; i < fall.length; i++) a.tube(...fall[i - 1], ...fall[i], 0.012, strap, 0.012, 4);
}

/** A load of goods in the box or sack it comes in, 0.52 square from a corner at 0, 0, so that you can tell what it is without a label (40 to 330). */
export function load(a: Shape, item: Item) {
  const card = a.tex('carton'), dark = a.flat(0x4a3824), steel = a.flat(0xb8bcc0), wood = a.tex('grain', 0xd0b080, 0.6), box = (bed = dark) => { tray(a, card, a.flat(0xa88454), bed); flaps(a, a.flat(0xb48c58)); }, slats = () => tray(a, { ...wood, scale: 0.4 }, a.flat(0x9a7a50), dark);
  const bin = (color: number, bed: Paint = a.flat(0x1c1c1e)) => tray(a, a.flat(color), a.flat(M.shade(color, 0.7)), bed);
  switch (item) {
    case 'soil': M.sack(a, 0.02, 0, 0.04, 0.5, 0.2, 0.46, 0x6a4a30); M.sack(a, 0.04, 0.19, 0.05, 0.48, 0.4, 0.47, 0x7a5638); a.face(0.14, 0.25, 0.38, 0.34, 0.478, a.flat(0x5a8a3a)); break;
    case 'seeds': box(); cells(4, 3, (x, z, i) => { a.box(x - 0.045, BED, z - 0.012, x + 0.045, 0.38 + (i % 3) * 0.012, z + 0.012, a.flat(0xe8d8a0), a.flat(0xf4ecd0)); a.face(x - 0.025, 0.3, x + 0.025, 0.35, z + 0.014, a.flat(0x5a9a44)); }); break;
    case 'water': bin(0x3a5a88); cells(3, 3, (x, z) => { const g = a.flat(0x90c8f0); a.lathe(x, z, [[0.055, BED - 0.1], [0.058, 0.36], [0.022, 0.4], [0.022, 0.42], [0.028, 0.42], [0, 0.44]], [g, g, g, a.flat(0x2a5ab0), a.flat(0x2a5ab0)], 8); }); break;
    case 'snacks': box(); cells(4, 2, (x, z, i) => { const c = [0xd83a2a, 0xf0b020, 0x3a78c8, 0x50a040][(i * 3) % 4]; a.at(x, 0, z, i % 2 ? 0.12 : -0.1).cushion(-0.052, BED, -0.04, 0.052, 0.4, 0.05, a.flat(c), 0.04, 0.02); }); break;
    case 'sugar': M.sack(a, 0.02, 0, 0.05, 0.5, 0.21, 0.47, 0xe8e0cc); M.sack(a, 0.04, 0.2, 0.03, 0.49, 0.41, 0.46, 0xf0e8d8); a.face(0.16, 0.27, 0.38, 0.35, 0.468, a.flat(0x3a6ab0)); break;
    case 'paper': box(); for (const x of [0.03, 0.265]) for (let i = 0; i < 3; i++) { const y = BED + i * 0.055; a.block(x, y, 0.08, x + 0.225, y + 0.05, 0.44, a.flat(i % 2 ? 0x4a78a8 : 0xf0ece0), a.flat(0xf6f2e6), 0.006); } break;
    case 'ink': box(); cells(3, 2, (x, z) => { a.can(x, z, 0.065, BED, 0.4, a.flat(0x2f7a50), a.flat(0xc0c4c4), 9); a.lathe(x, z, [[0.067, 0.29], [0.067, 0.35]], a.flat(0xf0ece0), 9); }); break;
    case 'cards': box(); for (const x of [0.03, 0.19, 0.35]) { a.block(x, BED, 0.05, x + 0.14, 0.33, 0.47, a.flat(0xd8dce4), a.flat(0xeef0f4), 0.006); a.box(x - 0.002, BED, 0.22, x + 0.142, 0.336, 0.3, a.flat(0x3a68a8)); } break;
    case 'shells': bin(0x5a6068); cells(5, 3, (x, z, i) => a.at(x, BED, z, (i % 3) * 0.2 - 0.2).block(-0.03, 0, -0.055, 0.03, 0.12 + (i % 4) * 0.016, 0.055, a.flat([0x2c2e33, 0xb8bcc4, 0x4a6a90][i % 3]), undefined, 0.012)); break;
    case 'discs': {
      box();
      // One continuous spindle profile. The stack covers the base's lid.
      const k = a.flat(0x222428), stack = a.flat(0xb8a8e0), face = a.flat(0xe4e0f4);
      const profile = [[0.066, BED], [0.066, BED + 0.02], [0.062, 0.36], [0.012, 0.362], [0.01, 0.41], [0, 0.415]] as const;
      cells(3, 3, (x, z) => a.lathe(x, z, profile, [k, stack, face, k, k], 9));
      break;
    }
    case 'weed': case 'shake': case 'parts': { const c = { weed: 0x6f9a48, shake: 0x9a8a48, parts: 0x6a8a70 }[item]; bin(item === 'parts' ? 0x3a5a88 : 0x2a2c30); cells(3, 2, (x, z, i) => { a.at(x, 0, z, (i % 3) * 0.3).cushion(-0.075, BED, -0.09, 0.075, 0.37 + (i % 2) * 0.04, 0.09, item === 'weed' || item === 'shake' ? a.tex('leaves', item === 'weed' ? 0xdcecb8 : 0xc8b070, 0.25) : a.flat(i % 2 ? c : M.shade(c, 0.85)), 0.05, 0.02); }); break; }
    // Clear zip bags of bud, each with its green strip.
    case 'baggies': bin(0x2a2c30); cells(3, 3, (x, z, i) => { const b = a.at(x, 0, z, (i % 3) * 0.25 - 0.2); b.cushion(-0.06, BED, -0.04, 0.06, 0.37 + (i % 3) * 0.012, 0.04, a.tex('leaves', 0xdcecb8, 0.25), 0.04, 0.015); b.box(-0.062, 0.35, -0.044, 0.062, 0.375, 0.044, a.flat(0x50d070)); }); break;
    case 'drybags': bin(0x2a2c30); cells(3, 3, (x, z, i) => { const b = a.at(x, 0, z, (i % 3) * 0.25 - 0.2); b.cushion(-0.06, BED, -0.04, 0.06, 0.37 + (i % 3) * 0.012, 0.04, a.tex('leaves', 0xc8b070, 0.25), 0.04, 0.015); b.box(-0.062, 0.35, -0.044, 0.062, 0.375, 0.044, a.flat(0xa88a40)); }); break;
    // Late nineties foil pouches: hot pink, lime and electric blue, black bands and silver crimps. Nothing cute on them.
    case 'edibles': box(); cells(4, 3, (x, z, i) => { const c = a.flat([0xe0408c, 0xa8e020, 0x2090f0][(i * 2) % 3], 0.25), y = 0.4 + (i % 3) * 0.014; a.block(x - 0.048, BED, z - 0.022, x + 0.048, y, z + 0.022, c, undefined, 0.01); a.box(x - 0.05, y, z - 0.012, x + 0.05, y + 0.02, z + 0.012, a.flat(0xd8dce4, 0.4)); a.box(x - 0.05, y - 0.075, z - 0.025, x + 0.05, y - 0.04, z + 0.025, a.flat(0x141418)); a.box(x - 0.02, y - 0.068, z + 0.026, x + 0.02, y - 0.047, z + 0.028, a.flat(0xf0e040, 0.6)); }); break;
    case 'brick': box(); for (let i = 0; i < 8; i++) { const x = 0.05 + (i % 4) * 0.108, z = 0.05 + (i >> 2) * 0.215; a.block(x, BED, z, x + 0.098, 0.38, z + 0.2, a.flat(0xe8402a, 0.35), undefined, 0.008); a.box(x - 0.002, BED, z + 0.07, x + 0.1, 0.383, z + 0.13, a.flat(0xf0ece0)); } break;
    case 'paint': slats(); cells(3, 3, (x, z, i) => { a.can(x, z, 0.062, BED, 0.39, steel, a.flat(0x8a8e94), 10); a.lathe(x, z, [[0.064, 0.28], [0.064, 0.35]], a.flat([0xf2eee4, 0xb8e0d0, 0xd8a898][i % 3]), 10); }); break;
    case 'tile': slats(); cells(3, 2, (x, z, i) => { for (let y = 0; y < 5; y++) a.block(x - 0.07, BED + y * 0.03, z - 0.1, x + 0.07, BED + y * 0.03 + 0.025, z + 0.1, a.flat(i % 2 ? 0xb8e0d0 : 0xf0ece0), undefined, 0.003); }); break;
    case 'marble': slats(); for (let i = 0; i < 5; i++) { const x = 0.05 + i * 0.088; a.block(x, BED - 0.06, 0.05, x + 0.06, 0.46, 0.47, a.tex('marble', 0xe8e4dc, 0.8), undefined, 0.004); } break;
    case 'lumber': for (let i = 0; i < 9; i++) { const x = 0.03 + (i % 3) * 0.16, y = Math.floor(i / 3) * 0.12; a.block(x, y, -0.12, x + 0.145, y + 0.11, 0.64, a.tex('grain', [0xd8b080, 0xc89c68, 0xe0bc8c][(i * 2) % 3], 0.6), undefined, 0.006); } for (const z of [0.05, 0.43]) a.box(0.02, 0, z, 0.505, 0.365, z + 0.03, a.flat(0x2a2c30)); break;
    case 'bricks': a.box(0, 0, 0, W, 0.05, W, wood); for (let y = 0; y < 5; y++) for (let i = 0; i < 6; i++) { const x = 0.02 + (i % 2) * 0.245, z = 0.02 + Math.floor(i / 2) * 0.163 + (y % 2) * 0.004; a.box(x, 0.055 + y * 0.067, z, x + 0.232, 0.117 + y * 0.067, z + 0.15, a.flat([0xb0604a, 0xa0523e, 0xbc6e54][(i + y * 2) % 3])); } break;
    case 'pipes': for (let i = 0; i < 9; i++) { const r = Math.floor(i / 3), x = 0.1 + (i % 3) * 0.155 + (r % 2) * 0.02, y = 0.07 + r * 0.125; a.tube(x, y, -0.1, x, y, 0.62, 0.06, a.flat(i % 4 === 1 ? 0xc07a48 : 0x9aa8b4), 0.06, 8, true); a.tube(x, y, 0.615, x, y, 0.623, 0.045, a.flat(0x1a1c20), 0.045, 8, true); } for (const z of [0.05, 0.43]) a.box(0.02, 0, z, 0.51, 0.39, z + 0.025, a.flat(0xd0a424)); break;
    case 'sheet': a.box(0, 0, 0, W, 0.06, W, wood); for (let i = 0; i < 7; i++) { const s = (i % 3) * 0.008; a.block(0.01 + s, 0.065 + i * 0.04, 0.01 + s, W - 0.02 + s, 0.095 + i * 0.04, W - 0.02 + s, a.tex('steel', i % 2 ? 0xb8c0c8 : 0x9aa4b0, 1), undefined, 0.004); } a.box(0.22, 0.05, -0.002, 0.27, 0.345, W + 0.006, a.flat(0x2a2c30)); break;
    case 'neon': box(); cells(3, 2, (x, z) => { a.can(x, z, 0.075, BED, 0.36, a.flat(0xdce8ec), a.flat(0x3a78a8), 9); a.lathe(x, z, [[0.077, 0.24], [0.077, 0.31]], a.flat(0x9ad0e8), 9); }); break;
    case 'inhaler': box(); cells(4, 3, (x, z) => { const g = a.flat(0x8c98a8); a.block(x - 0.025, BED, z - 0.03, x + 0.025, 0.4, z + 0.02, a.flat(0xd8dce4), undefined, 0.01); a.block(x - 0.025, BED, z, x + 0.025, 0.28, z + 0.07, g, undefined, 0.008); }); break;
    case 'shimmer': slats(); a.quad([0.03, 0.3, 0.49], [0.49, 0.3, 0.49], [0.49, 0.3, 0.03], [0.03, 0.3, 0.03], a.flat(0x2c3048)); cells(4, 3, (x, z, i) => a.lathe(x, z, [[0, 0.3], [0.04, 0.335], [0.025, 0.38 + (i % 3) * 0.012], [0, 0.4 + (i % 3) * 0.015]], a.flat([0xff80e8, 0xd860d8, 0xffa8f0][i % 3], 0.8), 6)); break;
    case 'sparkle': bin(0x3a2050); cells(4, 3, (x, z) => { a.block(x - 0.028, BED, z - 0.035, x + 0.028, 0.42, z + 0.02, a.flat(0xc8ccd4), undefined, 0.01); a.box(x - 0.018, 0.32, z + 0.02, x + 0.018, 0.39, z + 0.024, a.flat(0xff80e8, 0.6)); a.block(x - 0.028, BED, z, x + 0.028, 0.29, z + 0.08, a.flat(0x8c98a8), undefined, 0.008); }); break;
    case 'chip': box(); cells(4, 4, (x, z, i) => { const s = 0.028 + (i % 3) * 0.006; a.at(x, 0, z, (i % 5) * 0.4).block(-s, BED, -s * 0.8, s, 0.31 + (i % 4) * 0.012, s * 0.8, a.flat(i % 3 ? 0xe8402a : 0xff6a48, 0.35), undefined, 0.006); }); break;
    case 'jars': slats(); cells(3, 3, (x, z) => a.lathe(x, z, [[0.058, BED - 0.06], [0.06, 0.36], [0.048, 0.38], [0.054, 0.38], [0.054, 0.41], [0, 0.412]], [a.flat(0x6f9a48), a.flat(0xc0d0b8), steel, steel, steel], 8)); break;
    case 'vapes': case 'burners': case 'ids': { box(); const c = { vapes: [0x60b8b0, 0xd06a90, 0xe0c050], burners: [0x303640, 0x50607a, 0x8a3a3a], ids: [0x88a8d0, 0xd8dce4, 0xc0d0b0] }[item]; cells(4, 3, (x, z, i) => { a.block(x - 0.05, BED, z - 0.065, x + 0.05, 0.34 + (i % 3) * 0.025, z + 0.065, a.flat(c[i % 3]), undefined, 0.006); a.quad([x - 0.03, 0.345 + (i % 3) * 0.025, z + 0.04], [x + 0.03, 0.345 + (i % 3) * 0.025, z + 0.04], [x + 0.03, 0.345 + (i % 3) * 0.025, z - 0.02], [x - 0.03, 0.345 + (i % 3) * 0.025, z - 0.02], a.flat(0xf0ece0)); }); break; }
    case 'hooch': bin(0x8a3a30); cells(3, 3, (x, z) => a.lathe(x, z, [[0.055, BED - 0.1], [0.058, 0.37], [0.04, 0.4], [0.042, 0.4], [0.042, 0.425], [0, 0.427]], [a.flat(0xdcd8b8), a.flat(0xece8cc), steel, steel, steel], 8)); break;
    case 'topshelf': slats(); cells(3, 2, (x, z) => M.bottle(a, x, BED - 0.08, z, 0x7a4a1c, 0xf0e4c0, 0.32)); break;
    case 'rotgut': bin(0x4a5030); cells(3, 3, (x, z) => a.lathe(x, z, [[0.055, BED - 0.1], [0.058, 0.37], [0.04, 0.4], [0.042, 0.4], [0.042, 0.425], [0, 0.427]], [a.flat(0xa8a850), a.flat(0xb0b060), steel, steel, steel], 8)); break;
    case 'aged': slats(); cells(3, 2, (x, z) => M.bottle(a, x, BED - 0.08, z, 0x9a4a10, 0x2a1c10, 0.32)); break;
    case 'empties': box(); cells(3, 3, (x, z) => a.lathe(x, z, [[0.05, BED - 0.1], [0.052, 0.36], [0.022, 0.4], [0.022, 0.43], [0, 0.432]], a.flat(0x90c8b0), 8)); break;
    case 'propane': slats(); cells(2, 2, (x, z) => { a.lathe(x, z, [[0.08, BED - 0.06], [0.085, 0.34], [0.06, 0.4], [0, 0.41]], a.flat(0xd8d8d0), 10); a.block(x - 0.025, 0.4, z - 0.025, x + 0.025, 0.45, z + 0.025, a.flat(0xb03a2c), undefined, 0.006); }); break;
    case 'labels': box(); for (const [x, z] of [[0.05, 0.06], [0.28, 0.06], [0.05, 0.29], [0.28, 0.29]]) { a.block(x, BED, z, x + 0.19, 0.33, z + 0.17, a.flat(0xf0e4c0), undefined, 0.006); a.quad([x + 0.03, 0.332, z + 0.13], [x + 0.16, 0.332, z + 0.13], [x + 0.16, 0.332, z + 0.04], [x + 0.03, 0.332, z + 0.04], a.flat(0x8a2a2a)); } break;
    case 'mash': slats(); a.lathe(0.26, 0.26, [[0.17, BED - 0.06], [0.2, 0.32], [0.17, 0.5], [0.14, 0.5], [0, 0.46]], a.tex('grain', 0x9a7450, 0.6), 12); for (const y of [0.22, 0.42]) a.lathe(0.26, 0.26, [[0.19, y], [0.19, y + 0.03]], a.flat(0x6a6e72), 12); break;
    case 'sheets': box(); a.block(0.06, BED, 0.06, 0.46, 0.38, 0.46, a.flat(0xe0e8dc), a.flat(0xa8c4a4), 0.005); for (let i = 0; i < 6; i++) { const x = 0.085 + (i % 2) * 0.185, z = 0.09 + Math.floor(i / 2) * 0.12; a.quad([x, 0.386, z + 0.1], [x + 0.165, 0.386, z + 0.1], [x + 0.165, 0.386, z], [x, 0.386, z], a.flat(0x5c8a62)); } break;
    case 'bootlegs': box(); for (let r = 0; r < 2; r++) for (let i = 0; i < 9; i++) { const x = 0.04 + i * 0.05, z = 0.05 + r * 0.22; a.box(x, BED, z, x + 0.042, 0.39, z + 0.2, a.flat([0xb04a90, 0x3a4a9a, 0xd0a030, 0x2a2a30, 0x4a9a80][(i * 2 + r) % 5]), a.flat(0xe8e8ec)); } break;
    case 'hot': bin(0x2c2e30); a.at(0.03, BED, 0.06, 0.1).block(0, 0, 0, 0.26, 0.11, 0.2, a.flat(0x3a3c42), undefined, 0.012); M.disc(a.at(0.03, BED, 0.06, 0.1), 0.18, 0.055, 0.205, 0.04, 0, 0.23, a.flat(0x6a8ab0), 9); a.at(0.3, BED, 0.05, -0.15).block(0, 0, 0, 0.18, 0.16, 0.3, a.flat(0xb8bcc4), undefined, 0.015); a.at(0.06, BED, 0.3, -0.1).block(0, 0, 0, 0.22, 0.14, 0.16, a.flat(0x8a6a40), undefined, 0.01); break;
    case 'tees': case 'knockoffs': box(); for (const [x, z] of [[0.03, 0.03], [0.27, 0.03], [0.03, 0.27], [0.27, 0.27]]) for (let i = 0; i < 4; i++) a.block(x, BED + i * 0.04, z, x + 0.22, BED + i * 0.04 + 0.037, z + 0.22, a.tex('fabric', item === 'tees' ? 0xf0f0ec : [0xe05a7a, 0x2e2e36, 0xe0b840, 0x4a8ab0][(i + Math.round(x * 9 + z * 5)) % 4], 0.4), undefined, 0.014); break;
    case 'rawdenim': slats(); for (let i = 0; i < 6; i++) { const z = 0.1 + (i % 3) * 0.16, y = BED + 0.02 + (i > 2 ? 0.11 : 0); a.tube(0.04, y, z, 0.48, y, z, 0.07, a.tex('fabric', i % 2 ? 0x3a5a90 : 0x2c4470, 0.3), 0.07, 8, true); } break;
    case 'leather': slats(); for (let i = 0; i < 5; i++) { const x = 0.1 + (i % 3) * 0.16 + (i > 2 ? 0.08 : 0), y = BED + 0.02 + (i > 2 ? 0.12 : 0); a.tube(x, y, 0.04, x, y, 0.48, 0.072, a.flat(i % 2 ? 0x7a4a2c : 0x5c3620), 0.072, 8, true); } break;
    case 'thread': box(); cells(3, 3, (x, z, i) => { const c = a.flat([0xe0a030, 0xf0ece0, 0x3a5a90][i % 3]), w = a.flat(0xd0b080); a.lathe(x, z, [[0.06, BED], [0.06, 0.28], [0.045, 0.29], [0.045, 0.37], [0.06, 0.38], [0, 0.382]], [w, w, c, w, w], 8); }); break;
    case 'bikeparts': box(); a.lathe(0.17, 0.17, [[0.13, BED], [0.13, 0.31], [0.1, 0.31], [0.1, BED]], a.flat(0x24262a), 12); a.lathe(0.36, 0.34, [[0.09, BED], [0.09, 0.33], [0.03, 0.34], [0, 0.34]], steel, 10); a.block(0.06, BED, 0.32, 0.22, 0.32, 0.46, a.flat(0xb03a2c), undefined, 0.01); break;
    case 'bikeframes': slats(); for (let i = 0; i < 4; i++) { const z = 0.08 + i * 0.12, c = a.flat([0xd84a38, 0x2c62d8, 0x3aa84a, 0xe0b030][i]); a.tube(0.06, 0.3, z, 0.44, 0.3, z, 0.014, c, 0.014, 5); a.tube(0.06, 0.3, z, 0.2, 0.56, z, 0.014, c, 0.014, 5); a.tube(0.2, 0.56, z, 0.42, 0.52, z, 0.014, c, 0.014, 5); a.tube(0.42, 0.52, z, 0.44, 0.3, z, 0.014, c, 0.014, 5); } break;
    case 'bicycles': a.block(0.02, 0, 0.14, 0.5, 0.42, 0.38, a.tex('carton', 0xf0d8b0), undefined, 0.012); M.disc(a, 0.15, 0.17, 0.384, 0.09, 0.07, 0.384, a.flat(0x24262a), 14); M.disc(a, 0.37, 0.17, 0.384, 0.09, 0.07, 0.384, a.flat(0x24262a), 14); a.tube(0.15, 0.17, 0.386, 0.24, 0.29, 0.386, 0.008, a.flat(0xd84a38), 0.008, 4); a.tube(0.24, 0.29, 0.386, 0.35, 0.29, 0.386, 0.008, a.flat(0xd84a38), 0.008, 4); a.tube(0.35, 0.29, 0.386, 0.37, 0.17, 0.386, 0.008, a.flat(0xd84a38), 0.008, 4); break;
    case 'fittings': box(); cells(4, 4, (x, z, i) => a.block(x - 0.035, BED, z - 0.035, x + 0.035, 0.29 + (i % 3) * 0.016, z + 0.035, a.flat(i % 2 ? 0xd8b048 : 0xc8ccd4, 0.3), undefined, 0.012)); break;
    case 'denim': box(); for (const x of [0.03, 0.27]) for (const z of [0.03, 0.27]) for (let i = 0; i < 4; i++) { const y = BED + i * 0.04; a.block(x, y, z, x + 0.22, y + 0.037, z + 0.22, a.tex('fabric', i % 2 ? 0x4a70b0 : 0x34507c, 0.4), undefined, 0.014); if (i === 3) a.box(x + 0.02, y + 0.037, z + 0.03, x + 0.08, y + 0.042, z + 0.07, a.flat(0xc89058)); } break;
    case 'bags': case 'designerbag': { const fine = item === 'designerbag'; box(a.flat(fine ? 0xf0ece0 : 0x4a3824)); cells(fine ? 2 : 3, 2, (x, z, i) => { const c = a.flat((fine ? [0xc02858, 0x1c1c20] : [0x9a5a34, 0x5c3620, 0x2a2a30])[i % (fine ? 2 : 3)]), h = fine ? 0.085 : 0.055, trim = a.flat(0xf0c040, fine ? 0.6 : 0.2); a.block(x - h, BED, z - 0.06, x + h, 0.34, z + 0.06, c, undefined, 0.02); for (const s of [-1, 1]) a.box(x + s * h * 0.5 - 0.006, 0.34, z - 0.008, x + s * h * 0.5 + 0.006, 0.4, z + 0.008, c); a.box(x - h * 0.5, 0.39, z - 0.008, x + h * 0.5, 0.405, z + 0.008, c); a.box(x - 0.015, 0.28, z + 0.06, x + 0.015, 0.31, z + 0.066, trim); }); break; }
    case 'designerglasses': box(a.flat(0x1c2030)); cells(2, 4, (x, z, i) => { a.block(x - 0.1, BED, z - 0.045, x + 0.1, 0.31, z + 0.045, a.flat(i % 3 ? 0x1c1c20 : 0xf0ece0), undefined, 0.012); for (const s of [-1, 1]) a.box(x + s * 0.045 - 0.032, 0.31, z - 0.02, x + s * 0.045 + 0.032, 0.33, z + 0.02, a.flat(0x40a8c8, 0.5)); a.box(x - 0.015, 0.318, z - 0.004, x + 0.015, 0.33, z + 0.004, a.flat(0xf0c040, 0.4)); }); break;
    case 'dtgink': box(); cells(4, 3, (x, z, i) => { a.block(x - 0.05, BED, z - 0.07, x + 0.05, 0.37, z + 0.07, a.flat([0x30b8d0, 0xd04890, 0xe8d040, 0x28282c][i % 4]), undefined, 0.008); a.face(x - 0.03, BED + 0.02, x + 0.03, 0.34, z + 0.072, a.flat(0xf0ece0)); }); break;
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
    case 'cash': duffel(a, false); break;
    case 'cognac': slats(); a.quad([0.03, 0.3, 0.49], [0.49, 0.3, 0.49], [0.49, 0.3, 0.03], [0.03, 0.3, 0.03], a.flat(0xd8c070)); cells(3, 2, (x, z) => M.bottle(a, x, BED - 0.06, z, 0x8a3a10, 0x1c1c2a, 0.3)); a.face(0.1, 0.08, 0.42, 0.2, W + 0.004, a.flat(0x1c1c2a)); break;
    case 'saffron': box(a.flat(0x3a1c14)); cells(4, 3, (x, z, i) => { const tin = a.flat(0xe8c060, 0.6); a.can(x, z, 0.052, BED, 0.34 + (i % 3) * 0.012, a.flat(0xc8382a), tin, 9); a.lathe(x, z, [[0.054, 0.28], [0.054, 0.31]], tin, 9); }); break;
    case 'emeralds': bin(0x1c2420, a.flat(0x101412)); cells(4, 3, (x, z, i) => a.blob(x, 0.3, z, 0.045, 0.06 + (i % 3) * 0.01, 0.045, a.flat([0x2fbf78, 0x1f9a60, 0x6fe0a8][i % 3], 0.8), i, 0.35, 5, 3)); break;
    case 'coffee': slats(); cells(3, 2, (x, z, i) => { a.blob(x, 0.31, z, 0.07, 0.085, 0.1, a.tex('fabric', i % 2 ? 0xc8a878 : 0xb89464, 0.5), i, 0.15, 7, 5); a.box(x - 0.03, 0.385, z - 0.035, x + 0.03, 0.398, z + 0.035, a.flat(0x5a3420)); }); break;
    case 'sneakers': box(); for (let i = 0; i < 4; i++) { const x = 0.05 + (i % 2) * 0.23, z = 0.05 + (i >> 1) * 0.22; a.block(x, BED, z, x + 0.19, 0.31, z + 0.19, a.flat(0x2a2c30), a.flat(0xf4f0e8), 0.006); for (const dz of [0.035, 0.11]) { a.block(x + 0.02, 0.31, z + dz, x + 0.17, 0.335, z + dz + 0.05, a.flat(0xf4f4f0), undefined, 0.008); a.block(x + 0.02, 0.335, z + dz, x + 0.1, 0.39, z + dz + 0.05, a.flat(i % 2 ? 0x3a78d0 : 0xf07838), undefined, 0.014); } } break;
    case 'processors': bin(0x23272c, a.flat(0x2a2e36)); cells(3, 3, (x, z) => { a.box(x - 0.058, BED, z - 0.058, x + 0.058, 0.3, z + 0.058, a.flat(0xd8b840, 0.7)); a.box(x - 0.045, 0.3, z - 0.045, x + 0.045, 0.325, z + 0.045, a.flat(0x2f7a60)); a.box(x - 0.024, 0.325, z - 0.024, x + 0.024, 0.34, z + 0.024, a.flat(0xc0c8d0, 0.8)); }); break;
    case 'silk': slats(); for (let i = 0; i < 7; i++) { const r = i < 4 ? 0 : 1, x = 0.085 + (i - r * 4) * 0.117 + r * 0.058, y = 0.28 + r * 0.095, c = a.tex('fabric', [0xd8589a, 0xf0e4c8, 0x4a78c0, 0xd0a030][i % 4], 0.3); a.tube(x, y, 0.04, x, y, 0.48, 0.055, c, 0.055, 9, true); a.tube(x, y, 0.478, x, y, 0.49, 0.016, a.flat(0x8a6a40), 0.016, 7, true); } break;
    case 'scent': box(a.flat(0x2a1c30)); cells(4, 3, (x, z, i) => { a.block(x - 0.038, BED, z - 0.03, x + 0.038, 0.35 + (i % 2) * 0.02, z + 0.03, a.flat([0xe8b0d8, 0xf0d890, 0xa8d8e8][i % 3], 0.8), undefined, 0.014); a.can(x, z, 0.016, 0.35 + (i % 2) * 0.02, 0.4 + (i % 2) * 0.02, a.flat(0xd8b840, 0.8), a.flat(0xf0d870, 0.8), 7); }); break;
    case 'vinyl': box(); for (let i = 0; i < 14; i++) { const z = 0.045 + i * 0.031; a.box(0.07, BED, z, 0.45, 0.38 + (i % 3) * 0.012, z + 0.022, a.flat([0x5868c8, 0xc84a48, 0xe0b840, 0x2a2a30, 0x4a9a80][(i * 2) % 5]), a.flat(0x18181c)); } break;
    case 'bars': bin(0x23272c); cells(3, 2, (x, z) => { a.box(x - 0.07, BED, z - 0.12, x + 0.07, BED + 0.09, z + 0.12, a.flat(0xd8a820), a.flat(0xffd850)); }); break;
    case 'loot': duffel(a, true); break;
    case 'drill': bin(0x3a3d42); a.block(0.05, BED, 0.16, 0.3, 0.42, 0.36, a.flat(0xe0902a), a.flat(0xf0a84a), 0.02); a.tube(0.3, 0.33, 0.26, 0.38, 0.33, 0.26, 0.06, a.flat(0x24262a), 0.045, 9, true); a.tube(0.38, 0.33, 0.26, 0.56, 0.33, 0.26, 0.022, steel, 0.016, 7, true); a.box(0.12, 0.42, 0.22, 0.24, 0.47, 0.3, a.flat(0x24262a)); break;
    case 'strongbox': a.block(0.04, 0, 0.09, 0.48, 0.32, 0.43, a.flat(0x4c545e), a.flat(0x5e6772), 0.014); a.block(0.03, 0.2, 0.08, 0.49, 0.225, 0.44, a.flat(0x30363d), undefined, 0.004); for (const x of [0.12, 0.36]) a.box(x, 0, 0.428, x + 0.04, 0.32, 0.445, a.flat(0x30363d)); a.block(0.22, 0.13, 0.42, 0.3, 0.22, 0.46, a.flat(0xc8a040), undefined, 0.008); a.tube(0.18, 0.335, 0.26, 0.34, 0.335, 0.26, 0.012, a.flat(0xb8bcc0), 0.012, 6, true); break;
    case 'file': a.block(0.05, 0, 0.1, 0.47, 0.09, 0.42, a.flat(0xd8b878), a.flat(0xe4c88c), 0.006); a.block(0.07, 0.09, 0.12, 0.45, 0.12, 0.4, a.flat(0xf0ece0), a.flat(0xf6f2e6), 0.004); a.face(0.12, 0.02, 0.4, 0.07, 0.422, a.flat(0xa83a2a)); break;
    case 'fert': box(); cells(3, 2, (x, z) => { a.can(x, z, 0.05, BED, 0.34, a.flat(0xd8dcd0), a.flat(0x3fb8a0), 8); a.can(x, z, 0.022, 0.34, 0.42, a.flat(0x2a2d33), undefined, 5); }); break;
    case 'bugspray': box(); cells(3, 2, (x, z) => { a.can(x, z, 0.05, BED, 0.38, a.flat(0x3a8a3a), a.flat(0xd8dcd0), 8); a.can(x, z, 0.018, 0.38, 0.42, a.flat(0xd02828), undefined, 5); }); break;
    // What comes out of storage units: a carton of somebody's things, a tool chest and a crate of records.
    case 'oldgoods': box(); a.at(0.16, 0, 0.18, 0.3).block(-0.09, BED, -0.07, 0.09, 0.42, 0.07, a.flat(0x7a5a8a), undefined, 0.02); a.at(0.36, 0, 0.34, -0.4).block(-0.08, BED, -0.1, 0.08, 0.37, 0.1, a.flat(0x5a7a6a), undefined, 0.015); a.tube(0.38, 0.2, 0.14, 0.42, 0.52, 0.12, 0.018, a.flat(0xd8c890), 0.018, 6, true); break;
    case 'oldtools': bin(0xb03a2a, a.flat(0x2a2c30)); for (let i = 0; i < 4; i++) { const x = 0.1 + i * 0.105; a.tube(x, 0.3, 0.08, x + 0.02, 0.36, 0.42, 0.016, steel, 0.016, 6, true); a.block(x - 0.03, 0.3, 0.06, x + 0.03, 0.38, 0.13, a.flat(i % 2 ? 0x30343a : 0xe0a828), undefined, 0.01); } break;
    case 'oldrecords': slats(); for (let i = 0; i < 9; i++) { const z = 0.06 + i * 0.046; a.box(0.06, BED - 0.06, z, 0.46, 0.44 + (i % 3) * 0.014, z + 0.018, a.flat([0x18181a, 0xd8d0c0, 0xc0452e, 0x2a5a8a, 0x18181a][i % 5])); } break;
    default: M.carton(a, 0, 0, 0, W, 0.44, W);
  }
}
/** Furniture on its way to a room: a taped carton with a label and an arrow (about 40). */
export function flatPack(a: Shape) {
  M.carton(a, 0, 0, 0, W, 0.44, W, 0xf4e4c8); a.box(0.23, 0, -0.003, 0.29, 0.444, W + 0.003, a.flat(0xd0b888)); a.face(0.33, 0.24, 0.48, 0.36, W + 0.005, a.flat(0xf0ece0)); for (const x of [0.06, 0.13]) { a.face(x, 0.24, x + 0.018, 0.33, W + 0.005, a.flat(0x3a2c1c)); a.quad([x - 0.018, 0.33, W + 0.005], [x + 0.036, 0.33, W + 0.005], [x + 0.009, 0.37, W + 0.005], [x + 0.009, 0.37, W + 0.005], a.flat(0x3a2c1c)); }
}
