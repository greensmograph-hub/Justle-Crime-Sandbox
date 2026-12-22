import { Rng } from '../../core/rng';
import type { Paint } from '../../render/mesh';
import type { RoomKind } from '../../world/interior';
import type { Decorator, Kit, Side, Skin, Spot } from '../kit';

const walls = (tex: 'plaster' | 'panel' | 'brick', colors: number[], floors: [tex: Paint['tex'], color: number, scale: number][], glow: number): Skin[] => colors.map((color, i) => ({ wall: { tex, color, ...(tex === 'plaster' ? {} : { scale: 3 }) }, floor: { tex: floors[i][0], color: floors[i][1], scale: floors[i][2] }, glow }));
/** Everything a building shares: lobbies, halls, plant rooms and stores. Halls, passages and stairs have six skins each, in matching order, so one building stays one place. */
export const SERVICE_SKINS: Partial<Record<RoomKind, Skin | Skin[]>> = {
  lobby: walls('panel', [0xf0e4cc, 0xdce0dc, 0xe8d8c0, 0xd8dce4, 0xe4dccc, 0xccd4cc], [['tiles', 0xe0d8d0, 4], ['panel', 0xc8ccc8, 1.4], ['tiles', 0xd8b898, 2.6], ['tiles', 0xc0c8d0, 3], ['wood', 0xd0b090, 2.4], ['sidewalk', 0xd0ccc4, 2]], 0.95),
  passage: walls('plaster', [0xc4b898, 0xb8c0b4, 0xd0b8a0, 0xb0b8c4, 0xc8c0a8, 0xb4a898], [['tiles', 0xa8a090, 2], ['tiles', 0x90a098, 1.4], ['tiles', 0xb88c70, 2], ['sidewalk', 0xa0a4a8, 2], ['wood', 0xb89878, 2], ['tiles', 0x98908c, 1.2]], 0.7),
  corridor: walls('plaster', [0xc8bc9c, 0xb8c4b4, 0xd4bca4, 0xb4bcc8, 0xccc4ac, 0xbcac9c], [['cloth', 0x7a4438, 1.4], ['tiles', 0x90a098, 1.4], ['cloth', 0x4c5c50, 1.4], ['cloth', 0x46546c, 1.4], ['wood', 0xb89878, 2], ['tiles', 0xa89c94, 1.2]], 0.7),
  stairs: walls('plaster', [0xb8b0a0, 0xa8b4ac, 0xbcaca0, 0xa8b0bc, 0xb8b4a4, 0xaca49c], Array(6).fill(['panel', 0xb0a89c, 3]), 0.7), hut: { wall: { tex: 'plaster', color: 0xa8a8a0 }, floor: { tex: 'panel', color: 0xb0a89c }, glow: 0.7 },
  staff: walls('plaster', [0xa8b0a8, 0xb8b4a0, 0xa4acb4], [['sidewalk', 0xb0b0ac, 3], ['asphalt', 0xc8c0b8, 3], ['tiles', 0xa0a4a0, 1.6]], 0.7),
  boiler: walls('brick', [0x9a9088, 0xb0a8a0, 0xa07868], [['asphalt', 0xc0b8b0, 3], ['sidewalk', 0x908c88, 3], ['asphalt', 0xb0a090, 3]], 0.55).map(s => ({ ...s, ceil: { tex: 'white', color: 0x4a4644 } })), electrical: { wall: { tex: 'panel', color: 0xa0a4a4 }, floor: { tex: 'asphalt', color: 0xb0b0b0 }, glow: 0.6 },
  laundry: walls('panel', [0xc8dcd8, 0xe0d8bc, 0xd8ccd4], [['tiles', 0xb0b0a8, 2], ['tiles', 0xb09c84, 1.4], ['tiles', 0x98a8b4, 1.6]], 0.9), lockup: walls('brick', [0x9a9c98, 0xb0a490, 0x8c949c], [['sidewalk', 0xa0a09c, 3], ['asphalt', 0xb4b0a8, 3], ['sidewalk', 0x94908c, 3]], 0.55),
};

// ---------- the building's own look, the same on every floor ----------

/** Lower wall, door frames, floor covering, and what metal fittings are painted. */
interface Look { dado: number; trim: number; floor: number; brass: number; /** Run down: dead lamps, junk and flyers. */ worn: boolean; pick: number }
const LOOKS: [dado: number, trim: number, floor: number, brass: number][] = [
  [0x5c7a68, 0x3c4a40, 0x8a4438, 0xc8a050], [0x7a3c34, 0x4a2a24, 0x9a7a58, 0xc8a050], [0x4c6484, 0x34404c, 0x5a6a7c, 0xb8c0c8], [0xa88858, 0x5c4630, 0x4a6450, 0xc8a050], [0x8a8e90, 0x44484c, 0x707478, 0xc0c8d0], [0x6a4e6c, 0x40303c, 0x8c6c60, 0xb8a078],
];
const look = (k: Kit): Look => {
  const l = k.plan.lot, r = new Rng(Math.imul(l.id + 11, 0x9e3779b1) ^ Math.imul(Math.round(l.x0 * 16) + Math.round(l.z1 * 16) * 4099, 0x85ebca6b)), [dado, trim, floor, brass] = r.pick(LOOKS);
  return { dado, trim, floor, brass, worn: k.plan.use !== 'offices' && r.chance(l.floors > 6 ? 0.25 : 0.5), pick: r.next() };
};

// ---------- walls ----------

interface Gap { side: Side; a: number; b: number; h: number; type: string | null }
/** Every opening in this room's walls, in room metres along the wall. */
const gaps = (k: Kit): Gap[] => k.level.openings.flatMap((o): Gap[] => {
  const r = k.room, side: Side | null = o.along === 'u' ? (Math.abs(o.v - r.v0) < 0.2 ? 'front' : Math.abs(o.v - r.v1) < 0.2 ? 'back' : null) : Math.abs(o.u - r.u0) < 0.2 ? 'left' : Math.abs(o.u - r.u1) < 0.2 ? 'right' : null;
  if (!side) return [];
  const [c, base, len, from, to] = o.along === 'u' ? [o.u, r.u0, k.w, r.v0, r.v1] : [o.v, r.v0, k.d, r.u0, r.u1], across = o.along === 'u' ? o.v : o.u, a = Math.max(0, c - o.w / 2 - base), b = Math.min(len, c + o.w / 2 - base);
  return b > a && across > from - 0.2 && across < to + 0.2 ? [{ side, a, b, h: Math.min(o.h, k.ceil), type: o.type }] : [];
});
/** A flat box on a wall, from a to b along it. */
const slab = (k: Kit, s: Side, a: number, b: number, y0: number, y1: number, thick: number, p: Paint, top = p) =>
  s === 'front' ? k.box(a, y0, 0, b, y1, thick, p, top) : s === 'back' ? k.box(a, y0, k.d - thick, b, y1, k.d, p, top) : s === 'left' ? k.box(0, y0, a, thick, y1, b, p, top) : k.box(k.w - thick, y0, a, k.w, y1, b, p, top);
/** A band along the walls that stops at every opening: wainscot, stripes, rails. */
const band = (k: Kit, y0: number, y1: number, p: Paint, top = p, sides: Side[] = ['front', 'back', 'left', 'right'], thick = 0.03) => {
  const all = gaps(k);
  for (const s of sides) {
    let t = 0; const len = s === 'front' || s === 'back' ? k.w : k.d;
    for (const g of [...all.filter(g => g.side === s).sort((x, y) => x.a - y.a), { a: len, b: len }]) { if (g.a - t > 0.08) slab(k, s, t, g.a, y0, y1, thick, p, top); t = Math.max(t, g.b); }
  }
};
/** Frames round the doors, and a mat and number plate where somebody lives. */
const doorways = (k: Kit, l: Look, mats = false) => {
  const p = k.flat(l.trim);
  for (const g of gaps(k)) if (g.type) {
    slab(k, g.side, Math.max(0, g.a - 0.09), g.a, 0, g.h + 0.09, 0.05, p); slab(k, g.side, g.b, g.b + 0.09, 0, g.h + 0.09, 0.05, p); slab(k, g.side, g.a, g.b, g.h, g.h + 0.09, 0.05, p);
    if (g.type !== 'unit') continue;
    slab(k, g.side, g.b + 0.16, g.b + 0.3, 1.5, 1.62, 0.02, k.flat(l.brass));
    if (mats && k.rng.chance(0.55)) { const [v0, v1] = g.side === 'front' ? [0.12, 0.55] : [k.d - 0.55, k.d - 0.12]; k.box(g.a + 0.15, 0.021, v0, g.b - 0.15, 0.05, v1, k.paint('cloth', k.rng.pick([0x6a5038, 0x4a5a44, 0x7a4038, 0x50505c]))); }
  }
};
/** A covering laid over the whole floor. */
const cover = (k: Kit, p: Paint, inset = 0) => k.box(inset, 0.021, inset, k.w - inset, 0.045, k.d - inset, p);
const lamps = (k: Kit, step: number, w: number, d: number, color?: number, dead = 0) => {
  const along = k.w >= k.d, len = along ? k.w : k.d, n = Math.max(1, Math.round(len / step));
  for (let i = 0; i < n; i++) { const t = ((i + 0.5) * len) / n, [u, v, a, b] = along ? [t, k.d / 2, w, d] : [k.w / 2, t, d, w]; if (n > 1 && k.rng.chance(dead)) k.box(u - a / 2, k.ceil - 0.06, v - b / 2, u + a / 2, k.ceil - 0.01, v + b / 2, k.flat(0x6a665c, 0.4)); else k.lamp(u, v, a, b, color); }
};
/** Pipes slung under the ceiling along one long wall, with a drop to the floor at one end. All above head height. */
const pipes = (k: Kit, colors: number[], side = k.rng.pick([0, 1])) => {
  const along = k.w >= k.d, len = along ? k.w : k.d, wide = along ? k.d : k.w;
  colors.forEach((c, i) => { const r = 0.05 + (i % 2) * 0.03, at = 0.14 + i * 0.22, a = side ? wide - at - r * 2 : at, y = k.ceil - 0.16 - r * 2, p = k.flat(c); if (along) k.box(0, y, a, len, y + r * 2, a + r * 2, p); else k.box(a, y, 0, a + r * 2, y + r * 2, len, p); });
};
const RISERS = [0xa83a2a, 0x3a6a9a, 0xb0b4b4, 0xc8a040, 0x4a7a50];

