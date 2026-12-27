/**
 * The car lots as they look: gravel, asphalt or paving, a trailer or a glass showroom, strings of pennants, a sign with
 * the lot's name and the prices on the windshields. The cars themselves are traffic, see game/carlots.ts.
 */
import * as THREE from 'three';
import type { Colliders } from '../game/physics';
import { Rng } from '../core/rng';
import { CURB, type City } from '../world/city';
import { AISLE, OUT, baysOf, carLotsOf, frameOf, officeOf, rectOf, type CarLot } from '../world/carlots';
import type { Car } from '../game/traffic';
import type { Glass } from './glass';
import { META } from './carData';
import type { MeshBuilder } from './mesh';
import { Shape } from './shape';
import { Panels, Sheet, css, letter, sheetMaterial } from './signkit';

const lotsOn = (city: City, block: number) => carLotsOf(city).filter(l => l.block === block);
const shapeOf = (m: MeshBuilder, l: CarLot) => { const f = frameOf(l), [ox, oz] = f.at(0, 0); return new Shape(m, ox, CURB, oz, f.rx, f.rz, f.nx, f.nz); };

/** The ground of a block's lots, in place of whatever paving or grass was drawn there since `from`. */
export function lotGround(m: MeshBuilder, city: City, block: number, from: number) {
  for (const l of lotsOn(city, block)) {
    const { w, d } = frameOf(l), rng = new Rng((city.seed ^ (l.tier + 3) * 977) >>> 0), floor = [{ tex: 'asphalt', color: 0xc2ad8e }, { tex: 'asphalt' }, { tex: 'paving', color: 0xe2e4ea }] as const;
    const rect = (u0: number, v0: number, u1: number, v1: number) => rectOf(l, u0, v0, u1, v1);
    m.carve(from, l.x0, -0.05, l.z0, l.x1, CURB + 0.012, l.z1);
    m.quad([l.x0, CURB, l.z1], [l.x1 - l.x0, 0, 0], [0, 0, l.z0 - l.z1], (l.x1 - l.x0) / 4, (l.z1 - l.z0) / 4, floor[l.tier]);
    const mark = (u0: number, v0: number, u1: number, v1: number, color: number) => { const r = rect(u0, v0, u1, v1); m.inlay(from, r.x0, r.z0, r.x1, r.z1, CURB, { tex: 'white', color, glow: 0.3 }); };
    if (l.tier === 0) { // oil on the gravel, under the cars and along the way in
      for (let i = 0; i < 26; i++) { const u = w / 2 + rng.pick([-OUT, 0, OUT]) + rng.range(-1.2, 1.2), v = rng.range(1, d - 6), a = rng.range(0.25, 0.9), b = rng.range(0.2, 0.7); mark(u - a / 2, v - b / 2, u + a / 2, v + b / 2, rng.pick([0x4a443a, 0x5a5042, 0x383430])); }
      continue;
    }
    // Painted bays.
    const paint = l.tier === 1 ? 0xd8d4c4 : 0xf4f4f6;
    for (const b of baysOf(l)) if (b.side < 0) for (const s of [-1, 1]) for (const v of [b.v - 1.6, b.v + 1.6]) mark(w / 2 + s * (AISLE - 0.1), v - 0.05, w / 2 + s * (OUT + 2.6), v + 0.05, paint);
  }
}

