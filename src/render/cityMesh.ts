import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { Rng } from '../core/rng';
import { ADS, CURB, DOCK_DEPTH, FLOOR, GROUND_FLOOR, NX, NZ, PLATFORM, ROAD_HALF, besideCut, clip, lotFrame, PASSAGE, WALL, entryU, shopCentre, shopDepth, shoreRect, skeleton, stationStairs, type Billboard, type Block, type City, type Landmark, type Lot, type Prop, type Pt, type Rail, type Strip, type Wedge } from '../world/city';
import { DOOR_H } from '../world/interior';
import { FACADE, GROUND_TOP, baysOf, facadeOf, groundWalls } from '../world/facade';
import { shopFixtures, shopLook } from '../interiors/rooms/shopfront';
import type { Glass } from './glass';
import { hasAwning, storefront } from './storefront';
import type { Colliders } from '../game/physics';
import { MeshBuilder, type Paint } from './mesh';
import { glowMaterial, uniforms } from './psx';
import { layer, type Layer } from './textures';

const TINTS: Record<string, number[]> = {
  downtown: [0xd8d8dc, 0xc0b8a8, 0x9aa4b0], oldtown: [0xb86a50, 0xa8785c, 0xc8a078, 0x8a5a4c], projects: [0xc8b494, 0xb0a898, 0xa86c54],
  industrial: [0x8c9698, 0xa8765c, 0x7c8a78, 0xb0a088], rowhouse: [0xd8c8a0, 0x9cb0a4, 0xb87a68, 0xc8bcb0, 0x8c9cac],
};
const AWNING = [0xb0402e, 0x2f6b52, 0x2c4a78, 0xc78a2a, 0x6b3a5c];
const add = (a: readonly number[], b: readonly number[], k = 1): [number, number, number] => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];

/** A mesh builder that also takes free-form polygons, for ground cut by an avenue and buildings that are not boxes. */
class CityBuilder extends MeshBuilder {
  private p: number[] = []; private t: number[] = []; private c: number[] = []; private d: number[] = []; private i: number[] = [];
  /** A flat convex polygon facing up, with its texture aligned to the world. */
  flat(poly: Pt[], y: number, m: Paint, shade = 1) {
    const n = this.p.length / 3, c = m.color ?? 0xffffff, k = m.scale || 4, pts = upward(poly);
    for (const [x, z] of pts) {
      this.p.push(x, y, z); this.t.push(x / k, -z / k); this.c.push(((c >> 16) & 255) * shade, ((c >> 8) & 255) * shade, (c & 255) * shade); this.d.push(layer(m.tex), (m.glow ?? 0) * 255, m.tint ?? 0);
    }
    for (let j = 2; j < pts.length; j++) this.i.push(n, n + j - 1, n + j);
  }
  /** Upright walls around a convex polygon, with a lid. `repeat` gives texture repeats per wall from its length and height. */
  prism(poly: Pt[], y0: number, y1: number, m: Paint, lid: Paint | null = m, repeat = (w: number, h: number): [number, number] => [w / (m.scale || 4), h / (m.scale || 4)]) {
    const pts = upward(poly);
    pts.forEach(([x, z], j) => {
      const [a, b] = pts[(j + 1) % pts.length], dx = a - x, dz = b - z, w = Math.hypot(dx, dz);
      if (w > 0.01) this.quad([x, y0, z], [dx, 0, dz], [0, y1 - y0, 0], ...repeat(w, y1 - y0), m, 0.78 + 0.1 * (dx / w) - 0.08 * (dz / w));
    });
    if (lid) this.flat(poly, y1, lid);
  }
  override build(): THREE.BufferGeometry {
    const g = super.build();
    if (!this.i.length) return g;
    const e = new THREE.BufferGeometry();
    e.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); e.setAttribute('uv', new THREE.Float32BufferAttribute(this.t, 2));
    e.setAttribute('color', new THREE.BufferAttribute(new Uint8Array(this.c), 3, true)); e.setAttribute('aData', new THREE.BufferAttribute(new Uint8Array(this.d), 3, false)); e.setIndex(this.i);
    const all = mergeGeometries([g, e]); all.computeBoundingSphere();
    return all;
  }
}
/** Winds a polygon so that it faces up. */
function upward(poly: Pt[]): Pt[] {
  let a = 0; poly.forEach((p, i) => { const q = poly[(i + 1) % poly.length]; a += p[0] * q[1] - q[0] * p[1]; });
  return a > 0 ? [...poly].reverse() : poly;
}
const ring = (x: number, z: number, r: number, n = 8): Pt[] => Array.from({ length: n }, (_, i) => { const a = ((i + 0.5) / n) * Math.PI * 2; return [x + Math.cos(a) * r, z + Math.sin(a) * r]; });
/** Collision for a convex polygon, as a few boxes across its longer side. */
function polyWalls(walls: Colliders, poly: Pt[], y1: number, step = 2) {
  const xs = poly.map(p => p[0]), zs = poly.map(p => p[1]), x0 = Math.min(...xs), x1 = Math.max(...xs), z0 = Math.min(...zs), z1 = Math.max(...zs), byX = x1 - x0 > z1 - z0;
  const [lo, hi] = byX ? [x0, x1] : [z0, z1], n = Math.ceil((hi - lo) / step);
  for (let i = 0; i < n; i++) {
    const a = lo + ((hi - lo) * i) / n, b = lo + ((hi - lo) * (i + 1)) / n, s = byX ? clip(clip(poly, 1, 0, a), -1, 0, -b) : clip(clip(poly, 0, 1, a), 0, -1, -b);
    if (s.length > 2) walls.add(Math.min(...s.map(p => p[0])), Math.min(...s.map(p => p[1])), Math.max(...s.map(p => p[0])), Math.max(...s.map(p => p[1])), 0, y1);
  }
}

/** Paint tints that let the shader cut a surface away over the building the player is in: the ground beneath it, and the roof over its stairs. */
const GROUND_CUT = 2, ROOF_CUT = 3;
/** Counter and back-room positions, shared by the renderer, collision and interaction. */
export function shopLayout(l: Lot) {
  const f = lotFrame(l), D = shopDepth(l), at = (u: number, v: number) => { const [x, z] = f.at(u, v); return { x, z }; };
  return { clerk: at(shopCentre(l), D - 1.1), counter: at(shopCentre(l), D - 2.6), door: at(shopCentre(l), 0), depth: D };
}

