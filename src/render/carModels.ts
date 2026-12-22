import * as THREE from 'three';
import { SPECS, type CarKind, type CarSpec } from '../game/carPhysics';
import { layer } from './textures';

type P = readonly [number, number, number];
type Shade = (n: P, p: P) => number;
/** How painted metal catches the sky: bright on top, a band of light along the shoulder, dark below. */
const PAINT: Shade = ([, y]) => (y > 0 ? 0.6 + 0.4 * Math.min(1, y * 1.15) + 0.12 * Math.exp(-(((y - 0.42) / 0.16) ** 2)) : 0.6 + 0.36 * y);
const PLAIN: Shade = ([x, y, z]) => 0.74 + 0.24 * y - 0.06 * Math.abs(x) + 0.03 * Math.abs(z);

/** A small mesh maker for curved shapes: normals are averaged where faces of one smooth group meet, then baked into the colours. */
export class Shaper {
  private pos: number[] = []; private nor: number[] = []; private col: number[] = []; private glow: number[] = []; private tint: number[] = []; private idx: number[] = []; private shade: Shade[] = []; private groups = new Map<string, number[]>(); private group = 0;
  get triangles() { return this.idx.length / 3; }
  /** Faces drawn after this blend with each other but not with earlier ones. */
  smooth() { this.group++; }
  /** Corners run anticlockwise seen from outside. A colour of null is the car's own paint. One colour, or one a corner. */
  face(pts: readonly P[], color: number | null | readonly number[], shade: Shade = color === null ? PAINT : PLAIN, glow = 0) {
    const n = this.pos.length / 3, normal = [0, 0, 0];
    pts.forEach((a, i) => { const b = pts[(i + 1) % pts.length]; normal[0] += (a[1] - b[1]) * (a[2] + b[2]); normal[1] += (a[2] - b[2]) * (a[0] + b[0]); normal[2] += (a[0] - b[0]) * (a[1] + b[1]); });
    pts.forEach((p, i) => {
      this.pos.push(...p); this.nor.push(...normal); this.shade.push(shade); this.glow.push(glow * 255); this.tint.push(color === null ? 1 : 0);
      const c = color === null ? 0xffffff : typeof color === 'number' ? color : color[i]; this.col.push((c >> 16) & 255, (c >> 8) & 255, c & 255);
      const key = `${this.group}:${p.map(v => Math.round(v * 500)).join()}`, g = this.groups.get(key); if (g) g.push(n + i); else this.groups.set(key, [n + i]);
      if (i > 1) this.idx.push(n, n + i - 1, n + i);
    });
  }
  /** The same face on both sides of the car. */
  both(pts: readonly P[], color: number | null | readonly number[], shade?: Shade, glow = 0) { this.face(pts, color, shade, glow); this.face(pts.map((p): P => [-p[0], p[1], p[2]]).reverse(), typeof color === 'object' && color ? [...color].reverse() : color, shade, glow); }
  /** A box with flat sides; the underside is left out near the ground. */
  box(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, color: number | null) {
    const f = (...p: P[]) => { this.smooth(); this.face(p, color, PLAIN); };
    f([x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0]); f([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]); f([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0]); f([x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1]); f([x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0]);
    if (y0 > 0.5) f([x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]);
  }
  build(): THREE.BufferGeometry {
    const n = this.pos.length / 3, col = new Uint8Array(n * 3), dat = new Uint8Array(n * 3), white = layer('white');
    for (const same of this.groups.values()) {
      let x = 0, y = 0, z = 0; for (const i of same) { x += this.nor[i * 3]; y += this.nor[i * 3 + 1]; z += this.nor[i * 3 + 2]; }
      const l = Math.hypot(x, y, z) || 1;
      for (const i of same) {
        const s = this.shade[i]([x / l, y / l, z / l], [this.pos[i * 3], this.pos[i * 3 + 1], this.pos[i * 3 + 2]]);
        for (let k = 0; k < 3; k++) col[i * 3 + k] = Math.max(0, Math.min(255, this.col[i * 3 + k] * s));
        dat.set([white, this.glow[i], this.tint[i]], i * 3);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3)); g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n * 2), 2));
    g.setAttribute('color', new THREE.BufferAttribute(col, 3, true)); g.setAttribute('aData', new THREE.BufferAttribute(dat, 3, false)); g.setIndex(this.idx); g.computeBoundingSphere();
    return g;
  }
}

