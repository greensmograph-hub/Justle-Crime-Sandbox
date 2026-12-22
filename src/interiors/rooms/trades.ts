import type { BizKind } from '../../world/city';
import type { Paint } from '../../render/mesh';
import type { Decorator, Kit, Side, Spot } from '../kit';

const SIDES: Side[] = ['right', 'left'];
/** Clothes on a rail: one thin box per few garments. */
const rail = (k: Kit) => (s: Spot) => {
  const steel = k.paint('metal', 0xb0b4bc); s.box(0, 0, 0.22, 0.05, 1.45, 0.28, steel); s.box(s.w - 0.05, 0, 0.22, s.w, 1.45, 0.28, steel); s.box(0, 1.42, 0.23, s.w, 1.46, 0.27, steel, steel, false);
  for (let x = 0.12; x < s.w - 0.25; x += 0.24) s.box(x, 0.6, 0.03, x + 0.15, 1.4, 0.47, k.paint('cloth', k.rng.pick([0x2a2a30, 0xc83a4a, 0x3a5a9a, 0xe8e4dc, 0xd8a030, 0x4a7a4a])), undefined, false);
};
const desk = (k: Kit, screen: number) => (s: Spot) => {
  s.box(0, 0.68, 0, s.w, 0.74, 0.65, k.paint('wood', 0xb8a890)); s.box(0, 0, 0, 0.06, 0.68, 0.65, k.flat(0x5a5c62)); s.box(s.w - 0.06, 0, 0, s.w, 0.68, 0.65, k.flat(0x5a5c62));
  s.box(s.w / 2 - 0.24, 0.74, 0.08, s.w / 2 + 0.24, 1.14, 0.42, k.flat(0x34363c), undefined, false); s.face(s.w / 2 - 0.2, 0.79, s.w / 2 + 0.2, 1.1, 0.43, k.flat(screen, 1));
};
/** An open rack of whatever hums. */
const rack = (k: Kit, tex: 'gpus' | 'phoneGrid', tint = 0xffffff) => (s: Spot) => { s.box(0, 0, 0, s.w, 1.95, 0.5, k.flat(0x2c2e34)); s.face(0.05, 0.1, s.w - 0.05, 1.9, 0.51, k.paint(tex, tint, 0.9, 1)); };

/** What hangs behind the counter, over the grocery shelves every shop starts with. Stops short of the staff door. */
const behind = (k: Kit, p: Paint) => {
  // Keep a clear walk along the counter, so its gap and the staff door can always be reached.
  k.claim(0, k.d - 3.4, k.w, k.d);
  k.box(0, 0.02, k.d - 0.05, k.w - 1.45, k.ceil - 0.02, k.d - 0.02, p);
};

