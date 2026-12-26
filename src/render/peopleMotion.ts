import { HEAD } from './peopleData';
import { BONES, GIRTH, LEGR, PARENT, POINTS, bone, i16, point } from './peopleBody';
import { pedalLeg } from './pedaling';

/** Captured human motion, played back on any body. Positions are metres, rotations quaternions, facing -z. */
export type Clip = keyof typeof HEAD.clips;
interface Track { n: number; fps: number; travel: number; q: Int16Array; h: Int16Array }
const CLIPS = Object.fromEntries(Object.entries(HEAD.clips).map(([k, c]) => [k, { ...c, q: i16(`q.${k}` as never), h: i16(`h.${k}` as never) }])) as unknown as Record<Clip, Track>;
const DRIVEN = HEAD.driven as readonly number[], SLOT = new Int8Array(BONES).fill(-1); DRIVEN.forEach((b, i) => { SLOT[b] = i; });
export const length = (c: Clip) => CLIPS[c].n / CLIPS[c].fps, travel = (c: Clip) => CLIPS[c].travel;

const hash = (n: number) => { const x = Math.sin(n * 127.1) * 43758.5453; return x - Math.floor(x); };
const [THIGHL, SHINL, THIGHR, SHINR] = ['thighL', 'shinL', 'thighR', 'shinR'].map(bone);
const [HIPS, CHEST, NECK, HEADB, ARML, FOREL, HANDL, FINGL, ARMR, FORER, HANDR, FINGR, FOOTL, TOEL, FOOTR, TOER, TIPL, TIPR] = ['hips', 'chest', 'neck', 'head', 'armL', 'foreL', 'handL', 'fingL', 'armR', 'foreR', 'handR', 'fingR', 'footL', 'toeL', 'footR', 'toeR', 'tipL', 'tipR'].map(bone);
const K1 = [point('finger2-1.L____head'), point('finger2-1.R____head')], K5 = [point('finger5-1.L____head'), point('finger5-1.R____head')];

/** Something a person is doing with their whole body, and how far into it they are. */
export interface Doing { clip: Clip; t: number; once?: boolean }
/** A point for a hand to be on, in metres from between the feet: x to their right, y up, -z ahead. */
export interface Reach {
  x: number; y: number; z: number; w: number;
  /** For a hand round a handle: which way the handle runs out past the thumb, how far the fingers close (0 to 1), and the handle's radius in metres. */ d?: readonly [number, number, number]; close?: number; r?: number;
}
/** Upper-body layer blended per bone across the spine over the base/lower pose. */
export interface UpperPose { a: Doing; b: Doing; mix: number; weight: number }
export interface Pose {
  a: Doing; b: Doing; /** How much of `b` shows, 0 to 1. */ mix: number;
  /** Optional upper-body layer blended smoothly across spine/chest onto arms, neck, and head. */ upper?: UpperPose;
  phone: number; aim: number; aimPitch: number; fist: number; /** How far the head is dipped in a nod. */ nod?: number; /** Where they look, relative to the body, and how firmly. */ look: number; lookUp: number; gaze: number; hurt: number; seed: number;
  /** How far into sitting down, the height of the seat, and what the arms do: 0 in the lap, 1 on a desk, between for talking with them. */ sit: number; seat: number; busy: number; /** Hands in the air. */ yield: number; /** Working at something at waist height, and the clock their hands move to. */ tend: number; time: number; /** Both arms round a crate held in front. */ carry: number; /** Seated on a motorcycle: knees apart, bent forward to the bars. */ astride?: number; /** How far round the pedals under the feet are. */ pedal?: number; /** Where the right and left hand have to be, for somebody holding a tool to their work. */ reach?: [Reach | null, Reach | null];
  /** Filled in by `solve` when there is a `reach`: the middle of the right then the left closed hand, and the way a handle runs through it, in the world, then how each handle lies across its palm, in radians. */ grip?: Float32Array;
  /** What each planted foot is held by, kept between frames: offset, pin, planted and on the toe for each foot, then the seconds since the last frame. */ footLock?: Float32Array;
}
/** Per-bone mask for layered upper-body blending: lower stays 0, spine/chest transition smoothly, upper is 1. */
export const UPPER_W = new Float32Array(BONES);
UPPER_W[bone('spine')] = 0.35;
UPPER_W[bone('chest')] = 0.75;
for (const n of ['neck', 'head', 'clavL', 'armL', 'foreL', 'handL', 'fingL', 'tipL', 'clavR', 'armR', 'foreR', 'handR', 'fingR', 'tipR']) {
  UPPER_W[bone(n)] = 1;
}
const L = new Float32Array(BONES * 4), U = new Float32Array(BONES * 4), G = new Float32Array(BONES * 4), hip = new Float32Array(3), P = new Float32Array(BONES * 3), A = new Float32Array(4), D = new Float32Array(4), T = new Float32Array(4), Q2 = new Float32Array(4);

