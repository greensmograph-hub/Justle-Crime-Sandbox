import { DOCK_DEPTH, shoreRect, type Billboard, type Block, type City, type Landmark, type Strip } from '../world/city';
import type { Colliders } from '../game/physics';
import { facing, polyWalls, ring, type CityBuilder } from './cityKit';
import type { MeshBuilder, Paint } from './mesh';
import { disc, tyre } from './models';
import { Shape } from './shape';
import { sight } from './sights';

const TAU = Math.PI * 2;
/** A pitched roof over a rectangle, its ridge along z, with gable ends. */
export function gable(a: Shape, x0: number, z0: number, x1: number, z1: number, y: number, rise: number, slate: Paint, wall: Paint, over = 0.35) {
  const c = (x0 + x1) / 2, t = y + rise, k = rise / (c - x0), d = y - over * k; for (const [z, e] of [[z1, 1], [z0, -1]]) { const L = e > 0 ? x0 : x1, R = e > 0 ? x1 : x0; a.quad([L, y, z], [R, y, z], [c, t, z], [c, t, z], wall); }
  const A = z0 - over, B = z1 + over; a.quad([x0 - over, d, A], [x0 - over, d, B], [c, t + 0.05, B], [c, t + 0.05, A], slate); a.quad([x1 + over, d, B], [x1 + over, d, A], [c, t + 0.05, A], [c, t + 0.05, B], slate);
  a.quad([x0 - over, d, B], [x0 - over, d, A], [c, t - 0.2, A], [c, t - 0.2, B], wall, 0.7); a.quad([x1 + over, d, A], [x1 + over, d, B], [c, t - 0.2, B], [c, t - 0.2, A], wall, 0.7);
}
/** A tall window with a pointed head and a stone surround, on a face. */
function lancet(a: Shape, x: number, y: number, z: number, w: number, h: number, glass: Paint, stone: Paint) {
  const s = 0.14, H = y + h, p = w * 0.75; a.quad([x - w / 2 - s, y - s, z], [x + w / 2 + s, y - s, z], [x + w / 2 + s, H, z], [x - w / 2 - s, H, z], stone); a.quad([x - w / 2 - s, H, z], [x + w / 2 + s, H, z], [x, H + p + s * 1.6, z], [x, H + p + s * 1.6, z], stone);
  a.face(x - w / 2, y, x + w / 2, H, z + 0.04, glass); a.quad([x - w / 2, H, z + 0.04], [x + w / 2, H, z + 0.04], [x, H + p, z + 0.04], [x, H + p, z + 0.04], glass); a.box(x - 0.03, y, z + 0.04, x + 0.03, H + p * 0.7, z + 0.09, stone, stone, false); a.box(x - w / 2, y + h * 0.5, z + 0.04, x + w / 2, y + h * 0.5 + 0.06, z + 0.09, stone, stone, false);
}
/** Straight steelwork from corner to corner, with crossed braces between two uprights. */
export function lattice(a: Shape, p: number[], q: number[], r: number[], s: number[], n: number, t: number, c: Paint) {
  const at = (A: number[], B: number[], k: number) => A.map((v, i) => v + (B[i] - v) * k), rod = (A: number[], B: number[], w = t) => a.tube(A[0], A[1], A[2], B[0], B[1], B[2], w, c, w, 4);
  for (let i = 0; i < n; i++) { const k = i / n, e = (i + 1) / n; if (i % 2) rod(at(p, q, k), at(r, s, e)); else rod(at(r, s, k), at(p, q, e)); rod(at(p, q, e), at(r, s, e)); }
}

/** A way in from the street: cuts through everything between the pavement and the front of the rooms, and lines what is left. Whatever was drawn inside the rooms goes too, up to `top`. */
export function entrance(m: CityBuilder, from: number, l: Landmark, out: number, front: number, lining: Paint, half: number, back: number, top: number) {
  m.carve(from, l.x - half, -1, l.z - front + 0.22, l.x + half, l.y + top, l.z + back);
  const w = 0.6, h = 2.15; m.carve(from, l.x - w, -1, l.z - out, l.x + w, l.y + h, l.z - front + 0.02); if (out - front < 0.15) return;
  const a = new Shape(m, l.x, l.y, l.z, 1, 0, 0, 1, 0, false, false), p = -out + 0.12, q = -front;
  a.quad([-w, 0, q], [-w, 0, p], [-w, h, p], [-w, h, q], lining); a.quad([w, 0, p], [w, 0, q], [w, h, q], [w, h, p], lining); a.quad([-w, h, p], [w, h, p], [w, h, q], [-w, h, q], lining, 0.8); a.quad([-w, 0.015, q], [w, 0.015, q], [w, 0.015, p], [-w, 0.015, p], a.tex('sidewalk', 0xc8c0b0, 3));
}

