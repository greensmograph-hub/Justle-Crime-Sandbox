import { Rng, hashSeed } from '../core/rng';
import type { MeshBuilder, Paint } from '../render/mesh';
import { Shape } from '../render/shape';
import type { Grade } from '../sim/repairs';
import { gradeOf } from '../sim/repairs';
import { WALL, lotFrame, skeleton, type City } from '../world/city';
import { spotOf, type Spot, type Wrong } from '../world/damage';
import { levelY, type Level, type Room } from '../world/interior';
import { STEPS, TREAD } from './build';
import type { Card, Hole } from './decay';

/**
 * What is broken on one floor, and what has been done about it. A broken thing is drawn wrecked; a repaired one shows how
 * good the work was. None of it is solid, so it never shuts anybody in or out. What moves is in src/render/damageFx.ts.
 */
export type Hurt = Wrong & { /** How far the repair has got. */ done: number; /** How good the finished repair was, 0 to 1. Missing while it is broken. */ quality?: number };
/** 'broken', or how the repair came out. */
export type State = Grade | 'broken';
export const stateOf = (w: Hurt): State => (w.quality === undefined ? 'broken' : gradeOf(w.quality));
/** How crooked a repaired door hangs. */
export const sagOf = (state: State) => (state === 'bad' ? 0.075 : state === 'fair' ? 0.022 : 0);
/** The things that stand against a wall and want the floor in front of them kept clear of furniture. */
export const STANDS = new Set(['boiler', 'fuses', 'storage']);

const TAPE = 0xa9b0b6, RUST = 0x7a4a2c;

/** Where the drips come through the ceiling of the floor under a leaking roof, in lot metres, one to a room. */
export function dripsOf(city: City, lot: number, level: Level): { u: number; v: number; puddle: boolean }[] {
  const r = new Rng(hashSeed(`${city.seed}:drip:${lot}`)), out: { u: number; v: number; puddle: boolean }[] = [];
  for (const room of level.rooms) {
    if (room.kind === 'stairs' || room.u1 - room.u0 < 1.4 || room.v1 - room.v0 < 1.4) continue;
    out.push({ u: r.range(room.u0 + 0.7, room.u1 - 0.7), v: r.range(room.v0 + 0.7, room.v1 - 0.7), puddle: r.chance(0.6) });
  }
  return out;
}

/**
 * Where the holes are knocked in a wall: how far along it from the spot each one starts, and how high. They keep off the
 * doorways in that wall, so none of them hangs in mid air.
 */
export function holesOf(city: City, lot: number, level: Level, s: Spot, area: Wrong['area']): { a: number; h: number; w: number; high: number }[] {
  const r = new Rng(hashSeed(`${city.seed}:holes:${lot}:${area}`)), want = 2 + r.int(0, 1), out: { a: number; h: number; w: number; high: number }[] = [];
  // Along the wall in lot metres, as somebody facing it sees it.
  const eu = -s.dv, ev = s.du, from = s.dv ? s.room.u0 : s.room.v0, to = s.dv ? s.room.u1 : s.room.v1;
  const doors = level.openings.filter(o => (s.dv ? o.along === 'u' && Math.abs(o.v - s.v) < 0.25 : o.along === 'v' && Math.abs(o.u - s.u) < 0.25));
  for (const slot of [-1.3, -0.35, 0.6, 1.55, -2.25, 2.5, -3.2]) {
    if (out.length >= want) break;
    const a = slot + r.range(-0.15, 0.15), w = r.range(0.45, 0.75), at = (x: number) => (s.dv ? s.u + eu * x : s.v + ev * x), lo = Math.min(at(a), at(a + w)), hi = Math.max(at(a), at(a + w));
    if (lo < from + 0.1 || hi > to - 0.1 || doors.some(o => { const c = s.dv ? o.u : o.v; return lo < c + o.w / 2 + 0.12 && hi > c - o.w / 2 - 0.12; })) continue;
    out.push({ a, h: r.range(0.35, 1.35), w, high: r.range(0.4, 0.7) });
  }
  return out;
}

/** Boards, tape and glass at one window, after the glass has had its repair or while it waits for one. `card` is measured along the wall. */
export function windowState(r: Rng, card: Card, len: number, h: Hole, state: State, glow: number) {
  if (state === 'broken' || state === 'clean') return;
  const x0 = Math.max(0.01, h.a), x1 = Math.min(len - 0.01, h.b), mid = (h.y0 + h.y1) / 2, tape: Paint = { tex: 'white', color: TAPE, glow: glow * 0.9 }, wood: Paint = { tex: 'wood', color: 0x8c6a48, glow: glow * 0.85 };
  const w = x1 - x0, H = h.y1 - h.y0;
  if (state === 'fair') { card(x0 + w * 0.1, x0 + w * 0.55, h.y0 + H * 0.55, h.y0 + H * 0.55 + 0.05, 0.03, tape, false, 0.14); return; }
  // A bad job: tape across the crack, a board they never took down, and a smear.
  card(x0, x1, h.y0 + 0.08, h.y0 + 0.14, 0.031, tape, false, H * 0.8); card(x0, x1, h.y1 - 0.14, h.y1 - 0.08, 0.033, tape, false, -H * 0.8);
  card(x0 - 0.08, x1 + 0.06, mid - 0.28, mid - 0.1, 0.04, wood, false, r.range(0.14, 0.22));
  card(x0 + 0.04, x0 + w * 0.6, h.y0 + 0.05, h.y0 + H * 0.4, 0.02, { tex: 'stain', color: 0x5a5448, glow: glow * 0.9, tint: 5 });
}