export function buildCity(city: City, material: THREE.Material, walls: Colliders, glass: Glass): THREE.Group {
  const group = new THREE.Group(), rng = new Rng(city.seed + 77);
  const mesh = (b: MeshBuilder) => { const m = new THREE.Mesh(b.build(), material); m.matrixAutoUpdate = false; group.add(m); return m; };
  const X0 = city.roadX[0] - ROAD_HALF, X1 = city.roadX[NX] + ROAD_HALF, Z0 = city.roadZ[0] - ROAD_HALF, Z1 = city.roadZ[NZ] + ROAD_HALF;

  // Ground, water and sea wall.
  const ground = new CityBuilder();
  const step = 24;
  for (let x = X0; x < X1; x += step) for (let z = Z0; z < Z1; z += step) {
    const w = Math.min(step, X1 - x), d = Math.min(step, Z1 - z);
    ground.quad([x, 0, z + d], [w, 0, 0], [0, 0, -d], w / 5, d / 5, { tex: 'asphalt', color: 0xc4c4c8, tint: GROUND_CUT });
  }
  // The sea stops at the city's edge, or it would show inside basements.
  for (const [x0, z0, x1, z1] of [[X0 - 160, Z0 - 160, X1 + 160, Z0], [X0 - 160, Z1, X1 + 160, Z1 + 160], [X0 - 160, Z0, X0, Z1], [X1, Z0, X1 + 160, Z1]])
    for (let x = x0; x < x1 - 0.01; x += 40) for (let z = z0; z < z1 - 0.01; z += 40) { const w = Math.min(40, x1 - x), d = Math.min(40, z1 - z); ground.quad([x, -1.6, z + d], [w, 0, 0], [0, 0, -d], w / 8, d / 8, { tex: 'water' }); }
  const wall: Paint = { tex: 'panel', scale: 3, color: 0xb0aca4 };
  const { dock } = city, seawall = (s: Strip, y: number) => { ground.box(s.x0, -1.6, s.z0, s.x1, y, s.z1, wall); walls.add(s.x0, s.z0, s.x1, s.z1, 0, 2); };
  for (const side of [0, 1, 2, 3] as const) {
    const [a, b] = side < 2 ? [X0 - 1, X1 + 1] : [Z0, Z1];
    for (const [t0, t1] of side === dock.side ? [[a, dock.t0], [dock.t1, b]] : [[a, b]]) if (t1 - t0 > 0.1) seawall(shoreRect(city, side, t0, 0, t1, 1), 1);
  }
  // The quay has a low kerb, open where a pier runs out.
  const shore = (t0: number, q0: number, t1: number, q1: number) => shoreRect(city, dock.side, t0, q0, t1, q1), Q = DOCK_DEPTH, onX = dock.side < 2;
  const piers = dock.piers.map(p => { const [a, b] = onX ? [p.x0, p.x1] : [p.z0, p.z1]; return { a, b, out: onX ? p.z1 - p.z0 : p.x1 - p.x0 }; }).sort((p, q) => p.a - q.a);
  let from = dock.t0;
  for (const p of piers) { seawall(shore(from, Q, p.a, Q + 0.5), 0.5); from = p.b; }
  seawall(shore(from, Q, dock.t1, Q + 0.5), 0.5); seawall(shore(dock.t0 - 0.5, 1, dock.t0, Q + 0.5), 0.5); seawall(shore(dock.t1, 1, dock.t1 + 0.5, Q + 0.5), 0.5);
  for (const p of piers) for (const s of [shore(p.a - 0.3, Q, p.a, Q + p.out), shore(p.b, Q, p.b + 0.3, Q + p.out), shore(p.a - 0.3, Q + p.out, p.b + 0.3, Q + p.out + 0.3)]) { ground.box(s.x0, -0.4, s.z0, s.x1, 0.4, s.z1, { tex: 'wood', scale: 2, color: 0xa09080 }); walls.add(s.x0, s.z0, s.x1, s.z1, 0, 2); }
  for (const v of city.avenues) {
    const A = city.corners[v.a], B = city.corners[v.b], len = Math.hypot(B.x - A.x, B.z - A.z), dx = (B.x - A.x) / len, dz = (B.z - A.z) / len;
    for (let t = 11; t < len - 11; t += 7) ground.quad([A.x + dx * t - dz * 0.08, 0.02, A.z + dz * t + dx * 0.08], [dx * 3, 0, dz * 3], [dz * 0.16, 0, -dx * 0.16], 1, 1, { tex: 'line' });
  }
  railEnds(ground, city.rail, axisEnds(city));
  for (const [a, b] of city.edges) {
    const A = city.corners[a], B = city.corners[b], v = A.i === B.i, len = v ? B.z - A.z : B.x - A.x;
    if (!v && A.j !== B.j) continue;
    for (let t = 9; t < len - 9; t += 7) {
      const x = v ? A.x - 0.08 : A.x + t, z = v ? A.z + t : A.z - 0.08, w = v ? 0.16 : 3, d = v ? 3 : 0.16;
      ground.quad([x, 0.02, z + d], [w, 0, 0], [0, 0, -d], 1, 1, { tex: 'line' });
    }
    for (const t of [6.2, len - 7.6]) for (let k = -4; k <= 4; k += 1.3) {
      const x = v ? A.x + k - 0.3 : A.x + t, z = v ? A.z + t : A.z + k - 0.3, w = v ? 0.6 : 1.5, d = v ? 1.5 : 0.6;
      ground.quad([x, 0.02, z + d], [w, 0, 0], [0, 0, -d], 1, 1, { tex: 'line', color: 0xd0d8e8 });
    }
  }
  const slab: Paint = { tex: 'sidewalk', scale: 3, tint: GROUND_CUT };
  for (const a of city.alleys) ground.quad([a.x0, CURB, a.z1], [a.x1 - a.x0, 0, 0], [0, 0, a.z0 - a.z1], (a.x1 - a.x0) / 3, (a.z1 - a.z0) / 3, { tex: 'paving' });
  mesh(ground).frustumCulled = false;

  const { rail } = city, railLines = rail.axis === 'z' ? city.roadZ : city.roadX;
  // One mesh per block, so off-screen blocks cost nothing.
  for (const b of city.blocks) {
    const m = new CityBuilder(), kind = b.kind === 'dock' ? 'industrial' : city.districts[b.district].kind;
    if (b.cut) for (const side of [-1, 1]) m.prism(besideCut(b, b.cut, side, ROAD_HALF), 0, CURB, slab);
    else if (b.kind === 'built' || b.kind === 'dock') m.box(b.x0, 0, b.z0, b.x1, CURB, b.z1, slab);
    if (b.kind === 'dock') quay(m, city, b);
    else if (b.kind !== 'built') {
      // Pavement goes around the middle, not under it: vertex snapping makes stacked flat surfaces flicker.
      const w = b.x1 - b.x0 - 5, d = b.z1 - b.z0 - 5, e = 2.5;
      m.box(b.x0, 0, b.z0, b.x1, CURB, b.z0 + e, slab); m.box(b.x0, 0, b.z1 - e, b.x1, CURB, b.z1, slab); m.box(b.x0, 0, b.z0 + e, b.x0 + e, CURB, b.z1 - e, slab); m.box(b.x1 - e, 0, b.z0 + e, b.x1, CURB, b.z1 - e, slab);
      m.quad([b.x0 + 2.5, CURB, b.z1 - 2.5], [w, 0, 0], [0, 0, -d], w / 4, d / 4, { tex: b.kind === 'park' ? 'grass' : 'asphalt' });
    }
    for (const l of city.lots) if (l.block === b.id) building(m, l, facadeOf(city, l), TINTS[kind], walls, rng, glass);
    for (const w of city.wedges) if (w.block === b.id) flatiron(m, w, FACADE[kind][w.style], TINTS[kind], walls);
    for (const l of city.landmarks) if (l.block === b.id) landmark(m, l, city, walls);
    for (const a of city.billboards) if (a.block === b.id) billboard(m, a, walls);
    // The rail viaduct is drawn with the block on its east or south side.
    if (b.kind !== 'dock' && (rail.axis === 'z' ? b.i : b.j) === rail.line) { const k = rail.axis === 'z' ? b.j : b.i; viaduct(m, rail, railLines[k], railLines[k + 1], walls); }
    const pier = city.dock.piers.find(p => p.block === b.id), within = (p: Prop, s: Strip) => p.x >= s.x0 && p.x <= s.x1 && p.z >= s.z0 && p.z <= s.z1;
    for (const p of city.props) if (within(p, b) || (pier && within(p, pier))) {
      const { x, z, s } = p, y = CURB;
      if (p.kind === 'lamp') {
        const d: Paint = { tex: 'white', color: 0x3c4044 };
        m.box(x - 0.08, y, z - 0.08, x + 0.08, 5, z + 0.08, d); m.box(x - 0.3, 5, z - 0.3, x + 0.3, 5.25, z + 0.3, { tex: 'white', color: 0xffe2a8, glow: 1 });
        walls.add(x - 0.1, z - 0.1, x + 0.1, z + 0.1, 0, 5);
      } else if (p.kind === 'tree') {
        m.box(x - 0.15 * s, y, z - 0.15 * s, x + 0.15 * s, 2.4 * s, z + 0.15 * s, { tex: 'wood', color: 0x8a7a6a });
        m.box(x - 1.3 * s, 2 * s, z - 1.3 * s, x + 1.3 * s, 3.8 * s, z + 1.3 * s, { tex: 'leaves', scale: 2 }); m.box(x - 0.8 * s, 3.8 * s, z - 0.8 * s, x + 0.8 * s, 4.9 * s, z + 0.8 * s, { tex: 'leaves', scale: 2 });
        walls.add(x - 0.2, z - 0.2, x + 0.2, z + 0.2, 0, 3);
      } else if (p.kind === 'bin') { m.box(x - 0.3, y, z - 0.3, x + 0.3, 1.05, z + 0.3, { tex: 'metal', color: 0x7d8c7c }); walls.add(x - 0.3, z - 0.3, x + 0.3, z + 0.3, 0, 1.05); }
      else if (p.kind === 'crate') { m.box(x - 0.6 * s, y, z - 0.6 * s, x + 0.6 * s, 1.2 * s, z + 0.6 * s, { tex: 'crate' }); walls.add(x - 0.6 * s, z - 0.6 * s, x + 0.6 * s, z + 0.6 * s, 0, 1.2 * s); }
      else if (p.kind === 'bench') m.box(x - 0.9, 0.45, z - 0.25, x + 0.9, 0.6, z + 0.25, { tex: 'wood' });
      else if (p.kind === 'hydrant') m.box(x - 0.16, y, z - 0.16, x + 0.16, 0.85, z + 0.16, { tex: 'white', color: 0xb8402c });
      else streetProp(m, p, walls);
    }
    mesh(m);
  }

  group.add(signs(city), lampPools(city), train(city, material));
  return group;
}

