import type { RoomKind } from '../../world/interior';
import type { Decorator, Skin } from '../kit';

/** Basement clubs. */
export const NIGHTLIFE_SKINS: Partial<Record<RoomKind, Skin | Skin[]>> = {
  club: { wall: { tex: 'brick', color: 0x7a5a78 }, floor: { tex: 'tiles', color: 0x8a7a98, scale: 3 }, ceil: { tex: 'white', color: 0x24202a }, glow: 0.45 },
};
export const NIGHTLIFE: Partial<Record<RoomKind, Decorator>> = {
  club: k => {
    const bar = k.against(3.2, 1.6, 1.1, 0.8); if (bar) { bar.box(0, 0, 1.1, 3.2, 1.08, 1.6, k.paint('wood', 0x8a5a48), k.flat(0x3a2a3c)); bar.box(0, 0, 0, 3.2, 1.9, 0.25, k.paint('shelf', 0xffffff, 1, 0.9)); bar.person(1.6, 0.7, 'staff'); }
    const stage = k.against(2.6, 1.4, 0.5, 0.6); if (stage) { stage.box(0, 0, 0, 2.6, 0.35, 1.4, k.flat(0x1c1a22)); stage.box(0.6, 0.35, 0.5, 2, 1.2, 1, k.flat(0x2a2a30)); for (const x of [0, 2.1]) stage.box(x, 0.35, 0.1, x + 0.5, 1.7, 0.6, k.flat(0x141418)); stage.person(1.3, 0.3, 'staff'); }
    const floor = k.middle(3, 2.4, 0.3) ?? k.middle(2, 1.6, 0.2);
    if (floor) { const n = Math.round(floor.w / 0.5), q = Math.round(floor.d / 0.5); for (let a = 0; a < n; a++) for (let b = 0; b < q; b++) floor.box(a * floor.w / n, 0.021, b * floor.d / q, (a + 1) * floor.w / n, 0.04, (b + 1) * floor.d / q, k.flat([0xff4a90, 0x40c0ff, 0xffc040, 0x8050ff][(a + b * 3) % 4], 0.9), undefined, false); for (let i = 0; i < 4; i++) floor.person(0.4 + k.rng.next() * (floor.w - 0.8), 0.4 + k.rng.next() * (floor.d - 0.8), 'dancer'); }
    for (let i = 0; i < 4; i++) { const t = k.against(1, 1.1, 0.8); if (t) { t.box(0, 0, 0, 1, 0.45, 0.4, k.paint('cloth', 0x7a2f4a)); t.box(0.3, 0, 0.6, 0.7, 0.6, 1, k.flat(0x2a2630)); } }
    for (const c of [0xff3a80, 0x3aa0ff, 0xb060ff]) k.hang(1.4, 1.7, 1.78, k.flat(c, 1)); k.lamp(k.w / 3, k.d / 2, 0.3, 0.3, 0xff60a0); k.lamp((k.w * 2) / 3, k.d / 2, 0.3, 0.3, 0x60a0ff);
  },
};
