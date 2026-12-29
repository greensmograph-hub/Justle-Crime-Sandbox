import { TERMINAL, type Airport } from '../world/airport';
import { CURB, type Block } from '../world/city';
import type { MeshBuilder, Paint } from './mesh';
import { Shape } from './shape';
import { letters } from './sights';

// Paint in the county mesh. Break long lines up for the per-vertex fog.
function stripe(f: Shape, x: number, z: number, w: number, d: number, p: Paint) {
  const y = CURB + 0.025;
  for (let u = x; u < x + w; u += 10) for (let v = z; v < z + d; v += 10) {
    const r = Math.min(u + 10, x + w), b = Math.min(v + 10, z + d);
    f.quad([u, y, b], [r, y, b], [r, y, v], [u, y, v], p);
  }
}

// Viewed along local +X on approach, with +Z to the pilot's right.
function threshold(f: Shape, number: '09' | '27', white: Paint) {
  for (const side of [-1, 1]) for (let i = 0; i < 4; i++) {
    const z = side * (1 + 1.5 * i);
    stripe(f, 0.6, z - 0.43, 4, 0.86, white);
    f.box(-0.22, CURB, z - 0.16, 0.08, CURB + 0.18, z + 0.16, f.flat(0x53ff9e, 1));
  }
  // Separate runs for the crossbars and uprights avoid overlapping paint.
  for (const [i, digit] of [...number].entries()) {
    const z = i ? 0.45 : -2.65;
    stripe(f, 10, z, 0.5, 2.2, white);
    if (digit === '7') {
      stripe(f, 6, z + 1.7, 4, 0.5, white);
      continue;
    }
    stripe(f, 6, z, 0.5, 2.2, white);
    if (digit === '0') {
      for (const side of [0, 1.7]) stripe(f, 6.5, z + side, 3.5, 0.5, white);
    } else {
      stripe(f, 8, z, 0.5, 2.2, white);
      stripe(f, 8.5, z + 1.7, 1.5, 0.5, white);
      if (digit === '9') stripe(f, 8.5, z, 1.5, 0.5, white);
      stripe(f, 6.5, digit === '2' ? z : z + 1.7, 1.5, 0.5, white);
    }
  }
  for (const z of [-5.5, 4.4]) stripe(f, 16, z, 4.5, 1.1, white);
}

function runway(f: Shape, length: number) {
  const white = f.flat(0xeeeae0, 0.52), lamp = f.flat(0xfff4ce, 1);
  threshold(f, '09', white);
  threshold(f.at(length, 0, 0, Math.PI), '27', white);
  for (let x = 13; x < length - 12; x += 7) stripe(f, x, -0.18, Math.min(3.8, length - 12 - x), 0.36, white);
  const n = Math.ceil(length / 5);
  for (const side of [-1, 1]) {
    const z = side * 7.8;
    stripe(f, 0, side * 7 - 0.12, length, 0.24, white);
    for (let i = 0; i <= n; i++) {
      const x = i * length / n;
      f.box(x - 0.16, CURB, z - 0.14, x + 0.16, CURB + 0.18, z + 0.14, i === 0 || i === n ? f.flat(0xff3828, 1) : lamp);
    }
  }
}

