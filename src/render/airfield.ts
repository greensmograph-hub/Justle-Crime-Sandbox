import type { Colliders } from '../game/physics';
import { CURB } from '../world/city';
import type { MeshBuilder, Paint } from './mesh';
import { Shape } from './shape';

/** The jets, vehicles and windsocks of the county airfield, all flat colored and low in triangles, to go in the county's own meshes. */
const flat = (color: number, glow?: number): Paint => ({ tex: 'white', color, glow });
export interface Livery { body: number; belly: number; stripe: number }
/** The private jet's colors: white above, navy below, with a gold line between. */
export const LIVERY: Livery = { body: 0xeeeee8, belly: 0x1e3468, stripe: 0xd8a830 };

/** The fuselage, from tail to nose: how far along, the height of its middle, and its half width and half height there. */
const HULL: readonly (readonly [number, number, number, number])[] = [
  [-7.4, 2.38, 0.07, 0.09], [-6, 2.22, 0.38, 0.44], [-4.4, 2.05, 0.72, 0.77], [-2.6, 1.92, 0.93, 0.96], [-1, 1.9, 0.95, 0.98], [3, 1.9, 0.95, 0.98], [4.2, 1.89, 0.92, 0.95], [5.1, 1.82, 0.8, 0.82], [5.9, 1.72, 0.6, 0.58], [6.8, 1.6, 0.35, 0.33], [7.5, 1.5, 0.06, 0.06],
];
function hullAt(z: number) {
  let i = 1; while (i < HULL.length - 1 && HULL[i][0] < z) i++;
  const [z0, y0, x0, r0] = HULL[i - 1], [z1, y1, x1, r1] = HULL[i], k = (z - z0) / (z1 - z0);
  return { y: y0 + (y1 - y0) * k, rx: x0 + (x1 - x0) * k, ry: r0 + (r1 - r0) * k };
}
type P3 = [number, number, number];
/** A point on the hull, `th` radians round from the top toward +x, standing `off` out from it. */
function skin(z: number, th: number, off = 0): P3 { const h = hullAt(z); return [(h.rx + off) * Math.sin(th), h.y + (h.ry + off) * Math.cos(th), z]; }
/** A patch of the hull from z0 to z1 and from one angle to a larger one, following its curve. */
function patch(f: Shape, z0: number, z1: number, a: number, b: number, p: Paint, off = 0) {
  const zs = [z0, ...HULL.map(q => q[0]).filter(z => z > z0 && z < z1), z1], n = Math.max(1, Math.ceil((b - a) / 0.46));
  for (let i = 1; i < zs.length; i++) for (let j = 0; j < n; j++) { const s = a + ((b - a) * j) / n, t = a + ((b - a) * (j + 1)) / n; f.quad(skin(zs[i - 1], s, off), skin(zs[i], s, off), skin(zs[i], t, off), skin(zs[i - 1], t, off), p); }
}
/** A flat four cornered plate seen from both sides: `a` to `d` go round it, and its two faces may differ. */
function plate(f: Shape, a: P3, b: P3, c: P3, d: P3, front: Paint, back: Paint = front) { f.quad(a, b, c, d, front); f.quad(d, c, b, a, back); }
/** A round face looking along z: toward +z when `way` is 1. */
function disc(f: Shape, x: number, y: number, z: number, r: number, p: Paint, way: 1 | -1, n = 10) {
  for (let i = 0; i < n; i++) { const s = (i / n) * Math.PI * 2, t = ((i + 1) / n) * Math.PI * 2, A: P3 = [x + Math.cos(s) * r, y + Math.sin(s) * r, z], B: P3 = [x + Math.cos(t) * r, y + Math.sin(t) * r, z], C: P3 = [x, y, z]; if (way > 0) f.quad(C, A, B, B, p); else f.quad(C, B, A, A, p); }
}
/** A wheel on an axle that runs along x. */
function wheel(f: Shape, x: number, y: number, z: number, r: number, w = 0.2) { f.tube(x - w / 2, y, z, x + w / 2, y, z, r, flat(0x1a1a1c), r, 9, true); f.tube(x - w / 2 - 0.01, y, z, x + w / 2 + 0.01, y, z, r * 0.45, flat(0xc4c8cc), r * 0.45, 6, true); }
const frame = (m: MeshBuilder, x: number, z: number, turn: number) => new Shape(m, x, CURB, z, 1, 0, 0, 1, 0.95, false, false).at(0, 0, 0, turn);
/** Blocks what a box in a model's frame covers. */
function block(walls: Colliders, f: Shape, x0: number, z0: number, x1: number, z1: number, top: number) { const [ax, , az] = f.world(x0, 0, z0), [bx, , bz] = f.world(x1, 0, z1); walls.add(Math.min(ax, bx), Math.min(az, bz), Math.max(ax, bx), Math.max(az, bz), 0, CURB + top); }