// ---------- things to put in rooms ----------

type Thing = (k: Kit, sides?: Side[]) => unknown;
/** Corners snap to the pixel grid, so a front needs a good 3 cm of air or the box behind shows through from across the room. */
const proud = (s: Spot): Spot => ({ ...s, face: (x0, y0, x1, y1, z, p) => s.face(x0, y0, x1, y1, z + 0.02, p) });
/** A thing against a wall, if there is space for it. */
const put = (w: number, d: number, h: number, gap: number, f: (s: Spot, k: Kit) => void): Thing => (k, sides) => { const s = k.against(w, d, h, gap, sides); if (s) f(proud(s), k); return s; };
/** The longest row of one unit that fits against a wall. */
const row = (k: Kit, unit: number, most: number, d: number, h: number, gap: number, f: (s: Spot, i: number, x: number) => void, sides?: Side[], least = 1) => { for (let n = most; n >= least; n--) { const s = k.against(n * unit, d, h, gap, sides); if (s) { const p = proud(s); for (let i = 0; i < n; i++) f(p, i, i * unit); return n; } } return 0; };
/** A rounded body: two boxes, each a little narrower than the other one way. */
const drum = (s: Spot, x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, p: Paint, lying = false) => {
  const d = z1 - z0;
  if (lying) { const h = y1 - y0; s.box(x0, y0 + h * 0.22, z0, x1, y1 - h * 0.22, z1, p); s.box(x0 + 0.01, y0, z0 + d * 0.22, x1 - 0.01, y1, z1 - d * 0.22, p); }
  else { const w = x1 - x0; s.box(x0, y0, z0 + d * 0.22, x1, y1, z1 - d * 0.22, p); s.box(x0 + w * 0.22, y0, z0, x1 - w * 0.22, y1 + 0.02, z1, p); }
};
const up = (k: Kit, s: Spot, x: number, z: number, r: number, from: number, p: Paint) => s.box(x - r, from, z - r, x + r, k.ceil, z + r, p, p, false);
const scatter = (k: Kit, things: readonly Thing[], n: number, sides?: Side[]) => { for (const t of k.rng.shuffle([...things]).slice(0, n)) t(k, sides && k.rng.shuffle([...sides])); };
/** Bulky things in a corridor all stand on one side, so there is always a way past. */
const HALL_SIDES: Side[] = ['front', 'front', 'left', 'right'];
const count = (k: Kit, per: number, least = 1, most = 8) => Math.max(least, Math.min(most, Math.round((k.w * k.d) / per)));

const radiator = put(1, 0.16, 0.7, 0.8, (s, k) => { s.box(0, 0.12, 0.03, 1, 0.72, 0.15, k.paint('metal', 0xe8e4d8, 0.5), k.flat(0xe8e4d8)); });
const extinguisher = put(0.26, 0.18, 1.4, 0.75, (s, k) => { s.box(0.07, 0.75, 0.02, 0.19, 1.15, 0.14, k.flat(0xc42820), undefined, false); s.box(0.1, 1.15, 0.05, 0.16, 1.24, 0.12, k.flat(0x202020), undefined, false); s.face(0, 1.4, 0.26, 1.66, 0.02, k.flat(0xc42820)); s.face(0.06, 1.46, 0.2, 1.6, 0.03, k.flat(0xf4f0e8)); });
const plant = put(0.5, 0.5, 1.4, 0.7, (s, k) => { const h = k.rng.range(1.1, 1.7); s.box(0.08, 0, 0.08, 0.42, 0.4, 0.42, k.flat(k.rng.pick([0x9a5a3c, 0x3a3c40, 0xd8d4c8]))); s.box(0, 0.5, 0.12, 0.5, h - 0.15, 0.38, k.paint('leaves', 0xd0ffc0), undefined, false); s.box(0.12, 0.4, 0, 0.38, h, 0.5, k.paint('leaves'), undefined, false); });
const bench = put(1.5, 0.45, 0.5, 0.75, (s, k) => { s.box(0, 0.38, 0, 1.5, 0.46, 0.45, k.paint('wood', 0xb89070)); for (const x of [0.1, 1.3]) s.box(x, 0, 0.05, x + 0.1, 0.38, 0.4, k.flat(0x3c3e40)); });
const sofa = (c: number) => put(1.9, 0.85, 0.8, 0.6, (s, k) => { const p = k.paint('cloth', c); s.box(0, 0.08, 0, 1.9, 0.42, 0.85, p); s.box(0, 0.42, 0, 1.9, 0.8, 0.22, p); for (const x of [0, 1.72]) s.box(x, 0.42, 0.22, x + 0.18, 0.6, 0.85, p); });
const bin = put(0.36, 0.36, 0.7, 0.7, (s, k) => { s.box(0, 0, 0, 0.36, 0.7, 0.36, k.flat(0x54585a), k.flat(0x1c1c1c)); });
const vending = put(0.95, 0.78, 1.9, 0.8, (s, k) => { const c = k.rng.pick([0xb02c28, 0x2850a0, 0x287a4c]); s.box(0, 0, 0, 0.95, 1.86, 0.78, k.flat(c)); s.face(0.07, 0.55, 0.65, 1.7, 0.79, k.paint('shelf', 0xffffff, undefined, 1)); s.face(0.71, 0.9, 0.88, 1.35, 0.79, k.flat(0x1c2024)); s.face(0.74, 1.22, 0.85, 1.3, 0.8, k.flat(0x70e0a0, 1)); s.face(0.12, 0.2, 0.6, 0.42, 0.79, k.flat(0x141414)); });
const cooler = put(0.36, 0.36, 1.4, 0.7, (s, k) => { s.box(0, 0, 0, 0.36, 0.95, 0.36, k.flat(0xe4e6e4)); s.box(0.04, 0.95, 0.04, 0.32, 1.38, 0.32, k.flat(0x78b4e0)); s.face(0.1, 0.65, 0.26, 0.8, 0.37, k.flat(0x3c4448)); });
const board = put(1.3, 0.05, 0, 0, (s, k) => { s.face(0, 1, 1.3, 1.85, 0.035, k.paint('wood', 0xe0b080)); for (let i = 0; i < 6; i++) { const x = 0.05 + (i % 3) * 0.41 + k.rng.next() * 0.08, y = 1.06 + (i > 2 ? 0.4 : 0) + k.rng.next() * 0.06; if (k.rng.chance(0.8)) s.face(x, y, x + 0.28, y + 0.31, 0.045, k.flat(k.rng.pick([0xf4f0e0, 0xf0d860, 0xf0a0b0, 0xa0d0f0, 0xb0e0a0]))); } });
const clock = (k: Kit) => k.hang(0.34, 2.02, 2.36, k.flat(0xf4f4ec));
const bike = put(1.6, 0.34, 1, 0.8, (s, k) => { const c = k.flat(k.rng.pick([0xc03828, 0x2c6ca8, 0x3c3c40, 0xd8a828])), t = k.flat(0x1c1c1e); for (const x of [0, 1]) { s.box(x, 0.12, 0.13, x + 0.6, 0.48, 0.18, t); s.box(x + 0.12, 0, 0.135, x + 0.48, 0.6, 0.175, t); } s.box(0.3, 0.55, 0.12, 1.25, 0.62, 0.19, c, c, false); s.box(0.5, 0.62, 0.08, 0.75, 0.88, 0.23, t, t, false); s.box(1.2, 0.5, 0, 1.27, 1, 0.32, c, c, false); });
const crates = put(1, 0.5, 1, 0.7, (s, k) => { const c = () => k.paint('crate', k.rng.pick([0xffffff, 0xd8c0a0, 0xc0ccd0])); s.box(0, 0, 0, 0.5, 0.42, 0.48, c()); s.box(0.54, 0, 0.04, 0.98, 0.36, 0.44, c()); if (k.rng.chance(0.7)) s.box(0.18, 0.42, 0.04, 0.62, 0.8, 0.42, c()); });
const bags = put(1, 0.5, 0.6, 0.7, (s, k) => { const p = k.flat(0x24262a), q = k.flat(0x30343a); drum(s, 0, 0, 0, 0.5, 0.5, 0.48, p); drum(s, 0.5, 0, 0.06, 0.95, 0.4, 0.5, q); });
const papers = put(0.4, 0.3, 0.4, 0.6, (s, k) => { s.box(0, 0, 0, 0.4, k.rng.range(0.15, 0.4), 0.3, k.flat(0xc8c4b4), k.flat(0xe4e0d0)); });
const trolley = put(0.9, 0.55, 1, 0.75, (s, k) => { const m = k.paint('metal', 0xc8ccd0, 0.4); s.box(0, 0.4, 0, 0.9, 0.95, 0.55, m, k.flat(0x54585c)); s.box(0.1, 0.1, 0.08, 0.8, 0.16, 0.47, m); });
const letters = (k: Kit, l: Look, n: number, sides?: Side[]) => row(k, 0.9, n, 0.2, 1.8, 0.8, (s, i, x) => { if (!i) s.box(0, 0.7, 0, s.w, 1.82, 0.18, k.flat(l.trim)); s.face(x + 0.03, 0.73, x + 0.87, 1.79, 0.19, k.paint('mailbox', l.brass)); }, sides);

