import type { Shape } from '../../render/shape';
import type { Kit } from '../kit';
import { frame, shelves } from './shopDetail';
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
  for (const x of [0.25, 0.304, 0.358]) for (const y of [0.81, 0.87]) a.box(x, y, 0.82, x + 0.04, y + 0.036, 0.83, edge);
  a.box(0.45, 0.75, 0.6, 0.81, 0.767, 0.82, edge);
  a.box(0.48, 0.767, 0.61, 0.78, 0.777, 0.806, a.flat(0xfffff8));
  for (const y of [0.08, 0.3, 0.52]) {
    a.box(0.027, y, 0.8, 0.823, y + 0.2, 0.816, a.flat(0xc2c4ba));
    a.face(0.29, y + 0.1, 0.56, y + 0.16, 0.818, shade);
  }
}

export function services(k: Kit, a: Shape) {
  const w = k.w, d = k.d, z = d - COUNTER;
  switch (k.plan.lot.biz) {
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
      if (w > 5.7) shelves(a.at(w - 1.5, 0.3, d - 0.03, Math.PI), w - 5.1, 1.8, 4, steel);
      frame(a.at(Math.min(w - 1.5, 3.3), 1, d - 0.03, Math.PI), Math.min(w - 1.8, 3), 1.1, dark);
      break;
    }
  }
}
