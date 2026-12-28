import { PLANTS, type Growth, type Plant } from '../assets/trees';
import { CURB, type Facing, type FenceKind, type Prop } from '../world/city';
import type { Colliders } from '../game/physics';
import { facing, pickBy } from './cityKit';
import type { MeshBuilder, Paint } from './mesh';
import { baked } from './baked';
import { flavorProp } from './flavor';
import * as M from './models';
import { Shape } from './shape';

/** The same spot always grows the same tree. */
const chance = (x: number, z: number) => { let s = (Math.imul(Math.round(x * 97), 73856093) ^ Math.imul(Math.round(z * 89), 19349663)) >>> 0; return () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; }; };

/** Neighbours grow the same few kinds, so a street or a park has a look of its own. */
const kinds = (g: Growth) => PLANTS.filter(p => p.grows === g);
const GREEN = kinds('green'), AUTUMN = kinds('autumn'), PINE = kinds('pine'), BUSH = kinds('bush');
function species(x: number, z: number, s: number, rnd: () => number): Plant {
  const local = chance(Math.floor(x / 70), Math.floor(z / 70)); local(); const a = Math.floor(local() * 6), b = Math.floor(local() * 6), r = rnd();
  return r < 0.42 ? GREEN[a % GREEN.length] : r < 0.6 ? GREEN[(a + 2) % GREEN.length] : s > 1.1 && r < 0.78 ? PINE[b % PINE.length] : AUTUMN[(r < 0.9 ? b : b + 1) % AUTUMN.length];
}
/** Crossed cards with a crown painted on them, on y0 to y1 and `half` to each side. */
export function crown(a: Shape, p: Plant, half: number, y0: number, y1: number, cards: number) {
  const [tile, q] = p.at, u = (q % 2) / 2, v = q < 2 ? 0.5 : 0, e = 1 / 128, r = [u + e, v + e, u + 0.5 - e, v + 0.5 - e], pic = a.tex(`trees${tile}` as Paint['tex'], 0xffffff);
  for (let i = 0; i < cards; i++) { const t = (i * Math.PI) / cards, c = Math.cos(t) * half, d = Math.sin(t) * half, k = 1 + (i % 2) * 0.1; a.card(-c, -d, c, d, y0, y1, pic, r, 0.88 * k, 1.3 * k); }
}
/** A tree with its crown spreading 2 m to each side at s = 1, or less for a tall thin one (about 45 triangles). */
export function tree(a: Shape, s: number, p: Plant) {
  const tall = Math.min((2 * s) / p.half, 6.8 * s), from = p.grows === 'pine' ? p.from * tall : Math.max(p.from * tall, 1.75), top = from + (1 - p.from) * tall, r = Math.min(p.trunk, 0.045) * tall + 0.03, bark = a.tex('bark', p.bark, 0.8), n = a.lite ? 4 : 6;
  a.tube(0, -0.05, 0, 0, 0.35, 0, r * 1.5, bark, r, n); a.tube(0, 0.35, 0, 0, from + (top - from) * 0.45, 0, r, bark, r * 0.4, n);
  crown(a, p, p.half * tall, from, top, a.lite ? 2 : 4);
}
/** One panel of a fence or wall, with x along it. */
function fence(a: Shape, kind: Exclude<FenceKind, 'gate' | 'shutgate'>, pick: number, rnd: () => number): [long: number, high: number] {
  const lay = (n: Parameters<typeof baked>[0], p: Paint, x = 0) => a.model(baked(n), x, 0, 0, p);
  switch (kind) {
    case 'rails': { const w = a.tex('grain', 0xb09880); if (a.lite) { a.box(-1, 0, -0.06, -0.88, 1.2, 0.06, w); for (const y of [0.45, 0.9]) a.box(-1, y, -0.04, 1, y + 0.1, 0.04, w); } else lay(pick < 0.25 ? 'railsCrossed' : 'rails', w); return [2, 1.1]; }
    case 'picket': { const w = a.tex('steel', pick < 0.5 ? 0xf0f0e6 : 0xe2e6da); if (a.lite) { for (const y of [0.35, 0.8]) a.box(-1.08, y, -0.02, 1.08, y + 0.1, 0.02, w); for (let i = 0; i < 6; i++) a.box(-1 + i * 0.36, 0.1, -0.03, -0.88 + i * 0.36, 1.2, 0.03, w); } else lay('picket', w); return [2.16, 1.25]; }
    case 'chain': { const f = a.flat(0x7c8286); a.card(-1.34, 0, 1.34, 0, 0.3, 1.58, { ...a.tex('mesh'), tint: 5 }, [0, 0, 2.68, 1.28], 1, 1); if (a.lite) for (const x of [-1.33, 1.33]) a.card(x - 0.03, 0, x + 0.03, 0, 0, 1.67, f, [0, 0, 1, 1], 1, 1); else lay('chainFrame', f); return [2.68, 1.67]; }
    case 'slabs': { const c = a.tex('panel', [0xe4e4e0, 0xc4c8c4, 0xb4b4ac][Math.floor(rnd() * 3)]); if (a.lite) a.box(-1.5, 0, -0.05, 1.5, 2.45, 0.05, c); else lay(pick < 0.4 ? 'slabs' : pick < 0.72 ? 'slabsChipped' : pick < 0.88 ? 'slabsBroken' : 'slabsLow', c); return [3.05, pick < 0.88 ? 2.4 : 1.4]; }
    case 'brick': { const b = a.tex('brick', 0xd89078), c = a.tex('panel', 0xe0dcd4); if (a.lite) a.box(-2, 0, -0.1, 2, 2.06, 0.1, b, c); else { lay('brickWall', b); lay('brickWallCap', c); for (const x of [-2, 2]) { lay('brickPost', b, x); lay('brickPostCap', c, x); } } return [4.3, 2.08]; }
  }
}
/** A tall chain link gate across an alley `w` metres wide, with barbed wire over the top. An open one stands folded back against the wall. */
function gate(a: Shape, w: number, shut: boolean, wall: (u: number, v: number, h: number) => void) {
  const f = a.flat(0x7c8286), dark = a.flat(0x54585a), H = 2.2, h = w / 2 - 0.03, mesh = { ...a.tex('mesh'), tint: 5 }, n = a.lite ? 3 : 6;
  for (const x of [-h, h]) a.tube(x, 0, 0, x, H + 0.35, 0, 0.035, f, 0.035, n);
  a.tube(-h, H + 0.05, 0, h, H + 0.05, 0, 0.02, f, 0.02, n); if (!a.lite) for (const y of [0.13, 0.24, 0.34]) a.tube(-h, H + y, 0, h, H + y, 0, 0.007, dark, 0.007, 3);
  const leaf = (q: Shape, long: number) => { q.card(0, 0, long, 0, 0.12, H - 0.05, mesh, [0, 0, long, H - 0.17], 1, 1); for (const y of [0.1, H - 0.05]) q.tube(0, y, 0, long, y, 0, 0.022, f, 0.022, n); for (const x of [0, long]) q.tube(x, 0.1, 0, x, H - 0.05, 0, 0.022, f, 0.022, n); };
  if (!shut) { leaf(a.at(-h + 0.05, 0, -0.02, Math.PI / 2 - 0.06), w - 0.2); return; }
  leaf(a.at(-h + 0.04, 0, 0), w - 0.14); if (!a.lite) { a.box(h - 0.32, 1.02, 0.02, h - 0.08, 1.06, 0.05, dark); a.block(h - 0.24, 0.9, 0.03, h - 0.14, 1.02, 0.07, a.flat(0xc8a040), undefined, 0.01); }
  wall(w / 2, 0.1, H + 0.3);
}
/** A cast iron street lamp with two lanterns, 5.2 m tall. The light is the same height as ever, so the pools on the pavement still fit (about 170). */
function lamp(a: Shape, modern: boolean) {
  const iron = a.flat(modern ? 0x6c7276 : 0x2c3a36), light = a.flat(0xffe2a8, 1); a.lathe(0, 0, [[0.2, 0], [0.2, 0.1], [0.13, 0.16], [0.12, 0.7], [0.14, 0.74], [0.075, 0.82], [0.05, modern ? 5.2 : 4.5]], iron, 8);
  if (modern) for (const s of [-1, 1]) { a.tube(0, 5.0, 0, s * 0.35, 5.3, 0, 0.035, iron, 0.03, 5); a.tube(s * 0.35, 5.3, 0, s * 0.95, 5.36, 0, 0.03, iron, 0.03, 5); a.loft([s * 0.92 - 0.28, -0.1, s * 0.92 + 0.28, 0.1], 5.3, [s * 0.92 - 0.2, -0.05, s * 0.92 + 0.2, 0.05], 5.42, iron); a.quad([s * 0.92 - 0.24, 5.293, -0.08], [s * 0.92 + 0.24, 5.293, -0.08], [s * 0.92 + 0.24, 5.293, 0.08], [s * 0.92 - 0.24, 5.293, 0.08], light, 2); }
  else { a.lathe(0, 0, [[0.05, 4.4], [0.09, 4.44], [0.05, 4.5], [0.1, 4.62], [0.14, 4.66]], iron, 8); a.lathe(0, 0, [[0.13, 4.66], [0.21, 4.86], [0.2, 5.02], [0.12, 5.16]], light, 8); a.lathe(0, 0, [[0.22, 5.1], [0.1, 5.24], [0.03, 5.3], [0.045, 5.36], [0, 5.42]], iron, 8); a.tube(-0.32, 4.2, 0, 0.32, 4.2, 0, 0.018, iron, 0.018, 5, true); }
}

