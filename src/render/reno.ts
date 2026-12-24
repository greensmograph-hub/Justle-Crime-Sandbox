import * as THREE from 'three';
import type { Game } from '../game/game';
import { ladderAt } from '../game/reno';
import { themeOf } from '../sim/decor';
import { jobAt, stepOf } from '../sim/reno';
import { count } from '../sim/upgrades';
import { MeshBuilder, type Paint } from './mesh';

/** Meters from the player at which work in a place is drawn. */
const NEAR = 30;

/** A stepladder, a drop cloth and paint cans where work is planned. One mesh, rebuilt only when a job changes. */
export class RenoView {
  readonly mesh: THREE.Mesh;
  private key = '';
  constructor(material: THREE.Material) { this.mesh = new THREE.Mesh(new THREE.BufferGeometry(), material); this.mesh.frustumCulled = false; this.mesh.visible = false; }
  update(g: Game) {
    let key = ''; const spots: { x: number; y: number; z: number; color: number; ready: boolean; step: number }[] = [];
    for (const k in g.sim.state.x.reno.jobs) {
      const place = Number(k), j = jobAt(g.sim, place)!, at = ladderAt(g, place);
      if (Math.abs(at.x - g.player.x) > NEAR || Math.abs(at.z - g.player.z) > NEAR) continue;
      const ready = !count(j.need), step = stepOf(j);
      spots.push({ ...at, color: themeOf(j.theme ?? undefined)?.wall.color ?? 0xe8e4f0, ready, step }); key += `${k}:${j.theme}:${ready}:${step};`;
    }
    if (key === this.key) return;
    this.key = key; this.mesh.geometry.dispose(); const m = new MeshBuilder();
    for (const s of spots) props(m, s.x, s.y, s.z, s.color, s.ready, s.step);
    this.mesh.geometry = m.build(); this.mesh.visible = spots.length > 0;
  }
}
function props(m: MeshBuilder, x: number, y: number, z: number, color: number, ready: boolean, step: number) {
  const flat = (c: number): Paint => ({ tex: 'white', color: c, glow: 0.55 }), box = (x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, p: Paint) => m.box(x + x0, y + y0, z + z0, x + x1, y + y1, z + z1, p);
  // The cloth, with a few splashes of the new color.
  box(-0.8, 0.022, -0.7, 0.8, 0.032, 0.7, flat(0xcfc8b4)); for (let i = 0; i < 3 + step; i++) { const a = i * 2.4, r = 0.2 + (i % 3) * 0.17, s = 0.04 + (i % 2) * 0.03; box(Math.cos(a) * r - s, 0.033, Math.sin(a) * r - s, Math.cos(a) * r + s, 0.035, Math.sin(a) * r + s, flat(color)); }
  // A stepladder, closing toward the top. Its legs lean, so they are drawn as flat boards seen from both sides.
  const wood = flat(0xc89058), board = (x0: number, y0: number, z0: number, x1: number, y1: number, z1: number) => { const e: [number, number, number] = [0.06, 0, 0], up: [number, number, number] = [0, y1 - y0, z1 - z0]; m.quad([x + x0, y + y0, z + z0], e, up, 1, 1, wood, 1); m.quad([x + x1 + 0.06, y + y0, z + z0], [-0.06, 0, 0], up, 1, 1, wood, 0.8); };
  for (const sx of [-0.27, 0.21]) for (const side of [-1, 1]) board(sx, 0.04, side * 0.36, sx, 1.55, side * 0.05);
  for (let i = 1; i <= 4; i++) { const h = i * 0.3, d = 0.36 - (h / 1.55) * 0.31; box(-0.25, h, d - 0.05, 0.25, h + 0.035, d + 0.05, wood); }
  box(-0.28, 1.52, -0.11, 0.28, 1.58, 0.11, wood);
  // Cans stand by once the materials are all in.
  if (!ready) return;
  const tin = flat(0xa8acb2);
  for (const [cx, cz] of [[0.48, 0.3], [0.62, 0.05], [0.45, -0.28]]) { box(cx - 0.08, 0.035, cz - 0.08, cx + 0.08, 0.22, cz + 0.08, tin); box(cx - 0.082, 0.08, cz - 0.082, cx + 0.082, 0.16, cz + 0.082, flat(color)); box(cx - 0.065, 0.22, cz - 0.065, cx + 0.065, 0.225, cz + 0.065, flat(color)); }
}
