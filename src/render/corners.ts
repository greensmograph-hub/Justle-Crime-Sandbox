import * as THREE from 'three';
import { Rng } from '../core/rng';
import { POSTER, posterAt, posterable } from '../game/politics';
import { CORNERS, SELL, type Mood } from '../sim/corners';
import { sceneOf } from '../sim/scenes';
import type { Sim } from '../sim/sim';
import { displaysOf, onSide, openSide, paintedEnd } from '../world/ads';
import { CURB, baysIn, entryU, lotFrame, shopLevel, shopSpan, type City, type Lot } from '../world/city';
import { windowsOf } from '../world/facade';
import { MeshBuilder } from './mesh';
import { Shape } from './shape';

/** What selling does to the walls of a corner: gig posters where it is relaxed or trendy, torn paper and boarded windows where it is rough. */
const FAR = 85, STEP = 12, /** The corners looked at reach a little further than what is drawn. */ REACH = 50;
/** How often each step, at 25, 50 and 75 out of 100, fills a spot for paper or boards a window. */
const PAPER = [0.45, 0.75, 0.95], BOARDS = [0.22, 0.42, 0.62];
const INK: Record<Mood, number[][]> = {
  relaxed: [[0xf0e2b8, 0xd8742c, 0x3f7a46], [0xe8d090, 0x9c3a24, 0x2c5a50], [0xd8e0b0, 0x4a7a38, 0xc88a28]],
  trendy: [[0x16121e, 0xff3f98, 0x3fe0e8], [0xf4f4f6, 0x5a30d8, 0xff6a30], [0x20e0c0, 0x18141c, 0xfff25a]],
  rough: [[0xb8b0a0, 0x4a4640, 0x7a3028], [0xa8a498, 0x3a3c40, 0x5a5448]],
};
/** One place on a wall for paper: its lower left corner, one metre right and out of the wall, and its size. */
interface Bill { x: number; y: number; z: number; rx: number; rz: number; nx: number; nz: number; w: number; h: number }
interface Glass { l: Lot; u0: number; u1: number; y0: number; y1: number; roll: number }
interface Walls { bills: Bill[]; glass: Glass[]; /** Stretches wide enough for a big piece of graffiti. */ runs: Bill[] }