// Back of house.
const lockers: Thing = (k, sides) => { const c = k.rng.pick([0x7898a8, 0x98a088, 0xa88070, 0x9098a0]); return row(k, 0.4, 5, 0.5, 2, 0.8, (s, i, x) => { if (!i) s.box(0, 0, 0, s.w, 1.9, 0.5, k.flat(c)); s.face(x + 0.02, 0.06, x + 0.38, 1.45, 0.51, k.paint('metal', c, 1.6)); s.face(x + 0.06, 1.52, x + 0.34, 1.8, 0.51, k.paint('grille', c)); }, sides, 2); };
const mops = put(1.2, 0.5, 1.5, 0.7, (s, k) => { s.box(0, 0, 0.05, 0.42, 0.36, 0.45, k.flat(0xe0b428), k.flat(0x5c6860)); s.box(0.12, 0.3, 0.2, 0.16, 1.45, 0.24, k.paint('wood'), undefined, false); s.box(0.6, 0, 0, 1.2, 0.5, 0.5, k.flat(0xd0d4d0), k.flat(0x888c88)); s.box(0.86, 0.95, 0, 0.94, 1.02, 0.25, k.flat(0xb0b4b8), undefined, false); s.box(0.88, 0.5, 0, 0.92, 1, 0.04, k.flat(0xb0b4b8), undefined, false); });
const supplies = put(1.3, 0.42, 1.9, 0.7, (s, k) => { for (const y of [0.1, 0.65, 1.2, 1.75]) s.box(0, y, 0, 1.3, y + 0.04, 0.42, k.flat(0x8c9094)); for (const x of [0, 1.26]) s.box(x, 0, 0, x + 0.04, 1.8, 0.42, k.flat(0x70747a)); s.face(0.05, 0.14, 1.25, 1.75, 0.05, k.paint('shelf', 0xb0b0b0)); for (const y of [0.14, 0.69, 1.24]) { let x = 0.08; while (x < 1) { const w = k.rng.range(0.14, 0.36); if (k.rng.chance(0.55)) s.box(x, y, 0.08, x + w, y + k.rng.range(0.18, 0.42), 0.36, k.flat(k.rng.pick([0xe8e4d8, 0x3c78b0, 0xd0a030, 0x509060, 0xc04838])), undefined, false); x += w + 0.08; } } });
const workbench = put(1.8, 0.65, 2, 0.75, (s, k) => { s.box(0, 0.82, 0, 1.8, 0.9, 0.65, k.paint('wood')); s.box(0.04, 0, 0.05, 0.5, 0.82, 0.6, k.flat(0xa03028)); for (const y of [0.1, 0.34, 0.58]) s.face(0.08, y, 0.46, y + 0.2, 0.61, k.flat(0xc84438)); s.box(1.66, 0, 0.05, 1.74, 0.82, 0.6, k.flat(0x4c4c4c)); s.box(1.3, 0.9, 0.35, 1.5, 1.08, 0.6, k.flat(0x4a6880), undefined, false); s.face(0, 1.1, 1.8, 1.95, 0.02, k.paint('wood', 0xd8b890)); for (let i = 0; i < 7; i++) { const x = 0.1 + i * 0.24, y = k.rng.range(1.2, 1.45); s.face(x, y, x + 0.05, y + 0.36, 0.03, k.flat(0x3c4044)); s.face(x - 0.03, y + 0.28, x + 0.08, y + 0.36, 0.035, k.flat(k.rng.pick([0xc03028, 0x8c9094, 0xd0a030]))); } });
/** The super's corner: a desk under a wall of camera screens and a key cabinet. */
const watch = put(1.6, 1.5, 2, 0.4, (s, k) => { s.box(0, 0.7, 0, 1.6, 0.76, 0.65, k.paint('wood', 0xc0a080)); s.box(0, 0, 0.03, 0.4, 0.7, 0.62, k.flat(0x6c7074)); s.box(1.54, 0, 0.03, 1.6, 0.7, 0.62, k.flat(0x6c7074)); s.box(0.1, 1.15, 0, 1.24, 1.98, 0.3, k.flat(0x24262a), undefined, false); for (let i = 0; i < 4; i++) { const x = 0.15 + (i % 2) * 0.55, y = i > 1 ? 1.59 : 1.2; s.face(x, y, x + 0.48, y + 0.33, 0.31, k.flat(k.rng.pick([0x587870, 0x46606c, 0x6a7a70, 0x1c2426]), 1)); } s.face(1.3, 1.2, 1.58, 1.7, 0.02, k.paint('mailbox', 0xb0a080)); s.box(0.55, 0.76, 0.2, 1, 0.79, 0.4, k.flat(0xd8d4c4), undefined, false); s.box(0.55, 0, 0.9, 1, 0.46, 1.3, k.paint('cloth', 0x34383e)); if (k.rng.chance(0.6)) s.person(1.25, 1.1, 'staff', true); });
const wheelies: Thing = (k, sides) => { const c = k.rng.pick([0x3c5c44, 0x3a4a60, 0x4c4c50]); return row(k, 0.7, 3, 0.75, 1.2, 0.8, (s, i, x) => { s.box(x + 0.04, 0.08, 0.05, x + 0.64, 1, 0.7, k.flat(c), k.flat(i === 1 ? 0x3870a8 : 0x2c3034)); s.box(x + 0.04, 1, 0.02, x + 0.64, 1.08, 0.74, k.flat(i === 1 ? 0x3870a8 : 0x2c3034)); }, sides); };
const pallet = put(1.2, 1, 1.2, 0.75, (s, k) => { s.box(0, 0, 0, 1.2, 0.14, 1, k.paint('wood', 0xd0b890)); const c = k.rng.pick([0xffffff, 0xd8c0a0, 0xc8d0d8]); for (const x of [0.04, 0.62]) for (const y of [0.14, 0.58]) if (y < 0.2 || k.rng.chance(0.7)) s.box(x, y, 0.05, x + 0.54, y + 0.42, 0.95, k.paint('crate', c)); });
const polisher = put(0.5, 0.6, 1, 0.7, (s, k) => { s.box(0, 0, 0.1, 0.5, 0.28, 0.6, k.flat(0x3c6c98)); s.box(0.1, 0.28, 0.2, 0.4, 0.55, 0.5, k.flat(0xd0d0cc)); s.box(0.22, 0.5, 0.05, 0.28, 1.15, 0.12, k.flat(0x3c3c40), undefined, false); });
const ladder = put(0.5, 0.2, 2, 0.7, (s, k) => { const p = k.flat(0xd0a040); for (const x of [0, 0.45]) s.box(x, 0, 0.04, x + 0.05, 2.2, 0.1, p); for (let y = 0.3; y < 2.1; y += 0.35) s.face(0.05, y, 0.45, y + 0.05, 0.08, p); });

