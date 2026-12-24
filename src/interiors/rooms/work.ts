import { Rng, hashSeed } from '../../core/rng';
import * as M from '../../render/models';
import { BAY_H, WALL, type BizKind } from '../../world/city';
import { arcade } from './props';
import { BOX_D, BOX_W, boxLimit, cashboxes, firmFloors, strongboxes, type RoomKind, TRAY } from '../../world/interior';
import type { Decorator, Kit, Side, Skin, Spot } from '../kit';

/** Offices, warehouses, stockrooms and the rooms behind shops. */
const TILED: Skin['ceil'] = { tex: 'sidewalk', color: 0xffffff, scale: 1.2 }, TIN: Skin['ceil'] = { tex: 'metal', color: 0x8a8c8c, scale: 3 };
/** Wall colours of an office and its meeting room, which match because the lists are the same length. */
const PAINTS = [0xe4e8ec, 0xf4ecd8, 0xc8d8d0, 0xdcccc0];
export const WORK_SKINS: Partial<Record<RoomKind, Skin | Skin[]>> = {
  office: PAINTS.map(color => ({ wall: { tex: 'plaster', color }, floor: { tex: 'fabric', color: 0x6a7480, scale: 1.5 }, ceil: TILED, glow: 1 })),
  manager: PAINTS.map(color => ({ wall: { tex: 'plaster', color }, floor: { tex: 'fabric', color: 0x46505e, scale: 1.5 }, ceil: TILED, glow: 0.95 })),
  meeting: PAINTS.map(color => ({ wall: { tex: 'plaster', color }, floor: { tex: 'fabric', color: 0x50606c, scale: 1.5 }, ceil: TILED, glow: 0.95 })),
  executive: [{ wall: { tex: 'wood', color: 0xc09878, scale: 3 }, floor: { tex: 'fabric', color: 0x5a3a34, scale: 1.5 }, glow: 0.85 }, { wall: { tex: 'plaster', color: 0xb8c8b8 }, floor: { tex: 'wood', color: 0xb89878 }, glow: 0.9 }],
  breakroom: [0xe8e4c8, 0xc0d8d8, 0xe8c8b0].map(color => ({ wall: { tex: 'plaster', color }, floor: { tex: 'tiles', scale: 2 }, ceil: TILED, glow: 0.95 })),
  warehouse: [{ wall: { tex: 'metal', color: 0xb8bcb8, scale: 3 }, floor: { tex: 'sidewalk', color: 0xb0b0b0 }, ceil: TIN, glow: 0.7 }, { wall: { tex: 'brick', color: 0xd8b8a8, scale: 2 }, floor: { tex: 'sidewalk', color: 0xb8b0a8 }, ceil: TIN, glow: 0.75 }],
  stock: [{ wall: { tex: 'plaster', color: 0xb8b0a0 }, floor: { tex: 'sidewalk', color: 0xb8b4ac }, glow: 0.7 }, { wall: { tex: 'brick', color: 0xc8c0b8, scale: 2 }, floor: { tex: 'sidewalk', color: 0xb0aca8 }, glow: 0.75 }],
  vault: { wall: { tex: 'panel', color: 0xd0d8e4, scale: 1.4 }, floor: { tex: 'tiles', color: 0xb0b4bc, scale: 2 }, glow: 0.9 },
};

/** Quarter turns, seen from above. 0 faces the same way as the spot it sits in, 2 faces back at it. */
type Turn = 0 | 1 | 2 | 3;
const CARD = [0xd8c0a0, 0xffffff, 0xc8b090, 0xb0c0c8, 0xe0c8b0], STEEL = 0x8a8c90, CHROME = 0xc4c8cc, DARK = 0x2a2c30, BEIGE = 0xd8d4c4;

