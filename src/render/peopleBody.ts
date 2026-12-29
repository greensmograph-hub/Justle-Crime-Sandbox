import { BLOB, HEAD } from './peopleData';
import { BLOB as MORE, SHAPES } from './peopleShapes';
import { BOTTOMS, CUT, HAIR, HAIRS, FALL, HAT, HATS, LEG, SHOE, SKIRT, TOPS, WIDTH, type Bottom, type Crown, type Cut, type Hair, type Hat, type Look, type Top } from './peopleWear';
export type * from './peopleWear';

/**
 * Bodies. Everybody shares one triangulation, and is a blend of measured human shapes (sex, age, build, ancestry and
 * face) with clothes worked out over the top. Nothing is stored per person: `dress` turns a look into vertices.
 */
const raw = Uint8Array.from(atob(BLOB), c => c.charCodeAt(0)).buffer;
type Name = keyof typeof HEAD.at;
const AT = HEAD.at as unknown as Record<Name, [number, number]>;
export const u8 = (k: Name) => new Uint8Array(raw, ...AT[k]), i8 = (k: Name) => new Int8Array(raw, ...AT[k]), i16 = (k: Name) => new Int16Array(raw, ...AT[k]), u16 = (k: Name) => new Uint16Array(raw, ...AT[k]);
/** Bones that the packed data lacks: the fingers from their middle joint on, so that a hand can close. They sit between the packed bones and the points. */
const PACKED = HEAD.bones, NAMES: readonly string[] = [...HEAD.names, 'tipL', 'tipR'], TIPS = NAMES.length - PACKED;
export const PARENT: readonly number[] = [...HEAD.parent, NAMES.indexOf('fingL'), NAMES.indexOf('fingR')];
const widen = (a: ArrayLike<number>, scale: number) => { const from = (HEAD.verts + PACKED) * 3, out = new Float32Array(a.length + TIPS * 3); for (let i = 0; i < a.length; i++) out[i < from ? i : i + TIPS * 3] = a[i] * scale; return out; };
const metres = (k: Name) => widen(i16(k), 1 / 15000), CHANGE: Record<string, Float32Array> = {}, change = (k: Name) => (CHANGE[k] ??= widen(i8(k), (HEAD.shapes as Record<string, number>)[k]));

/** The shapes that `tools/people/shapes.py` added, unpacked: which vertices move, how far, and the size of a step. */
const EXTRA = (() => {
  const b = Uint8Array.from(atob(MORE), c => c.charCodeAt(0)), out: Record<string, { at: Uint16Array; by: Int8Array; step: number }> = {};
  for (const [k, [from, gaps, n, step]] of Object.entries(SHAPES)) { const at = new Uint16Array(n); let v = 0, i = 0; for (let q = from; q < from + gaps; q++) { v += b[q]; if (b[q] < 255) at[i++] = v < HEAD.verts + PACKED ? v : v + TIPS; } out[k] = { at, by: new Int8Array(b.buffer, from + gaps, n * 3), step }; }
  return out;
})();
// Reuse the existing seam, knit, drawstring, pocket and stripe shading.
const topPaint: Partial<Record<Top, Top>> = { tallTee: 'tee', crewneck: 'sweater', looseHoodie: 'hoodie' };
const legPaint: Partial<Record<Bottom, Bottom>> = { wideCargo: 'cargo', wideTrack: 'trackpants', wideJeans: 'baggy' };
export const topId = (t: Top) => TOPS.indexOf(topPaint[t] ?? t);
export const bottomId = (b: Bottom) => BOTTOMS.indexOf(legPaint[b] ?? b);
export const hairId = (h: Hair) => HAIRS.indexOf(h), hatId = (h: Hat) => HATS.indexOf(h), cutOf = (t: Top): Cut => CUT[t], legEnd = (b: Bottom) => LEG[b][3], skirted = (b: Bottom) => b in SKIRT;

// ---------- the parts every person has beyond their skin: a hem, falling hair, a peak, glasses and something in the hand
export const KIND = { body: 0, eyeL: 1, eyeR: 2, hem: 3, drape: 4, peak: 5, glasses: 6, prop: 7, crown: 8, neck: 9, bag: 10, stick: 11, ear: 12, cuff: 13, leg: 14 } as const;
const HEM = { cols: 16, rows: 4 }, DRAPE = { cols: 11, rows: 6 }, PEAK = { cols: 8, rows: 2 }, CROWN = { cols: 16, rows: 7 }, NECK = { cols: 14, rows: 4 }, BAG = { cols: 6, rows: 5, n: 3 }, CUFF = { cols: 12, rows: 2, n: 4 }, LEGEND = { cols: 16, rows: 2, n: 2 };
export const BODY = HEAD.verts, BONES = NAMES.length, POINTS = BONES + HEAD.points.length;
export const PROP0 = BODY + HEM.cols * HEM.rows + DRAPE.cols * DRAPE.rows + PEAK.cols * PEAK.rows + 16;
const HEM0 = BODY, DRAPE0 = HEM0 + HEM.cols * HEM.rows, PEAK0 = DRAPE0 + DRAPE.cols * DRAPE.rows, GLASS0 = PEAK0 + PEAK.cols * PEAK.rows, CROWN0 = PROP0 + 16, NECK0 = CROWN0 + CROWN.cols * CROWN.rows, BAG0 = NECK0 + NECK.cols * NECK.rows, STICK0 = BAG0 + BAG.cols * BAG.rows * BAG.n, EAR0 = STICK0 + 8, CUFF0 = EAR0 + 12, LEGEND0 = CUFF0 + CUFF.cols * CUFF.rows * CUFF.n;
/** Where the vertices of each part begin and end, for the checks in test/people.test.ts. */
export const PARTS = { hem: [HEM0, DRAPE0], drape: [DRAPE0, PEAK0], crown: [CROWN0, NECK0], neck: [NECK0, BAG0], bag: [BAG0, STICK0], cuff: [CUFF0, CUFF0 + CUFF.cols * CUFF.rows * CUFF.n] } as const;
export const VERTS = LEGEND0 + LEGEND.cols * LEGEND.rows * LEGEND.n, WIDE = 64, HIGH = Math.ceil(VERTS / WIDE);
export const bone = (n: string) => NAMES.indexOf(n), point = (n: string) => BONES + (HEAD.points as readonly string[]).indexOf(n);

const REF = metres('ref'), BASE = { m: metres('male'), f: metres('female') }, ARM = Float32Array.from(i8('arm'), v => v / 80), W = u8('weight'), B = u8('bone'), EYE = u8('eye');
const share = (v: number, set: number[]) => { let s = 0; for (let k = 0; k < 3; k++) if (set.includes(B[v * 3 + k])) s += W[v * 3 + k]; return s / 255; };
const set = (...n: string[]) => n.map(bone), HEADW = new Float32Array(BODY), HANDW = new Float32Array(BODY), FOOTW = new Float32Array(BODY), LEGW = new Float32Array(BODY), FINGW = new Float32Array(BODY);
for (let v = 0; v < BODY; v++) { HEADW[v] = share(v, set('head')); HANDW[v] = share(v, set('handL', 'fingL', 'handR', 'fingR')); FOOTW[v] = share(v, set('footL', 'toeL', 'footR', 'toeR')); LEGW[v] = share(v, set('thighL', 'shinL', 'thighR', 'shinR')); FINGW[v] = share(v, set('fingL', 'fingR')); }
export const FACE = { z: HEAD.faceInfo[0], y0: HEAD.faceInfo[1], y1: HEAD.faceInfo[2], mouth: HEAD.faceInfo[3], size: HEAD.face, map: () => new Uint8Array(raw, ...AT.face) };
const SIDES = ['L', 'R'] as const, FINGERS = new Float32Array(BODY);
/**
 * The hand as it was modelled is a flat star. Here the thumb comes in beside the palm and the fingers fill out a little.
 * Also finds how much of each finger lies past its middle joint, for the bones that close a fist.
 */
for (const body of [REF, BASE.m, BASE.f]) for (const s of SIDES) {
  const J = (n: number) => [0, 1, 2].map(j => body[(BODY + n) * 3 + j]), sub = (a: number[], b: number[]) => a.map((x, i) => x - b[i]), dot = (a: number[], b: number[]) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], unit = (a: number[]) => { const l = Math.hypot(...a); return a.map(x => x / l); }, cross = (a: number[], b: number[]) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const hand = J(bone(`hand${s}`)), knuckle = J(bone(`fing${s}`)), tip = J(HEAD.points.indexOf(`finger3-3.${s}____tail`) + BONES), first = J(HEAD.points.indexOf(`finger2-1.${s}____head`) + BONES), last = J(HEAD.points.indexOf(`finger5-1.${s}____head`) + BONES);
  const f = unit(sub(knuckle, hand)), across = sub(last, first), e = unit(sub(across, f.map(x => x * dot(across, f)))), palm = cross(f, e).map(x => x * (s === 'L' ? -1 : 1)), long = sub(tip, knuckle), reach = Math.hypot(...long), along = unit(long), own = set(`hand${s}`, `fing${s}`), fing = set(`fing${s}`);
  const edge = dot(sub(first, hand), e), root = hand.map((x, i) => x + f[i] * 0.022 + e[i] * (edge + 0.006)), axis = unit(palm.map((x, i) => x * (s === 'L' ? -1 : 1) + f[i] * (s === 'L' ? 0.5 : -0.5))), turned = 0.5;
  for (let v = 0; v < BODY; v++) {
    const w = share(v, own); if (w < 0.5) continue; const q = [0, 1, 2].map(j => body[v * 3 + j]), finger = share(v, fing);
    if (finger > 0.3) { const d = sub(q, knuckle), t = dot(d, along) / reach, low = Math.max(0, dot(d, e) / 0.04); FINGERS[v] = Math.min(1, Math.max(0, (t - 0.36 + 0.1 * low) / 0.14)); continue; }
    const d = sub(q, root), out = -dot(d, e), t = Math.min(1, Math.max(0, out / 0.018)), k = t * t * (3 - 2 * t) * turned; if (k <= 0) continue;
    const c = Math.cos(k), n = Math.sin(k), x = cross(axis, d), a = dot(axis, d) * (1 - c); for (let j = 0; j < 3; j++) body[v * 3 + j] = root[j] + d[j] * c + x[j] * n + axis[j] * a;
  }
}
const EYES = [BODY + point('eye.L____head'), BODY + point('eye.R____head')], EYE_Y = REF[EYES[0] * 3 + 1];

const SHOD = (() => { const ao = u8('ao'); return Uint8Array.from({ length: BODY }, (_, v) => +(FOOTW[v] > 0.99 && ao[v] === 253 && REF[v * 3 + 1] < 0.16)); })();
// The shoes were modelled as round tubes that end in a point. This gives them a flat sole as wide as the shoe, and a blunt toe.
{
  const rings = new Map<string, number[]>(); for (let v = 0; v < BODY; v++) if (SHOD[v]) { const key = `${REF[v * 3] > 0}${REF[v * 3 + 2].toFixed(3)}`; rings.set(key, [...(rings.get(key) ?? []), v]); }
  const flat = [...rings.values()].map(ring => ring.map(v => ({ v, low: REF[v * 3 + 1] < 0.012, tip: REF[v * 3 + 2] < -0.21, x: REF[v * 3] })));
  for (const body of [REF, BASE.m, BASE.f]) for (const ring of flat) {
    const xs = ring.map(q => body[q.v * 3]), lo = Math.min(...xs), hi = Math.max(...xs), tip = ring[0].tip, c = tip ? lo + (hi - lo) * 0.42 : (lo + hi) / 2, mid = ring.reduce((n, q) => n + q.x, 0) / ring.length, half = tip ? 0.024 : (hi - lo) / 2;
    for (const q of ring) { const i = q.v * 3; if (q.low) { body[i] = c + (q.x >= mid - 0.003 ? 1 : -1) * half * 0.9; body[i + 1] = 0.001; } else if (tip) body[i] = c + (q.x >= mid ? 1 : -1) * half * (REF[i + 1] > 0.04 ? 0.85 : 1); }
  }
}
const BODY_Z = REF[(BODY + bone('spine')) * 3 + 2];