function pavement(f: Shape, a: Airport, b: Block) {
  const white = f.flat(0xeeeae0), yellow = f.flat(0xffc638, 0.18), blue = f.flat(0x508aff, 1);
  const r = a.runway, stop = r.z0 - b.z0;
  runway(f.at(r.x0 - b.x0, 0, stop + 8), r.x1 - r.x0);
  // Jet stand corners, taxiway and hold-short marking.
  for (const side of [-1, 1]) {
    const x = 44 + side * 8.3;
    for (const z of [41.6, 55.4]) stripe(f, side > 0 ? x - 3 : x, z, 3.15, 0.16, yellow);
    for (const z of [41.76, 52.4]) stripe(f, x, z, 0.15, 3, yellow);
    for (let z = 56; z < stop - 1; z += 4) f.box(x - 0.12, CURB, z, x + 0.14, CURB + 0.2, z + 0.26, blue);
    const start = side < 0 ? 37 : 44.3;
    for (const z of [stop - 3.6, stop - 3.23]) {
      stripe(f, start, z, 6.7, 0.16, yellow);
      for (let i = 0; i < 6; i++) stripe(f, start + i * 1.15, z + 0.74, 0.82, 0.16, yellow);
    }
  }
  // Shuttle stop, pedestrian crossing, parking stalls and freight loading bays.
  for (let z = 2; z < 13; z += 1.05) stripe(f, 20.5, z, 3, 0.55, white);
  for (const x of [10.8, 15.2]) stripe(f, x, 3.3, 0.18, 7, yellow);
  for (let x = 31.75; x < 51; x += 4.5) stripe(f, x, 5.75, 0.14, 6.2, white);
  const cargo = f.at(a.freight.x0 - b.x0, 0, a.freight.z0 - b.z0);
  const sign = f.at((a.freight.x0 + a.freight.x1) / 2 - b.x0, 0, a.airside.z0 - b.z0, Math.PI);
  sign.box(-3, 1, 0, 3, 2.2, 0.15, f.flat(0x203453));
  letters(sign, 'FREIGHT', 0, 1.25, 0.2, 0.7, f.flat(0xffcd58, 1));
  for (let x = 2; x <= 26; x += 6) {
    for (const z of [1.2, 13.8]) stripe(cargo, x, z, 0.2, 5, white);
    for (const z of [8, 11.8]) stripe(cargo, x, z, Math.min(3, 27.8 - x), 0.2, yellow);
  }
}

function tower(f: Shape) {
  const steel = f.tex('metal', 0x758696, 2), frame = f.flat(0x263446), red = f.flat(0xcd4236, 0.24);
  f.box(-3.85, 10.55, -3.85, 3.85, 11, 3.85, frame);
  f.box(-2.55, 0.18, -2.55, 2.55, 1, 2.55, frame);
  f.box(-1.02, 13.4, 0.78, -0.78, 14, 1.02, steel);
  for (let i = 0; i < 4; i++) {
    const s = f.at(0, 0, 0, i * Math.PI / 2);
    for (const x of [-3.3, -1.1, 1.1, 3.3]) s.box(x - 0.06, 11, 3.26, x + 0.06, 13, 3.39, frame);
    for (let j = 0; j < 8; j++) for (let k = 0; k < 2; k++) {
      const x = -2.5 + j * 0.625, y = 9.3 + k * 0.625;
      s.face(x, y, x + 0.625, y + 0.625, 2.55, (j + k) % 2 ? red : f.flat(0xf8f0dc, 0.25));
    }
    for (const x of [-2, 2]) s.tube(x, 8.3, 2.45, x, 10.55, 3.6, 0.15, steel, 0.15, 4);
    s.box(-3.8, 11.86, 3.72, 3.8, 11.94, 3.8, steel);
    for (const x of [-3.76, -1.25, 1.25]) s.box(x - 0.04, 11, 3.72, x + 0.04, 11.86, 3.8, steel);
    s.box(3, 13.4, 3, 3.26, 13.66, 3.26, f.flat(0xff3820, 1));
    s.face(-1.15, 5.4, 1.15, 6.3, 2.55, f.tex('grille', 0x646970, 1));
  }
  f.box(-0.85, CURB, 2.5, 0.85, 2.65, 2.65, frame);
  f.face(-0.7, CURB, 0.7, 2.5, 2.7, steel);
  f.box(-0.55, 2.65, 2.5, 0.55, 2.82, 2.85, f.flat(0xffefbc, 1));
}

function hangar(f: Shape) {
  const trim = f.flat(0x263c56), tin = f.tex('metal', 0xaebac2, 2), light = f.flat(0xfff1c8, 1);
  // Local +Z faces the ramp. A shallow pitched cap over the existing ceiling.
  for (const side of [-1, 1]) {
    const end = f.at(0, 0, -8, side < 0 ? Math.PI : 0);
    end.quad([-12,6.3,8], [12,6.3,8], [0.25,7.85,8], [-0.25,7.85,8], tin);
    const eave = f.at(0, 0, -8, side * Math.PI / 2);
    eave.quad([-8,6.3,12], [8,6.3,12], [8,7.85,0.25], [-8,7.85,0.25], trim);
    for (let x = -8; x < 8; x += 4) {
      eave.face(x + 0.18, 3.9, x + 3.82, 5.3, 12.05, trim);
      for (let u = x + 0.3; u < x + 3.7; u += 1.15) eave.face(u, 4.05, u + 1.06, 5.15, 12.1, eave.flat(0x9bc6d8, 0.52));
      eave.box(x, CURB, 11.5, x + 0.16, 6, 11.7, trim);
    }
    const x = side * 11.85;
    f.face(x - 0.15, CURB, x + 0.15, 6, 0.05, f.tex('hazard', 0xffffff, 0.7));
    stripe(f, side * 9, -15, 0.16, 18, f.flat(0xf0be48));
    f.box(side * 9 - 0.9, 6, 0, side * 9 + 0.9, 6.22, 0.28, light);
  }
  f.box(-0.25, 7.75, -16, 0.25, 7.88, 0, trim);
  f.box(-5, 6, 0, 5, 7.08, 0.2, trim);
  letters(f, 'HANGAR 1', 0, 6.17, 0.25, 0.75, light);
  for (let z = -12; z < 0; z += 4) stripe(f, -0.09, z, 0.18, 2.6, f.flat(0xf0be48));
}

