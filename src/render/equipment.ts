import type { BizKind } from '../world/city';
import type { Shape } from './shape';
import type { Paint } from './mesh';

// All details go into the fixture's single mesh. Open frames stand in for
// clear glass so we can see the goods without a second transparent pass.
const steel = 0xaeb9bc, enamel = 0xe3dfce, rubber = 0x242933, red = 0xb23329;

function vents(s: Shape, x: number, y: number, z: number, width: number, rows = 4) {
  const ink = s.flat(rubber);
  for (let i = 0; i < rows; i++) s.face(x, y + i * 0.026, x + width, y + i * 0.026 + 0.013, z, ink);
}

function dial(s: Shape, x: number, y: number, z: number, r: number, p: Paint) {
  s.tube(x, y, z, x, y, z + 0.025, r, p, r * 0.92, 10, true);
}

export function cooler(s: Shape, beer: boolean) {
  const shell = s.flat(beer ? 0x394644 : enamel), trim = s.flat(steel);
  s.block(0, 0, 0, 0.9, 1.7, 0.51, shell, shell, 0.03);
  s.face(0.045, 0.2, 0.855, 1.52, 0.512, s.tex('bottles', beer ? 0xffedbb : 0xd8f4ff, 0.66, 1));
  for (const x of [0, 0.85]) s.box(x, 0.18, 0.49, x + 0.05, 1.54, 0.575, trim);
  for (const y of [0.2, 0.53, 0.86, 1.19]) s.box(0.05, y, 0.51, 0.85, y + 0.02, 0.56, trim);
  s.box(0, 0.02, 0.49, 0.9, 0.2, 0.58, shell);
  vents(s, 0.09, 0.055, 0.581, 0.72, 5);
  s.block(0, 1.52, 0.48, 0.9, 1.7, 0.59, shell);
  s.face(0.035, 1.54, 0.865, 1.68, 0.591, s.flat(beer ? 0x297559 : red, 1));
  for (const y of [1.56, 1.64]) s.face(0.08, y, 0.82, y + 0.014, 0.593, s.flat(enamel, 1));
  s.box(0.817, 0.7, 0.55, 0.87, 1.12, 0.6, s.flat(rubber));
}

export function showcase(s: Shape, biz: BizKind, slot: number) {
  const fine = biz === 'jewelry' || biz === 'pawn' || biz === 'tattoo';
  const wood = s.flat(fine ? 0x563531 : 0x785036), trim = s.flat(fine ? 0xd4a45b : steel);
  const dark = s.flat(rubber), glass = s.flat(0xb5dee0, 1);
  s.box(0.04, 0, 0.04, 1.06, 0.11, 0.56, dark);
  s.box(0.015, 0.1, 0.015, 1.085, 0.65, 0.58, wood);
  for (const x of [0.06, 0.575]) {
    s.face(x, 0.15, x + 0.465, 0.61, 0.582, s.flat(0x50352b));
    s.box(x + 0.14, 0.5, 0.58, x + 0.325, 0.528, 0.593, trim);
  }
  s.box(0, 0.65, 0, 1.1, 0.7, 0.6, trim, fine ? s.flat(0x512037) : dark);
  s.face(0.02, 0.7, 1.08, 1.03, 0.025, glass);
  for (const x of [0, 1.075]) for (const z of [0, 0.575]) s.box(x, 0.7, z, x + 0.025, 1.025, z + 0.025, trim);
  for (const z of [0, 0.575]) s.box(0, 1.025, z, 1.1, 1.05, z + 0.025, trim);
  for (const x of [0, 1.075]) s.box(x, 1.025, 0.025, x + 0.025, 1.05, 0.575, trim);
  for (let i = 0; i < 3; i++) {
    const x = 0.23 + i * 0.32, color = s.flat([0xce5835, 0xe4ac42, 0x408995][i]);
    if (fine) {
      s.block(x - 0.12, 0.7, 0.17, x + 0.12, 0.78, 0.43, dark);
      const watch = biz === 'jewelry' ? slot === 1 : i === 1;
      if (watch) s.box(x - 0.04, 0.78, 0.28, x + 0.04, 0.95, 0.33, trim);
      else s.can(x, 0.31, 0.036, 0.78, 0.82, trim);
      dial(s, x, watch ? 0.865 : 0.85, 0.307, watch ? 0.06 : 0.044, trim);
      dial(s, x, watch ? 0.865 : 0.85, 0.332, watch ? 0.046 : 0.029, watch ? s.flat(enamel) : dark);
    } else if (biz === 'garden') {
      s.can(x, 0.3, 0.098, 0.7, 0.81, s.flat(0xa84c32), wood);
      for (let j = 0; j < 5; j++) s.leaf(x, 0.81, 0.3, j * 2.4, 0.13, 0.048, 0.13, 0.055, s.flat(j % 2 ? 0x49833c : 0x91af47));
    } else if (biz === 'gallery') {
      s.can(x, 0.3, 0.1, 0.7, 0.75, dark);
      s.blob(x, 0.86, 0.3, 0.09, 0.115, 0.09, color, i + 1, 0.12, 5, 3);
    } else if (biz === 'streetwear') {
      s.block(x - 0.13, 0.7, 0.23, x + 0.13, 0.74, 0.37, s.flat(enamel));
      s.block(x - 0.12, 0.74, 0.235, x + 0.12, 0.804, 0.365, color);
      s.block(x - 0.12, 0.804, 0.235, x, 0.88, 0.365, color);
    } else if (biz === 'records' || biz === 'video' || biz === 'phones') {
      const r = biz === 'phones' ? 0.055 : biz === 'video' ? 0.085 : 0.13;
      s.box(x - r, 0.7, 0.28, x + r, 0.96, 0.34, dark);
      if (biz === 'phones') {
        s.face(x - 0.04, 0.85, x + 0.04, 0.93, 0.341, s.flat(0x93ac76));
        for (let j = 0; j < 3; j++) s.face(x - 0.032, 0.73 + j * 0.032, x + 0.032, 0.744 + j * 0.032, 0.342, trim);
      } else {
        // One sleeve from the existing six-by-four cover sheet.
        const u = (10 + i * 11) / 64;
        s.card(x - r, 0.341, x + r, 0.341, 0.71, 0.95, s.tex('covers'), [u, 2 / 64, u + 10 / 64, 15 / 64], 0.86, 1);
      }
    } else if (biz === 'cycles') {
      s.can(x, 0.3, 0.117, 0.7, 0.76, trim, dark, 8);
      s.can(x, 0.3, 0.046, 0.76, 0.83, trim);
    } else {
      s.box(x - 0.13, 0.7, 0.16, x + 0.13, 0.742, 0.44, trim);
      s.block(x - 0.11, 0.742, 0.18, x + 0.11, 0.84, 0.42, color, s.flat(enamel), 0.026);
    }
  }
}

