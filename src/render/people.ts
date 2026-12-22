import * as THREE from 'three';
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
