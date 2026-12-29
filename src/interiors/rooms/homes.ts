import { Rng } from '../../core/rng';
import * as M from '../../render/models';
import { UPSCALE, loveseat, type UpscaleKey } from '../../render/upscaleSet';
import type { Rect, RoomKind, UnitKind } from '../../world/interior';
import type { Decorator, Kit, Side, Skin, Spot } from '../kit';

const walls = (tex: 'wallpaper' | 'plaster' | 'brick', colors: number[], floor: Skin['floor'][], glow: number, ceil?: Skin['ceil']): Skin[] => colors.map((color, i) => ({ wall: { tex, color }, floor: floor[i % floor.length], ceil, glow }));
const BOARDS: Skin['floor'][] = [{ tex: 'wood' }, { tex: 'wood', color: 0xd8c8b8 }, { tex: 'fabric', color: 0x9a8a70, scale: 2 }, { tex: 'wood', color: 0xb89070 }, { tex: 'fabric', color: 0x7a8a88, scale: 2 }];
/**
 * Flats, studios, lofts and penthouses. Every list has five entries, so a home gets the same one in all its rooms:
 * cream, sage, dusty pink, powder blue and ochre.
 */
export const HOME_SKINS: Partial<Record<RoomKind | 'skyloft' | 'openplan' | 'househall', Skin | Skin[]>> = {
  living: walls('wallpaper', [0xf4e4c4, 0xc0d4b4, 0xe8c0b4, 0xb8ccdc, 0xe4c480], BOARDS, 0.85), studio: walls('plaster', [0xf0e4cc, 0xc4d8bc, 0xe8c8bc, 0xc0d0dc, 0xe4cc98], BOARDS, 0.85),
  bedroom: walls('wallpaper', [0xe4d8c8, 0xb4ccb8, 0xe0b8c0, 0xb0b8d8, 0xd8b888], [{ tex: 'fabric', color: 0x9a8a7c, scale: 2 }, { tex: 'wood', color: 0xd8c8b8 }, { tex: 'fabric', color: 0x8a6a74, scale: 2 }, { tex: 'fabric', color: 0x6a748c, scale: 2 }, { tex: 'wood', color: 0xb89070 }], 0.75),
  kitchen: walls('plaster', [0xf0e8cc, 0xd0dcc4, 0xecd4c8, 0xd0dce4, 0xecd8a8], [{ tex: 'tiles', scale: 2 }, { tex: 'tiles', color: 0xc8e0c8, scale: 2 }, { tex: 'tiles', color: 0xf0c8b8, scale: 1.6 }, { tex: 'tiles', color: 0xb8d0e8, scale: 2 }, { tex: 'tiles', color: 0xe8c898, scale: 1.6 }], 0.95),
  bath: [0xe8e4d8, 0xb8dcc8, 0xecc4c4, 0xb8d4e8, 0xe8d4a8].map(color => ({ wall: { tex: 'tiles', color, scale: 1.4 }, floor: { tex: 'tiles', color: 0xa8b0b0, scale: 0.8 }, glow: 0.95 })),
  study: { wall: { tex: 'wood', color: 0xb08c70, scale: 3 }, floor: { tex: 'wood', color: 0xb89878 }, glow: 0.75 },
  loft: walls('brick', [0xd09080, 0xd8d4cc, 0xb87860, 0xa8a4a8, 0xc8a080], [{ tex: 'wood', color: 0xc8b098 }, { tex: 'sidewalk', color: 0xc0bcb8 }, { tex: 'wood', color: 0x9a7a60 }], 0.85, { tex: 'wood', color: 0x8a7868, scale: 3 }),
  househall: walls('wallpaper', [0xe8dcc0, 0xc8d4c0, 0xe4c8c0, 0xc4ccd8, 0xe0c890], BOARDS, 0.8),
  // The tall penthouses: exposed brick and boards under timber, or white walls and pale stone.
  skyloft: walls('brick', [0xc08870, 0xe0dcd4, 0x9a6a5c, 0x8c8a90, 0xc8a888], [{ tex: 'wood', color: 0xb89878 }, { tex: 'sidewalk', color: 0xb0aca8 }, { tex: 'wood', color: 0x7a5a44 }], 1, { tex: 'wood', color: 0x6a5848, scale: 3 }),
  openplan: walls('plaster', [0xf8f6f0, 0xe8e8e4, 0x4a4e56, 0xf0e8dc, 0xd8d4cc], [{ tex: 'marble', color: 0xf8f4ec, scale: 2 }, { tex: 'wood', color: 0xd8c4a8 }, { tex: 'sidewalk', color: 0xd0ccc4 }], 1, { tex: 'white', color: 0xf0eee8 }),
  penthouse: walls('plaster', [0xf0ece4, 0xd8dcd8, 0xecd8cc, 0xc4ccd8, 0xe4d4b0], [{ tex: 'marble', color: 0xf0e8dc, scale: 2 }, { tex: 'marble', color: 0x6a6e74, scale: 2 }, { tex: 'wood', color: 0xa87858 }], 1),
};

/** Who lives here. Decides the colours and belongings in every room of the home. */
type Life = 'family' | 'music' | 'hacker' | 'stash' | 'retired' | 'rich';
interface Look { life: Life; wood: number; cloth: number; second: number; cabinet: number; top: number; print: number; curtain: number; /** Which room somebody is in, if anybody is home. */ at: 'main' | 'kitchen' | 'bedroom' | null; party: boolean }
const CLOTH = [0x8a4a3a, 0x4a6a5c, 0x4a5478, 0x9a7a4a, 0x6a4a6a, 0x7a7468], BRIGHT = [0xe08060, 0x60a8b0, 0xe8c060, 0xa878b8, 0x78b080, 0xd890a0];
const CREAM = 0xf0f0ec, DARK = 0x26262a, BLACK = 0x18181c;
/** Rough triangles for each one counted below, which were counted when furniture was made of boxes. */
const COST = 2.2;
/** Share of the floor's triangles each kind of room may use, and the most any one room may have. */
const WEIGHT: Partial<Record<RoomKind, number>> = { living: 5, studio: 5, bedroom: 3.5, study: 3, kitchen: 3.5, bath: 2.5, loft: 9, penthouse: 9 }, FLOOR_TRIANGLES = 8800, SHELL = 100, ROOM_TRIANGLES = 3200;
/** What a floor with a loft penthouse on it may come to with its upscale furniture in, under the game's ceiling of 12,000. */
const UPSCALE_FLOOR = 11900;
/** Triangles in each upscale piece used here. */
const GRAND: Partial<Record<UpscaleKey, number>> = { sofa: 750, lounge: 730, armchair: 525, coffeeTable: 170, rug: 450, homeBar: 755, drinksCart: 750, wineRack: 1295, sideboard: 225, floorLamp: 275, ceilingLight: 1020, art: 60, sculpture: 325, tallPlant: 465 };

/** Half the width of a person, and the spacing of the points checked when making sure they can get about. */
const BODY = 0.36, CELL = 0.2, SCRATCH = new Uint8Array(20000), QUEUE = new Uint16Array(20000);
const clampTo = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