export function airfieldDetails(m: MeshBuilder, a: Airport, b: Block) {
  const f = new Shape(m, b.x0, 0, b.z0, 1, 0, 0, 1, 0, false, false);
  pavement(f, a, b);
  const { tower: w, hangar: h, terminal: t } = a;
  tower(f.at((w.x0 + w.x1) / 2 - b.x0, 0, (w.z0 + w.z1) / 2 - b.z0));
  hangar(f.at((h.x0 + h.x1) / 2 - b.x0, 0, h.z0 - b.z0, Math.PI));
  const front = f.at(t.x1 - b.x0, 0, t.z0 - b.z0, Math.PI);
  const navy = f.flat(0x305482, 0.72), gold = f.flat(0xffbd38, 1);
  front.box(0, 3.2, 0, TERMINAL.w, 4.6, 0.17, navy);
  front.face(0, 3.24, TERMINAL.w, 3.36, 0.22, gold);
  letters(front, 'COUNTY AIRFIELD', TERMINAL.front, 3.52, 0.23, 0.93, f.flat(0xfff7dd, 1));
  // Wing stripes repeat the canopy colours either side of the terminal name.
  for (const side of [-1, 1]) {
    for (let i = 0; i < 3; i++) {
      const end = 14 - i * 0.85, y = 4.24 - i * 0.27;
      front.face(14 + (side < 0 ? -end : 6.6), y, 14 + (side < 0 ? -6.6 : end), y + 0.14, 0.23, gold);
    }
    const post = TERMINAL.front + side * 0.73;
    front.box(post - 0.08, CURB, 0, post + 0.08, 2.74, 0.14, navy);
  }
  front.box(12.6, 2.61, 0, 15.4, 2.99, 0.2, navy);
  letters(front, 'ENTRANCE', 14, 2.68, 0.24, 0.24, f.flat(0xffffe0, 1));
  for (const [a, b] of TERMINAL.panes) {
    for (const x of [a, (a + b) / 2, b]) front.box(x - 0.055, CURB + TERMINAL.sill, 0, x + 0.055, CURB + TERMINAL.head, 0.1, navy);
    front.box(a, 2.62, 0, b, 2.7, 0.1, navy);
    front.box(a + 0.45, 2.96, 0.85, b - 0.45, 3.05, 1.22, f.flat(0xffefd0, 1));
  }
  for (const [u, v] of [[5, 6], [19, 11]]) {
    const vent = f.tex('grille', 0x4d5660, 1);
    front.face(u + 0.15, 5, u + 2.85, 5.6, -v + 0.05, vent);
    front.quad([u + 0.2, 5.76, -v - 0.2], [u + 2.8, 5.76, -v - 0.2],
      [u + 2.8, 5.76, -v - 1.8], [u + 0.2, 5.76, -v - 1.8], vent);
  }
  const rear = f.at(t.x0 - b.x0, 0, t.z1 - b.z0);
  rear.face(0, 3.34, TERMINAL.w, 4.53, 0.06, navy);
  rear.face(0, 3.17, TERMINAL.w, 3.31, 0.06, gold);
  letters(rear, 'ARRIVALS', 22, 3.58, 0.12, 0.66, rear.flat(0xfff7dd, 1));
  for (const x of [2, 7, 12, 17, 26]) {
    rear.face(x - 1, 1.5, x + 1, 2.4, 0.05, rear.tex('grille', 0x727c84, 1));
    rear.box(x - 0.65, 2.8, 0, x + 0.65, 2.96, 0.24, rear.flat(0xffebc0, 1));
  }
}
