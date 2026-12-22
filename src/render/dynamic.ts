import * as THREE from 'three';
import { FURN, ITEMS, type FurnKind } from '../sim/data';
import type { Crate, Furn, Held } from '../sim/sim';
import { lotFrame, lotOf, type City } from '../world/city';
import { placeY } from '../world/interior';
import { MeshBuilder, type Paint } from './mesh';

export interface Look { skin: number; hair: number; top: number; legs: number }
export interface Body { x: number; y: number; z: number; yaw: number; look: Look; walk: number; swing: number; down: number }

const SKIN = [0xf0c8a0, 0xd8a47c, 0xb07850, 0x8a5a3a, 0x6a4428], HAIR = [0x1c1814, 0x3a2618, 0x6a4a28, 0x8a8078, 0x2a2a30, 0x9a3a28];
const TOPS = [0x8a2f2a, 0x2f4a6a, 0x3f5a3a, 0xb8a060, 0x5a5a60, 0xc8c4b8, 0x6a3f5a, 0x2a2a2e, 0xc07038], LEGS = [0x2c3446, 0x3a3630, 0x1e1e22, 0x5a5648, 0x44546a];
export function lookFor(seed: number): Look {
  const n = (k: number, m: number) => Math.floor(Math.abs(Math.sin(seed * 12.9 + k * 78.2) * 43758.5) % m);
  return { skin: SKIN[n(1, SKIN.length)], hair: HAIR[n(2, HAIR.length)], top: TOPS[n(3, TOPS.length)], legs: LEGS[n(4, LEGS.length)] };
}

const MAX = 72;
type Part = 'torso' | 'head' | 'hair' | 'armL' | 'armR' | 'legL' | 'legR';
const JOINT: Record<Part, [number, number, number]> = { torso: [0, 0.82, 0], head: [0, 1.46, 0], hair: [0, 1.46, 0], armL: [-0.29, 1.42, 0], armR: [0.29, 1.42, 0], legL: [-0.12, 0.84, 0], legR: [0.12, 0.84, 0] };

/** Every person on screen, in seven draw calls. */
export class PeopleView {
  readonly group = new THREE.Group();
  private parts = {} as Record<Part, THREE.InstancedMesh>;
  constructor(mat: THREE.Material) {
    const geo = (f: (m: MeshBuilder) => void) => { const m = new MeshBuilder(); f(m); return m.build(); }, cloth: Paint = { tex: 'cloth', tint: 1 }, plain: Paint = { tex: 'white', tint: 1 };
    const G: Record<Part, THREE.BufferGeometry> = {
      torso: geo(m => m.box(-0.22, 0, -0.13, 0.22, 0.63, 0.13, cloth)),
      head: geo(m => m.box(-0.13, 0.02, -0.14, 0.13, 0.3, 0.13, plain, plain, { tex: 'face', tint: 1 })),
      hair: geo(m => { m.box(-0.145, 0.25, -0.15, 0.145, 0.36, 0.15, plain); m.box(-0.145, 0.1, 0.06, 0.145, 0.25, 0.15, plain); }),
      armL: geo(m => m.box(-0.07, -0.6, -0.08, 0.07, 0, 0.08, cloth)), armR: geo(m => m.box(-0.07, -0.6, -0.08, 0.07, 0, 0.08, cloth)),
      legL: geo(m => m.box(-0.09, -0.84, -0.1, 0.09, 0, 0.1, cloth)), legR: geo(m => m.box(-0.09, -0.84, -0.1, 0.09, 0, 0.1, cloth)),
    };
    for (const k of Object.keys(G) as Part[]) {
      const m = new THREE.InstancedMesh(G[k], mat, MAX);
      m.setColorAt(0, new THREE.Color()); m.frustumCulled = false; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.count = 0;
      this.parts[k] = m; this.group.add(m);
    }
  }
  private M = new THREE.Matrix4(); private B = new THREE.Matrix4(); private T = new THREE.Matrix4(); private C = new THREE.Color();
  update(list: Body[]) {
    const n = Math.min(list.length, MAX);
    for (let i = 0; i < n; i++) {
      const b = list[i], s = Math.sin(b.walk) * 0.65 * Math.min(1, b.swing);
      this.B.makeRotationY(b.yaw).setPosition(b.x, b.y + b.down * 0.15, b.z);
      if (b.down) this.B.multiply(this.T.makeRotationX((-Math.PI / 2) * b.down));
      const punch = b.swing > 1 ? -1.5 : 0;
      for (const k in this.parts) {
        const p = k as Part, j = JOINT[p], rot = p === 'legL' || p === 'armR' ? (p === 'armR' && punch ? punch : s) : p === 'legR' || p === 'armL' ? -s : 0;
        this.M.makeRotationX(rot).setPosition(j[0], j[1], j[2]).premultiply(this.B);
        const m = this.parts[p];
        m.setMatrixAt(i, this.M);
        m.setColorAt(i, this.C.setHex(p === 'head' ? b.look.skin : p === 'hair' ? b.look.hair : p[0] === 'l' ? b.look.legs : b.look.top));
      }
    }
    for (const k in this.parts) { const m = this.parts[k as Part]; m.count = n; m.instanceMatrix.needsUpdate = true; m.instanceColor!.needsUpdate = true; }
  }
}