/** Adds one clip at one moment into `dst` local pose buffer, with a weight. */
function sample(c: Track, t: number, once: boolean, w: number, first: boolean, dst: Float32Array, writeHip: boolean) {
  let f = t * c.fps, i: number, j: number;
  if (once) { f = Math.min(f, c.n - 1.001); i = Math.floor(f); j = i + 1; } else { f = ((f % c.n) + c.n) % c.n; i = Math.floor(f) % c.n; j = (i + 1) % c.n; }
  const k = f - Math.floor(f), m = DRIVEN.length * 4, q = c.q, ia = i * m, ja = j * m;
  for (let d = 0; d < DRIVEN.length; d++) {
    const b = DRIVEN[d] * 4, p = ia + d * 4, r = ja + d * 4, s = q[p] * q[r] + q[p + 1] * q[r + 1] + q[p + 2] * q[r + 2] + q[p + 3] * q[r + 3] < 0 ? -k : k, u = 1 - k;
    let x = q[p] * u + q[r] * s, y = q[p + 1] * u + q[r + 1] * s, z = q[p + 2] * u + q[r + 2] * s, o = q[p + 3] * u + q[r + 3] * s;
    let l = w / 32767; if (!first && x * dst[b] + y * dst[b + 1] + z * dst[b + 2] + o * dst[b + 3] < 0) l = -l;
    if (first) { dst[b] = x * l; dst[b + 1] = y * l; dst[b + 2] = z * l; dst[b + 3] = o * l; } else { dst[b] += x * l; dst[b + 1] += y * l; dst[b + 2] += z * l; dst[b + 3] += o * l; }
  }
  if (writeHip) for (let d = 0; d < 3; d++) { const v = ((c.h[i * 3 + d] * (1 - k) + c.h[j * 3 + d] * k) / 15000) * w; if (first) hip[d] = v; else hip[d] += v; }
}
function mul(out: Float32Array, o: number, a: Float32Array, i: number, b: Float32Array, j: number) {
  const ax = a[i], ay = a[i + 1], az = a[i + 2], aw = a[i + 3], bx = b[j], by = b[j + 1], bz = b[j + 2], bw = b[j + 3];
  out[o] = aw * bx + ax * bw + ay * bz - az * by; out[o + 1] = aw * by - ax * bz + ay * bw + az * bx; out[o + 2] = aw * bz + ax * by - ay * bx + az * bw; out[o + 3] = aw * bw - ax * bx - ay * by - az * bz;
}
function turn(x: number, y: number, z: number, angle: number) { const s = Math.sin(angle / 2); A[0] = x * s; A[1] = y * s; A[2] = z * s; A[3] = Math.cos(angle / 2); return A; }
function norm(q: Float32Array, i: number) { const l = 1 / (Math.sqrt(q[i] * q[i] + q[i + 1] * q[i + 1] + q[i + 2] * q[i + 2] + q[i + 3] * q[i + 3]) || 1); q[i] *= l; q[i + 1] *= l; q[i + 2] *= l; q[i + 3] *= l; }
/** Points a limb from its resting direction at a target direction, in the body's own space. */
function point_(b: number, J: Float32Array, next: number, tx: number, ty: number, tz: number, w: number) {
  let dx = J[next * 3] - J[b * 3], dy = J[next * 3 + 1] - J[b * 3 + 1], dz = J[next * 3 + 2] - J[b * 3 + 2]; const l = Math.hypot(dx, dy, dz) || 1, m = Math.hypot(tx, ty, tz) || 1; dx /= l; dy /= l; dz /= l; tx /= m; ty /= m; tz /= m;
  D[0] = dy * tz - dz * ty; D[1] = dz * tx - dx * tz; D[2] = dx * ty - dy * tx; D[3] = 1 + dx * tx + dy * ty + dz * tz; norm(D, 0); blend(b, w);
}
/** Which way along the floor a limb points now. One that points straight up falls away from the body. */
function heading(b: number, J: Float32Array, next: number): [number, number] {
  const i = b * 4, vx = J[next * 3] - J[b * 3], vy = J[next * 3 + 1] - J[b * 3 + 1], vz = J[next * 3 + 2] - J[b * 3 + 2], x = G[i], y = G[i + 1], z = G[i + 2], w = G[i + 3], tx = 2 * (y * vz - z * vy), ty = 2 * (z * vx - x * vz), tz = 2 * (x * vy - y * vx);
  const dx = vx + w * tx + y * tz - z * ty + Math.sign(J[next * 3]) * 0.08, dz = vz + w * tz + x * ty - y * tx, l = Math.hypot(dx, dz) || 1; return [dx / l, dz / l];
}
function blend(b: number, w: number) { const i = b * 4, s = G[i] * D[0] + G[i + 1] * D[1] + G[i + 2] * D[2] + G[i + 3] * D[3] < 0 ? -w : w; for (let k = 0; k < 4; k++) G[i + k] = G[i + k] * (1 - w) + D[k] * s; norm(G, i); }

const step = (a: number, b: number, x: number) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
/**
 * The actors were measured with their knees locked, so the clips have everybody standing on bent legs with their feet rolled over.
 * Straightens a knee that is only a little bent, levels the foot from side to side, and sets it flat when it nearly is. Toes only bend up.
 */
function stand(J: Float32Array, thigh: number, shin: number, foot: number, toe: number, w: number) {
  const way = (b: number, next: number): [number, number, number] => { const i = b * 4, vx = J[next * 3] - J[b * 3], vy = J[next * 3 + 1] - J[b * 3 + 1], vz = J[next * 3 + 2] - J[b * 3 + 2], l = Math.hypot(vx, vy, vz) || 1, x = G[i], y = G[i + 1], z = G[i + 2], q = G[i + 3], tx = 2 * (y * vz - z * vy), ty = 2 * (z * vx - x * vz), tz = 2 * (x * vy - y * vx); return [(vx + q * tx + y * tz - z * ty) / l, (vy + q * ty + z * tx - x * tz) / l, (vz + q * tz + x * ty - y * tx) / l]; };
  const [ax, ay, az] = way(shin, foot), [bx, by, bz] = way(thigh, shin), cx = ay * bz - az * by, cy = az * bx - ax * bz, cz = ax * by - ay * bx, n = Math.hypot(cx, cy, cz), bent = Math.atan2(n, ax * bx + ay * by + az * bz);
  if (n > 1e-4) { mul(D, 0, turn(cx / n, cy / n, cz / n, Math.min(0.26, bent * 0.65) * step(1.4, 0.6, bent) * w), 0, G, shin * 4); G.set(D.subarray(0, 4), shin * 4); }
  const facing = (b: number): [number, number] => { const i = b * 4, x = G[i], y = G[i + 1], z = G[i + 2], q = G[i + 3]; return [Math.atan2(2 * (x * z + y * q), 1 - 2 * (x * x + y * y)), Math.asin(Math.max(-1, Math.min(1, 2 * (x * q - y * z))))]; };
  const set = (b: number, yaw: number, up: number, k: number) => { const s = Math.sin(yaw / 2), c = Math.cos(yaw / 2), u = Math.sin(up / 2), v = Math.cos(up / 2); D[0] = c * u; D[1] = s * v; D[2] = -s * u; D[3] = c * v; blend(b, k); };
  const [yaw, tilt] = facing(foot), up = tilt * step(0.12, 0.42, Math.abs(tilt)), level = step(1.35, 1.0, Math.abs(tilt)) * w; set(foot, yaw, up, level);
  const own = facing(toe)[1]; set(toe, yaw, Math.max(up, Math.min(up + 0.6, up < 0 ? Math.min(0, own) : up)), level);
}

