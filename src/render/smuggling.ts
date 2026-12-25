import * as THREE from 'three';
import type { Sim } from '../sim/sim';
import { pierOf } from '../world/landings';
import { hull } from './landmarks';
import { MeshBuilder } from './mesh';
import { Shape } from './shape';

/** Hours before a shipment is due that the boat comes into sight, how long it lies at the pier, and how long it takes to leave. */
const IN = 1.6, STAY = 2.5, OUT = 1.6;
/** Metres from the pier's end to the middle of the boat, the bend it takes, and how far out it comes from. */
const OFF = 2.6, BEND = 14, FAR = 110, LONG = 11;

/** A low, dark cargo launch about eleven metres long. Its middle is the origin and its bow points along z (about 700 triangles). */
export function launchMesh(mat: THREE.Material) {
  const m = new MeshBuilder(), a = new Shape(m, 0, 0, 0, 1, 0, 0, 1, 0.15, false, false), h = a.at(0, 0, -LONG / 2), low = a.flat(0x5a2a24), side = a.flat(0x24303a), white = a.flat(0xc8c8bc), dark = a.flat(0x202224), wood = a.tex('wood', 0x907a5c, 1.4);
  hull(h, 1.7, LONG, -1.75, 0.1, low, side, wood);
  h.block(-1, -0.25, 1.2, 1, 1.75, 3.4, white, a.flat(0x34424c), 0.05); h.block(-1.12, 1.75, 1.05, 1.12, 1.86, 3.7, a.flat(0x34424c), undefined, 0.03);
  h.at(0, 0, 3.4).face(-0.85, 0.95, 0.85, 1.5, 0.01, a.flat(0x9ab0b8, 0.35)); h.tube(0, 1.8, 2, 0, 3.2, 2, 0.03, dark, 0.02, 5); h.block(-0.06, 3.15, 1.94, 0.06, 3.27, 2.06, a.flat(0xffe8b0, 1), undefined, 0.01);
  for (const [x, z, y] of [[-0.75, 4.4, 0], [0.05, 4.4, 0], [-0.35, 5.3, 0], [-0.4, 4.5, 0.6]]) h.block(x, -0.25 + y, z, x + 0.7, 0.35 + y, z + 0.7, a.tex('grain', 0xa88858, 0.7), undefined, 0.01);
  h.quad([-1.1, 0.42, 6.2], [1.1, 0.42, 6.2], [0.9, 0.2, 7.6], [-0.9, 0.2, 7.6], a.flat(0x4a5a48)); for (const [x, c] of [[-1.05, 0xff4030], [0.95, 0x40ff70]] as const) h.block(x, 1.6, 3.3, x + 0.1, 1.7, 3.42, a.flat(c, 1), undefined, 0.01);
  const mesh = new THREE.Mesh(m.build(), mat); mesh.visible = false; return mesh;
}
/** How far along its way the boat is: 0 far out, 1 at the pier, 2 gone again. Null when there is no boat. */
export function boatAt(sim: Sim): number | null {
  const x = sim.state.x.smuggling, now = sim.now(), due = x.ships.find(h => h.via === 'sea' && !h.until)?.due, since = now - x.landed.sea;
  if (due !== undefined && due - now < IN) return 1 - Math.max(0, due - now) / IN;
  return since < STAY ? 1 : since < STAY + OUT ? 1 + (since - STAY) / OUT : null;
}
/** Metres along the shore from the pier's middle, metres out to sea, and the heading as steps along both. In on one side, round, and out on the other. */
export function boatPath(t: number, out: number): { u: number; q: number; du: number; dq: number } {
  const leaving = t > 1, k = leaving ? t - 1 : 1 - t, s = k * k * 0.85 + k * 0.15, arc = (BEND * Math.PI) / 2, d = s * (FAR + arc), dir = leaving ? 1 : -1, c = Math.min(1, d / arc) * (Math.PI / 2), end = out + OFF;
  // d is how far it still has to go, or has gone: along the bend first, then straight out.
  return { u: dir * BEND * Math.sin(c), q: end + BEND * (1 - Math.cos(c)) + Math.max(0, d - arc), du: Math.cos(c), dq: dir * Math.sin(c) };
}
export class BoatView {
  readonly mesh: THREE.Mesh; private t = 0;
  constructor(mat: THREE.Material) { this.mesh = launchMesh(mat); }
  update(sim: Sim, dt: number) {
    // The same kind of boat waits to take the player out to the freighter.
    const out = sim.state.x.leaving, t = boatAt(sim) ?? (out.out && out.route === 'ship' ? 1 : null); this.mesh.visible = t !== null; if (t === null) return; this.t += dt;
    const pier = pierOf(sim.city), b = boatPath(t, pier.out), [x, z] = pier.at(b.u, b.q), [nx, nz] = pier.at(b.u + b.du, b.q + b.dq);
    this.mesh.position.set(x, Math.sin(this.t * 1.1) * 0.05, z); this.mesh.rotation.set(Math.sin(this.t * 0.8) * 0.012, Math.atan2(nx - x, nz - z), Math.sin(this.t * 0.9) * 0.02);
  }
}
