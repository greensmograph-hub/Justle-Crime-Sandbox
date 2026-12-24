import * as M from '../../render/models';
import type { RoomKind } from '../../world/interior';
import type { Decorator, Kit, Skin } from '../kit';

/** The rooms of Central Booking, the station house. The stairs, hall, locker room and cellar plant are every building's own. */
export const PRECINCT_SKINS: Partial<Record<RoomKind, Skin>> = {
  frontdesk: { wall: { tex: 'panel', color: 0xd4ccb4, scale: 2.4 }, floor: { tex: 'tiles', color: 0xb8b0a0, scale: 1.8 }, glow: 0.9 },
  squadroom: { wall: { tex: 'plaster', color: 0xb8c4b0, scale: 3 }, floor: { tex: 'tiles', color: 0x9aa098, scale: 1.4 }, glow: 0.9 },
  captain: { wall: { tex: 'wood', color: 0x96704c, scale: 2.4 }, floor: { tex: 'fabric', color: 0x34465c, scale: 1.5 }, glow: 0.85 },
  interrogation: { wall: { tex: 'plaster', color: 0x8c9490, scale: 3 }, floor: { tex: 'sidewalk', color: 0x8c8c88, scale: 2 }, glow: 0.55 },
  armory: { wall: { tex: 'brick', color: 0x9a9c98, scale: 3 }, floor: { tex: 'sidewalk', color: 0x94908c, scale: 3 }, ceil: { tex: 'white', color: 0x5a5856 }, glow: 0.7 },
};
const NAVY = 0x1c2c5c, GOLD = 0xd8b458;

/** A plain chair facing along +v, or -v when `back` is at the far side. */
function chair(k: Kit, u: number, v: number, cloth: number, away: 1 | -1 = 1) {
  k.box(u - 0.24, 0.42, v - 0.24, u + 0.24, 0.49, v + 0.24, k.paint('cloth', cloth)); const b = v - away * 0.24; k.box(u - 0.24, 0.49, b - 0.035, u + 0.24, 0.98, b + 0.035, k.paint('cloth', cloth));
  for (const du of [-0.21, 0.17]) for (const dv of [-0.21, 0.17]) k.box(u + du, 0, v + dv, u + du + 0.04, 0.42, v + dv + 0.04, k.flat(0x2a2c30));
}
/** A detective's desk: drawers both ends, a screen, a telephone and paperwork. The officer's side is the far one. */
function desk(k: Kit, u: number, v: number) {
  const top = k.paint('wood', 0x8a6a4a), steel = k.paint('steel', 0x6a7478, 1.2), s = k.shape();
  k.box(u, 0.72, v, u + 1.5, 0.78, v + 0.75, top, top, true); for (const a of [u + 0.04, u + 1.08]) k.box(a, 0, v + 0.05, a + 0.38, 0.72, v + 0.7, steel, steel, true);
  M.crt(s, u + 0.1, 0.78, v + 0.1, k.paint('screen', 0xa8d0c0, undefined, 1)); M.phone(s, u + 1.05, 0.78, v + 0.45, 0x1c1e22); M.papers(s, u + 0.72, 0.78, v + 0.12, k.rng.range(0.02, 0.09)); M.mug(s, u + 0.65, 0.78, v + 0.55, k.rng.pick([0xf0ece0, 0x304878, 0x802c28])); M.deskLamp(s, u + 1.3, 0.78, v + 0.15, 0x3a5a4a);
}
/** A row of tall steel lockers against the near edge of the frame. */
function filing(k: Kit, u: number, v: number, n: number) { for (let i = 0; i < n; i++) { const a = u + i * 0.5; k.box(a, 0, v, a + 0.47, 1.35, v + 0.45, k.paint('steel', 0x7a8078, 1.2), undefined, true); for (let j = 0; j < 3; j++) k.box(a + 0.13, 0.24 + j * 0.42, v - 0.015, a + 0.34, 0.29 + j * 0.42, v, k.flat(0x2c2e30)); } }
function flag(k: Kit, u: number, v: number, cloth: number) {
  const s = k.shape(), brass = k.flat(0xd0a850, 1); s.lathe(u, v, [[0.2, 0], [0.16, 0.07], [0.04, 0.12]], brass, 8); s.tube(u, 0, v, u, 2.4, v, 0.025, brass, 0.025, 6);
  k.box(u + 0.02, 1.4, v - 0.015, u + 0.5, 2.35, v + 0.015, k.paint('cloth', cloth)); k.block(u - 0.15, v - 0.15, u + 0.15, v + 0.15, 2);
}