/** Where every joint ends up, from the turns in `G`. */
function joints(J: Float32Array, legs: number) {
  P[0] = J[0] + hip[0] * legs; P[1] = J[1] + hip[1] * legs; P[2] = J[2] + hip[2] * legs;
  for (let b = 1; b < BONES; b++) {
    const q = PARENT[b], i = q * 4, vx = J[b * 3] - J[q * 3], vy = J[b * 3 + 1] - J[q * 3 + 1], vz = J[b * 3 + 2] - J[q * 3 + 2], qx = G[i], qy = G[i + 1], qz = G[i + 2], w = G[i + 3], tx = 2 * (qy * vz - qz * vy), ty = 2 * (qz * vx - qx * vz), tz = 2 * (qx * vy - qy * vx);
    P[b * 3] = P[q * 3] + vx + w * tx + qy * tz - qz * ty; P[b * 3 + 1] = P[q * 3 + 1] + vy + w * ty + qz * tx - qx * tz; P[b * 3 + 2] = P[q * 3 + 2] + vz + w * tz + qx * ty - qy * tx;
  }
}
/** Turns the bones in `list` so that whatever is at `from`, seen from `pivot`, moves by `by`. */
function swing(pivot: number, from: number, by: Float32Array, list: readonly number[], w: number) {
  const a = pivot * 3, b = from * 3, ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = ux + by[0], vy = uy + by[1], vz = uz + by[2], n = Math.hypot(ux, uy, uz) * Math.hypot(vx, vy, vz) || 1;
  const cx = (uy * vz - uz * vy) / n, cy = (uz * vx - ux * vz) / n, cz = (ux * vy - uy * vx) / n, s = Math.hypot(cx, cy, cz); if (s < 1e-4) return;
  turn(cx / s, cy / s, cz / s, Math.atan2(s, (ux * vx + uy * vy + uz * vz) / n) * w); for (const o of list) { mul(D, 0, A, 0, G, o * 4); G.set(D, o * 4); }
}
const away = new Float32Array(3);
/** How far a joint has to move, sideways or forward, to be `r` clear of the trunk. `frame` is the part of the trunk it is next to. */
function inside(J: Float32Array, b: number, frame: number, r: number) {
  const i = frame * 4, qx = -G[i], qy = -G[i + 1], qz = -G[i + 2], w = G[i + 3], dx = P[b * 3] - P[frame * 3], dy = P[b * 3 + 1] - P[frame * 3 + 1], dz = P[b * 3 + 2] - P[frame * 3 + 2];
  let tx = 2 * (qy * dz - qz * dy), ty = 2 * (qz * dx - qx * dz), tz = 2 * (qx * dy - qy * dx); const x = dx + w * tx + qy * tz - qz * ty + J[frame * 3], y = dy + w * ty + qz * tx - qx * tz + J[frame * 3 + 1], z = dz + w * tz + qx * ty - qy * tx + J[frame * 3 + 2];
  const n = GIRTH.length, up = Math.max(0, Math.min(n - 1.001, y < GIRTH[1] ? (y - GIRTH[0]) / (GIRTH[1] - GIRTH[0]) : 1 + (y - GIRTH[1]) / (GIRTH[2] - GIRTH[1]))), l = Math.floor(up), t = up - l, at = (k: number) => J[(POINTS + l) * 3 + k] * (1 - t) + J[(POINTS + l + 1) * 3 + k] * t;
  if (y < GIRTH[0] - 0.22 || y > 1.36) return false; const a = at(0) + r, c = (z < 0 ? at(1) : at(2)) + r, d = Math.hypot(x / a, z / c); if (d >= 1 || d < 0.05) return false;
  // Out along the ellipse's own slope. A hand in front of somebody goes forward, one at their side goes sideways.
  const nx = x / (a * a), nz = z / (c * c), m = Math.hypot(nx, nz), far = (1 - d) * d / m, gx = nx / m * far, gz = nz / m * far, X = -qx, Y = -qy, Z = -qz;
  tx = 2 * (Y * gz); ty = 2 * (Z * gx - X * gz); tz = 2 * (-Y * gx); away[0] = gx + w * tx + Y * tz - Z * ty; away[1] = w * ty + Z * tx - X * tz; away[2] = gz + w * tz + X * ty - Y * tx; return true;
}
/** Keeps an arm out of the body and whatever hangs on it. */
function clear(J: Float32Array, arm: number, fore: number, hand: number, fing: number, w: number) {
  const thick = J[LEGR - 1];
  if (inside(J, fore, CHEST, 0.046 + thick)) { swing(arm, fore, away, [arm, fore, hand, fing], w); joints(J, J[HIPS * 3 + 1] / 0.884); }
  if (inside(J, hand, HIPS, 0.036 + thick)) { swing(fore, hand, away, [fore, hand, fing], w); joints(J, J[HIPS * 3 + 1] / 0.884); }
  if (inside(J, fing, HIPS, 0.034)) swing(hand, fing, away, [hand, fing], w);
}
/** Captured wrists twist further than a hand can. Keeps the twist within reach and shares it with the forearm, as in a real arm, and keeps the bend small. */
function wrist(J: Float32Array, fore: number, hand: number) {
  const h = hand * 4; norm(L, h); let ax = J[hand * 3] - J[fore * 3], ay = J[hand * 3 + 1] - J[fore * 3 + 1], az = J[hand * 3 + 2] - J[fore * 3 + 2]; const l = Math.hypot(ax, ay, az) || 1; ax /= l; ay /= l; az /= l;
  const g = L[h + 3] < 0 ? -1 : 1, x = L[h] * g, y = L[h + 1] * g, z = L[h + 2] * g, w = L[h + 3] * g, twist = 2 * Math.atan2(x * ax + y * ay + z * az, w), kept = Math.max(-0.7, Math.min(0.7, twist)) / 2;
  // What is left once the twist is taken out is the bend.
  T[0] = x; T[1] = y; T[2] = z; T[3] = w; mul(D, 0, T, 0, turn(ax, ay, az, -twist), 0); const bend = 2 * Math.acos(Math.min(1, Math.abs(D[3]))), m = Math.hypot(D[0], D[1], D[2]) || 1, b = Math.min(0.45, bend) * (D[3] < 0 ? -1 : 1);
  turn(D[0] / m, D[1] / m, D[2] / m, b); T.set(A); mul(L, h, T, 0, turn(ax, ay, az, kept), 0); T.set(L.subarray(fore * 4, fore * 4 + 4)); mul(L, fore * 4, T, 0, A, 0);
}
const PHONE = CLIPS.phone, ARM_R = [bone('clavR'), ARMR, FORER, HANDR, NECK, HEADB];

/** Rotates vector (vx, vy, vz) by quaternion G[b*4..]. Writes into Q2[0..2]. */
function rotVec(b: number, vx: number, vy: number, vz: number) {
  const i = b * 4, qx = G[i], qy = G[i + 1], qz = G[i + 2], w = G[i + 3];
  const tx = 2 * (qy * vz - qz * vy), ty = 2 * (qz * vx - qx * vz), tz = 2 * (qx * vy - qy * vx);
  Q2[0] = vx + w * tx + qy * tz - qz * ty;
  Q2[1] = vy + w * ty + qz * tx - qx * tz;
  Q2[2] = vz + w * tz + qx * ty - qy * tx;
}

/** Shortest-arc quaternion from unit vector a to unit vector b into A[0..3]. */
function arc(ax: number, ay: number, az: number, bx: number, by: number, bz: number) {
  const d = ax * bx + ay * by + az * bz;
  if (d < -0.9999) {
    // 180 deg turn around an orthogonal axis
    let px = 0, py = -az, pz = ay;
    if (Math.abs(ax) < 0.9) { px = 1; py = 0; pz = 0; }
    const cx = ay * pz - az * py, cy = az * px - ax * pz, cz = ax * py - ay * px, l = Math.hypot(cx, cy, cz) || 1;
    A[0] = cx / l; A[1] = cy / l; A[2] = cz / l; A[3] = 0;
    return;
  }
  A[0] = ay * bz - az * by; A[1] = az * bx - ax * bz; A[2] = ax * by - ay * bx; A[3] = 1 + d;
  norm(A, 0);
}