export interface Pose { x: number; z: number; yaw: number; color: number }
export const CAR_COLORS = [0x8a2a22, 0x24405e, 0xc8c4b4, 0x2a2a2c, 0x4a6a4c, 0xb08a3a, 0x7a7c80, 0x5a3048];
export class CarView {
  readonly mesh: THREE.InstancedMesh;
  constructor(mat: THREE.Material) {
    const m = new MeshBuilder(), side: Paint = { tex: 'carSide', tint: 1 }, end: Paint = { tex: 'carFront', tint: 1 }, top: Paint = { tex: 'carTop', tint: 1 }, glass: Paint = { tex: 'white', color: 0x2c343c }, tyre: Paint = { tex: 'white', color: 0x18181a };
    m.box(-0.9, 0.32, -2.1, 0.9, 0.88, 2.1, side, top, end);
    m.box(-0.78, 0.88, -0.7, 0.78, 1.42, 1.45, glass, top, glass);
    for (const x of [-0.92, 0.72]) for (const z of [-1.65, 1.05]) m.box(x, 0, z, x + 0.2, 0.62, z + 0.62, tyre);
    for (const x of [-0.8, 0.5]) m.box(x, 0.6, 2.08, x + 0.3, 0.75, 2.13, { tex: 'white', color: 0xd03020, glow: 0.8 });
    this.mesh = new THREE.InstancedMesh(m.build(), mat, 130);
    this.mesh.setColorAt(0, new THREE.Color()); this.mesh.frustumCulled = false; this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  }
  private M = new THREE.Matrix4(); private C = new THREE.Color();
  update(list: Pose[], x: number, z: number, far: number) {
    let n = 0;
    for (const c of list) {
      if (n >= 130 || (c.x - x) ** 2 + (c.z - z) ** 2 > far * far) continue;
      this.mesh.setMatrixAt(n, this.M.makeRotationY(c.yaw).setPosition(c.x, 0, c.z)); this.mesh.setColorAt(n++, this.C.setHex(c.color));
    }
    this.mesh.count = n; this.mesh.instanceMatrix.needsUpdate = true; this.mesh.instanceColor!.needsUpdate = true;
  }
}

