import type { Shape } from '../../render/shape';
import type { Kit, Spot } from '../kit';
import { frame } from './shopDetail';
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
    const back = s.art.at(0, 1.3, 0.04);
    frame(back, s.w, 0.9, alloy);
    for (const y of [0.3, 0.6]) back.box(0, y, 0, s.w, y + 0.036, 0.06, back.flat(alloy));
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

export function jewelryCase(k: Kit, s: Spot) {
  k.trim.push(() => {
    const a = s.art.at(0, 0.75, 0), gold = a.flat(0xd0a850), lining = a.flat(0x30212d);
    for (const x of [0.02, s.w - 0.04]) a.box(x, 0.224, 0.02, x + 0.02, 0.242, 0.53, gold);
    velvet(a.at(0.09, 0, 0.29), 0.36);
    const cx = s.w / 2;
    a.lathe(cx, 0.16, [[0.117, 0], [0.13, 0.058], [0.055, 0.15], [0.048, 0.208], [0, 0.208]], lining, 9);
    for (const dx of [-0.062, 0.062]) a.tube(cx + dx, 0.145, 0.19, cx, 0.06, 0.295, 0.007, gold, 0.007, 4);
    a.lathe(cx, 0.295, [[0, 0.03], [0.019, 0.049], [0, 0.07]], gold, 6);
    const watch = a.at(s.w - 0.23, 0, 0.33);
    watch.box(-0.13, 0, -0.08, 0.13, 0.035, 0.08, lining);
    watch.box(-0.017, 0.035, -0.02, 0.017, 0.14, 0.02, gold);
    watch.tube(-0.112, 0.14, 0, 0.112, 0.14, 0, 0.045, lining, 0.045, 8, true);
    for (const x of [-0.07, 0.07]) watch.box(x - 0.021, 0.093, -0.032, x + 0.021, 0.187, 0.048, gold);
  });
}

export function tapes(a: Shape, width: number) {
  // Covers repeat every 1.5 m here with four boards per tile.
  const pitch = 1.5 / 4, lip = 1.5 / 32;
  frame(a, width, 1.9, 0x292b3c);
  for (let i = 0; i < 5; i++) {
    const y = i * pitch + lip;
    a.box(0, i * pitch, 0, width, y, 0.095, a.flat(0x292b3c));
    for (let x = 0.08 + (i % 2) * 0.28; x < width - 0.25; x += 1.3) {
      a.box(x, y, 0, x + 0.21, y + 0.27, 0.08, a.flat(0x20222c));
      for (let j = 0; j < 3; j++) {
        const u = x + j * 0.07;
        a.face(u, y + 0.025, u + 0.062, y + 0.235, 0.081, a.flat([0xd88c2c, 0xe2e2dc, 0xb0382c][(j + i) % 3]));
      }
    }
  }
}

export function displays(k: Kit, a: Shape) {
  const l = k.plan.lot, w = k.w, z = k.d - COUNTER, span = z - 1.65;
  if (l.biz === 'records') {
    const counter = a.at(w - 0.1, 0.2, z - 0.02, Math.PI);
    frame(counter, w - 1.4, 0.75, ink);
    for (let x = 0.6; x < w - 1.5; x += 0.6) counter.box(x, 0, 0, x + 0.025, 0.75, 0.025, a.flat(ink));
  }
  if (l.biz === 'video') tapes(a.at(w - 0.4, 0, 0.8, -Math.PI / 2), span);
  if (l.biz === 'phones' && shopStyle(l).v !== 1) {
    const wall = a.at(w - 0.7, 0, 0.8, -Math.PI / 2);
    caseFront(wall, span, 1.6);
    wall.box(0, 1.52, 0, span, 1.6, 0.1, a.flat(ink));
    wall.box(0, 1.505, 0, span, 1.52, 0.085, a.flat(0xd6efff, 1));
    frame(a.at(w - 0.1, 0.4, z - 0.02, Math.PI), w - 1.4, 0.55);
  }
}
