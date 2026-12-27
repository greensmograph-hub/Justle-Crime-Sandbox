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
