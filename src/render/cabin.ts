import * as THREE from 'three';
import type { Game } from '../game/game';
import { meter, taxis } from '../sim/taxi';
import { MeshBuilder } from './mesh';
import type { Body } from './people';
import { Shape } from './shape';

/** The inside of a taxi, seen from the back seat. The car models have painted windows, so the one the player rides in is drawn as this instead. The front is on the negative side of z. */
function build() {
  const m = new MeshBuilder(), a = new Shape(m, 0, 0, 0, 1, 0, 0, 1, 0, false, false);
  const yellow = a.flat(0xe0a818), dark = a.flat(0x24262b), black = a.flat(0x131417), trim = a.flat(0x3a3d44), seat = a.tex('fabric', 0x4d4238, 0.5), roof = a.flat(0x8d8a80), belt = 0.9, top = 1.5;
  // Hood, floor and roof.
  a.box(-0.8, 0.55, -2.45, 0.8, 0.93, -1.02, yellow); a.box(-0.55, 0.93, -2.3, 0.55, 0.955, -1.05, yellow); a.box(-0.84, 0.2, -1.05, 0.84, 0.26, 1.35, black); a.box(-0.72, top, -0.42, 0.72, top + 0.05, 1.12, roof);
  for (const s of [-1, 1]) {
    const x = (n: number) => s * n, lo = (p: number, q: number) => Math.min(x(p), x(q)), hi = (p: number, q: number) => Math.max(x(p), x(q));
    // Doors with an armrest and a strip of paint outside, then the pillars, leaning in toward the roof.
    a.box(lo(0.8, 0.86), 0.25, -1.0, hi(0.8, 0.86), belt, 1.32, dark); a.box(lo(0.862, 0.9), 0.3, -1.0, hi(0.862, 0.9), belt + 0.005, 1.32, yellow); a.box(lo(0.7, 0.8), 0.6, 0.35, hi(0.7, 0.8), 0.66, 0.95, trim); a.box(lo(0.7, 0.8), 0.6, -0.65, hi(0.7, 0.8), 0.66, -0.1, trim);
    a.tube(x(0.82), belt, -0.98, x(0.71), top + 0.02, -0.4, 0.035, dark, 0.035, 6); a.tube(x(0.83), belt, 0.14, x(0.72), top + 0.02, 0.16, 0.045, dark, 0.04, 6); a.tube(x(0.82), belt, 1.3, x(0.7), top + 0.02, 1.08, 0.07, dark, 0.07, 6);
    a.tube(x(0.71), top + 0.02, -0.42, x(0.71), top + 0.02, 1.1, 0.035, dark, 0.035, 6);
    // Front seats, with room to see between them.
    a.box(lo(0.12, 0.62), 0.26, -0.5, hi(0.12, 0.62), 0.5, 0.02, seat); a.box(lo(0.12, 0.62), 0.45, 0.0, hi(0.12, 0.62), 1.0, 0.13, seat); a.box(lo(0.25, 0.49), 1.04, 0.03, hi(0.25, 0.49), 1.18, 0.11, seat); for (const k of [0.3, 0.44]) a.tube(x(k), 0.98, 0.07, x(k), 1.06, 0.07, 0.008, trim, 0.008, 5);
  }
  a.tube(-0.71, top + 0.02, -0.41, 0.71, top + 0.02, -0.41, 0.035, dark, 0.035, 6); a.tube(-0.71, top + 0.02, 1.1, 0.71, top + 0.02, 1.1, 0.04, dark, 0.04, 6);
  // The back bench and the shelf under the rear window.
  a.box(-0.78, 0.26, 0.55, 0.78, 0.5, 1.05, seat); a.box(-0.78, 0.45, 1.0, 0.78, 0.92, 1.14, seat); a.box(-0.8, 0.86, 1.12, 0.8, 0.9, 1.4, dark); a.box(-0.8, 0.55, 1.42, 0.8, 0.88, 2.4, yellow);
  // Dashboard, wheel, mirror, and the meter with its red numbers.
  a.box(-0.82, 0.5, -1.05, 0.82, 0.9, -0.76, dark); a.box(-0.6, 0.9, -1.0, -0.14, 0.96, -0.8, black);
  for (let i = 0; i < 14; i++) { const p = (n: number) => { const t = (n / 14) * Math.PI * 2; return [-0.36 + Math.cos(t) * 0.18, 0.86 + Math.sin(t) * 0.16, -0.62 - Math.sin(t) * 0.07] as const; }, [x0, y0, z0] = p(i), [x1, y1, z1] = p(i + 1); a.tube(x0, y0, z0, x1, y1, z1, 0.014, black, 0.014, 5); }
  a.box(-0.52, 0.85, -0.63, -0.2, 0.88, -0.61, black); a.box(-0.13, 1.36, -0.46, 0.13, 1.43, -0.44, black); a.quad([-0.12, 1.37, -0.435], [0.12, 1.37, -0.435], [0.12, 1.42, -0.435], [-0.12, 1.42, -0.435], a.flat(0x6d7f8c));
  a.box(-0.17, 0.9, -0.9, 0.05, 1.0, -0.78, black); a.box(-0.03, 0.62, -0.77, 0.12, 0.7, -0.75, a.flat(0x5a7a52, 0.5));
  return m.build();
}
/** Seven bars to a number, as on any meter. */
const BARS = ['abcdef', 'bc', 'abged', 'abgcd', 'fgbc', 'afgcd', 'afgedc', 'abc', 'abcdefg', 'abcfgd'];
const BAR: Record<string, [number, number, number, number]> = { a: [0, 1, 1, 1], b: [1, 0.5, 1, 1], c: [1, 0, 1, 0.5], d: [0, 0, 1, 0], e: [0, 0, 0, 0.5], f: [0, 0.5, 0, 1], g: [0, 0.5, 1, 0.5] };
function digits(n: number) {
  const m = new MeshBuilder(), a = new Shape(m, 0, 0, 0, 1, 0, 0, 1, 0, false, false), red = a.flat(0xff4a30, 1), text = String(n).padStart(3, ' ');
  [...text].forEach((c, i) => { if (c !== ' ') for (const b of BARS[+c]) { const [x0, y0, x1, y1] = BAR[b], x = -0.135 + i * 0.052, w = 0.004; a.quad([x + x0 * 0.032 - w, 0.925 + y0 * 0.052 - w, -0.777], [x + x1 * 0.032 + w, 0.925 + y0 * 0.052 - w, -0.777], [x + x1 * 0.032 + w, 0.925 + y1 * 0.052 + w, -0.777], [x + x0 * 0.032 - w, 0.925 + y1 * 0.052 + w, -0.777], red); } });
  return m.build();
}