/** Part of a spot, optionally turned, so one piece of furniture can be used facing any way. */
const part = (s: Spot, x: number, z: number, w: number, d: number, turn: Turn = 0): Spot => {
  const at = (a: number, b: number): [number, number] => (turn === 0 ? [x + a, z + b] : turn === 2 ? [x + w - a, z + d - b] : turn === 1 ? [x + b, z + w - a] : [x + d - b, z + a]);
  const box: Spot['box'] = (x0, y0, z0, x1, y1, z1, side, top, solid) => { const [a, b] = at(x0, z0), [c, e] = at(x1, z1); s.box(Math.min(a, c), y0, Math.min(b, e), Math.max(a, c), y1, Math.max(b, e), side, top, solid); };
  const [ox, oz] = at(0, 0);
  return {
    w, d, box, at: (a, b) => s.at(...at(a, b)), art: s.art.at(ox, 0, oz, [0, Math.PI / 2, Math.PI, -Math.PI / 2][turn]),
    solid: (x0, y0, z0, x1, y1, z1) => { const [a, b] = at(x0, z0), [c, e] = at(x1, z1); s.solid(Math.min(a, c), y0, Math.min(b, e), Math.max(a, c), y1, Math.max(b, e)); },
    // A spot can only draw a face toward the room, so a turned one becomes a very thin box.
    face: (x0, y0, x1, y1, f, p) => { if (turn) box(x0, y0, f - 0.008, x1, y1, f + 0.004, p, p, false); else s.face(x + x0, y0, x + x1, y1, z + f, p); },
    car: (a, b, y, kind, color, stage, len) => { const [p, q] = at(a, b); s.car(p, q, y, kind, color, stage, len); },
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
const tenant = (k: Kit) => { const l = k.plan.lot; return new Rng(hashSeed(`${k.plan.units.get(k.room.place)?.with ?? k.room.place}:${l.x0.toFixed(2)}:${l.z0.toFixed(2)}`)); };
/** Keeps a way through from every door to a lane down the middle, for rooms that people cut across. */
const walkway = (k: Kit, wide = 0.8) => {
  const r = k.room, h = wide / 2, m = k.d / 2, us: number[] = [];
  for (const o of k.level.openings) { const u = o.u - r.u0, v = o.v - r.v0; if (!o.type || o.along !== 'u' || u < 0 || u > k.w || (Math.abs(v) > 0.2 && Math.abs(v - k.d) > 0.2)) continue; us.push(u); k.claim(u - h, Math.min(v, m), u + h, Math.max(v, m)); }
  if (us.length) k.claim(Math.min(...us) - h, m - h, Math.max(...us) + h, m + h);
};
/** Room to get through each door and each way into the next suite. */
const clearWays = (k: Kit, deep = 1.3) => {
  const r = k.room;
  for (const o of k.level.openings) {
    const u = o.u - r.u0, v = o.v - r.v0, h = o.w / 2;
    if (o.along === 'u' && u > 0 && u < k.w) { if (Math.abs(v) < 0.2) k.claim(u - h, 0, u + h, deep); else if (Math.abs(v - k.d) < 0.2) k.claim(u - h, k.d - deep, u + h, k.d); }
    else if (!o.type && o.along === 'v' && v > 0 && v < k.d) { if (Math.abs(u) < 0.2) k.claim(0, v - h, 0.8, v + h); else if (Math.abs(u - k.w) < 0.2) k.claim(k.w - 0.8, v - h, k.w, v + h); }
  }
};
const quota = (k: Kit, chance: number, max: number) => () => max > 0 && k.rng.chance(chance) && max-- > 0;
const lamps = (k: Kit, du: number, dv: number, w: number, d: number, color = 0xf0f8ff) => { const nu = Math.max(1, Math.round(k.w / du)), nv = Math.max(1, Math.round(k.d / dv)); for (let a = 0; a < nu; a++) for (let b = 0; b < nv; b++) k.lamp(((a + 0.5) * k.w) / nu, ((b + 0.5) * k.d) / nv, w, d, color); };
const carpet = (k: Kit, color: number, scale = 1.5) => k.box(0, 0.021, 0, k.w, 0.045, k.d, k.paint('cloth', color, scale, k.glow * 0.9));

// Furniture. Each takes the spot it stands in; the front is the side facing the room.
const chair = (k: Kit, s: Spot, x: number, z: number, turn: Turn, color: number) => { const q = part(s, x, z, 0.46, 0.46, turn); M.officeChair(q.art, color); q.solid(0, 0, 0, 0.46, 0.5, 0.46); };
/** The same chair with somebody working in it. */
const taken = (k: Kit, s: Spot, x: number, z: number, turn: Turn, color: number) => { chair(k, s, x, z, turn, color); part(s, x, z, 0.46, 0.46, turn).sitter(0.23, 0.22, 'worker', 0, 1, 0.5); };
const GLOWS = [0x5ab0d8, 0xffffff, 0x60d080, 0xa0b8e8];
const crt = (k: Kit, s: Spot, x: number, y: number, z: number, color = k.rng.pick(GLOWS)) => { M.crt(s.art, x, y, z, k.paint('screen', k.rng.chance(0.85) ? color : 0x30363c, undefined, 1), BEIGE); if (!k.lite) M.keyboard(s.art, x, y, z + 0.4); };
const lcd = (k: Kit, s: Spot, x: number, y: number, z: number) => { M.lcd(s.art, x, y, z + 0.08, k.paint('screen', k.rng.pick(GLOWS), undefined, 1)); if (!k.lite) M.keyboard(s.art, x + 0.05, y, z + 0.36); };
const phone = (k: Kit, s: Spot, x: number, y: number, z: number) => M.phone(s.art, x, y, z, k.rng.pick([0x2a2a2e, 0xb8b0a0, 0x8a2a28]));
const paper = (k: Kit, s: Spot, x: number, y: number, z: number) => M.papers(s.art, x, y, z, k.rng.range(0.02, 0.14), k.rng.range(-0.15, 0.15));
/** A desk 0.7 deep with its worker or chair in front: 1.35 deep in all. */
const station = (k: Kit, s: Spot, wood: number, seat: number, busy: boolean, flat = false) => {
  const w = s.w, x = w / 2 - 0.21 + k.rng.range(-0.15, 0.15);
  s.box(0, 0.68, 0, w, 0.74, 0.7, k.paint('wood', wood)); M.drawers(s.art.at(0.04, 0, 0.05), 0.38, 0.69, 0.58, k.paint('steel', 0xa8acb0), 1, 3, 0x3a3c40, 0.03); s.solid(0.04, 0, 0.05, 0.42, 0.68, 0.64); s.art.block(w - 0.08, 0, 0.05, w - 0.03, 0.68, 0.65, k.flat(STEEL)); if (k.rng.chance(0.4)) M.mug(s.art, w - 0.2, 0.74, 0.55, k.rng.pick([0xc04030, 0xe8e4d8, 0x3a5a8a]));
  (flat ? lcd : crt)(k, s, x, 0.74, 0.08); if (k.rng.chance(0.6)) (k.rng.chance(0.5) ? phone : paper)(k, s, k.rng.chance(0.5) ? 0.08 : w - 0.32, 0.74, 0.25);
  if (busy) taken(k, s, w / 2 - 0.23, 0.72, 2, seat); else chair(k, s, w / 2 - 0.23 + k.rng.range(-0.12, 0.12), 0.8, 2, seat);
};
const cabinet = (k: Kit, color = k.rng.pick([0xb8bcb8, 0x9aa49a, 0xc8c0a8])) => { if (k.full) return; const n = k.rng.int(1, 3), s = k.against(n * 0.5, 0.55, 1.3, k.d < 3.4 ? 0.05 : 0.6) ?? k.against(0.5, 0.55, 1.3, 0.5); if (!s) return; M.drawers(s.art, s.w, 1.3, 0.54, k.paint('steel', color), Math.round(s.w / 0.5), 4, 0x3a3c40, 0.03); s.solid(0, 0, 0, s.w, 1.3, 0.55); if (k.rng.chance(0.4)) M.carton(s.art, 0.06, 1.3, 0.08, 0.44, 1.55, 0.42, k.rng.pick(CARD), k.rng.chance(0.4)); };
const cooler = (k: Kit) => { const s = k.against(0.36, 0.42, 1.4, 0.5); if (!s) return; M.waterCooler(s.art); s.solid(0, 0, 0, 0.36, 1.2, 0.36); };
const copier = (k: Kit) => { const s = k.against(1, 0.65, 1.1, 0.7); if (!s) return; M.copier(s.art.at(0.2, 0, 0)); s.solid(0.1, 0, 0, 1, 1, 0.62); };
const plant = (k: Kit, h = k.rng.range(0.9, 1.7)) => { if (k.full) return; const s = k.against(0.5, 0.5, h); if (!s) return; M.plant(s.art, 0.25, 0.25, h, k.rng.pick([0xa8583a, 0xe8e4d8, 0x3a3c40]), k.rnd); s.solid(0.08, 0, 0.08, 0.42, 0.9, 0.42); };
const books = (k: Kit, w = 1.2, color = 0xffffff) => { if (k.full) return; const s = k.against(w, 0.34, 1.95, 0.5); if (!s) return; M.bookcase(s.art, w, 1.95, k.paint('wood', color), k.rnd); s.solid(0, 0, 0, w, 1.95, 0.32); };
const server = (k: Kit) => { const s = k.against(0.7, 0.8, 2, 0.6); if (!s) return; M.serverRack(s.art, 0, 0.7, 0.78, 1.95, k.rnd); s.solid(0, 0, 0, 0.7, 1.95, 0.8); };
const clock = (k: Kit) => { const s = k.against(0.34, 0.04, 2); if (s) M.clock(s.art, 0.17, 2.17, 0.17); };
const picture = (k: Kit, side?: Side) => { if (k.full) return; const w = k.rng.range(0.6, 1.3), s = k.against(w, 0.04, 2, 0, side && [side]); if (!s) return; const h = k.rng.range(0.6, 0.9), y = 1.25, bg = k.rng.pick([0x7aa0c8, 0xe89a6a, 0xe8d8b0, 0x8ab094, 0xd07a7a]); M.picture(s.art, 0, y, w, h, k.paint('wood', k.rng.pick([0x5a4030, 0x8a6a48, 0x2a2a2c])), k.paint('art', bg)); };
const boxes = (k: Kit, n: number) => { for (let i = 0; i < n && !k.full; i++) { const w = k.rng.range(0.45, 0.8), s = k.against(w, w, 0.8, 0.2); if (!s) return; let y = 0; for (let j = k.rng.int(1, 3); j > 0 && y < 1.2; j--) { const h = k.rng.range(0.3, 0.5), g = y ? k.rng.range(0, 0.12) : 0; M.carton(s.art, g, y, g / 2, w - g / 2, y + h, w - g, k.rng.pick(CARD), j === 1 && k.rng.chance(0.3)); y += h; } s.solid(0, 0, 0, w, y, w); } };
const sofa = (_k: Kit, s: Spot, color: number) => { M.sofa(s.art, s.w, 0.85, color); s.solid(0, 0, 0, s.w, 0.75, 0.85); };
const vending = (k: Kit) => { const s = k.against(0.95, 0.8, 1.9, 0.7); if (!s) return; M.vending(s.art, k.rng.pick([0xb03028, 0x2a5a9a, 0x2a7a4a, 0x34343a]), k.rng.chance(0.5) ? k.paint('shelf', 0xffffff, undefined, 1) : null); s.solid(0, 0, 0, 0.95, 1.88, 0.8); };
const tv = (k: Kit, s: Spot, y: number) => M.tubeTv(s.art, 0.1, y, 0.03, 0.75, k.paint('art', k.rng.pick([0x7ab0d0, 0xd8a070, 0x90c090]), undefined, 1));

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
  if (table) { M.table(table.art, 2.2, 1.1, 0.75, k.paint('wood', l.wood)); table.solid(0, 0, 0, 2.2, 0.75, 1.1); for (let i = 0; i < 3; i++) paper(k, table, 0.2 + i * 0.7, 0.75, 0.3 + k.rng.next() * 0.4); }
  for (let i = 0; i < Math.min(6, (k.w * k.d) / 11); i++) { const s = k.against(1.5, 1.35, 0.75, 0.2); if (s) station(k, s, l.wood, l.seat, busy()); }
  for (let i = 0; i < 3; i++) books(k, k.rng.pick([0.9, 1.2, 1.6]), l.wood); for (let i = 0; i < 2; i++) cabinet(k);
};
const startup = (k: Kit, l: Look) => {
  const busy = quota(k, 0.4, 4);
  spread(k, 3, 2.8, 1, 0.9, s => {
    s.box(0, 0.68, 0.75, 3, 0.74, 2.05, k.paint('wood', l.wood)); for (const x of [0.1, 2.84]) s.box(x, 0, 0.8, x + 0.06, 0.68, 2, k.flat(0xe8e8e8));
    for (const turn of [0, 2] as const) for (const x of [0, 1.5]) { const q = part(s, x, turn ? 0.05 : 1.4, 1.5, 1.35, turn); (k.rng.chance(0.5) ? lcd : crt)(k, q, 0.5, 0.74, 0.03); if (busy()) taken(k, q, 0.5, 0.72, 2, 0x3a9a9a); else chair(k, q, 0.5, 0.74, 2, k.rng.pick([0xd85a3a, 0x3a9a9a, 0xe0b040])); }
  }, k.w * k.d > 70 ? 3 : 2);
  server(k); for (let i = 0; i < 3; i++) { const s = k.against(0.8, 0.8, 0.5, 0.2); if (s) { const c = k.paint('cloth', k.rng.pick([0xd85a3a, 0x3a9a9a, 0xe0b040, 0x8a5ab0])); s.art.lathe(0.4, 0.4, [[0.3, 0], [0.4, 0.12], [0.38, 0.28], [0.26, 0.48], [0.1, 0.58], [0, 0.56]], c, 11); s.solid(0.05, 0, 0.05, 0.75, 0.4, 0.75); } }
  const a = k.against(0.75, 0.8, 1.9, 0.7); if (a) { M.arcade(a.art, k.rng.pick([0x5a2a8a, 0x1a4a8a, 0x8a2a2a]), 0x183028, 0xffd040, k.rnd); a.solid(0, 0, 0, 0.72, 1.86, 0.75); }
  mount(k, 1.8, 0.95, 2, 'board');
};
const studio = (k: Kit, l: Look) => {
  const busy = quota(k, 0.4, 4), ink = 0x4a7ac0;
  spread(k, 1.6, 1.4, 1, 0.9, (s, i) => {
    if (i === 2) { // A model of somebody's grand plan.
      s.box(0, 0, 0.1, 1.6, 0.8, 1.2, k.paint('wood', l.wood), k.flat(0x8a9a78)); for (let n = 0; n < 5; n++) { const x = 0.12 + (n % 3) * 0.5, z = 0.2 + (n > 2 ? 0.5 : 0); s.box(x, 0.8, z, x + 0.3, 0.8 + k.rng.range(0.1, 0.55), z + 0.32, k.flat(0xf4f0e8), undefined, false); } return;
    }
    for (const x of [0.05, 1.49]) s.box(x, 0, 0.15, x + 0.06, 0.9, 0.7, k.flat(DARK)); s.box(0, 0.9, 0, 1.6, 0.96, 0.8, k.paint('wood', l.wood), k.paint('board', k.rng.pick([ink, 0xffffff, 0xf0e4c0]))); s.box(0.05, 0.96, 0.02, 0.1, 1.4, 0.08, k.flat(DARK), undefined, false); s.box(0.05, 1.38, 0.02, 0.4, 1.44, 0.12, k.flat(0xfff0c0, 1), undefined, false);
    if (busy()) s.person(0.8, 1.1, 'worker', true); else { M.stool(s.art, 0.8, 1.09, 0.7, l.seat); s.solid(0.62, 0, 0.92, 0.98, 0.7, 1.26); }
  }, 6);
  const c = k.against(1.3, 0.8, 0.9, 0.7); if (c) { M.drawers(c.art, 1.3, 0.9, 0.78, k.paint('wood', l.wood), 1, 6, 0x3a3c40); c.solid(0, 0, 0, 1.3, 0.9, 0.8); }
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

/** A floor that is one firm's: the same colours on every floor of the building, cubicles in rows, and a reception desk inside the first of the double doors. */
const corporate = (k: Kit) => {
  const l = k.plan.lot, look = new Rng(hashSeed(`firm:${l.x0.toFixed(2)}:${l.z0.toFixed(2)}`)).pick(TENANTS[0][1]); carpet(k, look.floor); if (k.bare) return;
  clearWays(k, 1.1);
  if (k.room.u0 < WALL + 0.1) {
    const s = k.against(2.2, 1.5, 1.1, 0.4, ['left']);
    if (s) { s.box(0, 0, 0.75, 2.2, 1.05, 1.25, k.paint('wood', look.wood)); s.box(0, 1.05, 0.7, 2.2, 1.1, 1.35, k.flat(DARK)); lcd(k, part(s, 0, 0, 2.2, 0.7, 0), 0.8, 0.75, 0.2); s.box(0.6, 0.68, 0.2, 1.7, 0.74, 0.75, k.paint('wood', look.wood)); if (k.rng.chance(0.7)) taken(k, s, 0.87, 0, 0, look.seat); else chair(k, s, 0.87, 0, 0, look.seat); }
  }
  // Cubicles go wherever the ways in and across leave room for them: back to back where the floor is deep enough, with an aisle between rows.
  const busy = quota(k, 0.35, 4), C = 1.65, felt = k.paint('cloth', look.seat);
  for (let v = 0.5, placed = 0, left = Math.max(2, Math.min(4, Math.floor((k.w * k.d) / 7))); left > 0 && v + 1.35 <= k.d - 0.4 && !(placed > 1 && k.lite);) {
    const D = v + 2.7 <= k.d - 0.4 ? 2.7 : 1.35; let any = false;
    for (let u = 0.15; left > 0 && u + C <= k.w - 0.15; u += 0.1) {
      if (!k.free(u, v, u + C, v + D)) continue;
      k.claim(u, v, u + C, v + D); left -= D > 2 ? 2 : 1; placed++; any = true; const s = k.frame('back', u, k.d - v - D, C, D), mid = D > 2 ? 1.32 : 0;
      s.box(0, 0, mid, C, 1.35, mid + 0.06, felt); for (const x of [0, C - 0.05]) s.box(x, 0, D > 2 ? 0.35 : 0, x + 0.05, 1.35, D > 2 ? 2.35 : 1.1, felt);
      if (D > 2) { cubicle(k, part(s, 0.05, 1.38, C - 0.1, 1.32), look, busy()); cubicle(k, part(s, 0.05, 0, C - 0.1, 1.32, 2), look, busy()); } else cubicle(k, part(s, 0.05, 0.06, C - 0.1, 1.29), look, busy());
      u += C - 0.1;
    }
    v += any ? D + 0.85 : 0.2;
  }
  if (!k.lite) for (const add of k.rng.shuffle([cooler, copier, cabinet, plant, plant, clock]).slice(0, 2)) add(k);
};

/** A suite with private rooms off it, or open to the next: desks round the walls, and the middle left clear to walk across. */
const openSuite = (k: Kit) => {
  const t = tenant(k), look = t.pick(t.pick(TENANTS)[1]), busy = quota(k, 0.35, 4); carpet(k, look.floor); if (k.bare) return;
  clearWays(k);
  for (let i = Math.max(2, Math.min(6, Math.floor((k.w * k.d) / 7))); i > 0; i--) { const s = k.against(1.5, 1.35, 0.75, 0.2, k.rng.shuffle<Side>(['left', 'right'])) ?? k.against(1.5, 1.35, 0.75, 0.2, ['front', 'back']); if (s) station(k, s, look.wood, look.seat, busy(), k.rng.chance(0.5)); }
  const extras = k.rng.shuffle([cooler, copier, cabinet, cabinet, plant, plant, clock, (q: Kit) => picture(q), (q: Kit) => mount(q, 1.6, 0.95, 1.95, 'board')]); for (const add of extras.slice(0, 4)) add(k);
};

// Corner offices.
/** The big desk, its owner's chair at the window side and two visitors opposite, on a rug. */
const bossDesk = (k: Kit, s: Spot, wood: number, leather: number, rug: number, modern: boolean) => {
  s.box(0, 0.027, 0, s.w, 0.065, s.d, k.paint('cloth', rug, 1.5), undefined, false);
  const q = part(s, 0.4, 0.85, 2.2, 1); if (modern) { q.box(0, 0.7, 0, 2.2, 0.76, 1, k.flat(0xc8dce0)); for (const x of [0.1, 2.02]) q.box(x, 0, 0.1, x + 0.08, 0.7, 0.9, k.flat(0xd8d8dc)); } else { q.box(0.08, 0, 0.08, 2.12, 0.72, 0.92, k.paint('wood', wood)); q.box(0, 0.72, 0, 2.2, 0.8, 1, k.paint('wood', wood)); }
  const y = modern ? 0.76 : 0.8; lcd(k, q, 0.2, y, 0.3); phone(k, q, 1.75, y, 0.5); paper(k, q, 1.1, y, 0.5);
  if (!modern) M.deskLamp(q.art, 1.5, y, 0.28, 0x3a8a5a, 0xc8a050);
  const b = part(s, 1.2, 1.98, 0.62, 0.6, 2), a = b.art; if (!k.bare && k.rng.chance(0.6)) b.sitter(0.31, 0.32, 'worker', 0, 1, 0.5);
  M.officeChair(a.at(0.08, 0, 0.08), leather, true); a.cushion(0.12, 0.52, 0.02, 0.5, 1.22, 0.13, k.paint('cloth', leather), 0.05, 0, 0.06); b.solid(0.05, 0, 0.05, 0.57, 0.9, 0.6);
  for (const x of [0.75, 1.8]) chair(k, s, x, 0.2, 0, leather);
};
const executive: Decorator = k => {
  lamps(k, 4, 4, 0.45, 0.45, 0xffe8c0); const style = k.rng.int(0, 2), modern = style === 1; if (modern) carpet(k, 0xb8b4b0); else if (style === 2) carpet(k, 0x7a3040); if (k.bare) return;
  const wood = modern ? 0xf0e0c8 : k.rng.pick([0x9a6a48, 0x7a4a34, 0xb08058]), leather = k.rng.pick(modern ? [0x2a2a2e, 0xe8e4dc] : [0x5a2a20, 0x2a3a30, 0x3a2a24]), rug = k.rng.pick(modern ? [0x50545c, 0xd8d0c0] : [0x7a2a2a, 0x2a4a5a, 0x3a5a3a]);
  const s = k.middle(3, 2.7, 0.7) ?? k.middle(3, 2.7, 0.3); if (s) bossDesk(k, s, wood, leather, rug, modern);
  const l = k.middle(2.2, 2.6, 0.5); if (l) { sofa(k, part(l, 0.1, 0, 2, 0.85), leather); l.box(0.5, 0.3, 1.15, 1.7, 0.4, 1.65, modern ? k.flat(0xc8dce0) : k.paint('wood', wood)); l.box(0.9, 0, 1.3, 1.3, 0.3, 1.5, k.flat(DARK)); chair(k, l, 0.3, 1.95, 2, leather); chair(k, l, 1.4, 1.95, 2, leather); }
  // Drinks, on a sideboard with bottles.
  const bar = k.against(1.6, 0.45, 1.2, 0.6); if (bar) { M.drawers(bar.art, 1.6, 0.85, 0.44, k.paint('wood', wood), 3, 2); bar.solid(0, 0, 0, 1.6, 0.85, 0.45); for (let i = 0; i < 4; i++) M.bottle(bar.art, 0.22 + i * 0.14, 0.85, 0.16 + (i % 2) * 0.06, k.rng.pick([0xb87830, 0x3a6a3a, 0xc0d0d0, 0x7a2a20]), 0xe8e0c8, k.rng.range(0.24, 0.33)); for (let i = 0; i < 3; i++) M.mug(bar.art, 0.95 + i * 0.13, 0.85, 0.2, 0xd8e4e8); }
  if (style !== 1) { books(k, 1.8, wood); books(k, 1.4, wood); } else { const t = k.against(1.8, 0.5, 1.6, 0.6); if (t) { t.box(0, 0, 0, 1.8, 0.4, 0.5, k.flat(0xf0ece4)); t.box(0.2, 0.4, 0.1, 1.6, 1.25, 0.18, k.flat(DARK), undefined, false); t.face(0.24, 0.46, 1.56, 1.21, 0.19, k.flat(0x5a90b8, 1)); } }
  if (style === 2) { // Somebody who does not trust the bank.
    const b = k.against(0.75, 0.7, 1.2, 0.7); if (b) { safeBox(k, b, 0.75, 1.15, 0.66, 0x3a4a44); b.box(0.1, 1.15, 0.2, 0.5, 1.27, 0.45, k.flat(0x7a9a68), undefined, false); }
    const f = k.against(1.4, 0.5, 1.3, 0.6); if (f) { f.box(0, 0, 0, 1.4, 0.7, 0.5, k.paint('wood', wood)); f.box(0.02, 0.7, 0.02, 1.38, 1.3, 0.48, k.paint('water', 0x80e0ff, undefined, 1), k.flat(DARK)); for (let i = 0; i < 5; i++) { const x = k.rng.range(0.1, 1.2), y = k.rng.range(0.8, 1.2); f.face(x, y, x + 0.1, y + 0.05, 0.49, k.flat(k.rng.pick([0xff8030, 0xf0e040, 0xf05050]), 1)); } }
  }
  if (k.w * k.d > 80) { const m = k.middle(2, 2, 0.6); if (m) { M.roundTable(m.art, 1, 1, 0.6, 0.76, modern ? k.flat(0xc8dce0) : k.paint('wood', wood)); m.solid(0.5, 0, 0.5, 1.5, 0.76, 1.5); chair(k, m, 0.77, 0, 0, leather); chair(k, m, 0.77, 1.54, 2, leather); chair(k, m, 0, 0.77, 1, leather); chair(k, m, 1.54, 0.77, 3, leather); } }
  for (let i = 0; i < 3; i++) picture(k); for (let i = 0; i < 2; i++) plant(k);
};

/** A manager's room: their back to the window, the desk between them and the door, a chair for whoever is called in. */
const manager: Decorator = k => {
  lamps(k, 3.4, 3, 0.45, 0.45); const t = tenant(k), look = t.pick(t.pick(TENANTS)[1]); carpet(k, look.floor); if (k.bare) return;
  const w = Math.min(1.8, k.w - 0.9), u = (k.w - w) / 2; k.claim(u, 0, u + w, 1.95);
  const s = k.frame('front', u, 0, w, 1.95), top = part(s, 0, 0.65, w, 0.7, 2);
  s.box(0, 0.68, 0.65, w, 0.75, 1.35, k.paint('wood', look.wood)); for (const x of [0.04, w - 0.1]) s.box(x, 0, 0.7, x + 0.06, 0.68, 1.3, k.flat(DARK));
  lcd(k, top, 0.15, 0.75, 0.05); phone(k, s, w - 0.3, 0.75, 0.85); paper(k, s, 0.15, 0.75, 1.05);
  if (k.rng.chance(0.55)) taken(k, s, w / 2 - 0.23, 0.12, 0, look.seat); else chair(k, s, w / 2 - 0.23, 0.12, 0, look.seat);
  chair(k, s, w / 2 - 0.23, 1.45, 2, look.seat);
  if (!k.lite) { books(k, 0.9, look.wood); plant(k); } cabinet(k); picture(k); clock(k);
};
/** A conference room that is wider than it is deep, so the table runs along the windows. */
const boardroom = (k: Kit, wood: number, seat: number) => {
  const L = Math.min(k.w - 1.2, 4), u = (k.w - L) / 2; k.claim(u, 0, u + L, 2.1);
  const s = k.frame('front', u, 0, L, 2.1), n = Math.max(2, Math.min(k.lite ? 3 : 4, Math.floor(L / 0.75)));
  s.box(0.15, 0.68, 0.7, L - 0.15, 0.75, 1.55, k.paint('wood', wood, 1.5)); for (const x of [0.4, L - 0.6]) s.box(x, 0, 1, x + 0.2, 0.68, 1.25, k.flat(DARK)); s.box(L / 2 - 0.1, 0.75, 1.05, L / 2 + 0.1, 0.8, 1.2, k.flat(DARK), undefined, false);
  for (let i = 0; i < n; i++) { const x = ((i + 0.5) * L) / n - 0.23; chair(k, s, x, 0.2, 0, seat); chair(k, s, x, 1.6, 2, seat); }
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
    k.rows(1.7, 1.7, 0.5, 0.7, s => { M.roundTable(s.art, 0.85, 0.85, 0.45, 0.74, k.paint('wood', wood)); s.solid(0.45, 0, 0.45, 1.25, 0.74, 1.25); chair(k, s, 0.62, 0, 0, seat); chair(k, s, 0.62, 1.24, 2, seat); if (k.rng.chance(0.6)) chair(k, s, 0, 0.62, 1, seat); if (k.rng.chance(0.6)) chair(k, s, 1.24, 0.62, 3, seat); if (k.rng.chance(0.5)) paper(k, s, 0.7, 0.74, 0.6); }, 3);
  },
  (k, wood, seat) => { // Soft seats for clients.
    for (let i = 0; i < 3; i++) { const s = k.against(k.rng.pick([1.4, 1.9]), 0.85, 0.7, 0.5); if (s) sofa(k, s, seat); } const t = centre(k, 0.8, 1.4); if (t) { t.box(0, 0.32, 0, 0.8, 0.4, 1.4, k.paint('wood', wood)); t.box(0.25, 0, 0.4, 0.55, 0.32, 1, k.flat(DARK)); paper(k, t, 0.3, 0.4, 0.5); }
  },
];
const meeting: Decorator = k => {
  lamps(k, 4, 3.2, 0.3, 1.2); const t = tenant(k), look = t.pick(t.pick(TENANTS)[1]); carpet(k, look.floor); if (k.bare) return;
  if (k.d < 4) { boardroom(k, look.wood, look.seat); mount(k, 1.4, 0.95, 2.05, 'board', 0xffffff, ['left', 'right']); clock(k); plant(k); picture(k); return; }
  picture(k, 'left'); clock(k); k.claim(0, 0, 0.78, k.d); // The door is on the left, so that side stays clear to walk along.
  k.rng.pick(MEETINGS)(k, look.wood, look.seat); mount(k, 1.8, 0.95, 2.05, 'board', 0xffffff, ['back', 'right', 'left']);
  const c = k.against(1.4, 0.45, 0.8, 0.45); if (c) { M.wardrobe(c.art, 1.4, 0.76, 0.43, k.paint('wood', look.wood)); c.solid(0, 0, 0, 1.4, 0.78, 0.45); c.art.can(0.25, 0.2, 0.08, 0.78, 1.04, k.flat(DARK), k.flat(CHROME)); for (let i = 0; i < 3; i++) M.mug(c.art, 0.5 + i * 0.12, 0.78, 0.2, 0xe8e4d8); }
  if (k.rng.chance(0.5)) { const s = k.against(0.95, 0.6, 1.7, 0.4); if (s) { M.shelving(s.art.at(0.05, 0, 0), 0.88, 0.55, 0.56, 2, STEEL); s.solid(0.05, 0, 0, 0.9, 1.1, 0.55); tv(k, s, 0.55); } }
  plant(k); picture(k); if (k.rng.chance(0.5)) mount(k, 1, 1, 1.8, 'cork');
};

const breakroom: Decorator = k => {
  lamps(k, 3, 4, 1.1, 0.3); if (k.bare) return; const tone = k.rng.pick([0xe0d8c8, 0xb8c8c0, 0xc8a888, 0xd0d0d4]), seat = k.rng.pick([0xc85a3a, 0x3a6a8a, 0x5a8a4a, 0xd0a840]), wide = k.w > 9;
  const s = k.against(2.6, 0.62, 0.8, 0.7) ?? k.against(1.8, 0.62, 0.8, 0.5);
  if (s) {
    const w = s.w, a = s.art, p = k.paint('wood', tone), n = Math.max(3, Math.round(w / 0.5)); a.box(0, 0.09, 0, w, 0.87, 0.56, p); a.box(0.02, 0, 0, w - 0.02, 0.09, 0.5, k.flat(DARK)); a.block(0, 0.865, 0, w, 0.905, 0.62, k.flat(0x8a8680)); s.solid(0, 0, 0, w, 0.9, 0.6);
    for (let i = 0; i < n; i++) M.cupboard(a, (i * w) / n, 0.1, ((i + 1) * w) / n, 0.86, 0.56, p, false, i % 2 > 0); a.quad([w - 0.8, 0.908, 0.5], [w - 0.3, 0.908, 0.5], [w - 0.3, 0.908, 0.14], [w - 0.8, 0.908, 0.14], k.flat(0x5a6066)); M.tap(a, w - 0.55, 0.905, 0.08); M.microwave(a, 0.08, 0.905, 0.12);
    a.block(0.72, 0.905, 0.15, 0.94, 0.95, 0.42, k.flat(0x26262a)); a.block(0.72, 0.95, 0.15, 0.94, 1.25, 0.26, k.flat(0x26262a)); a.block(0.72, 1.17, 0.15, 0.94, 1.26, 0.42, k.flat(0x26262a)); a.lathe(0.83, 0.34, [[0.06, 0.955], [0.075, 1], [0.05, 1.09], [0.055, 1.11], [0, 1.1]], k.flat(0x5a3018), 8); for (let i = 0; i < 3; i++) M.mug(a, 1.08 + (i % 2) * 0.1, 0.905, 0.2 + i * 0.09, k.rng.pick([0xc04030, 0xe8e4d8, 0x3a5a8a, 0xe0b040]));
  }
  const f = k.against(0.7, 0.68, 1.8, 0.6); if (f) { M.fridge(f.art, 0.7, 1.75, 0xe8e6de); f.solid(0, 0, 0, 0.7, 1.75, 0.65); f.face(0.3, 1.35, 0.48, 1.55, 0.665, k.flat(0xf0d870)); }
  vending(k); if (wide || k.rng.chance(0.4)) vending(k);
  if (wide) {
    const c = k.against(1.9, 0.85, 0.7, 0.4); if (c) sofa(k, c, seat); const g = k.middle(1.5, 0.8, 0.72); if (g) { // Table football.
      g.box(0, 0.6, 0, 1.5, 0.9, 0.8, k.paint('wood', 0x8a5a40), k.flat(0x3a8a4a)); for (const x of [0.05, 1.35]) g.box(x, 0, 0.1, x + 0.1, 0.6, 0.7, k.flat(DARK)); for (let i = 0; i < 4; i++) g.box(0.25 + i * 0.3, 0.95, -0.1, 0.28 + i * 0.3, 0.98, 0.9, k.flat(0xc8ccd0), undefined, false); }
    const t = k.against(0.95, 0.55, 1.6, 0.3); if (t) { t.box(0, 0, 0, 0.95, 0.9, 0.5, k.paint('wood', tone)); tv(k, t, 0.9); }
  }
  mount(k, 1.2, 1, 1.85, 'cork'); clock(k); cooler(k); const b = k.against(0.4, 0.4, 0.8); if (b) { M.bin(b.art, 0.2, 0.2, 0.7, k.rng.pick([0x3a5a3a, 0x4a4c50])); b.solid(0.03, 0, 0.03, 0.37, 0.7, 0.37); } if (k.rng.chance(0.5)) plant(k);
  const busy = quota(k, 0.3, 2), table = (t: Spot) => { M.roundTable(t.art, 0.8, 0.4, 0.4, 0.74, k.paint('wood', tone)); t.solid(0.45, 0, 0.05, 1.15, 0.74, 0.75); if (busy()) t.person(0.8, 1.05, 'worker', true); for (const turn of [1, 3] as const) { const q = part(t, turn === 1 ? 0 : 1.2, 0.2, 0.4, 0.4, turn); M.cafeChair(q.art, seat); q.solid(0, 0, 0, 0.4, 0.9, 0.4); } if (k.rng.chance(0.6)) M.mug(t.art, 0.66, 0.74, 0.35, 0xf0f0ec); };
  for (let i = 0; i < Math.min(4, Math.floor(k.w / 2.6)); i++) { const t = k.middle(1.6, 0.8, 0.72); if (t) { table(t); continue; }
    const b = k.middle(0.6, 0.6, 0.72); if (b) { M.roundTable(b.art, 0.3, 0.3, 0.3, 1.06, k.paint('wood', tone)); b.solid(0.05, 0, 0.05, 0.55, 1.06, 0.55); } // Somewhere to stand with a coffee.
  }
};

// Warehouses.
/** Pallet racking: `long` metres of shelves, drawn along the spot's x. */
const rack = (k: Kit, s: Spot, tiers = 3, load = 0.8, tones = CARD, post = 0x2a5a8a, beam = 0xd87a28, high = 2.05) => {
  const w = s.w, d = s.d, gap = (high - 0.1) / tiers; const a = s.art, up = k.paint('steel', post, 1); M.holds(a, 'rack', w / 2, Math.min(1.2, high * 0.6), d); s.solid(0, 0, 0, w, high, d); for (const x of [0, w - 0.06]) { for (const z of [0, d - 0.06]) a.box(x, 0, z, x + 0.06, high, z + 0.06, up, up, false); for (let i = 0; i < (a.lite ? 0 : Math.floor((high - 0.1) / 0.62)); i++) a.tube(x + 0.03, 0.15 + i * 0.62, i % 2 ? 0.03 : d - 0.03, x + 0.03, 0.77 + i * 0.62, i % 2 ? d - 0.03 : 0.03, 0.015, up, 0.015, 4); }
  for (let t = 0; t < tiers; t++) { const y = 0.06 + t * gap; { const p = k.paint('steel', t ? beam : STEEL, 1); for (const z of [0, d - 0.05]) a.box(0.06, y - 0.03, z, w - 0.06, y + 0.06, z + 0.05, p, p, true); a.box(0.06, y + 0.03, 0.05, w - 0.06, y + 0.058, d - 0.05, k.paint('steel', 0x9a9ea2, 1), undefined, y > 0.4); } let x = 0.12; while (x < w - 0.5) { const n = Math.min(k.rng.range(0.5, 1.1), w - 0.12 - x); if (n > 0.3 && k.rng.chance(load)) { const h = (gap - 0.12) * k.rng.range(0.45, 1), z = k.rng.range(0.03, 0.09); if (h > 0.34 && k.rng.chance(0.4)) { M.carton(a, x, y + 0.06, z, x + n - 0.06, y + 0.06 + h * 0.5, d - z, k.rng.pick(tones)); M.carton(a, x + 0.03, y + 0.06 + h * 0.5, z + 0.02, x + n - 0.1, y + 0.06 + h, d - z - 0.03, k.rng.pick(tones)); } else M.carton(a, x, y + 0.06, z, x + n - 0.06, y + 0.06 + h, d - z, k.rng.pick(tones)); } x += n; } }
};
const pallet = (k: Kit, s: Spot) => {
  M.pallet(s.art, s.w, s.d); s.solid(0, 0, 0, s.w, 0.6, s.d); const r = k.rng.next(), e = 0.06; if (r < 0.12) return;
  if (r < 0.55) { let y = 0.13; for (let i = k.rng.int(1, 3); i > 0; i--) { const h = k.rng.range(0.35, 0.5), g = k.rng.range(0, 0.08); const m = s.w / 2, t = k.rng.pick(CARD); M.carton(s.art, e + g, y, e, m - 0.005, y + h, s.d - e - g, t); M.carton(s.art, m + 0.005, y, e, s.w - e, y + h, s.d - e - g, t); y += h; } }
  else if (r < 0.75) s.box(e, 0.13, e, s.w - e, k.rng.range(0.8, 1.5), s.d - e, k.paint('cloth', k.rng.pick([0xb8c8d0, 0x5a6a74, 0xe0e0dc]), 1)); // Wrapped in plastic.
  else for (let i = 0; i < 4; i++) for (const q of [0, 1]) { const m = i % 2 ? s.w / 2 : s.d / 2, c = k.rng.pick([0xc8b890, 0xd8d0b8]); if (i % 2) M.sack(s.art, e + q * m, 0.12 + i * 0.17, e, m * (q + 1) - 0.02, 0.31 + i * 0.17, s.d - e, c); else M.sack(s.art, e, 0.12 + i * 0.17, e + q * m, s.w - e, 0.31 + i * 0.17, m * (q + 1) - 0.02, c); } // Sacks.
};
const drum = (_k: Kit, s: Spot, x: number, z: number, color: number) => { M.drum(s.art, x + 0.28, z + 0.28, color); s.solid(x + 0.04, 0, z + 0.04, x + 0.52, 0.88, z + 0.52); };
const forklift = (k: Kit) => { const s = k.middle(1.1, 2.6, 0.72); if (!s) return; M.forklift(s.art, k.rng.pick([0xe0a820, 0xd86028, 0x3a8a5a])); s.solid(0.05, 0, 0, 1.05, 2, 1.65); s.solid(0.2, 0, 1.65, 0.9, 0.3, 2.6); };
const bench = (k: Kit, w = 1.9) => {
  const s = k.against(w, 0.7, 0.95, k.d < 3.4 ? 0.05 : 0.8); if (!s) return; M.table(s.art, w, 0.7, 0.9, k.paint('wood'), k.flat(STEEL), true); s.solid(0, 0, 0, w, 0.9, 0.7); s.art.box(0.08, 0.25, 0.06, w - 0.08, 0.28, 0.64, k.paint('steel', STEEL), undefined, true);
  s.art.block(0.2, 0.9, 0.18, 0.66, 1.06, 0.42, k.flat(0xb03028)); s.art.taper([0.2, 1.06, 0.66, 1.1], 0.18, [0.2, 1.06, 0.66, 1.1], 0.42, k.flat(0xc84038)); s.art.tube(0.32, 1.14, 0.3, 0.54, 1.14, 0.3, 0.012, k.flat(DARK), 0.012, 5); if (k.rng.chance(0.5)) crt(k, s, w - 0.6, 0.9, 0.1); else M.carton(s.art, w - 0.7, 0.9, 0.2, w - 0.3, 1.1, 0.5, k.rng.pick(CARD), true); if (k.rng.chance(0.4)) s.person(w / 2, 1, 'worker', true);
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
    const L = Math.min(6, k.w - 2.6), c = centre(k, L, 0.8); if (c) { for (let x = 0.06; x < L; x += c.art.lite ? 0.24 : 0.12) c.art.tube(x, 0.7, 0.02, x, 0.7, 0.78, 0.035, k.flat(0xa8acb0), 0.035, 6); c.solid(0, 0, 0, L, 0.74, 0.8); for (const z of [-0.02, 0.78]) c.box(0, 0.7, z, L, 0.76, z + 0.04, k.flat(0x2a5a8a), undefined, false); for (let x = 0.1; x < L; x += (L - 0.28) / 2) c.box(x, 0, 0.1, x + 0.08, 0.62, 0.7, k.flat(STEEL)); for (let x = 0.4; x < L - 0.5; x += k.rng.range(0.8, 1.6)) M.carton(c.art, x, 0.74, 0.15, x + 0.45, 0.74 + k.rng.range(0.2, 0.4), 0.65, k.rng.pick(CARD), k.rng.chance(0.35)); c.person(L * 0.3, 1.2, 'worker', true); if (L > 3) c.person(L * 0.7, 1.2, 'worker', true); }
    bench(k); bench(k, 2.4); for (let i = 0; i < 3; i++) { const s = k.against(2, 0.7, 2, 0.8); if (s) rack(k, s); } bay(k);
  },
  k => { // Drums and machinery.
    const c = k.rng.pick([0x5a8ac0, 0xc85a40, 0x60a070, 0xd0b040]); spread(k, 1.3, 1.3, 1, 1.1, s => { pallet0(k, s); for (const [x, z] of [[0.06, 0.06], [0.68, 0.06], [0.06, 0.68], [0.68, 0.68]]) if (k.rng.chance(0.8)) drum(k, s, x, z, k.rng.chance(0.85) ? c : 0xb0b0b0); }, 5);
    const t = k.against(1.8, 1.3, 2.3, 0.6); if (t) { const a = t.art, p = k.paint('steel', 0xc8ccd0, 1.4); a.lathe(0.9, 0.65, [[0.12, 0.25], [0.62, 0.75], [0.64, 1.95], [0.4, 2.15], [0, 2.2]], p, 14); for (const q of [0.8, 2.35, 3.9, 5.5]) a.tube(0.9 + Math.cos(q) * 0.55, 0, 0.65 + Math.sin(q) * 0.55, 0.9 + Math.cos(q) * 0.55, 0.9, 0.65 + Math.sin(q) * 0.55, 0.04, k.flat(DARK), 0.04, 6); a.tube(0.9, 2.15, 0.65, 0.9, k.ceil, 0.65, 0.09, k.flat(STEEL), 0.09, 8); a.tube(1.2, 0.4, 0.65, 1.8, 0.4, 0.65, 0.05, k.flat(STEEL), 0.05, 7, true); M.valve(a, 1.55, 0.4, 0.7, 0.1); t.solid(0.2, 0, 0.05, 1.6, 2.2, 1.25);  } bench(k); if (k.w > 7) forklift(k);
  },
  k => { // Half forgotten, with somebody camping in it.
    const s = k.middle(3, 2.6, 0.6); if (s) { s.box(0, 0.021, 0, 3, 0.045, 2.6, k.paint('cloth', 0x7a4a3a, 1.5), undefined, false); sofa(k, part(s, 0.5, 0, 1.9, 0.85), 0x5a6048); s.box(0.9, 0, 1.2, 1.9, 0.4, 1.8, k.paint('crate', 0xffffff)); s.box(1.2, 0.4, 1.35, 1.6, 0.5, 1.6, k.flat(0x7a9a68), undefined, false); chair(k, s, 0.2, 1.9, 2, 0x8a3a30); if (k.rng.chance(0.6)) s.person(2.6, 1.6, 'worker'); }
    boxes(k, 5); k.rows(1.1, 1.1, 1.3, 1.3, p => { if (k.rng.chance(0.45)) pallet(k, p); }, 8); const d = k.against(1.2, 0.6, 1); if (d) { drum(k, d, 0, 0, 0xa06040); drum(k, d, 0.62, 0, 0x6a7a80); } bench(k);
  },
];
const pallet0 = (k: Kit, s: Spot) => s.box(0, 0, 0, s.w, 0.1, s.d, k.paint('hazard', 0xffffff, 0.6), k.flat(0x50545a));
/** Keeps the floor behind a big door clear, and marks it off so that nobody parks a pallet there. */
const dock = (k: Kit) => {
  for (const o of k.level.openings) {
    const u = o.u - k.room.u0, h = o.w / 2; if (o.h !== BAY_H || k.room.v0 > WALL + 0.1 || u < 0 || u > k.w) continue;
    const deep = Math.min(3, k.d * 0.35), p = k.paint('hazard', 0xffffff, 0.6); k.claim(u - h - 0.2, 0, u + h + 0.2, deep); for (const x of [u - h - 0.1, u + h]) k.box(x, 0.021, 0.1, x + 0.1, 0.045, deep, p, p);
    // And a way from there to the door at the back.
    for (const q of k.level.openings) { const a = q.u - k.room.u0; if (q.type && q.along === 'u' && Math.abs(q.v - k.room.v1) < 0.2 && a > 0 && a < k.w) { k.claim(a - 0.45, deep - 1, a + 0.45, k.d); k.claim(Math.min(a, u), deep - 1, Math.max(a, u), deep); } }
  }
};
/** A lamp on a cord. */
const hanging = (k: Kit, u: number, v: number, y: number) => { const a = k.shape(); a.tube(u, y + 0.25, v, u, k.ceil, v, 0.012, k.flat(DARK), 0.012, 3); a.lathe(u, v, [[0.32, y], [0.12, y + 0.22], [0, y + 0.26]], k.flat(0x3a5a4a), 8); a.box(u - 0.14, y - 0.02, v - 0.14, u + 0.14, y + 0.03, v + 0.14, k.flat(0xfff0d0, 1)); k.light(u, v, y, 1.25); };
/** A hall two floors high: steel trusses, lamps on cords, racking up to where only a forklift reaches, and a crane or an office that looks down on it. */
const hall: Decorator = k => {
  dock(k); const a = k.shape(), steel = k.flat(0x6a4038), T = k.ceil - 0.06, nu = Math.max(1, Math.round(k.w / 5)), nv = Math.max(1, Math.round(k.d / 5.5));
  for (let i = 0; i <= Math.max(1, Math.round(k.w / 4)); i++) {
    const u = 0.1 + ((k.w - 0.34) * i) / Math.max(1, Math.round(k.w / 4)), n = Math.max(3, Math.round(k.d / 2)), s = k.d / n; k.box(u, T - 0.12, 0, u + 0.14, T, k.d, steel); k.box(u, T - 0.72, 0, u + 0.14, T - 0.6, k.d, steel);
    for (let j = 0; j < n; j++) a.tube(u + 0.07, j % 2 ? T - 0.06 : T - 0.66, j * s, u + 0.07, j % 2 ? T - 0.66 : T - 0.06, (j + 1) * s, 0.03, steel, 0.03, 4);
  }
  for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) hanging(k, ((i + 0.5) * k.w) / nu, ((j + 0.5) * k.d) / nv, 4.4);
  // The office above the far end watches the floor through a long window.
  if (k.level.openings.some(o => !o.type && o.along === 'v' && Math.abs(o.u - k.room.u1) < 0.2)) { const s = k.frame('right', k.d * 0.2, 0, k.d * 0.6, 0.05); s.face(0, 4, s.w, 5.3, 0.02, k.flat(0x3a3e42)); const n = Math.max(2, Math.round(s.w / 1.2)), w = s.w / n; for (let i = 0; i < n; i++) s.face(i * w + 0.05, 4.05, (i + 1) * w - 0.05, 5.25, 0.03, k.flat([0xf4e8b8, 0xe8d8a0][i % 2], 1)); }
  if (k.bare) return;
  const tall = (s: Spot) => rack(k, s, 4, 0.75, CARD, 0x2a5a8a, 0xd87a28, 4);
  if (k.rng.chance(0.55)) { // Aisles of racking.
    if (k.w > k.d * 0.8) spread(k, 2.6, 0.95, 1.5, 1.9, tall, 4); else spread(k, 0.95, 2.6, 1.9, 1.5, s => tall(part(s, 0, 0, 2.6, 0.95, 1)), 4); if (k.w > 6) forklift(k); bay(k);
  } else { // An open floor under a crane.
    const v = k.d * 0.55, y = T - 1.35, p = k.flat(0xe0a820); for (const x of [0, k.w - 0.2]) k.box(x, y - 0.1, 0, x + 0.2, y + 0.1, k.d, steel); k.box(0.1, y + 0.1, v - 0.2, k.w - 0.1, y + 0.55, v + 0.2, p); const c = k.w * k.rng.range(0.3, 0.6); k.box(c - 0.3, y - 0.2, v - 0.3, c + 0.3, y + 0.1, v + 0.3, k.flat(0x3a3e42)); a.tube(c, y - 1.4, v, c, y - 0.2, v, 0.02, k.flat(DARK), 0.02, 4); a.box(c - 0.1, y - 1.65, v - 0.05, c + 0.1, y - 1.4, v + 0.05, p);
    spread(k, 1, 1.15, 0.9, 1.1, s => { if (k.rng.chance(0.75)) pallet(k, s); }, 9); if (k.w > 6) forklift(k);
  }
  for (let i = Math.min(3, Math.round(k.w / 6)); i > 0; i--) { const s = k.against(2.4, 0.9, 3, 1); if (s) tall(s); }
  bench(k); cabinet(k, 0x7a8a80); mount(k, 0.9, 1.1, 1.8, 'cork'); clock(k);
};
const warehouse: Decorator = k => {
  if (k.room.high) return hall(k); dock(k);
  lamps(k, 3.8, 4.5, 1.2, 0.25, 0xfff0d0); for (let u = 1.6; u < k.w - 0.5; u += 3.8) k.box(u, k.ceil - 0.22, 0, u + 0.14, k.ceil - 0.01, k.d, k.flat(0x6a4038)); k.shape().tube(0, k.ceil - 0.31, k.d * 0.22, k.w, k.ceil - 0.31, k.d * 0.22, 0.05, k.flat(0xa83a2a), 0.05, 8); if (k.bare) return;
  k.rng.pick([...WAREHOUSES, ...WAREHOUSES.slice(0, 4)])(k); { const s = k.against(2.4, 0.8, 2.1, 0.9) ?? k.against(1.4, 0.6, 2.1, 0.7); if (s) rack(k, s, 3, k.rng.range(0.25, 0.95)); } cabinet(k, 0x7a8a80);
  const e = k.against(0.24, 0.2, 1.3, 0.3); if (e) { M.extinguisher(e.art, 0.12, 0.6, 0.09); e.face(0, 1.3, 0.24, 1.6, 0.02, k.flat(0xc82820)); } mount(k, 0.9, 1.1, 1.8, 'cork'); clock(k);
};

