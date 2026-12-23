import { MeshBuilder, shadeOf, type Paint } from './mesh';

const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);
/** A model made elsewhere: eight numbers for each of its `n` corners, as described in src/assets, and three corners for each triangle. */
export interface Baked { n: number; v: Int16Array; i: Uint16Array }
/** Unit circles, by number of sides. */
const RINGS: number[][] = [];
const ringOf = (n: number) => (RINGS[n] ??= Array.from({ length: (n + 1) * 2 }, (_, i) => { const a = ((i >> 1) / n) * Math.PI * 2 + Math.PI / n; return i & 1 ? Math.sin(a) : Math.cos(a); }));
const DIAG = Math.SQRT1_2;

/**
 * Draws rounded, bevelled and soft forms into a mesh. A shape has its own frame: x to the right along the front of the
 * piece, y up from the floor, z from its back toward whoever is looking at it. Colours are shaded per corner, so round
 * things look round without lights, and everything gets a little darker toward the floor it stands on.
 */
export class Shape {
  private hand: boolean;
  /** `ax, az` is where one metre along x goes in the world, and `bx, bz` one metre along z. */
  constructor(readonly m: MeshBuilder, private ox: number, private oy: number, private oz: number, private ax = 1, private az = 0, private bx = 0, private bz = 1, /** How brightly lit the surroundings are, 0 to 1. */ public glow = 0.9, /** Draw everything with fewer corners. */ public lite = false, /** Darken it toward its own floor. Turn this off for things in the air or in a hand. */ public grounded = true) { this.hand = ax * bz - az * bx > 0; }
  /** A frame inside this one, turned by `turn` radians about the vertical. */
  at(x: number, y: number, z: number, turn = 0): Shape {
    const c = Math.cos(turn), s = Math.sin(turn), { ax, az, bx, bz } = this;
    return new Shape(this.m, this.ox + ax * x + bx * z, this.oy + y, this.oz + az * x + bz * z, ax * c - bx * s, az * c - bz * s, ax * s + bx * c, az * s + bz * c, this.glow, this.lite, this.grounded);
  }
  /** Where a point of this frame is in the world. */
  world(x: number, y: number, z: number): [number, number, number] { return [this.ox + this.ax * x + this.bx * z, this.oy + y, this.oz + this.az * x + this.bz * z]; }
  /** The same frame turned a half turn in place, over a footprint of w by d. */
  back(w: number, d: number) { return this.at(w, 0, d, Math.PI); }
  flat(color: number, glow = this.glow): Paint { return { tex: 'white', color, glow }; }
  tex(tex: Paint['tex'], color = 0xffffff, scale?: number, glow = this.glow): Paint { return { tex, color, scale, glow }; }

  private p(x: number, y: number, z: number, u: number, v: number, s: number) { return this.m.vert(this.ox + this.ax * x + this.bx * z, this.oy + y, this.oz + this.az * x + this.bz * z, u, v, this.grounded && y < 0.45 && y > -0.01 ? s * (0.76 + 0.53 * Math.max(0, y)) : s); }
  private light(nx: number, ny: number, nz: number) { return shadeOf(this.ax * nx + this.bx * nz, ny, this.az * nx + this.bz * nz); }
  private t3(a: number, b: number, c: number) { if (this.hand) this.m.tri(a, b, c); else this.m.tri(a, c, b); }
  private q4(a: number, b: number, c: number, d: number) { this.t3(a, b, c); this.t3(a, c, d); }