export class CabView {
  readonly mesh = new THREE.Group(); private body: THREE.Mesh | null = null; private sum: THREE.Mesh | null = null; private shown = -1;
  private driver: Body = { x: 0, y: 0, z: 0, yaw: 0, look: 7, kind: 'civ', walk: 0, swing: 0, down: 0, seat: 0.42, role: 'worker', indoors: false };
  constructor(private material: THREE.Material) { this.mesh.visible = false; this.mesh.rotation.order = 'YXZ'; }
  update(g: Game, bodies: Body[]) {
    const c = g.riding; this.mesh.visible = !!c; if (!c) return;
    if (!this.body) this.mesh.add(this.body = new THREE.Mesh(build(), this.material), this.sum = new THREE.Mesh(digits(0), this.material));
    const t = taxis(g.sim).trip, n = t ? meter(t) : 0; if (n !== this.shown) { this.shown = n; this.sum!.geometry.dispose(); this.sum!.geometry = digits(n); }
    this.mesh.position.set(c.x, c.y, c.z); this.mesh.rotation.set(0, c.yaw, 0);
    const i = c.cab?.driver ?? -1, who = taxis(g.sim).drivers[i]?.who ?? -1, sn = Math.sin(c.yaw), cs = Math.cos(c.yaw), x = -0.36, z = -0.18;
    bodies.push(Object.assign(this.driver, { x: c.x + x * cs + z * sn, y: c.y + 0.1, z: c.z - x * sn + z * cs, yaw: c.yaw, look: who >= 0 ? g.sim.state.people[who].look : 5113 + i * 977 }));
  }
}
