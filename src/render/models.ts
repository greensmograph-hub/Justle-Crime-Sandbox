import type { Paint } from './mesh';
import type { Shape } from './shape';

/**
 * Furniture, appliances and other things that turn up in more than one place. Each is drawn in the frame it is given:
 * x runs along its front from 0, z from its back at 0 out to its front, y up from the floor, all in metres.
 * Numbers in brackets are triangles, before a crowded floor makes `Shape.lite` cut them back.
 */
const DARK = 0x26282c, CHROME = 0xc4c8cc;
const TAU = Math.PI * 2;

// ---------- seats ----------

/** Swivel chair on castors, 0.46 square, its back at z = 0 (170). */
/**
 * Pieces of furniture that somebody might have left things in. The models that hold things say where their fronts are
 * while a floor is being built, so what can be searched follows the furniture wherever a room puts it.
 */
export type Holds = 'drawers' | 'wardrobe' | 'cupboard' | 'fridge' | 'bookcase' | 'locker' | 'rack';
export interface Holder { kind: Holds; x: number; y: number; z: number }
let holders: Holder[] | null = null;
/** Collects whatever is drawn while `draw` runs. */
export function holding(draw: () => void): Holder[] { const out: Holder[] = []; holders = out; try { draw(); } finally { holders = null; } return out; }
export function holds(a: Shape, kind: Holds, x: number, y: number, z: number) { if (!holders) return; const [wx, wy, wz] = a.world(x, y, z); holders.push({ kind, x: wx, y: wy, z: wz }); }
export function officeChair(a: Shape, color: number, arms = false) {
  const c = 0.23, dark = a.flat(DARK), pad = a.tex('fabric', color, 0.4);
  if (a.lite) { a.box(0.05, 0.04, 0.2, 0.41, 0.09, 0.26, dark); a.box(0.2, 0.04, 0.05, 0.26, 0.09, 0.41, dark); a.tube(c, 0.08, c, c, 0.4, c, 0.028, dark, 0.028, 4); a.block(0.01, 0.4, 0.03, 0.45, 0.5, 0.46, pad, pad, 0.03); a.box(0.2, 0.45, -0.01, 0.26, 0.6, 0.02, dark); a.block(0.03, 0.56, -0.02, 0.43, 0.98, 0.06, pad, pad, 0.03); return; }
  for (let i = 0, n = a.lite ? 4 : 5; i < n; i++) { const t = (i / n) * TAU + 0.3, x = c + Math.cos(t) * 0.24, z = c + Math.sin(t) * 0.24; a.tube(c, 0.11, c, x, 0.06, z, 0.022, dark, 0.014, 4); if (!a.lite) a.tube(x, 0.03, z - 0.015, x, 0.03, z + 0.015, 0.03, dark, 0.03, 5, true); }
  a.tube(c, 0.08, c, c, 0.4, c, 0.028, a.flat(0x8a8e92)); a.cushion(0.01, 0.4, 0.03, 0.45, 0.5, 0.46, pad, 0.05, 0.012);
  a.tube(c, 0.42, 0.06, c, 0.62, 0.0, 0.02, dark, 0.02, 4); a.cushion(0.03, 0.56, -0.02, 0.43, 0.98, 0.06, pad, 0.04, 0, 0.03);
  if (arms && !a.lite) for (const x of [0.0, 0.46]) { a.tube(x, 0.44, 0.2, x, 0.64, 0.2, 0.013, dark, 0.013, 4); a.block(x - 0.025, 0.64, 0.08, x + 0.025, 0.67, 0.34, dark); }
}
/** A wooden kitchen chair, 0.42 square, back at z = 0 (about 110). */
export function woodChair(a: Shape, wood: Paint, seat: Paint = wood) {
  const w = 0.42, L = [[0.03, 0.03], [w - 0.03, 0.03]];
  for (const [x, z] of L) a.tube(x, 0, z - 0.02, x, 0.92, z - 0.03, 0.019, wood, 0.015, a.lite ? 4 : 5); for (const x of [0.04, w - 0.04]) a.tube(x, 0, w - 0.03, x, 0.43, w - 0.045, 0.014, wood, 0.021, a.lite ? 4 : 5);
  if (seat === wood) a.block(0, 0.42, 0, w, 0.455, w, wood); else a.cushion(0, 0.41, 0, w, 0.475, w, seat, 0.035, 0.012);
  for (const y of a.lite ? [0.8] : [0.62, 0.8]) a.block(0.03, y, -0.012, w - 0.03, y + 0.075, 0.012, wood); if (!a.lite) for (const x of [0.04, w - 0.04]) a.tube(x, 0.2, 0.03, x, 0.2, w - 0.04, 0.009, wood, 0.009, 4);
}
/** A padded café chair on thin metal legs, 0.4 square, back at z = 0 (about 130). */
export function cafeChair(a: Shape, color: number, frame = 0x2c2a2a) {
  const p = a.tex('fabric', color, 0.4), m = a.flat(frame), w = 0.4, n = 4;
  for (const x of [0.03, w - 0.03]) { a.tube(x, 0, 0.0, x, 0.9, 0.02, 0.013, m, 0.013, n); a.tube(x, 0, w, x, 0.43, w - 0.04, 0.013, m, 0.013, n); }
  a.cushion(0, 0.41, 0.02, w, 0.48, w, p, 0.04, 0.015); a.cushion(0.02, 0.6, -0.01, w - 0.02, 0.92, 0.045, p, 0.03, 0);
}
/** Counter register, 40 by 38 cm. The drawer opens toward staff (+z). */
export function cashRegister(a: Shape) {
  const shell = a.flat(0xcac5af), edge = a.flat(0x938f82), base = a.flat(0x494b50), dark = a.flat(0x23252a);
  const ivory = a.flat(0xf5efda), red = a.flat(0xbb3d29), blue = a.flat(0x42758b), amber = a.flat(0xe6a342);
  // Steel drawer, recessed grip and brass lock.
  a.block(0, 0, 0, 0.4, 0.088, 0.37, base, base, 0.007);
  a.box(0.012, 0.01, 0.37, 0.388, 0.074, 0.377, dark);
  a.face(0.018, 0.015, 0.382, 0.069, 0.378, base);
  a.face(0.12, 0.03, 0.28, 0.055, 0.379, dark);
  a.face(0.12, 0.052, 0.28, 0.058, 0.379, a.flat(CHROME));
  a.face(0.334, 0.032, 0.354, 0.052, 0.379, amber);
  a.face(0.342, 0.035, 0.346, 0.049, 0.38, dark);

  // Moulded case, paper slot and raised display visible from both sides.
  a.block(0.014, 0.088, 0.012, 0.386, 0.132, 0.356, shell, shell, 0.009);
  a.block(0.014, 0.126, 0.012, 0.386, 0.206, 0.144, shell, shell, 0.012);
  a.box(0.035, 0.206, 0.065, 0.143, 0.21, 0.085, dark);
  a.box(0.044, 0.21, 0.074, 0.134, 0.247, 0.076, ivory);
  a.block(0.165, 0.206, 0.023, 0.367, 0.28, 0.116, base, base, 0.009);
  const glass = a.flat(0x0b211f), phosphor = a.flat(0x68ffc1, 1);
  for (const screen of [a.at(0.266, 0, 0.117), a.at(0.266, 0, 0.022, Math.PI)]) {
    screen.face(-0.09, 0.215, 0.09, 0.265, 0, glass);
    for (const x of [-0.015, 0.013, 0.05]) {
      screen.face(x, 0.224, x + 0.021, 0.256, 0.001, phosphor);
      screen.face(x + 0.005, 0.229, x + 0.016, 0.251, 0.002, glass);
    }
    screen.face(0.038, 0.224, 0.044, 0.23, 0.001, phosphor);
  }

  const rear = a.at(0.386, 0, 0.011, Math.PI);
  for (let i = 0; i < 6; i++) rear.face(0.24 + i * 0.016, 0.15, 0.248 + i * 0.016, 0.184, 0, base);

  // Stepped key banks with a wide total key.
  for (let row = 0; row < 4; row++) {
    const z = 0.144 + row * 0.048, y = 0.18 - row * 0.013;
    a.box(0.028, 0.13, z, 0.379, y, z + 0.048, edge, dark);
    // At reduced detail retain the stepped profile and colour banks.
    for (let col = 0; col < 8;) {
      const x = 0.036 + col * 0.041, total = row === 3 && col === 6;
      const key = total ? amber : col < 2 ? blue : col < 6 ? ivory : row === 0 ? red : base;
      const span = a.lite ? (col === 2 ? 4 : 2) : total ? 2 : 1;
      a.box(x, y, z + 0.005, x + span * 0.041 - 0.006, y + 0.015, z + 0.041, key);
      col += span;
    }
  }
}

// Profiles are shared across diners. Each row goes into its room's existing mesh and material.
const pedestal = [[0.18, 0], [0.18, 0.018], [0.065, 0.05], [0.038, 0.085], [0.038, 0.565], [0.15, 0.59]] as const;
const footrest = [[0.16, 0.215], [0.178, 0.23], [0.16, 0.245], [0.146, 0.23], [0.16, 0.215]] as const;
const pad = [[0, 0.58], [0.175, 0.58], [0.2, 0.605], [0.2, 0.66], [0.193, 0.671], [0.162, 0.695], [0, 0.7]] as const;

/** Diner stools, anchored at the lower corner of each 40 cm square. */
export function counterStools(a: Shape, color: number, bar = false) {
  const chrome = a.flat(CHROME), steel = a.flat(0x727c85), vinyl = a.flat(color), piping = a.flat(0xffebc5);
  const base = [a.flat(DARK), chrome, steel, chrome, steel], seat = [steel, chrome, vinyl, piping, vinyl, vinyl];
  return (u: number, v: number) => {
    const x = u + 0.2, z = v + 0.2;
    a.tube(x - 0.16, 0.23, z, x + 0.16, 0.23, z, 0.014, steel, 0.014, 4);
    if (bar) {
      a.lathe(x, z, [[0.18, 0], [0.18, 0.025], [0.04, 0.08], [0.04, 0.61]], [steel, chrome, steel], 7);
      a.lathe(x, z, footrest, chrome, 7);
      a.at(0, 0.02, 0).lathe(x, z, pad, seat, 8);
      return;
    }
    a.lathe(x, z, pedestal, base, 8);
    a.lathe(x, z, footrest, chrome, 10);
    a.lathe(x, z, pad, seat, 12);
  };
}

/** A round bar stool centred on x, z (about 100). */
export function stool(a: Shape, x: number, z: number, h: number, color: number, r = 0.18) {
  const c = a.flat(CHROME); a.lathe(x, z, [[r * 1.05, 0], [r, 0.02], [0.03, 0.05]], c, 9); a.tube(x, 0.04, z, x, h - 0.1, z, 0.025, c, 0.025, 6);
  if (h > 0.62 && !a.lite) a.lathe(x, z, [[r * 0.85, h * 0.36], [r * 0.9, h * 0.36 + 0.012], [r * 0.85, h * 0.36 + 0.024]], c, 9); a.lathe(x, z, [[r * 0.9, h - 0.1], [r * 1.03, h - 0.07], [r, h - 0.02], [r * 0.7, h], [0, h + 0.006]], a.tex('fabric', color, 0.4), 10);
}
/** A sofa or armchair w wide and d deep: seat and back cushions, rolled arms, feet (170 for one seat, 390 for three). */
export function sofa(a: Shape, w: number, d: number, color: number, opts: { seats?: number; leg?: number; throws?: number[]; low?: boolean } = {}) {
  const seats = opts.seats ?? Math.max(1, Math.round((w - 0.3) / 0.65)), p = a.tex('fabric', color, 0.5), deep = a.tex('fabric', shade(color, 0.86), 0.5), arm = Math.min(0.2, w * 0.14), leg = a.flat(opts.leg ?? 0x2e2018), top = opts.low ? 0.7 : 0.82;
  for (const x of [0.07, w - 0.07]) for (const z of [0.07, d - 0.08]) a.tube(x, 0, z, x, 0.1, z, 0.018, leg, 0.026, 4);
  a.block(0.02, 0.08, 0.02, w - 0.02, 0.3, d - 0.02, deep, deep, 0.02); a.cushion(0, 0.1, 0, w, top, 0.2, p, 0.08, 0.015, -0.02); for (const x of [0, w - arm]) a.cushion(x, 0.08, 0.04, x + arm, 0.6, d, p, 0.07, 0.03);
  const s = (w - arm * 2) / seats; for (let i = 0; i < seats; i++) { const x = arm + i * s; a.cushion(x + 0.006, 0.28, 0.16, x + s - 0.006, 0.45, d - 0.01, p, 0.05, 0.025); if (!a.lite) a.cushion(x + 0.015, 0.43, 0.15, x + s - 0.015, top + 0.03, 0.33, p, 0.07, 0.02, 0.09); }
  (opts.throws ?? []).forEach((c, i) => { const x = i % 2 ? w - arm - 0.42 : arm + 0.04; a.at(x, 0.45, 0.32, i % 2 ? -0.35 : 0.35).cushion(0, 0, 0, 0.38, 0.36, 0.11, a.tex('fabric', c, 0.4), 0.05, 0, 0.13); });
}
/** A slatted bench w wide, 0.45 deep (about 130). */
export function bench(a: Shape, w: number, wood: Paint, back = false, iron = 0x33363a) {
  const m = a.flat(iron), n = a.lite ? 2 : 4; for (let i = 0; i < n; i++) { const z = 0.02 + (i * 0.43) / n; a.block(0, 0.41, z, w, 0.45, z + 0.4 / n, wood, wood, 0.008); }
  for (const x of [0.14, w - 0.14]) { a.tube(x, 0, 0.05, x, 0.41, 0.08, 0.022, m, 0.022, 4); a.tube(x, 0, 0.42, x, 0.41, 0.36, 0.022, m, 0.022, 4); a.tube(x, 0.39, 0.02, x, 0.39, 0.43, 0.018, m, 0.018, 4); if (back) a.tube(x, 0.4, 0.05, x, 0.86, -0.05, 0.02, m, 0.016, 4); }
  if (back) for (const y of [0.56, 0.7, 0.84]) a.block(0, y - 0.05, -0.03 - (y - 0.56) * 0.2, w, y + 0.05, 0.0 - (y - 0.56) * 0.2, wood, wood, 0.008);
}