/** A twin engined business jet with its engines by a T tail, after the owner's mock. Its nose is along +z before it is turned. */
export function jet(m: MeshBuilder, walls: Colliders, x: number, z: number, turn: number, c: Livery, steps: boolean) {
  const f = frame(m, x, z, turn), body = flat(c.body), belly = flat(c.belly), gold = flat(c.stripe), dark = flat(0x141a24, 0.15), steel = flat(0xc4c8cc), shade = flat(0x8a9096);
  // White above, a gold line, and the darker belly below, both sides.
  const bands: [number, number, Paint][] = [[0, 0.45, body], [0.45, 1.3, body], [1.3, 1.72, body], [1.72, 1.89, gold], [1.89, 2.55, belly], [2.55, Math.PI, belly]];
  for (const [a, b, p] of bands) { patch(f, -7.4, 7.5, a, b, p); patch(f, -7.4, 7.5, -b, -a, p); }
  // The cockpit: two panes in front and one to each side, framed by what is left white between them.
  for (const s of [-1, 1]) {
    const pane = (z0: number, z1: number, a: number, b: number) => patch(f, z0, z1, s > 0 ? a : -b, s > 0 ? b : -a, dark, 0.012);
    pane(4.85, 5.85, 0.04, 0.62); pane(4.4, 5.6, 0.68, 1.22); pane(3.75, 4.32, 0.5, 1.2);
    // Six cabin windows, and the oval door behind the cockpit with its own.
    for (let i = 0; i < 6; i++) patch(f, -1.7 + i * 0.66, -1.4 + i * 0.66, s > 0 ? 0.98 : -1.34, s > 0 ? 1.34 : -0.98, dark, 0.012);
    const line = (z0: number, z1: number, a: number, b: number) => patch(f, z0, z1, s > 0 ? a : -b, s > 0 ? b : -a, shade, 0.01);
    line(2.68, 2.73, 0.72, 2.02); line(3.45, 3.5, 0.72, 2.02); line(2.73, 3.45, 0.68, 0.73); line(2.73, 3.45, 2.0, 2.05);
    patch(f, 2.94, 3.24, s > 0 ? 0.98 : -1.3, s > 0 ? 1.3 : -0.98, dark, 0.012);
  }
  // Swept wings, white on top and dark beneath behind a white leading edge, with winglets and a light at each tip.
  for (const s of [-1, 1]) {
    const P = (u: number, y: number, v: number): P3 => [s * u, y, v], over = (a: P3, b: P3, d: P3, e: P3, top: Paint, under: Paint) => (s > 0 ? plate(f, a, b, d, e, top, under) : plate(f, e, d, b, a, top, under));
    over(P(0.8, 1.14, 1.1), P(7.2, 1.46, -1.55), P(7.2, 1.46, -1.9), P(0.8, 1.14, 0.45), body, body);
    over(P(0.8, 1.14, 0.45), P(7.2, 1.46, -1.9), P(7.2, 1.46, -2.5), P(0.8, 1.14, -1.45), body, belly);
    // Its thickness at the front and back edges.
    plate(f, P(0.8, 1.0, 1.05), P(7.2, 1.41, -1.41), P(7.2, 1.46, -1.55), P(0.8, 1.14, 1.1), steel);
    plate(f, P(0.8, 1.0, 1.05), P(0.8, 1.0, -1.4), P(7.2, 1.41, -2.48), P(7.2, 1.41, -1.41), belly);
    plate(f, P(7.2, 1.44, -1.65), P(7.2, 1.44, -2.5), P(7.38, 2.0, -2.85), P(7.38, 2.0, -2.55), body);
    f.blob(s * 7.38, 2.0, -2.7, 0.07, 0.07, 0.14, flat(s > 0 ? 0xff3828 : 0x30e860, 1), 1, 0, 5, 3);
    // The engine on its pylon: intake lip, fan and spinner in front, a dark pipe behind.
    const ex = s * 1.56, ey = 2.42;
    f.box(Math.min(s * 0.7, s * 1.15), 2.3, -4.1, Math.max(s * 0.7, s * 1.15), 2.46, -2.9, body);
    f.tube(ex, ey, -4.85, ex, ey, -4.2, 0.38, body, 0.6, 10); f.tube(ex, ey, -4.2, ex, ey, -2.55, 0.6, body, 0.64, 10); f.tube(ex, ey, -2.55, ex, ey, -2.35, 0.64, steel, 0.57, 10);
    disc(f, ex, ey, -2.5, 0.58, dark, 1); disc(f, ex, ey, -4.82, 0.37, dark, -1);
    for (let i = 0; i < 12; i++) { const t = (i / 12) * Math.PI * 2, at = (r: number, d: number): P3 => [ex + Math.cos(t + d) * r, ey + Math.sin(t + d) * r, -2.47]; f.quad(at(0.1, -0.12), at(0.52, -0.08), at(0.52, 0.09), at(0.1, 0.16), shade); }
    f.tube(ex, ey, -2.47, ex, ey, -2.25, 0.12, steel, 0.01, 7);
    f.tube(ex + s * 0.62, ey - 0.08, -4.1, ex + s * 0.65, ey - 0.08, -2.6, 0.03, gold, 0.03, 4);
    // Main gear: a strut from the wing, two wheels and its door.
    f.tube(s * 1.45, 0.42, -0.45, s * 1.45, 1.14, -0.35, 0.07, steel, 0.09, 6); for (const d of [-0.16, 0.16]) wheel(f, s * 1.45 + d, 0.36, -0.45, 0.36); plate(f, [s * 1.78, 0.75, -0.8], [s * 1.78, 0.75, 0], [s * 1.7, 1.12, 0], [s * 1.7, 1.12, -0.8], belly);
    // Half of the tailplane.
    over(P(0, 5.12, -6.25), P(2.9, 5.12, -7.55), P(2.9, 5.12, -8.1), P(0, 5.12, -7.75), body, belly);
    plate(f, P(0, 5.04, -6.3), P(2.9, 5.08, -7.57), P(2.9, 5.12, -7.55), P(0, 5.12, -6.25), steel);
  }
  // The fin, in bands: white below, the gold one, and dark above, with a dark leading edge all the way up.
  const fin = (y: number) => { const k = (y - 2.5) / 2.6; return { lead: -3.7 - 2.6 * k, trail: -6.7 - 1.05 * k }; };
  for (const [y0, y1, p] of [[2.5, 3.9, body], [3.9, 4.25, gold], [4.25, 5.1, belly]] as const) {
    const a = fin(y0), b = fin(y1);
    for (const e of [-1, 1]) {
      const quad = (z0: number, z1: number, z2: number, z3: number, paint: Paint) => { const q: P3[] = [[e * 0.08, y0, z0], [e * 0.08, y0, z1], [e * 0.08, y1, z2], [e * 0.08, y1, z3]]; if (e > 0) f.quad(q[0], q[1], q[2], q[3], paint); else f.quad(q[1], q[0], q[3], q[2], paint); };
      quad(a.lead - 0.5, a.trail, b.trail, b.lead - 0.5, p); quad(a.lead, a.lead - 0.5, b.lead - 0.5, b.lead, p === gold ? gold : belly);
    }
    plate(f, [-0.08, y0, a.lead], [0.08, y0, a.lead], [0.08, y1, b.lead], [-0.08, y1, b.lead], p === gold ? gold : belly);
    plate(f, [-0.08, y0, a.trail], [0.08, y0, a.trail], [0.08, y1, b.trail], [-0.08, y1, b.trail], p);
  }
  f.tube(0, 5.14, -6.1, 0, 5.14, -7.9, 0.14, body, 0.07, 6, true); f.blob(0, 5.3, -7.6, 0.06, 0.06, 0.06, flat(0xff3828, 1), 1, 0, 5, 3);
  // Nose gear and its doors.
  f.tube(0, 0.32, 5.2, 0, 1.05, 5.1, 0.06, steel, 0.08, 6); for (const d of [-0.14, 0.14]) wheel(f, d, 0.3, 5.2, 0.3, 0.14); for (const s of [-1, 1]) plate(f, [s * 0.34, 0.72, 4.7], [s * 0.34, 0.72, 5.6], [s * 0.3, 1.1, 5.6], [s * 0.3, 1.1, 4.7], belly);
  for (const [wx, wz, r] of [[1.45, -0.45, 0.36], [-1.45, -0.45, 0.36]]) for (const d of [-1, 1]) f.box(wx - 0.25, 0, wz + d * r - 0.07, wx + 0.25, 0.14, wz + d * r + 0.07, flat(0xe8b020));
  // Steps up to the door on the left side, with a rail.
  if (steps) {
    for (let i = 0; i < 5; i++) { const out = 2.45 - i * 0.3, y = 0.24 * (i + 1); f.box(out - 0.3, y - 0.07, 2.65, out, y, 3.55, steel); f.box(out - 0.26, 0, 2.7, out - 0.2, y - 0.07, 2.76, shade); f.box(out - 0.26, 0, 3.44, out - 0.2, y - 0.07, 3.5, shade); }
    for (const v of [2.66, 3.54]) { f.tube(2.4, 0.24, v, 2.4, 1.2, v, 0.025, steel, 0.025, 4); f.tube(1.1, 1.2, v, 1.1, 2.2, v, 0.025, steel, 0.025, 4); f.tube(2.4, 1.2, v, 1.1, 2.2, v, 0.03, steel, 0.03, 4); }
    block(walls, f, 1.0, 2.65, 2.45, 3.55, 1.2);
  }
  block(walls, f, -0.95, -6.5, 0.95, 7, 2.9); for (const s of [-1, 1]) block(walls, f, s * 1.75, -0.8, s * 1.15, -0.1, 0.8);
}