const known = new WeakMap<City, Map<number, Walls>>();
/** Clear wall for paper, and the windows that could be boarded, round one corner. Worked out once, when the player first comes near. */
export function wallsAt(city: City, corner: number): Walls {
  let all = known.get(city); if (!all) known.set(city, (all = new Map())); let out = all.get(corner); if (out) return out;
  const r = new Rng(city.seed ^ (corner * 7919 + 0x51c3)), taken = displaysOf(city); out = { bills: [], glass: [], runs: [] };
  for (const l of city.lots) {
    if (l.corner !== corner || l.mark || l.slant || l.civic) continue; const f = lotFrame(l), W = 0.62, H = 0.9;
    const panes = windowsOf(city, l, 0, false), busy: [number, number][] = [[entryU(l) - 0.85, entryU(l) + 0.85], ...panes.map((p): [number, number] => [p.u0 - 0.1, p.u1 + 0.1]), ...baysIn(l).map((b): [number, number] => [b.u - b.w / 2 - 0.2, b.u + b.w / 2 + 0.2])];
    if (l.biz && !shopLevel(l)) { const [a, b] = shopSpan(l); busy.push([a - 0.1, b + 0.1]); }
    if (posterable(l)) { const { u } = posterAt(l); busy.push([u - POSTER.w / 2 - 0.05, u + POSTER.w / 2 + 0.05]); }
    for (let u = 0.3, wide = 2.8; u + 1.5 < f.w - 0.25; u += 0.2) { const w = [wide, 2.1, 1.5].find(q => u + q < f.w - 0.25 && !busy.some(([a, b]) => a < u + q && b > u)); if (!w) continue; const [x, z] = f.at(u, -0.05); out.runs.push({ x, y: CURB + 0.7, z, rx: f.rx, rz: f.rz, nx: -f.nx, nz: -f.nz, w, h: w * 0.42 }); u += w; }
    for (let u = 0.4; u + W < f.w - 0.35; u += 0.12) if (!busy.some(([a, b]) => a < u + W && b > u)) { const [x, z] = f.at(u, -0.055); out.bills.push({ x, y: CURB + 1.05 + r.range(-0.08, 0.08), z, rx: f.rx, rz: f.rz, nx: -f.nx, nz: -f.nz, w: W, h: H }); u += W - 0.08; }
    if (!l.yard && !l.grown) for (const end of [0, 1] as const) if (openSide(city, l, end) && !(end && paintedEnd(city, l))) for (let s = 0.7, n = 0; s + 0.8 < f.d - 0.7 && n < 5; s += 0.4) {
      if (n === 0 && s + 2.4 < f.d - 0.7) { const q = onSide(l, end, s, CURB + 0.7, 2.4, 1.1); if (![...taken.hung, ...taken.scrawls].some(o => Math.hypot(o.x - q.x, o.z - q.z) < 2.6)) out.runs.push(q); }
      const q = onSide(l, end, s, CURB + 0.95 + r.range(-0.08, 0.08), 0.78, 1.12), mid = (o: typeof q) => ({ x: o.x + (o.rx * o.w) / 2, z: o.z + (o.rz * o.w) / 2 }), m = mid(q);
      if ([...taken.hung, ...taken.scrawls].some(o => { const k = mid(o); return Math.hypot(k.x - m.x, k.z - m.z) < (o.w + q.w) / 2 + 0.05; })) continue; out.bills.push(q); s += 0.45; n++;
    }
    if (l.biz !== 'home') for (const level of [1, 0, 2]) for (const p of windowsOf(city, l, level, false)) if (p.u1 - p.u0 > 0.3) out.glass.push({ l, ...p, roll: r.next() + (level === 2 ? 0.3 : 0) });
  }
  all.set(corner, out); return out;
}

/** A bill on the wall, all flat colour: a sun and a strip of green for the relaxed, hard shapes for the trendy, and a torn, faded one (12 to 18 triangles). */
function bill(a: Shape, w: number, h: number, mood: Mood, ink: number[], torn: number) {
  const [paper, one, two] = ink.map(c => a.flat(c)), P = (x0: number, y0: number, x1: number, y1: number, k: number, p: typeof paper) => a.face(x0 * w, y0 * h, x1 * w, y1 * h, 0.003 * k, p), D = (x: number, y: number, s: number, k: number, p: typeof paper) => a.quad([x * w, y * h - s, 0.003 * k], [x * w + s, y * h, 0.003 * k], [x * w, y * h + s, 0.003 * k], [x * w - s, y * h, 0.003 * k], p);
  if (mood === 'rough') { // most of it has been pulled off
    P(0, torn > 0.5 ? 0.3 : 0, 1, torn > 0.5 ? 1 : 0.62, 0, paper); P(0.1, 0.4, 0.9, 0.52, 1, one); a.quad([0.1 * w, 0.62 * h, 0], [w, 0.62 * h, 0], [0.8 * w, 0.86 * h, 0], [0.3 * w, 0.78 * h, 0], paper); P(0.18, 0.33, 0.6, 0.37, 1, two); return;
  }
  P(0, 0, 1, 1, 0, paper);
  if (mood === 'relaxed') { P(0.06, 0.3, 0.94, 0.95, 1, two); D(0.5, 0.64, 0.3 * w, 2, one); P(0.24, 0.48, 0.76, 0.8, 2, one); D(0.5, 0.64, 0.16 * w, 3, paper); P(0.12, 0.17, 0.88, 0.25, 1, one); P(0.26, 0.07, 0.74, 0.11, 1, two); }
  else { P(0.08, 0.62, 0.92, 0.94, 1, one); D(torn > 0.5 ? 0.32 : 0.68, 0.6, 0.27 * w, 2, two); P(0.08, 0.3, 0.6, 0.36, 1, two); P(0.08, 0.2, 0.92, 0.26, 1, one); P(0.08, 0.08, 0.42, 0.12, 1, two); }
}
/** Planks nailed over a window: two to four across it, a little crooked. */
function boards(m: MeshBuilder, g: Glass) {
  const f = lotFrame(g.l), a = (() => { const [x, z] = f.at(g.u0, -0.05); return new Shape(m, x, CURB, z, f.rx, f.rz, -f.nx, -f.nz, 0); })(), r = new Rng(Math.floor(g.roll * 1e6)), w = g.u1 - g.u0, h = g.y1 - g.y0, n = Math.max(2, Math.min(4, Math.round(h / 0.42)));
  for (let i = 0; i < n; i++) { const y = g.y0 + ((i + 0.5) * h) / n + r.range(-0.04, 0.04), t = r.range(-0.07, 0.07), k = (h / n) * 0.42, z = 0.02 + i * 0.004; a.quad([-0.08, y - k - t, z], [w + 0.08, y - k + t, z], [w + 0.08, y + k + t, z], [-0.08, y + k - t, z], { tex: 'wood', color: r.pick([0xa88a64, 0x8a6c4c, 0xbc9c74]), glow: 0 }); }
}