// ---------- tables and beds ----------

/** A rectangular table on four turned or square legs (about 80). */
export function table(a: Shape, w: number, d: number, h: number, top: Paint, legs: Paint = top, square = false) {
  a.block(0, h - 0.045, 0, w, h, d, top, top, 0.012); if (!a.lite) { const r = 0.07; a.box(r, h - 0.12, r, w - r, h - 0.045, d - r, legs, legs, false); }
  for (const x of [0.07, w - 0.07]) for (const z of [0.07, d - 0.07]) if (square) a.tube(x, 0, z, x, h - 0.04, z, 0.034, legs, 0.034, 4); else a.tube(x, 0, z, x, h - 0.04, z, 0.018, legs, 0.032, 6);
}
/** A round top on a pedestal (about 90). */
export function roundTable(a: Shape, x: number, z: number, r: number, h: number, top: Paint, foot = 0x2c2a2a) {
  const f = a.flat(foot); a.lathe(x, z, [[r * 0.62, 0], [r * 0.6, 0.02], [0.05, 0.05], [0.032, 0.1], [0.032, h - 0.06], [0.14, h - 0.035]], f, 9); a.lathe(x, z, [[r * 0.97, h - 0.035], [r, h - 0.025], [r, h - 0.008], [r - 0.01, h], [0, h]], top, 14);
}
/** A made bed, headboard at z = 0 (about 300). */
export function bed(a: Shape, w: number, l: number, wood: Paint, linen: number, spread: number, head = 0.95, padded = false) {
  const sheet = a.tex('fabric', linen, 0.6), quilt = a.tex('fabric', spread, 0.7), two = w > 1.2;
  if (padded) a.cushion(-0.03, 0, -0.02, w + 0.03, head, 0.08, a.tex('fabric', spread, 0.5), 0.05, 0); else { a.block(-0.02, 0.1, 0, w + 0.02, head, 0.05, wood, wood, 0.02); for (const x of [0.0, w]) a.tube(x, 0, 0.025, x, head + 0.06, 0.025, 0.03, wood, 0.03, 6, true); }
  a.block(-0.02, 0.16, 0.05, w + 0.02, 0.31, l, wood, wood, 0.012); for (const x of [0.04, w - 0.04]) a.tube(x, 0, l - 0.06, x, 0.18, l - 0.06, 0.03, wood, 0.03, 5);
  a.cushion(0, 0.29, 0.06, w, 0.5, l - 0.02, sheet, 0.06, 0.01); a.cushion(-0.035, 0.24, l * 0.3, w + 0.035, 0.56, l + 0.015, quilt, 0.07, 0.03); a.cushion(-0.03, 0.5, l * 0.27, w + 0.03, 0.585, l * 0.42, sheet, 0.04, 0.01);
  for (const x of two ? [0.06, w / 2 + 0.03] : [0.12]) a.cushion(x, 0.48, 0.1, x + (two ? w / 2 - 0.09 : w - 0.24), 0.63, 0.46, sheet, 0.06, 0.035);
}
/** A chest with real drawer fronts and knobs: `cols` across and `rows` down (12 to 16 a drawer). */
export function drawers(a: Shape, w: number, h: number, d: number, wood: Paint, cols: number, rows: number, knob = 0xb89858, foot = 0.06) {
  holds(a, 'drawers', w / 2, h * 0.7, d); a.block(0, foot, 0, w, h - 0.03, d - 0.015, wood, wood, 0.008); a.block(-0.015, h - 0.03, 0, w + 0.015, h, d + 0.01, wood, wood, 0.01); if (foot) a.box(0.03, 0, 0.03, w - 0.03, foot, d - 0.05, a.flat(0x1e1814));
  const cw = (w - 0.03) / cols, rh = (h - foot - 0.05) / rows, k = a.flat(knob), face: Paint = { ...wood, color: shade(wood.color ?? 0xffffff, 1.12) };
  for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) { const x = 0.015 + i * cw + 0.008, y = foot + 0.01 + j * rh + 0.006; front(a, x, y, x + cw - 0.016, y + rh - 0.012, d - 0.015, 0.018, face); const cx = x + cw / 2 - 0.008, cy = y + rh / 2; if (cw > 0.45) a.tube(cx - 0.06, cy, d + 0.018, cx + 0.06, cy, d + 0.018, 0.008, k, 0.008, 4); else a.tube(cx, cy, d, cx, cy, d + 0.022, 0.01, k, 0.014, 5, true); }
}
/** A door or drawer front standing proud of its case (10). */
export function front(a: Shape, x0: number, y0: number, x1: number, y1: number, z: number, t: number, p: Paint) {
  const r = 0.008, e = z + t; a.quad([x0 + r, y0 + r, e], [x1 - r, y0 + r, e], [x1 - r, y1 - r, e], [x0 + r, y1 - r, e], p, 1.02); const q: Paint = p.scale ? p : { ...p, tex: 'white' };
  a.quad([x0, y1, z], [x0 + r, y1 - r, e], [x1 - r, y1 - r, e], [x1, y1, z], q, 1.1); a.quad([x0, y0, z], [x1, y0, z], [x1 - r, y0 + r, e], [x0 + r, y0 + r, e], q, 0.9); a.quad([x0, y0, z], [x0 + r, y0 + r, e], [x0 + r, y1 - r, e], [x0, y1, z], q); a.quad([x1 - r, y0 + r, e], [x1, y0, z], [x1, y1, z], [x1 - r, y1 - r, e], q);
}
/** A framed door: a raised border round a panel set back into it, with nothing overlapping (26). */
export function panelled(a: Shape, x0: number, y0: number, x1: number, y1: number, z: number, t: number, m: number, p: Paint) {
  if (a.lite) { front(a, x0, y0, x1, y1, z, t, p); return; } const e = z + t, q = e - Math.min(0.012, t * 0.6), r = 0.012, i: Paint = { ...p, color: shade(p.color ?? 0xffffff, 0.9) }, O = [[x0, y0], [x1, y0], [x1, y1], [x0, y1]], I = [[x0 + m, y0 + m], [x1 - m, y0 + m], [x1 - m, y1 - m], [x0 + m, y1 - m]], K = [[x0 + m + r, y0 + m + r], [x1 - m - r, y0 + m + r], [x1 - m - r, y1 - m - r], [x0 + m + r, y1 - m - r]];
  for (let n = 0; n < 4; n++) { const k = (n + 1) % 4, light = [0.9, 1, 1.1, 1][n]; a.quad([...O[n], e], [...O[k], e], [...I[k], e], [...I[n], e], p, 1.03); a.quad([...I[n], e], [...I[k], e], [...K[k], q], [...K[n], q], i, [0.95, 0.85, 0.62, 0.85][n]); a.quad([...O[n], z], [...O[k], z], [...O[k], e], [...O[n], e], p, light); } a.quad([...K[0], q], [...K[1], q], [...K[2], q], [...K[3], q], i);
}
/** A bookcase with separate books, w wide, 0.3 deep (150 to 300). `full` is how many shelves are drawn as books, the rest as a painted row. */
export function bookcase(a: Shape, w: number, h: number, wood: Paint, rnd: () => number) { holds(a, 'bookcase', w / 2, h * 0.55, 0.3);
  const d = 0.29, t = 0.025, n = Math.max(3, Math.round(h / 0.36)), step = (h - 0.08) / n; a.box(0, 0, 0, t, h, d, wood); a.box(w - t, 0, 0, w, h, d, wood); a.block(-0.01, h - 0.03, 0, w + 0.01, h, d + 0.012, wood); a.box(0, 0, 0, w, 0.07, d - 0.02, wood); a.face(t, 0.07, w - t, h - 0.03, 0.012, { ...wood, color: shade(wood.color ?? 0xffffff, 0.5) });
  for (let j = 0; j < n; j++) {
    const y = 0.07 + j * step; a.box(t, y - 0.012, 0.01, w - t, y + 0.012, d, wood, wood, true); let x = t + 0.01;
    while (x < w - t - 0.05) {
      if (rnd() < (a.lite ? 0.5 : 0.16)) { x += 0.05 + rnd() * 0.14; continue; }
      // A run of books of one height is one block with their spines painted on.
      const run = Math.min(w - t - 0.01 - x, 0.09 + rnd() * 0.26), bh = step * (0.58 + rnd() * 0.27), dz = 0.17 + rnd() * 0.06, c = BOOKS[Math.floor(rnd() * BOOKS.length)], m = Math.max(1, Math.round(run / 0.045)), top = a.flat(0xd8ccb0);
      if (a.lite || m > 7) { a.box(x, y + 0.012, 0.03, x + run, y + bh, 0.03 + dz, a.flat(c), top, false); if (!a.lite) for (let i = 1; i < m; i++) a.face(x + (run * i) / m - 0.002, y + 0.012, x + (run * i) / m + 0.002, y + bh, 0.034 + dz, a.flat(0x18130f)); }
      else for (let i = 0; i < m; i++) { const q = run / m, hh = bh * (0.86 + rnd() * 0.16), z = 0.03 + dz - rnd() * 0.02, col = BOOKS[Math.floor(rnd() * BOOKS.length)]; a.face(x + i * q + 0.001, y + 0.012, x + (i + 1) * q - 0.001, y + hh, z, a.flat(col)); a.quad([x + i * q, y + hh, z], [x + (i + 1) * q, y + hh, z], [x + (i + 1) * q, y + hh, 0.03], [x + i * q, y + hh, 0.03], top); }
      x += run + 0.004;
    }
  }
}
const BOOKS = [0x7a2a24, 0x24446a, 0x2f5a40, 0xb8893a, 0xd8ccb0, 0x4a3450, 0x26282c, 0x9a5030, 0x5a7a88, 0x6a5a3a];

// ---------- electronics ----------