/** What stands on the lot: the office or the showroom, poles and pennants, and the posts of the sign. */
export function lotWorks(m: MeshBuilder, city: City, block: number, walls: Colliders, glass: Glass) {
  for (const l of lotsOn(city, block)) {
    const { w, d, at } = frameOf(l), a = shapeOf(m, l), [u0, v0, u1, v1] = officeOf(l);
    const wall = (p0: number, q0: number, p1: number, q1: number, y0 = 0, y1 = 2.8, clear = false) => { const r = rectOf(l, p0, q0, p1, q1), k = walls.add(r.x0, r.z0, r.x1, r.z1, y0, CURB + y1); if (clear) k.clear = true; };
    /** A pane from one point of the lot to another. */
    const pane = (p0: number, q0: number, p1: number, q1: number, y0: number, y1: number) => {
      const [ax, az] = at(p0, q0), [bx, bz] = at(p1, q1), dx = bx - ax, dz = bz - az, n = Math.hypot(dx, dz) || 1;
      glass.add(0xbcd8e0, 0.16, new THREE.Matrix4().set(dx, 0, -dz / n, ax, 0, y1 - y0, 0, CURB + y0, dz, 0, dx / n, az, 0, 0, 0, 1));
    };
    if (l.tier < 2) { // a trailer up on blocks
      const skin = a.tex('siding', l.tier ? 0xd8dce4 : 0xb0a088, 2), trim = a.flat(l.tier ? 0x3a5a8a : 0x6a4a34), dark = a.flat(0x1c1e22), lit = a.flat(0xffe2a0, 1);
      for (const u of [u0 + 0.4, u1 - 0.9]) for (const v of [v0 + 0.2, v1 - 0.6]) a.box(u, 0, v, u + 0.5, 0.35, v + 0.4, a.tex('brick', 0x909090, 1));
      a.box(u0, 0.35, v0, u1, 2.8, v1, skin, a.flat(0x8a8c90), true); a.box(u0 - 0.1, 2.8, v0 - 0.1, u1 + 0.1, 2.95, v1 + 0.1, trim);
      // The door and two windows, toward the road, with a step up.
      const f = a.back(w, d), m0 = w / 2, z = d - v0 + 0.02;
      f.face(m0 - 0.55, 0.35, m0 + 0.55, 2.35, z, trim); f.face(m0 - 0.4, 1.45, m0 + 0.4, 2.15, z + 0.01, lit);
      for (const s of [-2.4, 2.4]) { f.face(m0 + s - 0.95, 1.05, m0 + s + 0.95, 2.25, z, dark); f.face(m0 + s - 0.82, 1.17, m0 + s + 0.82, 2.13, z + 0.01, lit); }
      a.box(w / 2 - 0.8, 0, v0 - 0.55, w / 2 + 0.8, 0.18, v0, a.tex('wood', 0xa08060, 1)); a.box(w / 2 - 0.65, 0, v0 - 0.3, w / 2 + 0.65, 0.35, v0, a.tex('wood', 0x907050, 1));
      wall(u0, v0, u1, v1);
      if (!l.tier) for (const [u, v] of [[1.6, d - 2.6], [1.9, d - 3.6]]) a.box(u - 0.35, 0, v - 0.35, u + 0.35, 0.22, v + 0.35, a.flat(0x222024)); // old tires
    } else { // the showroom: a flat roof on glass, open in the middle of the front
      const frame = a.flat(0x3c4048), white = a.flat(0xeceef2), H = 3.6, mid = w / 2, door = 3.6;
      a.box(u0, 0, v1 - 0.25, u1, H, v1, a.tex('panel', 0xd8dce2, 3), white);
      a.box(u0 - 0.5, H, v0 - 1.2, u1 + 0.5, H + 0.45, v1 + 0.2, white, a.flat(0x9a9ca2), true);
      a.box(u0 - 0.52, H + 0.12, v0 - 1.22, u1 + 0.52, H + 0.24, v0 - 1.18, a.flat(0x2a6ac0, 1));
      // Lights in the ceiling.
      for (let u = u0 + 2.5; u < u1 - 1; u += 4.5) a.box(u - 0.6, H - 0.05, (v0 + v1) / 2 - 0.15, u + 0.6, H, (v0 + v1) / 2 + 0.15, a.flat(0xfff4d8, 1));
      wall(u0, v1 - 0.25, u1, v1, 0, H);
      const run = (p0: number, q0: number, p1: number, q1: number) => {
        const n = Math.max(1, Math.round(Math.hypot(p1 - p0, q1 - q0) / 2.4));
        for (let i = 0; i <= n; i++) { const p = p0 + ((p1 - p0) * i) / n, q = q0 + ((q1 - q0) * i) / n; a.box(p - 0.07, 0, q - 0.07, p + 0.07, H, q + 0.07, frame); }
        for (let i = 0; i < n; i++) pane(p0 + ((p1 - p0) * i) / n, q0 + ((q1 - q0) * i) / n, p0 + ((p1 - p0) * (i + 1)) / n, q0 + ((q1 - q0) * (i + 1)) / n, 0.05, H);
        wall(Math.min(p0, p1) - 0.06, Math.min(q0, q1) - 0.06, Math.max(p0, p1) + 0.06, Math.max(q0, q1) + 0.06, 0, H, true);
      };
      run(u0 + 0.07, v0, mid - door, v0); run(mid + door, v0, u1 - 0.07, v0); run(u0 + 0.07, v0, u0 + 0.07, v1 - 0.3); run(u1 - 0.07, v0, u1 - 0.07, v1 - 0.3);
      // A desk in the corner, and a plant.
      a.box(u0 + 1, 0, v1 - 2.4, u0 + 2.8, 0.8, v1 - 1.5, a.tex('wood', 0x8a6848, 1)); wall(u0 + 1, v1 - 2.4, u0 + 2.8, v1 - 1.5, 0, 0.8);
      a.can(u1 - 1.2, v1 - 1.2, 0.3, 0, 0.5, a.flat(0x6a4a3a)); a.blob(u1 - 1.2, 1.05, v1 - 1.2, 0.5, 0.65, 0.5, a.tex('leaves', 0xffffff, 1), 7);
    }
    // Poles with strings of pennants, along the front and across the used lot.
    if (l.tier === 1) {
      const H = 4.4, pole = a.flat(0x9a9ea6), colors = [0xd83028, 0xf4c020, 0x2868c8, 0xf0f0ea, 0x28a050];
      const posts: [number, number][] = [[0.35, 0.35], [w / 2 - 4.6, 0.35], [w / 2 + 4.6, 0.35], [w - 0.35, 0.35], [0.35, d - 0.8], [w - 0.35, d - 0.8]];
      for (const [u, v] of posts) { a.tube(u, 0, v, u, H + 0.15, v, 0.05, pole, 0.04, 5); wall(u - 0.08, v - 0.08, u + 0.08, v + 0.08, 0, H); }
      const string = (p: number, q: number, p2: number, q2: number) => {
        const len = Math.hypot(p2 - p, q2 - q), n = Math.max(2, Math.round(len / 0.75)), y = (t: number) => H - 4 * t * (1 - t) * Math.min(0.8, len * 0.04), cord = a.flat(0x30343a);
        for (let i = 0; i < n; i++) {
          const t = i / n, t2 = (i + 1) / n, x = p + (p2 - p) * t, z = q + (q2 - q) * t, x2 = p + (p2 - p) * t2, z2 = q + (q2 - q) * t2, mx = (x + x2) / 2, mz = (z + z2) / 2, col = a.flat(colors[i % colors.length], 1);
          a.tube(x, y(t), z, x2, y(t2), z2, 0.012, cord, 0.012, 3);
          const tip = [mx, y((t + t2) / 2) - 0.4, mz], l0 = [x + (x2 - x) * 0.12, y(t + (t2 - t) * 0.12), z + (z2 - z) * 0.12], r0 = [x + (x2 - x) * 0.88, y(t + (t2 - t) * 0.88), z + (z2 - z) * 0.88];
          a.quad(l0, tip, tip, r0, col); a.quad(r0, tip, tip, l0, col);
        }
      };
      string(posts[2][0], posts[2][1], posts[3][0], posts[3][1]);
      string(posts[0][0], posts[0][1], posts[4][0], posts[4][1]); string(posts[3][0], posts[3][1], posts[5][0], posts[5][1]);
      string(posts[1][0], posts[1][1], posts[4][0], posts[4][1]); string(posts[2][0], posts[2][1], posts[5][0], posts[5][1]);
    }
    // The posts of the sign, at the front corner clear of the way in.
    const s = signAt(l), steel = a.flat(0x4a4e56);
    for (const u of s.posts) { a.tube(u, 0, s.v, u, s.y, s.v, 0.09, steel, 0.09, 6); wall(u - 0.12, s.v - 0.12, u + 0.12, s.v + 0.12, 0, 2.5); }
  }
}