const flatPaint = (color: number, glow = 0): Paint => ({ tex: 'white', color, glow });
const FACE = [[0, -1], [0, 1], [-1, 0], [1, 0]] as const;
/** Boxes in a prop's own frame: u to the right seen from its front, v away from the front. */
function framed(m: MeshBuilder, x: number, z: number, face: 0 | 1 | 2 | 3, y0 = CURB) {
  const [nx, nz] = FACE[face], rx = nz, rz = -nx;
  return (u0: number, a: number, v0: number, u1: number, b: number, v1: number, side: Paint, top: Paint = side) => {
    const ax = x + rx * u0 - nx * v0, az = z + rz * u0 - nz * v0, bx = x + rx * u1 - nx * v1, bz = z + rz * u1 - nz * v1;
    m.box(Math.min(ax, bx), y0 + a, Math.min(az, bz), Math.max(ax, bx), y0 + b, Math.max(az, bz), side, top);
    return [ax, az, bx, bz] as const;
  };
}
const pickBy = <T,>(a: readonly T[], t = 0): T => a[Math.min(a.length - 1, Math.floor(t * a.length))];

function streetProp(m: MeshBuilder, p: Prop, walls: Colliders) {
  const { x, z } = p, face = p.face ?? 0, f = framed(m, x, z, face), wall = (u: number, v: number, h: number) => { const w = face < 2 ? u : v, d = face < 2 ? v : u; walls.add(x - w, z - d, x + w, z + d, 0, h); };
  switch (p.kind) {
    case 'payphone': {
      const shell = pickBy([0x2f4c78, 0x3a3d42, 0x7a2c2c], p.tint);
      f(-0.06, 0, 0.1, 0.06, 0.75, 0.25, flatPaint(0x55585c)); f(-0.42, 0.75, 0.2, 0.42, 1.95, 0.32, flatPaint(shell)); f(-0.42, 0.75, -0.25, -0.36, 1.95, 0.2, flatPaint(shell)); f(0.36, 0.75, -0.25, 0.42, 1.95, 0.2, flatPaint(shell));
      f(-0.46, 1.95, -0.3, 0.46, 2.2, 0.34, flatPaint(0xe8e4d0, 0.9), flatPaint(shell)); f(-0.24, 0.95, 0.04, 0.24, 1.7, 0.2, flatPaint(0xb8bcc0)); f(-0.2, 1.05, -0.05, -0.1, 1.55, 0.04, flatPaint(0x18181a)); f(0, 1.2, 0.02, 0.16, 1.4, 0.04, flatPaint(0x303438));
      wall(0.44, 0.32, 2.2); break;
    }
    case 'news': { const c = pickBy([0xb83a2a, 0x2a5a9a, 0xd0a020, 0x2f7a4a], p.tint); f(-0.05, 0, -0.05, 0.05, 0.35, 0.05, flatPaint(0x44474a)); f(-0.26, 0.35, -0.22, 0.26, 1.15, 0.22, flatPaint(c)); f(-0.2, 0.7, -0.24, 0.2, 1.05, -0.22, flatPaint(0xd8d4c4)); wall(0.26, 0.22, 1.15); break; }
    case 'mailbox': f(-0.28, 0.2, -0.28, 0.28, 1.1, 0.28, flatPaint(0x27467a)); f(-0.22, 1.1, -0.22, 0.22, 1.3, 0.22, flatPaint(0x31558f)); f(-0.2, 0.95, -0.3, 0.2, 1.02, -0.28, flatPaint(0x10182a)); wall(0.28, 0.28, 1.3); break;
    case 'dumpster': { const c = pickBy([0x3f6a4a, 0x3a5a7c, 0x7a5a34], p.tint); f(-1, 0.12, -0.6, 1, 1.25, 0.6, { tex: 'metal', color: c, scale: 1.5 }); f(-1.05, 1.25, -0.65, 1.05, 1.36, 0.65, flatPaint(0x2a2c2c)); wall(1, 0.6, 1.36); break; }
    case 'barrel': f(-0.3, 0, -0.3, 0.3, 0.95, 0.3, { tex: 'metal', color: pickBy([0x9a4a30, 0x4a6a88, 0x8a8a7a], p.tint) }, flatPaint(0x4a4a48)); wall(0.3, 0.3, 0.95); break;
    case 'cone': f(-0.2, 0, -0.2, 0.2, 0.05, 0.2, flatPaint(0x2a2a2a)); f(-0.13, 0.05, -0.13, 0.13, 0.3, 0.13, flatPaint(0xe06a24)); f(-0.09, 0.3, -0.09, 0.09, 0.45, 0.09, flatPaint(0xf0ece0)); f(-0.05, 0.45, -0.05, 0.05, 0.65, 0.05, flatPaint(0xe06a24)); break;
    case 'pallet': for (let i = 0; i < 1 + Math.floor((p.tint ?? 0) * 5); i++) f(-0.6, i * 0.15, -0.5, 0.6, i * 0.15 + 0.12, 0.5, { tex: 'wood', scale: 1.2 }); wall(0.6, 0.5, 0.15 * (1 + Math.floor((p.tint ?? 0) * 5))); break;
    case 'busstop': {
      const post = flatPaint(0x4a5056), glass = flatPaint(0x8fa4a8);
      f(-1.7, 2.3, -0.75, 1.7, 2.42, 0.5, post); for (const u of [-1.65, 1.55]) f(u, 0, 0.35, u + 0.1, 2.3, 0.45, post); f(-1.55, 0.5, 0.38, 0.5, 2.1, 0.42, glass); f(0.55, 0.3, 0.3, 1.5, 2.15, 0.44, flatPaint(pickBy([0xd06a90, 0x50a0b0, 0xd8a040], p.tint), 0.95)); f(-1.4, 0.4, 0.02, 0.4, 0.48, 0.34, { tex: 'wood' });
      wall(1.65, 0.45, 2.3); break;
    }
    case 'container': for (let i = 0; i < p.s; i++) f(-3.05, i * 2.6, -1.22, 3.05, i * 2.6 + 2.55, 1.22, { tex: 'metal', scale: 2.4, color: pickBy([0xb8523a, 0x3f6f94, 0x4f8060, 0xc89a40, 0x9a9a94], ((p.tint ?? 0) + i * 0.37) % 1) }); wall(3.05, 1.22, p.s * 2.6); break;
    case 'bollard': f(-0.2, 0, -0.2, 0.2, 0.5, 0.2, flatPaint(0x2c2e30)); f(-0.28, 0.5, -0.28, 0.28, 0.62, 0.28, flatPaint(0x3a3c3e)); wall(0.25, 0.25, 0.62); break;
  }
}