/** One room of a home while it is being furnished. Pieces go in by importance, and stop when the room's share of triangles is spent. */
class Home {
  readonly look: Look; readonly unit: UnitKind; readonly limit: number; private from: number; private nx: number; private ny: number; private grid: Uint8Array; private door = { u: 0, v: 0 };
  constructor(readonly k: Kit) {
    const { room, level, plan } = k, l = plan.lot;
    this.nx = Math.max(1, Math.floor((k.w - BODY * 2) / CELL) + 1); this.ny = Math.max(1, Math.floor((k.d - BODY * 2) / CELL) + 1); this.grid = new Uint8Array(this.nx * this.ny);
    this.unit = plan.units.get(room.place)?.kind ?? 'flat';
    // The same for every room of one home, and different between homes and cities.
    const r = new Rng((Math.imul(room.place + 1, 0x9e3779b1) ^ Math.imul(Math.round((l.x1 - l.x0) * 977 + (l.z1 - l.z0) * 7919), 0x85ebca6b)) >>> 0), rich = this.unit === 'penthouse';
    const life: Life = rich ? 'rich' : r.weighted<Life>([['family', 5], ['music', 3], ['hacker', 2], ['stash', this.unit === 'loft' ? 1 : 2], ['retired', this.unit === 'loft' ? 0 : 3]]);
    this.look = {
      life, wood: rich ? r.pick([0x8a5a44, 0x5a4a44, 0xd8c8b4]) : r.pick([0xffffff, 0xd8b088, 0xb08868, 0xf0dcc0]), cloth: rich ? r.pick([0xe8e0d4, 0x3a3a44, 0x7a2f3a, 0xb89a68]) : r.pick(CLOTH), second: r.pick(CLOTH),
      cabinet: rich ? r.pick([0x3a4048, 0xf0f0f0, 0x6a4a3c]) : r.pick([0xe8dcc4, 0xb0c8b8, 0xc89868, 0xe8e8e4, 0xa8bcd0, 0xd8b878]), top: r.pick([0x5a5650, 0xc8c0b0, 0x7a4a3a, 0x3a4a48]),
      print: r.pick(BRIGHT), curtain: rich ? r.pick([0xe8e0d0, 0x8a3038, 0x50586a]) : r.pick([0xe8dcc0, ...BRIGHT]), at: r.chance(rich ? 0.7 : 0.45) ? r.pick(['main', 'main', 'kitchen', 'bedroom'] as const) : null, party: rich && r.chance(0.4),
    };
    const homes = level.rooms.reduce((n, q) => n + (WEIGHT[q.kind] ?? 0), 0);
    this.limit = Math.min(ROOM_TRIANGLES, ((FLOOR_TRIANGLES - level.rooms.length * SHELL) * (WEIGHT[room.kind] ?? 1)) / homes);
    this.from = k['m'].triangles;
  }
  /**
   * Draws a piece of upscale furniture if it still fits. They are far heavier than the rest, so they go by what the floor
   * can hold once every room has had its share, and are not counted against this room's.
   */
  grand(key: UpscaleKey, draw: () => void) {
    if (!this.fine(GRAND[key]!)) return false;
    const before = this.k['m'].triangles; draw(); this.spent += this.k['m'].triangles - before; return true;
  }
  fine(triangles: number) {
    const { level } = this.k, homes = level.rooms.reduce((n, q) => n + (WEIGHT[q.kind] ?? 0), 0), each = (FLOOR_TRIANGLES - level.rooms.length * SHELL) / homes;
    const floor = level.rooms.reduce((n, q) => n + SHELL + Math.min(ROOM_TRIANGLES, each * (WEIGHT[q.kind] ?? 1)), 0);
    return this.spent + triangles <= UPSCALE_FLOOR - floor;
  }
  get wood() { return this.k.paint('wood', this.look.wood); }
  get cloth() { return this.k.paint('cloth', this.look.cloth); }
  /** Whether something of this many triangles still fits the room's share. */
  can(cost: number) { return this.k['m'].triangles - this.from - this.spent + cost * COST <= this.limit; }
  /** Triangles of upscale furniture in the room, which are not counted against its share. */
  private spent = 0;
  /** Set in a loft penthouse, where any sofa is an upscale one. */
  grandSeats = false;
  /**
   * Space against a wall, in a corner where possible. Null when there is no room, no budget, or it would shut off part
   * of the floor. `bulk` lists the parts that stand in the way, as x0, z0, x1, z1, when that isn't the whole piece.
   */
  put(cost: number, w: number, d: number, h = 1, gap = 0, sides: Side[] = this.k.rng.shuffle<Side>(['left', 'right', 'back', 'front']), at: 'corner' | 'centre' | 'any' = 'any', bulk?: number[][]): Spot | null {
    // A cost below zero has been checked already, against the whole floor (see `fine`).
    const { k } = this; if (cost >= 0 && !this.can(cost)) return null;
    for (const s of sides) {
      const spare = (s === 'front' || s === 'back' ? k.w : k.d) - w; if (spare < 0) continue;
      const from = k.rng.next(), tries = at === 'corner' ? (from < 0.5 ? [0, 1] : [1, 0]) : at === 'centre' ? [0.5, 0.35, 0.65, 0.2, 0.8, 0, 1] : Array.from({ length: 12 }, (_, i) => (from + i / 12) % 1);
      for (const t of tries) {
        const a = Math.round(t * spare * 20) / 20, r = k['strip'](s, a, 0, a + w, d + gap); if (!k.free(r.u0, r.v0, r.u1, r.v1) || (h > 0.8 && k['glazed'](s, a, w))) continue;
        const solid = (bulk ?? [[0, 0, w, d]]).map(([x0, z0, x1, z1]) => k['strip'](s, a + x0, z0, a + x1, z1)); if (!this.walkable(solid)) continue;
        const c = k['strip'](s, a, 0, a + w, d); k.claim(c.u0, c.v0, c.u1, c.v1); this.settle(solid); return k.frame(s, a, 0, w, d);
      }
    }
    return null;
  }
  /** Marks what a person can't stand on because of these, in a grid over the room. */
  private mark(grid: Uint8Array, rects: Rect[]) {
    for (const o of rects) {
      const i0 = Math.max(0, Math.ceil((o.u0 - BODY * 2 + 0.001) / CELL)), i1 = Math.min(this.nx - 1, Math.floor((o.u1 - 0.001) / CELL)), j1 = Math.min(this.ny - 1, Math.floor((o.v1 - 0.001) / CELL));
      if (i1 >= i0) for (let j = Math.max(0, Math.ceil((o.v0 - BODY * 2 + 0.001) / CELL)); j <= j1; j++) grid.fill(1, j * this.nx + i0, j * this.nx + i1 + 1);
    }
  }
  private settle(rects: Rect[]) { this.mark(this.grid, rects); }
  /** Whether nearly all the empty floor can still be walked to from the door once these are in place, with enough of it left to move about. */
  private walkable(more: Rect[]) {
    const { k, nx, ny } = this, n = nx * ny, grid = SCRATCH.subarray(0, n); grid.set(this.grid); this.mark(grid, more);
    const at = Math.round(clampTo((this.door.v - BODY) / CELL, 0, ny - 1)) * nx + Math.round(clampTo((this.door.u - BODY) / CELL, 0, nx - 1)); if (grid[at]) return false;
    let end = 1; QUEUE[0] = at; grid[at] = 2;
    const visit = (c: number) => { if (!grid[c]) { grid[c] = 2; QUEUE[end++] = c; } };
    for (let q = 0; q < end; q++) { const c = QUEUE[q], x = c % nx; if (x) visit(c - 1); if (x < nx - 1) visit(c + 1); if (c >= nx) visit(c - nx); if (c + nx < n) visit(c + nx); }
    let lost = 0; for (let c = 0; c < n; c++) if (!grid[c]) lost++;
    return lost * CELL * CELL < 0.7 && end > n * (k.room.kind === 'bath' || k.room.kind === 'kitchen' ? 0.1 : 0.3);
  }
  corner(cost: number, w: number, d: number, h = 1, gap = 0, sides?: Side[]) { return this.put(cost, w, d, h, gap, sides, 'corner') ?? this.put(cost, w, d, h, gap, sides); }
  /** Space away from the walls, with a way round it that nothing later may block. */
  middle(cost: number, w: number, d: number) {
    const { k } = this, g = 0.75; if (!this.can(cost)) return null;
    for (let i = 0; i < 16; i++) {
      const u = g + k.rng.next() * (k.w - w - g * 2), v = g + k.rng.next() * (k.d - d - g * 2), r = { u0: u, v0: v, u1: u + w, v1: v + d }; if (u < g || v < g || !k.free(u, v, u + w, v + d) || !this.walkable([r])) continue;
      k.claim(u - g, v - g, u + w + g, v + d + g); this.settle([r]); return k.frame('back', u, k.d - v - d, w, d);
    }
    return null;
  }
  /** Keeps a way through between the doors of this room, so furniture never cuts a home in two. */
  lanes() {
    const { k } = this, { room: r, level } = k, H = 0.4;
    const ends = level.openings.flatMap(o => {
      const e = 0.2, u0 = o.along === 'u' ? o.u - o.w / 2 : o.u - e, u1 = o.along === 'u' ? o.u + o.w / 2 : o.u + e, v0 = o.along === 'v' ? o.v - o.w / 2 : o.v - e, v1 = o.along === 'v' ? o.v + o.w / 2 : o.v + e;
      return u1 > r.u0 && u0 < r.u1 && v1 > r.v0 && v0 < r.v1 ? [{ o, u0: u0 - r.u0, u1: u1 - r.u0, v0: v0 - r.v0, v1: v1 - r.v0 }] : [];
    }).sort((a, b) => Number(b.o.type === 'unit') - Number(a.o.type === 'unit') || Number(!!b.o.type) - Number(!!a.o.type));
    const [first, ...rest] = ends; if (!first) return;
    const u = clampTo((first.u0 + first.u1) / 2, H, k.w - H), v = clampTo((first.v0 + first.v1) / 2, H, k.d - H); this.door = { u, v };
    for (const e of rest) {
      const x = clampTo(u, Math.max(H, e.u0 + H), Math.min(k.w - H, e.u1 - H)), y = clampTo(v, Math.max(H, e.v0 + H), Math.min(k.d - H, e.v1 - H));
      // Step away from the wall first, then along the room, then to the other door.
      const bend = first.o.along === 'u' && e.o.along === 'u' ? k.d / 2 : first.o.along === 'u' ? y : v;
      k.claim(u - H, Math.min(v, bend) - H, u + H, Math.max(v, bend) + H); k.claim(Math.min(u, x) - H, bend - H, Math.max(u, x) + H, bend + H); k.claim(x - H, Math.min(y, bend) - H, x + H, Math.max(y, bend) + H);
    }
  }
  /** Curtains or a blind at every window, and a radiator below one of them. */
  windows() {
    const { k } = this, { room: r, level } = k, groups: { side: Side; a: number; b: number; y0: number; y1: number }[] = [];
    for (const [side, edge] of [['front', 0], ['back', 1]] as const) {
      if (edge ? r.v1 < k.level.rooms.reduce((m, q) => Math.max(m, q.v1), 0) - 0.01 : r.v0 > 0.5) continue;
      for (const p of (k.windows as (typeof k.windows[number] & { y0: number; y1: number })[]).filter(q => q.v0 === edge).sort((a, b) => a.u0 - b.u0)) {
        const a = Math.max(0, p.u0 - r.u0), b = Math.min(k.w, p.u1 - r.u0), last = groups[groups.length - 1]; if (b - a < 0.2) continue;
        if (last?.side === side && a - last.b < 0.7) last.b = b; else groups.push({ side, a, b, y0: p.y0 - level.y, y1: p.y1 - level.y });
      }
    }
    const blind = this.look.life === 'hacker' || this.look.life === 'stash', p = k.paint('curtain', this.look.curtain), slats = k.paint('siding', 0xe8e4d8, 0.8);
    groups.forEach((g, i) => {
      if (!this.can(6)) return;
      const a = Math.max(0, g.a - 0.3), b = Math.min(k.w, g.b + 0.3), s = k.frame(g.side, a, 0, b - a, 0.1), top = Math.min(k.ceil - 0.02, g.y1 + 0.12), wide = Math.min(0.45, (b - a) * 0.28);
      if (blind) s.face(0.1, g.y1 - (g.y1 - g.y0) * k.rng.range(0.25, 0.8), b - a - 0.1, top, 0.05, slats);
      else { M.curtain(s.art, 0, wide, 0.1, top - 0.03, 0.02, p); M.curtain(s.art, b - a - wide, b - a, 0.1, top - 0.03, 0.02, p); s.art.tube(0, top - 0.02, 0.05, b - a, top - 0.02, 0.05, 0.018, k.flat(0x6a5040), 0.018, 6, true); }
      const w = Math.min(1.2, g.b - g.a), c = (g.a + g.b - w) / 2, f = k['strip'](g.side, c, 0, c + w, 0.14);
      if (!i && g.y0 > 0.7 && this.can(12) && k.free(f.u0, f.v0, f.u1, f.v1)) { k.claim(f.u0, f.v0, f.u1, f.v1); M.radiator(k.frame(g.side, c, 0, w, 0.14).art, w - 0.05, 0.62, 0xe8e4d8); }
    });
  }
  /** Pictures, one to a wall so that they never overlap. */
  art(n: number) { const { k } = this, sides = k.rng.shuffle<Side>(['left', 'right', 'back']); for (let i = 0; i < Math.min(n, 3) && this.can(2); i++) { const w = k.rng.range(0.45, this.look.life === 'rich' ? 1.5 : 0.8), h = Math.min(1, w * k.rng.range(0.8, 1.35)); k.hang(w, 1.62 - h / 2, 1.62 + h / 2, k.paint('art', k.rng.pick(BRIGHT)), [sides[i]], k.paint('grain', this.look.life === 'rich' ? 0xb89858 : 0x6a4830, 0.6)); } }
  /** Somebody who lives here, when this is the room they are in. */
  /** Puts whoever is home on the sofa if there is one, so set it before calling `resident`. */
  sofa: (() => void) | null = null;
  resident(where: Look['at']) { const { k } = this; if (this.look.at === where && this.sofa) this.sofa(); else if (this.look.at === where) k.middle(0.5, 0.5, 0.15)?.person(0.25, 0.25, 'resident'); }
}

