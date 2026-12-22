import * as THREE from 'three';
import { MeshBuilder, type Paint } from './mesh';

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