// Restrict the existing crack decal to a solid part of an open model.
export interface Panel { x: number; y: number; z: number; w: number; h: number; /** For a dark surface, where black cracks would not show. */ ink?: number }
const pale = 0xd8e4e8;

function controls(s: Shape, y: number, z: number) {
  s.face(0.09, y, 0.81, y + 0.14, z, s.flat(rubber));
  s.face(0.14, y + 0.036, 0.32, y + 0.105, z + 0.002, s.flat(0x7baa82, 1));
  for (const [i, c] of [red, 0xeebb49, 0x5cab77].entries())
    s.face(0.405 + i * 0.07, y + 0.045, 0.45 + i * 0.07, y + 0.092, z + 0.003, s.flat(c, 1));
  dial(s, 0.723, y + 0.07, z, 0.052, s.flat(steel));
}

export function machine(s: Shape, biz: BizKind, slot: number): Panel | undefined {
  const dark = s.flat(rubber), bright = s.flat(steel), cream = s.flat(enamel);
  switch (biz) {
    case 'garden': {
      const green = s.flat(0x476857);
      s.block(0, 0, 0, 0.9, 1.15, 0.62, green);
      controls(s, 0.94, 0.623);
      for (let i = 0; i < 5; i++) {
        const y = 0.12 + i * 0.154;
        s.box(0.05, y, 0.61, 0.85, y + 0.143, 0.67, cream);
        vents(s, 0.095, y + 0.035, 0.671, 0.18, 3);
        vents(s, 0.625, y + 0.035, 0.671, 0.18, 3);
        s.box(0.33, y + 0.06, 0.67, 0.57, y + 0.092, 0.695, dark);
      }
      return { x: 0.07, y: 0.14, z: 0.699, w: 0.76, h: 0.72 };
    }
    case 'print':
      s.block(0.04, 0, 0.02, 0.86, 0.65, 0.66, cream);
      for (const y of [0.08, 0.34]) {
        s.face(0.08, y, 0.82, y + 0.24, 0.662, bright);
        s.box(0.29, y + 0.16, 0.66, 0.61, y + 0.2, 0.695, dark);
      }
      s.box(0.04, 0.65, 0.02, 0.86, 0.81, 0.32, dark);
      s.box(0.04, 0.65, 0.31, 0.23, 0.81, 0.66, cream);
      s.box(0.29, 0.65, 0.34, 0.8, 0.674, 0.68, s.flat(0xffffff));
      s.block(0, 0.81, 0, 0.9, 1.0, 0.67, cream);
      controls(s, 0.834, 0.672);
      s.box(0.03, 1, 0.03, 0.87, 1.025, 0.63, dark);
      s.block(0.02, 1.025, 0.02, 0.88, 1.105, 0.64, cream);
      s.block(0.06, 1.105, 0.09, 0.34, 1.15, 0.55, bright);
      return { x: 0.09, y: 0.1, z: 0.699, w: 0.72, h: 0.49 };
    case 'diner':
      s.box(0.04, 0, 0.02, 0.86, 0.54, 0.64, s.flat(0x653929));
      s.face(0.08, 0.05, 0.82, 0.495, 0.641, s.flat(0x47251d));
      s.box(0.31, 0.414, 0.64, 0.59, 0.445, 0.664, bright);
      s.block(0, 0.54, 0, 0.9, 0.6, 0.7, bright);
      s.box(0.04, 0.6, 0.03, 0.86, 0.91, 0.25, dark);
      s.block(0.02, 0.91, 0.02, 0.88, 1.15, 0.61, s.flat(red), bright);
      for (const x of [0.23, 0.64]) {
        s.can(x, 0.43, 0.08, 0.85, 0.91, bright);
        s.can(x, 0.43, 0.027, 0.81, 0.85, dark);
        s.can(x, 0.43, 0.127, 0.6, 0.622, dark);
        s.can(x, 0.43, 0.084, 0.622, 0.756, cream);
        s.box(x + 0.075, 0.65, 0.411, x + 0.13, 0.73, 0.45, cream);
        dial(s, x, 1.03, 0.611, 0.078, bright);
        dial(s, x, 1.03, 0.636, 0.052, cream);
      }
      vents(s, 0.365, 0.99, 0.612, 0.15);
      return { x: 0.06, y: 0.04, z: 0.644, w: 0.78, h: 0.48 };
    case 'laundry': {
      const accent = s.flat(slot ? 0xb46931 : 0x397488);
      s.block(0, 0, 0, 0.9, 1.15, 0.62, cream, cream, 0.035);
      s.face(0.031, 0.902, 0.869, 1.119, 0.622, accent);
      controls(s, 0.94, 0.625);
      dial(s, 0.45, 0.519, 0.62, 0.36, bright);
      dial(s, 0.45, 0.519, 0.645, 0.309, dark);
      dial(s, 0.45, 0.519, 0.67, 0.265, s.flat(slot ? 0x745044 : 0x36576a));
      s.quad([0.32, 0.47, 0.696], [0.35, 0.47, 0.696], [0.49, 0.681, 0.696], [0.46, 0.681, 0.696], s.flat(slot ? 0x966b56 : 0x578698));
      s.box(0.733, 0.43, 0.646, 0.794, 0.608, 0.7, accent);
      if (slot) vents(s, 0.12, 0.05, 0.624, 0.66, 3);
      else s.face(0.12, 0.06, 0.25, 0.135, 0.624, bright);
      return { x: 0.27, y: 0.34, z: 0.699, w: 0.36, h: 0.36 };
    }
  }
  if (biz === 'gym') {
    s.block(0, 0, 0, 0.9, 0.144, 0.7, bright);
    s.box(0.08, 0.14, 0.01, 0.82, 0.16, 0.69, dark);
    for (const x of [0.05, 0.85]) {
      s.tube(x, 0.14, 0.27, x, 1.04, 0.14, 0.049, bright);
      s.tube(x, 0.89, 0.16, x, 0.85, 0.59, 0.036, dark, 0.036, 6, true);
      s.box(x - 0.035, 0.144, 0.08, x + 0.035, 0.16, 0.65, s.flat(red));
    }
    s.block(0.012, 0.91, 0.045, 0.888, 1.15, 0.24, dark);
    controls(s, 0.96, 0.243);
    return { x: 0.1, y: 0.935, z: 0.271, w: 0.7, h: 0.18, ink: pale };
  }
  if (biz === 'garage' || biz === 'chop') {
    const paint = s.flat(red);
    if (biz === 'garage' && slot === 1) {
      s.box(0.045, 0, 0.04, 0.855, 0.08, 0.605, dark);
      s.block(0, 0.08, 0, 0.9, 1.1, 0.635, paint);
      s.box(0, 1.1, 0, 0.9, 1.15, 0.68, dark);
      for (let i = 0; i < 6; i++) {
        const y = 0.125 + i * 0.157;
        s.box(0.04, y, 0.635, 0.86, y + 0.144, 0.66, paint);
        s.box(0.074, y + 0.09, 0.66, 0.826, y + 0.12, 0.695, bright);
      }
      return { x: 0.06, y: 0.13, z: 0.699, w: 0.78, h: 0.9 };
    }
    for (const x of [0.16, 0.74]) for (const z of [0.14, 0.54]) {
      dial(s, x, 0.096, z, 0.096, dark);
      dial(s, x, 0.096, z + 0.025, 0.044, bright);
    }
    s.box(0.04, 0.15, 0.09, 0.86, 0.2, 0.62, dark);
    if (biz === 'chop' && slot === 0) {
      s.block(0.06, 0.2, 0.07, 0.84, 0.96, 0.58, s.flat(0x376282));
      s.face(0.11, 0.26, 0.79, 0.88, 0.582, s.flat(0x515960));
      vents(s, 0.17, 0.33, 0.584, 0.25, 8);
      for (const x of [0.235, 0.48, 0.68]) dial(s, x, 0.746, 0.583, 0.072, x < 0.3 ? paint : bright);
      for (const x of [0.24, 0.66]) s.box(x, 0.96, 0.29, x + 0.05, 1.11, 0.35, bright);
      s.box(0.21, 1.09, 0.28, 0.74, 1.15, 0.36, dark);
      for (const x of [0.51, 0.71]) s.tube(x, 0.49, 0.58, x, 0.29, 0.676, 0.021, paint);
      s.tube(0.51, 0.29, 0.676, 0.71, 0.29, 0.676, 0.021, paint);
      return { x: 0.13, y: 0.29, z: 0.612, w: 0.35, h: 0.55, ink: pale };
    }
    // Horizontal pressure vessel, with stepped ends and a motor above.
    s.tube(0.11, 0.484, 0.35, 0.79, 0.484, 0.35, 0.3, paint, 0.3, 12);
    for (const x of [0.11, 0.79]) s.tube(x, 0.484, 0.35, x < 0.45 ? 0.01 : 0.89, 0.484, 0.35, 0.3, paint, 0.17, 12, true);
    s.box(0.19, 0.34, 0.61, 0.71, 0.66, 0.65, cream);
    s.box(0.14, 0.75, 0.18, 0.76, 0.8, 0.52, bright);
    s.block(0.16, 0.8, 0.18, 0.52, 1.12, 0.52, dark);
    for (let j = 0; j < 5; j++) s.box(0.19, 0.84 + j * 0.05, 0.52, 0.49, 0.86 + j * 0.05, 0.55, bright);
    s.can(0.66, 0.35, 0.06, 0.8, 1.02, bright);
    dial(s, 0.66, 1.03, 0.39, 0.119, dark);
    dial(s, 0.66, 1.03, 0.415, 0.09, cream);
    s.tube(0.66, 1.03, 0.444, 0.7, 1.08, 0.444, 0.009, paint);
    return { x: 0.2, y: 0.34, z: 0.653, w: 0.5, h: 0.32 };
  }
}