/** A point on a rounded box, a unit across each way from its middle. */
function pillow(c: number, r: number): [number, number, number] { const a = (c + 0.5) / BAG.cols * Math.PI * 2, b = (r / (BAG.rows - 1) - 0.5) * Math.PI, q = (v: number) => Math.sign(v) * Math.abs(v) ** 0.45; return [q(Math.cos(b)) * q(Math.sin(a)), q(Math.sin(b)), q(Math.cos(b)) * q(Math.cos(a))]; }
/** A point round the bone of an arm: how far down the arm (0 at the shoulder, 1 at the wrist), which way round, and how far from the bone. */
function cuffAt(from: Float32Array, s: 'L' | 'R', long: boolean, m: number, c: number, r: number): [number, number, number] {
  const J = (n: string, j: number) => from[(BODY + bone(n + s)) * 3 + j], a = long ? 'fore' : 'arm', b = long ? 'hand' : 'fore', t = m * 2 - (long ? 1 : 0), e = [0, 1, 2].map(j => J(b, j) - J(a, j)), l = Math.hypot(...e), d = e.map(x => x / l), g = Math.hypot(d[0], d[1]), u = [-d[1] / g, d[0] / g, 0], w = [d[1] * u[2] - d[2] * u[1], d[2] * u[0] - d[0] * u[2], d[0] * u[1] - d[1] * u[0]], k = c / CUFF.cols * Math.PI * 2;
  return [0, 1, 2].map(j => J(a, j) + e[j] * t + (u[j] * Math.cos(k) + w[j] * Math.sin(k)) * r) as [number, number, number];
}
/** Per-vertex data that never changes: average position, kind, bones, arm position and shade. */
function fixed() {
  const ref = new Float32Array(VERTS * 3), info = new Float32Array(VERTS * 3), bones = new Uint8Array(VERTS * 4), weights = new Uint8Array(VERTS * 4), ao = u8('ao');
  ref.set(REF.subarray(0, BODY * 3));
  const put = (v: number, kind: number, a: number, shade: number, w: [string, number][]) => { info.set([kind, a, shade], v * 3); let t = 0; w.forEach(([n, k], i) => { bones[v * 4 + i] = bone(n); weights[v * 4 + i] = Math.round(k * 255); t += Math.round(k * 255); }); weights[v * 4] += 255 - t; };
  for (let v = 0; v < BODY; v++) {
    const e = EYE[v] ? (REF[v * 3] * REF[EYES[0] * 3] > 0 ? 0 : 1) : -1;
    // Shoes are separate tubes over the feet, all lit alike, so the shader can tell them from the ankle inside.
    info.set([e < 0 ? 0 : KIND.eyeL + e, SHOD[v] ? -0.6 : ARM[v], ao[v] / 255], v * 3);
    for (let k = 0; k < 3; k++) { bones[v * 4 + k] = B[v * 3 + k]; weights[v * 4 + k] = W[v * 3 + k]; }
    if (FINGERS[v] > 0) { // the end of a finger takes the place of the bone that matters least here
      const at = v * 4, k = [0, 1, 2].find(q => bones[at + q] === bone('fingL') || bones[at + q] === bone('fingR'))!, least = [0, 1, 2].filter(q => q !== k).sort((x, y) => weights[at + x] - weights[at + y])[0]; weights[at + k] += weights[at + least];
      weights[at + least] = Math.round(weights[at + k] * FINGERS[v]); weights[at + k] -= weights[at + least]; bones[at + least] = bones[at + k] === bone('fingL') ? bone('tipL') : bone('tipR');
    }
    if (e >= 0) for (let k = 0; k < 3; k++) ref[v * 3 + k] = (REF[v * 3 + k] - REF[EYES[e] * 3 + k]) / 0.0125;
  }
  // Where a part of its own goes on from the cloth of the body, it moves with that cloth and is lit like it.
  const like = (at: number[], f: (v: number) => boolean): [string, number][] => { const sum = new Float32Array(BONES); for (let v = 0; v < BODY; v++) if (f(v)) { const near = Math.exp(-((REF[v * 3] - at[0]) ** 2 + (REF[v * 3 + 1] - at[1]) ** 2 + (REF[v * 3 + 2] - at[2]) ** 2) / 0.0008); for (let k = 0; k < 3; k++) sum[B[v * 3 + k]] += W[v * 3 + k] * near; } const top = [...sum.keys()].sort((x, y) => sum[y] - sum[x]).slice(0, 3), all = top.reduce((n, b) => n + sum[b], 0); return top.map(b => [NAMES[b], sum[b] / all]); };
  const shade = (f: (v: number) => boolean) => { let s = 0, n = 0; for (let v = 0; v < BODY; v++) if (f(v)) { s += ao[v]; n++; } return s / n / 255; };
  const dim = shade(v => ARM[v] < 0 && HANDW[v] < 0.1 && Math.abs(REF[v * 3 + 1] - 1.04) < 0.03);
  for (let r = 0; r < HEM.rows; r++) for (let c = 0; c < HEM.cols; c++) {
    const v = HEM0 + r * HEM.cols + c, t = r / (HEM.rows - 1), a = (c / HEM.cols) * Math.PI * 2, side = Math.min(1, Math.max(0, 0.5 - Math.sin(a) * 1.1)), leg = t * 0.72;
    ref.set([Math.sin(a), t, -Math.cos(a)], v * 3); put(v, KIND.hem, t, r ? 0.95 - t * 0.1 : dim, r ? [['hips', 1 - leg], ['thighL', leg * side], ['thighR', leg * (1 - side)]] : like([Math.sin(a) * 0.15, 1.04, BODY_Z - Math.cos(a) * 0.11], u => ARM[u] < 0 && HANDW[u] < 0.1));
  }
  for (let r = 0; r < DRAPE.rows; r++) for (let c = 0; c < DRAPE.cols; c++) {
    const v = DRAPE0 + r * DRAPE.cols + c, t = r / (DRAPE.rows - 1), body = Math.max(0, t * 1.25 - 0.45);
    ref.set([c / (DRAPE.cols - 1) - 0.5, t, 0], v * 3); put(v, KIND.drape, t, 0.9 - t * 0.15, [['head', 1 - body], ['neck', body * 0.4], ['chest', body * 0.6]]);
  }
  for (let v = PEAK0; v < CROWN0; v++) { const k = v < GLASS0 ? KIND.peak : v < PROP0 ? KIND.glasses : KIND.prop, i = v - PEAK0; if (k === KIND.glasses) { const c = (v - GLASS0) % 4; ref.set([c === 1 || c === 2 ? 1 : 0, c > 1 ? 1 : 0, Math.floor((v - GLASS0) / 4)], v * 3); } else ref.set([i % PEAK.cols, Math.floor(i / PEAK.cols), v - PROP0], v * 3); put(v, k, 0, 1, [[k === KIND.prop ? 'handR' : 'head', 1]]); }
  const ring = (at: number, g: { cols: number; rows: number }, kind: number, w: (t: number) => [string, number][]) => { for (let r = 0; r < g.rows; r++) for (let c = 0; c < g.cols; c++) { const v = at + r * g.cols + c, t = r / (g.rows - 1), a = (c / g.cols) * Math.PI * 2; ref.set([Math.sin(a), t, -Math.cos(a)], v * 3); put(v, kind, t, 1, w(t)); } };
  ring(CROWN0, CROWN, KIND.crown, () => [['head', 1]]); ring(NECK0, NECK, KIND.neck, () => [['chest', 0.6], ['neck', 0.4]]);
  for (let n = 0; n < BAG.n; n++) for (let r = 0; r < BAG.rows; r++) for (let c = 0; c < BAG.cols; c++) { const v = BAG0 + (n * BAG.rows + r) * BAG.cols + c, [x, y, z] = pillow(c, r); ref.set([x, y, z], v * 3); put(v, KIND.bag, n, 1, n ? [['hips', 1]] : [['chest', 0.75], ['spine', 0.25]]); }
  for (let v = STICK0; v < CUFF0; v++) { ref.set([v < EAR0 ? (v - STICK0) & 1 : 0, 0, 0], v * 3); put(v, v < EAR0 ? KIND.stick : KIND.ear, 0, 1, [['head', 1]]); }
  const sleeve = [0.24, 0.8].map(m => shade(v => Math.abs(ARM[v] - m) < 0.05));
  // The ends of sleeves: a short one and a long one for each arm.
  for (let n = 0; n < CUFF.n; n++) for (let r = 0; r < CUFF.rows; r++) for (let c = 0; c < CUFF.cols; c++) { const v = CUFF0 + (n * CUFF.rows + r) * CUFF.cols + c, s = SIDES[n >> 1], t = r / (CUFF.rows - 1); ref.set(cuffAt(REF, s, !!(n & 1), n & 1 ? 0.8 + t * 0.18 : 0.22 + t * 0.16, c, 0.045), v * 3); put(v, KIND.cuff, t, sleeve[n & 1], r ? [[`${n & 1 ? 'fore' : 'arm'}${s}`, 1]] : like([...ref.subarray(v * 3, v * 3 + 3)], u => ARM[u] > 0.05)); }
  // The ends of shorts, painted like the leg they go round.
  for (const [n, s] of SIDES.entries()) for (let r = 0; r < LEGEND.rows; r++) for (let c = 0; c < LEGEND.cols; c++) { const v = LEGEND0 + (n * LEGEND.rows + r) * LEGEND.cols + c, a = c / LEGEND.cols * Math.PI * 2, y = r ? LEG.shorts[3] + 0.004 : LEG.shorts[3] + 0.1, b = (BODY + bone(`thigh${s}`)) * 3, e = (BODY + bone(`shin${s}`)) * 3, t = (REF[b + 1] - y) / (REF[b + 1] - REF[e + 1]); ref.set([REF[b] + (REF[e] - REF[b]) * t + Math.sin(a) * 0.075, y, REF[b + 2] + (REF[e + 2] - REF[b + 2]) * t - Math.cos(a) * 0.075], v * 3); put(v, KIND.leg, -0.3, shade(v => LEGW[v] > 0.5 && Math.abs(REF[v * 3 + 1] - LEG.shorts[3] - 0.1) < 0.06), like([...ref.subarray(v * 3, v * 3 + 3)], u => LEGW[u] > 0.4 && REF[u * 3] * REF[b] > 0)); }
  return { ref, info, bones, weights };
}
export const FIXED = fixed();