  /** Four corners, counter-clockwise as seen from the front. The surface covers it once, or repeats every `scale` metres. */
  quad(a: readonly number[], b: readonly number[], c: readonly number[], d: readonly number[], p: Paint, k = 1) {
    const e = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], f = [d[0] - a[0], d[1] - a[1], d[2] - a[2]], n = [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]], l = Math.hypot(n[0], n[1], n[2]) || 1, s = this.light(n[0] / l, n[1] / l, n[2] / l) * k;
    const u = p.scale ? Math.hypot(e[0], e[1], e[2]) / p.scale : 1, v = p.scale ? Math.hypot(f[0], f[1], f[2]) / p.scale : 1, [l0, l1] = this.hand ? [0, u] : [u, 0]; this.m.pen(p);
    this.q4(this.p(a[0], a[1], a[2], l0, 0, s), this.p(b[0], b[1], b[2], l1, 0, s), this.p(c[0], c[1], c[2], l1, v, s), this.p(d[0], d[1], d[2], l0, v, s));
  }
  /** Part of a cut-out picture on an upright card, seen from both sides. `r` is the part: left, bottom, right and top, from 0 to 1. Shaded from `k0` at the foot to `k1` at the top. */
  card(x0: number, z0: number, x1: number, z1: number, y0: number, y1: number, p: Paint, r: readonly number[], k0: number, k1: number) {
    this.m.pen({ ...p, tint: p.tint ?? 4 }); const v = (x: number, y: number, z: number, u: number, w: number, k: number) => this.p(x, y, z, u, w, k), a = v(x0, y0, z0, r[0], r[1], k0), b = v(x1, y0, z1, r[2], r[1], k0), c = v(x1, y1, z1, r[2], r[3], k1), d = v(x0, y1, z0, r[0], r[3], k1); this.q4(a, b, c, d); this.q4(b, a, d, c);
  }
  /** A ready-made model, lit like everything else. Its own origin goes to x, y, z, at `k` times its size. */
  model(b: Baked, x: number, y: number, z: number, p: Paint, k = 1) {
    const { v, i, n } = b, at: number[] = []; this.m.pen(p);
    for (let j = 0; j < n; j++) { const o = j * 8; at.push(this.p(x + (v[o] / 10000) * k, y + (v[o + 1] / 10000) * k, z + (v[o + 2] / 10000) * k, v[o + 3] / 10000, v[o + 4] / 10000, this.light(v[o + 5] / 100, v[o + 6] / 100, v[o + 7] / 100))); }
    for (let j = 0; j < i.length; j += 3) this.t3(at[i[j]], at[i[j + 1]], at[i[j + 2]]);
  }
  /** An upright rectangle facing the front. */
  face(x0: number, y0: number, x1: number, y1: number, z: number, p: Paint) { this.quad([x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z], p); }
  /** A plain box: ten triangles, or twelve when its underside shows. */
  box(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, side: Paint, top: Paint = side, under = y0 > 0.3) {
    this.quad([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], side); this.quad([x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], side);
    this.quad([x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], side); this.quad([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], side);
    this.quad([x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], top); if (under) this.quad([x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], side);
  }
  /** A box with worn, light-catching edges (22 to 24 triangles). The top may lean back by `lean` metres. */
  block(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, side: Paint, top: Paint = side, r = 0.015, lean = 0) {
    if (this.lite && !lean && r < 0.025) { this.box(x0, y0, z0, x1, y1, z1, side, top); return; }
    const m = Math.min(x1 - x0, z1 - z0, (y1 - y0) * 1.6); r = Math.min(r, m * 0.3); const g = y1 - r, a0 = x0 + r, a1 = x1 - r, b0 = z0 + r, b1 = z1 - r, e = lean;
    const s = side.scale, w = x1 - x0, d = z1 - z0, h = y1 - y0, uw = s ? w / s : 1, ud = s ? d / s : 1, vh = s ? h / s : 1, vg = vh * ((g - y0) / h), up = this.light(0, 1, 0);
    // Sides run up to the bevel, then a strip of bevel, then the lid.
    this.m.pen(side);
    const wall = (ax: number, az: number, bx: number, bz: number, nx: number, nz: number, u: number, cx: number, cz: number, dx: number, dz: number) => {
      const l = this.light(nx, 0, nz), k = this.light(nx * DIAG, DIAG, nz * DIAG) * 1.12, f = this.hand ? 0 : u, t = u - f;
      const A = this.p(ax, y0, az, f, 0, l), B = this.p(bx, y0, bz, t, 0, l), C = this.p(bx, g, bz - e, t, vg, l), D = this.p(ax, g, az - e, f, vg, l); this.q4(A, B, C, D);
      this.q4(this.p(ax, g, az - e, f, vg, k), this.p(bx, g, bz - e, t, vg, k), this.p(dx, y1, dz - e, t, vh, k), this.p(cx, y1, cz - e, f, vh, k));
    };
    wall(x0, z1, x1, z1, 0, 1, uw, a0, b1, a1, b1); wall(x1, z0, x0, z0, 0, -1, uw, a1, b0, a0, b0); wall(x1, z1, x1, z0, 1, 0, ud, a1, b1, a1, b0); wall(x0, z0, x0, z1, -1, 0, ud, a0, b0, a0, b1);
    this.m.pen(top); const q = top.scale, tu = q ? w / q : 1, tv = q ? d / q : 1, f = this.hand ? 0 : tu;
    this.q4(this.p(a0, y1, b1 - e, f, 0, up), this.p(a1, y1, b1 - e, tu - f, 0, up), this.p(a1, y1, b0 - e, tu - f, tv, up), this.p(a0, y1, b0 - e, f, tv, up));
    if (y0 > 0.3) this.quad([x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], side);
  }
  /** Padding: rounded corners, soft edges and a slightly domed top (56 triangles). */
  cushion(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, p: Paint, r = 0.07, crown = 0.02, lean = 0) {
    if (this.lite) { this.block(x0, y0, z0, x1, y1, z1, p, p, Math.min(r * 0.6, 0.04), lean); return; }
    r = Math.min(r, (x1 - x0) * 0.4, (z1 - z0) * 0.4, (y1 - y0) * 0.7); const c = r * 0.9, s = p.scale || 0.5, h = y1 - y0, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2; this.m.pen(p);
    const levels = [[y0, 0, -0.25], [y1 - r, 0, 0.25], [y1 - r * 0.3, r * 0.3, 0.7], [y1, r, 0.94]] as const, rows: number[] = [];
    for (const [y, i, ny] of levels) {
      const a0 = x0 + i, a1 = x1 - i, b0 = z0 + i, b1 = z1 - i, k = c * (1 - (i / r) * 0.35), ly = -lean * ((y - y0) / h), nh = Math.sqrt(1 - ny * ny), v = (y - y0) / s;
      const put = (x: number, z: number, nx: number, nz: number, u: number) => rows.push(this.p(x, y, z + ly, u, v, this.light(nx * nh, ny, nz * nh)));
      const w = (x1 - x0) / s, d = (z1 - z0) / s, N = 0.94, M = 0.34;
      put(a0 + k, b1, -M, N, 0); put(a1 - k, b1, M, N, w); put(a1, b1 - k, N, M, w); put(a1, b0 + k, N, -M, w + d); put(a1 - k, b0, M, -N, w + d); put(a0 + k, b0, -M, -N, w * 2 + d); put(a0, b0 + k, -N, -M, w * 2 + d); put(a0, b1 - k, -N, M, (w + d) * 2);
    }
    for (let l = 0; l < 3; l++) for (let i = 0; i < 8; i++) { const a = l * 8 + i, b = l * 8 + ((i + 1) % 8); this.q4(rows[a], rows[b], rows[b + 8], rows[a + 8]); }
    const top = this.p(cx, y1 + crown, cz - lean, (x1 - x0) / 2 / s, h / s + 0.4, this.light(0, 1, 0) * 1.03); for (let i = 0; i < 8; i++) this.t3(rows[24 + i], rows[24 + ((i + 1) % 8)], top);
  }
  /** A rod or pipe between any two points, tapering from r0 to r1. Each open end adds n - 2 triangles when capped. */
  tube(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, r0: number, p: Paint, r1 = r0, n = 6, cap = false) {
    if (this.lite) { n = Math.min(n, Math.max(r0, r1) < 0.03 ? 3 : 5); if (Math.max(r0, r1) < 0.025) cap = false; }
    let dx = x1 - x0, dy = y1 - y0, dz = z1 - z0; const L = Math.hypot(dx, dy, dz) || 1; dx /= L; dy /= L; dz /= L;
    // Two directions across the rod.
    let ux = -dz, uy = 0, uz = dx, l = Math.hypot(ux, uz); if (l < 1e-4) { ux = 1; uz = 0; l = 1; } ux /= l; uz /= l; uy = 0;
    const vx = dy * uz - dz * uy, vy = dz * ux - dx * uz, vz = dx * uy - dy * ux, R = ringOf(n), s = p.scale, v = s ? L / s : 1, U = s ? (Math.PI * 2 * r0) / s : 1; this.m.pen(p);
    for (let i = 0; i <= n; i++) {
      const c = R[i * 2], q = R[i * 2 + 1], nx = ux * c + vx * q, ny = uy * c + vy * q, nz = uz * c + vz * q, k = this.light(nx, ny, nz), a = this.p(x0 + nx * r0, y0 + ny * r0, z0 + nz * r0, (i / n) * U, 0, k); this.p(x1 + nx * r1, y1 + ny * r1, z1 + nz * r1, (i / n) * U, v, k);
      if (i) this.q4(a - 2, a, a + 1, a - 1);
    }
    if (cap) for (const [x, y, z, r, e] of [[x0, y0, z0, r0, -1], [x1, y1, z1, r1, 1]]) {
      const k = this.light(dx * e, dy * e, dz * e); let f = 0; for (let i = 0; i < n; i++) { const c = R[i * 2], q = R[i * 2 + 1], a = this.p(x + (ux * c + vx * q) * r, y + (uy * c + vy * q) * r, z + (uz * c + vz * q) * r, 0.5 + c * 0.5, 0.5 + q * 0.5, k); if (!i) f = a; else if (i > 1) { if (e > 0) this.t3(f, a - 1, a); else this.t3(f, a, a - 1); } }
    }
  }
  /** A turned form about a vertical axis, from a list of [radius, height] going up. A step in from an edge makes a rim or a lid. */
  lathe(x: number, z: number, prof: readonly (readonly [number, number])[], p: Paint | readonly Paint[], n = 10, sx = 1, sz = 1) {
    if (this.lite) n = Math.min(n, 6);
    const R = ringOf(n), many = Array.isArray(p) ? (p as readonly Paint[]) : null; let v = 0;
    for (let j = 1; j < prof.length; j++) {
      const [r0, y0] = prof[j - 1], [r1, y1] = prof[j], dr = r1 - r0, dy = y1 - y0, l = Math.hypot(dr, dy); if (l < 1e-5) continue; const m = many ? many[Math.min(j - 1, many.length - 1)] : (p as Paint), s = m.scale, ny = -dr / l, nh = dy / l, v1 = v + (s ? l / s : 1), U = s ? (Math.PI * 2 * Math.max(r0, r1)) / s : 1, flat = Math.abs(ny) > 0.95 && !s; this.m.pen(m);
      for (let i = 0; i <= n; i++) {
        const c = R[i * 2], q = R[i * 2 + 1], k = this.light(c * nh, ny, q * nh), u = (i / n) * U;
        const a = flat ? this.p(x + c * r0 * sx, y0, z + q * r0 * sz, 0.5 + c * 0.5 * (r0 / Math.max(r0, r1)), 0.5 - q * 0.5 * (r0 / Math.max(r0, r1)), k) : this.p(x + c * r0 * sx, y0, z + q * r0 * sz, u, v, k);
        if (flat) this.p(x + c * r1 * sx, y1, z + q * r1 * sz, 0.5 + c * 0.5 * (r1 / Math.max(r0, r1)), 0.5 - q * 0.5 * (r1 / Math.max(r0, r1)), k); else this.p(x + c * r1 * sx, y1, z + q * r1 * sz, u, v1, k);
        if (i) { if (r0 > 1e-4) this.t3(a, a - 2, a + 1); if (r1 > 1e-4) this.t3(a - 2, a - 1, a + 1); }
      }
      v = v1;
    }
  }
  /** An upright cylinder with a lid. */
  can(x: number, z: number, r: number, y0: number, y1: number, side: Paint, top: Paint = side, n = 10) { const e = Math.min(r * 0.15, 0.02); this.lathe(x, z, [[r, y0], [r, y1 - e], [r - e, y1], [0, y1]], [side, side, top], n); }
  /** A solid between two upright rectangles: [x0, y0, x1, y1] at the back z0 and at the front z1. For tubes behind screens, hoods and wedges. */
  taper(b: readonly number[], z0: number, f: readonly number[], z1: number, p: Paint, front: Paint = p) {
    const B = [[b[0], b[1], z0], [b[2], b[1], z0], [b[2], b[3], z0], [b[0], b[3], z0]], F = [[f[0], f[1], z1], [f[2], f[1], z1], [f[2], f[3], z1], [f[0], f[3], z1]];
    this.quad(F[0], F[1], F[2], F[3], front); this.quad(B[1], B[0], B[3], B[2], p); this.quad(F[1], B[1], B[2], F[2], p); this.quad(B[0], F[0], F[3], B[3], p); this.quad(F[3], F[2], B[2], B[3], p); if (f[1] > 0.3) this.quad(B[0], B[1], F[1], F[0], p);
  }
  /** A solid between two level rectangles: [x0, z0, x1, z1] at the bottom and at the top. For bins, tubs and shades. */
  loft(b: readonly number[], y0: number, t: readonly number[], y1: number, side: Paint, top: Paint | null = side) {
    const B = [[b[0], y0, b[3]], [b[2], y0, b[3]], [b[2], y0, b[1]], [b[0], y0, b[1]]], T = [[t[0], y1, t[3]], [t[2], y1, t[3]], [t[2], y1, t[1]], [t[0], y1, t[1]]];
    for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; this.quad(B[i], B[j], T[j], T[i], side); } if (top) this.quad(T[0], T[1], T[2], T[3], top); if (y0 > 0.3) this.quad(B[3], B[2], B[1], B[0], side);
  }
  /** One leaf with a fold down the middle, seen from both sides (8 triangles). It grows from the point toward angle a, rising by `rise` and then drooping. */
  leaf(x: number, y: number, z: number, a: number, len: number, wide: number, rise: number, droop: number, p: Paint) {
    const c = Math.cos(a), s = Math.sin(a), mx = x + c * len * 0.55, mz = z + s * len * 0.55, my = y + rise, tx = x + c * len, tz = z + s * len, ty = my - droop, px = -s * wide * 0.5, pz = c * wide * 0.5; this.m.pen(p);
    for (const e of [1, -1]) {
      const k = e > 0 ? 1 : 0.7, B = this.p(x, y, z, 0.5, 0, 0.55 * k), L = this.p(mx + px, my + wide * 0.12, mz + pz, 0, 0.5, 0.95 * k), M = this.p(mx, my - wide * 0.05, mz, 0.5, 0.5, 0.72 * k), R = this.p(mx - px, my + wide * 0.12, mz - pz, 1, 0.5, 0.88 * k), T = this.p(tx, ty, tz, 0.5, 1, 1.05 * k);
      for (const [i, j, q] of [[B, M, L], [B, R, M], [L, M, T], [M, R, T]]) if (e < 0) this.t3(i, j, q); else this.t3(i, q, j);
    }
  }
  /** A lump of foliage, rock or cloth: an uneven ball, lighter on top. */
  blob(x: number, y: number, z: number, rx: number, ry: number, rz: number, p: Paint, seed = 1, rough = 0.18, n = 7, rows = 4) {
    const R = ringOf(n), s = p.scale || 1, at: number[] = []; this.m.pen(p);
    for (let j = 0; j <= rows; j++) {
      const f = (j / rows) * Math.PI, sy = -Math.cos(f), sr = Math.sin(f);
      for (let i = 0; i <= n; i++) {
        const h = Math.sin((i % n) * 12.9 + j * 78.2 + seed * 37.7) * 43758.5, k = 1 + (h - Math.floor(h) - 0.5) * 2 * rough * (sr > 0.1 ? 1 : 0.3), c = R[i * 2], q = R[i * 2 + 1];
        at.push(this.p(x + c * sr * rx * k, y + sy * ry * k, z + q * sr * rz * k, ((i / n) * 6.28 * Math.max(rx, rz)) / s, (j / rows) * ((3.14 * ry) / s), this.light(c * sr, sy, q * sr) * (0.72 + 0.34 * (sy * 0.5 + 0.5)) * (0.86 + 0.28 * (k - 1 + rough) / (rough * 2 || 1))));
      }
    }
    for (let j = 0; j < rows; j++) for (let i = 0; i < n; i++) { const a = j * (n + 1) + i; if (j) this.t3(at[a], at[a + n + 2], at[a + 1]); if (j < rows - 1) this.t3(at[a], at[a + n + 1], at[a + n + 2]); }
  }

  /**
   * Draws a plain box as whatever it most likely is: upholstery comes out padded, foliage leafy, thin square rods round,
   * and other things get bevelled edges. Lets rooms describe furniture in boxes and still look made.
   */
  auto(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, side: Paint, top: Paint = side) {
    const thrift = this.lite;
    const w = x1 - x0, h = y1 - y0, d = z1 - z0, thin = Math.min(w, h, d), long = Math.max(w, h, d), wide = w + h + d - thin - long;
    if (side.tex === 'leaves' && h > 0.15 && side === top) { const n = thrift ? 1 : 2, r = clamp(Math.min(w, d) * 0.5, 0.05, 2); for (let i = 0; i < n; i++) { const o = n > 1 ? (i ? 0.16 : -0.16) : 0; this.blob((x0 + x1) / 2 + w * o, (y0 + y1) / 2 + h * o, (z0 + z1) / 2 - d * o * 0.6, (w / 2) * (n > 1 ? 0.86 : 1), (h / 2) * (n > 1 ? 0.82 : 1), (d / 2) * (n > 1 ? 0.9 : 1), side, x0 * 7 + z0 * 3 + i, 0.2, r > 0.3 ? 8 : 7); } return; }
    if (side.tex === 'white' && thin <= 0.17 && wide - thin < 0.021 && long > thin * 3) {
      const r = (thin + wide) / 4, n = r > 0.035 && !thrift ? 8 : 6, X = (x0 + x1) / 2, Y = (y0 + y1) / 2, Z = (z0 + z1) / 2, cap = r > 0.025;
      if (h === long) this.tube(X, y0, Z, X, y1, Z, r, side, r, n, cap); else if (w === long) this.tube(x0, Y, Z, x1, Y, Z, r, side, r, n, cap); else this.tube(X, Y, z0, X, Y, z1, r, side, r, n, cap); return;
    }
    if (side.tex === 'fabric' && thin >= 0.07 && long < 3.2) { this.cushion(x0, y0, z0, x1, y1, z1, top === side ? side : top, clamp(thin * 0.35, 0.02, 0.09), top === side ? clamp(Math.min(w, d) * 0.05, 0, 0.03) : 0); return; }
    if (thrift || thin < 0.035 || long < 0.14 || h > 2.4) { this.box(x0, y0, z0, x1, y1, z1, side, top); return; }
    this.block(x0, y0, z0, x1, y1, z1, side, top, clamp(thin * 0.12, 0.006, 0.022));
  }
}