export function salonChair(s: Shape, tattoo: boolean): Panel {
  const vinyl = s.flat(tattoo ? 0x363648 : 0x9e3029), chrome = s.flat(steel), dark = s.flat(rubber);
  s.lathe(0.35, 0.354, [[0.304, 0], [0.304, 0.035], [0.12, 0.09], [0.07, 0.1], [0.07, 0.4]], [dark, chrome, dark, chrome], 10);
  s.block(0.028, 0.38, 0.09, 0.672, 0.44, 0.629, chrome);
  s.cushion(0.066, 0.44, 0.08, 0.634, 0.567, 0.651, vinyl);
  s.cushion(0.09, 0.55, 0.04, 0.61, 0.964, 0.205, vinyl, 0.048, 0.012);
  s.box(0.31, 0.94, 0.092, 0.39, 1.053, 0.141, chrome);
  s.cushion(0.211, 1.005, 0.039, 0.489, 1.135, 0.21, vinyl, 0.04, 0.01);
  for (const x of [0.048, 0.652]) {
    s.tube(x, 0.7, 0.18, x, 0.431, 0.46, 0.024, chrome);
    s.box(x - 0.023, 0.43, 0.17, x + 0.023, 0.692, 0.223, chrome);
    s.block(x - 0.046, 0.675, 0.135, x + 0.046, 0.746, 0.554, vinyl);
  }
  for (const x of [0.195, 0.505]) s.tube(x, 0.414, 0.55, x, 0.168, 0.746, 0.022, chrome);
  s.box(0.119, 0.15, 0.649, 0.581, 0.192, 0.8, chrome, dark);
  return { x: 0.13, y: 0.6, z: 0.208, w: 0.44, h: 0.28, ink: tattoo ? pale : undefined };
}
