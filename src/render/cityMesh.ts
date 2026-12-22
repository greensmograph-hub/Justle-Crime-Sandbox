import * as THREE from 'three';
import { Rng } from '../core/rng';
import { CURB, FLOOR, GROUND_FLOOR, NX, NZ, ROAD_HALF, lotFrame, shopDepth, type City, type Lot } from '../world/city';
import type { Box, Colliders } from '../game/physics';
import { MeshBuilder, type Paint } from './mesh';
import { glowMaterial } from './psx';
import type { Layer } from './textures';

const FACADE: Record<string, [Layer, Layer][]> = {
  downtown: [['panel', 'tower'], ['panel', 'panelWin'], ['brick', 'brickWin']], oldtown: [['brick', 'brickWin'], ['brick', 'brickWin'], ['siding', 'sidingWin']],
  projects: [['panel', 'panelWin'], ['brick', 'brickWin'], ['panel', 'panelWin']], industrial: [['metal', 'metalWin'], ['brick', 'brickWin'], ['metal', 'metalWin']], rowhouse: [['siding', 'sidingWin'], ['brick', 'brickWin'], ['siding', 'sidingWin']],
};
const TINTS: Record<string, number[]> = {
  downtown: [0xd8d8dc, 0xc0b8a8, 0x9aa4b0], oldtown: [0xb86a50, 0xa8785c, 0xc8a078, 0x8a5a4c], projects: [0xc8b494, 0xb0a898, 0xa86c54],
  industrial: [0x8c9698, 0xa8765c, 0x7c8a78, 0xb0a088], rowhouse: [0xd8c8a0, 0x9cb0a4, 0xb87a68, 0xc8bcb0, 0x8c9cac],
};
const AWNING = [0xb0402e, 0x2f6b52, 0x2c4a78, 0xc78a2a, 0x6b3a5c];
const add = (a: readonly number[], b: readonly number[], k = 1): [number, number, number] => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];

export const DOOR_W = 1.2, DOOR_H = 2.3;
/** Counter and back-room positions, shared by the renderer, collision and interaction. */
export function shopLayout(l: Lot) {
  const f = lotFrame(l), D = shopDepth(l), at = (u: number, v: number) => { const [x, z] = f.at(u, v); return { x, z }; };
  return { clerk: at(f.w / 2, D - 1.1), counter: at(f.w / 2, D - 2.6), door: at(f.w / 2, 0), depth: D };
}