/** A beige monitor with its tapered back, 0.42 wide, standing at x, y, z (about 45). */
export function crt(a: Shape, x: number, y: number, z: number, screen: Paint, color = 0xd4cfbd, w = 0.42) {
  const c = a.flat(color), h = w * 0.88, k = w / 0.42; a.loft([x + 0.1 * k, z + 0.08 * k, x + w - 0.1 * k, z + 0.28 * k], y, [x + 0.15 * k, z + 0.1 * k, x + w - 0.15 * k, z + 0.26 * k], y + 0.045 * k, c, null);
  a.taper([x + 0.09 * k, y + 0.1 * k, x + w - 0.09 * k, y + h - 0.07 * k], z, [x + 0.012, y + 0.05 * k, x + w - 0.012, y + h - 0.01], z + 0.25 * k, c); a.block(x, y + 0.04 * k, z + 0.24 * k, x + w, y + h, z + 0.36 * k, c, c, 0.012);
  const f = z + 0.361 * k; a.face(x + 0.03 * k, y + 0.09 * k, x + w - 0.03 * k, y + h - 0.03 * k, f, a.flat(0x1a1b1c)); a.face(x + 0.045 * k, y + 0.105 * k, x + w - 0.045 * k, y + h - 0.045 * k, f + 0.004, screen); a.face(x + w - 0.07 * k, y + 0.06 * k, x + w - 0.05 * k, y + 0.075 * k, f + 0.002, a.flat(0x50e070, 1));
}
/** A thin monitor on a stand, 0.52 wide (about 45). */
export function lcd(a: Shape, x: number, y: number, z: number, screen: Paint, w = 0.52) {
  const d = a.flat(DARK), h = w * 0.62; a.block(x + w * 0.3, y, z - 0.06, x + w * 0.7, y + 0.015, z + 0.12, d); a.tube(x + w / 2, y, z, x + w / 2, y + 0.2, z, 0.018, d, 0.018, 4); a.block(x, y + 0.09, z + 0.005, x + w, y + 0.09 + h, z + 0.045, d, d, 0.01); a.face(x + 0.015, y + 0.11, x + w - 0.015, y + 0.075 + h, z + 0.047, screen);
}
export function keyboard(a: Shape, x: number, y: number, z: number) { const c = a.flat(0xc4c0b0); a.block(x, y, z, x + 0.42, y + 0.022, z + 0.15, c, a.tex('keys', 0xffffff), 0.006); }
export function mouse(a: Shape, x: number, y: number, z: number) { a.cushion(x, y, z, x + 0.06, y + 0.03, z + 0.1, a.flat(0xd4cfbd), 0.02, 0.008); }
/** A desk telephone with its handset, 0.2 square (about 70). */
export function phone(a: Shape, x: number, y: number, z: number, color: number) {
  const c = a.flat(color); a.taper([x, y, x + 0.19, y + 0.075], z, [x, y, x + 0.19, y + 0.028], z + 0.2, c); a.block(x + 0.005, y + 0.075, z + 0.03, x + 0.05, y + 0.115, z + 0.2, c, c, 0.014); a.quad([x + 0.075, y + 0.036, z + 0.18], [x + 0.17, y + 0.036, z + 0.18], [x + 0.17, y + 0.064, z + 0.07], [x + 0.075, y + 0.064, z + 0.07], a.tex('keys', 0xf0f0f0));
}
/** A big old television, w wide: deep tapered back, wood or plastic case, speaker and dials (about 60). */
export function tubeTv(a: Shape, x: number, y: number, z: number, w: number, screen: Paint, body = 0x2c2c30) {
  const h = w * 0.76, c = a.flat(body), f = z + w * 0.6; a.taper([x + w * 0.2, y + h * 0.16, x + w * 0.8, y + h * 0.8], z, [x + 0.02, y + 0.02, x + w - 0.02, y + h - 0.02], z + w * 0.42, c); a.block(x, y, z + w * 0.4, x + w, y + h, f, c, c, 0.016);
  a.face(x + w * 0.05, y + h * 0.1, x + w * 0.78, y + h * 0.92, f + 0.003, a.flat(0x121214)); a.face(x + w * 0.08, y + h * 0.14, x + w * 0.75, y + h * 0.88, f + 0.008, screen);
  for (const q of [0.78, 0.62]) a.tube(x + w * 0.885, y + h * q, f, x + w * 0.885, y + h * q, f + 0.03, w * 0.04, a.flat(CHROME), w * 0.034, 7, true); a.face(x + w * 0.82, y + h * 0.12, x + w * 0.95, y + h * 0.48, f + 0.004, a.tex('grille', 0x8a8c90));
}
/** A loudspeaker cabinet with two cones (about 60). */
export function speaker(a: Shape, x: number, z: number, w: number, h: number, d: number, color = 0x18181a) {
  a.block(x, 0, z, x + w, h, z + d, a.tex('grain', color, 0.8), undefined, 0.01); const cone = (cy: number, r: number) => { const q = z + d; for (const [r0, z0, r1, z1, c] of [[r, 0.012, r * 0.88, 0.014, 0x3c3e42], [r * 0.88, 0.014, r * 0.34, 0.003, 0x28292c], [r * 0.34, 0.004, 0, 0.016, 0x55585e]] as const) disc(a, x + w / 2, cy, q + z0, r0, r1, q + z1, a.flat(c), 10); };
  cone(h * 0.32, Math.min(w * 0.4, h * 0.26)); cone(h * 0.74, Math.min(w * 0.24, h * 0.15));
}
/** A ring facing the front, from radius r0 at z0 in to r1 at z1. With r1 at 0 it is a plate or a dome. */
export function disc(a: Shape, x: number, y: number, z0: number, r0: number, r1: number, z1: number, p: Paint, n = 12) {
  if (a.lite) n = Math.min(n, 6);
  for (let i = 0; i < n; i++) { const s = (i / n) * TAU, t = ((i + 1) / n) * TAU, q = (r: number, k: number, z: number) => [x + Math.cos(k) * r, y + Math.sin(k) * r, z]; if (r1 > 0) a.quad(q(r0, s, z0), q(r0, t, z0), q(r1, t, z1), q(r1, s, z1), p); else a.quad(q(r0, s, z0), q(r0, (s + t) / 2, z0), q(r0, t, z0), [x, y, z1], p); }
}

// ---------- small things ----------

export function mug(a: Shape, x: number, y: number, z: number, color: number) { a.lathe(x, z, [[0.034, y], [0.038, y + 0.09], [0.03, y + 0.088], [0, y + 0.07]], [a.flat(color), a.flat(color), a.flat(0x3a2416)], 7); if (!a.lite) a.tube(x + 0.036, y + 0.025, z, x + 0.062, y + 0.05, z, 0.007, a.flat(color), 0.007, 4); }
/** A bottle standing at x, y, z (about 70). */
export function bottle(a: Shape, x: number, y: number, z: number, glass: number, label = 0xe8e0c8, h = 0.29) { const g = a.flat(glass), r = h * 0.13; a.lathe(x, z, [[r, y], [r, y + h * 0.18], [r * 1.02, y + h * 0.18], [r * 1.02, y + h * 0.46], [r, y + h * 0.58], [r * 0.38, y + h * 0.74], [r * 0.36, y + h * 0.95], [0, y + h]], [g, a.flat(label), a.flat(label), g, g, g, a.flat(0x2a2422)], 7); }
export function books(a: Shape, x: number, y: number, z: number, n: number, rnd: () => number) { for (let i = 0; i < n; i++) { const q = rnd() * 0.03, h = 0.025 + rnd() * 0.02; a.at(x + 0.1, y, z + 0.12, (rnd() - 0.5) * 0.5).box(-0.1 + q, 0, -0.12, 0.1, h, 0.12, a.flat(BOOKS[Math.floor(rnd() * BOOKS.length)])); y += h; } }
export function papers(a: Shape, x: number, y: number, z: number, h: number, turn = 0.1) { a.at(x + 0.11, y, z + 0.15, turn).box(-0.11, 0, -0.15, 0.11, h, 0.15, a.flat(0xdedacd), a.flat(0xf4f1e6)); a.at(x + 0.11, y + h, z + 0.15, -turn * 1.5).box(-0.105, 0, -0.145, 0.105, 0.004, 0.145, a.flat(0xf4f1e6)); }
/** A picture in a proper frame, hung with its lower left corner at x, y (22). */
export function picture(a: Shape, x: number, y: number, w: number, h: number, frame: Paint, art: Paint) { const t = Math.min(0.05, w * 0.09), z = 0.034; a.quad([x, y, 0], [x + w, y, 0], [x + w - t, y + t, z], [x + t, y + t, z], frame); a.quad([x, y + h, 0], [x + t, y + h - t, z], [x + w - t, y + h - t, z], [x + w, y + h, 0], frame, 1.05); a.quad([x, y, 0], [x + t, y + t, z], [x + t, y + h - t, z], [x, y + h, 0], frame); a.quad([x + w - t, y + t, z], [x + w, y, 0], [x + w, y + h, 0], [x + w - t, y + h - t, z], frame); a.face(x + t, y + t, x + w - t, y + h - t, 0.03, art); }
/** A wall clock with hands, r in radius (about 60). */
export function clock(a: Shape, x: number, y: number, r: number, rim = 0x2a2c30) { disc(a, x, y, 0, r, r * 0.9, 0.05, a.flat(rim), 14); disc(a, x, y, 0.036, r * 0.92, 0, 0.036, a.flat(0xf4f1e6), 14); const k = a.flat(0x1c1c1e); a.tube(x, y, 0.042, x + r * 0.12, y + r * 0.72, 0.042, r * 0.035, k, r * 0.02, 4); a.tube(x, y, 0.045, x + r * 0.48, y - r * 0.12, 0.045, r * 0.045, k, r * 0.03, 4); }

// ---------- plants ----------

/** A potted plant centred on x, z and h tall: long arching leaves, or a small tree (100 to 250). */
export function plant(a: Shape, x: number, z: number, h: number, pot: number, rnd: () => number, r = 0.25) {
  const q = Math.min(0.17, r * 0.7), ph = Math.min(0.36, h * 0.28), c = a.flat(pot); a.lathe(x, z, [[q * 0.72, 0], [q * 0.98, ph - 0.05], [q * 1.1, ph - 0.05], [q * 1.1, ph], [q * 0.92, ph], [q * 0.92, ph - 0.03], [0, ph - 0.03]], [c, c, c, c, c, a.flat(0x3a2a1e)], 9);
  const kind = rnd(), light = 0.75;
  if (kind < 0.6 || h < 0.9) for (let i = 0, n = a.lite ? 9 : 18; i < n; i++) { const t = i / n, up = (h - ph) * (0.42 + 0.58 * (1 - t)) * (0.85 + rnd() * 0.3), g = 0.7 + rnd() * 0.5; a.leaf(x, ph - 0.03, z, i * 2.4 + rnd() * 0.5, r * (0.45 + t * 0.95), 0.05 + r * 0.16, up, up * (0.05 + t * 0.55), a.flat(rgb(70 * g, 118 * g, 48 * g), light)); }
  else {
    const top = h - r * 0.7; a.tube(x, ph - 0.05, z, x + 0.03, top, z, 0.02, a.tex('bark', 0xffffff, 0.5), 0.012, 5); const p = a.tex('leaves', 0xe4f4cc, 0.5, light); for (let i = 0, n = a.lite ? 1 : 3; i < n; i++) a.blob(x + (i ? Math.cos(i * 2.6) * r * 0.42 : 0), top + (i ? -0.12 * i : 0.05), z + (i ? Math.sin(i * 2.6) * r * 0.42 : 0), r * 0.72, r * 0.7, r * 0.72, p, x * 9 + i, 0.22);
    if (!a.lite) for (let i = 0; i < 10; i++) { const g = 0.75 + rnd() * 0.45; a.leaf(x, top + (rnd() - 0.5) * r * 0.6, z, i * 0.63, r * 1.12, 0.1, 0.06, 0.1 + rnd() * 0.08, a.flat(rgb(74 * g, 116 * g, 50 * g), light)); }
  }
}

// ---------- kitchens and bathrooms ----------