export function furniture(m: MeshBuilder, kind: FurnKind, box: (u0: number, y0: number, v0: number, u1: number, y1: number, v1: number, side: Paint, top?: Paint) => void, state: { growing: number; done: number }, glow = 0.95) {
  void m;
  const { w, d, h } = FURN[kind], W = w / 2, D = d / 2, wood: Paint = { tex: 'wood', glow }, steel: Paint = { tex: 'metal', glow }, flat = (color: number, g = glow): Paint => ({ tex: 'white', color, glow: g });
  switch (kind) {
    case 'planter':
      box(-W, 0, -D, W, 0.4, D, wood, flat(0x3a2a1c));
      if (state.growing || state.done) { const g = state.done ? 0.95 : 0.2 + 0.7 * state.growing; for (const u of [-0.36, 0, 0.36]) { box(u - 0.03, 0.4, -0.03, u + 0.03, 0.4 + g * 0.6, 0.03, flat(0x5a7a34)); box(u - 0.17 * g, 0.4 + g * 0.35, -0.2 * g, u + 0.17 * g, 0.4 + g, 0.2 * g, { tex: 'leaves', glow, color: state.done ? 0xe8ffc0 : 0xffffff }); } }
      break;
    case 'printer': case 'cutter': case 'laminator': {
      const lid = { printer: 0xc8c4b4, cutter: 0x9aa0a8, laminator: 0xb0a4c0 }[kind];
      box(-W, 0, -D, W, h * 0.68, D, steel); box(-W * 0.8, h * 0.68, -D * 0.8, W * 0.8, h, D * 0.5, flat(lid)); box(-0.1, h * 0.85, -D * 0.85, 0.1, h * 0.92, -D * 0.79, flat(state.growing ? 0x50ff70 : 0x803020, 1));
      if (state.done) box(-0.25, h * 0.68, -D * 0.98, 0.25, h * 0.68 + 0.07 * state.done, -D * 0.82, flat(0x86b078)); break;
    }
    case 'still': box(-W * 0.7, 0, -D * 0.7, W * 0.7, 0.35, D * 0.7, flat(state.growing ? 0xc05a2a : 0x3a3430)); box(-W * 0.8, 0.35, -D * 0.8, W * 0.8, 1.05, D * 0.8, flat(0xc07a48)); box(-0.12, 1.05, -0.12, 0.12, h, 0.12, flat(0xa86838)); box(0.12, h - 0.15, -0.05, W, h - 0.05, 0.05, flat(0xa86838)); box(W - 0.12, 0.3, -0.07, W, h - 0.15, 0.07, flat(0xa86838)); for (let i = 0; i < state.done; i++) box(-0.4 + i * 0.25, 0, -D, -0.2 + i * 0.25, 0.32, -D * 0.75, flat(0xe8e0b0)); break;
    case 'burner': box(-W, 0, -D, W, h, D, flat(0xc8c0a8)); for (let i = 0; i < 5; i++) { box(-W * 0.75, 0.3 + i * 0.17, -D - 0.02, W * 0.75, 0.36 + i * 0.17, -D, flat(0x4a4840)); box(W * 0.5, 0.37 + i * 0.17, -D - 0.02, W * 0.65, 0.4 + i * 0.17, -D, flat(state.growing ? 0xffb030 : 0x40a050, 1)); } break;
    case 'vaper': case 'bottler': case 'strip': case 'lab': {
      const y = 0.85; box(-W, y - 0.08, -D, W, y, D, wood); for (const u of [-W, W - 0.1]) for (const v of [-D, D - 0.1]) box(u, 0, v, u + 0.1, y - 0.08, v + 0.1, wood);
      const c = { vaper: 0x80c8c0, bottler: 0xc88a3a, strip: 0x8ab0e0, lab: 0x606a78 }[kind];
      box(-W * 0.8, y, 0, -W * 0.3, h, D * 0.8, steel); if (state.growing) box(-W * 0.65, h, D * 0.2, -W * 0.45, h + 0.05, D * 0.5, flat(0x50ff70, 1));
      for (let i = 0; i < 2 + state.done * 2; i++) box(W * 0.85 - 0.12 - (i % 4) * 0.16, y, -D * 0.6 + Math.floor(i / 4) * 0.2, W * 0.85 - (i % 4) * 0.16, y + 0.12, -D * 0.6 + 0.13 + Math.floor(i / 4) * 0.2, flat(i < 2 ? 0x8a8070 : c)); break;
    }
    case 'press': box(-W, 0, -D, W, 0.75, D, steel); box(-W * 0.7, 0.75, -D * 0.8, W * 0.4, 0.82, D * 0.5, flat(0xe8e4dc)); box(-W * 0.7, state.growing ? 0.84 : 1.02, -D * 0.8, W * 0.4, state.growing ? 0.92 : 1.1, D * 0.5, flat(0xc83a5a)); box(-0.25, 0.8, D * 0.5, 0, h, D * 0.75, steel); for (let i = 0; i < state.done; i++) box(W * 0.5, 0.75 + i * 0.1, -D * 0.6, W * 0.95, 0.83 + i * 0.1, D * 0.2, { tex: 'cloth', glow, color: [0xe05a7a, 0x3a3a44, 0xe8c040][i] }); break;
    case 'crucible': box(-W, 0, -D, W, 0.55, D, { tex: 'brick', glow }); box(-W * 0.6, 0.55, -D * 0.6, W * 0.6, h * 0.85, D * 0.6, flat(0x4a4440), flat(state.growing ? 0xffb030 : 0x2a2624, 1)); if (state.growing) box(-W * 0.6, 0.15, -D - 0.02, W * 0.6, 0.4, -D, flat(0xff7020, 1)); for (let i = 0; i < state.done; i++) box(-0.35 + i * 0.25, 0.55, -D, -0.15 + i * 0.25, 0.63, -D * 0.68, flat(0xf0c040, 1)); break;
    case 'lift': { // two posts, two arms, and the shell of a car while there is one to strip
      for (const u of [-W, W - 0.16]) box(u, 0, -0.12, u + 0.16, h, 0.12, flat(0xc8a020)); const y = 0.55;
      if (state.growing) { box(-W * 0.75, y, -D, W * 0.75, y + 0.45, D, { tex: 'carSide', glow, color: 0xa04a40 }); if (state.growing < 0.6) box(-W * 0.65, y + 0.45, -D * 0.4, W * 0.65, y + 0.9, D * 0.5, { tex: 'carTop', glow, color: 0xa04a40 }); }
      box(-W, y - 0.1, -0.5, W, y, -0.35, steel); box(-W, y - 0.1, 0.35, W, y, 0.5, steel); for (let i = 0; i < state.done; i++) box(-0.7 + i * 0.5, 0, -D, -0.3 + i * 0.5, 0.35, -D + 0.4, { tex: 'crate', glow, color: 0x909aa4 }); break;
    }
    case 'phonewall': box(-W, 0, -D, W, h, D, flat(0x2a2c32)); box(-W * 0.94, 0.2, -D - 0.02, W * 0.94, h - 0.08, -D, { tex: 'phoneGrid', glow: 1, color: state.growing ? 0xffffff : 0x505860 }); break;
    case 'rig': for (const y of [0.05, 0.65]) { box(-W, y, -D, W, y + 0.05, D, steel); box(-W * 0.92, y + 0.07, -D * 0.8, W * 0.92, y + 0.5, D * 0.8, { tex: 'gpus', glow: 1 }, flat(0x26282c)); } for (const u of [-W, W - 0.05]) box(u, 0, -D, u + 0.05, h, -D + 0.05, steel); box(-W, h - 0.05, -D, W, h, D, steel); break;
    case 'node': box(-W, 0, -D, W, h, D, flat(0x3a3440)); box(-W * 0.85, 0.12, -D - 0.02, W * 0.85, h - 0.12, -D, { tex: 'gpus', glow: 1, color: 0xc0a0ff, scale: 0.8 }); break;
    case 'cooler': box(-W, 0, -D, W, h, D, flat(0xd8dcdc)); box(-W * 0.8, 1.2, -D - 0.02, W * 0.8, h - 0.15, -D, { tex: 'metal', glow, color: 0x8a9498 }); box(W * 0.5, 0.95, -D - 0.02, W * 0.8, 1.08, -D, flat(0x60d0ff, 1)); break;
    case 'oven': box(-W, 0, -D, W, h, D, flat(0xd8d4c8), flat(0x2a2a2c)); box(-W * 0.75, 0.25, -D - 0.02, W * 0.75, 0.7, -D, flat(state.growing ? 0xffa040 : 0x26282c, 1)); if (state.done) box(-0.25, h, -0.2, 0.25, h + 0.1, 0.2, flat(0xa86a34)); break;
    case 'shelf': for (const y of [0.05, 0.6, 1.15, 1.7]) box(-W, y, -D, W, y + 0.06, D, steel); for (const u of [-W, W - 0.06]) for (const v of [-D, D - 0.06]) box(u, 0, v, u + 0.06, h, v + 0.06, steel); for (let i = 0; i < Math.min(9, state.done); i++) box(-W + 0.1 + (i % 3) * 0.48, 0.11 + Math.floor(i / 3) * 0.55, -0.2, -W + 0.5 + (i % 3) * 0.48, 0.45 + Math.floor(i / 3) * 0.55, 0.2, { tex: 'crate', glow }); break;
    case 'bed': box(-W, 0, -D, W, 0.45, D, wood, { tex: 'bed', glow }); box(-W, 0, D - 0.08, W, 0.95, D, wood); break;
    case 'table': box(-W, h - 0.08, -D, W, h, D, wood); for (const u of [-W, W - 0.1]) for (const v of [-D, D - 0.1]) box(u, 0, v, u + 0.1, h - 0.08, v + 0.1, wood); break;
    case 'sofa': box(-W, 0, -D, W, 0.42, D, { tex: 'cloth', color: 0x8a4a3a, glow }); box(-W, 0.42, D - 0.25, W, 0.85, D, { tex: 'cloth', color: 0x7a3f32, glow }); for (const u of [-W, W - 0.2]) box(u, 0.42, -D, u + 0.2, 0.62, D, { tex: 'cloth', color: 0x7a3f32, glow }); break;
    case 'lamp': box(-0.12, 0, -0.12, 0.12, 0.35, 0.12, flat(0x9a9aa0)); box(-0.09, 0.35, -0.09, 0.09, 1.1, 0.09, flat(0xff5a3a, 1)); box(-0.1, 1.1, -0.1, 0.1, h, 0.1, flat(0x9a9aa0)); break;
    case 'tv': box(-W, 0, -D, W, 0.4, D, wood); box(-W * 0.8, 0.4, -D * 0.9, W * 0.8, h, D * 0.8, flat(0x2c2c30)); box(-W * 0.65, 0.5, -D * 0.95, W * 0.65, h - 0.1, -D * 0.89, flat(0x7ab0d0, 1)); break;
    case 'camera': box(-0.04, 0, -0.04, 0.04, h - 0.2, 0.04, steel); box(-0.1, h - 0.2, -0.15, 0.1, h, 0.12, flat(0xd8d8dc)); box(-0.03, h - 0.13, -0.17, 0.03, h - 0.07, -0.15, flat(0xff3030, 1)); break;
    case 'server': box(-W, 0, -D, W, h, D, flat(0x24262a)); for (let y = 0.2; y < h - 0.1; y += 0.22) box(-W * 0.8, y, -D - 0.02, W * 0.8, y + 0.05, -D, flat(y % 0.44 > 0.22 ? 0x40d080 : 0x3a80d0, 1)); break;
  }
}