/** Exact analytical 2-bone leg IK in body-local space targeting ankle position (tx, ty, tz). */
function legIK(J: Float32Array, thigh: number, shin: number, foot: number, toe: number, tx: number, ty: number, tz: number) {
  const hx = P[thigh * 3], hy = P[thigh * 3 + 1], hz = P[thigh * 3 + 2];
  const kx = P[shin * 3], ky = P[shin * 3 + 1], kz = P[shin * 3 + 2];
  const fx = P[foot * 3], fy = P[foot * 3 + 1], fz = P[foot * 3 + 2];
  const ux = kx - hx, uy = ky - hy, uz = kz - hz;
  const vx = fx - kx, vy = fy - ky, vz = fz - kz;
  const l1 = Math.hypot(ux, uy, uz), l2 = Math.hypot(vx, vy, vz);
  if (l1 < 1e-4 || l2 < 1e-4) return;
  let rx = tx - hx, ry = ty - hy, rz = tz - hz;
  let d = Math.hypot(rx, ry, rz);
  const dMin = Math.max(0.05, Math.abs(l1 - l2) + 0.015), dMax = Math.max(Math.hypot(fx - hx, fy - hy, fz - hz), (l1 + l2) * 0.996);
  if (d < 1e-5) return;
  if (d > dMax) { const sc = dMax / d; rx *= sc; ry *= sc; rz *= sc; d = dMax; }
  else if (d < dMin) { const sc = dMin / d; rx *= sc; ry *= sc; rz *= sc; d = dMin; }
  const rdx = rx / d, rdy = ry / d, rdz = rz / d;

  // Which way the knee points: as the clip has it, leaning on the thigh's own forward (-z) so that a straight or
  // slightly over-straight leg never folds backwards.
  rotVec(thigh, 0, 0, -1);
  const af = Q2[0] * rdx + Q2[1] * rdy + Q2[2] * rdz, ax = Q2[0] - rdx * af, ay = Q2[1] - rdy * af, az = Q2[2] - rdz * af, al = Math.hypot(ax, ay, az) || 1;
  const proj = ux * rdx + uy * rdy + uz * rdz;
  let px = ux - rdx * proj, py = uy - rdy * proj, pz = uz - rdz * proj;
  if (px * ax + py * ay + pz * az < 0) { px = 0; py = 0; pz = 0; }
  px += (ax / al) * 0.03; py += (ay / al) * 0.03; pz += (az / al) * 0.03;
  const pl = Math.hypot(px, py, pz);
  if (pl < 1e-4) return;
  px /= pl; py /= pl; pz /= pl;

  const cosA = Math.max(-1, Math.min(1, (l1 * l1 + d * d - l2 * l2) / (2 * l1 * d)));
  const sinA = Math.sqrt(Math.max(0, 1 - cosA * cosA));
  const nkx = hx + (rdx * cosA + px * sinA) * l1;
  const nky = hy + (rdy * cosA + py * sinA) * l1;
  const nkz = hz + (rdz * cosA + pz * sinA) * l1;
  const nfx = hx + rx, nfy = hy + ry, nfz = hz + rz;

  // Update thigh global rotation to point (hip->knee) at (hip->newKnee)
  const oux = ux / l1, ouy = uy / l1, ouz = uz / l1;
  const nux = (nkx - hx) / l1, nuy = (nky - hy) / l1, nuz = (nkz - hz) / l1;
  arc(oux, ouy, ouz, nux, nuy, nuz);
  mul(D, 0, A, 0, G, thigh * 4);
  norm(D, 0);
  const oldThighX = G[thigh * 4], oldThighY = G[thigh * 4 + 1], oldThighZ = G[thigh * 4 + 2], oldThighW = G[thigh * 4 + 3];
  G.set(D, thigh * 4);
  // Propagate thigh delta to shin before second arc
  const tInv0 = -oldThighX, tInv1 = -oldThighY, tInv2 = -oldThighZ, tInv3 = oldThighW;
  T[0] = tInv0; T[1] = tInv1; T[2] = tInv2; T[3] = tInv3;
  // delta = G[thigh] * inv(oldThigh)
  mul(D, 0, G, thigh * 4, T, 0);
  mul(T, 0, D, 0, G, shin * 4);
  G.set(T, shin * 4);

  // Rotate shin to point (newKnee->newFoot)
  const svx = nfx - nkx, svy = nfy - nky, svz = nfz - nkz, sl = Math.hypot(svx, svy, svz) || 1;
  rotVec(shin, J[foot * 3] - J[shin * 3], J[foot * 3 + 1] - J[shin * 3 + 1], J[foot * 3 + 2] - J[shin * 3 + 2]);
  const csl = Math.hypot(Q2[0], Q2[1], Q2[2]) || 1;
  arc(Q2[0] / csl, Q2[1] / csl, Q2[2] / csl, svx / sl, svy / sl, svz / sl);
  mul(D, 0, A, 0, G, shin * 4);
  norm(D, 0);
  G.set(D, shin * 4);

  // Update positions for shin, foot, and toe (preserve foot's own roll/pitch so toe anchor stays exact)
  P[shin * 3] = nkx; P[shin * 3 + 1] = nky; P[shin * 3 + 2] = nkz;
  P[foot * 3] = nfx; P[foot * 3 + 1] = nfy; P[foot * 3 + 2] = nfz;
  mul(G, toe * 4, G, foot * 4, L, toe * 4);
  rotVec(foot, J[toe * 3] - J[foot * 3], J[toe * 3 + 1] - J[foot * 3 + 1], J[toe * 3 + 2] - J[foot * 3 + 2]);
  P[toe * 3] = nfx + Q2[0]; P[toe * 3 + 1] = nfy + Q2[1]; P[toe * 3 + 2] = nfz + Q2[2];
}

/** How far a planted foot may be held back from where its clip has it, in metres, and how fast that pull may change, in metres a second. */
const HOLD = 0.09, PULL = 2.5;
/**
 * Holds planted feet still on the ground. Each foot keeps a small offset from where its clip puts it, which grows while the foot is planted and
 * melts away while it swings. The offset only ever changes a little each frame, so a leg can never snap.
 */
function footHold(fl: Float32Array, J: Float32Array, tall: number, x: number, z: number, yaw: number, rise: number, active: boolean) {
  if (!active) { fl.fill(0, 0, 12); return; }
  const c = Math.cos(yaw), s = Math.sin(yaw), most = HOLD * tall, step = PULL * fl[12];
  for (let side = 0; side < 2; side++) {
    const o = side * 6, thigh = side ? THIGHR : THIGHL, shin = side ? SHINR : SHINL, foot = side ? FOOTR : FOOTL, toe = side ? TOER : TOEL;
    const fh = P[foot * 3 + 1] - J[foot * 3 + 1] + rise, th = P[toe * 3 + 1] - J[toe * 3 + 1] + rise, low = Math.min(fh, th);
    const was = fl[o + 4] > 0, planted = low < (was ? 0.048 : 0.032), ball = planted && ((was && fl[o + 5] > 0) || th < fh - 0.008) ? 1 : 0, at = ball ? toe : foot;
    // Where the sole is in the world before any hold.
    const wx = x + tall * (c * P[at * 3] + s * P[at * 3 + 2]), wz = z + tall * (c * P[at * 3 + 2] - s * P[at * 3]);
    let tx = 0, tz = 0;
    if (planted) {
      // A fresh step, or the weight rolling onto the toe, is pinned where the foot is drawn now, so nothing jumps.
      if (!was || ball !== fl[o + 5]) { fl[o + 2] = wx + fl[o]; fl[o + 3] = wz + fl[o + 1]; }
      tx = fl[o + 2] - wx; tz = fl[o + 3] - wz;
      const d = Math.hypot(tx, tz);
      if (d > most) { tx *= most / d; tz *= most / d; fl[o + 2] = wx + tx; fl[o + 3] = wz + tz; }
    }
    fl[o + 4] = planted ? 1 : 0; fl[o + 5] = ball;
    const dx = tx - fl[o], dz = tz - fl[o + 1], d = Math.hypot(dx, dz), m = d > step ? step / d : 1;
    fl[o] += dx * m; fl[o + 1] += dz * m;
    if (Math.abs(fl[o]) + Math.abs(fl[o + 1]) < 0.003) continue;
    legIK(J, thigh, shin, foot, toe, P[foot * 3] + (c * fl[o] - s * fl[o + 1]) / tall, P[foot * 3 + 1], P[foot * 3 + 2] + (s * fl[o] + c * fl[o + 1]) / tall);
  }
}

