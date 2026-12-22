import { BLOB, HEAD } from './peopleData';

/**
 * Bodies. Everybody shares one triangulation, and is a blend of measured human shapes (sex, age, build, ancestry and
 * face) with clothes worked out over the top. Nothing is stored per person: `dress` turns a look into vertices.
 */
const raw = Uint8Array.from(atob(BLOB), c => c.charCodeAt(0)).buffer;
type Name = keyof typeof HEAD.at;
const AT = HEAD.at as unknown as Record<Name, [number, number]>;
export const u8 = (k: Name) => new Uint8Array(raw, ...AT[k]), i8 = (k: Name) => new Int8Array(raw, ...AT[k]), i16 = (k: Name) => new Int16Array(raw, ...AT[k]), u16 = (k: Name) => new Uint16Array(raw, ...AT[k]);
const metres = (k: Name) => Float32Array.from(i16(k), v => v / 15000);

export type Shape = 'african' | 'asian' | 'heavy' | 'thin' | 'buff' | 'old';
export type Feature = 'noseWide' | 'noseLong' | 'noseHump' | 'jawWide' | 'chinOut' | 'square' | 'oval' | 'faceFat' | 'lips' | 'mouthWide' | 'brow' | 'cheeks' | 'smile';
export type Top = 'tee' | 'tank' | 'shirt' | 'hoodie' | 'jacket' | 'puffer' | 'suit' | 'track' | 'uniform' | 'vest' | 'apron';
export type Bottom = 'jeans' | 'baggy' | 'slacks' | 'shorts' | 'skirt' | 'dress' | 'leggings';
export type Hair = 'bald' | 'buzz' | 'short' | 'slick' | 'afro' | 'bob' | 'long' | 'tail' | 'bun' | 'braids';
export type Hat = 'none' | 'cap' | 'beanie' | 'police' | 'bandana';
export interface Look {
  female: boolean; shape: Partial<Record<Shape, number>>; face: Partial<Record<Feature, number>>; tall: number;
  skin: number; hair: number; eyes: number; lips: number; beard: number;
  top: Top; topColor: number; under: number; bottom: Bottom; bottomColor: number; shoes: number; hairKind: Hair; hat: Hat; hatColor: number; shades: number; prop: 'none' | 'pistol' | 'phone' | 'bat';
}
interface Cut { /** Where the sleeve ends, 0 at the shoulder and 1 at the wrist. */ sleeve: number; ease: number; belly: number; /** Height where the garment hangs to. Above the waist means tucked in. */ hem: number; flare: number; /** Height of the neckline at the front. */ neck: number; collar: number }
const CUT: Record<Top, Cut> = {
  tee: { sleeve: 0.36, ease: 0.008, belly: 0.012, hem: 0.86, flare: 0.012, neck: 1.375, collar: 0 }, tank: { sleeve: -0.2, ease: 0.003, belly: 0.004, hem: 0.93, flare: 0.004, neck: 1.31, collar: 0 },
  shirt: { sleeve: 0.97, ease: 0.009, belly: 0.012, hem: 1.02, flare: 0, neck: 1.40, collar: 0.008 }, hoodie: { sleeve: 0.99, ease: 0.019, belly: 0.024, hem: 0.85, flare: 0.016, neck: 1.385, collar: 0.045 },
  jacket: { sleeve: 1, ease: 0.017, belly: 0.02, hem: 0.87, flare: 0.014, neck: 1.40, collar: 0.018 }, puffer: { sleeve: 0.99, ease: 0.038, belly: 0.042, hem: 0.86, flare: 0.03, neck: 1.42, collar: 0.03 },
  suit: { sleeve: 0.98, ease: 0.014, belly: 0.016, hem: 0.79, flare: 0.022, neck: 1.40, collar: 0.01 }, track: { sleeve: 0.99, ease: 0.014, belly: 0.018, hem: 0.88, flare: 0.01, neck: 1.41, collar: 0.012 },
  uniform: { sleeve: 0.4, ease: 0.01, belly: 0.012, hem: 1.02, flare: 0, neck: 1.40, collar: 0.008 }, vest: { sleeve: 0.97, ease: 0.016, belly: 0.02, hem: 0.88, flare: 0.012, neck: 1.40, collar: 0.006 },
  apron: { sleeve: 0.6, ease: 0.009, belly: 0.012, hem: 0.62, flare: 0.012, neck: 1.40, collar: 0.006 },
};
/** Ease at the hip, knee and ankle, and where the leg ends. */
const LEG: Record<Bottom, [number, number, number, number]> = { jeans: [0.005, 0.012, 0.018, 0.07], baggy: [0.012, 0.03, 0.042, 0.055], slacks: [0.007, 0.018, 0.024, 0.065], shorts: [0.01, 0.035, 0.03, 0.5], skirt: [0.004, 0, 0, 0.93], dress: [0.004, 0, 0, 0.93], leggings: [0.002, 0.002, 0.002, 0.1] };
const HAIR: Record<Hair, { top: number; side: number; drop: number }> = { bald: { top: 0, side: 0, drop: 0 }, buzz: { top: 0.004, side: 0.002, drop: 0 }, short: { top: 0.022, side: 0.009, drop: 0 }, slick: { top: 0.016, side: 0.012, drop: 0 }, afro: { top: 0.062, side: 0.052, drop: 0 }, bob: { top: 0.02, side: 0.016, drop: 0.2 }, long: { top: 0.02, side: 0.015, drop: 0.36 }, tail: { top: 0.01, side: 0.007, drop: 0.3 }, bun: { top: 0.01, side: 0.007, drop: 0.07 }, braids: { top: 0.013, side: 0.011, drop: 0.32 } };
export const topId = (t: Top) => Object.keys(CUT).indexOf(t), bottomId = (b: Bottom) => Object.keys(LEG).indexOf(b), hairId = (h: Hair) => Object.keys(HAIR).indexOf(h), hatId = (h: Hat) => ['none', 'cap', 'beanie', 'police', 'bandana'].indexOf(h), cutOf = (t: Top) => CUT[t], legEnd = (b: Bottom) => LEG[b][3];