const frontdesk: Decorator = k => {
  const mid = k.w / 2, oak = k.paint('wood', 0x7a5438), navy = k.flat(NAVY), s = k.shape(), steel = k.flat(0x70767e), dark = k.flat(0x26282e);
  k.lamp(k.w * 0.22, k.d / 2, 0.9, 0.3, 0xf0f8ff); k.lamp(k.w * 0.78, k.d / 2, 0.9, 0.3, 0xf0f8ff);
  // The way from the door to the squad room stays clear.
  k.claim(mid - 1.1, 0, mid + 1.1, k.d);
  // The desk sergeant's counter on the right, high enough to be looked up at.
  const u0 = mid + 2.2, u1 = k.w - 1, v = 2.1;
  k.box(u0, 0, v, u1, 1.18, v + 0.55, oak, oak, true); k.box(u0 - 0.08, 1.18, v - 0.08, u1 + 0.08, 1.25, v + 0.63, k.paint('panel', 0x3c4450, 1.5)); k.box(u0, 0.92, v - 0.012, u1, 1.02, v, navy);
  M.disc(k.frame('front', (u0 + u1) / 2, v - 0.02, 0.1, 0.1).art, 0, 0.55, 0.0, 0.3, 0.2, 0.02, k.flat(GOLD, 1), 6);
  M.papers(s, u0 + 0.3, 1.25, v + 0.1, 0.07); M.phone(s, u1 - 0.7, 1.25, v + 0.15, 0x1c1e22); M.deskLamp(s, u0 + 1.4, 1.25, v + 0.25, 0x3a6a4a);
  chair(k, (u0 + u1) / 2, v + 1.2, 0x2c3440, -1); k.person((u0 + u1) / 2, v + 0.95, 'officer', 0, -1);
  k.claim(u0 - 0.2, v - 0.9, k.w, k.d);
  // The holding cell in the far left corner, barred on the two open sides.
  const c = 3.1, f = 1.3;
  for (let w = f; w <= k.d - 0.08; w += 0.18) k.box(c, 0, w, c + 0.045, 2.5, w + 0.045, steel, steel, true);
  for (let u = 0.04; u < c; u += 0.18) k.box(u, 0, f, u + 0.045, 2.5, f + 0.045, steel, steel, true);
  for (const y of [1.1, 2.5]) { k.box(0, y, f, c + 0.05, y + 0.06, f + 0.06, dark); k.box(c, y, f, c + 0.06, y + 0.06, k.d, dark); }
  k.box(0.08, 0.36, f + 0.3, 0.55, 0.48, k.d - 0.15, k.paint('wood', 0x8a6a48), undefined, true); for (const w of [f + 0.4, k.d - 0.3]) k.box(0.15, 0, w, 0.5, 0.36, w + 0.05, dark);
  k.claim(0, f, c + 0.15, k.d);
  // Benches to wait on by the window side, a notice board, a clock and the sign over the way through.
  for (const a of c + 2.5 <= mid - 1.1 ? [c + 0.5] : []) { const b = k.frame('front', a, 0, 2, 0.5); b.box(0, 0.4, 0, 2, 0.47, 0.45, oak); b.box(0, 0.47, 0, 2, 0.95, 0.06, oak); for (const x of [0.02, 1.9]) b.box(x, 0, 0.02, x + 0.08, 0.4, 0.43, dark); b.sitter(0.5, 0.25, 'guest', 0, 1, 0.47); k.claim(a, 0, a + 2, 0.8); }
  { const b = k.frame('right', 0.5, 0, 1.8, 0.08); b.box(0, 1.05, 0, 1.8, 2.25, 0.05, oak, oak, false); b.face(0.08, 1.13, 1.72, 2.17, 0.06, k.paint('poster', 0xe8e0c8)); }
  k.box(mid - 1.1, k.ceil - 0.5, k.d - 0.08, mid + 1.1, k.ceil - 0.12, k.d - 0.02, k.flat(NAVY, 1));
  for (let i = 0; i < 6; i++) k.box(mid - 0.72 + i * 0.25, k.ceil - 0.39, k.d - 0.1, mid - 0.57 + i * 0.25, k.ceil - 0.23, k.d - 0.08, k.flat(0xf0f0e8, 1));
  flag(k, mid - 1.6, k.d - 0.4, 0xa83038); flag(k, mid + 1.25, k.d - 0.4, NAVY);
};