// Furniture. Each piece is drawn into a spot, with z running out from the wall. Only the bulk of a piece is solid.
/** A sofa. `turned` puts its back to the room, so that it faces the wall. */
const sofa = (h: Home, s: Spot, x: number, z: number, w: number, turned = false) => {
  h.sofa ??= () => s.sitter(x + w * 0.56, turned ? z + 0.34 : z + 0.51, 'resident', 0, turned ? -1 : 1, 0.46);
  if (h.grandSeats && w >= 1.89) {
    // A deeper leather seat, its front toward the table, in two or three places as the space allows.
    const long = w >= 2.64, wide = long ? 2.64 : 1.89, c = x + w / 2, mid = turned ? z + 0.36 : z + 0.54;
    if (h.grand(long ? 'sofa' : 'armchair', () => (long ? UPSCALE.sofa : loveseat)(s.art.at(c, 0, mid, turned ? Math.PI : 0)))) { s.solid(c - wide / 2, 0, mid - 0.53, c + wide / 2, 0.7, mid + 0.53); return; }
  }
  const throws = h.can(26) ? [h.look.print, h.look.second].slice(0, w > 1.7 ? 2 : 1) : []; M.sofa(turned ? s.art.at(x + w, 0, z + 0.85, Math.PI) : s.art.at(x, 0, z), w, 0.85, h.look.cloth, { throws }); s.solid(x, 0, z, x + w, 0.7, z + 0.85);
};
const screen = (k: Kit) => (k.rng.chance(0.55) ? k.paint('art', k.rng.pick([0x7ab0d0, 0xb0d8a0, 0xe0a878]), undefined, 1) : k.flat(0x20262c, 1));
/** The television, on its stand or on the wall in a penthouse, with whatever goes with it. */
const tv = (h: Home, s: Spot, x: number) => {
  const { k, look } = h;
  if (look.life === 'rich') { s.box(x - 0.9, 0.1, 0, x + 0.9, 0.42, 0.4, k.flat(BLACK), k.paint('marble')); s.box(x - 0.8, 0.85, 0, x + 0.8, 1.75, 0.07, k.flat(BLACK), undefined, false); s.face(x - 0.76, 0.89, x + 0.76, 1.71, 0.08, screen(k)); return; }
  if (look.life === 'stash') s.box(x - 0.4, 0, 0, x + 0.4, 0.42, 0.45, k.paint('crate')); else { const a = s.art.at(x - 0.6, 0, 0); s.solid(x - 0.6, 0, 0, x + 0.6, 0.42, 0.45); a.block(0, 0.38, 0, 1.2, 0.42, 0.46, h.wood); a.block(0, 0.06, 0, 1.2, 0.1, 0.45, h.wood); for (const q of [0, 0.58, 1.16]) a.box(q, 0, 0, q + 0.04, 0.38, 0.44, h.wood, undefined, false); a.box(0.04, 0.1, 0, 1.16, 0.38, 0.03, k.flat(DARK)); a.block(0.1, 0.1, 0.08, 0.5, 0.19, 0.4, k.flat(0x34363c)); a.face(0.32, 0.13, 0.46, 0.16, 0.404, k.flat(0x50e080, 1)); a.box(0.68, 0.1, 0.1, 1.1, 0.32, 0.36, k.paint('covers', 0xffffff, 0.5), undefined, false); }
  M.tubeTv(s.art, x - 0.36, 0.42, 0, 0.72, screen(k), k.rng.pick([0x2c2c30, 0x5a4030, 0x3a3c40])); if (look.life !== 'stash') { const m = k.flat(0xb0b4b8); for (const e of [-0.22, 0.2]) s.art.tube(x, 0.96, 0.2, x + e, 1.3, 0.16, 0.005, m, 0.003, 3); }
};
/** Speakers and a hi-fi with records under it. */
const hifi = (h: Home) => {
  const { k } = h, s = h.put(44, 1.7, 0.42, 1.1); if (!s) return;
  s.box(0.4, 0, 0, 1.3, 0.6, 0.4, h.wood); s.face(0.44, 0.06, 1.26, 0.54, 0.41, k.paint('shelf')); s.box(0.55, 0.6, 0.05, 1.15, 0.82, 0.36, k.flat(0x3a3a40), undefined, false); s.face(0.6, 0.7, 0.9, 0.78, 0.37, k.flat(0x50e0a0, 1));
  for (const x of [0, 1.35]) { M.speaker(s.art, x, 0.04, 0.34, 1.05, 0.34); s.solid(x, 0, 0.04, x + 0.34, 1.05, 0.38); }
};
/** Sofa, low table and rug facing the television. The heart of every living space. */
const seating = (h: Home, big = false) => {
  const { k, look } = h, { rng } = k; if (!h.can(100)) return false;
  for (const side of rng.shuffle<Side>(['left', 'right', 'left', 'right', 'front', 'back'])) {
    const across = side === 'left' || side === 'right' ? k.w : k.d;
    for (const w of big ? [3.1, 2.6, 2.1] : [2.3, 1.9, 1.6]) for (const d of across <= 4.7 ? [across, 3.2] : [3.7, 3.1]) {
      if (d < 2.7) continue; const z = d - 0.9, t = Math.max(1.25, z - 0.95);
      const s = h.put(100, w, d, side === 'front' || side === 'back' ? 1 : 0.7, 0, [side], rng.chance(0.5) ? 'corner' : 'centre', [[w / 2 - 0.6, 0, w / 2 + 0.6, 0.45], [w / 2 - 0.45, t, w / 2 + 0.45, t + 0.5], [w * 0.05, z, w * 0.95, d]]); if (!s) continue;
      s.box(w * 0.08, 0.021, t - 0.45, w * 0.92, 0.034, z + 0.3, k.paint('rug', look.second), undefined, false);
      tv(h, s, w / 2); sofa(h, s, w * 0.05, z, w * 0.9, true);
      const stash = look.life === 'stash', top = look.life === 'rich' ? k.paint('marble') : h.wood; s.solid(w / 2 - 0.45, 0, t, w / 2 + 0.45, 0.38, t + 0.5); const low = s.art.at(w / 2 - 0.45, 0, t); if (stash) M.carton(low, 0, 0, 0, 0.9, 0.38, 0.5); else { M.table(low, 0.9, 0.5, 0.38, top, h.wood); if (h.can(20)) { M.mug(low, 0.72, 0.38, 0.16, look.print); M.books(low, 0.08, 0.38, 0.12, 2, k.rnd); } }
      if (big && w > 2.5 && z - t > 0.9 && h.can(10)) { s.solid(w * 0.05, 0, z - 0.75, w * 0.05 + 0.8, 0.42, z); s.art.block(w * 0.05 + 0.02, 0.08, z - 0.73, w * 0.05 + 0.78, 0.28, z, h.cloth); s.art.cushion(w * 0.05, 0.26, z - 0.75, w * 0.05 + 0.8, 0.45, z + 0.05, h.cloth, 0.06, 0.025); }
      if (h.can(24)) {
        if (stash) for (const [a, c] of [[-0.3, 0x6a9a68], [0.05, 0xe8e4d8]]) s.box(w / 2 + a, 0.38, t + 0.12, w / 2 + a + 0.22, 0.46, t + 0.34, k.flat(c), undefined, false);
      }
      return true;
    }
  }
  // Too narrow to sit back from the screen: a sofa and a set wherever each fits.
  const a = h.put(60, 1.6, 0.85, 0.7, 0.4); if (a) sofa(h, a, 0, 0, 1.6); const b = h.put(40, 1.2, 0.46, 1, 0.3); if (b) tv(h, b, 0.6);
  return !!a;
};
const bed = (h: Home, wide: number) => {
  const { k, look } = h, rich = look.life === 'rich', floor = look.life === 'stash';
  for (const w of [wide, 1.4, 1]) {
    if (w > wide) continue;
    const s = h.corner(70, w, 2.05, 0.75, 0, k.rng.shuffle<Side>(['left', 'right', 'back', 'front'])); if (!s) continue;
    const y = floor ? 0.2 : 0.45;
    if (!floor) { M.bed(s.art, w, 2.03, h.wood, CREAM, look.print, rich ? 1.15 : 0.85, rich); s.solid(0, 0, 0, w, 0.5, 2.03); return s; }
    s.box(0, 0, 0.03, w, y, 2, k.paint('cloth', 0xd8d0c0));
    s.box(-0.01, y - 0.14, 0.6, w + 0.01, y + 0.07, 2.04, k.paint('cloth', look.print), undefined, false);
    for (const x of w > 1.2 ? [0.1, w / 2 + 0.05] : [0.15]) s.box(x, y, 0.12, x + (w > 1.2 ? w / 2 - 0.15 : w - 0.3), y + 0.13, 0.48, k.flat(CREAM), undefined, false);
    return s;
  }
  return null;
};
const wardrobe = (h: Home) => { const s = h.corner(40, 1.2, 0.58, 2, 0.4) ?? h.put(40, 0.8, 0.55, 2, 0.4); if (!s) return; M.wardrobe(s.art, s.w, 2.05, 0.55, h.wood); s.solid(0, 0, 0, s.w, 2.05, 0.55); };
const dresser = (h: Home) => { const { k } = h, s = h.put(48, 1, 0.45, 1.9, 0.4); if (!s) return; M.drawers(s.art, 1, 0.8, 0.44, h.wood, 2, 3); s.solid(0, 0, 0, 1, 0.8, 0.44); M.picture(s.art, 0.15, 0.95, 0.7, 0.8, h.wood, k.flat(0xb0c8d0)); if (h.can(20)) { M.bottle(s.art, 0.15, 0.8, 0.2, 0xc890a8, 0xe8d0b0, 0.14); s.art.block(0.7, 0.8, 0.12, 0.9, 0.88, 0.28, k.paint('wood', 0xa06848)); } };
const shelf = (h: Home, sides?: Side[]) => { const { k } = h, w = k.rng.pick([0.8, 1.2]), s = h.put(90, w, 0.32, 1.9, 0.2, sides); if (!s) return; M.bookcase(s.art, w, 1.9, h.wood, k.rnd); s.solid(0, 0, 0, w, 1.9, 0.3); };
const standingLamp = (h: Home) => { const s = h.corner(40, 0.4, 0.4, 1.7); if (!s) return; M.floorLamp(s.art, 0.2, 0.2, 1.68, h.look.life === 'music' ? h.look.print : 0xffe4b0); s.solid(0.1, 0, 0.1, 0.3, 1.6, 0.3); };
const plant = (h: Home) => { const { k } = h, s = h.corner(60, 0.5, 0.5, 1.4); if (!s) return; M.plant(s.art, 0.25, 0.25, k.rng.range(0.9, 1.7), k.rng.pick([0xa85a3a, 0xe0dcd0, 0x3a5a6a]), k.rnd); s.solid(0.08, 0, 0.08, 0.42, 0.9, 0.42); };
/** A desk with a computer. Hackers get a wall of screens and a drone on the bench. */
const desk = (h: Home, wide = h.look.life === 'hacker') => {
  const { k } = h, w = wide ? 1.9 : 1.2, s = h.put(wide ? 120 : 76, w, 1.25, 1.2) ?? (wide ? h.put(76, 1.2, 1.25, 1.2) : null); if (!s) return;
  const a = s.art; a.block(0, 0.71, 0, s.w, 0.75, 0.65, h.wood); M.drawers(a.at(0.03, 0, 0.03), 0.36, 0.71, 0.58, h.wood, 1, 3, 0xb89858, 0.02); a.block(s.w - 0.06, 0, 0.05, s.w - 0.02, 0.71, 0.6, h.wood); s.solid(0, 0, 0, s.w, 0.75, 0.65); M.keyboard(a, s.w / 2 - 0.2, 0.75, 0.46); M.mouse(a, s.w / 2 + 0.28, 0.75, 0.48);
  for (let i = 0, n = s.w > 1.5 ? 3 : 1; i < n; i++) { const x = s.w / 2 - n * 0.27 + i * 0.54; M.crt(a, x + 0.06, 0.75, 0.04, k.paint('screen', wide ? k.rng.pick([0x40e070, 0x50b0e0, 0x305040]) : 0x90c8ff, undefined, 1)); }
  M.officeChair(a.at(s.w / 2 + 0.23, 0, 1.22, Math.PI), DARK, wide); s.solid(s.w / 2 - 0.22, 0, 0.78, s.w / 2 + 0.22, 0.5, 1.18);
};
const chair = (h: Home, s: Spot, x: number, z: number, away: boolean) => { M.woodChair(away ? s.art.at(x + 0.42, 0, z + 0.42, Math.PI) : s.art.at(x, 0, z), h.wood, h.look.life === 'rich' ? h.cloth : undefined); s.solid(x, 0, z, x + 0.42, 0.9, z + 0.42); };
/** A table with chairs on two sides. */
const dining = (h: Home, long = false) => {
  const { k } = h;
  for (const w of long ? [2.4, 1.8, 1.2] : [1.2, 0.8]) {
    const seats = w > 2 ? 3 : w > 1 ? 2 : 1, s = h.middle(24 + seats * 44 + 12, w, 1.75) ?? (seats < 3 ? h.put(24 + seats * 44 + 12, w, 1.75, 0.9, 0.3) : null); if (!s) continue;
    M.table(s.art.at(0, 0, 0.48), w, 0.8, 0.76, h.look.life === 'rich' ? k.paint('marble') : h.wood, h.wood); s.solid(0, 0, 0.48, w, 0.76, 1.28);
    for (let i = 0; i < seats; i++) { const x = ((i + 0.5) * w) / seats - 0.21; chair(h, s, x, 0, false); chair(h, s, x, 1.33, true); }
    const c = k.flat(k.rng.pick(BRIGHT)); s.art.lathe(w / 2, 0.88, [[0.06, 0.76], [0.14, 0.83], [0.15, 0.85], [0.13, 0.85], [0, 0.79]], c, 10); for (let i = 0; i < 3 && h.can(12); i++) s.art.blob(w / 2 + Math.cos(i * 2.1) * 0.05, 0.85, 0.88 + Math.sin(i * 2.1) * 0.05, 0.042, 0.042, 0.042, k.flat([0xd84830, 0xe89030, 0x90b040][i]), i, 0.05, 6, 4); return;
  }
};
/** A home bar: bottles on the wall, somebody to pour, stools in front. */
const bar = (h: Home) => {
  const { k, look } = h, s = h.put(78, 2.2, 2.05, 1.9) ?? h.put(78, 1.7, 2.05, 1.9); if (!s) return; const w = s.w;
  s.box(0, 0, 0, w, 0.9, 0.3, k.flat(DARK)); s.face(0, 1.05, w, 1.9, 0.05, k.paint('shelf', 0xffe8c8, undefined, 1)); s.box(0.55, 0, 1, w, 1.05, 1.45, k.paint('cabinet', look.wood), look.life === 'rich' ? k.paint('marble') : k.flat(0x3a2c28));
  s.face(0.55, 0.06, w, 0.1, 1.46, k.flat(0xffb860, 1)); for (let x = 0.75; x < w - 0.2; x += 0.6) { M.stool(s.art, x + 0.16, 1.78, 0.74, look.cloth); s.solid(x, 0, 1.62, x + 0.32, 0.72, 1.94); }
  if (look.party) s.person(w / 2, 0.65, 'staff');
};
/** Boxes, bagged goods, a scale and cash: nobody really lives here. */
const stash = (h: Home) => {
  const { k } = h, s = h.put(80, 1.6, 0.7, 1); if (s) { M.table(s.art, 1.6, 0.7, 0.74, k.flat(0xc8c4bc), k.flat(0x5a5a5e)); s.solid(0, 0, 0, 1.6, 0.74, 0.7); s.box(0.12, 0.74, 0.2, 0.4, 0.8, 0.48, k.flat(0x3a3a40), undefined, false); for (let i = 0; i < 3; i++) s.box(0.6 + i * 0.3, 0.74, 0.15, 0.82 + i * 0.3, 0.86, 0.5, k.flat(i ? 0xe4e0d4 : 0x6a9a68), undefined, false); }
  for (let i = 0; i < 4; i++) { const w = k.rng.range(0.45, 0.7), t = k.rng.range(0.35, 1.1); const c = h.corner(16, w, w, t); if (c) { M.carton(c.art, 0.02, 0, 0.02, w - 0.02, t * 0.55, w - 0.02, 0xffffff); M.carton(c.art, 0.05, t * 0.55, 0.03, w - 0.04, t, w - 0.06, k.rng.pick([0xffffff, 0xe8d8c8]), k.rng.chance(0.4)); c.solid(0, 0, 0, w, t, w); } }
};
const poolTable = (h: Home) => { const { k } = h, s = h.middle(190, 2.3, 1.25); if (!s) return; M.poolTable(s.art, 2.3, 1.25, h.look.wood, 0x2f7a50, k.ceil, k.rnd); s.solid(0, 0, 0, 2.3, 0.86, 1.25); };
const motorbike = (h: Home) => { const s = h.put(190, 2, 0.72, 1, 0.3); if (!s) return; M.motorbike(s.art, h.k.rng.pick([0xa82a24, 0x2a4a8a, 0x2a2a2e])); s.solid(0.02, 0, 0.15, 1.98, 0.8, 0.57); };
const piano = (h: Home) => { const s = h.middle(110, 1.5, 2.45); if (!s) return; M.grandPiano(s.art.at(0, 0, 0.53)); s.solid(0, 0, 0.55, 1.5, 0.98, 2.43); s.art.cushion(0.4, 0.4, 0, 1.1, 0.5, 0.34, h.cloth, 0.04, 0.012); for (const x of [0.45, 1.05]) for (const z of [0.05, 0.29]) s.art.tube(x, 0, z, x, 0.41, z, 0.018, h.k.flat(BLACK), 0.022, 5); s.solid(0.4, 0, 0, 1.1, 0.48, 0.34); };
const aquarium = (h: Home) => { const { k } = h, s = h.put(42, 1.5, 0.45, 1.5); if (!s) return; s.box(0, 0, 0, 1.5, 0.7, 0.45, k.flat(DARK)); s.box(0, 0.7, 0, 1.5, 1.35, 0.45, k.paint('water', 0x90f0ff, 1.2, 1), k.flat(DARK), false); for (let i = 0; i < 5; i++) { const x = 0.1 + k.rng.next() * 1.2, y = 0.8 + k.rng.next() * 0.45; s.face(x, y, x + 0.12, y + 0.06, 0.46, k.flat(k.rng.pick([0xff9040, 0xffe060, 0xff6080]), 1)); } };
const sculpture = (h: Home) => { const { k } = h, s = h.corner(36, 0.55, 0.55, 1.8); if (!s) return; s.box(0.05, 0, 0.05, 0.5, 0.8, 0.5, k.paint('marble')); const c = k.flat(k.rng.pick([0xc8a040, 0xe8e4dc, 0x2a2a30])), a = s.art; if (k.rng.chance(0.5)) { let p = [0.2, 0.8, 0.27]; for (const [q, r, t] of [[[0.34, 1.05, 0.24], 0.05, 0.075], [[0.2, 1.32, 0.3], 0.075, 0.06], [[0.36, 1.55, 0.26], 0.06, 0.045], [[0.27, 1.75, 0.28], 0.045, 0.01]] as const) { a.tube(p[0], p[1], p[2], q[0], q[1], q[2], r, c, t, 8); p = [...q]; } } else a.lathe(0.275, 0.275, [[0.1, 0.8], [0.05, 0.9], [0.16, 1.15], [0.17, 1.3], [0.06, 1.5], [0.1, 1.62], [0, 1.72]], c, 12); };
const fireplace = (h: Home) => { const { k } = h, s = h.put(18, 1.6, 0.4, 2, 0.8); if (!s) return; s.box(0, 0, 0, 1.6, 1.15, 0.36, k.paint('marble', 0xd8d0c8)); s.face(0.35, 0.12, 1.25, 0.8, 0.37, k.flat(BLACK)); s.face(0.45, 0.14, 1.15, 0.42, 0.38, k.flat(0xff8a30, 1)); s.face(0.6, 0.2, 1, 0.6, 0.39, k.flat(0xffc850, 1)); s.face(0.3, 1.3, 1.3, 2.1, 0.03, k.paint('art', h.look.print)); };
const armchair = (h: Home) => { const s = h.corner(76, 0.85, 0.82, 0.75, 0.4); if (!s) return; M.sofa(s.art, 0.85, 0.82, h.look.second, { seats: 1 }); s.solid(0, 0, 0, 0.85, 0.75, 0.82); };

