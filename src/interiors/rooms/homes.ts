import type { RoomKind } from '../../world/interior';
import type { Decorator, Kit, Skin } from '../kit';

/** Flats, studios, lofts and penthouses. */
export const HOME_SKINS: Partial<Record<RoomKind, Skin | Skin[]>> = {
  living: { wall: { tex: 'plaster', color: 0xe8d8b8 }, floor: { tex: 'wood' }, glow: 0.85 }, studio: { wall: { tex: 'plaster', color: 0xc8d4c0 }, floor: { tex: 'wood', color: 0xd8c8b8 }, glow: 0.85 },
  bedroom: { wall: { tex: 'plaster', color: 0xc8c8dc }, floor: { tex: 'cloth', color: 0x8a7a8c, scale: 2 }, glow: 0.75 }, kitchen: { wall: { tex: 'plaster', color: 0xe8e0c0 }, floor: { tex: 'tiles', scale: 2 }, glow: 0.95 },
  bath: { wall: { tex: 'tiles', color: 0xd8e8e8, scale: 1.4 }, floor: { tex: 'tiles', color: 0x9ab0b8, scale: 1 }, glow: 0.95 }, study: { wall: { tex: 'plaster', color: 0xa88a70 }, floor: { tex: 'wood', color: 0xb89878 }, glow: 0.75 },
  loft: { wall: { tex: 'brick', color: 0xd09080 }, floor: { tex: 'wood', color: 0xc8b098 }, ceil: { tex: 'wood', color: 0x8a7868, scale: 3 }, glow: 0.85 }, penthouse: { wall: { tex: 'plaster', color: 0xf0ece4 }, floor: { tex: 'tiles', color: 0xf0e8dc, scale: 4 }, glow: 1 },
};
const CLOTH = [0x8a4a3a, 0x4a6a5c, 0x4a5478, 0x9a7a4a, 0x6a4a6a];

const sofa = (k: Kit, w = 1.9) => { const c = k.rng.pick(CLOTH), s = k.against(w, 0.85, 0.7, 0.3); if (!s) return; const p = k.paint('cloth', c); s.box(0, 0, 0, w, 0.42, 0.85, p); s.box(0, 0.42, 0, w, 0.82, 0.24, p); for (const x of [0, w - 0.18]) s.box(x, 0.42, 0.24, x + 0.18, 0.6, 0.85, p); };
const tv = (k: Kit) => { const s = k.against(1.1, 0.5, 1); if (!s) return; s.box(0, 0, 0, 1.1, 0.42, 0.5, k.paint('wood')); s.box(0.15, 0.42, 0.05, 0.95, 1.02, 0.45, k.flat(0x2a2a2e)); s.face(0.22, 0.5, 0.88, 0.96, 0.46, k.flat(k.rng.chance(0.5) ? 0x7ab0d0 : 0x20262c, 1)); };
const bed = (k: Kit, w = 1.4) => { const s = k.against(w, 2, 0.6, 0.1); if (!s) return; s.box(0, 0, 0, w, 0.45, 2, k.paint('wood'), k.paint('bed', k.rng.pick([0xffffff, 0xffc8b0, 0xb0d8ff, 0xd8ffc8]))); s.box(0, 0.45, 0, w, 0.95, 0.08, k.paint('wood')); };
const wardrobe = (k: Kit) => { const s = k.against(1.1, 0.55, 2); if (!s) return; s.box(0, 0, 0, 1.1, 2, 0.55, k.paint('wood', 0xb89878)); s.face(0.04, 0.08, 0.54, 1.94, 0.56, k.paint('door')); s.face(0.56, 0.08, 1.06, 1.94, 0.56, k.paint('door')); };
const shelf = (k: Kit) => { const s = k.against(1.2, 0.3, 1.9); if (!s) return; s.box(0, 0, 0, 1.2, 1.9, 0.3, k.paint('wood')); s.face(0.05, 0.05, 1.15, 1.85, 0.31, k.paint('shelf')); };
const table = (k: Kit) => { const s = k.middle(1.2, 0.75, 0.55); if (!s) return; s.box(0, 0.68, 0, 1.2, 0.75, 0.75, k.paint('wood')); s.box(0.5, 0, 0.3, 0.7, 0.68, 0.45, k.paint('wood')); for (const [x, z] of [[0.1, -0.45], [0.7, 0.8]]) s.box(x, 0, z, x + 0.4, 0.45, z + 0.4, k.paint('wood', 0xc0a080)); };
const rug = (k: Kit) => k.box(k.w * 0.25, 0.021, k.d * 0.25, k.w * 0.75, 0.035, k.d * 0.75, k.paint('cloth', k.rng.pick(CLOTH), 1.5));
const posters = (k: Kit, n: number) => { for (let i = 0; i < n; i++) k.hang(0.6, 1.2, 2, k.flat(k.rng.pick([0xc8553a, 0x3a7a8a, 0xd8b050, 0x7a4a8a, 0x4a8a5a]))); };
const somebody = (k: Kit, chance = 0.35) => { if (!k.bare && k.rng.chance(chance)) { const s = k.middle(0.5, 0.5, 0.2); s?.person(0.25, 0.25, 'resident'); } };
const lived = (f: Decorator): Decorator => k => { k.lamp(); if (!k.bare) f(k); };

