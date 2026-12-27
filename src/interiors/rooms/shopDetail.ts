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

/** Where the boards are painted on each stock picture, in parts of one repeat of it, measured up from its foot.
 * See the pictures themselves: `shelf` in render/surfaces.ts, `bottles` and `covers` in interiors/tiles. */
const BOARDS = { shelf: { every: 0.25, thick: 1 / 32 }, bottles: { every: 0.5, thick: 1 / 16 }, covers: { every: 0.25, thick: 1 / 32 } };
export type Stock = keyof typeof BOARDS;

/** A lip and price tags on each painted shelf board, so that none of them crosses the goods. `scale` is the picture's repeat
 * in metres; without one it covers the panel once. */
export function shelves(a: Shape, w: number, h: number, stock: Stock, scale: number | undefined, color: number) {
  const p = a.flat(color), tag = a.flat(cream), repeat = scale || h;
  const every = BOARDS[stock].every * repeat, thick = BOARDS[stock].thick * repeat, bays = Math.ceil(w / 1.65);
  for (const x of [0, w - 0.035]) a.box(x, 0, 0, x + 0.035, h, 0.035, p);
  for (let i = 0; i * every + thick <= h; i++) {
    const y = i * every, top = y + thick;
    a.box(0, y, 0, w, top, 0.035, p);
    for (let j = 0; j < bays; j++) {
      const x = (j + 0.5) * w / bays;
      a.face(x - 0.065, y + thick * 0.15, x + 0.065, top - thick * 0.15, 0.039, tag);
    }
    const height = Math.min(0.27, every - thick - 0.035);
    if (stock === 'bottles' && !a.lite && w > 0.8 && height > 0.12 && top + height <= h) {
      const at = i % 2 ? w - 0.36 : 0.12;
      a.box(at - 0.06, y, 0, at + 0.165, top, 0.1, p);
      for (let j = 0; j < 2; j++) {
        const x = at + j * 0.105;
        a.lathe(x, 0.053, [[0.041, top], [0.041, top + height * 0.68], [0.018, top + height * 0.8], [0.018, top + height], [0, top + height]], a.flat([0x38583b, 0x843f25, 0xa37830][j]), 5);
        a.face(x - 0.024, top + 0.04, x + 0.024, top + 0.11, 0.096, tag);
      }
    }
  }
}