/** Triangles for a person nearby, in the middle distance, and far off. */
export const LODS = [0, 1, 2].map(l => {
  const out: number[] = [...u16(`lod${l}` as Name)], grid = (at: number, cols: number, rows: number, wrap: boolean, sc: number, sr: number) => {
    for (let r = 0; r + sr < rows; r += sr) for (let c = 0; c < (wrap ? cols : cols - 1); c += sc) { const d = (c + sc) % (wrap ? cols : 1e9), e = wrap ? d : Math.min(d, cols - 1), a = at + r * cols + c, b = at + r * cols + e, p = a + sr * cols, q = b + sr * cols; out.push(a, b, p, b, q, p); }
  };
  const s = l ? 2 : 1; grid(HEM0, HEM.cols, HEM.rows, true, s, l ? 3 : 1); grid(DRAPE0, DRAPE.cols, DRAPE.rows, false, s, l ? 5 : 1);
  grid(CROWN0, CROWN.cols, CROWN.rows, true, l > 1 ? 4 : s, l > 1 ? 3 : s); if (l < 2) { grid(NECK0, NECK.cols, NECK.rows, true, s, l ? 3 : 1); for (let n = 0; n < BAG.n; n++) grid(BAG0 + n * BAG.cols * BAG.rows, BAG.cols, BAG.rows, true, s, s); }
  if (l < 2) { grid(PEAK0, PEAK.cols, PEAK.rows, false, s, 1); for (const p of l ? [PROP0, PROP0 + 8] : [PROP0, PROP0 + 8, STICK0]) for (const [a, b, c, d] of [[0, 1, 3, 2], [4, 6, 7, 5], [0, 4, 5, 1], [2, 3, 7, 6], [0, 2, 6, 4], [1, 5, 7, 3]]) out.push(p + a, p + b, p + c, p + a, p + c, p + d); }
  if (l < 2) for (let n = 0; n < CUFF.n; n++) grid(CUFF0 + n * CUFF.cols * CUFF.rows, CUFF.cols, CUFF.rows, true, l ? 3 : 1, 1);
  if (l < 2) for (let n = 0; n < LEGEND.n; n++) grid(LEGEND0 + n * LEGEND.cols * LEGEND.rows, LEGEND.cols, LEGEND.rows, true, l ? 4 : 1, 1);
  if (!l) for (let q = 0; q < 4; q++) { const a = GLASS0 + q * 4; out.push(a, a + 1, a + 2, a, a + 2, a + 3); }
  if (!l) for (const a of [EAR0, EAR0 + 6]) for (let q = 0; q < 4; q++) { const b = a + 1 + q, c = a + 1 + ((q + 1) % 4); out.push(a, b, c, a + 5, c, b); }
  return new Uint16Array(out);
});

const clamp = (x: number, a = 0, b = 1) => (x < a ? a : x > b ? b : x), smooth = (a: number, b: number, x: number) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
/** The edge of the hair at an angle round the head, 0 at the front and pi at the back. The shader draws the same line. */
const hairline = (a: number, f: boolean) => 0.068 + (f ? -0.012 : 0.009) * Math.exp(-(((a - 0.62) / (f ? 0.45 : 0.2)) ** 2)) + (0.034 - 0.068) * smooth(0.75, 1.3, a) + (-0.075 - 0.034) * smooth(1.8, 2.3, a);
const P = new Float32Array((BODY + POINTS) * 3), N = new Float32Array(VERTS * 3), SKIN_FACES = LODS[0];
/** Vertices of the head, of the neck and upper trunk, and of the hips, so that looking for how far they reach stays quick. */
const pickOf = (f: (v: number) => boolean) => Uint16Array.from([...Array(BODY).keys()].filter(f));
const SKULL = pickOf(v => HEADW[v] > 0.4 && REF[v * 3 + 1] > 1.44), YOKE = pickOf(v => ARM[v] < 0.02 && Math.abs(REF[v * 3]) < 0.115 && REF[v * 3 + 1] > 1.2 && REF[v * 3 + 1] < 1.5 && !EYE[v]), TRUNK = pickOf(v => ARM[v] < 0 && HANDW[v] < 0.1 && REF[v * 3 + 1] > 0.6 && REF[v * 3 + 1] < 1.4);
/** The legs down to the ankle and the arms down to the wrist, left and then right, and the trunk from the hips to the armpits. */
const LEGS_OF = SIDES.map(s => pickOf(v => REF[v * 3] * REF[(BODY + bone(`thigh${s}`)) * 3] > 0 && (LEGW[v] > 0.3 || REF[v * 3 + 1] < 0.2 && FOOTW[v] < 0.95) && ARM[v] < 0 && HANDW[v] < 0.1 && REF[v * 3 + 1] < 0.9));
const ARMS_OF = SIDES.map(s => pickOf(v => REF[v * 3] * REF[(BODY + bone(`arm${s}`)) * 3] > 0 && ARM[v] > 0.08 && HANDW[v] < 0.5)), CHEST = pickOf(v => ARM[v] < 0 && HANDW[v] < 0.1 && LEGW[v] < 0.5 && REF[v * 3 + 1] > 0.94 && REF[v * 3 + 1] < 1.4);
const WAYS = 24, SIN = Float32Array.from({ length: WAYS }, (_, q) => Math.sin(q / WAYS * Math.PI * 2)), COS = Float32Array.from({ length: WAYS }, (_, q) => Math.cos(q / WAYS * Math.PI * 2));
/** How far a tight string round some points stands from their middle, each way, given how far they reach each way. It bridges hollows as cloth does. */
function string(reach: Float32Array, at: number, n: number, out: Float32Array) {
  for (let q = 0; q < n; q++) { let r = Infinity; for (let j = -n / 4 + 1; j < n / 4; j++) r = Math.min(r, reach[at + (q + j + n) % n] / Math.cos(j / n * Math.PI * 2)); out[at + q] = r; }
}
const between = (a: Float32Array, row: number, an: number) => { const u = ((an / (Math.PI * 2)) % 1 + 1) % 1 * WAYS, q = Math.floor(u), f = u - q; return a[row * WAYS + q % WAYS] * (1 - f) + a[row * WAYS + (q + 1) % WAYS] * f; };
/** Pairs of neighbouring points among some, which is where to look for how wide the cloth is at one exact height. */
const edgesOf = (list: Uint16Array) => { const own = new Set(list), out = new Set<number>(), f = u16('lod0'); for (let i = 0; i < f.length; i++) { const a = f[i], b = f[i % 3 === 2 ? i - 2 : i + 1]; if (own.has(a) && own.has(b)) out.add(Math.min(a, b) * 4096 + Math.max(a, b)); } return Uint16Array.from([...out].flatMap(e => [e >> 12, e & 4095])); };
const LEG_EDGES = LEGS_OF.map(edgesOf), ARM_EDGES = ARMS_OF.map(edgesOf), WAIST_EDGES = edgesOf(pickOf(v => ARM[v] < 0 && HANDW[v] < 0.1 && REF[v * 3 + 1] > 0.88 && REF[v * 3 + 1] < 1.2));
type Cross = [number, number, number]; const SEAMS: [number, Cross, Cross, number][] = [];
/**
 * Finds the finished cloth where it crosses a level, at some even steps round its middle, so that a part of its own can take over exactly there.
 * `flat` turns a point into two distances from the middle, sideways and forward. The vertices from `first` on will be lit like the cloth they continue.
 */
