import * as THREE from 'three';
import type { Marker } from '../game/markers';

/** Collect, hand over, meet, trouble, and the player's own mark. */
const MOST = 12, COLOR: Record<Marker['kind'], number> = { pickup: 0xffc53a, drop: 0x4fe08a, meet: 0x55a8ff, danger: 0xff4a3a, mark: 0xf4efe2 };
/** A diamond with each face its own shade, so that it reads as solid without any light on it. */
function diamond(r: number) {
  const g = new THREE.OctahedronGeometry(r).scale(1, 1.45, 1), p = g.getAttribute('position'), shade = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) { const f = Math.floor(i / 3), x = p.getX(f * 3) + p.getX(f * 3 + 1) + p.getX(f * 3 + 2), y = p.getY(f * 3) + p.getY(f * 3 + 1) + p.getY(f * 3 + 2); shade.fill((y > 0 ? 1 : 0.6) * (x > 0 ? 1 : 0.78), i * 3, i * 3 + 3); }
  g.setAttribute('color', new THREE.BufferAttribute(shade, 3)); return g;
}
/**
 * Bobbing, turning diamonds over the places a job sends the player. They are drawn over everything, so that a dead drop behind
 * a building can still be found, and grow with distance so that they can be picked out down the street.
 */
export class MarkerView {
  readonly group = new THREE.Group(); private edge: THREE.InstancedMesh; private face: THREE.InstancedMesh; private o = new THREE.Object3D(); private tint = new THREE.Color();
  constructor() {
    // Transparent only so that both are drawn after the world.
    const make = (g: THREE.BufferGeometry, p: THREE.MeshBasicMaterialParameters, order: number) => { const m = new THREE.InstancedMesh(g, new THREE.MeshBasicMaterial({ ...p, depthTest: false, depthWrite: false, transparent: true, fog: false }), MOST); m.frustumCulled = false; m.renderOrder = order; m.count = 0; this.group.add(m); return m; };
    this.edge = make(diamond(0.28), { color: 0x14141a, side: THREE.BackSide }, 10); this.face = make(diamond(0.215), { vertexColors: true }, 11);
  }
  update(list: Marker[], eye: THREE.Vector3) {
    // The nearest ones, painted from the far end so that a near one covers a far one.
    const t = performance.now() / 1000, far = (q: Marker) => Math.hypot(q.x - eye.x, q.z - eye.z), shown = [...list].sort((a, b) => far(a) - far(b)).slice(0, MOST).reverse();
    shown.forEach((q, i) => {
      const k = Math.min(5, Math.max(1, far(q) / 11));
      this.o.position.set(q.x, q.y + k * (0.3 + Math.sin(t * 3) * 0.06), q.z); this.o.rotation.y = t * 1.6; this.o.scale.setScalar(k); this.o.updateMatrix();
      this.edge.setMatrixAt(i, this.o.matrix); this.face.setMatrixAt(i, this.o.matrix); this.face.setColorAt(i, this.tint.setHex(COLOR[q.kind]));
    });
    for (const m of [this.edge, this.face]) { m.count = shown.length; m.instanceMatrix.needsUpdate = true; } if (this.face.instanceColor) this.face.instanceColor.needsUpdate = true;
  }
}