// Plant.
const oldBoiler = put(2, 1.4, 2.2, 0.8, (s, k) => {
  const c = k.rng.pick([0xa86a50, 0x5c7a80, 0x8c8478]), p = k.paint('metal', c, 1.5); s.box(0.1, 0, 0.15, 1.9, 0.25, 1.25, k.flat(0x605c58)); drum(s, 0, 0.25, 0, 2, 1.75, 1.35, p, true);
  s.face(0.2, 0.62, 0.8, 1.1, 1.36, k.flat(0x2c2826)); s.face(0.3, 0.7, 0.7, 1, 1.37, k.flat(0xff9030, 1)); s.box(1.05, 0.55, 1.35, 1.75, 1.3, 1.4, k.paint('gauges'), undefined, false);
  const f = k.paint('metal', 0x8a8c90); s.box(0.75, 1.75, 0.45, 1.2, k.ceil, 0.9, f, f, false); up(k, s, 1.6, 0.65, 0.06, 1.7, k.flat(0xa83a2a)); up(k, s, 0.35, 0.65, 0.06, 1.7, k.flat(0x3a6a9a));
});
const newBoilers = (k: Kit) => { const c = k.rng.pick([0xe0e4e4, 0x4c78a0, 0xd0c8a8]); return row(k, 0.85, 3, 0.75, 2, 0.8, (s, _i, x) => { s.box(x + 0.04, 0.12, 0, x + 0.8, 1.8, 0.7, k.flat(c)); s.face(x + 0.12, 1.15, x + 0.72, 1.7, 0.71, k.paint('gauges')); s.face(x + 0.12, 0.25, x + 0.72, 0.65, 0.71, k.paint('grille', 0xb0b0b0)); up(k, s, x + 0.25, 0.3, 0.05, 1.8, k.flat(0xa83a2a)); up(k, s, x + 0.55, 0.3, 0.09, 1.8, k.paint('metal', 0xc8ccd0)); }, undefined, 2); };
const airHandler = put(2.4, 1.1, 2, 0.8, (s, k) => {
  const p = k.paint('metal', 0xc8d0d0, 1.6); s.box(0, 0, 0, 2.4, 0.12, 1.1, k.flat(0x54585a)); s.box(0, 0.12, 0, 2.4, 1.6, 1.1, p, k.flat(0xb8c0c0));
  s.face(0.08, 0.3, 0.9, 1.4, 1.11, k.paint('grille')); s.face(1, 0.4, 1.7, 1.1, 1.11, k.paint('fan')); s.face(1.8, 0.75, 2.3, 1.25, 1.11, k.paint('gauges')); s.face(1.02, 1.2, 1.7, 1.45, 1.11, k.flat(0xe8c030));
  s.box(0.15, 1.6, 0.2, 1.05, k.ceil, 0.9, k.paint('metal', 0xb0b4b8, 1.2), undefined, false); s.box(1.35, 1.6, 0.3, 1.95, k.ceil, 0.8, k.paint('metal', 0xb0b4b8, 1.2), undefined, false);
});
const chiller = put(2.6, 1.1, 1.8, 0.8, (s, k) => { const p = k.flat(k.rng.pick([0x4a7a90, 0x5c8468, 0x787c84])); s.box(0, 0, 0.1, 2.6, 0.15, 1, k.flat(0x3c3e40)); drum(s, 0, 0.15, 0.1, 2.6, 0.75, 0.75, p, true); drum(s, 0.2, 0.85, 0.1, 2.1, 1.4, 0.7, p, true); s.box(0.8, 0.3, 0.76, 1.5, 1.25, 1.05, k.flat(0xc8ccc8)); s.face(0.85, 0.55, 1.45, 1.2, 1.06, k.paint('gauges')); up(k, s, 2.35, 0.4, 0.08, 0.7, k.flat(0x3a6a9a)); up(k, s, 2.1, 0.4, 0.05, 1.3, k.flat(0xb0b4b4)); });
const tank = put(0.95, 0.95, 2, 0.75, (s, k) => { const p = k.paint('metal', k.rng.pick([0xe0dcd0, 0x9ab0b8, 0xb87850]), 1.4); drum(s, 0, 0.12, 0, 0.95, 1.85, 0.95, p); s.face(0.35, 0.9, 0.6, 1.15, 0.96, k.flat(0xf0ecdc)); s.face(0.46, 1, 0.49, 1.12, 0.965, k.flat(0xc03020)); up(k, s, 0.47, 0.47, 0.05, 1.8, k.flat(0xa83a2a)); s.box(0.4, 0.3, 0.95, 0.5, 0.4, 1.08, k.flat(0xc03020), undefined, false); });
const pumps = put(1.5, 0.7, 1.2, 0.75, (s, k) => { s.box(0, 0, 0, 1.5, 0.15, 0.7, k.flat(0x787470)); const c = k.flat(k.rng.pick([0x2c6090, 0x3c7c50, 0xb04830])); for (const x of [0.12, 0.85]) { drum(s, x, 0.15, 0.15, x + 0.5, 0.55, 0.55, c, true); s.box(x + 0.2, 0.55, 0.05, x + 0.3, 1.25, 0.15, k.flat(0xb0b4b4)); s.face(x + 0.32, 0.9, x + 0.5, 1.08, 0.1, k.flat(0xf0ecdc)); } s.box(0, 1.2, 0.03, 1.5, 1.32, 0.17, k.flat(0xb0b4b4)); });
const oilTank = put(1.9, 0.95, 1.5, 0.75, (s, k) => { drum(s, 0, 0.3, 0, 1.9, 1.4, 0.95, k.paint('metal', 0x7c5c4c, 1.8), true); for (const x of [0.2, 1.55]) s.box(x, 0, 0.15, x + 0.15, 0.4, 0.8, k.flat(0x3c3a38)); up(k, s, 0.95, 0.45, 0.04, 1.4, k.flat(0x3c3a38)); s.face(0.7, 0.7, 1.2, 1.05, 0.96, k.flat(0xe8c030)); });
const gauges = put(1, 0.12, 1.8, 0.75, (s, k) => { s.box(0, 0.95, 0, 1, 1.75, 0.1, k.flat(0x54585a), undefined, false); s.face(0.04, 0.99, 0.96, 1.71, 0.11, k.paint('gauges')); up(k, s, 0.5, 0.05, 0.03, 1.75, k.flat(0x84888a)); });

// Electrical and telecoms.
const switchgear: Thing = (k, sides) => { const c = k.rng.pick([0x788488, 0x8c9488, 0x5c7080]); return row(k, 0.8, k.w > 12 ? 7 : 5, 0.6, 2, 0.9, (s, i, x) => { if (!i) { s.box(0, 0, 0, s.w, 0.1, 0.62, k.flat(0x34383a)); s.box(0, 0.1, 0, s.w, 1.95, 0.6, k.flat(c)); } s.face(x + 0.04, 0.16, x + 0.76, 0.85, 0.61, k.paint('grille', c)); s.face(x + 0.04, 0.9, x + 0.76, 1.88, 0.61, k.paint(i % 3 === 1 ? 'gauges' : 'breakers', 0xe8ecec)); if (i % 2 === 0) up(k, s, x + 0.4, 0.2, 0.07, 1.95, k.flat(0x50565a)); }, sides, 2); };
const meters: Thing = (k, sides) => row(k, 0.34, 8, 0.2, 1.8, 0.8, (s, i, x) => { if (!i) { s.box(0, 0.8, 0, s.w, 1.75, 0.08, k.paint('wood', 0xa89078), undefined, false); up(k, s, s.w / 2, 0.06, 0.05, 1.75, k.flat(0x50565a)); } for (const y of [0.86, 1.32]) { s.face(x + 0.04, y, x + 0.3, y + 0.34, 0.1, k.flat(0x3c4042)); s.face(x + 0.08, y + 0.14, x + 0.26, y + 0.3, 0.12, k.flat(0xe8ecec)); s.face(x + 0.1, y + 0.05, x + 0.13, y + 0.08, 0.12, k.flat(k.rng.chance(0.7) ? 0xff5040 : 0x50e070, 1)); } }, sides, 3);
const breakers = put(0.7, 0.16, 1.9, 0.8, (s, k) => { s.box(0, 0.75, 0, 0.7, 1.75, 0.14, k.flat(0x747c80), undefined, false); s.face(0.03, 0.78, 0.67, 1.72, 0.15, k.paint('breakers')); up(k, s, 0.2, 0.07, 0.03, 1.75, k.flat(0x50565a)); up(k, s, 0.5, 0.07, 0.03, 1.75, k.flat(0x50565a)); });
const transformer = put(1.7, 1.2, 1.8, 0.75, (s, k) => { s.box(0, 0, 0, 1.7, 0.03, 1.2, k.paint('line', 0xffffff, 0.8), undefined, false); s.box(0.15, 0.03, 0.12, 1.55, 1.5, 1, k.paint('metal', 0x98a4a0, 0.7), k.flat(0x5c6464)); s.face(0.65, 0.8, 1.05, 1.2, 1.01, k.flat(0xe8c030)); s.face(0.8, 0.88, 0.9, 1.12, 1.015, k.flat(0x1c1c1c)); for (const x of [0.4, 0.8, 1.2]) { s.box(x, 1.5, 0.45, x + 0.12, 1.75, 0.57, k.flat(0xa05038), undefined, false); up(k, s, x + 0.06, 0.51, 0.03, 1.75, k.flat(0x24262a)); } });
const generator = put(2.2, 1, 1.6, 0.75, (s, k) => { const c = k.rng.pick([0xc89828, 0x4c7c54, 0xb04030]); s.box(0, 0, 0, 2.2, 0.2, 1, k.flat(0x2c2e30)); s.box(0.7, 0.2, 0.08, 2.2, 1.3, 0.92, k.flat(c)); s.face(0.8, 0.35, 1.45, 1.1, 0.93, k.paint('grille', c)); s.face(1.55, 0.55, 2.1, 1.15, 0.93, k.paint('gauges')); s.box(0.05, 0.2, 0.15, 0.7, 1.15, 0.85, k.flat(0x44484a)); s.face(0.1, 0.35, 0.65, 0.95, 0.86, k.paint('fan')); up(k, s, 1.1, 0.4, 0.08, 1.3, k.flat(0x54504c)); });
/** Telephone and network racks, with the lights that never stop blinking. */
const racks: Thing = (k, sides) => row(k, 0.65, 3, 0.7, 2, 0.85, (s, i, x) => { if (!i) s.box(0, 0, 0, s.w, 2, 0.7, k.flat(0x24282c)); for (let j = 0; j < 7; j++) { const y = 0.15 + j * 0.25; s.face(x + 0.05, y, x + 0.6, y + 0.2, 0.71, k.flat(k.rng.pick([0x3c4448, 0x505860, 0x30363a]))); for (let n = 0; n < 2; n++) s.face(x + 0.1 + n * 0.22, y + 0.07, x + 0.1 + n * 0.22 + k.rng.range(0.04, 0.16), y + 0.11, 0.715, k.flat(k.rng.pick([0x50ff80, 0x50ff80, 0xffb030, 0x50b0ff]), 1)); } }, sides);
const batteries = put(1.6, 0.6, 1.5, 0.75, (s, k) => { for (const y of [0.15, 0.75]) { s.box(0, y - 0.05, 0, 1.6, y, 0.6, k.flat(0x44484c)); for (const i of [0, 1]) s.box(0.08 + i * 0.75, y, 0.08, 0.77 + i * 0.75, y + 0.36, 0.54, k.flat(0x2c3034), k.flat(i ? 0xb03028 : 0x3c78b0), false); for (const x of [0.4, 1.15]) s.face(x, y, x + 0.03, y + 0.36, 0.545, k.flat(0x6c7478)); } for (const x of [0, 1.55]) s.box(x, 0, 0, x + 0.05, 1.25, 0.6, k.flat(0x44484c)); });
interface Bay { k: Kit; /** Its edges that are real walls. */ sides: Side[] }
/** Splits a long back room into bays. Short walls stand between them, leaving a way past along the front. */
const bays = (k: Kit, p: Paint, every: number): Bay[] => {
  const n = Math.max(1, Math.min(4, Math.round(k.w / every))), deep = Math.min(2, k.d - 1.35), out: Bay[] = [];
  for (let i = 0; i < n; i++) {
    const a = (i * k.w) / n, b = ((i + 1) * k.w) / n; out.push({ k: k.zone(a + (i ? 0.06 : 0), 0, b - (i < n - 1 ? 0.06 : 0), k.d), sides: ['back', 'back', 'front', ...(i ? [] : ['left' as const]), ...(i < n - 1 ? [] : ['right' as const])] });
    if (i && k.free(a - 0.1, k.d - deep - 0.1, a + 0.1, k.d)) { k.box(a - 0.06, 0, k.d - deep, a + 0.06, k.ceil, k.d, p, p, true); k.claim(a - 0.06, k.d - deep, a + 0.06, k.d); }
  }
  return out;
};
/** Gives each bay a different job. */
const jobs = (k: Kit, list: Bay[], all: readonly (readonly Thing[])[]) => { const order = k.rng.shuffle([...all]); list.forEach((b, i) => { for (const t of order[i % order.length]) t(b.k, k.rng.shuffle([...b.sides])); }); };
const JANITOR: Thing[] = [mops, supplies, polisher, bin, supplies], CHANGING: Thing[] = [lockers, bench, lockers, board, radiator], SHOP_FLOOR: Thing[] = [workbench, ladder, supplies, crates], WASTE: Thing[] = [wheelies, wheelies, bags, trolley], DELIVERIES: Thing[] = [pallet, trolley, pallet, crates, board], SUPER: Thing[] = [watch, radiator, cooler, board, papers];
const INTAKE: Thing[] = [switchgear, breakers, extinguisher, meters], BACKUP: Thing[] = [generator, batteries, breakers, extinguisher], NETWORK: Thing[] = [racks, batteries, racks, breakers], GRID: Thing[] = [transformer, meters, breakers, gauges];

