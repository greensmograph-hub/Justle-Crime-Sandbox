import type { Decorator, Side, Skin } from '../kit';
import { arcade, booth, jukebox, neon, pool, posters, scaled, table, telly, terminal } from './props';
import * as M from '../../render/models';

/** Where small crews hang around: see src/sim/hangouts.ts. Nobody is put in them here, the crews are placed by the game. */
export const HANGOUT_SKINS: Record<'poolhall' | 'gameden', Skin> = {
  poolhall: { wall: { tex: 'brick', color: 0x8a6450 }, floor: { tex: 'wood', color: 0x8a5c40 }, ceil: { tex: 'white', color: 0x2a221c }, glow: 0.55 },
  gameden: { wall: { tex: 'panel', color: 0x3c3458, scale: 3 }, floor: { tex: 'tiles', color: 0x4a4860, scale: 2 }, ceil: { tex: 'white', color: 0x181624 }, glow: 0.45 },
};
const SIDES: Side[] = ['left', 'right', 'back', 'front'];
const POOLHALL: Decorator = k => {
  for (let u = k.w / 4; u < k.w; u += k.w / 2) k.lamp(u, k.d / 2, 0.3, 0.3, 0xffc070);
  // Tables first, with room to walk round each with a cue.
  for (let i = 0; i < Math.round(3 * scaled(k)); i++) { const c = k.middle(2.3, 1.3, 0.9); if (!c) break; pool(k, c); }
  const bar = k.against(Math.min(3.4, k.w * 0.4), 1, 2.2, 0.8, SIDES);
  if (bar) { bar.box(0, 0, 0.35, bar.w, 1.05, 0.9, k.paint('wood', 0x5a3424), k.paint('wood', 0x8a5a38)); bar.face(0.1, 1.2, bar.w - 0.1, 2.1, 0.04, k.paint('bottles', 0xffffff, 1.2, 1)); for (let x = 0.4; x < bar.w - 0.2; x += 0.7) { M.stool(bar.art, x, 1.15, 0.72, 0x6a2a24); } }
  const j = k.against(0.9, 0.6, 1.6, 0.6, SIDES); if (j) jukebox(k, j);
  for (let i = 0; i < 2; i++) { const c = k.against(1.9, 1.2, 1.2, 0.5, SIDES); if (c) booth(k, c, 0x4a3a2a, 0x6a4430); }
  const t = k.middle(1.7, 0.8, 0.5); if (t) table(k, t, 0x2c2c30, 0xb88860, true);
  const tv = k.frame('left', 1.2, 0, 0.8, 0.5); telly(k, tv); neon(k); posters(k, 4);
};
const GAMEDEN: Decorator = k => {
  for (let u = k.w / 4; u < k.w; u += k.w / 2) k.lamp(u, k.d / 2, 0.3, 0.3, 0x80a0ff);
  // A wall of cabinets, then desks with screens, then somewhere to crash.
  for (let i = 0; i < Math.round(4 * scaled(k)); i++) { const c = k.against(0.75, 0.8, 2, 0.8, ['left', 'right', 'back']); if (!c) break; arcade(k, c); }
  for (let i = 0; i < Math.round(5 * scaled(k)); i++) { const c = k.against(1.1, 1.3, 1.4, 0.5, SIDES) ?? k.middle(1.1, 1.3, 0.5); if (!c) break; terminal(k, c, 0); }
  const rack = k.against(1.4, 0.7, 2.1, 0.6, SIDES);
  if (rack) for (const x of [0, 0.72]) { rack.box(x, 0, 0, x + 0.66, 1.9, 0.6, k.flat(0x16181c)); for (let y = 0.2; y < 1.8; y += 0.22) { rack.face(x + 0.06, y, x + 0.6, y + 0.14, 0.61, k.flat(0x2a2e36)); rack.face(x + 0.46, y + 0.05, x + 0.52, y + 0.09, 0.62, k.flat(k.rng.pick([0x40ff90, 0x40c0ff, 0xffc040]), 1)); } }
  for (let i = 0; i < 2; i++) { const c = k.middle(1.7, 0.8, 0.6); if (!c) break; table(k, c, 0x30243c, 0x585060); }
  neon(k); neon(k); posters(k, 5);
};
export const HANGOUTS: Record<'poolhall' | 'gameden', Decorator> = { poolhall: POOLHALL, gameden: GAMEDEN };