/** Shop floors of the newer business types, by kind. Kept apart from the original shops so both can grow side by side. */
export const TRADES: Partial<Record<BizKind, Decorator>> = {
  streetwear: k => {
    behind(k, k.paint('awning', 0x3a3a48, 3));
    for (let i = 0; i < 2; i++) { const s = k.against(1.7, 0.5, 1.5, 0.7, SIDES); if (s) rail(k)(s); }
    const t = k.middle(1.3, 0.7, 0.8); if (t) { t.box(0, 0, 0, 1.3, 0.6, 0.7, k.paint('wood', 0xd8c8b0)); for (let i = 0; i < 4; i++) t.box(0.08 + i * 0.3, 0.6, 0.12, 0.32 + i * 0.3, 0.68 + k.rng.next() * 0.1, 0.56, k.paint('cloth', k.rng.pick([0xe05a7a, 0x2a2a30, 0xe8c040, 0x5a8ac0])), undefined, false); }
    for (const c of [0xff4a7a, 0x40d0e0]) k.hang(0.9, 2, 2.1, k.flat(c, 1), SIDES);
    k.hang(0.7, 1.2, 1.9, k.flat(0x1c1c22), SIDES);
  },
  jewelry: k => {
    behind(k, k.paint('jewels', 0xffffff, 0.9, 1));
    const glass = (s: Spot) => { s.box(0, 0, 0, s.w, 0.75, 0.55, k.paint('wood', 0x6a3a34)); s.box(0, 0.75, 0, s.w, 1, 0.55, k.flat(0xc8dce4), k.paint('jewels', 0xffffff, 0.6, 1)); };
    for (let i = 0; i < 2; i++) { const s = k.against(1.7, 0.55, 1, 0.8, SIDES); if (s) { glass(s); if (k.rng.chance(0.5)) s.person(0.85, 0.95, 'guest', true); } }
    const m = k.middle(1.5, 0.55, 0.8); if (m) glass(m);
    for (let i = 0; i < 2; i++) k.hang(0.9, 1.3, 1.9, k.paint('jewels', 0xffffff, undefined, 1), SIDES);
    k.lamp(k.w / 2, k.d * 0.35, 1.6, 0.12, 0xffe8b0);
  },
  chop: k => {
    behind(k, k.paint('metal', 0xa8b0b4, 2));
    // A stripped shell up on stands, with its doors and wheels round the walls.
    const c = k.middle(2.8, 1.5, 0.3) ?? k.middle(2.3, 1.4, 0.2);
    if (c) {
      const paint = k.rng.pick([0xa04a40, 0x4a6a8a, 0x8a8a90]); for (const x of [0.15, c.w - 0.35]) for (const z of [0.25, c.d - 0.45]) c.box(x, 0, z, x + 0.2, 0.4, z + 0.2, k.flat(0xc8a020));
      c.box(0, 0.4, 0, c.w, 0.85, c.d, k.paint('carSide', paint)); c.box(c.w * 0.25, 0.85, 0.12, c.w * 0.72, 1.3, c.d - 0.12, k.flat(0x24262a)); c.person(c.w * 0.5, c.d + 0.35, 'worker', true);
    }
    const b = k.against(1.6, 0.6, 1.5, 0.5, SIDES); if (b) { b.box(0, 0, 0, 1.6, 0.85, 0.6, k.paint('metal', 0xb04a3a)); b.face(0.1, 1, 1.5, 1.7, 0.03, k.flat(0x3a3c40)); for (let i = 0; i < 4; i++) b.face(0.2 + i * 0.34, 1.1, 0.27 + i * 0.34, 1.6, 0.05, k.flat(0xb8bcc4)); }
    for (let i = 0; i < 2; i++) { const s = k.against(0.65, 0.65, 0.9, 0, SIDES); if (s) for (let n = 0; n < 4; n++) s.box(0.02 * n, n * 0.21, 0.02, 0.6 + 0.02 * (n % 2), n * 0.21 + 0.19, 0.6, k.flat(0x26262a), k.flat(0x3a3a3e), n === 0); }
  },
  miner: k => {
    behind(k, k.paint('gpus', 0xffffff, 1, 1));
    for (let i = 0; i < 4; i++) { const s = k.against(1.2, 0.5, 1.95, 0.7, SIDES); if (s) rack(k, 'gpus')(s); }
    const m = k.middle(1.2, 0.5, 0.8); if (m) rack(k, 'gpus')(m);
    k.box(0.05, k.ceil - 0.4, k.d * 0.4, k.w - 0.05, k.ceil - 0.08, k.d * 0.4 + 0.4, k.paint('metal', 0xc0c4c8, 1.5)); k.lamp(k.w / 2, k.d * 0.25, 0.9, 0.12, 0x70b0ff);
  },
  clicks: k => {
    behind(k, k.paint('phoneGrid', 0xffffff, 1, 1));
    for (let i = 0; i < 3; i++) { const s = k.against(1.4, 0.5, 1.95, 0.8, SIDES); if (s) { rack(k, 'phoneGrid')(s); if (i < 2) s.person(0.7, 0.95, 'worker', true); } }
    const d = k.middle(1.2, 0.65, 0.3); if (d) desk(k, 0xf0a0b0)(d);
    k.hang(1.1, 1.2, 1.8, k.flat(0x40d070, 1), SIDES);
  },
  render: k => {
    behind(k, k.paint('gpus', 0xc0a0ff, 1, 1));
    for (let i = 0; i < 3; i++) { const s = k.against(0.8, 0.5, 1.95, 0.6, SIDES); if (s) rack(k, 'gpus', 0xc0a0ff)(s); }
    k.rows(1.2, 0.65, 0.85, 1, (s, i) => { desk(k, [0xe07040, 0x50b0d0, 0x90d060][i % 3])(s); if (i < 2) s.person(s.w / 2, 0.95, 'worker', true); }, 3);
    k.hang(1.2, 1.1, 1.9, k.flat(0x604a90, 1), SIDES); k.lamp(k.w / 2, k.d * 0.3, 0.8, 0.12, 0xb090ff);
  },
};