/** A light plane with a propeller. */
export function lightPlane(m: MeshBuilder, walls: Colliders, x: number, z: number) {
  const f = frame(m, x, z, Math.PI), white = flat(0xe8e8e0), red = flat(0xb83c30), black = flat(0x202024);
  f.tube(0, 1.3, 1.6, 0, 1.3, -0.4, 0.55, white, 0.62, 9); f.tube(0, 1.3, -0.4, 0, 1.45, -3.6, 0.62, white, 0.12, 9, true); f.tube(0, 1.3, 1.6, 0, 1.28, 2.3, 0.55, red, 0.3, 9, true); f.tube(0, 1.28, 2.3, 0, 1.28, 2.55, 0.14, black, 0.01, 7); f.box(-0.95, 1.22, 2.34, 0.95, 1.34, 2.38, black);
  f.box(-0.5, 1.55, -0.1, 0.5, 2.05, 1.0, flat(0x243040, 0.2)); f.box(-5, 2.05, -0.2, 5, 2.16, 1.1, white); f.box(-5, 2.06, -0.2, -4.4, 2.17, 1.1, red); f.box(4.4, 2.06, -0.2, 5, 2.17, 1.1, red);
  f.box(-1.8, 1.45, -3.6, 1.8, 1.52, -2.9, white); f.box(-0.05, 1.5, -3.7, 0.05, 2.7, -2.9, red);
  for (const s of [-1, 1]) { f.tube(s * 0.4, 1, 0.3, s * 1.1, 0.3, 0.2, 0.05, white, 0.05, 4); wheel(f, s * 1.15, 0.28, 0.2, 0.28, 0.14); } f.tube(0, 0.9, 1.9, 0, 0.25, 2, 0.05, white, 0.05, 4); wheel(f, 0, 0.24, 2, 0.24, 0.12);
  block(walls, f, -0.65, -3.6, 0.65, 2.4, 2);
}

