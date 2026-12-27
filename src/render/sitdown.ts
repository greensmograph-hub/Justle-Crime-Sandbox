import * as THREE from 'three';
import type { Game } from '../game/game';
import { BENCH, TABLE, beside, tableOf } from '../game/sitdown';
import { HEAD, LONG, PLACES, longTableOf } from '../game/meeting';
import { MeshBuilder } from './mesh';
import * as M from './models';
import { Shape } from './shape';

/** The bosses' long table: chairs down both sides and one at the player's end. */
export class MeetingView {
  readonly mesh: THREE.Mesh; private key = 0;
  constructor(mat: THREE.Material) { this.mesh = new THREE.Mesh(new THREE.BufferGeometry(), mat); this.mesh.frustumCulled = false; this.mesh.visible = false; }
  update(g: Game) {
    const t = longTableOf(g), key = t ? t.x * 1000 + t.z : 0; this.mesh.visible = !!t; if (!t || key === this.key) return;
    this.key = key; const m = new MeshBuilder(), { w, d, h } = LONG, a = new Shape(m, t.x, t.y + 0.02, t.z, t.ux, t.uz, -t.uz, t.ux, 0.9), wood = a.tex('grain', 0x5a3822, 1), seat = 0x8a5a38;
    // x runs along the table from the player's end, z across it.
    M.table(a.at(-w / 2, 0, -d / 2), w, d, h, wood, wood, true);
    for (const [x, z] of PLACES) { const c = a.at(x, 0, z, z < 0 ? 0 : Math.PI).at(-0.21, 0, -0.21); M.woodChair(c, c.tex('grain', seat, 1)); }
    const c = a.at(HEAD[0], 0, 0, Math.PI / 2).at(-0.21, 0, -0.21); M.woodChair(c, c.tex('grain', seat, 1));
    for (const [x, z] of [[-1, -0.2], [0.2, 0.25], [1.2, -0.15]]) M.bottle(a, x, h, z, 0x7a4a1c);
    this.mesh.geometry.dispose(); this.mesh.geometry = m.build();
  }
}
/** The table two gangs talk across, with four chairs, or the park bench they share. One mesh, built when the table is laid. */
export class SitdownView {
  readonly mesh: THREE.Mesh; private key = 0;
  constructor(mat: THREE.Material) { this.mesh = new THREE.Mesh(new THREE.BufferGeometry(), mat); this.mesh.frustumCulled = false; this.mesh.visible = false; }
  update(g: Game) {
    const t = tableOf(g), key = t ? t.x * 1000 + t.z : 0; this.mesh.visible = !!t; if (!t || key === this.key) return;
    this.key = key; const m = new MeshBuilder(), { w, d, h, chair, apart } = TABLE, glow = t.outdoors ? 0.3 : 0.9;
    // x runs along the table and z from the boss toward the player.
    const o = beside(t, 0, 0), a = new Shape(m, o.x, t.y + 0.02, o.z, t.dz, -t.dx, t.dx, t.dz, glow), wood = a.tex('grain', 0x74492c, 1), dark = a.flat(0x26282c);
    if (t.outdoors) { M.bench(a.at(-BENCH.w / 2, 0, -BENCH.d / 2 + 0.08), BENCH.w, a.tex('grain', 0xa87848, 1.2), true); this.mesh.geometry.dispose(); this.mesh.geometry = m.build(); return; }
    M.table(a.at(-w / 2, 0, -d / 2), w, d, h, wood, wood, true);
    // Chairs are drawn from the back, facing z.
    for (const x of [-apart, apart]) for (const s of [-1, 1]) { const c = a.at(x, 0, s * chair, s < 0 ? 0 : Math.PI).at(-0.21, 0, -0.21); M.woodChair(c, c.tex('grain', 0x8a5a38, 1)); }
    // Something to drink, something to smoke, and a light.
    M.bottle(a, 0.12, h, -0.06, 0x7a4a1c); for (const [x, z] of [[apart - 0.05, -0.22], [-apart + 0.1, 0.24], [apart + 0.12, 0.2]]) a.lathe(x, z, [[0.03, h], [0.036, h + 0.09], [0.03, h + 0.088], [0.028, h + 0.03], [0, h + 0.03]], [a.flat(0xc8d4d8), a.flat(0xc8d4d8), a.flat(0xc8d4d8), a.flat(0xb87830)], 8);
    a.lathe(-0.02, 0.18, [[0.05, h], [0.07, h + 0.03], [0.055, h + 0.03], [0, h + 0.012]], a.flat(0x50606a), 9); a.tube(0.02, h + 0.03, 0.18, 0.08, h + 0.045, 0.2, 0.005, a.flat(0xf0ece0), 0.005, 4);
    a.lathe(-0.55, -0.12, [[0.06, h], [0.06, h + 0.03], [0.04, h + 0.04]], dark, 8); a.lathe(-0.55, -0.12, [[0.045, h + 0.04], [0.055, h + 0.1], [0.04, h + 0.17]], a.flat(0xffc860, 1), 8); a.lathe(-0.55, -0.12, [[0.05, h + 0.17], [0.03, h + 0.2], [0, h + 0.21]], dark, 8);
    this.mesh.geometry.dispose(); this.mesh.geometry = m.build();
  }
}
