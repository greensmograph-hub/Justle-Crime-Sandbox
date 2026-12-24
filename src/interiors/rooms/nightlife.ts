import * as M from '../../render/models';
import type { RoomKind } from '../../world/interior';
import { CLUB_THEMES } from '../themes';
import { CLUB } from './clublayout';
import type { Decorator, Skin, Spot } from '../kit';
import { arcade, atBooth, atTable, booth, jukebox, maybe, neon, plant, pool, posters, put, rows, table, telly, type Zone } from './props';
import { plan } from './shopfront';

/** Bars at street level and the clubs under them. */
export const NIGHTLIFE_SKINS: Partial<Record<RoomKind, Skin | Skin[]>> = {
  // Each cellar club is finished in one of the club themes.
  club: CLUB_THEMES,
};
/** Street-level bars: a tavern with a pool table, a lounge of low booths, or a sports bar. */
export const BAR: Decorator = k => {
  const f = plan(k), { s } = f, end = f.all.v1, deep = end - 1; for (let u = k.w / 4; u < k.w; u += k.w / 2) k.lamp(u, k.d * 0.35, 0.3, 0.3, 0xffc070);
  let people = 0; const sit = (c: Spot, at: typeof atTable, high = false) => { if (people < 6 && k.rng.chance(0.5)) at(c, 'guest', people++, high); };
  const booths = (side: 'left' | 'right') => { for (let v = 1; v + 1.7 <= end + 0.001; v += 1.75) { const c = put(k, side, side === 'left' ? 0 : k.w - 1.2, v, 1.7, 1.2); if (c) { booth(k, c, s.pad, 0x6a4430); sit(c, atBooth); } } };
  const z: Zone = { u0: 0.2, u1: k.w - 0.2, v0: 1, v1: end };
  if (s.v === 0) {
    const g = deep >= 2.2 && k.w > 7.6 ? put(k, 'back', 0.75, 1 + (deep - 1.3) / 2, 2.3, 1.3) : null; if (g) { pool(k, g); maybe(k, g, -0.3, 0.65, 0.7); maybe(k, g, 1.2, 1.6, 0.6, 'guest', true); z.u0 = 3.6; }
    booths('right'); z.u1 = k.w - 1.7;
    const w = k.frame('left', 0, 0, k.d, 0.05); for (const [r, z, c] of [[0.27, 0.03, 0x1c1c1c], [0.2, 0.045, 0xd8c890], [0.13, 0.055, 0x2a6a40], [0.09, 0.065, 0xd8c890], [0.035, 0.075, 0xb83028]] as const) M.disc(w.art, 1.35, 1.73, z, r, 0, z + 0.004, k.flat(c), 14); // darts
  } else if (s.v === 1) { booths('left'); booths('right'); z.u0 = 1.7; z.u1 = k.w - 1.7; plant(k, put(k, 'back', k.w / 2 + 0.75, 1, 0.5, 0.5)); }
  else {
    const c = put(k, 'left', 0, 1, 0.75, 0.8), d = put(k, 'left', 0, 1.8, 0.75, 0.8); if (c) arcade(k, c); if (d) { arcade(k, d); maybe(k, d, 0.38, 1.25, 0.5, 'guest', true); } z.u0 = 1.8;
    telly(k, k.frame('left', end - 0.4, 0, 0.8, 0.5)); telly(k, k.frame('right', 1.4, 0, 0.8, 0.5)); if (k.d > 7.4) telly(k, k.frame('right', end - 0.6, 0, 0.8, 0.5));
  }
  const half = (u0: number, u1: number) => rows(k, { ...z, u0, u1 }, 'back', s.v === 2 ? 1.6 : 1.7, 0.7, 0.55, 0.65, c => { table(k, c, s.v === 2 ? 0x2c2c30 : s.pad, s.v === 1 ? 0x5a3828 : 0xb88860, s.v !== 1); sit(c, atTable, s.v !== 1); }, 4);
  half(z.u0, k.w / 2 - 0.55); half(k.w / 2 + 0.55, z.u1);
  const j = put(k, 'left', 0, end - 0.9, 0.9, 0.6); if (j) jukebox(k, j);
  neon(k); posters(k, s.v === 1 ? 1 : 3); if (k.rng.chance(0.6)) k.person(1.6 + k.rng.next() * (k.w - 3), k.d - 3.35, 'guest', 0, 1);
};

export const NIGHTLIFE: Partial<Record<RoomKind, Decorator>> = { club: CLUB };