/** The city notes these down as looking at the road they stand beside, but people use them from the pavement. Turned here, saved cities stay as they were. */
const TURNED = new Set<Prop['kind']>(['payphone', 'news', 'mailbox']);
/** Draws one thing standing in the street, and makes it solid where it should be. `smart` picks newer lamps, and `lite` is for seeing it from afar. */
export function streetProp(m: MeshBuilder, p: Prop, walls: Colliders, smart: boolean, lite = false) {
  const { x, z, s } = p, face = TURNED.has(p.kind) ? (((p.face ?? 0) ^ 1) as Facing) : p.face ?? 0, rnd = chance(x, z), a = facing(m, x, z, face, CURB, true, lite), wall = (u: number, v: number, h: number) => { const w = face < 2 ? u : v, d = face < 2 ? v : u; walls.add(x - w, z - d, x + w, z + d, 0, h); }, corner = (w: number, d: number) => a.at(-w / 2, 0, -d / 2), dark = a.flat(0x2a2c2e), chrome = a.flat(0xb8bcc0);
  switch (p.kind) {
    case 'lamp': if (!p.bare) lamp(a, smart); wall(0.1, 0.1, 5); break;
    case 'tree': tree(a.at(0, 0, 0, rnd() * 6), s, species(x, z, s, rnd)); wall(0.2, 0.2, 3); break;
    case 'bush': { const b = BUSH[Math.floor((p.tint ?? 0) * BUSH.length)]; crown(a.at(0, 0, 0, rnd() * 6), b, 0.95 * s, -0.04, (0.85 * 0.95 * s) / b.half, lite ? 2 : 3); break; }
    case 'fence': { if (p.fence === 'gate' || p.fence === 'shutgate') { gate(a, s, p.fence === 'shutgate', wall); break; } const [long, high] = fence(a, p.fence!, p.tint ?? 0, rnd); wall(long / 2, 0.1, high); break; }
    case 'bin': { // a wire park bin with a lid, or a wheeled one
      if (rnd() < 0.7) { const c = a.flat(0x3e5648); a.lathe(0, 0, [[0.25, 0], [0.26, 0.06], [0.28, 0.72], [0.3, 0.74], [0.3, 0.8], [0.27, 0.8]], [c, a.tex('grille', 0x5c7a68, 0.5), c, c, c], 10); a.lathe(0, 0, [[0.27, 0.74], [0, 0.74]], a.flat(0x141614), 10); for (let i = 0; i < 4; i++) { const k = i * 1.571 + 0.785; a.tube(Math.cos(k) * 0.27, 0.78, Math.sin(k) * 0.27, Math.cos(k) * 0.25, 0.98, Math.sin(k) * 0.25, 0.014, c, 0.014, 4); } a.lathe(0, 0, [[0.29, 0.96], [0.2, 1.04], [0, 1.08]], c, 10); a.lathe(0, 0, [[0, 0.96], [0.29, 0.96]], dark, 10); if (rnd() < 0.5) M.bag(a, 0.42, 0.1, 0.2, 0.42, x, 0x24262a); }
      else M.wheelie(corner(0.6, 0.7), 0, [0x34504a, 0x3a3e44][rnd() < 0.5 ? 0 : 1], 0x24282a);
      wall(0.3, 0.3, 1.05); break;
    }
    case 'crate': { const h = 0.6 * s, w = a.tex('crate'), q = rnd() * 0.3; a.at(0, 0, 0, 0).block(-h, 0.08, -h, h, h * 2, h, w, w, 0.03); for (const u of [-h + 0.08, h - 0.2]) a.box(u, 0, -h, u + 0.12, 0.08, h, a.tex('wood', 0xb09070, 1)); if (rnd() < 0.5) M.carton(a.at(-0.2, h * 2, -0.2, q), 0, 0, 0, 0.45, 0.32, 0.4); wall(h, h, 1.2 * s); break; }
    case 'bench': M.bench(corner(1.8, 0.62), 1.8, a.tex('grain', 0xa87848, 1.2), true); break;
    case 'hydrant': { const c = a.flat(0xb8402c), t = a.flat(0xd8d4c8); a.lathe(0, 0, [[0.17, 0], [0.17, 0.05], [0.11, 0.07], [0.105, 0.5], [0.15, 0.52], [0.15, 0.56], [0.12, 0.6], [0.08, 0.7], [0.035, 0.72], [0.035, 0.76], [0, 0.76]], [c, c, c, c, c, t, t, c, c, c], 9); for (const [u, v, r] of [[-1, 0, 0.05], [1, 0, 0.05], [0, 1, 0.07]]) { a.tube(u * 0.08, 0.4, v * 0.08, u * 0.17, 0.4, v * 0.17, r, c, r, 7); a.tube(u * 0.16, 0.4, v * 0.16, u * 0.2, 0.4, v * 0.2, r * 1.2, t, r, 7, true); } break; }
    case 'atm': { // a steel cabinet let into a shop front, with a lit screen under a sign
      const q = a.at(0, 0, -0.19), steel = q.tex('steel', 0x9aa2aa, 1), trim = q.tex('steel', 0x2f4c78, 1);
      q.block(-0.34, 0, 0, 0.34, 1.72, 0.3, steel, undefined, 0.02); q.block(-0.38, 1.72, 0, 0.38, 2.02, 0.38, trim, undefined, 0.025);
      q.face(-0.3, 1.78, 0.3, 1.96, 0.382, q.flat(0xf0ead0, 0.95));
      // ATM, in strokes.
      { const ink = q.flat(0x2f4c78, 0.8), bar = (u0: number, v0: number, u1: number, v1: number) => q.face(u0, v0, u1, v1, 0.384, ink), slope = (u0: number, v0: number, u1: number, v1: number) => q.quad([u0, v0, 0.384], [u0 + 0.028, v0, 0.384], [u1 + 0.028, v1, 0.384], [u1, v1, 0.384], ink);
        bar(-0.23, 1.81, -0.202, 1.93); bar(-0.148, 1.81, -0.12, 1.93); bar(-0.202, 1.905, -0.148, 1.93); bar(-0.202, 1.855, -0.148, 1.878);
        bar(-0.075, 1.905, 0.055, 1.93); bar(-0.024, 1.81, 0.004, 1.905);
        bar(0.1, 1.81, 0.128, 1.93); bar(0.202, 1.81, 0.23, 1.93); slope(0.151, 1.858, 0.118, 1.93); slope(0.151, 1.858, 0.184, 1.93); }
      q.face(-0.24, 1.14, 0.24, 1.54, 0.304, dark); q.face(-0.19, 1.19, 0.19, 1.49, 0.308, q.flat(0x6ee0a8, 1)); for (let i = 0; i < 3; i++) q.face(-0.14, 1.24 + i * 0.08, 0.06 + i * 0.03, 1.27 + i * 0.08, 0.312, q.flat(0x123828, 1));
      q.block(-0.26, 0.92, 0.3, 0.26, 1.02, 0.42, steel, undefined, 0.015); q.face(-0.14, 1.025, 0.04, 1.1, 0.33, q.tex('keys', 0xd8d8d8)); q.face(0.1, 1.04, 0.22, 1.07, 0.304, dark); q.face(-0.18, 0.74, 0.18, 0.79, 0.304, dark); q.face(-0.24, 0.2, 0.24, 0.6, 0.304, chrome);
      wall(0.34, 0.2, 2.02); break;
    }
    case 'payphone': {
      const c = pickBy([0x2f4c78, 0x3a3d42, 0x7a2c2c], p.tint), shell = a.tex('steel', c, 1), q = a.at(-0.42, 0, -0.32); a.block(-0.28, 0, -0.25, 0.28, 0.03, 0.2, dark); a.tube(0, 0, -0.18, 0, 0.78, -0.18, 0.06, a.flat(0x55585c), 0.06, 8);
      q.block(0, 0.75, 0, 0.84, 1.95, 0.1, shell, undefined, 0.02); for (const u of [0, 0.79]) q.quad([u + 0.05, 0.75, 0.1], [u + 0.05, 0.9, 0.55], [u + 0.05, 1.95, 0.55], [u + 0.05, 1.95, 0.1], shell); for (const u of [0, 0.79]) { q.quad([u, 0.9, 0.55], [u, 0.75, 0.1], [u, 1.95, 0.1], [u, 1.95, 0.55], shell); q.quad([u, 0.9, 0.55], [u + 0.05, 0.9, 0.55], [u + 0.05, 1.95, 0.55], [u, 1.95, 0.55], chrome); }
      q.block(-0.04, 1.95, 0, 0.88, 2.2, 0.62, shell, undefined, 0.025); q.face(0.04, 1.99, 0.8, 2.16, 0.625, a.flat(0xf0ead0, 0.9)); for (let i = 0; i < 5; i++) q.face(0.2 + i * 0.09, 2.03, 0.26 + i * 0.09, 2.12, 0.632, a.flat(c, 0.6));
      q.block(0.18, 0.98, 0.1, 0.66, 1.72, 0.26, a.tex('steel', 0xb0b4b8, 1), undefined, 0.015); q.face(0.4, 1.16, 0.6, 1.36, 0.264, a.tex('keys', 0xd8d8d8)); q.face(0.38, 1.5, 0.62, 1.64, 0.264, a.flat(0x283a34, 0.5)); q.face(0.54, 1.4, 0.6, 1.44, 0.264, dark); q.block(0.23, 1.15, 0.27, 0.32, 1.23, 0.34, dark, undefined, 0.015); q.block(0.23, 1.47, 0.27, 0.32, 1.55, 0.34, dark, undefined, 0.015); q.tube(0.275, 1.2, 0.32, 0.275, 1.5, 0.32, 0.024, dark, 0.024, 6);
      const L = [[0.275, 1.15, 0.32], [0.24, 0.95, 0.36], [0.34, 0.86, 0.36], [0.46, 0.98, 0.26]]; for (let i = 1; i < 4; i++) q.tube(L[i - 1][0], L[i - 1][1], L[i - 1][2], L[i][0], L[i][1], L[i][2], 0.012, chrome, 0.012, 4); wall(0.44, 0.32, 2.2); break;
    }
    case 'news': {
      const c = a.tex('steel', pickBy([0xb83a2a, 0x2a5a9a, 0xd0a020, 0x2f7a4a], p.tint), 1), q = corner(0.52, 0.44); for (const u of [0.05, 0.47]) for (const v of [0.05, 0.39]) q.tube(u, 0, v, u, 0.36, v, 0.02, dark, 0.02, 4); q.block(0, 0.34, 0, 0.52, 1.02, 0.44, c, undefined, 0.02); q.loft([0.02, 0.02, 0.5, 0.42], 1.02, [0.06, 0.04, 0.46, 0.28], 1.15, c);
      q.face(0.05, 0.6, 0.47, 0.97, 0.444, dark); q.face(0.075, 0.62, 0.445, 0.95, 0.45, a.flat(0xe4e0d0)); q.face(0.1, 0.86, 0.42, 0.92, 0.455, a.flat(0x2a2a2c)); q.face(0.1, 0.66, 0.24, 0.83, 0.455, a.flat(0x8a8a88)); for (let i = 0; i < 4; i++) q.face(0.27, 0.67 + i * 0.045, 0.42, 0.69 + i * 0.045, 0.455, a.flat(0x9a9890)); q.tube(0.14, 0.55, 0.47, 0.38, 0.55, 0.47, 0.014, chrome, 0.014, 5); wall(0.26, 0.22, 1.15); break;
    }
    case 'mailbox': {
      const c = a.tex('steel', 0x2c5290, 1), q = corner(0.56, 0.56); for (const u of [0.04, 0.46]) for (const v of [0.04, 0.46]) q.box(u, 0, v, u + 0.06, 0.24, v + 0.06, c); q.block(0, 0.22, 0, 0.56, 1.0, 0.56, c, undefined, 0.012);
      let o = [0.56, 1.0]; for (let i = 1; i <= 6; i++) { const k = (i / 6) * Math.PI, n = [0.28 + Math.cos(k) * 0.28, 1.0 + Math.sin(k) * 0.3]; q.quad([0, o[1], o[0]], [0.56, o[1], o[0]], [0.56, n[1], n[0]], [0, n[1], n[0]], c); q.quad([0, 1, 0.28], [0, (1 + o[1]) / 2, (0.28 + o[0]) / 2], [0, o[1], o[0]], [0, n[1], n[0]], c); q.quad([0.56, 1, 0.28], [0.56, n[1], n[0]], [0.56, o[1], o[0]], [0.56, (1 + o[1]) / 2, (0.28 + o[0]) / 2], c); o = n; }
      q.block(0.08, 1.02, 0.5, 0.48, 1.08, 0.6, a.flat(0x18305a), undefined, 0.01); q.face(0.14, 0.55, 0.42, 0.8, 0.564, a.flat(0xe8ecf0)); q.face(0.17, 0.7, 0.39, 0.76, 0.57, a.flat(0xb83a2a)); q.face(0.17, 0.6, 0.33, 0.63, 0.57, a.flat(0x2c5290)); wall(0.28, 0.28, 1.3); break;
    }
    case 'dumpster': {
      const c = pickBy([0x4f7a5a, 0x4a6a8c, 0x8a6a44], p.tint), t = a.tex('steel', c, 1.4), lid = a.flat(0x26282a), q = corner(2, 1.2); if (!lite && c !== 0x8a6a44) { a.model(baked('dumpster'), 0, 0, 0, a.tex('dumpster', c === 0x4f7a5a ? 0xd8f0a8 : 0xffffff)); if (rnd() < 0.6) M.bag(q, 2.3, 0.9, 0.28, 0.55, x + 1); wall(1, 0.6, 1.36); break; }
      q.loft([0.06, 0.16, 1.94, 1.06], 0.14, [0, 0, 2, 1.2], 1.12, t); q.block(-0.03, 1.1, -0.03, 2.03, 1.18, 1.23, t, a.flat(0x1a1c1c), 0.015); for (let i = 0; i < 5; i++) { const u = 0.2 + i * 0.4; q.quad([u - 0.04, 0.2, 1.1], [u + 0.04, 0.2, 1.1], [u + 0.04, 1.1, 1.23], [u - 0.04, 1.1, 1.23], a.flat(M.shade(c, 0.85))); }
      q.quad([0.02, 1.2, 1.2], [0.98, 1.2, 1.2], [0.98, 1.36, 0], [0.02, 1.36, 0], lid); if (rnd() < 0.5) { q.quad([1.02, 1.36, 0], [1.98, 1.36, 0], [1.98, 1.95, -0.55], [1.02, 1.95, -0.55], lid); q.quad([1.98, 1.36, 0], [1.02, 1.36, 0], [1.02, 1.95, -0.55], [1.98, 1.95, -0.55], lid); M.bag(q, 1.35, 0.5, 0.36, 1.5, x); M.bag(q, 1.72, 0.75, 0.28, 1.42, z); } else q.quad([1.02, 1.2, 1.2], [1.98, 1.2, 1.2], [1.98, 1.36, 0], [1.02, 1.36, 0], lid);
      for (const u of [0.0, 2.0]) q.quad([u, 1.18, 0], [u, 1.18, 1.2], [u, 1.36, 0], [u, 1.36, 0], lid), q.quad([u, 1.18, 1.2], [u, 1.18, 0], [u, 1.36, 0], [u, 1.36, 0], lid); for (const u of [0.15, 1.85]) for (const v of [0.25, 0.95]) M.castor(q, u, v, 0.07); for (const u of [-0.06, 1.98]) q.block(u, 0.7, 0.2, u + 0.08, 0.86, 1, a.flat(M.shade(c, 0.7))); if (rnd() < 0.6) M.bag(q, 2.3, 0.9, 0.28, 0.55, x + 1); wall(1, 0.6, 1.36); break;
    }
    case 'barrel': if (!lite && rnd() < 0.6) a.model(baked('barrel'), 0, 0, 0, a.tex('drumRust')); else M.drum(a, 0, 0, pickBy([0xb05a3a, 0x5a7a98, 0x9a9a8a], p.tint), 0.95, 0.29); wall(0.3, 0.3, 0.95); break;
    case 'cone': { const o = a.flat(0xe86a24), w = a.flat(0xf4f0e4); a.block(-0.19, 0, -0.19, 0.19, 0.04, 0.19, dark, undefined, 0.01); a.lathe(0, 0, [[0.14, 0.04], [0.112, 0.2], [0.082, 0.36], [0.07, 0.43], [0.045, 0.56], [0.028, 0.66], [0, 0.66]], [o, w, o, w, o, dark], 9); break; }
    case 'pallet': { const n = 1 + Math.floor((p.tint ?? 0) * 5); for (let i = 0; i < n; i++) M.pallet(a.at(-0.6 + (rnd() - 0.5) * 0.06, i * 0.132, -0.5, (rnd() - 0.5) * 0.06), 1.2, 1, i % 2 ? 0xe4d0b4 : 0xd0b898); wall(0.6, 0.5, 0.15 * n); break; }
    case 'busstop': {
      const post = a.flat(0x4a5056), glass = a.flat(0x8fa4a8), q = a.at(-1.7, 0, -0.5); for (const u of [0.06, 3.34]) for (const v of [0.08, 1.1]) q.tube(u, 0, v, u, 2.32, v, 0.04, post, 0.04, 6); q.block(0, 2.3, 0, 3.4, 2.4, 1.26, post, a.flat(0x5c6268), 0.03); q.face(0.4, 2.31, 3, 2.38, 1.264, a.flat(0xe8e4d0, 0.7)); q.quad([0.3, 2.295, 0.5], [3.1, 2.295, 0.5], [3.1, 2.295, 0.62], [0.3, 2.295, 0.62], a.flat(0xfff0c8, 1), 2);
      for (const [u0, u1] of [[0.1, 1.12], [1.16, 2.18]]) q.box(u0, 0.35, 0.07, u1, 2.15, 0.09, glass, glass, false); for (const y of [0.31, 2.15]) q.box(0.08, y, 0.05, 2.22, y + 0.04, 0.11, post, post, false); q.block(2.24, 0.25, 0.02, 3.28, 2.2, 0.2, post, undefined, 0.02); q.face(2.31, 0.34, 3.21, 2.11, 0.205, a.tex('poster', pickBy([0xffc0d0, 0xc0f0ff, 0xffe0b0], p.tint), 0, 0.95));
      for (const u of [0.4, 1.8]) q.tube(u, 0, 0.36, u, 0.45, 0.36, 0.03, post, 0.03, 5); for (const v of [0.22, 0.35, 0.48]) q.block(0.22, 0.45, v - 0.055, 2.0, 0.485, v + 0.055, a.tex('grain', 0xb08458, 1.2), undefined, 0.01); q.tube(3.55, 0, 1.0, 3.55, 2.75, 1.0, 0.03, post, 0.03, 6); q.block(3.33, 2.35, 0.985, 3.77, 2.75, 1.015, a.flat(0x2a5a9a), undefined, 0.008); q.face(3.4, 2.5, 3.7, 2.64, 1.02, a.flat(0xf0f0ec)); wall(1.65, 0.45, 2.3); break;
    }
    case 'container': for (let i = 0; i < s; i++) {
      const c = pickBy([0xb8523a, 0x3f6f94, 0x4f8060, 0xc89a40, 0x9a9a94], ((p.tint ?? 0) + i * 0.37) % 1), q = a.at(-3.05, i * 2.6, -1.22), rib = a.tex('metal', c, 2.4), post = a.tex('steel', M.shade(c, 0.85), 1.5), e = 0.12, X = 6.1, Z = 2.44, H = 2.55; q.box(0.05, 0.1, 0.05, X - 0.05, H - 0.06, Z - 0.05, rib, rib, i > 0);
      for (const u of [0, X - e]) for (const v of [0, Z - e]) q.box(u, 0, v, u + e, H, v + e, post, post, i > 0); for (const y of [0, H - 0.12]) { for (const v of [0, Z - 0.1]) q.box(e, y, v, X - e, y + 0.12, v + 0.1, post); for (const u of [0, X - 0.1]) q.box(u, y, e, u + 0.1, y + 0.12, Z - e, post); }
      { const f = q.at(X, 0, Z, Math.PI / 2); f.face(0.12, 0.12, Z - 0.12, H - 0.12, -0.03, post); f.face(Z / 2 - 0.012, 0.14, Z / 2 + 0.012, H - 0.14, -0.015, dark); for (const u of [0.42, 0.9, 1.54, 2.02]) { f.tube(u, 0.16, 0.04, u, H - 0.16, 0.04, 0.022, chrome, 0.022, 5); f.block(u - 0.02, 1.05, 0.04, u + 0.2, 1.1, 0.075, chrome); } }
    } wall(3.05, 1.22, s * 2.6); break;
    case 'bollard': { const c = a.flat(0x33363a); a.lathe(0, 0, [[0.26, 0], [0.26, 0.05], [0.16, 0.1], [0.14, 0.38], [0.24, 0.48], [0.27, 0.56], [0.2, 0.63], [0, 0.65]], c, 10); a.tube(-0.36, 0.42, 0, 0.36, 0.42, 0, 0.05, c, 0.05, 6, true); wall(0.25, 0.25, 0.62); break; }
    default: flavorProp(a, p, wall, rnd);
  }
}
