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
  s.face(0.045, 0.2, 0.855, 1.52, 0.512, s.tex('bottles', beer ? 0xffedbb : 0xd8f4ff, 1.4, 1));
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
    s.box(x + 0.14, 0.5, 0.58, x + 0.325, 0.528, 0.6, trim);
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
        vents(s, x - 0.036, 0.73, 0.342, 0.072, 3);
      } else s.face(x - r, 0.71, x + r, 0.95, 0.341, s.tex('covers', 0xffffff, 0.24));
    } else if (biz === 'cycles') {
      s.can(x, 0.3, 0.117, 0.7, 0.76, trim, dark, 8);
      s.can(x, 0.3, 0.046, 0.76, 0.83, trim);
    } else {
      s.box(x - 0.13, 0.7, 0.16, x + 0.13, 0.742, 0.44, trim);
      s.block(x - 0.11, 0.742, 0.18, x + 0.11, 0.84, 0.42, color, s.flat(enamel), 0.026);
    }
  }
}