/** Digits made of strips, as stencilled on stairwell walls. Mirrored on walls whose x runs the other way. */
const SEGMENTS: Record<string, string> = { B: 'abcdefg', 1: 'bc', 2: 'abged', 3: 'abgcd', 4: 'fgbc', 5: 'afgcd', 6: 'afgedc', 7: 'abc', 8: 'abcdefg', 9: 'abfgcd', 0: 'abcdef' };
const stencil = (s: Spot, text: string, x: number, y: number, h: number, p: Paint, mirror = false) => {
  const w = h * 0.5, t = h * 0.15, m = h / 2, strips: Record<string, [number, number, number, number]> = { a: [0, h - t, w, h], b: [w - t, m, w, h], c: [w - t, 0, w, m], d: [0, 0, w, t], e: [0, 0, t, m], f: [0, m, t, h], g: [0, m - t / 2, w, m + t / 2] };
  [...text].forEach((c, i) => { for (const n of SEGMENTS[c]) { const [a, b, q, r] = strips[n], o = x + i * h * 0.7; if (mirror) s.face(s.w - o - q, y + b, s.w - o - a, y + r, 0.03, p); else s.face(o + a, y + b, o + q, y + r, 0.03, p); } });
};
const floorName = (k: Kit) => (k.level.n < 0 ? 'B' : `${k.level.n + 1}`);

// ---------- lobbies ----------