export function buildCity(city: City, material: THREE.Material, walls: Colliders): THREE.Group {
  const group = new THREE.Group(), rng = new Rng(city.seed + 77);
  const mesh = (b: MeshBuilder) => { const m = new THREE.Mesh(b.build(), material); m.matrixAutoUpdate = false; group.add(m); return m; };
  const X0 = city.roadX[0] - ROAD_HALF, X1 = city.roadX[NX] + ROAD_HALF, Z0 = city.roadZ[0] - ROAD_HALF, Z1 = city.roadZ[NZ] + ROAD_HALF;

  // Ground, water and sea wall.
  const ground = new MeshBuilder();
  const step = 24;
  for (let x = X0; x < X1; x += step) for (let z = Z0; z < Z1; z += step) {
    const w = Math.min(step, X1 - x), d = Math.min(step, Z1 - z);
    ground.quad([x, 0, z + d], [w, 0, 0], [0, 0, -d], w / 5, d / 5, { tex: 'asphalt', color: 0xc4c4c8 });
  }
  for (let x = X0 - 160; x < X1 + 160; x += 40) for (let z = Z0 - 160; z < Z1 + 160; z += 40)
    if (x < X0 || x + 40 > X1 || z < Z0 || z + 40 > Z1) ground.quad([x, -1.6, z + 40], [40, 0, 0], [0, 0, -40], 5, 5, { tex: 'water' });
  const wall: Paint = { tex: 'panel', scale: 3, color: 0xb0aca4 };
  for (const [a, b, c, d] of [[X0 - 1, Z0 - 1, X1 + 1, Z0], [X0 - 1, Z1, X1 + 1, Z1 + 1], [X0 - 1, Z0, X0, Z1], [X1, Z0, X1 + 1, Z1]]) {
    ground.box(a, -1.6, b, c, 1, d, wall); walls.add(a, b, c, d, 0, 1.6);
  }
  for (const [a, b] of city.edges) {
    const A = city.corners[a], B = city.corners[b], v = A.i === B.i, len = v ? B.z - A.z : B.x - A.x;
    for (let t = 9; t < len - 9; t += 7) {
      const x = v ? A.x - 0.08 : A.x + t, z = v ? A.z + t : A.z - 0.08, w = v ? 0.16 : 3, d = v ? 3 : 0.16;
      ground.quad([x, 0.02, z + d], [w, 0, 0], [0, 0, -d], 1, 1, { tex: 'line' });
    }
    for (const t of [6.2, len - 7.6]) for (let k = -4; k <= 4; k += 1.3) {
      const x = v ? A.x + k - 0.3 : A.x + t, z = v ? A.z + t : A.z + k - 0.3, w = v ? 0.6 : 1.5, d = v ? 1.5 : 0.6;
      ground.quad([x, 0.02, z + d], [w, 0, 0], [0, 0, -d], 1, 1, { tex: 'line', color: 0xd0d8e8 });
    }
  }
  const slab: Paint = { tex: 'sidewalk', scale: 3 };
  for (const a of city.alleys) ground.quad([a.x0, CURB, a.z1], [a.x1 - a.x0, 0, 0], [0, 0, a.z0 - a.z1], (a.x1 - a.x0) / 3, (a.z1 - a.z0) / 3, { tex: 'paving' });
  mesh(ground).frustumCulled = false;

  // One mesh per block, so off-screen blocks cost nothing.
  for (const b of city.blocks) {
    const m = new MeshBuilder(), kind = city.districts[b.district].kind;
    m.box(b.x0, 0, b.z0, b.x1, CURB, b.z1, slab);
    if (b.kind !== 'built') {
      const w = b.x1 - b.x0 - 5, d = b.z1 - b.z0 - 5;
      m.quad([b.x0 + 2.5, CURB + 0.02, b.z1 - 2.5], [w, 0, 0], [0, 0, -d], w / 4, d / 4, { tex: b.kind === 'park' ? 'grass' : 'asphalt' });
    }
    for (const l of city.lots) if (l.block === b.id) building(m, l, FACADE[kind][l.style], TINTS[kind], walls, rng);
    for (const p of city.props) if (p.x >= b.x0 && p.x <= b.x1 && p.z >= b.z0 && p.z <= b.z1) {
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
      else m.box(x - 0.16, y, z - 0.16, x + 0.16, 0.85, z + 0.16, { tex: 'white', color: 0xb8402c });
    }
    mesh(m);
  }

  group.add(signs(city), lampPools(city));
  return group;
}

