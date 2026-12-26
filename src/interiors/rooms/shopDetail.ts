import { spotsFor } from '../../sim/burglary';
import type { Shape } from '../../render/shape';
import type { Kit } from '../kit';
import { COUNTER, shopFixtures, shopSpot } from './shopfront';

// These details live in the nearby room mesh. The street still owns the large
// silhouettes, the collision boxes and the continuous tops that support goods.
const steel = 0xbac2c4, charcoal = 0x28262a, brass = 0xd49b4f, cream = 0xffedc0;

/** Local +z faces the viewer. Leave the middle of the panel open. */
export function frame(a: Shape, w: number, h: number, color = steel, r = 0.035, depth = 0.045) {
  const p = a.flat(color);
  for (const x of [0, w - r]) a.box(x, 0, 0, x + r, h, depth, p);
  for (const y of [0, h - r]) a.box(r, y, 0, w - r, y + r, depth, p);
}

/** Timber or enamel lips divide the printed stock. Keep long runs cheap. */
export function shelves(a: Shape, w: number, h: number, rows: number, color: number, bottles = false) {
  const p = a.flat(color), tag = a.flat(cream);
  const bays = Math.ceil(w / 1.65);
  for (let i = 0; i <= bays; i++) {
    const x = i * (w - 0.035) / bays;
    a.box(x, 0, 0, x + 0.035, h, 0.09, p);
  }
  for (let i = 0; i <= rows; i++) {
    const y = (h - 0.04) * i / rows;
    a.box(0, y, 0, w, y + 0.04, 0.105, p);
    if (i === rows) break;
    for (let j = 0; j < bays; j++) {
      const x = (j + 0.5) * w / bays;
      a.face(x - 0.065, y + 0.005, x + 0.065, y + 0.035, 0.107, tag);
    }
    if (bottles && !a.lite && w > 0.8) {
      const base = y + 0.04, height = Math.min(0.27, h / rows - 0.065);
      for (let j = 0; j < 3; j++) {
        const x = (i % 2 ? w - 0.36 : 0.12) + j * 0.105;
        a.lathe(x, 0.053, [[0.041, base], [0.041, base + height * 0.68], [0.018, base + height * 0.8], [0.018, base + height], [0, base + height]], a.flat([0x38583b, 0x843f25, 0xa37830][j]), 5);
        a.face(x - 0.026, base + 0.04, x + 0.026, base + 0.11, 0.094, tag);
      }
    }
  }
}

function checkout(k: Kit, a: Shape, w: number, z: number) {
  const l = k.plan.lot, trim = a.flat(charcoal), edge = a.flat(steel);
  const front = a.at(w, 0, z, Math.PI), span = w - 1.2;
  front.box(0, 0, 0, span, 0.105, 0.025, trim);
  front.box(0, 0.97, 0, span, 1.045, 0.045, edge);
  front.face(0, 0.98, span, 1.005, 0.046, trim);
  const panels = Math.ceil(span / 1.3);
  for (let i = 0; i <= panels; i++) {
    const x = (span - 0.025) * i / panels;
    front.box(x, 0.105, 0, x + 0.025, 0.97, 0.009, trim);
  }
  for (const kind of spotsFor(l.biz!)) {
    const q = shopSpot(l, kind);
    if (kind === 'counter') {
      frame(a.at(q.u - 0.31, 0.61, q.v - 0.049), 0.62, 0.3, charcoal, 0.02, 0.024);
      a.box(q.u - 0.09, 0.74, q.v - 0.03, q.u + 0.09, 0.78, q.v - 0.006, a.flat(brass));
    } else if (kind === 'safe') {
      const door = a.at(q.u - 0.24, 0.03, q.v + 0.36);
      frame(door, 0.48, 0.49, charcoal, 0.022, 0.016);
      door.tube(0.17, 0.26, 0, 0.17, 0.26, 0.047, 0.068, edge, 0.052, 8, true);
      for (const y of [0.06, 0.35]) door.box(0, y, 0, 0.048, y + 0.08, 0.034, edge);
    } else if (kind === 'case') {
      const display = front.at(w - q.u - 0.45, 0.53, 0.027);
      frame(display, 0.9, 0.47, brass, 0.027, 0.033);
      display.box(0.027, 0.215, 0, 0.873, 0.235, 0.028, edge);
    }
  }
}

export function shopDetail(k: Kit) {
  const l = k.plan.lot, a = k.shape(), w = k.w, d = k.d, z = d - COUNTER;
  checkout(k, a, w, z);
  // Replay the fixture layout to share exact panel bounds, including the
  // upstairs entrance cutout. Never advance the room decorator's RNG.
  shopFixtures(l, {
    box() {},
    face(x0, v0, x1, v1, y0, y1, paint) {
      if (v0 !== v1 || v0 < d - 0.1 || x1 - x0 < 0.4) return;
      const panel = a.at(x1, y0, v0, Math.PI), width = x1 - x0, height = y1 - y0;
      if (paint.tex === 'bottles' || paint.tex === 'shelf' || paint.tex === 'covers') {
        shelves(panel, width, height, Math.max(1, Math.round(height / 0.44)), 0x563c30, paint.tex === 'bottles');
      } else if (paint.tex === 'menu' || paint.tex === 'poster' || (y0 === 2.2 && y1 === 2.62)) {
        frame(panel, width, height, charcoal);
        panel.box(0, height, 0, width, height + 0.028, 0.085, a.flat(steel));
      }
    },
  });
}
