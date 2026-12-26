import type { Shape } from '../../render/shape';
import { disc } from '../../render/models';
import { washers } from '../../world/fixtures';
import type { Kit } from '../kit';
import { COUNTER } from './shopfront';

const dark = 0x24272b, chrome = 0xc3c9cb;

/** The street mesh supplies the continuous casing and the flat support surface. */
function drums(a: Shape, count: number, pitch: number, enamel: number) {
  const rim = a.flat(chrome), rubber = a.flat(dark), glass = a.flat(0x233b4b);
  for (let i = 0; i < count; i++) {
    const x = i * pitch, cx = x + pitch / 2, r = pitch * 0.31;
    a.face(x, 0, x + pitch, pitch, 0.001, rubber);
    a.face(x + 0.009, 0.012, x + pitch - 0.009, pitch - 0.01, 0.004, a.flat(enamel));
    a.box(x + 0.018, pitch - 0.16, 0, x + pitch - 0.018, pitch - 0.024, 0.033, rim);
    a.face(x + 0.07, pitch - 0.137, x + 0.28, pitch - 0.06, 0.035, rubber);
    a.face(x + 0.095, pitch - 0.112, x + 0.19, pitch - 0.084, 0.036, a.flat(0x89d296, 1));
    a.face(cx, pitch - 0.102, cx + 0.12, pitch - 0.083, 0.035, rubber);
    disc(a, x + pitch - 0.12, pitch - 0.09, 0.036, 0.047, 0, 0.053, rubber, 8);
    disc(a, cx, 0.39, 0.005, r, r * 0.83, 0.058, rim, 10);
    disc(a, cx, 0.39, 0.058, r * 0.83, r * 0.73, 0.031, rubber, 10);
    disc(a, cx, 0.39, 0.031, r * 0.73, 0, 0.014, glass, 10);
    a.box(cx + r - 0.04, 0.327, 0.004, cx + r + 0.035, 0.453, 0.062, rubber);
  }
}

export function shopFittings(k: Kit, a: Shape) {
  const l = k.plan.lot, w = k.w, d = k.d, z = d - COUNTER;
  if (l.biz === 'laundry') {
    const count = washers(l), pairs = Math.floor((w - 1.7) / 0.95);
    drums(a.at(0.82, 0.05, 0.8 + count * 0.9, Math.PI / 2), count, 0.9, 0xe9e5da);
    for (const y of [0.05, 1.02]) drums(a.at(0.1 + pairs * 0.95, y, d - 0.52, Math.PI), pairs, 0.95, 0xc9d4dc);
    const box = a.at(0.86, 0.75, 1.44, Math.PI / 2);
    box.box(0.03, 0.04, 0, 0.25, 0.32, 0.025, a.flat(chrome));
    box.face(0.07, 0.2, 0.21, 0.23, 0.026, a.flat(dark));
    box.box(0.07, 0.085, 0.024, 0.21, 0.115, 0.054, a.flat(dark));
  }
}
