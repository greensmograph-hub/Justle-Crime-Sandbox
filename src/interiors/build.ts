import type * as THREE from 'three';
import { Rng } from '../core/rng';
import { MeshBuilder, type Paint } from '../render/mesh';
import { WALL, lotFrame, lotHeight, skeleton, type City } from '../world/city';
import { windowsOf } from '../world/facade';
import { DOOR_H, levelY, type Level, type Plan, type Rect, type Room } from '../world/interior';
import { Kit, type PersonSpot, type Skin } from './kit';
import { HOMES, HOME_SKINS } from './rooms/homes';
import { WORK, WORK_SKINS } from './rooms/work';
import { NIGHTLIFE, NIGHTLIFE_SKINS } from './rooms/nightlife';
import { SERVICE, SERVICE_SKINS } from './rooms/service';
import { SHOPS, SHOP_SKINS } from './rooms/shops';

const DECOR = { ...HOMES, ...WORK, ...NIGHTLIFE, ...SHOPS, ...SERVICE }, SKINS: Partial<Record<string, Skin | Skin[]>> = { ...HOME_SKINS, ...WORK_SKINS, ...NIGHTLIFE_SKINS, ...SHOP_SKINS, ...SERVICE_SKINS };
const PLAIN: Skin = { wall: { tex: 'plaster' }, floor: { tex: 'wood' }, glow: 0.8 };
/** A solid box in lot coordinates. */
export interface Solid { u0: number; v0: number; u1: number; v1: number; y0: number; y1: number }
export interface Built { geometry: THREE.BufferGeometry; solids: Solid[]; people: PersonSpot[]; triangles: number }
/** Triangles a floor may use before its rooms start drawing things more simply. */
const FULL = 5200, size = (r: Rect) => (r.u1 - r.u0) * (r.v1 - r.v0) + 8;
const HALF = 0.06, STEPS = 16, TREAD = 0.28, LANDING = 0.6;