/** One slice across the body: distance along the car (front is negative), half width, shoulder height, deck height and crown. */
interface Slice { z: number; w: number; shoulder: number; deck: number; crown: number; sill?: number }
/** The glasshouse, front to back: foot of the windscreen, front and back of the roof, foot of the back window. */
interface Cabin { screen: number; roof0: number; roof1: number; rear: number; belt: number; beltRear: number; top: number; w: number; topW: number; posts: number[] }
interface Body { slices: Slice[]; cabin: Cabin; sill: number }
/** Where lamps sit, for lighting them up: side, height, end, width and height. */
export interface Lamps { head: [number, number, number, number, number]; tail: [number, number, number, number, number] }

const DARK = 0x17181a, TRIM = 0x26282b, CHROME = 0xb9bdc2;
const BODIES: Record<CarKind, Body> = {
  sedan: { sill: 0.24, slices: [
    { z: -2.35, w: 0.74, shoulder: 0.56, deck: 0.62, crown: 0.01 }, { z: -2.26, w: 0.84, shoulder: 0.62, deck: 0.7, crown: 0.02 }, { z: -1.9, w: 0.885, shoulder: 0.7, deck: 0.8, crown: 0.04 }, { z: -0.95, w: 0.9, shoulder: 0.76, deck: 0.93, crown: 0.04 },
    { z: 0, w: 0.9, shoulder: 0.78, deck: 0.94, crown: 0 }, { z: 1.25, w: 0.9, shoulder: 0.8, deck: 0.96, crown: 0.01 }, { z: 1.85, w: 0.88, shoulder: 0.8, deck: 0.96, crown: 0.03 }, { z: 2.24, w: 0.84, shoulder: 0.76, deck: 0.92, crown: 0.02 }, { z: 2.35, w: 0.78, shoulder: 0.6, deck: 0.7, crown: 0 }],
    cabin: { screen: -0.98, roof0: -0.3, roof1: 0.92, rear: 1.52, belt: 0.93, beltRear: 0.96, top: 1.4, w: 0.8, topW: 0.6, posts: [0.36] } },
  coupe: { sill: 0.2, slices: [
    { z: -2.3, w: 0.78, shoulder: 0.5, deck: 0.58, crown: 0.01 }, { z: -2.2, w: 0.87, shoulder: 0.58, deck: 0.68, crown: 0.02 }, { z: -1.8, w: 0.92, shoulder: 0.68, deck: 0.79, crown: 0.06 }, { z: -0.7, w: 0.9, shoulder: 0.72, deck: 0.89, crown: 0.06 },
    { z: 0.2, w: 0.89, shoulder: 0.74, deck: 0.9, crown: 0 }, { z: 1.1, w: 0.93, shoulder: 0.8, deck: 0.94, crown: 0.01 }, { z: 1.75, w: 0.92, shoulder: 0.8, deck: 0.95, crown: 0.02 }, { z: 2.2, w: 0.86, shoulder: 0.76, deck: 0.96, crown: 0.02 }, { z: 2.3, w: 0.8, shoulder: 0.56, deck: 0.68, crown: 0 }],
    cabin: { screen: -0.72, roof0: 0.06, roof1: 0.82, rear: 1.72, belt: 0.89, beltRear: 0.95, top: 1.28, w: 0.79, topW: 0.57, posts: [] } },
  hatch: { sill: 0.24, slices: [
    { z: -1.95, w: 0.7, shoulder: 0.56, deck: 0.64, crown: 0.01 }, { z: -1.86, w: 0.79, shoulder: 0.64, deck: 0.72, crown: 0.02 }, { z: -1.5, w: 0.83, shoulder: 0.72, deck: 0.82, crown: 0.04 }, { z: -0.85, w: 0.84, shoulder: 0.78, deck: 0.94, crown: 0.03 },
    { z: 0, w: 0.84, shoulder: 0.8, deck: 0.95, crown: 0 }, { z: 1.2, w: 0.835, shoulder: 0.82, deck: 0.97, crown: 0 }, { z: 1.75, w: 0.81, shoulder: 0.82, deck: 0.96, crown: 0 }, { z: 1.9, w: 0.77, shoulder: 0.74, deck: 0.92, crown: 0 }, { z: 1.95, w: 0.74, shoulder: 0.56, deck: 0.64, crown: 0 }],
    cabin: { screen: -0.95, roof0: -0.36, roof1: 1.38, rear: 1.82, belt: 0.94, beltRear: 0.96, top: 1.4, w: 0.76, topW: 0.6, posts: [0.3, 1.1] } },
  wagon: { sill: 0.36, slices: [
    { z: -2.3, w: 0.8, shoulder: 0.78, deck: 0.86, crown: 0.01 }, { z: -2.22, w: 0.88, shoulder: 0.88, deck: 0.96, crown: 0.02 }, { z: -1.8, w: 0.92, shoulder: 0.93, deck: 1.03, crown: 0.03 }, { z: -1, w: 0.93, shoulder: 0.95, deck: 1.09, crown: 0.03 },
    { z: 0, w: 0.93, shoulder: 0.96, deck: 1.1, crown: 0 }, { z: 1.4, w: 0.93, shoulder: 0.96, deck: 1.1, crown: 0 }, { z: 2.1, w: 0.91, shoulder: 0.96, deck: 1.1, crown: 0 }, { z: 2.26, w: 0.88, shoulder: 0.88, deck: 1.06, crown: 0 }, { z: 2.3, w: 0.84, shoulder: 0.68, deck: 0.78, crown: 0 }],
    cabin: { screen: -1.02, roof0: -0.48, roof1: 1.98, rear: 2.18, belt: 1.09, beltRear: 1.1, top: 1.72, w: 0.84, topW: 0.7, posts: [0.28, 1.2] } },
  van: { sill: 0.28, slices: [
    { z: -2.5, w: 0.82, shoulder: 0.7, deck: 0.8, crown: 0.01 }, { z: -2.42, w: 0.91, shoulder: 0.8, deck: 0.92, crown: 0.02 }, { z: -2.1, w: 0.95, shoulder: 0.88, deck: 1.02, crown: 0.03 }, { z: -1.75, w: 0.96, shoulder: 0.94, deck: 1.12, crown: 0.02 },
    { z: -0.4, w: 0.96, shoulder: 0.96, deck: 1.14, crown: 0 }, { z: 1.4, w: 0.96, shoulder: 0.96, deck: 1.14, crown: 0 }, { z: 2.3, w: 0.95, shoulder: 0.96, deck: 1.14, crown: 0 }, { z: 2.46, w: 0.92, shoulder: 0.94, deck: 1.12, crown: 0 }, { z: 2.5, w: 0.88, shoulder: 0.64, deck: 0.76, crown: 0 }],
    cabin: { screen: -1.86, roof0: -1.12, roof1: 2.36, rear: 2.46, belt: 1.12, beltRear: 1.14, top: 2.05, w: 0.92, topW: 0.8, posts: [-0.25] } },
};
export const LAMPS = Object.fromEntries((Object.keys(BODIES) as CarKind[]).map(k => {
  const b = BODIES[k].slices, a = b[1], y = b[b.length - 2], e = b[b.length - 1];
  return [k, { head: [a.w - 0.2, a.shoulder - 0.04, b[0].z, 0.3, 0.14], tail: [y.w - 0.17, k === 'van' || k === 'wagon' ? y.shoulder + 0.02 : (y.shoulder + e.deck) / 2 + 0.03, e.z, 0.26, k === 'van' || k === 'wagon' ? 0.28 : 0.13] } satisfies Lamps];
})) as Record<CarKind, Lamps>;