function seam(edges: Uint16Array, level: number, of: (v: number) => number, flat: (p: Float32Array) => [number, number], steps: number, first: number) {
  const ring: { a: number; r: number; p: Float32Array; e: Cross }[] = [], out = new Float32Array(steps * 3), turn = Math.PI * 2;
  for (let i = 0; i < edges.length; i += 2) {
    const a = edges[i], b = edges[i + 1], p = of(a) - level, q = of(b) - level; if (p > 0 === q > 0) continue; const t = p / (p - q), at = new Float32Array(3);
    for (let j = 0; j < 3; j++) at[j] = P[a * 3 + j] + (P[b * 3 + j] - P[a * 3 + j]) * t;
    const [u, w] = flat(at); ring.push({ a: (Math.atan2(u, w) + turn) % turn, r: Math.hypot(u, w), p: at, e: [a, b, t] });
  }
  ring.sort((x, y) => x.a - y.a);
  for (let k = 0; k < steps && ring.length; k++) {
    const a = k / steps * turn, n = ring.findIndex(q => q.a >= a), hi = ring[Math.max(0, n)], lo = ring[(n < 1 ? ring.length : n) - 1], gap = (hi.a - lo.a + turn) % turn || turn, t = clamp(((a - lo.a + turn) % turn) / gap);
    for (let j = 0; j < 3; j++) out[k * 3 + j] = lo.p[j] + (hi.p[j] - lo.p[j]) * t;
    // Cloth has corners between the steps. The one that stands out most is taken in place of the point on the step, or it would show.
    const [u, w] = flat(out.subarray(k * 3, k * 3 + 3)); let best = Math.hypot(u, w), corner: (typeof ring)[number] | null = null;
    for (const q of ring) if (q.r > best && Math.abs((q.a - a + turn * 1.5) % turn - turn / 2) < turn / steps * 0.45) { best = q.r; corner = q; }
    if (corner) { out.set(corner.p, k * 3); SEAMS.push([first + k, corner.e, corner.e, 0]); } else SEAMS.push([first + k, lo.e, hi.e, t]);
  }
  return out;
}
/** Where the ends of the sleeves are, for the person being dressed. */
const RIM = new Float32Array(CUFF.cols * CUFF.rows * CUFF.n * 3), LEG_RIM = new Float32Array(LEGEND.cols * LEGEND.rows * LEGEND.n * 3);
/** Lets trousers, shirts and sleeves hang from where the body is widest, in place of following every muscle. */
function loosen(k: Look, cut: Cut, scale: number, boots: number) {
  const at = (n: number, j: number) => P[(BODY + n) * 3 + j], width = WIDTH[k.bottom], soft = k.female ? 0.72 : 1, end = LEG[k.bottom][3];
  if (width) for (const [i, s] of SIDES.entries()) {
    const list = LEGS_OF[i], joints = [bone(`thigh${s}`), bone(`shin${s}`), bone(`foot${s}`)], thigh = new Float32Array(WAYS), round = new Float32Array(WAYS), side = Math.sign(at(joints[0], 0));
    const middle = (y: number, j: number) => { const n = y > at(joints[1], 1) ? 0 : 1, a = joints[n], b = joints[n + 1], t = clamp((at(a, 1) - y) / (at(a, 1) - at(b, 1))); return at(a, j) + (at(b, j) - at(a, j)) * t; };
    for (const v of list) { if (Math.abs(REF[v * 3 + 1] - 0.71) > 0.07) continue; const y = P[v * 3 + 1], x = P[v * 3] - middle(y, 0), z = P[v * 3 + 2] - middle(y, 2); for (let q = 0; q < WAYS; q++) thigh[q] = Math.max(thigh[q], x * SIN[q] - z * COS[q]); }
    string(thigh, 0, WAYS, round);
    for (const v of list) {
      const ry = REF[v * 3 + 1]; if (ry <= end) continue; const y = P[v * 3 + 1], cx = middle(y, 0), cz = middle(y, 2) - 0.012 * smooth(0.3, 0.12, ry), x = P[v * 3] - cx, z = P[v * 3 + 2] - cz, r = Math.hypot(x, z) || 1, an = Math.atan2(x, -z), top = between(round, 0, an);
      const u = clamp((0.72 - ry) / 0.24), w = clamp((0.48 - ry) / 0.3), knee = Math.min(width[0], top * 1.02 + 0.012), hem = width[1]; let want = ry > 0.48 ? top + (knee - top) * u : knee + (hem - knee) * w;
      if (k.bottom === 'joggers') want = knee + (hem - knee) * smooth(0.24, 0.12, ry); // gathered over the ankle
      let grow = Math.max(0, want - r) * smooth(0.84, 0.72, ry) * (r + soft * Math.max(0, want - r) > hem || ry > 0.3 ? soft : Math.max(soft, 0.75)); if (boots) grow *= smooth(boots + 0.02, boots + 0.14, ry);
      // A little spare length pools above the knee and trouser opening.
      if (end < 0.2) {
        const kneeFold = 1 - smooth(0, 0.078, Math.abs(ry - 0.51 - 0.025 * z / r));
        const ankleFold = 1 - smooth(0, 0.052, Math.abs(ry - 0.175));
        grow += soft * (0.006 * kneeFold + 0.005 * ankleFold);
      }
      const sx = x / r; if (sx * side < 0) grow = Math.min(grow, Math.max(0, (Math.abs(P[v * 3]) - 0.006) / -(sx * side)));
      // The last points of the leg make the opening: the ones inside the shoe come up under it, so that it stays wide to the end.
      if (!boots && end < 0.2 && ry < 0.16) { const inside = smooth(0.112, 0.09, ry); P[v * 3 + 1] = (0.046 + 0.022 * Math.max(0, -z / r) + 0.012 * inside + (k.bottom === 'joggers' ? 0.03 : 0)) * scale; grow -= 0.02 * inside; }
      if (end > 0.3) grow = Math.max(0, grow - 0.007 * smooth(end + 0.09, end + 0.07, ry)) * smooth(end + 0.01, end + 0.05, ry) - 0.022 * smooth(end + 0.07, end + 0.05, ry) * smooth(end - 0.01, end + 0.01, ry); // the leg inside keeps clear of the cloth
      P[v * 3] += sx * grow; P[v * 3 + 2] += z / r * grow;
    }
  }
  for (let i = 0; i < LEG_RIM.length; i++) LEG_RIM[i] = at(bone(`thigh${SIDES[Math.floor(i / LEG_RIM.length * 2)]}`), i % 3);
  if (width && end > 0.3) for (const [i, s] of SIDES.entries()) { // the end of a pair of shorts takes over from the cloth above it and stands open round the leg
    const a = bone(`thigh${s}`), b = bone(`shin${s}`), side = Math.sign(at(a, 0)), middle = (y: number, j: number) => at(a, j) + (at(b, j) - at(a, j)) * clamp((at(a, 1) - y) / (at(a, 1) - at(b, 1)));
    const top = seam(LEG_EDGES[i], end + 0.1, v => REF[v * 3 + 1], p => [p[0] - middle(p[1], 0), middle(p[1], 2) - p[2]], LEGEND.cols, LEGEND0 + i * LEGEND.rows * LEGEND.cols); let from = 0; for (let c = 0; c < LEGEND.cols; c++) from += top[c * 3 + 1] / LEGEND.cols;
    for (let r = 0; r < LEGEND.rows; r++) for (let c = 0; c < LEGEND.cols; c++) {
      const y0 = top[c * 3 + 1], an = Math.atan2(top[c * 3] - middle(y0, 0), middle(y0, 2) - top[c * 3 + 2]), y = r ? from - 0.1 * scale : y0, d = Math.hypot(top[c * 3] - middle(y0, 0), top[c * 3 + 2] - middle(y0, 2)) + (r ? 0.007 : 0.0015), x = middle(y, 0) + Math.sin(an) * d;
      LEG_RIM.set([side * Math.max(0.004, x * side), y, middle(y, 2) - Math.cos(an) * d], ((i * LEGEND.rows + r) * LEGEND.cols + c) * 3);
    }
  }
  const fall = (FALL[k.top] ?? 1) * (k.female ? 0.6 : 1) * (k.bottom === 'dress' ? 0 : 1);
  for (let i = 0; i < RIM.length; i++) RIM[i] = at(bone(`arm${SIDES[Math.floor(i / RIM.length * 2)]}`), i % 3);
  if (!fall) return;
  // The trunk, in rows from the armpits down. Each row is at least nearly as wide as the one above.
  const ROWS = 9, high = 1.32, step = 0.04, cz = at(bone('spine'), 2), far = new Float32Array(WAYS * ROWS), wide = new Float32Array(WAYS * ROWS), tucked = cut.hem > 0.98;
  for (const v of CHEST) { const r = (high - REF[v * 3 + 1]) / step, x = P[v * 3], z = P[v * 3 + 2] - cz; for (let i = Math.max(0, Math.ceil(r - 0.85)); i <= Math.min(ROWS - 1, r + 0.85); i++) for (let q = 0; q < WAYS; q++) { const d = x * SIN[q] - z * COS[q]; if (d > far[i * WAYS + q]) far[i * WAYS + q] = d; } }
  for (let i = 0; i < ROWS; i++) { string(far, i * WAYS, WAYS, wide); if (i) for (let q = 0; q < WAYS; q++) wide[i * WAYS + q] = Math.max(wide[i * WAYS + q], wide[(i - 1) * WAYS + q] * (0.988 - 0.012 * Math.abs(SIN[q]))); }
  for (const v of CHEST) {
    const ry = REF[v * 3 + 1], f = clamp((high - ry) / step, 0, ROWS - 1), i = Math.min(ROWS - 2, Math.floor(f)), t = f - i, x = P[v * 3], z = P[v * 3 + 2] - cz, r = Math.hypot(x, z) || 1, an = Math.atan2(x, -z);
    const want = between(wide, i, an) * (1 - t) + between(wide, i + 1, an) * t, w = fall * smooth(high + 0.04, high - 0.03, ry) * (tucked ? smooth(1.0, 1.045, ry) : smooth(0.95, 1.0, ry)), grow = Math.max(0, want - (tucked ? 0 : 0.008 * smooth(1.055, 1.035, ry)) - r) * w; P[v * 3] += (x / r) ** 3 * grow; P[v * 3 + 2] += z / r * grow;
  }
  // Sleeves are tubes round the bones of the arm.
  if (cut.sleeve > 0.15) for (const [i, s] of SIDES.entries()) {
    const a = [bone(`arm${s}`), bone(`fore${s}`), bone(`hand${s}`)].map(b => [at(b, 0), at(b, 1), at(b, 2)]), long = cut.sleeve > 0.9, rim = long || cut.sleeve < 0.5, from = cut.sleeve - (long ? 0.18 : 0.16), big = Math.min(1.25, scale) * soft * fall; let skin = 0.02;
    const tube = (m: number) => cut.sleeve > 0.5 ? 0.060 + cut.ease * 0.55 - 0.012 * smooth(0.4, 0.85, m) - (0.008 + cut.ease * 0.3 + (cut.rib ? 0.006 : 0)) * smooth(0.88, 0.99, m) : 0.060 + cut.ease * 0.5 + 0.010 * smooth(0.12, cut.sleeve, m);
    for (const v of ARMS_OF[i]) {
      const m = ARM[v]; if (m >= cut.sleeve + 0.03) continue; const q = [P[v * 3], P[v * 3 + 1], P[v * 3 + 2]]; let d = [0, 0, 0], best = Infinity;
      for (let n = 0; n < 2; n++) { const b = a[n], e = a[n + 1].map((x, j) => x - b[j]), l = e[0] ** 2 + e[1] ** 2 + e[2] ** 2, t = clamp(((q[0] - b[0]) * e[0] + (q[1] - b[1]) * e[1] + (q[2] - b[2]) * e[2]) / l), g = q.map((x, j) => x - b[j] - e[j] * t), o = Math.hypot(...g); if (o < best) { best = o; d = g; } }
      if (rim && m > cut.sleeve - 0.08) skin = Math.max(skin, best); if (m >= cut.sleeve) continue;
      const grow = Math.max(0, tube(m) - best - (rim ? 0.007 * smooth(from + 0.02, from + 0.06, m) : 0)) * smooth(0.1, 0.24, m) * big * (rim ? 1 - smooth(cut.sleeve - 0.07, cut.sleeve - 0.03, m) : 1); for (let j = 0; j < 3; j++) P[v * 3 + j] += d[j] / (best || 1) * grow;
    }
    // The end of the sleeve is a ring of its own, so that it is cut straight and stands open round the arm. It starts as wide as the sleeve is there and runs on in one line.
    if (rim) {
      const n = long ? 1 : 0, b = a[n], e = a[n + 1].map((x, j) => x - b[j]), l = Math.hypot(...e), d = e.map(x => x / l), g = Math.hypot(d[0], d[1]), u = [-d[1] / g, d[0] / g, 0], w = [d[1] * u[2] - d[2] * u[1], d[2] * u[0] - d[0] * u[2], d[0] * u[1] - d[1] * u[0]], to = (p: Float32Array, f: number[]) => (p[0] - b[0]) * f[0] + (p[1] - b[1]) * f[1] + (p[2] - b[2]) * f[2];
      const top = seam(ARM_EDGES[i], from, v => ARM[v], p => [to(p, w), to(p, u)], CUFF.cols, CUFF0 + (i * 2 + n) * CUFF.rows * CUFF.cols), end = skin + (tube(cut.sleeve) - skin) * big;
      for (let c = 0; c < CUFF.cols; c++) { const q = top.subarray(c * 3, c * 3 + 3), start = Math.hypot(to(q, u), to(q, w)) + 0.0015, way = Math.atan2(to(q, w), to(q, u)) / (Math.PI * 2) * CUFF.cols, first = (to(q, d) / l + n) / 2, last = Math.max(skin + 0.003, long ? Math.min(end, start) : start * 0.6 + end * 0.4); for (let r = 0; r < CUFF.rows; r++) { const t = r / (CUFF.rows - 1); RIM.set(cuffAt(P, s, long, first + (cut.sleeve - first) * t, way, start + (last - start) * t), (((i * 2 + n) * CUFF.rows + r) * CUFF.cols + c) * 3); } }
    }
  }
}
const FACE_MAP = FACE.map();
/** How much beard grows at a point on the face, from the painted face map. */
const beardAt = (x: number, y: number, z: number) => { const u = Math.atan2(x, FACE.z - z) / Math.PI + 0.5, w = (y - FACE.y0) / (FACE.y1 - FACE.y0); if (u < 0 || u > 1 || w < 0 || w > 1) return 0; const n = FACE.size - 1; return FACE_MAP[(Math.round(w * n) * FACE.size + Math.round(u * n)) * 4 + 3] / 255; };
/** Where each shape of beard grows. The shader has the same lines. */
export function beardShape(kind: number, ax: number, up: number) { // up: above the mouth
  const low = (a: number, b: number) => smooth(b, a, up);
  switch (kind) {
    case 1: return smooth(0.034, 0.024, ax) * (up > 0.004 ? smooth(0.012, 0.020, ax) * smooth(0.034, 0.028, ax) : 1); case 2: return smooth(0.036, 0.028, ax) * smooth(0.002, 0.006, up);
    case 3: return Math.max(low(-0.042, -0.034), smooth(0.050, 0.058, ax)); case 4: return smooth(0.036, 0.031, ax) * Math.max(smooth(0.002, 0.006, up), smooth(0.017, 0.022, ax)); case 5: return smooth(0.011, 0.007, ax) * low(-0.008, -0.004); case 6: return smooth(0.036, 0.048, ax); case 7: return Math.max(smooth(0.034, 0.028, ax) * smooth(0.002, 0.006, up), smooth(0.018, 0.012, ax) * low(-0.010, -0.004)); default: return 1;
  }
}
/** Heights at which the trunk is measured for the arms to keep clear of. */
export const GIRTH = [0.84, 1.0, 1.14];
/** Where the thickness of the legs is kept among the joints that `dress` returns. */
export const LEGR = POINTS * 3 + GIRTH.length * 3 + 1;
/** Writes position and packed normal for every vertex of a person, and returns their joints, then how far their trunk reaches at each height in GIRTH (side, front, back), then how thick their sleeves and legs are. */
export function dress(k: Look, out: Float32Array): { points: Float32Array; tall: number } {
  const sex = k.female ? 'female' : 'male', base = k.female ? BASE.f : BASE.m; P.set(base);
  const mix = (n: string, own: string, w: number) => {
    if (!w) return; const e = EXTRA[own]; if (e) { const s = e.step * w, { at, by } = e; for (let i = 0; i < at.length; i++) { const v = at[i] * 3; P[v] += by[i * 3] * s; P[v + 1] += by[i * 3 + 1] * s; P[v + 2] += by[i * 3 + 2] * s; } return; }
    const d = change(n as Name); for (let i = 0; i < P.length; i++) P[i] += d[i] * w;
  };
  for (const [n, w] of Object.entries(k.shape)) mix(`${sex}.${n}`, n, w);
  for (const [n, w] of Object.entries(k.face)) mix(`face.${n}`, `face.${n}`, w);
  for (const s of SIDES) { const t = (BODY + bone(`tip${s}`)) * 3, a = (BODY + bone(`fing${s}`)) * 3, b = (BODY + point(`finger3-3.${s}____tail`)) * 3; for (let j = 0; j < 3; j++) P[t + j] = P[a + j] + (P[b + j] - P[a + j]) * 0.43; }
  const cloth = i8(`${sex}.cloth` as Name), cs = (HEAD.shapes as Record<string, number>)[`${sex}.cloth`], cut: Cut = CUT[k.top], leg = LEG[k.bottom], waist = 1.0, H = HAIR[k.hairKind] as { top: number; side: number; drop: number; crown?: Crown }, T = HAT[k.hat] as { over?: boolean; made?: boolean; peak?: number }, hat = !!T.over, hx = P[(BODY + bone('head')) * 3], eyeY = P[EYES[0] * 3 + 1], hz = (P[EYES[0] * 3 + 2] + 0.095), HY = eyeY + 0.035;
  // Hats that sit deep, and what each adds round the head.
  const tight = k.hat === 'durag' ? 0.006 : k.hat === 'beanie' ? 0.015 : T.made ? 0.004 : 0.011, tall = k.hat === 'police' || k.hat === 'captain', foam = k.hat === 'trucker';
  normals(P, BODY, u16('lod0'));
  const skirt = k.bottom in SKIRT, hangs = skirt || cut.hem < 0.98, snug = k.top === 'tank' || k.top === 'bra' || k.top === 'crop' || k.bottom === 'dress', [shaft, sole] = SHOE[k.shoe], tucked = shaft > 0 && (k.shoe === 'combat' || k.shoe === 'heelboot' || k.shoe === 'cowboy' && k.female || leg[3] > shaft || k.bottom === 'leggings'), beard = k.beard > 0.3 ? (k.beardKind === 'big' ? 0.036 : 0.009) * Math.min(1, k.beard) : 0, kind = ['full', 'goatee', 'mustache', 'chinstrap', 'horseshoe', 'soul', 'chops', 'vandyke', 'big'].indexOf(k.beardKind);
  for (let v = 0; v < BODY; v++) {
    if (EYE[v]) continue;
    const x = REF[v * 3], y = REF[v * 3 + 1], z = REF[v * 3 + 2], a = ARM[v], i = v * 3; let e = 0, c = 0;
    if (HEADW[v] > 0.4 && y > 1.45) {
      // Hair is the scalp, pushed out by its thickness.
      const ang = Math.atan2(Math.abs(x), FACE.z - z + 0.02), up = y - EYE_Y, h = up - hairline(ang, k.female);
      if (hat && k.hat !== 'hood') { const line = 0.052 - 0.03 * smooth(0.8, 2.2, ang), m = smooth(-0.006, 0.008, up - line); e = m * tight; if (tall && up > 0.075) e += 0.03 * smooth(0.075, 0.09, up); if (foam && z < -0.02) e += 0.016 * smooth(0.06, 0.09, up); }
      if (!hat || h < 0.03) e = Math.max(e, (H.side + (H.top - H.side) * smooth(0.05, 0.1, up)) * smooth(0, 0.022, h) * (hat ? 0.35 : 1));
      if (e) { let dx = P[i] - hx, dy = P[i + 1] - HY, dz = P[i + 2] - hz; const l = Math.hypot(dx, dy, dz) || 1; dx /= l; dy /= l; dz /= l; if (tall && hat && up > 0.075) dy *= 0.1; P[i] += dx * e; P[i + 1] += dy * e; P[i + 2] += dz * e; }
      if (beard && y < 1.53) { const b = beardAt(x, y, z) * beardShape(kind, Math.abs(x), y - FACE.mouth) * beard; if (b) { const long = k.beardKind === 'big' ? smooth(1.50, 1.46, y) : 0; P[i] += N[i] * b * (1 - long * 0.6); P[i + 1] += N[i + 1] * b * 0.3 - long * b * 0.9; P[i + 2] += N[i + 2] * b - long * b * 0.35; } }
      if (k.mask && y < 1.548 && z < 0.02 && ang < 1.5) e = 0.006 * smooth(1.548, 1.54, y);
      if (k.mask && e) for (let j = 0; j < 3; j++) P[i + j] += N[i + j] * e;
      continue;
    }
    if (FOOTW[v] > 0.5) { e = 0.004 + sole * smooth(0.02, 0.05, y); if ((k.shoe === 'dress' || k.shoe === 'cowboy' || k.shoe === 'pump' || k.shoe === 'heelboot') && z < -0.15) { P[i] += (Math.sign(x) * 0.18 - x) * 0.28 * smooth(-0.15, -0.24, z); P[i + 2] -= 0.012 * smooth(-0.17, -0.24, z); } }
    else if (HANDW[v] < 0.5) {
      const arm = a >= 0, front = z < 0, neck = front ? cut.neck : Math.max(1.41, cut.neck);
      if (!arm && y < waist) { // legs
        if (y > leg[3]) { c = 1; const t = clamp((0.9 - y) / 0.42), s = clamp((0.48 - y) / 0.4); e = (leg[0] + (leg[1] - leg[0]) * t) * (1 - s) + leg[2] * s; if (LEGW[v] < 0.5) e = Math.min(e, k.female || !WIDTH[k.bottom] ? 0.008 : 0.012); if (skirt) e = 0.002; }
        if (tucked && y < shaft + 0.02) { c = 0.6; e = (sole + 0.006) * smooth(shaft + 0.02, shaft - 0.02, y) + (y > leg[3] ? 0.004 : 0); }
      } else if (arm ? a < cut.sleeve : y < neck + 0.02) { // body and sleeves
        c = arm ? 1 : smooth(neck + 0.02, neck - 0.03, y); const t = arm ? smooth(0, 0.3, a) : smooth(1.3, 1.02, y);
        e = arm ? cut.ease * (0.75 + 0.35 * t) + (cut.sleeve < 0.7 ? 0.01 * smooth(cut.sleeve - 0.25, cut.sleeve, a) : -cut.ease * 0.4 * smooth(0.8, 0.95, a)) : cut.ease + (cut.belly - cut.ease) * t;
        if (snug) e *= 0.6;
        if (arm && cut.sleeve > 0.7) {
          e += 0.005 * (1 - smooth(0, 0.13, Math.abs(a - 0.46)));
        } else if (!arm && !snug) {
          const waistFit = smooth(1.02, 1.10, y) * (1 - smooth(1.10, 1.25, y));
          e *= 1 + (k.female ? -0.24 : 0.12) * waistFit;
          e += 0.004 * smooth(1.25, 1.36, y) * smooth(0.055, 0.14, Math.abs(x));
        }
        if (cut.open === 'lapels' && !arm && y > 1.33) e += 0.006;
        if (hangs && !arm && y < 1.06) e = 0.002 + e * smooth(1.03, 1.06, y);
        e *= c;
      }
      if (cut.collar && y > 1.33 && y < 1.47 && !arm) { const back = clamp(0.35 + z * 9); e += cut.collar * smooth(1.35, 1.4, y) * (1 - smooth(1.42, 1.46, y)) * (cut.collar > 0.02 ? 0.35 + 0.65 * back : 1); c = Math.max(c, 0.5); }
      if (k.top === 'turtle' && !arm && y > 1.40 && y < 1.47) { e = Math.max(e, 0.006); }
    } else e = (k.gloves ? 0.0025 : 0) + FINGW[v] * (k.female ? 0.0006 : 0.0016);
    // The arms hang lower than in the modelled pose, which would pile the shoulders up, so they start lower and closer in.
    const cap = HANDW[v] < 0.5 && y > 1.2 ? smooth(-0.16, 0.02, a > -0.5 ? a : -0.2 + 0.0) * smooth(0.34, 0.1, Math.max(a, 0)) : 0, ns = 1 - 0.5 * cap;
    if (c || e) for (let j = 0; j < 3; j++) P[i + j] += (cloth[i + j] * cs * c + N[i + j] * e) * ns;
    if (cap) { P[i + 1] -= 0.020 * cap * Math.max(0, N[i + 1]); P[i] -= Math.sign(x) * 0.012 * cap; }
  }

  SEAMS.length = 0; loosen(k, cut, P[(BODY + bone('hips')) * 3 + 1] / REF[(BODY + bone('hips')) * 3 + 1], tucked ? shaft : 0);

  // ---------- the hem: how far the hips and thighs reach in each direction, then hang cloth from that
  const X = out, set3 = (v: number, x: number, y: number, z: number) => { X[v * 4] = x; X[v * 4 + 1] = y; X[v * 4 + 2] = z; };
  for (let v = 0; v < BODY; v++) set3(v, P[v * 3], P[v * 3 + 1], P[v * 3 + 2]);
  // A long coat goes over a skirt, and whichever is longer hangs.
  const over = cut.hem < 0.7 && skirt, tube = skirt && !over, hem = tube ? SKIRT[k.bottom]! : over ? Math.min(cut.hem, SKIRT[k.bottom]! - 0.03) : cut.hem, hang = skirt || cut.hem < 0.98, scale = P[(BODY + bone('hips')) * 3 + 1] / REF[(BODY + bone('hips')) * 3 + 1], cz = P[(BODY + bone('spine')) * 3 + 2];
  const reach = new Float32Array(HEM.cols * HEM.rows).fill(0.05), topY = tube && cut.hem > 0.98 ? 1.0 : 1.04;
  if (hang) for (const v of TRUNK) {
    for (let r = 0; r < HEM.rows; r++) { const y = topY + (hem - topY) * (r / (HEM.rows - 1)); if (Math.abs(REF[v * 3 + 1] - y) > (r ? 0.065 : 0.034) + (topY - hem) * 0.06) continue; for (let q = 0; q < HEM.cols; q++) { const an = (q / HEM.cols) * Math.PI * 2, d = P[v * 3] * Math.sin(an) - (P[v * 3 + 2] - cz) * Math.cos(an), at = r * HEM.cols + q; if (d > reach[at]) reach[at] = d; } }
  }
  if (hang) { const line = new Float32Array(reach.length); for (let r = 0; r < HEM.rows; r++) string(reach, r * HEM.cols, HEM.cols, line); for (let i = 0; i < line.length; i++) reach[i] = line[i] * 1.015; }
  // A top starts to hang exactly where it leaves the waist.
  const belt = hang && !tube ? seam(WAIST_EDGES, topY, v => REF[v * 3 + 1], p => [p[0], cz - p[2]], HEM.cols, HEM0) : null; if (belt) for (let q = 0; q < HEM.cols; q++) reach[q] = Math.hypot(belt[q * 3], belt[q * 3 + 2] - cz);
  for (let r = 0; r < HEM.rows; r++) for (let q = 0; q < HEM.cols; q++) {
    const v = HEM0 + r * HEM.cols + q, at = r * HEM.cols + q, t = r / (HEM.rows - 1), an = !r && belt ? Math.atan2(belt[q * 3], cz - belt[q * 3 + 2]) : (q / HEM.cols) * Math.PI * 2;
    if (!hang) { set3(v, 0, 0.9, cz); continue; }
    if (r) reach[at] = Math.max(reach[at], reach[at - HEM.cols] * (tube ? 0.985 : 0.97)); // cloth hangs from the widest point above
    let d = reach[at] + (r ? 0.004 + (tube ? (k.bottom === 'mini' ? 0.012 : 0.03) : cut.flare * (hem > 0.7 ? 0.45 : 1)) * t : 0.0015); if (k.top === 'apron' && !tube && Math.cos(an) < -0.15) d = r ? 0.05 : d;
    if (r && !tube && k.top !== 'apron') {
      d += 0.003 * Math.sin(5 * an) * t;
      if (r === HEM.rows - 1) d += 0.002;
    }
    set3(v, d * Math.sin(an), !r && belt ? belt[q * 3 + 1] : (topY + (hem - topY) * t) * scale, cz - d * Math.cos(an));
  }

  // ---------- hair that falls, the peak of a cap, glasses, and what is in the hand
  const chinY = P[(BODY + bone('head')) * 3 + 1] - 0.03, thick = H.side + 0.004, strand = new Float32Array(DRAPE.cols), nothing = (v: number) => set3(v, hx, eyeY, hz);
  /** How far the head reaches from its middle in one direction at one height. */
  const headAt = (an: number, y: number) => { let far = 0; for (const v of SKULL) { if (Math.abs(P[v * 3 + 1] - y) > 0.022) continue; const x = P[v * 3] - hx, z = P[v * 3 + 2] - hz - 0.004, r = Math.hypot(x, z); if (r > far && (x * Math.sin(an) - z * Math.cos(an)) > r * 0.97) far = r; } return far; };
  /** The same for something stiff, which touches the widest points and bridges the hollows. */
  const wrap = (list: Uint16Array, an: number, y: number, tol: number, x0: number, z0: number) => { let far = 0; const s = Math.sin(an), c = Math.cos(an); for (const v of list) { if (Math.abs(P[v * 3 + 1] - y) > tol) continue; const d = (P[v * 3] - x0) * s - (P[v * 3 + 2] - z0) * c; if (d > far) far = d; } return far; };
  const gathered = k.hairKind === 'tail' || k.hairKind === 'bun', lank = !!H.drop && !(hat && k.hairKind === 'bun') && k.hat !== 'hood' && !(k.hat === 'watchcap' && gathered);
  for (let r = 0; r < DRAPE.rows; r++) for (let q = 0; q < DRAPE.cols; q++) {
    const v = DRAPE0 + r * DRAPE.cols + q, t = r / (DRAPE.rows - 1), u = q / (DRAPE.cols - 1);
    if (!lank) { nothing(v); continue; }
    if (gathered) { // gathered behind the head
      const an = (q === DRAPE.cols - 1 ? 0 : u) * Math.PI * 2, bun = k.hairKind === 'bun', low2 = hat, w = bun ? 0.038 * Math.sin(Math.PI * clamp(t, 0.02, 0.98)) : 0.007 + 0.027 * Math.sin(Math.PI * (0.24 + 0.76 * t)), cy = eyeY + (bun ? 0.055 : hat ? 0.0 : 0.035) - H.drop * (bun ? t : t * t * 0.55 + t * 0.45), back = hz + (bun ? 0.103 : 0.067 + 0.051 * smooth(0, 0.32, t) - 0.013 * smooth(0.35, 0.85, t) + (low2 ? 0.01 : 0));
      set3(v, hx + Math.sin(an) * w, cy, back + Math.cos(an) * w); continue;
    }
    // A mullet and cornrows fall only at the back.
    const from = k.hairKind === 'mullet' ? 1.7 : k.hairKind === 'cornrows' ? 1.9 : 0.86, an = from + u * (Math.PI - from) * 2, side = Math.abs(Math.sin(an)), back = -Math.cos(an), y = eyeY + (from > 1 ? 0.02 : 0.062) - (H.drop + 0.06) * t, low = smooth(0, -0.1, y - chinY), rx = (back < 0 ? 0.071 : 0.076) + thick, rz = 0.1 + thick, body = low * (0.025 + 0.02 * back), wob = k.hairKind === 'braids' || k.hairKind === 'dreads' || k.hairKind === 'cornrows' ? 0.004 * (q % 2 ? 1 : -1) : k.hairKind === 'waves' ? 0.007 * Math.sin(t * 11 + q) * t : 0;
    const fx = Math.sin(an) * (rx + low * 0.012 + wob), fz = back * (back > 0 ? rz - low * 0.02 + body : rz * 0.8) + wob + (side > 0.8 ? 0.01 * low : 0);
    // Down to the chin it lies against the head and cheek, then it falls free.
    const lie = low < 1 ? Math.max(headAt(an, y) + (r ? 0.006 : -0.009), r ? strand[q] * (back < 0 ? 0.94 : 0.985) : 0) : strand[q]; strand[q] = lie;
    set3(v, hx + Math.sin(an) * lie * (1 - low) + fx * low, y, hz + 0.004 + back * lie * (1 - low) + fz * low);
  }
  const turned = k.turn * Math.PI, dip = k.turn > 0.6 ? 0.026 : 0;
  for (let r = 0; r < 2; r++) for (let q = 0; q < PEAK.cols; q++) {
    const v = PEAK0 + r * PEAK.cols + q, an = (q / (PEAK.cols - 1) - 0.5) * 2, o = r * (T.peak ?? 0) * Math.cos(an * 1.25); if (!T.peak) { nothing(v); continue; }
    const x = Math.sin(an) * (0.082 + o * 0.25), z = -Math.cos(an) * 0.108 - o * 1.05, s = Math.sin(turned), c = Math.cos(turned);
    set3(v, hx + x * c + z * s, eyeY + 0.066 - r * (0.024 + 0.012 * an * an) - 0.01 * an * an - dip, hz + (k.turn ? 0.012 * k.turn : 0) - x * s + z * c);
  }
  crown(k, hx, eyeY, hz, set3, (an, y, tol = 0.02) => wrap(SKULL, an, y, tol, hx, hz), !hat ? H.crown : undefined, H.top);
  throat(k, cut, set3, (an, y, tol = 0.02) => wrap(YOKE, an, y, tol, hx, P[(BODY + bone('neck')) * 3 + 2]), hx, P[(BODY + bone('neck')) * 3 + 1], P[(BODY + bone('neck')) * 3 + 2]);
  carried(k, set3, scale, hem);
  const wide = k.shades === 3 || k.shades === 5 ? 0.023 : k.shades === 4 ? 0.029 : 0.026, deep = k.shades === 4 ? 0.026 : k.shades === 3 || k.shades === 5 ? 0.022 : 0.019;
  for (let q = 0; q < 4; q++) for (let c = 0; c < 4; c++) {
    const v = GLASS0 + q * 4 + c, right = c === 1 || c === 2, up = c > 1, s = q % 2 ? 1 : -1, ex = Math.abs(P[EYES[0] * 3]), ez = P[EYES[0] * 3 + 2];
    if (!k.shades) nothing(v);
    else if (q < 2) { const x = s * ex + (right ? wide : -wide); set3(v, x, eyeY + (up ? 0.015 : -deep), ez - 0.024 + Math.abs(x) * 0.16); }
    else set3(v, s * (right ? 0.079 : ex + wide), eyeY + (up ? 0.011 : 0.005), right ? hz + 0.005 : ez - 0.015);
  }
  // Something between the lips, out of the corner of the mouth, and rings in the ears.
  const lipZ = -wrap(SKULL, 0, eyeY - 0.066, 0.012, hx, 0), my = eyeY - (EYE_Y - FACE.mouth), len = k.mouth === 'cigar' ? 0.085 : k.mouth === 'cigarette' ? 0.06 : 0.045, fat = k.mouth === 'cigar' ? 0.0068 : k.mouth === 'cigarette' ? 0.0035 : 0.0013;
  for (let q = 0; q < 8; q++) { if (k.mouth === 'none' || k.mask) { nothing(STICK0 + q); continue; } const l = q & 1; set3(STICK0 + q, hx + 0.016 + l * len * 0.45 + (q & 2 ? fat : -fat), my - 0.001 - l * len * 0.12 + (q & 4 ? fat : -fat), lipZ + 0.008 - l * len * 0.88); }
  for (let e = 0; e < 2; e++) for (let q = 0; q < 6; q++) {
    const v = EAR0 + e * 6 + q, s = e ? 1 : -1, big = k.earrings === 2 ? 0.019 : 0.0055; if (!k.earrings || hat && k.hat === 'hood') { nothing(v); continue; }
    const ey = eyeY - 0.034 - (k.earrings === 2 ? big * 0.8 : 0), a = ((q - 1) / 4) * Math.PI * 2, ex = headAt(s * 1.5708, eyeY - 0.03) + 0.004;
    if (q === 0 || q === 5) set3(v, hx + s * (ex + (q ? 0.003 : -0.003)), ey, hz + 0.016); else set3(v, hx + s * ex, ey + Math.cos(a) * big, hz + 0.016 + Math.sin(a) * big);
  }
  for (let q = 0; q < LEG_RIM.length / 3; q++) set3(LEGEND0 + q, LEG_RIM[q * 3], LEG_RIM[q * 3 + 1], LEG_RIM[q * 3 + 2]);
  for (let q = 0; q < RIM.length / 3; q++) set3(CUFF0 + q, RIM[q * 3], RIM[q * 3 + 1], RIM[q * 3 + 2]);
  const J = (n: number, j: number) => P[n * 3 + j], h0 = BODY + bone('handR'), f0 = BODY + bone('fingR'), i1 = BODY + point('finger2-1.R____head'), i5 = BODY + point('finger5-1.R____head'), axis = (a: number, b: number) => { const d = [0, 1, 2].map(j => J(b, j) - J(a, j)), l = Math.hypot(...d); return d.map(q => q / l); };
  const f = axis(h0, f0), s = axis(i1, i5), n = [f[1] * s[2] - f[2] * s[1], f[2] * s[0] - f[0] * s[2], f[0] * s[1] - f[1] * s[0]], palm = [0, 1, 2].map(j => (J(h0, j) + J(f0, j)) / 2);
  // Boxes in the hand's own frame: along the fingers, toward the little finger, and out of the palm.
  const box = (at: number, c: number[], h: number[]) => { for (let q = 0; q < 8; q++) { const a = c[0] + (q & 1 ? h[0] : -h[0]), b = c[1] + (q & 2 ? h[1] : -h[1]), d = c[2] + (q & 4 ? h[2] : -h[2]); set3(at + q, ...([0, 1, 2].map(j => palm[j] + f[j] * a + s[j] * b + n[j] * d) as [number, number, number])); } };
  // A bat is gripped across the palm and sticks out past the first finger: the barrel, then the handle.
  if (k.prop === 'bat') { box(PROP0, [0.045, -0.4, 0.02], [0.028, 0.24, 0.028]); box(PROP0 + 8, [0.045, -0.04, 0.02], [0.015, 0.13, 0.015]); }
  else if (k.prop === 'phone') {
    // Late-90s brick handset nestled in the palm and angled ear-to-mouth along the cheek, with a stubby top antenna.
    const mix = (a: number, b: number, c: number) => {
      const v = [0, 1, 2].map(j => f[j] * a + s[j] * b + n[j] * c), l = Math.hypot(...v) || 1;
      return v.map(q => q / l);
    };
    const uL = mix(0.6, -0.55, -0.58); // bottom -> top (mouth -> ear)
    const rawT = mix(-0.7, 0.19, -0.7), dotLT = uL[0] * rawT[0] + uL[1] * rawT[1] + uL[2] * rawT[2];
    const t0 = [0, 1, 2].map(j => rawT[j] - uL[j] * dotLT), tLen = Math.hypot(...t0) || 1, uT = t0.map(q => q / tLen); // cheek -> outward
    const uW = [uL[1] * uT[2] - uL[2] * uT[1], uL[2] * uT[0] - uL[0] * uT[2], uL[0] * uT[1] - uL[1] * uT[0]]; // handset width
    const obox = (at: number, c: number[], half: number[]) => {
      const org = [0, 1, 2].map(j => palm[j] + f[j] * c[0] + s[j] * c[1] + n[j] * c[2]);
      for (let q = 0; q < 8; q++) {
        const a = q & 1 ? half[0] : -half[0], b = q & 2 ? half[1] : -half[1], d = q & 4 ? half[2] : -half[2];
        set3(at + q, ...([0, 1, 2].map(j => org[j] + uL[j] * a + uW[j] * b + uT[j] * d) as [number, number, number]));
      }
    };
    const c0 = [0.008, 0.005, 0.018];
    obox(PROP0, c0, [0.06, 0.022, 0.01]);
    // Stubby 90s antenna on the top-back corner of the handset.
    const antOff = [0, 1, 2].map(j => f[j] * c0[0] + s[j] * c0[1] + n[j] * c0[2] + uL[j] * 0.082 + uW[j] * 0.013);
    for (let q = 0; q < 8; q++) {
      const a = q & 1 ? 0.026 : -0.026, b = q & 2 ? 0.0035 : -0.0035, d = q & 4 ? 0.0035 : -0.0035;
      set3(PROP0 + 8 + q, ...([0, 1, 2].map(j => palm[j] + antOff[j] + uL[j] * a + uW[j] * b + uT[j] * d) as [number, number, number]));
    }
  } else { box(PROP0, [0.09, -0.045, 0.02], [0.09, 0.016, 0.012]); box(PROP0 + 8, [0.035, 0.0, 0.02], [0.02, 0.05, 0.011]); }

  // ---------- smooth normals over the finished figure, packed two to a float
  for (let v = 0; v < VERTS; v++) { Q[v * 3] = X[v * 4]; Q[v * 3 + 1] = X[v * 4 + 1]; Q[v * 3 + 2] = X[v * 4 + 2]; }
  normals(Q, VERTS, SKIN_FACES);
  // The falling sheet is open for long hair, but its two edges coincide
  // when rolled into a ponytail or bun. Weld their lighting as well.
  if (gathered && lank) for (let r = 0; r < DRAPE.rows; r++) {
    const first = (DRAPE0 + r * DRAPE.cols) * 3, last = first + (DRAPE.cols - 1) * 3;
    for (let j = 0; j < 3; j++) N[first + j] = N[last + j] = (N[first + j] + N[last + j]) * 0.5;
  }
  for (const [v, lo, hi, t] of SEAMS) { const x = [0, 1, 2].map(j => { const on = ([a, b, f]: Cross) => N[a * 3 + j] * (1 - f) + N[b * 3 + j] * f; return on(lo) * (1 - t) + on(hi) * t; }), l = Math.hypot(...x) || 1; for (let j = 0; j < 3; j++) N[v * 3 + j] = x[j] / l; }
  for (let v = 0; v < VERTS; v++) {
    const x = N[v * 3], y = N[v * 3 + 1], z = N[v * 3 + 2], l = Math.abs(x) + Math.abs(y) + Math.abs(z) || 1; let p = x / l, q = y / l;
    if (z < 0) { const o = p; p = (1 - Math.abs(q)) * (o < 0 ? -1 : 1); q = (1 - Math.abs(o)) * (q < 0 ? -1 : 1); }
    X[v * 4 + 3] = Math.round((p * 0.5 + 0.5) * 2047) + Math.round((q * 0.5 + 0.5) * 2047) * 2048;
  }
  // How far the dressed trunk reaches to the side, front and back at three heights, so that arms can keep clear of it.
  const points = new Float32Array(POINTS * 3 + GIRTH.length * 3 + 4); points.set(P.subarray(BODY * 3)); points[LEGR - 1] = cut.sleeve > 0.7 ? cut.ease : 0;
  GIRTH.forEach((level, l) => {
    let w = 0.1, f = 0.06, b = 0.06; const y = level * scale; for (const v of TRUNK) if (ARM[v] < 0 && Math.abs(P[v * 3 + 1] - y) < 0.05) { w = Math.max(w, Math.abs(P[v * 3])); f = Math.max(f, -P[v * 3 + 2]); b = Math.max(b, P[v * 3 + 2]); }
    for (let r = 0; hang && r < HEM.rows; r++) { const at = (topY + (hem - topY) * (r / (HEM.rows - 1))); if (Math.abs(at - level) > 0.07) continue; const R = (q: number) => reach[r * HEM.cols + q] + cut.flare * (r / (HEM.rows - 1)); w = Math.max(w, R(HEM.cols / 4)); f = Math.max(f, R(0) - cz); b = Math.max(b, R(HEM.cols / 2) + cz); }
    points.set([w, f, b], (POINTS + l) * 3);
  });
  // How thick the left leg is around its own bones: at the top of the thigh, the knee and the ankle.
  [[bone('thighL'), 0.78], [bone('shinL'), 0.5], [bone('footL'), 0.16]].forEach(([b, y], i) => {
    const next = [bone('shinL'), bone('footL'), bone('footL')][i], J = (n: number, j: number) => points[n * 3 + j], t = i > 1 ? 0 : clamp((J(b, 1) - y * scale) / (J(b, 1) - J(next, 1) || 1)), cx = J(b, 0) + (J(next, 0) - J(b, 0)) * t, c2 = J(b, 2) + (J(next, 2) - J(b, 2)) * t; let r = 0.03;
    for (let v = 0; v < BODY; v++) if (REF[v * 3] * J(b, 0) > 0 && ARM[v] < 0 && HANDW[v] < 0.1 && !SHOD[v] && Math.abs(REF[v * 3 + 1] - y) < 0.05) r = Math.max(r, Math.hypot(P[v * 3] - cx, P[v * 3 + 2] - c2) * (i ? 0.97 : 0.88)); points[LEGR + i] = r;
  });
  return { points, tall: k.tall };
}
type Put = (v: number, x: number, y: number, z: number) => void; type Reach = (an: number, y: number, tol?: number) => number;