// Stockrooms. What is kept there follows from the shop in front.
/** Space to leave in front of things. A shallow stockroom relies on its walkway instead. */
const room = (k: Kit) => (k.d < 3.4 ? 0.05 : 0.7);
const shelving = (k: Kit, tones: number[], w = k.rng.pick([1.2, 1.6, 2])) => { const s = k.against(w, 0.5, 2, room(k)); if (s) rack(k, s, k.rng.int(3, 4), k.rng.range(0.3, 0.95), tones, 0x74787c, 0x9a9ea2); };
const wares = (k: Kit, color = 0xffffff, w = 1.5) => { const s = k.against(w, 0.4, 2, room(k)); if (!s) return; M.holds(s.art, 'rack', w / 2, 1.2, 0.38); M.gondola(s.art, w, 0.38, 1.95, k.paint('shelf', color), 4, 0x9a9ea2); s.solid(0, 0, 0, w, 1.95, 0.38); };
const stack = (k: Kit, n: number, w: number, h: number, high: number, p: ReturnType<Kit['paint']>, top = p) => { for (let i = 0; i < n; i++) { const s = k.against(w, w, 1.2, 0.3); if (!s) return; for (let j = k.rng.int(1, high), y = 0; j > 0; j--, y += h) s.box(0, y, 0, w, y + h - 0.02, w, p, top); } };
const sacks = (k: Kit, n: number, w: number, color: number) => { for (let i = 0; i < n; i++) { const s = k.against(w, w * 0.8, 1.2, 0.3); if (!s) return; const h = k.rng.int(2, 5); for (let j = 0; j < h; j++) M.sack(s.art, (j % 2) * 0.03, j * 0.16, 0, w - ((j + 1) % 2) * 0.03, j * 0.16 + 0.18, w * 0.8, color); s.solid(0, 0, 0, w, h * 0.16, w * 0.8); } };
const drums = (k: Kit, n: number, color: number) => { for (let i = 0; i < n; i++) { const s = k.against(0.56, 0.56, 0.9, 0.2); if (s) drum(k, s, 0, 0, color); } };
const STOCK: Partial<Record<BizKind, Decorator>> = {
  bar: k => { drums(k, 4, 0xe0e4e8); stack(k, 3, 0.45, 0.32, 4, k.paint('carton', 0xc85a40)); wares(k, 0xc8a070); },
  diner: k => { for (let i = 0; i < 2; i++) { const s = k.against(1.1, 0.75, 2, room(k)); if (s) { M.wardrobe(s.art, 1.1, 1.95, 0.72, k.paint('steel', 0xd8dce0, 1.4), 0x3a3c40); s.solid(0, 0, 0, 1.1, 1.95, 0.72); } } sacks(k, 3, 0.6, 0xe0d0a8); wares(k); },
  garden: k => { sacks(k, 4, 0.7, 0x8a9a58); for (let i = 0; i < 4; i++) plant(k, k.rng.range(0.6, 1.3)); drums(k, 1, 0x60a070); },
  print: k => { stack(k, 4, 0.5, 0.26, 4, k.flat(0xf0ece0), k.flat(0xffffff)); drums(k, 2, 0x5a8ac0); mount(k, 1.1, 1, 1.9, 'board', 0xf0e4c0); },
  laundry: k => { drums(k, 3, 0x80c0e0); for (let i = 0; i < 3; i++) { const s = k.against(0.8, 0.6, 0.9, 0.3); if (s) { s.box(0, 0.12, 0, 0.8, 0.8, 0.6, k.paint('cloth', 0xd8d0b8)); s.box(0.08, 0.8, 0.06, 0.72, 0.95, 0.54, k.paint('cloth', k.rng.pick([0xffffff, 0xa0b8d8, 0xd8a0a0])), undefined, false); } } },
  pawn: k => { wares(k, 0xe0c890, 2); wares(k, 0xffffff, 1.2); const s = k.against(1.6, 0.6, 0.9, room(k)); if (s) { s.box(0, 0, 0, 1.6, 0.75, 0.55, k.paint('wood')); tv(k, s, 0.75); } safe(k); },
  garage: k => { for (let i = 0; i < 4; i++) { const t = k.against(0.66, 0.66, 1.2, 0.3); if (!t) break; const n = k.rng.int(2, 6); for (let j = 0; j < n; j++) M.tyre(t.art, 0.33 + k.rng.range(-0.02, 0.02), j * 0.19, 0.33); t.solid(0.03, 0, 0.03, 0.63, n * 0.19, 0.63); }; const s = k.against(0.9, 0.5, 1.2, room(k)); if (s) { M.drawers(s.art, 0.9, 1.15, 0.46, k.paint('steel', 0xc03028), 1, 6, 0xc4c8cc); s.solid(0, 0, 0, 0.9, 1.15, 0.48); } drums(k, 2, 0x505860); bench(k, 1.6); },
  phones: k => { wares(k, 0xc0d0e8, 1.8); stack(k, 3, 0.4, 0.22, 5, k.flat(0xe8ecf0)); bench(k, 1.6); },
  video: k => { wares(k, 0xffffff, 2); wares(k, 0xc8c8e0, 1.6); const s = k.against(1.2, 0.6, 1.4, room(k)); if (s) { s.box(0, 0, 0, 1.2, 0.8, 0.55, k.flat(0x5a5e64)); tv(k, s, 0.8); } },
  gas: k => { drums(k, 3, 0x3a5a8a); stack(k, 3, 0.45, 0.3, 4, k.paint('carton', 0xc8d8e8)); wares(k); },
  liquor: k => { stack(k, 5, 0.42, 0.32, 5, k.paint('carton', 0xd8b080)); drums(k, 2, 0xa8744a); wares(k, 0xc8a070); },
  gym: k => { stack(k, 3, 0.5, 0.18, 5, k.paint('cloth', 0xf0f0f0)); drums(k, 1, 0x80c0e0); wares(k, 0xd0d8e0, 1.2); },
  tattoo: k => { wares(k, 0xd8c0d0, 1.4); stack(k, 2, 0.35, 0.2, 5, k.flat(0xe8ecf0)); },
  cycles: k => { wares(k, 0xc0d0d8, 1.8); stack(k, 3, 0.6, 0.3, 4, k.paint('carton', 0xc8a070)); for (let i = 0; i < 2; i++) { const t = k.against(0.7, 0.7, 0.8, 0.3); if (t) { for (let n = 0; n < 6; n++) M.tyre(t.art, 0.33, n * 0.05, 0.35); t.solid(0.02, 0, 0.02, 0.68, 0.36, 0.68); } } },
  records: k => { wares(k, 0xffe0c0, 2); stack(k, 4, 0.4, 0.34, 4, k.paint('carton', 0xb08858)); },
  arcade: k => { for (let i = 0; i < 3; i++) { const s = k.against(0.78, 0.8, 1.9, room(k)); if (s) arcade(k, s); } bench(k, 1.6); stack(k, 2, 0.45, 0.3, 4, k.paint('carton', 0xc0a0d8)); },
  barber: k => { wares(k, 0xd8e8f0, 1.2); stack(k, 2, 0.45, 0.2, 4, k.paint('cloth', 0xf0f0f0)); },
};
/** A heavy safe with a proud door, a dial and a three-spoked handle. */
const safeBox = (k: Kit, s: Spot, w: number, h: number, d: number, color: number) => { const a = s.art, c = k.paint('steel', color, 1.2), m = k.flat(0xd8b860); a.block(0, 0.05, 0, w, h, d - 0.05, c, c, 0.03); for (const x of [0.03, w - 0.13]) a.box(x, 0, 0.05, x + 0.1, 0.05, d - 0.1, k.flat(DARK)); a.block(0.05, 0.11, d - 0.07, w - 0.05, h - 0.06, d, k.paint('steel', M.shade(color, 1.35), 1.2), undefined, 0.02); M.disc(a, w * 0.36, h * 0.62, d + 0.005, 0.055, 0, d + 0.03, m, 12); for (let i = 0; i < 3; i++) { const t = i * 2.09 + 0.5; a.tube(w * 0.62, h * 0.55, d + 0.05, w * 0.62 + Math.cos(t) * 0.1, h * 0.55 + Math.sin(t) * 0.1, d + 0.05, 0.012, m, 0.014, 5, true); } a.tube(w * 0.62, h * 0.55, d, w * 0.62, h * 0.55, d + 0.06, 0.03, m, 0.025, 8, true); for (const y of [0.25, 0.75]) a.tube(w - 0.03, h * y - 0.06, d - 0.02, w - 0.03, h * y + 0.06, d - 0.02, 0.018, k.flat(0x8a8c90), 0.018, 6, true); s.solid(0, 0, 0, w, h, d); };
const safe = (k: Kit) => { const s = k.against(0.65, 0.6, 0.95, room(k)); if (s) safeBox(k, s, 0.65, 0.9, 0.58, 0x3a4048); };
const stock: Decorator = k => {
  lamps(k, 4.5, 5, 0.3, 1, 0xfff0d0); k.shape().tube(0, k.ceil - 0.19, k.d * 0.7, k.w, k.ceil - 0.19, k.d * 0.7, 0.05, k.flat(0x8a8c90), 0.05, 8); if (k.bare) return; walkway(k); const biz = k.plan.lot.biz;
  if (biz) STOCK[biz]?.(k); const tones = [k.rng.pick(CARD), k.rng.pick(CARD), k.rng.pick([0xe0a088, 0xa8c0d8, 0xe8e8e0])]; for (let i = 0; i < Math.max(1, Math.min(3, Math.floor(k.w / 3.5))); i++) shelving(k, tones);
  // The back office: a desk in the corner with the paperwork.
  const busy = k.rng.chance(0.35), o = k.against(1.2, 1.35, 0.75, 0.1); if (o) station(k, o, 0xc8b090, 0x5a4a40, busy); if (k.rng.chance(0.5)) safe(k); if (k.rng.chance(0.6)) cabinet(k);
  boxes(k, 3); mount(k, 0.9, 1, 1.75, 'cork'); clock(k);
};