const unit = (v: number[]) => { const l = Math.hypot(v[0], v[1], v[2]) || 1; v[0] /= l; v[1] /= l; v[2] /= l; return v; };
const cross = (a: number[], b: number[], out: number[]) => { const x = a[1] * b[2] - a[2] * b[1], y = a[2] * b[0] - a[0] * b[2], z = a[0] * b[1] - a[1] * b[0]; out[0] = x; out[1] = y; out[2] = z; return out; };
const dot = (a: number[], b: number[]) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
/** A hand at rest: toward the knuckles, toward the thumb side, out of the palm, and from the wrist to the middle of what the closed fingers go round. */
const hf = [0, 0, 0], he = [0, 0, 0], hp = [0, 0, 0], hc = [0, 0, 0];
function handRest(J: Float32Array, side: 0 | 1) {
  const h = ARM_CHAIN[side][2] * 3, k = K1[side] * 3, m = K5[side] * 3;
  for (let i = 0; i < 3; i++) { hf[i] = (J[k + i] + J[m + i]) / 2 - J[h + i]; hc[i] = hf[i]; he[i] = J[k + i] - J[m + i]; }
  unit(hf); const along = dot(he, hf); for (let i = 0; i < 3; i++) he[i] -= hf[i] * along; unit(he);
  if (side) cross(he, hf, hp); else cross(hf, he, hp);
  for (let i = 0; i < 3; i++) hc[i] += hp[i] * 0.026 - hf[i] * 0.008;
}
/**
 * The hand at rest on the joints `J`, right (0) or left (1): the wrist, the ways toward the knuckles, toward the thumb and
 * out of the palm, how far out the knuckles are, and half how wide they are.
 */
export function handFrame(J: Float32Array, side: 0 | 1) {
  const s = (1 - side) as 0 | 1, h = ARM_CHAIN[s][2] * 3, k = K1[s] * 3, m = K5[s] * 3; handRest(J, s);
  const knuckle = [0, 1, 2].map(i => (J[k + i] + J[m + i]) / 2 - J[h + i]), across = [0, 1, 2].map(i => J[k + i] - J[m + i]);
  return { h: [J[h], J[h + 1], J[h + 2]], f: [...hf], e: [...he], p: [...hp], out: dot(knuckle, hf), span: dot(across, he) / 2 };
}
/** Where a handle may cross the palm: from a little toward the wrist to steeply along the forearm, in radians. */
const slant = (a: number[], d: number[]) => Math.max(-0.35, Math.min(0.95, Math.asin(Math.max(-1, Math.min(1, dot(a, d))))));
/** The slant each hand was last turned for. */
const slanted = [0, 0];
const Rq = new Float32Array(4), tf = [0, 0, 0], tp = [0, 0, 0], er = [0, 0, 0], fr = [0, 0, 0], td = [0, 0, 0], ta = [0, 0, 0];
/** The turn that puts the hand round a handle running along `td`, its fingers carrying on from a forearm that points along `ta`. Into `Rq`. */
function holding(side: 0 | 1) {
  const s = (slanted[side] = slant(ta, td)), c = Math.cos(s), n = Math.sin(s); for (let i = 0; i < 3; i++) { er[i] = he[i] * c + hf[i] * n; fr[i] = hf[i] * c - he[i] * n; }
  const along = dot(ta, td); for (let i = 0; i < 3; i++) tf[i] = ta[i] - td[i] * along; unit(tf);
  if (side) cross(td, tf, tp); else cross(tf, td, tp);
  // The matrix that takes (er, fr, hp) to (td, tf, tp), as a quaternion.
  const r = (i: number, j: number) => td[i] * er[j] + tf[i] * fr[j] + tp[i] * hp[j], m00 = r(0, 0), m11 = r(1, 1), m22 = r(2, 2), t = m00 + m11 + m22;
  if (t > 0) { const q = Math.sqrt(t + 1) * 2; Rq[3] = q / 4; Rq[0] = (r(2, 1) - r(1, 2)) / q; Rq[1] = (r(0, 2) - r(2, 0)) / q; Rq[2] = (r(1, 0) - r(0, 1)) / q; }
  else if (m00 > m11 && m00 > m22) { const q = Math.sqrt(1 + m00 - m11 - m22) * 2; Rq[3] = (r(2, 1) - r(1, 2)) / q; Rq[0] = q / 4; Rq[1] = (r(0, 1) + r(1, 0)) / q; Rq[2] = (r(0, 2) + r(2, 0)) / q; }
  else if (m11 > m22) { const q = Math.sqrt(1 + m11 - m00 - m22) * 2; Rq[3] = (r(0, 2) - r(2, 0)) / q; Rq[0] = (r(0, 1) + r(1, 0)) / q; Rq[1] = q / 4; Rq[2] = (r(1, 2) + r(2, 1)) / q; }
  else { const q = Math.sqrt(1 + m22 - m00 - m11) * 2; Rq[3] = (r(1, 0) - r(0, 1)) / q; Rq[0] = (r(0, 2) + r(2, 0)) / q; Rq[1] = (r(1, 2) + r(2, 1)) / q; Rq[2] = q / 4; }
}

const ARM_CHAIN = [[ARML, FOREL, HANDL, FINGL, TIPL], [ARMR, FORER, HANDR, FINGR, TIPR]] as const;
const elbow = new Float32Array(3), bend = [0, 0, 0], wr = [0, 0, 0];
/**
 * Bends one arm so that the hand is at (tx, ty, tz), in the body's own unscaled space. The elbow stays on the side it was, leaning
 * down and out. With a handle's direction `axis` the hand is also turned to close round it.
 */
