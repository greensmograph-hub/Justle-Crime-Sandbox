import { Rng, hashSeed } from '../../core/rng';
import type { BizKind } from '../../world/city';
import type { RoomKind } from '../../world/interior';
import type { Decorator, Kit, Side, Skin, Spot } from '../kit';

/** Offices, warehouses, stockrooms and the rooms behind shops. */
const TILED: Skin['ceil'] = { tex: 'sidewalk', color: 0xffffff, scale: 1.2 }, TIN: Skin['ceil'] = { tex: 'metal', color: 0x8a8c8c, scale: 3 };
/** Wall colours of an office and its meeting room, which match because the lists are the same length. */
const PAINTS = [0xe4e8ec, 0xf4ecd8, 0xc8d8d0, 0xdcccc0];
export const WORK_SKINS: Partial<Record<RoomKind, Skin | Skin[]>> = {
  office: PAINTS.map(color => ({ wall: { tex: 'plaster', color }, floor: { tex: 'cloth', color: 0x6a7480, scale: 1.5 }, ceil: TILED, glow: 1 })),
  meeting: PAINTS.map(color => ({ wall: { tex: 'plaster', color }, floor: { tex: 'cloth', color: 0x50606c, scale: 1.5 }, ceil: TILED, glow: 0.95 })),
  executive: [{ wall: { tex: 'wood', color: 0xc09878, scale: 3 }, floor: { tex: 'cloth', color: 0x5a3a34, scale: 1.5 }, glow: 0.85 }, { wall: { tex: 'plaster', color: 0xb8c8b8 }, floor: { tex: 'wood', color: 0xb89878 }, glow: 0.9 }],
  breakroom: [0xe8e4c8, 0xc0d8d8, 0xe8c8b0].map(color => ({ wall: { tex: 'plaster', color }, floor: { tex: 'tiles', scale: 2 }, ceil: TILED, glow: 0.95 })),
  warehouse: [{ wall: { tex: 'metal', color: 0xb8bcb8, scale: 3 }, floor: { tex: 'sidewalk', color: 0xb0b0b0 }, ceil: TIN, glow: 0.7 }, { wall: { tex: 'brick', color: 0xd8b8a8, scale: 2 }, floor: { tex: 'sidewalk', color: 0xb8b0a8 }, ceil: TIN, glow: 0.75 }],
  stock: [{ wall: { tex: 'plaster', color: 0xb8b0a0 }, floor: { tex: 'sidewalk', color: 0xb8b4ac }, glow: 0.7 }, { wall: { tex: 'brick', color: 0xc8c0b8, scale: 2 }, floor: { tex: 'sidewalk', color: 0xb0aca8 }, glow: 0.75 }],
  vault: { wall: { tex: 'panel', color: 0xd0d8e4, scale: 1.4 }, floor: { tex: 'tiles', color: 0xb0b4bc, scale: 2 }, glow: 0.9 },
};

/** Quarter turns, seen from above. 0 faces the same way as the spot it sits in, 2 faces back at it. */
type Turn = 0 | 1 | 2 | 3;
const CARD = [0xd8c0a0, 0xffffff, 0xc8b090, 0xb0c0c8, 0xe0c8b0], STEEL = 0x8a8c90, DARK = 0x2a2c30, BEIGE = 0xd8d4c4;

/** Part of a spot, optionally turned, so one piece of furniture can be used facing any way. */
const part = (s: Spot, x: number, z: number, w: number, d: number, turn: Turn = 0): Spot => {
  const at = (a: number, b: number): [number, number] => (turn === 0 ? [x + a, z + b] : turn === 2 ? [x + w - a, z + d - b] : turn === 1 ? [x + b, z + w - a] : [x + d - b, z + a]);
  const box: Spot['box'] = (x0, y0, z0, x1, y1, z1, side, top, solid) => { const [a, b] = at(x0, z0), [c, e] = at(x1, z1); s.box(Math.min(a, c), y0, Math.min(b, e), Math.max(a, c), y1, Math.max(b, e), side, top, solid); };
  return {
    w, d, box,
    // A spot can only draw a face toward the room, so a turned one becomes a very thin box.
    face: (x0, y0, x1, y1, f, p) => { if (turn) box(x0, y0, f - 0.008, x1, y1, f + 0.004, p, p, false); else s.face(x + x0, y0, x + x1, y1, z + f, p); },
    person: (a, b, role, toWall = false) => { const [p, q] = at(a, b); s.person(p, q, role, turn === 2 ? !toWall : toWall); },
    sitter: (a, b, role, dx, dz, seat) => { const [p, q] = at(a, b), [e, g] = at(a + dx, b + dz); s.sitter(p, q, role, e - p, g - q, seat); },
  };
};
/** The exact middle of the room, if nothing is there. */
const centre = (k: Kit, w: number, d: number): Spot | null => { let got: Spot | null = null; if (w <= k.w && d <= k.d) k.rows(w, d, (k.w - w) / 2 - 0.001, (k.d - d) / 2 - 0.001, s => { got = s; }, 1); return got; };
/** Rows spread over the whole depth of the room, however few there are. */
const spread = (k: Kit, w: number, d: number, gapU: number, gapV: number, put: (s: Spot, i: number) => void, max: number) => { const across = Math.max(1, Math.floor((k.w - gapU) / (w + gapU))), deep = Math.ceil(max / across); k.rows(w, d, gapU, Math.max(gapV, (k.d - deep * d) / (deep + 1) - 0.001), put, max); };
/** A flat thing on the wall that keeps its own patch, so pictures and cupboards never land on top of each other. */
const mount = (k: Kit, w: number, y0: number, y1: number, tex: Parameters<Kit['paint']>[0], color = 0xffffff, sides?: Side[], glow = k.glow) => { const s = k.against(w, 0.04, 2, 0, sides); s?.face(0, y0, w, y1, 0.03, k.paint(tex, color, undefined, glow)); return s; };
/** The same answer for every room of one tenant. */
const tenant = (k: Kit) => { const l = k.plan.lot; return new Rng(hashSeed(`${k.room.place}:${l.x0.toFixed(2)}:${l.z0.toFixed(2)}`)); };
/** Keeps a way through from every door to a lane down the middle, for rooms that people cut across. */
const walkway = (k: Kit, wide = 0.8) => {
  const r = k.room, h = wide / 2, m = k.d / 2, us: number[] = [];
  for (const o of k.level.openings) { const u = o.u - r.u0, v = o.v - r.v0; if (!o.type || o.along !== 'u' || u < 0 || u > k.w || (Math.abs(v) > 0.2 && Math.abs(v - k.d) > 0.2)) continue; us.push(u); k.claim(u - h, Math.min(v, m), u + h, Math.max(v, m)); }
  if (us.length) k.claim(Math.min(...us) - h, m - h, Math.max(...us) + h, m + h);
};
const quota = (k: Kit, chance: number, max: number) => () => max > 0 && k.rng.chance(chance) && max-- > 0;
const lamps = (k: Kit, du: number, dv: number, w: number, d: number, color = 0xf0f8ff) => { const nu = Math.max(1, Math.round(k.w / du)), nv = Math.max(1, Math.round(k.d / dv)); for (let a = 0; a < nu; a++) for (let b = 0; b < nv; b++) k.lamp(((a + 0.5) * k.w) / nu, ((b + 0.5) * k.d) / nv, w, d, color); };
const carpet = (k: Kit, color: number, scale = 1.5) => k.box(0, 0.021, 0, k.w, 0.045, k.d, k.paint('cloth', color, scale, k.glow * 0.9));

