import type { FurnKind } from '../sim/data';
import type { Paint } from './mesh';
import type { Shape } from './shape';

// Alternative parts fit the same mounting points as the original commercial models.
type Variant = 1 | 3;

/** Surplus trestles and industrial pedestals. Leave the work surface and stock shelf at their original heights. */
export function workFrame(a: Shape, w: number, d: number, y: number, tier: Variant, top: Paint, shelf: boolean, desk = false) {
  const pro = tier === 3, edge = a.flat(pro ? 0xd6ab59 : 0x694e35);
  const frame = a.tex(pro ? 'steel' : 'grain', pro ? 0x2c3946 : 0xb08352, 0.65);
  const bottom = y - 0.06;
  a.block(0, bottom, 0, w, y, d, pro ? a.tex('steel', 0x445264, 1) : top, undefined, 0.018);
  if (pro) {
    for (const x of [0.037, w - 0.125]) {
      a.box(x - 0.02, 0, 0.025, x + 0.108, 0.066, d - 0.025, edge);
      a.loft([x, 0.076, x + 0.088, d - 0.125], 0.066, [x, 0.042, x + 0.088, d - 0.042], bottom, frame);
    }
    a.box(0.125, 0.097, 0.052, w - 0.125, bottom, 0.096, frame);
    a.box(0.024, bottom - 0.052, d - 0.075, w - 0.024, bottom, d - 0.016, edge);
    if (!a.lite) a.face(0.065, bottom - 0.04, w * 0.45, bottom - 0.015, d - 0.003, a.flat(0x46ded4, 0.85));
  } else {
    for (const x of [0.034, w - 0.106]) {
      for (const z of [0.021, d - 0.095]) {
        const inset = z < d / 2 ? 0.089 : -0.089;
        a.block(x, 0, z, x + 0.072, bottom, z + 0.074, frame, frame, 0.009, -inset);
      }
    }
    a.box(0.08, bottom - 0.083, d - 0.124, w - 0.08, bottom, d - 0.076, edge);
    if (!a.lite) for (const x of [0.065, w - 0.065]) a.tube(x, 0.145, 0.104, x, bottom, d - 0.122, 0.027, edge, 0.027, 4);
  }
  if (shelf && !desk) a.box(0.06, 0.2, 0.105, w - 0.06, 0.23, d - 0.105, frame);
}

/** Open patch racks versus enclosed hot-swap bays. The centre stays clear for the server monitor and node fans. */
export function rackFrame(a: Shape, w: number, d: number, h: number, tier: Variant, color: number, node: boolean) {
  const shell = a.tex('steel', color, 1), dark = a.flat(0x181e26);
  const pro = tier === 3, edge = a.flat(pro ? 0x597282 : 0xd2b982);
  const rows = pro ? 7 : 5;
  a.box(0, 0, 0, w, 0.089, d, dark);
  a.box(0, h - 0.115, 0, w, h, d, shell);
  for (const x of [0, w - 0.058]) {
    a.box(x, 0.089, pro ? 0.02 : d - 0.091, x + 0.058, h - 0.115, d, edge);
    if (!pro) a.box(x, 0.089, 0, x + 0.058, h - 0.115, 0.092, shell);
  }
  if (pro) a.box(0.058, 0.089, 0, w - 0.058, h - 0.115, d - 0.09, dark);
  const pitch = (h - 0.204) / rows;
  for (let i = 0; i < rows; i++) {
    const y = 0.089 + i * pitch;
    const z = pro ? d - 0.021 : d - 0.041;
    a.box(0.058, y, pro ? d - 0.104 : 0.076, w - 0.058, y + pitch * (pro ? 0.91 : 0.69), z, shell, undefined, !pro);
    a.face(0.083, y + 0.029, w - 0.126, y + pitch * 0.55, z + 0.014, a.tex('grille', pro ? 0x637889 : 0x473e32));
    a.face(w - 0.105, y + 0.04, w - 0.076, y + 0.069, z + 0.014, a.flat(pro ? 0x32f3dd : 0xff9234, 1));
    if (!a.lite && !pro && i % 2 === 0) a.box(0.099, y + 0.064, z - 0.01, 0.206, y + 0.111, z + 0.027, a.flat(0xf3dfab));
  }
  if (node) for (const y of [0.55, 1.05]) {
    a.box(0.058, y - 0.033, d - 0.078, w - 0.058, y + 0.033, d, dark);
    a.tube(w * 0.74, y, d - 0.056, w * 0.74, y, d + 0.043, 0.098, dark, 0.09, 10);
  }
}

/** Braced pipe stands and cast housings for the pole-mounted equipment. */
export function stand(a: Shape, x: number, z: number, tier: Variant, radius: number) {
  if (tier === 1) {
    const iron = a.flat(0x776550);
    for (const sign of [-1, 1]) a.tube(x + sign * radius, 0.039, z, x, 0.36, z, 0.026, iron, 0.019, 4);
    a.box(x - 0.05, 0.329, z - 0.046, x + 0.05, 0.405, z + 0.046, iron);
  } else {
    a.lathe(x, z, [[radius, 0.04], [radius * 0.66, 0.172], [0.052, 0.399], [0.052, 0.439], [0.018, 0.439]],
      [a.flat(0x273041), a.flat(0x425266), a.flat(0xe2b84a)], 8);
  }
}

export function storageFrame(a: Shape, kind: FurnKind, w: number, d: number, h: number, tier: Variant) {
  const pro = tier === 3, metal = a.flat(pro ? 0xb99756 : 0x75614b);
  if (kind === 'shelf') {
    // The back is already cross-braced. Reinforce the front edges below the stock.
    for (let i = 0; i < 4; i++) {
      const y = 0.08 + i * (h - 0.1) / 3;
      a.box(0.04, y - (pro ? 0.039 : 0.062), d - 0.063, w - 0.04, y, d - 0.012, metal);
    }
    if (!pro) return;
  }
  const z = 0.053;
  if (!pro) {
    for (const x of [0.042, w - 0.042]) a.tube(x, 0.109, z, w - x, h - 0.057, z, 0.023, metal, 0.023, 4);
  } else {
    for (const x of [0.022, w - 0.066]) {
      a.box(x, 0.034, 0.032, x + 0.044, h - 0.042, d - 0.061, a.tex('steel', 0x303c48, 0.7));
      a.box(x - 0.01, 0, d - 0.097, x + 0.054, h, d - 0.02, metal);
    }
  }
}

export function tankFittings(a: Shape, kind: 'filter' | 'pump' | 'extinguisher', c: number, tier: Variant) {
  const r = kind === 'extinguisher' ? 0.11 : kind === 'pump' ? 0.25 : 0.265;
  const height = kind === 'extinguisher' ? 0.58 : kind === 'pump' ? 0.66 : 0.775;
  if (tier === 1) {
    const strap = a.flat(0x785c40);
    for (const side of [-1, 1]) a.box(c + side * r - 0.023, 0, c - 0.045, c + side * r + 0.023, height, c + 0.045, strap);
  } else {
    for (const y of [0.11, height - 0.077]) {
      a.lathe(c, c, [[r - 0.022, y], [r + 0.024, y], [r + 0.024, y + 0.048], [r - 0.022, y + 0.048]], a.flat(0xdcb959), 12);
    }
  }
}