const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const blend = (a: P, b: P, t: number): P => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];

/** A whole car body without its wheels, facing -z. */
export function carBody(kind: CarKind): Shaper {
  const m = new Shaper(), s = SPECS[kind], { slices, cabin: c, sill } = BODIES[kind], arch = s.wheel + 0.075;
  const at = (z: number): Slice => { let i = 0; while (i < slices.length - 2 && slices[i + 1].z < z) i++; const a = slices[i], b = slices[i + 1], t = Math.max(0, Math.min(1, (z - a.z) / (b.z - a.z))); return { z, w: mix(a.w, b.w, t), shoulder: mix(a.shoulder, b.shoulder, t), deck: mix(a.deck, b.deck, t), crown: mix(a.crown, b.crown, t) }; };
  // Extra slices round each wheel, so the arch is cut out of the side.
  const all: Slice[] = slices.map(q => ({ ...q, sill }));
  for (const wz of [-s.front, s.back]) {
    for (let i = all.length - 1; i >= 0; i--) if (Math.abs(all[i].z - wz) < arch + 0.03) all.splice(i, 1);
    for (const k of [-1, -0.78, -0.42, 0, 0.42, 0.78, 1]) all.push({ ...at(wz + k * arch), sill: s.wheel + Math.sqrt(1 - k * k) * arch });
    for (const k of [-1, 1]) all.push({ ...at(wz + k * (arch + 0.015)), sill });
  }
  all.sort((a, b) => a.z - b.z);
  const ring = (q: Slice): P[] => {
    const y0 = q.sill!, end = Math.min(1, Math.min(q.z - all[0].z, all[all.length - 1].z - q.z) / 0.25), tuck = y0 > sill + 0.01 ? 0.01 : 0.05 * end;
    const mid = Math.max(y0 + 0.02, mix(y0, q.shoulder, 0.42));
    return [[q.w - tuck, y0, q.z], [q.w, mid, q.z], [q.w - 0.012, Math.max(q.shoulder, y0 + 0.04), q.z], [q.w - 0.09, q.deck, q.z], [q.w * 0.5, q.deck + q.crown, q.z], [0, q.deck + q.crown * 1.25, q.z]];
  };
  const rings = all.map(ring);
  m.smooth();
  for (let i = 0; i < rings.length - 1; i++) { const a = rings[i], b = rings[i + 1]; for (let k = 0; k < a.length - 1; k++) m.both([a[k], a[k + 1], b[k + 1], b[k]], null); }
  // Nose and tail: a panel, a dark bumper, plate and trim.
  for (const [r, dir] of [[rings[0], -1], [rings[rings.length - 1], 1]] as const) {
    m.smooth();
    for (let k = 0; k < r.length - 1; k++) { const a = r[k], b = r[k + 1], q: P[] = [[a[0], a[1], a[2]], [-a[0], a[1], a[2]], [-b[0], b[1], b[2]], [b[0], b[1], b[2]]]; m.face(dir < 0 ? q : [...q].reverse(), null); }
    const w = r[1][0], z = r[0][2], y = sill + 0.04, panel = (x0: number, y0: number, x1: number, y1: number, out: number, color: number, glow = 0) => { m.smooth(); const q: P[] = [[x1, y0, z + out * dir], [x0, y0, z + out * dir], [x0, y1, z + out * dir], [x1, y1, z + out * dir]]; m.face(dir < 0 ? q : [...q].reverse(), color, PLAIN, glow); };
    m.box(-w - 0.05, y, dir < 0 ? z - 0.07 : z - 0.12, w + 0.05, y + 0.17, dir < 0 ? z + 0.12 : z + 0.07, kind === 'van' || kind === 'wagon' ? TRIM : null);
    panel(-0.23, y + 0.03, 0.23, y + 0.14, 0.078, 0xe6e2d2);
    if (dir < 0) { const top = r[3][1] - 0.02, low = y + 0.19; panel(-w * 0.5, low, w * 0.5, top, 0.008, DARK); for (let i = 1; i < 4; i++) { const yy = mix(low, top, i / 4); panel(-w * 0.48, yy - 0.008, w * 0.48, yy + 0.008, 0.014, CHROME); } }
    const [lx, ly, , lw, lh] = dir < 0 ? LAMPS[kind].head : LAMPS[kind].tail;
    for (const x of [-lx, lx]) {
      const xx = Math.sign(x) * Math.min(Math.abs(x), w - lw / 2 + 0.02);
      m.box(xx - lw / 2, ly - lh / 2, dir < 0 ? z - 0.02 : z - 0.2, xx + lw / 2, ly + lh / 2, dir < 0 ? z + 0.2 : z + 0.02, dir < 0 ? 0xd9dcd6 : 0x8c1a14);
      if (dir < 0) panel(xx + Math.sign(x) * lw * 0.32 - 0.04, ly - lh / 2, xx + Math.sign(x) * lw * 0.32 + 0.04, ly + lh / 2, 0.026, 0xd98a2a); else panel(xx - Math.sign(x) * lw * 0.32 - 0.04, ly - lh / 2, xx - Math.sign(x) * lw * 0.32 + 0.04, ly + lh / 2, 0.026, 0xe0dcd0);
    }
  }
  // The dark hollow behind the wheels, and the floor.
  const z0 = all[0].z + 0.12, z1 = all[all.length - 1].z - 0.12, inner = s.wide / 2 - 0.26, floor = sill - 0.02, up = Math.min(...slices.map(q => q.shoulder)) + 0.1;
  m.box(-inner, floor, z0, inner, up, z1, DARK);

  // Glasshouse. Paint first, then panes just proud of it.
  const F0: P = [c.w - 0.06, c.belt, c.screen], F1: P = [c.topW - 0.02, c.top - 0.03, c.roof0], R1: P = [c.topW - 0.02, c.top - 0.03, c.roof1], R0: P = [c.w - 0.05, c.beltRear, c.rear];
  const bow = kind === 'van' ? 0.1 : 0.05, roofMid0: P = [0, c.top, c.roof0 - 0.05], roofMid1: P = [0, c.top, c.roof1 + 0.05], S0: P = [0, c.belt + 0.01, c.screen - bow * 1.6], B0: P = [0, c.beltRear, c.rear + bow];
  m.smooth(); m.both([F1, roofMid0, roofMid1, R1], null); // roof
  m.smooth(); m.both([F0, S0, roofMid0, F1], null); m.smooth(); m.both([B0, R0, R1, roofMid1], null);
  const side = (z: number, t: number): P => { // on the side of the cabin, at length z and height t
    const front = mix(F0[2], F1[2], t), back = mix(R0[2], R1[2], t), zz = Math.max(front, Math.min(back, z)); return [mix(c.w, c.topW, t), mix(mix(c.belt, c.beltRear, (zz - F0[2]) / (R0[2] - F0[2])), c.top - 0.03, t), zz];
  };
  m.smooth(); m.both([[c.w, c.belt, F0[2]], [c.topW, c.top - 0.03, F1[2]], [c.topW, c.top - 0.03, R1[2]], [c.w, c.beltRear, R0[2]]], null);
  m.smooth(); m.both([F0, F1, [c.topW, c.top - 0.03, F1[2]], [c.w, c.belt, F0[2]]], null); m.both([R1, R0, [c.w, c.beltRear, R0[2]], [c.topW, c.top - 0.03, R1[2]]], null);
  const LOW = 0x1b2127, HIGH = 0x66757f, one: Shade = () => 1, push = (p: P, n: P): P => [p[0] + n[0], p[1] + n[1], p[2] + n[2]];
  // The windscreen bows out, so it is two panes that meet in the middle.
  for (const [foot, mid, topMid, top, dir] of [[F0, S0, roofMid0, F1, -1], [R0, B0, roofMid1, R1, 1]] as const) {
    if (kind === 'van' && dir > 0) { for (const x of [-0.42, 0.42]) { const z = c.rear + 0.09; m.smooth(); m.face([[x - 0.32, 1.35, z], [x + 0.32, 1.35, z], [x + 0.3, 1.85, z - 0.07], [x - 0.3, 1.85, z - 0.07]], [LOW, LOW, HIGH, HIGH], one); } continue; }
    const n: P = [0, 0.012, dir * 0.014], inX = (p: P, k: number): P => [p[0] * k, p[1], p[2]], low0 = blend(inX(foot, 0.93), inX(top, 0.92), 0.08), high0 = blend(inX(foot, 0.93), inX(top, 0.92), 0.92), low1 = blend(mid, topMid, 0.08), high1 = blend(mid, topMid, 0.92), q = [low0, low1, high1, high0].map(p => push(p, n)), col = [LOW, LOW, HIGH, HIGH];
    m.smooth(); if (dir < 0) m.both(q, col, one); else { m.both([q[1], q[0], q[3], q[2]], col, one); }
  }
  // Side glass between the posts, a panel van having it only for the driver.
  const cuts = [c.screen + 0.16, ...c.posts, kind === 'van' ? c.posts[0] : c.rear - (kind === 'sedan' || kind === 'coupe' ? 0.24 : 0.12)], sidePanes = kind === 'van' ? 1 : cuts.length - 1;
  for (let i = 0; i < sidePanes; i++) {
    const a = cuts[i] + (i ? 0.035 : 0), b = cuts[i + 1] - 0.035, lo = 0.08, hi = 0.88, q: P[] = [side(a, lo), side(Math.max(a, mix(F0[2], F1[2], hi) + 0.07), hi), side(Math.min(b, mix(R0[2], R1[2], hi) - 0.07), hi), side(b, lo)];
    m.smooth(); m.both(q.map(p => push(p, [0.008, 0.004, 0])), [LOW, HIGH, HIGH, LOW], one);
  }
  // Door seams, handles, a rubbing strip and mirrors.
  const strip = (za: number, zb: number, ya: number, yb: number, color: number, out = 0.006) => { const xa = at(za).w + out, xb = at(zb).w + out; m.smooth(); m.both([[xa, ya, za], [xa, yb, za], [xb, yb, zb], [xb, ya, zb]], color, one); };
  const seams = kind === 'coupe' ? [c.screen + 0.12, 0.72] : [c.screen + 0.1, c.posts[0], kind === 'van' ? 1.05 : s.back - arch - 0.05];
  for (const z of seams) strip(z - 0.012, z + 0.012, sill + 0.1, at(z).shoulder - 0.02, 0x101112);
  for (const z of seams.slice(1)) strip(z - 0.24, z - 0.08, at(z).shoulder - 0.09, at(z).shoulder - 0.05, kind === 'coupe' ? CHROME : TRIM, 0.016);
  strip(-s.front + arch + 0.05, s.back - arch - 0.05, sill + 0.17, sill + 0.215, TRIM, 0.012);
  for (const x of [-1, 1]) { const mx = c.w - 0.06, z = c.screen + 0.24, y = c.belt + 0.05; m.box(Math.min(x * mx, x * (mx + 0.24)), y, z - 0.05, Math.max(x * mx, x * (mx + 0.24)), y + 0.12, z + 0.05, kind === 'sedan' || kind === 'coupe' ? null : TRIM); }
  if (kind === 'coupe') { m.box(-0.78, 1.09, 2.02, 0.78, 1.125, 2.24, null); for (const x of [-0.6, 0.56]) m.box(x, 0.95, 2.08, x + 0.04, 1.1, 2.18, null); m.box(-0.26, 0.9, -1.55, 0.26, 0.955, -1.05, null); } // spoiler and bonnet scoop
  if (kind === 'wagon') for (const x of [-0.62, 0.57]) m.box(x, 1.74, -0.35, x + 0.05, 1.785, 1.8, TRIM); // roof rails
  for (const x of kind === 'coupe' ? [-0.5, 0.42] : [0.42]) m.box(x, sill - 0.05, s.len / 2 - 0.1, x + 0.08, sill + 0.03, s.len / 2 + 0.05, CHROME); // exhaust
  return m;
}