/** Where the board of the sign hangs. */
function signAt(l: CarLot) {
  const wide = l.tier === 2 ? 6 : 5, u0 = 1.3, low = l.tier === 2;
  return { u0, u1: u0 + wide, v: 0.7, y: low ? 0.5 : 3, high: low ? 1.5 : 1.7, posts: [u0 + 0.5, u0 + wide - 0.5] };
}

const BRAND = [
  { board: 0x6a4428, ink: 0xf2e2b8, edge: 0x2a1c10, under: 'CASH FOR CARS', font: 'marker' },
  { board: 0xf4cc20, ink: 0x1c2a6a, edge: 0xc02820, under: 'EASY DEALS  •  CASH OR BANK', font: 'block' },
  { board: 0x14182c, ink: 0xf4f6ff, edge: 0x8aa0d8, under: 'FINE MOTOR CARS', font: 'serif' },
] as const;

/** The boards with the lots' names on them, lit after dark. */
export function lotSigns(city: City): THREE.Mesh[] {
  const lots = carLotsOf(city); if (!lots.length) return [];
  const sheet = new Sheet(1024), panels = new Panels();
  for (const l of lots) {
    const b = BRAND[l.tier], s = signAt(l), f = frameOf(l), W = s.u1 - s.u0, k = 64;
    const front = sheet.cell(W * k, s.high * k, (g, w, h) => {
      g.fillStyle = css(b.edge); g.fillRect(-4, -4, w + 8, h + 8); g.fillStyle = css(b.board); g.fillRect(5, 5, w - 10, h - 10);
      g.fillStyle = css(b.ink); letter(g, l.name.toUpperCase(), w / 2, h * 0.4, w - 22, h * 0.4, b.font); letter(g, b.under, w / 2, h * 0.76, w - 30, h * 0.18, 'narrow');
    });
    const P = (u: number, y: number, v: number) => { const [x, z] = f.at(u, v); return [x, CURB + y, z] as const; }, U = (n: number) => [f.rx * n, 0, f.rz * n] as const;
    // One face to the road and one to the lot.
    panels.add(front, P(s.u0, s.y, s.v - 0.11), U(W), [0, s.high, 0], l.tier === 0 ? 0.8 : 1.1);
    panels.add(front, P(s.u1, s.y, s.v + 0.11), U(-W), [0, s.high, 0], l.tier === 0 ? 0.8 : 1.1);
  }
  const mat = sheetMaterial(sheet.finish()), mesh = panels.build(sheet, mat); mesh.name = 'signs'; mat.side = THREE.DoubleSide;
  return [mesh];
}