// Furniture. Each takes the spot it stands in; the front is the side facing the room.
const chair = (k: Kit, s: Spot, x: number, z: number, turn: Turn, color: number) => { const q = part(s, x, z, 0.46, 0.46, turn), p = k.paint('cloth', color); q.box(0.19, 0, 0.19, 0.27, 0.42, 0.27, k.flat(DARK), undefined, false); q.box(0, 0.42, 0, 0.46, 0.5, 0.46, p); q.box(0.02, 0.5, 0, 0.44, 0.95, 0.07, p, undefined, false); };
/** The same chair with somebody working in it. */
const taken = (k: Kit, s: Spot, x: number, z: number, turn: Turn, color: number) => { chair(k, s, x, z, turn, color); part(s, x, z, 0.46, 0.46, turn).sitter(0.23, 0.22, 'worker', 0, 1, 0.5); };
const GLOWS = [0x5ab0d8, 0xffffff, 0x60d080, 0xa0b8e8];
const crt = (k: Kit, s: Spot, x: number, y: number, z: number, color = k.rng.pick(GLOWS)) => { s.box(x, y, z, x + 0.42, y + 0.38, z + 0.36, k.flat(BEIGE), undefined, false); s.face(x + 0.04, y + 0.07, x + 0.38, y + 0.35, z + 0.365, k.paint('screen', k.rng.chance(0.85) ? color : 0x30363c, undefined, 1)); };
const lcd = (k: Kit, s: Spot, x: number, y: number, z: number) => { s.box(x, y, z, x + 0.52, y + 0.38, z + 0.05, k.flat(DARK), undefined, false); s.face(x + 0.02, y + 0.06, x + 0.5, y + 0.36, z + 0.056, k.paint('screen', k.rng.pick(GLOWS), undefined, 1)); };
const phone = (k: Kit, s: Spot, x: number, y: number, z: number) => s.box(x, y, z, x + 0.2, y + 0.07, z + 0.2, k.flat(k.rng.pick([0x2a2a2e, 0xb8b0a0, 0x8a2a28])), undefined, false);
const paper = (k: Kit, s: Spot, x: number, y: number, z: number) => s.box(x, y, z, x + 0.22, y + k.rng.range(0.02, 0.2), z + 0.3, k.flat(0xf0ece0), undefined, false);
/** A desk 0.7 deep with its worker or chair in front: 1.35 deep in all. */
const station = (k: Kit, s: Spot, wood: number, seat: number, busy: boolean, flat = false) => {
  const w = s.w, x = w / 2 - 0.21 + k.rng.range(-0.15, 0.15);
  s.box(0, 0.68, 0, w, 0.74, 0.7, k.paint('wood', wood)); s.box(0.04, 0, 0.05, 0.42, 0.68, 0.64, k.flat(STEEL)); s.face(0.04, 0.02, 0.42, 0.68, 0.645, k.paint('drawers', 0xb8bcc0)); s.box(w - 0.08, 0, 0.05, w - 0.03, 0.68, 0.65, k.flat(STEEL));
  (flat ? lcd : crt)(k, s, x, 0.74, 0.08); if (k.rng.chance(0.6)) (k.rng.chance(0.5) ? phone : paper)(k, s, k.rng.chance(0.5) ? 0.08 : w - 0.32, 0.74, 0.25);
  if (busy) taken(k, s, w / 2 - 0.23, 0.72, 2, seat); else chair(k, s, w / 2 - 0.23 + k.rng.range(-0.12, 0.12), 0.8, 2, seat);
};
const cabinet = (k: Kit, color = k.rng.pick([0xb8bcb8, 0x9aa49a, 0xc8c0a8])) => { const n = k.rng.int(1, 3), s = k.against(n * 0.5, 0.55, 1.3, k.d < 3.4 ? 0.05 : 0.6) ?? k.against(0.5, 0.55, 1.3, 0.5); if (!s) return; s.box(0, 0, 0, s.w, 1.3, 0.55, k.flat(color)); for (let x = 0.01; x < s.w - 0.1; x += 0.5) s.face(x, 0.03, x + 0.48, 1.28, 0.56, k.paint('drawers', color)); if (k.rng.chance(0.4)) s.box(0.06, 1.3, 0.08, 0.44, 1.55, 0.42, k.paint('crate', k.rng.pick(CARD)), undefined, false); };
const cooler = (k: Kit) => { const s = k.against(0.36, 0.36, 1.4, 0.5); if (!s) return; s.box(0, 0, 0, 0.36, 0.95, 0.36, k.flat(0xe8e8e4)); s.box(0.05, 0.95, 0.05, 0.31, 1.35, 0.31, k.flat(0x80b8e0), undefined, false); s.face(0.1, 0.65, 0.26, 0.8, 0.365, k.flat(0x4a5058)); };
const copier = (k: Kit) => { const s = k.against(1, 0.65, 1.1, 0.7); if (!s) return; s.box(0.1, 0, 0, 0.9, 0.95, 0.62, k.flat(0xd0d0cc)); s.box(0.12, 0.95, 0.03, 0.88, 1.06, 0.55, k.flat(0x5a5e64), undefined, false); s.face(0.18, 0.08, 0.82, 0.6, 0.63, k.paint('drawers', 0xc8c8c4)); s.face(0.55, 0.78, 0.82, 0.88, 0.63, k.flat(0x80d8a0, 1)); };
const plant = (k: Kit, h = k.rng.range(0.9, 1.7)) => { const s = k.against(0.5, 0.5, h); if (!s) return; s.box(0.12, 0, 0.12, 0.38, 0.35, 0.38, k.flat(k.rng.pick([0xa8583a, 0xe8e4d8, 0x3a3c40]))); s.box(0.05, 0.35, 0.05, 0.45, h * 0.75, 0.45, k.paint('leaves', 0xd8ffc8), undefined, false); s.box(0.14, h * 0.75, 0.14, 0.38, h, 0.38, k.paint('leaves', 0xe8ffd0), undefined, false); };
const books = (k: Kit, w = 1.2, color = 0xffffff) => { const s = k.against(w, 0.34, 1.95, 0.5); if (!s) return; s.box(0, 0, 0, w, 1.95, 0.32, k.paint('wood', color)); s.face(0.04, 0.06, w - 0.04, 1.9, 0.33, k.paint('shelf', color, 1)); };
const server = (k: Kit) => { const s = k.against(0.7, 0.8, 2, 0.6); if (!s) return; s.box(0, 0, 0, 0.7, 1.95, 0.8, k.flat(0x24262a)); s.face(0.05, 0.1, 0.65, 1.9, 0.81, k.paint('drawers', 0x50565e)); for (let y = 0; y < 5; y++) s.face(0.1, 0.3 + y * 0.34, 0.1 + k.rng.range(0.1, 0.4), 0.33 + y * 0.34, 0.82, k.flat(k.rng.pick([0x40ff70, 0x40ff70, 0xffb030, 0x50a0ff]), 1)); };
const clock = (k: Kit) => { const s = k.against(0.34, 0.04, 2); if (!s) return; s.face(0, 2, 0.34, 2.34, 0.03, k.flat(0x24262a)); s.face(0.03, 2.03, 0.31, 2.31, 0.034, k.flat(0xf4f0e4)); s.face(0.16, 2.16, 0.18, 2.29, 0.038, k.flat(0x202020)); s.face(0.17, 2.15, 0.27, 2.17, 0.038, k.flat(0x202020)); };
const picture = (k: Kit, side?: Side) => { const w = k.rng.range(0.6, 1.3), s = k.against(w, 0.04, 2, 0, side && [side]); if (!s) return; const h = k.rng.range(0.6, 0.9), y = 1.25, bg = k.rng.pick([0x3a5a7a, 0xc87a4a, 0xd8c8a0, 0x4a6a54, 0x8a3a3a]); s.face(0, y, w, y + h, 0.03, k.flat(0x3a2c20)); s.face(0.05, y + 0.05, w - 0.05, y + h - 0.05, 0.034, k.flat(bg)); s.face(0.05, y + 0.05, w - 0.05, y + h * k.rng.range(0.3, 0.55), 0.038, k.flat(k.rng.pick([0x2a3a34, 0x6a4a30, 0xe0d0b0, 0x24425a]))); const a = k.rng.range(0.1, w - 0.32); s.face(a, y + h * 0.55, a + 0.18, y + h * 0.55 + 0.16, 0.036, k.flat(0xf0d890)); };
const boxes = (k: Kit, n: number) => { for (let i = 0; i < n; i++) { const w = k.rng.range(0.45, 0.8), s = k.against(w, w, 0.8, 0.2); if (!s) return; let y = 0; for (let j = k.rng.int(1, 3); j > 0 && y < 1.2; j--) { const h = k.rng.range(0.3, 0.5), g = y ? k.rng.range(0, 0.12) : 0; s.box(g, y, g / 2, w - g / 2, y + h, w - g, k.paint('crate', k.rng.pick(CARD))); y += h; } } };
const sofa = (k: Kit, s: Spot, color: number) => { const p = k.paint('cloth', color), w = s.w; s.box(0, 0, 0, w, 0.42, 0.85, p); s.box(0, 0.42, 0, w, 0.82, 0.24, p, undefined, false); for (const x of [0, w - 0.16]) s.box(x, 0.42, 0.24, x + 0.16, 0.6, 0.85, p, undefined, false); };
const vending = (k: Kit) => { const s = k.against(0.95, 0.8, 1.9, 0.7); if (!s) return; const c = k.rng.pick([0xb03028, 0x2a5a9a, 0x2a7a4a, 0x34343a]), snacks = k.rng.chance(0.5); s.box(0, 0, 0, 0.95, 1.88, 0.8, k.flat(c)); s.face(0.07, 0.5, 0.66, 1.78, 0.81, snacks ? k.paint('shelf', 0xffffff, undefined, 1) : k.flat(0xf4f0e0, 1)); if (!snacks) s.face(0.14, 0.8, 0.59, 1.5, 0.814, k.flat(c, 1)); s.face(0.72, 1.05, 0.88, 1.4, 0.81, k.flat(0x1c1e22)); s.face(0.1, 0.15, 0.62, 0.36, 0.81, k.flat(0x141416)); };
const tv = (k: Kit, s: Spot, y: number) => { s.box(0.1, y, 0.05, 0.85, y + 0.6, 0.5, k.flat(DARK), undefined, false); s.face(0.16, y + 0.08, 0.72, y + 0.54, 0.51, k.flat(k.rng.pick([0x7ab0d0, 0xd8a070, 0x90c090]), 1)); };

