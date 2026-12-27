import { Rng } from '../core/rng';
import type { Strip } from '../world/city';
import type { CityBuilder } from './cityKit';
import { Shape } from './shape';
import type { Paint } from './mesh';

const smooth = (u: number) => u * u * (3 - 2 * u);
const mix = (a: number, b: number, t: number) => a + (b - a) * t;

function hash(x: number, z: number) {
  let n = Math.imul(x, 0x1f123bb5) ^ Math.imul(z, 0x5f356495);
  n = Math.imul(n ^ n >>> 16, 0x7feb352d);
  n = Math.imul(n ^ n >>> 15, 0x846ca68b);
  return (n ^ n >>> 16) / 2147483648;
}

function noise(x: number, z: number) {
  const i = Math.floor(x), j = Math.floor(z), u = smooth(x - i), v = smooth(z - j);
  return mix(mix(hash(i, j), hash(i + 1, j), u), mix(hash(i, j + 1), hash(i + 1, j + 1), u), v);
}

// Evaluate only when building the mesh. All slopes use the same world-space field.
export function relief(x: number, z: number) {
  const a = noise(x / 24, z / 24), b = noise((x + z) / 18, (z - x) / 18), c = noise(x / 7, z / 7);
  return .79 * (a + .53 * b + .24 * c);
}

/** Vertex colours interpolate across a face. Ease the grass into the
 * surrounding sheet at the foot, with drier turf on exposed faces. */
export function turf(slope: number, exposure: number, edge: number, grass: number) {
  const dry = smooth(Math.min(1, Math.max(0, .85 * slope + .32 * exposure)));
  const fade = smooth(Math.min(1, edge));
  const channel = (shift: number, green: number, straw: number) =>
    Math.round(mix((grass >> shift) & 255, mix(green, straw, dry), fade));
  return (channel(16, 215, 202) << 16) | (channel(8, 227, 180) << 8) | channel(0, 179, 137);
}

// Include both edges of the house pad as grid lines so no triangle cuts across it.
function axis(lo: number, hi: number, pad: number, step: number) {
  const stops = pad ? [lo, lo + pad, hi - pad, hi] : [lo, hi];
  const out = [lo];
  for (let i = 1; i < stops.length; i++) {
    // Spend vertices across the curved banks. Across the level pad and
    // along the straight walls an eight-metre span is enough for fog.
    const span = pad && i === 2 ? 8 : step;
    const a = stops[i - 1], b = stops[i], n = Math.max(pad ? 2 : 3, Math.ceil((b - a) / span));
    for (let j = 1; j <= n; j++) out.push(mix(a, b, j / n));
  }
  return out;
}

const stone: Paint = { tex: 'brick', scale: 2.4, color: 0xbab3a3 };
const cap: Paint = { tex: 'panel', scale: 2, color: 0xede1ca };
const bank: Paint = { tex: 'grass', scale: 4, color: 0xd7d39c };
const setback = 3.2;

// A single continuous cross-section. The two caps and planting bed meet the
// masonry at shared edges. Use the terrain grid to subdivide the long faces.
function terrace(m: CityBuilder, b: Strip, xs: number[], zs: number[]) {
  const a = new Shape(m, 0, 0, 0, 1, 0, 0, 1, 0, false, false);
  const profile: [number, number, Paint][] = [
    [0, 0, stone], [0, .78, cap], [0, .91, cap], [.35, .91, stone], [.35, .8, bank],
    [2.85, .8, stone], [2.85, 1.52, cap], [2.85, 1.65, cap], [setback, 1.65, bank],
  ];
  for (const side of [0, 1, 2, 3]) {
    const axis = side < 2 ? xs : zs;
    const along = (i: number, d: number) => i === 0 ? axis[0] - setback + d :
      i === axis.length - 1 ? axis[i] + setback - d : axis[i];
    const point = (i: number, [d, y]: [number, number, Paint]) => {
      const t = along(i, d);
      return side === 0 ? [t, y, b.z1 - d] : side === 1 ? [t, y, b.z0 + d] :
        side === 2 ? [b.x0 + d, y, t] : [b.x1 - d, y, t];
    };
    for (let k = 1;k < axis.length;k++) {
      const [i, j] = side === 0 || side === 2 ? [k - 1, k] : [k, k - 1];
      for (let n = 1;n < profile.length;n++) {
        const p = profile[n - 1], q = profile[n];
        a.quad(point(i, p), point(j, p), point(j, q), point(i, q), p[2]);
      }
    }
  }
}