/** The things you can see over the rooftops. */
/** How big a station house is, and how deep the lot behind it. */
const station = (kind: Landmark['kind']) => { const small = kind === 'substation'; return { small, H: small ? 6 : 8, D: small ? 6 : 8.5, top: small ? 5 : 7.2, park: small ? 6.8 : 9.3 }; };
/** The ground a landmark paves for itself. The block's own paving is cut away under it. */
export function paved(l: Landmark): Strip[] {
  if (l.kind === 'cityhall') return [{ x0: l.x - 13, x1: l.x + 13, z0: l.z - 15, z1: l.z - 8 }];
  if (l.kind !== 'precinct' && l.kind !== 'substation') return [];
  const { H, D, park } = station(l.kind); return [{ x0: l.x - H - 1.6, x1: l.x + H + 1.6, z0: l.z + D + 0.1, z1: l.z + D + park }];
}
export function landmark(m: CityBuilder, l: Landmark, city: City, walls: Colliders) {
  if (sight(m, l, city, walls)) return;
  const from = m.mark, { x, z, y } = l, a = new Shape(m, x, y, z, 1, 0, 0, 1, 0, false, false), stone = a.tex('panel', 0xe0d4b8, 4), dark = a.flat(0x35383c), red = a.flat(0xff3a28, 1), gold = a.flat(0xe0b850, 0.5);
  const tower = (r: number, h0: number, h1: number, side: Paint, top: Paint = side) => a.box(-r, h0, -r, r, h1, r, side, top), step = (r0: number, h0: number, r1: number, h1: number, p: Paint) => a.loft([-r0, -r0, r0, r0], h0, [-r1, -r1, r1, r1], h1, p, p);
  const solid = (p: number, q: number, h: number) => walls.add(x - p, z - q, x + p, z + q, 0, y + h), side = (i: number) => facing(m, x, z, i as 0 | 1 | 2 | 3, y, false);
  switch (l.kind) {
    case 'clocktower': {
      const brick = a.tex('brick', 0xc89878, 3.2), slate = a.tex('steel', 0x5a8a78, 2); tower(4.4, 0, 0.7, stone); step(4.4, 0.7, 3.9, 1.1, stone); tower(3.4, 1, 24, brick); step(3.4, 23.6, 4, 24.4, stone); tower(4, 24.4, 25, stone); tower(3.2, 25, 30, stone); step(3.3, 29.8, 3.9, 30.5, stone); tower(3.9, 30.5, 30.9, stone); step(3.6, 30.9, 1.5, 35, slate); tower(1.1, 35, 37, stone); step(1.5, 37, 0.1, 40.6, slate); a.tube(0, 40.4, 0, 0, 43.2, 0, 0.08, dark, 0.04, 5); a.blob(0, 41.4, 0, 0.28, 0.28, 0.28, gold, 1, 0, 8, 5);
      for (const i of [0, 1, 2, 3]) {
        const f = side(i); for (const u of [-3.45, 2.75]) f.block(u, 1, 3.3, u + 0.7, 23.6, 3.7, brick, stone, 0.03); for (const h of [5.2, 14, 20.6]) f.box(-2.75, h, 3.35, 2.75, h + 0.3, 3.55, stone);
        for (const h of [7.4, 15.8]) lancet(f, 0, h, 3.42, 1.1, 2.8, f.flat(0xffd890, 0.6), stone); disc(f, 0, 27.5, 3.24, 2.2, 1.95, 3.34, dark, 24); disc(f, 0, 27.5, 3.3, 1.97, 0, 3.3, f.flat(0xf8f0d4, 1), 24);
        for (let k = 0; k < 12; k++) { const t = (k / 12) * TAU, r = k % 3 ? 1.6 : 1.48; f.tube(Math.sin(t) * r, 27.5 + Math.cos(t) * r, 3.34, Math.sin(t) * 1.82, 27.5 + Math.cos(t) * 1.82, 3.34, k % 3 ? 0.035 : 0.06, dark, k % 3 ? 0.035 : 0.06, 3); }
        f.tube(0, 27.5, 3.38, 0.18, 29.0, 3.38, 0.08, dark, 0.03, 4); f.tube(0, 27.5, 3.38, 0.95, 27.9, 3.38, 0.1, dark, 0.05, 4); lancet(f, 0, 35.5, 1.12, 0.7, 0.7, dark, stone); if (i === 0) { f.box(-1, 0, 3.4, 1, 2.75, 4.55, stone); f.loft([-1.15, 3.4, 1.15, 4.7], 2.75, [-0.9, 3.4, 0.9, 4.3], 3.15, stone); }
      }
      entrance(m, from, l, 4.6, 3.4, stone, 3.15, 3.15, 29.5); for (const s of [-1, 1]) { walls.add(x + s * 0.6, z - 4.5, x + s * 4.4, z - 3.4, 0, y + 1.1); walls.add(x + s * 0.6, z - 4.55, x + s * 1, z - 3.4, 0, y + 3); walls.add(x + s * 3.4, z - 3.4, x + s * 4.4, z + 4.4, 0, y + 1.1); }
      walls.add(x - 4.4, z + 3.4, x + 4.4, z + 4.4, 0, y + 1.1); walls.add(x - 1, z - 4.55, x + 1, z - 3.4, y + 2.15, y + 3); break;
    }
    case 'cityhall': {
      // A broad stone hall with a portico of six columns, a pediment, and a copper dome on a drum of windows.
      const wall = a.tex('panel', 0xe8dcc0, 3), trim = a.tex('panel', 0xf6eed8, 2), copper = a.tex('steel', 0x5aa088, 2), glass = a.flat(0x8ab0c8, 0.35), lit = a.flat(0xffe0a0, 0.6), brick = a.tex('sidewalk', 0xc8bca8, 2);
      // The paved square runs from the steps to the street.
      a.quad([-13, 0, -8], [13, 0, -8], [13, 0, -15], [-13, 0, -15], brick);
      a.box(-13, 0, -8, 13, 9, 10, wall); a.box(-13.25, 9, -8.25, 13.25, 9.6, 10.25, trim); a.box(-12.4, 9.6, -7.4, 12.4, 11, 9.4, wall, stone); a.box(-12.6, 11, -7.6, 12.6, 11.3, 9.6, trim);
      for (const i of [0, 1, 2, 3] as const) {
        const f = i === 0 ? a.at(0, 0, -8, Math.PI) : i === 1 ? a.at(0, 0, 10, 0) : i === 2 ? a.at(-13, 0, 1, -Math.PI / 2) : a.at(13, 0, 1, Math.PI / 2), half = i < 2 ? 13 : 9;
        f.box(-half, 0, 0, i === 0 ? -1.2 : half, 0.9, 0.14, stone); if (i === 0) f.box(1.2, 0, 0, half, 0.9, 0.14, stone); f.box(-half, 4.6, 0, half, 4.95, 0.16, trim);
        for (let u = -half + 1.5; u <= half - 1.4; u += 2.6) for (const [y, h] of [[1.5, 2.5], [5.6, 2.4]] as const) {
          if (i === 0 && y < 3 && Math.abs(u) < 1.8) continue;
          f.face(u - 0.72, y - 0.14, u + 0.72, y + h + 0.22, 0.03, trim); f.face(u - 0.55, y, u + 0.55, y + h, 0.05, (Math.round(u * 3) + y * 2) % 5 < 2 ? lit : glass); f.box(u - 0.03, y, 0.05, u + 0.03, y + h, 0.09, trim, trim, false); f.box(u - 0.55, y + h * 0.55, 0.05, u + 0.55, y + h * 0.55 + 0.06, 0.09, trim, trim, false);
        }
      }
      // The portico.
      const COLS = [-7.6, -4.8, -2, 2, 4.8, 7.6];
      for (const u of COLS) { a.box(u - 0.55, 0, -10.55, u + 0.55, 0.5, -9.45, stone); a.lathe(u, -10, [[0.45, 0.5], [0.4, 0.8], [0.32, 6.9], [0.44, 7.15], [0.5, 7.3]], trim, 12); a.box(u - 0.55, 7.3, -10.55, u + 0.55, 7.55, -9.45, trim); }
      a.box(-8.4, 7.55, -10.6, 8.4, 8.7, -8, trim); a.box(-8.7, 8.7, -10.85, 8.7, 9, -8, trim);
      a.quad([-8.7, 9, -10.85], [8.7, 9, -10.85], [0, 11.9, -10.85], [0, 11.9, -10.85], wall); a.quad([-8.7, 9, -10.85], [0, 11.9, -10.85], [0, 11.9, -8], [-8.7, 9, -8], copper); a.quad([0, 11.9, -10.85], [8.7, 9, -10.85], [8.7, 9, -8], [0, 11.9, -8], copper);
      { const f = a.at(0, 0, -10.86, Math.PI); disc(f, 0, 9.9, 0.04, 0.75, 0.55, 0.1, gold, 20); disc(f, 0, 9.9, 0.06, 0.53, 0, 0.06, f.flat(0xf8f0d4, 1), 20); f.tube(0, 9.9, 0.1, 0, 10.32, 0.1, 0.04, dark, 0.02, 4); f.tube(0, 9.9, 0.1, 0.26, 9.82, 0.1, 0.05, dark, 0.03, 4); }
      // The door's surround, and a lamp either side.
      for (const u of [-1.05, 0.7]) a.box(u, 0, -8.3, u + 0.35, 2.75, -8, trim); a.box(-1.2, 2.4, -8.35, 1.2, 3, -8, trim);
      for (const u of [-1.6, 1.6]) { a.tube(u, 0, -8.7, u, 2.3, -8.7, 0.07, dark, 0.05, 6); a.blob(u, 2.5, -8.7, 0.2, 0.26, 0.2, a.flat(0xffe8b0, 1), 1, 0, 8, 5); }
      // The dome.
      a.lathe(0, 1, [[5.4, 11.3], [5.4, 11.8], [4.6, 11.9], [4.6, 14.4], [5, 14.6], [5, 15]], trim, 16);
      for (let n = 0; n < 16; n++) { const t = (n / 16) * TAU; a.tube(Math.sin(t) * 4.62, 12.2, 1 + Math.cos(t) * 4.62, Math.sin(t) * 4.62, 14.1, 1 + Math.cos(t) * 4.62, 0.3, glass, 0.3, 4); }
      a.lathe(0, 1, [[4.8, 15], [4.5, 16.4], [3.6, 17.8], [2.3, 18.8], [1, 19.3], [0.9, 19.5]], copper, 16); a.lathe(0, 1, [[1, 19.4], [1, 20.6], [1.15, 20.8], [0.7, 21.4], [0.1, 21.8]], trim, 10);
      a.tube(0, 21.6, 1, 0, 24.6, 1, 0.07, dark, 0.05, 5); a.box(0.05, 23.4, 0.98, 1.7, 24.5, 1.02, a.flat(0x2c4468, 0.6), undefined, false); a.box(0.05, 23.85, 0.96, 1.7, 24.08, 1.04, a.flat(0xe8e0cc, 0.6), undefined, false);
      entrance(m, from, l, 8.4, 8, stone, 12.6, 9.6, 8.8);
      for (const u of COLS) walls.add(x + u - 0.5, z - 10.5, x + u + 0.5, z - 9.5, 0, y + 7.5);
      walls.add(x - 13, z - 8, x - 12.7, z + 10, y + 8.8, y + 11); break;
    }
    case 'precinct': case 'substation': {
      // A brick station house with a stone base, blue lamps by the door, and a fenced lot of cruisers behind. Two storeys, or one.
      const { small, H, D, top, park } = station(l.kind), rearDoor = 3 - H;
      const brick = a.tex('brick', 0xb08468, 3.2), trim = a.tex('panel', 0xd8d0bc, 3), glass = a.flat(0x7a98b0, 0.35), lit = a.flat(0xffe0a0, 0.6), navy = a.flat(0x1c2c5c), lamp = a.flat(0x4c8cff, 1), tar = a.tex('asphalt', 0xc0bcb8, 4), mesh = a.flat(0x6a7078), line = a.flat(0xd8d4c0);
      // The walls, inside the edges of the building's ground, and a flat roof with a stone lip.
      a.box(-H, 0, -D, H, top, D, brick, a.tex('roof', 0xffffff, 4)); a.box(-H - 0.2, top, -D - 0.2, H + 0.2, top + 0.4, D + 0.2, trim, a.tex('roof', 0xffffff, 4)); a.box(-3, top + 0.4, -4, 2, top + 1.2, 1, a.tex('steel', 0x8a9094, 2)); a.tube(H - 3, top + 0.4, 3, H - 3, top + 4.4, 3, 0.05, dark, 0.03, 5); a.blob(H - 3, top + 4.5, 3, 0.1, 0.1, 0.1, red, 1, 0, 6, 4);
      // Front, back and both sides: a stone base, a band between the storeys and windows with their bars.
      for (const [f, half, front, rear] of [[a.at(0, 0, -D, Math.PI), H, true, false], [a.at(0, 0, D, 0), H, false, true], [a.at(-H, 0, 0, -Math.PI / 2), D, false, false], [a.at(H, 0, 0, Math.PI / 2), D, false, false]] as const) {
        const door = front ? 0 : rear ? rearDoor : null;
        for (const [p, q] of door === null ? [[-half, half]] : [[-half, door - 0.8], [door + 0.8, half]]) f.box(p, 0, 0, q, 0.9, 0.06, stone, stone, false);
        if (!small) f.box(-half, 3.45, 0, half, 3.75, 0.1, trim, trim, false);
        for (let u = -half + 1.6; u <= half - 1.5; u += 2.55) for (const [y, h] of small ? [[1.25, 1.6] as const] : [[1.25, 1.6] as const, [4.6, 1.7] as const]) {
          if (y < 3 && door !== null && Math.abs(u - door) < 1.9) continue;
          f.face(u - 0.66, y - 0.14, u + 0.66, y + h + 0.16, 0.07, trim); f.face(u - 0.52, y, u + 0.52, y + h, 0.085, (Math.round(u * 2) + y * 3) % 4 < 1 ? lit : glass);
          for (const k of [-0.18, 0.18]) f.box(u + k - 0.015, y, 0.085, u + k + 0.015, y + h, 0.12, dark, dark, false);
        }
      }
      // The front door's stone surround, the blue lamps and the badge over it.
      for (const u of [-1.15, 0.75]) a.box(u, 0, -D - 0.3, u + 0.4, 3, -D, trim); a.box(-1.35, 3, -D - 0.45, 1.35, 3.4, -D, trim);
      for (const u of [-1.55, 1.55]) { a.box(u - 0.06, 1.9, -D - 0.25, u + 0.06, 2.1, -D, dark); a.blob(u, 2.35, -D - 0.28, 0.2, 0.28, 0.2, lamp, 1, 0, 8, 6); a.box(u - 0.14, 2.62, -D - 0.42, u + 0.14, 2.7, -D - 0.14, dark); }
      { const f = a.at(0, 0, -D - 0.12, Math.PI), y = small ? 4.25 : 4.9; disc(f, 0, y, 0.02, 0.62, 0.48, 0.08, gold, 6); disc(f, 0, y, 0.05, 0.46, 0, 0.05, navy, 6); }
      entrance(m, from, l, D + 0.15, D, stone, H - 0.25, D - 0.22, 3.5); m.carve(from, x + rearDoor - 0.48, -1, z + D - 0.4, x + rearDoor + 0.48, y + 2.15, z + D + 0.2);
      // The lot behind: tarmac, painted bays, and chain link on three sides with the way in on the east.
      const z0 = D, z1 = D + park, W = H + 1.6, lot = m.mark; a.quad([-W, 0, z1], [W, 0, z1], [W, 0, z0 + 0.1], [-W, 0, z0 + 0.1], tar);
      for (const u of small ? [-4.4, 0, 4.4] : [-7.1, -2.9, 1.3, 5.5]) m.inlay(lot, x + u - 0.05, z + z0 + 1.6, x + u + 0.05, z + z0 + park - 1.2, y, line);
      const fence = (p0: number, q0: number, p1: number, q1: number) => {
        const n = Math.ceil(Math.hypot(p1 - p0, q1 - q0) / 2.4); for (let i = 0; i <= n; i++) { const u = p0 + ((p1 - p0) * i) / n, v = q0 + ((q1 - q0) * i) / n; a.tube(u, 0, v, u, 2, v, 0.04, mesh, 0.04, 5); }
        for (const h of [0.15, 0.6, 1.05, 1.5, 1.95]) a.tube(p0, h, q0, p1, h, q1, 0.018, mesh, 0.018, 3);
        walls.add(x + Math.min(p0, p1) - 0.05, z + Math.min(q0, q1) - 0.05, x + Math.max(p0, p1) + 0.05, z + Math.max(q0, q1) + 0.05, 0, y + 2);
      };
      fence(-W - 0.1, z0, -W - 0.1, z1); fence(-W - 0.1, z1, W + 0.1, z1); fence(W + 0.1, z0 + park - 2.1, W + 0.1, z1);
      break;
    }
    case 'church': {
      const slate = a.tex('shingle', 0x8088a0, 3), wall = a.tex('brick', 0xc0b8a8, 3.2), glass = [0xd08050, 0x6090c8, 0xc8b050].map(c => a.flat(c, 0.8));
      a.box(-5, 0, -6, 5, 9, 12, wall); gable(a, -5, -6, 5, 12, 9, 5.4, slate, wall); a.box(-9, 0, 3, 9, 7, 8, wall); { const t = a.at(0, 0, 5.5, Math.PI / 2); gable(t, -2.5, -9, 2.5, 9, 7, 3.2, slate, wall); }
      a.box(-2.8, 0, -11, 2.8, 18.4, -5.5, wall); { const b = [-2.8, -11, 2.8, -5.5], o = [-3.1, -11.3, 3.1, -5.2]; a.loft(b, 18, o, 18.6, stone, null); a.loft(o, 18.6, o, 19, stone); a.loft([-2.7, -10.95, 2.7, -5.55], 19, [-0.08, -8.33, 0.08, -8.17], 31.5, slate); }
      for (const [u, v] of [[-2.7, -10.9], [2.7, -10.9], [-2.7, -5.6], [2.7, -5.6]]) a.loft([u - 0.35, v - 0.35, u + 0.35, v + 0.35], 19, [u - 0.03, v - 0.03, u + 0.03, v + 0.03], 22.2, stone); a.tube(0, 31.3, -8.25, 0, 34.2, -8.25, 0.07, dark, 0.07, 5); a.tube(-0.7, 33, -8.25, 0.7, 33, -8.25, 0.07, dark, 0.07, 5);
      { const f = a.at(0, 0, -11, Math.PI); for (const s of [-1, 1]) f.box(s < 0 ? -1.7 : 0.6, 0, 0, s < 0 ? -0.6 : 1.7, 0.45, 1.1, stone); f.box(-1.45, 0.18, 0, 1.45, 3.5, 0.28, stone); f.quad([-1.45, 3.5, 0.28], [1.45, 3.5, 0.28], [0, 5, 0.28], [0, 5, 0.28], stone); disc(f, 0, 9.6, 0.02, 1.75, 1.45, 0.2, stone, 16); disc(f, 0, 9.6, 0.08, 1.47, 0, 0.08, f.flat(0x70a0d8, 0.8), 16); for (let k = 0; k < 6; k++) { const t = (k / 6) * Math.PI; f.tube(-Math.cos(t) * 1.45, 9.6 - Math.sin(t) * 1.45, 0.12, Math.cos(t) * 1.45, 9.6 + Math.sin(t) * 1.45, 0.12, 0.05, stone, 0.05, 4); } for (const u of [-1.2, 1.2]) lancet(f, u, 14.2, 0.02, 0.8, 2.2, dark, stone); }
      for (const s of [-1, 1]) { const f = s > 0 ? a.at(5, 0, 12, Math.PI / 2) : a.at(-5, 0, -6, -Math.PI / 2), pos = (k: number) => (s > 0 ? 12 - k : k + 6); let n = 0; for (const k of [-4.4, -1.4, 1.4, 9.8]) lancet(f, pos(k), 2.4, 0.02, 1.0, 3.6, glass[n++ % 3], stone); for (const k of [-5.8, -2.9, 0, 11.6]) { const u = pos(k); f.box(u - 0.3, 0, 0, u + 0.3, 5.2, 0.9, wall, stone); f.quad([u - 0.3, 5.2, 0.9], [u + 0.3, 5.2, 0.9], [u + 0.3, 7, 0], [u - 0.3, 7, 0], stone); } const g = s > 0 ? a.at(9, 0, 8, Math.PI / 2) : a.at(-9, 0, 3, -Math.PI / 2); lancet(g, 2.5, 2.2, 0.02, 1.7, 3.6, glass[1], stone); }
      entrance(m, from, l, 11.4, 6, a.tex('brick', 0xd8d0c0, 3.2, 0.35), 4.8, 11.8, 8.8); for (const s of [-1, 1]) { walls.add(x + s * 5, z + 3, x + s * 9, z + 8, 0, 7); walls.add(x + s * 0.6, z - 11, x + s * 2.8, z - 6, 0, 30); walls.add(x + s * 0.6, z - 12.1, x + s * 1.7, z - 11, 0, y + 0.45); } walls.add(x - 2.8, z - 11, x + 2.8, z - 6, y + 2.15, 30); break;
    }
    case 'obelisk': {
      m.prism(ring(x, z, Math.min(11, l.paved ?? 11), 20), y, y + 0.04, { tex: 'paving', scale: 3 }); a.lathe(0, 0, [[6.7, 0], [6.7, 0.12], [6.4, 0.2], [6.4, 0.44], [6.65, 0.5], [6.65, 0.62], [5.9, 0.62], [5.9, 0.4]], stone, 20); m.prism(ring(x, z, 6, 20), y, y + 0.42, stone, { tex: 'water', scale: 4, color: 0xa0d0e0 });
      const pale = a.tex('panel', 0xd8d0bc, 3); step(2.6, 0, 2.4, 0.9, stone); step(2.1, 0.9, 2.0, 1.6, stone); tower(1.6, 1.6, 3.3, pale, stone); step(1.6, 3.2, 1.85, 3.5, stone); tower(1.85, 3.5, 3.7, stone); step(1.15, 3.7, 0.72, 20.6, pale); step(0.72, 20.6, 0.02, 22.2, gold);
      for (const i of [0, 1, 2, 3]) { const f = side(i); f.face(-0.9, 1.95, 0.9, 2.95, 1.63, f.flat(0x6a5a38)); for (let k = 0; k < 4; k++) f.face(-0.7, 2.1 + k * 0.19, 0.7 - (k % 2) * 0.3, 2.17 + k * 0.19, 1.65, f.flat(0xc8a858)); for (const u of [-2.6, 2.6]) f.lathe(u, 4.4, [[0.09, 0.42], [0.06, 1.1], [0.05, 1.5], [0, 1.7]], f.flat(0xc8e0e8, 0.2), 6); }
      polyWalls(walls, ring(x, z, 6.5, 12), 0.7, 2.7); solid(2.4, 2.4, 22); break;
    }
    case 'gasholder': {
      const tank = ring(x, z, 9.5, 14), iron = a.flat(0x7a4438); a.lathe(0, 0, [[9.6, 0], [9.6, 0.5], [9.4, 0.5], [9.4, 6.2], [9.6, 6.3], [9.6, 6.7], [9.3, 6.8], [9.3, 12.4], [9.5, 12.5], [9.5, 12.9], [5, 13.9], [0, 14.2]], a.tex('steel', 0x8aa09a, 5), 28); polyWalls(walls, tank, 13, 3.2);
      const P = ring(0, 0, 10.8, 14); P.forEach(([u, v], i) => { const [p, q] = P[(i + 1) % 14]; a.tube(u, 0, v, u, 20, v, 0.24, iron, 0.18, 6); a.lathe(u, v, [[0.4, 0], [0.4, 0.3], [0.24, 0.5]], iron, 6); a.lathe(u, v, [[0.16, 20], [0.3, 20.2], [0.1, 20.5], [0, 20.9]], iron, 6); for (const h of [6.7, 13.2, 19.6]) a.tube(u, h, v, p, h, q, 0.14, iron, 0.14, 4); for (const h of [6.7, 13.2]) { a.tube(u, h, v, p, h + 6.4, q, 0.05, iron, 0.05, 3); a.tube(p, h, q, u, h + 6.4, v, 0.05, iron, 0.05, 3); } });
      polyWalls(walls, ring(x, z, 10.8, 14), 13, 3.6); break;
    }
    case 'powerplant': {
      const brick = a.tex('brick', 0xa87058, 3.2); a.box(-11, 0, -2, 11, 12, 9, { tex: 'brickWin', color: 0xa87058, scale: 4 }, a.tex('roof', 0xffffff, 4)); a.box(-11.3, 11.6, -2.3, 11.3, 12.3, 9.3, stone, a.tex('roof', 0xffffff, 4)); a.box(-6.5, 12.3, 1, 6.5, 14.2, 6, brick, a.tex('roof', 0xffffff, 4)); for (let i = 0; i < 6; i++) { const u = -5.4 + i * 1.9; for (const f of [a.at(0, 0, 6), a.at(0, 0, 1, Math.PI)]) f.face(u, 12.8, u + 1.3, 13.8, 0.03, a.flat(0xffd890, 0.6)); }
      for (const f of [a.at(0, 0, 9), a.at(0, 0, -2, Math.PI)]) for (let i = 0; i < 7; i++) f.box(-11 + i * 3.6, 0, 0, -10.6 + i * 3.6, 11.6, 0.3, brick, stone); a.at(0, 0, -2, Math.PI).face(-1.6, 0, 1.6, 3.6, 0.32, a.tex('metal', 0x6a7a80, 1.5)); for (const u of [-1.9, 1.6]) a.box(u, 0, -2.4, u + 0.3, 3.9, -2, stone); a.box(-1.9, 3.6, -2.4, 1.9, 3.9, -2, stone); entrance(m, from, l, 2.45, 2, a.tex('metal', 0x6a7a80, 1.5), 10.8, 8.8, 11.4);
      for (const s of [-6, 6]) { const c = a.tex('panel', 0xd8d0c4, 4), r = a.tex('panel', 0xc85444, 4); a.lathe(s, -6, [[2.8, 0], [2.6, 1.6], [2.35, 1.8], [1.85, 21], [1.78, 24], [1.7, 27], [1.62, 30], [1.54, 33], [1.7, 35.4], [1.7, 36], [1.3, 36], [1.3, 34.6], [0, 34.6]], [c, c, c, r, c, r, c, r, c, c, dark, dark], 14); for (let h = 2; h < 35; h += 1.6) a.box(s - 0.25, h, -8.45 + h * 0.018, s + 0.25, h + 0.06, -8.3 + h * 0.018, dark); a.tube(s, 5, -4, s, 5, -2, 0.9, a.tex('steel', 0x8a9094, 2), 0.9, 10); walls.add(x + s - 2.3, z - 8.3, x + s + 2.3, z - 3.7, 0, 36); a.box(s - 0.2, 36, -7.6, s + 0.2, 36.5, -7.2, red); }
      break;
    }
    case 'lighthouse': {
      const w = a.flat(0xe8e4d8), r = a.flat(0xb83c30), p = [0, 1, 2, 3, 4, 5].map(i => [1.95 - i * 0.14, i * 2.6] as const); a.lathe(0, 0, [[2.5, 0], [2.4, 0.5], [2.0, 0.6]], stone, 14); a.lathe(0, 0, p, [w, r, w, r, w], 14); a.lathe(0, 0, [[1.25, 12.6], [1.75, 13], [1.75, 13.2], [0.8, 13.2]], dark, 14); a.lathe(0, 0, [[0.95, 13.2], [0.95, 13.5]], r, 10); a.lathe(0, 0, [[0.85, 13.5], [0.85, 14.9]], a.flat(0xfff0b0, 1), 10); a.lathe(0, 0, [[1.15, 14.85], [1.1, 15.05], [0.45, 15.8], [0.16, 15.9], [0.2, 16.15], [0, 16.3]], r, 12); a.tube(0, 16.2, 0, 0, 17.4, 0, 0.03, dark, 0.02, 4);
      for (let i = 0; i < 12; i++) { const k = (i / 12) * TAU, q = ((i + 1) / 12) * TAU, R = 1.68; a.tube(Math.cos(k) * R, 13.2, Math.sin(k) * R, Math.cos(k) * R, 14.1, Math.sin(k) * R, 0.025, dark, 0.025, 4); for (const h of [13.65, 14.1]) a.tube(Math.cos(k) * R, h, Math.sin(k) * R, Math.cos(q) * R, h, Math.sin(q) * R, 0.022, dark, 0.022, 3); if (i % 2) a.tube(Math.cos(k) * 0.88, 13.5, Math.sin(k) * 0.88, Math.cos(k) * 0.88, 14.9, Math.sin(k) * 0.88, 0.03, dark, 0.03, 3); }
      { const f = side(0); f.block(-0.85, 0, 1.3, 0.85, 2.5, 2.15, stone, undefined, 0.03); entrance(m, from, l, 2.6, 1.6, stone, 1, 1, 2.65); for (const [h, d] of [[5.6, 1.66], [8.8, 1.49]]) { f.box(-0.3, h, d - 0.15, 0.3, h + 0.9, d + 0.03, stone); f.face(-0.2, h + 0.1, 0.2, h + 0.8, d + 0.045, f.flat(0xffd890, 0.7)); } }
      // The floor of the gallery at the top, its railing, and the lamp room in the middle.
      walls.add(x - 1.75, z - 1.75, x + 1.75, z + 1.75, y + 12.8, y + 13.2); for (const s of [-1, 1]) { walls.add(x + s * 1.62, z - 1.7, x + s * 1.72, z + 1.7, y + 13.2, y + 14.3); walls.add(x - 1.7, z + s * 1.62, x + 1.7, z + s * 1.72, y + 13.2, y + 14.3); } walls.add(x - 0.75, z - 0.75, x + 0.75, z + 0.75, y + 13.2, y + 16); break;
    }
    case 'mast': {
      const H = 22, w0 = 1.1, w1 = 0.25; for (const [p, q] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) for (let i = 0; i < 5; i++) { const at = (k: number) => w0 + (w1 - w0) * (k / 5); a.tube(p * at(i), (i * H) / 5, q * at(i), p * at(i + 1), ((i + 1) * H) / 5, q * at(i + 1), 0.07, a.flat(i % 2 ? 0xe8e4d8 : 0xc0402c), 0.07, 5); }
      for (const i of [0, 1, 2, 3]) { const f = side(i); lattice(f, [-w0, 0, w0], [-w1, H, w1], [w0, 0, w0], [w1, H, w1], 12, 0.03, f.flat(0xc8c4b8)); } for (const h of [8, 13.6]) { a.lathe(0, 0, [[1.1, h], [1.1, h + 0.08], [0, h + 0.08]], dark, 8); } for (const [h, k] of [[9.2, 0.6], [10.4, 2.8], [14.6, 4.4]]) { const u = Math.cos(k), v = Math.sin(k), f = a.at(u * 0.9, 0, v * 0.9, Math.PI / 2 - k); disc(f, 0, h, 0.3, 0.6, 0, 0.05, a.flat(0xe8e8e4), 10); disc(f.at(0, 0, 0.04, Math.PI), 0, h, -0.26, 0.6, 0, 0, a.flat(0xb8bcc0), 10); f.tube(0, h, 0.06, 0, h, 0.42, 0.02, dark, 0.03, 4); }
      a.tube(0, H, 0, 0, 27, 0, 0.09, a.flat(0xe8e4d8), 0.05, 6); for (let i = 0; i < 4; i++) a.tube(-0.6, 23 + i * 0.7, 0, 0.6, 23 + i * 0.7, 0, 0.025, dark, 0.025, 4); a.blob(0, 27.2, 0, 0.26, 0.26, 0.26, red, 1, 0, 6, 4); for (const s of [-1, 1]) a.blob(s * 0.8, 13.9, 0, 0.18, 0.18, 0.18, red, 1, 0, 6, 4); break;
    }
    case 'crane': {
      const D = 5.6, f = facing(m, x, z, city.dock.side, y, false), c = f.tex('steel', 0xd89830, 3), cab = f.tex('steel', 0x9a9c98, 2), rod = f.flat(0xb87c20), leg = (u: number, v: number) => { const [p, q] = [u + 0.3, -(v + 0.3)], g = facing(m, x, z, city.dock.side, y, false); g.loft([p - 0.45, q - 0.45, p + 0.45, q + 0.45], 0.7, [p - 0.3, q - 0.3, p + 0.3, q + 0.3], 14, c); g.block(p - 0.6, 0.35, q - 1.0, p + 0.6, 0.9, q + 1.0, dark); for (const s of [-0.6, 0.6]) g.tube(p - 0.2, 0.3, q + s, p + 0.2, 0.3, q + s, 0.3, dark, 0.3, 9, true); };
      const solidAt = (u: number, v: number) => { const [nx, nz] = [[0, -1], [0, 1], [-1, 0], [1, 0]][city.dock.side], X = x + nz * (u + 0.3) - nx * (v + 0.3), Z = z - nx * (u + 0.3) - nz * (v + 0.3); walls.add(X - 0.45, Z - 0.45, X + 0.45, Z + 0.45, 0, 14); };
      for (const u of [-4.2, 3.6]) { for (const v of [-D, 2.6]) { leg(u, v); solidAt(u, v); } const p = u + 0.3; f.box(p - 0.25, 7.8, -2.9, p + 0.25, 8.4, 5.3, c); f.tube(p, 8.4, 5.0, p, 13.8, 1.2, 0.14, c, 0.14, 6); f.tube(p, 8.4, -2.6, p, 13.8, 1.2, 0.14, c, 0.14, 6); } for (const q of [5.3, -2.9]) f.box(-3.9, 12.6, q - 0.25, 3.9, 13.2, q + 0.25, c);
      f.box(-4.4, 14, -3.4, 4.4, 14.7, 5.8, c, f.tex('steel', 0x8a7a50, 3)); for (const [u, v] of [[-4.4, -3.4], [4.4, -3.4], [-4.4, 5.8], [4.4, 5.8]]) f.tube(u, 14.7, v, u, 15.7, v, 0.04, rod, 0.04, 4); for (const v of [-3.4, 5.8]) f.tube(-4.4, 15.7, v, 4.4, 15.7, v, 0.04, rod, 0.04, 4);
      // The boom reaches out over the water: two lower chords, one above, laced together.
      for (const u of [-0.8, 0.8]) { f.tube(u, 14.9, -9, u, 14.9, 26, 0.13, c, 0.13, 5); lattice(f, [u, 14.9, -9], [u, 14.9, 26], [0, 16.4, -9], [0, 16.4, 24], 18, 0.045, rod); } f.tube(0, 16.4, -9, 0, 16.4, 24, 0.12, c, 0.12, 5); f.tube(-0.4, 14.7, 3.6, -0.1, 23.4, 3.6, 0.2, c, 0.14, 6); f.tube(0.4, 14.7, 3.6, 0.1, 23.4, 3.6, 0.2, c, 0.14, 6); for (const v of [23, 14, -8.4]) f.tube(0, 23.2, 3.6, 0, 16.4, v, 0.05, dark, 0.05, 4);
      f.block(-1.5, 14.7, -7.4, 1.5, 17.5, -3, cab, undefined, 0.06); f.block(-1.7, 13.2, -8.8, 1.7, 14.7, -6.6, f.tex('panel', 0x9a9890, 2), undefined, 0.05); f.block(-1.0, 12.7, 13.2, 1.0, 14.7, 15.4, f.tex('steel', 0xe0dcd0, 2), undefined, 0.06); for (const g of [f.at(0, 0, 15.4), f.at(0, 0, 13.2, Math.PI)]) g.face(-0.85, 13.2, 0.85, 14.4, 0.02, f.flat(0x4a6474, 0.4)); for (const u of [-0.25, 0.25]) f.tube(u, 5.6, 17.4, u, 14.8, 17.4, 0.03, dark, 0.03, 4); f.block(-0.4, 14.5, 16.9, 0.4, 14.9, 17.9, dark); f.block(-0.35, 4.9, 17.1, 0.35, 5.7, 17.7, f.flat(0xd8b020), undefined, 0.05); f.tube(0, 4.9, 17.4, 0, 4.45, 17.4, 0.07, dark, 0.05, 6); f.tube(0, 4.45, 17.4, 0.22, 4.4, 17.4, 0.05, dark, 0.04, 5); f.blob(0, 16.7, 24, 0.2, 0.2, 0.2, red, 1, 0, 6, 4); break;
    }
  }
}