/** Pan and cistern, 0.42 wide and 0.66 deep, cistern at z = 0 (about 170). */
export function toilet(a: Shape, china: Paint) {
  a.lathe(0.21, 0.42, [[0.12, 0], [0.105, 0.12], [0.14, 0.24], [0.185, 0.36], [0.19, 0.39]], china, 10, 1, 1.22); a.lathe(0.21, 0.42, [[0.19, 0.39], [0.2, 0.41], [0.19, 0.43], [0.125, 0.43], [0.1, 0.36], [0, 0.32]], [china, china, china, china, a.flat(0x9ab0b4)], 10, 1, 1.22);
  a.block(0.09, 0, 0.1, 0.33, 0.36, 0.3, china); a.block(0.01, 0.4, 0, 0.41, 0.78, 0.17, china, china, 0.02); a.block(0, 0.78, -0.005, 0.42, 0.815, 0.185, china, china, 0.012); a.tube(0.33, 0.7, 0.17, 0.33, 0.7, 0.2, 0.014, a.flat(CHROME), 0.014, 5, true); a.at(0.03, 0.43, 0.165).block(0, 0, 0, 0.36, 0.36, 0.028, china, china, 0.02);
}
/** A pedestal basin w wide with taps (about 140). */
export function basin(a: Shape, w: number, d: number, china: Paint) {
  const x = w / 2, z = d * 0.52, c = a.flat(CHROME); a.lathe(x, z * 0.8, [[0.11, 0], [0.075, 0.1], [0.07, 0.55], [0.12, 0.68]], china, 8); a.lathe(x, z, [[0.1, 0.64], [w * 0.42, 0.78], [w * 0.5, 0.83], [w * 0.48, 0.85], [w * 0.36, 0.84], [w * 0.24, 0.74], [0, 0.72]], [china, china, china, china, china, a.flat(0xc4d0d2)], 12, 1, (d * 0.5) / (w * 0.5));
  a.tube(x, 0.83, 0.05, x, 0.94, 0.05, 0.014, c, 0.012, 5); a.tube(x, 0.94, 0.05, x, 0.91, 0.17, 0.012, c, 0.01, 5); for (const e of [-0.09, 0.09]) a.tube(x + e, 0.83, 0.05, x + e, 0.89, 0.05, 0.016, c, 0.022, 5, true);
}
/** A rolled-edge bath, 1.6 by 0.72 (about 90). */
export function bath(a: Shape, w: number, d: number, china: Paint) {
  const water = a.flat(0x9fc4cc), t = 0.07; a.box(0.02, 0, 0.02, w - 0.02, 0.53, d - 0.02, china); a.block(0, 0.52, 0, w, 0.57, t, china, china, 0.02); a.block(0, 0.52, d - t, w, 0.57, d, china, china, 0.02); a.block(0, 0.52, t, t, 0.57, d - t, china, china, 0.02); a.block(w - t, 0.52, t, w, 0.57, d - t, china, china, 0.02);
  a.quad([t, 0.535, d - t], [w - t, 0.535, d - t], [w - t, 0.535, t], [t, 0.535, t], water); const c = a.flat(CHROME); a.tube(w / 2, 0.57, 0.04, w / 2, 0.72, 0.04, 0.016, c, 0.014, 5); a.tube(w / 2, 0.72, 0.04, w / 2, 0.69, 0.18, 0.014, c, 0.014, 5); for (const e of [-0.12, 0.12]) a.tube(w / 2 + e, 0.57, 0.04, w / 2 + e, 0.65, 0.04, 0.018, c, 0.026, 6, true);
}
/** A two-door fridge, w wide and 0.64 deep (about 90). */
export function fridge(a: Shape, w: number, h: number, color: number) { holds(a, 'fridge', w / 2, h * 0.6, 0.66);
  const c = a.tex('steel', color, 1.4), k = a.flat(CHROME), s = h * 0.66; a.block(0, 0.05, 0, w, h, 0.58, c, c, 0.02); a.box(0.03, 0, 0.05, w - 0.03, 0.06, 0.54, a.flat(DARK)); front(a, 0.004, 0.07, w - 0.004, s - 0.006, 0.58, 0.055, c); front(a, 0.004, s + 0.006, w - 0.004, h - 0.006, 0.58, 0.055, c);
  for (const [p, q] of [[s - 0.42, s - 0.06], [s + 0.05, s + 0.28]]) { a.tube(0.07, p, 0.675, 0.07, q, 0.675, 0.012, k, 0.012, 5); for (const y of [p + 0.02, q - 0.02]) a.tube(0.07, y, 0.63, 0.07, y, 0.675, 0.009, k, 0.009, 4); }
}
/** A cooker w wide, 0.9 high and 0.6 deep, with rings, dials and a glass door (about 170). */
export function stove(a: Shape, w: number, color: number, lit = false) {
  const c = a.tex('steel', color, 1.2), d = a.flat(0x18191b), k = a.flat(CHROME); a.block(0, 0.02, 0, w, 0.9, 0.58, c, d, 0.012); front(a, 0.02, 0.14, w - 0.02, 0.7, 0.58, 0.03, c); a.face(0.08, 0.27, w - 0.08, 0.57, 0.613, a.flat(lit ? 0xffa040 : 0x15171a, lit ? 1 : a.glow)); a.tube(0.06, 0.655, 0.645, w - 0.06, 0.655, 0.645, 0.011, k, 0.011, 5);
  for (let i = 0; i < 4; i++) a.tube(w * (0.17 + i * 0.22), 0.79, 0.58, w * (0.17 + i * 0.22), 0.79, 0.61, 0.022, d, 0.018, 6, true); for (const x of [0.27, 0.73]) for (const z of [0.16, 0.43]) a.lathe(w * x, z, [[0.09, 0.9], [0.088, 0.915], [0.06, 0.915], [0.055, 0.905], [0, 0.905]], [d, a.flat(0x3a3c40), d, a.flat(0x2a2b2e)], 9); a.box(0, 0.9, 0, w, 1.0, 0.03, c);
}
export function pot(a: Shape, x: number, y: number, z: number, color: number, r = 0.11) { const c = a.flat(color); a.lathe(x, z, [[r * 0.94, y], [r, y + 0.02], [r, y + 0.12], [r * 1.04, y + 0.125], [r * 0.7, y + 0.15], [0, y + 0.155]], c, 10); a.lathe(x, z, [[0.012, y + 0.15], [0.02, y + 0.175], [0, y + 0.18]], a.flat(DARK), 5); for (const e of [-1, 1]) a.tube(x + e * r, y + 0.09, z, x + e * (r + 0.045), y + 0.09, z, 0.01, a.flat(DARK), 0.01, 4); }
export function microwave(a: Shape, x: number, y: number, z: number, color = 0xdcdcd6) { const c = a.flat(color); a.block(x, y, z, x + 0.48, y + 0.28, z + 0.34, c, c, 0.012); a.face(x + 0.025, y + 0.03, x + 0.345, y + 0.25, z + 0.344, a.flat(0x17191c)); a.tube(x + 0.36, y + 0.04, z + 0.36, x + 0.36, y + 0.24, z + 0.36, 0.008, a.flat(CHROME), 0.008, 4); a.face(x + 0.385, y + 0.2, x + 0.46, y + 0.24, z + 0.344, a.flat(0x40d090, 1)); a.face(x + 0.385, y + 0.05, x + 0.46, y + 0.18, z + 0.344, a.tex('keys', 0xb0b0b0)); }
/** A tall tap for a sink or a counter. */
export function tap(a: Shape, x: number, y: number, z: number) { const c = a.flat(CHROME); a.tube(x, y, z, x, y + 0.22, z, 0.014, c, 0.011, 5); a.tube(x, y + 0.22, z, x, y + 0.24, z + 0.08, 0.011, c, 0.011, 5); a.tube(x, y + 0.24, z + 0.08, x, y + 0.16, z + 0.14, 0.011, c, 0.012, 5); }

// ---------- lights ----------

export function floorLamp(a: Shape, x: number, z: number, h: number, shadeColor: number, metal = 0x4a4038) { const m = a.flat(metal); a.lathe(x, z, [[0.14, 0], [0.135, 0.02], [0.02, 0.035]], m, 10); a.tube(x, 0.02, z, x, h - 0.12, z, 0.012, m, 0.012, 5); lampShade(a, x, h - 0.3, z, 0.18, 0.12, 0.27, shadeColor); }
export function deskLamp(a: Shape, x: number, y: number, z: number, shadeColor: number, base = 0x6a5038) { a.lathe(x, z, [[0.06, y], [0.05, y + 0.02], [0.045, y + 0.1], [0.012, y + 0.16], [0.01, y + 0.2]], a.flat(base), 8); lampShade(a, x, y + 0.18, z, 0.12, 0.075, 0.16, shadeColor); }
export function lampShade(a: Shape, x: number, y: number, z: number, r0: number, r1: number, h: number, color: number) { a.lathe(x, z, [[r1 * 0.7, y + h * 0.3], [r0 * 0.96, y], [r0, y], [r1, y + h], [r1 * 0.2, y + h - 0.01]], [a.flat(0xffffff, 1), a.flat(color, 1), a.flat(color, 1), a.flat(0xfff6dc, 1)], 10); }
/** A shade hung from the ceiling over something, with its flex. */
export function pendant(a: Shape, x: number, y: number, z: number, ceil: number, color: number, r = 0.2) { a.tube(x, y + 0.16, z, x, ceil, z, 0.008, a.flat(0x1c1c1e), 0.008, 4); a.lathe(x, z, [[0, y + 0.03], [r * 0.9, y + 0.012], [r, y], [r * 0.45, y + 0.13], [0.03, y + 0.18]], [a.flat(0xfff2cc, 1), a.flat(color), a.flat(color, Math.max(0.7, a.glow)), a.flat(color)], 12); }

// ---------- stores and plant rooms ----------

/** A steel drum, ribbed, with a rimmed lid (about 130). */
export function drum(a: Shape, x: number, z: number, color: number, h = 0.88, r = 0.28) { if (a.lite) { a.can(x, z, r, 0, h, a.tex('steel', color, 1), a.flat(shade(color, 0.7)), 7); return; } const p = a.tex('steel', color, 1), d = a.flat(shade(color, 0.7)); const y = [0, 0.3, 0.33, 0.36, 0.63, 0.66, 0.69, 1].map(k => k * h); a.lathe(x, z, [[r, y[0]], [r, y[1]], [r * 1.045, y[2]], [r, y[3]], [r, y[4]], [r * 1.045, y[5]], [r, y[6]], [r * 1.02, y[7]], [r * 0.95, y[7]], [r * 0.94, y[7] - 0.02], [0, y[7] - 0.02]], [p, p, p, p, p, p, p, p, d, d], 12); if (!a.lite) a.lathe(x + r * 0.5, z, [[0.035, y[7] - 0.02], [0.035, y[7]], [0, y[7]]], a.flat(0x8a8c90), 6); }
/** A wooden pallet, w by d (about 90). */
export function pallet(a: Shape, w: number, d: number, color = 0xd8c0a0) { const p = a.tex('grain', color, 0.9), n = a.lite ? 1 : 5; for (const x of [0, w / 2 - 0.045, w - 0.09]) a.box(x, 0, 0, x + 0.09, 0.105, d, p, p, false); if (n === 1) a.box(0, 0.105, 0, w, 0.13, d, p); else for (let i = 0; i < n; i++) { const z = (i * (d - 0.13)) / (n - 1); a.box(0, 0.105, z, w, 0.128, z + 0.13, p, p, false); } }
/** A cardboard box, slightly squashed, its flaps shut or standing open (24 to 50). */
export function carton(a: Shape, x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, tone = 0xffffff, open = false) {
  const p = a.tex('carton', tone); if (!open) { a.block(x0, y0, z0, x1, y1, z1, p, p, 0.01); return; }
  a.box(x0, y0, z0, x1, y1, z1, p, a.flat(0x3a2a1a)); const f = 0.12, q = a.flat(mix(tone, 0xb08c5c)); for (const [m, n, dx, dz] of [[[x0, z1], [x1, z1], 0, 1], [[x1, z0], [x0, z0], 0, -1], [[x1, z1], [x1, z0], 1, 0], [[x0, z0], [x0, z1], -1, 0]] as const) { const A = [m[0], y1, m[1]], B = [n[0], y1, n[1]], C = [n[0] + dx * f, y1 - f * 0.35, n[1] + dz * f], D = [m[0] + dx * f, y1 - f * 0.35, m[1] + dz * f]; a.quad(D, C, B, A, q); a.quad(A, B, C, D, q, 0.8); }
}
/** A fire extinguisher hanging with its base at y (about 90). */
export function extinguisher(a: Shape, x: number, y: number, z: number) { const c = a.flat(0xc02a20), k = a.flat(0x1e1e20); a.lathe(x, z, [[0.06, y], [0.065, y + 0.02], [0.065, y + 0.34], [0.045, y + 0.4], [0.02, y + 0.42], [0.02, y + 0.45]], c, 9); a.lathe(x, z, [[0.067, y + 0.14], [0.067, y + 0.28]], a.flat(0xf0ece0), 9); a.block(x - 0.02, y + 0.45, z - 0.02, x + 0.02, y + 0.48, z + 0.08, k); a.tube(x - 0.02, y + 0.44, z, x - 0.085, y + 0.3, z + 0.01, 0.01, k, 0.01, 4); a.tube(x - 0.085, y + 0.3, z + 0.01, x - 0.075, y + 0.08, z + 0.02, 0.01, k, 0.02, 4); }
/** A swing-top or open waste bin centred on x, z (about 50). */
export function bin(a: Shape, x: number, z: number, h: number, color: number, r = 0.17) { const c = a.tex('steel', color, 0.8), k = a.flat(0x121212); a.lathe(x, z, [[r * 0.85, 0], [r, h - 0.02], [r * 1.04, h], [r * 0.92, h], [r * 0.88, h - 0.1], [0, h - 0.1]], [c, c, c, k, k], 11); }
/** A gas-style column radiator, w wide (12 a rib). */
export function radiator(a: Shape, w: number, h: number, color = 0xe8e4d8, y = 0.1) { const c = a.flat(color), n = Math.max(3, Math.round(w / (a.lite ? 0.2 : 0.1))), s = w / n; for (let i = 0; i < n; i++) a.block(i * s + 0.008, y, 0.03, (i + 1) * s - 0.008, h, 0.14, c, c, 0.02); a.tube(0, y + 0.06, 0.085, w, y + 0.06, 0.085, 0.02, c, 0.02, 5); a.tube(w + 0.03, 0, 0.085, w + 0.03, y + 0.09, 0.085, 0.012, a.flat(0xa88050), 0.012, 4); }
/** A snack or drinks machine, 0.95 by 0.78 and 1.86 tall (about 110). */
export function vending(a: Shape, color: number, goods: Paint | null) {
  const c = a.tex('steel', color, 1.6), k = a.flat(0x141416); a.block(0, 0.06, 0, 0.95, 1.86, 0.74, c, c, 0.025); a.box(0.04, 0, 0.05, 0.91, 0.06, 0.7, k); front(a, 0.01, 0.07, 0.94, 1.85, 0.74, 0.04, c);
  if (goods) { a.face(0.06, 0.52, 0.67, 1.72, 0.783, k); a.face(0.085, 0.545, 0.645, 1.695, 0.787, goods); for (let i = 1; i < 4; i++) a.block(0.08, 0.545 + i * 0.287, 0.784, 0.65, 0.56 + i * 0.287, 0.796, a.flat(0x9a9ea2)); } else { a.face(0.06, 0.5, 0.67, 1.72, 0.784, a.flat(0xf6f0e0, 1)); disc(a, 0.365, 1.15, 0.788, 0.25, 0, 0.79, a.flat(color, 1), 16); a.face(0.12, 1.1, 0.61, 1.2, 0.795, a.flat(0xffffff, 1)); }
  a.face(0.72, 0.95, 0.89, 1.5, 0.784, k); a.face(0.74, 1.4, 0.87, 1.46, 0.788, a.flat(0x70e0a0, 1)); a.face(0.745, 1.14, 0.865, 1.36, 0.788, a.tex('keys', 0xe0e0e0)); a.block(0.76, 1.0, 0.784, 0.85, 1.05, 0.8, a.flat(CHROME)); a.block(0.09, 0.15, 0.78, 0.64, 0.4, 0.8, k); a.quad([0.12, 0.18, 0.803], [0.61, 0.18, 0.803], [0.61, 0.37, 0.79], [0.12, 0.37, 0.79], a.flat(0x33363a));
}
/** A water cooler with its bottle, 0.36 square (about 110). */
export function waterCooler(a: Shape) { const c = a.flat(0xe6e8e6), b = a.flat(0x7ab8e0); a.block(0, 0.02, 0, 0.34, 0.95, 0.34, c, c, 0.025); a.face(0.05, 0.55, 0.29, 0.85, 0.343, a.flat(0xb8bcbc)); for (const [x, q] of [[0.1, 0x3068c0], [0.24, 0xc03a30]]) a.tube(x, 0.78, 0.34, x, 0.76, 0.39, 0.014, a.flat(q), 0.012, 5, true); a.block(0.07, 0.56, 0.34, 0.27, 0.575, 0.41, a.flat(0x5a5e60)); a.lathe(0.17, 0.17, [[0.06, 0.95], [0.14, 1.03], [0.145, 1.1], [0.138, 1.12], [0.145, 1.14], [0.145, 1.25], [0.138, 1.27], [0.145, 1.29], [0.13, 1.37], [0, 1.38]], b, 10); }
/** A thing that hangs off a wall bracket or stands on the floor: rack of steel shelves, w by d by h, `n` shelves (about 100). */
export function shelving(a: Shape, w: number, d: number, h: number, n: number, color: number) { holds(a, 'rack', w / 2, h * 0.6, d); const m = a.tex('steel', color, 1); for (const x of [0.018, w - 0.018]) for (const z of [0.018, d - 0.018]) a.tube(x, 0, z, x, h, z, 0.018, m, 0.018, 4); for (let i = 0; i < n; i++) { const y = 0.08 + (i * (h - 0.1)) / Math.max(1, n - 1); a.box(0, y, 0, w, y + 0.03, d, m, m, true); } if (!a.lite) { a.tube(0.02, 0.1, 0.01, w - 0.02, h - 0.1, 0.01, 0.007, m, 0.007, 4); a.tube(w - 0.02, 0.1, 0.01, 0.02, h - 0.1, 0.01, 0.007, m, 0.007, 4); } }