/** Cupboards, sink, cooker and fridge in one line, with wall units above. */
const units = (h: Home, long: number[], fridge: boolean) => {
  const { k, look } = h, rich = look.life === 'rich', sides: Side[] = ['back', 'left', 'front'];
  for (const w of long) {
    const s = h.corner(70, w, 0.62, 2, 0.5, sides); if (!s) continue;
    const end = fridge ? w - 0.7 : w, n = Math.max(1, Math.round(end / 0.75)), doors = k.flat(look.cabinet), top = rich ? k.paint('marble') : k.flat(look.top);
    const a = s.art; a.box(0, 0.09, 0, end, 0.87, 0.58, k.flat(look.cabinet)); a.box(0.02, 0, 0, end - 0.02, 0.09, 0.52, k.flat(0x24221e)); a.block(0, 0.865, 0, end, 0.905, 0.63, top); s.solid(0, 0, 0, w, 0.9, 0.62); s.face(0, 0.92, end, 1.42, 0.02, k.paint('tiles', 0xf0f0e8, 0.6));
    const stove = fridge ? 0 : -1;
    for (let i = 0; i < n; i++) if (i !== stove) { const x0 = (i * end) / n, x1 = ((i + 1) * end) / n, m = (x0 + x1) / 2; if (i % 3 === 2) M.drawers(a.at(x0 + 0.004, 0, 0.1), x1 - x0 - 0.008, 0.87, 0.5, doors, 1, 3, 0xc4c8cc, 0.09); else if (x1 - x0 > 0.62) { M.cupboard(a, x0, 0.1, m, 0.86, 0.58, doors); M.cupboard(a, m, 0.1, x1, 0.86, 0.58, doors, false, true); } else M.cupboard(a, x0, 0.1, x1, 0.86, 0.58, doors); }
    if (fridge) {
      const c = end / n, x = c / 2, white = rich ? 0xa8acb0 : k.rng.pick([0xe8e6de, 0xe8e6de, 0xd8d0b0]); M.stove(a.at(0.01, 0, 0.01), c - 0.02, rich ? 0x9a9ea2 : 0xe8e6de, look.at === 'kitchen'); if (h.can(12)) M.pot(a, x + c * 0.23, 0.925, 0.43, look.print);
      M.fridge(a.at(end + 0.02, 0, 0), w - end - 0.03, 1.8, white); s.solid(end, 0, 0, w, 1.8, 0.64);
      if (look.at === 'kitchen' && !k.bare) { s.person(x, 0.98, 'resident', true); }
    } else { s.face(end / 2 - 0.3, 0.95, end / 2 + 0.3, 1.3, 0.03, k.flat(0x8ab0c0)); M.microwave(a, end / 2 - 0.24, 0.905, 0.1); }
    if (n > 1 && fridge) { const x = end - end / n / 2; const m = k.paint('steel', 0xc0c6ca, 0.6), b = k.flat(0x70767a), r = 0.25; for (const [p, q, P, Q] of [[x - r, 0.1, x + r, 0.13], [x - r, 0.47, x + r, 0.5], [x - r, 0.13, x - r + 0.03, 0.47], [x + r - 0.03, 0.13, x + r, 0.47]]) a.block(p, 0.905, q, P, 0.918, Q, m, m, 0.004); a.quad([x - r + 0.03, 0.9075, 0.47], [x + r - 0.03, 0.9075, 0.47], [x + r - 0.03, 0.9075, 0.13], [x - r + 0.03, 0.9075, 0.13], b); M.tap(a, x, 0.905, 0.08); s.sink?.(x, 0.3, 'kitchen'); if (h.can(20)) M.bottle(a, x + r + 0.06, 0.905, 0.12, 0x50a050, 0xf0e060, 0.2); }
    if (h.can(12 + n * 2)) { a.box(0, 1.45, 0, end, 2.1, 0.31, k.flat(look.cabinet)); for (let i = 0; i < n; i++) { const x0 = (i * end) / n, x1 = ((i + 1) * end) / n, m = (x0 + x1) / 2; if (x1 - x0 > 0.62) { M.cupboard(a, x0, 1.455, m, 2.095, 0.31, doors, true); M.cupboard(a, m, 1.455, x1, 2.095, 0.31, doors, true, true); } else M.cupboard(a, x0, 1.455, x1, 2.095, 0.31, doors, true); } }
    return true;
  }
  return false;
};
/** Coats, shoes and a mat by the front door. */
const hallway = (h: Home) => { const { k } = h, s = h.put(40, 1, 0.3, 1.9, 0.2, ['back', 'front', 'left']); if (!s) return; s.box(0, 0, 0, 1, 0.42, 0.3, h.wood); s.face(0.04, 0.05, 0.96, 0.36, 0.31, k.paint('shelf', 0xa09890)); s.face(0, 1.62, 1, 1.72, 0.03, h.wood); for (let i = 0; i < 3; i++) { const x = 0.2 + i * 0.3, b = s.art.at(x, 0, 0.1, Math.PI / 2); s.art.tube(x, 1.67, 0.02, x, 1.68, 0.1, 0.01, k.flat(0xb89858), 0.012, 5, true); if (k.rng.chance(0.75)) M.garment(b, 0, 1.68, 0, k.rng.range(0.7, 0.95), k.rng.pick(CLOTH), 0.09); } };