function building(m: MeshBuilder, l: Lot, [plain, win]: [Layer, Layer], tints: number[], walls: Colliders, rng: Rng) {
  const f = lotFrame(l), color = tints[Math.floor(l.tint * tints.length)], G = GROUND_FLOOR, H = G + (l.floors - 1) * FLOOR, y = CURB;
  const P = (u: number, h: number, v: number): [number, number, number] => { const [x, z] = f.at(u, v); return [x, h, z]; };
  const R: [number, number, number] = [f.rx, 0, f.rz], N: [number, number, number] = [f.nx, 0, f.nz], up = (h: number): [number, number, number] => [0, h, 0];
  const S = (a: readonly number[], k: number): [number, number, number] => [a[0] * k, a[1] * k, a[2] * k];
  const shade = [0.76, 0.95, 0.7, 0.86][l.face], base: Paint = { tex: plain, color }, upper: Paint = { tex: win, color };
  const bays = Math.max(1, Math.round(f.w / 3.4)), sideBays = Math.max(1, Math.round(f.d / 3.4));

  // Upper floors, blank side walls and roof.
  if (l.floors > 1) {
    m.quad(P(0, G, 0), S(R, f.w), up(H - G), bays, l.floors - 1, upper, shade);
    m.quad(P(f.w, G, f.d), S(R, -f.w), up(H - G), bays, l.floors - 1, upper, shade * 0.85);
  }
  m.quad(P(0, 0, f.d), S(N, -f.d), up(H), sideBays, H / FLOOR, base, 0.74);
  m.quad(P(f.w, 0, 0), S(N, f.d), up(H), sideBays, H / FLOOR, base, 0.84);
  m.quad(P(f.w, 0, f.d), S(R, -f.w), up(G), bays, 1, base, 0.7);
  m.quad(P(0, H, 0), S(R, f.w), S(N, f.d), f.w / 4, f.d / 4, { tex: 'roof' }, 0.9);
  if (rng.chance(0.6)) { const [cx, cz] = f.at(f.w * rng.range(0.3, 0.7), f.d * 0.6), s = rng.range(0.9, 1.6); m.box(cx - s, H, cz - s, cx + s, H + s * 1.4, cz + s, { tex: 'metal', scale: 2 }); }

  const solid = (u0: number, v0: number, u1: number, v1: number, y0 = 0, y1 = H) => { const [a, b] = f.at(u0, v0), [c, d] = f.at(u1, v1); walls.add(a, b, c, d, y0, y1); };
  // Every ground floor is a real room, so walking in needs no loading. Shops are open; flats have a door.
  const flat = !l.biz;
  const D = shopDepth(l), t = 0.35, top = 2.9, glow = flat ? 0.7 : 0.95, inside: Paint = { tex: 'plaster', glow, color: [0xe8dcc0, 0xc8d8cc, 0xd8c0b8, 0xc4ccd8][l.id % 4] };
  const [a, b] = [t, f.w - t];
  m.quad(P(0, 0, 0), S(R, t), up(G), 0.2, 1, base, shade); m.quad(P(b, 0, 0), S(R, t), up(G), 0.2, 1, base, shade);
  m.quad(P(t, top, 0), S(R, b - a), up(G - top), bays, 0.2, base, shade);
  if (flat) {
    const c = f.w / 2, h = DOOR_H;
    for (const [u0, u1] of [[t, c - DOOR_W / 2], [c + DOOR_W / 2, b]]) {
      m.quad(P(u0, 0, 0), S(R, u1 - u0), up(top), Math.max(1, Math.round((u1 - u0) / 3)), 1, upper, shade);
      m.quad(P(u1, y, 0.12), S(R, u0 - u1), up(top - y), (u1 - u0) / 3, 1, inside, 0.85); solid(u0, 0, u1, 0.12);
    }
    m.quad(P(c - DOOR_W / 2, h, 0), S(R, DOOR_W), up(top - h), 0.4, 0.2, base, shade); m.quad(P(c + DOOR_W / 2, h, 0.12), S(R, -DOOR_W), up(top - h), 0.4, 0.2, inside, 0.85);
  }
  m.quad(P(a, y, 0), S(N, D), up(top - y), D / 3, 1, inside, 0.8);
  m.quad(P(b, y, D), S(N, -D), up(top - y), D / 3, 1, inside, 0.9);
  m.quad(P(a, y, D), S(R, b - a), up(top - y), (b - a) / 3, 1, flat || l.biz === 'home' || l.biz === 'bank' || l.biz === 'garage' ? inside : { tex: 'shelf', glow }, 0.95);
  m.quad(P(a, y + 0.02, 0), S(R, b - a), S(N, D), (b - a) / 3, D / 3, { tex: flat || l.biz === 'bar' || l.biz === 'home' ? 'wood' : 'tiles', glow: glow * 0.9 });
  m.quad(P(a, top, D), S(R, b - a), S(N, -D), 2, 2, inside, 0.6);
  if (!flat) m.quad(P(a, 2.75, -1.2), S(R, b - a), add(S(N, 1.2), up(0.35)), (b - a) / 2, 1, { tex: 'awning', color: AWNING[l.id % AWNING.length] }, 0.95);
  const box = (u0: number, v0: number, u1: number, v1: number, h: number, side: Paint, topP = side) => {
    const [x0, z0] = f.at(u0, v0), [x1, z1] = f.at(u1, v1);
    m.box(Math.min(x0, x1), y, Math.min(z0, z1), Math.max(x0, x1), y + h, Math.max(z0, z1), side, topP); solid(u0, v0, u1, v1, 0, y + h);
  };
  const wood: Paint = { tex: 'wood', glow, scale: 1.5 };
  if (!flat && l.biz !== 'home') {
    box(a + 1.3, D - 2.4, b, D - 1.8, 1.05, wood, { tex: 'white', color: 0x6a5648, glow });
    if (l.biz === 'bar' || l.biz === 'diner') for (let u = 2.4; u < f.w - 1; u += 1.4) box(u, D - 3.3, u + 0.4, D - 2.9, 0.7, { tex: 'white', color: 0x8a3a30, glow });
    else if (l.biz === 'laundry') for (let v = 0.8; v < D - 3; v += 1) box(a, v, a + 0.8, v + 0.9, 1, { tex: 'metal', glow, color: 0xffffff });
    else if (l.biz === 'corner' || l.biz === 'garden' || l.biz === 'video' || l.biz === 'phones') box(b - 0.7, 0.8, b, D - 3.2, 1.6, { tex: 'shelf', glow, scale: 1.6 });
  }
  solid(0, 0, a, D); solid(b, 0, f.w, D); solid(0, D, f.w, f.d);
}

