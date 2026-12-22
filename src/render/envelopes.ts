import * as THREE from 'three';
import { Rng } from '../core/rng';
import { envelopes, piles } from '../game/fronts';
import type { Game } from '../game/game';
import { MeshBuilder } from './mesh';
import { Shape } from './shape';

const MOST = 48;
/** Envelopes waiting to be picked up, and what is left of a shop that would not pay. Two small instanced meshes. */
export class EnvelopeView {
  readonly group = new THREE.Group(); private envelope: THREE.InstancedMesh; private pile: THREE.InstancedMesh; private M = new THREE.Matrix4(); private Q = new THREE.Quaternion(); private UP = new THREE.Vector3(0, 1, 0); private ONE = new THREE.Vector3(1, 1, 1); private P = new THREE.Vector3();
  constructor(mat: THREE.Material) {
    const make = (draw: (a: Shape) => void) => { const m = new MeshBuilder(); draw(new Shape(m, 0, 0, 0, 1, 0, 0, 1, 0.8, false, false)); const i = new THREE.InstancedMesh(m.build(), mat, MOST); i.frustumCulled = false; i.count = 0; this.group.add(i); return i; };
    // A fat brown envelope with the notes showing at the open end.
    this.envelope = make(a => {
      const paper = a.flat(0xf0cc90), fold = a.flat(0xb88c50), cash = a.flat(0x8ed47c);
      a.block(-0.13, 0, -0.075, 0.13, 0.026, 0.075, paper, paper, 0.008); a.block(0.1, 0.005, -0.06, 0.155, 0.021, 0.06, cash, cash, 0.003);
      for (const s of [-1, 1]) a.quad([-0.125, 0.0275, s * 0.07], [-0.02, 0.0275, 0.004 * s], [-0.02, 0.0275, -0.004 * s], [-0.125, 0.0275, s * 0.062], fold);
    });
    // Glass, splinters and torn boxes.
    this.pile = make(a => {
      const r = new Rng(77), tones = [0xcfe4ec, 0x9cc4d4, 0xa87a4c, 0x7a5634, 0xd8d0c0, 0xb84a38];
      for (let i = 0; i < 26; i++) {
        const t = r.next() * Math.PI * 2, d = Math.sqrt(r.next()) * 0.62, x = Math.cos(t) * d, z = Math.sin(t) * d, w = r.range(0.03, 0.12), k = r.next() * Math.PI, c = a.flat(r.pick(tones)), y = 0.004 + r.next() * 0.035;
        const p = (n: number, q: number) => [x + Math.cos(k + n) * w * q, y + (n > 2 ? r.next() * 0.03 : 0), z + Math.sin(k + n) * w * q];
        a.quad(p(4.7, 0.5), p(3.1, 1), p(1.5, 0.6), p(0, 1.1), c);
      }
      for (const [x, z, h] of [[0.18, -0.1, 0.16], [-0.26, 0.2, 0.1], [0.05, 0.34, 0.07]]) a.at(x, 0, z, x * 9).block(-h, 0, -h * 0.7, h, h * 0.9, h * 0.7, a.flat(0xa8845c), a.flat(0x8a6a46), 0.01, 0.03);
    });
  }
  private put(i: THREE.InstancedMesh, x: number, y: number, z: number, turn: number) { if (i.count < MOST) i.setMatrixAt(i.count++, this.M.compose(this.P.set(x, y, z), this.Q.setFromAxisAngle(this.UP, turn), this.ONE)); }
  update(g: Game) {
    this.envelope.count = this.pile.count = 0;
    // The more money, the taller the stack.
    for (const e of envelopes(g)) for (let k = 0; k < Math.min(5, 1 + Math.floor(e.n / 60)); k++) this.put(this.envelope, e.x, e.y + k * 0.028, e.z, e.yaw + Math.sin(e.lot * 7 + k * 2.4) * 0.5);
    for (const p of piles(g)) this.put(this.pile, p.x, p.y, p.z, p.turn);
    for (const i of [this.envelope, this.pile]) { i.visible = i.count > 0; if (i.visible) i.instanceMatrix.needsUpdate = true; }
  }
}