// ---------- wheels ----------

/** An upright wheel in the x-y plane (across the width of a bicycle or a motorbike parked along x), or turned to roll along x. */
export function wheel(a: Shape, x: number, y: number, z: number, r: number, wide: number, tyre: Paint, hub: Paint, spokes = 0, n = 12) {
  if (a.lite) n = 7; const h = wide / 2, t = Math.min(r * 0.3, 0.07), P = (k: number, q: number, e: number) => [x + Math.cos(k) * q, y + Math.sin(k) * q, z + e];
  for (let i = 0; i < n; i++) { const s = (i / n) * TAU, e = ((i + 1) / n) * TAU, i0 = r - t; a.quad(P(e, r, h * 0.8), P(s, r, h * 0.8), P(s, r, -h * 0.8), P(e, r, -h * 0.8), tyre); a.quad(P(s, r, h * 0.8), P(e, r, h * 0.8), P(e, i0, h), P(s, i0, h), tyre, 1.2); a.quad(P(e, r, -h * 0.8), P(s, r, -h * 0.8), P(s, i0, -h), P(e, i0, -h), tyre, 1.2); if (spokes) a.quad(P(s, i0, -h * 0.6), P(s, i0, h * 0.6), P(e, i0, h * 0.6), P(e, i0, -h * 0.6), hub); }
  if (spokes) { for (let i = 0; i < spokes; i++) { const k = (i / spokes) * TAU; a.tube(x, y, z, x + Math.cos(k) * (r - t), y + Math.sin(k) * (r - t), z, 0.005, hub, 0.004, 3); } a.tube(x, y, z - h, x, y, z + h, r * 0.08, hub, r * 0.08, 6, true); }
  else for (const e of [1, -1]) { const b = e > 0 ? a : a.at(x * 2, 0, z * 2, Math.PI); disc(b, x, y, e > 0 ? z + h * 0.9 : z + h * 0.9, r - t, r * 0.2, z + h * 0.55, hub, n); if (!a.lite) disc(b, x, y, z + h * 0.6, r * 0.22, 0, z + h * 0.9, a.flat(0x3a3c40), 6); }
}
/** A bicycle standing along x, 1.6 long, its frame at z = 0.17 (about 260). */
export function bicycle(a: Shape, color: number) {
  const c = a.flat(color), k = a.flat(0x1c1c1e), s = a.flat(CHROME), z = 0.17, B = [0.32, 0.32], F = [1.28, 0.32], pedal = [0.7, 0.3], seat = [0.55, 0.78], head = [1.13, 0.82], n = 5; for (const [x, y] of [B, F]) wheel(a, x, y, z, 0.32, 0.04, k, s, a.lite ? 0 : 8, 14);
  const rod = (p: number[], q: number[], r = 0.016, m = c, dz = 0) => a.tube(p[0], p[1], z + dz, q[0], q[1], z + dz, r, m, r, n); rod(B, pedal, 0.01); rod(B, [0.58, 0.68], 0.01); rod(pedal, seat); rod([0.57, 0.7], [1.12, 0.74]); rod(pedal, [1.15, 0.66]); rod([1.17, 0.6], head, 0.018); rod(F, [1.17, 0.6], 0.013);
  a.cushion(0.42, 0.8, z - 0.07, 0.68, 0.86, z + 0.07, k, 0.03, 0.01); a.tube(1.12, 0.92, z - 0.26, 1.12, 0.92, z + 0.26, 0.012, s, 0.012, n); a.tube(head[0], head[1], z, 1.12, 0.92, z, 0.013, s, 0.013, n); for (const e of [-0.26, 0.2]) a.tube(1.12, 0.92, z + e, 1.12, 0.92, z + e + 0.07, 0.018, k, 0.018, n, true); disc(a, pedal[0], pedal[1], z + 0.03, 0.09, 0, z + 0.03, s, 10); a.tube(0.7, 0.3, z + 0.04, 0.78, 0.16, z + 0.05, 0.01, s, 0.01, 4); a.block(0.74, 0.14, z + 0.04, 0.83, 0.165, z + 0.13, k);
}
/** A motorbike along x, 2 long, centred on z = 0.36, facing +x (about 420). */
export function motorbike(a: Shape, color: number) {
  const c = a.flat(color), k = a.flat(0x18181a), s = a.flat(0xb4b8bc), z = 0.36, q = a.tex('fabric', 0x26262a, 0.4); wheel(a, 0.33, 0.32, z, 0.32, 0.15, k, s); wheel(a, 1.67, 0.32, z, 0.32, 0.12, k, s);
  a.blob(1.12, 0.78, z, 0.34, 0.16, 0.16, c, 3, 0.03, 10, 5); a.cushion(0.34, 0.68, z - 0.13, 0.92, 0.8, z + 0.13, q, 0.05, 0.02); a.taper([0.12, 0.62, 0.5, 0.74], z - 0.07, [0.12, 0.62, 0.5, 0.74], z + 0.07, c); a.block(0.74, 0.28, z - 0.15, 1.22, 0.62, z + 0.15, a.tex('steel', 0x8a8e92, 0.6), undefined, 0.03); for (let i = 0; i < 4; i++) a.block(0.86, 0.46 + i * 0.045, z - 0.19, 1.14, 0.475 + i * 0.045, z + 0.19, s);
  for (const e of [-0.08, 0.08]) { a.tube(1.67, 0.32, z + e, 1.42, 0.92, z + e, 0.022, s, 0.026, 6); a.tube(0.33, 0.32, z + e * 1.3, 0.55, 0.66, z + e * 1.3, 0.022, s, 0.022, 5); a.tube(0.33, 0.32, z + e * 1.2, 0.85, 0.36, z + e * 1.2, 0.022, k, 0.022, 4); }
  a.tube(1.14, 0.44, z + 0.17, 0.95, 0.24, z + 0.2, 0.028, s, 0.028, 6); a.tube(0.95, 0.24, z + 0.2, 0.2, 0.3, z + 0.21, 0.032, s, 0.042, 7, true); a.tube(1.38, 1.0, z - 0.34, 1.38, 1.0, z + 0.34, 0.016, k, 0.016, 5); a.tube(1.42, 0.9, z, 1.38, 1.0, z, 0.024, k, 0.02, 5); a.tube(1.42, 0.86, z, 1.58, 0.86, z, 0.05, k, 0.095, 9); disc(a.at(1.58, 0, z, Math.PI / 2), 0, 0.86, 0, 0.092, 0, 0.02, a.flat(0xf4ecd0, 1), 9); a.at(0.1, 0.66, z, -Math.PI / 2).block(-0.05, 0, 0, 0.05, 0.07, 0.04, a.flat(0xd02a20, 0.9));
}

// ---------- colour ----------

export const rgb = (r: number, g: number, b: number) => (Math.min(255, Math.round(r)) << 16) | (Math.min(255, Math.round(g)) << 8) | Math.min(255, Math.round(b));
/** A colour made darker or lighter. */
export const shade = (c: number, k: number) => rgb(((c >> 16) & 255) * k, ((c >> 8) & 255) * k, (c & 255) * k);
export const mix = (a: number, b: number) => rgb((((a >> 16) & 255) * ((b >> 16) & 255)) / 255, (((a >> 8) & 255) * ((b >> 8) & 255)) / 255, ((a & 255) * (b & 255)) / 255);


// ---------- bars, clubs and games ----------