/** All shop signs share one canvas and one draw call. */
function signs(city: City): THREE.Mesh {
  const shops = city.lots.filter(l => l.biz), COLS = 4, CW = 256, CH = 32, rows = Math.ceil(shops.length / COLS), cv = document.createElement('canvas');
  cv.width = COLS * CW; cv.height = THREE.MathUtils.ceilPowerOfTwo(rows * CH);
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
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); geo.setIndex(idx);
  const tex = new THREE.CanvasTexture(cv); tex.magFilter = THREE.NearestFilter; tex.minFilter = THREE.LinearMipmapLinearFilter;
  const mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: tex }));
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
export class Doors {
  readonly mesh: THREE.InstancedMesh; readonly open = new Set<number>();
  private slot = new Map<number, number>(); private boxes = new Map<number, Box>();
  constructor(private city: City, mat: THREE.Material, walls: Colliders) {
    const flats = city.lots.filter(l => !l.biz), m = new MeshBuilder();
    m.box(0, 0, 0, DOOR_W, DOOR_H - CURB, 0.08, { tex: 'door', tint: 1 });
    this.mesh = new THREE.InstancedMesh(m.build(), mat, flats.length); this.mesh.frustumCulled = false;
    flats.forEach((l, i) => {
      const f = lotFrame(l), [x0, z0] = f.at((f.w - DOOR_W) / 2, 0.02), [x1, z1] = f.at((f.w + DOOR_W) / 2, 0.12);
      this.boxes.set(l.id, walls.add(x0, z0, x1, z1, 0, DOOR_H)); this.slot.set(l.id, i);
      this.mesh.setColorAt(i, new THREE.Color([0xffffff, 0x9cc0b0, 0xd89080, 0x90a0c0][l.id % 4])); this.set(l.id, false);
    });
  }
  set(lot: number, open: boolean) {
    const l = this.city.lots[lot], f = lotFrame(l), i = this.slot.get(lot); if (i === undefined) return;
    const [x, z] = f.at((f.w + DOOR_W) / 2, 0.1);
    this.mesh.setMatrixAt(i, new THREE.Matrix4().makeRotationY([0, Math.PI, Math.PI / 2, -Math.PI / 2][l.face] + (open ? -Math.PI * 0.55 : 0)).setPosition(x, CURB, z));
    this.mesh.instanceMatrix.needsUpdate = true;
    this.boxes.get(lot)!.y1 = open ? -1 : DOOR_H;
    if (open) this.open.add(lot); else this.open.delete(lot);
  }
}