// Offices. A tenant is in one line of business, which decides how the floor is laid out.
interface Look { floor: number; seat: number; wood: number }
const cubicles = (k: Kit, l: Look) => {
  const busy = quota(k, 0.3, 4), two = k.w > 5.6, C = 1.65, W = two ? C * 2 + 0.05 : C + 0.05, felt = k.paint('cloth', l.seat);
  spread(k, W, 3, 1, 0.9, s => {
    s.box(0, 0, 1.47, W, 1.35, 1.53, felt); for (let x = 0; x < W; x += C) s.box(x, 0, 0.35, x + 0.05, 1.35, 2.65, felt);
    for (let x = 0.08; x < W - 1; x += C) for (const turn of [0, 2] as const) cubicle(k, part(s, x, turn ? 0.12 : 1.53, C - 0.1, 1.35, turn), l, busy());
  }, two && k.w * k.d < 95 ? 2 : 3);
};
const cubicle = (k: Kit, s: Spot, l: Look, busy: boolean) => { s.box(0, 0.68, 0, s.w, 0.74, 0.65, k.paint('wood', l.wood), undefined); crt(k, s, k.rng.range(0.1, s.w - 0.55), 0.74, 0.06); if (busy) taken(k, s, s.w / 2 - 0.23, 0.7, 2, DARK + 0x101418); else if (k.rng.chance(0.85)) chair(k, s, s.w / 2 - 0.23, 0.72, 2, DARK + 0x101418); };
const telesales = (k: Kit, l: Look) => {
  const busy = quota(k, 0.45, 5), seats = Math.max(3, Math.min(6, Math.floor(k.w - 2.2))), W = seats + 0.1;
  spread(k, W, 1.3, 0.9, 0.7, s => {
    s.box(0, 0.68, 0, W, 0.74, 0.6, k.paint('wood', l.wood)); s.box(0, 0.74, 0, W, 1.15, 0.04, k.paint('cloth', l.seat, 1), undefined, false); for (const x of [0, W - 0.05]) s.box(x, 0, 0, x + 0.05, 0.68, 0.6, k.flat(STEEL));
    for (let i = 0; i < seats; i++) { phone(k, s, i + 0.7, 0.74, 0.25); if (k.rng.chance(0.4)) crt(k, s, i + 0.2, 0.74, 0.08); if (busy()) taken(k, s, i + 0.32, 0.66, 2, l.seat); else if (k.rng.chance(0.8)) chair(k, s, i + 0.32, 0.72, 2, l.seat); }
  }, Math.max(2, Math.floor(10 / seats)));
  mount(k, 2, 0.95, 2.05, 'board', 0xffffff, ['back', 'left', 'right']);
};
const practice = (k: Kit, l: Look) => {
  const busy = quota(k, 0.35, 4), table = centre(k, 2.2, 1.1);
  if (table) { table.box(0, 0.68, 0, 2.2, 0.75, 1.1, k.paint('wood', l.wood)); for (const x of [0.2, 1.8]) table.box(x, 0, 0.3, x + 0.2, 0.68, 0.8, k.paint('wood', l.wood)); for (let i = 0; i < 3; i++) paper(k, table, 0.2 + i * 0.7, 0.75, 0.3 + k.rng.next() * 0.4); }
  for (let i = 0; i < Math.min(6, (k.w * k.d) / 11); i++) { const s = k.against(1.5, 1.35, 0.75, 0.2); if (s) station(k, s, l.wood, l.seat, busy()); }
  for (let i = 0; i < 3; i++) books(k, k.rng.pick([0.9, 1.2, 1.6]), l.wood); for (let i = 0; i < 2; i++) cabinet(k);
};
const startup = (k: Kit, l: Look) => {
  const busy = quota(k, 0.4, 4);
  spread(k, 3, 2.8, 1, 0.9, s => {
    s.box(0, 0.68, 0.75, 3, 0.74, 2.05, k.paint('wood', l.wood)); for (const x of [0.1, 2.84]) s.box(x, 0, 0.8, x + 0.06, 0.68, 2, k.flat(0xe8e8e8));
    for (const turn of [0, 2] as const) for (const x of [0, 1.5]) { const q = part(s, x, turn ? 0.05 : 1.4, 1.5, 1.35, turn); (k.rng.chance(0.5) ? lcd : crt)(k, q, 0.5, 0.74, 0.03); if (busy()) taken(k, q, 0.5, 0.72, 2, 0x3a9a9a); else chair(k, q, 0.5, 0.74, 2, k.rng.pick([0xd85a3a, 0x3a9a9a, 0xe0b040])); }
  }, k.w * k.d > 70 ? 3 : 2);
  server(k); for (let i = 0; i < 3; i++) { const s = k.against(0.8, 0.8, 0.5, 0.2); if (s) { const c = k.paint('cloth', k.rng.pick([0xd85a3a, 0x3a9a9a, 0xe0b040, 0x8a5ab0])); s.box(0, 0, 0, 0.8, 0.3, 0.8, c); s.box(0.12, 0.3, 0.05, 0.68, 0.6, 0.4, c, undefined, false); } }
  const a = k.against(0.7, 0.8, 1.9, 0.7); if (a) { const c = k.flat(k.rng.pick([0x5a2a8a, 0x1a4a8a, 0x8a2a2a])); a.box(0, 0, 0, 0.7, 0.95, 0.8, c); a.box(0, 0.95, 0, 0.7, 1.85, 0.45, c); a.face(0.08, 1, 0.62, 1.5, 0.46, k.flat(0x60e0a0, 1)); a.face(0.04, 1.58, 0.66, 1.8, 0.46, k.flat(0xffd040, 1)); }
  mount(k, 1.8, 0.95, 2, 'board');
};
const studio = (k: Kit, l: Look) => {
  const busy = quota(k, 0.4, 4), ink = 0x4a7ac0;
  spread(k, 1.6, 1.4, 1, 0.9, (s, i) => {
    if (i === 2) { // A model of somebody's grand plan.
      s.box(0, 0, 0.1, 1.6, 0.8, 1.2, k.paint('wood', l.wood), k.flat(0x8a9a78)); for (let n = 0; n < 5; n++) { const x = 0.12 + (n % 3) * 0.5, z = 0.2 + (n > 2 ? 0.5 : 0); s.box(x, 0.8, z, x + 0.3, 0.8 + k.rng.range(0.1, 0.55), z + 0.32, k.flat(0xf4f0e8), undefined, false); } return;
    }
    for (const x of [0.05, 1.49]) s.box(x, 0, 0.15, x + 0.06, 0.9, 0.7, k.flat(DARK)); s.box(0, 0.9, 0, 1.6, 0.96, 0.8, k.paint('wood', l.wood), k.paint('board', k.rng.pick([ink, 0xffffff, 0xf0e4c0]))); s.box(0.05, 0.96, 0.02, 0.1, 1.4, 0.08, k.flat(DARK), undefined, false); s.box(0.05, 1.38, 0.02, 0.4, 1.44, 0.12, k.flat(0xfff0c0, 1), undefined, false);
    if (busy()) s.person(0.8, 1.1, 'worker', true); else { s.box(0.77, 0, 1.06, 0.83, 0.62, 1.12, k.flat(DARK), undefined, false); s.box(0.62, 0.62, 0.92, 0.98, 0.7, 1.26, k.paint('cloth', l.seat)); }
  }, 6);
  const c = k.against(1.3, 0.8, 0.9, 0.7); if (c) { c.box(0, 0, 0, 1.3, 0.9, 0.8, k.paint('wood', l.wood)); c.face(0.03, 0.05, 1.27, 0.87, 0.81, k.paint('drawers', 0xd0b898)); }
  for (let i = 0; i < 3; i++) mount(k, 1.1, 1, 1.9, 'board', k.rng.pick([ink, ink, 0xffffff]));
};
const vacated = (k: Kit, l: Look) => {
  k.rows(1.5, 1.4, 1.4, 1.4, s => { const r = k.rng.next(); if (r < 0.35) station(k, s, l.wood, l.seat, false); else if (r < 0.55) chair(k, s, k.rng.next(), k.rng.next() * 0.9, k.rng.pick([0, 1, 2, 3] as const), l.seat); else if (r < 0.75) { s.box(0.1, 0, 0.1, 1.3, 0.74, 0.8, k.paint('wood', l.wood)); s.box(0.2, 0.74, 0.2, 1.2, 1.42, 0.8, k.paint('wood', l.wood)); } }, 8);
  boxes(k, 5); cabinet(k); const d = k.against(0.9, 0.06, 2); d?.face(0, 1, 0.9, 1.6, 0.03, k.flat(0xf0e8d0));
};
const TENANTS: [(k: Kit, l: Look) => void, Look[], number][] = [
  [cubicles, [{ floor: 0x6a7480, seat: 0x7a8ca0, wood: 0xd8d0c0 }, { floor: 0x74706a, seat: 0xa89880, wood: 0xe0d0b0 }, { floor: 0x4a6a68, seat: 0x6a9890, wood: 0xd8d8d0 }], 3],
  [telesales, [{ floor: 0x5a5c66, seat: 0xb05a40, wood: 0xe0d8c8 }, { floor: 0x6a5a50, seat: 0x3a5a8a, wood: 0xd0c0a0 }], 2],
  [practice, [{ floor: 0x4a5a48, seat: 0x7a3a2c, wood: 0xa87850 }, { floor: 0x6a3a38, seat: 0x3a4a40, wood: 0x8a6248 }], 2],
  [startup, [{ floor: 0x9aa0a8, seat: 0xd85a3a, wood: 0xfff0d8 }, { floor: 0x4a5078, seat: 0xe0b040, wood: 0xf0f0f0 }], 2],
  [studio, [{ floor: 0x8a8a88, seat: 0x3a3c40, wood: 0xf0dcc0 }, { floor: 0xa89878, seat: 0x8a3a30, wood: 0xc8a078 }], 2],
  [vacated, [{ floor: 0x76706a, seat: 0x5a6470, wood: 0xc8b8a0 }], 1],
];

