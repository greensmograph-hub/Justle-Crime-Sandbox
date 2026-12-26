import type { Shape } from '../../render/shape';
import { counterStools, disc, drawers, tubeTv, tyre } from '../../render/models';
import { washers } from '../../world/fixtures';
import type { Kit } from '../kit';
import { services } from './shopServices';
import { displays } from './shopDisplays';
import { shopLevel } from '../../world/city';
import { binFront, frame, warmer } from './shopDetail';
import { barStools, COUNTER, shopFixtures } from './shopfront';

const dark = 0x24272b, chrome = 0xc3c9cb;

/** The street mesh supplies the continuous casing and the flat support surface. */
function drums(a: Shape, count: number, pitch: number, enamel: number) {
  const rim = a.flat(chrome), rubber = a.flat(dark), glass = a.flat(0x233b4b);
  for (let i = 0; i < count; i++) {
    const x = i * pitch, cx = x + pitch / 2, r = pitch * 0.31;
    // Vertices snap to the low-resolution grid, so sheets a few millimetres apart show through each
    // other. The seams sit beside the enamel, and each layer stands well clear of the one behind.
    a.face(x, 0, x + 0.012, pitch, 0.03, rubber);
    a.face(x + 0.012, 0, x + pitch, 0.012, 0.03, rubber);
    a.face(x + 0.012, 0.012, x + pitch, pitch, 0.03, a.flat(enamel));
    a.box(x + 0.018, pitch - 0.16, 0.03, x + pitch - 0.018, pitch - 0.024, 0.052, rim);
    a.face(x + 0.07, pitch - 0.137, x + 0.28, pitch - 0.06, 0.072, rubber);
    a.face(x + 0.095, pitch - 0.112, x + 0.19, pitch - 0.084, 0.09, a.flat(0x89d296, 1));
    a.face(cx, pitch - 0.102, cx + 0.12, pitch - 0.083, 0.072, rubber);
    disc(a, x + pitch - 0.12, pitch - 0.09, 0.052, 0.047, 0, 0.085, rubber, 8);
    disc(a, cx, 0.39, 0.035, r, r * 0.83, 0.095, rim, 10);
    disc(a, cx, 0.39, 0.095, r * 0.83, r * 0.73, 0.07, rubber, 10);
    disc(a, cx, 0.39, 0.07, r * 0.73, 0, 0.055, glass, 10);
    a.box(cx + r - 0.04, 0.327, 0.03, cx + r + 0.035, 0.453, 0.1, rubber);
  }
}

export function mirrorStation(a: Shape, width: number) {
  const rim = a.flat(dark), metal = a.flat(chrome);
  frame(a.at(0, 1.05, 0.03), width, 1.1, dark, 0.045);
  a.box(0, 2.28, 0, width, 2.32, 0.16, rim);
  a.box(0, 2.22, 0.035, width, 2.28, 0.14, a.flat(0xfff4d8, 1));
  a.box(0, 0.84, 0.35, width, 0.886, 0.365, metal);
  const count = Math.ceil(width / 1.35);
  for (let i = 0; i <= count; i++) {
    const x = 0.03 + (width - 0.06) * i / count;
    a.tube(x, 0.55, 0.02, x, 0.82, 0.3, 0.028, metal, 0.028, 4);
    a.box(x - 0.016, 1.05, 0.03, x + 0.016, 2.15, 0.076, rim);
  }
}

