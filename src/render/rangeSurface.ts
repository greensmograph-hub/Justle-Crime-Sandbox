import { Rng } from '../core/rng';
import type { Strip } from '../world/city';
import type { CityBuilder } from './cityKit';
import { relief } from './hillSurface';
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
export function rangeSurface(seed: number, parts: Strip[], batch: (s: Strip) => Batch) {
  const cells = new Map<number, { i: number; j: number; parts: Strip[] }>();
  for (const s of parts) {
    for (let i = Math.floor(s.x0 / STEP); i < s.x1 / STEP; i++) for (let j = Math.floor(s.z0 / STEP); j < s.z1 / STEP; j++) {
      const k = key(i, j), cell = cells.get(k);
      if (cell) cell.parts.push(s);
      else cells.set(k, { i, j, parts: [s] });
    }
  }
  for (const [k, c] of cells) if (!covered(c.i * STEP, c.j * STEP, c.parts)) cells.delete(k);

  // Distance from the exposed perimeter, in grid steps. Soften the corners
  // of the distance field before shaping a single long, undulating slope.
  const points = new Map<number, number>();
  for (const [k] of cells) if (cells.has(k - 1) && cells.has(k - STRIDE) && cells.has(k - (STRIDE + 1))) points.set(k, 1);
  for (let layer = 1; layer < 9; layer++) {
    for (const [k, v] of points) if (v === layer && neighbours.every(d => (points.get(k + d) ?? 0) >= layer)) points.set(k, v + 1);
  }
  for (let pass = 0; pass < 3; pass++) {
    const prior = new Map(points);
    for (const [k, v] of prior) {
      const near = (d: number) => prior.get(k + d) ?? 0;
      points.set(k, (v * 2 + near(1) + near(-1) + near(STRIDE) + near(-STRIDE)) / 6);
    }
  }
  const rng = new Rng(seed ^ 0x57e8221), ox = rng.range(-5000, 5000), oz = rng.range(-5000, 5000);
  const y = (k: number) => points.get(k) ?? 0;
  for (const [k, depth] of points) {
    const i = Math.round(k / STRIDE), j = k - i * STRIDE, x = ox + i * STEP, z = oz + j * STEP;
    const broad = relief(x * .34, z * .34), detail = relief(x, z);
    // Vary the width of the shoulder over tens of metres. Both the toe
    // and crest ease into the surrounding grade.
    const u = Math.min(1, depth / (8.3 + 1.4 * relief(z * .5, x * .5)));
    const grade = Math.sin(u * Math.PI / 2) * (.68 + .32 * u);
    points.set(k, Math.min(26, grade * (18 + 8 * broad + 3.6 * detail)));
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
    mesh.pen({ tex: 'grass', color: slope > .76 ? 0xbeb78d : 0xdbe2b4 });
    const id = mesh.vert(i * STEP, y(t), j * STEP, i, -j, Math.max(.42, Math.min(1.1, (.95 + .27 * dx + .16 * dz) / Math.hypot(1, .65 * slope))));
    ids.set(t, id);
    return id;
  }
  const flip = (k: number) => y(k) + y(k + STRIDE + 1) > y(k + 1) + y(k + STRIDE);
  for (const [k, { i, j }] of cells) {
    if (!(y(k) || y(k + 1) || y(k + STRIDE) || y(k + STRIDE + 1))) continue;
    const x = i * STEP, z = j * STEP;
    const { full, lite } = batch({ x0: x, z0: z, x1: x + STEP, z1: z + STEP });
    const slope = Math.hypot(y(k + STRIDE) - y(k - STRIDE), y(k + 1) - y(k - 1)) / (2 * STEP);
    const ledge = slope > .7 && y(k) > 2 && y(k) < 24 && relief(x + ox, z + oz) > .33 && rng.chance(.46);
    const r = ledge ? rng.range(1.15, 2.5) : 0;
    for (const mesh of [full, lite]) {
      const a = vertex(mesh, i, j), b = vertex(mesh, i, j + 1), c = vertex(mesh, i + 1, j + 1), d = vertex(mesh, i + 1, j);
      if (flip(k)) { mesh.tri(a, b, c); mesh.tri(a, c, d); }
      else { mesh.tri(a, b, d); mesh.tri(d, b, c); }
      if (ledge) {
        const rock = new Shape(mesh, x, 0, z, 1, 0, 0, 1, 0, false, false).at(0, 0, 0, r * 3);
        const face = rock.tex('panel', 0x968977, 3);
        rock.lathe(0, 0, [[r, 0], [r * .82, y(k) + .12], [r * .45, y(k) + r * .36], [0, y(k) + r * .42]], face, 6);
        rock.lathe(r * .77, .22, [[r * .63, 0], [r * .54, y(k) * .77], [0, y(k) + .23]], face, 5);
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