// Corner offices.
/** The big desk, its owner's chair at the window side and two visitors opposite, on a rug. */
const bossDesk = (k: Kit, s: Spot, wood: number, leather: number, rug: number, modern: boolean) => {
  s.box(0, 0.027, 0, s.w, 0.065, s.d, k.paint('cloth', rug, 1.5), undefined, false);
  const q = part(s, 0.4, 0.85, 2.2, 1); if (modern) { q.box(0, 0.7, 0, 2.2, 0.76, 1, k.flat(0xc8dce0)); for (const x of [0.1, 2.02]) q.box(x, 0, 0.1, x + 0.08, 0.7, 0.9, k.flat(0xd8d8dc)); } else { q.box(0.08, 0, 0.08, 2.12, 0.72, 0.92, k.paint('wood', wood)); q.box(0, 0.72, 0, 2.2, 0.8, 1, k.paint('wood', wood)); }
  const y = modern ? 0.76 : 0.8; lcd(k, q, 0.2, y, 0.3); phone(k, q, 1.75, y, 0.5); paper(k, q, 1.1, y, 0.5);
  if (!modern) q.box(1.45, y, 0.2, 1.6, y + 0.35, 0.35, k.flat(0x3a8a5a, 1), undefined, false);
  const b = part(s, 1.2, 1.98, 0.62, 0.6, 2), p = k.paint('cloth', leather); if (!k.bare && k.rng.chance(0.6)) b.sitter(0.31, 0.32, 'worker', 0, 1, 0.5);
  b.box(0.05, 0, 0.05, 0.57, 0.5, 0.6, p); b.box(0, 0.5, 0, 0.62, 1.25, 0.14, p, undefined, false);
  for (const x of [0.75, 1.8]) chair(k, s, x, 0.2, 0, leather);
};
const executive: Decorator = k => {
  lamps(k, 4, 4, 0.45, 0.45, 0xffe8c0); const style = k.rng.int(0, 2), modern = style === 1; if (modern) carpet(k, 0xb8b4b0); else if (style === 2) carpet(k, 0x7a3040); if (k.bare) return;
  const wood = modern ? 0xf0e0c8 : k.rng.pick([0x9a6a48, 0x7a4a34, 0xb08058]), leather = k.rng.pick(modern ? [0x2a2a2e, 0xe8e4dc] : [0x5a2a20, 0x2a3a30, 0x3a2a24]), rug = k.rng.pick(modern ? [0x50545c, 0xd8d0c0] : [0x7a2a2a, 0x2a4a5a, 0x3a5a3a]);
  const s = k.middle(3, 2.7, 0.7) ?? k.middle(3, 2.7, 0.3); if (s) bossDesk(k, s, wood, leather, rug, modern);
  const l = k.middle(2.2, 2.6, 0.5); if (l) { sofa(k, part(l, 0.1, 0, 2, 0.85), leather); l.box(0.5, 0.3, 1.15, 1.7, 0.4, 1.65, modern ? k.flat(0xc8dce0) : k.paint('wood', wood)); l.box(0.9, 0, 1.3, 1.3, 0.3, 1.5, k.flat(DARK)); chair(k, l, 0.3, 1.95, 2, leather); chair(k, l, 1.4, 1.95, 2, leather); }
  // Drinks, on a sideboard with bottles.
  const bar = k.against(1.6, 0.45, 1.2, 0.6); if (bar) { bar.box(0, 0, 0, 1.6, 0.85, 0.45, k.paint('wood', wood)); for (let i = 0; i < 4; i++) { const x = 0.2 + i * 0.16; bar.box(x, 0.85, 0.12, x + 0.09, 0.85 + k.rng.range(0.2, 0.32), 0.21, k.flat(k.rng.pick([0xb87830, 0x3a6a3a, 0xe0e8e8, 0x7a2a20])), undefined, false); } }
  if (style !== 1) { books(k, 1.8, wood); books(k, 1.4, wood); } else { const t = k.against(1.8, 0.5, 1.6, 0.6); if (t) { t.box(0, 0, 0, 1.8, 0.4, 0.5, k.flat(0xf0ece4)); t.box(0.2, 0.4, 0.1, 1.6, 1.25, 0.18, k.flat(DARK), undefined, false); t.face(0.24, 0.46, 1.56, 1.21, 0.19, k.flat(0x5a90b8, 1)); } }
  if (style === 2) { // Somebody who does not trust the bank.
    const b = k.against(0.75, 0.7, 1.2, 0.7); if (b) { b.box(0, 0, 0, 0.75, 1.15, 0.7, k.flat(0x3a4a44)); b.face(0.06, 0.08, 0.69, 1.07, 0.71, k.flat(0x4e6259)); b.face(0.3, 0.5, 0.46, 0.66, 0.72, k.flat(0xd8b860)); b.box(0.1, 1.15, 0.2, 0.5, 1.27, 0.45, k.flat(0x7a9a68), undefined, false); }
    const f = k.against(1.4, 0.5, 1.3, 0.6); if (f) { f.box(0, 0, 0, 1.4, 0.7, 0.5, k.paint('wood', wood)); f.box(0.02, 0.7, 0.02, 1.38, 1.3, 0.48, k.paint('water', 0x80e0ff, undefined, 1), k.flat(DARK)); for (let i = 0; i < 5; i++) { const x = k.rng.range(0.1, 1.2), y = k.rng.range(0.8, 1.2); f.face(x, y, x + 0.1, y + 0.05, 0.49, k.flat(k.rng.pick([0xff8030, 0xf0e040, 0xf05050]), 1)); } }
  }
  if (k.w * k.d > 80) { const m = k.middle(2, 2, 0.6); if (m) { m.box(0.4, 0.7, 0.4, 1.6, 0.76, 1.6, modern ? k.flat(0xc8dce0) : k.paint('wood', wood)); m.box(0.9, 0, 0.9, 1.1, 0.7, 1.1, k.flat(DARK)); chair(k, m, 0.77, 0, 0, leather); chair(k, m, 0.77, 1.54, 2, leather); chair(k, m, 0, 0.77, 1, leather); chair(k, m, 1.54, 0.77, 3, leather); } }
  for (let i = 0; i < 3; i++) picture(k); for (let i = 0; i < 2; i++) plant(k);
};

