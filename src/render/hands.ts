import * as THREE from 'three';
import { ITEMS } from '../sim/data';
import type { Held } from '../sim/sim';
import { MeshBuilder, type Paint } from './mesh';

/** What the player sees of themself: fists, a weapon, or the crate in their arms. */
export class HandsView {
  readonly group = new THREE.Group(); private kick = 0; private shown = ''; private mats: THREE.Material;
  constructor(mat: THREE.Material) { this.mats = mat; }
  strike() { this.kick = 1; }
  update(dt: number, held: Held | null, weapon: number, bob: number, hidden: boolean) {
    this.group.visible = !hidden;
    this.kick = Math.max(0, this.kick - dt * 5);
    const key = held ? `h${held.item ?? held.furn}` : `w${weapon}`;
    if (key !== this.shown) {
      this.shown = key; this.group.clear();
      const m = new MeshBuilder(), skin: Paint = { tex: 'white', color: 0xc89068 }, sleeve: Paint = { tex: 'cloth', color: 0x3a4a5c };
      if (held) { m.box(-0.22, -0.68, -1, 0.22, -0.4, -0.62, { tex: 'crate', color: held.item ? ITEMS[held.item!].color : 0xffffff }); for (const x of [-0.29, 0.22]) m.box(x, -0.6, -0.9, x + 0.07, -0.5, -0.66, skin); }
      else {
        m.box(0.23, -0.4, -0.66, 0.31, -0.31, -0.55, skin); m.box(0.225, -0.42, -0.55, 0.32, -0.32, -0.3, sleeve);
        if (weapon === 0) { m.box(-0.31, -0.42, -0.62, -0.23, -0.33, -0.51, skin); m.box(-0.32, -0.44, -0.51, -0.225, -0.34, -0.3, sleeve); }
        if (weapon === 1) m.box(0.245, -0.36, -0.64, 0.295, 0.22, -0.59, { tex: 'wood' });
        if (weapon === 2) { m.box(0.245, -0.3, -0.86, 0.295, -0.235, -0.58, { tex: 'white', color: 0x2c2e32 }); m.box(0.25, -0.38, -0.64, 0.29, -0.3, -0.58, { tex: 'white', color: 0x3a3026 }); }
      }
      const mesh = new THREE.Mesh(m.build(), this.mats); mesh.frustumCulled = false; this.group.add(mesh);
    }
    const k = this.kick;
    this.group.position.set(Math.sin(bob) * 0.012, Math.abs(Math.cos(bob)) * 0.012 + (weapon === 2 ? k * 0.03 : 0), weapon === 2 ? k * 0.08 : held ? 0 : -k * 0.25);
    this.group.rotation.x = weapon === 1 && !held ? -k * 0.9 : weapon === 2 ? k * 0.15 : 0;
  }
}