/** A lit advert board on posts, or on a frame standing on a roof. The picture itself is drawn with the shop signs. */
export function billboard(m: MeshBuilder, b: Billboard, walls: Colliders) {
  const f = facing(m, b.x, b.z, b.face, 0, false), W = b.w / 2, onRoof = b.y > 5.5 || b.h < 5, foot = onRoof ? b.y - 1.1 : 0, steel = f.tex('steel', 0x4a4e52, 2), rod = f.flat(0x3a3d40), top = b.y + b.h, t = 0.16; f.box(-W, b.y, -0.22, W, top, -0.03, steel);
  f.box(-W - t, b.y - t, -0.26, W + t, b.y, 0.08, steel); f.box(-W - t, top, -0.26, W + t, top + t, 0.08, steel); for (const u of [-W - t, W]) f.box(u, b.y, -0.26, u + t, top, 0.08, steel);
  for (const u of [-W * 0.7, 0, W * 0.7]) { if (!onRoof && !u) continue; if (onRoof) { f.tube(u, foot, -0.3, u, top - 0.2, -0.3, 0.07, rod, 0.07, 5); f.tube(u, foot, -2.0, u, top - 0.9, -0.32, 0.05, rod, 0.05, 5); f.tube(u, foot + 0.05, -2, u, foot + 0.05, -0.3, 0.05, rod, 0.05, 4); } else { f.lathe(u, -0.42, [[0.34, 0], [0.34, 0.35], [0.2, 0.42], [0.17, top - 0.3]], steel, 9); const [nx, nz] = [[0, -1], [0, 1], [-1, 0], [1, 0]][b.face], X = b.x + nz * u - nx * 0.42, Z = b.z - nx * u - nz * 0.42; walls.add(X - 0.2, Z - 0.2, X + 0.2, Z + 0.2, 0, top); } }
  f.box(-W, b.y - 0.78, 0.1, W, b.y - 0.72, 0.85, f.tex('grille', 0x7a7c7e, 0.8)); for (const y of [b.y - 0.25]) f.tube(-W, y, 0.85, W, y, 0.85, 0.02, rod, 0.02, 4); for (let i = 0; i <= 6; i++) { const u = -W + (i * b.w) / 6; f.tube(u, b.y - 0.75, 0.85, u, b.y - 0.25, 0.85, 0.02, rod, 0.02, 4); if (i % 2 === 0) f.tube(u, b.y - 0.75, 0.8, u, b.y - 1.3, -0.2, 0.03, rod, 0.03, 4); }
  for (const u of [-W * 0.66, 0, W * 0.66]) { f.tube(u, b.y - 0.72, 0.8, u, b.y - 0.4, 1.15, 0.025, rod, 0.025, 4); f.taper([u - 0.18, b.y - 0.52, u + 0.18, b.y - 0.36], 1.05, [u - 0.26, b.y - 0.58, u + 0.26, b.y - 0.34], 1.25, rod); const g = f.at(u, 0, 1.05, Math.PI); g.face(-0.17, b.y - 0.5, 0.17, b.y - 0.38, 0.01, f.flat(0xfff0c8, 1)); }
}