/** The reception desk, with somebody behind it and pigeonholes on the wall. */
const reception = (k: Kit, front: Paint, top: number, w = 2.4) => {
  const s = k.against(w, 1.75, 1.2, 0.7, k.rng.shuffle<Side>(['left', 'right'])) ?? k.against(1.8, 1.6, 1.2, 0.6, ['left', 'right']); if (!s) return;
  const z = s.d - 0.55; s.box(0, 0, z, s.w, 1.02, s.d, front, k.flat(top)); s.box(0, 1.02, s.d - 0.2, s.w, 1.14, s.d, k.flat(top)); s.box(0, 0.05, s.d, s.w, 0.13, s.d + 0.02, k.flat(0xc8a860), undefined, false);
  s.box(0.25, 1.02, z + 0.06, 0.7, 1.36, z + 0.3, k.flat(0x34363a), undefined, false); s.box(s.w - 0.45, 1.02, z + 0.08, s.w - 0.2, 1.1, z + 0.3, k.flat(0x24262a), undefined, false); s.person(s.w * 0.55, z - 0.5, 'staff');
  s.face(0.3, 1.25, s.w - 0.3, 2.05, 0.09, k.paint(k.rng.chance(0.5) ? 'mailbox' : 'shelf', 0xd8c090));
};
const columns = (k: Kit, p: Paint, trim: Paint, half: number) => {
  const n = k.d > 8 ? 3 : 2; for (const u of [k.w / 2 - half, k.w / 2 + half]) for (let i = 0; i < n; i++) { const v = ((i + 0.6) * k.d) / (n + 0.2); if (!k.free(u - 0.25, v - 0.25, u + 0.25, v + 0.25)) continue; k.box(u - 0.2, 0, v - 0.2, u + 0.2, k.ceil, v + 0.2, p, p, true); k.box(u - 0.26, 0, v - 0.26, u + 0.26, 0.25, v + 0.26, trim); k.box(u - 0.26, k.ceil - 0.25, v - 0.26, u + 0.26, k.ceil, v + 0.26, trim); k.claim(u - 0.26, v - 0.26, u + 0.26, v + 0.26); }
};
/** Seats round a low table on a rug, out on the open floor. */
const lounge = (k: Kit, c: number, wood: number) => { const s = k.middle(2.7, 2.2, 0.35); if (!s) return; s.box(0, 0.021, 0, 2.7, 0.045, 2.2, k.paint('cloth', k.rng.pick([0x7a3c34, 0x3c5064, 0x5c6448]), 1.5), undefined, false); const p = k.paint('cloth', c); s.box(0.9, 0.3, 0.75, 1.8, 0.4, 1.35, k.paint('wood', wood)); s.box(1.25, 0, 0.95, 1.45, 0.3, 1.15, k.flat(0x3c3834)); s.face(1.1, 0.4, 1.3, 0.41, 1, k.flat(0xf0f0e8)); for (const x of [0, 2]) { s.box(x, 0.05, 0.7, x + 0.7, 0.4, 1.4, p); s.box(x ? 2.52 : 0, 0.4, 0.7, x ? 2.7 : 0.18, 0.8, 1.4, p); } s.box(0.75, 0.05, 0, 1.95, 0.4, 0.55, p); s.box(0.75, 0.4, 0, 1.95, 0.8, 0.16, p); if (k.rng.chance(0.5)) s.sitter(1.35, 0.33, k.plan.use === 'offices' ? 'worker' : 'resident', 0, 1, 0.4); };
const runner = (k: Kit, p: Paint, half = 0.8) => k.box(k.w / 2 - half, 0.021, 0.2, k.w / 2 + half, 0.045, k.d - 0.4, p);
const chandelier = (k: Kit, v: number, c: number) => { const u = k.w / 2; k.box(u - 0.02, 2.7, v - 0.02, u + 0.02, k.ceil, v + 0.02, k.flat(c)); k.box(u - 0.4, 2.64, v - 0.05, u + 0.4, 2.7, v + 0.05, k.flat(c)); k.box(u - 0.05, 2.64, v - 0.4, u + 0.05, 2.7, v + 0.4, k.flat(c)); for (const [a, b] of [[-0.36, 0], [0.36, 0], [0, 0.36], [0, -0.36], [0, 0]]) k.box(u + a - 0.07, 2.44, v + b - 0.07, u + a + 0.07, 2.64, v + b + 0.07, k.flat(0xfff0c8, 1)); };
const pictures = (k: Kit, n: number, frame: number, sides: Side[] = ['left', 'right']) => { for (let i = 0; i < n; i++) { const s = k.against(1.1, 0.04, 0, 0, k.rng.shuffle([...sides])); if (!s) return; s.face(0, 1.3, 1.1, 2.1, 0.085, k.flat(frame)); const a = k.rng.pick([0x5c7c98, 0x98703c, 0x507058, 0xa04c3c]); s.face(0.07, 1.37, 1.03, 2.03, 0.1, k.flat(a)); s.face(0.07, 1.37, 1.03, 1.6, 0.11, k.flat(k.rng.pick([0x3c4c38, 0x4c3c2c, 0x2c3c50]))); s.face(0.6, 1.55, 0.8, 1.85, 0.12, k.flat(0xe8c888)); } };
/** Company names in the hall of an office block. */
const directory = put(1.2, 0.1, 2, 0.6, (s, k) => { s.box(0, 0.9, 0, 1.2, 2.1, 0.08, k.flat(0x1c2024), undefined, false); for (let i = 0; i < 9; i++) { const y = 1.95 - i * 0.12; s.face(0.08, y, 0.16, y + 0.05, 0.085, k.flat(0xe0b850)); s.face(0.24, y, 0.24 + k.rng.range(0.4, 0.85), y + 0.05, 0.085, k.flat(0xd8dcdc)); } });
/** A touch screen that knows your name, whether you like it or not. */
const kiosk = put(0.6, 0.45, 1.7, 0.7, (s, k) => { s.box(0, 0, 0, 0.6, 0.08, 0.45, k.flat(0x24282c)); s.box(0.08, 0.08, 0.1, 0.52, 1.7, 0.25, k.flat(0xe4e8e8)); s.face(0.12, 0.85, 0.48, 1.62, 0.26, k.flat(0x1c4458, 1)); s.face(0.2, 1.3, 0.4, 1.5, 0.265, k.flat(0x70e0f0, 1)); for (const y of [0.95, 1.05, 1.15]) s.face(0.17, y, 0.17 + k.rng.range(0.1, 0.27), y + 0.04, 0.265, k.flat(0xc8f0f8, 1)); });
const parcels = (k: Kit) => { const c = k.rng.pick([0xe0a830, 0x4c90b0, 0x70a068]); const s = k.against(2.4, 0.55, 1.9, 0.8) ?? k.against(1.6, 0.55, 1.9, 0.7); if (!s) return; s.box(0, 0, 0, s.w, 1.9, 0.55, k.flat(0x3c4044)); for (let x = 0; x + 0.75 < s.w; x += 0.8) for (let y = 0.08; y < 1.8;) { const h = k.rng.pick([0.25, 0.4, 0.55]); if (y + h > 1.86) break; if (x > 0.7 && x < 0.9 && y > 0.8 && y < 1.3) { s.face(x + 0.1, y, x + 0.7, y + h, 0.58, k.flat(0x50c0e0, 1)); } else s.face(x + 0.03, y, x + 0.77, y + h, 0.58, k.flat(c)); y += h + 0.04; } };
/** Staff gates across the way to the lifts, with room to walk between them. */
const gates = (k: Kit) => {
  const v = k.d - 2.2, n = Math.floor((k.w - 1.2) / 1.25); if (k.d < 8 || !k.free(0, v - 0.7, k.w, v + 1.6)) return;
  const half = (Math.min(n, 5) * 1.25) / 2, u0 = k.w / 2 - half, steel = k.paint('metal', 0xc8d0d4, 0.8);
  for (let i = 0; i <= Math.min(n, 5); i++) { const u = u0 + i * 1.25; k.box(u - 0.13, 0, v, u + 0.13, 0.98, v + 1, steel, k.flat(0x24282c), true); k.box(u - 0.06, 0.98, v + 0.1, u + 0.06, 1.01, v + 0.3, k.flat(i % 3 ? 0x50ff80 : 0xff5040, 1)); }
  for (const [a, b] of [[0, u0 - 0.13], [k.w - u0 + 0.13, k.w]]) if (b - a > 0.1) { k.box(a, 0.12, v + 0.45, b, 1.05, v + 0.52, k.flat(0x88a8b0), k.flat(0xc8d0d4), true); }
  k.claim(0, v - 0.7, k.w, v + 1.6);
};
type Hall = (k: Kit, l: Look) => void;
const marble: Hall = (k, l) => {
  const wall = k.paint('panel', 0xe8dcc8, 1.5), brass = k.flat(l.brass); band(k, 0, 1.15, wall, brass, ['left', 'right'], 0.05); band(k, 2.75, 2.87, brass, brass, ['left', 'right'], 0.08);
  runner(k, k.paint('cloth', l.floor, 1.4)); columns(k, k.paint('panel', 0xf4ece0, 2), brass, Math.min(2.6, k.w * 0.23));
  for (let v = 2; v < k.d - 1; v += 3.2) chandelier(k, v, l.brass);
  reception(k, k.paint('wood', 0x9a6848), 0x2c2824, 2.6); lounge(k, 0x5c3c30, 0x9a6848); if (k.plan.use === 'offices') directory(k); else letters(k, l, 3, ['left', 'right']); for (let w = 14; w < k.w; w += 7) lounge(k, 0x5c3c30, 0x9a6848); sofa(0x5c3c30)(k); pictures(k, 2, l.brass); plant(k); plant(k);
};
const corporate: Hall = (k, l) => {
  const dark = k.flat(0x3c4248); gates(k); cover(k, k.paint('tiles', k.rng.pick([0x9aa4ac, 0xb8b4ac, 0x787c84]), 3)); band(k, 0, k.ceil, k.paint('panel', l.dado, 1.6), dark, [k.rng.pick<Side>(['left', 'right'])], 0.05); band(k, 0, 0.14, dark, dark, ['left', 'right'], 0.06);
  for (let u = k.w / 6; u < k.w; u += k.w / 3) k.lamp(u, k.d * 0.45, 0.18, k.d * 0.7, 0xeaf4ff); reception(k, k.paint('metal', 0x8898a4, 3), 0x1c2024, 2.8); directory(k); kiosk(k); lounge(k, 0x34444c, 0x3c3c40);
  for (let w = 13; w < k.w; w += 6) lounge(k, 0x34444c, 0x3c3c40); if (k.w > 13) vending(k); cooler(k); plant(k); plant(k); plant(k); pictures(k, 2, 0x24282c); extinguisher(k); clock(k);
};
const tenement: Hall = (k, l) => {
  band(k, 0, 1.3, k.paint('tiles', l.dado, 1), k.flat(l.trim), ['left', 'right'], 0.03); lamps(k, 3, 1.1, 0.22, 0xf0f8e0, 0.25); letters(k, l, 5, ['left', 'right']); letters(k, l, 3, ['left', 'right']);
  // A guard behind glass, or the shell of a booth nobody has sat in for years.
  const s = k.against(1.7, 1.6, 2.3, 0.8, ['left', 'right']); if (s) { const p = k.paint('metal', 0x8a9490, 1); s.box(0, 0, 1.52, 1.7, 1, 1.6, p); s.box(0, 1, 1.52, 1.7, 1.06, 1.68, k.flat(0x54585a)); for (const x of [0, 0.8, 1.62]) s.box(x, 1.06, 1.52, x + 0.08, 2.2, 1.6, k.flat(0x54585a)); s.box(0, 2.2, 0, 1.7, 2.35, 1.62, p); s.box(0, 0, 0, 0.06, 1, 1.52, p); if (k.rng.chance(0.65)) s.person(0.85, 0.75, 'staff'); }
  if (k.w > 12) columns(k, k.paint('tiles', l.dado, 1), k.flat(l.trim), k.w * 0.24); for (let w = 9; w < k.w; w += 5) { const m = k.middle(1.6, 1, 0.6); if (m) { for (const z of [0, 0.55]) m.box(0, 0.36, z, 1.6, 0.44, z + 0.45, k.paint('wood', 0xb89070)); m.box(0, 0.44, 0.45, 1.6, 0.85, 0.55, k.paint('wood', 0xb89070)); for (const x of [0.1, 1.4]) m.box(x, 0, 0.1, x + 0.1, 0.36, 0.9, k.flat(0x3c3e40)); } }
  bench(k, ['left', 'right']); bench(k); board(k, ['left', 'right']); radiator(k); vending(k); if (l.worn) scatter(k, [trolley, bags, papers, crates], 3); bike(k); extinguisher(k); bin(k); clock(k);
};
const modern: Hall = (k, l) => {
  const wood = k.paint('wood', 0xd8b890, 2), slat = k.rng.pick<Side>(['left', 'right']); cover(k, k.paint('sidewalk', 0xd0d0cc, 2.4)); band(k, 0, k.ceil, wood, wood, [slat], 0.05); band(k, 2.3, 2.36, k.flat(0xfff0d0, 1), undefined, ['left', 'right'], 0.09);
  for (let v = 1.2; v < k.d; v += 2) for (const u of [0.3, 0.7]) k.lamp(k.w * u, v, 0.22, 0.22); reception(k, wood, 0xf0f0ec, 2.2); parcels(k); kiosk(k); lounge(k, 0xc88848, 0xe0c8a8); for (let w = 12; w < k.w; w += 6) lounge(k, 0x5c8478, 0xe0c8a8);
  // A planted trough to walk round.
  const t = k.middle(1.8, 0.5, 0.7); if (t) { t.box(0, 0, 0, 1.8, 0.45, 0.5, k.flat(0xe8e8e4)); t.box(0.08, 0.45, 0.06, 1.72, 1.05, 0.44, k.paint('leaves', 0xffffff, 0.6)); }
  letters(k, l, 3, ['left', 'right']); bike(k); plant(k); pictures(k, 2, 0x24282c); extinguisher(k);
};
const hotel: Hall = (k, l) => {
  const wood = k.paint('wood', 0x9a7050, 1.6), edge = k.flat(0x5c3c28); band(k, 0, 1.7, wood, edge, ['left', 'right'], 0.05); for (const s of ['left', 'right'] as const) for (let v = 1; v < k.d - 0.5; v += 1.6) slab(k, s, v, v + 0.1, 0, 1.76, 0.08, edge);
  cover(k, k.paint('cloth', l.floor, 1.6), 0.4); for (let v = k.d / 4; v < k.d; v += k.d / 2) chandelier(k, v, 0xc8a050); reception(k, wood, 0x5c3c28, 2.2);
  // Two phone booths, one of which still works.
  const b = k.against(1.7, 0.75, 2.2, 0.8, ['left', 'right']); if (b) { for (const x of [0, 0.82, 1.62]) b.box(x, 0, 0, x + 0.08, 2.2, 0.75, edge); b.box(0, 2.2, 0, 1.7, 2.35, 0.77, wood); for (const x of [0.08, 0.9]) { b.face(x, 0, x + 0.74, 2.2, 0.06, wood); b.box(x + 0.22, 1.1, 0.06, x + 0.5, 1.6, 0.2, k.flat(0x24262a), undefined, false); b.face(x + 0.28, 1.35, x + 0.44, 1.5, 0.21, k.flat(0xc8ccd0)); } }
  letters(k, l, 3, ['left', 'right']); sofa(0x7a3430)(k); lounge(k, 0x7a3430, 0x8a5c40); for (let w = 14; w < k.w; w += 7) lounge(k, 0x4c5c48, 0x8a5c40);
  const c = k.against(0.5, 0.35, 2.2, 0.6, ['left', 'right']); if (c) { c.box(0, 0, 0, 0.5, 2.15, 0.35, wood); c.face(0.08, 1.6, 0.42, 1.95, 0.36, k.flat(0xf0e8d0)); c.face(0.23, 1.75, 0.26, 1.9, 0.365, k.flat(0x1c1c1c)); c.face(0.14, 0.5, 0.36, 1.45, 0.36, k.flat(0x2c1c14)); c.face(0.2, 0.7, 0.3, 0.82, 0.365, k.flat(0xd8b050)); }
  radiator(k); plant(k); plant(k); pictures(k, 2, 0xc8a050);
};

