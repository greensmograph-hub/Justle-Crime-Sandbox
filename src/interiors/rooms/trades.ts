import { SHOP_CARS } from '../../render/indoorCars';
import * as M from '../../render/models';
import type { BizKind } from '../../world/city';
import { frame } from './shopDetail';
import { jewelryCase } from './shopDisplays';
import { BICYCLE } from '../../render/bicycleData';
import { RACK, show, type Shown } from '../onShow';
import type { Decorator, Kit, Side, Spot } from '../kit';

const SIDES: Side[] = ['right', 'left'];
/** Clothes on a rail: one thin box per few garments. */
const rail = (k: Kit) => (s: Spot) => { M.rail(s.art, s.w, 1.45, [0x2a2a30, 0xc83a4a, 0x3a5a9a, 0xe8e4dc, 0xd8a030, 0x4a7a4a], k.rnd); s.solid(0, 0, 0.03, s.w, 1.46, 0.47); };
const desk = (k: Kit, screen: number) => (s: Spot) => { const a = s.art; M.table(a, s.w, 0.65, 0.74, k.paint('wood', 0xb8a890), k.flat(0x5a5c62), true); s.solid(0, 0, 0, s.w, 0.74, 0.65); M.lcd(a, s.w / 2 - 0.26, 0.74, 0.16, k.paint('screen', screen, undefined, 1)); M.keyboard(a, s.w / 2 - 0.21, 0.74, 0.42); M.mouse(a, s.w / 2 + 0.28, 0.74, 0.44); M.mug(a, 0.14, 0.74, 0.4, 0xc04030); };
/** An open rack of whatever hums. */
const rack = (k: Kit, tex: 'gpus' | 'phoneGrid', tint = 0xffffff) => (s: Spot) => { const a = s.art, m = k.flat(0x3c4046); a.box(0.02, 0.02, 0, s.w - 0.02, 1.93, 0.42, k.flat(0x1c1e22)); s.face(0.04, 0.1, s.w - 0.04, 1.9, 0.43, k.paint(tex, tint, 0.9, 1)); for (const x of [0, s.w - 0.04]) a.block(x, 0, 0, x + 0.04, 1.97, 0.5, m); for (let i = 0; i < 5; i++) a.block(0.04, 0.03 + i * 0.465, 0.4, s.w - 0.04, 0.065 + i * 0.465, 0.49, m); s.solid(0, 0, 0, s.w, 1.95, 0.5); };

