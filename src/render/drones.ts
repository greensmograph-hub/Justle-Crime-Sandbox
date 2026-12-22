import * as THREE from 'three';
import { MeshBuilder } from './mesh';
import { disc } from './models';
import { Shape } from './shape';

/** A quadcopter about 1.2 m across, hovering 0.4 m over its own origin with its nose toward -z (about 420 triangles). */
export function droneMesh(mat: THREE.Material, police: boolean) {
  const m = new MeshBuilder(), a = new Shape(m, 0, 0, 0, -1, 0, 0, -1, 0.15, false, false), body = a.flat(police ? 0x2c4060 : 0xd4d6da), dark = a.flat(0x26282c), arm = a.flat(police ? 0x1c2a40 : 0x8a8e94);
  a.cushion(-0.15, 0.36, -0.26, 0.15, 0.5, 0.24, body, 0.07, 0.03); a.block(-0.11, 0.32, -0.2, 0.11, 0.37, 0.18, dark, undefined, 0.012);
  for (const x of [-1, 1]) for (const z of [-1, 1]) {
    const X = x * 0.42, Z = z * 0.42; a.tube(x * 0.1, 0.42, z * 0.16, X, 0.46, Z, 0.032, arm, 0.022, 6); a.lathe(X, Z, [[0.03, 0.4], [0.045, 0.42], [0.045, 0.5], [0.02, 0.52], [0, 0.55]], dark, 8);
    // Blades stopped mid spin, inside a thin guard.
    for (const k of [0.6, 0.6 + Math.PI]) { const c = Math.cos(k + x), s = Math.sin(k + x), p = a.flat(0x3a3c40); for (const e of [1, -1]) a.quad([X - s * 0.012 * e, 0.53, Z + c * 0.012 * e], [X + s * 0.012 * e, 0.53, Z - c * 0.012 * e], [X + c * 0.2 + s * 0.02 * e, 0.536, Z + s * 0.2 - c * 0.02 * e], [X + c * 0.2 - s * 0.02 * e, 0.536, Z + s * 0.2 + c * 0.02 * e], p); }
    a.lathe(X, Z, [[0.225, 0.5], [0.232, 0.52], [0.222, 0.52]], arm, 12); a.tube(x * 0.1, 0.34, z * 0.12, x * 0.17, 0.2, z * 0.14, 0.012, dark, 0.012, 4); a.face(X - 0.02, 0.44, X + 0.02, 0.47, Z + 0.047, a.flat(z > 0 ? (police ? 0xff3040 : 0x50ff90) : 0xffffff, 1));
  }
  for (const x of [-0.17, 0.17]) a.tube(x, 0.2, -0.2, x, 0.2, 0.2, 0.012, dark, 0.012, 5, true);
  a.block(-0.06, 0.25, 0.14, 0.06, 0.34, 0.25, dark, undefined, 0.02); disc(a, 0, 0.295, 0.252, 0.035, 0, 0.275, a.flat(police ? 0xff3040 : 0x40c0ff, 1), 9);
  if (police) for (const [x, c] of [[-0.1, 0xff3030], [0.02, 0x3060ff]]) a.block(x, 0.52, -0.05, x + 0.08, 0.56, 0.05, a.flat(c, 1), undefined, 0.01);
  const mesh = new THREE.Mesh(m.build(), mat); mesh.visible = false; return mesh;
}