// ---------- the parts every person has beyond their skin: a hem, falling hair, a peak, glasses and something in the hand
export const KIND = { body: 0, eyeL: 1, eyeR: 2, hem: 3, drape: 4, peak: 5, glasses: 6, prop: 7 } as const;
const HEM = { cols: 16, rows: 4 }, DRAPE = { cols: 11, rows: 6 }, PEAK = { cols: 8, rows: 2 };
export const BODY = HEAD.verts, BONES = HEAD.bones, POINTS = BONES + HEAD.points.length;
const HEM0 = BODY, DRAPE0 = HEM0 + HEM.cols * HEM.rows, PEAK0 = DRAPE0 + DRAPE.cols * DRAPE.rows, GLASS0 = PEAK0 + PEAK.cols * PEAK.rows, PROP0 = GLASS0 + 16;
export const VERTS = PROP0 + 16, WIDE = 64, HIGH = Math.ceil(VERTS / WIDE);
export const bone = (n: string) => (HEAD.names as readonly string[]).indexOf(n), point = (n: string) => BONES + (HEAD.points as readonly string[]).indexOf(n);

const REF = metres('ref'), BASE = { m: metres('male'), f: metres('female') }, ARM = Float32Array.from(i8('arm'), v => v / 80), W = u8('weight'), B = u8('bone'), EYE = u8('eye');
const share = (v: number, set: number[]) => { let s = 0; for (let k = 0; k < 3; k++) if (set.includes(B[v * 3 + k])) s += W[v * 3 + k]; return s / 255; };
const set = (...n: string[]) => n.map(bone), HEADW = new Float32Array(BODY), HANDW = new Float32Array(BODY), FOOTW = new Float32Array(BODY), LEGW = new Float32Array(BODY);
for (let v = 0; v < BODY; v++) { HEADW[v] = share(v, set('head')); HANDW[v] = share(v, set('handL', 'fingL', 'handR', 'fingR')); FOOTW[v] = share(v, set('footL', 'toeL', 'footR', 'toeR')); LEGW[v] = share(v, set('thighL', 'shinL', 'thighR', 'shinR')); }
export const FACE = { z: HEAD.faceInfo[0], y0: HEAD.faceInfo[1], y1: HEAD.faceInfo[2], mouth: HEAD.faceInfo[3], size: HEAD.face, map: () => new Uint8Array(raw, ...AT.face) };
const EYES = [BODY + point('eye.L____head'), BODY + point('eye.R____head')], EYE_Y = REF[EYES[0] * 3 + 1];

