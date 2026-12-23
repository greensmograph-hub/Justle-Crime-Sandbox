import * as THREE from 'three';
import { bundles } from '../game/stash';
import type { Game } from '../game/game';
import { MeshBuilder } from './mesh';
import { Shape } from './shape';

const MOST = 4;
/** The holdall waiting at a pickup. One small instanced mesh. */
export class StashView {
  readonly mesh: THREE.InstancedMesh; private M = new THREE.Matrix4();
  constructor(mat: THREE.Material) {
    const m = new MeshBuilder(), a = new Shape(m, 0, 0, 0, 1, 0, 0, 1, 0.8, false, false), cloth = a.flat(0x35523a), trim = a.flat(0x1c241e), tag = a.flat(0xe8c070);
    a.block(-0.28, 0, -0.13, 0.28, 0.22, 0.13, cloth, cloth, 0.06);
    for (const x of [-0.12, 0.12]) a.block(x - 0.02, 0.215, -0.1, x + 0.02, 0.235, 0.1, trim, trim, 0.004);
    a.tube(-0.12, 0.235, 0, 0, 0.31, 0, 0.012, trim, 0.012, 5); a.tube(0, 0.31, 0, 0.12, 0.235, 0, 0.012, trim, 0.012, 5);
    a.block(0.281, 0.08, -0.04, 0.29, 0.15, 0.04, tag, tag, 0.003);
    this.mesh = new THREE.InstancedMesh(m.build(), mat, MOST); this.mesh.frustumCulled = false; this.mesh.count = 0;
  }
  update(g: Game) {
    const list = bundles(g).slice(0, MOST); list.forEach((q, i) => this.mesh.setMatrixAt(i, this.M.makeTranslation(q.x, q.y + 0.01, q.z)));
    this.mesh.count = list.length; this.mesh.instanceMatrix.needsUpdate = true;
  }
}
