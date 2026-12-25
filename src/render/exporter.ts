import * as THREE from 'three';
import { YARD_WALLS, garageDoor, garages } from '../game/exporter';
import type { Game } from '../game/game';
import { onYard, yardOf } from '../sim/exporter';
import { CURB, lotFrame, type City } from '../world/city';
import { MeshBuilder } from './mesh';
import { Shape } from './shape';

const FAR = 150;
/**
 * The paved floor of the lot and its painted lines, as one surface that takes the place of the quay's paving. It is part
 * of the city's mesh, so it is there however far off the lot is seen from.
 */
export function yardFloor(m: MeshBuilder, city: City, from: number) {
  const y = yardOf(city), hand = y.rx * -y.sz - y.rz * -y.sx > 0 ? 1 : -1, wide = y.wide / 2, deep = y.deep / 2;
  /** u to the right as seen from the way in, z back toward the city. */
  const rect = (u0: number, z0: number, u1: number, z1: number) => { const p = onYard(y, u0 * hand, -z0), q = onYard(y, u1 * hand, -z1); return [Math.min(p.x, q.x), Math.min(p.z, q.z), Math.max(p.x, q.x), Math.max(p.z, q.z)] as const; };
  const floor = { tex: 'white', color: 0xa9adb0, glow: 0.85 } as const, line = { tex: 'white', color: 0xf2f2ee, glow: 0.85 } as const;
  const [x0, z0, x1, z1] = rect(-wide, -deep, wide, deep); m.carve(from, x0, -0.05, z0, x1, CURB + 0.012, z1); m.quad([x0, CURB, z1], [x1 - x0, 0, 0], [0, 0, z0 - z1], 1, 1, floor);
  const paint = (u0: number, za: number, u1: number, zb: number) => m.inlay(from, ...rect(u0, za, u1, zb), CURB, line);
  // Bays along the open side, painted with a ruler, and an arrow in.
  for (let i = 0; i < 4; i++) paint(8.4, 5.4 - i * 3.1, 3.7, 5.5 - i * 3.1); paint(3.7, 5.5, 3.6, -3.9); paint(-0.08, 6.6, 0.08, 3.6);
  for (let i = 0; i < 5; i++) { const half = 0.5 - i * 0.11; paint(-half, 3.6 - i * 0.22, half, 3.38 - i * 0.22); }
}
/** The Exporter's lot on the quay, swept and freshly painted, and the roller doors of garages with a wanted car behind them. One draw call, rebuilt only when a door comes or goes. */
export class ExporterView {
  readonly mesh: THREE.Mesh; triangles = 0; private key = 'none';
  constructor(mat: THREE.Material) { this.mesh = new THREE.Mesh(new THREE.BufferGeometry(), mat); this.mesh.frustumCulled = false; }
  update(g: Game, eye: { x: number; z: number }) {
    const y = yardOf(g.city), near = Math.hypot(y.x - eye.x, y.z - eye.z) < FAR, doors = garages(g).map(w => w.lot), key = `${near}|${doors.join()}`; this.mesh.visible = near || doors.length > 0;
    if (key === this.key) return; this.key = key; const m = new MeshBuilder(); if (near) this.lot(m, g); for (const id of doors) this.door(m, g, id);
    this.triangles = m.triangles; this.mesh.geometry.dispose(); this.mesh.geometry = m.build();
  }
  /** Drawn from the way in, looking out to sea: x to the right along the shore, z back toward the city. */
  private lot(m: MeshBuilder, g: Game) {
    const y = yardOf(g.city), hand = y.rx * -y.sz - y.rz * -y.sx > 0 ? 1 : -1, o = onYard(y, 0, 0), a = new Shape(m, o.x, g.ground(o.x, o.z), o.z, y.rx * hand, y.rz * hand, -y.sx, -y.sz, 0.85, false, false), U = (u: number) => u * hand;
    const steel = a.flat(0xc9ced3), dark = a.flat(0x2a2e34), lamp = a.flat(0xfff2cf, 1), glass = a.flat(0x9fc4d6, 0.95), red = a.flat(0xb8372c);
    const box = (u0: number, h0: number, z0: number, u1: number, h1: number, z1: number, p: typeof steel, top = p) => a.box(Math.min(U(u0), U(u1)), h0, Math.min(z0, z1), Math.max(U(u0), U(u1)), h1, Math.max(z0, z1), p, top);
    YARD_WALLS.forEach(([u0, v0, u1, v1, h], i) => {
      if (i < 5) { // a rail fence: posts, two rails and fine uprights
        const along = Math.abs(u1 - u0) > Math.abs(v1 - v0), n = Math.round((along ? Math.abs(u1 - u0) : Math.abs(v1 - v0)) / 1.4), mu = (u0 + u1) / 2, mv = (v0 + v1) / 2; for (const t of [h - 0.12, 0.22]) box(along ? u0 : mu - 0.03, t, -(along ? mv - 0.03 : v0), along ? u1 : mu + 0.03, t + 0.07, -(along ? mv + 0.03 : v1), steel);
        for (let k = 0; k <= n; k++) { const u = along ? u0 + ((u1 - u0) * k) / n : mu, v = along ? mv : v0 + ((v1 - v0) * k) / n; box(u - 0.04, 0, -(v - 0.04), u + 0.04, h, -(v + 0.04), dark); }
        return;
      }
      if (i === 5) { // the office
        const roof = a.flat(0x3b4149), wall = a.flat(0xe9ebe8); box(u0, 0, -v0, u1, h, -v1, wall); box(u0 - 0.15, h, -(v0 - 0.2), u1 + 0.35, h + 0.14, -(v1 + 0.2), roof); box(u1, 1, -(v0 + 0.5), u1 + 0.03, 2, -(v0 + 1.5), glass); box(u1, 0.05, -(v0 + 1.75), u1 + 0.04, 2.1, -(v0 + 2.55), dark); box(u1, 2.2, -(v0 + 1.95), u1 + 0.16, 2.3, -(v0 + 2.35), lamp); return;
      }
      const skin = a.tex('white', i === 6 ? 0x2f5d7c : 0x355a48), rib = a.flat(i === 6 ? 0x274f6a : 0x2c4c3c); box(u0, 0.08, -v0, u1, h, -v1, skin); for (let u = u0 + 0.3; u < u1 - 0.1; u += 0.42) box(u, 0.2, -(v0 - 0.04), u + 0.16, h - 0.12, -v0, rib); // a shipping box, washed
      box(u0, h - 0.1, -(v0 - 0.05), u1, h, -v0, steel); box(u0, 0.08, -(v0 - 0.05), u1, 0.18, -v0, steel);
    });
    // Two floodlights, a sign that says nothing, and a red hose rolled up on its hook.
    for (const u of [-8.6, 8.6]) { box(u - 0.06, 0, -6.9, u + 0.06, 5.6, -7.02, dark); box(u - 0.45, 5.5, -6.7, u + 0.45, 5.85, -6.85, steel); a.quad([U(u) - 0.4, 5.53, -6.69], [U(u) + 0.4, 5.53, -6.69], [U(u) + 0.4, 5.82, -6.69], [U(u) - 0.4, 5.82, -6.69], lamp); }
    box(3, 1.15, 7.42, 3.4, 1.65, 7.36, dark); box(3.1, 1.38, 7.45, 3.3, 1.5, 7.42, lamp); box(-5.88, 0.7, -3.35, -5.7, 1.25, -2.85, red);
  }
  private door(m: MeshBuilder, g: Game, id: number) {
    const l = g.city.lots[id], f = lotFrame(l), d = garageDoor(l), [x, z] = f.at(d.u, -0.07), a = new Shape(m, x, CURB, z, f.rx, f.rz, -f.nx, -f.nz, 0.6), slat = [a.flat(0x8d949c), a.flat(0x7d848c)], frame = a.flat(0x24272c), n = 10;
    a.box(-0.14, 0, -0.05, 0, d.h + 0.16, 0.1, frame); a.box(d.w, 0, -0.05, d.w + 0.14, d.h + 0.16, 0.1, frame); a.box(0, d.h, -0.05, d.w, d.h + 0.16, 0.1, frame);
    for (let i = 0; i < n; i++) a.face(0, (i * d.h) / n, d.w, ((i + 1) * d.h) / n, 0.02 + (i % 2) * 0.012, slat[i % 2]);
    a.box(d.w + 0.24, 1.1, 0, d.w + 0.4, 1.36, 0.07, frame); a.face(d.w + 0.28, 1.27, d.w + 0.36, 1.31, 0.075, a.flat(0xd8342c, 1)); a.face(0.2, 2.02, 0.75, 2.26, 0.045, a.flat(0xf2c12e, 0.8));
  }
}
