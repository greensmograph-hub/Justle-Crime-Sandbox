import { Rng, hashSeed } from '../core/rng';
import type { MeshBuilder, Paint } from '../render/mesh';
import { WALL, lotFrame, type City } from '../world/city';
import { spotOf, type Spot, type Wrong } from '../world/damage';
import type { Level } from '../world/interior';

/** What is broken on one floor, drawn as a few cards and boxes. None of it is solid, so it never shuts anybody in or out. */
export type Hurt = Wrong & { /** How far the repair has got. */ done: number };

export function drawDamage(city: City, lot: number, level: Level, m: MeshBuilder, list: Hurt[], y: number, glow: number) {
  const l = city.lots[lot], f = lotFrame(l);
  const P = (u: number, h: number, v: number): [number, number, number] => { const [x, z] = f.at(u, v); return [x, h, z]; };
  const along = (du: number, dv: number, n: number): [number, number, number] => [(f.rx * du + f.nx * dv) * n, 0, (f.rz * du + f.nz * dv) * n];
  const box = (u0: number, y0: number, v0: number, u1: number, y1: number, v1: number, p: Paint) => { const [ax, az] = f.at(u0, v0), [bx, bz] = f.at(u1, v1); m.box(Math.min(ax, bx), y0, Math.min(az, bz), Math.max(ax, bx), y1, Math.max(az, bz), p); };
  /** A card flat on what the spot is against: `a` along it from the spot, `h` off the floor, `off` out from it, the right end lifted by `tilt`. */
  const card = (s: Spot, a: number, h: number, w: number, high: number, off: number, p: Paint, tilt = 0) => { const e = along(-s.dv, s.du, w); m.quad(P(s.u - s.dv * a + s.du * off, y + h, s.v + s.du * a + s.dv * off), [e[0], tilt, e[2]], [0, high, 0], 1, 1, p, 0.95); };
  /** A card lying on the floor, or with `up` false stuck to the ceiling. */
  const mat = (u: number, v: number, w: number, d: number, h: number, p: Paint, up = true) => { const a = up ? P(u - w / 2, h, v - d / 2) : P(u - w / 2, h, v + d / 2); m.quad(a, along(1, 0, w), along(0, 1, up ? d : -d), 1, 1, p); };
  const paint = (tex: Paint['tex'], color: number, g = 0.8): Paint => ({ tex, color, glow: glow * g });
  const dark = paint('white', 0x14100c, 0.35), torn = paint('wood', 0x6a5038), stain = (c = 0x50402c): Paint => ({ tex: 'stain', color: c, glow: glow * 0.9, tint: 5 });
  /** Bits lying about. */
  const rubble = (r: Rng, u: number, v: number, n: number, p: Paint, size = 0.14) => { for (let i = 0; i < n; i++) { const a = u + r.range(-0.55, 0.55), b = v + r.range(-0.4, 0.4), s = r.range(size * 0.5, size); box(a - s / 2, y, b - s / 2, a + s / 2, y + s * 0.6, b + s / 2, p); } };

  for (const w of list) {
    const s = spotOf(city, lot, w.area, w.kind); if (!s || s.level !== level.n || w.kind === 'windows') continue;
    const r = new Rng(hashSeed(`${city.seed}:look:${lot}:${w.area}:${w.kind}`)), out = (k: number) => [s.u + s.du * k, s.v + s.dv * k] as const;
    if (w.kind === 'holes') {
      // Plaster knocked through to the lath, in two or three places.
      for (let i = 0, n = 2 + r.int(0, 1); i < n; i++) {
        const a = -1.3 + i * 0.95 + r.range(-0.15, 0.15), h = r.range(0.35, 1.35), W = r.range(0.45, 0.75), H = r.range(0.4, 0.7);
        card(s, a - 0.06, h - 0.05, W + 0.12, H + 0.1, 0.02 + i * 0.002, stain(0x3c342a)); card(s, a, h, W, H, 0.03 + i * 0.002, dark, r.range(-0.12, 0.12));
        for (let k = 1; k < 4; k++) card(s, a + 0.02, h + (k * H) / 4, W - 0.04, 0.035, 0.036 + i * 0.002, torn, r.range(-0.04, 0.04));
      }
      const [u, v] = out(0.35); rubble(r, u, v, 9, paint('plaster', 0xc8c0b0));
    } else if (w.kind === 'door') {
      // The leaf is off its hinges and leaning, with what came off it on the floor.
      const side: Spot = { ...s, u: s.u - s.dv * 0.62 + s.du * 0.06, v: s.v + s.du * 0.62 + s.dv * 0.06 };
      card(side, 0, 0, 0.9, 1.7, 0.04, paint('door', w.area === 'common' ? 0x9cc0b0 : 0xc8a080), 0.42); card(side, 0.2, 0.9, 0.42, 0.07, 0.05, dark, 0.3);
      const [u, v] = out(0.5); rubble(r, u, v, 7, torn, 0.2); mat(u, v, 1.1, 0.7, y + 0.03, stain());
    } else if (w.kind === 'stairs') {
      for (let i = 0; i < 4; i++) card(s, -0.75 + i * 0.12, 0.05 + i * 0.2, 1.05, 0.11, 0.05 + i * 0.03, torn, r.range(-0.35, 0.35));
      card(s, -0.55, 0.18, 0.6, 0.28, 0.035, dark); const [u, v] = out(0.45); rubble(r, u, v, 6, torn, 0.24);
    } else if (w.kind === 'boiler') {
      card(s, -0.55, 0.5, 1.1, 1.1, 0.04, stain(0x1c1410)); card(s, -0.3, 1.25, 0.6, 0.3, 0.05, paint('white', 0xb8241c, 1)); card(s, -0.22, 1.36, 0.44, 0.07, 0.056, paint('white', 0xf4f0e4, 1));
      const [u, v] = out(0.55); mat(u, v, 1.3, 0.9, y + 0.04, paint('water', 0x3a3024, 0.5)); box(u + 0.5, y, v - 0.06, u + 0.62, y + 0.5, v + 0.06, paint('metal', 0x8a6a4a));
    } else if (w.kind === 'fuses') {
      card(s, -0.35, 0.95, 0.7, 0.85, 0.04, paint('metal', 0x6a7078)); card(s, -0.5, 1.35, 1, 0.9, 0.05, stain(0x100c0a));
      for (let i = 0; i < 6; i++) card(s, -0.25 + (i % 3) * 0.19, 1.08 + Math.floor(i / 3) * 0.3, 0.12, 0.14, 0.056, paint('white', i % 2 ? 0x1a1612 : 0x8a7a50));
      // Wires hanging out of it, and one still spitting.
      for (let i = 0; i < 3; i++) card(s, -0.2 + i * 0.2, 0.45 + r.range(0, 0.2), 0.03, 0.55, 0.07 + i * 0.01, paint('white', [0xc83a2a, 0x2a5ac8, 0xd8b030][i]), r.range(-0.1, 0.1));
      card(s, 0.19, 0.42, 0.09, 0.09, 0.1, paint('white', 0xfff2a0, 1));
    } else if (w.kind === 'storage') {
      for (let i = 0; i < 4; i++) card(s, -1.1 + i * 0.55, 0.1 + r.range(0, 0.25), 0.05, 1.25, 0.08 + i * 0.02, paint('metal', 0x8a9298), r.range(-0.02, 0.02) + (i % 2 ? 0.35 : -0.25));
      const [u, v] = out(0.5); rubble(r, u, v, 5, paint('crate', 0xc0a070), 0.34);
    } else if (w.kind === 'flood') {
      // The whole cellar, going down as it is pumped out.
      mat((WALL + f.w - WALL) / 2, f.d / 2, f.w - WALL * 2, f.d - WALL * 2, y + 0.04 + 0.26 * (1 - w.done), paint('water', 0x3a5a58, 0.75));
      card(s, -0.06, 0.3, 0.12, 1.5, 0.06, paint('metal', 0x9aa4ac)); card(s, -0.14, 1.1, 0.28, 0.5, 0.07, stain(0x203840));
      for (let i = 0; i < 5; i++) { const [u, v] = [s.u + r.range(-1.6, 1.6), s.v + s.dv * r.range(0.3, 1.4)]; box(u - 0.14, y + 0.24 * (1 - w.done), v - 0.1, u + 0.14, y + 0.36 * (1 - w.done) + 0.02, v + 0.1, paint(i % 2 ? 'crate' : 'white', i % 2 ? 0xa88858 : 0xc8c0a8, 0.7)); }
    } else if (w.kind === 'leak') {
      if (level.n === l.floors) { mat(s.u, s.v, 2.2, 1.6, y + 0.02, paint('water', 0x283038, 0.55)); mat(s.u + 0.2, s.v - 0.1, 0.9, 0.7, y + 0.03, dark); rubble(r, s.u - 0.8, s.v, 6, paint('roof', 0x4a4a4a), 0.26); }
    } else if (w.kind === 'vent') {
      // Blown over, with the hole it stood on open to the rain.
      mat(s.u, s.v, 0.7, 0.7, y + 0.025, dark); box(s.u - 1.2, y, s.v - 0.3, s.u - 0.5, y + 0.55, s.v + 0.3, paint('metal', 0x9aa4ac)); box(s.u - 1.45, y, s.v - 0.38, s.u - 1.2, y + 0.66, s.v + 0.38, paint('metal', 0x7a848c)); box(s.u + 0.5, y, s.v - 0.04, s.u + 1.6, y + 0.07, s.v + 0.04, paint('metal', 0xb0b8c0));
    }
  }
  // Water from the roof comes through the ceilings of the floor under it.
  if (level.n === l.floors - 1 && list.some(w => w.kind === 'leak')) {
    const r = new Rng(hashSeed(`${city.seed}:drip:${lot}`));
    for (const room of level.rooms) {
      if (room.kind === 'stairs' || room.u1 - room.u0 < 1.4 || room.v1 - room.v0 < 1.4) continue;
      const u = r.range(room.u0 + 0.7, room.u1 - 0.7), v = r.range(room.v0 + 0.7, room.v1 - 0.7);
      mat(u, v, 1.3, 1.1, y + level.ceil - 0.012, stain(0x5a3c1c), false); if (r.chance(0.6)) mat(u, v, 0.7, 0.55, y + 0.032, paint('water', 0x38404a, 0.6));
    }
  }
}