function checkout(k: Kit, a: Shape, w: number, z: number) {
  const l = k.plan.lot, trim = a.flat(charcoal), edge = a.flat(steel);
  const front = a.at(w, 0, z, Math.PI), span = w - 1.2;
  front.box(0, 0, 0, span, 0.105, 0.025, trim);
  front.box(0, 0.97, 0, span, 1.045, 0.045, edge);
  front.face(0, 0.98, span, 1.005, 0.052, trim);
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

export function shopDetail(k: Kit, a: Shape) {
  const l = k.plan.lot, w = k.w, d = k.d, z = d - COUNTER;
  checkout(k, a, w, z);
  if (l.biz === 'tattoo') {
    const width = w - 1.4, front = a.at(w - 0.1, 0.25, z - 0.02, Math.PI);
    frame(front, width, 0.7, 0x191719, 0.056, 0.07);
    front.box(0, 0.33, 0, width, 0.36, 0.066, a.flat(steel));
    for (let x = 0.65; x < width - 0.1; x += 0.65) {
      front.box(x, 0, 0, x + 0.025, 0.7, 0.068, a.flat(charcoal));
      front.box(x - 0.28, 0.58, 0, x - 0.25, 0.645, 0.04, a.flat(brass));
    }
  }
  if (l.biz === 'gym') {
    const panel = a.at(w - 0.1, 0.2, z - 0.026, Math.PI);
    frame(panel, w - 1.4, 0.66, 0xac3028, 0.075, 0.05);
    panel.face(0.075, 0.075, w - 1.475, 0.585, 0.001, a.flat(0x262830));
    for (let x = 0.25; x < w - 1.6; x += 0.36) panel.face(x, 0.075, x + 0.045, 0.585, 0.025, a.flat(steel));
  }
  if (l.biz === 'pawn') grille(a, w, z + 0.3, 0.32, 0x444446);
  if (l.biz === 'liquor') grille(a, w, z + 0.3, 0.4, 0x4b4842);
  // Replay the fixture layout to share exact panel bounds, including the
  // upstairs entrance cutout. Never advance the room decorator's RNG.
  shopFixtures(l, {
    box() {},
    face(x0, v0, x1, v1, y0, y1, paint) {
      if (v0 !== v1 || v0 < d - 0.1 || x1 - x0 < 0.4) return;
      const panel = a.at(x1, y0, v0, Math.PI), width = x1 - x0, height = y1 - y0;
      if (l.biz === 'streetwear' && paint.tex === 'cloth') {
        if (y0 === 0.3) {
          panel.tube(0, 1.56, 0.11, width, 1.56, 0.11, 0.024, a.flat(steel), 0.024, 6);
          for (const x of [0, width - 0.055]) panel.box(x, 1.53, 0, x + 0.055, 1.59, 0.13, a.flat(steel));
        } else {
          const mid = width / 2;
          panel.box(mid - 0.02, 0.73, 0.07, mid + 0.02, 0.86, 0.11, a.flat(steel));
          panel.box(0.04, 0, 0.04, width - 0.04, 0.75, 0.12, paint);
          panel.box(-0.035, 0.5, 0.03, width + 0.035, 0.73, 0.115, paint);
          panel.face(mid - 0.085, 0.67, mid + 0.085, 0.75, 0.122, a.flat(charcoal));
        }
      } else if (l.biz === 'jewelry' && paint.tex === 'jewels') {
        frame(panel, width, height, brass);
        for (let x = 0.9; x < width; x += 0.9) panel.box(x, 0, 0, x + 0.025, height, 0.065, a.flat(brass));
        for (const y of [0.05, 0.7]) panel.box(0, y, 0, width, y + 0.035, 0.12, a.flat(0x391e25));
      } else if ((l.biz === 'garage' || l.biz === 'chop' || l.biz === 'cycles') && paint.tex === 'tools') {
        frame(panel, width, height, charcoal);
        for (let x = 0.14; x < width; x += 0.29) {
          panel.box(x, height - 0.2, 0, x + 0.022, height - 0.18, 0.075, a.flat(steel));
          panel.box(x, height - 0.18, 0.052, x + 0.022, height - 0.14, 0.075, a.flat(steel));
        }
      } else if (l.biz === 'tattoo' && paint.tex === 'covers') {
        const n = Math.ceil(width / 0.82);
        for (let i = 0; i < n; i++) frame(panel.at(i * width / n, 0, 0), width / n, height, charcoal, 0.026);
        panel.box(0, height / 2, 0, width, height / 2 + 0.04, 0.04, a.flat(charcoal));
        panel.box(0, height - 0.05, 0, width, height, 0.1, a.flat(0xffe5cc, 1));
        return;
      } else if (l.biz === 'gym' && y1 === 2.1) {
        frame(panel, width, height, charcoal);
        if (paint.tex === 'cloth') {
          panel.box(0, 0, 0, width, 0.075, 0.24, a.flat(steel));
          panel.tube(0, height - 0.12, 0.1, width, height - 0.12, 0.1, 0.025, a.flat(steel), 0.025, 6);
          for (let x = 0.19; x < width - 0.15; x += 0.38) {
            const shirt = a.flat(x % 0.76 < 0.38 ? 0xb53226 : 0x242939);
            panel.box(x - 0.125, height - 0.66, 0.06, x + 0.125, height - 0.16, 0.13, shirt);
            panel.face(x - 0.175, height - 0.3, x + 0.175, height - 0.16, 0.12, shirt);
            panel.face(x - 0.03, height - 0.16, x + 0.03, height - 0.12, 0.11, a.flat(steel));
          }
        }
        return;
      }

      if (paint.tex === 'bottles' || paint.tex === 'shelf' || paint.tex === 'covers') {
        shelves(panel, width, height, paint.tex, paint.scale, 0x563c30);
      } else if (paint.tex === 'menu' || paint.tex === 'poster' || (y0 === 2.2 && y1 === 2.62)) {
        frame(panel, width, height, charcoal);
        panel.box(0, height, 0, width, height + 0.028, 0.085, a.flat(steel));
      }
    },
  });
}

/** Open display with a continuous top. Reserve space for the existing till
 * when both objects share the counter, including in a narrow corner shop. */
export function warmer(a: Shape, w: number, h: number, d: number, gap?: number) {
  const rim = a.flat(steel), enamel = a.flat(0xb83f2b), bun = a.flat(0xe69945);
  if (gap === undefined) a.block(0, h - 0.055, 0, w, h, d, rim, rim, 0.008);
  a.box(0, h - 0.065, 0, w, h - 0.055, d, a.flat(cream, 1));
  for (const x of [0, w - 0.024]) for (const z of [0, d - 0.024]) a.box(x, 0, z, x + 0.024, h - 0.065, z + 0.024, rim);
  const n = Math.max(1, Math.floor(w / 0.24));
  for (let i = 0; i < n; i++) {
    const x = i * w / n, end = (i + 1) * w / n;
    if (gap !== undefined && end > gap && x < gap + 0.4) continue;
    a.box(x, 0, 0, end, 0.065, d, enamel, rim);
    for (const y of [0.065, h * 0.51]) {
      if (y > 0.065) a.box(x, y - 0.016, 0.01, end, y, d - 0.01, rim);
      for (const v of [0.29, 0.71]) a.block(x + 0.035, y, d * (v - 0.15), end - 0.035, y + 0.074, d * (v + 0.15), bun, bun, 0.025);
    }
  }
}

export function coffee(a: Shape) {
  const black = a.flat(charcoal), metal = a.flat(steel), red = a.flat(0xcc4020);
  a.block(0, 0, 0, 0.36, 0.07, 0.32, black);
  a.box(0.015, 0.07, 0, 0.345, 0.38, 0.073, metal);

  a.face(0.04, 0.4, 0.09, 0.45, 0.322, red);
  a.can(0.18, 0.19, 0.045, 0.337, 0.38, black);
  a.can(0.18, 0.19, 0.118, 0.07, 0.086, metal);
  a.lathe(0.18, 0.19, [[0.086, 0.086], [0.115, 0.13], [0.115, 0.225], [0.073, 0.28], [0.085, 0.3], [0, 0.3]], [metal, a.flat(0x673923), metal, red, black], 8);
  for (const y of [0.145, 0.245]) a.box(0.25, y, 0.17, 0.35, y + 0.025, 0.21, black);
  a.box(0.324, 0.17, 0.17, 0.35, 0.245, 0.21, black);
  a.tube(0.12, 0.24, 0.19, 0.04, 0.3, 0.19, 0.026, metal, 0.018, 5);
  a.can(0.18, 0.16, 0.132, 0.5, 0.518, metal);

}

export function cooler(a: Shape, w: number, n: number) {
  const p = a.flat(steel), trim = a.flat(charcoal);
  for (let i = 0; i < n; i++) {
    const door = a.at(i * w / n, 0, 0);
    frame(door.at(0, 0.14, 0), w / n, 1.56, steel, 0.045);
    const x = i % 2 ? 0.085 : w / n - 0.115;
    door.box(x, 0.7, 0.015, x + 0.03, 1.21, 0.073, trim);
    for (const y of [0.035, 0.067, 0.099]) door.face(0.06, y, w / n - 0.06, y + 0.014, 0.01, trim);
    door.box(0, 1.69, 0, w / n, 1.73, 0.05, p);
    door.face(0.1, 1.79, w / n - 0.1, 1.83, 0.04, a.flat(cream, 1));
  }
}

export function aisleEnd(a: Shape, w: number, d: number, accent: number, header = 1.35) {
  const trim = a.flat(steel), label = a.flat(cream);
  a.box(0, header, d / 2 - 0.018, w, header + 0.15, d / 2 - 0.001, a.flat(accent));
  for (const y of [header, header + 0.135]) a.box(0, y, d / 2 - 0.025, w, y + 0.015, d / 2 + 0.025, trim);
  for (let i = 0; i < 3; i++) {
    const x = 0.06 + i * 0.11;
    a.box(x, header, 0.04, x + 0.098, header + 0.125, 0.12, a.flat([0xc8452a, 0xe69b33, 0x478879][i]));
    a.face(x, header + 0.04, x + 0.098, header + 0.095, 0.122, label);
  }
  for (const y of [0.12, 0.43, 0.74, 1.05]) a.box(0, y, 0, 0.033, y + 0.023, d, trim);
}

/** Repeated slats and dividers on the existing full-width planter or produce bin. */
export function binFront(a: Shape, width: number, h: number, fruit: boolean) {
  const n = Math.ceil(width / 0.85), step = width / n;
  const oak = a.flat(0xbf8345), edges = a.flat(0x684228);
  for (let i = 0; i <= n; i++) {
    const x = (width - 0.04) * i / n;
    a.box(x, 0, 0, x + 0.04, h, 0.03, edges);
    if (i === n) continue;
    if (fruit) {
      a.box(i * step, h, -0.68, i * step + 0.035, h + 0.085, 0, oak);
      const p = a.flat([0x9db843, 0xe6a529, 0xb73420][i % 3]);
      for (let j = 1; j <= 3; j++) a.lathe((i + j / 4) * step, -0.105, [[0.05, h], [0.076, h + 0.053], [0.04, h + 0.12], [0, h + 0.125]], p, 5);
    }
  }
  for (const y of [0.06, h * 0.5, h - 0.065]) a.box(0, y, 0.001, width, y + 0.06, 0.035, oak);
}

/** Match the thin bars on the street mesh, including the transaction opening. */
export function grille(a: Shape, w: number, z: number, spacing: number, color: number) {
  const height = spacing === 0.32 ? 2.6 : 2.3;
  const opening = spacing === 0.32 ? 1.75 : 1.98;
  const p = a.flat(color), n = Math.min(spacing === 0.4 ? 14 : 20, Math.floor((w - 1.2) / spacing));
  for (let i = 0; i <= n; i++) {
    const x = 1.22 + i * (w - 1.3) / n;
    if (Math.abs(x - w / 2) > 0.5) a.box(x, 1.05, z - 0.018, x + 0.03, height, z + 0.018, p);
    else if (height > 2.3) a.box(x, opening, z - 0.018, x + 0.04, height, z + 0.018, p);
  }
  for (const h of [opening, height]) a.box(1.2, h - 0.04, z - 0.028, w, h, z + 0.028, p);
  for (const x of [w / 2 - 0.52, w / 2 + 0.48]) a.box(x, 1.05, z - 0.03, x + 0.04, opening, z + 0.03, p);
}
