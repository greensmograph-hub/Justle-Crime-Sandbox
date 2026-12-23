import * as THREE from 'three';
import { Rng } from '../core/rng';
import { ART, myGalleries } from '../sim/art';
import type { Game } from '../game/game';
import { lotFrame, lotOf } from '../world/city';
import { placeY, roomsOf } from '../world/interior';
import { MeshBuilder } from './mesh';
import { Shape } from './shape';

const LOOKS = 6, MOST = 4;
/** The pictures the player has bought, hung along the left wall of their gallery. One small instanced mesh for each look. */
export class ArtView {
  readonly group = new THREE.Group(); private looks: THREE.InstancedMesh[] = []; private M = new THREE.Matrix4(); private Q = new THREE.Quaternion(); private UP = new THREE.Vector3(0, 1, 0); private ONE = new THREE.Vector3(1, 1, 1); private P = new THREE.Vector3();
  constructor(mat: THREE.Material) {
    for (let n = 0; n < LOOKS; n++) {
      const m = new MeshBuilder(), a = new Shape(m, 0, 0, 0, 1, 0, 0, 1, 0.9, false, false), r = new Rng(311 + n * 17), tones = [0xc84a38, 0x2f5a98, 0xe0a020, 0x3a7a5a, 0x1e2026, 0xe8e0d0, 0x8a3a6a, 0x70a8c8];
      // A gilt or black frame, a ground colour, and a few flat shapes of our own on it. It faces +z.
      a.block(-0.42, -0.32, 0, 0.42, 0.32, 0.04, a.flat(n % 2 ? 0xc89a4c : 0x2c241e));
      a.face(-0.36, -0.26, 0.36, 0.26, 0.042, a.flat(r.pick(tones)));
      for (let i = 0; i < 4; i++) { const u = r.range(-0.34, 0.14), v = r.range(-0.24, 0.08); a.face(u, v, u + r.range(0.07, 0.2), v + r.range(0.04, 0.16), 0.044 + i * 0.001, a.flat(r.pick(tones))); }
      const mesh = new THREE.InstancedMesh(m.build(), mat, MOST * 2); mesh.frustumCulled = false; mesh.count = 0; this.looks.push(mesh); this.group.add(mesh);
    }
  }
  update(g: Game) {
    for (const i of this.looks) i.count = 0;
    for (const lot of myGalleries(g.sim).slice(0, MOST)) {
      const pieces = g.sim.state.x.art.halls[lot]?.pieces; if (!pieces?.length) continue;
      const f = lotFrame(g.city.lots[lotOf(lot)]), room = roomsOf(g.city, lot).find(r => r.kind === 'shop'), y = placeY(g.city, lot) + 1.65, step = room ? Math.min(1.4, (room.v1 - room.v0 - 1.6) / ART.walls) : 0, turn = Math.atan2(f.rx, f.rz);
      if (!room) continue;
      pieces.forEach((p, n) => {
        const mesh = this.looks[(p.title + p.artist) % LOOKS]; if (mesh.count >= MOST * 2) return;
        const [x, z] = f.at(room.u0 + 0.03, room.v0 + 0.8 + (n + 0.5) * step);
        mesh.setMatrixAt(mesh.count++, this.M.compose(this.P.set(x, y, z), this.Q.setFromAxisAngle(this.UP, turn), this.ONE));
      });
    }
    for (const i of this.looks) { i.visible = i.count > 0; if (i.visible) i.instanceMatrix.needsUpdate = true; }
  }
}