function armIK(J: Float32Array, side: 0 | 1, legs: number, tx: number, ty: number, tz: number, w: number, axis?: readonly [number, number, number]) {
  const [arm, fore, hand, fing, tip] = ARM_CHAIN[side], s = arm * 3, e = fore * 3, h = hand * 3;
  const l1 = Math.hypot(P[e] - P[s], P[e + 1] - P[s + 1], P[e + 2] - P[s + 2]), l2 = Math.hypot(P[h] - P[e], P[h + 1] - P[e + 1], P[h + 2] - P[e + 2]);
  if (l1 < 1e-4 || l2 < 1e-4) return;
  handRest(J, side); slanted[side] = 0;
  const px = P[e] - P[s] + (side ? 0.12 : -0.12), py = P[e + 1] - P[s + 1] - 0.2, pz = P[e + 2] - P[s + 2] + 0.05;
  if (axis) { td[0] = axis[0]; td[1] = axis[1]; td[2] = axis[2]; unit(td); }
  ta[0] = tx - P[s]; ta[1] = ty - P[s + 1]; ta[2] = tz - P[s + 2]; unit(ta);
  // Where the wrist must be depends on how the hand is turned, which depends on the forearm, so they are settled together.
  for (let pass = 0; pass < 10; pass++) {
    if (axis) { holding(side); G.set(Rq, hand * 4); rotVec(hand, hc[0], hc[1], hc[2]); wr[0] = tx - Q2[0]; wr[1] = ty - Q2[1]; wr[2] = tz - Q2[2]; }
    // Without a handle the open palm goes on the point, a little past the wrist.
    else { const out = Math.hypot(hc[0], hc[1], hc[2]) * 0.7; wr[0] = tx - ta[0] * out; wr[1] = ty - ta[1] * out; wr[2] = tz - ta[2] * out; }
    let rx = wr[0] - P[s], ry = wr[1] - P[s + 1], rz = wr[2] - P[s + 2]; const far = Math.hypot(rx, ry, rz); if (far < 1e-4) return;
    rx /= far; ry /= far; rz /= far; const d = Math.max(Math.abs(l1 - l2) + 0.02, Math.min((l1 + l2) * 0.995, far));
    const along = px * rx + py * ry + pz * rz; bend[0] = px - rx * along; bend[1] = py - ry * along; bend[2] = pz - rz * along; unit(bend);
    const cos = Math.max(-1, Math.min(1, (l1 * l1 + d * d - l2 * l2) / (2 * l1 * d))), sin = Math.sqrt(1 - cos * cos);
    elbow[0] = P[s] + (rx * cos + bend[0] * sin) * l1; elbow[1] = P[s + 1] + (ry * cos + bend[1] * sin) * l1; elbow[2] = P[s + 2] + (rz * cos + bend[2] * sin) * l1;
    wr[0] = P[s] + rx * d; wr[1] = P[s + 1] + ry * d; wr[2] = P[s + 2] + rz * d;
    // Half way to the new forearm each time, or a bent arm hunts to and fro.
    for (let i = 0; i < 3; i++) bend[i] = wr[i] - elbow[i]; unit(bend); for (let i = 0; i < 3; i++) ta[i] += bend[i]; unit(ta);
  }
  // The hand's own turn was borrowed to work that out.
  mul(G, hand * 4, G, fore * 4, L, hand * 4);
  for (let i = 0; i < 3; i++) elbow[i] -= P[e + i];
  swing(arm, fore, elbow, [arm, fore, hand, fing, tip], w); joints(J, legs);
  // Then the forearm, so that the wrist ends where it has to.
  for (let i = 0; i < 3; i++) elbow[i] = wr[i] - P[h + i];
  swing(fore, hand, elbow, [fore, hand, fing, tip], w); joints(J, legs);
  if (!axis) return;
  for (let i = 0; i < 3; i++) ta[i] = P[h + i] - P[e + i]; unit(ta);
  // The turn that the wrist was placed for, so that the handle is where it was asked to be.
  D.set(Rq); blend(hand, w);
  // The forearm takes half of the hand's twist, as a real one does.
  const f = fore * 4, q = hand * 4; T[0] = -G[f]; T[1] = -G[f + 1]; T[2] = -G[f + 2]; T[3] = G[f + 3]; mul(D, 0, G, q, T, 0);
  const g = D[3] < 0 ? -1 : 1, twist = 2 * Math.atan2((D[0] * ta[0] + D[1] * ta[1] + D[2] * ta[2]) * g, D[3] * g);
  mul(D, 0, turn(ta[0], ta[1], ta[2], twist * 0.5), 0, G, f); G.set(D, f);
  mul(G, fing * 4, G, hand * 4, L, fing * 4); mul(G, tip * 4, G, fing * 4, L, tip * 4); joints(J, legs);
}
/** Where the middle of the closed hand is, and the way a handle runs through it, into `out` from `o`, in the body's own unscaled space. */
function heldAt(J: Float32Array, side: 0 | 1, out: Float32Array, o: number) {
  const hand = ARM_CHAIN[side][2], h = hand * 3;
  handRest(J, side);
  rotVec(hand, hc[0], hc[1], hc[2]); for (let i = 0; i < 3; i++) out[o + i] = P[h + i] + Q2[i];
  // A free hand has no handle, and the straight-wrist line stands in for one.
  rotVec(hand, he[0], he[1], he[2]); const ex = Q2[0], ey = Q2[1], ez = Q2[2]; rotVec(hand, hf[0], hf[1], hf[2]);
  const c = Math.cos(slanted[side]), n = Math.sin(slanted[side]);
  out[o + 3] = ex * c + Q2[0] * n; out[o + 4] = ey * c + Q2[1] * n; out[o + 5] = ez * c + Q2[2] * n;
}

/**
 * Works out where every bone is and writes one 3x4 matrix each, as three rows of four, starting at `at`.
 * `J` holds the person's own joints at rest. `detail` simplifies distant people:
 * 0 = NEAR (full IK, wrist clamp, arm-trunk clear, foot-lock IK),
 * 1 = MIDDLE (stand + upper layer; skips wrist, clear, foot-lock IK),
 * 2 = FAR (skips wrist, stand, clear, foot-lock IK, and weak upper layers).
 */
