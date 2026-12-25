import * as THREE from 'three';
import { Rng } from '../core/rng';

/** Brown dust hanging in the air of a neglected room: specks that drift where they are while the player walks among them. */
const MOST = 420, BOX = [7, 3, 7] as const;
export class DustView {
  readonly points: THREE.Points; private home = new Float32Array(MOST * 3); private t = 0; private amount = 0;
  constructor() {
    const r = new Rng(4242), g = new THREE.BufferGeometry();
    for (let i = 0; i < MOST * 3; i++) this.home[i] = r.next() * BOX[i % 3];
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(MOST * 3), 3).setUsage(THREE.DynamicDrawUsage));
    this.points = new THREE.Points(g, new THREE.PointsMaterial({ color: 0x9a7c52, size: 0.014, transparent: true, depthWrite: false, fog: false }));
    this.points.frustumCulled = false; this.points.visible = false;
  }
  /** Returns how thick it is, 0 to 1, which also washes the picture brown. Accepts a boolean (full or off) or a 0..1 level. */
  update(eye: THREE.Vector3, on: boolean | number, dt: number) {
    this.t += dt;
    const want = typeof on === 'number' ? Math.max(0, Math.min(1, on)) : on ? 1 : 0;
    const step = dt * 2.5;
    this.amount = Math.max(0, Math.min(1, this.amount + Math.max(-step, Math.min(step, want - this.amount))));
    this.points.visible = this.amount > 0.005;
    if (!this.points.visible) { this.amount = 0; return 0; }
    const count = Math.max(24, Math.min(MOST, Math.round(MOST * (0.2 + 0.8 * this.amount))));
    this.points.geometry.setDrawRange(0, count);
    const at = this.points.geometry.getAttribute('position') as THREE.BufferAttribute, p = at.array as Float32Array, mid = [eye.x, eye.y - 0.2, eye.z];
    for (let i = 0; i < count; i++) for (let k = 0; k < 3; k++) {
      // Each speck stays where it is in the world, and comes round again on the far side once it is left behind.
      const q = this.home[i * 3 + k] + (k === 1 ? -0.025 : 0.04) * this.t + Math.sin(this.t * 0.6 + i * 1.7 + k * 2) * 0.09, from = mid[k] - BOX[k] / 2;
      p[i * 3 + k] = from + ((((q - from) % BOX[k]) + BOX[k]) % BOX[k]);
    }
    at.needsUpdate = true; (this.points.material as THREE.PointsMaterial).opacity = 0.65 * this.amount;
    return this.amount;
  }
}