export function surface(m: CityBuilder, seed: number, bounds: Strip, h: number, inset = 0, town = false) {
  const cut = town ? setback : 0, base = town ? 1.65 : 0, pad = inset - cut;
  const s = { x0: bounds.x0 + cut, x1: bounds.x1 - cut, z0: bounds.z0 + cut, z1: bounds.z1 - cut };
  const rng = new Rng(seed ^ 0x57e8221);
  const ox = rng.range(-5000, 5000), oz = rng.range(-5000, 5000);
  const step = town ? 3.5 : 5.4;
  const xs = axis(s.x0, s.x1, pad, step), zs = axis(s.z0, s.z1, pad, step);
  const nx = xs.length - 1, nz = zs.length - 1;
  if (town) terrace(m, bounds, xs, zs);
  const heights = xs.map((x, i) => zs.map((z, j) => {
    if (!i || !j || i === nx || j === nz) return base;
    const n = relief(x + ox, z + oz);
    if (pad) {
      const dx = Math.min(1, Math.min(x - s.x0, s.x1 - x) / pad);
      const dz = Math.min(1, Math.min(z - s.z0, s.z1 - z) / pad);
      // Ease both axes into the flat pad. Broaden the toe at outer corners.
      const a = mix(dx, smooth(dx), .8), b = mix(dz, smooth(dz), .8);
      const u = a * b * (1 + (1 - a) * (1 - b));
      return base + (h - base) * Math.min(1, Math.max(.01, u + .54 * n * u * (1 - u)));
    }
    const u = 2 * i / nx - 1, v = 2 * j / nz - 1;
    const dome = Math.pow((1 - u * u) * (1 - v * v), .83);
    return h * Math.max(.08, Math.min(1, dome * (.79 + .33 * n) + .23 * n * (1 - dome)));
  }));
  const grades = xs.map((x, i) => zs.map((z, j) => {
    const l = Math.max(0, i - 1), r = Math.min(nx, i + 1), t = Math.max(0, j - 1), b = Math.min(nz, j + 1);
    const dx = (heights[r][j] - heights[l][j]) / (xs[r] - xs[l]);
    const dz = (heights[i][b] - heights[i][t]) / (zs[b] - zs[t]);
    const slope = Math.hypot(dx, dz);
    return { slope, shade: Math.max(.44, Math.min(1.1, (.98 + .21 * dx + .14 * dz) / Math.hypot(1, .57 * slope))) };
  }));
  // Pick the diagonal through the inside vertex at each exposed corner.
  const flip = (i: number, j: number) => i === 0 && j === 0 || i === nx - 1 && j === nz - 1;
  const ids = xs.map((x, i) => zs.map((z, j) => {
    const { slope, shade } = grades[i][j];
    m.pen({ tex: 'grass', color: turf(slope, relief(x * .55 + ox, z * .55 + oz), 1, 0xffffff) });
    return m.vert(x, heights[i][j], z, x / 5, -z / 5, shade);
  }));
  for (let i = 0;i < nx;i++) for (let j = 0;j < nz;j++) {
    const a = ids[i][j], b = ids[i][j + 1], c = ids[i + 1][j + 1], d = ids[i + 1][j];
    if (flip(i, j)) { m.tri(a, b, c); m.tri(a, c, d); }
    else { m.tri(a, b, d); m.tri(d, b, c); }
  }
  // Barycentric interpolation on the actual faces, including the pad boundary.
  return (x: number, z: number) => {
    const edge = Math.min(x - bounds.x0, bounds.x1 - x, z - bounds.z0, bounds.z1 - z);
    if (edge < cut) return edge < .35 ? .91 : edge < 2.85 ? .8 : base;
    const i = Math.max(0, xs.findIndex(a=>a >= x) - 1), j = Math.max(0, zs.findIndex(a=>a >= z) - 1);
    const u = (x - xs[i]) / (xs[i + 1] - xs[i]), v = (z - zs[j]) / (zs[j + 1] - zs[j]);
    const a = heights[i][j], b = heights[i][j + 1], c = heights[i + 1][j + 1], d = heights[i + 1][j];
    if (flip(i, j)) return u < v ? a * (1 - v) + b * (v - u) + c * u : a * (1 - u) + d * (u - v) + c * v;
    return u + v < 1 ? a * (1 - u - v) + b * v + d * u : c * (u + v - 1) + b * (1 - u) + d * (1 - v);
  };
}