/** Pier decks and moored boats beside a quay block. */
function quay(m: CityBuilder, city: City, b: Block) {
  const p = city.dock.piers.find(q => q.block === b.id), { side } = city.dock, on = side < 2;
  if (!p) return;
  m.quad([p.x0, CURB, p.z1], [p.x1 - p.x0, 0, 0], [0, 0, p.z0 - p.z1], (p.x1 - p.x0) / 2.5, (p.z1 - p.z0) / 2.5, { tex: 'wood', color: 0xb8a890 });
  const t = on ? (p.x0 + p.x1) / 2 : (p.z0 + p.z1) / 2, out = on ? p.z1 - p.z0 : p.x1 - p.x0, R = (t0: number, q0: number, t1: number, q1: number) => shoreRect(city, side, t0, DOCK_DEPTH + q0, t1, DOCK_DEPTH + q1);
  const box = (t0: number, q0: number, t1: number, q1: number, y0: number, y1: number, paint: Paint) => { const s = R(t0, q0, t1, q1); m.box(s.x0, y0, s.z0, s.x1, y1, s.z1, paint); };
  for (let q = 4; q < out; q += 7) for (const e of [-3.3, 2.9]) box(t + e, q, t + e + 0.4, q + 0.4, -1.6, 0.1, { tex: 'wood', color: 0x70604c });
  // A trawler on one side and a small launch on the other.
  box(t + 4.6, 6, t + 8.4, 19, -1.7, 0.1, flatPaint(0x7a2f28)); box(t + 4.5, 5.8, t + 8.5, 19.2, 0.1, 0.35, flatPaint(0xe0d8c4)); box(t + 5.3, 8, t + 7.7, 12, 0.35, 2.6, flatPaint(0xe8e4d8)); box(t + 5.2, 7.9, t + 7.8, 12.1, 1.5, 2.1, flatPaint(0x2a3a44, 0.5)); box(t + 6.4, 14, t + 6.6, 14.2, 0.3, 6.5, { tex: 'wood' });
  box(t - 7, 12, t - 4.8, 18, -1.7, -0.5, flatPaint(0xd8d4c8)); box(t - 6.6, 14, t - 5.2, 16, -0.5, 0.4, flatPaint(0x2f4c78));
}

function flatiron(m: CityBuilder, w: Wedge, [plain, win]: [Layer, Layer], tints: number[], walls: Colliders) {
  const color = tints[Math.floor(w.tint * tints.length)], H = GROUND_FLOOR + (w.floors - 1) * FLOOR, bays = (l: number) => Math.max(1, Math.round(l / 3.4));
  m.prism(w.poly, 0, GROUND_FLOOR, { tex: win, color }, null, l => [bays(l), 1]);
  m.prism(w.poly, GROUND_FLOOR, H, { tex: win, color }, { tex: 'roof' }, l => [bays(l), w.floors - 1]);
  // Cornice.
  const cx = w.poly.reduce((n, p) => n + p[0], 0) / w.poly.length, cz = w.poly.reduce((n, p) => n + p[1], 0) / w.poly.length, wide = w.poly.map(([x, z]): Pt => [cx + (x - cx) * 1.04, cz + (z - cz) * 1.04]);
  m.prism(wide, H, H + 0.6, { tex: plain, color, scale: 3 }, { tex: 'roof' });
  polyWalls(walls, w.poly, H);
}

function landmark(m: CityBuilder, l: Landmark, city: City, walls: Colliders) {
  const { x, z, y } = l, stone: Paint = { tex: 'panel', color: 0xe0d4b8, scale: 4 }, dark = flatPaint(0x35383c), red = flatPaint(0xff3a28, 1);
  const tower = (r: number, a: number, b: number, side: Paint, top: Paint = side) => m.box(x - r, y + a, z - r, x + r, y + b, z + r, side, top);
  const solid = (a: number, b: number, h: number) => walls.add(x - a, z - b, x + a, z + b, 0, y + h);
  switch (l.kind) {
    case 'clocktower': {
      tower(4.4, 0, 1, stone); tower(3.4, 1, 24, { tex: 'brick', color: 0xc89878, scale: 4 }); tower(3.8, 24, 25, stone); tower(3.2, 25, 30, stone); tower(3.7, 30, 30.8, stone);
      for (let i = 0; i < 5; i++) tower(3 - i * 0.6, 30.8 + i * 1.6, 32.4 + i * 1.6, { tex: 'metal', color: 0x5a8a78, scale: 2 }); tower(0.12, 38.8, 42, dark);
      for (const face of [0, 1, 2, 3] as const) {
        const f = framed(m, x, z, face, y); f(-2, 25.5, -3.25, 2, 29.5, -3.2, flatPaint(0xf4ecd0, 1)); f(-0.12, 27.4, -3.3, 0.12, 29.1, -3.25, dark); f(0, 27.4, -3.3, 1.2, 27.6, -3.25, dark);
        f(-0.5, 8, -3.45, 0.5, 11, -3.4, flatPaint(0xffd890, 0.6)); f(-0.5, 16, -3.45, 0.5, 19, -3.4, flatPaint(0xffd890, 0.6));
      }
      solid(4.4, 4.4, 31); break;
    }
    case 'church': {
      const slate: Paint = { tex: 'roof', color: 0x9aa0b0, scale: 3 }, wallP: Paint = { tex: 'brick', color: 0xb8b0a0, scale: 4 };
      m.box(x - 5, y, z - 6, x + 5, y + 9, z + 12, wallP); for (let i = 0; i < 5; i++) m.box(x - 5.3 + i, y + 9 + i, z - 6.2, x + 5.3 - i, y + 10 + i, z + 12.2, slate);
      m.box(x - 9, y, z + 3, x + 9, y + 7, z + 8, wallP, slate);
      m.box(x - 2.8, y, z - 11, x + 2.8, y + 19, z - 5.5, wallP); for (let i = 0; i < 7; i++) m.box(x - 2.6 + i * 0.36, y + 19 + i * 1.7, z - 10.8 + i * 0.36, x + 2.6 - i * 0.36, y + 20.7 + i * 1.7, z - 5.7 - i * 0.36, slate);
      m.box(x - 0.1, y + 30.9, z - 8.35, x + 0.1, y + 34, z - 8.15, dark); m.box(x - 0.7, y + 32.6, z - 8.35, x + 0.7, y + 32.8, z - 8.15, dark);
      m.box(x - 1.1, y, z - 11.1, x + 1.1, y + 3, z - 11, { tex: 'door' }); m.box(x - 1.3, y + 10, z - 11.1, x + 1.3, y + 12.6, z - 11, flatPaint(0x70a0d8, 0.8));
      for (let k = -4; k < 12; k += 3.2) if (k < 1 || k > 8) for (const s of [-1, 1]) m.box(x + s * 5.05 - 0.05, y + 2.5, z + k, x + s * 5.05 + 0.05, y + 6.8, z + k + 1.1, flatPaint([0xd08050, 0x6090c8, 0xc8b050][Math.abs(Math.round(k)) % 3], 0.8));
      walls.add(x - 5, z - 6, x + 5, z + 12, 0, 14); walls.add(x - 9, z + 3, x + 9, z + 8, 0, 7); walls.add(x - 2.8, z - 11, x + 2.8, z - 5.5, 0, 30); break;
    }
    case 'obelisk': {
      m.prism(ring(x, z, 11, 12), y, y + 0.04, { tex: 'paving', scale: 3 }); m.prism(ring(x, z, 6.5, 12), y, y + 0.55, stone, { tex: 'water', scale: 4, color: 0xa0d0e0 });
      tower(2.4, 0, 1.6, stone); tower(1.7, 1.6, 3.2, stone); for (let i = 0; i < 6; i++) tower(1.15 - i * 0.1, 3.2 + i * 3, 6.2 + i * 3, { tex: 'white', color: 0xc8c0ac }); tower(0.3, 21.2, 22.2, flatPaint(0xe0b850, 0.6));
      polyWalls(walls, ring(x, z, 6.5, 12), 0.7, 2.7); solid(2.4, 2.4, 22); break;
    }
    case 'gasholder': {
      const tank = ring(x, z, 9.5, 14); m.prism(tank, y, y + 13, { tex: 'metal', color: 0x8aa09a, scale: 5 }, { tex: 'metal', color: 0x708880, scale: 5 }); polyWalls(walls, tank, 13, 3.2);
      for (const [a, b] of ring(x, z, 10.6, 14)) m.box(a - 0.2, y, b - 0.2, a + 0.2, y + 20, b + 0.2, flatPaint(0x6a3a30));
      for (const h of [7, 13.4, 19.6]) m.prism(ring(x, z, 10.8, 14), y + h, y + h + 0.4, flatPaint(0x7a4438), null);
      polyWalls(walls, ring(x, z, 10.8, 14), 13, 3.6); break;
    }
    case 'powerplant': {
      m.box(x - 11, y, z - 2, x + 11, y + 12, z + 9, { tex: 'brickWin', color: 0xa87058, scale: 4 }, { tex: 'roof' }); walls.add(x - 11, z - 2, x + 11, z + 9, 0, 12);
      for (const s of [-6, 6]) for (let i = 0; i < 6; i++) m.prism(ring(x + s, z - 6, 2.4 - i * 0.16), y + i * 6, y + i * 6 + 6, i % 2 && i > 2 ? { tex: 'panel', color: 0xc05040, scale: 4 } : { tex: 'panel', color: 0xd0c8bc, scale: 4 }, i === 5 ? flatPaint(0x181818) : { tex: 'panel' });
      for (const s of [-6, 6]) { walls.add(x + s - 2.3, z - 8.3, x + s + 2.3, z - 3.7, 0, 36); m.box(x + s - 0.25, y + 36, z - 7.6, x + s + 0.25, y + 36.5, z - 7.1, red); }
      break;
    }
    case 'lighthouse': {
      for (let i = 0; i < 5; i++) m.prism(ring(x, z, 1.9 - i * 0.16), y + i * 2.6, y + i * 2.6 + 2.6, flatPaint(i % 2 ? 0xb83c30 : 0xe8e4d8)); m.prism(ring(x, z, 1.7), y + 13, y + 13.3, dark); m.prism(ring(x, z, 0.8), y + 13.3, y + 14.9, flatPaint(0xfff0b0, 1)); m.prism(ring(x, z, 1.1), y + 14.9, y + 15.5, flatPaint(0xb83c30));
      solid(1.7, 1.7, 13); break;
    }
    case 'mast': for (let i = 0; i < 5; i++) { const w = 0.9 - i * 0.16; for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) m.box(x + a * w - 0.09, y + i * 4.4, z + b * w - 0.09, x + a * w + 0.09, y + i * 4.4 + 4.4, z + b * w + 0.09, flatPaint(i % 2 ? 0xe0dcd0 : 0xc0402c)); tower(w + 0.1, i * 4.4 + 4.2, i * 4.4 + 4.4, dark); } tower(0.07, 22, 27, dark); tower(0.3, 26.6, 27.2, red); tower(0.35, 13, 13.6, red); break;
    case 'crane': {
      const { side } = city.dock, f = framed(m, x, z, side, y), leg: Paint = flatPaint(0xc88a28), D = 5.6;
      for (const u of [-4.2, 3.6]) for (const v of [-D, 2.6]) { const [a, b, c, d] = f(u, 0, v, u + 0.6, 14, v + 0.6, leg); walls.add(a, b, c, d, 0, 14); }
      for (const v of [-D, 2.6]) f(-4.2, 8, v, 4.2, 8.5, v + 0.5, leg); for (const u of [-4.2, 3.6]) f(u, 12, -D, u + 0.6, 12.6, 3.2, leg);
      f(-4.4, 14, -D - 0.2, 4.4, 14.8, 3.4, leg); f(-0.8, 14.8, -26, 0.8, 15.9, 9, { tex: 'metal', color: 0xe0a040, scale: 2 }); f(-1.4, 14.8, 3, 1.4, 17.6, 7.4, flatPaint(0x8a8c88)); f(-0.3, 15.9, -4, 0.3, 23, -3.4, leg); f(-1, 13, -15.4, 1, 14.8, -13.4, flatPaint(0x3a4a54, 0.4)); f(-0.05, 5, -14.4, 0.05, 13, -14.3, dark); f(-0.25, 25.6, -26.3, 0.25, 26.1, -25.8, red); break;
    }
  }
}