/** A lamp on a long cord from a high ceiling, down to `y`. */
const pendant = (h: Home, u: number, v: number, y: number) => { const { k } = h; k.box(u - 0.008, y + 0.18, v - 0.008, u + 0.008, k.ceil - 0.3, v + 0.008, k.flat(BLACK)); k.box(u - 0.2, y, v - 0.2, u + 0.2, y + 0.18, v + 0.2, k.flat(0x2a2a2e), k.flat(0x3a3a40)); k.box(u - 0.15, y - 0.03, v - 0.15, u + 0.15, y, v + 0.15, k.flat(0xffe4a8, 1)); k.light(u, v, y - 0.05, 1); };
/** Big canvases high up the side walls, which have no windows. */
const gallery = (h: Home, n: number) => { const { k } = h; for (let i = 0; i < n && h.can(4); i++) { const w = k.rng.range(1.4, 2.4), y = k.rng.range(2.5, 3.3); k.hang(w, y, y + w * 0.7, k.paint('art', k.rng.pick(BRIGHT)), [i % 2 ? 'right' : 'left'], k.paint('grain', 0x2a2420, 0.6)); } };
/** A stone island with stools along one side. */
const island = (h: Home) => {
  const { k, look } = h, s = h.middle(90, 2.4, 1.5) ?? h.middle(90, 1.8, 1.5); if (!s) return; const w = s.w;
  s.box(0, 0, 0, w, 0.88, 0.8, k.flat(look.cabinet)); s.box(-0.04, 0.88, -0.04, w + 0.04, 0.94, 1, k.paint('marble'), undefined, false);
  for (let x = 0.2; x < w - 0.4; x += 0.65) { M.stool(s.art, x + 0.16, 1.2, 0.7, look.cloth); s.solid(x, 0, 1.04, x + 0.32, 0.72, 1.36); }
};