/** How much of the waist bends with the spine, so that the top of a hem moves with the cloth above it. */
const SPINE = (() => { let s = 0, n = 0; for (let v = 0; v < BODY; v++) if (ARM[v] < 0 && Math.abs(REF[v * 3 + 1] - 1.04) < 0.03) { s += share(v, set('spine', 'chest')); n++; } return n ? s / n : 0.5; })();

/** Per-vertex data that never changes: average position, kind, bones, arm position and shade. */
function fixed() {
  const ref = new Float32Array(VERTS * 3), info = new Float32Array(VERTS * 3), bones = new Uint8Array(VERTS * 4), weights = new Uint8Array(VERTS * 4), ao = u8('ao');
  ref.set(REF.subarray(0, BODY * 3));
  const put = (v: number, kind: number, a: number, shade: number, w: [string, number][]) => { info.set([kind, a, shade], v * 3); let t = 0; w.forEach(([n, k], i) => { bones[v * 4 + i] = bone(n); weights[v * 4 + i] = Math.round(k * 255); t += Math.round(k * 255); }); weights[v * 4] += 255 - t; };
  for (let v = 0; v < BODY; v++) {
    const e = EYE[v] ? (REF[v * 3] * REF[EYES[0] * 3] > 0 ? 0 : 1) : -1;
    info.set([e < 0 ? 0 : KIND.eyeL + e, ARM[v], ao[v] / 255], v * 3);
    for (let k = 0; k < 3; k++) { bones[v * 4 + k] = B[v * 3 + k]; weights[v * 4 + k] = W[v * 3 + k]; }
    if (e >= 0) for (let k = 0; k < 3; k++) ref[v * 3 + k] = (REF[v * 3 + k] - REF[EYES[e] * 3 + k]) / 0.0125;
  }
  for (let r = 0; r < HEM.rows; r++) for (let c = 0; c < HEM.cols; c++) {
    const v = HEM0 + r * HEM.cols + c, t = r / (HEM.rows - 1), a = (c / HEM.cols) * Math.PI * 2, side = Math.min(1, Math.max(0, 0.5 - Math.sin(a) * 1.1)), leg = t * 0.72;
    ref.set([Math.sin(a), t, -Math.cos(a)], v * 3); put(v, KIND.hem, t, 0.95 - t * 0.1, r ? [['hips', 1 - leg], ['thighL', leg * side], ['thighR', leg * (1 - side)]] : [['hips', 1 - SPINE], ['spine', SPINE]]);
  }
  for (let r = 0; r < DRAPE.rows; r++) for (let c = 0; c < DRAPE.cols; c++) {
    const v = DRAPE0 + r * DRAPE.cols + c, t = r / (DRAPE.rows - 1), body = Math.max(0, t * 1.25 - 0.45);
    ref.set([c / (DRAPE.cols - 1) - 0.5, t, 0], v * 3); put(v, KIND.drape, t, 0.9 - t * 0.15, [['head', 1 - body], ['neck', body * 0.4], ['chest', body * 0.6]]);
  }
  for (let v = PEAK0; v < VERTS; v++) { const k = v < GLASS0 ? KIND.peak : v < PROP0 ? KIND.glasses : KIND.prop, i = v - PEAK0; ref.set([i % PEAK.cols, Math.floor(i / PEAK.cols), v - PROP0], v * 3); put(v, k, 0, 1, [[k === KIND.prop ? 'handR' : 'head', 1]]); }
  return { ref, info, bones, weights };
}
export const FIXED = fixed();