const AD_FRAME: Paint = { tex: 'white', color: 0x34373a };
function billboard(m: MeshBuilder, a: Billboard, walls: Colliders) {
  const f = framed(m, a.x, a.z, a.face, 0), W = a.w / 2, onRoof = a.y > 5.5 || a.h < 5, foot = onRoof ? a.y - 1.1 : 0;
  f(-W - 0.15, a.y - 0.15, 0.02, W + 0.15, a.y + a.h + 0.15, 0.25, AD_FRAME, AD_FRAME);
  for (const u of [-W * 0.7, W * 0.7]) { const [x0, z0, x1, z1] = f(u - 0.14, foot, 0.25, u + 0.14, a.y + a.h, 0.55, AD_FRAME); if (!onRoof) walls.add(x0, z0, x1, z1, 0, a.y + a.h); }
  f(-W, a.y - 0.75, -0.9, W, a.y - 0.65, 0, { tex: 'metal', color: 0x6a6c6e }); for (const u of [-W * 0.6, 0, W * 0.6]) f(u - 0.2, a.y - 0.65, -0.9, u + 0.2, a.y - 0.47, -0.6, flatPaint(0xfff0c8, 1));
}

const DECK = 6.6, TRAIN_LEN = 13.4, STEEL: Paint = { tex: 'metal', color: 0x5a7a70, scale: 3 };
/** Boxes along the line: q runs with the track, p across it from the centre. */
function railBox(m: MeshBuilder, r: Rail) {
  return (p0: number, y0: number, q0: number, p1: number, y1: number, q1: number, side: Paint, top: Paint = side): Strip => {
    const s = r.axis === 'z' ? { x0: r.at + p0, x1: r.at + p1, z0: q0, z1: q1 } : { x0: q0, x1: q1, z0: r.at + p0, z1: r.at + p1 };
    m.box(s.x0, y0, s.z0, s.x1, y1, s.z1, side, top); return s;
  };
}
function track(m: MeshBuilder, r: Rail, q0: number, q1: number) {
  const b = railBox(m, r), steel = flatPaint(0x8a8c90), tie: Paint = { tex: 'wood', scale: 2, color: 0x90806c };
  b(-2.7, DECK - 0.5, q0, -2.4, DECK + 0.55, q1, STEEL); b(2.4, DECK - 0.5, q0, 2.7, DECK + 0.55, q1, STEEL); b(-2.4, DECK - 0.1, q0, 2.4, DECK, q1, tie);
  for (const p of [-0.8, 0.7]) b(p, DECK, q0, p + 0.1, DECK + 0.12, q1, steel);
}
function viaduct(m: MeshBuilder, r: Rail, q0: number, q1: number, walls: Colliders) {
  const b = railBox(m, r), P = ROAD_HALF + 0.45;
  track(m, r, q0, q1); { const s = r.axis === 'z' ? { x0: r.at - 2.7, x1: r.at + 2.7, z0: q0, z1: q1 } : { x0: q0, x1: q1, z0: r.at - 2.7, z1: r.at + 2.7 }; walls.add(s.x0, s.z0, s.x1, s.z1, DECK - 0.5, DECK); }
  const rows = new Set<number>();
  for (const c of r.columns) {
    const q = r.axis === 'z' ? c.z : c.x, p = (r.axis === 'z' ? c.x : c.z) - r.at;
    if (q < q0 || q >= q1) continue;
    const s = b(p - 0.2, 0, q - 0.2, p + 0.2, DECK - 1, q + 0.2, STEEL); walls.add(s.x0, s.z0, s.x1, s.z1, 0, DECK); rows.add(q);
  }
  for (const q of rows) b(-P - 0.2, DECK - 1, q - 0.25, P + 0.2, DECK - 0.5, q + 0.25, STEEL);
  if (r.station < q0 || r.station >= q1) return;
  const L = PLATFORM / 2, roof: Paint = { tex: 'metal', color: 0x8a4a3c, scale: 2 };
  for (const s of [-1, 1]) {
    const [i, o] = s < 0 ? [-5.6, -2.75] : [2.75, 5.6], q = r.station, edge = s < 0 ? -5.6 : 5.45;
    b(i, DECK - 0.1, q - L, o, DECK + 0.95, q + L, { tex: 'wood', scale: 2 }, { tex: 'paving', scale: 3 }); b(edge, DECK + 0.95, q - L, edge + 0.15, DECK + 2, q + L, STEEL);
    b(i, DECK + 3.9, q - L * 0.7, o, DECK + 4.1, q + L * 0.7, roof); b(i + 1.3, DECK + 3.7, q - L * 0.6, i + 1.5, DECK + 3.9, q + L * 0.6, flatPaint(0xffe8b0, 1));
    for (let k = -2; k <= 2; k++) b(edge, DECK + 0.95, q + k * 5.6 - 0.1, edge + 0.15, DECK + 3.9, q + k * 5.6 + 0.1, STEEL);
  }
  // Stairs down to the pavement, shut behind a gate.
  const st = stationStairs(r), [p0, p1, a, z] = r.axis === 'z' ? [st.x0 - r.at, st.x1 - r.at, st.z0, st.z1] : [st.z0 - r.at, st.z1 - r.at, st.x0, st.x1], N = 9;
  for (let k = 0; k < N; k++) b(p0, k < 3 ? 0 : (k / N) * (DECK + 0.9) - 0.7, a + ((z - a) * k) / N, p1, ((k + 1) / N) * (DECK + 0.9), a + ((z - a) * (k + 1)) / N, { tex: 'metal', color: 0x708078, scale: 2 }, { tex: 'paving' });
  b(p0, 0, a - 0.08, p1, 2.3, a, flatPaint(0x26282a)); b(p0, 2.3, a - 0.1, p1, 2.8, a, flatPaint(0x2f6b52, 0.6));
  walls.add(st.x0, st.z0, st.x1, st.z1, 0, DECK);
}
const axisEnds = (c: City): [number, number] => { const a = c.rail.axis === 'z' ? c.roadZ : c.roadX; return [a[0], a[a.length - 1]]; };
/** The line carries on over the water at both ends, out into the fog. */
function railEnds(m: MeshBuilder, r: Rail, [lo, hi]: [number, number]) {
  for (const [a, b] of [[lo - 160, lo], [hi, hi + 160]]) { track(m, r, a, b); for (let q = a + 8; q < b; q += 16) if (q < lo - 8 || q > hi + 8) railBox(m, r)(-1.6, -1.6, q - 0.8, 1.6, DECK - 0.5, q + 0.8, { tex: 'panel', scale: 3 }); }
}

