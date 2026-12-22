import type { RoomKind } from '../../world/interior';
import type { Decorator, Kit, Side, Skin, Spot } from '../kit';
import { arcade, atBooth, atTable, booth, jukebox, maybe, neon, plant, pool, posters, put, rows, scaled, table, telly, toilets, type Zone } from './props';
import { plan } from './shopfront';

/** Bars at street level and the clubs under them. */
export const NIGHTLIFE_SKINS: Partial<Record<RoomKind, Skin | Skin[]>> = {
  club: [
    { wall: { tex: 'brick', color: 0x7a5a78 }, floor: { tex: 'tiles', color: 0x8a7a98, scale: 3 }, ceil: { tex: 'white', color: 0x24202a }, glow: 0.45 }, { wall: { tex: 'panel', color: 0x50586c, scale: 3 }, floor: { tex: 'sidewalk', color: 0x70707c }, ceil: { tex: 'metal', color: 0x34363c, scale: 3 }, glow: 0.42 },
    { wall: { tex: 'cloth', color: 0x8a2c3c, scale: 1.2 }, floor: { tex: 'wood', color: 0x9a7058 }, ceil: { tex: 'white', color: 0x30201c }, glow: 0.52 }, { wall: { tex: 'plaster', color: 0x34506a }, floor: { tex: 'tiles', color: 0x6a7c90, scale: 2 }, ceil: { tex: 'white', color: 0x1c2430 }, glow: 0.46 },
  ],
};
const PADS = [0x8a2a48, 0x2f4a7a, 0x4a2f6a, 0x2f6a5a, 0x7a3a24];

