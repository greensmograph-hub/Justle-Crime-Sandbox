/**
 * The garage: one detailed set for car work, shared by everything that shows a car indoors. The body shop behind a
 * mini-game, the stripping scene and a tower's garage are all drawn with these pieces, so they look like one trade.
 * It is one static geometry for the city's own material, and loads nothing of its own.
 */
import * as THREE from 'three';
import { Rng } from '../core/rng';
import * as M from './models';
import { MeshBuilder, type Paint } from './mesh';
import { Shape } from './shape';
import { ROOM_LAMPS, type lightUniforms } from './light';

/** The whole room: how far it goes either side of the car, ahead of and behind it, and up. Meters. */
export const GARAGE = { half: 6, deep: 7, high: 4.2 };
/** Where the lamps hang, over the floor under the car's middle. */
export const GARAGE_LAMPS: [x: number, y: number, z: number][] = [[-2.3, 3.3, -3], [2.3, 3.3, -3], [-2.3, 3.3, 3], [2.3, 3.3, 3], [0, 3.6, -5.4]];
const STEEL = 0x8a9098, DARK = 0x1c1d20, RED = 0xb02a22, YELLOW = 0xd8a820, RUBBER = 0x17171a;

/** Splits a wall or floor into pieces, so that textures do not swim across the big ones. */
function tiled(a: Shape, o: number[], e1: number[], e2: number[], p: Paint, step = 2) {
  const n = Math.max(1, Math.ceil(Math.hypot(e1[0], e1[1], e1[2]) / step)), m = Math.max(1, Math.ceil(Math.hypot(e2[0], e2[1], e2[2]) / step));
  const at = (i: number, j: number) => [o[0] + (e1[0] * i) / n + (e2[0] * j) / m, o[1] + (e1[1] * i) / n + (e2[1] * j) / m, o[2] + (e1[2] * i) / n + (e2[2] * j) / m];
  for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) a.quad(at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1), p);
}
/** A patch of old oil: a ragged round, darkest in the middle. */
export function oilStain(a: Shape, x: number, z: number, r: number, rng: Rng, y = 0.006) {
  for (const [k, color, lift] of [[1, 0x4a443c, 0], [0.55, 0x302b25, 0.002]] as const) {
    const p = a.flat(color, a.glow * 0.8), edge = Array.from({ length: 9 }, (_, i) => { const t = (i / 9) * Math.PI * 2, q = r * k * rng.range(0.55, 1.15); return [x + Math.cos(t) * q, y + lift, z - Math.sin(t) * q]; });
    for (let i = 0; i < 9; i++) a.quad(edge[i], edge[(i + 1) % 9], [x, y + lift, z], [x, y + lift, z], p);
  }
}
/** A tire lying flat, its underside at y. */
export function flatTire(a: Shape, x: number, y: number, z: number, r = 0.32) {
  const rubber = a.flat(RUBBER), wall = a.flat(0x28282c);
  a.lathe(x, z, [[r * 0.55, y], [r * 0.92, y], [r, y + 0.04], [r, y + 0.17], [r * 0.92, y + 0.21], [r * 0.55, y + 0.21], [r * 0.52, y + 0.12]], [wall, rubber, rubber, rubber, wall, wall], 12);
}
/** A rack of tires standing on edge, `w` wide, its back at z = 0. */
export function tireRack(a: Shape, w: number) {
  const post = a.flat(0x2d4a70);
  for (const x of [0, w - 0.06]) for (const z of [0.02, 0.56]) a.box(x, 0, z, x + 0.06, 2.3, z + 0.06, post);
  for (const y of [0.16, 0.98, 1.8]) {
    for (const z of [0.08, 0.52]) a.box(0, y, z, w, y + 0.05, z + 0.05, post);
    for (let x = 0.2; x < w - 0.1; x += 0.27) if (y < 1.8 || x < w * 0.6) M.wheel(a.at(x, y + 0.36, 0.32, Math.PI / 2), 0, 0, 0, 0.31, 0.2, a.flat(RUBBER), a.flat(x % 0.54 < 0.27 ? 0x9a9ea6 : 0x55585e), 0, 12);
  }
}
/** A roll-around tool chest: a tall red one with a lid chest on top, its back at z = 0. */
export function toolChest(a: Shape, w: number, color = RED) {
  const body = a.tex('steel', color, 1);
  for (const x of [0.08, w - 0.08]) for (const z of [0.08, 0.42]) a.tube(x - 0.03, 0.05, z, x + 0.03, 0.05, z, 0.05, a.flat(RUBBER), 0.05, 8, true);
  M.drawers(a.at(0, 0.1, 0), w, 0.92, 0.5, body, 1, 6, 0xc8ccd0, 0);
  M.drawers(a.at(0.04, 1.03, 0), w - 0.08, 0.48, 0.34, body, 2, 3, 0xc8ccd0, 0);
  a.box(0.02, 1.51, 0, w - 0.02, 1.56, 0.36, a.flat(DARK));
  a.tube(w + 0.04, 0.55, 0.08, w + 0.04, 0.55, 0.42, 0.018, a.flat(0xc8ccd0), 0.018, 6, true);
  for (let i = 0; i < 4; i++) M.bottle(a, 0.15 + i * 0.13, 1.56, 0.16, [0xc8a020, 0x2050a0, 0x202024, 0xb03020][i], 0xe8e0c8, 0.22);
}
/** A spanner hung on the board. */
function spanner(a: Shape, x: number, y: number, len: number) {
  const s = a.flat(0xc4c8ce); a.tube(x, y, 0.05, x, y - len, 0.05, 0.012, s, 0.012, 5);
  for (const [cy, r] of [[y + 0.015, 0.03], [y - len - 0.01, 0.022]]) M.disc(a, x, cy, 0.04, r, r * 0.5, 0.06, s, 8);
}
/** A workbench with a board of tools over it, a vise, and what gets left lying about. Its back at z = 0. */
export function workbench(a: Shape, w: number, rng: Rng) {
  const top = a.tex('grain', 0x9a7858, 0.9), leg = a.flat(0x33363c);
  a.box(0, 0.86, 0, w, 0.94, 0.72, top); a.box(0, 0.22, 0.06, w, 0.26, 0.66, leg);
  for (const x of [0.04, w / 2, w - 0.1]) for (const z of [0.06, 0.6]) a.box(x, 0, z, x + 0.06, 0.86, z + 0.06, leg);
  tiled(a, [0, 1.05, 0.02], [w, 0, 0], [0, 1.15, 0], a.tex('wood', 0xc8a878, 1.2), 1.2);
  for (let i = 0; i < 6; i++) spanner(a, 0.14 + i * 0.09, 1.95, 0.16 + i * 0.045);
  for (const [i, c] of [0xc8a020, 0x2050a0, 0xb03020].entries()) { const x = 0.85 + i * 0.12; a.tube(x, 1.86, 0.05, x, 1.74, 0.05, 0.022, a.flat(c), 0.02, 6, true); a.tube(x, 1.74, 0.05, x, 1.54, 0.05, 0.007, a.flat(0xc4c8ce), 0.007, 4); }
  for (const x of [1.35, 1.6]) { a.box(x, 1.6, 0.03, x + 0.04, 1.95, 0.06, a.tex('grain', 0xd8b080, 0.5)); a.box(x - 0.07, 1.94, 0.03, x + 0.11, 2.02, 0.09, a.flat(0x505358)); }
  if (w > 2.2) for (let k = 0; k < 2; k++) M.wheel(a.at(w - 0.4 - k * 0.45, 1.6, 0.08, 0), 0, 0, 0, 0.19, 0.05, a.flat(k ? 0x303236 : 0x7a5030), a.flat(0x9aa0a8), 5, 14);
  // A vise, a battery on charge, rags and cans.
  a.box(0.15, 0.94, 0.45, 0.35, 1.02, 0.7, a.flat(0x2a4a7a)); a.box(0.17, 1.02, 0.5, 0.33, 1.13, 0.57, a.flat(0x2a4a7a)); a.box(0.17, 1.02, 0.63, 0.33, 1.13, 0.68, a.flat(0x2a4a7a)); a.tube(0.25, 1.0, 0.68, 0.25, 1.0, 0.86, 0.014, a.flat(0xc4c8ce), 0.014, 5, true);
  a.box(w * 0.5, 0.94, 0.2, w * 0.5 + 0.3, 1.14, 0.42, a.flat(0x202226)); for (const [dx, c] of [[0.06, RED], [0.24, DARK]] as const) a.tube(w * 0.5 + dx, 1.14, 0.31, w * 0.5 + dx, 1.18, 0.31, 0.022, a.flat(c), 0.022, 6, true);
  a.cushion(w * 0.68, 0.94, 0.35, w * 0.68 + 0.3, 1.0, 0.6, a.tex('fabric', 0x9a3028, 0.3), 0.06, 0.02);
  for (let i = 0; i < 4; i++) a.can(w - 0.14 - i * 0.14, 0.16 + rng.next() * 0.08, 0.055, 0.94, 1.08 + rng.next() * 0.06, a.flat([0x2a5a90, 0xc8a020, 0x808488, 0x903028][i]), a.flat(0xb0b4b8), 9);
  M.deskLamp(a, w - 0.2, 0.94, 0.55, 0x2a5a40, DARK);
  // Under it: a box of odd parts and a drip pan.
  M.carton(a, 0.2, 0.26, 0.12, 0.7, 0.55, 0.56, 0xc8a070, true); a.can(w - 0.5, 0.36, 0.24, 0.26, 0.34, a.flat(0x3a3c40), a.flat(0x14120f), 12);
}
/** A two post lift standing open, its arms swung down onto the floor. The car's middle is at the origin. */
export function twoPostLift(a: Shape, half = 1.5) {
  const paint = a.tex('steel', 0x2a5aa0, 1), foot = a.flat(0x25272b), arm = a.flat(YELLOW), pad = a.flat(RUBBER);
  for (const s of [-1, 1]) {
    const x = s * half;
    a.box(x - 0.24, 0, -0.26, x + 0.24, 0.03, 0.26, foot);
    a.box(x - 0.09, 0.03, -0.12, x + 0.09, 3.35, 0.12, paint);
    a.box(x - s * 0.13, 0.3, -0.09, x - s * 0.09, 3.0, 0.09, a.flat(0x14161a));
    for (let y = 0.5; y < 2.9; y += 0.16) a.box(x - s * 0.14, y, -0.03, x - s * 0.135, y + 0.05, 0.03, a.flat(STEEL));
    a.box(x - 0.14, 0.18, -0.17, x + 0.14, 0.5, 0.17, foot);
    for (const e of [-1, 1]) { const tx = x - s * 0.62, tz = e * 1.05; a.tube(x - s * 0.1, 0.1, e * 0.14, tx, 0.07, tz, 0.055, arm, 0.04, 6, true); a.can(tx, tz, 0.09, 0, 0.09, pad, pad, 10); }
    // The lock release and its cable.
    a.tube(x + s * 0.1, 1.2, 0, x + s * 0.2, 1.3, 0, 0.012, a.flat(RED), 0.012, 4, true);
  }
  a.box(-half, 3.35, -0.08, half, 3.47, 0.08, paint);
  a.tube(-half, 3.3, 0.1, half, 3.3, 0.1, 0.01, a.flat(DARK), 0.01, 4);
}
/** An engine crane, folded out of the way. */
export function engineHoist(a: Shape) {
  const red = a.tex('steel', RED, 1), k = a.flat(DARK);
  for (const x of [0, 0.66]) { a.box(x, 0.08, 0, x + 0.08, 0.16, 1.2, red); for (const z of [0.05, 1.15]) a.tube(x, 0.06, z, x + 0.08, 0.06, z, 0.06, k, 0.06, 8, true); }
  a.box(0.04, 0.08, 0, 0.7, 0.16, 0.1, red); a.box(0.32, 0.16, 0, 0.42, 1.7, 0.1, red);
  a.tube(0.37, 1.65, 0.05, 0.37, 2.05, 1.05, 0.05, red, 0.04, 6, true); a.tube(0.37, 0.7, 0.1, 0.37, 1.82, 0.5, 0.045, a.flat(0xc4c8ce), 0.03, 7);
  for (let i = 0; i < 9; i++) a.box(0.355, 1.98 - i * 0.07, 1.035, 0.385, 2.03 - i * 0.07, 1.065, a.flat(STEEL));
  a.tube(0.37, 1.4, 1.05, 0.4, 1.32, 1.09, 0.012, a.flat(0xc4c8ce), 0.012, 5, true);
}
/** An air compressor on its tank, and a hose reel over it. */
export function compressor(a: Shape) {
  const tank = a.tex('steel', 0x2f6a48, 1), k = a.flat(DARK);
  a.tube(0, 0.36, 0.3, 1.0, 0.36, 0.3, 0.24, tank, 0.24, 12, true); for (const x of [0.15, 0.85]) a.box(x - 0.04, 0, 0.12, x + 0.04, 0.14, 0.48, k);
  a.box(0.22, 0.6, 0.14, 0.62, 0.92, 0.46, a.flat(0x3a3c40)); for (let y = 0.66; y < 0.9; y += 0.06) a.box(0.2, y, 0.12, 0.64, y + 0.02, 0.48, a.flat(0x505358));
  M.disc(a, 0.82, 0.74, 0.34, 0.16, 0.05, 0.4, k, 14); M.disc(a, 0.14, 0.7, 0.5, 0.06, 0, 0.53, a.flat(0xf0ece0), 10);
  M.wheel(a.at(0.5, 1.55, 0.08, 0), 0, 0, 0, 0.24, 0.1, a.flat(0xc8782a), a.flat(DARK), 6, 14);
  a.tube(0.3, 1.45, 0.1, 0.12, 0.62, 0.34, 0.016, a.flat(0xc8782a), 0.016, 5);
}
/** A lamp on two chains, with a wire guard under the tube. */
export function hangingLamp(a: Shape, x: number, y: number, z: number, ceil: number) {
  const hood = a.flat(0x3a4038), k = a.flat(DARK);
  for (const e of [-0.5, 0.5]) a.tube(x + e, y + 0.14, z, x + e, ceil, z, 0.007, k, 0.007, 4);
  a.box(x - 0.66, y + 0.06, z - 0.18, x + 0.66, y + 0.14, z + 0.18, hood, hood, true);
  for (const e of [-0.08, 0.08]) a.tube(x - 0.6, y + 0.035, z + e, x + 0.6, y + 0.035, z + e, 0.03, a.flat(0xfff4d8, 1), 0.03, 6, true);
  for (let i = -0.6; i <= 0.61; i += 0.3) a.tube(x + i, y - 0.01, z - 0.17, x + i, y - 0.01, z + 0.17, 0.005, k, 0.005, 3);
}
/**
 * A roller door seen from the front, `w` by `h` with its foot at the origin: slats that roll into a drum, side tracks,
 * a lift handle, a lock, the dents and grime of years. `open` 0 is shut and 1 is right up.
 */