// ---------- basements ----------

const basementHall = (k: Kit, l: Look) => {
  cover(k, k.paint('asphalt', 0xc0bcb4, 2)); lamps(k, 4, 0.9, 0.16, 0xf0f8e8, 0.2); pipes(k, k.rng.shuffle([...RISERS]).slice(0, 3)); band(k, 0, 0.9, k.flat(l.dado, k.glow * 0.8), k.flat(0xe0b830)); doorways(k, l);
  extinguisher(k); breakers(k, ['left', 'right', 'back']); scatter(k, [papers, extinguisher, crates, trolley, ladder, gauges, bags], 2, HALL_SIDES);
};
const hallway = (k: Kit, l: Look) => {
  const homes = k.plan.use === 'homes', office = k.plan.use === 'offices';
  band(k, 0, office ? 0.14 : 1.05, k.paint(l.pick > 0.75 && !office ? 'wood' : 'white', l.pick > 0.75 && !office ? 0xb08868 : l.dado, 2), k.flat(l.trim));
  if (office) { lamps(k, 3.2, 1.1, 0.3, 0xf0f8ff); } else lamps(k, 4, l.pick < 0.5 ? 0.9 : 0.35, l.pick < 0.5 ? 0.25 : 0.35, undefined, l.worn ? 0.3 : 0);
  doorways(k, l, homes); extinguisher(k, ['front', 'right', 'left']); if (!office) radiator(k, ['front']);
  const lived: Thing[] = [plant, papers, bike, crates, board, radiator], rough: Thing[] = [bags, trolley, papers, crates, bike, board], work: Thing[] = [plant, plant, cooler, bin, board, papers];
  scatter(k, office ? work : l.worn ? rough : lived, count(k, 9, 1, 3), HALL_SIDES); pictures(k, office ? 2 : l.worn ? 0 : 1, l.brass, ['front', 'left', 'right']);
};

/** What people keep in lock-ups. */
const mattress = put(1.4, 0.3, 2, 0.6, (s, k) => { s.box(0, 0, 0.03, 1.4, 1.95, 0.25, k.paint('cloth', 0xc8c8d8)); });
const wardrobe = put(1.1, 0.55, 2, 0.6, (s, k) => { s.box(0, 0, 0, 1.1, 1.9, 0.55, k.paint('wood', 0xb89878)); for (const x of [0.03, 0.56]) s.face(x, 0.06, x + 0.5, 1.84, 0.56, k.paint('door')); });
const drums = put(1.4, 0.65, 1, 0.7, (s, k) => { for (const x of [0, 0.72]) drum(s, x, 0, 0, x + 0.62, 0.92, 0.62, k.flat(k.rng.pick([0x2c5c8c, 0xa84030, 0x4c5450]))); });
const motorbike = (k: Kit) => { const s = k.middle(2, 0.75, 0.5) ?? k.against(2, 0.75, 1, 0.5); if (!s) return; const c = k.flat(k.rng.pick([0xb02c28, 0x24282c, 0x2c50a0])), t = k.flat(0x18181a); for (const x of [0, 1.35]) { s.box(x, 0.14, 0.31, x + 0.65, 0.5, 0.44, t); s.box(x + 0.14, 0, 0.32, x + 0.51, 0.64, 0.43, t); } s.box(0.62, 0.2, 0.22, 1.35, 0.6, 0.53, k.paint('metal', 0xb0b4b8, 0.5)); s.box(0.85, 0.6, 0.22, 1.45, 0.9, 0.53, c); s.box(0.1, 0.62, 0.24, 0.9, 0.78, 0.51, t); s.box(1.42, 0.9, 0.02, 1.5, 1.02, 0.73, t); s.box(1.5, 0.75, 0.28, 1.62, 0.95, 0.47, k.flat(0xf0ecd0)); };
const amps = put(1.6, 0.5, 1.4, 0.7, (s, k) => { for (const x of [0, 0.84]) { s.box(x, 0, 0, x + 0.76, 0.75, 0.42, k.flat(0x1c1c20)); s.face(x + 0.06, 0.06, x + 0.7, 0.68, 0.43, k.paint('cloth', 0x4c4c50)); s.box(x + 0.04, 0.75, 0.04, x + 0.72, 1.05, 0.38, k.flat(0x28282c)); s.face(x + 0.08, 0.92, x + 0.68, 0.98, 0.39, k.flat(0xc8b070)); } });
const kitDrums = (k: Kit) => { const s = k.middle(1.4, 1.2, 0.45); if (!s) return; const c = k.flat(k.rng.pick([0xa82c30, 0x2c5c8c, 0xd0a030])), h = k.flat(0xf0ece0); s.box(0.4, 0, 0.6, 1, 0.6, 1, c); s.face(0.45, 0.05, 0.95, 0.55, 1.01, h); s.box(0, 0.35, 0.4, 0.38, 0.75, 0.78, c, h); s.box(1.02, 0.35, 0.4, 1.4, 0.75, 0.78, c, h); s.box(0.42, 0.7, 0.62, 0.68, 0.95, 0.88, c, h); s.box(0.72, 0.7, 0.62, 0.98, 0.95, 0.88, c, h); for (const x of [0, 1]) s.box(x, 1.05, 0.7, x + 0.4, 1.07, 1.1, k.flat(0xd8b850), undefined, false); s.box(0.55, 0, 0.05, 0.85, 0.5, 0.35, k.flat(0x24242a)); };
const shelving = put(1.6, 0.5, 1.9, 0.75, (s, k) => { for (const y of [0.08, 0.7, 1.32]) { s.box(0, y, 0, 1.6, y + 0.04, 0.5, k.paint('metal')); for (let i = 0; i < 3; i++) if (k.rng.chance(0.6)) s.box(0.07 + i * 0.52, y + 0.04, 0.06, 0.5 + i * 0.52, y + k.rng.range(0.25, 0.5), 0.45, k.paint('crate', k.rng.pick([0xffffff, 0xd8c0a0, 0xb0c0c8])), undefined, false); } for (const x of [0, 1.56]) s.box(x, 0, 0, x + 0.04, 1.9, 0.5, k.flat(0x70747a)); });
const sheeted = (k: Kit) => { const s = k.middle(1.7, 1, 0.5) ?? k.against(1.7, 1, 1, 0.5); if (!s) return; const p = k.paint('cloth', k.rng.pick([0xe0dcd0, 0x7088a0, 0xa09878]), 1.5); s.box(0, 0, 0, 1.7, 0.6, 1, p); s.box(0.15, 0.6, 0.1, 1.1, k.rng.range(0.9, 1.3), 0.85, p); };
const LOCKUPS: ((k: Kit) => void)[] = [
  k => { sofa(k.rng.pick([0x8a4a3a, 0x4a6a5c, 0x4a5478]))(k); mattress(k); wardrobe(k); sheeted(k); crates(k); crates(k); bike(k); },
  k => { motorbike(k); workbench(k); drums(k); shelving(k); ladder(k); bin(k); },
  k => { kitDrums(k); amps(k); amps(k); sofa(0x6a4a6a)(k); crates(k); k.hang(0.6, 1.2, 2, k.flat(0xc8553a)); k.hang(0.6, 1.2, 2, k.flat(0xd8b050)); },
  k => { for (let i = 0; i < count(k, 9, 2, 4); i++) shelving(k); pallet(k); trolley(k); },
  k => { for (let i = 0; i < 3; i++) pallet(k); crates(k); drums(k); if (k.rng.chance(0.4)) k.middle(0.5, 0.5, 0.3)?.person(0.25, 0.25, 'worker'); },
  k => { crates(k); papers(k); if (k.rng.chance(0.6)) sheeted(k); },
  k => { for (let i = 0; i < 4; i++) crates(k); bags(k); bags(k); papers(k); papers(k); trolley(k); wardrobe(k); bike(k); },
];