/** A wheel one metre in radius and in width, turning about x, with its face towards +x. Scaled to fit each car. */
export function wheel(): Shaper {
  const m = new Shaper(), N = 14, tyre = 0x1c1c1e, rim = 0xaeb2b7, p = (r: number, i: number, x: number): P => [x, Math.cos((i / N) * Math.PI * 2) * r, Math.sin((i / N) * Math.PI * 2) * r], even: Shade = () => 1;
  m.smooth(); for (let i = 0; i < N; i++) m.face([p(1, i, 0.42), p(1, i, -0.5), p(1, i + 1, -0.5), p(1, i + 1, 0.42)], i % 2 ? tyre : 0x232326, even); // tread, two tones so the turning shows
  for (let i = 0; i < N; i++) { m.face([p(1, i, 0.42), p(1, i + 1, 0.42), p(0.68, i + 1, 0.5), p(0.68, i, 0.5)], 0x202022, even); m.face([p(0.68, i, 0.5), p(0.68, i + 1, 0.5), p(0.6, i + 1, 0.3), p(0.6, i, 0.3)], 0x7e8287, even); }
  m.face(Array.from({ length: N }, (_, i) => p(0.62, i, 0.29)), 0x2a2b2e, even); // behind the spokes
  for (let k = 0; k < 5; k++) { const a = (k / 5) * Math.PI * 2, u = (r: number, o: number, x: number): P => [x, Math.cos(a) * r - Math.sin(a) * o, Math.sin(a) * r + Math.cos(a) * o]; m.face([u(0.05, -0.12, 0.44), u(0.64, -0.085, 0.38), u(0.64, 0.085, 0.38), u(0.05, 0.12, 0.44)], k ? rim : 0xc6cace, even); }
  m.face(Array.from({ length: 7 }, (_, i): P => [0.46, Math.cos((i / 7) * Math.PI * 2) * 0.17, Math.sin((i / 7) * Math.PI * 2) * 0.17]), 0x8d9196, even);
  return m;
}

