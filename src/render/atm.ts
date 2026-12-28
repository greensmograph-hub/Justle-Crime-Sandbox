import * as THREE from 'three';
import type { Game } from '../game/game';
import { stageOf } from '../sim/breaking';
import { outOfOrder } from '../sim/atm';
import { CURB } from '../world/city';
import { OUTWARD } from '../world/atms';
import { MeshBuilder } from './mesh';
import { Shape } from './shape';

const MOST = 12;
/** What shows over a cash machine that has been hit or robbed. The machine itself is part of the street, see street.ts. */
export class AtmView {
  readonly group = new THREE.Group(); private cracked: THREE.InstancedMesh; private open: THREE.InstancedMesh; private M = new THREE.Matrix4(); private Q = new THREE.Quaternion(); private UP = new THREE.Vector3(0, 1, 0); private ONE = new THREE.Vector3(1, 1, 1); private P = new THREE.Vector3();
  constructor(mat: THREE.Material) {
    // Drawn where the machine stands, z out into the street. Its front is at 0.11.
    const make = (draw: (a: Shape) => void) => { const m = new MeshBuilder(); draw(new Shape(m, 0, 0, 0, 1, 0, 0, 1, 0.8, false, false)); const i = new THREE.InstancedMesh(m.build(), mat, MOST); i.frustumCulled = false; i.count = 0; this.group.add(i); return i; };
    this.cracked = make(a => {
      const ink = a.flat(0xe8f4f0, 1), line = (x0: number, y0: number, x1: number, y1: number) => a.quad([x0, y0, 0.121], [x0 + 0.014, y0, 0.121], [x1 + 0.014, y1, 0.121], [x1, y1, 0.121], ink);
      line(-0.02, 1.33, -0.17, 1.47); line(-0.02, 1.33, 0.16, 1.45); line(-0.02, 1.33, 0.08, 1.2); line(-0.02, 1.33, -0.14, 1.23);
    });
    this.open = make(a => {
      const black = a.flat(0x0c0e10, 0.5), steel = a.tex('steel', 0x8a9098, 1), cash = a.flat(0x8ed47c);
      a.face(-0.2, 1.18, 0.2, 1.5, 0.125, black); a.face(-0.25, 0.18, 0.25, 0.64, 0.115, black);
      // The cash door hangs off one hinge.
      a.quad([0.04, 0.04, 0.36], [0.46, 0.16, 0.24], [0.4, 0.58, 0.16], [-0.02, 0.46, 0.28], steel);
      for (const [x, z] of [[-0.2, 0.34], [0.02, 0.48], [-0.32, 0.52], [0.24, 0.55]]) a.box(x, 0, z, x + 0.15, 0.008, z + 0.07, cash);
    });
  }
  private put(i: THREE.InstancedMesh, x: number, z: number, turn: number) { if (i.count < MOST) i.setMatrixAt(i.count++, this.M.compose(this.P.set(x, CURB, z), this.Q.setFromAxisAngle(this.UP, turn), this.ONE)); }
  update(g: Game) {
    this.cracked.count = this.open.count = 0;
    for (const a of g.city.atms ?? []) {
      const [nx, nz] = OUTWARD[a.face], turn = Math.atan2(nx, nz);
      if (outOfOrder(g.sim, a.lot)) this.put(this.open, a.x, a.z, turn); else if (stageOf(g.sim, 'atm', a.lot, 0) === 1) this.put(this.cracked, a.x, a.z, turn);
    }
    for (const i of [this.cracked, this.open]) { i.visible = i.count > 0; if (i.visible) i.instanceMatrix.needsUpdate = true; }
  }
}