const MEETINGS: ((k: Kit, wood: number, seat: number) => void)[] = [
  (k, wood, seat) => { // One long table.
    const L = Math.min(k.d - 2.4, k.rng.pick([2.6, 3.6, 4.6])), s = centre(k, 1.9, L) ?? centre(k, 1.9, 2.4); if (!s) return; const v = (k.d - s.d) / 2; k.claim(k.w / 2, v, k.w, v + s.d); const n = Math.floor(s.d / 0.85), busy = k.rng.chance(0.35);
    s.box(0.4, 0.68, 0, 1.5, 0.75, s.d, k.paint('wood', wood, 1.5)); for (const z of [0.35, s.d - 0.55]) s.box(0.75, 0, z, 1.15, 0.68, z + 0.2, k.flat(0x3a3c40)); s.box(0.85, 0.75, s.d / 2 - 0.1, 1.05, 0.81, s.d / 2 + 0.1, k.flat(DARK), undefined, false); k.box(k.w / 2 - 0.18, k.ceil - 0.4, k.d / 2 - 0.2, k.w / 2 + 0.18, k.ceil - 0.22, k.d / 2 + 0.2, k.flat(0xd0d0d0));
    for (let i = 0; i < n; i++) { const z = ((i + 0.5) * s.d) / n - 0.23; chair(k, s, 0, z, 1, seat); chair(k, s, 1.44, z, 3, seat); } if (busy) s.person(0.95, s.d + 0.35, 'worker', true);
  },
  (k, _w, seat) => { // Set out for a talk.
    let some = 2; k.rows(0.46, 0.46, 0.22, 0.5, (s, i) => { if (i > 2 && k.rng.chance(0.9)) { if (some > 0 && k.rng.chance(0.12)) { some--; taken(k, s, 0, 0, 0, seat); } else chair(k, s, 0, 0, 0, seat); } }, 18);
  },
  (k, wood, seat) => { // Small tables.
    k.rows(1.7, 1.7, 0.5, 0.7, s => { s.box(0.4, 0.68, 0.4, 1.3, 0.74, 1.3, k.paint('wood', wood)); s.box(0.78, 0, 0.78, 0.92, 0.68, 0.92, k.flat(DARK)); chair(k, s, 0.62, 0, 0, seat); chair(k, s, 0.62, 1.24, 2, seat); if (k.rng.chance(0.6)) chair(k, s, 0, 0.62, 1, seat); if (k.rng.chance(0.6)) chair(k, s, 1.24, 0.62, 3, seat); if (k.rng.chance(0.5)) paper(k, s, 0.7, 0.74, 0.6); }, 3);
  },
  (k, wood, seat) => { // Soft seats for clients.
    for (let i = 0; i < 3; i++) { const s = k.against(k.rng.pick([1.4, 1.9]), 0.85, 0.7, 0.5); if (s) sofa(k, s, seat); } const t = centre(k, 0.8, 1.4); if (t) { t.box(0, 0.32, 0, 0.8, 0.4, 1.4, k.paint('wood', wood)); t.box(0.25, 0, 0.4, 0.55, 0.32, 1, k.flat(DARK)); paper(k, t, 0.3, 0.4, 0.5); }
  },
];
const meeting: Decorator = k => {
  lamps(k, 4, 3.2, 0.3, 1.2); const t = tenant(k), look = t.pick(t.pick(TENANTS)[1]); carpet(k, look.floor); if (k.bare) return;
  picture(k, 'left'); clock(k); k.claim(0, 0, 0.78, k.d); // The door is on the left, so that side stays clear to walk along.
  k.rng.pick(MEETINGS)(k, look.wood, look.seat); mount(k, 1.8, 0.95, 2.05, 'board', 0xffffff, ['back', 'right', 'left']);
  const c = k.against(1.4, 0.45, 0.8, 0.45); if (c) { c.box(0, 0, 0, 1.4, 0.78, 0.45, k.paint('wood', look.wood)); c.box(0.15, 0.78, 0.1, 0.35, 1.08, 0.3, k.flat(DARK), undefined, false); }
  if (k.rng.chance(0.5)) { const s = k.against(0.95, 0.6, 1.7, 0.4); if (s) { s.box(0.05, 0.5, 0, 0.9, 0.55, 0.55, k.flat(STEEL)); s.box(0.05, 0.08, 0, 0.9, 0.13, 0.55, k.flat(STEEL)); for (const x of [0.05, 0.86]) s.box(x, 0, 0, x + 0.04, 1, 0.05, k.flat(DARK)); tv(k, s, 0.55); } }
  plant(k); picture(k); if (k.rng.chance(0.5)) mount(k, 1, 1, 1.8, 'cork');
};

