import * as THREE from 'three';
import { layer, type Layer } from './textures';

type V3 = readonly [number, number, number];
export interface Paint { tex: Layer; color?: number; glow?: number; tint?: number; scale?: number }

/** Collects textured quads into one compact indexed buffer. */
export class MeshBuilder {
  private pos: number[] = []; private uv: number[] = []; private col: number[] = []; private dat: number[] = []; private idx: number[] = [];
  /** A quad from corner p along e1 (right) and e2 (up); it faces e1 x e2. */
  quad(p: V3, e1: V3, e2: V3, uw: number, vh: number, m: Paint, shade = 1) {
    const n = this.pos.length / 3, c = m.color ?? 0xffffff;
    const r = ((c >> 16) & 255) * shade, g = ((c >> 8) & 255) * shade, b = (c & 255) * shade;
    this.pos.push(p[0], p[1], p[2], p[0] + e1[0], p[1] + e1[1], p[2] + e1[2], p[0] + e1[0] + e2[0], p[1] + e1[1] + e2[1], p[2] + e1[2] + e2[2], p[0] + e2[0], p[1] + e2[1], p[2] + e2[2]);
    this.uv.push(0, 0, uw, 0, uw, vh, 0, vh);
    for (let i = 0; i < 4; i++) { this.col.push(r, g, b); this.dat.push(layer(m.tex), (m.glow ?? 0) * 255, m.tint ?? 0); }
    this.idx.push(n, n + 1, n + 2, n, n + 2, n + 3);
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
  get triangles() { return this.idx.length / 3; }
  build(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry(), n = this.pos.length / 3;
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.setAttribute('color', new THREE.BufferAttribute(new Uint8Array(this.col), 3, true));
    g.setAttribute('aData', new THREE.BufferAttribute(new Uint8Array(this.dat), 3, false));
    g.setIndex(new THREE.BufferAttribute(n > 65535 ? new Uint32Array(this.idx) : new Uint16Array(this.idx), 1));
    g.computeBoundingSphere();
    return g;
  }
}