// Upscale pieces for the loft penthouses (render/upscaleSet.ts). Each stands where a plainer piece did, and the plainer
// one is still used where the better one will not fit, in space or in triangles.

/** Puts a piece against a wall, facing into the room. `foot` is what of it stands in the way: width and depth about its middle. */
const stand = (h: Home, key: UpscaleKey, w: number, d: number, height: number, foot: [number, number], x = 0, gap = 0) => {
  if (!h.fine(GRAND[key]!)) return null;
  const u = w / 2 + x, v = d / 2, s = h.put(-1, w, d, height, gap, undefined, 'any', [[u - foot[0] / 2, v - foot[1] / 2, u + foot[0] / 2, v + foot[1] / 2]]); if (!s) return null;
  h.grand(key, () => UPSCALE[key](s.art.at(w / 2, 0, v))); s.solid(u - foot[0] / 2, 0, v - foot[1] / 2, u + foot[0] / 2, height, v + foot[1] / 2); return s;
};
const fineArmchair = (h: Home) => { if (!stand(h, 'armchair', 1.2, 1.12, 0.87, [1.14, 1.07], 0, 0.35)) armchair(h); };
const finePlant = (h: Home) => { if (!stand(h, 'tallPlant', 1.2, 1, 1.4, [0.64, 0.64])) plant(h); };
const fineSculpture = (h: Home) => { if (!stand(h, 'sculpture', 0.75, 0.7, 2.1, [0.6, 0.6])) sculpture(h); };
const fineLamp = (h: Home) => { if (!stand(h, 'floorLamp', 1.25, 0.55, 1.95, [0.5, 0.5], -0.37)) standingLamp(h); };
const sideboardPiece = (h: Home) => { const s = stand(h, 'sideboard', 2.45, 0.65, 0.8, [2.41, 0.62], 0, 0.35); if (s) M.holds(s.art, 'cupboard', s.w / 2, 0.5, 0.5); else shelf(h); };
/** A drinks cart, with solid shelves where the loose model has panes of glass. */
const cart = (h: Home) => {
  const s = stand(h, 'drinksCart', 1, 0.68, 1.1, [0.93, 0.63]); if (!s) { sculpture(h); return; }
  const a = s.art.at(s.w / 2, 0, 0.34), glass = h.k.flat(0x92c7c1); a.grounded = false; for (const y of [0.184, 0.778]) a.box(-0.41, y - 0.012, -0.235, 0.41, y - 0.002, 0.235, glass);
};
/** The same group as `seating`, with a deep leather or curved velvet sofa, a marble table and a woven rug. */
const fineSeating = (h: Home) => {
  const { k, look } = h, { rng } = k; h.grandSeats = true;
  for (const key of rng.shuffle<UpscaleKey>(['sofa', 'lounge'])) {
    const wide = key === 'lounge' ? 3.6 : 2.8, deep = key === 'lounge' ? 1.5 : 1.07;
    if (!h.fine(GRAND[key]! + GRAND.coffeeTable!)) continue;
    for (const side of rng.shuffle<Side>(['left', 'right', 'front', 'back'])) for (const d of [3.9, 3.5, 3.2, 3]) {
      const w = wide + 0.1, z = d - deep, t = Math.max(0.95, Math.min(z - 0.9, z - 1.25));
      const s = h.put(-1, w, d, side === 'front' || side === 'back' ? 1 : 0.7, 0, [side], rng.chance(0.5) ? 'corner' : 'centre', [[w / 2 - 0.9, 0, w / 2 + 0.9, 0.42], [w / 2 - 0.82, t, w / 2 + 0.82, t + 0.86], [(w - wide) / 2, z, (w + wide) / 2, d]]); if (!s) continue;
      h.grand(key, () => UPSCALE[key](s.art.at(w / 2, 0, d - deep / 2, Math.PI))); tv(h, s, w / 2); s.solid((w - wide) / 2, 0, z, (w + wide) / 2, 0.75, d);
      h.grand('coffeeTable', () => UPSCALE.coffeeTable(s.art.at(w / 2, 0, t + 0.43))); s.solid(w / 2 - 0.8, 0, t, w / 2 + 0.8, 0.46, t + 0.86);
      if (!(w > 3.75 && h.grand('rug', () => UPSCALE.rug(s.art.at(w / 2, 0, d / 2 + 0.15))))) s.box(w * 0.08, 0.021, t - 0.45, w * 0.92, 0.034, z + 0.3, k.paint('rug', look.second), undefined, false);
      h.sofa ??= () => s.sitter(w / 2 + (key === 'lounge' ? 0 : 0.15), key === 'lounge' ? d - 0.72 : z + 0.45, 'resident', 0, -1, 0.45);
      return true;
    }
  }
  // Where that will not fit, the usual group goes in, and its sofa is a leather one too.
  return seating(h, true);
};
/** The home bar with a panelled, marble-topped counter and a wine rack to hand. */
const fineBar = (h: Home) => {
  const { k, look } = h;
  if (!h.fine(GRAND.homeBar!)) { bar(h); return; }
  const w = 2.6, s = h.put(-1, w, 2.15, 1.9, 0, undefined, 'any', [[0, 0, w, 0.3], [0.08, 0.78, w - 0.08, 1.66], [0.4, 1.76, w - 0.4, 2.12]]); if (!s) { bar(h); return; }
  s.box(0, 0, 0, w, 0.9, 0.3, k.flat(DARK)); s.face(0, 1.05, w, 1.9, 0.05, k.paint('shelf', 0xffe8c8, undefined, 1)); h.grand('homeBar', () => UPSCALE.homeBar(s.art.at(w / 2, 0, 1.22))); s.solid(0.08, 0, 0.78, w - 0.08, 1.11, 1.66);
  for (const x of [0.6, 1.3, 2]) { M.stool(s.art, x, 1.95, 0.74, look.cloth); s.solid(x - 0.16, 0, 1.79, x + 0.16, 0.72, 2.11); }
  if (look.party) s.person(w / 2, 0.55, 'staff');
  stand(h, 'wineRack', 1.5, 0.6, 1.5, [1.43, 0.55]);
};
/** A cluster of globes over the middle of the room, hung as low as the old lamps were. */
const chandelier = (h: Home, u: number, v: number) => {
  if (!h.fine(GRAND.ceilingLight!)) return false;
  const { k } = h, a = k.shape().at(u, 3.1, v); a.grounded = false; h.grand('ceilingLight', () => UPSCALE.ceilingLight(a));
  k.box(u - 0.012, 4.25, v - 0.012, u + 0.012, k.ceil, v + 0.012, k.flat(0xd5a756)); k.light(u, v, 3.2, 1.2); return true;
};
/** A large framed canvas on a side wall. Corner buildings have no straight one to spare. */
const canvas = (h: Home, side: 'left' | 'right') => {
  const { k } = h; if (k.plan.lot.slant || k.d < 2.6 || !h.fine(GRAND.art!)) return false;
  const a = k.frame(side, k.rng.range(0.2, k.d - 2.24), 0, 2.04, 0.15).art.at(1.02, 2.6, 0.02); a.grounded = false; return h.grand('art', () => UPSCALE.art(a));
};