export function shopFittings(k: Kit, a: Shape) {
  const l = k.plan.lot, w = k.w, d = k.d, z = d - COUNTER;
  if (l.biz === 'video') {
    shopFixtures(l, {
      face() {},
      box(x, v, end, back, y, h, side, screen) {
        if (y !== 2.05 || !screen) return;
        const tv = a.at(end, y, back, Math.PI);
        tubeTv(tv, 0.04, 0, 0.13, 0.72, screen, side.color);
        tv.box(0, 0, 0, 0.8, 0.035, 0.48, a.flat(dark));
        tv.box(0.32, 0.035, 0, 0.48, h - y, 0.15, a.flat(chrome));
      },
    });
  }
  if (l.biz === 'garage') {
    const cabinet = a.at(1.485, 0, d - 0.01, Math.PI);
    drawers(cabinet, 1.17, 0.95, 0.54, k.paint('steel', 0xc83c30, 0.6), 2, 4, chrome);
    shopFixtures(l, {
      face() {},
      box(x, v, end, back, y, h, paint) {
        if (paint.color !== 0x3a3a3c || paint.tex !== 'panel') return;
        const cx = (x + end) / 2, cz = (v + back) / 2;
        const count = Math.round(h / 0.22), step = h / count;
        for (let i = 0; i < count; i++) {
          if (k.drawn < 10400 && i === count - 1) tyre(a, cx, i * step, cz, 0.325, step);
          else a.lathe(cx, cz, [[0.29, i * step], [0.325, i * step + 0.04],
            [0.325, (i + 1) * step - 0.04], [0.29, (i + 1) * step], [0.16, (i + 1) * step]], a.flat(dark), 8);
        }
      },
    });
  }
  services(k, a);
  if (k.drawn < 11000) displays(k, a);
  if (l.biz === 'barber') {
    if (shopLevel(l) === 0) {
      const pole = a.at(-0.25, 1.2, -0.14), cap = a.flat(chrome);
      for (const y of [0, 0.9]) pole.lathe(0, 0, [[0, y], [0.13, y + 0.02], [0.13, y + 0.08], [0, y + 0.1]], cap, 8);
      pole.lathe(0, 0, [[0.1, 0.08], [0.1, 0.92]], k.paint('awning', 0xf06050, 0.4, 1), 10);
    }
    if (k.drawn < 11200) mirrorStation(a.at(w, 0, 0.9, -Math.PI / 2), z - 1.75);
  }
  if (l.biz === 'gas') {
    warmer(a.at(w * 0.45, 1.05, z + 0.1), 0.5, 0.4, 0.35);
  }
  if (l.biz === 'garden') {
    const lane = z - 0.85, lean = k.drawn > 10800;
    const side = a.at(w - 0.7, 0, 0.8, -Math.PI / 2);
    if (!lean) binFront(side, lane - 0.8, 0.7, false);
    a.box(w - 0.16, 2.36, 0.9, w, 2.41, lane, a.flat(dark));
    a.box(w - 0.13, 2.31, 0.9, w - 0.03, 2.36, lane, a.flat(0xffe9b4, 1));
    shopFixtures(l, {
      face() {},
      box(x, v, end, back, y, h, p) {
        if (p.tex !== 'leaves') return;
        const pot = a.at((x + end) / 2, y, (v + back) / 2);
        const clay = a.flat(0xb7603d);
        if (k.drawn > 11600) {
          pot.lathe(0, 0, [[0.13, 0], [0.18, 0.18], [0.23, (h - y) * 0.68], [0, h - y]], [clay, p, p], 5);
          return;
        }
        pot.lathe(0, 0, [[0.14, 0], [0.19, 0.17], [0.21, 0.17], [0.21, 0.215], [0, 0.215]], [clay, clay, a.flat(0xd08051), a.flat(0x442d20)], lean ? 5 : 8);
        if (!lean) a.box(x, y, v, end, y + 0.05, v + 0.035, clay);
        const rise = h - y - 0.21;
        for (let i = 0; i < (lean ? 1 : 3); i++) {
          const offset = i === 0 ? 0 : i === 1 ? -0.115 : 0.115;
          const r = rise * (i ? 0.33 : 0.5);
          pot.blob(offset, 0.21 + r, offset, 0.14, r, 0.14, p, v + i, 0.09, 5, 3);
        }
      },
    });
  }
  if (l.biz === 'diner') {
    const e = w - 1.5, x = 0.6 + Math.min(1.5, e / 3) * 2;
    if (k.drawn > 11500) {
      a.box(1.6, 1.05, z + 0.12, 2.2, 1.42, z + 0.5, a.flat(0xe8d0a0, 1), a.flat(chrome));
      return;
    }
    warmer(a.at(1.6, 1.05, z + 0.12), 0.6, 0.37, 0.38);
    a.tube(1.24, 0.96, z - 0.025, w - 0.04, 0.96, z - 0.025, 0.034, a.flat(chrome), 0.034, 8, true);
    if (e - x > 0.8) {
      for (const u of [x, e - 0.055]) a.box(u, 1.15, d - 0.3, u + 0.055, 1.75, d, a.flat(dark));
      a.block(x, 1.75, d - 0.29, e, 1.95, d, a.flat(chrome));
      a.box(x, 1.73, d - 0.27, e, 1.75, d - 0.19, a.flat(0xffebb0, 1));
      a.box(x, 1.09, d - 0.323, e, 1.155, d - 0.29, a.flat(dark));
    }
  }
  if (l.biz === 'bar') {
    barStools(l, counterStools(a, 0x2a2424, true));
    // A bar already full of people and props keeps its stools and goes without the brass.
    if (k.drawn > 11400) return;
    const brass = a.flat(0xd8b060), tap = a.at(w * 0.45, 1.05, z + 0.2);
    tap.box(0, 0, 0, 0.5, 0.026, 0.1, a.flat(dark));
    tap.tube(0.05, 0.21, 0.05, 0.45, 0.21, 0.05, 0.049, brass, 0.049, 8, true);
    for (const x of [0.09, 0.25, 0.41]) {
      tap.box(x - 0.023, 0, 0.027, x + 0.023, 0.21, 0.073, brass);
      tap.lathe(x, 0.05, [[0.012, 0.25], [0.027, 0.33], [0, 0.35]], a.flat(x === 0.25 ? 0x983828 : dark), 6);
      tap.box(x - 0.016, 0.155, 0.078, x + 0.016, 0.225, 0.1, a.flat(chrome));
    }
    a.tube(1.3, 0.15, z - 0.09, w - 0.1, 0.15, z - 0.09, 0.032, brass, 0.032, 6, true);
    for (let x = 1.4; x < w; x += 1.2) a.box(x, 0.13, z - 0.09, x + 0.035, 0.17, z, brass);
    for (let x = 0.3; x < w - 2; x += 0.65) {
      a.box(x, 0.05, d - 0.458, x + 0.018, 0.87, d - 0.45, a.flat(dark));
      a.box(x + 0.06, 0.65, d - 0.49, x + 0.19, 0.68, d - 0.45, brass);
    }
  }
  if (l.biz === 'laundry') {
    if (k.drawn > 9900) return;
    const count = washers(l), pairs = Math.floor((w - 1.7) / 0.95);
    drums(a.at(0.82, 0.05, 0.8 + count * 0.9, Math.PI / 2), count, 0.9, 0xe9e5da);
    for (const y of [0.05, 1.02]) drums(a.at(0.1 + pairs * 0.95, y, d - 0.52, Math.PI), pairs, 0.95, 0xc9d4dc);
    const box = a.at(0.86, 0.75, 1.44, Math.PI / 2);
    box.box(0.03, 0.04, 0, 0.25, 0.32, 0.025, a.flat(chrome));
    box.face(0.07, 0.2, 0.21, 0.23, 0.026, a.flat(dark));
    box.box(0.07, 0.085, 0.024, 0.21, 0.115, 0.054, a.flat(dark));
  }
}