/** One train that runs back and forth and stops at the station. It moves itself just before it is drawn. */
function train(city: City, material: THREE.Material): THREE.Mesh {
  const m = new MeshBuilder(), r = city.rail, [lo, hi] = axisEnds(city), CARS = 4, body: Paint = { tex: 'metal', color: 0xc8ccd0, scale: 3 }, L = CARS * TRAIN_LEN;
  for (let i = 0; i < CARS; i++) {
    const z = -L / 2 + i * TRAIN_LEN, e = z + TRAIN_LEN - 0.5;
    m.box(-1.35, 0.7, z, 1.35, 1.7, e, body); m.box(-1.35, 1.7, z, 1.35, 2.6, e, flatPaint(0x3a4650)); m.box(-1.35, 2.6, z, 1.35, 3.5, e, body, flatPaint(0x8a8e92)); m.box(-1.38, 1.35, z, 1.38, 1.5, e, flatPaint(0xb83a2a)); m.box(-1.1, 0.12, z + 1, 1.1, 0.7, e - 1, flatPaint(0x202224));
    for (let k = 0; k < 5; k++) m.box(-1.38, 1.75, z + 0.9 + k * 2.45, 1.38, 2.5, z + 2.4 + k * 2.45, flatPaint(0xffe6a8, 0.95));
  }
  for (const z of [-L / 2 - 0.04, L / 2 - 0.5]) for (const x of [-0.95, 0.65]) m.box(x, 0.95, z, x + 0.3, 1.2, z + 0.06, flatPaint(0xfff4d0, 1));
  const mesh = new THREE.Mesh(m.build(), material), turn = new THREE.Matrix4().makeRotationY(r.axis === 'z' ? 0 : Math.PI / 2);
  mesh.matrixAutoUpdate = false; mesh.matrixWorldAutoUpdate = false; mesh.frustumCulled = false; mesh.name = 'train';
  const V = 15, BRAKE = 50, WAIT = 7, slow = (2 * BRAKE) / V, before = r.station - lo + 150, after = hi + 150 - r.station;
  /** Distance from the station, t seconds after leaving the far end. */
  const run = (t: number, near: number) => {
    const cruise = (near - BRAKE) / V;
    if (t < cruise) return -near + V * t;
    t -= cruise; if (t < slow) return -((slow - t) ** 2) * (V / (2 * slow));
    t -= slow + WAIT; if (t < 0) return 0;
    return t < slow ? t * t * (V / (2 * slow)) : BRAKE + (t - slow) * V;
  };
  const trip = (before + after - 2 * BRAKE) / V + 2 * slow + WAIT + 12;
  mesh.onBeforeRender = () => {
    const t = (performance.now() / 1000) % (2 * trip), back = t >= trip, d = run(back ? t - trip : t, back ? after : before), q = r.station + (back ? -d : d);
    mesh.matrixWorld.copy(turn).setPosition(r.axis === 'z' ? r.at : q, DECK, r.axis === 'z' ? q : r.at);
  };
  return mesh;
}