/** How far ahead of its middle a kind's windshield is, and how high. */
const GLASS: Record<string, [number, number]> = { hatch: [0.6, 0.72], sedan: [0.72, 0.74], wagon: [0.75, 0.74], pickup: [0.55, 0.74], van: [1.45, 0.68], truck: [1.7, 0.68], coupe: [0.55, 0.74], cruiser: [0.72, 0.74], roadster: [0.45, 0.8], offroad: [0.55, 0.76], vintage: [0.35, 0.76], limo: [1.75, 0.74], boxtruck: [1.5, 0.66], tow: [1.9, 0.68] };
const TAGS = 40;

/** The price on each windshield, painted white and yellow. Bikes carry theirs on the tank. */
export class PriceTags {
  private sheet = new Sheet(512); private cells = Array.from({ length: TAGS }, () => this.sheet.cell(96, 30, () => {})); private text: string[] = [];
  readonly mesh: THREE.Mesh; private pos: THREE.BufferAttribute;
  constructor() {
    const panels = new Panels(); this.sheet.finish();
    for (const c of this.cells) panels.add(c, [0, 0, 0], [0, 0, 0], [0, 0, 0], 0.85);
    const mat = sheetMaterial(this.sheet.texture); mat.side = THREE.DoubleSide;
    this.mesh = panels.build(this.sheet, mat); this.mesh.frustumCulled = false; this.pos = this.mesh.geometry.getAttribute('position') as THREE.BufferAttribute;
  }
  update(cars: Car[], price: (c: Car) => number) {
    let i = 0, moved = false;
    const set = (j: number, x: number, y: number, z: number) => { if (Math.abs(this.pos.getX(j) - x) + Math.abs(this.pos.getY(j) - y) + Math.abs(this.pos.getZ(j) - z) > 1e-4) { this.pos.setXYZ(j, x, y, z); moved = true; } };
    for (const c of cars) {
      if (i >= TAGS) break;
      if (!c.sale || c.demo || c.mode !== 'parked') continue;
      const t = `$${price(c).toLocaleString('en-US')}`;
      if (this.text[i] !== t) { this.text[i] = t; this.sheet.paint(this.cells[i], (g, w, h) => { g.lineJoin = 'round'; g.lineWidth = 5; g.strokeStyle = '#14141a'; g.font = '900 24px "Arial Black", Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.strokeText(t, w / 2, h / 2 + 1, w - 6); g.fillStyle = '#ffe838'; g.fillText(t, w / 2, h / 2 + 1, w - 6); }); }
      const info = META.kinds[c.kind], tall = info?.tall ?? 1.2, [ahead, up] = GLASS[c.kind] ?? [0.3, 0.8], fx = -Math.sin(c.yaw), fz = -Math.cos(c.yaw), rx = -fz, rz = fx;
      const half = GLASS[c.kind] ? 0.55 : 0.28, high = half * 0.62, y = c.y + tall * up, x = c.x + fx * (ahead + 0.12), z = c.z + fz * (ahead + 0.12);
      // Seen from in front of the car, its own right is on the left.
      set(i * 4, x + rx * half, y - high / 2, z + rz * half); set(i * 4 + 1, x - rx * half, y - high / 2, z - rz * half);
      set(i * 4 + 2, x - rx * half - fx * 0.14, y + high / 2, z - rz * half - fz * 0.14); set(i * 4 + 3, x + rx * half - fx * 0.14, y + high / 2, z + rz * half - fz * 0.14);
      i++;
    }
    for (; i < TAGS; i++) for (let k = 0; k < 4; k++) set(i * 4 + k, 0, -10, 0);
    if (moved) this.pos.needsUpdate = true;
  }
}