/** A hull from its plan at the waterline and at the rail: bow at z = l, stern at z = 0. */
export const hull = (h: Shape, w: number, l: number, y0: number, y1: number, low: Paint, high: Paint, deck: Paint) => {
    const N = 6, half = (k: number, f: number) => w * f * (k < 0.45 ? 0.88 + 0.12 * (k / 0.45) : Math.sqrt(Math.max(0, 1 - ((k - 0.45) / 0.55) ** 2.2))), sheer = (k: number) => y1 + (y1 - y0) * 0.5 * Math.max(0, k - 0.35) ** 1.5, at = (k: number, f: number) => l * k * (0.94 + f * 0.06);
    for (let i = 0; i < N; i++) { const k = i / N, e = (i + 1) / N; for (const s of [1, -1]) for (const [f0, f1, lo, hi, p] of [[0.72, 0.9, 0, 0.55, low], [0.9, 1, 0.55, 1, high]] as const) { const y = (j: number, r: number) => y0 + (sheer(j) - y0) * r, A = [s * half(k, f0), y(k, lo), at(k, f0)], B = [s * half(e, f0), y(e, lo), at(e, f0)], C = [s * half(e, f1), y(e, hi), at(e, f1)], D = [s * half(k, f1), y(k, hi), at(k, f1)]; if (s > 0) h.quad(B, A, D, C, p); else h.quad(A, B, C, D, p); }
      const y = (j: number) => sheer(j) - 0.35 * Math.min(1, (y1 - y0) / 1.6); h.quad([-half(k, 0.97), y(k), at(k, 1)], [half(k, 0.97), y(k), at(k, 1)], [half(e, 0.97), y(e), at(e, 1)], [-half(e, 0.97), y(e), at(e, 1)], deck); h.quad([half(k, 0.97), y(k), at(k, 1)], [-half(k, 0.97), y(k), at(k, 1)], [-half(e, 0.97), y(e), at(e, 1)], [half(e, 0.97), y(e), at(e, 1)], deck); }
    const q = half(0, 0.72), r = half(0, 1); for (const e of [0, 1]) { const Q = [[-q, y0, 0], [q, y0, 0], [r, y1, 0], [-r, y1, 0]]; if (e) h.quad(Q[1], Q[0], Q[3], Q[2], low); else h.quad(Q[0], Q[1], Q[2], Q[3], low); }
  };
