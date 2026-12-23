import * as THREE from 'three';
import { POSTER, faceOf, posterAt, posterable, stageUp, standAt } from '../game/politics';
import { rallyAt, running, wards, type Politician } from '../sim/politics';
import type { Sim } from '../sim/sim';
import { CURB, lotFrame, type Lot } from '../world/city';
import { MeshBuilder } from './mesh';
import { Shape } from './shape';

/** Campaign colours and skin tones, picked from the candidate's own number so every poster of one person matches. */
export const INKS = [0xb8323a, 0x2f5aa8, 0x2f7d54, 0x7a3f96, 0xc8762a, 0x1f7f8c], SKIN = [0xe8b896, 0xc68a62, 0x8a5a3c, 0x5c3a28], HAIR = [0x2a201c, 0x5a3a22, 0x8a8a88, 0xb08a4a];
export const pick = (list: number[], look: number, by: number) => list[Math.floor(look / by) % list.length];
/** How far posters are drawn, and how far the player goes before they are worked out again. */
const FAR = 85, STEP = 12;

/** One poster, w by h, facing +z: a border, a face, and two bars where the slogan goes (24 triangles). */
export function poster(a: Shape, x: number, y: number, z: number, w: number, h: number, who: Politician) {
  const ink = a.flat(pick(INKS, who.look, 1)), paper = a.flat(0xf0ead8), skin = a.flat(pick(SKIN, who.look, 7)), hair = a.flat(pick(HAIR, who.look, 31)), P = (x0: number, y0: number, x1: number, y1: number, k: number, p: typeof ink) => a.face(x + x0 * w, y + y0 * h, x + x1 * w, y + y1 * h, z + k * 0.004, p);
  P(0, 0, 1, 1, 0, paper); P(0.05, 0.36, 0.95, 0.96, 1, ink); P(0.2, 0.36, 0.8, 0.5, 2, a.flat(0x24262c)); P(0.43, 0.42, 0.57, 0.56, 3, skin); P(0.32, 0.54, 0.68, 0.9, 2, hair); P(0.35, 0.52, 0.65, 0.82, 3, skin);
  P(0.41, 0.68, 0.46, 0.71, 4, hair); P(0.54, 0.68, 0.59, 0.71, 4, hair); P(0.43, 0.58, 0.57, 0.605, 4, a.flat(0x9a3a34)); P(0.05, 0.19, 0.95, 0.31, 1, ink); P(0.18, 0.07, 0.82, 0.13, 1, a.flat(0x24262c));
}
const frameOf = (m: MeshBuilder, l: Lot, x: number, z: number) => { const f = lotFrame(l); return new Shape(m, x, CURB, z, f.rx, f.rz, -f.nx, -f.nz, 0); };

/** Posters on walls and the boards beside candidates, in one draw call that is only rebuilt when something changes. */
export class CampaignView {
  readonly mesh: THREE.Mesh; triangles = 0; private key = '';
  constructor(mat: THREE.Material) { this.mesh = new THREE.Mesh(new THREE.BufferGeometry(), mat); this.mesh.frustumCulled = false; }
  update(sim: Sim, eye: { x: number; z: number }) {
    const all = sim.state.x.politics.wards, live = running(sim) && all.length > 0; this.mesh.visible = live; if (!live) return;
    const key = `${Math.round(eye.x / STEP)},${Math.round(eye.z / STEP)}|${all.map((w, d) => `${w.back}:${w.posters.length}:${w.field[0].look}:${stageUp(sim, d)}`).join()}`; if (key === this.key) return; this.key = key;
    const m = new MeshBuilder(), near = (x: number, z: number) => Math.hypot(x - eye.x, z - eye.z) < FAR;
    wards(sim).forEach((w, d) => {
      const who = faceOf(sim, d); if (!who) return;
      for (const id of w.posters) { const l = sim.city.lots[id]; if (!posterable(l)) continue; const q = posterAt(l); if (near(q.x, q.z)) poster(frameOf(m, l, q.x, q.z), -POSTER.w / 2, POSTER.y, 0.02, POSTER.w, POSTER.h, who); }
      if (!stageUp(sim, d)) return; const l = rallyAt(sim, d), q = standAt(l); if (!near(q.x, q.z)) return;
      // A lectern, a loudspeaker on a stand, and a tall board behind the candidate.
      const a = frameOf(m, l, q.x, q.z), wood = a.tex('grain', 0x7a4a30, 1), dark = a.flat(0x26262a), f = lotFrame(l), side = f.w > 5 ? 0.62 : 0.5; a.block(-side - 0.55, 0, -0.2, -side - 0.05, 1.02, 0.18, wood, undefined, 0.02); poster(a, -side - 0.5, 0.3, 0.2, 0.4, 0.56, who);
      a.tube(side, 0, 0, side, 1.5, 0, 0.025, dark, 0.025, 6); a.block(side - 0.2, 1.5, -0.16, side + 0.2, 2.1, 0.16, dark, undefined, 0.02); poster(a, -0.6, 2.15, -0.5, 1.2, 1.1, who);
    });
    this.triangles = m.triangles; this.mesh.geometry.dispose(); this.mesh.geometry = m.build();
  }
}