const breakroom: Decorator = k => {
  lamps(k, 3, 4, 1.1, 0.3); if (k.bare) return; const tone = k.rng.pick([0xe0d8c8, 0xb8c8c0, 0xc8a888, 0xd0d0d4]), seat = k.rng.pick([0xc85a3a, 0x3a6a8a, 0x5a8a4a, 0xd0a840]), wide = k.w > 9;
  const s = k.against(2.6, 0.62, 0.8, 0.7) ?? k.against(1.8, 0.62, 0.8, 0.5);
  if (s) {
    const w = s.w; s.box(0, 0, 0, w, 0.9, 0.6, k.paint('wood', tone), k.flat(0x8a8680)); for (let x = 0.03; x < w - 0.5; x += 0.65) s.face(x, 0.12, x + 0.59, 0.84, 0.605, k.paint('wood', tone)); s.box(w - 0.8, 0.9, 0.12, w - 0.3, 0.92, 0.5, k.flat(0x5a6066), undefined, false); s.box(w - 0.57, 0.92, 0.08, w - 0.53, 1.15, 0.12, k.flat(0xd0d4d8), undefined, false);
    s.box(0.1, 0.9, 0.12, 0.6, 1.2, 0.48, k.flat(0xe0e0dc), undefined, false); s.face(0.13, 0.94, 0.46, 1.16, 0.485, k.flat(0x1c1e22)); s.box(0.72, 0.9, 0.15, 0.94, 1.25, 0.4, k.flat(0x26262a), undefined, false); s.face(0.76, 0.93, 0.9, 1.05, 0.405, k.flat(0x5a3018));
  }
  const f = k.against(0.7, 0.68, 1.8, 0.6); if (f) { f.box(0, 0, 0, 0.7, 1.75, 0.65, k.flat(0xe8e6de)); f.face(0, 1.2, 0.7, 1.22, 0.655, k.flat(0x8a8a86)); f.face(0.06, 0.8, 0.09, 1.12, 0.66, k.flat(0x6a6a68)); f.face(0.3, 1.35, 0.5, 1.6, 0.656, k.flat(0xf0d870)); }
  vending(k); if (wide || k.rng.chance(0.4)) vending(k);
  if (wide) {
    const c = k.against(1.9, 0.85, 0.7, 0.4); if (c) sofa(k, c, seat); const g = k.middle(1.5, 0.8, 0.72); if (g) { // Table football.
      g.box(0, 0.6, 0, 1.5, 0.9, 0.8, k.paint('wood', 0x8a5a40), k.flat(0x3a8a4a)); for (const x of [0.05, 1.35]) g.box(x, 0, 0.1, x + 0.1, 0.6, 0.7, k.flat(DARK)); for (let i = 0; i < 4; i++) g.box(0.25 + i * 0.3, 0.95, -0.1, 0.28 + i * 0.3, 0.98, 0.9, k.flat(0xc8ccd0), undefined, false); }
    const t = k.against(0.95, 0.55, 1.6, 0.3); if (t) { t.box(0, 0, 0, 0.95, 0.9, 0.5, k.paint('wood', tone)); tv(k, t, 0.9); }
  }
  mount(k, 1.2, 1, 1.85, 'cork'); clock(k); cooler(k); const b = k.against(0.4, 0.4, 0.8); b?.box(0.02, 0, 0.02, 0.38, 0.7, 0.38, k.flat(k.rng.pick([0x3a5a3a, 0x4a4c50])), k.flat(0x1c1c1e)); if (k.rng.chance(0.5)) plant(k);
  const busy = quota(k, 0.3, 2), table = (t: Spot) => { t.box(0.42, 0.68, 0, 1.18, 0.74, 0.8, k.paint('wood', tone)); t.box(0.74, 0, 0.34, 0.86, 0.68, 0.46, k.flat(DARK)); if (busy()) t.person(0.8, 1.05, 'worker', true); chair(k, t, 0, 0.17, 1, seat); chair(k, t, 1.14, 0.17, 3, seat); if (k.rng.chance(0.5)) t.box(0.6, 0.74, 0.3, 0.7, 0.84, 0.4, k.flat(0xf0f0ec), undefined, false); };
  for (let i = 0; i < Math.min(4, Math.floor(k.w / 2.6)); i++) { const t = k.middle(1.6, 0.8, 0.72); if (t) { table(t); continue; }
    const b = k.middle(0.6, 0.6, 0.72); if (b) { b.box(0, 1, 0, 0.6, 1.06, 0.6, k.paint('wood', tone)); b.box(0.25, 0, 0.25, 0.35, 1, 0.35, k.flat(DARK)); } // Somewhere to stand with a coffee.
  }
};

// Warehouses.
/** Pallet racking: `long` metres of shelves, drawn along the spot's x. */
const rack = (k: Kit, s: Spot, tiers = 3, load = 0.8, tones = CARD, post = 0x2a5a8a, beam = 0xd87a28) => {
  const w = s.w, d = s.d, gap = 1.95 / tiers; for (const x of [0, w - 0.06]) s.box(x, 0, 0, x + 0.06, 2.05, d, k.flat(post), undefined, false);
  for (let t = 0; t < tiers; t++) { const y = 0.06 + t * gap; s.box(0.06, y, 0, w - 0.06, y + 0.06, d, k.flat(t ? beam : STEEL)); let x = 0.12; while (x < w - 0.5) { const n = Math.min(k.rng.range(0.5, 1.1), w - 0.12 - x); if (n > 0.3 && k.rng.chance(load)) s.box(x, y + 0.06, 0.08, x + n - 0.06, y + 0.06 + (gap - 0.12) * k.rng.range(0.45, 1), d - 0.08, k.paint('crate', k.rng.pick(tones)), undefined, false); x += n; } }
};
const pallet = (k: Kit, s: Spot) => {
  s.box(0, 0, 0, s.w, 0.13, s.d, k.paint('wood', 0xd8b890)); const r = k.rng.next(), e = 0.06; if (r < 0.12) return;
  if (r < 0.55) { let y = 0.13; for (let i = k.rng.int(1, 3); i > 0; i--) { const h = k.rng.range(0.35, 0.5), g = k.rng.range(0, 0.08); s.box(e + g, y, e, s.w - e, y + h, s.d - e - g, k.paint('crate', k.rng.pick(CARD), 0.55)); y += h; } }
  else if (r < 0.75) s.box(e, 0.13, e, s.w - e, k.rng.range(0.8, 1.5), s.d - e, k.paint('cloth', k.rng.pick([0xb8c8d0, 0x5a6a74, 0xe0e0dc]), 1)); // Wrapped in plastic.
  else for (let i = 0; i < 3; i++) s.box(e + (i % 2) * 0.07, 0.13 + i * 0.22, e, s.w - e - ((i + 1) % 2) * 0.07, 0.34 + i * 0.22, s.d - e, k.paint('cloth', k.rng.pick([0xc8b890, 0xd8d0b8]), 0.6)); // Sacks.
};
const drum = (k: Kit, s: Spot, x: number, z: number, color: number) => { const p = k.paint('metal', color), t = k.flat(DARK); s.box(x, 0, z + 0.1, x + 0.56, 0.88, z + 0.46, p, t); s.box(x + 0.1, 0, z, x + 0.46, 0.881, z + 0.56, p, t, false); };
const forklift = (k: Kit) => {
  const s = k.middle(1.1, 2.6, 0.72); if (!s) return; const c = k.flat(k.rng.pick([0xe0a820, 0xd86028, 0x3a8a5a])), d = k.flat(DARK);
  s.box(0.05, 0.2, 0, 1.05, 0.85, 1.5, c); for (const z of [0.1, 1.05]) s.box(0, 0, z, 1.1, 0.4, z + 0.4, d); s.box(0.3, 0.85, 0.35, 0.8, 1.15, 0.55, d, undefined, false); for (const [x, z] of [[0.08, 0.1], [0.96, 0.1], [0.08, 1.35], [0.96, 1.35]]) s.box(x, 0.85, z, x + 0.06, 1.95, z + 0.06, d, undefined, false); s.box(0.05, 1.95, 0.05, 1.05, 2, 1.45, c, undefined, false);
  for (const x of [0.2, 0.8]) { s.box(x, 0.05, 1.55, x + 0.1, 2.2, 1.65, d); s.box(x, 0.06, 1.65, x + 0.1, 0.11, 2.6, k.flat(STEEL)); }
};
const bench = (k: Kit, w = 1.9) => {
  const s = k.against(w, 0.7, 0.95, k.d < 3.4 ? 0.05 : 0.8); if (!s) return; s.box(0, 0.82, 0, w, 0.9, 0.7, k.paint('wood')); for (const x of [0.04, w - 0.12]) s.box(x, 0, 0.05, x + 0.08, 0.82, 0.65, k.flat(STEEL)); s.box(0.12, 0.25, 0.05, w - 0.12, 0.3, 0.65, k.flat(STEEL), undefined, false);
  s.box(0.2, 0.9, 0.15, 0.65, 1.15, 0.5, k.flat(0xb03028), undefined, false); if (k.rng.chance(0.5)) crt(k, s, w - 0.6, 0.9, 0.1); else s.box(w - 0.7, 0.9, 0.2, w - 0.3, 1.1, 0.5, k.paint('crate', k.rng.pick(CARD)), undefined, false); if (k.rng.chance(0.4)) s.person(w / 2, 1, 'worker', true);
};
/** A lane painted across the floor. */
const lane = (k: Kit) => { const v = k.d / 2, p = k.paint('line', 0xffffff, 1); for (const o of [-0.75, 0.75]) k.box(0.2, 0.021, v + o - 0.05, k.w - 0.2, 0.04, v + o + 0.05, p); };
const bay = (k: Kit) => { const s = k.middle(2.4, 1.9, 0.6); if (!s) return; const p = k.paint('hazard', 0xffffff, 0.6); for (const z of [0, 1.8]) s.box(0, 0.021, z, 2.4, 0.045, z + 0.1, p, p, false); for (const x of [0, 2.3]) s.box(x, 0.021, 0.1, x + 0.1, 0.045, 1.8, p, p, false); pallet(k, part(s, 0.18, 0.4, 0.95, 1.1)); if (k.rng.chance(0.7)) pallet(k, part(s, 1.27, 0.4, 0.95, 1.1)); };
const WAREHOUSES: Decorator[] = [
  k => { // Rows of racking, one way or the other.
    lane(k); if (k.rng.chance(0.5)) spread(k, 2.6, 0.9, 1, 1.5, s => rack(k, s), 4); else spread(k, 0.9, 2.6, 1.4, 0.9, s => rack(k, part(s, 0, 0, 2.6, 0.9, 1)), 4); bay(k); bench(k);
  },
  k => { bay(k); if (k.w > 7) forklift(k); spread(k, 1, 1.15, 0.7, 0.9, s => { if (k.rng.chance(0.8)) pallet(k, s); }, 11); bench(k); }, // Goods straight on the floor.
  k => { // Packing: a roller conveyor with benches round it.
    const L = Math.min(6, k.w - 2.6), c = centre(k, L, 0.8); if (c) { c.box(0, 0.62, 0, L, 0.7, 0.8, k.paint('awning', 0x9a9ea4, 0.5)); for (const z of [-0.02, 0.78]) c.box(0, 0.7, z, L, 0.76, z + 0.04, k.flat(0x2a5a8a), undefined, false); for (let x = 0.1; x < L; x += (L - 0.28) / 2) c.box(x, 0, 0.1, x + 0.08, 0.62, 0.7, k.flat(STEEL)); for (let x = 0.4; x < L - 0.5; x += k.rng.range(0.8, 1.6)) c.box(x, 0.7, 0.15, x + 0.45, 0.7 + k.rng.range(0.2, 0.4), 0.65, k.paint('crate', k.rng.pick(CARD)), undefined, false); c.person(L * 0.3, 1.2, 'worker', true); if (L > 3) c.person(L * 0.7, 1.2, 'worker', true); }
    bench(k); bench(k, 2.4); for (let i = 0; i < 3; i++) { const s = k.against(2, 0.7, 2, 0.8); if (s) rack(k, s); } bay(k);
  },
  k => { // Drums and machinery.
    const c = k.rng.pick([0x5a8ac0, 0xc85a40, 0x60a070, 0xd0b040]); spread(k, 1.3, 1.3, 1, 1.1, s => { pallet0(k, s); for (const [x, z] of [[0.06, 0.06], [0.68, 0.06], [0.06, 0.68], [0.68, 0.68]]) if (k.rng.chance(0.8)) drum(k, s, x, z, k.rng.chance(0.85) ? c : 0xb0b0b0); }, 5);
    const t = k.against(1.8, 1.3, 2.3, 0.6); if (t) { t.box(0, 0.3, 0, 1.8, 2.2, 1.3, k.paint('metal', 0xd8dce0, 1.5)); for (const x of [0.1, 1.5]) t.box(x, 0, 0.1, x + 0.2, 0.3, 1.2, k.flat(DARK)); t.box(0.8, 2.2, 0.55, 1, k.ceil, 0.75, k.flat(STEEL), undefined, false); t.face(0.6, 1, 1.2, 1.35, 1.31, k.paint('hazard')); } bench(k); if (k.w > 7) forklift(k);
  },
  k => { // Half forgotten, with somebody camping in it.
    const s = k.middle(3, 2.6, 0.6); if (s) { s.box(0, 0.021, 0, 3, 0.045, 2.6, k.paint('cloth', 0x7a4a3a, 1.5), undefined, false); sofa(k, part(s, 0.5, 0, 1.9, 0.85), 0x5a6048); s.box(0.9, 0, 1.2, 1.9, 0.4, 1.8, k.paint('crate', 0xffffff)); s.box(1.2, 0.4, 1.35, 1.6, 0.5, 1.6, k.flat(0x7a9a68), undefined, false); chair(k, s, 0.2, 1.9, 2, 0x8a3a30); if (k.rng.chance(0.6)) s.person(2.6, 1.6, 'worker'); }
    boxes(k, 5); k.rows(1.1, 1.1, 1.3, 1.3, p => { if (k.rng.chance(0.45)) pallet(k, p); }, 8); const d = k.against(1.2, 0.6, 1); if (d) { drum(k, d, 0, 0, 0xa06040); drum(k, d, 0.62, 0, 0x6a7a80); } bench(k);
  },
];
const pallet0 = (k: Kit, s: Spot) => s.box(0, 0, 0, s.w, 0.1, s.d, k.paint('hazard', 0xffffff, 0.6), k.flat(0x50545a));
const warehouse: Decorator = k => {
  lamps(k, 3.8, 4.5, 1.2, 0.25, 0xfff0d0); for (let u = 1.6; u < k.w - 0.5; u += 3.8) k.box(u, k.ceil - 0.22, 0, u + 0.14, k.ceil - 0.01, k.d, k.flat(0x6a4038)); k.box(0, k.ceil - 0.36, k.d * 0.22, k.w, k.ceil - 0.26, k.d * 0.22 + 0.1, k.flat(0xa83a2a)); if (k.bare) return;
  k.rng.pick([...WAREHOUSES, ...WAREHOUSES.slice(0, 4)])(k); if (k.w > 9) { const s = k.against(2.4, 0.8, 2.1, 0.9); if (s) rack(k, s, 3, 0.7); } cabinet(k, 0x7a8a80);
  const e = k.against(0.24, 0.2, 1.3, 0.3); if (e) { e.box(0.02, 0.6, 0.02, 0.22, 1.15, 0.18, k.flat(0xc82820)); e.face(0, 1.3, 0.24, 1.6, 0.02, k.flat(0xc82820)); } mount(k, 0.9, 1.1, 1.8, 'cork'); clock(k);
};

