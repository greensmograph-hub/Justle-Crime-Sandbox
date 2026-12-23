import * as THREE from 'three';
import { GANGS, FURN } from '../sim/data';
import { isBoss, known, onBoard, type File } from '../sim/nemesis';
import type { Sim } from '../sim/sim';
import { lotFrame, lotOf } from '../world/city';
import { placeY } from '../world/interior';
import { MeshBuilder } from './mesh';
import { lookFor } from './peopleLooks';
import { Shape } from './shape';

/** Where the cork starts and how far forward it stands on its feet. */
export const CORK = { low: 0.82, z: 0.225 };
/** Pin colours, matching each gang's in the interface. */
const PINS = [0xff4fa0, 0x18dcc0, 0xd6ee4a, 0xd2a070];
/** Everybody has the same face here as in the street. */
export const looksOf = (sim: Sim, f: File) => lookFor({ seed: sim.state.people[f.who].look, kind: 'goon', role: isBoss(sim, f) ? 'boss' : '', gang: f.gang, first: sim.state.people[f.who].first });
/** The photos on every corkboard the player has out: a column for each gang, the boss on top, and red string down to the rest. One mesh, built when something on it changes. */
export class BoardView {
  readonly mesh: THREE.Mesh; private key = '';
  constructor(mat: THREE.Material) { this.mesh = new THREE.Mesh(new THREE.BufferGeometry(), mat); this.mesh.frustumCulled = false; this.mesh.visible = false; }
  update(sim: Sim) {
    const boards = sim.state.furn.filter(f => f.kind === 'corkboard'); this.mesh.visible = boards.length > 0; if (!boards.length) return;
    const x = sim.state.x.nemesis, files = x.files.filter(f => onBoard(sim, f)), key = `${boards.map(f => `${f.id},${f.lot},${f.u.toFixed(2)},${f.v.toFixed(2)},${f.rot}`).join()}|${files.map(f => `${f.who}${known(sim, f, 'name') ? 'n' : ''}${isBoss(sim, f) ? 'b' : ''}${f.dead ? 'd' : ''}`).join()}|${x.mark}`;
    if (key === this.key) return; this.key = key; const m = new MeshBuilder(), { w, d, h } = FURN.corkboard;
    for (const f of boards) {
      const fr = lotFrame(sim.city.lots[lotOf(f.lot)]), at = (u: number, v: number) => { for (let i = 0; i < f.rot; i++) [u, v] = [-v, u]; return fr.at(f.u + u, f.v + v); }, [ox, oz] = at(-w / 2, d / 2), [xx, xz] = at(1 - w / 2, d / 2), [zx, zz] = at(-w / 2, d / 2 - 1);
      const a = new Shape(m, ox, placeY(sim.city, f.lot) + 0.02, oz, xx - ox, xz - oz, zx - ox, zz - oz, 0.95), string = a.flat(0xc22f2f, 0.3);
      GANGS.forEach((g, j) => {
        const mine = files.filter(q => q.gang === g), boss = mine.find(q => !q.dead && isBoss(sim, q)), rest = mine.filter(q => q !== boss).slice(0, 9), wide = (w - 0.14) / GANGS.length, mid = 0.07 + wide * (j + 0.5), top = h - 0.1;
        const photo = (who: (typeof mine)[number], cx: number, y1: number, pw: number, ph: number) => {
          const look = looksOf(sim, who), named = known(sim, who, 'name'), z = CORK.z, P = (x0: number, y0: number, x1: number, yy: number, k: number, c: number) => a.face(cx + x0 * pw, y1 - ph + y0 * ph, cx + x1 * pw, y1 - ph + yy * ph, z + 0.003 + k * 0.002, a.flat(c));
          P(-0.5, 0, 0.5, 1, 0, 0xefe8d6); P(-0.42, 0.2, 0.42, 0.94, 1, named ? 0x8a97a0 : 0x5c6468); P(-0.32, 0.2, 0.32, 0.4, 2, named ? look.topColor : 0x34383c); P(-0.22, 0.42, 0.22, 0.88, 2, named ? look.hair : 0x26282c); P(-0.17, 0.36, 0.17, 0.78, 3, named ? look.skin : 0x44484c); P(-0.3, 0.07, 0.3, 0.12, 1, 0x55504a);
          a.tube(cx, y1 - 0.004, z + 0.004, cx, y1 - 0.004, z + 0.022, 0.011, a.flat(PINS[j], 0.4), 0.009, 6, true);
          if (who.dead) for (const s of [-1, 1]) a.tube(cx - s * pw * 0.42, y1 - ph * 0.95, z + 0.014, cx + s * pw * 0.42, y1 - ph * 0.08, z + 0.014, 0.005, a.flat(0xd02020, 0.3), 0.005, 3);
          if (x.mark === who.who) for (const [x0, y0, x2, y2] of [[-1, -1, 1, -1], [1, -1, 1, 1], [1, 1, -1, 1], [-1, 1, -1, -1]]) a.tube(cx + x0 * pw * 0.56, y1 - ph / 2 + y0 * ph * 0.56, z + 0.012, cx + x2 * pw * 0.56, y1 - ph / 2 + y2 * ph * 0.56, z + 0.012, 0.006, string, 0.006, 4);
        };
        if (mine.length) a.face(mid - 0.12, h - 0.075, mid + 0.12, h - 0.045, CORK.z + 0.004, a.flat(PINS[j], 0.3)); else return;
        if (boss) photo(boss, mid, top, 0.15, 0.2);
        rest.forEach((q, i) => { const cx = mid + ((i % 3) - 1) * wide * 0.32, y = top - 0.27 - Math.floor(i / 3) * 0.24; if (boss && !q.dead) a.tube(mid, top - 0.005, CORK.z + 0.02, cx, y - 0.005, CORK.z + 0.02, 0.0025, string, 0.0025, 3); photo(q, cx, y, 0.105, 0.145); });
      });
    }
    this.mesh.geometry.dispose(); this.mesh.geometry = m.build();
  }
}