/** A little truck or tug: a bed or body from `back` to the cab, and four wheels. Its front is along +x. */
function chassis(f: Shape, len: number, wide: number, color: number, cab: number) {
  const h = wide / 2, paint = flat(color);
  f.box(-len / 2, 0.45, -h, len / 2, 0.8, h, paint);
  if (cab) { f.box(len / 2 - cab, 0.8, -h, len / 2, 1.45, h, paint); f.box(len / 2 - cab + 0.08, 1.45, -h + 0.06, len / 2 - 0.08, 1.95, h - 0.06, flat(0x243040, 0.2)); f.box(len / 2 - cab, 1.95, -h, len / 2, 2.06, h, paint); }
  for (const x of [-len / 2 + 0.55, len / 2 - 0.55]) for (const z of [-h, h]) { f.tube(x, 0.34, z - 0.12, x, 0.34, z + 0.12, 0.34, flat(0x1a1a1c), 0.34, 9, true); f.tube(x, 0.34, z - 0.13, x, 0.34, z + 0.13, 0.15, flat(0xa0a4a8), 0.15, 6, true); }
  for (const z of [-h + 0.2, h - 0.2]) { f.box(len / 2, 0.6, z - 0.1, len / 2 + 0.03, 0.75, z + 0.1, flat(0xfff0c0, 0.8)); f.box(-len / 2 - 0.03, 0.6, z - 0.1, -len / 2, 0.75, z + 0.1, flat(0xc03028, 0.6)); }
}
const beacon = (f: Shape, x: number, y: number, z: number) => f.can(x, z, 0.1, y, y + 0.14, flat(0xffa020, 1), flat(0xffc040, 1), 6);