// Stockrooms. What is kept there follows from the shop in front.
/** Space to leave in front of things. A shallow stockroom relies on its walkway instead. */
const room = (k: Kit) => (k.d < 3.4 ? 0.05 : 0.7);
const shelving = (k: Kit, tones: number[], w = k.rng.pick([1.2, 1.6, 2])) => { const s = k.against(w, 0.5, 2, room(k)); if (s) rack(k, s, k.rng.int(3, 4), 0.85, tones, 0x74787c, 0x9a9ea2); };
const wares = (k: Kit, color = 0xffffff, w = 1.5) => { const s = k.against(w, 0.4, 2, room(k)); if (!s) return; s.box(0, 0, 0, w, 1.95, 0.38, k.flat(0x6a6e72)); s.face(0.04, 0.06, w - 0.04, 1.9, 0.39, k.paint('shelf', color, 1)); };
const stack = (k: Kit, n: number, w: number, h: number, high: number, p: ReturnType<Kit['paint']>, top = p) => { for (let i = 0; i < n; i++) { const s = k.against(w, w, 1.2, 0.3); if (!s) return; for (let j = k.rng.int(1, high), y = 0; j > 0; j--, y += h) s.box(0, y, 0, w, y + h - 0.02, w, p, top); } };
const drums = (k: Kit, n: number, color: number) => { for (let i = 0; i < n; i++) { const s = k.against(0.56, 0.56, 0.9, 0.2); if (s) drum(k, s, 0, 0, color); } };
const STOCK: Partial<Record<BizKind, Decorator>> = {
  bar: k => { drums(k, 4, 0xe0e4e8); stack(k, 3, 0.45, 0.32, 4, k.paint('crate', 0xc85a40)); wares(k, 0xc8a070); },
  diner: k => { for (let i = 0; i < 2; i++) { const s = k.against(1.1, 0.75, 2, room(k)); if (s) { s.box(0, 0, 0, 1.1, 1.95, 0.72, k.flat(0xd8dce0)); s.face(0.05, 0.08, 0.54, 1.88, 0.73, k.flat(0xc0c6cc)); s.face(0.56, 0.08, 1.05, 1.88, 0.73, k.flat(0xc0c6cc)); s.face(0.47, 0.9, 0.5, 1.3, 0.735, k.flat(DARK)); s.face(0.6, 0.9, 0.63, 1.3, 0.735, k.flat(DARK)); } } stack(k, 3, 0.6, 0.2, 5, k.paint('cloth', 0xe0d0a8)); wares(k); },
  garden: k => { stack(k, 4, 0.7, 0.18, 5, k.paint('cloth', 0x8a9a58)); for (let i = 0; i < 4; i++) plant(k, k.rng.range(0.6, 1.3)); drums(k, 1, 0x60a070); },
  print: k => { stack(k, 4, 0.5, 0.26, 4, k.flat(0xf0ece0), k.flat(0xffffff)); drums(k, 2, 0x5a8ac0); mount(k, 1.1, 1, 1.9, 'board', 0xf0e4c0); },
  laundry: k => { drums(k, 3, 0x80c0e0); for (let i = 0; i < 3; i++) { const s = k.against(0.8, 0.6, 0.9, 0.3); if (s) { s.box(0, 0.12, 0, 0.8, 0.8, 0.6, k.paint('cloth', 0xd8d0b8)); s.box(0.08, 0.8, 0.06, 0.72, 0.95, 0.54, k.paint('cloth', k.rng.pick([0xffffff, 0xa0b8d8, 0xd8a0a0])), undefined, false); } } },
  pawn: k => { wares(k, 0xe0c890, 2); wares(k, 0xffffff, 1.2); const s = k.against(1.6, 0.6, 0.9, room(k)); if (s) { s.box(0, 0, 0, 1.6, 0.75, 0.55, k.paint('wood')); tv(k, s, 0.75); } safe(k); },
  garage: k => { stack(k, 4, 0.66, 0.2, 6, k.flat(0x242426), k.flat(0x141416)); const s = k.against(0.9, 0.5, 1.2, room(k)); if (s) { s.box(0, 0, 0, 0.9, 1.15, 0.48, k.flat(0xb02820)); s.face(0.04, 0.08, 0.86, 1.1, 0.49, k.paint('drawers', 0xe05040)); } drums(k, 2, 0x505860); bench(k, 1.6); },
  phones: k => { wares(k, 0xc0d0e8, 1.8); stack(k, 3, 0.4, 0.22, 5, k.flat(0xe8ecf0)); bench(k, 1.6); },
  video: k => { wares(k, 0xffffff, 2); wares(k, 0xc8c8e0, 1.6); const s = k.against(1.2, 0.6, 1.4, room(k)); if (s) { s.box(0, 0, 0, 1.2, 0.8, 0.55, k.flat(0x5a5e64)); tv(k, s, 0.8); } },
  barber: k => { wares(k, 0xd8e8f0, 1.2); stack(k, 2, 0.45, 0.2, 4, k.paint('cloth', 0xf0f0f0)); },
};
const safe = (k: Kit) => { const s = k.against(0.65, 0.6, 0.95, room(k)); if (!s) return; s.box(0, 0, 0, 0.65, 0.9, 0.6, k.flat(0x3a4048)); s.face(0.05, 0.06, 0.6, 0.84, 0.61, k.flat(0x525a64)); s.face(0.25, 0.4, 0.38, 0.53, 0.62, k.flat(0xd0d4d8)); };
const stock: Decorator = k => {
  lamps(k, 4.5, 5, 0.3, 1, 0xfff0d0); k.box(0, k.ceil - 0.24, k.d * 0.7, k.w, k.ceil - 0.14, k.d * 0.7 + 0.1, k.flat(0x8a8c90)); if (k.bare) return; walkway(k); const biz = k.plan.lot.biz;
  if (biz) STOCK[biz]?.(k); const tones = [k.rng.pick(CARD), k.rng.pick(CARD), k.rng.pick([0xe0a088, 0xa8c0d8, 0xe8e8e0])]; for (let i = 0; i < Math.max(1, Math.min(3, Math.floor(k.w / 3.5))); i++) shelving(k, tones);
  // The back office: a desk in the corner with the paperwork.
  const busy = k.rng.chance(0.35), o = k.against(1.2, 1.35, 0.75, 0.1); if (o) station(k, o, 0xc8b090, 0x5a4a40, busy); if (k.rng.chance(0.5)) safe(k); if (k.rng.chance(0.6)) cabinet(k);
  boxes(k, 3); mount(k, 0.9, 1, 1.75, 'cork'); clock(k);
};