/** Pier decks and moored boats beside a quay block. */
export function quay(m: CityBuilder, city: City, b: Block) {
  const p = city.dock.piers.find(q => q.block === b.id), { side } = city.dock, on = side < 2;
  if (!p) return;
  m.quad([p.x0, 0.15, p.z1], [p.x1 - p.x0, 0, 0], [0, 0, p.z0 - p.z1], (p.x1 - p.x0) / 2.5, (p.z1 - p.z0) / 2.5, { tex: 'wood', color: 0xb8a890 });
  const t = on ? (p.x0 + p.x1) / 2 : (p.z0 + p.z1) / 2, out = on ? p.z1 - p.z0 : p.x1 - p.x0, pt = (u: number, q: number) => { const s = shoreRect(city, side, t + u, DOCK_DEPTH + q, t + u, DOCK_DEPTH + q); return [s.x0, s.z0]; }, O = pt(0, 0), X = pt(1, 0), Z = pt(0, 1);
  /** x runs along the shore from the middle of the pier, and z out to sea. */
  const a = new Shape(m, O[0], 0, O[1], X[0] - O[0], X[1] - O[1], Z[0] - O[0], Z[1] - O[1], 0, false, false), pile = a.tex('bark', 0xa08c74, 1.2), rope = a.flat(0xc8b48c), dark = a.flat(0x26282a), white = a.flat(0xe8e4d8);
  /** Notes what stands in the water, in the pier's own measure. */
  const wet = (x0: number, z0: number, x1: number, z1: number) => { const [ax, az] = pt(x0, z0), [bx, bz] = pt(x1, z1); m.water?.solid(ax, az, bx, bz); };
  wet(4.9, 7.5, 8.3, 17.5); wet(-6.8, 12.4, -5, 16.8); // the hulls
  for (let q = 4; q < out; q += 7) for (const e of [-3.1, 3.1]) { wet(e - 0.25, q - 0.25, e + 0.25, q + 0.25); a.tube(e, -1.7, q, e, 1.0, q, 0.2, pile, 0.18, 7, true); a.lathe(e, q, [[0.2, 0.62], [0.24, 0.66], [0.24, 0.76], [0.2, 0.8]], rope, 7); if (q % 2) tyre(a.at(e + Math.sign(e) * 0.2, -0.5, q).at(0, 0, 0), 0, 0, 0, 0.3, 0.16); }
  { // a trawler
    const h = a.at(6.6, 0, 5.8), blue = a.flat(0x7a2f28); hull(h, 2.05, 13.4, -1.7, 0.45, blue, white, a.tex('wood', 0xb09878, 1.6)); h.block(-1.15, 0.05, 2.2, 1.15, 2.5, 6.0, white, a.flat(0xc8c4b8), 0.05); h.block(-1.3, 2.5, 2.0, 1.3, 2.62, 6.4, a.flat(0x2f5a4a), undefined, 0.03); for (const [f, w] of [[h.at(0, 0, 6), 1.0], [h.at(1.15, 0, 4.1, Math.PI / 2), 1.7], [h.at(-1.15, 0, 4.1, -Math.PI / 2), 1.7]] as const) for (const s of [-1, 0]) f.face(s * w + 0.06, 1.55, (s + 1) * w - 0.06, 2.2, 0.02, a.flat(0x2a3a44, 0.4));
    h.tube(0, 0, 8.2, 0, 7, 8.2, 0.09, a.tex('grain', 0xb08c60, 1), 0.06, 6); h.tube(0, 1.2, 8.2, 0, 4.6, 1.2, 0.06, a.tex('grain', 0xb08c60, 1), 0.04, 5); for (const u of [-1.7, 1.7]) h.tube(u, 0.4, 7.2, 0, 6.6, 8.2, 0.015, dark, 0.015, 3); h.tube(0, 0.9, 13.2, 0, 6.8, 8.2, 0.015, dark, 0.015, 3); h.tube(-0.6, 0.6, 1.2, 0.6, 0.6, 1.2, 0.35, a.flat(0x50605a), 0.35, 9, true); h.lathe(0.6, 3, [[0.16, 2.6], [0.16, 3.6], [0.1, 3.6]], dark, 7); for (let i = 0; i < 3; i++) h.block(-1.2 + i * 0.75, 0.1, 9.2, -0.6 + i * 0.75, 0.5, 9.9, a.flat([0x3a78b0, 0xd8a030, 0x3a78b0][i]));
    for (const s of [-1, 1]) for (let i = 0; i < 4; i++) disc(h.at(s * 2.03, 0, 1.6 + i * 1.6, (s * Math.PI) / 2), 0, -0.15, 0.1, 0.28, 0.14, 0.12, dark, 8);
  }
  { // a launch
    const h = a.at(-5.9, 0, 11.6), w = a.flat(0x2f4c78); hull(h, 1.1, 6.4, -1.75, -0.65, white, w, a.tex('grain', 0xc89c68, 1.2)); h.block(-0.7, -0.95, 1.9, 0.7, -0.45, 2.3, a.flat(0xd8d0bc), undefined, 0.04); h.taper([-0.8, -0.75, 0.8, -0.2], 3.2, [-0.75, -0.75, 0.75, -0.7], 3.7, a.flat(0x3a5060, 0.3)); h.block(-0.3, -0.9, -0.25, 0.3, -0.1, 0.25, dark, undefined, 0.06);
  }
}