export function rollerDoor(a: Shape, w: number, h: number, open: number, seed = 3) {
  const rng = new Rng(seed), frame = a.tex('steel', 0x50555e, 1), dark = a.flat(0x16181b), lift = Math.min(0.97, Math.max(0, open)) * h, slat = 0.19;
  // The jambs, each with the channel the slats run in, bolts, and rust creeping up from the floor.
  for (const [x0, x1, in0, in1] of [[-0.14, 0, -0.035, 0], [w, w + 0.14, w, w + 0.035]]) {
    a.box(x0, 0, -0.08, x1, h + 0.02, 0.09, frame); a.box(in0, 0, 0.055, in1, h, 0.075, dark);
    for (let y = 0.25; y < h; y += 0.55) M.disc(a, (x0 + x1) / 2, y, 0.09, 0.022, 0.008, 0.108, a.flat(STEEL), 7);
    a.face(x0 + 0.01, 0, x1 - 0.01, 0.16 + rng.next() * 0.14, 0.093, a.flat(0x5a3a26));
  }
  // The drum it rolls onto, in a box with end plates.
  a.box(-0.18, h, -0.14, w + 0.18, h + 0.34, 0.13, a.tex('steel', 0x6a7078, 1), frame, true);
  for (let x = 0.2; x < w; x += 0.62) M.disc(a, x, h + 0.27, 0.13, 0.014, 0.004, 0.142, a.flat(STEEL), 6);
  a.face(-0.18, h + 0.02, w + 0.18, h + 0.06, 0.132, dark);
  // The curtain. What has gone up is in the drum, so only what hangs below it is drawn.
  const tones = [0x8d949c, 0x868d95, 0x939aa2];
  for (let y = lift, i = Math.floor(lift / slat); y < h - 0.001; y += slat, i++) {
    const top = Math.min(h, y + slat), c = tones[i % 3], p = a.tex('rollup', c, 0.9);
    a.quad([0, y, 0.02], [w, y, 0.02], [w, y + (top - y) * 0.6, 0.05], [0, y + (top - y) * 0.6, 0.05], p); a.quad([0, y + (top - y) * 0.6, 0.05], [w, y + (top - y) * 0.6, 0.05], [w, top, 0.02], [0, top, 0.02], p, 0.86);
    a.face(0, y, w, y + 0.012, 0.023, dark);
    // Scratches, scuffs and rust.
    if (rng.chance(0.55)) { const x = rng.range(0.05, w - 0.5), q = y + rng.range(0.03, 0.1); a.face(x, q, x + rng.range(0.08, 0.45), q + rng.range(0.008, 0.02), 0.054, a.flat(rng.pick([0x5c636b, 0xb8bec4, 0x6e4a32]))); }
    if (rng.chance(0.2)) { const x = rng.range(0, w - 0.2); a.face(x, y + 0.02, x + rng.range(0.03, 0.09), top, 0.055, a.flat(0x6a4630)); }
  }
  // The bottom rail: a heavy angle with its rubber seal, the handles, a lock bar, and years of kicked-up grime.
  const y = lift;
  a.box(0, y, 0, w, y + 0.11, 0.085, frame, frame, true); a.box(0, y - 0.035, 0.005, w, y, 0.06, dark, dark, true);
  for (let x = 0.04; x < w - 0.1; x += 0.19) a.face(x, y + 0.02, x + rng.range(0.07, 0.16), y + 0.035 + rng.next() * 0.06, 0.087, a.flat(rng.pick([0x3a342c, 0x4a4034, 0x2e2a26])));
  for (const x of [w * 0.5 - 0.13, w * 0.12]) { for (const e of [0, 0.24]) a.tube(x + e, y + 0.075, 0.08, x + e, y + 0.075, 0.14, 0.014, a.flat(0xc4c8ce), 0.014, 5); a.tube(x - 0.01, y + 0.075, 0.14, x + 0.25, y + 0.075, 0.14, 0.018, a.flat(0xc4c8ce), 0.018, 6, true); }
  a.box(w - 0.4, y + 0.015, 0.085, w - 0.02, y + 0.06, 0.11, a.flat(STEEL)); M.disc(a, w - 0.3, y + 0.04, 0.11, 0.035, 0.012, 0.135, a.flat(0xc8a040), 9);
}

