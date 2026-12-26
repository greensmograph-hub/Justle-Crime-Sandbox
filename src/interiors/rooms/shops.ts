import { SHOP_CARS } from '../../render/indoorCars';
import * as M from '../../render/models';
import type { BizKind } from '../../world/city';
import type { RoomKind } from '../../world/interior';
import type { Decorator, Kit, Skin, Spot } from '../kit';
import { aisleEnd, binFront, coffee, cooler, frame, shelves, warmer } from './shopDetail';
import { caseFront, demoPlinth, tapes, velvet } from './shopDisplays';
import { mirrorStation } from './shopFittings';
import { BAR } from './nightlife';
import { arcade, atBooth, atTable, booth, fridge, gondola, jukebox, maybe, plant, posters, put, rows, showcase, table, telly, terminal, type Zone } from './props';
import { COUNTER, plan, shopLook, type Floor } from './shopfront';
import { PARADES, flair } from './parades';
import { TRADES } from './trades';

/**
 * The public side of every business. What is here appears when the player comes close, and goes when they own the place.
 * The counter, walls and large fixtures are always drawn: see shopfront.ts.
 */
export const SHOP_SKINS: Partial<Record<RoomKind, Skin | Skin[]>> = { shop: { wall: { tex: 'plaster' }, floor: { tex: 'tiles' }, glow: 0.95 } };

const strips = (k: Kit) => { const n = Math.max(1, Math.min(4, Math.round(k.w / 3.4))); for (let i = 0; i < n; i++) k.lamp(((i + 0.5) * k.w) / n, k.d * 0.42, 1.4, 0.2, 0xf4fcff); };
const halves = (f: Floor, g: (z: Zone, i: number) => void) => { g(f.left, 0); g(f.right, 1); };
const deep = (z: Zone) => z.v1 - z.v0, breadth = (z: Zone) => z.u1 - z.u0;
/** Somebody waiting at the counter or looking around in the clear space. */
const shopper = (k: Kit, n: number, chance = 0.6) => { for (let i = 0; i < n; i++) if (k.rng.chance(chance)) { const u = i ? 1.6 + k.rng.next() * (k.w - 2.8) : k.w / 2 - 0.9, v = k.d - COUNTER - 0.55; k.person(u, v, 'guest', 0, 1); } };
/** Free wall on the left, from the street to the counter. */
const wall = (k: Kit) => k.frame('left', 0, 0, k.d, 0.05);