function building(m: CityBuilder, l: Lot, [plain, win]: [Layer, Layer], tints: number[], walls: Colliders, rng: Rng, glass: Glass) {
  const f = lotFrame(l), color = tints[Math.floor(l.tint * tints.length)], G = GROUND_FLOOR, H = G + (l.floors - 1) * FLOOR, y = CURB;
  const P = (u: number, h: number, v: number): [number, number, number] => { const [x, z] = f.at(u, v); return [x, h, z]; };
  const R: [number, number, number] = [f.rx, 0, f.rz], N: [number, number, number] = [f.nx, 0, f.nz], up = (h: number): [number, number, number] => [0, h, 0];
  const S = (a: readonly number[], k: number): [number, number, number] => [a[0] * k, a[1] * k, a[2] * k];
  const shade = [0.76, 0.95, 0.7, 0.86][l.face], base: Paint = { tex: plain, color }, upper: Paint = { tex: win, color };
  const bays = baysOf(l), sk = skeleton(l), sideBays = Math.max(1, Math.round(f.d / 3.4));

  // Upper floors, blank side walls and roof.
  if (l.floors > 1) {
    m.quad(P(0, G, 0), S(R, f.w), up(H - G), bays, l.floors - 1, upper, shade);
    m.quad(P(f.w, G, f.d), S(R, -f.w), up(H - G), bays, l.floors - 1, upper, shade * 0.85);
  }
  m.quad(P(0, 0, f.d), S(N, -f.d), up(H), sideBays, H / FLOOR, base, 0.74);
  m.quad(P(f.w, 0, 0), S(N, f.d), up(H), sideBays, H / FLOOR, base, 0.84);
  m.quad(P(f.w, 0, f.d), S(R, -f.w), up(G), bays, 1, base, 0.7);
  m.quad(P(0, H, 0), S(R, f.w), S(N, f.d), f.w / 4, f.d / 4, { tex: 'roof', tint: ROOF_CUT }, 0.9);
  if (rng.chance(0.6)) { const [cx, cz] = f.at(f.w * rng.range(0.4, 0.7), f.d * 0.38), s = rng.range(0.9, 1.4); m.box(cx - s, H, cz - s, cx + s, H + s * 1.4, cz + s, { tex: 'metal', scale: 2 }); }

  // Roof tanks and fire escapes on the older blocks.
  if (rng.chance(l.floors > 2 && l.floors < 8 ? 0.22 : 0.05)) {
    const [cx, cz] = f.at(f.w * 0.72, f.d * 0.74), timber: Paint = { tex: 'wood', color: 0xa08868, scale: 2 };
    for (const [i, j] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) m.box(cx + i - 0.1, H, cz + j - 0.1, cx + i + 0.1, H + 2, cz + j + 0.1, flatPaint(0x3a3432));
    m.prism(ring(cx, cz, 1.6), H + 2, H + 4.6, timber); m.box(cx - 0.9, H + 4.6, cz - 0.9, cx + 0.9, H + 5.1, cz + 0.9, flatPaint(0x4a4440));
  }
  if ((plain === 'brick' || plain === 'siding') && l.floors > 2 && l.floors < 7 && l.tint > 0.45) {
    const iron = flatPaint(0x2e3032), u0 = f.w * 0.5 - 1.6, put = (a: number, y0: number, v0: number, b: number, y1: number, v1: number) => { const [x0, z0] = f.at(a, v0), [x1, z1] = f.at(b, v1); m.box(Math.min(x0, x1), y0, Math.min(z0, z1), Math.max(x0, x1), y1, Math.max(z0, z1), iron); };
    for (let k = 1; k < l.floors; k++) { const h = G + (k - 1) * FLOOR + 0.55; put(u0, h, -1, u0 + 3.2, h + 0.08, -0.02); put(u0, h + 0.85, -1, u0 + 3.2, h + 0.93, -0.94); put(u0, h, -1, u0 + 0.06, h + 0.9, -0.94); put(u0 + 3.14, h, -1, u0 + 3.2, h + 0.9, -0.94); if (k > 1) put(u0 + (k % 2 ? 0.3 : 2.4), h - FLOOR, -0.6, u0 + (k % 2 ? 0.8 : 2.9), h, -0.52); }
  }

  // The hut over the stairs. Its door is painted on until somebody is close enough to use the real one.
  {
    const u0 = 0.2, u1 = 2.9, v0 = sk.s0 - 0.12, v1 = f.d - 0.2, h = H + 2.5, brick: Paint = { tex: plain, color, scale: 3 }, c = 1.55, e = 0.525;
    m.quad(P(u0, H, v0), S(R, c - e - u0), up(2.5), 0.3, 0.8, brick, shade); m.quad(P(c + e, H, v0), S(R, u1 - c - e), up(2.5), 0.3, 0.8, brick, shade); m.quad(P(c - e, H + DOOR_H, v0), S(R, e * 2), up(2.5 - DOOR_H), 0.4, 0.1, brick, shade);
    m.quad(P(c - e, H, sk.s0 - 0.03), S(R, e * 2), up(DOOR_H), 1, 1, { tex: 'door', color: 0x9aa4a0, tint: ROOF_CUT }, shade);
    m.quad(P(u1, H, v1), S(R, u0 - u1), up(2.5), 0.9, 0.8, brick, shade * 0.85); m.quad(P(u0, H, v1), S(N, v0 - v1), up(2.5), 1.2, 0.8, brick, 0.74); m.quad(P(u1, H, v0), S(N, v1 - v0), up(2.5), 1.2, 0.8, brick, 0.84); m.quad(P(u0, h, v0), S(R, u1 - u0), S(N, v1 - v0), 0.7, 0.9, { tex: 'roof' }, 0.9);
  }

  // Ground floor front: a street door to the stairs, and either a shop front with its own door or a wall with windows.
  const D = shopDepth(l), top = GROUND_TOP, door = entryU(l), look = shopLook(l), glow = look.glow, inside: Paint = { ...look.wall, glow };
  const strip = (u0: number, u1: number, y0: number, y1: number, paint = base, reps = (u1 - u0) / 3) => { if (u1 - u0 > 0.01) m.quad(P(u0, y0, 0), S(R, u1 - u0), up(y1 - y0), reps, (y1 - y0) / G, paint, shade); };
  strip(0, WALL, 0, G); strip(f.w - WALL, f.w, 0, G); strip(WALL, f.w - WALL, top, G); strip(door - 0.6, door + 0.6, y + DOOR_H, top);
  for (const g of groundWalls(l)) m.quad(P(g.u0, 0, 0), S(R, g.u1 - g.u0), up(top), g.reps, 1, upper, shade);
  if (door < 2) { strip(WALL, door - 0.6, 0, top); strip(door + 0.6, PASSAGE, 0, top); }
  if (!l.biz) return;

  // Each business has its own surfaces. A surface without a scale covers a wall once from floor to ceiling.
  const a = PASSAGE, b = f.w - WALL, e0 = b - 0.9 - 0.475, e1 = e0 + 0.95, back: Paint = look.back ? { ...look.back, glow } : inside, fs = look.floor.scale ?? 3;
  const lined = (p: readonly [number, number, number], e: [number, number, number], len: number, y0: number, y1: number, m: Paint, k: number) => m.scale ? { p, e, u: len / m.scale, v: (y1 - y0) / m.scale, y0, y1, m, k } : { p, e, u: len / 3, v: (y1 - y0) / (top - y), y0, y1, m, k };
  for (const q of [
    lined(P(a, y, 0), S(N, D), D, y, top, inside, 0.8), lined(P(b, y, D), S(N, -D), D, y, top, inside, 0.9),
    // The back wall has a staff door in it.
    lined(P(a, y, D), S(R, e0 - a), e0 - a, y, top, back, 0.95), lined(P(e1, y, D), S(R, b - e1), b - e1, y, top, inside, 0.95), lined(P(e0, y + DOOR_H, D), S(R, e1 - e0), e1 - e0, y + DOOR_H, top, inside, 0.95),
  ]) m.quad(q.p, q.e, up(q.y1 - q.y0), q.u, q.v, q.m, q.k);
  m.quad(P(a, y + 0.02, 0), S(R, b - a), S(N, D), (b - a) / fs, D / fs, { ...look.floor, glow: glow * 0.9 });
  m.quad(P(a, top, D), S(R, b - a), S(N, -D), 2, 2, { tex: 'white', color: look.ceil ?? 0xd8d2c4, glow }, 0.8);
  if (hasAwning(l)) m.quad(P(a, 2.75, -1.2), S(R, b - a), add(S(N, 1.2), up(0.35)), (b - a) / 2, 1, { tex: 'awning', color: AWNING[l.id % AWNING.length] }, 0.95);
  const M = new THREE.Matrix4(), solids = (u0: number, v0: number, u1: number, v1: number) => [...f.at(a + u0, v0), ...f.at(a + u1, v1)] as const;
  storefront(l, {
    slab: (u0, y0, u1, y1, v0, v1, out, inn, edges) => {
      const w = u1 - u0, h = y1 - y0, d = v1 - v0, r = (n: number, p: Paint) => (p.scale ? n / p.scale : 1);
      m.quad(P(a + u0, y + y0, v0), S(R, w), up(h), r(w, out), r(h, out), out, shade); m.quad(P(a + u1, y + y0, v1), S(R, -w), up(h), r(w, inn), r(h, inn), inn, 0.92);
      if (edges.includes('l')) m.quad(P(a + u0, y + y0, v1), S(N, -d), up(h), r(d, out), r(h, out), out, 0.74); if (edges.includes('r')) m.quad(P(a + u1, y + y0, v0), S(N, d), up(h), r(d, out), r(h, out), out, 0.84);
      if (edges.includes('t')) m.quad(P(a + u0, y + y1, v0), S(R, w), S(N, d), r(w, out), r(d, out), out, 1); if (edges.includes('b')) m.quad(P(a + u0, y + y0, v1), S(R, w), S(N, -d), r(w, out), r(d, out), out, 0.5);
    },
    glass: (u0, y0, u1, y1, v, tone, alpha) => { const [x, z] = f.at(a + u0, v), w = u1 - u0; glass.add(tone, alpha, M.set(f.rx * w, 0, -f.nx, x, 0, y1 - y0, 0, y + y0, f.rz * w, 0, -f.nz, z, 0, 0, 0, 1), l.id); },
    solid: (u0, y0, u1, y1, v0, v1, clear) => { const box = walls.add(...solids(u0, v0, u1, v1), y + y0 - (y0 ? 0 : y), y + y1); if (clear) box.clear = true; },
  }, glow, look.wall);
  shopFixtures(l, {
    box: (u0, v0, u1, v1, y0, y1, side, topP = side, solid = false) => {
      const [x0, z0] = f.at(a + u0, v0), [x1, z1] = f.at(a + u1, v1);
      m.box(Math.min(x0, x1), y + y0, Math.min(z0, z1), Math.max(x0, x1), y + y1, Math.max(z0, z1), side, topP); if (solid) walls.add(x0, z0, x1, z1, 0, y + y1);
    },
    face: (ua, va, ub, vb, y0, y1, p) => {
      const [x0, z0] = f.at(a + ua, va), [x1, z1] = f.at(a + ub, vb), len = Math.hypot(ub - ua, vb - va);
      m.quad([x0, y + y0, z0], [x1 - x0, 0, z1 - z0], up(y1 - y0), p.scale ? len / p.scale : 1, p.scale ? (y1 - y0) / p.scale : 1, p, 0.95);
    },
  });
}