/** Triangles for a person nearby, in the middle distance, and far off. */
export const LODS = [0, 1, 2].map(l => {
  const out: number[] = [...u16(`lod${l}` as Name)], grid = (at: number, cols: number, rows: number, wrap: boolean, sc: number, sr: number) => {
    for (let r = 0; r + sr < rows; r += sr) for (let c = 0; c < (wrap ? cols : cols - 1); c += sc) { const d = (c + sc) % (wrap ? cols : 1e9), e = wrap ? d : Math.min(d, cols - 1), a = at + r * cols + c, b = at + r * cols + e, p = a + sr * cols, q = b + sr * cols; out.push(a, b, p, b, q, p); }
  };
  const s = l ? 2 : 1; grid(HEM0, HEM.cols, HEM.rows, true, s, l ? 3 : 1); grid(DRAPE0, DRAPE.cols, DRAPE.rows, false, s, l ? 5 : 1);
  if (l < 2) { grid(PEAK0, PEAK.cols, PEAK.rows, false, s, 1); for (const p of [PROP0, PROP0 + 8]) for (const [a, b, c, d] of [[0, 1, 3, 2], [4, 6, 7, 5], [0, 4, 5, 1], [2, 3, 7, 6], [0, 2, 6, 4], [1, 5, 7, 3]]) out.push(p + a, p + b, p + c, p + a, p + c, p + d); }
  if (!l) for (let q = 0; q < 4; q++) { const a = GLASS0 + q * 4; out.push(a, a + 1, a + 2, a, a + 2, a + 3); }
  return new Uint16Array(out);
});

const clamp = (x: number, a = 0, b = 1) => (x < a ? a : x > b ? b : x), smooth = (a: number, b: number, x: number) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
/** The edge of the hair at an angle round the head, 0 at the front and pi at the back. The shader draws the same line. */
const hairline = (a: number, f: boolean) => 0.068 + (f ? -0.012 : 0.009) * Math.exp(-(((a - 0.62) / (f ? 0.45 : 0.2)) ** 2)) + (0.034 - 0.068) * smooth(0.75, 1.3, a) + (-0.075 - 0.034) * smooth(1.8, 2.3, a);
const P = new Float32Array((BODY + POINTS) * 3), N = new Float32Array(VERTS * 3), SKIN_FACES = LODS[0];