/** Hats that are shapes of their own, and hair that stands up from the head. Seven rings, from the edge to the top. */
function crown(k: Look, hx: number, eyeY: number, hz: number, put: Put, reach: Reach, hair: Crown | undefined, top: number) {
  const C = CROWN.cols, made = (HAT[k.hat] as { made?: boolean }).made, line = (ang: number) => eyeY + 0.052 - 0.03 * smooth(0.8, 2.2, ang);
  for (let q = 0; q < C; q++) {
    const an = (q / C) * Math.PI * 2, ang = Math.min(an, Math.PI * 2 - an), s = Math.sin(an), c = Math.cos(an), side = Math.abs(s), ly = line(ang);
    const at = (r: number, R: number, y: number, dx = 0, dz = 0) => put(CROWN0 + r * C + q, hx + s * R + dx, y, hz - c * R + dz);
    /** A brim `w` wide, turned by `curl` at the sides and `droop` overall, under a crown `h` high that narrows to `n` and is dented by `d`. */
    const brimmed = (w: number, curl: number, droop: number, h: number, n: number, d: number, pinch: number) => {
      const b = reach(an, ly, 0.026) + 0.006, m = Math.max(b, reach(an, ly + 0.03, 0.026) + 0.006), lift = (f: number) => curl * side ** 2.5 * f - droop * f;
      at(0, b + w, ly + lift(1)); at(1, b + w * 0.5, ly + lift(0.4)); at(2, b, ly); at(3, m, ly + 0.03); at(4, m * (1 - (1 - n) * 0.45), ly + h * 0.66); at(5, m * n * (1 - pinch * Math.max(0, c) * side * 1.6), ly + h - pinch * 0.02 * Math.max(0, -c)); at(6, m * n * 0.12, ly + h - d);
    };
    if (made) switch (k.hat) {
      case 'fedora': brimmed(0.042, 0.012, 0.006, 0.118, 0.84, 0.02, 0.3); break;
      case 'cowboy': brimmed(0.078 - 0.012 * side, 0.052, 0.012, 0.128, 0.84, 0.026, 0.34); break;
      case 'sunhat': brimmed(0.092, 0.004, 0.022, 0.108, 0.86, 0.004, 0); break;
      case 'bucket': brimmed(0.03, 0, 0.034, 0.098, 0.9, 0.001, 0); break;
      case 'helmet': {
        // The same seven rings as the other hats. Pull the chin bar forward
        // of the nose and raise the bottom edge behind the neck.
        const front = Math.max(0, c), base = eyeY - 0.105 - 0.018 * front;
        const shell = Math.max(0.117 + 0.021 * c * c, reach(an, eyeY, 0.075) + 0.018);
        at(0, shell * 0.46, base + 0.015);
        at(1, shell * 0.94 + 0.012 * front, base);
        at(2, shell + 0.012 * front, eyeY - 0.044);
        at(3, shell + 0.006 * front, eyeY + 0.046);
        at(4, shell * 0.91, eyeY + 0.095);
        at(5, shell * 0.61, eyeY + 0.137);
        at(6, 0, eyeY + 0.155);
        break;
      }
      case 'hardhat': { const b = reach(an, ly, 0.026) + 0.014, u = 0.112; at(0, b + 0.012, ly - 0.004); at(1, b + 0.010, ly + 0.002); at(2, b, ly + 0.003); at(3, b * 0.985, ly + 0.03); at(4, b * 0.86, ly + u * 0.66); at(5, b * 0.52, ly + u * 0.93); at(6, 0, ly + u * 0.99); break; }
      case 'beret': { const b = reach(an, ly, 0.026) + 0.005, f = 0.022; at(0, b - 0.002, ly - 0.002); at(1, b, ly + 0.004); at(2, b, ly + 0.014); at(3, b + f + 0.012 * s, ly + 0.036, f * 0.5); at(4, b * 0.98 + f * 0.6, ly + 0.062 - 0.012 * s, f * 0.7); at(5, b * 0.6, ly + 0.082 - 0.01 * s, f * 0.6); at(6, 0, ly + 0.088, f * 0.4); break; }
      case 'flatcap': { const b = reach(an, ly, 0.026) + 0.006, f = Math.max(0, c), g = Math.max(0, -c); at(0, b, ly - 0.004); at(1, b, ly); at(2, b + 0.003, ly + 0.007); at(3, b + 0.006 + f * 0.030, ly + 0.018 - f * 0.010); at(4, b * 0.94 + f * 0.026, ly + 0.050 - f * 0.024 + g * 0.012); at(5, b * 0.62 + f * 0.02, ly + 0.076 - f * 0.012 + g * 0.006); at(6, 0, ly + 0.079); break; }
      case 'toque': { const b = reach(an, ly, 0.026) + 0.006, pl = q % 2 ? 0.006 : 0; at(0, b, ly); at(1, b, ly + 0.012); at(2, b, ly + 0.05); at(3, b + 0.004, ly + 0.055); at(4, b + 0.022 - pl, ly + 0.12); at(5, b + 0.014 - pl, ly + 0.155); at(6, 0, ly + 0.15); break; }
      case 'watchcap': { const b = reach(an, ly, 0.026) + 0.013, B = -c; at(0, b - 0.001, ly - 0.004); at(1, b + 0.004, ly - 0.001); at(2, b + 0.004, ly + 0.028); at(3, b - 0.001, ly + 0.031); at(4, b * 0.95 + 0.006 * B, ly + 0.066); at(5, b * 0.66 + 0.014 * B, ly + 0.10, 0, 0.01); at(6, 0, ly + 0.105, 0, 0.022); break; }
      case 'headphones': { // a hoop over the head whose lower ends swell into cups; the rest of the ring is out of sight inside the head
        const ph = ang, sg = Math.sign(s) || 1, up = 0.090 + top, ex = reach(sg * 1.5708, eyeY, 0.03) + 0.004, cup = ph > 1.4 && ph < 2.5, hid = ph > 2.5;
        for (let r = 0; r < CROWN.rows; r++) { const t = r / 3 - 1, edge = Math.abs(t) > 0.9, w = cup ? 0.033 * [0.75, 1, 0.75][q < 8 ? q - 4 : 12 - q] : 0.011; if (hid) { put(CROWN0 + r * C + q, hx + sg * 0.05 * Number(q !== 8), eyeY - 0.02, hz); continue; }
          if (cup) { const m = q < 8 ? q - 4 : 12 - q; put(CROWN0 + r * C + q, hx + sg * (ex + (edge ? -0.002 : m === 1 ? 0.028 : 0.022)), eyeY + 0.026 - m * 0.034, hz + 0.016 + t * w); } else put(CROWN0 + r * C + q, hx + s * (ex + 0.007 + (edge ? 0 : 0.006)), eyeY + 0.026 + Math.max(0, c) ** 0.85 * (up - 0.026 + (edge ? 0 : 0.007)), hz + 0.012 + t * w); }
        break; }
      case 'hood': { // open at the face, down to the collar at the back, and rounded over the top of the head
        const open = smooth(1.05, 1.5, ang), rim = eyeY + 0.09 - 0.19 * open, mid = Math.max(rim, eyeY + 0.055), crest = eyeY + 0.162, wide = (y: number) => Math.max(reach(an, y, 0.03), 0.06) + 0.017 + 0.012 * Math.max(0, -c);
        for (let r = 0; r < CROWN.rows; r++) { const half = CROWN.rows >> 1, t = Math.min(1, r / half), phi = (Math.max(0, r - half) / (CROWN.rows - 1 - half)) * (Math.PI / 2), y = r <= half ? rim + (mid - rim) * t : mid + (crest - mid) * Math.sin(phi); at(r, r === CROWN.rows - 1 ? 0 : r <= half ? wide(y) : wide(mid) * Math.cos(phi) ** 0.95, y, 0, 0.004); } break; }
    } else if (hair && k.hat === 'none' || hair === 'puff' && !HAT[k.hat]) {
      const h0 = eyeY + 0.052 - 0.024 * smooth(0.8, 1.5, ang), up = 0.122 + top, n = (r: number) => { const x = Math.sin((q * 7 + r * 13) * 12.9898) * 43758.5; return x - Math.floor(x); };
      for (let r = 0; r < CROWN.rows; r++) {
        const t = r / (CROWN.rows - 1), y = h0 + (eyeY + up - h0) * Math.sin(t * Math.PI / 2), R0 = r === 6 ? 0 : reach(an, y, 0.024), f = Math.max(0, c), swell = Math.sin(Math.min(1, t * 1.15) * Math.PI);
        switch (hair) {
          case 'afro': { const e = -1.05 + (Math.PI / 2 + 1.05) * t, big = 0.138 + 0.006 * n(r), low = eyeY + 0.052 - 0.10 * smooth(0.85, 1.5, ang); at(r, r ? Math.max(0, Math.cos(e)) * big : R0 - 0.004, Math.max(low + (r ? 0.004 * r : 0.004), eyeY + 0.066 + Math.sin(e) * big * 0.92)); break; }
          case 'curls': { const b = (0.012 + 0.014 * n(r)) * (0.45 + 0.55 * t); at(r, r ? (r === 6 ? 0 : R0 + b) : R0 - 0.002, y + (r ? b * 0.5 : 0)); break; }
          case 'flat': at(r, r ? (r === 6 ? 0 : r > 2 ? (reach(an, eyeY + 0.07, 0.03) + 0.004) * (r === 5 ? 0.92 : 1) : R0 + 0.004) : R0 - 0.002, r > 2 ? eyeY + (r === 3 ? 0.10 : 0.172 - f * 0.006) : y); break;
          case 'fin': { const w = [0.019, 0.018, 0.017, 0.015, 0.012, 0.008, 0][r], l = 0.094 - 0.05 * t, z = -c * l, ride = eyeY + up - 0.004 - 6.4 * (z + 0.01) ** 2 * 1.4; put(CROWN0 + r * C + q, hx + s * w, ride - 0.012 + t * (0.058 + 0.016 * f + 0.012 * n(r > 4 ? 1 : 0)), hz + 0.012 + z); break; }
          case 'pomp': { const b = f ** 1.4; at(r, r ? (r === 6 ? 0 : R0 + 0.003 + b * 0.026 * swell) : R0 - 0.002, y + b * 0.034 * swell + (r === 6 ? 0.012 : 0)); break; }
          case 'quiff': { const b = f ** 2; at(r, r ? (r === 6 ? 0 : R0 + 0.002 + b * 0.012 * swell) : R0 - 0.002, y + b * 0.044 * Math.sin(t * Math.PI * 0.8) + 0.004 * n(r)); break; }
          case 'spikes': { const b = r % 2 && r < 6 ? 0.024 * n(q) : 0; at(r, r ? (r === 6 ? 0.004 : R0 + b * 0.7) : R0 - 0.002, y + b + (r === 6 ? 0.018 : 0)); break; }
          case 'fringe': { const b = f ** 0.8; at(r, r ? (r === 6 ? 0 : R0 + 0.005) : R0 + 0.004 + b * 0.006, r ? y : h0 - b * (0.026 + 0.008 * n(1))); break; }
          case 'knot': { const w = Math.sin(t * Math.PI) * 0.031 + 0.002; put(CROWN0 + r * C + q, hx + s * w, eyeY + 0.090 + t * 0.052, hz + 0.020 - c * w); break; }
          case 'puff': { const w = Math.sin(clamp(t, 0.03, 0.97) * Math.PI) * 0.062; put(CROWN0 + r * C + q, hx + s * w * (0.95 + 0.1 * n(r)), eyeY + 0.056 + t * 0.105, hz + 0.052 - c * w * (0.95 + 0.1 * n(r + 3))); break; }
        }
      }
    } else for (let r = 0; r < CROWN.rows; r++) put(CROWN0 + r * C + q, hx, eyeY, hz);
  }
}
/** Collars, scarves, chains and whatever else goes round the neck. Four rings, from the lowest up and over. */
function throat(k: Look, cut: Cut, put: Put, reach: Reach, hx: number, ny: number, nz: number) {
  const C = NECK.cols, w = k.neckwear, fold = cut.fold && !['scarf', 'fur', 'roll', 'hood', 'bandana'].includes(w) ? cut.fold : null, wing = k.top === 'camp' || k.top === 'widePolo' || k.top === 'peacoat' || k.top === 'duster' ? 0.03 : 0.018;
  for (let q = 0; q < C; q++) {
    const an = (q / C) * Math.PI * 2, s = Math.sin(an), c = Math.cos(an), f = Math.max(0, c), b = Math.max(0, -c), at = (r: number, R: number, y: number) => put(NECK0 + r * C + q, hx + s * R, y, nz - c * R);
    /** Lies against whatever is under it at that height. */
    const lie = (y: number, o: number) => reach(an, y, 0.016) + o;
    if (w === 'bandana') { const y0 = ny - 0.012 - 0.082 * f ** 3; at(0, lie(y0, 0.008), y0); at(1, lie(ny - 0.004 - 0.03 * f, 0.012), ny - 0.004 - 0.03 * f); at(2, lie(ny + 0.018, 0.010), ny + 0.018); at(3, lie(ny + 0.028, 0.002), ny + 0.028); }
    else if (w === 'scarf' || w === 'roll' || w === 'fur') { const g = w === 'scarf' ? 0.024 : w === 'fur' ? 0.032 + 0.02 * b : 0.010, y = ny + (w === 'roll' ? 0.016 : 0.0), h = w === 'roll' ? 0.034 : 0.044; at(0, lie(y - h * 0.4, 0.004), y - h * 0.4 - (w === 'fur' ? 0.03 * f : 0)); at(1, lie(y, g), y - h * 0.05); at(2, lie(y + h * 0.3, g * 0.85), y + h * 0.5); at(3, lie(y + h * 0.7, 0.002), y + h * 0.62); }
    else if (w === 'hood') { const g = 0.012 + 0.05 * b, y = ny - 0.018 * f; at(0, lie(y - 0.034, 0.010), y - 0.034 - 0.03 * b); at(1, Math.max(lie(y - 0.02, g), lie(y - 0.034, 0.016)), y - 0.012 - 0.02 * b); at(2, lie(y + 0.01, g * 0.8), y + 0.022 + 0.012 * b); at(3, lie(y + 0.02, 0.004), y + 0.016); }
    else if (w === 'phones') { const g = 0.016 + 0.018 * Math.abs(s) ** 6, h = 0.008 + 0.026 * Math.abs(s) ** 6, y = ny - 0.004 - 0.02 * f; at(0, lie(y, 0.006), y - h); at(1, lie(y, 0.006 + g), y - h * 0.7); at(2, lie(y, 0.006 + g), y + h * 0.7); at(3, lie(y, 0.006), y + h); }
    else if (fold) { // a band that stands, then folds over; open at the throat
      const gap = f > 0.93 ? 1 : 0, y = ny + 0.016 - 0.026 * f ** 2, dn = wing * (1 + 0.7 * f); at(0, lie(y - 0.012, 0.003), y - 0.014); at(1, lie(y, 0.005), y + 0.010 - gap * 0.012); at(2, lie(y, 0.010), y + 0.009 - gap * 0.012); at(3, lie(y - dn, 0.016), y - dn - gap * 0.004); }
    else for (let r = 0; r < NECK.rows; r++) put(NECK0 + r * C + q, hx, ny, nz);
  }
}
/** Bags and belts: one on the back or under an arm, two at the hips. */
function carried(k: Look, put: Put, scale: number, hem: number) {
  const lay = (n: number, x: number, y: number, z: number, w: number, h: number, d: number, lean = 0, turn = 0) => { for (let r = 0; r < BAG.rows; r++) for (let c = 0; c < BAG.cols; c++) { const [px, py, pz] = pillow(c, r), a = px * w, b = py * h, e = pz * d, X = a * Math.cos(lean) - b * Math.sin(lean), Y = a * Math.sin(lean) + b * Math.cos(lean), s = Math.sin(turn), t = Math.cos(turn); put(BAG0 + (n * BAG.rows + r) * BAG.cols + c, x + X * t + e * s, y + Y, z - X * s + e * t); } };
  const none = (n: number) => lay(n, 0, n ? 0.9 : 1.2, 0.02, 0, 0, 0), up = P[(BODY + bone('chest')) * 3 + 1] - REF[(BODY + bone('chest')) * 3 + 1];
  /** How far the clothes reach at a height and angle, 0 in front. */
  const out = (an: number, y: number, tol = 0.05) => { let far = 0.05; const s = Math.sin(an), c = Math.cos(an); for (const v of TRUNK) { if (Math.abs(P[v * 3 + 1] - y) > tol) continue; const d = P[v * 3] * s - P[v * 3 + 2] * c; if (d > far) far = d; } return far; };
  const hip = (n: number, an: number, y: number, w: number, h: number, d: number) => { const R = out(an, y * scale) + d * 0.72 + (hem < 0.95 && y < 1.03 ? 0.008 : 0); lay(n, Math.sin(an) * R, y * scale, -Math.cos(an) * R, w, h, d, 0, -an); };
  const back = (y: number) => out(Math.PI, y + up, 0.09); none(0); none(1); none(2);
  switch (k.bag) {
    case 'backpack': lay(0, 0, 1.2 + up, back(1.2) + 0.062, 0.135, 0.19, 0.07, 0); break;
    case 'sling': lay(0, 0.03, 1.17 + up, back(1.17) + 0.032, 0.1, 0.062, 0.036, 0.6); break;
    case 'tote': { const y = 1.16 + up; lay(0, 0.05, y - 0.06, back(1.12) + 0.05, 0.13, 0.13, 0.05, 0.12); break; }
    case 'fanny': hip(1, 0, 1.0, 0.075, 0.04, 0.028); break;
    case 'toolbelt': hip(1, 0.72, 0.965, 0.045, 0.055, 0.026); hip(2, -0.78, 0.96, 0.04, 0.06, 0.028); break;
    case 'duty': hip(1, 0.8, 0.985, 0.032, 0.036, 0.022); hip(2, -0.92, 0.95, 0.022, 0.07, 0.03); break;
    case 'holster': hip(1, 0.85, 0.96, 0.022, 0.06, 0.026); break;
  }
}
const Q = new Float32Array(VERTS * 3);
function normals(p: Float32Array, n: number, faces: ArrayLike<number>) {
  N.fill(0);
  for (let i = 0; i < faces.length; i += 3) {
    const a = faces[i] * 3, b = faces[i + 1] * 3, c = faces[i + 2] * 3, ux = p[b] - p[a], uy = p[b + 1] - p[a + 1], uz = p[b + 2] - p[a + 2], vx = p[c] - p[a], vy = p[c + 1] - p[a + 1], vz = p[c + 2] - p[a + 2], x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx;
    N[a] += x; N[a + 1] += y; N[a + 2] += z; N[b] += x; N[b + 1] += y; N[b + 2] += z; N[c] += x; N[c + 1] += y; N[c + 2] += z;
  }
  for (let v = 0; v < n * 3; v += 3) { const l = Math.hypot(N[v], N[v + 1], N[v + 2]) || 1; N[v] /= l; N[v + 1] /= l; N[v + 2] /= l; }
}