/** Stands in for any car far away, wheels and all: a sedan one metre long, wide and tall, stretched to fit. */
export function farCar(): Shaper {
  const m = new Shaper(), L = 0.5, W = 0.5;
  for (const z of [-0.36, 0.22]) m.box(-W, 0, z, W, 0.42, z + 0.14, DARK);
  m.box(-W, 0.17, -L, W, 0.6, L, null);
  m.smooth(); const a = 0.44, b = 0.34, g = [0x2a323a, 0x55626c, 0x55626c, 0x2a323a], one: Shade = () => 1;
  m.both([[a, 0.6, -0.2], [b, 0.97, -0.06], [b, 0.97, 0.22], [a, 0.6, 0.34]], g, one);
  m.face([[a, 0.6, -0.2], [-a, 0.6, -0.2], [-b, 0.97, -0.06], [b, 0.97, -0.06]], [g[0], g[0], g[1], g[1]], one); m.face([[-a, 0.6, 0.34], [a, 0.6, 0.34], [b, 0.97, 0.22], [-b, 0.97, 0.22]], [g[0], g[0], g[1], g[1]], one);
  m.smooth(); m.face([[-b, 0.97, 0.22], [b, 0.97, 0.22], [b, 0.97, -0.06], [-b, 0.97, -0.06]], null);
  return m;
}
export const wheelSpots = (s: CarSpec): { x: number; z: number; front: boolean }[] => [-s.front, s.back].flatMap((z, i) => [-1, 1].map(k => ({ x: k * (s.wide / 2 - 0.13), z, front: i === 0 })));
export const TYRE = 0.21;
