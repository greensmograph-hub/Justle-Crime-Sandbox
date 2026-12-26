import type { Shape } from '../../render/shape';
import type { Kit, Spot } from '../kit';
import { frame, shelves } from './shopDetail';
import { COUNTER, shopStyle } from './shopfront';

const ink = 0x242832, alloy = 0xa8b4bd;

/** Overlay the cabinet face below an uninterrupted merchandise surface. */
export function caseFront(a: Shape, w: number, h: number, edge = alloy) {
  const metal = a.flat(edge);
  a.face(0, 0.01, w, h * 0.17, 0.002, a.flat(ink));
  frame(a.at(0, h * 0.18, 0), w, h * 0.81, edge, 0.023, 0.026);
  a.box(0, h * 0.65, 0, w, h * 0.68, 0.032, metal);
  const n = Math.ceil(w / 0.68);
  for (let j = 1; j < n; j++) {
    const x = j * w / n;
    a.box(x - 0.012, h * 0.18, 0, x + 0.012, h * 0.97, 0.025, metal);
  }
}

export function demoPlinth(k: Kit, s: Spot, h: number) {
  k.trim.push(() => {
    caseFront(s.art.at(0, 0, s.d), s.w, h);
    shelves(s.art.at(0, 1.3, 0.04), s.w, 0.9, 2, alloy);
    for (let x = 0.2; x < s.w - 0.35; x += 0.42) {
      const a = s.art.at(x, h, 0.22);
      a.loft([-0.045, -0.055, 0.165, 0.1], 0, [-0.012, -0.018, 0.132, 0.05], 0.06, a.flat(ink));
      a.box(0.02, 0, 0.105, 0.1, 0.005, 0.18, a.flat(0xfff2b5));
    }
  });
}

export function velvet(a: Shape, width: number) {
  const gold = a.flat(0xe8bc66);
  a.loft([0, 0, width, 0.18], 0, [0.018, 0.012, width - 0.018, 0.17], 0.045, gold, a.flat(0x5e1d2c));
  for (let x = 0.06; x < width - 0.03; x += 0.092) {
    a.lathe(x, 0.09, [[0.019, 0.045], [0.024, 0.056], [0.014, 0.061], [0.014, 0.045]], gold, 6);
  }
}

export function displays(k: Kit, a: Shape) {
  const l = k.plan.lot, w = k.w, z = k.d - COUNTER, span = z - 1.65;
  if (l.biz === 'phones' && shopStyle(l).v !== 1) {
    const wall = a.at(w - 0.7, 0, 0.8, -Math.PI / 2);
    caseFront(wall, span, 1.6);
    wall.box(0, 1.52, 0, span, 1.6, 0.1, a.flat(ink));
    wall.box(0, 1.505, 0, span, 1.52, 0.085, a.flat(0xd6efff, 1));
    frame(a.at(w - 0.1, 0.4, z - 0.02, Math.PI), w - 1.4, 0.55);
  }
}