export const SERVICE: Partial<Record<RoomKind, Decorator>> = {
  lobby: k => {
    // The way from the street to the lifts stays open whatever else is here.
    const l = look(k), hall: Hall = k.plan.use === 'offices' ? (l.pick < 0.35 ? marble : l.pick < 0.8 ? corporate : modern) : l.worn ? tenement : l.pick < 0.3 ? marble : l.pick < 0.55 ? hotel : l.pick < 0.8 ? modern : tenement;
    if (hall !== corporate) k.claim(k.w / 2 - 0.9, 0, k.w / 2 + 0.9, k.d); doorways(k, l); k.box(k.w / 2 - 0.7, 0.05, 0.3, k.w / 2 + 0.7, 0.06, 1.2, k.paint('cloth', 0x3c3c40));
    hall(k, l);
  },
  passage: k => {
    const l = look(k), arch = k.d > 6.5 && l.pick > 0.35; lamps(k, 4, l.pick < 0.5 ? 0.7 : 0.3, 0.3, undefined, l.worn ? 0.25 : 0); doorways(k, l); band(k, 0, 1.15, l.pick > 0.6 ? k.paint('tiles', l.dado, 1) : k.flat(l.dado), k.flat(l.trim), ['left', 'right']);
    k.box(0.35, 0.021, 0.25, k.w - 0.35, 0.05, 1.3, k.paint('cloth', 0x4c4840));
    if (arch) { const v = 2.4, p = k.flat(l.trim); for (const [a, b] of [[0, 0.3], [k.w - 0.3, k.w]]) { k.box(a, 0, v, b, k.ceil, v + 0.14, p, p, true); k.claim(a, v - 0.1, b, v + 0.24); } k.box(0.3, 2.25, v, k.w - 0.3, k.ceil, v + 0.14, p); }
    letters(k, l, k.plan.levels.length > 4 ? 3 : 2, ['left', 'right']); board(k, ['left', 'right']); radiator(k, ['left', 'right']); extinguisher(k, ['left', 'right']);
    scatter(k, l.worn ? [bike, bags, papers, crates, trolley] : [bike, plant, papers, radiator], k.d > 7 ? 2 : 1); pictures(k, 1, l.brass);
  },
  corridor: k => {
    const l = look(k); if (k.plan.lift) k.claim(2.85 - k.room.u0, 0.3, 4.4 - k.room.u0, k.d);
    if (k.plan.lift) for (const [a, b, y0, y1] of [[2.9, 3.02, 0, 2.27], [4.2, 4.24, 0, 2.27], [3.02, 4.2, 2.15, 2.21]]) slab(k, 'back', a - k.room.u0, b - k.room.u0, y0, y1, 0.05, k.flat(l.trim));
    if (k.plan.lift) stencil(k.frame('back', 4.28 - k.room.u0, 0, 0.4, 0.04), floorName(k), 0, 1.5, 0.24, k.flat(l.trim));
    if (k.level.n < 0) basementHall(k, l); else hallway(k, l);
    // The way out, over the stairs.
    const u = 1.55 - k.room.u0; k.box(u - 0.28, k.ceil - 0.32, k.d - 0.1, u + 0.28, k.ceil - 0.1, k.d - 0.04, k.flat(0x209048, 1)); k.box(u - 0.2, k.ceil - 0.24, k.d - 0.12, u + 0.2, k.ceil - 0.18, k.d - 0.1, k.flat(0xe8fff0, 1));
  },
  stairs: k => {
    // Flat things only: the steps are not the kit's to know about.
    const l = look(k), s = k.frame('right', 0.45, 0, 0.8, 0.04), t = k.frame('left', 0.1, 0, 0.3, 0.04); stencil(s, floorName(k), 0.05, 1.25, 0.6, k.flat(l.dado), true);
    t.face(0, 0, 0.09, k.ceil, 0.03, k.flat(0xa83a2a)); t.face(0.16, 0, 0.21, k.ceil, 0.03, k.flat(0x84888a)); t.face(-0.03, 1, 0.12, 1.2, 0.035, k.flat(0xd04838));
  },
  staff: k => {
    const l = look(k); lamps(k, 3.4, 1.1, 0.2, 0xf4f8ec, l.worn ? 0.2 : 0); band(k, 0, 1.2, k.flat(l.dado, k.glow * 0.9), k.flat(l.trim)); pipes(k, k.rng.shuffle([...RISERS]).slice(0, 2), 0); doorways(k, l);
    jobs(k, bays(k, k.paint('plaster', 0xa8b0a8, 3), 3.9), [JANITOR, CHANGING, SHOP_FLOOR, WASTE, DELIVERIES, SUPER]); extinguisher(k, ['front']); clock(k);
  },
  boiler: k => {
    lamps(k, 3.2, 0.9, 0.16, 0xffd890, 0.15); const c = k.rng.shuffle([...RISERS]), wide = k.w > k.d, side = k.rng.pick([0, 1]); pipes(k, c.slice(0, 3), side);
    // The main duct, down the other side of the room, with vents and a branch across.
    const duct = k.paint('metal', k.rng.pick([0xc0c4c8, 0xb0a898, 0x98a8b0]), 1.5), y = k.ceil - 0.5, at = side ? 0.25 : (wide ? k.d : k.w) - 0.8, x = (wide ? k.w : k.d) * k.rng.range(0.35, 0.65);
    if (wide) { k.box(0, y, at, k.w, k.ceil - 0.08, at + 0.55, duct); k.box(x, y + 0.05, 0, x + 0.4, k.ceil - 0.1, k.d, duct); } else { k.box(at, y, 0, at + 0.55, k.ceil - 0.08, k.d, duct); k.box(0, y + 0.05, x, k.w, k.ceil - 0.1, x + 0.4, duct); }
    const u = k.w * 0.5, v = k.d * 0.5; k.box(u - 0.25, 0.021, v - 0.25, u + 0.25, 0.03, v + 0.25, k.paint('grille', 0x606468)); k.box(u - 0.9, 0.021, v + 0.3, u + 0.2, 0.026, v + 0.9, k.flat(0x34383a)); band(k, 0, 0.35, k.flat(0x4c4844), k.flat(0x5c5854));
    (k.rng.chance(0.55) ? oldBoiler : newBoilers)(k) || newBoilers(k); airHandler(k); scatter(k, [tank, pumps, chiller, oilTank, tank], count(k, 9, 2, 5)); gauges(k); scatter(k, [workbench, ladder, gauges, pumps, drums, mops, breakers, crates], count(k, 14, 2, 5)); extinguisher(k);
  },
  electrical: k => {
    lamps(k, 3.2, 1.1, 0.16, 0xf0f8ff, 0.1);
    // Cable tray the length of the room, and a rubber mat to stand on.
    k.box(0, k.ceil - 0.3, k.d * 0.42, k.w, k.ceil - 0.24, k.d * 0.42 + 0.4, k.paint('grille', 0x9a9ea0, 0.4)); for (const [i, c] of [0x24262a, 0xa83a2a, 0x3a6a9a].entries()) k.box(0, k.ceil - 0.24, k.d * 0.42 + 0.05 + i * 0.12, k.w, k.ceil - 0.17, k.d * 0.42 + 0.12 + i * 0.12, k.flat(c));
    k.box(0.5, 0.021, k.d * 0.32, k.w - 0.5, 0.04, k.d * 0.66, k.flat(0x2c2e30)); band(k, 0, 0.12, k.flat(0xe0b830), undefined, undefined, 0.02);
    jobs(k, bays(k, k.paint('panel', 0xa0a4a4, 3), 4.6), [INTAKE, BACKUP, NETWORK, GRID]); if (k.w < 8) switchgear(k); extinguisher(k, ['front']);
    k.hang(0.4, 1.4, 1.75, k.flat(0xe8c030));
  },
  laundry: k => {
    const l = look(k), row1 = k.rng.pick<Side>(['left', 'right']), row2: Side = row1 === 'left' ? 'right' : 'left', tint = k.rng.pick([0xffffff, 0xe8e0c8, 0xc8d8e0, 0xd0e0d0]); lamps(k, 2.8, 1.1, 0.22, 0xf0f8ff, l.worn ? 0.2 : 0); band(k, 1.25, 1.35, k.flat(l.dado)); doorways(k, l); pipes(k, [0x3a6a9a, 0xb0b4b4], 0);
    row(k, 0.7, 7, 0.7, 1, 0.75, (s, i, x) => { if (!i) s.box(0, 0, 0, s.w, 0.92, 0.7, k.flat(tint), k.flat(0xd0d0cc)); s.face(x + 0.02, 0.04, x + 0.68, 0.9, 0.71, k.paint('washer', tint)); }, [row1], 2);
    // Dryers are stacked two high.
    row(k, 0.75, 4, 0.75, 1.9, 0.75, (s, i, x) => { if (!i) s.box(0, 0, 0, s.w, 1.85, 0.75, k.flat(0xb8bcc0)); for (const y of [0.05, 0.95]) s.face(x + 0.03, y, x + 0.72, y + 0.86, 0.76, k.paint('washer', 0xc0c8cc)); if (!i) up(k, s, s.w / 2, 0.3, 0.12, 1.85, k.paint('metal', 0xc8ccd0)); }, [row2], 1);
    const t = k.w > 4.4 && k.d > 7 ? k.middle(1.8, 0.7, 0.7) : k.against(1.5, 0.6, 1, 0.7, [row2, 'back', 'front']); if (t) { t.box(0, 0.82, 0, t.w, 0.88, t.d, k.flat(0xe8e4d8)); for (const x of [0.05, t.w - 0.13]) t.box(x, 0, 0.06, x + 0.08, 0.82, t.d - 0.06, k.flat(0x70747a)); let x = 0.15; for (let i = 0; i < 3; i++) { t.box(x, 0.88, 0.12, x + 0.32, 0.88 + k.rng.range(0.08, 0.3), 0.48, k.paint('cloth', k.rng.pick([0xf0f0f0, 0x7898c0, 0xc87868, 0xd8c070])), undefined, false); x += 0.42; } }
    const b = k.against(1.1, 0.5, 0.6, 0.65); if (b) for (const x of [0, 0.58]) { b.box(x, 0, 0, x + 0.5, 0.4, 0.42, k.paint('grille', k.rng.pick([0x78a0c8, 0xe0e0dc, 0xd890a0])), k.paint('cloth', k.rng.pick([0xd8d8e0, 0xa8b8d0, 0xd0a898]))); }
    const v = k.against(0.6, 0.35, 1.8, 0.7); if (v) { v.box(0, 0.7, 0, 0.6, 1.7, 0.3, k.flat(0x3c6ca0)); v.face(0.05, 0.95, 0.55, 1.6, 0.31, k.paint('shelf')); v.face(0.1, 0.75, 0.3, 0.88, 0.31, k.flat(0xd0d4d8)); }
    bench(k); board(k); bin(k); clock(k); if (k.rng.chance(0.45)) k.middle(0.5, 0.5, 0.2)?.person(0.25, 0.25, 'resident');
  },
  lockup: k => {
    k.lamp(k.w / 2, k.d / 2, 0.25, 0.25, 0xffd890); if (k.d > 7) k.lamp(k.w / 2, k.d * 0.2, 0.25, 0.25, 0xffd890); doorways(k, look(k)); pipes(k, [k.rng.pick(RISERS), 0x84888a]); k.box(0, k.ceil - 0.04, k.d / 2 - 0.02, k.w, k.ceil - 0.01, k.d / 2 + 0.02, k.flat(0x54585a));
    const what = k.rng.pick(LOCKUPS); if (!k.bare) what(k);
  },
};
