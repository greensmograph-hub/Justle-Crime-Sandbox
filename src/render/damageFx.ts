import * as THREE from 'three';
import { bySpot, flicker, hurtNear, lampSeed, leaksNear } from '../game/damageFx';
import type { Game } from '../game/game';
import { hurtIn } from '../sim/repairs';
import { floorY } from '../world/interior';
import type { CeilingLamp } from './light';

/**
 * The moving parts of damage: lamps that stutter and hang, live wires swinging from the fuse box, rubbish afloat in a
 * flooded cellar and rings where drops land. All of it is one pool of little boxes and one draw call, and none of it is
 * there at all away from damage.
 */
const MOST = 220;
export class DamageView {
  readonly mesh: THREE.InstancedMesh; private n = 0; private t = 0;
  /** Whether the building being looked at has no power. Set by `lamps`, which runs first each frame. */
  private out = false;
  private M = new THREE.Matrix4(); private C = new THREE.Color(); private Q = new THREE.Quaternion(); private P = new THREE.Vector3(); private S = new THREE.Vector3(); private D = new THREE.Vector3(); private X = new THREE.Vector3(1, 0, 0);
  constructor() {
    this.mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ fog: false }), MOST);
    this.mesh.setColorAt(0, this.C); this.mesh.count = 0; this.mesh.visible = false; this.mesh.frustumCulled = false;
  }
  /** A box centred at a point, its long side turned from the x axis to (dx, dy, dz). */
  private box(x: number, y: number, z: number, long: number, high: number, wide: number, color: number, dx = 1, dy = 0, dz = 0) {
    if (this.n >= MOST) return;
    const l = Math.hypot(dx, dy, dz) || 1;
    this.mesh.setMatrixAt(this.n, this.M.compose(this.P.set(x, y, z), this.Q.setFromUnitVectors(this.X, this.D.set(dx / l, dy / l, dz / l)), this.S.set(long, high, wide)));
    this.mesh.setColorAt(this.n++, this.C.setHex(color));
  }
  /** A thin rod from one point to another. */
  private rod(a: { x: number; y: number; z: number }, b: { x: number; y: number; z: number }, thick: number, color: number) {
    const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z;
    this.box((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2, Math.hypot(dx, dy, dz), thick, thick, color, dx, dy, dz);
  }
  /** A ring spreading on water, `k` from 0 to 1 of its life. */
  private ring(x: number, y: number, z: number, k: number) {
    if (k > 0.8) return;
    const r = 0.03 + k * 0.3, side = r * 0.77, color = k < 0.35 ? 0x9ab8c4 : k < 0.6 ? 0x6c8894 : 0x4c626c;
    for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; this.box(x + Math.cos(a) * r, y, z + Math.sin(a) * r, side, 0.003, 0.01, color, -Math.sin(a), 0, Math.cos(a)); }
  }

  update(g: Game, dt: number) {
    this.t += dt; this.n = 0;
    const t = this.t, lit = g.interiors.lit;
    for (const q of lit?.busted ?? []) {
      if (Math.hypot(q.x - g.player.x, q.z - g.player.z) > 14 || Math.abs(q.y - 2 - g.player.y) > 2.5) continue;
      const seed = lampSeed(q), dead = this.out, on = flicker(seed, t, dead), glow = on > 0.5 ? 0xfff6dc : on > 0 ? 0x8a8068 : 0x2c2a24;
      if (dead && seed > 0.7) {
        // Come down at one end, and still swinging a little on its wire.
        const sway = Math.sin(t * 1.7 + seed * 20) * 0.09, top = { x: q.x - 0.3, y: q.y - 0.02, z: q.z }, end = { x: q.x + 0.28 + sway * 0.4, y: q.y - 0.52, z: q.z + sway };
        this.rod(top, end, 0.07, 0x4c5054); this.rod({ x: top.x, y: top.y - 0.05, z: top.z }, { x: end.x, y: end.y - 0.04, z: end.z }, 0.035, glow);
        this.rod({ x: q.x + 0.3, y: q.y, z: q.z }, end, 0.008, 0x14120f);
      } else if (on > 0) this.box(q.x, q.y - 0.006, q.z, 0.4, 0.008, 0.4, glow);
    }
    for (const { lot, s, kind, state, key, done } of hurtNear(g)) {
      const at = (a: number, h: number, out: number) => bySpot(g, lot, s, a, h, out);
      if (kind === 'fuses' && state === 'broken') {
        // Three live ends on their wires, jumping as they touch.
        for (let i = 0; i < 3; i++) {
          const jig = Math.sin(t * (3.1 + i) + i * 2) * 0.035 + (Math.sin(t * 23 + i * 7) > 0.93 ? 0.05 : 0), from = at(0.14 + i * 0.07, 1.6 - i * 0.12, 0.12), mid = at(0.34 + i * 0.05 + jig, 1.25 - i * 0.14, 0.2 + i * 0.03), end = at(0.36 + i * 0.08 + jig * 2.4, 0.84 - i * 0.1, 0.22 + jig), color = [0xb83428, 0x2c58b0, 0xc8a028][i];
          this.rod(from, mid, 0.018, color); this.rod(mid, end, 0.018, color); this.box(end.x, end.y, end.z, 0.028, 0.028, 0.028, Math.sin(t * 31 + i * 11) > 0.7 ? 0xd8f4ff : 0xb88850);
        }
      } else if (kind === 'flood' && state === 'broken') {
        const y = floorY(g.city, lot, s.level) + 0.05 + 0.26 * (1 - done);
        // Rubbish afloat: planks, tins and a sodden box or two, each bobbing and slowly coming round.
        for (let i = 0; i < 9; i++) {
          const a = -2 + ((i * 1.37) % 4), out = 0.5 + ((i * 0.83) % 1.6), p = at(a + Math.sin(t * 0.11 + i) * 0.25, 0, out + Math.cos(t * 0.09 + i * 2) * 0.2), bob = y + Math.sin(t * 1.6 + i * 1.9) * 0.012, turn = i * 0.8 + Math.sin(t * 0.13 + i) * 0.6;
          if (i % 3 === 0) this.box(p.x, bob, p.z, 0.5, 0.035, 0.09, 0x6c5238, Math.cos(turn), Math.sin(t * 1.3 + i) * 0.04, Math.sin(turn));
          else if (i % 3 === 1) this.box(p.x, bob, p.z, 0.12, 0.06, 0.065, i % 2 ? 0x8a3028 : 0x7a8a94, Math.cos(turn), 0, Math.sin(turn));
          else this.box(p.x, bob + 0.02, p.z, 0.2, 0.09, 0.17, 0x7c6440, Math.cos(turn), 0.12, Math.sin(turn));
        }
        const land = at(0, 0, 0.16); for (let i = 0; i < 3; i++) this.ring(land.x, y, land.z, (t * 1.3 + i / 3) % 1);
      } else if (kind === 'leak' && state === 'broken') {
        const p = at(0, 0.035, 0); for (let i = 0; i < 3; i++) this.ring(p.x + Math.sin(i * 2.1) * 0.5, p.y, p.z + Math.cos(i * 3.3) * 0.35, (t * 0.9 + i / 3 + key.length * 0.1) % 1);
      }
    }
    for (const q of leaksNear(g)) this.ring(q.x + 0.02, q.floor + 0.004, q.z, (t * 0.8 + (q.x % 1)) % 1);
    this.mesh.count = this.n; this.mesh.visible = this.n > 0;
    if (this.n) { this.mesh.instanceMatrix.needsUpdate = true; this.mesh.instanceColor!.needsUpdate = true; }
  }
  /** The room lights as they are just now: a damaged lamp gives its light in the same fits as it shows it. */
  lamps(g: Game): CeilingLamp[] {
    const lit = g.interiors.lit; if (!lit) return [];
    this.out = false; if (!lit.busted.length) return lit.lamps;
    this.out = !!hurtIn(g.sim, lit.lot.id)?.some(w => w.kind === 'fuses' && w.quality === undefined);
    const bad = new Set(lit.busted.map(q => `${q.x}:${q.y}:${q.z}`));
    return lit.lamps.map(l => { if (!bad.has(`${l.x}:${l.y}:${l.z}`)) return l; const on = flicker(lampSeed(l), this.t, this.out); return { ...l, size: l.size * (this.out ? 0.6 + on * 2 : 0.3 + on * 0.7) }; });
  }
}