const squadroom: Decorator = k => {
  const mid = k.w / 2, s = k.shape(), oak = k.paint('wood', 0x8a6a4a);
  for (const u of [k.w * 0.25, k.w * 0.75]) k.lamp(u, k.d / 2, 1.2, 0.3, 0xf4f8ec);
  // Two pairs of desks either side of the aisle, with the officer's chair behind each.
  let n = 0; for (const u of [1.1, k.w - 2.9]) for (const v of [1.2, 3.9]) {
    if (u + 1.5 > k.w - 0.3 || v + 1.9 > k.d) continue;
    desk(k, u, v); chair(k, u + 0.75, v + 1.25, 0x3c4c5c, -1); chair(k, u + 0.75, v - 0.35, 0x6a5a48); k.claim(u - 0.2, v - 0.7, u + 1.7, v + 1.6);
    if (n === 0 || n === 3) k.person(u + 0.75, v + 1.2, 'officer', 0, -1, 0.49); n++;
  }
  // The case board: photographs and string.
  { const b = k.frame('left', 1, 0, 3, 0.1); b.box(0, 0.95, 0, 3, 2.35, 0.05, oak, oak, false); b.face(0.08, 1.03, 2.92, 2.27, 0.055, k.flat(0xb89870));
    const at: [number, number][] = []; for (let i = 0; i < 9; i++) { const x = 0.25 + (i % 5) * 0.56 + k.rng.range(-0.06, 0.06), y = i < 5 ? 1.75 : 1.2; b.face(x, y, x + 0.28, y + 0.36, 0.065, k.flat(0xf0ece0)); b.face(x + 0.04, y + 0.08, x + 0.24, y + 0.32, 0.07, k.flat(k.rng.pick([0x4a3a34, 0x2c3440, 0x584438]))); at.push([x + 0.14, y + 0.34]); }
    for (let i = 1; i < at.length; i += 2) b.art.tube(at[i - 1][0], at[i - 1][1], 0.08, at[i][0], at[i][1], 0.08, 0.006, k.flat(0xc03028), 0.006, 3); }
  filing(k, mid + 1.2, k.d - 0.5, 4); k.claim(mid + 1.1, k.d - 0.6, mid + 3.3, k.d);
  // Coffee on a side table, a water cooler and the clock.
  { const t = k.against(1, 0.5, 0.9, 0.3, ['back', 'left']); if (t) { t.box(0, 0.8, 0, 1, 0.86, 0.5, oak); for (const x of [0.03, 0.91]) t.box(x, 0, 0.04, x + 0.06, 0.8, 0.46, k.flat(0x2a2c30)); M.pot(t.art, 0.3, 0.86, 0.25, 0x2c2e30); for (let i = 0; i < 3; i++) M.mug(t.art, 0.58 + i * 0.13, 0.86, 0.25, 0xf0ece0); } }
  { const w = k.against(0.34, 0.34, 1.4, 0.3); if (w) { M.waterCooler(w.art); w.solid(0, 0, 0, 0.34, 1.3, 0.34); } }
  M.clock(k.frame('back', 1.2, 0, 0.6, 0.1).art, 0.3, 2.45, 0.24);
  s.lathe(0.45, 0.45, [[0.16, 0], [0.22, 0.4], [0, 0.36]], k.flat(0x8a4a34), 8); s.blob(0.45, 0.78, 0.45, 0.26, 0.42, 0.26, k.flat(0x3c6a40), 1, 0, 7, 4);
};