/** Placed furniture as one mesh, rebuilt only when a room changes. */
export class RoomView {
  readonly mesh: THREE.Mesh; private key = '';
  constructor(mat: THREE.Material) { this.mesh = new THREE.Mesh(new THREE.BufferGeometry(), mat); this.mesh.frustumCulled = false; }
  update(city: City, list: Furn[], stored: (lot: number) => number) {
    const key = list.map(f => `${f.id},${f.u.toFixed(2)},${f.v.toFixed(2)},${f.rot},${Math.ceil(f.left)},${f.done}${f.kind === 'shelf' ? Math.ceil(stored(f.lot) / 7) : ''}`).join('|');
    if (key === this.key) return;
    this.key = key;
    const m = new MeshBuilder();
    for (const f of list) {
      const fr = lotFrame(city.lots[lotOf(f.lot)]), y = placeY(city, f.lot) + 0.02, left = f.left ? 1 - f.left / FURN[f.kind].recipe!.hours : 0;
      furniture(m, f.kind, (u0, y0, v0, u1, y1, v1, side, top) => {
        const turn = (u: number, v: number) => { for (let i = 0; i < f.rot; i++) [u, v] = [-v, u]; return fr.at(f.u + u, f.v + v); };
        const [a, b] = turn(u0, v0), [c, d] = turn(u1, v1);
        m.box(Math.min(a, c), y + y0, Math.min(b, d), Math.max(a, c), y + y1, Math.max(b, d), side, top);
      }, { growing: f.left ? Math.max(0.05, left) : 0, done: f.kind === 'shelf' ? Math.ceil(stored(f.lot) / 7) : f.done });
    }
    this.mesh.geometry.dispose(); this.mesh.geometry = m.build();
  }
}
export const CRATE_HALF = 0.26;
export class CrateView {
  readonly mesh: THREE.InstancedMesh; private M = new THREE.Matrix4(); private C = new THREE.Color();
  constructor(mat: THREE.Material) {
    const m = new MeshBuilder(), h = CRATE_HALF; m.box(-h, 0, -h, h, h * 1.7, h, { tex: 'crate', tint: 1 });
    this.mesh = new THREE.InstancedMesh(m.build(), mat, 90); this.mesh.setColorAt(0, new THREE.Color()); this.mesh.frustumCulled = false;
  }
  update(list: Crate[]) {
    list.slice(0, 90).forEach((c, i) => { const s = c.furn ? 1.35 : 1; this.mesh.setMatrixAt(i, this.M.makeScale(s, s, s).setPosition(c.x, c.y, c.z)); this.mesh.setColorAt(i, this.C.setHex(c.furn ? 0xffffff : ITEMS[c.item!].color)); });
    this.mesh.count = Math.min(90, list.length); this.mesh.instanceMatrix.needsUpdate = true; this.mesh.instanceColor!.needsUpdate = true;
  }
}