const AD_COPY: [string, string, string, string, string][] = [ // headline, line, background, second colour, ink
  ['PAGE ME', 'Beepo pagers from 9.99 a month', '#1c3f8c', '#38a0d8', '#fff4c0'], ['56K. ALL DAY.', 'Lightwire dial-up internet', '#10141c', '#2f9a5a', '#c8ffd0'],
  ['Y2K READY?', 'Millenn-Check for home and office', '#e8c020', '#e07818', '#241408'], ['BE KIND, REWIND', 'Late Reels Video, open till 2', '#6a1c6a', '#d83a7a', '#ffe8f4'],
  ['SURGE COLA', 'Louder than lunch', '#c02818', '#f0a020', '#ffffff'], ['CD x 12', 'Twelve discs for a penny', '#d8d4cc', '#90b0d0', '#1a2a4a'],
  ['YOUR DRONE. YOUR SKY.', 'Hoverline personal quads', '#183848', '#48a8b0', '#f0fff8'], ['ASK ADA', 'The assistant that never logs off', '#2a1c4c', '#8a5ad8', '#e8dcff'],
  ['CASH BY FRIDAY', 'Bad credit? Good. Call 555-0142', '#1c5a34', '#a0c040', '#fff8d0'], ['MEGABLOCK 3', 'In cinemas this summer', '#180808', '#b03018', '#ffd070'],
  ['HURT AT WORK?', 'Grubb & Vole, attorneys', '#e8e0c8', '#b83a2a', '#201810'], ['FLIPFONE S', 'Now with colour', '#b8c4cc', '#506880', '#101820'],
];
function drawAd(g: CanvasRenderingContext2D, n: number, x: number, y: number, w: number, h: number) {
  const [head, line, back, second, ink] = AD_COPY[n % AD_COPY.length];
  g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip();
  g.fillStyle = back; g.fillRect(x, y, w, h); g.fillStyle = second;
  if (n % 4 === 0) { g.beginPath(); g.arc(x + w * 0.85, y + h * 0.3, h * 0.55, 0, 7); g.fill(); }
  else if (n % 4 === 1) for (let i = 0; i < 9; i++) g.fillRect(x + i * 32, y + h * 0.62 - ((i * 37) % 50), 20, h);
  else if (n % 4 === 2) { g.beginPath(); for (let i = 0; i < 20; i++) { const r = i % 2 ? h * 0.35 : h * 0.62, a = (i / 20) * Math.PI * 2; g.lineTo(x + w * 0.78 + Math.cos(a) * r, y + h * 0.4 + Math.sin(a) * r); } g.fill(); }
  else { g.beginPath(); g.moveTo(x, y + h); g.lineTo(x + w * 0.55, y + h); g.lineTo(x + w, y); g.lineTo(x + w * 0.45, y); g.fill(); }
  g.fillStyle = back; g.globalAlpha = 0.72; g.fillRect(x, y + h * 0.7, w, h * 0.3); g.globalAlpha = 1;
  g.fillStyle = ink; g.textAlign = 'left'; g.textBaseline = 'middle';
  g.font = '900 40px "Arial Black", Arial, sans-serif'; g.fillText(head, x + 12, y + h * 0.4, w - 24); g.font = '700 17px Arial, sans-serif'; g.fillText(line, x + 12, y + h * 0.85, w - 24);
  g.restore();
}

/** Signs and adverts: their own texture, but the same fog, snapping and daylight as the city. */
function signMaterial(map: THREE.Texture): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3, uniforms: { ...uniforms, uMap: { value: map } },
    vertexShader: /* glsl */ `uniform vec2 uGrid; out vec2 vUv; out float vDist;
      void main() { vec4 mv = modelViewMatrix * vec4(position, 1.0); vUv = uv; vDist = length(mv.xyz); vec4 p = projectionMatrix * mv; if (p.w > 0.0) p.xy = floor(p.xy / p.w * uGrid + 0.5) / uGrid * p.w; gl_Position = p; }`,
    fragmentShader: /* glsl */ `uniform sampler2D uMap; uniform vec3 uAmbient; uniform vec3 uFog; uniform float uFogFar; in vec2 vUv; in float vDist; out vec4 frag;
      void main() { float f = clamp(vDist / uFogFar, 0.0, 1.0); frag = vec4(mix(texture(uMap, vUv).rgb * max(uAmbient, vec3(0.88, 0.84, 0.74)), uFog, f * f), 1.0); }`,
  });
}

/** All shop signs and adverts share one canvas and one draw call. */
function signs(city: City): THREE.Mesh {
  const shops = city.lots.filter(l => l.biz), COLS = 4, CW = 256, CH = 32, rows = Math.ceil(shops.length / COLS), cv = document.createElement('canvas');
  cv.width = COLS * CW; cv.height = THREE.MathUtils.ceilPowerOfTwo(rows * CH + Math.ceil(ADS / COLS) * CW / 2);
  const g = cv.getContext('2d')!, pos: number[] = [], uv: number[] = [], idx: number[] = [];
  g.textAlign = 'center'; g.textBaseline = 'middle';
  shops.forEach((l, i) => {
    const cx = (i % COLS) * CW, cy = Math.floor(i / COLS) * CH, f = lotFrame(l);
    g.fillStyle = ['#7d2f26', '#1f4d3b', '#23395d', '#8a5f17', '#45283c', '#26262a'][l.id % 6]; g.fillRect(cx, cy, CW, CH);
    g.fillStyle = '#f2e6c9'; g.font = '700 21px "Arial Narrow", Arial, sans-serif'; g.fillText(l.name.toUpperCase(), cx + CW / 2, cy + CH / 2 + 1, CW - 12);
    const w = Math.min(f.w - 0.8, 7), u0 = (f.w - w) / 2, n = pos.length / 3;
    for (const [u, y] of [[u0, 3.12], [u0 + w, 3.12], [u0 + w, 3.98], [u0, 3.98]]) { const [x, z] = f.at(u, -0.12); pos.push(x, y, z); }
    const s0 = cx / cv.width, s1 = (cx + CW) / cv.width, t0 = 1 - (cy + CH) / cv.height, t1 = 1 - cy / cv.height;
    uv.push(s0, t0, s1, t0, s1, t1, s0, t1); idx.push(n, n + 1, n + 2, n, n + 2, n + 3);
  });
  const AH = CW / 2, adY = rows * CH;
  for (let k = 0; k < ADS; k++) drawAd(g, k, (k % COLS) * CW, adY + Math.floor(k / COLS) * AH, CW, AH);
  for (const b of city.billboards) {
    const [nx, nz] = FACE[b.face], n = pos.length / 3, cx = (b.ad % COLS) * CW, cy = adY + Math.floor(b.ad / COLS) * AH;
    for (const [u, y] of [[-b.w / 2, b.y], [b.w / 2, b.y], [b.w / 2, b.y + b.h], [-b.w / 2, b.y + b.h]]) pos.push(b.x + nz * u + nx * 0.02, y, b.z - nx * u + nz * 0.02);
    const s0 = cx / cv.width, s1 = (cx + CW) / cv.width, t0 = 1 - (cy + AH) / cv.height, t1 = 1 - cy / cv.height;
    uv.push(s0, t0, s1, t0, s1, t1, s0, t1); idx.push(n, n + 1, n + 2, n, n + 2, n + 3);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); geo.setIndex(idx);
  const tex = new THREE.CanvasTexture(cv); tex.magFilter = THREE.NearestFilter; tex.minFilter = THREE.LinearMipmapLinearFilter;
  const mesh = new THREE.Mesh(geo, signMaterial(tex));
  mesh.frustumCulled = false;
  return mesh;
}

function lampPools(city: City): THREE.InstancedMesh {
  const lamps = city.props.filter(p => p.kind === 'lamp'), geo = new THREE.PlaneGeometry(11, 11).rotateX(-Math.PI / 2);
  const m = new THREE.InstancedMesh(geo, glowMaterial(), lamps.length), M = new THREE.Matrix4();
  lamps.forEach((p, i) => m.setMatrixAt(i, M.makeTranslation(p.x, CURB + 0.04, p.z)));
  m.frustumCulled = false; m.renderOrder = 2;
  return m;
}

/** Closed front doors of flats, one instanced draw. An open door swings inward and stops blocking. */