const captain: Decorator = k => {
  const mid = k.w / 2, s = k.shape(), oak = k.paint('wood', 0x6a442c), v = k.d - 2.4;
  k.lamp(mid, k.d * 0.45, 0.8, 0.4, 0xffe8c0);
  // The captain's desk faces the door, with two chairs for whoever has been sent for.
  k.box(mid - 1, 0.74, v, mid + 1, 0.82, v + 0.9, oak, oak, true); for (const u of [mid - 0.96, mid + 0.52]) k.box(u, 0, v + 0.04, u + 0.44, 0.74, v + 0.86, oak, oak, true); k.box(mid - 0.52, 0.2, v + 0.04, mid + 0.52, 0.74, v + 0.08, oak);
  M.deskLamp(s, mid - 0.7, 0.82, v + 0.45, 0x3a6a4a); M.phone(s, mid + 0.45, 0.82, v + 0.4, 0x6a1c1c); M.papers(s, mid - 0.15, 0.82, v + 0.3, 0.05); k.box(mid - 0.22, 0.82, v + 0.02, mid + 0.22, 0.9, v + 0.1, k.flat(GOLD, 1));
  chair(k, mid, v + 1.35, 0x4a2a24, -1); k.person(mid, v + 1.3, 'officer', 0, -1, 0.49);
  for (const du of [-0.6, 0.6]) chair(k, mid + du, v - 0.55, 0x4a3a30);
  k.claim(mid - 1.2, v - 0.95, mid + 1.2, k.d);
  flag(k, 0.35, k.d - 0.35, 0xa83038); flag(k, k.w - 0.85, k.d - 0.35, NAVY);
  // Commendations behind the desk, the map of the precinct, files and a trophy shelf.
  for (let i = 0; i < 4; i++) { const b = k.frame('back', mid - 1.05 + i * 0.55, 0, 0.45, 0.05); b.face(0, 1.75, 0.45, 2.3, 0.02, k.flat(GOLD, 0.9)); b.face(0.05, 1.8, 0.4, 2.25, 0.03, k.flat(0xf0ece0, 0.9)); }
  { const b = k.frame('right', 0.8, 0, 2.2, 0.08); b.box(0, 0.95, 0, 2.2, 2.3, 0.05, oak, oak, false); b.face(0.1, 1.05, 2.1, 2.2, 0.06, k.paint('poster', 0xd0e0c8)); for (let i = 0; i < 7; i++) M.disc(b.art, 0.3 + k.rng.next() * 1.6, 1.2 + k.rng.next() * 0.85, 0.065, 0.028, 0, 0.065, k.flat(k.rng.pick([0xd04030, 0x3060c0, 0xe0b030]), 1), 6); }
  filing(k, 0.3, 0.15, 3); k.claim(0.2, 0, 1.9, 0.75);
  { const b = k.frame('left', 1.6, 0, 1.4, 0.3); b.box(0, 1.3, 0, 1.4, 1.34, 0.3, oak, oak, false); for (let i = 0; i < 3; i++) b.art.lathe(0.25 + i * 0.45, 0.15, [[0.08, 1.34], [0.02, 1.4], [0.02, 1.48], [0.09, 1.6], [0, 1.56]], k.flat(GOLD, 1), 8); }
};

const interrogation: Decorator = k => {
  const mid = k.w / 2, v = k.d / 2, s = k.shape(), steel = k.paint('steel', 0x8a9096, 1.4), dark = k.flat(0x2a2c30);
  // One hard lamp over a bolted table, the suspect's chair and two for the officers.
  k.lamp(mid, v, 0.35, 0.35, 0xfff0c0); s.tube(mid, 2.45, v, mid, k.ceil, v, 0.01, dark, 0.01, 3); s.lathe(mid, v, [[0.3, 2.2], [0.08, 2.4], [0.04, 2.45]], dark, 10); k.box(mid - 0.12, 2.2, v - 0.12, mid + 0.12, 2.23, v + 0.12, k.flat(0xfff6d8, 1));
  k.box(mid - 0.45, 0.74, v - 0.7, mid + 0.45, 0.8, v + 0.7, steel, steel, true); k.box(mid - 0.08, 0, v - 0.08, mid + 0.08, 0.74, v + 0.08, steel, steel, true);
  chair(k, mid + 0.95, v, 0x54585c); for (const dv of [-0.4, 0.4]) chair(k, mid - 0.95, v + dv, 0x3c4450);
  M.papers(s, mid - 0.3, 0.8, v - 0.35, 0.03); M.mug(s, mid + 0.2, 0.8, v + 0.4, 0xf0ece0); k.box(mid - 0.25, 0.8, v + 0.25, mid + 0.05, 0.88, v + 0.45, dark);
  k.claim(mid - 1.3, v - 0.9, mid + 1.3, v + 0.9);
  // The mirror that is a window from the other side.
  { const b = k.frame('left', k.d / 2 - 1.1, 0, 2.2, 0.08); b.box(0, 0.95, 0, 2.2, 2.2, 0.04, dark, dark, false); b.face(0.1, 1.05, 2.1, 2.1, 0.05, k.flat(0x52646c, 0.8)); b.face(0.35, 1.1, 0.55, 2.05, 0.055, k.flat(0x8aa0a8, 0.8)); }
  M.clock(k.frame('right', k.d / 2 - 0.3, 0, 0.6, 0.1).art, 0.3, 2.3, 0.2);
};