export function solve(p: Pose, J: Float32Array, tall: number, x: number, y: number, z: number, yaw: number, out: Float32Array, at: number, detail: 0 | 1 | 2 = 0) {
  const two = p.mix > 0.001;
  sample(CLIPS[p.a.clip], p.a.t, !!p.a.once, two ? 1 - p.mix : 1, true, L, true); if (two) sample(CLIPS[p.b.clip], p.b.t, !!p.b.once, p.mix, false, L, true);
  if (p.upper && p.upper.weight > (detail === 2 ? 0.25 : 0.001)) {
    const up = p.upper, uTwo = up.mix > 0.001, uW = up.weight;
    sample(CLIPS[up.a.clip], up.a.t, !!up.a.once, uTwo ? 1 - up.mix : 1, true, U, false); if (uTwo) sample(CLIPS[up.b.clip], up.b.t, !!up.b.once, up.mix, false, U, false);
    for (let d = 0; d < DRIVEN.length; d++) {
      const b = DRIVEN[d], w = uW * UPPER_W[b]; if (w <= 0.001) continue;
      const i = b * 4, dot = L[i] * U[i] + L[i + 1] * U[i + 1] + L[i + 2] * U[i + 2] + L[i + 3] * U[i + 3], s = dot < 0 ? -w : w, inv = 1 - w;
      L[i] = L[i] * inv + U[i] * s; L[i + 1] = L[i + 1] * inv + U[i + 1] * s; L[i + 2] = L[i + 2] * inv + U[i + 2] * s; L[i + 3] = L[i + 3] * inv + U[i + 3] * s;
      norm(L, i);
    }
  }
  if (p.phone > 0.01) { // only the arm and head hold the call; the legs carry on
    const f = Math.floor(p.a.t * 6) % PHONE.n, m = DRIVEN.length * 4;
    for (const b of ARM_R) { const s = f * m + SLOT[b] * 4, w = p.phone * (b === NECK || b === HEADB ? 0.6 : 1), i = b * 4, q = PHONE.q; const g = (q[s] * L[i] + q[s + 1] * L[i + 1] + q[s + 2] * L[i + 2] + q[s + 3] * L[i + 3] < 0 ? -w : w) / 32767; for (let k = 0; k < 4; k++) L[i + k] = L[i + k] * (1 - w) + q[s + k] * g; }
  }
  if (detail === 0) { wrist(J, FOREL, HANDL); wrist(J, FORER, HANDR); }
  // Fingers rest a little curled toward the palm, and close at both joints into a fist or round a grip.
  for (const [f, tip, s] of [[FINGL, TIPL, 0], [FINGR, TIPR, 1]] as const) {
    const a = K1[s] * 3, b = K5[s] * 3, dx = J[b] - J[a], dy = J[b + 1] - J[a + 1], dz = J[b + 2] - J[a + 2], l = Math.hypot(dx, dy, dz) || 1, r = p.reach?.[s ? 0 : 1], close = Math.max(p.fist, s ? Math.max(p.phone * 0.62, p.aim * 0.9) : p.aim * 0.8, r && !r.d ? r.w * (r.close ?? 0) : 0), side = s ? -1 : 1;
    // On a handle the finger bones go straight, with the hand: `grip` in peopleGrip.ts shapes the fingers round it.
    const bare = r?.d && detail < 2 ? 1 - r.w : 1;
    turn(dx / l, dy / l, dz / l, (0.16 + 1.15 * close) * bare * side); L.set(A, f * 4); turn(dx / l, dy / l, dz / l, (0.22 + 1.45 * close) * bare * side); L.set(A, tip * 4);
  }
  for (let b = 0; b < BONES; b++) { norm(L, b * 4); const q = PARENT[b]; if (q < 0) G.set(L.subarray(0, 4), 0); else mul(G, b * 4, G, q * 4, L, b * 4); }
  const falling = p.b.clip === 'fall' ? p.mix : p.a.clip === 'fall' ? 1 - p.mix : 0;
  if (detail < 2 && falling < 1) { stand(J, THIGHL, SHINL, FOOTL, TOEL, 1 - falling); stand(J, THIGHR, SHINR, FOOTR, TOER, 1 - falling); }
  if (p.hurt > 0.01) for (const [b, a] of [[CHEST, 0.35], [NECK, 0.3], [HEADB, 0.45], [ARML, 0.3], [ARMR, 0.3]] as const) { mul(D, 0, turn(1, 0.35 * Math.sign(hash(p.seed) - 0.5), 0, p.hurt * a), 0, G, b * 4); G.set(D, b * 4); }
  if (p.gaze > 0.01) { // turn the head from where the clip has it toward what they look at
    const i = HEADB * 4, qx = G[i], qy = G[i + 1], qz = G[i + 2], w = G[i + 3], fx = -2 * (qx * qz + qy * w), fy = -2 * (qy * qz - qx * w), fz = -(1 - 2 * (qx * qx + qy * qy)), was = Math.atan2(-fx, -fz), up = Math.asin(Math.max(-1, Math.min(1, fy))), dy = (p.look - was) * p.gaze, du = (p.lookUp - 0.04 - up) * p.gaze - (p.nod ?? 0);
    for (const [b, a] of [[NECK, 0.45], [HEADB, 1]] as const) { mul(D, 0, turn(0, 1, 0, dy * a), 0, G, b * 4); G.set(D, b * 4); const y = was + dy * a; mul(D, 0, turn(Math.cos(y), 0, -Math.sin(y), du * a), 0, G, b * 4); G.set(D, b * 4); }
  }
  if (p.aim > 0.01) { // both hands on the pistol
    const u = Math.tan(p.aimPitch), w = p.aim; point_(ARMR, J, FORER, -0.12, -0.12 + u, -1, w); point_(FORER, J, HANDR, -0.3, 0.02 + u, -1, w); G.copyWithin(HANDR * 4, FORER * 4, FORER * 4 + 4); point_(ARML, J, FOREL, 0.42, -0.25 + u, -1, w); point_(FOREL, J, HANDL, 0.62, 0.12 + u, -1, w); G.copyWithin(HANDL * 4, FOREL * 4, FOREL * 4 + 4);
    // Roll the gun hand so the thumb is on top.
    for (const [b, r] of [[HANDR, -1], [HANDL, 1]] as const) { const o = b * 4; mul(D, 0, turn(0, 0, -1, r * 0.9 * w), 0, G, o); G.set(D, o); mul(G, (b + 1) * 4, G, o, L, (b + 1) * 4); }
  }
  if (p.yield > 0.01) for (const [arm, fore, hand, fing, s] of [[ARML, FOREL, HANDL, FINGL, -1], [ARMR, FORER, HANDR, FINGR, 1]] as const) {
    const w = p.yield; point_(arm, J, fore, s, 0.12 + 0.12 * p.seed, -0.3, w); point_(fore, J, hand, s * 0.22, 1, -0.22, w); D.set(G.subarray(fore * 4, fore * 4 + 4)); blend(hand, w); mul(G, fing * 4, G, hand * 4, L, fing * 4);
  }
  if (p.tend > 0.01) for (const [arm, fore, hand, fing, s] of [[ARML, FOREL, HANDL, FINGL, -1], [ARMR, FORER, HANDR, FINGR, 1]] as const) {
    // Each hand in turn: forward and back, up and down.
    const w = p.tend, t = p.time * 5 + (s > 0 ? Math.PI : 0) + p.seed * 7; point_(arm, J, fore, s * 0.18, -1, -0.45 - 0.12 * Math.sin(t), w); point_(fore, J, hand, s * -0.2, -0.05 + 0.22 * Math.sin(t * 1.3), -1, w);
    D.set(G.subarray(fore * 4, fore * 4 + 4)); blend(hand, w); mul(G, fing * 4, G, hand * 4, L, fing * 4);
  }
  if (p.carry > 0.01) for (const [arm, fore, hand, fing, s] of [[ARML, FOREL, HANDL, FINGL, -1], [ARMR, FORER, HANDR, FINGR, 1]] as const) {
    // Elbows bent by the ribs, forearms forward, and each palm turned up flat under its side of the load. The forearm takes half the turn, as a real one does.
    const w = p.carry, roll = s * 0.75 * w; point_(arm, J, fore, s * 0.2, -1, -0.24, w); point_(fore, J, hand, s * -0.1, -0.15, -1, w);
    mul(D, 0, turn(0, 0, -1, roll), 0, G, fore * 4); G.set(D.subarray(0, 4), fore * 4);
    D.set(G.subarray(fore * 4, fore * 4 + 4)); blend(hand, w); mul(D, 0, turn(0, 0, -1, roll), 0, G, hand * 4); G.set(D.subarray(0, 4), hand * 4); mul(D, 0, turn(1, 0, 0, 0.18 * w), 0, G, hand * 4); G.set(D.subarray(0, 4), hand * 4); mul(G, fing * 4, G, hand * 4, L, fing * 4);
  }
  const legs = J[HIPS * 3 + 1] / 0.884, seatY = p.seat / tall + 0.105;
  if (p.sit > 0.01) {
    const w = p.sit, rides = !!p.astride, upperFree = rides || p.busy === 1 ? 1 : 1 - (p.upper?.weight ?? 0), knee = J[SHINL * 3 + 1], drop = Math.max(-0.45, Math.min(0.12, (knee - seatY) / 0.42)), hands = (p.busy > 0 && p.busy < 1 ? w * p.busy : w) * upperFree, loose = Math.min(0.2, Math.max(0, J[LEGR + 1] - 0.07) * 2.6), reach = p.busy === 1 ? 0.02 : -0.42 + loose; // hands lie on top of the cloth
    if (rides) for (let b = 0; b < BONES; b++) { let q = b; while (q > CHEST) q = PARENT[q]; if (q !== CHEST) continue; mul(D, 0, turn(1, 0, 0, b === NECK || b === HEADB ? -0.12 : -0.32), 0, G, b * 4); G.set(D.subarray(0, 4), b * 4); }
    for (const [thigh, shin, foot, toe, arm, fore, hand, fing, s] of [[THIGHL, SHINL, FOOTL, TOEL, ARML, FOREL, HANDL, FINGL, -1], [THIGHR, SHINR, FOOTR, TOER, ARMR, FORER, HANDR, FINGR, 1]] as const) {
      point_(thigh, J, shin, s * (rides ? 0.34 : 0.12 + 0.1 * p.seed), drop, -1, w); point_(shin, J, foot, s * 0.05, -1, rides ? 0.12 : s * (p.seed - 0.5) * 0.35 + (drop < -0.2 ? 0.3 : -0.05), w);
      if (p.pedal !== undefined) { const long = (a: number, b: number) => Math.hypot(J[b * 3] - J[a * 3], J[b * 3 + 1] - J[a * 3 + 1], J[b * 3 + 2] - J[a * 3 + 2]), [tf, tu, sf, su] = pedalLeg(p.pedal, s, tall, seatY, long(thigh, shin), long(shin, foot)); point_(thigh, J, shin, s * 0.03, tu, -tf, w); point_(shin, J, foot, 0, su, -sf, w); }
      for (const b of [foot, toe]) { D.fill(0); D[3] = 1; blend(b, w); }
      const a = s > 0 ? hands * (1 - p.phone) : hands; if (a < 0.01) continue;
      point_(arm, J, fore, s * 0.16, -1, rides ? -0.85 : p.busy === 1 ? -0.42 : -0.3, a); point_(fore, J, hand, s * (rides ? -0.02 : -0.28), rides ? -0.25 : reach, -1, a);
      mul(D, 0, G, fore * 4, L, hand * 4); norm(D, 0); D.set(G.subarray(fore * 4, fore * 4 + 4)); blend(hand, a); mul(G, fing * 4, G, hand * 4, L, fing * 4);
    }
  }
  const limp = falling * Math.max(0, Math.min(1, ((p.b.clip === 'fall' ? p.b.t : p.a.t) / length('fall') - 0.14) / 0.28)); // done as the body lands
  if (limp > 0.01) joints(J, legs);
  if (limp > 0.01) for (const [arm, fore, hand, fing] of [[ARML, FOREL, HANDL, FINGL], [ARMR, FORER, HANDR, FINGR]]) { // arms drop to the floor beside them
    const [ux, uz] = heading(arm, J, fore), [vx, vz] = heading(fore, J, hand), gx = vx + ux * 0.6, gz = vz + uz * 0.6, sink = Math.min(0.9, Math.max(0, (P[arm * 3 + 1] - 0.05) / 0.5)), slope = -sink / Math.sqrt(1 - sink * sink);
    point_(arm, J, fore, ux, slope, uz, limp); point_(fore, J, hand, gx, slope * (Math.hypot(gx, gz) || 1), gz, limp);
    G.copyWithin(hand * 4, fore * 4, fore * 4 + 4); mul(G, fing * 4, G, hand * 4, L, fing * 4);
  }
  if (detail === 0 && falling < 1) { joints(J, legs); clear(J, ARML, FOREL, HANDL, FINGL, 1 - falling); clear(J, ARMR, FORER, HANDR, FINGR, 1 - falling); }
  mul(G, TIPL * 4, G, FINGL * 4, L, TIPL * 4); mul(G, TIPR * 4, G, FINGR * 4, L, TIPR * 4);
  // Joints follow their parents, then the lowest foot is put on the floor.
  joints(J, legs);
  const low = Math.min(P[FOOTL * 3 + 1] - J[FOOTL * 3 + 1], P[FOOTR * 3 + 1] - J[FOOTR * 3 + 1], P[TOEL * 3 + 1] - J[TOEL * 3 + 1], P[TOER * 3 + 1] - J[TOER * 3 + 1]);
  const running = (p.a.clip === 'run' ? 1 - p.mix : 0) + (p.b.clip === 'run' ? p.mix : 0), lift = -(low < 0 ? low : low * (1 - running)) * (1 - falling) + falling * 0.03, rise = p.sit > 0.01 ? lift + (seatY - P[1] - lift) * p.sit : lift;
  if (p.footLock) footHold(p.footLock, J, tall, x, z, yaw, rise, detail === 0 && falling < 0.01 && p.sit < 0.01 && !p.astride);
  if (p.reach && detail < 2) for (const side of [1, 0] as const) {
    const r = p.reach[side ? 0 : 1]; if (r && r.w > 0.01) armIK(J, side, legs, r.x / tall, r.y / tall - rise, r.z / tall, r.w, r.d);
  }
  const c = Math.cos(yaw), s = Math.sin(yaw), k = tall;
  if (p.reach && p.grip) for (const side of [1, 0] as const) {
    const o = side ? 0 : 6, g = p.grip; heldAt(J, side, g, o); g[12 + o / 6] = slanted[side];
    const gx = g[o], gy = g[o + 1] + rise, gz = g[o + 2], dx = g[o + 3], dz = g[o + 5];
    g[o] = x + k * (c * gx + s * gz); g[o + 1] = y + k * gy; g[o + 2] = z + k * (c * gz - s * gx); g[o + 3] = c * dx + s * dz; g[o + 5] = c * dz - s * dx;
  }
  for (let b = 0; b < BONES; b++) {
    const i = b * 4, qx = G[i], qy = G[i + 1], qz = G[i + 2], w = G[i + 3], jx = J[b * 3], jy = J[b * 3 + 1], jz = J[b * 3 + 2], o = at + b * 12;
    const m0 = 1 - 2 * (qy * qy + qz * qz), m1 = 2 * (qx * qy - qz * w), m2 = 2 * (qx * qz + qy * w), m3 = 2 * (qx * qy + qz * w), m4 = 1 - 2 * (qx * qx + qz * qz), m5 = 2 * (qy * qz - qx * w), m6 = 2 * (qx * qz - qy * w), m7 = 2 * (qy * qz + qx * w), m8 = 1 - 2 * (qx * qx + qy * qy);
    const tx = P[b * 3] - (m0 * jx + m1 * jy + m2 * jz), ty = P[b * 3 + 1] + rise - (m3 * jx + m4 * jy + m5 * jz), tz = P[b * 3 + 2] - (m6 * jx + m7 * jy + m8 * jz);
    out[o] = k * (c * m0 + s * m6); out[o + 1] = k * (c * m1 + s * m7); out[o + 2] = k * (c * m2 + s * m8); out[o + 3] = x + k * (c * tx + s * tz);
    out[o + 4] = k * m3; out[o + 5] = k * m4; out[o + 6] = k * m5; out[o + 7] = y + k * ty;
    out[o + 8] = k * (c * m6 - s * m0); out[o + 9] = k * (c * m7 - s * m1); out[o + 10] = k * (c * m8 - s * m2); out[o + 11] = z + k * (c * tz - s * tx);
  }
}