const vault: Decorator = k => {
  lamps(k, 2.6, 4, 1, 0.3, 0xf8fcff); const brass = k.rng.pick([0xe0c078, 0xd8dce0, 0xc89868]), steel = k.flat(0x8a9098);
  // Under a bank: the row of steel boxes a heist is about, always where the game expects them.
  if (k.plan.lot.biz === 'bank' && k.level.n === -1) { const x = k.w / 2 + TRAY.du; k.claim(x - 0.45, TRAY.v - 0.3, x + 0.45, TRAY.v + 0.3); }
  if (k.plan.lot.biz === 'bank' && k.level.n === -1) {
    // The small cashbox drawers, on the right-hand wall.
    k.claim(k.w - 1.3, 1.5, k.w, 3.4); k.box(k.w - 0.34, 0, 1.55, k.w, 1.6, 3.25, k.paint('steel', 0x8a929a, 1.2), undefined, true);
    for (const q of cashboxes(k.room)) { k.box(q.u - 0.01, q.y - 0.17, q.v - 0.23, q.u + 0.02, q.y + 0.17, q.v + 0.23, k.paint('steel', 0xc4ccd4, 1)); k.box(q.u - 0.05, q.y - 0.03, q.v - 0.07, q.u - 0.01, q.y + 0.03, q.v + 0.07, k.flat(brass)); }
  }
  if (k.plan.lot.biz === 'bank' && k.level.n === -1) strongboxes(k.room, boxLimit(k.plan.lot)).forEach((x, i) => {
    k.claim(x, 0, x + BOX_W, BOX_D + 0.9); const s = k.frame('front', x, 0, BOX_W, BOX_D), dark = k.flat(0x3a4048);
    s.box(0, 0, 0, BOX_W, 1.95, BOX_D - 0.05, k.paint('steel', 0x9aa4ae, 1.2)); s.box(0.07, 0.12, BOX_D - 0.05, BOX_W - 0.07, 1.85, BOX_D, dark, dark, false); s.box(0.12, 0.17, BOX_D, BOX_W - 0.12, 1.8, BOX_D + 0.03, k.paint('steel', 0xc4ccd4, 1), undefined, false);
    s.art.tube(BOX_W / 2, 1.1, BOX_D + 0.03, BOX_W / 2, 1.1, BOX_D + 0.09, 0.13, k.flat(brass), 0.13, 10, true); for (let n = 0; n < 3; n++) { const t = n * 2.094 + i; s.art.tube(BOX_W / 2, 1.1, BOX_D + 0.08, BOX_W / 2 + Math.cos(t) * 0.24, 1.1 + Math.sin(t) * 0.24, BOX_D + 0.08, 0.018, steel, 0.018, 5, true); }
    for (const y of [0.4, 1.5]) s.box(0.02, y, BOX_D - 0.05, 0.12, y + 0.18, BOX_D + 0.05, steel, undefined, false);
  });
  // The great door, standing open against the wall.
  const d = k.against(1.7, 0.34, 2.3, 0.5); if (d) { const a = d.art, p = k.paint('steel', 0xb0b6bc, 1.2), b = k.flat(brass), n = 20; a.tube(0.87, 1.2, 0, 0.87, 1.2, 0.2, 0.85, p, 0.85, n); M.disc(a, 0.87, 1.2, 0.2, 0.85, 0.72, 0.2, p, n); M.disc(a, 0.87, 1.2, 0.2, 0.72, 0.7, 0.25, b, n); M.disc(a, 0.87, 1.2, 0.25, 0.7, 0, 0.25, p, n); M.disc(a, 0.87, 1.2, 0.34, 0.26, 0.21, 0.34, b, n); for (let i = 0; i < 5; i++) { const t = i * 1.257; a.tube(0.87, 1.2, 0.33, 0.87 + Math.cos(t) * 0.33, 1.2 + Math.sin(t) * 0.33, 0.33, 0.016, b, 0.02, 6, true); } a.tube(0.87, 1.2, 0.25, 0.87, 1.2, 0.36, 0.06, b, 0.05, 10, true); for (let i = 0; i < 8; i++) { const t = i * 0.785 + 0.4; a.tube(0.87 + Math.cos(t) * 0.82, 1.2 + Math.sin(t) * 0.82, 0.1, 0.87 + Math.cos(t) * 0.92, 1.2 + Math.sin(t) * 0.92, 0.1, 0.035, steel, 0.035, 7, true); } d.solid(0, 0, 0, 1.7, 2.1, 0.3); }
  for (let i = 0; i < 6; i++) { const w = k.rng.pick([1, 1.4]), s = k.against(w, 0.45, 2.1, 0.6); if (!s) continue; s.box(0, 0, 0, w, 2.1, 0.44, steel); s.face(0.03, 0.05, w - 0.03, 2.05, 0.45, k.paint('deposit', brass)); if (k.rng.chance(0.5)) { const x = 0.03 + (w - 0.06) * 0.25 * k.rng.int(0, 3), y = 0.05 + 0.25 * k.rng.int(2, 6); s.box(x, y, 0.45, x + (w - 0.06) / 4, y + 0.2, 0.68, k.flat(brass), k.flat(0x2a2a2c), false); } }
  // Money on a trolley, or gold for the lucky ones. Under a bank the trolley is a bare tray in its own place: what gold is on it is drawn live.
  const bank = k.plan.lot.biz === 'bank' && k.level.n === -1;
  if (bank) {
    const x = k.w / 2 + TRAY.du, z = TRAY.v, top = TRAY.y;
    k.box(x - 0.4, top - 0.05, z - 0.26, x + 0.4, top, z + 0.26, steel, undefined, true);
    for (const a of [x - 0.4, x + 0.36]) for (const b of [z - 0.26, z + 0.22]) k.box(a, 0, b, a + 0.04, top - 0.05, b + 0.04, k.flat(DARK));
    k.box(x - 0.4, 0.18, z - 0.26, x + 0.4, 0.22, z + 0.26, steel);
  }
  const t = bank ? null : k.against(1, 0.6, 0.9, 0.4) ?? k.middle(1, 0.6, 0.4); if (t) { const gold = k.rng.chance(0.4), n = gold ? 3 : 4; t.box(0, 0.5, 0, 1, 0.56, 0.6, steel); t.box(0, 0.12, 0, 1, 0.18, 0.6, steel, undefined, false); for (const x of [0, 0.95]) t.box(x, 0, 0.02, x + 0.05, 0.9, 0.08, k.flat(DARK), undefined, false); for (let i = 0; i < n; i++) { const x = 0.08 + (i * 0.86) / n; t.box(x, 0.56, 0.12, x + 0.18, 0.56 + k.rng.range(0.08, 0.3), 0.5, gold ? k.flat(0xf0c040, 1) : k.flat(k.rng.pick([0x8aa878, 0x7a9a68]), 1), undefined, false); } }
  if (k.w > 6) { const v = k.against(1, 0.55, 0.8, 0.5); if (v) { v.box(0, 0.72, 0, 1, 0.78, 0.55, k.paint('wood', 0xa87858)); for (const x of [0.04, 0.9]) v.box(x, 0, 0.05, x + 0.06, 0.72, 0.5, k.flat(DARK)); v.box(0.3, 0.78, 0.12, 0.7, 0.9, 0.4, k.flat(brass), undefined, false); } }
  const cam = k.against(0.2, 0.04, 2); cam?.box(0, k.ceil - 0.35, 0, 0.2, k.ceil - 0.22, 0.32, k.flat(0xe0e0e0), undefined, false); clock(k);
};

