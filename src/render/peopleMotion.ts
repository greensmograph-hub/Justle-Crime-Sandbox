import { HEAD } from './peopleData';
import { BONES, GIRTH, LEGR, PARENT, POINTS, bone, i16, point } from './peopleBody';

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
export interface Pose {
  a: Doing; b: Doing; /** How much of `b` shows, 0 to 1. */ mix: number;
  phone: number; aim: number; aimPitch: number; fist: number; /** How far the head is dipped in a nod. */ nod?: number; /** Where they look, relative to the body, and how firmly. */ look: number; lookUp: number; gaze: number; hurt: number; seed: number;
  /** How far into sitting down, the height of the seat, and what the arms do: 0 in the lap, 1 on a desk, between for talking with them. */ sit: number; seat: number; busy: number; /** Hands in the air. */ yield: number; /** Working at something at waist height, and the clock their hands move to. */ tend: number; time: number; /** Both arms round a crate held in front. */ carry: number; /** Seated on a motorcycle: knees apart, bent forward to the bars. */ astride?: number;
}
const L = new Float32Array(BONES * 4), G = new Float32Array(BONES * 4), hip = new Float32Array(3), P = new Float32Array(BONES * 3), A = new Float32Array(4), D = new Float32Array(4), T = new Float32Array(4);

