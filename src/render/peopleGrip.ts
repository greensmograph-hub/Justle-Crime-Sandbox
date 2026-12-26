import { handFrame } from './peopleMotion';
import { BODY, FIXED, LODS, bone } from './peopleBody';

/**
 * Closing a hand on a handle. One bone for all four fingers cannot wrap a handle that lies slanted across the palm: some
 * fingers go through it and others stand off. So while somebody holds a tool, their fingers and thumb are laid round it point
 * by point, in their own copy of the body's shape, and the finger bones move with the hand (see solve). Nobody else is touched.
 */
const SIDES = ['R', 'L'] as const;
/** Half the thickness of a finger, how far the thumb may stand off the handle, and as far round as a finger goes, in radians. */
const FLESH = 0.009, THUMB = 0.012, MOST = 4.2;
/** The vertices of each hand, right then left, fingers, thumb and palm. */
export const HAND_VERTS = SIDES.map(s => {
  const own = [bone(`hand${s}`), bone(`fing${s}`), bone(`tip${s}`)], out: number[] = [];
  for (let v = 0; v < BODY; v++) { let w = 0; for (let k = 0; k < 4; k++) if (own.includes(FIXED.bones[v * 4 + k])) w += FIXED.weights[v * 4 + k]; if (w > 127) out.push(v); }
  return out;
});
/** How much of each vertex follows the finger bones, 0 to 1. */
const curled = (v: number, s: 'R' | 'L') => { const own = [bone(`fing${s}`), bone(`tip${s}`)]; let w = 0; for (let k = 0; k < 4; k++) if (own.includes(FIXED.bones[v * 4 + k])) w += FIXED.weights[v * 4 + k]; return w / 255; };
const FACES = (() => { const near = new Set(HAND_VERTS.flat()), f = LODS[0], out: number[] = []; for (let i = 0; i < f.length; i += 3) if (near.has(f[i]) || near.has(f[i + 1]) || near.has(f[i + 2])) out.push(f[i], f[i + 1], f[i + 2]); return out; })();

/**
 * For each of `HAND_VERTS[side]`, the finger it is part of on the joints `J` and the open shape `open`: 0 to 3 from the index
 * to the little finger, or -1 for the thumb and palm.
 */
export function fingersOf(open: Float32Array, J: Float32Array, side: 0 | 1) {
  const { h, e, span } = handFrame(J, side);
  return HAND_VERTS[side].map(v => { if (curled(v, SIDES[side]) <= 0.02) return -1; const y = [0, 1, 2].reduce((n, j) => n + (open[v * 4 + j] - h[j]) * e[j], 0) / span; return y > 0.6 ? 0 : y > -0.2 ? 1 : y > -0.85 ? 2 : 3; });
}
const smooth = (a: number, b: number, x: number) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

/** What to close one hand on: the handle's radius and slant across the palm, and how far the hand has closed (0 to 1). */
export interface Hold { r: number; slant: number; k: number }

/**
 * Moves the points of one hand in `shape` (four numbers a vertex, in the body's own unscaled space) from where `open` has
 * them to round the handle. `J` holds the person's joints at rest.
 */