export const WORK: Partial<Record<RoomKind, Decorator>> = {
  office: k => {
    lamps(k, 3.8, 3.8, 1.2, 0.3);
    const run = k.plan.use === 'offices' ? firmFloors(k.plan.lot) : null; if (run && k.level.n >= run.from && k.level.n <= run.to && k.plan.units.has(k.room.place)) return corporate(k);
    // Keep the way to the private rooms and the next suite clear.
    if (k.level.rooms.some(r => r.place === k.room.place && r.kind === 'manager') || k.plan.units.get(k.room.place)?.with || [...k.plan.units.values()].some(u => u.with === k.room.place)) return openSuite(k);
    const t = tenant(k), [lay, looks] = t.pick(TENANTS.flatMap(x => Array<typeof x>(x[2]).fill(x))), look = t.pick(looks); carpet(k, look.floor); if (k.bare) return;
    lay(k, look); const extras = k.rng.shuffle([cooler, copier, cabinet, cabinet, plant, plant, clock, (q: Kit) => picture(q), (q: Kit) => mount(q, 1.4, 1, 1.9, 'cork'), (q: Kit) => mount(q, 1.6, 0.95, 1.95, 'board')]); for (const add of extras.slice(0, Math.min(6, 3 + Math.floor((k.w * k.d) / 25)))) add(k);
  },
  manager, executive, meeting, breakroom, warehouse, stock, vault,
};