/** Adds one clip at one moment into the local pose, with a weight. */
function sample(c: Track, t: number, once: boolean, w: number, first: boolean) {
  let f = t * c.fps, i: number, j: number;
  if (once) { f = Math.min(f, c.n - 1.001); i = Math.floor(f); j = i + 1; } else { f = ((f % c.n) + c.n) % c.n; i = Math.floor(f) % c.n; j = (i + 1) % c.n; }
  const k = f - Math.floor(f), m = DRIVEN.length * 4, q = c.q, ia = i * m, ja = j * m;
  for (let d = 0; d < DRIVEN.length; d++) {
    const b = DRIVEN[d] * 4, p = ia + d * 4, r = ja + d * 4, s = q[p] * q[r] + q[p + 1] * q[r + 1] + q[p + 2] * q[r + 2] + q[p + 3] * q[r + 3] < 0 ? -k : k, u = 1 - k;
    let x = q[p] * u + q[r] * s, y = q[p + 1] * u + q[r + 1] * s, z = q[p + 2] * u + q[r + 2] * s, o = q[p + 3] * u + q[r + 3] * s;
    let l = w / 32767; if (!first && x * L[b] + y * L[b + 1] + z * L[b + 2] + o * L[b + 3] < 0) l = -l;
    if (first) { L[b] = x * l; L[b + 1] = y * l; L[b + 2] = z * l; L[b + 3] = o * l; } else { L[b] += x * l; L[b + 1] += y * l; L[b + 2] += z * l; L[b + 3] += o * l; }
  }
  for (let d = 0; d < 3; d++) { const v = ((c.h[i * 3 + d] * (1 - k) + c.h[j * 3 + d] * k) / 15000) * w; if (first) hip[d] = v; else hip[d] += v; }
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
  turn(cx / s, cy / s, cz / s, Math.asin(Math.min(1, s)) * w); for (const o of list) { mul(D, 0, A, 0, G, o * 4); G.set(D, o * 4); }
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
/**
 * Works out where every bone is and writes one 3x4 matrix each, as three rows of four, starting at `at`.
 * `J` holds the person's own joints at rest.
 */
export function solve(p: Pose, J: Float32Array, tall: number, x: number, y: number, z: number, yaw: number, out: Float32Array, at: number) {
  const two = p.mix > 0.001;
  sample(CLIPS[p.a.clip], p.a.t, !!p.a.once, two ? 1 - p.mix : 1, true); if (two) sample(CLIPS[p.b.clip], p.b.t, !!p.b.once, p.mix, false);
  if (p.phone > 0.01) { // only the arm and head hold the call; the legs carry on
    const f = Math.floor(p.a.t * 6) % PHONE.n, m = DRIVEN.length * 4;
    for (const b of ARM_R) { const s = f * m + SLOT[b] * 4, w = p.phone * (b === NECK || b === HEADB ? 0.6 : 1), i = b * 4, q = PHONE.q; const g = (q[s] * L[i] + q[s + 1] * L[i + 1] + q[s + 2] * L[i + 2] + q[s + 3] * L[i + 3] < 0 ? -w : w) / 32767; for (let k = 0; k < 4; k++) L[i + k] = L[i + k] * (1 - w) + q[s + k] * g; }
  }
  wrist(J, FOREL, HANDL); wrist(J, FORER, HANDR);
  // Fingers rest a little curled toward the palm, and close at both joints into a fist or round a grip.
  for (const [f, tip, s] of [[FINGL, TIPL, 0], [FINGR, TIPR, 1]] as const) {
    const a = K1[s] * 3, b = K5[s] * 3, dx = J[b] - J[a], dy = J[b + 1] - J[a + 1], dz = J[b + 2] - J[a + 2], l = Math.hypot(dx, dy, dz) || 1, close = Math.max(p.fist, s ? Math.max(p.phone * 0.62, p.aim * 0.9) : p.aim * 0.8), side = s ? -1 : 1;
    turn(dx / l, dy / l, dz / l, (0.16 + 1.15 * close) * side); L.set(A, f * 4); turn(dx / l, dy / l, dz / l, (0.22 + 1.45 * close) * side); L.set(A, tip * 4);
  }
  for (let b = 0; b < BONES; b++) { norm(L, b * 4); const q = PARENT[b]; if (q < 0) G.set(L.subarray(0, 4), 0); else mul(G, b * 4, G, q * 4, L, b * 4); }
  const falling = p.b.clip === 'fall' ? p.mix : p.a.clip === 'fall' ? 1 - p.mix : 0;
  if (falling < 1) { stand(J, THIGHL, SHINL, FOOTL, TOEL, 1 - falling); stand(J, THIGHR, SHINR, FOOTR, TOER, 1 - falling); }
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
    const w = p.sit, knee = J[SHINL * 3 + 1], drop = Math.max(-0.45, Math.min(0.12, (knee - seatY) / 0.42)), hands = p.busy > 0 && p.busy < 1 ? w * p.busy : w, loose = Math.min(0.2, Math.max(0, J[LEGR + 1] - 0.07) * 2.6), reach = p.busy === 1 ? 0.02 : -0.42 + loose; // hands lie on top of the cloth
    const rides = !!p.astride;
    if (rides) for (let b = 0; b < BONES; b++) { let q = b; while (q > CHEST) q = PARENT[q]; if (q !== CHEST) continue; mul(D, 0, turn(1, 0, 0, b === NECK || b === HEADB ? -0.12 : -0.32), 0, G, b * 4); G.set(D.subarray(0, 4), b * 4); }
    for (const [thigh, shin, foot, toe, arm, fore, hand, fing, s] of [[THIGHL, SHINL, FOOTL, TOEL, ARML, FOREL, HANDL, FINGL, -1], [THIGHR, SHINR, FOOTR, TOER, ARMR, FORER, HANDR, FINGR, 1]] as const) {
      point_(thigh, J, shin, s * (rides ? 0.34 : 0.12 + 0.1 * p.seed), drop, -1, w); point_(shin, J, foot, s * 0.05, -1, rides ? 0.12 : s * (p.seed - 0.5) * 0.35 + (drop < -0.2 ? 0.3 : -0.05), w);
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
  if (falling < 1) { joints(J, legs); clear(J, ARML, FOREL, HANDL, FINGL, 1 - falling); clear(J, ARMR, FORER, HANDR, FINGR, 1 - falling); }
  mul(G, TIPL * 4, G, FINGL * 4, L, TIPL * 4); mul(G, TIPR * 4, G, FINGR * 4, L, TIPR * 4);
  // Joints follow their parents, then the lowest foot is put on the floor.
  joints(J, legs);
  const low = Math.min(P[FOOTL * 3 + 1] - J[FOOTL * 3 + 1], P[FOOTR * 3 + 1] - J[FOOTR * 3 + 1], P[TOEL * 3 + 1] - J[TOEL * 3 + 1], P[TOER * 3 + 1] - J[TOER * 3 + 1]);
  const running = (p.a.clip === 'run' ? 1 - p.mix : 0) + (p.b.clip === 'run' ? p.mix : 0), lift = -(low < 0 ? low : low * (1 - running)) * (1 - falling) + falling * 0.03, rise = p.sit > 0.01 ? lift + (seatY - P[1] - lift) * p.sit : lift;
  const c = Math.cos(yaw), s = Math.sin(yaw), k = tall;
  for (let b = 0; b < BONES; b++) {
    const i = b * 4, qx = G[i], qy = G[i + 1], qz = G[i + 2], w = G[i + 3], jx = J[b * 3], jy = J[b * 3 + 1], jz = J[b * 3 + 2], o = at + b * 12;
    const m0 = 1 - 2 * (qy * qy + qz * qz), m1 = 2 * (qx * qy - qz * w), m2 = 2 * (qx * qz + qy * w), m3 = 2 * (qx * qy + qz * w), m4 = 1 - 2 * (qx * qx + qz * qz), m5 = 2 * (qy * qz - qx * w), m6 = 2 * (qx * qz - qy * w), m7 = 2 * (qy * qz + qx * w), m8 = 1 - 2 * (qx * qx + qy * qy);
    const tx = P[b * 3] - (m0 * jx + m1 * jy + m2 * jz), ty = P[b * 3 + 1] + rise - (m3 * jx + m4 * jy + m5 * jz), tz = P[b * 3 + 2] - (m6 * jx + m7 * jy + m8 * jz);
    out[o] = k * (c * m0 + s * m6); out[o + 1] = k * (c * m1 + s * m7); out[o + 2] = k * (c * m2 + s * m8); out[o + 3] = x + k * (c * tx + s * tz);
    out[o + 4] = k * m3; out[o + 5] = k * m4; out[o + 6] = k * m5; out[o + 7] = y + k * ty;
    out[o + 8] = k * (c * m6 - s * m0); out[o + 9] = k * (c * m7 - s * m1); out[o + 10] = k * (c * m8 - s * m2); out[o + 11] = z + k * (c * tz - s * tx);
  }
}
