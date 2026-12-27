import type { Decorator, Kit, Skin } from '../kit';
import type { RoomKind } from '../../world/interior';

/** Self storage: the office by the door, the aisles of roll-up doors and the units behind them. */
export const STORAGE_SKINS: Partial<Record<RoomKind, Skin>> = {
  storage: { wall: { tex: 'metal', color: 0x9aa0a4, scale: 1.4 }, floor: { tex: 'sidewalk', color: 0x9a968e }, ceil: { tex: 'metal', color: 0x6a6c6c, scale: 3 }, glow: 0.62 },
  storehall: { wall: { tex: 'metal', color: 0xe8e2d4, scale: 1.2 }, floor: { tex: 'sidewalk', color: 0xc0bcb4 }, ceil: { tex: 'metal', color: 0x8a8c8c, scale: 3 }, glow: 0.9 },
  storedesk: { wall: { tex: 'plaster', color: 0xe8dcc0 }, floor: { tex: 'tiles', color: 0xb8a890, scale: 2 }, glow: 0.95 },
};
const ORANGE = 0xe8742c;
/** Which of the seven bars each figure lights: top, upper left, upper right, middle, lower left, lower right, bottom. */
const BARS = [0b1110111, 0b0010010, 0b1011101, 0b1011011, 0b0111010, 0b1101011, 0b1101111, 0b1010010, 0b1111111, 0b1111011];
/** The unit's number on a plate over its door, on the side people walk past. */
function number(k: Kit, text: string, u: number, v: number, out: 1 | -1) {
  const W = 0.09, H = 0.15, T = 0.022, total = text.length * (W + 0.04) + 0.04, ink = k.flat(0x1c1e22, 1);
  const slab = (x0: number, y0: number, x1: number, y1: number, d0: number, d1: number, p: ReturnType<Kit['flat']>) => k.box(x0, y0, v + out * (out > 0 ? d0 : d1), x1, y1, v + out * (out > 0 ? d1 : d0), p);
  slab(u - total / 2, 2.2, u + total / 2, 2.43, 0.005, 0.02, k.flat(0xf4ead0, 0.95));
  [...text].forEach((c, i) => {
    // Read from outside, so left to right runs against u when facing along v.
    const at = u + out * (total / 2 - 0.04 - i * (W + 0.04) - W / 2), y = 2.24, on = BARS[Number(c)];
    const bar = (bit: number, a: number, y0: number, b: number, y1: number) => { if (on & (1 << (6 - bit))) slab(at + Math.min(-out * a, -out * b), y + y0, at + Math.max(-out * a, -out * b), y + y1, 0.02, 0.026, ink); };
    bar(0, -W / 2, H - T, W / 2, H); bar(1, -W / 2, H / 2, -W / 2 + T, H); bar(2, W / 2 - T, H / 2, W / 2, H); bar(3, -W / 2, H / 2 - T / 2, W / 2, H / 2 + T / 2);
    bar(4, -W / 2, 0, -W / 2 + T, H / 2); bar(5, W / 2 - T, 0, W / 2, H / 2); bar(6, -W / 2, 0, W / 2, T);
  });
}
const unit: Decorator = k => {
  const r = k.room, o = k.level.openings.find(q => q.type === 'rollup' && q.place === r.place), name = k.plan.units.get(r.place)?.name;
  k.lamp(k.w / 2, k.d / 2, 0.3, 0.3, 0xffe8c0);
  if (!o || !name) return;
  // The wall is 12 cm thick, and the plate goes on its far face.
  const out = o.v > (r.v0 + r.v1) / 2 ? 1 : -1;
  number(k, name, o.u - r.u0, o.v - r.v0 + out * 0.06, out);
};
const hall: Decorator = k => {
  for (let u = 1.4; u < k.w; u += 3.2) k.lamp(u, k.d / 2, 1.1, 0.18, 0xf0f8ff);
  const paint = k.flat(ORANGE, 0.85);
  // A stripe along both long walls, over the doors, and a yellow line to walk down.
  if (k.w > k.d) { for (const v of [0.005, k.d - 0.02]) k.box(0, 2.55, v, k.w, 2.68, v + 0.015, paint); k.box(0, 0.021, k.d / 2 - 0.03, k.w, 0.026, k.d / 2 + 0.03, k.flat(0xe8c040, 0.8)); }
};
const desk: Decorator = k => {
  const wood = k.paint('wood', 0x8a6a48), v = k.d - 1.5;
  // The counter, across the back of the office, with whoever is in behind it.
  k.box(0.1, 0, v, k.w - 1.3, 1.05, v + 0.6, k.flat(ORANGE, 0.75), wood, true);
  k.box(0.5, 1.05, v + 0.15, 1.0, 1.4, v + 0.2, k.flat(0x2a2c30)); k.box(0.53, 1.09, v + 0.14, 0.97, 1.36, v + 0.15, k.paint('screen', 0x60d080, undefined, 1));
  k.box(k.w - 1.9, 1.05, v + 0.2, k.w - 1.6, 1.1, v + 0.45, k.flat(0xf0ece0, 0.9));
  // The board of auctions, and padlocks and cartons for sale.
  k.box(0.005, 1.2, 0.8, 0.03, 2.2, 2.4, k.paint('board'));
  k.box(0.02, 2.22, 0.9, 0.035, 2.45, 2.3, k.flat(ORANGE, 1));
  for (let i = 0; i < 4; i++) k.box(k.w - 0.55, 0, 0.7 + i * 0.6, k.w - 0.05, 0.45 + (i % 2) * 0.35, 1.2 + i * 0.6, k.flat([0xc8a070, 0xb89060][i % 2], 0.8), undefined, true);
  k.lamp(k.w / 2, k.d / 3, 0.8, 0.8); k.lamp(k.w / 2, (k.d * 3) / 4, 0.8, 0.8);
};
export const STORAGE_ROOMS = { storage: unit, storehall: hall, storedesk: desk };