export function drawDamage(city: City, lot: number, level: Level, m: MeshBuilder, list: Hurt[], y: number, glow: number) {
  const l = city.lots[lot], f = lotFrame(l);
  const P = (u: number, h: number, v: number): [number, number, number] => { const [x, z] = f.at(u, v); return [x, h, z]; };
  const along = (du: number, dv: number, n: number): [number, number, number] => [(f.rx * du + f.nx * dv) * n, 0, (f.rz * du + f.nz * dv) * n];
  /** A card lying on the floor, or with `up` false stuck to the ceiling. */
  const mat = (u: number, v: number, w: number, d: number, h: number, p: Paint, up = true) => { const a = up ? P(u - w / 2, h, v - d / 2) : P(u - w / 2, h, v + d / 2); m.quad(a, along(1, 0, w), along(0, 1, up ? d : -d), 1, 1, p); };
  const paint = (tex: Paint['tex'], color: number, g = 0.8, scale?: number): Paint => ({ tex, color, glow: glow * g, scale });
  const flat = (color: number, g = 0.8) => paint('white', color, g), lit = (color: number) => ({ tex: 'white' as const, color, glow: 1 });
  const dark = flat(0x14100c, 0.35), torn = paint('wood', 0x6a5038), tape = flat(TAPE, 0.9), rusty = flat(RUST, 0.7);
  const stain = (c = 0x50402c): Paint => ({ tex: 'stain', color: c, glow: glow * 0.9, tint: 5 });
  /** A frame at a spot: x along what it is against, as somebody facing it sees it, y up, z out from it. */
  const frame = (s: Spot, out = 0.0) => {
    const [ox, oz] = f.at(s.u + s.du * out, s.v + s.dv * out), e = along(-s.dv, s.du, 1), o = along(s.du, s.dv, 1);
    return new Shape(m, ox, y, oz, e[0], e[2], o[0], o[2], glow, false, false);
  };
  /** Bits lying about, each turned its own way. */
  const rubble = (r: Rng, S: Shape, x: number, z: number, n: number, p: Paint, size = 0.14, spread = 0.55) => { for (let i = 0; i < n; i++) { const s = r.range(size * 0.5, size), t = S.at(x + r.range(-spread, spread), 0, z + r.range(-0.3, 0.35), r.range(0, 3)); t.box(-s / 2, 0.005, -s * 0.35, s / 2, 0.005 + s * r.range(0.25, 0.55), s * 0.35, p); } };
  /** Wraps of tape round a pipe that runs from a to b, crooked on purpose. */
  const wrap = (S: Shape, x: number, yy: number, z: number, upright: boolean, r: number) => { for (let i = -1; i <= 1; i++) { const d = i * 0.055, k = r * (1.45 - Math.abs(i) * 0.15); if (upright) S.tube(x + i * 0.006, yy + d - 0.026, z, x - i * 0.006, yy + d + 0.026, z, k, tape, k, 8, true); else S.tube(x + d - 0.026, yy + i * 0.008, z, x + d + 0.026, yy - i * 0.008, z, k, tape, k, 8, true); } S.tube(x + 0.02, yy - 0.02, z + r, x + 0.09, yy - 0.19, z + r * 1.6, 0.012, tape, 0.006, 4); };
  const bucket = (S: Shape, x: number, z: number) => { S.lathe(x, z, [[0.1, 0.005], [0.14, 0.24], [0.15, 0.25]], paint('steel', 0x8a96a0, 0.7), 9); S.can(x, z, 0.128, 0.19, 0.2, flat(0x30505a, 0.6)); };
  const ceil = level.ceil;

  for (const w of list) {
    const s = spotOf(city, lot, w.area, w.kind); if (!s || s.level !== level.n || w.kind === 'windows') continue;
    const r = new Rng(hashSeed(`${city.seed}:look:${lot}:${w.area}:${w.kind}`)), state = stateOf(w), broke = state === 'broken', bad = state === 'bad', S = frame(s);
    if (w.kind === 'holes') {
      if (state === 'clean') continue;
      // Plaster knocked through to the lath, in two or three places. A repair goes over the same places.
      for (const [i, { a, h, w: W, high: H }] of holesOf(city, lot, level, s, w.area).entries()) {
        const z = 0.03 + i * 0.002, cx = a + W / 2, cy = h + H / 2;
        if (broke) {
          S.face(a - 0.06, h - 0.05, a + W + 0.06, h + H + 0.05, z - 0.012, stain(0x3c342a));
          // A ragged edge, not a square one: an eight sided bite out of the wall.
          const rim = Array.from({ length: 8 }, (_, k) => { const t = (k / 8) * Math.PI * 2, q = r.range(0.72, 1.12); return [cx + Math.cos(t) * W * 0.55 * q, cy + Math.sin(t) * H * 0.55 * q] as const; });
          for (let k = 0; k < 8; k += 2) S.quad([cx, cy, z], [...rim[k], z], [...rim[(k + 1) % 8], z], [...rim[(k + 2) % 8], z], dark);
          // Lath behind, some of it snapped, and a gap between each.
          for (let k = 1; k < 5; k++) { const ly = h + (k * H) / 5, cut = r.chance(0.35) ? r.range(0.2, 0.6) : 1, tilt = r.range(-0.03, 0.03); S.quad([a + 0.03, ly, z + 0.008], [a + 0.03 + (W - 0.06) * cut, ly + tilt, z + 0.008], [a + 0.03 + (W - 0.06) * cut, ly + 0.035 + tilt, z + 0.008], [a + 0.03, ly + 0.035, z + 0.008], torn); if (cut < 1) S.tube(a + 0.03 + (W - 0.06) * cut, ly + 0.02, z + 0.01, a + 0.09 + (W - 0.06) * cut, ly - 0.06, z + 0.07, 0.012, torn, 0.004, 4); }
          // Cracks running out from it, and a flap of plaster still hanging on.
          for (let k = 0; k < 4; k++) { const t = r.range(0, 6.28), from = [cx + Math.cos(t) * W * 0.55, cy + Math.sin(t) * H * 0.55], mid = [from[0] + Math.cos(t) * 0.14 + r.range(-0.07, 0.07), from[1] + Math.sin(t) * 0.14 + r.range(-0.07, 0.07)], end = [mid[0] + Math.cos(t) * 0.12 + r.range(-0.08, 0.08), mid[1] + Math.sin(t) * 0.12]; S.tube(from[0], from[1], z, mid[0], mid[1], z, 0.006, dark, 0.004, 3); S.tube(mid[0], mid[1], z, end[0], end[1], z, 0.004, dark, 0.001, 3); }
          S.quad([a + W * 0.6, h + H - 0.02, z + 0.012], [a + W * 0.95, h + H - 0.06, z + 0.012], [a + W * 1.02, h + H - 0.3, z + 0.11], [a + W * 0.7, h + H - 0.34, z + 0.09], paint('plaster', 0xbfb6a6, 0.8));
        } else if (bad) {
          // Lumpy plaster: gobs of different depths and shades, proud of the wall, with the trowel left in it.
          S.face(a - 0.08, h - 0.07, a + W + 0.08, h + H + 0.07, z - 0.012, stain(0x8a8478));
          for (let k = 0; k < 9; k++) { const gw = r.range(0.14, W * 0.55), gh = r.range(0.1, H * 0.45), gx = a + r.range(-0.03, Math.max(0, W - gw + 0.03)), gy = h + r.range(-0.03, Math.max(0, H - gh + 0.03)); S.block(gx, gy, 0.012, gx + gw, gy + gh, 0.03 + r.range(0.005, 0.045), paint('plaster', r.pick([0xb8b2a4, 0xa8a294, 0xcac4b6]), 0.8), undefined, 0.014); }
          for (let k = 0; k < 3; k++) { const ty = h + r.range(0.05, H), tx = a + r.range(-0.05, W * 0.4); S.tube(tx, ty, 0.07, tx + r.range(0.2, 0.45), ty + r.range(-0.14, 0.14), 0.07, 0.008, flat(0x8a8478), 0.003, 3); }
        } else S.face(a - 0.03, h - 0.03, a + W + 0.03, h + H + 0.03, z, paint('plaster', 0xbcb6aa, 0.8, 1));
      }
      if (broke) { rubble(r, S, 0, 0.35, 14, paint('plaster', 0xc8c0b0), 0.16, 1.1); rubble(r, S, 0.2, 0.3, 4, paint('brick', 0x9a6a58), 0.16, 0.7); rubble(r, S, -0.2, 0.45, 3, torn, 0.26, 0.8); S.lathe(-0.45, 0.2, [[0.3, 0.006], [0.14, 0.07], [0, 0.09]], paint('plaster', 0xb4ac9c), 7, 1.3, 0.6); }
      else if (bad) rubble(r, S, 0, 0.3, 3, paint('plaster', 0xb8b0a0), 0.08, 0.8);
    } else if (w.kind === 'door') {
      const sx = 0.62;
      if (broke) {
        // The leaf is off its hinges and leaning, with what came off it on the floor.
        const lean = frame(s, 0.06), color = w.area === 'common' ? 0x9cc0b0 : 0xc8a080, wood = paint('door', color);
        lean.quad([-sx - 0.45, 0, 0.28], [-sx + 0.45, 0, 0.28], [-sx + 0.87, 1.7, 0.03], [-sx - 0.03, 1.7, 0.03], wood);
        lean.quad([-sx - 0.47, 0.01, 0.24], [-sx - 0.45, 0, 0.28], [-sx - 0.03, 1.7, 0.03], [-sx - 0.05, 1.71, 0], paint('wood', 0x6a5038));
        // A boot hole, a split down the panel and the lock hanging out of it.
        lean.quad([-sx - 0.05, 0.62, 0.205], [-sx + 0.3, 0.7, 0.19], [-sx + 0.26, 0.98, 0.15], [-sx - 0.02, 0.9, 0.16], dark);
        lean.tube(-sx + 0.12, 0.98, 0.17, -sx + 0.34, 1.5, 0.095, 0.008, dark, 0.003, 3);
        lean.tube(-sx + 0.52, 0.86, 0.19, -sx + 0.53, 0.74, 0.22, 0.02, flat(0xc8b070), 0.016, 6, true);
        // Splintered frame and a torn hinge, where it used to hang.
        const jamb = frame(s, -0.04);
        for (let i = 0; i < 6; i++) { const h = 0.3 + i * 0.28 + r.range(-0.06, 0.06), side = i % 2 ? 0.55 : -0.55; jamb.tube(side, h, 0.02, side + r.range(-0.11, 0.11), h + r.range(-0.12, 0.14), 0.11, 0.016, torn, 0.002, 4); }
        for (const h of [0.35, 1.55]) jamb.box(0.52, h, 0.02, 0.59, h + 0.12, 0.05, rusty);
        rubble(r, S, 0.05, 0.45, 9, torn, 0.22, 0.6); S.lathe(0.35, 0.55, [[0.035, 0.008], [0.03, 0.045], [0, 0.05]], flat(0xc8b070), 7);
        for (let i = 0; i < 5; i++) S.box(r.range(-0.4, 0.5), 0.006, r.range(0.2, 0.7), r.range(-0.4, 0.5) + 0.02, 0.012, r.range(0.2, 0.7), flat(0x9aa0a8));
        mat(s.u + s.du * 0.5, s.v + s.dv * 0.5, 1.1, 0.7, y + 0.03, stain());
      } else if (state !== 'clean') {
        // Hung again, but the frame still shows it. The leaf itself hangs crooked (see Doors.hang).
        const jamb = frame(s, -0.02);
        jamb.box(0.56, 1.5, 0, 0.66, 1.72, 0.025, torn);
        if (bad) { jamb.box(-0.72, 0.9, 0, -0.56, 1.24, 0.03, paint('wood', 0xb0906a)); for (const h of [0.95, 1.18]) jamb.tube(-0.64, h, 0.02, -0.63, h + 0.01, 0.075, 0.007, flat(0x6a7078), 0.007, 4); jamb.face(-0.45, 2.13, 0.3, 2.19, 0.02, tape); rubble(r, S, 0.2, 0.3, 4, torn, 0.11, 0.5); S.box(0.3, 0.006, 0.18, 0.46, 0.045, 0.3, paint('carton', 0xb89868)); }
      }
    } else if (w.kind === 'stairs') {
      if (state === 'clean') continue;
      // On the first treads of the flight that goes up from here.
      const room = s.room, all = levelY(level.n + 1) - y, rise = all / (all > 4 ? 2 : 1) / STEPS, k = skeleton(l);
      const T = new Shape(m, ...P(room.u0, y, k.s1), f.rx, f.rz, f.nx, f.nz, glow, false, false), nail = flat(0x50565c), wood = paint('wood', 0xc8a472);
      for (const i of [0, 2, 3]) {
        const h = (i + 1) * rise, z0 = i * TREAD, z1 = z0 + TREAD - 0.02;
        if (broke) {
          // The tread is gone: a black gap, its two ends sprung up, and splinters round the break.
          const at = r.range(0.4, 0.7), lift = r.range(0.1, 0.24);
          T.quad([0.08, h + 0.004, z1], [1.08, h + 0.004, z1], [1.08, h + 0.004, z0 + 0.02], [0.08, h + 0.004, z0 + 0.02], dark);
          T.quad([0.04, h + 0.01, z1], [at - 0.08, h + lift, z1], [at - 0.08, h + lift, z0], [0.04, h + 0.01, z0], torn);
          T.quad([at + 0.14, h - 0.02, z1], [1.1, h + 0.012, z1], [1.1, h + 0.012, z0 + 0.04], [at + 0.14, h - 0.02, z0 + 0.04], torn);
          for (let q = 0; q < 4; q++) { const x = q < 2 ? at - 0.09 : at + 0.14, hh = q < 2 ? h + lift : h, zz = z0 + 0.05 + (q % 2) * 0.13; T.tube(x, hh, zz, x + (q < 2 ? 0.1 : -0.08) + r.range(-0.03, 0.03), hh + r.range(0.02, 0.13), zz + r.range(-0.04, 0.04), 0.014, wood, 0.001, 3); }
          T.tube(0.12, h, z0 + 0.1, 0.13, h + 0.08, z0 + 0.12, 0.006, nail, 0.004, 4);
        } else {
          // New boards, lighter than the old ones. A bad job leaves them crooked, short and bristling with nails.
          const tilt = bad ? r.range(-0.07, 0.07) : i === 2 ? 0.02 : 0, short = bad ? r.range(0.02, 0.2) : 0.04, over = bad ? r.range(-0.03, 0.08) : 0, c = paint('wood', bad ? r.pick([0x8a6a4a, 0xd8b888, 0x6a5038]) : 0xd8b880), top = h + 0.035;
          T.quad([0.03 + short, top - tilt, z1 + over], [1.11, top + tilt, z1], [1.11, top + tilt, z0], [0.03 + short, top - tilt, z0 + over], c);
          T.quad([0.03 + short, h - 0.02, z0 + over], [1.11, h - 0.02, z0], [1.11, top + tilt, z0], [0.03 + short, top - tilt, z0 + over], c);
          for (const x of [0.12 + short, 1.02]) T.tube(x, top - 0.01, z0 + 0.1, x + (bad ? r.range(-0.05, 0.05) : 0), top + (bad ? r.range(0.04, 0.1) : 0.008), z0 + 0.1, 0.007, nail, 0.007, 4, true);
        }
      }
      // What came out lies at the foot, or what was left over.
      const foot = frame(s, 0); if (broke) rubble(r, foot, -0.6, -0.1, 9, torn, 0.24, 0.45); else if (bad) rubble(r, foot, -0.5, -0.1, 3, torn, 0.18, 0.3);
    } else if (w.kind === 'boiler') {
      const body = paint('steel', 0x8c8478, broke ? 0.55 : 0.8, 1.2), pipe = paint('steel', 0xb0b4b8, 0.8), red = flat(0xa83a2a), brass = flat(0xc8a860);
      // The boiler itself: a jacketed tank on a plinth, with its flue, two risers, a fire door and a gauge.
      S.box(-0.62, 0, 0.02, 0.62, 0.09, 0.5, flat(0x4a4644, 0.6)); S.block(-0.55, 0.09, 0.04, 0.45, 1.42, 0.46, body, paint('steel', 0x6c665c, 0.6), 0.09);
      for (const h of [0.34, 1.16]) S.box(-0.565, h, 0.03, 0.465, h + 0.055, 0.475, flat(0x5c5650, 0.6));
      S.tube(-0.28, 1.42, 0.25, -0.28, ceil - 0.02, 0.25, 0.11, paint('steel', 0x8a8c90, 0.7), 0.11, 10);
      S.can(-0.28, 0.25, 0.14, 1.42, 1.5, flat(0x5a5650, 0.6));
      // The hot riser. Broken, it has burst halfway up and the ends stick out apart.
      if (broke) { S.tube(0.62, 0.3, 0.14, 0.62, 1.25, 0.14, 0.048, pipe, 0.048, 8); S.tube(0.62, 1.25, 0.14, 0.71, 1.36, 0.22, 0.048, pipe, 0.062, 8); S.tube(0.62, 1.66, 0.14, 0.62, ceil, 0.14, 0.048, pipe, 0.048, 8); S.tube(0.53, 1.55, 0.2, 0.62, 1.66, 0.14, 0.064, pipe, 0.048, 8); for (let i = 0; i < 4; i++) S.tube(0.71, 1.36, 0.22, 0.71 + r.range(-0.07, 0.07), 1.4 + r.range(0, 0.08), 0.22 + r.range(0, 0.07), 0.01, rusty, 0.001, 3); }
      else S.tube(0.62, 0.3, 0.14, 0.62, ceil, 0.14, 0.048, pipe, 0.048, 8);
      S.tube(0.45, 0.3, 0.14, 0.64, 0.3, 0.14, 0.048, pipe, 0.048, 8, true); S.can(0.62, 0.14, 0.062, 0.62, 0.7, red);
      S.tube(0.62, 0.66, 0.18, 0.62, 0.66, 0.27, 0.012, brass); S.lathe(0.62, 0.27, [[0, 0.645], [0.075, 0.65], [0.075, 0.672], [0, 0.677]], red, 10);
      // Gauge: a white face in a brass ring. The needle sits on nothing until it is running.
      S.tube(0.18, 1.02, 0.46, 0.18, 1.02, 0.495, 0.12, brass, 0.12, 12, true); S.tube(0.18, 1.02, 0.495, 0.18, 1.02, 0.5, 0.095, flat(0xf0ecdc), 0.095, 12, true);
      const ang = broke ? 3.7 : bad ? 2.4 : 1.6; S.tube(0.18, 1.02, 0.508, 0.18 + Math.cos(ang) * 0.075, 1.02 + Math.sin(ang) * 0.075, 0.508, 0.007, flat(0xc03020), 0.002, 4);
      if (broke) { S.tube(0.11, 1.1, 0.51, 0.2, 0.99, 0.51, 0.004, dark, 0.002, 3); S.tube(0.2, 0.99, 0.51, 0.17, 0.93, 0.51, 0.003, dark, 0.001, 3); }
      // The fire door: hanging open on a cold black box, or shut with the flame showing through its window.
      if (broke) { S.face(-0.38, 0.45, 0.02, 0.82, 0.468, flat(0x080604, 0.1)); for (let i = 0; i < 3; i++) S.tube(-0.36, 0.49 + i * 0.03, 0.47, 0, 0.51 + i * 0.02, 0.47, 0.014, flat(0x2a2420, 0.3), 0.01, 4); S.at(-0.38, 0.42, 0.47, -1.9).block(0, 0, 0, 0.4, 0.37, 0.035, flat(0x34302c, 0.6)); }
      else { S.block(-0.39, 0.44, 0.45, 0.03, 0.83, 0.5, flat(0x34302c, 0.6)); S.face(-0.3, 0.54, -0.06, 0.73, 0.503, lit(bad ? 0xb8641c : 0xffa030)); for (let i = 0; i < 4; i++) S.box(-0.29 + i * 0.065, 0.54, 0.503, -0.275 + i * 0.065, 0.73, 0.512, flat(0x1c1a18, 0.4)); }
      S.face(0.3, 1.26, 0.37, 1.33, 0.47, broke ? flat(0x501c18, 0.3) : lit(bad ? 0xf0a020 : 0x50e070));
      if (broke) {
        // Scorched and split, rust running down from the seam, a puddle and what fell off.
        S.face(-0.56, 0.45, -0.05, 1.45, 0.473, stain(0x1c1410)); S.face(0.0, 0.1, 0.47, 0.9, 0.474, stain(0x3a2418));
        let px = -0.02, py = 1.34; for (let i = 0; i < 6; i++) { const nx = px + r.range(-0.09, 0.09), ny = py - r.range(0.07, 0.13); S.tube(px, py, 0.476, nx, ny, 0.476, 0.013, dark, 0.009, 3); px = nx; py = ny; }
        for (let i = 0; i < 4; i++) { const x = r.range(-0.45, 0.35), top = r.range(0.7, 1.1); S.face(x, top - r.range(0.3, 0.55), x + 0.025, top, 0.477, rusty); }
        S.box(-0.28, 0.1, 0.52, 0.12, 0.125, 0.82, flat(0x8c8478, 0.6)); // the jacket panel that came away
        rubble(r, S, 0.1, 0.65, 6, rusty, 0.07, 0.55); mat(s.u + s.du * 0.62, s.v + s.dv * 0.62, 1.5, 1, y + 0.04, paint('water', 0x3a3024, 0.5));
        // A tag somebody tied on it.
        S.tube(0.62, 0.66, 0.27, 0.54, 0.52, 0.33, 0.004, dark); S.face(0.47, 0.36, 0.61, 0.52, 0.335, flat(0xf4ecd0)); S.face(0.49, 0.45, 0.59, 0.49, 0.337, flat(0xc02818, 1));
      } else if (bad) {
        wrap(S, 0.62, 1.45, 0.14, true, 0.048);
        S.quad([-0.34, 0.93, 0.48], [0.02, 0.86, 0.48], [0.07, 1.12, 0.48], [-0.29, 1.19, 0.48], paint('metal', 0x9aa4ac)); for (const [bx, by] of [[-0.3, 0.95], [-0.01, 0.9], [0.03, 1.09], [-0.27, 1.15]]) S.tube(bx, by, 0.48, bx, by, 0.5, 0.012, rusty, 0.012, 4, true);
        S.face(0.05, 0.2, 0.35, 0.75, 0.474, stain(0x4a2c1a)); bucket(S, 0.64, 0.42); mat(s.u + s.du * 0.62, s.v + s.dv * 0.62, 0.7, 0.5, y + 0.035, paint('water', 0x3a3024, 0.5));
      } else if (state === 'fair') S.block(-0.34, 0.9, 0.455, -0.04, 1.12, 0.475, paint('steel', 0x9a948a, 0.8));
    } else if (w.kind === 'fuses') {
      const box = paint('metal', 0x6a7078), pipe = paint('steel', 0x9aa0a6, 0.7);
      S.box(-0.37, 0.92, 0, 0.37, 1.82, 0.1, box);
      for (const x of [-0.24, 0, 0.24]) S.tube(x, 1.82, 0.05, x, ceil, 0.05, 0.022, pipe, 0.022, 6);
      if (broke) {
        S.face(-0.6, 1.2, 0.6, 2.35, 0.012, stain(0x100c0a)); S.face(-0.33, 0.96, 0.33, 1.78, 0.102, dark);
        // Eight fuses, most of them blown: black, split or gone from the holder.
        for (let i = 0; i < 6; i++) { const x = -0.22 + (i % 3) * 0.19, h = 1.14 + Math.floor(i / 3) * 0.33, blown = i !== 2; S.face(x - 0.065, h - 0.085, x + 0.065, h + 0.085, 0.104, flat(0x3a3e44, 0.6)); if (i !== 4) S.tube(x, h, 0.1, x + (i === 1 ? 0.025 : 0), h - (i === 1 ? 0.04 : 0), 0.15, 0.042, flat(blown ? 0x1a1612 : 0x8a7a50, blown ? 0.4 : 0.9), 0.034, 8, true); if (blown) S.face(x - 0.05, h + 0.04, x + 0.05, h + 0.17, 0.11 + i * 0.001, stain(0x0c0806)); }
        // The cover, hanging from its bottom hinge.
        S.quad([-0.37, 0.9, 0.11], [0.37, 0.94, 0.11], [0.45, 0.32, 0.27], [-0.29, 0.28, 0.27], box); S.face(-0.2, 0.5, 0.1, 0.68, 0.24, flat(0xe8c030));
        for (let i = 0; i < 3; i++) { const x = -0.2 + i * 0.2, c = flat([0xc83a2a, 0x2a5ac8, 0xd8b030][i]); let px = x, py = 0.98, pz = 0.12; for (let k = 1; k <= 3; k++) { const nx = x + r.range(-0.1, 0.1), ny = 0.98 - k * r.range(0.12, 0.17), nz = 0.12 + Math.sin(k) * 0.14; S.tube(px, py, pz, nx, ny, nz, 0.012, c, 0.012, 4); px = nx; py = ny; pz = nz; } S.tube(px, py, pz, px + r.range(-0.03, 0.03), py - 0.04, pz, 0.008, flat(0xd8a060), 0.002, 4); }
        rubble(r, S, 0, 0.35, 5, flat(0x1c1814, 0.5), 0.07, 0.35); mat(s.u + s.du * 0.3, s.v + s.dv * 0.3, 0.8, 0.5, y + 0.03, stain(0x141010));
      } else {
        const skew = bad ? 0.07 : state === 'fair' ? 0.015 : 0;
        S.quad([-0.35, 0.95, 0.115], [0.35, 0.95 - skew, bad ? 0.14 : 0.115], [0.35, 1.79 - skew, bad ? 0.14 : 0.115], [-0.35, 1.79, 0.115], paint('metal', 0x848c96));
        S.face(-0.1, 1.5, 0.1, 1.62, 0.145, flat(0xe8c030)); S.face(0.2, 1.66, 0.27, 1.73, 0.147, bad ? lit(0xf0a020) : lit(0x50e070));
        if (bad) { S.face(-0.62, 1.55, -0.3, 2.1, 0.012, stain(0x2a201a)); S.quad([-0.42, 1.02, 0.15], [-0.36, 0.96, 0.15], [0.42, 1.68, 0.165], [0.36, 1.74, 0.165], tape); S.quad([0.36, 0.96, 0.155], [0.42, 1.02, 0.155], [-0.36, 1.74, 0.17], [-0.42, 1.68, 0.17], tape); S.tube(0.1, 0.94, 0.1, 0.18, 0.7, 0.22, 0.012, flat(0xc83a2a), 0.012, 4); S.tube(0.18, 0.7, 0.22, 0.12, 0.6, 0.2, 0.012, flat(0xc83a2a), 0.012, 4); S.tube(0.12, 0.6, 0.2, 0.125, 0.56, 0.2, 0.016, tape, 0.012, 5, true); }
      }
    } else if (w.kind === 'storage') {
      const post = paint('metal', 0x8a9298), mesh: Paint = { tex: 'grille', color: 0x9aa0a8, glow: glow * 0.7, scale: 0.5 };
      for (let i = 0; i < 4; i++) { const x = -1.1 + i * 0.72, lean = broke ? r.range(-0.02, 0.02) + (i % 2 ? 0.34 : -0.24) : bad ? r.range(-0.11, 0.11) : 0; S.tube(x, 0, 0.12 + (broke ? i * 0.03 : 0), x + lean, 1.75 - (broke ? 0.3 : 0), 0.12 + (broke ? i * 0.07 : 0), 0.028, post, 0.028, 6, true); }
      if (broke) {
        S.quad([-1.05, 0.05, 0.14], [-0.4, 0.02, 0.5], [-0.3, 0.7, 0.34], [-0.95, 0.95, 0.12], mesh); S.quad([0.1, 0.01, 0.62], [0.75, 0.01, 0.7], [0.82, 0.05, 0.2], [0.14, 0.06, 0.16], mesh); S.quad([0.4, 0.8, 0.14], [1.02, 0.62, 0.3], [1.1, 1.4, 0.16], [0.48, 1.5, 0.12], mesh);
        S.tube(-1.1, 1.3, 0.12, 0.2, 0.7, 0.42, 0.022, post, 0.022, 5);
        // Broken open crates and what was in them.
        rubble(r, S, 0, 0.6, 6, paint('crate', 0xc0a070), 0.34, 0.9); rubble(r, S, 0.2, 0.75, 7, paint('carton', 0xb89060), 0.14, 0.9); rubble(r, S, -0.3, 0.55, 5, flat(0x4a6a8a), 0.08, 0.8);
        for (let i = 0; i < 3; i++) { const x = r.range(-0.8, 0.8), z = r.range(0.5, 0.9); S.tube(x, 0.04, z, x + 0.16, 0.04, z + r.range(-0.1, 0.1), 0.035, paint('steel', 0x8a7a50), 0.035, 7, true); }
      } else {
        for (let i = 0; i < 3; i++) { const x = -1.08 + i * 0.72, t = bad ? r.range(-0.09, 0.09) : 0; S.quad([x, 0.08 - t / 2, 0.12], [x + 0.68, 0.08 + t / 2, 0.12], [x + 0.68, 1.68 + t, 0.12 + Math.abs(t)], [x, 1.68 - t, 0.12], mesh); }
        for (const h of [0.1, 1.68]) S.tube(-1.12, h, 0.13, 1.1, h + (bad ? r.range(-0.08, 0.08) : 0), 0.13, 0.022, post, 0.022, 5, true);
        S.box(0.02, 0.85, 0.135, 0.12, 0.99, 0.175, flat(0xc8a860));
        if (bad) { for (let i = 0; i < 5; i++) { const x = r.range(-1, 0.9), h = r.range(0.2, 1.5); S.tube(x, h, 0.14, x + 0.09, h + r.range(-0.07, 0.07), 0.15, 0.008, flat(0x3a3c40), 0.008, 4, true); } S.quad([-0.95, 0.5, 0.16], [0.2, 0.78, 0.16], [0.17, 0.9, 0.16], [-0.98, 0.62, 0.16], paint('wood', 0x8c6a48)); }
      }
    } else if (w.kind === 'flood') {
      const pipe = paint('steel', 0x9aa4ac, 0.8);
      // The whole cellar, going down as it is pumped out.
      if (broke) mat((WALL + f.w - WALL) / 2, f.d / 2, f.w - WALL * 2, f.d - WALL * 2, y + 0.04 + 0.26 * (1 - w.done), paint('water', 0x3a5a58, 0.75));
      // The main: it comes down the wall, through a valve and into the floor. Burst, it has split at the joint.
      S.tube(0, ceil, 0.08, 0, 1.2, 0.08, 0.055, pipe, 0.055, 9); S.tube(0, 0.95, 0.08, 0, 0, 0.08, 0.055, pipe, 0.055, 9);
      if (broke) { S.tube(0, 1.2, 0.08, 0.06, 1.1, 0.13, 0.055, pipe, 0.075, 9); S.tube(0, 0.95, 0.08, -0.04, 1.03, 0.12, 0.055, pipe, 0.068, 9); S.face(-0.28, 0.6, 0.28, 1.7, 0.02, stain(0x203840)); }
      else S.tube(0, 0.95, 0.08, 0, 1.2, 0.08, 0.062, pipe, 0.062, 9);
      S.tube(0, 0.6, 0.12, 0, 0.6, 0.2, 0.015, pipe); for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2, b = ((i + 1) / 8) * Math.PI * 2; S.tube(Math.cos(a) * 0.13, 0.6 + Math.sin(a) * 0.13, 0.2, Math.cos(b) * 0.13, 0.6 + Math.sin(b) * 0.13, 0.2, 0.016, flat(0xb83020), 0.016, 5); }
      for (const [dx, dy] of [[1, 0], [0, 1]]) S.tube(-dx * 0.13, 0.6 - dy * 0.13, 0.2, dx * 0.13, 0.6 + dy * 0.13, 0.2, 0.01, flat(0xb83020), 0.01, 4);
      for (const h of [0.25, 1.65, 2.2]) S.box(-0.085, h, 0, 0.085, h + 0.04, 0.14, flat(0x50565a, 0.6));
      // How high it got: a dirty line along the wall, until a good job has scrubbed it off.
      if (broke || bad) S.face(-1.5, 0.28, 1.5, 0.335, 0.015, flat(0x3c3426, 0.6));
      if (broke) {
        for (let i = 0; i < 3; i++) { const t = S.at(r.range(-1.5, 1.5), 0, r.range(0.4, 1.3), r.range(0, 3)); t.box(-0.16, 0.24 * (1 - w.done), -0.11, 0.16, 0.36 * (1 - w.done) + 0.02, 0.11, paint(i % 2 ? 'crate' : 'carton', i % 2 ? 0xa88858 : 0xb89868, 0.7)); }
      } else if (bad) { wrap(S, 0, 1.08, 0.08, true, 0.062); mat(s.u + s.du * 0.35, s.v + s.dv * 0.35, 0.9, 0.6, y + 0.03, paint('water', 0x2c4644, 0.6)); S.face(-0.2, 0.3, 0.2, 1.0, 0.02, stain(0x28424a)); bucket(S, 0.28, 0.25); }
      else if (state === 'fair') mat(s.u + s.du * 0.3, s.v + s.dv * 0.3, 0.8, 0.5, y + 0.028, stain(0x34444a));
    } else if (w.kind === 'leak') {
      if (level.n !== l.floors || state === 'clean') continue;
      if (broke) {
        mat(s.u, s.v, 2.2, 1.6, y + 0.02, paint('water', 0x283038, 0.55)); mat(s.u + 0.2, s.v - 0.1, 0.9, 0.7, y + 0.03, dark);
        // Torn roofing curled up round the hole.
        for (let i = 0; i < 7; i++) { const a = (i / 7) * Math.PI * 2, x = Math.cos(a) * 0.55, z = Math.sin(a) * 0.42, t = a + 0.5; S.quad([x - Math.sin(t) * 0.16, 0.035, z + Math.cos(t) * 0.16], [x + Math.sin(t) * 0.16, 0.035, z - Math.cos(t) * 0.16], [x * 1.28 + Math.sin(t) * 0.1, 0.1 + r.next() * 0.2, z * 1.28 - Math.cos(t) * 0.1], [x * 1.28 - Math.sin(t) * 0.1, 0.1 + r.next() * 0.2, z * 1.28 + Math.cos(t) * 0.1], paint('roof', 0x565656)); }
        rubble(r, S, -0.8, 0, 8, paint('roof', 0x4a4a4a), 0.26, 0.4);
      } else if (bad) {
        // A blue tarp held down with bricks.
        S.quad([-0.75, 0.05, 0.6], [0.7, 0.08, 0.5], [0.8, 0.06, -0.55], [-0.65, 0.09, -0.5], flat(0x2c5ea8, 0.7)); S.quad([-0.15, 0.09, 0.45], [0.3, 0.1, 0.4], [0.25, 0.16, -0.05], [-0.2, 0.13, 0], flat(0x3470c0, 0.7));
        for (const [x, z] of [[-0.62, 0.45], [0.58, 0.38], [0.66, -0.42], [-0.52, -0.4]]) S.at(x, 0, z, r.range(0, 3)).box(-0.11, 0.07, -0.06, 0.11, 0.15, 0.06, paint('brick', 0xa86850));
      } else { mat(s.u, s.v, 1.3, 1, y + 0.022, paint('roof', 0x3a3c40)); for (const x of [-0.6, 0.6]) S.box(x - 0.02, 0.025, -0.48, x + 0.02, 0.032, 0.48, flat(0x2a2c2e, 0.5)); }
    } else if (w.kind === 'vent') {
      const zinc = paint('metal', 0x9aa4ac), cap = paint('metal', 0x7a848c);
      if (broke) {
        // Blown over, with the hole it stood on open to the rain.
        mat(s.u, s.v, 0.7, 0.7, y + 0.025, dark);
        S.tube(0.5, 0.3, 0, 1.2, 0.27, 0.1, 0.27, zinc, 0.27, 9); S.tube(1.2, 0.27, 0.1, 1.46, 0.3, 0.14, 0.36, cap, 0.3, 9, true); S.tube(-1.6, 0.05, 0.3, -0.5, 0.05, 0.35, 0.035, paint('metal', 0xb0b8c0), 0.035, 5, true);
        for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; S.tube(Math.cos(a) * 0.3, 0.02, Math.sin(a) * 0.3, Math.cos(a) * 0.4, 0.1 + r.next() * 0.12, Math.sin(a) * 0.4, 0.03, cap, 0.008, 4); }
        rubble(r, S, 0.4, 0.5, 5, rusty, 0.08, 0.6);
      } else {
        const lx = bad ? 0.17 : state === 'fair' ? 0.04 : 0;
        S.can(0, 0, 0.34, 0, 0.07, cap); S.tube(0, 0.05, 0, lx, 0.7, lx * 0.4, 0.25, zinc, 0.25, 12);
        S.tube(lx, 0.7, lx * 0.4, lx * 1.2, 0.9, lx * 0.5, 0.36, cap, 0.15, 12, true);
        for (let i = 0; i < 9; i++) { const a = (i / 9) * Math.PI * 2; S.tube(lx + Math.cos(a) * 0.27, 0.7, lx * 0.4 + Math.sin(a) * 0.27, lx * 1.2 + Math.cos(a + 0.5) * 0.3, 0.83, lx * 0.5 + Math.sin(a + 0.5) * 0.3, 0.02, zinc, 0.02, 3); }
        if (bad) { wrap(S, lx * 0.5, 0.36, lx * 0.2, true, 0.19); for (const x of [-0.75, 0.8]) { S.tube(lx, 0.62, lx * 0.4, x, 0.06, 0.35, 0.006, flat(0x3a3c40), 0.006, 3); S.box(x - 0.11, 0, 0.29, x + 0.11, 0.08, 0.41, paint('brick', 0xa86850)); } }
      }
    }
  }
  // Water from the roof comes through the ceilings of the floor under it.
  const leak = list.find(w => w.kind === 'leak'), state = leak && stateOf(leak);
  if (leak && state !== 'clean' && level.n === l.floors - 1) {
    for (const [i, q] of dripsOf(city, lot, level).entries()) {
      const S = new Shape(m, ...P(q.u, y, q.v), f.rx, f.rz, f.nx, f.nz, glow, false, false);
      if (state === 'broken') {
        mat(q.u, q.v, 1.3, 1.1, y + ceil - 0.012, stain(0x5a3c1c), false);
        // The plaster bellies down where the water sits, and some of it has let go.
        S.lathe(0, 0, [[0, ceil - 0.14], [0.14, ceil - 0.11], [0.32, ceil - 0.015]], paint('plaster', 0xa89878, 0.7), 8);
        if (q.puddle) mat(q.u, q.v, 0.7, 0.55, y + 0.032, paint('water', 0x38404a, 0.6));
        if (i < 2) bucket(S, 0.02, 0.01); else rubble(new Rng(i + 5), S, 0, 0, 4, paint('plaster', 0xbfb4a0), 0.11, 0.25);
      } else {
        mat(q.u, q.v, 0.7, 0.6, y + ceil - 0.012, stain(state === 'bad' ? 0x6a4c2c : 0x8a7454), false);
        if (state === 'bad' && i === 0) { bucket(S, 0, 0); S.face(-0.2, ceil - 0.08, 0.18, ceil - 0.03, 0, flat(TAPE, 0.9)); }
      }
    }
  }
}
/** Which room a spot's furniture has to keep clear of, and how much of it, in room metres. */
export function clearFor(city: City, lot: number, level: Level, list: Hurt[], room: Room): [number, number, number, number][] {
  return list.flatMap(w => {
    if (!STANDS.has(w.kind)) return [];
    const s = spotOf(city, lot, w.area, w.kind); if (!s || s.level !== level.n || s.room !== room) return [];
    const u = s.u - room.u0, v = s.v - room.v0, half = w.kind === 'storage' ? 1.2 : 0.75;
    return [s.dv ? [u - half, Math.min(v, v + s.dv * 0.8), u + half, Math.max(v, v + s.dv * 0.8)] as [number, number, number, number] : [Math.min(u, u + s.du * 0.8), v - half, Math.max(u, u + s.du * 0.8), v + half] as [number, number, number, number]];
  });
}