const corner: Decorator = k => {
  strips(k); const f = plan(k), { s } = f;
  const chest = put(k, 'left', 0, 1, Math.min(1.6, deep(f.all)), 0.75); if (chest) { chest.box(0, 0, 0, chest.w, 0.85, 0.75, k.flat(0xe8ecf0), k.flat(0xa8d0e0, 1)); k.trim.push(() => { frame(chest.art.at(0.02, 0.28, 0.75), chest.w - 0.04, 0.44); chest.art.box(chest.w / 2 - 0.015, 0.85, 0, chest.w / 2 + 0.015, 0.866, 0.75, k.flat(0x68747c)); }); chest.face(0.08, 0.3, chest.w - 0.08, 0.7, 0.77, k.flat(0x3a88c8)); wall(k).face(1, 1.2, 1 + chest.w, 2.1, 0.03, k.paint('menu', 0xc0e8ff, undefined, 1)); }
  halves(f, (z, i) => {
    const y = { ...z, u0: z.u0 + (i ? 0.1 : 0.95), u1: z.u1 - 0.1 }; let n = 0;
    if (s.v === 2) rows(k, y, 'back', 1.2, 0.9, 0.9, 0.8, c => { const a = c.art, wd = k.paint('wood', 0xc8a070); a.box(0.03, 0, 0.47, 1.17, 0.42, 0.88, wd, undefined, false); a.box(0.03, 0, 0.02, 1.17, 0.75, 0.45, wd, undefined, false); for (const [x, col] of [[0, 0xe08040], [0.6, 0xc83c34]] as const) { M.produce(a, x, 0.42, 0.46, 0.58, 0.44, k.rng.pick([col, 0xe8c840, 0x8ab040, 0x9a3a60]), k.rnd); M.produce(a, x, 0.75, 0, 0.58, 0.44, k.rng.pick([col, 0x6aa038, 0xd8b050]), k.rnd); } c.solid(0, 0, 0, 1.2, 0.95, 0.9); c.face(0.4, 0.95, 0.8, 1.2, 0.2, k.flat(0xf8f0d0)); }, 5);
    else rows(k, y, s.v ? 'left' : 'back', Math.min(s.v ? deep(z) : breadth(y), s.v ? 2.6 : 1.7), 0.6, 0.95, 0.9, c => { gondola(k, c, n % 2 ? 'covers' : 'shelf', k.rng.pick([0xffffff, 0xfff0d0, 0xe0f0ff])); c.face(0, 1.35, c.w, 1.5, c.d / 2, k.flat(s.accent)); k.trim.push(() => aisleEnd(c.art, c.w, c.d, s.accent)); if (n++ < 2) { M.carton(c.art, c.w - 0.42, 1.35, 0.1, c.w - 0.1, 1.58, 0.5, 0xffffff, true); } }, 5);
  });
  const mags = put(k, 'left', 0, 1 + 1.7, 0.9, 0.35); if (mags) {
    mags.box(0, 0.3, 0, 0.9, 1.5, 0.35, k.paint('covers', 0xffffff, 1));
    k.trim.push(() => {
      mags.art.box(0.06, 0, 0.03, 0.84, 0.3, 0.31, k.flat(0x46352b));
      shelves(mags.art.at(0, 0.3, 0.351), 0.9, 1.2, 'covers', 1, 0x78432c);
    });
  }
  if (s.v !== 2) {
    const n = Math.max(1, Math.floor((k.d - COUNTER - 1.65) / 0.9));
    k.trim.push(() => cooler(k.shape().at(k.w - 0.7, 0, 0.8, -Math.PI / 2), n * 0.9, n));
  } else {
    k.trim.push(() => binFront(k.shape().at(k.w - 0.7, 0, 0.8, -Math.PI / 2), k.d - COUNTER - 1.65, 0.75, true));
  }
  if (s.v === 0) {
    const z = k.d - COUNTER;
    k.box(k.w - 2.6, 1.445, z + 0.05, k.w - 1.2, 1.5, z + 0.55, k.flat(0xaeb8bc));
    const a = k.shape(), brewer = a.at(1.68, 1.05, z + 0.46, Math.PI);
    a.block(1.32, 1.43, z + 0.14, 1.68, 1.55, z + 0.46, k.flat(0x28262a));
    brewer.lathe(0.18, 0.16, [[0.105, 0.518], [0.137, 0.65], [0.085, 0.74], [0, 0.77]], [k.flat(0x522c20), k.flat(0xbac2c4), k.flat(0x28262a)], 9);
    k.fittings = () => {
      warmer(a.at(k.w - 2.6, 1.05, z + 0.05), 1.4, 0.45, 0.5, k.w * 0.72 - (k.w - 2.6));
      coffee(brewer);
    };
  }
  posters(k, 2, ['left']); shopper(k, 3);
};
const garden: Decorator = k => {
  strips(k); const f = plan(k), { s } = f;
  // Tents under purple light in the hydroponics shops, benches of seedlings in the garden centres.
  halves(f, (z, i) => {
    if (s.v === 0 && !i) { const t = put(k, 'left', 0, 1, Math.min(1.8, deep(z)), 1.3); if (t) {
      k.trim.push(() => {
        frame(t.art.at(0.09, 0.05, 1.3), t.w - 0.18, 1.91, 0x565860, 0.055, 0.08);
        t.art.tube(0.1, 1.86, 1.37, t.w - 0.1, 1.86, 1.37, 0.074, k.flat(0x333039), 0.074, 7, true);
        for (let j = 0; j < 4; j++) t.art.box(0.22, 1.58 + j * 0.05, 1.32, 0.52, 1.61 + j * 0.05, 1.36, k.flat(0x38383c));
      });
      t.box(0, 0, 0, t.w, 2.05, 1.3, k.flat(0x24262a)); t.face(0.15, 0.1, t.w - 0.15, 1.9, 1.32, k.flat(0xb050e0, 1)); for (let x = 0.3; x < t.w - 0.5; x += 0.5) { t.face(x, 0.1, x + 0.4, 0.4, 1.36, k.flat(0x2c2c2c)); t.face(x - 0.03, 0.4, x + 0.43, 1.1 + k.rng.next() * 0.5, 1.35, k.paint('leaves', 0xe0b0ff, 0.8, 1)); } } }
    const y = { ...z, u0: z.u0 + (i ? 0.1 : s.v === 0 ? 2.1 : 0.1), u1: z.u1 - 0.1 };
    rows(k, y, 'back', 1.3, 0.8, 0.8, 0.8, (c, n) => {
      if ((n + i) % 3 === 2) { for (let q = 0; q < 3; q++) { for (const e of [0, 1]) M.sack(c.art, 0.02 + (q % 2) * 0.06 + e * 0.61, q * 0.17, 0.05, 0.62 + (q % 2) * 0.06 + e * 0.61, q * 0.17 + 0.19, 0.75, [0x8a6a48, 0xc8b058, 0x6a8a50][q]); c.solid(0, 0, 0.05, 1.3, 0.52, 0.75); } return; }
      M.table(c.art, 1.3, 0.8, 0.62, k.paint('wood', 0xd0b890), k.paint('wood', 0xa08868), true); c.solid(0, 0, 0, 1.3, 0.9, 0.8);
      for (let q = 0; q < 3; q++) { const x = 0.08 + q * 0.42, h = 0.2 + k.rng.next() * 0.4; M.plant(c.art.at(x + 0.15, 0.62, 0.25 + (q % 2) * 0.22), 0, 0, h + 0.2, 0xa85c3c, k.rnd, 0.15); if (k.rng.chance(0.6)) for (let i = 0, col = k.rng.pick([0xf0a0b0, 0xf0e080, 0xd84858, 0xf4f0f8]); i < 4; i++) c.art.blob(x + 0.15 + Math.cos(i * 1.7) * 0.09, 0.7 + h * 0.8 + (i % 2) * 0.05, 0.25 + (q % 2) * 0.22 + Math.sin(i * 1.7) * 0.09, 0.035, 0.03, 0.035, k.flat(col), i, 0.1, 5, 3); }
    }, 4);
  });
  const w = wall(k); for (let v = 1.1; v + 0.8 < f.all.v1; v += 1) w.face(v, 1.25, v + 0.8, 2.1, 0.04, k.paint(s.v === 0 ? 'covers' : 'tools', s.v === 0 ? 0xd0b0ff : 0xe8f0d8)); shopper(k, 2, 0.5);
};
const print: Decorator = k => {
  strips(k); const f = plan(k), { s } = f;
  const w = wall(k); for (let i = 0, v = 1; v + 0.7 < f.all.v1; v += 0.8, i++) w.face(v, 1.1, v + 0.65, 2.1, 0.04, k.paint('poster', k.rng.pick([0xf08060, 0x70c0c8, 0xf0c860, 0xf0f0e8])));
  halves(f, (z, i) => {
    const y = { ...z, u0: z.u0 + (i ? 0 : 0.1), u1: z.u1 };
    if (s.v === 1) rows(k, y, 'back', 1.2, 0.9, 0.7, 0.8, (c, n) => {
      if (n % 2) { const a = c.art; M.pallet(a, 1.2, 0.9); for (const [x, y, z] of [[0.32, 0.13, 0.45], [0.88, 0.13, 0.45], [0.32, 0.56, 0.45]]) a.lathe(x, z, [[0.26, y], [0.26, y + 0.42], [0.06, y + 0.42], [0.05, y + 0.38], [0, y + 0.38]], [k.flat(0xf0ece0), k.flat(0xe0dccc), k.flat(0x6a4a30), k.flat(0x2a1c14)], 13); c.solid(0, 0, 0, 1.2, 0.9, 0.9); M.carton(a, 0.68, 0.56, 0.2, 1.1, 0.82, 0.65); return; }
      // An old press with a feed tray and a red flywheel.
      k.trim.push(() => {
        const a = c.art, iron = k.flat(0x282c30);
        frame(a.at(0.08, 0.22, 0.9), 0.45, 0.41, 0x999f98, 0.026);
        a.face(0.61, 0.085, 0.63, 0.78, 0.903, iron);
        for (const x of [0.04, 1.03]) a.box(x, 0, 0.85, x + 0.13, 0.085, 0.906, iron);
        for (let x = 0.74; x < 1.08; x += 0.055) a.face(x, 0.32, x + 0.024, 0.63, 0.904, iron);
      });
      c.box(0, 0, 0, 1.2, 0.8, 0.9, k.paint('steel', 0x6a8078, 1.2)); c.box(0.15, 0.8, 0.1, 0.8, 1.3, 0.8, k.flat(0x3a4a48)); for (const [y, q] of [[0.95, 0.7], [1.15, 0.6]]) c.art.tube(0.1, y, q + 0.12, 0.85, y, q + 0.12, 0.09, k.flat(0xc0c4c8), 0.09, 10, true); M.valve(c.art.at(0.02, 0, 0.5, -Math.PI / 2), 0, 0.8, 0, 0.3, 0xb83830); c.box(0.8, 0.85, 0.15, 1.2, 0.9, 0.75, k.flat(0xf4f0e4), undefined, false); c.face(0.1, 0.25, 0.5, 0.6, 0.92, k.flat(0x262a2a));
    }, 5);
    else rows(k, y, i ? 'back' : 'left', i ? 1.3 : 1.1, i ? 0.8 : 1.2, 0.8, 0.5, (c, n) => {
      if (!i) { terminal(k, c, 0.45); return; }
      const a = c.art; M.table(a, 1.3, 0.8, 0.92, k.flat(0xe0dcd0), k.flat(0x8a8c90), true); for (const x of [0.12, 0.66]) M.carton(a, x, 0, 0.12, x + 0.5, 0.42, 0.68); c.solid(0, 0, 0, 1.3, 0.92, 0.8); M.papers(a, 0.12, 0.92, 0.2, 0.05 + n * 0.04); M.papers(a, 0.38, 0.92, 0.28, 0.09, -0.1); a.box(0.7, 0.92, 0.15, 1.2, 0.93, 0.65, k.flat(0x3a8a50), undefined, false); a.block(0.76, 0.93, 0.3, 1.14, 0.96, 0.36, k.flat(0xc0c4c8)); a.tube(1.12, 0.96, 0.33, 1.0, 1.06, 0.6, 0.012, k.flat(0x2a2a2c), 0.014, 5, true);
    }, 4);
  });
  shopper(k, 2, 0.5);
};
const diner: Decorator = k => {
  const f = plan(k), { s } = f, end = f.all.v1; for (let u = k.w / 4; u < k.w; u += k.w / 2) k.lamp(u, k.d * 0.35, 0.6, 0.6, 0xffe8c0);
  let people = 0; const sit = (c: Spot, at: typeof atBooth) => { if (people < 5 && k.rng.chance(0.45)) at(c, 'guest', people++); };
  if (s.v !== 1) for (const side of ['left', 'right'] as const) { let v = 1; for (; v + 1.7 <= end + 0.001; v += 1.75) { const c = put(k, side, side === 'left' ? 0 : k.w - 1.3, v, 1.7, 1.3); if (c) { booth(k, c, s.pad); sit(c, atBooth); c.face(0.4, 1.4, 1.3, 2.05, 0.04, k.paint('poster', k.rng.pick([0xf0a070, 0x90d0d0, 0xf0d890]))); } } }
  const z = { ...f.all, u0: s.v === 1 ? 0.3 : 1.7, u1: k.w - (s.v === 1 ? 0.3 : 1.7), v1: end };
  halves(f, (h, i) => rows(k, { ...z, u0: i ? h.u0 : z.u0, u1: i ? z.u1 : h.u1 }, 'back', 1.7, 0.8, 0.5, 0.6, c => { table(k, c, s.pad, s.v === 1 ? 0xd0a080 : 0xf0ece0); sit(c, atTable); }, 4));
  const j = put(k, 'left', 0, end - 0.3, 0.9, 0.6); if (j) jukebox(k, j);
  for (const [x, c] of [[0, 0xc83828], [0.14, 0xe8b830]]) M.bottle(k.shape(), k.w * 0.6 + x, 1.05, k.d - COUNTER + 0.18, c, c, 0.2); { const a = k.shape(); for (let i = 0; i < 3; i++) a.lathe(k.w * 0.6 + 0.6, k.d - COUNTER + 0.3, [[0.05, 1.05 + i * 0.015], [0.13, 1.07 + i * 0.015], [0.05, 1.062 + i * 0.015], [0, 1.062 + i * 0.015]], k.flat(0xf0ece4), 11); }
  k.box(1.6, 0.9, k.d - 0.45, 2.3, 1.45, k.d - 0.08, k.flat(0xb8bcc0)); posters(k, 2); shopper(k, 2, 0.5);
};
const laundry: Decorator = k => {
  strips(k); const f = plan(k), { s } = f, w = k.frame('right', 0, 0, k.d, 0.05);
  halves(f, (z, i) => {
    const y = { ...z, u0: z.u0, u1: z.u1 - (i ? 1.3 : 0) };
    rows(k, y, 'back', 1.8, 1.2, 0.8, 0.9, (c, n) => {
      if ((n + i + s.v) % 2) { M.table(c.art.at(0, 0, 0.2), 1.8, 0.8, 0.88, k.flat(0xe8e4d8), k.flat(0x8a9498), true); c.solid(0, 0, 0.2, 1.8, 0.88, 1); for (const [x, q] of [[0.2, 0xd86a60], [0.75, 0x6a90c8], [1.25, 0xf0e8d0]] as const) M.folded(c.art, x, 0.88, 0.4, 0.38, 0.36, k.rng.int(1, 5), [q, q, 0xf0f0ec], k.rnd); maybe(k, c, 0.9, 1.4, 0.4, 'guest', true); return; }
      // A back-to-back island of top machines.
      for (const x of [0, 0.6, 1.2]) { M.washer(c.art.at(0, 0, 0.6), x, 0.6, 1, 0.55, 0xe0e4e4); M.washer(c.art.at(1.8, 0, 0.6, Math.PI), x, 0.6, 1, 0.55, 0xe0e4e4); } c.solid(0, 0, 0, 1.8, 1, 1.2); c.box(0, 1, 0.5, 1.8, 1.25, 0.7, k.flat(s.accent), undefined, false);
    }, 4);
  });
  // Chairs along the right wall under the notices, then the soap machine and a trolley.
  for (let v = 1, i = 0; v + 0.55 <= f.all.v1 - 1 && i < 5; v += 0.6, i++) { const c = put(k, 'right', k.w - 0.55, v, 0.5, 0.5); if (!c) continue; { const a = c.art, p = k.flat([0xe08040, 0x40a0a0][i % 2]), m = k.flat(0x8a8e92); a.cushion(0.02, 0.39, 0.06, 0.48, 0.45, 0.5, p, 0.04, -0.015); a.cushion(0.03, 0.47, 0.0, 0.47, 0.88, 0.06, p, 0.03, 0, 0.0); for (const x of [0.08, 0.42]) { a.tube(x, 0, 0.45, x, 0.4, 0.4, 0.013, m, 0.013, 4); a.tube(x, 0, 0.05, x, 0.55, 0.05, 0.013, m, 0.013, 4); } c.solid(0, 0, 0, 0.5, 0.9, 0.5); } }
  const soap = put(k, 'right', k.w - 0.5, f.all.v1 - 0.85, 0.8, 0.45); if (soap) { soap.box(0, 0, 0, 0.8, 1.8, 0.45, k.flat(0x3a70b0)); soap.face(0.08, 0.7, 0.72, 1.6, 0.47, k.paint('covers', 0xffffff, undefined, 1)); }
  if (soap) k.trim.push(() => {
    const a = soap.art;
    frame(a.at(0.05, 0.67, 0.45), 0.7, 0.96);
    a.face(0.11, 0.18, 0.69, 0.46, 0.453, k.flat(0x151820));
    a.box(0.09, 0.15, 0.45, 0.71, 0.2, 0.54, k.flat(0xadb3b3));
    for (let i = 0; i < 5; i++) a.box(0.09 + i * 0.13, 0.53, 0.45, 0.18 + i * 0.13, 0.61, 0.48, k.flat(0xffdd88));
  });
  w.face(1.1, 1.3, Math.min(2.4, f.all.v1), 2, 0.04, k.paint('menu', 0xffffff)); const l = wall(k); l.face(1, 1.4, 1.7, 2.1, 0.04, k.paint('poster', 0x90d0e0)); telly(k, l, 2.2, 1.6); shopper(k, 1, 0.4);
};
const pawn: Decorator = k => {
  strips(k); const f = plan(k), { s } = f, w = wall(k), r = k.frame('right', 0, 0, k.d, 0.05);
  // Guitars, bikes and stacks of televisions for the general pawnbroker; lit cases of gold for the other kind.
  const guitar = (g: Spot, x: number, c: number) => { const a = g.art, p = k.flat(c), d = k.flat(0x1c1814), X = x + 0.18; M.disc(a, X, 1.32, 0.03, 0.18, 0.17, 0.09, p, 11); M.disc(a, X, 1.32, 0.09, 0.17, 0, 0.09, p, 11); M.disc(a, X, 1.55, 0.03, 0.135, 0.125, 0.09, p, 10); M.disc(a, X, 1.55, 0.092, 0.125, 0, 0.092, p, 10); M.disc(a, X, 1.43, 0.097, 0.05, 0, 0.097, d, 8); a.box(X - 0.025, 1.45, 0.09, X + 0.025, 2.12, 0.11, k.paint('wood', 0x5a3a28)); a.block(X - 0.045, 2.12, 0.08, X + 0.045, 2.3, 0.1, d); a.box(X - 0.05, 1.25, 0.092, X + 0.05, 1.275, 0.105, d); };
  for (const g of [w, r]) for (let v = 1.1; v < f.all.v1 - 0.4; v += 0.62) guitar(g, v, k.rng.pick([0xb84028, 0xd8a050, 0x1c1c20, 0x3a6a90, 0xe8e0d0]));
  for (const side of ['left', 'right'] as const) { const c = put(k, side, side === 'left' ? 0 : k.w - 0.6, 1, Math.min(2.8, deep(f.all)), 0.6); if (c) {
      showcase(k, c, 'covers', s.v === 1 ? 0xffe080 : 0xf0e0d0);
      k.trim.push(() => {
        caseFront(c.art.at(0, 0, c.d), c.w, 0.99, 0xb79765);
        velvet(c.art.at(0.1, 0.99, 0.31), 0.48);
      });
    } }
  halves(f, (z, i) => rows(k, { ...z, u0: z.u0 + (i ? 0.1 : 1.4), u1: z.u1 - (i ? 1.4 : 0.1) }, 'back', 1.1, 0.8, 0.8, 0.8, (c, n) => {
    if (s.v === 1) { showcase(k, c, 'covers', 0xffd870);
      k.trim.push(() => {
        const a = c.art;
        caseFront(a.at(0, 0, c.d), c.w, 0.99, 0xb79765);
        velvet(a.at(0.28, 0.99, 0.54), 0.54);
        a.box(0.38, 0.99, 0.28, 0.72, 1.025, 0.52, k.flat(0x3a2020));
        a.face(0.42, 1.04, 0.68, 1.28, 0.502, k.paint('jewels', 0xffffff, 0.5, 1));
      });
      c.box(0.4, 1, 0.3, 0.7, 1.3, 0.5, k.flat(0xe8c050), undefined, false); return; }
    if (n % 2) { M.drawers(c.art.at(0.1, 0, 0.1), 0.8, 0.85, 0.6, k.paint('wood', 0xb08868), 1, 3); c.solid(0.1, 0, 0.1, 0.9, 0.85, 0.7); M.phone(c.art, 0.2, 0.85, 0.3, 0x8a2a28); M.clock(c.art.at(0, 0, 0.35), 0.65, 1, 0.13, 0xc8a050); return; }
    for (let q = 0; q < 2; q++) { const x = q * 0.08; M.tubeTv(c.art, x, q * 0.62, 0.1, 0.8, k.flat(q ? 0x20262c : 0x6a98b8, 1), q ? 0x5a4a3c : 0x2a2a2e); if (!q) c.solid(0, 0, 0.05, 0.93, 1.2, 0.65); }
  }, 4));
  shopper(k, 2, 0.5);
};
const garage: Decorator = k => {
  strips(k); const f = plan(k), { s } = f, w = wall(k), len = Math.min(4.6, breadth(f.left) - 0.1);
  // A deep garage works on two cars at once.
  const half = (deep(f.left) - 0.7) / 2, spaces = half >= 2.4 && len >= 3.6 ? [{ ...f.left, v1: f.left.v0 + half }, { ...f.left, v0: f.left.v1 - half }] : [f.left];
  for (const z of spaces) {
    const wide = Math.min(2.5, deep(z)), lift = len >= 3.6 && wide >= 2 ? put(k, 'back', z.u0 + 0.05, z.v0 + (deep(z) - wide) / 2, len, wide) : null;
    if (lift) {
      // A car up on the hoist with a wheel off, and an oil tray under it. Or one on its own wheels, waiting.
      const y = s.v ? 0 : 0.75, mid = wide / 2;
      lift.car(len / 2, mid, y, k.rng.pick(SHOP_CARS), k.rng.int(0, 99), s.v ? 'whole' : 'jacked', len - 0.1);
      if (s.v) lift.solid(0.1, 0, mid - 0.9, len - 0.1, 1.4, mid + 0.9);
      else for (const q of [0, wide - 0.15]) { lift.box(len / 2 - 0.12, 0, q, len / 2 + 0.13, 2.3, q + 0.15, k.paint('steel', 0xe0b030, 1)); lift.art.block(len / 2 - 0.35, 0, q ? wide - 0.4 : 0, len / 2 + 0.35, 0.03, q ? wide : 0.4, k.flat(0x3a3a3c)); lift.box(len / 2 - 0.8, y + 0.17, q ? q - 0.55 : 0.15, len / 2 + 0.8, y + 0.27, q ? q : 0.7, k.flat(0xe0b030), undefined, false); }
      k.trim.push(() => {
        const metal = k.flat(0x858891);
        if (y) for (const q of [0, wide - 0.15]) {
          lift.art.box(len / 2 - 0.065, 0.03, q - 0.004, len / 2 + 0.065, 2.26, q + 0.154, metal);
          lift.art.box(len / 2 - 0.13, 0.86, q - 0.01, len / 2 + 0.14, 1.08, q + 0.16, k.flat(0x393638));
        }
        for (const x of [0.4, 1.27]) lift.art.box(x, 0.1, 0.4, x + 0.03, 0.13, 1.45, metal);
      });
      lift.art.loft([0.5, 0.65, 1.2, 1.35], 0, [0.4, 0.55, 1.3, 1.45], 0.11, k.flat(0x2a2a2a), k.flat(0x0c0a0a)); maybe(k, lift, 0.6, wide + 0.3, 0.75, 'worker', true);
    } else rows(k, z, 'back', 1.4, 1, 0.8, 0.8, c => { const a = c.art, y = k.flat(0xd8a030), m = k.flat(0x7a7e84), z = 0.5; a.block(0, 0, z - 0.05, 0.1, 1.95, z + 0.05, y); a.block(0, 1.85, z - 0.05, 1.15, 1.95, z + 0.05, y); a.tube(0.05, 1.3, z, 0.6, 1.85, z, 0.03, y, 0.03, 5); for (const q of [0.1, 0.9]) a.tube(0, 0.05, z, 1, 0.05, q, 0.04, y, 0.03, 5); a.tube(1.02, 1.85, z, 1.02, 1.15, z, 0.01, k.flat(0x3a3a3a), 0.01, 4); a.block(0.74, 0.62, z - 0.22, 1.3, 1, z + 0.22, m, k.flat(0x54585c), 0.03); a.block(0.8, 1, z - 0.1, 1.24, 1.12, z + 0.1, k.flat(0xb03028)); for (let i = 0; i < 4; i++) a.tube(0.84 + i * 0.12, 0.86, z + 0.2, 0.84 + i * 0.12, 0.7, z + 0.32, 0.03, k.flat(0x9a6a48), 0.026, 6); M.disc(a.at(1.31, 0, z, Math.PI / 2), 0, 0.8, 0, 0.12, 0, 0.03, k.flat(0x3a3c40), 10); a.block(0.7, 0.5, 0.1, 1.35, 0.55, 0.9, k.paint('wood', 0x8a7058)); for (const x of [0.74, 1.25]) for (const q of [0.14, 0.8]) a.box(x, 0, q, x + 0.06, 0.5, q + 0.06, k.paint('wood', 0x8a7058), undefined, false); c.solid(0, 0, 0.4, 0.1, 1.9, 0.6); c.solid(0.6, 0, 0.1, 1.4, 1, 0.9); }, 2);
  }
  rows(k, { ...f.right, u0: f.right.u0 + 0.1 }, 'back', 1.2, 0.7, 0.8, 0.8, (c, n) => {
    if (n % 2) { for (const x of [0, 0.62]) { M.drum(c.art, x + 0.28, 0.34, [0x3a6a90, 0xa84a30][x ? 1 : 0]); c.solid(x, 0, 0.05, x + 0.55, 0.88, 0.6); } return; }
    const a = c.art; M.drawers(a, 1.2, 0.95, 0.58, k.paint('steel', 0xd03028, 1), 2, 5, 0xc4c8cc, 0.1); for (const x of [0.1, 1.1]) for (const z of [0.08, 0.5]) M.castor(a, x, z); c.solid(0, 0, 0, 1.2, 0.95, 0.6); a.block(0.2, 0.95, 0.12, 0.66, 1.08, 0.36, k.flat(0x54585c)); a.tube(0.3, 1.12, 0.24, 0.56, 1.12, 0.24, 0.012, k.flat(0x1c1c1e), 0.012, 5); for (let i = 0; i < 3; i++) a.tube(0.8 + i * 0.07, 0.965, 0.12, 0.84 + i * 0.07, 0.965, 0.42, 0.01, k.flat(0xb8bcc0), 0.014, 5, true);
  }, 4);
  w.face(1.1, 1.2, Math.min(2.6, f.all.v1), 2.2, 0.03, k.paint('tools', 0xffffff, 1.4)); if (f.all.v1 > 3.4) w.face(2.8, 1.4, 3.4, 2.2, 0.03, k.paint('poster', 0xf0a070)); shopper(k, 1, 0.5);
};
const barber: Decorator = k => {
  const f = plan(k), { s } = f; for (let u = k.w / 4; u < k.w; u += k.w / 2) k.lamp(u, k.d * 0.35, 1, 0.25, 0xffffff);
  let n = 0; const chair = (side: 'left' | 'right') => { for (let v = 1.05; v + 1.1 <= f.all.v1 + 0.2 && n < 6; v += 1.35) {
    const c = put(k, side, side === 'left' ? 0.95 : k.w - 1.75, v, 0.8, 0.8); if (!c) continue; n++;
    // Chair with its back to the room, so the customer faces the mirror.
    M.barberChair(c.art.at(0.8, 0, 0.84, Math.PI), s.pad); c.solid(0.1, 0, 0.12, 0.7, 1.1, 0.75);
    if (n === 1 || k.rng.chance(0.3)) { c.person(0.4, 1.05, 'staff', true); }
  } };
  chair('right'); if (k.w > 8.5 && s.v !== 2) { const m = k.frame('left', 1, 0, f.all.v1 - 1, 0.35); k.claim(0, 1, 0.35, f.all.v1); m.box(0, 0.82, 0, m.w, 0.9, 0.35, k.paint('wood', 0xc09070), k.flat(0xf0ece4)); m.face(0, 1.05, m.w, 2.15, 0.03, k.flat(0xb8d4dc, 1)); m.face(0, 2.2, m.w, 2.28, 0.04, k.flat(0xfff4d8, 1)); for (let x = 0.2; x < m.w - 0.3; x += 0.45) M.bottle(m.art, x, 0.9, 0.16, k.rng.pick([0x50a0c8, 0xd86a40, 0xe8e0c8]), 0xf4f0e8, k.rng.range(0.14, 0.22)); k.trim.push(() => mirrorStation(m.art, m.w)); chair('left'); }
  else { const b = put(k, 'left', 0, 1, Math.min(2.6, deep(f.all)), 0.6); if (b) { b.box(0, 0, 0, b.w, 0.45, 0.6, k.paint('cloth', s.accent)); b.box(0, 0.45, 0, b.w, 0.95, 0.12, k.paint('cloth', s.accent)); k.trim.push(() => {
      const a = b.art, n = Math.ceil(b.w / 0.7);
      for (let i = 0; i < n; i++) {
        const x = i * b.w / n, end = (i + 1) * b.w / n;
        a.cushion(x, 0.25, 0.12, end, 0.45, 0.61, k.flat(s.accent), 0.055, 0);
        a.cushion(x, 0.45, 0.02, end, 0.95, 0.17, k.flat(s.accent), 0.055, 0);
      }
      a.box(0, 0, 0.594, b.w, 0.22, 0.603, k.flat(0x3a322a));
    });
    maybe(k, b, b.w / 2, 0.75, 0.6); } posters(k, 3, ['left']); }
  const m = put(k, 'back', k.w / 2 - 1.25, f.all.v0 + 0.4, 0.55, 0.45); if (m) { M.table(m.art, 0.55, 0.45, 0.42, k.paint('wood')); M.papers(m.art, 0.06, 0.42, 0.06, 0.03, 0.1); m.art.at(0.4, 0.42, 0.2, -0.3).box(-0.09, 0, -0.13, 0.09, 0.015, 0.13, k.flat(0xd86a40)); m.solid(0, 0, 0, 0.55, 0.42, 0.45); }
  telly(k, k.frame('left', 0, 0, k.d, 0.5), Math.max(1, f.all.v1 - 0.6), 2); shopper(k, 1, 0.5);
};
const phones: Decorator = k => {
  strips(k); const f = plan(k), { s } = f;
  if (s.v === 1) { halves(f, (z, i) => rows(k, { ...z, u0: z.u0 + (i ? 0.1 : 0) }, 'left', 1.1, 1.3, 0.35, 0.3, c => terminal(k, c, 0.35), 5)); const w = wall(k); w.face(1, 1.5, 1.8, 2.3, 0.04, k.paint('poster', 0x80c0f0)); w.face(2, 2.2, Math.min(4, f.all.v1), 2.26, 0.04, k.flat(0x40e0c0, 1)); const c = put(k, 'left', 0, f.all.v1 - 0.95, 0.9, 0.65); if (c) fridge(k, c, 0x30a070); }
  else {
    const c = put(k, 'left', 0, 1, deep(f.all), 0.45); if (c) { demoPlinth(k, c, s.v ? 1 : 0.75); c.box(0, 0, 0, c.w, s.v ? 1 : 0.75, 0.45, k.flat(0xe8ecf0)); for (let x = 0.2; x < c.w - 0.35; x += 0.42) { const a = c.art.at(x, s.v ? 1 : 0.75, 0.22), y = 0.06; a.taper([0.02, 0, 0.1, 0.02], -0.05, [0.02, 0, 0.1, 0.1], 0, k.flat(0xd8dce0)); a.block(0, y, 0.0, 0.12, y + 0.2, 0.03, k.flat(k.rng.pick([0x1c1c22, 0x3050a0, 0xb0b4b8])), undefined, 0.012); a.face(0.015, y + 0.09, 0.105, y + 0.18, 0.045, k.flat(0x90c8b0, 1)); a.face(0.015, y + 0.015, 0.105, y + 0.08, 0.045, k.paint('keys', 0xc0c0c0)); } c.face(0, 1.3, c.w, 2.2, 0.04, k.paint('covers', 0xc8e0ff, 1.2, 1)); }
    halves(f, (z, i) => rows(k, { ...z, u0: z.u0 + (i ? 0.1 : 1.3), u1: z.u1 - 0.1 }, 'back', 1.2, 0.7, 0.8, 0.8, (d, n) => {
      if ((n + s.v) % 2) { k.trim.push(() => caseFront(d.art.at(0, 0, 0.7), 1.2, 0.8)); d.box(0, 0, 0, 1.2, 0.8, 0.7, k.flat(0xf0f0ec), k.flat(0xd0dce8)); for (let q = 0; q < 2; q++) { if (q) M.lcd(d.art, 0.62, 0.8, 0.25, k.paint('screen', 0x90d0ff, undefined, 1)); else { M.crt(d.art, 0.1, 0.8, 0.08, k.paint('screen', 0x80a0ff, undefined, 1)); } M.keyboard(d.art, 0.1 + q * 0.57, 0.8, 0.5); } }
      else { showcase(k, d, 'covers', 0xa8d0ff);
        k.trim.push(() => {
          const a = d.art;
          caseFront(a.at(0, 0, d.d), d.w, 0.99);
          a.box(0.4, 0.99, 0.22, 0.8, 1.02, 0.45, k.flat(0x272832));
          frame(a.at(0.45, 1.02, 0.4), 0.3, 0.33, 0x292d34, 0.026, 0.01);
          a.face(0.48, 1.055, 0.72, 1.3, 0.402, k.paint('covers', 0xffffff));
        });
        d.box(0.45, 1, 0.25, 0.75, 1.35, 0.4, k.flat(s.accent, 1), undefined, false); }
    }, 5));
  }
  shopper(k, 2);
};
const video: Decorator = k => {
  strips(k); const f = plan(k), { s } = f, w = k.frame('left', 1, 0, Math.max(0.8, deep(f.all) - (s.v === 1 ? 1.7 : 0)), 0.35);
  if (s.v === 1) for (let i = 0; i < 2; i++) { const c = put(k, 'left', 0, f.all.v1 - 0.85 * (i + 1), 0.75, 0.8); if (c) { arcade(k, c); maybe(k, c, 0.38, 1.2, 0.45, 'guest', true); } }
  if (k.free(0, 1, 0.35, 1 + w.w)) { k.claim(0, 1, 0.35, 1 + w.w); k.trim.push(() => tapes(w.art.at(0, 0, 0.35), w.w)); w.box(0, 0, 0, w.w, 1.9, 0.35, k.paint('covers', 0xffffff, 1.5)); w.face(0, 1.95, w.w, 2.25, 0.3, k.flat(s.accent, 1)); }
  halves(f, (z, i) => rows(k, { ...z, u0: z.u0 + (i ? 0.1 : 1.2), u1: z.u1 - 0.1 }, s.v === 2 ? 'left' : 'back', s.v === 2 ? Math.min(2.4, deep(z)) : 1.6, 0.55, 0.9, 0.85, (c, n) => { gondola(k, c, 'covers', k.rng.pick([0xffffff, 0xffe0c0, 0xd0e0ff]), 1.4); k.trim.push(() => aisleEnd(c.art, c.w, c.d, s.accent, 1.22)); c.face(0.2, 1.4, c.w - 0.2, 1.62, c.d / 2, k.flat([0xd83a30, 0x30a060, 0x3060c0, 0xe0a020][(n + i) % 4], 1)); maybe(k, c, c.w / 2, c.d + 0.35, 0.3, 'guest', true); }, 6));
  // A cardboard film star by the way in.
  const c = put(k, 'back', k.w / 2 + 0.7, 1, 0.6, 0.12); if (c) { c.box(0, 0, 0, 0.6, 0.06, 0.12, k.flat(0x3a3a3a)); k.trim.push(() => {
    for (const x of [0.07, 0.49]) c.art.tube(x, 0.06, 0.11, x, 0.36, 0.06, 0.023, k.flat(0x68442c), 0.013, 4);
  });
  c.face(0, 0.06, 0.6, 1.75, 0.06, k.paint('poster', k.rng.pick([0xf0a060, 0x90c0f0]))); }
  posters(k, 1); shopper(k, 1);
};
/** A check casher's lobby: a poster or two, chairs, and somebody waiting on their money. */
const checks: Decorator = k => {
  plan(k, 1.4); for (let u = k.w / 4; u < k.w; u += k.w / 2) k.lamp(u, k.d * 0.4, 0.7, 0.3, 0xf0f8ff);
  posters(k, 3); shopper(k, 1); plant(k, put(k, 'right', k.w - 0.5, 1, 0.5, 0.5));
};
const bank: Decorator = k => {
  const f = plan(k, 1.4); for (let u = k.w / 6; u < k.w; u += k.w / 3) k.lamp(u, k.d * 0.4, 0.7, 0.7, 0xfff0d0);
  halves(f, (z, i) => {
    rows(k, { ...z, u0: z.u0 + (i ? 0.5 : 0.9), u1: z.u1 - (i ? 0.9 : 0.5) }, 'back', 1.5, 1.7, 0.8, 0.8, (c, n) => {
      if ((n + i) % 2) { const a = c.art, wd = k.paint('wood', 0x9a6040); a.block(0, 0.71, 0.5, 1.5, 0.76, 1.2, wd); for (const x of [0.03, 1.05]) M.drawers(a.at(x + 0.42, 0, 1.15, Math.PI), 0.42, 0.72, 0.6, wd, 1, 3); a.box(0.45, 0.2, 1.08, 1.05, 0.71, 1.12, wd); c.solid(0, 0, 0.5, 1.5, 0.76, 1.2); M.crt(a.at(1, 0, 1.08, Math.PI), 0, 0.76, 0, k.paint('screen', 0xffffff, undefined, 1)); M.phone(a.at(0.4, 0, 1, Math.PI), 0, 0.76, 0, 0x2a2a2e); M.papers(a, 1.1, 0.76, 0.75, 0.03); M.officeChair(a.at(0.52, 0, 0), 0x2a4a6a); M.cafeChair(a.at(0.95, 0, 1.7, Math.PI), 0x2a4a6a); for (const q of [0, 1.3]) c.solid(0.55, 0, q, 0.95, 0.5, q + 0.4); c.person(0.75, 0.2, 'worker'); return; }
      for (const q of [0.2, 1.1]) { const b = k.flat(0xd0a850), r = k.flat(0x8a2030); for (const x of [0.05, 0.75, 1.45]) c.art.lathe(x, q, [[0.15, 0], [0.13, 0.025], [0.025, 0.04], [0.022, 0.88], [0.04, 0.92], [0, 0.97]], b, 9); for (const x of [0.05, 0.75]) { const y = [0.86, 0.76, 0.76, 0.86]; for (let i = 0; i < 3; i++) c.art.tube(x + i * 0.2333, y[i], q, x + (i + 1) * 0.2333, y[i + 1], q, 0.022, r, 0.022, 5); } c.solid(0, 0, q - 0.05, 1.5, 0.9, q + 0.05); }
    }, 2);
  });
  for (const v of [1, f.all.v1 - 0.9]) { const c = put(k, 'left', 0, v, 0.8, 0.6); if (c) { k.trim.push(() => {
      frame(c.art.at(0.08, 0.96, 0.6), 0.64, 0.48, 0x223448, 0.035, 0.052);
      c.art.box(0.02, 0.05, 0.595, 0.78, 0.16, 0.614, k.flat(0x243445));
      c.art.box(0.04, 1.65, 0.59, 0.76, 1.7, 0.65, k.flat(0x1d3148));
    });
    c.box(0, 0, 0, 0.8, 1.7, 0.6, k.flat(0x3a5a7a)); c.face(0.12, 1, 0.68, 1.4, 0.62, k.flat(0x60c0e0, 1)); c.face(0.05, 1.45, 0.75, 1.65, 0.62, k.flat(0xf0c040, 1)); c.face(0.2, 0.7, 0.6, 0.85, 0.63, k.flat(0x1c1c1e)); } }
  plant(k, put(k, 'right', k.w - 0.5, 1, 0.5, 0.5)); plant(k, put(k, 'right', k.w - 0.5, f.all.v1 - 0.55, 0.5, 0.5)); k.frame('right', 1.8, 0, 1.2, 0.05).face(0, 1.1, 1.2, 2, 0.04, k.paint('menu', 0xffffff)); shopper(k, 3);
};
const other: Decorator = k => { k.hang(0.6, 1.3, 2, k.paint('poster', k.rng.pick([0xf08060, 0x70c0c8, 0xf0c860]))); };
/** The newer trades place things freely, so keep the way along the counter to the staff door open for them. */
const trade = (d: Decorator): Decorator => k => { k.claim(0, k.d - COUNTER - 0.85, k.w, k.d); k.glow = shopLook(k.plan.lot).glow; d(k); };
const BY_BIZ: Partial<Record<BizKind, Decorator>> = { corner, garden, print, diner, laundry, pawn, garage, barber, phones, video, bank, checks, bar: BAR, ...Object.fromEntries(Object.entries({ ...TRADES, ...PARADES }).map(([k, d]) => [k, trade(d)])) };

export const SHOPS: Partial<Record<RoomKind, Decorator>> = {
  shop: k => { const biz = k.plan.lot.biz; if (!k.bare && biz && biz !== 'home') { (BY_BIZ[biz] ?? other)(k); flair(k); } },
};