/** A small light on a table. */
export function candle(a: Shape, x: number, y: number, z: number, color = 0xe8a050) { a.lathe(x, z, [[0.03, y], [0.042, y + 0.05], [0.036, y + 0.09], [0, y + 0.07]], [a.flat(color, 1), a.flat(color, 1), a.flat(0xfff0b0, 1)], 7); }
/** A chrome and timber jukebox with a glowing arch, 0.9 by 0.55 (about 190). */
export function jukebox(a: Shape, covers: Paint, glow = 0xf0a050) {
  const w = a.tex('grain', 0xa05a40, 0.9), k = a.flat(CHROME), n = a.lite ? 6 : 10, r = 0.42; a.block(0.03, 0.05, 0, 0.87, 1.05, 0.5, w, w, 0.02); a.box(0.06, 0, 0.04, 0.84, 0.05, 0.46, a.flat(DARK));
  const P = (q: number, i: number, z: number) => [0.45 + Math.cos((i / n) * Math.PI) * q, 1.05 + Math.sin((i / n) * Math.PI) * q, z];
  for (let i = 0; i < n; i++) { a.quad(P(r, i, 0.5), P(r, i, 0), P(r, i + 1, 0), P(r, i + 1, 0.5), w); a.quad(P(r, i, 0.5), P(r, i + 1, 0.5), P(r - 0.05, i + 1, 0.53), P(r - 0.05, i, 0.53), k); a.quad(P(r - 0.05, i, 0.53), P(r - 0.05, i + 1, 0.53), P(r - 0.13, i + 1, 0.53), P(r - 0.13, i, 0.53), a.flat(i % 4 < 2 ? glow : 0x60e0c0, 1)); a.quad(P(r - 0.13, i, 0.52), P(r - 0.13, i + 1, 0.52), P(0, i, 0.52), P(0, i, 0.52), a.flat(0x3a2014, 1)); }
  a.face(0.14, 0.78, 0.76, 1.05, 0.505, covers); a.face(0.14, 0.12, 0.76, 0.6, 0.505, a.tex('grille', 0xc89048)); for (const x of [0.08, 0.82]) a.tube(x, 0.1, 0.51, x, 1.05, 0.51, 0.03, a.flat(0x60e0c0, 1), 0.03, 6); a.block(0.1, 0.64, 0.49, 0.8, 0.72, 0.57, k, k, 0.02);
}
/** An upright arcade cabinet, 0.72 by 0.8: side panels cut to shape, sloping screen, stick and buttons (about 110). */
export function arcade(a: Shape, color: number, screen: number, marquee: number, rnd: () => number) {
  const c = a.flat(color), d = a.flat(0x141418), w = 0.72, side = [[0, 0], [0.62, 0], [0.62, 0.82], [0.78, 0.9], [0.74, 1.02], [0.46, 1.12], [0.38, 1.55], [0.56, 1.62], [0.52, 1.86], [0, 1.86]];
  for (const [x, f] of [[0, 1], [w, -1]] as const) for (const [i, j, k, l] of [[0, 1, 2, 9], [9, 2, 5, 6], [2, 3, 4, 5], [9, 6, 7, 8]]) { const q = [i, j, k, l].map(n => [x, side[n][1], side[n][0]]); if (f > 0) a.quad(q[0], q[1], q[2], q[3], c); else a.quad(q[3], q[2], q[1], q[0], c); }
  const strip = (i: number, j: number, p: Paint, e = 0) => a.quad([e, side[i][1], side[i][0]], [w - e, side[i][1], side[i][0]], [w - e, side[j][1], side[j][0]], [e, side[j][1], side[j][0]], p); strip(1, 2, d); strip(2, 3, c); strip(3, 4, c); strip(4, 5, a.flat(0x24242a)); strip(5, 6, d); strip(6, 7, c); strip(7, 8, a.flat(marquee, 1)); strip(8, 9, c);
  a.quad([0.08, 1.16, 0.459], [w - 0.08, 1.16, 0.459], [w - 0.08, 1.52, 0.393], [0.08, 1.52, 0.393], a.flat(screen, 1)); for (let i = 0; i < 4; i++) { const x = 0.13 + rnd() * 0.4, y = 1.2 + rnd() * 0.24, z = 0.462 - (y - 1.16) * 0.183; a.quad([x, y, z], [x + 0.07, y, z], [x + 0.07, y + 0.05, z - 0.009], [x, y + 0.05, z - 0.009], a.flat([0xff5050, 0x60ff80, 0xffe050, 0x60c0ff][i], 1)); }
  a.tube(0.2, 1.04, 0.62, 0.2, 1.13, 0.63, 0.008, a.flat(CHROME), 0.008, 4); a.blob(0.2, 1.145, 0.63, 0.024, 0.024, 0.024, a.flat(0xd02828), 1, 0, 6, 4); if (!a.lite) for (let i = 0; i < 4; i++) { const x = 0.38 + (i % 2) * 0.09, z = 0.56 + (i >> 1) * 0.08, y = 1.02 + (0.74 - z) * 0.36; a.lathe(x, z, [[0.022, y], [0.022, y + 0.016], [0, y + 0.018]], a.flat([0xe8c030, 0xd83030, 0x3080d0, 0xf0f0f0][i]), 6); }
  a.block(0.24, 0.25, 0.61, 0.48, 0.55, 0.63, a.flat(0x3a3c40)); for (const x of [0.29, 0.39]) a.face(x, 0.44, x + 0.04, 0.5, 0.634, a.flat(0xff6030, 1));
}
/** A pool table, w by d, with rails, pockets, balls, a cue and the lamp over it (about 420). */
export function poolTable(a: Shape, w: number, d: number, wood: number, felt: number, ceil: number, rnd: () => number) {
  const p = a.tex('grain', wood, 1), g = a.tex('fabric', felt, 0.8), k = a.flat(0x101010), r = 0.1; a.block(0.03, 0.56, 0.03, w - 0.03, 0.78, d - 0.03, p); a.quad([r, 0.8, d - r], [w - r, 0.8, d - r], [w - r, 0.8, r], [r, 0.8, r], g, 0.95);
  for (const [x0, z0, x1, z1] of [[0, 0, w, r], [0, d - r, w, d], [0, r, r, d - r], [w - r, r, w, d - r]]) a.block(x0, 0.76, z0, x1, 0.86, z1, p, p, 0.02); for (const [x0, z0, x1, z1] of [[r, r, w - r, r + 0.03], [r, d - r - 0.03, w - r, d - r]]) a.box(x0, 0.8, z0, x1, 0.835, z1, g, g, false);
  for (const x of [0.08, w / 2, w - 0.08]) for (const z of [0.07, d - 0.07]) a.lathe(x, z, [[0.062, 0.862], [0, 0.862]], k, 8); for (const x of [0.2, w - 0.2]) for (const z of [0.2, d - 0.2]) a.lathe(x, z, [[0.05, 0], [0.04, 0.05], [0.075, 0.16], [0.05, 0.3], [0.08, 0.56]], p, 7);
  for (let i = 0; i < (a.lite ? 3 : 7); i++) a.blob(0.25 + rnd() * (w - 0.5), 0.828, 0.22 + rnd() * (d - 0.44), 0.028, 0.028, 0.028, a.flat([0xf4f0e4, 0xd83a30, 0xe8b830, 0x3050a0, 0x181818, 0x2a7a48, 0xd87028][i]), 1, 0, 6, 4); a.tube(0.5, 0.868, 0.02, 1.7, 0.88, d * 0.45, 0.012, a.tex('grain', 0xe8c890, 0.5), 0.006, 5);
  for (const x of [w * 0.3, w * 0.7]) pendant(a, x, ceil - 0.95, d / 2, ceil, 0x2f6a48, 0.24);
}
/** A drum kit about 1.4 by 1.2, its bass drum to the front (about 330). */
export function drumKit(a: Shape, color: number) {
  const c = a.flat(color), h = a.flat(0xf0ece0), s = a.flat(CHROME), y = a.flat(0xd8b850), n = a.lite ? 8 : 14; a.tube(0.7, 0.3, 0.55, 0.7, 0.3, 0.98, 0.29, c, 0.29, n); disc(a, 0.7, 0.3, 0.99, 0.31, 0.27, 0.99, s, n); disc(a, 0.7, 0.3, 0.98, 0.28, 0, 0.98, h, n); disc(a.at(1.4, 0, 1.1, Math.PI), 0.7, 0.3, 0.55, 0.28, 0, 0.55, h, n);
  for (const [x, z, r, y0, y1] of [[0.2, 0.62, 0.21, 0.3, 0.68], [1.2, 0.5, 0.18, 0.55, 0.72], [0.52, 0.72, 0.14, 0.72, 0.94], [0.88, 0.72, 0.15, 0.7, 0.94]]) { a.lathe(x, z, [[r, y0], [r, y1 - 0.02], [r + 0.012, y1 - 0.02], [r + 0.012, y1], [r - 0.005, y1], [0, y1 - 0.01]], [c, s, s, s, h], n - 3); if (y0 < 0.6) for (const e of [0, 2.1, 4.2]) a.tube(x, y0 + 0.05, z, x + Math.cos(e) * r, 0, z + Math.sin(e) * r, 0.009, s, 0.009, 4); }
  for (const [x, z, t] of [[0.12, 1.0, 1.05], [1.28, 0.95, 1.18]]) { a.tube(x, 0, z, x, t, z, 0.011, s, 0.011, 4); a.lathe(x, z, [[0, t - 0.005], [0.22, t - 0.012], [0.05, t + 0.012], [0, t + 0.03]], y, n - 2); } stool(a, 0.7, 0.2, 0.5, 0x24242a, 0.15);
}
/** A guitar amplifier: head on a cabinet of four speakers, 0.74 wide (about 110). */
export function amp(a: Shape, x: number, y: number, z: number, w = 0.74) { const b = a.tex('fabric', 0x1c1c20, 0.6), g = a.tex('fabric', 0x54504a, 0.3), h = w * 0.98, q = z + 0.36; a.block(x, y, z, x + w, y + h, q, b, b, 0.02); a.face(x + 0.05, y + 0.05, x + w - 0.05, y + h - 0.05, q + 0.004, g); if (!a.lite) for (const i of [0.27, 0.73]) for (const j of [0.28, 0.72]) disc(a, x + w * i, y + h * j, q + 0.008, w * 0.19, 0, q + 0.006, a.flat(0x38352f), 9); a.block(x + 0.03, y + h, z + 0.04, x + w - 0.03, y + h + 0.24, q - 0.04, b, b, 0.02); a.face(x + 0.07, y + h + 0.13, x + w - 0.07, y + h + 0.2, q - 0.035, a.flat(0xc8b070)); for (let i = 0; i < (a.lite ? 0 : 5); i++) a.tube(x + 0.14 + i * (w - 0.28) / 4, y + h + 0.165, q - 0.035, x + 0.14 + i * (w - 0.28) / 4, y + h + 0.165, q - 0.01, 0.014, a.flat(DARK), 0.012, 5, true); }
/** A microphone on a stand with a round base (about 70). */
export function microphone(a: Shape, x: number, y: number, z: number) { const s = a.flat(CHROME); a.lathe(x, z, [[0.14, y], [0.13, y + 0.02], [0.02, y + 0.03]], a.flat(DARK), 10); a.tube(x, y, z, x, y + 1.42, z, 0.011, s, 0.009, 5); a.tube(x, y + 1.42, z, x, y + 1.52, z - 0.07, 0.015, a.flat(DARK), 0.02, 6); a.blob(x, y + 1.55, z - 0.09, 0.032, 0.038, 0.032, s, 1, 0, 7, 4); }
/** An upright piano, 1.4 by 0.62, keys to the front (about 110). */
export function uprightPiano(a: Shape, color = 0x18141a) { const c = a.flat(color); a.block(0, 0, 0, 1.4, 1.2, 0.32, c, c, 0.015); a.block(0, 0.62, 0.3, 1.4, 0.7, 0.6, c, c, 0.012); keys(a, 0.07, 0.702, 0.4, 1.26); for (const x of [0.04, 1.36]) { a.block(x - 0.04, 0.6, 0.3, x + 0.04, 0.82, 0.62, c); a.tube(x, 0, 0.55, x, 0.62, 0.55, 0.025, c, 0.035, 6); } a.quad([0.4, 0.86, 0.38], [1, 0.86, 0.38], [1, 1.12, 0.33], [0.4, 1.12, 0.33], a.flat(0xf0ece0)); }
function keys(a: Shape, x: number, y: number, z: number, w: number) { a.box(x, y, z, x + w, y + 0.02, z + 0.17, a.flat(0xf4f0e4), undefined, false); const n = a.lite ? 7 : 18, k = a.flat(0x141416); for (let i = 0; i < n; i++) if (i % 7 !== 2 && i % 7 !== 6) a.box(x + ((i + 0.72) * w) / n, y + 0.02, z, x + ((i + 1.22) * w) / n, y + 0.034, z + 0.1, k, k, false); }
/** A grand piano, 1.5 wide and 1.9 long, keys at z = 0, its lid up (about 200). */
export function grandPiano(a: Shape, color = 0x16161a) {
  const c = a.flat(color), pts = [[0, 0.22], [1.5, 0.22], [1.5, 0.9], [1.42, 1.2], [1.15, 1.45], [0.9, 1.7], [0.62, 1.88], [0.3, 1.9], [0.06, 1.75], [0, 1.4]], y0 = 0.66, y1 = 0.98, m = [0.55, 0.95];
  pts.forEach((p, i) => { const q = pts[(i + 1) % pts.length]; a.quad([q[0], y0, q[1]], [p[0], y0, p[1]], [p[0], y1, p[1]], [q[0], y1, q[1]], c); a.quad([p[0], y1, p[1]], [p[0], y1, p[1]], [m[0], y1 - 0.02, m[1]], [q[0], y1, q[1]], a.flat(0xa87838)); a.quad([q[0], y0, q[1]], [q[0], y0, q[1]], [m[0], y0, m[1]], [p[0], y0, p[1]], c); if (i > 1) { const L = (v: number[]) => [v[0] * 0.8, y1 + 0.03 + v[0] * 0.62, v[1]]; a.quad(L(p), L(p), L(m), L(q), c); a.quad(L(q), L(q), L(m), L(p), c); } });
  a.block(0, 0.66, 0, 1.5, 0.74, 0.24, c, c, 0.012); keys(a, 0.1, 0.742, 0.04, 1.3); a.tube(1.2, y1, 0.7, 0.95, y1 + 0.6, 0.7, 0.01, c, 0.01, 4); a.quad([0.45, 1.0, 0.3], [1.05, 1.0, 0.3], [1.05, 1.24, 0.38], [0.45, 1.24, 0.38], a.flat(0xf0ece0)); for (const [x, z] of [[0.12, 0.35], [1.38, 0.35], [0.5, 1.65]]) a.lathe(x, z, [[0.04, 0], [0.035, 0.05], [0.055, 0.3], [0.075, 0.66]], c, 7);
}

// ---------- shops, offices and workshops ----------

