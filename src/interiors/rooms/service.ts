import type { RoomKind } from '../../world/interior';
import type { Decorator, Skin } from '../kit';

/** Everything a building shares: lobbies, halls, plant rooms and stores. */
export const SERVICE_SKINS: Partial<Record<RoomKind, Skin | Skin[]>> = {
  lobby: { wall: { tex: 'panel', color: 0xf0e4cc, scale: 3 }, floor: { tex: 'tiles', color: 0xe0d8d0, scale: 4 }, glow: 0.95 }, passage: { wall: { tex: 'plaster', color: 0xb8b098 }, floor: { tex: 'tiles', color: 0xa8a090, scale: 2 }, glow: 0.7 }, corridor: { wall: { tex: 'plaster', color: 0xc0b498 }, floor: { tex: 'cloth', color: 0x7a4438, scale: 1.4 }, glow: 0.7 },
  stairs: { wall: { tex: 'plaster', color: 0xb0b0a8 }, floor: { tex: 'panel', color: 0xb0a89c }, glow: 0.7 }, hut: { wall: { tex: 'plaster', color: 0xa8a8a0 }, floor: { tex: 'panel', color: 0xb0a89c }, glow: 0.7 }, staff: { wall: { tex: 'plaster', color: 0xa8b0a8 }, floor: { tex: 'sidewalk', color: 0xb0b0ac }, glow: 0.7 },
  boiler: { wall: { tex: 'brick', color: 0x9a9088 }, floor: { tex: 'asphalt', color: 0xc0b8b0 }, ceil: { tex: 'white', color: 0x4a4644 }, glow: 0.55 }, electrical: { wall: { tex: 'panel', color: 0xa0a4a4 }, floor: { tex: 'asphalt', color: 0xb0b0b0 }, glow: 0.6 }, laundry: { wall: { tex: 'tiles', color: 0xc8dcd8, scale: 2 }, floor: { tex: 'tiles', color: 0xb0b0a8, scale: 2 }, glow: 0.9 }, lockup: { wall: { tex: 'metal', color: 0x9a9c98, scale: 2 }, floor: { tex: 'sidewalk', color: 0xa0a09c }, glow: 0.55 },
};
export const SERVICE: Partial<Record<RoomKind, Decorator>> = {
  lobby: k => { for (let u = 2; u < k.w; u += 3) k.lamp(u, k.d / 2, 0.8, 0.8); const s = k.against(2.2, 1.6, 1.1, 0.6); if (s) { s.box(0, 0, 1, 2.2, 1.05, 1.5, k.paint('wood', 0xa87858), k.flat(0x3a3430)); s.person(1.1, 0.5, 'staff'); } const m = k.against(1.8, 0.35, 1.8); if (m) { m.box(0, 0.7, 0, 1.8, 1.7, 0.2, k.flat(0xb09858)); for (let x = 0; x < 6; x++) for (let y = 0; y < 4; y++) m.face(0.04 + x * 0.29, 0.74 + y * 0.24, 0.3 + x * 0.29, 0.94 + y * 0.24, 0.21, k.flat(0x8a743c)); } for (let i = 0; i < 2; i++) { const b = k.against(1.6, 0.6, 0.5); b?.box(0, 0, 0, 1.6, 0.42, 0.6, k.paint('cloth', 0x5a4a3a)); } },
  passage: k => { k.lamp(k.w / 2, k.d / 2, 0.3, 0.9); k.hang(1.3, 1, 1.5, k.flat(0x9a9068), ['left', 'right']); },
  corridor: k => { for (let u = 2; u < k.w; u += 4) k.lamp(u, k.d / 2, 0.9, 0.25); k.hang(0.3, 1.1, 1.6, k.flat(0xc83028), ['front']); },
  staff: k => { k.lamp(); const s = k.against(1.2, 0.5, 2); if (s) { s.box(0, 0, 0, 1.2, 1.9, 0.5, k.flat(0x6a8a94)); for (const x of [0.02, 0.42, 0.82]) s.face(x, 0.05, x + 0.36, 1.85, 0.51, k.paint('metal', 0x8ab0bc)); } const b = k.against(0.6, 0.45, 0.8); if (b) { b.box(0.05, 0, 0.05, 0.5, 0.35, 0.4, k.flat(0xd8b030)); b.box(0.25, 0.35, 0.2, 0.29, 1.4, 0.24, k.paint('wood')); } },
  boiler: k => {
    k.lamp(k.w / 2, k.d / 2, 0.3, 0.9, 0xffd890);
    const s = k.against(1.8, 1.4, 2, 0.4); if (s) { s.box(0, 0.1, 0.1, 1.8, 1.7, 1.4, k.paint('metal', 0xa86a50, 2)); s.face(0.3, 0.35, 0.9, 0.8, 1.41, k.flat(0xff9030, 1)); s.box(0.7, 1.7, 0.5, 1.1, k.ceil, 0.9, k.paint('metal', 0x8a8c90), undefined, false); }
    const a = k.against(2, 1, 1.8, 0.3); if (a) { a.box(0, 0, 0, 2, 1.5, 1, k.paint('metal', 0xc8d0d0, 2)); a.face(0.15, 0.3, 0.95, 1.2, 1.01, k.flat(0x2a2e30)); a.face(1.05, 0.3, 1.85, 1.2, 1.01, k.flat(0x2a2e30)); }
    k.box(0, k.ceil - 0.55, k.d * 0.3, k.w, k.ceil - 0.1, k.d * 0.3 + 0.5, k.paint('metal', 0xc0c4c8, 1.5)); for (const v of [0.7, 0.8]) k.box(0, k.ceil - 0.35, k.d * v, k.w, k.ceil - 0.23, k.d * v + 0.12, k.flat(v > 0.75 ? 0xa83a2a : 0x3a6a9a));
  },
  electrical: k => { k.lamp(); for (let i = 0; i < 3; i++) { const s = k.against(0.8, 0.35, 1.9); if (s) { s.box(0, 0.2, 0, 0.8, 1.8, 0.35, k.flat(0x6a7278)); s.face(0.1, 1.2, 0.7, 1.6, 0.36, k.flat(0xe0b020)); s.box(0.3, 1.8, 0.1, 0.5, k.ceil, 0.25, k.flat(0x50565a), undefined, false); } } },
  laundry: k => { k.lamp(); for (let i = 0; i < 5; i++) { const s = k.against(0.7, 0.7, 1); if (s) { s.box(0, 0, 0, 0.7, 0.92, 0.7, k.flat(0xe8e8e4)); s.face(0.14, 0.2, 0.56, 0.62, 0.71, k.flat(0x3a4a58)); } } },
  lockup: k => { k.lamp(k.w / 2, k.d / 2, 0.25, 0.25, 0xffd890); if (!k.bare) for (let i = 0; i < 6; i++) { const w = k.rng.range(0.5, 0.9), h = k.rng.range(0.4, 1.1), s = k.against(w, w, h); s?.box(0, 0, 0, w, h, w, k.paint('crate', k.rng.pick([0xffffff, 0xd8c0a0, 0xc0ccd0]))); } },
};