/** Builds one floor of one building as a single mesh and a list of solid boxes. `owned` says which places are the player's. */
export function buildLevel(city: City, plan: Plan, level: Level, owned: (place: number) => boolean): Built {
  const l = plan.lot, f = lotFrame(l), k = skeleton(l), m = new MeshBuilder(), solids: Solid[] = [], people: PersonSpot[] = [];
  const solid = (u0: number, y0: number, v0: number, u1: number, y1: number, v1: number) => { solids.push({ u0, v0, u1, v1, y0, y1 }); };
  const P = (u: number, h: number, v: number): [number, number, number] => { const [x, z] = f.at(u, v); return [x, h, z]; };
  const box = (u0: number, y0: number, v0: number, u1: number, y1: number, v1: number, p: Paint, top = p) => { const [ax, az] = f.at(u0, v0), [bx, bz] = f.at(u1, v1); m.box(Math.min(ax, bx), y0, Math.min(az, bz), Math.max(ax, bx), y1, Math.max(az, bz), p, top); solid(u0, y0, v0, u1, y1, v1); };
  const y = level.y, top = y + level.ceil, roof = level.n === l.floors, lowest = level.n === plan.low;
  const glass = [...windowsOf(city, l, level.n, false).map(p => ({ ...p, v0: 0, v1: 0 })), ...windowsOf(city, l, level.n, true).map(p => ({ ...p, v0: 1, v1: 1 }))];

  let area = level.rooms.reduce((n, r) => n + size(r), 0);
  for (const r of level.rooms) {
    // A list of skins gives each building its own look, and each unit in it. Lists of one length stay matched across the rooms of a unit.
    const found = SKINS[r.kind] ?? PLAIN, skin = Array.isArray(found) ? found[((city.seed ^ Math.imul((r.place < 0 ? l.id : r.place) + 1, 0x9e3779b1)) >>> 8) % found.length] : found, glow = skin.glow, wall: Paint = { ...skin.wall, glow }, baked = r.kind === 'shop', shaft = r.kind === 'stairs' || r.kind === 'hut';
    const W = r.u1 - r.u0, D = r.v1 - r.v0, up = (h: number): [number, number, number] => [0, h, 0], R = (n: number): [number, number, number] => [f.rx * n, 0, f.rz * n], N = (n: number): [number, number, number] => [f.nx * n, 0, f.nz * n];
    // Four walls, each cut into strips around its openings. Side: which edge, where it sits, and which way it faces.
    for (const [axis, at, a, b, dir] of [['u', r.v0, r.u0, r.u1, -1], ['u', r.v1, r.u0, r.u1, 1], ['v', r.u0, r.v0, r.v1, -1], ['v', r.u1, r.v0, r.v1, 1]] as const) {
      const street = axis === 'u' && dir < 0 && r.v0 <= WALL + 0.01, rear = axis === 'u' && dir > 0 && r.v1 >= k.back - 0.01, thick = street ? WALL : HALF;
      interface Hole { a: number; b: number; y0: number; y1: number; door: boolean; /** Whether there is wall thickness to show, or two rooms that simply meet. */ deep: boolean }
      const holes: Hole[] = [];
      for (const o of level.openings) if (o.along === axis) {
        const [c, s] = axis === 'u' ? [o.u, o.v] : [o.v, o.u], lo = Math.max(a, c - o.w / 2), hi = Math.min(b, c + o.w / 2);
        if (Math.abs(s - at) < 0.2 && hi - lo > 0.05) holes.push({ a: lo, b: hi, y0: y, y1: Math.min(top, y + o.h), door: true, deep: Math.abs(s - at) > 0.02 });
      }
      if (street || rear) for (const g of glass) if (g.v0 === (rear ? 1 : 0)) { const lo = Math.max(a, g.u0), hi = Math.min(b, g.u1); if (hi - lo > 0.2) holes.push({ a: lo, b: hi, y0: Math.max(y, g.y0), y1: Math.min(top, g.y1), door: false, deep: true }); }
      holes.sort((p, q) => p.a - q.a);
      const flip = (axis === 'u') === (dir < 0), dirv = axis === 'u' ? R : N, at3 = (t: number, h: number, off = 0) => (axis === 'u' ? P(t, h, at + dir * off) : P(at + dir * off, h, t));
      const panel = (p: number, q: number, h0: number, h1: number, paint = wall) => { if (q - p < 0.01 || h1 - h0 < 0.01 || baked) return; const s = paint.scale || 3, n = q - p; m.quad(at3(flip ? q : p, h0), dirv(flip ? -n : n), up(h1 - h0), n / s, (h1 - h0) / level.ceil, paint, axis === 'u' ? 0.95 : 0.84, (h0 - y) / level.ceil); };
      const block = (p: number, q: number, y0 = y, y1 = top + 0.3) => { if (q - p < 0.01) return; const o = at + dir * thick, lo = Math.min(at, o), hi = Math.max(at, o); if (axis === 'u') solid(p, y0, lo, q, y1, hi); else solid(lo, y0, p, hi, y1, q); };
      let t = a, s = a;
      for (const h of holes) {
        panel(t, h.a, y, top); panel(h.a, h.b, h.y1, top); panel(h.a, h.b, y, h.y0); t = Math.max(t, h.b);
        if (h.door) { block(s, h.a); if (h.y1 < top) block(h.a, h.b, h.y1); s = Math.max(s, h.b); }
        // The thickness of the wall, seen inside the opening.
        if (h.deep && !baked) {
          const deep = (street || rear ? WALL : HALF) * dir, over = axis === 'u' ? N(deep) : R(deep), H = up(h.y1 - h.y0), trim: Paint = { tex: 'white', color: h.door ? 0x6a5a48 : 0xd8d4c8, glow }, back: [number, number, number] = [-over[0], 0, -over[2]];
          // Each reveal faces the middle of the opening.
          const [near, far] = flip ? [h.b, h.a] : [h.a, h.b];
          m.quad(at3(near, h.y0), over, H, 1, 1, trim, 0.7); m.quad(at3(far, h.y0, Math.abs(deep)), back, H, 1, 1, trim, 0.8);
          if (!h.door) { const n = h.b - h.a; m.quad(at3(near, h.y0), dirv(flip ? -n : n), over, 1, 1, trim, 1); m.quad(at3(near, h.y1, Math.abs(deep)), dirv(flip ? -n : n), back, 1, 1, trim, 0.5); const mid = (h.y0 + h.y1) / 2; m.quad(at3(near, mid - 0.03, WALL * 0.8), dirv(flip ? -n : n), up(0.06), 1, 1, trim, 0.7); }
        }
      }
      panel(t, b, y, top); block(s, b);
    }
    // Floor and ceiling. The stairwell only has a floor where nothing leads down, and no ceiling at all.
    const [e0, e1, e2, e3] = [r.u0 - HALF, r.v0 === 0 ? 0 : r.v0 - (r.v0 <= WALL + 0.01 ? WALL : HALF), r.u1 + HALF, r.v1 + HALF], floor: Paint = { ...skin.floor, glow: glow * 0.9 }, fs = floor.scale || 3;
    const deck = (u0: number, v0: number, u1: number, v1: number) => m.quad(P(u0, y + 0.02, v0), R(u1 - u0), N(v1 - v0), (u1 - u0) / fs, (v1 - v0) / fs, floor);
    if (!shaft || lowest) { if (!baked) deck(e0, e1, e2, e3); solid(e0, y - 0.3, e1, e2, y, e3); }
    else { deck(r.u0, r.v0 - HALF, r.u1, k.s1); solid(r.u0 - HALF, y - 0.3, r.v0 - HALF, r.u1 + HALF, y, k.s1); }
    if (!baked && (r.kind !== 'stairs')) { const c: Paint = { ...(skin.ceil ?? { tex: 'white', color: 0xc8c2b4 }), glow: glow * 0.75 }, cs = c.scale || 2; m.quad(P(r.u0, top, r.v1), R(W), N(-D), W / cs, D / cs, c, 0.8); }
    if (r.kind === 'stairs') stairs(r); if (r.kind === 'hut') hut(r);
    if (r.kind !== 'hut') {
      const kit = new Kit(r, level, plan, new Rng((city.seed ^ Math.imul(l.id * 64 + level.n * 4096 + level.rooms.indexOf(r) + 7, 0x85ebca6b)) >>> 0), m, f, solid, glass, r.place >= 0 && owned(r.place));
      if (baked) { kit.claim(0, 0, W, 1); if (l.biz !== 'home') kit.claim(0, D - 2.45, W, D); }
      // Each room gets its share of the floor's detail by size, and what one leaves over goes to the next.
      kit.limit = m.triangles + (Math.max(0, FULL - m.triangles) * size(r)) / area; area -= size(r);
      kit.glow = glow; DECOR[r.kind]?.(kit); people.push(...kit.people);
    }
  }
  if (plan.lift && !roof) {
    // Lift doors on the corridor. The shaft behind them is never seen.
    const steel: Paint = { tex: 'metal', color: 0xb8bcc4, glow: 0.8 }, v = k.c1 - 0.015;
    for (const [a, b] of [[3.02, 3.6], [3.62, 4.2]]) m.quad(P(a, y, v), [f.rx * (b - a), 0, f.rz * (b - a)], [0, DOOR_H, 0], 0.4, 1, steel);
    m.quad(P(3.35, y + DOOR_H + 0.08, v), [f.rx * 0.5, 0, f.rz * 0.5], [0, 0.18, 0], 1, 1, { tex: 'white', color: 0xffb040, glow: 1 }); m.quad(P(4.28, y + 1.05, v), [f.rx * 0.1, 0, f.rz * 0.1], [0, 0.16, 0], 1, 1, { tex: 'white', color: 0xffe0a0, glow: 1 });
  }
  return { geometry: m.build(), solids, people, triangles: m.triangles };

  /** Two flights that turn back on themselves: up on the left, down on the right. */
  function stairs(r: Room) {
    const H = levelY(level.n + 1) - y, rise = H / STEPS, mid = r.v0 + 0.45 + 7 * TREAD, tread: Paint = { tex: 'panel', color: 0xb8b0a4, glow: 0.7 }, edge: Paint = { tex: 'white', color: 0x8a8478, glow: 0.7 };
    for (let i = 0; i < 7; i++) {
      const a = k.s1 + i * TREAD, h = y + (i + 1) * rise; box(r.u0, h - 0.24, a, 1.5, h, a + TREAD, edge, tread);
      const b = mid - (i + 1) * TREAD, g = y + (9 + i) * rise; box(1.6, g - 0.24, b, r.u1, g, b + TREAD, edge, tread);
    }
    box(r.u0, y + 8 * rise - 0.24, mid, r.u1, y + 8 * rise, r.v1, edge, tread);
    // The wall between the flights starts at the underside of the stairs beside it. Any lower and it hangs in the face of somebody turning on the landing a floor below.
    for (let i = 0; i < 7; i++) box(1.5, y + (i + 1) * rise - 0.24, k.s1 + i * TREAD, 1.6, y + H - 0.3, k.s1 + (i + 1) * TREAD, { tex: 'plaster', glow: 0.7, scale: 3 });
    m.quad(P(1.2, y + level.ceil + 0.2, r.v1 - 0.02), [f.rx * 0.7, 0, f.rz * 0.7], [0, 0.12, 0], 1, 1, { tex: 'white', color: 0xe8f0ff, glow: 1 });
    // The walls of the shaft carry on through the thickness of the floor above.
    const wall: Paint = { tex: 'plaster', glow: 0.6 }, g = H - level.ceil; if (g > 0.01) {
      m.quad(P(r.u0, top, r.v0), [f.nx * (r.v1 - r.v0), 0, f.nz * (r.v1 - r.v0)], [0, g, 0], 1, 0.1, wall, 0.8); m.quad(P(r.u1, top, r.v1), [-f.nx * (r.v1 - r.v0), 0, -f.nz * (r.v1 - r.v0)], [0, g, 0], 1, 0.1, wall, 0.8); m.quad(P(r.u0, top, r.v1), [f.rx * (r.u1 - r.u0), 0, f.rz * (r.u1 - r.u0)], [0, g, 0], 1, 0.1, wall, 0.9);
      m.quad(P(r.u1, top, r.v0 - HALF), [-f.rx * (r.u1 - r.u0), 0, -f.rz * (r.u1 - r.u0)], [0, g, 0], 1, 0.1, wall, 0.9);
    }
  }
  /** The top of the stairs: a landing with a rail on the open side, and the roof itself as something to stand on. */
  function hut(r: Room) {
    const grey: Paint = { tex: 'panel', color: 0xb0a89c, glow: 0.7 };
    // The landing stops short of the half landing below it: anybody walking down there needs the headroom.
    const end = k.s1 + LANDING;
    box(r.u0, y - 0.24, k.s1, 1.5, y, end, grey); box(r.u0, y, end - 0.05, 1.5, y + 0.95, end, grey); box(1.5, y, k.s1, 1.6, y + 0.95, end, grey);
    const h = lotHeight(l); solid(0, h - 0.3, 0, f.w, h, r.v0 - HALF); solid(r.u1 + HALF, h - 0.3, r.v0 - HALF, f.w, h, f.d); solid(0, h - 0.3, r.v0 - HALF, r.u0 - HALF, h, f.d); solid(0, h - 0.3, r.v1 + HALF, f.w, h, f.d);
  }
}
export const inRect = (r: Rect, u: number, v: number, g = 0) => u > r.u0 - g && u < r.u1 + g && v > r.v0 - g && v < r.v1 + g;