/** A tug pulling two carts of suitcases. The middle of the tug is at x, z, and the carts trail to the west. */
export function baggageTrain(m: MeshBuilder, walls: Colliders, x: number, z: number, rng: { pick<T>(a: readonly T[]): T }) {
  const f = frame(m, x, z, 0), cases = [0x6a2a24, 0x22345c, 0x2f5a3c, 0x3a2a20, 0x1c1d20, 0x8a6a3a].map(c => flat(c)), steel = flat(0x8a9098);
  chassis(f, 2.2, 1.3, 0xe8e4d8, 0); f.box(0.3, 0.8, -0.65, 1.1, 1.2, 0.65, flat(0xe8e4d8)); f.box(-0.5, 0.8, -0.3, -0.1, 1.3, 0.3, flat(0x26282e)); f.tube(0.35, 1.2, 0, 0.05, 1.55, 0, 0.04, steel, 0.04, 4); beacon(f, 0.8, 1.2, 0);
  block(walls, f, -1.1, -0.75, 1.1, 0.75, 1.3);
  for (const cx of [-2.7, -5.1]) {
    f.box(cx + 1, 0.5, -0.04, cx + 1.5, 0.58, 0.04, steel); f.box(cx - 1, 0.45, -0.65, cx + 1, 0.55, 0.65, flat(0x22345c));
    for (const e of [-0.95, 0.88]) for (const s of [-0.62, 0.55]) f.box(cx + e, 0.55, s, cx + e + 0.07, 1.7, s + 0.07, steel); f.box(cx - 1, 1.7, -0.65, cx + 1, 1.78, 0.65, flat(0x22345c));
    for (const e of [-0.65, 0.65]) for (const s of [-0.66, 0.66]) f.tube(cx + e, 0.24, s - 0.08, cx + e, 0.24, s + 0.08, 0.24, flat(0x1a1a1c), 0.24, 8, true);
    for (let i = 0; i < 9; i++) { const u = cx - 0.85 + (i % 3) * 0.58, v = -0.5 + (i % 2) * 0.45, y = 0.55 + Math.floor(i / 4) * 0.34; f.box(u, y, v, u + 0.52, y + 0.32, v + 0.42, rng.pick(cases)); }
    block(walls, f, cx - 1, -0.7, cx + 1, 0.7, 1.8);
  }
}

export function fuelTruck(m: MeshBuilder, walls: Colliders, x: number, z: number) {
  const f = frame(m, x, z, 0), tank = flat(0xe8e8e0);
  chassis(f, 5.4, 1.9, 0xc03028, 1.5); f.tube(-2.6, 1.6, 0, 1, 1.6, 0, 0.85, tank, 0.85, 12, true); f.tube(-1.2, 1.6, 0, -0.6, 1.6, 0, 0.87, flat(0xc03028), 0.87, 12);
  for (const e of [-2, 0.3]) f.box(e, 2.4, -0.2, e + 0.4, 2.55, 0.2, flat(0x8a9098)); f.can(-2.45, 1.0, 0.22, 0.8, 1.15, flat(0x26282e), flat(0x26282e), 8); beacon(f, 1.9, 2.06, 0);
  block(walls, f, -2.75, -1.05, 2.75, 1.05, 2.3);
}