const vault: Decorator = k => {
  lamps(k, 2.6, 4, 1, 0.3, 0xf8fcff); const brass = k.rng.pick([0xe0c078, 0xd8dce0, 0xc89868]), steel = k.flat(0x8a9098);
  // The great door, standing open against the wall.
  const d = k.against(1.7, 0.34, 2.3, 0.5); if (d) { const p = k.flat(0x9aa0a8); d.box(0.3, 0.1, 0, 1.4, 2.3, 0.26, p); d.box(0, 0.45, 0.01, 1.7, 1.95, 0.25, p); d.face(0.45, 0.55, 1.25, 1.85, 0.27, k.flat(0xb8bec4)); d.box(0.81, 0.85, 0.27, 0.89, 1.55, 0.34, k.flat(brass), undefined, false); d.box(0.5, 1.16, 0.27, 1.2, 1.24, 0.34, k.flat(brass), undefined, false); for (const y of [0.7, 1.15, 1.6]) d.box(1.7, y, 0.08, 1.78, y + 0.1, 0.18, steel, undefined, false); }
  for (let i = 0; i < 6; i++) { const w = k.rng.pick([1, 1.4]), s = k.against(w, 0.45, 2.1, 0.6); if (!s) continue; s.box(0, 0, 0, w, 2.1, 0.44, steel); s.face(0.03, 0.05, w - 0.03, 2.05, 0.45, k.paint('deposit', brass)); if (k.rng.chance(0.5)) { const x = 0.03 + (w - 0.06) * 0.25 * k.rng.int(0, 3), y = 0.05 + 0.25 * k.rng.int(2, 6); s.box(x, y, 0.45, x + (w - 0.06) / 4, y + 0.2, 0.68, k.flat(brass), k.flat(0x2a2a2c), false); } }
  // Money on a trolley, or gold for the lucky ones.
  const t = k.against(1, 0.6, 0.9, 0.4) ?? k.middle(1, 0.6, 0.4); if (t) { const gold = k.rng.chance(0.4), n = gold ? 3 : 4; t.box(0, 0.5, 0, 1, 0.56, 0.6, steel); t.box(0, 0.12, 0, 1, 0.18, 0.6, steel, undefined, false); for (const x of [0, 0.95]) t.box(x, 0, 0.02, x + 0.05, 0.9, 0.08, k.flat(DARK), undefined, false); for (let i = 0; i < n; i++) { const x = 0.08 + (i * 0.86) / n; t.box(x, 0.56, 0.12, x + 0.18, 0.56 + k.rng.range(0.08, 0.3), 0.5, gold ? k.flat(0xf0c040, 1) : k.flat(k.rng.pick([0x8aa878, 0x7a9a68]), 1), undefined, false); } }
  if (k.w > 6) { const v = k.against(1, 0.55, 0.8, 0.5); if (v) { v.box(0, 0.72, 0, 1, 0.78, 0.55, k.paint('wood', 0xa87858)); for (const x of [0.04, 0.9]) v.box(x, 0, 0.05, x + 0.06, 0.72, 0.5, k.flat(DARK)); v.box(0.3, 0.78, 0.12, 0.7, 0.9, 0.4, k.flat(brass), undefined, false); } }
  const cam = k.against(0.2, 0.04, 2); cam?.box(0, k.ceil - 0.35, 0, 0.2, k.ceil - 0.22, 0.32, k.flat(0xe0e0e0), undefined, false); clock(k);
};

export const WORK: Partial<Record<RoomKind, Decorator>> = {
  office: k => {
    lamps(k, 3.8, 3.8, 1.2, 0.3); const t = tenant(k), [lay, looks] = t.pick(TENANTS.flatMap(x => Array<typeof x>(x[2]).fill(x))), look = t.pick(looks); carpet(k, look.floor); if (k.bare) return;
    lay(k, look); const extras = k.rng.shuffle([cooler, copier, cabinet, cabinet, plant, plant, clock, (q: Kit) => picture(q), (q: Kit) => mount(q, 1.4, 1, 1.9, 'cork'), (q: Kit) => mount(q, 1.6, 0.95, 1.95, 'board')]); for (const add of extras.slice(0, Math.min(6, 3 + Math.floor((k.w * k.d) / 25)))) add(k);
  },
  executive, meeting, breakroom, warehouse, stock, vault,
};
