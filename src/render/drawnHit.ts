/**
 * Where a short line first meets what is actually drawn. Collision boxes are too rough for a bullet hole: windows sit back from them,
 * and a slanted front stands well inside its box. Only still meshes that were built in world space are looked at.
 */
import * as THREE from 'three';

export interface Hit { point: THREE.Vector3; normal: THREE.Vector3 }
const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), at = new THREE.Vector3(), ray = new THREE.Ray(), ball = new THREE.Sphere();

export function drawnHit(roots: THREE.Object3D[], from: THREE.Vector3, dir: THREE.Vector3, len: number): Hit | null {
  ray.set(from, dir); ball.center.copy(from).addScaledVector(dir, len / 2); ball.radius = len / 2;
  const lo = [0, 1, 2].map(i => Math.min(from.getComponent(i), from.getComponent(i) + dir.getComponent(i) * len)), hi = [0, 1, 2].map(i => Math.max(from.getComponent(i), from.getComponent(i) + dir.getComponent(i) * len));
  let best = len, found: Hit | null = null;
  const look = (o: THREE.Object3D) => {
    const m = o as THREE.Mesh, g = m.geometry, mat = m.material as THREE.Material;
    if (!m.isMesh || (m as unknown as THREE.InstancedMesh).isInstancedMesh || (g as THREE.InstancedBufferGeometry).isInstancedBufferGeometry || mat.transparent || !m.matrixWorld.equals(IDENTITY)) return;
    const pos = g.getAttribute('position') as THREE.BufferAttribute | undefined, index = g.index; if (!pos || !index) return;
    if (!g.boundingSphere) g.computeBoundingSphere(); if (!g.boundingSphere!.intersectsSphere(ball)) return;
    const p = pos.array, ix = index.array, s = pos.itemSize;
    // Most triangles are nowhere near, and are dropped on the box round the line before any real sums.
    for (let i = 0; i < ix.length; i += 3) {
      const i0 = ix[i] * s, i1 = ix[i + 1] * s, i2 = ix[i + 2] * s;
      let out = false;
      for (let k = 0; k < 3 && !out; k++) { const u = p[i0 + k], v = p[i1 + k], w = p[i2 + k]; out = (u < lo[k] && v < lo[k] && w < lo[k]) || (u > hi[k] && v > hi[k] && w > hi[k]); }
      if (out) continue;
      a.set(p[i0], p[i0 + 1], p[i0 + 2]); b.set(p[i1], p[i1 + 1], p[i1 + 2]); c.set(p[i2], p[i2 + 1], p[i2 + 2]);
      if (!ray.intersectTriangle(a, b, c, false, at)) continue;
      const d = at.distanceTo(from); if (d >= best) continue;
      best = d; const n = new THREE.Vector3().subVectors(b, a).cross(c.clone().sub(a)).normalize(); if (n.dot(dir) > 0) n.negate();
      found = { point: at.clone(), normal: n };
    }
  };
  for (const r of roots) r.traverseVisible(look);
  return found;
}
const IDENTITY = new THREE.Matrix4();