/** Everything in the room. The car stands at the origin with its nose toward -z, and the big door is behind it at +z. */
export function garageShell(a: Shape, opts: { lift?: boolean; hoist?: boolean } = {}) {
  const { half: X, deep: Z, high: H } = GARAGE, rng = new Rng(41);
  const floor = a.tex('sidewalk', 0x8a8884, 2), brick = a.tex('brick', 0xb8a294, 2.4), sheet = a.tex('metal', 0x8a96a0, 2), dado = a.flat(0x4a5058), steel = a.tex('steel', 0x55606c, 1);
  tiled(a, [-X, 0, Z], [2 * X, 0, 0], [0, 0, -2 * Z], floor);
  // Painted bay lines, a drain, and the stains of every car before this one.
  const line = a.flat(0xc8a830, a.glow * 0.85);
  for (const x of [-2.25, 2.17]) for (let z = -3.6; z < 3.5; z += 1.2) a.quad([x, 0.004, z + 1.1], [x + 0.08, 0.004, z + 1.1], [x + 0.08, 0.004, z], [x, 0.004, z], line);
  for (let i = 0; i < 9; i++) a.box(-0.32 + i * 0.075, 0, 3.3, -0.29 + i * 0.075, 0.008, 3.75, a.flat(DARK));
  oilStain(a, 0.1, -1.4, 0.75, rng); oilStain(a, -0.4, 0.9, 0.35, rng, 0.009); for (let i = 0; i < 9; i++) oilStain(a, rng.range(-X + 1, X - 1), rng.range(-Z + 1.4, Z - 1), rng.range(0.12, 0.4), rng);
  // Walls: brick to the eaves at the back, ribbed sheet down the sides, a dark painted band at bumper height, and steel columns.
  const walls: [number[], number[], Paint][] = [[[-X, 0, -Z], [2 * X, 0, 0], brick], [[-X, 0, Z], [0, 0, -2 * Z], sheet], [[X, 0, -Z], [0, 0, 2 * Z], sheet], [[X, 0, Z], [-2 * X, 0, 0], brick]];
  for (const [o, e, p] of walls) {
    tiled(a, o, e, [0, H, 0], p);
    const l = Math.hypot(e[0], e[2]), ix = e[2] / l * 0.012, iz = -e[0] / l * 0.012;
    tiled(a, [o[0] + ix, 0, o[2] + iz], e, [0, 1.05, 0], dado, 3);
    tiled(a, [o[0] + ix * 1.6, 1.05, o[2] + iz * 1.6], e, [0, 0.07, 0], a.flat(YELLOW, a.glow * 0.8), 3);
  }
  for (const s of [-1, 1]) for (const z of [-Z + 0.12, -2.35, 2.35, Z - 0.12]) a.box(s * X - 0.11, 0, z - 0.11, s * X + 0.11, H, z + 0.11, steel);
  // Roof beams and the ducting that runs under them.
  for (const z of [-4.6, 0, 4.6]) { a.box(-X, H - 0.06, z - 0.08, X, H + 0.02, z + 0.08, steel, steel, true); a.box(-X, H - 0.42, z - 0.05, X, H - 0.36, z + 0.05, steel, steel, true); for (let x = -X; x < X - 0.5; x += 1.5) { a.tube(x, H - 0.39, z, x + 0.75, H - 0.04, z, 0.025, steel, 0.025, 4); a.tube(x + 0.75, H - 0.04, z, x + 1.5, H - 0.39, z, 0.025, steel, 0.025, 4); } }
  a.tube(-X + 0.6, H - 0.55, -Z, -X + 0.6, H - 0.55, Z, 0.16, a.tex('metal', 0xb8c0c8, 1), 0.16, 10);
  for (const [x, y, z] of GARAGE_LAMPS) hangingLamp(a, x, y, z, H);
  // High windows, too dirty to see through, in the side walls.
  for (const s of [-1, 1]) for (const z of [-4.3, 0.6]) {
    const x = s * (X - 0.03), q = (u0: number, y0: number, u1: number, y1: number, p: Paint, out = 0) => { const at = x - s * out, z0 = s < 0 ? u1 : u0, z1 = s < 0 ? u0 : u1; a.quad([at, y0, z0], [at, y0, z1], [at, y1, z1], [at, y1, z0], p); };
    q(z, 2.55, z + 2.6, 3.45, a.flat(0x2a2e34)); for (let i = 0; i < 4; i++) { q(z + 0.08 + i * 0.63, 2.63, z + 0.65 + i * 0.63, 3.37, a.flat(0x6a7a80, 0.55), 0.012); q(z + 0.08 + i * 0.63, 2.63, z + 0.65 + i * 0.63, 2.63 + rng.range(0.1, 0.3), a.flat(0x4a4c46, 0.5), 0.016); }
  }
  // The back wall: bench, chests and the compressor. The sides: tires, drums, shelves of parts.
  workbench(a.at(-2.0, 0, -Z + 0.03), 3.0, rng);
  toolChest(a.at(1.35, 0, -Z + 0.06), 0.95); toolChest(a.at(2.45, 0, -Z + 0.06), 0.8, 0x2a4a7a);
  compressor(a.at(-4.0, 0, -Z + 0.04));
  M.extinguisher(a, -2.4, 1.0, -Z + 0.12);
  tireRack(a.at(-X + 0.04, 0, -2.3 + 2.2, Math.PI / 2), 2.1); tireRack(a.at(-X + 0.04, 0, 2.2, Math.PI / 2), 2.0);
  M.shelving(a.at(X - 0.04, 0, -4.4, -Math.PI / 2), 2.0, 0.55, 2.2, 4, 0x8a9098);
  for (let i = 0; i < 9; i++) { const z = -4.3 + (i % 3) * 0.62 + rng.next() * 0.1, y = 0.11 + Math.floor(i / 3) * 0.7; if (rng.chance(0.75)) M.carton(a, X - 0.55, y, z, X - 0.1, y + rng.range(0.22, 0.45), z + 0.48, rng.pick([0xc8a070, 0xb89060, 0xd8c098]), rng.chance(0.3)); }
  for (const [z, c] of [[-1.6, 0x2a5a90], [-0.95, 0x505860], [-1.3, 0x8a3a28]] as const) M.drum(a, X - (z === -1.3 ? 0.95 : 0.4), z, c);
  toolChest(a.at(X - 0.05, 0, 2.2, -Math.PI / 2), 1.1);
  for (let i = 0; i < 4; i++) flatTire(a, -X + 0.55 + rng.next() * 0.04, i * 0.21, 4.6);
  M.pallet(a.at(X - 1.5, 0, 3.6), 1.2, 1.0); M.drum(a, X - 0.9, 4.1, 0x3a5a48, 0.6, 0.3);
  if (opts.hoist !== false) engineHoist(a.at(-4.4, 0, -4.4, 0.7));
  // Toward the front of the car, as they stand, which keeps a post out of the middle of the view.
  if (opts.lift !== false) twoPostLift(a.at(0, 0, -0.8));
  // The big door, shut, seen from inside.
  rollerDoor(a.at(1.9, 0, Z - 0.1, Math.PI), 3.8, 3.1, 0, 9);
}

