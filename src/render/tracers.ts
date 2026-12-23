import * as THREE from 'three';
import type { Impact, Round } from '../game/ballistics';

const MOST = 96, AHEAD = new THREE.Vector3(0, 0, 1);

/** The streak behind each round in the air, and a spark or a red puff where one lands. */
export class TracerView {
  readonly group = new THREE.Group();
  private streaks: THREE.InstancedMesh; private sparks: THREE.InstancedMesh; private blood: THREE.InstancedMesh;
  private M = new THREE.Matrix4(); private Q = new THREE.Quaternion(); private P = new THREE.Vector3(); private S = new THREE.Vector3(); private D = new THREE.Vector3();
  constructor() {
    const box = new THREE.BoxGeometry(1, 1, 1), make = (color: number, n: number) => { const m = new THREE.InstancedMesh(box.clone(), new THREE.MeshBasicMaterial({ color }), n); m.count = 0; m.frustumCulled = false; this.group.add(m); return m; };
    this.streaks = make(0xffd890, MOST); this.sparks = make(0xfff0c0, MOST); this.blood = make(0x9a1c18, MOST);
  }
  private put(m: THREE.InstancedMesh, sx: number, sy: number, sz: number) { if (m.count < MOST) m.setMatrixAt(m.count++, this.M.compose(this.P, this.Q, this.S.set(sx, sy, sz))); }
  update(rounds: Round[], impacts: Impact[], eye: THREE.Vector3) {
    this.streaks.count = this.sparks.count = this.blood.count = 0;
    for (const r of rounds) {
      const v = Math.hypot(r.vx, r.vy, r.vz) || 1; this.D.set(r.vx / v, r.vy / v, r.vz / v); this.Q.setFromUnitVectors(AHEAD, this.D);
      const join = Math.max(0, 1 - r.far / 10), long = Math.min(2.4, Math.max(0.3, r.far));
      this.P.set(r.x + r.off[0] * join, r.y + r.off[1] * join, r.z + r.off[2] * join).addScaledVector(this.D, -long / 2);
      // Wide enough to stay a pixel across when it is far away.
      const wide = Math.max(0.014, this.P.distanceTo(eye) * 0.0022);
      this.put(this.streaks, wide, wide, long);
    }
    this.Q.identity();
    for (const s of impacts) { this.P.set(s.x, s.y, s.z); const k = 0.03 + s.t * (s.blood ? 0.9 : 0.5); this.put(s.blood ? this.blood : this.sparks, k, k, k); }
    for (const m of [this.streaks, this.sparks, this.blood]) { m.visible = m.count > 0; if (m.visible) m.instanceMatrix.needsUpdate = true; }
  }
}
