import * as THREE from 'three';
import { layer, type Layer } from './textures';

type V3 = readonly [number, number, number];
export interface Paint { tex: Layer; color?: number; glow?: number; tint?: number; scale?: number }

const grow = <T extends Float32Array | Uint8Array | Uint32Array>(a: T, need: number): T => {
  if (need <= a.length) return a;
  const b = new (a.constructor as new (n: number) => T)(Math.max(need, a.length * 2)); b.set(a as never); return b;
};
/** How bright a surface is by the way it faces: every shape in the game shares this one light. Expects a unit direction. */
export const shadeOf = (x: number, y: number, z: number) => x * x * (x > 0 ? 0.82 : 0.64) + z * z * (z > 0 ? 0.9 : 0.72) + y * y * (y > 0 ? 1 : 0.45);

/** Collects textured quads into one compact indexed buffer. For rounded and bevelled forms, wrap it in a `Shape`. */
export class MeshBuilder {
  /** Set on a builder that is run only for the walls and windows it registers along the way: it counts corners and keeps nothing. */
  dry = false;
  private pos = new Float32Array(3072); private uv = new Float32Array(2048); private col = new Uint8Array(3072); private dat = new Uint8Array(3072); private idx = new Uint32Array(2048);
  private nv = 0; private ni = 0; private r = 255; private g = 255; private b = 255; private l = 0; private w = 0; private t = 0;
  /** Sets the surface for the corners that follow. */
  pen(m: Paint) { const c = m.color ?? 0xffffff; this.r = (c >> 16) & 255; this.g = (c >> 8) & 255; this.b = c & 255; this.l = layer(m.tex); this.w = (m.glow ?? 0) * 255; this.t = m.tint ?? 0; }
  /** How many corners there are so far, which is the number the next one gets. */
  get verts() { return this.nv; }
  /** Adds one corner in the current surface and returns its number. */
  vert(x: number, y: number, z: number, u: number, v: number, shade: number): number {
    if (this.dry) return this.nv++;
    const n = this.nv++, i = n * 3, j = n * 2;
    if (i + 3 > this.pos.length) { this.pos = grow(this.pos, i + 3); this.col = grow(this.col, i + 3); this.dat = grow(this.dat, i + 3); this.uv = grow(this.uv, j + 2); }
    const { pos, uv, col, dat } = this, r = this.r * shade, g = this.g * shade, b = this.b * shade;
    pos[i] = x; pos[i + 1] = y; pos[i + 2] = z; uv[j] = u; uv[j + 1] = v;
    col[i] = r > 255 ? 255 : r; col[i + 1] = g > 255 ? 255 : g; col[i + 2] = b > 255 ? 255 : b; dat[i] = this.l; dat[i + 1] = this.w; dat[i + 2] = this.t;
    return n;
  }
  tri(a: number, b: number, c: number) { if (this.dry) return; const i = this.ni; if (i + 3 > this.idx.length) this.idx = grow(this.idx, i + 3); this.idx[i] = a; this.idx[i + 1] = b; this.idx[i + 2] = c; this.ni = i + 3; }
  /** A quad from corner p along e1 (right) and e2 (up); it faces e1 x e2. `v0` starts the texture part way up, for a piece of a taller wall. */
  quad(p: V3, e1: V3, e2: V3, uw: number, vh: number, m: Paint, shade = 1, v0 = 0) {
    const [x, y, z] = p, [ax, ay, az] = e1, [bx, by, bz] = e2; this.pen(m);
    const n = this.vert(x, y, z, 0, v0, shade); this.vert(x + ax, y + ay, z + az, uw, v0, shade); this.vert(x + ax + bx, y + ay + by, z + az + bz, uw, v0 + vh, shade); this.vert(x + bx, y + by, z + bz, 0, v0 + vh, shade);
    this.tri(n, n + 1, n + 2); this.tri(n, n + 2, n + 3);
  }
  /** Axis-aligned box. Texture repeats every `scale` metres, or once per face when scale is 0. */
  box(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, side: Paint, top: Paint = side, front: Paint = side) {
    const w = x1 - x0, h = y1 - y0, d = z1 - z0, r = (v: number, m: Paint) => (m.scale ? v / m.scale : 1);
    this.quad([x1, y0, z0], [-w, 0, 0], [0, h, 0], r(w, front), r(h, front), front, 0.72);
    this.quad([x0, y0, z1], [w, 0, 0], [0, h, 0], r(w, side), r(h, side), side, 0.9);
    this.quad([x0, y0, z0], [0, 0, d], [0, h, 0], r(d, side), r(h, side), side, 0.64);
    this.quad([x1, y0, z1], [0, 0, -d], [0, h, 0], r(d, side), r(h, side), side, 0.82);
    this.quad([x0, y1, z1], [w, 0, 0], [0, 0, -d], r(w, top), r(d, top), top, 1);
    if (y0 > 0.3) this.quad([x0, y0, z0], [w, 0, 0], [0, 0, d], r(w, side), r(d, side), side, 0.45);
  }
  /** Shrinks or grows everything drawn so far about the origin. */
  resize(k: number) { for (let i = 0; i < this.nv * 3; i++) this.pos[i] *= k; }
  /** Moves the corners added since corner number `from` (see `verts`). */
  shift(from: number, x: number, y: number, z: number) { for (let i = from * 3; i < this.nv * 3; i += 3) { this.pos[i] += x; this.pos[i + 1] += y; this.pos[i + 2] += z; } }
  /** Stretches the corners added since corner number `from` upwards from y = 0. */
  stretch(from: number, k: number) { for (let i = from * 3 + 1; i < this.nv * 3; i += 3) this.pos[i] *= k; }
  /** A place to crop from. */
  get mark() { return this.ni; }
  /** Cuts off whatever was drawn since a mark on the far side of an upright plane: what stays has a * x + b * z <= c. */
  crop(from: number, a: number, b: number, c: number) {
    const old = this.idx.slice(from, this.ni), off = (n: number) => c - a * this.pos[n * 3] - b * this.pos[n * 3 + 2]; this.ni = from;
    for (let i = 0; i < old.length; i += 3) {
      const t = [old[i], old[i + 1], old[i + 2]], d = t.map(off); if (d[0] >= 0 && d[1] >= 0 && d[2] >= 0) { this.tri(t[0], t[1], t[2]); continue; }
      const kept: number[] = [];
      for (let k = 0; k < 3; k++) { const n = (k + 1) % 3; if (d[k] >= 0) kept.push(t[k]); if (d[k] >= 0 !== d[n] >= 0) kept.push(this.between(t[k], t[n], d[k] / (d[k] - d[n]))); }
      for (let k = 2; k < kept.length; k++) this.tri(kept[0], kept[k - 1], kept[k]);
    }
  }
  /** Cuts an upright-sided hole through whatever was drawn since a mark. */
  carve(from: number, x0: number, y0: number, z0: number, x1: number, y1: number, z1: number) {
    const sides: [axis: number, at: number, dir: number][] = [[0, x0, 1], [0, x1, -1], [1, y0, 1], [1, y1, -1], [2, z0, 1], [2, z1, -1]], old = this.idx.slice(from, this.ni), lo = [x0, y0, z0], hi = [x1, y1, z1]; this.ni = from;
    for (let i = 0; i < old.length; i += 3) {
      const t = [old[i], old[i + 1], old[i + 2]], at = (n: number, k: number) => this.pos[n * 3 + k];
      if (lo.some((v, k) => t.every(n => at(n, k) <= v + 1e-4)) || hi.some((v, k) => t.every(n => at(n, k) >= v - 1e-4))) { this.tri(t[0], t[1], t[2]); continue; }
      // Whatever lies outside one side of the hole is kept, and the rest goes on to the next side.
      let rest = t; for (const [axis, v, dir] of sides) { const out: number[] = [], into: number[] = []; rest.forEach((p, k) => { const q = rest[(k + 1) % rest.length], a = (at(p, axis) - v) * dir, b = (at(q, axis) - v) * dir; (a >= 0 ? into : out).push(p); if (a >= 0 !== b >= 0) { const n = this.between(p, q, a / (a - b)); into.push(n); out.push(n); } }); for (let k = 2; k < out.length; k++) this.tri(out[0], out[k - 1], out[k]); rest = into; if (rest.length < 3) break; }
    }
  }
  /**
   * Paint let into a level surface drawn since a mark: that part of the surface is cut out and the paint laid in its place.
   * Two surfaces a centimetre or two apart flicker from a distance, because the corners snap to the pixels.
   */
  inlay(from: number, x0: number, z0: number, x1: number, z1: number, y: number, p: Paint) {
    this.carve(from, x0, y - 0.005, z0, x1, y + 0.005, z1); this.quad([x0, y, z1], [x1 - x0, 0, 0], [0, 0, z0 - z1], 1, 1, p);
  }
  /** A new corner part of the way from one to another. */
  private between(p: number, q: number, t: number): number {
    const mix = (a: ArrayLike<number>, w: number, k: number) => a[p * w + k] + (a[q * w + k] - a[p * w + k]) * t, n = this.vert(mix(this.pos, 3, 0), mix(this.pos, 3, 1), mix(this.pos, 3, 2), mix(this.uv, 2, 0), mix(this.uv, 2, 1), 1);
    for (let k = 0; k < 3; k++) { this.col[n * 3 + k] = mix(this.col, 3, k); this.dat[n * 3 + k] = this.dat[p * 3 + k]; } return n;
  }
  get triangles() { return this.ni / 3; }
  build(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry(), n = this.nv;
    g.setAttribute('position', new THREE.BufferAttribute(this.pos.slice(0, n * 3), 3));
    g.setAttribute('uv', new THREE.BufferAttribute(this.uv.slice(0, n * 2), 2));
    g.setAttribute('color', new THREE.BufferAttribute(this.col.slice(0, n * 3), 3, true));
    g.setAttribute('aData', new THREE.BufferAttribute(this.dat.slice(0, n * 3), 3, false));
    g.setIndex(new THREE.BufferAttribute(n > 65535 ? this.idx.slice(0, this.ni) : new Uint16Array(this.idx.subarray(0, this.ni)), 1));
    g.computeBoundingSphere();
    return g;
  }
}