/** Writes position and packed normal for every vertex of a person, and returns their joints. */
export function dress(k: Look, out: Float32Array): { points: Float32Array; tall: number } {
  const sex = k.female ? 'female' : 'male', base = k.female ? BASE.f : BASE.m; P.set(base);
  const mix = (n: string, w: number) => { if (!w) return; const d = i8(n as Name), s = (HEAD.shapes as Record<string, number>)[n] * w; for (let i = 0; i < P.length; i++) P[i] += d[i] * s; };
  for (const [n, w] of Object.entries(k.shape)) mix(`${sex}.${n}`, w);
  for (const [n, w] of Object.entries(k.face)) mix(`face.${n}`, w);
  const cloth = i8(`${sex}.cloth` as Name), cs = (HEAD.shapes as Record<string, number>)[`${sex}.cloth`], cut = CUT[k.top], leg = LEG[k.bottom], waist = 1.0, H = HAIR[k.hairKind], hat = k.hat !== 'none' && k.hat !== 'bandana', hx = P[(BODY + bone('head')) * 3], eyeY = P[EYES[0] * 3 + 1], hz = (P[EYES[0] * 3 + 2] + 0.095), HY = eyeY + 0.035;
  normals(P, BODY, u16('lod0'));
  const hangs = k.bottom === 'skirt' || k.bottom === 'dress' || cut.hem < 0.98;
  const skirt = k.bottom === 'skirt' || k.bottom === 'dress', tight = k.top === 'tank' || k.bottom === 'dress';
  for (let v = 0; v < BODY; v++) {
    if (EYE[v]) continue;
    const x = REF[v * 3], y = REF[v * 3 + 1], z = REF[v * 3 + 2], a = ARM[v], i = v * 3; let e = 0, c = 0;
    if (HEADW[v] > 0.4 && y > 1.45) {
      // Hair is the scalp, pushed out by its thickness.
      const ang = Math.atan2(Math.abs(x), FACE.z - z + 0.02), up = y - EYE_Y, h = up - hairline(ang, k.female);
      if (hat) { const line = 0.052 - 0.03 * smooth(0.8, 2.2, ang), m = smooth(-0.006, 0.008, up - line); e = m * (k.hat === 'beanie' ? 0.015 : 0.011); if (k.hat === 'police' && up > 0.075) e += 0.03 * smooth(0.075, 0.09, up); }
      if (!hat || h < 0.03) e = Math.max(e, (H.side + (H.top - H.side) * smooth(0.05, 0.1, up)) * smooth(0, 0.022, h) * (hat ? 0.35 : 1));
      if (e) { let dx = P[i] - hx, dy = P[i + 1] - HY, dz = P[i + 2] - hz; const l = Math.hypot(dx, dy, dz) || 1; dx /= l; dy /= l; dz /= l; if (k.hat === 'police' && hat && up > 0.075) dy *= 0.1; P[i] += dx * e; P[i + 1] += dy * e; P[i + 2] += dz * e; }
      continue;
    }
    if (FOOTW[v] > 0.5) { e = 0.004; }
    else if (HANDW[v] < 0.5) {
      const arm = a >= 0, front = z < 0, neck = front ? cut.neck : Math.max(1.41, cut.neck);
      if (!arm && y < waist) { // legs
        if (y > leg[3]) { c = 1; const t = clamp((0.9 - y) / 0.42), s = clamp((0.48 - y) / 0.4); e = (leg[0] + (leg[1] - leg[0]) * t) * (1 - s) + leg[2] * s; if (LEGW[v] < 0.5) e = Math.min(e, 0.008); if (skirt) e = 0.002; }
      } else if (arm ? a < cut.sleeve : y < neck + 0.02) { // body and sleeves
        c = arm ? 1 : smooth(neck + 0.02, neck - 0.03, y); const t = arm ? smooth(0, 0.3, a) : smooth(1.3, 1.02, y);
        e = arm ? cut.ease * (0.75 + 0.35 * t) + (cut.sleeve < 0.7 ? 0.01 * smooth(cut.sleeve - 0.25, cut.sleeve, a) : cut.ease * 0.45 * smooth(0.82, 0.95, a) - cut.ease * 0.7 * smooth(0.95, 1, a)) : cut.ease + (cut.belly - cut.ease) * t;
        if (tight) e *= 0.6;
        if (k.top === 'suit' && !arm && y > 1.33) e += 0.006;
        if (hangs && !arm && y < 1.06) e = 0.002 + e * smooth(1.03, 1.06, y);
        e *= c;
      }
      if (cut.collar && y > 1.33 && y < 1.47 && !arm) { const back = clamp(0.35 + z * 9); e += cut.collar * smooth(1.35, 1.4, y) * (1 - smooth(1.42, 1.46, y)) * (cut.collar > 0.02 ? 0.35 + 0.65 * back : 1); c = Math.max(c, 0.5); }
    }
    if (c || e) for (let j = 0; j < 3; j++) P[i + j] += cloth[i + j] * cs * c + N[i + j] * e;
  }

  // ---------- the hem: how far the hips and thighs reach in each direction, then hang cloth from that
  const X = out, set3 = (v: number, x: number, y: number, z: number) => { X[v * 4] = x; X[v * 4 + 1] = y; X[v * 4 + 2] = z; };
  for (let v = 0; v < BODY; v++) set3(v, P[v * 3], P[v * 3 + 1], P[v * 3 + 2]);
  const hem = skirt ? (k.bottom === 'dress' ? 0.54 : 0.5) : cut.hem, hang = skirt || cut.hem < 0.98, scale = P[(BODY + bone('hips')) * 3 + 1] / REF[(BODY + bone('hips')) * 3 + 1], cz = P[(BODY + bone('spine')) * 3 + 2];
  const reach = new Float32Array(HEM.cols * HEM.rows).fill(0.05), topY = skirt && cut.hem > 0.98 ? 1.0 : 1.04;
  if (hang) for (let v = 0; v < BODY; v++) {
    if (ARM[v] >= 0 || HANDW[v] > 0.1) continue;
    for (let r = 0; r < HEM.rows; r++) { const y = topY + (hem - topY) * (r / (HEM.rows - 1)); if (Math.abs(REF[v * 3 + 1] - y) > 0.065) continue; for (let q = 0; q < HEM.cols; q++) { const an = (q / HEM.cols) * Math.PI * 2, d = P[v * 3] * Math.sin(an) - (P[v * 3 + 2] - cz) * Math.cos(an), at = r * HEM.cols + q; if (d > reach[at]) reach[at] = d; } }
  }
  for (let r = 0; r < HEM.rows; r++) for (let q = 0; q < HEM.cols; q++) {
    const v = HEM0 + r * HEM.cols + q, at = r * HEM.cols + q, t = r / (HEM.rows - 1), an = (q / HEM.cols) * Math.PI * 2;
    if (!hang) { set3(v, 0, 0.9, cz); continue; }
    if (r) reach[at] = Math.max(reach[at], reach[at - HEM.cols] * (skirt ? 0.985 : 0.97)); // cloth hangs from the widest point above
    let d = reach[at] + (r ? 0.004 + (skirt ? 0.03 : cut.flare) * t  : 0.003); if (k.top === 'apron' && !skirt && Math.cos(an) < -0.15) d = r ? 0.05 : d;
    set3(v, d * Math.sin(an), (topY + (hem - topY) * t) * scale, cz - d * Math.cos(an));
  }

  // ---------- hair that falls, the peak of a cap, glasses, and what is in the hand
  const chinY = P[(BODY + bone('head')) * 3 + 1] - 0.03, thick = H.side + 0.004, strand = new Float32Array(DRAPE.cols);
  /** How far the head reaches from its middle in one direction at one height. */
  const headAt = (an: number, y: number) => { let far = 0; for (let v = 0; v < BODY; v++) { if (HEADW[v] < 0.4 || Math.abs(P[v * 3 + 1] - y) > 0.022) continue; const x = P[v * 3] - hx, z = P[v * 3 + 2] - hz - 0.004, r = Math.hypot(x, z); if (r > far && (x * Math.sin(an) - z * Math.cos(an)) > r * 0.97) far = r; } return far; };
  for (let r = 0; r < DRAPE.rows; r++) for (let q = 0; q < DRAPE.cols; q++) {
    const v = DRAPE0 + r * DRAPE.cols + q, t = r / (DRAPE.rows - 1), u = q / (DRAPE.cols - 1);
    if (!H.drop || (hat && k.hairKind === 'bun')) { set3(v, hx, eyeY, hz); continue; }
    if (k.hairKind === 'tail' || k.hairKind === 'bun') { // gathered behind the head
      const an = u * Math.PI * 2, bun = k.hairKind === 'bun', w = bun ? 0.038 * Math.sin(Math.PI * clamp(t, 0.02, 0.98)) : 0.014 + 0.022 * Math.sin(Math.PI * clamp(t * 0.95 + 0.05)), cy = eyeY + (bun ? 0.055 : 0.035) - H.drop * (bun ? t : t * t * 0.55 + t * 0.45), back = hz + 0.092 + (bun ? 0.03 : 0.05 * Math.sin(Math.min(1, t * 1.7) * Math.PI) + 0.012);
      set3(v, hx + Math.sin(an) * w, cy, back + Math.cos(an) * w); continue;
    }
    const an = 0.86 + u * (Math.PI * 2 - 1.72), side = Math.abs(Math.sin(an)), back = -Math.cos(an), y = eyeY + 0.062 - (H.drop + 0.06) * t, low = smooth(0, -0.1, y - chinY), rx = (back < 0 ? 0.071 : 0.076) + thick, rz = 0.1 + thick, body = low * (0.025 + 0.02 * back), wob = k.hairKind === 'braids' ? 0.004 * (q % 2 ? 1 : -1) : 0;
    const fx = Math.sin(an) * (rx + low * 0.012 + wob), fz = back * (back > 0 ? rz - low * 0.02 + body : rz * 0.8) + wob + (side > 0.8 ? 0.01 * low : 0);
    // Down to the chin it lies against the head and cheek, then it falls free.
    const lie = low < 1 ? Math.max(headAt(an, y) + (r ? 0.005 : -0.003), r ? strand[q] * (back < 0 ? 0.94 : 0.985) : 0) : strand[q]; strand[q] = lie;
    set3(v, hx + Math.sin(an) * lie * (1 - low) + fx * low, y, hz + 0.004 + back * lie * (1 - low) + fz * low);
  }
  for (let r = 0; r < 2; r++) for (let q = 0; q < PEAK.cols; q++) {
    const v = PEAK0 + r * PEAK.cols + q, an = (q / (PEAK.cols - 1) - 0.5) * 2, on = k.hat === 'cap' || k.hat === 'police', o = r * (k.hat === 'cap' ? 0.068 : 0.042) * Math.cos(an * 1.25);
    if (on) set3(v, hx + Math.sin(an) * (0.082 + o * 0.25), eyeY + 0.054 - r * (0.012 + 0.012 * an * an) - 0.01 * an * an, hz - Math.cos(an) * 0.112 - o); else set3(v, hx, eyeY, hz);
  }
  for (let q = 0; q < 4; q++) for (let c = 0; c < 4; c++) {
    const v = GLASS0 + q * 4 + c, right = c === 1 || c === 2, up = c > 1, s = q % 2 ? 1 : -1, ex = Math.abs(P[EYES[0] * 3]), ez = P[EYES[0] * 3 + 2];
    if (!k.shades) set3(v, hx, eyeY, hz);
    else if (q < 2) set3(v, s * ex + (right ? 0.025 : -0.025), eyeY + (up ? 0.014 : -0.019), ez - 0.024 + Math.abs(s * ex + (right ? 0.025 : -0.025)) * 0.16);
    else set3(v, s * (right ? 0.079 : ex + 0.025), eyeY + (up ? 0.011 : 0.005), right ? hz + 0.005 : ez - 0.015);
  }
  const J = (n: number, j: number) => P[n * 3 + j], h0 = BODY + bone('handR'), f0 = BODY + bone('fingR'), i1 = BODY + point('finger2-1.R____head'), i5 = BODY + point('finger5-1.R____head'), axis = (a: number, b: number) => { const d = [0, 1, 2].map(j => J(b, j) - J(a, j)), l = Math.hypot(...d); return d.map(q => q / l); };
  const f = axis(h0, f0), s = axis(i1, i5), n = [f[1] * s[2] - f[2] * s[1], f[2] * s[0] - f[0] * s[2], f[0] * s[1] - f[1] * s[0]], palm = [0, 1, 2].map(j => (J(h0, j) + J(f0, j)) / 2);
  // Boxes in the hand's own frame: along the fingers, toward the little finger, and out of the palm.
  const box = (at: number, c: number[], h: number[]) => { for (let q = 0; q < 8; q++) { const a = c[0] + (q & 1 ? h[0] : -h[0]), b = c[1] + (q & 2 ? h[1] : -h[1]), d = c[2] + (q & 4 ? h[2] : -h[2]); set3(at + q, ...([0, 1, 2].map(j => palm[j] + f[j] * a + s[j] * b + n[j] * d) as [number, number, number])); } };
  // A bat is gripped across the palm and sticks out past the first finger: the barrel, then the handle.
  if (k.prop === 'bat') { box(PROP0, [0.045, -0.4, 0.02], [0.028, 0.24, 0.028]); box(PROP0 + 8, [0.045, -0.04, 0.02], [0.015, 0.13, 0.015]); } else if (k.prop === 'phone') { box(PROP0, [0.05, 0, 0.026], [0.065, 0.03, 0.007]); box(PROP0 + 8, [0, 0, 0], [0, 0, 0]); } else { box(PROP0, [0.09, -0.045, 0.02], [0.09, 0.016, 0.012]); box(PROP0 + 8, [0.035, 0.0, 0.02], [0.02, 0.05, 0.011]); }

  // ---------- smooth normals over the finished figure, packed two to a float
  for (let v = 0; v < VERTS; v++) { Q[v * 3] = X[v * 4]; Q[v * 3 + 1] = X[v * 4 + 1]; Q[v * 3 + 2] = X[v * 4 + 2]; }
  normals(Q, VERTS, SKIN_FACES);
  for (let v = 0; v < VERTS; v++) {
    const x = N[v * 3], y = N[v * 3 + 1], z = N[v * 3 + 2], l = Math.abs(x) + Math.abs(y) + Math.abs(z) || 1; let p = x / l, q = y / l;
    if (z < 0) { const o = p; p = (1 - Math.abs(q)) * (o < 0 ? -1 : 1); q = (1 - Math.abs(o)) * (q < 0 ? -1 : 1); }
    X[v * 4 + 3] = Math.round((p * 0.5 + 0.5) * 2047) + Math.round((q * 0.5 + 0.5) * 2047) * 2048;
  }
  return { points: P.slice(BODY * 3), tall: k.tall };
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