/** The set as one geometry: origin on the floor under the car's middle, its nose toward -z. */
export function garageSet(opts: { lift?: boolean; hoist?: boolean } = {}): THREE.BufferGeometry {
  const m = new MeshBuilder(); garageShell(new Shape(m, 0, 0, 0, 1, 0, 0, 1, 0.78), opts); return m.build();
}

/**
 * Lights the set, for a scene of its own at the origin: warm lamps overhead and no sun or street. Cars and people in it
 * are lit as if indoors. Call it before rendering, and call what it returns to put the city's light back.
 */
export function garageLight(u: typeof lightUniforms & { uLot: { value: THREE.Vector4 }; uShaft: { value: THREE.Vector4 }; uSlant: { value: THREE.Vector3 }; uFogFar: { value: number }; uNight: { value: number } }): () => void {
  const was = { lot: u.uLot.value.clone(), shaft: u.uShaft.value.clone(), slant: u.uSlant.value.clone(), room: u.uRoom.value.map(v => v.clone()), on: u.uRoomOn.value, roof: u.uRoofY.value, tall: u.uTall.value, shade: u.uShadeOn.value, dark: u.uDarkN.value, sun: u.uSunCol.value.clone(), far: u.uFogFar.value, night: u.uNight.value };
  u.uLot.value.set(-GARAGE.half - 1, -GARAGE.deep - 1, GARAGE.half + 1, GARAGE.deep + 1); u.uShaft.value.set(0, 0, -1, -1); u.uSlant.value.set(0, 0, 1);
  u.uRoom.value.forEach((v, i) => { const l = GARAGE_LAMPS[i]; if (l && i < ROOM_LAMPS) v.set(l[0], l[1], l[2], 0.9); else v.set(0, -99, 0, 0); });
  u.uRoomOn.value = 1; u.uRoofY.value = GARAGE.high + 0.5; u.uTall.value = GARAGE.high; u.uShadeOn.value = 0; u.uDarkN.value = 0; u.uSunCol.value.setRGB(0, 0, 0); u.uFogFar.value = 60; u.uNight.value = 0.35;
  return () => {
    u.uLot.value.copy(was.lot); u.uShaft.value.copy(was.shaft); u.uSlant.value.copy(was.slant); u.uRoom.value.forEach((v, i) => v.copy(was.room[i]));
    u.uRoomOn.value = was.on; u.uRoofY.value = was.roof; u.uTall.value = was.tall; u.uShadeOn.value = was.shade; u.uDarkN.value = was.dark; u.uSunCol.value.copy(was.sun); u.uFogFar.value = was.far; u.uNight.value = was.night;
  };
}