/** Street-level bars: a tavern with a pool table, a lounge of low booths, or a sports bar. */
export const BAR: Decorator = k => {
  const f = plan(k), { s } = f, end = f.all.v1, deep = end - 1; for (let u = k.w / 4; u < k.w; u += k.w / 2) k.lamp(u, k.d * 0.35, 0.3, 0.3, 0xffc070);
  let people = 0; const sit = (c: Spot, at: typeof atTable, high = false) => { if (people < 6 && k.rng.chance(0.5)) at(c, 'guest', people++, high); };
  const booths = (side: 'left' | 'right') => { for (let v = 1; v + 1.7 <= end + 0.001; v += 1.75) { const c = put(k, side, side === 'left' ? 0 : k.w - 1.2, v, 1.7, 1.2); if (c) { booth(k, c, s.pad, 0x6a4430); sit(c, atBooth); } } };
  const z: Zone = { u0: 0.2, u1: k.w - 0.2, v0: 1, v1: end };
  if (s.v === 0) {
    const g = deep >= 2.2 && k.w > 7.6 ? put(k, 'back', 0.75, 1 + (deep - 1.3) / 2, 2.3, 1.3) : null; if (g) { pool(k, g); maybe(k, g, -0.3, 0.65, 0.7); maybe(k, g, 1.2, 1.6, 0.6, 'guest', true); z.u0 = 3.6; }
    booths('right'); z.u1 = k.w - 1.7;
    const w = k.frame('left', 0, 0, k.d, 0.05); w.face(1.1, 1.5, 1.6, 2, 0.04, k.flat(0x1c1c1c)); w.face(1.2, 1.6, 1.5, 1.9, 0.05, k.flat(0xd8c890)); w.face(1.29, 1.69, 1.41, 1.81, 0.06, k.flat(0xb83028)); // darts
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

/** A long bar with staff behind it. Give it 1.9 deep. */
function clubBar(k: Kit, s: Spot, lit: number) {
  const w = s.w; s.box(0, 0, 1.3, w, 1.08, 1.85, k.flat(0x28222e), k.flat(0x4a3a4c)); s.face(0.05, 0.15, w - 0.05, 0.22, 1.87, k.flat(lit, 1)); s.face(0.05, 0.92, w - 0.05, 0.99, 1.87, k.flat(lit, 1));
  s.box(0, 0, 0, w, 0.9, 0.35, k.flat(0x1c1820)); s.face(0.05, 0.95, w - 0.05, 2.15, 0.04, k.paint('bottles', 0xffffff, 1.2, 1)); s.person(w * 0.35, 0.8, 'staff'); if (w > 4) s.person(w * 0.75, 0.8, 'staff');
}
const speaker = (k: Kit, s: Spot, x: number, z: number, h = 1.6) => { s.box(x, 0, z, x + 0.65, h, z + 0.55, k.flat(0x141418)); s.face(x + 0.08, 0.15, x + 0.57, 0.65, z + 0.57, k.flat(0x34343c)); s.face(x + 0.17, h - 0.45, x + 0.48, h - 0.15, z + 0.57, k.flat(0x44444c)); };
/** Lays out one kind of club to the size of the cellar. `sit(n)` says how many of up to n more guests there is room for. */
type Style = (k: Kit, pad: number, sit: (n: number) => number) => void;
const alongWall = (k: Kit, pad: number, sit: (n: number) => number, sides: Side[], n: number) => { for (let i = 0; i < n * scaled(k); i++) { const c = k.against(1.9, 1.2, 1.2, 0.5, [...sides]); if (!c) return; booth(k, c, pad, 0x2a2630); if (sit(1)) atBooth(c, 'guest', i); } };
const fillTables = (k: Kit, pad: number, sit: (n: number) => number, n: number, high: boolean) => { for (let i = 0; i < n * scaled(k); i++) { const c = k.middle(1.7, 0.8, 0.45); if (!c) return; table(k, c, pad, 0x6a4a3c, high); if (sit(1)) atTable(c, 'guest', i, high); } };

const disco: Style = (k, pad, sit) => {
  const hot = k.rng.pick([[0xff4a90, 0x40c0ff, 0xffc040, 0x8050ff], [0x40ffb0, 0x3080ff, 0xf0f0ff, 0x2040a0], [0xff6030, 0xffd040, 0xff3060, 0xa02080]]), w = Math.min(5.5, k.w * 0.4), booth0 = k.against(2.8, 1.5, 1.1, 0.7, ['front', 'left']);
  if (booth0) { booth0.box(0.65, 0, 0.75, 2.15, 1.05, 1.35, k.flat(0x24202c)); booth0.face(0.7, 0.15, 2.1, 0.95, 1.37, k.flat(hot[0], 1)); booth0.face(0.85, 0.3, 1.95, 0.8, 1.39, k.flat(0x18141c)); for (const x of [0.8, 1.6]) booth0.box(x, 1.05, 0.85, x + 0.4, 1.12, 1.25, k.flat(0xb0b0b8), undefined, false); speaker(k, booth0, 0, 0.3, 1.9); speaker(k, booth0, 2.15, 0.3, 1.9); booth0.person(1.4, 0.4, 'staff'); }
  const bar = k.against(Math.min(4.6, k.w * 0.4), 1.9, 2.2, 0.9, ['right', 'left', 'front']); if (bar) { clubBar(k, bar, hot[1]); if (sit(1)) bar.person(bar.w * 0.6, 2.25, 'guest', true); }
  const fl = k.middle(w, Math.min(3.4, k.d * 0.38), 0.5) ?? k.middle(2.4, 1.8, 0.3);
  if (fl) {
    const n = Math.round(fl.w / 0.8), q = Math.round(fl.d / 0.8); for (let a = 0; a < n; a++) for (let b = 0; b < q; b++) fl.box((a * fl.w) / n, 0.022, (b * fl.d) / q, ((a + 1) * fl.w) / n - 0.03, 0.045, ((b + 1) * fl.d) / q - 0.03, k.flat(hot[(a + b * 3) % 4], 0.95), undefined, false);
    for (let i = sit(6); i--;) fl.person(0.4 + k.rng.next() * (fl.w - 0.8), 0.4 + k.rng.next() * (fl.d - 0.8), 'dancer');
    fl.box(fl.w / 2 - 0.2, k.ceil - 0.65, fl.d / 2 - 0.2, fl.w / 2 + 0.2, k.ceil - 0.25, fl.d / 2 + 0.2, k.paint('tiles', 0xffffff, 0.4, 1), undefined, false);
    for (const z of [0.2, fl.d - 0.3]) { const y = k.ceil - 0.2; fl.box(0, y, z, fl.w, y + 0.07, z + 0.07, k.flat(0x50545a), undefined, false); for (let i = 0; i < 4; i++) fl.box((i + 0.4) * (fl.w / 4), y - 0.18, z - 0.06, (i + 0.4) * (fl.w / 4) + 0.2, y, z + 0.14, k.flat(hot[i], 1), undefined, false); }
  }
  alongWall(k, pad, sit, ['left', 'right', 'front', 'back'], 3); fillTables(k, pad, sit, 3, true);
};
const live: Style = (k, pad, sit) => {
  const w = Math.min(5, k.w * 0.5), st = k.against(w, 2, 2.4, 1, ['left', 'right', 'front']) ?? k.against(3, 1.6, 2.4, 0.6);
  if (st) {
    st.box(0, 0, 0, st.w, 0.4, st.d, k.flat(0x1c1a20), k.paint('wood', 0x6a5a50)); st.face(0, 0.4, st.w, 2.5, 0.05, k.paint('cloth', pad, 0.8)); st.face(st.w / 2 - 0.7, 1.3, st.w / 2 + 0.7, 2.2, 0.07, k.paint('poster', 0xf0c060, undefined, 0.8));
    // Drums, amps and a microphone. The band is on.
    const m = st.w / 2; st.box(m - 0.35, 0.4, 0.45, m + 0.35, 0.95, 0.85, k.flat(0xb83030), undefined, false); st.face(m - 0.28, 0.44, m + 0.28, 0.91, 0.87, k.flat(0xf0ece0)); for (const x of [m - 0.75, m + 0.4]) { st.box(x, 0.75, 0.4, x + 0.35, 1, 0.75, k.flat(0xb83030), k.flat(0xf0ece0), false); st.box(x, 1.35, 0.35, x + 0.4, 1.38, 0.75, k.flat(0xe0c060), undefined, false); }
    for (const x of [0.75, st.w - 1.3]) { st.box(x, 0.4, 0.2, x + 0.6, 1.05, 0.55, k.flat(0x26262a), undefined, false); st.face(x + 0.04, 0.45, x + 0.56, 0.9, 0.57, k.flat(0x6a6458)); }
    st.box(m - 0.02, 0.4, st.d - 0.35, m + 0.02, 1.55, st.d - 0.31, k.flat(0xc0c4c8), undefined, false); for (const x of [0.02, st.w - 0.62]) { st.box(x, 0.4, st.d - 0.65, x + 0.6, 1.9, st.d - 0.1, k.flat(0x141418)); st.face(x + 0.1, 0.55, x + 0.5, 1.05, st.d - 0.08, k.flat(0x3a3a40)); }
    st.box(0.2, k.ceil - 0.2, st.d - 0.1, st.w - 0.2, k.ceil - 0.12, st.d - 0.02, k.flat(0x50545a), undefined, false); for (let i = 0; i < 4; i++) { const x = 0.4 + (i * (st.w - 1)) / 3; st.box(x, k.ceil - 0.4, st.d - 0.15, x + 0.2, k.ceil - 0.2, st.d + 0.05, k.flat([0xff5040, 0xffc050, 0x5080ff, 0xff50a0][i], 1), undefined, false); }
    for (let i = sit(5); i--;) st.person(0.4 + k.rng.next() * (st.w - 0.8), st.d + 0.5 + k.rng.next() * 0.6, 'dancer', true);
  }
  const bar = k.against(Math.min(4.2, k.w * 0.35), 1.9, 2.2, 0.8, ['right', 'left', 'front']); if (bar) { clubBar(k, bar, 0xffa040); if (sit(1)) bar.person(bar.w * 0.5, 2.25, 'guest', true); }
  const g = k.w > 11 ? k.middle(2.3, 1.3, 0.75) : null; if (g) { pool(k, g); if (sit(1)) g.person(-0.35, 0.6, 'guest'); }
  fillTables(k, pad, sit, 4, true); posters(k, 6);
  const c = k.against(0.9, 0.5, 2, 0.4); if (c) { for (let i = 0; i < 3; i++) c.box(0.05, i * 0.4, 0.02, 0.85, i * 0.4 + 0.38, 0.5, k.flat([0x2a2a2e, 0x3a3230, 0x2a2a2e][i])); c.face(0.2, 0.9, 0.7, 1.1, 0.52, k.flat(0xe0d8c0)); }
};
const cabaret: Style = (k, pad, sit) => {
  const st = k.against(Math.min(4, k.w * 0.4), 1.8, 2.4, 1, ['front', 'left', 'right']) ?? k.against(2.6, 1.5, 2.4, 0.6);
  if (st) {
    st.box(0, 0, 0, st.w, 0.3, st.d, k.paint('wood', 0x8a5a40)); for (const x of [0, st.w - 0.7]) st.box(x, 0.3, 0, x + 0.7, k.ceil - 0.02, 0.2, k.paint('cloth', 0xb02838, 0.35), undefined, false); st.face(0.7, 0.3, st.w - 0.7, k.ceil - 0.1, 0.06, k.paint('cloth', 0x6a1c2c, 0.5));
    // An upright piano and a singer in the light.
    st.box(0.3, 0.3, 0.5, 1.6, 1.4, 1, k.flat(0x18141a)); st.box(0.3, 0.95, 1, 1.6, 1.02, 1.25, k.flat(0xf0ece0), undefined, false); const m = st.w * 0.7; st.box(m - 0.02, 0.3, 1.4, m + 0.02, 1.5, 1.44, k.flat(0xd0d0d0), undefined, false); st.box(m - 0.55, 0.302, 0.65, m + 0.55, 0.32, 1.5, k.flat(0xffe8b0, 1), undefined, false);
    for (let x = 0.15; x < st.w - 0.1; x += 0.5) st.face(x, 0.12, x + 0.12, 0.22, st.d + 0.02, k.flat(0xffe0a0, 1));
  }
  const bar = k.against(Math.min(4.4, k.w * 0.4), 1.9, 2.2, 0.8, ['right', 'left', 'front']); if (bar) { clubBar(k, bar, 0xffc060); if (sit(1)) bar.person(bar.w * 0.6, 2.25, 'guest', true); }
  alongWall(k, 0x8a2838, sit, ['left', 'right', 'front', 'back'], 4); fillTables(k, 0x7a2838, sit, 5, false);
  for (let i = 0; i < 3; i++) { const c = k.against(0.5, 0.5, 1.5, 0.1); if (c) plant(k, c, 1.6); } for (let i = 0; i < 4; i++) k.hang(0.2, 1.6, 1.95, k.flat(0xffc880, 1)); void pad;
};
const den: Style = (k, pad, sit) => {
  // Card tables, pool and a wall of machines: the sort of cellar where people lose money.
  const bar = k.against(Math.min(3.6, k.w * 0.35), 1.9, 2.2, 0.8, ['right', 'left', 'front']); if (bar) clubBar(k, bar, 0x50e0b0);
  const g = k.middle(2.3, 1.3, 0.75); if (g) { pool(k, g); if (sit(1)) g.person(2.6, 0.7, 'guest'); if (sit(1)) g.person(1, 1.65, 'guest', true); }
  for (let i = 0; i < (k.w > 14 ? 3 : 2); i++) {
    const c = k.middle(2, 1.9, 0.55); if (!c) break;
    c.box(0.3, 0.68, 0.45, 1.7, 0.76, 1.45, k.paint('wood', 0x7a4a30), k.paint('cloth', i % 2 ? 0x8a2838 : 0x2f7a50, undefined, 0.8)); c.box(0.85, 0, 0.8, 1.15, 0.68, 1.1, k.flat(0x2a2220)); for (const [x, z] of [[0.4, 0], [1.2, 0], [0.4, 1.5], [1.2, 1.5]]) c.box(x, 0, z, x + 0.4, 0.45, z + 0.4, k.flat(0x3a2c28));
    for (let q = 0; q < 5; q++) { const x = 0.45 + k.rng.next() * 1, z = 0.55 + k.rng.next() * 0.7; c.box(x, 0.765, z, x + 0.12, 0.785 + (q % 2) * 0.05, z + 0.12, k.flat([0xf4f0e4, 0xd83a30, 0xf4f0e4, 0x3060b0, 0x70b060][q], 1), undefined, false); }
    c.box(0.7, k.ceil - 0.8, 0.75, 1.3, k.ceil - 0.62, 1.15, k.flat(0x2f6a48, 1), undefined, false); c.person(1, -0.05, 'staff'); if (sit(1)) c.person(1, 2.05, 'guest', true);
  }
  for (let i = 0; i < (k.w > 14 ? 7 : 4); i++) { const c = k.against(0.75, 0.8, 2, 0.8, ['left', 'right', 'front']); if (!c) break; arcade(k, c); if (sit(1)) c.person(0.38, 1.2, 'guest', true); }
  alongWall(k, pad, sit, ['left', 'right', 'front', 'back'], 2); const t = k.against(0.8, 0.5, 2.4); if (t) telly(k, t); posters(k, 2);
};
export const NIGHTLIFE: Partial<Record<RoomKind, Decorator>> = {
  club: k => {
    const kind = k.rng.pick([disco, disco, live, cabaret, den]), pad = k.rng.pick(PADS); let room = 10;
    // Keep the ways in clear, all the way to the middle of the room.
    const door = k.level.openings.find(o => o.type && o.along === 'u' && Math.abs(o.v - k.room.v1) < 0.3 && o.u > k.room.u0 && o.u < k.room.u1); if (door) { const u = door.u - k.room.u0; k.claim(u - 0.6, k.d - 2, u + 0.6, k.d); }
    const cols: [number, number][] = k.w > 13 ? [[k.w / 3, k.d * 0.5], [(k.w * 2) / 3, k.d * 0.5]] : []; for (const [u, v] of cols) if (k.free(u - 0.2, v - 0.2, u + 0.2, v + 0.2)) { k.claim(u - 0.2, v - 0.2, u + 0.2, v + 0.2); k.box(u - 0.2, 0, v - 0.2, u + 0.2, k.ceil, v + 0.2, k.paint('brick', 0x5a4a58, 2), undefined, true); }
    const wc = k.against(2.9, 1.4, 2.2, 0.8, ['left', 'right']); if (wc) toilets(k, wc);
    kind(k, pad, n => { const m = Math.min(room, Math.max(0, n - (k.rng.chance(0.45) ? 1 : 0))); room -= m; return m; });
    // Light: neon on the walls, a few coloured pools overhead and a bouncer at the door.
    neon(k); neon(k, ['front']); for (const [i, c] of [0xff3a80, 0x3aa0ff, 0xb060ff].entries()) { const f = k.frame(i % 2 ? 'left' : 'right', 0.4, 0, k.d - 0.8, 0.05); if (i < 2) f.face(0, k.ceil - 0.16, k.d - 0.8, k.ceil - 0.1, 0.04, k.flat(kind === cabaret ? 0xffb060 : c, 1)); }
    for (let i = 0; i < 3; i++) k.lamp(((i + 0.5) * k.w) / 3, k.d * 0.75, 0.3, 0.3, kind === cabaret ? 0xffc880 : [0xff60a0, 0x60a0ff, 0xb070ff][i]);
    if (door) { const u = door.u - k.room.u0; k.person(u + 0.95, k.d - 0.45, 'staff', 0, -1); const e = k.frame('back', u - 0.5, 0, 1, 0.05); e.face(0.2, 2.25, 0.8, 2.45, 0.05, k.flat(0x40e070, 1)); }
  },
};
