import type { BizKind } from '../../world/city';
import type { RoomKind } from '../../world/interior';
import type { Decorator, Kit, Skin, Spot } from '../kit';
import { BAR } from './nightlife';
import { arcade, atBooth, atTable, booth, fridge, gondola, jukebox, maybe, plant, posters, put, rows, showcase, table, telly, terminal, type Zone } from './props';
import { COUNTER, plan, shopLook, type Floor } from './shopfront';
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
  const chest = put(k, 'left', 0, 1, Math.min(1.6, deep(f.all)), 0.75); if (chest) { chest.box(0, 0, 0, chest.w, 0.85, 0.75, k.flat(0xe8ecf0), k.flat(0xa8d0e0, 1)); chest.face(0.08, 0.3, chest.w - 0.08, 0.7, 0.77, k.flat(0x3a88c8)); wall(k).face(1, 1.2, 1 + chest.w, 2.1, 0.03, k.paint('menu', 0xc0e8ff, undefined, 1)); }
  halves(f, (z, i) => {
    const y = { ...z, u0: z.u0 + (i ? 0.1 : 0.95), u1: z.u1 - 0.1 }; let n = 0;
    if (s.v === 2) rows(k, y, 'back', 1.2, 0.9, 0.9, 0.8, c => { for (const [x, col] of [[0, 0xe08040], [0.6, 0xc83c34]] as const) { c.box(x, 0, 0.45, x + 0.58, 0.6, 0.9, k.paint('crate'), k.paint('leaves', k.rng.pick([col, 0xf0e060, 0xffffff, 0xc070a0]), 0.5)); c.box(x, 0, 0, x + 0.58, 0.95, 0.45, k.paint('crate'), k.paint('leaves', k.rng.pick([col, 0xa0e060, 0xf0d080]), 0.5)); } c.face(0.4, 0.95, 0.8, 1.2, 0.2, k.flat(0xf8f0d0)); }, 5);
    else rows(k, y, s.v ? 'left' : 'back', Math.min(s.v ? deep(z) : breadth(y), s.v ? 2.6 : 1.7), 0.6, 0.95, 0.9, c => { gondola(k, c, n % 2 ? 'covers' : 'shelf', k.rng.pick([0xffffff, 0xfff0d0, 0xe0f0ff])); c.face(0, 1.35, c.w, 1.5, c.d / 2, k.flat(s.accent)); if (n++ < 2) { c.box(c.w - 0.4, 1.35, 0.1, c.w - 0.1, 1.6, 0.5, k.paint('crate', 0xf0d090), undefined, false); } }, 5);
  });
  const mags = put(k, 'left', 0, 1 + 1.7, 0.9, 0.35); if (mags) mags.box(0, 0.3, 0, 0.9, 1.5, 0.35, k.paint('covers', 0xffffff, 1));
  if (s.v === 0) { k.box(k.w - 2.6, 1.05, k.d - COUNTER + 0.05, k.w - 1.2, 1.5, k.d - COUNTER + 0.55, k.flat(0xf0e0c0, 1), k.flat(0xb8bcc0)); k.box(1.3, 1.05, k.d - COUNTER + 0.1, 1.7, 1.55, k.d - COUNTER + 0.5, k.flat(0x3a3a3e)); }
  posters(k, 2, ['left']); shopper(k, 3);
};
const garden: Decorator = k => {
  strips(k); const f = plan(k), { s } = f;
  // Tents under purple light in the hydroponics shops, benches of seedlings in the garden centres.
  halves(f, (z, i) => {
    if (s.v === 0 && !i) { const t = put(k, 'left', 0, 1, Math.min(1.8, deep(z)), 1.3); if (t) { t.box(0, 0, 0, t.w, 2.05, 1.3, k.flat(0x24262a)); t.face(0.15, 0.1, t.w - 0.15, 1.9, 1.32, k.flat(0xb050e0, 1)); for (let x = 0.3; x < t.w - 0.5; x += 0.5) { t.face(x, 0.1, x + 0.4, 0.4, 1.36, k.flat(0x2c2c2c)); t.face(x - 0.03, 0.4, x + 0.43, 1.1 + k.rng.next() * 0.5, 1.35, k.paint('leaves', 0xe0b0ff, 0.8, 1)); } } }
    const y = { ...z, u0: z.u0 + (i ? 0.1 : s.v === 0 ? 2.1 : 0.1), u1: z.u1 - 0.1 };
    rows(k, y, 'back', 1.3, 0.8, 0.8, 0.8, (c, n) => {
      if ((n + i) % 3 === 2) { for (let q = 0; q < 3; q++) c.box(0.05 + (q % 2) * 0.1, q * 0.18, 0.05, 1.15 + (q % 2) * 0.1, q * 0.18 + 0.17, 0.75, k.paint('cloth', [0x8a6a48, 0xc8b058, 0x6a8a50][q])); return; }
      c.box(0, 0.55, 0, 1.3, 0.62, 0.8, k.paint('wood', 0xd0b890)); for (const x of [0.05, 1.15]) c.box(x, 0, 0.1, x + 0.1, 0.55, 0.7, k.paint('wood', 0xa08868));
      for (let q = 0; q < 3; q++) { const x = 0.08 + q * 0.42, h = 0.2 + k.rng.next() * 0.4; c.box(x, 0.62, 0.2, x + 0.3, 0.76, 0.55, k.flat(0xa85c3c), undefined, false); c.box(x - 0.03, 0.76, 0.17, x + 0.33, 0.76 + h, 0.58, k.paint('leaves', k.rng.pick([0xffffff, 0xf0a0b0, 0xf0e080, 0xb0e0a0]), 0.6), undefined, false); }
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
      if (n % 2) { for (let q = 0; q < 3; q++) c.box(0.1, q * 0.3, 0.1, 1.1, q * 0.3 + 0.28, 0.8, k.paint('cloth', [0xf4f4ec, 0xd8e0f0, 0xf0e0c0][q])); c.box(0.35, 0.9, 0.2, 0.9, 1.05, 0.7, k.paint('crate'), undefined, false); return; }
      // An old press with a feed tray and a red flywheel.
      c.box(0, 0, 0, 1.2, 0.8, 0.9, k.paint('metal', 0x6a8078, 1.2)); c.box(0.15, 0.8, 0.1, 0.8, 1.3, 0.8, k.flat(0x3a4a48)); c.box(0.8, 0.85, 0.15, 1.2, 0.9, 0.75, k.flat(0xf4f0e4), undefined, false); c.face(0.2, 0.9, 0.75, 1.15, 0.82, k.flat(0xb83830)); c.face(0.1, 0.25, 0.5, 0.6, 0.92, k.flat(0x262a2a));
    }, 5);
    else rows(k, y, i ? 'back' : 'left', i ? 1.3 : 1.1, i ? 0.8 : 1.2, 0.8, 0.5, (c, n) => {
      if (!i) { terminal(k, c, 0.45); return; }
      c.box(0, 0.85, 0, 1.3, 0.92, 0.8, k.flat(0xe0dcd0)); c.box(0.1, 0, 0.1, 1.2, 0.85, 0.7, k.paint('crate', 0xf0f0f0, 0.45)); c.box(0.1, 0.92, 0.2, 0.5, 1.02 + n * 0.05, 0.6, k.flat(0xf8f8f4), undefined, false); c.box(0.7, 0.92, 0.15, 1.2, 0.98, 0.65, k.flat(0x3a8a50), undefined, false);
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
  k.box(k.w * 0.6, 1.05, k.d - COUNTER + 0.12, k.w * 0.6 + 0.12, 1.25, k.d - COUNTER + 0.24, k.flat(0xc83828)); k.box(k.w * 0.6 + 0.16, 1.05, k.d - COUNTER + 0.12, k.w * 0.6 + 0.26, 1.24, k.d - COUNTER + 0.24, k.flat(0xe8b830));
  k.box(1.6, 0.9, k.d - 0.45, 2.3, 1.45, k.d - 0.08, k.flat(0xb8bcc0)); posters(k, 2); shopper(k, 2, 0.5);
};
const laundry: Decorator = k => {
  strips(k); const f = plan(k), { s } = f, w = k.frame('right', 0, 0, k.d, 0.05);
  halves(f, (z, i) => {
    const y = { ...z, u0: z.u0, u1: z.u1 - (i ? 1.3 : 0) };
    rows(k, y, 'back', 1.8, 1.2, 0.8, 0.9, (c, n) => {
      if ((n + i + s.v) % 2) { c.box(0, 0.8, 0.2, 1.8, 0.88, 1, k.flat(0xe8e4d8)); c.box(0.2, 0, 0.4, 1.6, 0.8, 0.8, k.flat(0x8a9498)); for (const [x, q] of [[0.2, 0xd86a60], [0.75, 0x6a90c8], [1.25, 0xf0e8d0]] as const) c.box(x, 0.88, 0.4, x + 0.4, 0.96 + k.rng.next() * 0.2, 0.8, k.paint('cloth', q), undefined, false); maybe(k, c, 0.9, 1.4, 0.4, 'guest', true); return; }
      // A back-to-back island of top machines.
      c.box(0, 0, 0, 1.8, 1, 1.2, k.flat(0xe0e4e4), k.flat(0xc8d0d0)); c.face(0, 0.05, 1.8, 0.95, 1.22, k.paint('washer', 0xffffff, 0.9)); c.box(0, 1, 0.5, 1.8, 1.25, 0.7, k.flat(s.accent), undefined, false);
    }, 4);
  });
  // Chairs along the right wall under the notices, then the soap machine and a trolley.
  for (let v = 1, i = 0; v + 0.55 <= f.all.v1 - 1 && i < 5; v += 0.6, i++) { const c = put(k, 'right', k.w - 0.55, v, 0.5, 0.5); if (!c) continue; c.box(0, 0.38, 0.05, 0.5, 0.45, 0.5, k.flat([0xe08040, 0x40a0a0][i % 2])); c.box(0, 0.45, 0, 0.5, 0.9, 0.06, k.flat([0xe08040, 0x40a0a0][i % 2])); c.box(0.2, 0, 0.2, 0.3, 0.38, 0.3, k.flat(0x55585c)); }
  const soap = put(k, 'right', k.w - 0.5, f.all.v1 - 0.85, 0.8, 0.45); if (soap) { soap.box(0, 0, 0, 0.8, 1.8, 0.45, k.flat(0x3a70b0)); soap.face(0.08, 0.7, 0.72, 1.6, 0.47, k.paint('covers', 0xffffff, undefined, 1)); }
  w.face(1.1, 1.3, Math.min(2.4, f.all.v1), 2, 0.04, k.paint('menu', 0xffffff)); const l = wall(k); l.face(1, 1.4, 1.7, 2.1, 0.04, k.paint('poster', 0x90d0e0)); telly(k, l, 2.2, 1.6); shopper(k, 1, 0.4);
};
const pawn: Decorator = k => {
  strips(k); const f = plan(k), { s } = f, w = wall(k), r = k.frame('right', 0, 0, k.d, 0.05);
  // Guitars, bikes and stacks of televisions for the general pawnbroker; lit cases of gold for the other kind.
  const guitar = (g: Spot, x: number, c: number) => { g.face(x, 1.15, x + 0.36, 1.45, 0.05, k.flat(c)); g.face(x + 0.05, 1.45, x + 0.31, 1.65, 0.05, k.flat(c)); g.face(x + 0.15, 1.6, x + 0.21, 2.2, 0.06, k.flat(0x4a3020)); g.face(x + 0.12, 2.2, x + 0.24, 2.34, 0.06, k.flat(0x1c1814)); g.face(x + 0.13, 1.36, x + 0.23, 1.46, 0.07, k.flat(0x181210)); };
  for (const g of [w, r]) for (let v = 1.1; v < f.all.v1 - 0.4; v += 0.62) guitar(g, v, k.rng.pick([0xb84028, 0xd8a050, 0x1c1c20, 0x3a6a90, 0xe8e0d0]));
  for (const side of ['left', 'right'] as const) { const c = put(k, side, side === 'left' ? 0 : k.w - 0.6, 1, Math.min(2.8, deep(f.all)), 0.6); if (c) showcase(k, c, 'covers', s.v === 1 ? 0xffe080 : 0xf0e0d0); }
  halves(f, (z, i) => rows(k, { ...z, u0: z.u0 + (i ? 0.1 : 1.4), u1: z.u1 - (i ? 1.4 : 0.1) }, 'back', 1.1, 0.8, 0.8, 0.8, (c, n) => {
    if (s.v === 1) { showcase(k, c, 'covers', 0xffd870); c.box(0.4, 1, 0.3, 0.7, 1.3, 0.5, k.flat(0xe8c050), undefined, false); return; }
    if (n % 2) { c.box(0.1, 0, 0.1, 0.9, 0.9, 0.7, k.paint('crate')); c.box(0.2, 0.9, 0.2, 0.8, 1.1, 0.6, k.flat(0x8a8c90), undefined, false); return; }
    for (let q = 0; q < 2; q++) { const x = q * 0.08; c.box(x, q * 0.62, 0.05, x + 0.85, q * 0.62 + 0.6, 0.65, k.flat(q ? 0x5a4a3c : 0x2a2a2e)); c.face(x + 0.08, q * 0.62 + 0.1, x + 0.62, q * 0.62 + 0.52, 0.67, k.flat(q ? 0x20262c : 0x6a98b8, 1)); }
  }, 4));
  shopper(k, 2, 0.5);
};
const garage: Decorator = k => {
  strips(k); const f = plan(k), { s } = f, w = wall(k), z = f.left, len = 3.7;
  const lift = breadth(z) >= len + 0.1 && deep(z) >= 2 ? put(k, 'back', z.u0 + 0.05, z.v0 + (deep(z) - 2) / 2, len, 2) : null;
  if (lift) {
    // A car up on the hoist with a wheel off, and an oil tray under it.
    const c = k.rng.pick([0xb83a30, 0x3a5a8a, 0xd8c060, 0x5a7a68, 0xd8d8d4]), y = s.v ? 0.12 : 0.75, body = k.paint('carSide', c), dark = k.flat(0x1c1c1e), top = k.paint('carTop', c);
    lift.box(0, y + 0.22, 0.25, len, y + 0.78, 1.75, body, top); lift.box(0.95, y + 0.78, 0.35, 2.75, y + 1.2, 1.65, k.flat(0x3a4a54), top, false);
    for (const x of [0.45, len - 1]) for (const q of [0.2, 1.6]) if (s.v || x > 1 || q < 1) lift.box(x, y, q, x + 0.55, y + 0.5, q + 0.2, dark, dark, false);
    if (!s.v) for (const q of [0, 1.85]) { lift.box(1.7, 0, q, 1.95, 2.3, q + 0.15, k.flat(0xe0b030)); lift.box(1, y + 0.12, q ? 1.3 : 0.15, 2.7, y + 0.22, q ? 1.85 : 0.7, k.flat(0xe0b030), undefined, false); }
    else { lift.box(0.1, 0.9, 1.9, 0.5, 1.15, 2, k.flat(0xf0f0e8), undefined, false); for (const x of [0.4, 1.9]) lift.face(x, y + 0.25, x + 0.9, y + 0.6, 1.77, k.flat(0xa8a49c)); }
    lift.box(0.4, 0, 0.6, 1.3, 0.1, 1.4, k.flat(0x2a2a2a), k.flat(0x141210), false); maybe(k, lift, 0.6, 2.3, 0.75, 'worker', true);
  } else rows(k, z, 'back', 1.4, 1, 0.8, 0.8, c => { c.box(0, 0, 0, 0.1, 1.9, 0.1, k.flat(0xd8a030)); c.box(0, 1.8, 0, 1.2, 1.9, 0.1, k.flat(0xd8a030)); c.box(0.7, 0.5, 0.1, 1.3, 1, 0.8, k.paint('metal', 0x70747a, 0.8)); c.box(0.95, 1, 0, 1, 1.8, 0.05, k.flat(0x3a3a3a), undefined, false); c.box(0.6, 0, 0.1, 1.4, 0.5, 0.9, k.paint('wood', 0x8a7058)); }, 2);
  rows(k, { ...f.right, u0: f.right.u0 + 0.1 }, 'back', 1.2, 0.7, 0.8, 0.8, (c, n) => {
    if (n % 2) { for (const x of [0, 0.62]) c.box(x, 0, 0.05, x + 0.55, 0.9, 0.6, k.paint('metal', [0x3a6a90, 0xa84a30][x ? 1 : 0], 0.9), k.flat(0x3a3a3c)); return; }
    c.box(0, 0.1, 0, 1.2, 0.95, 0.6, k.flat(0xc02c24), k.flat(0x3a3a3c)); for (let q = 0; q < 4; q++) c.face(0.05, 0.16 + q * 0.2, 1.15, 0.33 + q * 0.2, 0.62, k.flat(0xd84038)); c.box(0.2, 0.95, 0.1, 0.7, 1.15, 0.4, k.flat(0x54585c), undefined, false);
  }, 4);
  w.face(1.1, 1.2, Math.min(2.6, f.all.v1), 2.2, 0.03, k.paint('tools', 0xffffff, 1.4)); if (f.all.v1 > 3.4) w.face(2.8, 1.4, 3.4, 2.2, 0.03, k.paint('poster', 0xf0a070)); shopper(k, 1, 0.5);
};
const barber: Decorator = k => {
  const f = plan(k), { s } = f; for (let u = k.w / 4; u < k.w; u += k.w / 2) k.lamp(u, k.d * 0.35, 1, 0.25, 0xffffff);
  let n = 0; const chair = (side: 'left' | 'right') => { for (let v = 1.05; v + 1.1 <= f.all.v1 + 0.2 && n < 6; v += 1.35) {
    const c = put(k, side, side === 'left' ? 0.95 : k.w - 1.75, v, 0.8, 0.8); if (!c) continue; n++;
    // Chair with its back to the room, so the customer faces the mirror.
    c.box(0.25, 0, 0.25, 0.55, 0.45, 0.55, k.flat(0xb8bcc0)); c.box(0.1, 0.45, 0.12, 0.7, 0.6, 0.7, k.flat(s.pad)); c.box(0.12, 0.6, 0.6, 0.68, 1.25, 0.72, k.flat(s.pad)); c.box(0.1, 0.18, 0, 0.7, 0.24, 0.12, k.flat(0xb8bcc0)); for (const x of [0.04, 0.7]) c.box(x, 0.6, 0.15, x + 0.06, 0.78, 0.6, k.flat(0xd8d8d8), undefined, false);
    if (n === 1 || k.rng.chance(0.3)) { c.person(0.4, 1.05, 'staff', true); }
  } };
  chair('right'); if (k.w > 8.5 && s.v !== 2) { const m = k.frame('left', 1, 0, f.all.v1 - 1, 0.35); k.claim(0, 1, 0.35, f.all.v1); m.box(0, 0.82, 0, m.w, 0.9, 0.35, k.paint('wood', 0xc09070), k.flat(0xf0ece4)); m.face(0, 1.05, m.w, 2.15, 0.03, k.flat(0xb8d4dc, 1)); m.face(0, 2.2, m.w, 2.28, 0.04, k.flat(0xfff4d8, 1)); for (let x = 0.2; x < m.w - 0.3; x += 0.45) m.face(x, 0.9, x + 0.12, 1.08, 0.2, k.flat(k.rng.pick([0x50a0c8, 0xd86a40, 0xe8e0c8]))); chair('left'); }
  else { const b = put(k, 'left', 0, 1, Math.min(2.6, deep(f.all)), 0.6); if (b) { b.box(0, 0, 0, b.w, 0.45, 0.6, k.paint('cloth', s.accent)); b.box(0, 0.45, 0, b.w, 0.95, 0.12, k.paint('cloth', s.accent)); maybe(k, b, b.w / 2, 0.75, 0.6); } posters(k, 3, ['left']); }
  const m = put(k, 'back', k.w / 2 - 1.25, f.all.v0 + 0.4, 0.55, 0.45); if (m) { m.box(0, 0, 0, 0.55, 0.42, 0.45, k.paint('wood'), k.paint('covers')); }
  telly(k, k.frame('left', 0, 0, k.d, 0.5), Math.max(1, f.all.v1 - 0.6), 2); shopper(k, 1, 0.5);
};
const phones: Decorator = k => {
  strips(k); const f = plan(k), { s } = f;
  if (s.v === 1) { halves(f, (z, i) => rows(k, { ...z, u0: z.u0 + (i ? 0.1 : 0) }, 'left', 1.1, 1.3, 0.35, 0.3, c => terminal(k, c, 0.35), 5)); const w = wall(k); w.face(1, 1.5, 1.8, 2.3, 0.04, k.paint('poster', 0x80c0f0)); w.face(2, 2.2, Math.min(4, f.all.v1), 2.26, 0.04, k.flat(0x40e0c0, 1)); const c = put(k, 'left', 0, f.all.v1 - 0.95, 0.9, 0.65); if (c) fridge(k, c, 0x30a070); }
  else {
    const c = put(k, 'left', 0, 1, deep(f.all), 0.45); if (c) { c.box(0, 0, 0, c.w, s.v ? 1 : 0.75, 0.45, k.flat(0xe8ecf0)); for (let x = 0.2; x < c.w - 0.35; x += 0.42) c.box(x, s.v ? 1 : 0.75, 0.15, x + 0.12, (s.v ? 1 : 0.75) + 0.2, 0.2, k.flat(k.rng.pick([0x1c1c22, 0x3050a0, 0xb0b4b8])), undefined, false); c.face(0, 1.3, c.w, 2.2, 0.04, k.paint('covers', 0xc8e0ff, 1.2, 1)); }
    halves(f, (z, i) => rows(k, { ...z, u0: z.u0 + (i ? 0.1 : 1.3), u1: z.u1 - 0.1 }, 'back', 1.2, 0.7, 0.8, 0.8, (d, n) => {
      if ((n + s.v) % 2) { d.box(0, 0, 0, 1.2, 0.8, 0.7, k.flat(0xf0f0ec), k.flat(0xd0dce8)); for (let q = 0; q < 2; q++) { d.box(0.1 + q * 0.55, 0.8, 0.1, 0.55 + q * 0.55, 1.18, 0.5, k.flat(q ? 0x2a2a2e : 0xd8d0b8), undefined, false); d.face(0.15 + q * 0.55, 0.86, 0.5 + q * 0.55, 1.12, 0.51, k.flat(q ? 0x40a0d0 : 0x3060b0, 1)); } }
      else { showcase(k, d, 'covers', 0xa8d0ff); d.box(0.45, 1, 0.25, 0.75, 1.35, 0.4, k.flat(s.accent, 1), undefined, false); }
    }, 5));
  }
  shopper(k, 2);
};
const video: Decorator = k => {
  strips(k); const f = plan(k), { s } = f, w = k.frame('left', 1, 0, Math.max(0.8, deep(f.all) - (s.v === 1 ? 1.7 : 0)), 0.35);
  if (s.v === 1) for (let i = 0; i < 2; i++) { const c = put(k, 'left', 0, f.all.v1 - 0.85 * (i + 1), 0.75, 0.8); if (c) { arcade(k, c); maybe(k, c, 0.38, 1.2, 0.45, 'guest', true); } }
  if (k.free(0, 1, 0.35, 1 + w.w)) { k.claim(0, 1, 0.35, 1 + w.w); w.box(0, 0, 0, w.w, 1.9, 0.35, k.paint('covers', 0xffffff, 1.5)); w.face(0, 1.95, w.w, 2.25, 0.3, k.flat(s.accent, 1)); }
  halves(f, (z, i) => rows(k, { ...z, u0: z.u0 + (i ? 0.1 : 1.2), u1: z.u1 - 0.1 }, s.v === 2 ? 'left' : 'back', s.v === 2 ? Math.min(2.4, deep(z)) : 1.6, 0.55, 0.9, 0.85, (c, n) => { gondola(k, c, 'covers', k.rng.pick([0xffffff, 0xffe0c0, 0xd0e0ff]), 1.4); c.face(0.2, 1.4, c.w - 0.2, 1.62, c.d / 2, k.flat([0xd83a30, 0x30a060, 0x3060c0, 0xe0a020][(n + i) % 4], 1)); maybe(k, c, c.w / 2, c.d + 0.35, 0.3, 'guest', true); }, 6));
  // A cardboard film star by the way in.
  const c = put(k, 'back', k.w / 2 + 0.7, 1, 0.6, 0.12); if (c) { c.box(0, 0, 0, 0.6, 0.06, 0.12, k.flat(0x3a3a3a)); c.face(0, 0.06, 0.6, 1.75, 0.06, k.paint('poster', k.rng.pick([0xf0a060, 0x90c0f0]))); }
  posters(k, 1); shopper(k, 1);
};
const bank: Decorator = k => {
  const f = plan(k, 1.4); for (let u = k.w / 6; u < k.w; u += k.w / 3) k.lamp(u, k.d * 0.4, 0.7, 0.7, 0xfff0d0);
  halves(f, (z, i) => {
    rows(k, { ...z, u0: z.u0 + (i ? 0.5 : 0.9), u1: z.u1 - (i ? 0.9 : 0.5) }, 'back', 1.5, 1.7, 0.8, 0.8, (c, n) => {
      if ((n + i) % 2) { c.box(0, 0.68, 0.5, 1.5, 0.76, 1.2, k.paint('wood', 0x9a6040)); c.box(0.1, 0, 0.55, 1.4, 0.68, 0.7, k.paint('wood', 0x8a5438)); c.box(0.5, 0.76, 0.6, 0.95, 1.14, 0.95, k.flat(0xd8d4c4), undefined, false); for (const q of [0, 1.3]) c.box(0.55, 0, q, 0.95, 0.5, q + 0.4, k.paint('cloth', 0x2a4a6a)); c.person(0.75, 0.2, 'worker'); return; }
      for (const q of [0.2, 1.1]) { for (const x of [0, 0.7, 1.4]) c.box(x, 0, q, x + 0.07, 0.95, q + 0.07, k.flat(0xd0a850)); c.box(0.07, 0.8, q + 0.02, 1.4, 0.86, q + 0.05, k.flat(0x8a2030), undefined, false); }
    }, 2);
  });
  for (const v of [1, f.all.v1 - 0.9]) { const c = put(k, 'left', 0, v, 0.8, 0.6); if (c) { c.box(0, 0, 0, 0.8, 1.7, 0.6, k.flat(0x3a5a7a)); c.face(0.12, 1, 0.68, 1.4, 0.62, k.flat(0x60c0e0, 1)); c.face(0.05, 1.45, 0.75, 1.65, 0.62, k.flat(0xf0c040, 1)); c.face(0.2, 0.7, 0.6, 0.85, 0.63, k.flat(0x1c1c1e)); } }
  plant(k, put(k, 'right', k.w - 0.5, 1, 0.5, 0.5)); plant(k, put(k, 'right', k.w - 0.5, f.all.v1 - 0.55, 0.5, 0.5)); k.frame('right', 1.8, 0, 1.2, 0.05).face(0, 1.1, 1.2, 2, 0.04, k.paint('menu', 0xffffff)); shopper(k, 3);
};
const other: Decorator = k => { k.hang(0.6, 1.3, 2, k.paint('poster', k.rng.pick([0xf08060, 0x70c0c8, 0xf0c860]))); };
/** The newer trades place things freely, so keep the way along the counter to the staff door open for them. */
const trade = (d: Decorator): Decorator => k => { k.claim(0, k.d - COUNTER - 0.85, k.w, k.d); k.glow = shopLook(k.plan.lot).glow; d(k); };
const BY_BIZ: Partial<Record<BizKind, Decorator>> = { corner, garden, print, diner, laundry, pawn, garage, barber, phones, video, bank, bar: BAR, ...Object.fromEntries(Object.entries(TRADES).map(([k, d]) => [k, trade(d)])) };

export const SHOPS: Partial<Record<RoomKind, Decorator>> = {
  shop: k => { const biz = k.plan.lot.biz; if (!k.bare && biz && biz !== 'home') (BY_BIZ[biz] ?? other)(k); },
};