/** Two-sided shop shelving. Match the painted rows to the metal lips. */
export function gondola(a: Shape, w: number, d: number, h: number, goods: Paint, rows = 4, metal = 0xc8c4b8) {
  const m = a.tex('steel', metal, 1), e = 0.055;
  const stock = { ...goods, scale: h - 0.14 };
  // The end posts and cap close the stock panel. Only its two fronts show.
  a.face(0.02, 0.12, w - 0.02, h - 0.02, d - e, stock);
  a.face(w - 0.02, 0.12, 0.02, h - 0.02, e, stock);
  a.block(0, 0, 0.02, w, 0.12, d - 0.02, a.flat(shade(metal, 0.45)), m, 0.008);
  a.block(-0.01, h - 0.035, 0, w + 0.01, h, d, m, m, 0.008);
  for (let i = 1; i < rows; i++) {
    const y = 0.12 + (i * (h - 0.14)) / rows;
    for (const z of [0, d - e]) a.box(0, y - 0.022, z, w, y + 0.012, z + e, m, m, true);
  }
  for (const x of [-0.01, w - 0.02]) a.box(x, 0.12, 0.01, x + 0.03, h - 0.03, d - 0.01, m, m, false);
}
/** A glazed counter: plinth, lit goods, glass edges in metal (about 60). */
export function showcase(a: Shape, w: number, d: number, goods: Paint, metal = 0xb8bcc0) {
  const m = a.flat(metal), k = a.flat(0x3a3a40); a.block(0, 0, 0, w, 0.42, d, a.tex('grain', 0x5a4a44, 1), k, 0.01); a.box(0.03, 0.42, 0.03, w - 0.03, 0.96, d - 0.03, { ...goods, scale: undefined, glow: 1 }, a.flat(0xc4dce4), false); a.box(0, 0.665, 0.01, w, 0.68, d - 0.01, a.flat(0xe0f0f4, 1), undefined, true);
  a.block(-0.01, 0.955, -0.01, w + 0.01, 0.99, d + 0.01, m, a.flat(0xb8d4dc), 0.01); for (const x of [0.012, w - 0.012]) for (const z of [0.012, d - 0.012]) a.tube(x, 0.42, z, x, 0.96, z, 0.012, m, 0.012, 4); a.face(0.04, 0.925, w - 0.04, 0.945, d - 0.02, a.flat(0xffffff, 1));
}
/** An open crate of round fruit with its front leaning (about 90). */
export function produce(a: Shape, x: number, y: number, z: number, w: number, d: number, color: number, rnd: () => number) {
  const c = a.tex('crate', 0xe8d8b8, 0.6); a.box(x, y, z, x + w, y + 0.2, z + d, c, a.flat(shade(color, 0.45)), y > 0.1); const nx = Math.max(2, Math.round(w / 0.13)), nz = Math.max(2, Math.round(d / 0.13)), r = Math.min(w / nx, d / nz) * 0.54;
  for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) { const k = 0.82 + rnd() * 0.32, X = x + ((i + 0.5) * w) / nx + (rnd() - 0.5) * 0.02, Z = z + ((j + 0.5) * d) / nz, Y = y + 0.19 + rnd() * 0.02, p = a.flat(shade(color, k)); if (a.lite) a.lathe(X, Z, [[r, Y], [0, Y + r]], p, 4); else a.lathe(X, Z, [[r, Y], [r * 0.74, Y + r * 0.68], [0, Y + r]], p, 5); }
}
/** A shirt, jacket or coat on a hanger, seen from the front of a rail that runs along x (12). */
export function garment(a: Shape, x: number, top: number, z: number, h: number, color: number, thick = 0.05) {
  const p = a.tex('fabric', color, 0.35), w = 0.23, y = top - h, t = thick / 2, body = [[-w * 0.95, y], [w * 0.95, y], [w * 0.72, top - 0.09], [0.05, top - 0.01], [-0.05, top - 0.01], [-w * 0.72, top - 0.09]];
  for (const f of [1, -1]) { const q = body.map(([dz, py]) => [x + t * f * (py > top - 0.05 ? 0.2 : 1), py, z - dz * f]); a.quad(q[0], q[1], q[2], q[5], p); a.quad(q[5], q[2], q[3], q[4], p); } for (const f of [1, -1]) { const e = (py: number, dz: number, s: number) => [x + t * s, py, z + dz * f]; a.quad(e(y, w * 0.95, -f), e(y, w * 0.95, f), e(top - 0.09, w * 0.72, f), e(top - 0.09, w * 0.72, -f), p); }
}
/** A clothes rail w long, 0.5 deep, with separate garments (about 14 each). */
export function rail(a: Shape, w: number, h: number, colors: readonly number[], rnd: () => number, z = 0.25) {
  const s = a.flat(CHROME); for (const x of [0.03, w - 0.03]) { a.tube(x, 0, z, x, h, z, 0.014, s, 0.014, 6); a.tube(x, 0.03, z - 0.22, x, 0.03, z + 0.22, 0.014, s, 0.014, 5, true); } a.tube(0.03, h, z, w - 0.03, h, z, 0.014, s, 0.014, 6);
  const step = a.lite ? 0.16 : 0.085; let c = colors[0]; for (let x = 0.1; x < w - 0.08; x += step + rnd() * 0.02) { if (rnd() < 0.4) c = colors[Math.floor(rnd() * colors.length)]; if (rnd() < 0.08) { x += 0.12; continue; } garment(a, x, h - 0.02, z, 0.62 + (colors.indexOf(c) % 3) * 0.14, shade(c, 0.9 + rnd() * 0.2), step * 0.7); }
}
/** A stack of folded clothes or towels (24 a layer). */
export function folded(a: Shape, x: number, y: number, z: number, w: number, d: number, n: number, colors: readonly number[], rnd: () => number) { for (let i = 0; i < n; i++) { const e = rnd() * 0.02; a.block(x + e, y + i * 0.045, z, x + w - e, y + (i + 1) * 0.045, z + d - e, a.tex('fabric', colors[Math.floor(rnd() * colors.length)], 0.4), undefined, 0.014); } }
/** A hydraulic barber's chair centred in 0.8 by 0.8, facing the wall when turned (about 250). */
export function barberChair(a: Shape, color: number) {
  const p = a.tex('fabric', color, 0.4), s = a.flat(CHROME); a.lathe(0.4, 0.42, [[0.28, 0], [0.26, 0.04], [0.08, 0.07], [0.07, 0.36], [0.12, 0.42]], s, 12); a.cushion(0.12, 0.42, 0.14, 0.68, 0.58, 0.7, p, 0.05, 0.015); a.cushion(0.14, 0.62, 0.08, 0.66, 1.12, 0.2, p, 0.05, 0, 0.08); a.cushion(0.27, 1.15, 0.02, 0.53, 1.32, 0.12, p, 0.04, 0); a.tube(0.4, 1.05, 0.05, 0.4, 1.2, 0.04, 0.012, s, 0.012, 4);
  for (const x of [0.08, 0.72]) { a.tube(x, 0.46, 0.2, x, 0.7, 0.22, 0.014, s, 0.014, 4); a.tube(x, 0.46, 0.58, x, 0.7, 0.56, 0.014, s, 0.014, 4); a.cushion(x - 0.035, 0.69, 0.16, x + 0.035, 0.75, 0.62, p, 0.02, 0.004); } for (const x of [0.24, 0.56]) a.tube(x, 0.45, 0.66, x, 0.16, 0.86, 0.013, s, 0.013, 4); a.block(0.2, 0.13, 0.82, 0.6, 0.17, 0.94, s);
}
/** An office photocopier, 0.8 wide and 0.62 deep (about 120). */
export function copier(a: Shape) { const c = a.flat(0xd4d2ca), d = a.flat(0x54585e); a.block(0, 0.04, 0, 0.8, 0.86, 0.6, c, c, 0.02); a.box(0.03, 0, 0.03, 0.77, 0.04, 0.56, d); for (const y of [0.08, 0.26, 0.44]) { front(a, 0.03, y, 0.77, y + 0.165, 0.6, 0.018, c); a.face(0.3, y + 0.11, 0.5, y + 0.14, 0.62, d); } a.block(0, 0.86, 0.02, 0.8, 0.93, 0.56, d, d, 0.01); a.block(0.03, 0.93, 0.01, 0.66, 1.03, 0.52, c, c, 0.03); a.quad([0.62, 0.9, 0.66], [0.8, 0.9, 0.66], [0.8, 0.96, 0.54], [0.62, 0.96, 0.54], a.flat(0x80d8a0, 1)); a.block(-0.2, 0.66, 0.1, 0.02, 0.68, 0.44, d); papers(a, -0.18, 0.68, 0.11, 0.02, 0); }
/** A server or telephone cabinet with separate units and lights, w by d (18 a unit). */
export function serverRack(a: Shape, x: number, w: number, d: number, h: number, rnd: () => number, color = 0x24282c) {
  const c = a.tex('steel', color, 1), k = a.flat(shade(color, 0.6)), n = a.lite ? 5 : 9, s = (h - 0.16) / n; a.block(x, 0, 0, x + w, h, d - 0.03, c, c, 0.012); for (const e of [x, x + w - 0.035]) a.box(e, 0.05, d - 0.03, e + 0.035, h - 0.03, d, c, c, false); a.face(x + 0.035, 0.05, x + w - 0.035, h - 0.03, d - 0.028, k);
  for (let j = 0; j < n; j++) { const y = 0.08 + j * s, q = [0x3c4448, 0x505860, 0x30363a, 0x646c72][Math.floor(rnd() * 4)]; if (rnd() < 0.12) continue; if (a.lite) a.face(x + 0.045, y, x + w - 0.045, y + s - 0.02, d - 0.02, a.flat(q)); else front(a, x + 0.045, y, x + w - 0.045, y + s - 0.02, d - 0.028, 0.02, a.flat(q)); const m = 2 + Math.floor(rnd() * 3); for (let i = 0; i < m; i++) { const u = x + 0.08 + rnd() * (w - 0.24); a.face(u, y + s * 0.4, u + 0.02 + rnd() * 0.06, y + s * 0.4 + 0.022, d - 0.004, a.flat([0x50ff80, 0x50ff80, 0xffb030, 0x50b0ff][Math.floor(rnd() * 4)], 1)); } }
}
/** A counterbalance fork truck, 1.1 by 2.6 with its forks at the front (about 420). */
export function forklift(a: Shape, color: number) {
  const c = a.flat(color), d = a.flat(DARK), s = a.flat(0x8a8c90), side = a.at(1.1, 0, 0, -Math.PI / 2); a.block(0.08, 0.22, 0.02, 1.02, 0.86, 0.62, c, c, 0.06); a.block(0.08, 0.22, 0.6, 1.02, 0.5, 1.45, c, c, 0.03); a.loft([0.1, 1.15, 1, 1.45], 0.5, [0.16, 1.22, 0.94, 1.4], 0.98, c);
  for (const z of [0.32, 1.28]) for (const x of [0.12, 0.98]) wheel(side, z, z < 1 ? 0.22 : 0.27, x, z < 1 ? 0.22 : 0.27, 0.2, d, a.flat(0xc8c8c0), 0, 12); a.cushion(0.32, 0.6, 0.55, 0.78, 0.74, 0.98, d, 0.05, 0.01); a.cushion(0.34, 0.74, 0.48, 0.76, 1.16, 0.6, d, 0.05, 0, 0.03);
  a.tube(0.55, 0.95, 1.28, 0.55, 1.08, 1.12, 0.014, d, 0.014, 5); disc(a.at(0.55, 0, 1.12, Math.PI), 0, 1.09, 0, 0.13, 0.1, 0.01, d, 10); disc(a.at(0.55, 0, 1.12, 0), 0, 1.09, 0, 0.13, 0.1, 0.01, d, 10); for (const x of [0.13, 0.97]) { a.tube(x, 0.86, 0.12, x, 1.98, 0.24, 0.025, d, 0.025, 5); a.tube(x, 0.95, 1.4, x, 1.98, 1.2, 0.025, d, 0.025, 5); } for (let i = 0; i < 5; i++) a.box(0.11, 1.96, 0.22 + i * 0.24, 0.99, 2, 0.28 + i * 0.24, d, d, true); a.box(0.1, 1.96, 0.2, 0.15, 2.01, 1.24, d, d, true); a.box(0.95, 1.96, 0.2, 1, 2.01, 1.24, d, d, true);
  for (const x of [0.24, 0.76]) { a.block(x, 0.05, 1.5, x + 0.1, 2.15, 1.6, d, d); a.block(x - 0.02, 0.05, 1.64, x + 0.12, 0.62, 1.68, s); a.taper([x - 0.02, 0.05, x + 0.12, 0.1], 1.66, [x, 0.05, x + 0.1, 0.065], 2.58, s); } for (const y of [0.25, 0.55]) a.block(0.16, y, 1.6, 0.94, y + 0.09, 1.65, d); for (const y of [1, 2.05]) a.block(0.24, y, 1.51, 0.86, y + 0.08, 1.58, d); a.tube(0.55, 0.2, 1.55, 0.55, 1.6, 1.55, 0.035, s, 0.035, 6);
}
/** A horizontal pressure vessel along x with domed ends and bands, on saddles (about 130). */
export function vessel(a: Shape, x0: number, x1: number, y: number, z: number, r: number, p: Paint, floor = true) {
  const e = r * 0.28, n = 14; a.tube(x0 + e, y, z, x1 - e, y, z, r, p, r, n); for (const [x, t] of [[x1 - e, Math.PI / 2], [x0 + e, -Math.PI / 2]]) { const b = a.at(x, 0, z, t); disc(b, 0, y, 0, r, r * 0.6, e * 0.7, p, n); disc(b, 0, y, e * 0.7, r * 0.6, 0, e, p, n); }
  if (!a.lite) for (const t of [0.2, 0.8]) { const x = x0 + (x1 - x0) * t; a.tube(x - 0.03, y, z, x + 0.03, y, z, r * 1.025, a.flat(0x54585a), r * 1.025, n, false); } if (floor) for (const t of [0.22, 0.78]) { const x = x0 + (x1 - x0) * t; a.loft([x - 0.07, z - r * 0.8, x + 0.07, z + r * 0.8], 0, [x - 0.06, z - r * 0.72, x + 0.06, z + r * 0.72], y - r * 0.62, a.flat(0x3c3a38)); }
}
/** A valve with a hand wheel facing the front (about 40). */
export function valve(a: Shape, x: number, y: number, z: number, r = 0.08, color = 0xc03020) { const c = a.flat(color); disc(a, x, y, z + 0.05, r, r * 0.72, z + 0.05, c, 10); disc(a, x, y, z + 0.045, r, r * 0.72, z + 0.045, c, 10); a.tube(x, y, z, x, y, z + 0.06, 0.014, a.flat(0x8a8c90), 0.014, 5, true); a.tube(x - r * 0.85, y, z + 0.045, x + r * 0.85, y, z + 0.045, 0.009, c, 0.009, 4); a.tube(x, y - r * 0.85, z + 0.045, x, y + r * 0.85, z + 0.045, 0.009, c, 0.009, 4); }
/** A motor and pump on one shaft along x, 0.6 long (about 110). */
export function pump(a: Shape, x: number, y: number, z: number, color: number) { const c = a.flat(color), s = a.flat(0x9a9ea0); a.tube(x, y, z, x + 0.3, y, z, 0.13, c, 0.13, 10, true); if (!a.lite) for (let i = 0; i < 4; i++) a.tube(x + 0.05 + i * 0.06, y, z, x + 0.065 + i * 0.06, y, z, 0.15, c, 0.15, 10, true); a.tube(x + 0.3, y, z, x + 0.42, y, z, 0.04, s, 0.04, 6); a.tube(x + 0.42, y, z, x + 0.56, y, z, 0.17, c, 0.15, 12, true); a.block(x + 0.02, y - 0.2, z - 0.1, x + 0.28, y - 0.1, z + 0.1, a.flat(DARK)); a.tube(x + 0.49, y + 0.1, z, x + 0.49, y + 0.7, z, 0.05, s, 0.05, 7); }
/** A tied rubbish bag (about 60). */
export function bag(a: Shape, x: number, z: number, r: number, h: number, seed: number, color = 0x24262a) { const p = a.flat(color); a.blob(x, h * 0.44, z, r, h * 0.48, r, p, seed, 0.12, 9, 5); a.lathe(x, z, [[0.05, h * 0.84], [0.025, h * 0.92], [0.07, h * 1.06], [0, h]], p, 6); }
/** A full sack lying flat (56). */
export function sack(a: Shape, x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, color: number) { a.cushion(x0, y0, z0, x1, y1, z1, a.tex('fabric', color, 0.5), 0.09, 0.02); }
/** A two-wheeled bin with a hinged lid, 0.6 by 0.7 (about 110). */
export function wheelie(a: Shape, x: number, color: number, lid: number) { const c = a.flat(color), l = a.flat(lid); a.loft([x + 0.08, 0.12, x + 0.52, 0.56], 0.06, [x + 0.02, 0.05, x + 0.58, 0.66], 0.98, c); a.block(x, 0.96, 0.03, x + 0.6, 1.02, 0.7, l, l, 0.02); a.quad([x + 0.04, 1.02, 0.66], [x + 0.56, 1.02, 0.66], [x + 0.54, 1.09, 0.2], [x + 0.06, 1.09, 0.2], l); a.tube(x + 0.06, 1.0, 0.02, x + 0.54, 1.0, 0.02, 0.018, c, 0.018, 5); const s = a.at(x, 0, 0, Math.PI / 2); for (const e of [-0.06, -0.54]) wheel(s, -0.12, 0.1, -e, 0.1, 0.05, a.flat(0x18181a), a.flat(0x5a5c60), 0, 9); }
/** A platform trolley or a mop bucket on castors is four of these (18). */
export function castor(a: Shape, x: number, z: number, r = 0.05) { a.tube(x - 0.015, r, z, x + 0.015, r, z, r, a.flat(0x1c1c1e), r, 7, true); a.tube(x, r, z, x, r * 2 + 0.02, z, 0.012, a.flat(0x8a8c90), 0.012, 4); }
/** A yellow mop bucket with its wringer and mop, 0.42 square (about 130). */
export function mopBucket(a: Shape) { const y = a.flat(0xe0b428); a.loft([0.06, 0.09, 0.36, 0.4], 0.08, [0, 0.05, 0.42, 0.45], 0.4, y, a.flat(0x5c6860)); for (const x of [0.08, 0.34]) for (const z of [0.13, 0.37]) castor(a, x, z, 0.035); a.loft([0.06, 0.06, 0.36, 0.22], 0.36, [0.04, 0.03, 0.38, 0.24], 0.52, a.flat(0x3c70a8), a.flat(0x24282c)); a.tube(0.2, 0.25, 0.3, 0.3, 1.5, 0.08, 0.012, a.tex('grain', 0xd8b080, 0.6), 0.012, 5); a.blob(0.2, 0.36, 0.31, 0.1, 0.09, 0.08, a.flat(0xd0ccc0), 5, 0.3, 7, 4); }
/** An aluminium step ladder leaning at the wall, 0.5 wide (about 110). */
export function ladder(a: Shape, h = 2.2, color = 0xd0a040) { const p = a.flat(color); for (const x of [0.03, 0.47]) a.tube(x, 0, 0.3, x, h, 0.04, 0.02, p, 0.02, 4); for (let y = 0.25; y < h - 0.1; y += 0.3) { const z = 0.3 - (0.26 * y) / h; a.box(0.03, y - 0.015, z - 0.03, 0.47, y + 0.015, z + 0.03, p, p, true); } }
/** Tools hanging on a pegboard from x to x + w at height y (about 14 each). */
export function tools(a: Shape, x: number, y: number, w: number, rnd: () => number) { const s = a.flat(0x9a9ea2), n = Math.floor(w / 0.17); for (let i = 0; i < n; i++) { const X = x + 0.1 + i * 0.17, k = Math.floor(rnd() * 4), h = a.flat([0xc03028, 0xd0a030, 0x2c5c8c, 0x3a3c40][Math.floor(rnd() * 4)]), Y = y + rnd() * 0.12; if (k === 0) { a.box(X - 0.015, Y, 0.02, X + 0.015, Y + 0.24, 0.04, h, h, true); a.box(X - 0.055, Y + 0.24, 0.01, X + 0.055, Y + 0.285, 0.05, s, s, true); } else if (k === 1) { a.box(X - 0.012, Y, 0.015, X + 0.012, Y + 0.3, 0.03, s, s, true); a.box(X - 0.035, Y + 0.28, 0.012, X + 0.035, Y + 0.34, 0.032, s, s, true); } else if (k === 2) { a.tube(X, Y, 0.03, X, Y + 0.12, 0.03, 0.018, h, 0.016, 5, true); a.tube(X, Y + 0.12, 0.03, X, Y + 0.3, 0.03, 0.006, s, 0.006, 4); } else { a.box(X - 0.04, Y + 0.2, 0.015, X + 0.04, Y + 0.32, 0.035, h, h, true); a.quad([X - 0.03, Y - 0.05, 0.025], [X + 0.01, Y - 0.05, 0.025], [X + 0.035, Y + 0.2, 0.025], [X - 0.035, Y + 0.2, 0.025], s); } } }
/** A car or lorry tyre lying flat, y at its underside (about 70). */
export function tyre(a: Shape, x: number, y: number, z: number, r = 0.31, h = 0.19) { const p = a.flat(0x242428); a.lathe(x, z, [[r * 0.58, y + 0.02], [r * 0.9, y], [r, y + h * 0.25], [r, y + h * 0.75], [r * 0.9, y + h], [r * 0.58, y + h - 0.02], [r * 0.56, y + 0.05]], [p, p, a.flat(0x303034), p, p, a.flat(0x0c0c0e)], 13); }
/** A front-loading washing machine in 0.6 by 0.58 (about 110). */
export function washer(a: Shape, x = 0, w = 0.6, h = 0.85, d = 0.56, color = 0xe8e8e4) { const c = a.flat(color), k = a.flat(DARK), cx = x + w / 2, cy = h * 0.46, r = w * 0.33; a.block(x + 0.005, 0.02, 0, x + w - 0.005, h, d, c, c, 0.014); disc(a, cx, cy, d + 0.005, r, r * 0.78, d + 0.045, a.flat(CHROME), 14); disc(a, cx, cy, d + 0.04, r * 0.8, 0, d + 0.015, a.flat(0x34485a), 12); a.block(cx + r * 0.82, cy - 0.05, d + 0.03, cx + r * 1.06, cy + 0.05, d + 0.055, k); a.face(x + 0.04, h - 0.13, x + w - 0.04, h - 0.04, d + 0.004, a.flat(0xb0b4b8)); a.tube(x + w - 0.12, h - 0.085, d, x + w - 0.12, h - 0.085, d + 0.03, 0.03, k, 0.026, 7, true); a.face(x + 0.07, h - 0.11, x + 0.26, h - 0.06, d + 0.008, a.flat(0x40607a)); }
/** A tall cupboard with panelled doors and handles, w by h by d (about 80). */
export function wardrobe(a: Shape, w: number, h: number, d: number, wood: Paint, knob = 0xb89858) {
  holds(a, 'wardrobe', w / 2, Math.min(1.1, h * 0.7), d); const f: Paint = { ...wood, color: shade(wood.color ?? 0xffffff, 1.1) }; a.block(0, 0.05, 0, w, h - 0.03, d - 0.02, wood, wood, 0.006); a.box(0.02, 0, 0.02, w - 0.02, 0.05, d - 0.05, a.flat(0x1e1814)); a.block(-0.02, h - 0.03, 0, w + 0.02, h + 0.02, d + 0.02, wood, wood, 0.015); const n = w > 1.5 ? 3 : 2, s = w / n;
  for (let i = 0; i < n; i++) { const x = i * s + 0.012, e = x + s - 0.024; panelled(a, x, 0.07, e, h * 0.44, d - 0.02, 0.022, 0.07, f); panelled(a, x, h * 0.44 + 0.006, e, h - 0.05, d - 0.02, 0.022, 0.07, f); const X = i % 2 ? x + 0.035 : e - 0.035; a.tube(X, h * 0.4, d + 0.025, X, h * 0.4 + 0.12, d + 0.025, 0.008, a.flat(knob), 0.008, 4); }
}
/** One kitchen cupboard front with its panel and handle. `up` hangs the handle at the bottom, for wall units (22). */
export function cupboard(a: Shape, x0: number, y0: number, x1: number, y1: number, z: number, p: Paint, up = false, left = false) { if (!up) holds(a, 'cupboard', (x0 + x1) / 2, (y0 + y1) / 2, z); panelled(a, x0 + 0.004, y0, x1 - 0.004, y1, z, 0.02, Math.min(0.06, (x1 - x0) * 0.14), p); const q = z + 0.02; const X = left ? x0 + 0.035 : x1 - 0.035, y = up ? y0 + 0.04 : y1 - 0.16; a.box(X - 0.007, y, q, X + 0.007, y + 0.12, q + 0.02, a.flat(CHROME), undefined, true); }
/** Curtains: a panel with real folds, hung from y1 to y0 (4 a fold). */
export function curtain(a: Shape, x0: number, x1: number, y0: number, y1: number, z: number, p: Paint) { const w = x1 - x0, n = Math.max(4, Math.round(w / (a.lite ? 0.12 : 0.055))) & ~1; for (let i = 0; i < n; i++) { const A = x0 + (i * w) / n, B = x0 + ((i + 1) * w) / n, f = i % 2 ? [0.05, 0] : [0, 0.05], g = 1.35; a.quad([A, y0, z + f[0] * g], [B, y0, z + f[1] * g], [B, y1, z + f[1]], [A, y1, z + f[0]], { ...p, scale: undefined }, i % 2 ? 0.86 : 1.05); } }
/** A round glass-topped or slatted fan, seen from the front inside a cage (about 60). */
export function fan(a: Shape, x: number, y: number, z: number, r: number, color = 0x54585c) { disc(a, x, y, z + 0.05, r, r * 0.9, z + 0.06, a.flat(color), 14); disc(a, x, y, z + 0.004, r * 0.92, 0, z + 0.004, a.flat(0x14161a), 14); for (let i = 0; i < 5; i++) { const k = (i / 5) * TAU, c = Math.cos(k), s = Math.sin(k), c1 = Math.cos(k + 0.65), s1 = Math.sin(k + 0.65); a.quad([x, y, z + 0.02], [x + c * r * 0.86, y + s * r * 0.86, z + 0.012], [x + c1 * r * 0.86, y + s1 * r * 0.86, z + 0.045], [x, y, z + 0.03], a.flat(0x9a9ea2)); } disc(a, x, y, z + 0.05, r * 0.2, 0, z + 0.07, a.flat(color), 8); for (const q of [-0.45, 0, 0.45]) a.tube(x - r * Math.sqrt(1 - q * q), y + q * r, z + 0.062, x + r * Math.sqrt(1 - q * q), y + q * r, z + 0.062, 0.006, a.flat(color), 0.006, 3); }