/** Paper and boards on the corners near the player, in one draw call that is only rebuilt when a corner turns or the player has walked on. */
export class CornerView {
  readonly mesh: THREE.Mesh; triangles = 0; private key = '';
  constructor(mat: THREE.Material) { this.mesh = new THREE.Mesh(new THREE.BufferGeometry(), mat); this.mesh.frustumCulled = false; }
  update(sim: Sim, eye: { x: number; z: number }) {
    const { city } = sim, on: { c: number; mood: Mood; step: number }[] = [];
    for (const c of new Set([...Object.keys(sim.state.x.corners.moods), ...Object.keys(sim.state.x.corners.scenes ?? {})].map(Number))) { const q = city.corners[c], look = sceneOf(sim, c); if (look && look.level >= CORNERS.shows && Math.hypot(q.x - eye.x, q.z - eye.z) < FAR + REACH) on.push({ c, mood: SELL[look.good].mood, step: Math.min(2, Math.floor(look.level / 25) - 1) }); }
    this.mesh.visible = on.length > 0; if (!on.length) return;
    const key = `${Math.round(eye.x / STEP)},${Math.round(eye.z / STEP)}|${on.map(o => `${o.c}${o.mood}${o.step}`).join()}`; if (key === this.key) return; this.key = key;
    const m = new MeshBuilder(), near = (x: number, z: number) => Math.hypot(x - eye.x, z - eye.z) < FAR;
    for (const { c, mood, step } of on) {
      const { bills, glass } = wallsAt(city, c);
      bills.forEach((b, i) => {
        const r = new Rng(c * 131 + i * 17 + 5), roll = r.next(), torn = r.next(); if (roll > PAPER[step] || !near(b.x, b.z)) return;
        // The trendy paste the same bill up in runs.
        bill(new Shape(m, b.x, b.y, b.z, b.rx, b.rz, b.nx, b.nz, 0), b.w, b.h, mood, INK[mood][mood === 'trendy' ? (i >> 2) % 3 : r.int(0, INK[mood].length - 1)], torn);
      });
      if (mood === 'rough') for (const g of glass) if (g.roll < BOARDS[step]) { const b = sim.bizAt(g.l.id); if (b?.faction === 0) continue; const [x, z] = lotFrame(g.l).at(g.u0, 0); if (near(x, z)) boards(m, g); }
    }
    this.triangles = m.triangles; this.mesh.geometry.dispose(); this.mesh.geometry = m.build();
  }
}
