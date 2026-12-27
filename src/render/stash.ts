import * as THREE from 'three';
import { goods, opened } from '../game/cartel';
import { bundles } from '../game/stash';
import type { Game } from '../game/game';
import { containerDoor } from '../sim/shipments';
import { CURB } from '../world/city';
import { MeshBuilder } from './mesh';
import { Shape } from './shape';

const MOST = 4;
/** The holdall waiting at a pickup. One small instanced mesh. */
export class StashView {
  readonly mesh: THREE.InstancedMesh; private M = new THREE.Matrix4();
  /** The open end of a container: the dark inside, and one door swung out. */
  private doors: THREE.InstancedMesh;
  constructor(mat: THREE.Material) {
    const m = new MeshBuilder(), a = new Shape(m, 0, 0, 0, 1, 0, 0, 1, 0.8, false, false), cloth = a.flat(0x35523a), trim = a.flat(0x1c241e), tag = a.flat(0xe8c070);
    a.block(-0.28, 0, -0.13, 0.28, 0.22, 0.13, cloth, cloth, 0.06);
    for (const x of [-0.12, 0.12]) a.block(x - 0.02, 0.215, -0.1, x + 0.02, 0.235, 0.1, trim, trim, 0.004);
    a.tube(-0.12, 0.235, 0, 0, 0.31, 0, 0.012, trim, 0.012, 5); a.tube(0, 0.31, 0, 0.12, 0.235, 0, 0.012, trim, 0.012, 5);
    a.block(0.281, 0.08, -0.04, 0.29, 0.15, 0.04, tag, tag, 0.003);
    this.mesh = new THREE.InstancedMesh(m.build(), mat, MOST); this.mesh.frustumCulled = false; this.mesh.count = 0;
    const d = new MeshBuilder(), b = new Shape(d, 0, 0, 0, 1, 0, 0, 1, 0.8, false, false), dark = b.flat(0x101214), steel = b.flat(0x6a6e72);
    b.block(0, 0.14, 0, 1.08, 2.4, 0.02, dark, dark, 0.004); b.block(1.1, 0.14, 0, 1.16, 2.4, 1.05, steel, steel, 0.01);
    this.doors = new THREE.InstancedMesh(d.build(), mat, MOST); this.doors.frustumCulled = false; this.doors.count = 0; this.mesh.add(this.doors);
  }
  update(g: Game) {
    const list = [...bundles(g), ...goods(g)].slice(0, MOST); list.forEach((q, i) => this.mesh.setMatrixAt(i, this.M.makeTranslation(q.x, q.y + 0.01, q.z)));
    this.mesh.count = list.length; this.mesh.instanceMatrix.needsUpdate = true;
    // The spot is 0.55 m out from the doors, and the box's end faces it.
    const open = opened(g).slice(0, MOST);
    open.forEach((q, i) => {
      const p = g.city.props.find(p => p.kind === 'container' && Math.hypot(p.x - q.spot.x, p.z - q.spot.z) < 4), at = p ? containerDoor(p, 3.08) : q.spot, yaw = p ? Math.atan2(q.spot.x - p.x, q.spot.z - p.z) : 0;
      this.doors.setMatrixAt(i, this.M.makeRotationY(yaw).setPosition(at.x, CURB, at.z));
    });
    this.doors.count = open.length; this.doors.instanceMatrix.needsUpdate = true;
  }
}
