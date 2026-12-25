import * as THREE from 'three';
import type { Marker } from '../game/markers';

/** Collect, hand over, meet, trouble, and the player's own mark. */
const MOST = 12, COLOR: Record<Marker['kind'], number> = { pickup: 0xffc53a, drop: 0x4fe08a, meet: 0x55a8ff, danger: 0xff4a3a, mark: 0xf4efe2, smash: 0xff7a1a };
/** A diamond with each face its own shade, so that it reads as solid without any light on it. */
function diamond(r: number) {
  const g = new THREE.OctahedronGeometry(r).scale(1, 1.45, 1), p = g.getAttribute('position'), shade = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) { const f = Math.floor(i / 3), x = p.getX(f * 3) + p.getX(f * 3 + 1) + p.getX(f * 3 + 2), y = p.getY(f * 3) + p.getY(f * 3 + 1) + p.getY(f * 3 + 2); shade.fill((y > 0 ? 1 : 0.6) * (x > 0 ? 1 : 0.78), i * 3, i * 3 + 3); }
  g.setAttribute('color', new THREE.BufferAttribute(shade, 3)); return g;
}
/** A four-sided arrow pointing down, shaded the same way, for one thing among others. */
function arrow(r: number) {
  const g = new THREE.ConeGeometry(r, r * 2.1, 4).rotateX(Math.PI).toNonIndexed(), p = g.getAttribute('position'), shade = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) { const f = Math.floor(i / 3), x = p.getX(f * 3) + p.getX(f * 3 + 1) + p.getX(f * 3 + 2), y = p.getY(f * 3) + p.getY(f * 3 + 1) + p.getY(f * 3 + 2); shade.fill((y > r ? 1 : 0.9) * (x > 0.01 ? 1 : 0.72), i * 3, i * 3 + 3); }
  g.setAttribute('color', new THREE.BufferAttribute(shade, 3)); return g;
}
/**
 * Bobbing, turning diamonds over the places a job sends the player. They are drawn over everything, so that a dead drop behind
 * a building can still be found, and grow with distance so that they can be picked out down the street.
 */
export class MarkerView {
  readonly group = new THREE.Group(); private edge: THREE.InstancedMesh; private face: THREE.InstancedMesh; private rim: THREE.InstancedMesh; private point: THREE.InstancedMesh; private o = new THREE.Object3D(); private tint = new THREE.Color();
  constructor() {
    // Transparent only so that both are drawn after the world.
    const make = (g: THREE.BufferGeometry, p: THREE.MeshBasicMaterialParameters, order: number) => { const m = new THREE.InstancedMesh(g, new THREE.MeshBasicMaterial({ ...p, depthTest: false, depthWrite: false, transparent: true, fog: false }), MOST); m.frustumCulled = false; m.renderOrder = order; m.count = 0; this.group.add(m); return m; };
    this.edge = make(diamond(0.28), { color: 0x14141a, side: THREE.BackSide }, 10); this.face = make(diamond(0.215), { vertexColors: true }, 11);
    this.rim = make(arrow(0.22), { color: 0x14141a, side: THREE.BackSide }, 10); this.point = make(arrow(0.165), { vertexColors: true }, 11);
  }
  update(list: Marker[], eye: THREE.Vector3) {
    // The nearest ones, painted from the far end so that a near one covers a far one.
    const t = performance.now() / 1000, far = (q: Marker) => Math.hypot(q.x - eye.x, q.z - eye.z), shown = [...list].sort((a, b) => far(a) - far(b)).slice(0, MOST).reverse();
    let gems = 0, arrows = 0;
    for (const q of shown) {
      const smash = q.kind === 'smash', k = Math.min(5, Math.max(1, far(q) / 11));
      // An arrow hops and throbs, so that it reads as "hit this" and not as somewhere to go.
      const hop = smash ? 0.25 + Math.abs(Math.sin(t * 5 + q.x + q.z)) * 0.14 : 0.3 + Math.sin(t * 3) * 0.06;
      this.o.position.set(q.x, q.y + k * hop, q.z); this.o.rotation.y = t * 1.6; this.o.scale.setScalar(smash ? k * (1 + 0.08 * Math.sin(t * 10)) : k); this.o.updateMatrix();
      const i = smash ? arrows++ : gems++, [edge, face] = smash ? [this.rim, this.point] : [this.edge, this.face];
      edge.setMatrixAt(i, this.o.matrix); face.setMatrixAt(i, this.o.matrix); face.setColorAt(i, this.tint.setHex(COLOR[q.kind]));
    }
    this.edge.count = this.face.count = gems; this.rim.count = this.point.count = arrows;
    for (const m of [this.edge, this.face, this.rim, this.point]) { m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; }
  }
}