/** As many as suit the size of the shop: `n` in an ordinary one. */
const many = (k: Kit, n: number) => Math.max(1, Math.round(n * Math.min(2.2, Math.max(0.5, (k.w * k.d) / 65))));
/** Shop floors of the newer business types, by kind. Kept apart from the original shops so both can grow side by side. */
export const TRADES: Partial<Record<BizKind, Decorator>> = {
  gallery: k => {
    // The left wall is kept bare: an owner's own pictures hang there, once the dealer's things have gone. See render/art.ts.
    const white = k.paint('plaster', 0xf4f0e8, 2);
    for (let i = many(k, 3); i > 0; i--) { const s = k.against(1.2, 0.1, 2.2, 0.8, ['right']); if (s) {
      const height = 0.7 + k.rnd() * 0.3;
      k.trim.push(() => frame(s.art.at(0.144, 1.394, 0.033), 0.912, height - 0.088, 0xd2b57a, 0.009, 0.009));
      M.picture(s.art, 0.1, 1.35, 1, height, k.paint('wood', i % 2 ? 0xc89a4c : 0x4a3626), k.paint('art', [0xffffff, 0xf0d8c0, 0xc8d8f0][i % 3]));
    } }
    for (let i = many(k, 1); i > 0; i--) { const p = k.middle(0.7, 0.7, 0.8); if (!p) break; p.box(0.12, 0, 0.12, 0.58, 1, 0.58, white);
      k.trim.push(() => {
        const a = p.art;
        a.box(0.118, 0.012, 0.118, 0.582, 0.065, 0.582, k.flat(0x524f49));
        a.loft([0.116, 0.116, 0.584, 0.584], 0.967, [0.13, 0.13, 0.57, 0.57], 1, k.flat(0xd6cebf), null);
      });
      M.plant(p.art, 0.35, 0.35, 0.45, 0xd8d0c0, k.rnd, 0.16); p.solid(0.12, 0, 0.12, 0.58, 1.5, 0.58); if (i === 1) p.person(1.1, 0.35, 'guest', true); }
    const t = k.middle(1.3, 0.45, 0.8); if (t) { M.bench(t.art, 1.3, k.paint('wood', 0xa87c50)); t.solid(0, 0, 0, 1.3, 0.45, 0.45); }
    for (let v = 1.4; v < k.d - 2.4; v += 2.6) k.lamp(k.w / 2, v, 1.2, 0.14, 0xfff4e0);
  },
  cycles: k => {
    // Bicycles for sale along the walls and across the middle, two high where there is room. render/bicycles.ts draws them, with the same model that is ridden.
    const L = BICYCLE.len + 0.1, list: Shown[] = [];
    const stand = (s: Spot, two: boolean) => {
      k.trim.push(() => {
        const a = s.art, metal = k.flat(0x717880), stop = k.flat(0xd4a42a);
        for (const x of [0.05, s.w - 0.05]) {
          for (const y of two ? [0.06, 1.06] : [0.06]) {
            a.box(x - 0.023, y, s.d / 2 - 0.076, x + 0.023, y + 0.085, s.d / 2 + 0.076, stop);
          }
          for (const z of [0.04, s.d - 0.1]) a.box(x - 0.04, 0, z, x + 0.04, 0.045, z + 0.06, metal);
          if (two) a.tube(x, 0.63, 0.04, x, 1.015, s.d / 2, 0.021, metal, 0.021, 4);
        }
      });
      RACK(s.art, s.w, s.d, two); s.solid(0, 0, 0, s.w, two ? 2 : 1.1, s.d);
      for (const y of two ? [0.06, 1.06] : [0.06]) { const i = list.length, [x0, h, z0] = s.art.world(s.w / 2, y, s.d / 2), [x1, , z1] = s.art.world(s.w / 2 + 1, y, s.d / 2), grade = ([1, 2, 0] as const)[i % 3]; list.push({ x: x0, y: h, z: z0, yaw: Math.atan2(-(x1 - x0), -(z1 - z0)), grade, seed: k.plan.lot.id * 7 + i }); }
    };
    for (let i = Math.min(3, many(k, 2)); i > 0; i--) { const s = k.against(L, 0.6, 2, 0.8, SIDES); if (s) stand(s, true); }
    for (let i = Math.min(2, many(k, 1)); i > 0; i--) { const s = k.middle(L, 0.6, 0.7); if (s) { stand(s, false); if (i === 1) s.person(s.w / 2, 1.05, 'guest', true); } }
    const w = k.against(1.5, 0.55, 1.5, 0.5, SIDES); if (w) { M.drawers(w.art, 1.5, 0.85, 0.55, k.paint('steel', 0x3a6a8a), 3, 3, 0xc4c8cc); w.solid(0, 0, 0, 1.5, 0.85, 0.55); w.face(0, 1, 1.5, 1.75, 0.005, k.flat(0x3a3c40)); M.tools(w.art, 0, 1.2, 1.5, k.rnd); }
    const t = k.against(0.7, 0.7, 0.9, 0, SIDES); if (t) { for (let n = 0; n < 5; n++) M.tyre(t.art, 0.33, n * 0.05, 0.35); t.solid(0.02, 0, 0.02, 0.68, 0.3, 0.68); }
    k.hang(0.8, 1.2, 2, k.paint('poster', 0x70c0c8), SIDES); show(k.plan.lot, list);
  },
  streetwear: k => {
    for (let i = many(k, 2); i > 0; i--) { const s = k.against(1.7, 0.5, 1.5, 0.7, SIDES) ?? k.against(1.1, 0.5, 1.5, 0.7, SIDES); if (s) rail(k)(s); }
    const t = k.middle(1.3, 0.7, 0.8); if (t) { M.table(t.art, 1.3, 0.7, 0.6, k.paint('wood', 0xd8c8b0), k.flat(0x24262a), true); t.solid(0, 0, 0, 1.3, 0.6, 0.7); k.trim.push(() => {
      for (let i = 0; i < 4; i++) {
        const x = 0.1 + i * 0.3;
        t.art.box(x, 0.615, 0.64, x + 0.2, 0.626, 0.661, k.flat(0x343039));
      }
    });
    for (let i = 0; i < 4; i++) for (const z of [0.04, 0.37]) M.folded(t.art, 0.07 + i * 0.3, 0.6, z, 0.26, 0.29, k.rng.int(1, 4), [[0xe05a7a, 0x2a2a30, 0xe8c040, 0x5a8ac0][(i + (z > 0.1 ? 1 : 0)) % 4]], k.rnd); }
    for (const c of [0xff4a7a, 0x40d0e0]) k.hang(0.9, 2, 2.1, k.flat(c, 1), SIDES, undefined, a => {
      frame(a.at(0, 2, 0.03), 0.9, 0.1, 0x2c2c30, 0.015);
    });
    k.hang(0.7, 1.2, 1.9, k.flat(0x1c1c22), SIDES, undefined, a => {
      frame(a.at(0, 1.2, 0.03), 0.7, 0.7, 0x15161a);
      a.face(0.036, 1.236, 0.664, 1.864, 0.034, k.flat(0x98abb3));
      a.quad([0.06, 1.29, 0.036], [0.14, 1.29, 0.036], [0.54, 1.81, 0.036], [0.46, 1.81, 0.036], k.flat(0xc2d0d4));
    });
  },
  jewelry: k => {
    const glass = (s: Spot) => { const a = s.art, b = k.flat(0xd0a850); M.wardrobe(a, s.w, 0.72, 0.53, k.paint('wood', 0x7a4640)); a.box(0.02, 0.72, 0.02, s.w - 0.02, 0.75, 0.53, b, k.paint('jewels', 0xffffff, 0.6, 1)); jewelryCase(k, s); for (const z of [0.02, 0.53]) a.tube(0, 0.985, z, s.w, 0.985, z, 0.012, b, 0.012, 5); for (const x of [0.02, s.w - 0.02]) for (const z of [0.02, 0.53]) a.tube(x, 0.74, z, x, 0.99, z, 0.012, b, 0.012, 5); s.solid(0, 0, 0, s.w, 1, 0.55); };
    for (let i = many(k, 2); i > 0; i--) { const s = k.against(1.7, 0.55, 1, 0.8, SIDES) ?? k.against(1.1, 0.55, 1, 0.8, SIDES); if (s) { glass(s); if (k.rng.chance(0.5)) s.person(s.w / 2, 0.95, 'guest', true); } }
    const m = k.middle(1.5, 0.55, 0.8); if (m) glass(m);
    for (let i = 0; i < 2; i++) k.hang(0.9, 1.3, 1.9, k.paint('jewels', 0xffffff, undefined, 1), SIDES);
    k.lamp(k.w / 2, k.d * 0.35, 1.6, 0.12, 0xffe8b0);
  },
  chop: k => {
    for (const u of k.w > 8 ? [0.3, 0.7] : [0.5]) k.lamp(k.w * u, k.d * 0.42, 1.4, 0.2, 0xf4fcff);
    // A stripped shell up on stands, with its doors and wheels round the walls.
    for (let i = Math.min(3, many(k, 1)); i > 0; i--) {
      const c = k.middle(4.4, 2.1, 0.5) ?? k.middle(3.4, 1.8, 0.2); if (!c) break;
      for (const x of [c.w * 0.2, c.w * 0.8 - 0.2]) for (const z of [0.3, c.d - 0.5]) {
        c.solid(x, 0, z, x + 0.2, 0.42, z + 0.2);
        const stand = c.art.at(x, 0, z), yellow = k.flat(0xc8a020);
        c.box(x + 0.04, 0, z + 0.02, x + 0.16, 0.42, z + 0.18, yellow, undefined, false);
        k.trim.push(() => {
          stand.loft([0, 0, 0.2, 0.2], 0, [0.04, 0.04, 0.16, 0.16], 0.12, yellow);
          stand.box(0, 0.365, 0.02, 0.2, 0.42, 0.18, k.flat(0x393c40));
          stand.box(0.04, 0.235, 0.04, 0.16, 0.28, 0.16, k.flat(0x5a5856));
        });
      }
      c.car(c.w / 2, c.d / 2, 0.18, k.rng.pick(SHOP_CARS), k.rng.int(0, 99), 'stripped', c.w); c.solid(0.1, 0, 0.1, c.w - 0.1, 1.4, c.d - 0.1); c.person(c.w * 0.5, c.d + 0.35, 'worker', true);
    }
    const b = k.against(1.6, 0.6, 1.5, 0.5, SIDES); if (b) { M.drawers(b.art, 1.6, 0.85, 0.6, k.paint('steel', 0xc04a3a), 3, 4, 0xc4c8cc); b.solid(0, 0, 0, 1.6, 0.85, 0.6); b.face(0, 1, 1.6, 1.75, 0.005, k.flat(0x3a3c40)); M.tools(b.art, 0, 1.2, 1.6, k.rnd); }
    for (let i = many(k, 2); i > 0; i--) { const s = k.against(0.65, 0.65, 0.9, 0, SIDES); if (s) { for (let n = 0; n < 4; n++) M.tyre(s.art, 0.32 + 0.015 * (n % 2), n * 0.19, 0.32); s.solid(0.02, 0, 0.02, 0.62, 0.76, 0.62); } }
  },
  miner: k => {
    for (let i = many(k, 3); i > 0; i--) { const s = k.against(1.2, 0.5, 1.95, 0.7, SIDES); if (s) rack(k, 'gpus')(s); }
    // Aisles of rigs across the floor, as many as fit.
    k.rows(1.2, 0.5, 0.9, 1.1, s => rack(k, 'gpus')(s), many(k, 3) + 1);
    k.trim.push(() => {
      const duct = k.shape().at(0, k.ceil - 0.4, k.d * 0.4), metal = k.flat(0x646d76);
      const n = Math.ceil(k.w / 1.6);
      for (let i = 0; i <= n; i++) {
        const x = 0.05 + (k.w - 0.17) * i / n;
        duct.box(x, -0.012, -0.012, x + 0.07, 0.334, 0.412, metal);
        duct.box(x, 0.334, 0.05, x + 0.07, 0.4, 0.35, metal);
      }
      for (let x = 0.32; x < k.w - 0.7; x += 2.4) {
        duct.box(x, -0.014, 0.06, x + 0.45, 0, 0.34, k.flat(0x272c32));
        for (let i = 0; i < 6; i++) duct.box(x + 0.075 * i, -0.026, 0.06, x + 0.075 * i + 0.03, -0.014, 0.34, metal);
      }
    });
    k.box(0.05, k.ceil - 0.4, k.d * 0.4, k.w - 0.05, k.ceil - 0.08, k.d * 0.4 + 0.4, k.paint('steel', 0xc0c4c8, 1.5)); k.lamp(k.w / 2, k.d * 0.25, 0.9, 0.12, 0x70b0ff);
  },
  clicks: k => {
    for (let i = 0; i < many(k, 3); i++) { const s = k.against(1.4, 0.5, 1.95, 0.8, SIDES); if (s) { rack(k, 'phoneGrid')(s); if (i < 2) s.person(0.7, 0.95, 'worker', true); } }
    k.rows(1.2, 0.65, 0.9, 1, (s, i) => { desk(k, [0xf0a0b0, 0x90d0a0][i % 2])(s);
      k.trim.push(() => {
        const a = s.art, panel = k.flat(0x66727c);
        a.box(0.07, 0.27, 0.055, s.w - 0.07, 0.7, 0.087, panel);
        for (const x of [0.042, s.w - 0.07]) a.box(x, 0.13, 0.055, x + 0.028, 0.7, 0.58, panel);
      });
      if (i % 2) s.person(0.6, 0.95, 'worker', true); }, many(k, 2)); for (let v = 1.5; v < k.d - 2.5; v += 3) k.lamp(k.w / 2, v, 1.4, 0.2, 0xe8f4ff);
    k.hang(1.1, 1.2, 1.8, k.flat(0x40d070, 1), SIDES, undefined,
      a => frame(a.at(0, 1.2, 0.03), 1.1, 0.6, 0x384c48));
  },
  render: k => {
    for (let i = many(k, 3); i > 0; i--) { const s = k.against(0.8, 0.5, 1.95, 0.6, SIDES); if (s) rack(k, 'gpus', 0xc0a0ff)(s); }
    k.rows(1.2, 0.65, 0.85, 1, (s, i) => { desk(k, [0xe07040, 0x50b0d0, 0x90d060][i % 3])(s); if (i < 2) s.person(s.w / 2, 0.95, 'worker', true); }, many(k, 3));
    k.hang(1.2, 1.1, 1.9, k.flat(0x604a90, 1), SIDES, undefined,
      a => frame(a.at(0, 1.1, 0.03), 1.2, 0.8, 0x242838)); k.lamp(k.w / 2, k.d * 0.3, 0.8, 0.12, 0xb090ff);
  },
};