const wrap = (k: Kit, f: (h: Home) => void) => { const h = new Home(k); h.lanes(); f(h); };
/** Rooms the player can own and refurnish: built-in things always, belongings only while somebody else lives there. */
const lived = (f: (h: Home) => void): Decorator => k => wrap(k, h => {
  for (let i = 0, n = Math.max(1, Math.round(k.w / 5)); i < n; i++) k.lamp((k.w * (i + 0.5)) / n, k.d / 2, 0.45, 0.45); h.windows(); if (!k.bare) f(h);
});
/** The things that tell you who lives here. */
const belongings = (h: Home) => {
  switch (h.look.life) {
    case 'music': hifi(h); shelf(h); break; case 'hacker': desk(h); shelf(h); break; case 'stash': stash(h); break;
    case 'retired': armchair(h); plant(h); shelf(h); standingLamp(h); break; case 'family': shelf(h); plant(h); if (h.k.rng.chance(0.5)) desk(h); break; case 'rich': break;
  }
};

export const HOMES: Partial<Record<RoomKind | 'skyloft' | 'openplan' | 'househall', Decorator>> = {
  living: lived(h => { seating(h); if (h.look.life !== 'stash') dining(h); belongings(h); h.resident('main'); h.art(3); standingLamp(h); if (h.k.rng.chance(0.4)) armchair(h); }),
  studio: lived(h => {
    const { k } = h, whole = !k.level.rooms.some(r => r.place === k.room.place && r.kind === 'kitchen');
    bed(h, k.rng.chance(0.4) ? 1.4 : 1);
    // One-room homes at the back of the building cook and wash in the same space.
    if (whole) { units(h, [2, 1.7, 1.4], true); shower(h); toilet(h); }
    if (k.w > 4.6 && k.d > 5) seating(h); else { const t = h.put(40, 1.2, 0.46, 1, 0.4); if (t) tv(h, t, 0.6); }
    h.resident('main'); belongings(h); h.art(2); wardrobe(h); dining(h);
  }),
  bedroom: lived(h => {
    const { k, look } = h, s = bed(h, h.unit === 'penthouse' ? 1.8 : k.rng.pick([1.4, 1.6, 1]));
    if (s) { const t = h.put(36, 0.42, 0.4, 0.75); if (t) { M.drawers(t.art, 0.42, 0.5, 0.4, h.wood, 1, 2); t.solid(0, 0, 0, 0.42, 0.5, 0.4); M.deskLamp(t.art, 0.21, 0.5, 0.2, 0xffdca0); } }
    wardrobe(h); dresser(h); h.resident('bedroom'); if (h.can(10) && k.d > 3) k.box(k.w * 0.28, 0.021, k.d * 0.35, k.w * 0.72, 0.034, k.d * 0.65, k.paint('rug', look.second));
    h.art(2); if (look.life === 'hacker' || k.rng.chance(0.35)) desk(h, false); if (look.life === 'rich' || look.life === 'retired') armchair(h); if (k.d > 6) { shelf(h); plant(h); }
  }),
  study: lived(h => {
    const { k } = h, s = h.middle(70, 1.7, 1.75) ?? h.put(70, 1.4, 1.75, 1.2, 0.3, ['left', 'right']);
    if (s) { const w = s.w, q = s.art.at(w, 0, 1.65, Math.PI); for (const x of [0.03, w - 0.45]) M.drawers(q.at(x, 0, 0.04), 0.42, 0.72, 0.72, h.wood, 1, 3, 0xb89858, 0.02); q.block(0, 0.715, 0, w, 0.76, 0.8, h.wood); s.solid(0, 0, 0.85, w, 0.76, 1.65); M.officeChair(s.art.at(w / 2 - 0.25, 0, 0.08), 0x4a2a22, true); s.solid(w / 2 - 0.26, 0, 0.08, w / 2 + 0.26, 0.9, 0.56); M.lcd(q, w * 0.18, 0.76, 0.24, k.paint('screen', 0xffffff, undefined, 1)); M.phone(q, w * 0.72, 0.76, 0.3, 0x2a2a2e); M.deskLamp(q, w * 0.9, 0.76, 0.16, 0x4a9a68); M.papers(q, w * 0.5, 0.76, 0.4, 0.01); }
    for (let i = 0; i < 3; i++) shelf(h); const v = h.corner(20, 0.7, 0.6, 1); if (v) { v.box(0, 0, 0, 0.7, 0.9, 0.58, k.flat(0x4a5258)); v.face(0.25, 0.4, 0.45, 0.6, 0.59, k.flat(0xc8ccd0)); v.face(0.1, 0.2, 0.14, 0.75, 0.59, k.flat(0xc8a040)); }
    armchair(h); standingLamp(h); h.art(2);
  }),
  loft: lived(h => {
    const { k, look } = h, { rng } = k;
    // Timber beams and one long air duct under the ceiling.
    for (let u = 2.5; u < k.w - 0.5 && h.can(12); u += 4) k.box(u, k.ceil - 0.24, 0, u + 0.2, k.ceil, k.d, k.paint('wood', 0x7a6450));
    seating(h, true); bed(h, 1.8); dining(h, true);
    const extras = rng.shuffle([poolTable, motorbike, bar, hifi, (q: Home) => desk(q, true)]); for (const f of extras.slice(0, 3)) f(h);
    if (h.can(4)) k.hang(1.6, 1.75, 1.83, k.flat(look.print, 1)); belongings(h); h.resident('main'); h.art(4); wardrobe(h); shelf(h); plant(h); plant(h); standingLamp(h);
  }),
  penthouse: lived(h => {
    const { k, look } = h, { rng } = k;
    seating(h, true); bar(h); for (const f of rng.shuffle([piano, aquarium, fireplace, (q: Home) => dining(q, true)])) f(h);
    if (look.party) for (let i = 0; i < 3; i++) k.middle(0.5, 0.5, 0.1)?.person(0.25, 0.25, 'guest'); h.resident('main');
    h.art(4); sculpture(h); plant(h); sculpture(h); standingLamp(h); plant(h); armchair(h);
  }),
  // Loft ceilings: timber trusses, hanging lamps and tall things that use the height.
  skyloft: lived(h => {
    const { k, look } = h, { rng } = k;
    const hung: number[] = [];
    for (let u = 2; u < k.w - 0.5; u += 3.4) { k.box(u, k.ceil - 0.3, 0, u + 0.22, k.ceil, k.d, k.paint('wood', 0x5a4434)); hung.push(u + 0.11); }
    // The better pieces come last, when it is known how much of the floor's detail the rest has taken.
    const extras = rng.shuffle([piano, fineBar, fireplace, (q: Home) => dining(q, true)]).slice(0, 3);
    fineSeating(h); for (const f of extras) f(h);
    if (canvas(h, 'right')) gallery(h, 1); else gallery(h, 3); if (look.party) for (let i = 0; i < 3; i++) k.middle(0.5, 0.5, 0.1)?.person(0.25, 0.25, 'guest'); h.resident('main');
    shelf(h); fineArmchair(h); finePlant(h); fineSculpture(h); fineLamp(h); sideboardPiece(h); finePlant(h);
    hung.forEach((u, i) => { if (i !== (hung.length - 1) >> 1 || !chandelier(h, u, k.d * 0.5)) pendant(h, u, k.d * 0.5, 3.1); });
  }),
  // Open plan: an island by the kitchen, a long table, and one big room around them.
  openplan: lived(h => {
    const { k, look } = h, { rng } = k;
    island(h); fineSeating(h); dining(h, true); for (const f of rng.shuffle([piano, aquarium, fireplace]).slice(0, 2)) f(h);
    // The cluster of globes, when there is detail to spare, takes the place of the second strip light.
    const lit = h.fine(GRAND.ceilingLight! + GRAND.armchair! + GRAND.tallPlant!) && chandelier(h, k.w * 0.7, k.d * 0.5);
    for (const u of lit ? [k.w * 0.3] : [k.w * 0.3, k.w * 0.7]) { k.box(u - 0.9, 3.4, k.d * 0.5 - 0.05, u + 0.9, 3.45, k.d * 0.5 + 0.05, k.flat(BLACK)); k.box(u - 0.85, 3.37, k.d * 0.5 - 0.04, u + 0.85, 3.4, k.d * 0.5 + 0.04, k.flat(0xfff0c8, 1)); for (const x of [u - 0.8, u + 0.8]) k.box(x - 0.008, 3.45, k.d * 0.5 - 0.008, x + 0.008, k.ceil, k.d * 0.5 + 0.008, k.flat(BLACK)); }
    if (canvas(h, 'right')) gallery(h, 1); else gallery(h, 2); if (look.party) for (let i = 0; i < 3; i++) k.middle(0.5, 0.5, 0.1)?.person(0.25, 0.25, 'guest'); h.resident('main');
    fineArmchair(h); finePlant(h); fineSculpture(h); cart(h); fineLamp(h); finePlant(h);
  }),
  /** The hall of a house: a light, and coats by the door. */
  househall: k => wrap(k, h => { k.lamp(k.w / 2, k.d / 2, 0.35, 0.35); if (!k.bare && k.w > 4) hallway(h); }),
  kitchen: k => wrap(k, h => {
    for (let i = 0, n = Math.max(1, Math.round(k.w / 5)); i < n; i++) k.lamp((k.w * (i + 0.5)) / n, k.d / 2, 0.9, 0.25, 0xf4fff0);
    units(h, k.w > 6 ? [3.7, 3, 2.4, 1.9, 1.6] : [2.4, 1.9, 1.6, 1.35], true); if (k.w > 4) units(h, k.w > 7 ? [2.2, 1.5, 0.75] : [1.5, 0.75], false);
    if (k.bare) return;
    hallway(h); k.hang(0.3, 1.75, 2.05, k.flat(CREAM)); if (k.w > 7) { shelf(h, ['back', 'front', 'left', 'right']); plant(h); shelf(h, ['back', 'front', 'left', 'right']); } h.art(k.w > 6 ? 4 : 1);
  }),
  bath: k => wrap(k, h => {
    const { look } = h, rich = look.life === 'rich', china = k.flat(rich || k.rng.chance(0.7) ? CREAM : k.rng.pick([0xd8b8b8, 0xb8d0b8, 0xb8c8d8]));
    k.lamp(k.w / 2, k.d / 2, 0.3, 0.3, 0xf4fff8);
    if (k.rng.chance(rich ? 0.8 : 0.6)) {
      const s = h.corner(40, 1.6, 0.72, 0.6, 0, ['right', 'back', 'front']);
      if (s) { M.bath(s.art, 1.6, 0.72, china); s.solid(0, 0, 0, 1.6, 0.57, 0.72); if (!rich) { M.curtain(s.art, 0.02, 0.5, 0.35, 1.98, 0.7, k.paint('curtain', look.curtain)); s.art.tube(0, 2, 0.72, 1.6, 2, 0.72, 0.012, k.flat(0xb0b4b8), 0.012, 6); } }
    } else shower(h, ['right', 'back', 'front']);
    toilet(h, china);
    const b = h.corner(30, 0.55, 0.42, 1.8, 0, ['right', 'left', 'front', 'back']) ?? h.put(30, 0.45, 0.38, 1.8);
    if (b) { const w = b.w; M.basin(b.art, w, b.d, china); b.sink?.(w / 2, b.d / 2, 'bath'); b.solid(0, 0, 0, w, 0.84, b.d); M.picture(b.art, 0, 1.15, w, 0.65, k.flat(0xc0c4c8), k.flat(0xb8d4dc)); b.art.tube(0.05, 1.9, 0.05, w - 0.05, 1.9, 0.05, 0.025, k.flat(0xffffff, 1), 0.025, 7, true); }
    const m = h.put(16, 0.6, 0.58, 0.9); if (m && k.rng.chance(0.6)) { M.washer(m.art); m.solid(0, 0, 0, 0.6, 0.85, 0.56); }
    if (h.can(10)) k.box(k.w * 0.32, 0.021, k.d * 0.38, k.w * 0.68, 0.034, k.d * 0.62, k.paint('cloth', look.print)); if (h.can(2)) k.hang(0.45, 0.9, 1.5, k.paint('cloth', look.second));
  }),
};
function toilet(h: Home, china = h.k.flat(CREAM)) { const s = h.corner(32, 0.42, 0.66, 0.8, 0.1); if (!s) return; M.toilet(s.art, china); s.solid(0, 0, 0, 0.42, 0.43, 0.64); }
/** A shower tray in a corner with its curtain half drawn. */
function shower(h: Home, sides?: Side[]) {
  const { k } = h, s = h.corner(34, 0.9, 0.85, 2, 0.2, sides); if (!s) return;
  s.box(0, 0, 0, 0.9, 0.12, 0.85, k.flat(CREAM), k.flat(0xb8c8cc)); s.face(0, 0.12, 0.9, 2.1, 0.02, k.paint('tiles', 0xc0e0e0, 0.6)); const m = k.flat(0xc8ccd0), a = s.art; a.tube(0.45, 1, 0.05, 0.45, 2, 0.05, 0.012, m, 0.012, 5); a.tube(0.45, 2, 0.05, 0.45, 1.97, 0.2, 0.012, m, 0.012, 5); a.tube(0.45, 1.97, 0.2, 0.45, 1.93, 0.22, 0.02, m, 0.07, 8, true); M.valve(a, 0.45, 1.05, 0.03, 0.05, 0xc8ccd0); M.curtain(a, 0.01, 0.4, 0.14, 1.98, 0.8, k.paint('curtain', h.look.curtain)); a.tube(0, 2, 0.83, 0.9, 2, 0.83, 0.012, m, 0.012, 6);
}
