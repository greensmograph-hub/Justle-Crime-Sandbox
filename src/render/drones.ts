import * as THREE from 'three';
import { MeshBuilder, type Paint } from './mesh';

export function droneMesh(mat: THREE.Material, police: boolean) {
  const m = new MeshBuilder(), body: Paint = { tex: 'white', color: police ? 0x24344e : 0xc8c8cc };
  m.box(-0.18, 0.32, -0.25, 0.18, 0.48, 0.25, body);
  for (const x of [-0.42, 0.42]) for (const z of [-0.42, 0.42]) { m.box(x - 0.03, 0.4, z - 0.03, x + 0.03, 0.52, z + 0.03, body); m.box(x - 0.22, 0.52, z - 0.03, x + 0.22, 0.54, z + 0.03, { tex: 'white', color: 0x3a3a3c }); }
  m.box(-0.06, 0.34, -0.29, 0.06, 0.42, -0.25, { tex: 'white', color: police ? 0xff3040 : 0x40c0ff, glow: 1 });
  const mesh = new THREE.Mesh(m.build(), mat); mesh.visible = false; return mesh;
}
