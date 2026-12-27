import { Rng } from '../core/rng';
import type { Strip } from '../world/city';
import type { CityBuilder } from './cityKit';
import { relief, turf } from './hillSurface';
import { Shape } from './shape';

// Rasterise the union, not each old mound. A cell crossing a seam must be
// completely covered, including narrow gaps between roads, river and rail.
const STEP = 5;
const STRIDE = 8192;
const key = (i: number, j: number) => i * STRIDE + j;
const neighbours = [1, -1, STRIDE, -STRIDE];
function covered(x: number, z: number, parts: Strip[]) {
  const right = x + STEP, end = z + STEP;
  if (parts.some(s => s.x0 <= x && s.x1 >= right && s.z0 <= z && s.z1 >= end)) return true;
  if (parts.length < 2) return false;
  const sorted = parts.sort((a, b) => a.z0 - b.z0);
  // Check every interval where the cross-section can lose coverage.
  for (const left of [x, ...parts.map(s => s.x1).filter(u => u > x && u < right)]) {
    let edge = z;
    for (const s of sorted) if (s.x0 <= left && left < s.x1 && s.z0 <= edge) edge = Math.max(edge, s.z1);
    if (edge < end) return false;
  }
  return true;
}

type Batch = { full: CityBuilder; lite: CityBuilder };
export function rangeSurface(seed: number, parts: Strip[], batch: (s: Strip) => Batch, grass = 0xffffff) {
  const cells = new Map<number, { i: number; j: number; parts: Strip[] }>();
  for (const s of parts) {
    for (let i = Math.floor(s.x0 / STEP); i < s.x1 / STEP; i++) for (let j = Math.floor(s.z0 / STEP); j < s.z1 / STEP; j++) {
      const k = key(i, j), cell = cells.get(k);
      if (cell) cell.parts.push(s);
      else cells.set(k, { i, j, parts: [s] });
    }
  }
  for (const [k, c] of cells) if (!covered(c.i * STEP, c.j * STEP, c.parts)) cells.delete(k);

  // Erode the perimeter inward, then diffuse height between neighbours.
  // Only interior vertices rise. The fixed boundary includes rail and river cuts.
  const points = new Map<number, number>();
  for (const k of cells.keys()) {
    if (cells.has(k - 1) && cells.has(k - STRIDE) && cells.has(k - STRIDE - 1)) points.set(k, 1);
  }
  for (let layer = 1; layer < 9; layer++) {
    for (const [k, v] of points) {
      if (v === layer && neighbours.every(d => (points.get(k + d) ?? 0) >= layer)) points.set(k, v + 1);
    }
  }
  const rng = new Rng(seed ^ 0x57e8221), ox = rng.range(-5000, 5000), oz = rng.range(-5000, 5000);
  const y = (k: number) => points.get(k) ?? 0;
  for (const [k, depth] of points) {
    const i = Math.round(k / STRIDE), j = k - i * STRIDE;
    const x = ox + i * STEP, z = oz + j * STEP;
    // Long swells set the skyline. A second, rotated field varies the run
    // of the slope, so neighbouring spurs do not all crest at the same depth.
    const broad = relief(x * .32, z * .32);
    const run = 8 + 2.1 * relief((x + z) * .25, (z - x) * .25);
    const u = Math.min(1, depth / run);
    const grade = u * u * (3 - 2 * u);
    points.set(k, Math.min(26, grade * (20 + 8.5 * broad + 2 * relief(x * .72, z * .72))));
  }
  // Average elevations, not just distance to the outline. Soften the grid
  // and let the slope flatten gradually into the fully level valley floor.
  const next = new Float32Array(points.size);
  for (let pass = 0; pass < 4; pass++) {
    let n = 0;
    for (const [k, v] of points) {
      next[n++] = (v * 3 + y(k - 1) + y(k + 1) + y(k - STRIDE) + y(k + STRIDE)) / 7;
    }
    n = 0;
    for (const k of points.keys()) points.set(k, next[n++]);
  }

  // Share indexed corners within each chunk. Adjacent batches fetch the
  // same elevations and normals even when they use different tree detail.
  const indices = new Map<CityBuilder, Map<number, number>>();
  function vertex(mesh: CityBuilder, i: number, j: number) {
    let ids = indices.get(mesh);
    if (!ids) { ids = new Map(); indices.set(mesh, ids); }
    const t = key(i, j), old = ids.get(t);
    if (old !== undefined) return old;
    const dx = (y(t + STRIDE) - y(t - STRIDE)) / (2 * STEP), dz = (y(t + 1) - y(t - 1)) / (2 * STEP);
    const slope = Math.hypot(dx, dz);
    const exposure = relief(ox + i * 2.5, oz + j * 2.5);
    mesh.pen({ tex: 'grass', color: turf(slope, exposure, y(t) / 4, grass) });
    const id = mesh.vert(i * STEP, y(t), j * STEP, i, -j, y(t) ? Math.max(.42, Math.min(1.1, (.98 + .27 * dx + .16 * dz) / Math.hypot(1, .65 * slope))) : 1);
    ids.set(t, id);
    return id;
  }
  const flip = (k: number) => y(k) + y(k + STRIDE + 1) > y(k + 1) + y(k + STRIDE);
  for (const [k, { i, j }] of cells) {
    if (!(y(k) || y(k + 1) || y(k + STRIDE) || y(k + STRIDE + 1))) continue;
    const x = i * STEP, z = j * STEP;
    const { full, lite } = batch({ x0: x, z0: z, x1: x + STEP, z1: z + STEP });
    const slope = Math.hypot(y(k + STRIDE) - y(k - STRIDE), y(k + 1) - y(k - 1)) / (2 * STEP);
    // Anchor ledges by coordinate so a separate patch cannot shift them.
    const ledge = slope > .57 && y(k) > 2 && y(k) < 24 && relief(x + ox, z + oz) > .38
      ? new Rng(seed ^ Math.imul(k, 0x45d9f3b)) : null;
    const r = ledge?.chance(.27) ? ledge.range(1.15, 2.5) : 0;
    for (const mesh of [full, lite]) {
      const a = vertex(mesh, i, j), b = vertex(mesh, i, j + 1), c = vertex(mesh, i + 1, j + 1), d = vertex(mesh, i + 1, j);
      if (flip(k)) { mesh.tri(a, b, c); mesh.tri(a, c, d); }
      else { mesh.tri(a, b, d); mesh.tri(d, b, c); }
      if (r) {
        // Run each outcrop along the contour, breaking its downhill face
        // into a main slab and a shorter, offset shelf.
        const dx = y(k + STRIDE) - y(k - STRIDE), dz = y(k + 1) - y(k - 1);
        const angle = Math.atan2(dx, dz);
        const rock = new Shape(mesh, x, 0, z, 1, 0, 0, 1, 0, false, false).at(0, 0, 0, angle);
        const face = rock.tex('panel', 0x968977, 3);
        rock.lathe(0, 0, [[r, 0], [r * .82, y(k) + .12], [r * .45, y(k) + r * .36], [0, y(k) + r * .42]], face, 6, 1.45, .85);
        rock.lathe(r * .85, -r * .53, [[r * .63, 0], [r * .54, y(k) - .7], [0, y(k) - .46]], face, 5, 1.35, .86);
      }
    }
  }
  return (x: number, z: number) => {
    const i = Math.floor(x / STEP), j = Math.floor(z / STEP), k = key(i, j);
    const u = x / STEP - i, v = z / STEP - j, a = y(k), b = y(k + 1), c = y(k + STRIDE + 1), d = y(k + STRIDE);
    if (flip(k)) return u < v ? a * (1 - v) + b * (v - u) + c * u : a * (1 - u) + d * (u - v) + c * v;
    return u + v < 1 ? a * (1 - u - v) + b * v + d * u : c * (u + v - 1) + b * (1 - u) + d * (1 - v);
  };
}