function close(shape: Float32Array, open: Float32Array, J: Float32Array, side: 0 | 1, hold: Hold) {
  const verts = HAND_VERTS[side], { h, f, e, p, out: F, span } = handFrame(J, side);
  // Every vertex of the hand: toward the knuckles, toward the thumb, and out of the palm, from the wrist.
  const local = verts.map(v => { const d = [0, 1, 2].map(j => open[v * 4 + j] - h[j]), dot = (a: number[]) => d[0] * a[0] + d[1] * a[1] + d[2] * a[2]; return [dot(f), dot(e), dot(p)]; });
  // Which finger each belongs to, and where its knuckle and end are.
  const which = fingersOf(open, J, side);
  const fingers = [0, 1, 2, 3].map(n => {
    const own = local.filter((_, i) => which[i] === n).sort((a, b) => b[0] - a[0]).slice(0, 3), mean = (j: number) => own.reduce((t, q) => t + q[j], 0) / (own.length || 1);
    const base = [F * [1.06, 1.07, 1, 0.94][n], span * [1, 0.33, -0.33, -1][n]], to = [mean(0) - base[0], mean(1) - base[1]], long = Math.hypot(to[0], to[1]) || 1;
    return { base, d: [to[0] / long, to[1] / long], long, sag: mean(2) };
  });
  // The handle runs through (Fc, 0, 0.026), along (sin, cos) of the slant. q is the way across it toward the finger ends.
  const sn = Math.sin(hold.slant), cs = Math.cos(hold.slant), Fc = F - 0.008, R = hold.r, around = R + FLESH;
  const u = (x: number, y: number) => (x - Fc) * sn + y * cs, q = (x: number, y: number) => (x - Fc) * cs - y * sn;
  verts.forEach((v, i) => {
    const [x, y, z] = local[i], n = which[i]; let U = u(x, y), Q = q(x, y), Z = z - 0.026, w = 0;
    if (n >= 0) {
      const g = fingers[n], rx = x - g.base[0], ry = y - g.base[1], along = rx * g.d[0] + ry * g.d[1], lat = -rx * g.d[1] + ry * g.d[0];
      // How far this point is from the middle line of its finger, toward the inside of the hand.
      const off = z - g.sag * Math.max(0, Math.min(1, along / g.long)), inward = Math.max(-FLESH - 0.002, Math.min(FLESH - 0.0045, off));
      // The middle line goes straight from the knuckle until it meets the handle, then round it.
      const qk = q(g.base[0], g.base[1]), far = Math.hypot(qk, 0.026), from = Math.atan2(qk, 0.026);
      const reach = far > around ? Math.sqrt(far * far - around * around) : 0, meet = from + (far > around ? Math.acos(around / far) : 0);
      const run = Math.max(0, along);
      let cq: number, cz: number, nq: number, nz: number;
      if (run < reach) {
        const tq = around * Math.sin(meet), tz = -around * Math.cos(meet), k = run / reach;
        cq = qk + (tq - qk) * k; cz = -0.026 + (tz + 0.026) * k; nq = -(tz + 0.026) / reach; nz = (tq - qk) / reach;
      } else {
        const a = Math.min(MOST, meet + (run - reach) / around), at = far < around ? far + (around - far) * smooth(0, 0.02, run) : around;
        cq = at * Math.sin(a); cz = -at * Math.cos(a); nq = -Math.sin(a); nz = Math.cos(a);
      }
      U = u(g.base[0], g.base[1]) + lat; Q = cq + nq * inward; Z = cz + nz * inward;
      w = smooth(-0.008, 0.01, along);
      U = u(x, y) + (U - u(x, y)) * w; Q = q(x, y) + (Q - q(x, y)) * w; Z = z - 0.026 + (Z - (z - 0.026)) * w;
      w = 1;
    } else {
      // The thumb comes round from the other side: brought in or pushed out until it lies on the handle.
      w = smooth(0.018, 0.034, z);
      const d = Math.hypot(Q, Z) || 1e-4, to = Math.max(R + 0.003, Math.min(R + THUMB, d));
      Q *= to / d; Z *= to / d;
    }
    // Nothing of the hand is left inside the handle.
    const d = Math.hypot(Q, Z), least = R + 0.0012;
    if (d < least && z > 0.004) { Q *= least / (d || 1e-4); Z *= least / (d || 1e-4); w = 1; }
    const X = Fc + U * sn + Q * cs, Y = U * cs - Q * sn, P = Z + 0.026, k = hold.k * w;
    for (let j = 0; j < 3; j++) { const goal = h[j] + f[j] * X + e[j] * Y + p[j] * P; shape[v * 4 + j] = open[v * 4 + j] + (goal - open[v * 4 + j]) * k; }
  });
}
const N = new Float32Array(BODY * 3);
/** Lights the moved hands: a normal for each of their vertices, packed as `dress` packs them. */
function relight(shape: Float32Array) {
  N.fill(0);
  for (let i = 0; i < FACES.length; i += 3) {
    const a = FACES[i], b = FACES[i + 1], c = FACES[i + 2], at = (v: number, j: number) => shape[v * 4 + j];
    const ux = at(b, 0) - at(a, 0), uy = at(b, 1) - at(a, 1), uz = at(b, 2) - at(a, 2), vx = at(c, 0) - at(a, 0), vy = at(c, 1) - at(a, 1), vz = at(c, 2) - at(a, 2), x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx;
    for (const v of [a, b, c]) { N[v * 3] += x; N[v * 3 + 1] += y; N[v * 3 + 2] += z; }
  }
  for (const v of HAND_VERTS.flat()) {
    const x = N[v * 3], y = N[v * 3 + 1], z = N[v * 3 + 2], l = Math.abs(x) + Math.abs(y) + Math.abs(z) || 1; let p = x / l, q = y / l;
    if (z < 0) { const o = p; p = (1 - Math.abs(q)) * (o < 0 ? -1 : 1); q = (1 - Math.abs(o)) * (q < 0 ? -1 : 1); }
    shape[v * 4 + 3] = Math.round((p * 0.5 + 0.5) * 2047) + Math.round((q * 0.5 + 0.5) * 2047) * 2048;
  }
}
/**
 * Lays both hands, right then left, round what they hold in `shape`, or puts them back as `open` has them where there is
 * nothing to hold.
 */
export function grip(shape: Float32Array, open: Float32Array, J: Float32Array, holds: readonly (Hold | null)[]) {
  for (const v of HAND_VERTS.flat()) for (let j = 0; j < 4; j++) shape[v * 4 + j] = open[v * 4 + j];
  if (!holds[0] && !holds[1]) return;
  holds.forEach((hold, side) => { if (hold) close(shape, open, J, side as 0 | 1, hold); });
  relight(shape);
}