/** A truck with a flight of steps on its back, for whatever lands. */
export function stairTruck(m: MeshBuilder, walls: Colliders, x: number, z: number) {
  const f = frame(m, x, z, Math.PI), steel = flat(0xc4c8cc), rail = flat(0xf0c030);
  chassis(f, 4.2, 1.6, 0xe8e4d8, 1.1);
  for (let i = 0; i < 7; i++) { const u = -2.2 + i * 0.42, y = 2.5 - i * 0.26; f.box(u, y - 0.08, -0.6, u + 0.44, y, 0.6, steel); }
  for (const s of [-0.62, 0.62]) { f.tube(-2.2, 3.4, s, 0.75, 1.85, s, 0.035, rail, 0.035, 4); for (const [u, y] of [[-2.15, 2.45], [-0.9, 1.7], [0.6, 0.9]]) f.tube(u, y, s, u, y + 0.9, s, 0.025, rail, 0.025, 4); f.tube(-1.6, 0.8, s, -1.6, 2.1, s, 0.06, steel, 0.06, 5); }
  block(walls, f, -2.3, -0.9, 2.2, 0.9, 2.3);
}

export function pickup(m: MeshBuilder, walls: Colliders, x: number, z: number, color: number) {
  const f = frame(m, x, z, 0); chassis(f, 4, 1.7, color, 1.4); for (const s of [-0.85, 0.79]) f.box(-2, 0.8, s, 0.6, 1.15, s + 0.06, flat(color)); f.box(-2, 0.8, -0.85, -1.94, 1.15, 0.85, flat(color)); beacon(f, 1.3, 2.06, 0);
  block(walls, f, -2, -1, 2, 1, 1.8);
}

/** The van that takes people in from the road. */
export function shuttle(m: MeshBuilder, walls: Colliders, x: number, z: number) {
  const f = frame(m, x, z, 0), white = flat(0xe8e4d8), glass = flat(0x243040, 0.2);
  chassis(f, 4.8, 1.9, 0xe8e4d8, 0); f.box(-2.4, 0.8, -0.95, 1.9, 1.3, 0.95, white); f.box(-2.35, 1.3, -0.92, 1.85, 1.95, 0.92, glass); f.box(-2.4, 1.95, -0.95, 1.9, 2.2, 0.95, white);
  for (const e of [-2.35, -1.3, -0.2, 0.9, 1.78]) for (const s of [-0.95, 0.9]) f.box(e, 1.3, s, e + 0.08, 1.95, s + 0.05, white); f.box(-2.4, 1.0, -0.96, 1.9, 1.15, 0.96, flat(0x22345c)); f.box(1.9, 0.8, -0.95, 2.4, 1.3, 0.95, white);
  block(walls, f, -2.4, -1.1, 2.4, 1.1, 2.2);
}

export function cone(m: MeshBuilder, x: number, z: number) { const f = new Shape(m, x, CURB, z); f.box(-0.2, 0, -0.2, 0.2, 0.05, 0.2, flat(0x1a1a1c)); f.lathe(0, 0, [[0.15, 0.05], [0.09, 0.32]], flat(0xf06820), 7); f.lathe(0, 0, [[0.09, 0.32], [0.065, 0.44]], flat(0xf0f0e8), 7); f.lathe(0, 0, [[0.065, 0.44], [0.02, 0.65]], flat(0xf06820), 7); }

/** An orange and white sock on a pole, filled by the west wind. */
export function windsock(m: MeshBuilder, walls: Colliders, x: number, z: number) {
  const f = new Shape(m, x, CURB, z), steel = flat(0xc4c8cc); f.tube(0, 0, 0, 0, 6.5, 0, 0.08, steel, 0.06, 6, true); walls.add(x - 0.1, z - 0.1, x + 0.1, z + 0.1, 0, 6.5);
  for (let i = 0; i < 5; i++) { const a = 0.12 + i * 0.55, b = a + 0.55; f.tube(a, 6.35 - a * a * 0.05, 0, b, 6.35 - b * b * 0.05, 0, 0.36 - i * 0.045, flat(i % 2 ? 0xf0f0e8 : 0xf06820), 0.36 - (i + 1) * 0.045, 8); }
}