/** Racks of long guns, shelves of ammunition and a cage round it all. Police issue: none of it is for taking. */
const armory: Decorator = k => {
  const mid = k.w / 2, s = k.shape(), steel = k.flat(0x5a6068), gun = k.flat(0x1a1c1e), wood = k.paint('wood', 0x7a4c30), olive = k.paint('steel', 0x5a6444, 1), cage = k.d - 5;
  for (const u of [k.w * 0.25, k.w * 0.75]) for (const v of [2.6, k.d - 2.4]) k.lamp(u, v, 0.8, 0.25, 0xf0f8ff);
  // The cage across the room, with its gate standing open in the middle.
  for (let u = 0.04; u < k.w - 0.04; u += 0.2) if (Math.abs(u - mid) > 0.9) k.box(u, 0, cage, u + 0.04, 2.6, cage + 0.04, steel, steel, true);
  for (const y of [1.15, 2.6]) for (const [a, b] of [[0, mid - 0.9], [mid + 0.9, k.w]]) k.box(a, y, cage - 0.01, b, y + 0.06, cage + 0.05, steel);
  for (let v = cage + 0.05; v < cage + 1.7; v += 0.2) k.box(mid - 0.94, 0, v, mid - 0.9, 2.6, v + 0.04, steel, steel, true);
  k.claim(mid - 1.1, 0, mid + 1.1, k.d - 0.9);
  // Gun racks along the back wall: rifles and shotguns stood side by side.
  for (const u0 of [0.5, 3.4, mid + 1.3, mid + 4.2]) {
    if (u0 + 2.4 > k.w - 0.3) continue;
    const v = k.d - 0.45; k.box(u0, 0, v, u0 + 2.4, 0.3, k.d, wood, wood, true); k.box(u0, 1.05, k.d - 0.14, u0 + 2.4, 1.15, k.d, wood);
    for (let i = 0; i < 8; i++) { const u = u0 + 0.16 + i * 0.29, shot = k.rng.chance(0.4); k.box(u, 0.3, v + 0.14, u + 0.08, 0.72, v + 0.24, wood); k.box(u + 0.015, 0.72, v + 0.16, u + 0.065, shot ? 1.35 : 1.5, v + 0.21, gun); if (shot) k.box(u + 0.005, 0.9, v + 0.15, u + 0.075, 1.04, v + 0.22, wood); else k.box(u + 0.02, 0.75, v + 0.08, u + 0.06, 0.95, v + 0.16, gun); }
    k.claim(u0, v - 0.3, u0 + 2.4, k.d);
  }
  // Shelves of ammunition cans and riot helmets on the side walls, inside the cage.
  for (const side of ['left', 'right'] as const) { const b = k.frame(side, cage + 0.6, 0, 3, 0.55); M.shelving(b.art, 3, 0.5, 1.9, 4, 0x6a7078); b.solid(0, 0, 0, 3, 1.9, 0.5);
    for (const y of [0.11, 0.71, 1.31]) for (let i = 0; i < 6; i++) { const x = 0.12 + i * 0.47; if (y > 1) b.art.blob(x + 0.18, y + 0.15, 0.25, 0.17, 0.15, 0.19, k.flat(NAVY), 1, 0, 8, 5); else if (k.rng.chance(0.8)) { b.box(x, y, 0.08, x + 0.34, y + 0.24, 0.42, olive, olive, false); b.box(x + 0.1, y + 0.24, 0.22, x + 0.24, y + 0.27, 0.28, gun, gun, false); } }
  }
  // Outside the cage: the issue counter with its log, and a bench with lockers of vests.
  { const v = 2.2; k.box(mid + 2, 0, v, mid + 4.6, 1.02, v + 0.6, wood, wood, true); M.papers(s, mid + 2.4, 1.02, v + 0.1, 0.05); M.deskLamp(s, mid + 4.2, 1.02, v + 0.3, 0x3a6a4a); k.claim(mid + 1.8, v - 0.8, mid + 4.8, v + 1.4); k.person(mid + 3.3, v + 0.95, 'officer', 0, -1); }
  for (let i = 0; i < 6; i++) { const u = 0.3 + i * 0.6; if (u + 0.55 > mid - 1.2) break; k.box(u, 0, 0, u + 0.55, 2, 0.5, k.paint('steel', 0x4c5a70, 1.2), undefined, true); k.box(u + 0.08, 1.45, 0.5, u + 0.47, 1.8, 0.52, k.flat(0x1c2230)); }
  { const v = 1.5; k.box(0.6, 0.4, v, 3.4, 0.47, v + 0.4, wood, wood, true); for (const u of [0.7, 3.2]) k.box(u, 0, v + 0.05, u + 0.08, 0.4, v + 0.35, gun); k.claim(0.4, 0, 3.6, 2.2); }
  M.pallet(k.frame('right', 0.6, 0.1, 1.2, 0.8).art, 1.2, 0.8); for (let i = 0; i < 3; i++) k.box(k.w - 0.8, 0.13 + i * 0.25, 0.75 + i * 0.05, k.w - 0.2, 0.36 + i * 0.25, 1.65 - i * 0.05, olive, undefined, true);
};

export const PRECINCT: Partial<Record<RoomKind, Decorator>> = { frontdesk, squadroom, captain, interrogation, armory };
