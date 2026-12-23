import type * as THREE from 'three';
import { shopFixtures } from '../interiors/rooms/shopfront';
import { MeshBuilder } from '../render/mesh';
import { lotFrame, shopDepth, shopSpan, streetShop, type Lot } from '../world/city';

/**
 * What is actually drawn in a room, for setting things down on it. Collision boxes won't do for that: a chair's box
 * reaches the top of its back, so anything laid on the box hangs in the air over the seat.
 */
const CELL = 0.5, FLAT = 0.006;
const key = (i: number, j: number) => i * 100003 + j;

export class Surfaces {
  private grid = new Map<number, number[]>();
  /** Nine numbers to a triangle. */
  private tris: number[] = [];
  private up: boolean[] = [];

  add(g: THREE.BufferGeometry) {
    const p = g.getAttribute('position').array, idx = g.index!.array;
    for (let i = 0; i < idx.length; i += 3) {
      const [a, b, c] = [idx[i] * 3, idx[i + 1] * 3, idx[i + 2] * 3], n = this.up.length;
      const ax = p[a], ay = p[a + 1], az = p[a + 2], bx = p[b], by = p[b + 1], bz = p[b + 2], cx = p[c], cy = p[c + 1], cz = p[c + 2];
      this.tris.push(ax, ay, az, bx, by, bz, cx, cy, cz);
      this.up.push(Math.max(ay, by, cy) - Math.min(ay, by, cy) < FLAT && (bz - az) * (cx - ax) - (bx - ax) * (cz - az) > 1e-9);
      for (let u = Math.floor(Math.min(ax, bx, cx) / CELL); u <= Math.floor(Math.max(ax, bx, cx) / CELL); u++) for (let v = Math.floor(Math.min(az, bz, cz) / CELL); v <= Math.floor(Math.max(az, bz, cz) / CELL); v++) {
        const list = this.grid.get(key(u, v)); if (list) list.push(n); else this.grid.set(key(u, v), [n]);
      }
    }
  }

  /** The heights of everything flat and facing up under a point, highest first, between two heights. */
  tops(x: number, z: number, low: number, high: number): number[] {
    const out: number[] = [], t = this.tris;
    for (const n of this.grid.get(key(Math.floor(x / CELL), Math.floor(z / CELL))) ?? []) {
      const o = n * 9, y = t[o + 1]; if (!this.up[n] || y < low || y > high) continue;
      const side = (i: number, j: number) => (t[o + j] - t[o + i]) * (z - t[o + i + 2]) - (t[o + j + 2] - t[o + i + 2]) * (x - t[o + i]);
      const a = side(0, 3), b = side(3, 6), c = side(6, 0);
      if ((a <= 1e-9 && b <= 1e-9 && c <= 1e-9) || (a >= -1e-9 && b >= -1e-9 && c >= -1e-9)) out.push(y);
    }
    return out.sort((p, q) => q - p);
  }

  /**
   * Whether a thing this big can sit at this height: the surface is under the whole of it, so it hangs over no edge, and
   * nothing drawn pokes into the room it takes up. `hx` and `hz` are half its size across and back.
   */
  rests(x: number, y: number, z: number, hx: number, hz: number, tall: number): boolean {
    for (const dx of [-hx, 0, hx]) for (const dz of [-hz, 0, hz]) if (!this.tops(x + dx, z + dz, y - FLAT, y + FLAT).length) return false;
    const t = this.tris;
    for (let u = Math.floor((x - hx) / CELL); u <= Math.floor((x + hx) / CELL); u++) for (let v = Math.floor((z - hz) / CELL); v <= Math.floor((z + hz) / CELL); v++) for (const n of this.grid.get(key(u, v)) ?? []) {
      const o = n * 9, over = (k: number, lo: number, hi: number) => Math.max(t[o + k], t[o + k + 3], t[o + k + 6]) > lo && Math.min(t[o + k], t[o + k + 3], t[o + k + 6]) < hi;
      if (over(1, y + FLAT, y + tall) && over(0, x - hx, x + hx) && over(2, z - hz, z + hz)) return false;
    }
    return true;
  }
}

/** The floor and fixed fittings of a shop on the street, which are drawn with the street and not with its rooms. */
export function streetShopMesh(l: Lot, y: number): THREE.BufferGeometry | null {
  if (!streetShop(l) || !l.biz || l.biz === 'home') return null;
  const m = new MeshBuilder(), f = lotFrame(l), [a, b] = shopSpan(l), D = shopDepth(l), paint = { tex: 'white' as const, color: 0xffffff, glow: 1 };
  const [fx, fz] = f.at(a, 0); m.quad([fx, y + 0.02, fz], [f.rx * (b - a), 0, f.rz * (b - a)], [f.nx * D, 0, f.nz * D], 1, 1, paint);
  shopFixtures(l, {
    box: (u0, v0, u1, v1, y0, y1) => { const [x0, z0] = f.at(a + u0, v0), [x1, z1] = f.at(a + u1, v1); m.box(Math.min(x0, x1), y + y0, Math.min(z0, z1), Math.max(x0, x1), y + y1, Math.max(z0, z1), paint); },
    face: (ua, va, ub, vb, y0, y1) => { const [x0, z0] = f.at(a + ua, va), [x1, z1] = f.at(a + ub, vb); m.quad([x0, y + y0, z0], [x1 - x0, 0, z1 - z0], [0, y1 - y0, 0], 1, 1, paint); },
  });
  return m.build();
}
