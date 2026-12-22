import type { RoomKind } from '../../world/interior';
import type { Decorator, Kit, Skin, Spot } from '../kit';

/** Offices, warehouses, stockrooms and the rooms behind shops. */
export const WORK_SKINS: Partial<Record<RoomKind, Skin | Skin[]>> = {
  office: { wall: { tex: 'plaster', color: 0xd8dce0 }, floor: { tex: 'cloth', color: 0x6a7480, scale: 1.5 }, ceil: { tex: 'tiles', color: 0xf0f0ec, scale: 2.4 }, glow: 0.95 }, executive: { wall: { tex: 'wood', color: 0xc09878, scale: 3 }, floor: { tex: 'cloth', color: 0x5a3a34, scale: 1.5 }, glow: 0.8 },
  meeting: { wall: { tex: 'plaster', color: 0xc8d0d8 }, floor: { tex: 'cloth', color: 0x50606c, scale: 1.5 }, ceil: { tex: 'tiles', color: 0xf0f0ec, scale: 2.4 }, glow: 0.95 }, breakroom: { wall: { tex: 'plaster', color: 0xe0dcc0 }, floor: { tex: 'tiles', scale: 2 }, glow: 0.95 },
  warehouse: { wall: { tex: 'metal', color: 0xb8bcb8, scale: 3 }, floor: { tex: 'sidewalk', color: 0xb0b0b0 }, ceil: { tex: 'metal', color: 0x8a8c8c, scale: 3 }, glow: 0.7 }, stock: { wall: { tex: 'plaster', color: 0xb8b0a0 }, floor: { tex: 'sidewalk', color: 0xb8b4ac }, glow: 0.7 },
  vault: { wall: { tex: 'metal', color: 0xc8ccd4, scale: 2 }, floor: { tex: 'tiles', color: 0xb0b4bc, scale: 2 }, glow: 0.9 },
};
const desk = (k: Kit) => (s: Spot) => {
  s.box(0, 0.68, 0, 1.4, 0.74, 0.7, k.paint('wood', 0xd8c8b0)); s.box(0, 0, 0, 0.35, 0.68, 0.7, k.flat(0x8a8c90)); s.box(1.34, 0, 0, 1.4, 0.68, 0.7, k.flat(0x8a8c90));
  s.box(0.5, 0.74, 0.1, 0.95, 1.12, 0.5, k.flat(0xd8d4c4), undefined, false); s.face(0.54, 0.8, 0.91, 1.08, 0.51, k.flat(0x4a9ac0, 1)); s.box(0.5, 0, 0.85, 0.95, 0.48, 1.25, k.flat(0x34383e)); if (k.rng.chance(0.3)) s.person(0.72, 1.45, 'worker', true);
};
const racks = (k: Kit, max: number) => k.rows(1.8, 0.7, 1, 1.3, s => { for (const y of [0.05, 0.75, 1.45]) { s.box(0, y, 0, 1.8, y + 0.05, 0.7, k.paint('metal')); for (let i = 0; i < 3; i++) if (k.rng.chance(0.7)) s.box(0.08 + i * 0.58, y + 0.05, 0.1, 0.56 + i * 0.58, y + 0.5, 0.6, k.paint('crate', k.rng.pick([0xffffff, 0xd8c0a0, 0xb0c0c8])), undefined, false); } s.box(0, 0, 0, 0.05, 1.95, 0.7, k.paint('metal')); s.box(1.75, 0, 0, 1.8, 1.95, 0.7, k.paint('metal')); }, max);

export const WORK: Partial<Record<RoomKind, Decorator>> = {
  office: k => { for (let v = 1.4; v < k.d; v += 2.4) for (let u = 1.4; u < k.w; u += 2.8) k.lamp(u, v, 1.1, 0.3, 0xf0f8ff); if (!k.bare) { k.rows(1.4, 1.3, 0.9, 0.8, desk(k), 10); const s = k.against(0.9, 0.5, 1.4); s?.box(0, 0, 0, 0.9, 1.35, 0.5, k.flat(0x8a9088)); } },
  executive: k => { k.lamp(); if (k.bare) return; const s = k.middle(2, 1, 0.8); if (s) { s.box(0, 0, 0, 2, 0.78, 1, k.paint('wood', 0x9a6a48)); s.box(0.75, 0, 1.15, 1.25, 1.1, 1.65, k.flat(0x2a2422)); } const b = k.against(1.6, 0.35, 2); if (b) { b.box(0, 0, 0, 1.6, 2, 0.35, k.paint('wood')); b.face(0.05, 0.05, 1.55, 1.95, 0.36, k.paint('shelf')); } },
  meeting: k => { k.lamp(); if (k.bare) return; const s = k.middle(Math.min(2.6, k.w - 1.4), 1, 0.6); if (s) { s.box(0, 0.68, 0, s.w, 0.75, 1, k.paint('wood')); s.box(s.w / 2 - 0.2, 0, 0.3, s.w / 2 + 0.2, 0.68, 0.7, k.flat(0x3a3c40)); } k.hang(1.6, 0.9, 2, k.flat(0xf4f4f0)); },
  breakroom: k => { k.lamp(); const s = k.against(1.8, 0.6, 1.2); if (s) { s.box(0, 0, 0, 1.8, 0.9, 0.6, k.paint('wood', 0xe0d8c8), k.flat(0x8a8680)); s.box(0.2, 0.9, 0.15, 0.5, 1.25, 0.45, k.flat(0x26262a)); } const f = k.against(0.9, 0.8, 1.9); if (f) { f.box(0, 0, 0, 0.9, 1.85, 0.8, k.flat(0xb03028)); f.face(0.08, 0.6, 0.6, 1.7, 0.81, k.paint('shelf', 0xffffff, undefined, 1)); } },
  warehouse: k => { for (let u = 2; u < k.w; u += 3.6) k.lamp(u, k.d / 2, 1.2, 0.3); if (!k.bare) racks(k, 6); },
  stock: k => { k.lamp(); if (!k.bare) racks(k, 4); },
  vault: k => { k.lamp(); for (let i = 0; i < 4; i++) { const s = k.against(1.4, 0.5, 2); if (s) { s.box(0, 0, 0, 1.4, 2, 0.5, k.flat(0x9aa0a8)); for (let x = 0; x < 4; x++) for (let y = 0; y < 5; y++) s.face(0.05 + x * 0.34, 0.1 + y * 0.38, 0.33 + x * 0.34, 0.42 + y * 0.38, 0.51, k.flat(0xc8b070)); } } },
};