export const HOMES: Partial<Record<RoomKind, Decorator>> = {
  living: lived(k => { rug(k); sofa(k); tv(k); shelf(k); table(k); posters(k, 2); somebody(k); }),
  studio: lived(k => { bed(k, 1.1); tv(k); table(k); if (k.rng.chance(0.6)) wardrobe(k); posters(k, 2); somebody(k, 0.25); }),
  bedroom: lived(k => { bed(k); wardrobe(k); rug(k); posters(k, 1); }),
  study: lived(k => { shelf(k); shelf(k); table(k); posters(k, 1); }),
  loft: lived(k => { rug(k); sofa(k, 2.4); tv(k); bed(k, 1.6); shelf(k); shelf(k); table(k); posters(k, 3); somebody(k); }),
  penthouse: lived(k => { rug(k); sofa(k, 2.8); sofa(k, 2); tv(k); shelf(k); table(k); posters(k, 4); somebody(k, 0.6); }),
  kitchen: k => {
    k.lamp();
    const s = k.against(2.4, 0.62, 2) ?? k.against(1.7, 0.62, 2); if (!s) return;
    s.box(0, 0, 0, s.w - 0.7, 0.9, 0.6, k.paint('wood', 0xe0d8c8), k.flat(0x6a6660)); s.box(0.1, 0.9, 0.05, 0.65, 0.93, 0.5, k.flat(0x26262a)); s.box(s.w - 0.68, 0, 0, s.w, 1.8, 0.62, k.flat(0xe8e6de)); s.box(0, 1.45, 0, s.w - 0.7, 2.05, 0.32, k.paint('wood', 0xe0d8c8), undefined, false);
  },
  bath: k => {
    k.lamp(k.w / 2, k.d / 2, 0.3, 0.3);
    const tub = k.against(1.5, 0.7, 0.6); tub?.box(0, 0, 0, 1.5, 0.55, 0.7, k.flat(0xf0f0ec), k.flat(0xc8dce0));
    const wc = k.against(0.42, 0.65, 0.9); if (wc) { wc.box(0.03, 0, 0.18, 0.39, 0.42, 0.65, k.flat(0xf0f0ec)); wc.box(0, 0.35, 0, 0.42, 0.85, 0.18, k.flat(0xf0f0ec)); }
    const sink = k.against(0.5, 0.4, 1.8); if (sink) { sink.box(0, 0.7, 0, 0.5, 0.86, 0.4, k.flat(0xf0f0ec)); sink.face(0, 1.15, 0.5, 1.8, 0.03, k.flat(0xa8c4d0)); }
  },
};
