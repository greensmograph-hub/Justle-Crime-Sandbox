import { clock } from '../../render/models';
import { shopSpan } from '../../world/city';
import { tellerDrawers } from '../../world/interior';
import type { Shape } from '../../render/shape';
import type { Kit } from '../kit';
import { frame } from './shopDetail';
import { COUNTER } from './shopfront';

const dark = 0x262932, steel = 0x9ca4ac;

function copier(a: Shape) {
  const cream = a.flat(0xd8d7ca), shade = a.flat(dark), edge = a.flat(steel);
  a.box(0, 0, 0, 0.85, 0.75, 0.8, cream);
  a.box(0.015, 0.75, 0, 0.835, 0.935, 0.6, shade);
  a.block(0, 0.935, 0, 0.85, 0.98, 0.8, edge);
  a.loft([0.01, 0.01, 0.84, 0.79], 0.98, [0.045, 0.06, 0.805, 0.72], 1.05, cream);
  a.box(0.02, 0.75, 0.6, 0.43, 0.95, 0.82, shade);
  a.face(0.06, 0.805, 0.22, 0.91, 0.823, a.flat(0x75db86, 1));
  for (const x of [0.25, 0.304, 0.358]) for (const y of [0.81, 0.87]) a.face(x, y, x + 0.04, y + 0.036, 0.823, edge);
  a.box(0.45, 0.75, 0.6, 0.81, 0.767, 0.82, edge);
  a.box(0.48, 0.767, 0.61, 0.78, 0.777, 0.806, a.flat(0xfffff8));
  for (const y of [0.08, 0.3, 0.52]) {
    a.face(0.027, y, 0.823, y + 0.2, 0.802, a.flat(0xc2c4ba));
    a.face(0.29, y + 0.1, 0.56, y + 0.16, 0.804, shade);
  }
}

function tellers(k: Kit, a: Shape, z: number, bank: boolean) {
  const w = k.w, n = Math.max(2, Math.min(5, Math.floor((w - 1.2) / (bank ? 1.7 : 1.2))));
  const step = (w - 1.2) / n, tone = bank ? 0xc5a256 : steel;
  for (let i = 0; i < n; i++) {
    const bay = a.at(1.2 + (i + 1) * step, 1.05, z + 0.25, Math.PI);
    frame(bay, step, bank ? 0.92 : 1.06, tone, 0.033, 0.05);
    const tray = bay.at(step / 2, 0, 0);
    tray.box(-0.24, 0, -0.19, 0.24, 0.009, 0.204, a.flat(dark));
    for (const x of [-0.26, 0.24]) tray.box(x, 0, -0.2, x + 0.02, 0.03, 0.22, a.flat(tone));
    tray.box(-0.24, 0, 0.204, 0.24, 0.025, 0.22, a.flat(tone));
    tray.box(-0.24, 0.19, -0.02, 0.24, 0.22, 0.05, a.flat(tone));
    for (const x of [-0.24, 0.21]) tray.box(x, 0.009, -0.02, x + 0.03, 0.19, 0.05, a.flat(tone));
  }
  const lot = k.plan.lot;
  for (const drawer of tellerDrawers(lot)) {
    const face = a.at(drawer.u - shopSpan(lot)[0] - 0.28, 0.67, z + 0.62);
    frame(face, 0.56, 0.32, dark, 0.018);
    face.box(0.2, 0.13, 0, 0.36, 0.17, 0.057, a.flat(tone));
  }
}

function reception(a: Shape, width: number, tone: number) {
  const trim = a.flat(tone);
  a.face(0, 0.125, width, 0.18, 0.004, a.flat(dark));
  for (const x of [0, width - 0.088]) a.box(x, 0.12, 0, x + 0.088, 0.969, 0.043, trim);
  a.box(0.088, 0.18, 0, width - 0.088, 0.22, 0.03, trim);
  a.box(0.088, 0.891, 0, width - 0.088, 0.961, 0.039, trim);
}

export function services(k: Kit, a: Shape) {
  const w = k.w, d = k.d, z = d - COUNTER;
  switch (k.plan.lot.biz) {
    case 'checks': {
      tellers(k, a, z, false);
      const panel = a.at(w, 0, z - 0.02, Math.PI);
      for (const y of [0.768, 0.9]) panel.box(0, y, 0, w - 1.2, y + 0.032, 0.027, a.flat(dark));
      const board = a.at(Math.min(w - 1.5, 3.6), 1.2, d - 0.03, Math.PI);
      const span = Math.min(w - 2.8, 2.3);
      board.box(0, -0.057, 0, span, 0, 0.12, a.flat(steel));
      board.box(0, 0.9, 0, span, 0.96, 0.14, a.flat(dark));
      break;
    }
    case 'bank': {
      tellers(k, a, z, true);
      clock(a.at((w - 1.5) / 2, 1.7, d - 0.075, Math.PI), 0, 0, 0.3);
      break;
    }
    case 'render': {
      reception(a.at(w, 0, z, Math.PI), w - 1.2, 0x646a84);
      // The blue inset is a flat wall finish, separate from the GPU racks.
      const end = w - 1.5;
      frame(a.at(end, 0.9, d - 0.03, Math.PI), end / 2, 1.1, 0x25293a);
      break;
    }
    case 'clicks':
      reception(a.at(w, 0, z, Math.PI), w - 1.2, 0x657984);
      break;
    case 'miner':
      reception(a.at(w, 0, z, Math.PI), w - 1.2, steel);
      break;
    case 'gallery':
      a.box(1.21, 0.865, z - 0.01, w - 0.01, 0.884, z, a.flat(0x79766f));
      a.box(1.21, 0.888, z - 0.024, w - 0.01, 0.955, z, a.flat(0xf4f2ea));
      break;
    case 'arcade':
      frame(a.at(w - 0.1, 0.3, z - 0.02, Math.PI), w - 1.4, 0.65, 0x341953);
      a.box(1.3, 0.25, z - 0.06, w - 0.1, 0.29, z, a.flat(0x60d0ff, 1));
      break;
    case 'cycles': {
      const panel = a.at(w - 0.08, 0.18, z - 0.02, Math.PI);
      frame(panel, w - 1.36, 0.7, dark);
      for (let x = 0.16; x < w - 1.58; x += 0.65) {
        panel.tube(x, 0.04, 0.025, x + 0.16, 0.66, 0.025, 0.025, a.flat(steel), 0.025, 4);
      }
      break;
    }
    case 'print': {
      const count = Math.min(3, Math.floor(z - 1.65));
      for (let i = 0; i < count; i++) copier(a.at(w, 0, 0.8 + i, -Math.PI / 2));
      if (w > 5.7) {
        const wall = a.at(w - 1.5, 0.3, d - 0.03, Math.PI);
        for (let i = 0; i < 4; i++) wall.box(0, i * 0.5, 0, w - 5.1, i * 0.5 + 0.035, 0.084, a.flat(steel));
      }
      frame(a.at(Math.min(w - 1.5, 3.3), 1, d - 0.03, Math.PI), Math.min(w - 1.8, 3), 1.1, dark);
      break;
    }
  }
}