/** What the player sees of themself: fists, a weapon, or the crate in their arms. */
export class HandsView {
  readonly group = new THREE.Group(); private kick = 0; private shown = ''; private mats: THREE.Material;
  constructor(mat: THREE.Material) { this.mats = mat; }
  strike() { this.kick = 1; }
  update(dt: number, held: Held | null, weapon: number, bob: number, hidden: boolean) {
    this.group.visible = !hidden;
    this.kick = Math.max(0, this.kick - dt * 5);
    const key = held ? `h${held.item ?? held.furn}` : `w${weapon}`;
    if (key !== this.shown) {
      this.shown = key; this.group.clear();
      const m = new MeshBuilder(), skin: Paint = { tex: 'white', color: 0xc89068 }, sleeve: Paint = { tex: 'cloth', color: 0x3a4a5c };
      if (held) { m.box(-0.22, -0.68, -1, 0.22, -0.4, -0.62, { tex: 'crate', color: held.item ? ITEMS[held.item!].color : 0xffffff }); for (const x of [-0.29, 0.22]) m.box(x, -0.6, -0.9, x + 0.07, -0.5, -0.66, skin); }
      else {
        m.box(0.23, -0.4, -0.66, 0.31, -0.31, -0.55, skin); m.box(0.225, -0.42, -0.55, 0.32, -0.32, -0.3, sleeve);
        if (weapon === 0) { m.box(-0.31, -0.42, -0.62, -0.23, -0.33, -0.51, skin); m.box(-0.32, -0.44, -0.51, -0.225, -0.34, -0.3, sleeve); }
        if (weapon === 1) m.box(0.245, -0.36, -0.64, 0.295, 0.22, -0.59, { tex: 'wood' });
        if (weapon === 2) { m.box(0.245, -0.3, -0.86, 0.295, -0.235, -0.58, { tex: 'white', color: 0x2c2e32 }); m.box(0.25, -0.38, -0.64, 0.29, -0.3, -0.58, { tex: 'white', color: 0x3a3026 }); }
      }
      const mesh = new THREE.Mesh(m.build(), this.mats); mesh.frustumCulled = false; this.group.add(mesh);
    }
    const k = this.kick;
    this.group.position.set(Math.sin(bob) * 0.012, Math.abs(Math.cos(bob)) * 0.012 + (weapon === 2 ? k * 0.03 : 0), weapon === 2 ? k * 0.08 : held ? 0 : -k * 0.25);
    this.group.rotation.x = weapon === 1 && !held ? -k * 0.9 : weapon === 2 ? k * 0.15 : 0;
  }
}
export function droneMesh(mat: THREE.Material, police: boolean) {
  const m = new MeshBuilder(), body: Paint = { tex: 'white', color: police ? 0x24344e : 0xc8c8cc };
  m.box(-0.18, 0.32, -0.25, 0.18, 0.48, 0.25, body);
  for (const x of [-0.42, 0.42]) for (const z of [-0.42, 0.42]) { m.box(x - 0.03, 0.4, z - 0.03, x + 0.03, 0.52, z + 0.03, body); m.box(x - 0.22, 0.52, z - 0.03, x + 0.22, 0.54, z + 0.03, { tex: 'white', color: 0x3a3a3c }); }
  m.box(-0.06, 0.34, -0.29, 0.06, 0.42, -0.25, { tex: 'white', color: police ? 0xff3040 : 0x40c0ff, glow: 1 });
  const mesh = new THREE.Mesh(m.build(), mat); mesh.visible = false; return mesh;
}
