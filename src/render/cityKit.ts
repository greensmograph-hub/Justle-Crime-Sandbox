import { clip, type Pt } from '../world/city';
import type { Colliders } from '../game/physics';
import { MeshBuilder, type Paint } from './mesh';
import { Shape } from './shape';
import type { Waters } from './water';

/** A mesh builder that also takes free-form polygons, for ground cut by an avenue and buildings that are not boxes. */
export class CityBuilder extends MeshBuilder {
  /** Where the water under and around what is built here gets noted, to be drawn on its own. */
  water?: Waters;
  /** A flat convex polygon facing up, with its texture aligned to the world. */
  flat(poly: Pt[], y: number, m: Paint, shade = 1) {
    const k = m.scale || 4, n = upward(poly).map(([x, z], i) => { if (!i) this.pen(m); return this.vert(x, y, z, x / k, -z / k, shade); });
    for (let j = 2; j < n.length; j++) this.tri(n[0], n[j - 1], n[j]);
  }
  /** Upright walls around a convex polygon, with a lid. `repeat` gives texture repeats per wall from its length and height. */
  prism(poly: Pt[], y0: number, y1: number, m: Paint, lid: Paint | null = m, repeat = (w: number, h: number): [number, number] => [w / (m.scale || 4), h / (m.scale || 4)]) {
    const pts = upward(poly);
    pts.forEach(([x, z], j) => {
      const [a, b] = pts[(j + 1) % pts.length], dx = a - x, dz = b - z, w = Math.hypot(dx, dz);
      if (w > 0.01) this.quad([x, y0, z], [dx, 0, dz], [0, y1 - y0, 0], ...repeat(w, y1 - y0), m, 0.78 + 0.1 * (dx / w) - 0.08 * (dz / w));
    });
    if (lid) this.flat(poly, y1, lid);
  }
}
/** Winds a polygon so that it faces up. */
export function upward(poly: Pt[]): Pt[] {
  let a = 0; poly.forEach((p, i) => { const q = poly[(i + 1) % poly.length]; a += p[0] * q[1] - q[0] * p[1]; });
  return a > 0 ? [...poly].reverse() : poly;
}
export const ring = (x: number, z: number, r: number, n = 8): Pt[] => Array.from({ length: n }, (_, i) => { const a = ((i + 0.5) / n) * Math.PI * 2; return [x + Math.cos(a) * r, z + Math.sin(a) * r]; });
/** Collision for a convex polygon, as a few boxes across its longer side. */
export function polyWalls(walls: Colliders, poly: Pt[], y1: number, step = 2) {
  const xs = poly.map(p => p[0]), zs = poly.map(p => p[1]), x0 = Math.min(...xs), x1 = Math.max(...xs), z0 = Math.min(...zs), z1 = Math.max(...zs), byX = x1 - x0 > z1 - z0;
  const [lo, hi] = byX ? [x0, x1] : [z0, z1], n = Math.ceil((hi - lo) / step);
  for (let i = 0; i < n; i++) {
    const a = lo + ((hi - lo) * i) / n, b = lo + ((hi - lo) * (i + 1)) / n, s = byX ? clip(clip(poly, 1, 0, a), -1, 0, -b) : clip(clip(poly, 0, 1, a), 0, -1, -b);
    if (s.length > 2) walls.add(Math.min(...s.map(p => p[0])), Math.min(...s.map(p => p[1])), Math.max(...s.map(p => p[0])), Math.max(...s.map(p => p[1])), 0, y1);
  }
}

/** Which way each facing looks, as x and z. */
export const FACE = [[0, -1], [0, 1], [-1, 0], [1, 0]] as const;
export const flatPaint = (color: number, glow = 0): Paint => ({ tex: 'white', color, glow });
export const pickBy = <T,>(a: readonly T[], t = 0): T => a[Math.min(a.length - 1, Math.floor(t * a.length))];
/** A frame for something standing in the street: x to the right as you face it, z out of its front, y up from `y`. Its middle is at the origin. */
export function facing(m: MeshBuilder, x: number, z: number, face: 0 | 1 | 2 | 3, y: number, grounded = true, lite = false) { const [nx, nz] = FACE[face]; return new Shape(m, x, y, z, nz, -nx, nx, nz, 0, lite, grounded); }
