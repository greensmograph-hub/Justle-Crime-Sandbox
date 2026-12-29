import * as THREE from 'three';
import { BIRDS, beasts, type Beast } from '../game/animals';
import type { Game } from '../game/game';
import { balls, props, type Item } from '../game/life';
import { vermin } from '../game/pests';
import { MeshBuilder, type Paint } from './mesh';
import * as M from './models';
import { Shape } from './shape';

/** Small moving things in the street: animals, what people are holding, balls, and the big wheel. Each kind is one instanced mesh, so a flock is one draw call. */
type Draw = (a: Shape, fur: (shade: number) => Paint) => void;
const TAU = Math.PI * 2;

/** A bird a unit long, facing -z. `wing` is how high the wing tips are, or null for folded. */
const bird = (wing: number | null): Draw => (a, fur) => {
  const body = fur(0xffffff), dark = fur(0xb0b0b0), leg = a.flat(0xd07048); a.blob(0, 0.42, 0.02, 0.19, 0.2, 0.36, body, 1, 0, 7, 5); a.blob(0, 0.68, -0.3, 0.12, 0.13, 0.14, fur(0xc8c8d0), 2, 0, 6, 4); a.tube(0, 0.66, -0.42, 0, 0.63, -0.56, 0.04, a.flat(0xe0a040), 0.005, 4); a.tube(0, 0.52, -0.2, 0, 0.62, -0.28, 0.12, fur(0xa8c0b0), 0.1, 6);
  a.quad([-0.11, 0.4, 0.3], [0.11, 0.4, 0.3], [0.11, 0.36, 0.54], [-0.11, 0.36, 0.54], dark, 1); a.quad([0.11, 0.39, 0.3], [-0.11, 0.39, 0.3], [-0.11, 0.35, 0.54], [0.11, 0.35, 0.54], dark, 0.7); for (const s of [-1, 1]) a.blob(s * 0.08, 0.72, -0.36, 0.022, 0.022, 0.022, a.flat(0x181410), 1, 0, 4, 3);
  if (wing === null) for (const s of [-1, 1]) { a.blob(s * 0.17, 0.45, 0.08, 0.06, 0.14, 0.33, dark, 3, 0, 5, 4); a.tube(s * 0.07, 0.25, 0.02, s * 0.08, 0, -0.02, 0.018, leg, 0.018, 3); a.tube(s * 0.08, 0.01, -0.02, s * 0.08, 0.01, -0.12, 0.018, leg, 0.01, 3); }
  else for (const s of [-1, 1]) { const A = [s * 0.12, 0.5, -0.18], B = [s * 0.12, 0.5, 0.2], C = [s * 0.62, 0.5 + wing * 0.6, 0.16], D = [s * 0.62, 0.5 + wing * 0.6, -0.24], E = [s * 1.12, 0.5 + wing, 0.2], F = [s * 1.05, 0.5 + wing, -0.06]; for (const [p, q, r, t] of [[A, B, C, D], [D, C, E, F]]) { a.quad(p, q, r, t, body); a.quad(t, r, q, p, dark, 0.8); } }
};
/** A four-legged animal a unit high at the shoulder, facing -z. `gait` swings the legs, and 'sit' puts it on its haunches. */
const beastOf = (cat: boolean) => (gait: number | 'sit'): Draw => (a, fur) => {
  const coat = fur(0xffffff), pale = fur(0xe8e0d8), sit = gait === 'sit', L = cat ? 0.62 : 0.66, R = cat ? 0.19 : 0.24, y = sit ? 0.55 : 0.78, back = sit ? 0.3 : y;
  a.tube(0, y + (sit ? 0.12 : 0), -L * 0.75, 0, back, L * 0.8, R, coat, R * (cat ? 0.95 : 0.8), 8, true); a.blob(0, y + (sit ? 0.12 : 0), -L * 0.72, R * 1.08, R * 1.15, R, coat, 2, 0, 7, 5); a.blob(0, back, L * 0.78, R * (sit ? 1.3 : 0.95), R * (sit ? 1.25 : 1), R * 1.1, coat, 3, 0, 7, 5);
  const hy = y + (cat ? 0.36 : 0.45) + (sit ? 0.14 : 0), hz = -L - (cat ? 0.2 : 0.28); a.tube(0, y + (sit ? 0.18 : 0.08), -L * 0.8, 0, hy, hz + 0.08, R * 0.72, coat, R * 0.6, 7); a.blob(0, hy, hz, cat ? 0.19 : 0.18, cat ? 0.17 : 0.18, 0.2, coat, 4, 0, 7, 5);
  if (cat) { a.blob(0, hy - 0.05, hz - 0.16, 0.08, 0.06, 0.07, pale, 1, 0, 5, 3); for (const s of [-1, 1]) a.loft([s * 0.11 - 0.05, hz - 0.03, s * 0.11 + 0.05, hz + 0.05], hy + 0.11, [s * 0.13 - 0.005, hz - 0.005, s * 0.13 + 0.005, hz + 0.005], hy + 0.3, coat); }
  else { a.tube(0, hy - 0.04, hz - 0.1, 0, hy - 0.08, hz - 0.38, 0.1, pale, 0.07, 6, true); a.blob(0, hy - 0.04, hz - 0.39, 0.04, 0.035, 0.03, a.flat(0x181414), 1, 0, 5, 3); for (const s of [-1, 1]) a.loft([s * 0.15 - 0.03, hz - 0.02, s * 0.15 + 0.03, hz + 0.1], hy - 0.12, [s * 0.14 - 0.035, hz - 0.02, s * 0.14 + 0.035, hz + 0.1], hy + 0.15, fur(0x9a9088)); a.tube(0, y + 0.2, -L * 0.86 - 0.02, 0, y + 0.26, -L * 0.86 - 0.1, R * 0.78, a.flat(0xc83030), R * 0.76, 8); }
  for (const s of [-1, 1]) a.blob(s * 0.085, hy + 0.04, hz - (cat ? 0.17 : 0.14), 0.026, 0.028, 0.02, a.flat(cat ? 0xb8d040 : 0x1c1410, 1), 1, 0, 4, 3);
  for (const s of [-1, 1]) { const k = sit ? 0 : (gait as number) * s, r = cat ? 0.055 : 0.07, x = s * R * 0.62; a.tube(x, y - 0.05, -L * 0.72, x, 0.03, -L * 0.72 - k * 0.3, r, coat, r * 0.75, 5); a.blob(x, 0.04, -L * 0.74 - k * 0.3, r, 0.045, r * 1.3, pale, 1, 0, 5, 3); if (sit) { a.tube(s * R, 0.2, L * 0.7, s * R * 1.1, 0.06, L * 0.2, r * 1.6, coat, r, 5); a.blob(s * R * 1.1, 0.045, L * 0.1, r, 0.045, r * 1.5, pale, 1, 0, 5, 3); } else { a.tube(x, y - 0.05, L * 0.75, x, 0.03, L * 0.8 + k * 0.3, r * 1.2, coat, r * 0.75, 5); a.blob(x, 0.04, L * 0.78 + k * 0.3, r, 0.045, r * 1.3, pale, 1, 0, 5, 3); } }
  if (cat) { a.tube(0, back + 0.05, L * 1.02, 0, sit ? 0.08 : back + 0.35, L * 1.35, 0.045, coat, 0.04, 5); a.tube(0, sit ? 0.08 : back + 0.35, L * 1.35, sit ? 0.3 : 0, sit ? 0.06 : back + 0.72, L * 1.25, 0.04, coat, 0.03, 5); } else a.tube(0, back + 0.08, L * 0.98, 0, back + (sit ? 0.15 : 0.45), L * 1.42, 0.055, coat, 0.03, 5);
};
const rat: Draw = (a, fur) => { a.blob(0, 0.35, 0.05, 0.22, 0.24, 0.5, fur(0xffffff), 1, 0, 7, 5); a.blob(0, 0.33, -0.48, 0.14, 0.14, 0.24, fur(0xe8e0d8), 2, 0, 6, 4); const pink = a.flat(0xd89a90); for (const s of [-1, 1]) { a.blob(s * 0.12, 0.48, -0.38, 0.07, 0.08, 0.03, pink, 1, 0, 5, 3); a.blob(s * 0.07, 0.38, -0.64, 0.022, 0.022, 0.022, a.flat(0x100c0c), 1, 0, 4, 3); for (const z of [-0.3, 0.35]) a.tube(s * 0.14, 0.2, z, s * 0.16, 0, z - 0.06, 0.04, pink, 0.03, 4); } a.tube(0, 0.25, 0.5, 0.12, 0.08, 0.95, 0.035, pink, 0.025, 4); a.tube(0.12, 0.08, 0.95, -0.05, 0.05, 1.4, 0.025, pink, 0.008, 4); };

/** A roach a unit long, facing -z. */
const roach: Draw = (a, fur) => { const leg = a.flat(0x2a1c10); a.blob(0, 0.16, 0.08, 0.24, 0.12, 0.42, fur(0xffffff), 1, 0, 6, 4); a.blob(0, 0.15, -0.38, 0.14, 0.09, 0.13, fur(0xb0a090), 2, 0, 5, 3); for (const s of [-1, 1]) { a.tube(s * 0.06, 0.18, -0.46, s * 0.3, 0.2, -0.95, 0.012, leg, 0.004, 3); for (const z of [-0.2, 0.08, 0.34]) a.tube(s * 0.18, 0.13, z, s * 0.5, 0, z + (z - 0.08), 0.022, leg, 0.012, 3); } };

/** Things in people's hands, in their own frame: feet at the origin, facing -z. The tinted parts differ from one person to the next. */
const ITEMS: Record<Item, Draw> = {
  // Held against the body, where the guitarist's hands are put (HANDS_ON in game/life.ts), with a strap over the shoulder.
  guitar: (a, fur) => {
    const w = fur(0xf0d0a0), dark = a.flat(0x1a1410), neck = a.flat(0x3a2418), strap = a.flat(0x6a2a20), b = a.at(0, 0, 0, Math.PI);
    for (const [x, y, r] of [[0.13, 0.97, 0.17], [-0.07, 1.02, 0.128]]) { M.disc(a, x, y, -0.165, r, 0, -0.165, w, 12); M.disc(b, -x, y, 0.22, r, 0, 0.222, w, 12); a.tube(x, y, -0.166, x, y, -0.221, r, w, r, 12); }
    M.disc(b, -0.04, 0.99, 0.226, 0.048, 0, 0.227, dark, 10); b.box(-0.2, 0.92, 0.225, -0.16, 1.03, 0.24, dark);
    a.tube(-0.16, 1.05, -0.215, -0.52, 1.17, -0.215, 0.022, neck, 0.019, 6); a.box(-0.63, 1.15, -0.235, -0.51, 1.22, -0.2, dark);
    for (const x of [-0.6, -0.55]) for (const y of [1.14, 1.23]) a.box(x, y, -0.225, x + 0.02, y + 0.02, -0.21, a.flat(0xc8ccd0));
    a.tube(0.27, 1.02, -0.17, 0.12, 1.3, -0.16, 0.012, strap, 0.012, 4); a.tube(0.12, 1.3, -0.16, -0.11, 1.44, -0.1, 0.012, strap, 0.012, 4); a.tube(-0.11, 1.44, -0.1, -0.13, 1.12, -0.19, 0.012, strap, 0.012, 4);
  },
  case: a => { const c = a.flat(0x1c1c20), r = a.flat(0x8a2430); a.box(-0.55, 0, -1.15, 0.5, 0.1, -0.75, c, r); a.quad([0.5, 0.1, -1.15], [-0.55, 0.1, -1.15], [-0.55, 0.42, -1.32], [0.5, 0.42, -1.32], c); a.quad([-0.55, 0.1, -1.15], [0.5, 0.1, -1.15], [0.5, 0.42, -1.32], [-0.55, 0.42, -1.32], r); for (let i = 0; i < 9; i++) a.can(-0.4 + ((i * 0.37) % 0.8), -1.08 + ((i * 0.13) % 0.28), 0.02, 0.1, 0.108, a.flat(i % 3 ? 0xd8b050 : 0xc8ccd0), undefined, 6); for (const x of [-0.2, 0.15]) a.box(x, 0.1, -1, x + 0.15, 0.106, -0.93, a.flat(0x8ab080)); },
  broom: a => { const w = a.tex('grain', 0xb89060, 1); a.tube(0.12, 1.35, -0.28, 0.05, 0.2, -0.72, 0.016, w, 0.016, 5); a.loft([-0.17, -0.82, 0.27, -0.72], 0, [-0.1, -0.78, 0.2, -0.7], 0.22, a.flat(0xd8b060)); },
  shovel: a => { a.tube(0.12, 1.2, -0.25, 0.02, 0.35, -0.75, 0.018, a.tex('grain', 0xb89060, 1), 0.018, 5); a.taper([-0.1, 0.02, 0.14, 0.36], -0.86, [-0.1, 0.05, 0.14, 0.38], -0.82, a.flat(0x8a9096)); a.blob(0.02, 0.02, -1.15, 0.5, 0.22, 0.35, a.flat(0x7a6048), 3, 0.2, 7, 4); },
  rod: a => { a.tube(0.12, 0.95, -0.3, 0.1, 2.5, -2.1, 0.016, a.flat(0x2a2c30), 0.005, 5); a.tube(0.1, 2.5, -2.1, 0.1, -1.2, -3.2, 0.003, a.flat(0xe0e4e8), 0.003, 3); a.can(0.12, -0.38, 0.05, 0.98, 1.06, a.flat(0xc0c4c8), undefined, 8); },
  camera: a => {
    a.block(-0.09, 1.44, -0.36, 0.09, 1.54, -0.28, a.flat(0x24262a), undefined, 0.01);
    a.box(-0.04, 1.54, -0.35, 0.04, 1.57, -0.29, a.flat(0x1c1e22)); // viewfinder prism
    a.box(0.045, 1.54, -0.34, 0.075, 1.558, -0.31, a.flat(0xc8ccd0)); // shutter button
    const b = a.at(0, 0, 0, Math.PI);
    M.disc(b, 0, 1.49, 0.36, 0.042, 0, 0.42, a.flat(0x181a1e), 10);
    M.disc(b, 0, 1.49, 0.415, 0.03, 0, 0.425, a.flat(0x5a7088), 9);
  },
  placard: (a, fur) => { a.tube(0, 1.45, -0.18, 0, 2.6, -0.18, 0.018, a.tex('grain', 0xc8a070, 1), 0.018, 5); a.box(-0.42, 2.15, -0.22, 0.42, 2.72, -0.19, fur(0xffffff)); const f = a.at(0, 0, 0, Math.PI); for (const [z, q] of [[0.225, f], [-0.185, a]] as const) for (const [y, w] of [[2.52, 0.3], [2.4, 0.22], [2.28, 0.27]]) for (let x = -w; x < w - 0.05; x += 0.13) q.face(x, y - 0.04, x + 0.09, y + 0.04, z > 0 ? z : 0.0, a.flat(0x1c1c20)); },
  paper: a => { const p = a.flat(0xe8e4d8), i = a.flat(0x5a5a5c); for (const s of [-1, 1]) { const x = s * 0.27, A = [Math.min(0, x), 0.86, -0.42], B = [Math.max(0, x), 0.86, -0.42], C = [Math.max(0, x), 1.22, -0.36], D = [Math.min(0, x), 1.22, -0.36]; a.quad(A, B, C, D, p); a.quad(B, A, D, C, p); } const b = a.at(0, 0, 0, Math.PI); b.quad([-0.24, 1.14, 0.378], [0.24, 1.14, 0.378], [0.24, 1.19, 0.37], [-0.24, 1.19, 0.37], i); for (let k = 0; k < 4; k++) b.quad([-0.22, 0.9 + k * 0.055, 0.418 - k * 0.009], [-0.02, 0.9 + k * 0.055, 0.418 - k * 0.009], [-0.02, 0.92 + k * 0.055, 0.415 - k * 0.009], [-0.22, 0.92 + k * 0.055, 0.415 - k * 0.009], i); b.quad([0.03, 0.9, 0.418], [0.23, 0.9, 0.418], [0.23, 1.1, 0.385], [0.03, 1.1, 0.385], i); },
  spray: (a, fur) => { a.can(0.02, -0.55, 0.033, 1.36, 1.52, fur(0xffffff), a.flat(0xe0e0e0), 7); a.can(0.02, -0.55, 0.012, 1.52, 1.56, a.flat(0xf0f0f0), undefined, 5); },
  horn: a => {
    a.tube(0, 1.48, -0.22, 0, 1.5, -0.54, 0.036, a.flat(0xf0ece4), 0.14, 10);
    a.tube(0, 1.5, -0.54, 0, 1.48, -0.26, 0.14, a.flat(0xc83828), 0.028, 10);
    a.tube(0, 1.46, -0.31, 0, 1.32, -0.29, 0.019, a.flat(0x2a2a2c), 0.019, 6);
  },
  bucket: (a, fur) => { a.lathe(0.55, -0.15, [[0.11, 0], [0.15, 0.3], [0.13, 0.28], [0, 0.26]], [fur(0xffffff), fur(0xffffff), a.flat(0x9ad0e0)], 10); a.tube(0.4, 0.28, -0.15, 0.55, 0.42, -0.15, 0.007, a.flat(0xb0b4b8), 0.007, 3); a.tube(0.55, 0.42, -0.15, 0.7, 0.28, -0.15, 0.007, a.flat(0xb0b4b8), 0.007, 3); },
  cards: a => { M.carton(a, -0.38, 0, -0.75, 0.38, 0.82, -0.32); a.box(-0.46, 0.82, -0.8, 0.46, 0.85, -0.28, a.flat(0x2a6a48)); for (const [i, c] of [0x1c1c20, 0xc82828, 0x1c1c20].entries()) { const x = -0.28 + i * 0.22; a.box(x, 0.85, -0.64, x + 0.13, 0.857, -0.46, a.flat(0xf4f0e8)); a.box(x + 0.04, 0.857, -0.58, x + 0.09, 0.859, -0.52, a.flat(c)); } },
  mat: (a, fur) => { a.box(-0.33, 0, -0.95, 0.33, 0.012, 0.85, fur(0xffffff)); },
  can: a => { const c = a.flat(0x3a7a5a); a.can(0.08, -0.45, 0.11, 0.78, 1.0, c, a.flat(0x2a4a5a), 9); a.tube(0.08, 0.82, -0.55, 0.05, 1.02, -0.82, 0.022, c, 0.016, 5); a.tube(0.05, 1.02, -0.82, 0.05, 1.0, -0.86, 0.045, c, 0.05, 7); a.tube(0.08, 1, -0.38, 0.08, 1.12, -0.45, 0.012, c, 0.012, 4); },
  tablet: a => { a.block(-0.16, 1.02, -0.5, 0.16, 1.05, -0.28, a.flat(0x6a4a30), a.flat(0xf0ece0), 0.005); },
};

interface Kind { mesh: THREE.InstancedMesh }
const DOGS = [0xa8784a, 0x3a3230, 0xe0c8a0, 0x7a5a40, 0xd8d0c8, 0x5a4a44], CATS = [0x2a2828, 0xd08a48, 0xa09890, 0xf0ece4, 0x6a5a50], TINTS: Partial<Record<Beast['kind'], number[]>> = { pigeons: [0x9aa0ac, 0x7a808c, 0xb8bcc4, 0x8a7a78], gulls: [0xf4f4f2, 0xe4e6e8], sparrows: [0x9a7a58, 0x84684c], crows: [0x24242c, 0x1c1c24], rats: [0x5a504a, 0x3e3834, 0x7a6e64], cat: CATS, dog: DOGS };
const SIZE: Record<Beast['kind'], number> = { pigeons: 0.33, gulls: 0.46, sparrows: 0.17, crows: 0.44, rats: 0.19, cat: 0.29, dog: 0.5 };

export class CreatureView {
  readonly group = new THREE.Group(); private kinds = new Map<string, Kind>(); private M = new THREE.Matrix4(); private Q = new THREE.Quaternion(); private E = new THREE.Euler(0, 0, 0, 'YXZ'); private P = new THREE.Vector3(); private S = new THREE.Vector3(); private C = new THREE.Color(); private t = 0; private wheels: { hub: THREE.Object3D; x: number; z: number }[] | null = null;
  constructor(private mat: THREE.Material) {
    this.add('perch', 60, bird(null)); this.add('up', 60, bird(0.42)); this.add('down', 60, bird(-0.3)); this.add('rat', 24, rat); this.add('roach', 32, roach);
    for (const [k, of] of [['cat', beastOf(true)], ['dog', beastOf(false)]] as const) { this.add(`${k}sit`, 10, of('sit')); this.add(`${k}0`, 10, of(0)); this.add(`${k}1`, 10, of(1)); this.add(`${k}2`, 10, of(-1)); }
    for (const [k, d] of Object.entries(ITEMS)) this.add(k, 16, d); this.add('ball', 4, a => { a.blob(0, 0, 0, 0.12, 0.12, 0.12, a.flat(0xd87028), 1, 0, 10, 7); for (const x of [-0.045, 0.045]) M.disc(a, 0, 0, x, 0.114, 0.114, x + 0.006, a.flat(0x1c1410), 10); });
    this.add('lead', 4, a => { a.tube(0, 0, 0, 0, 0, 1, 0.008, a.flat(0xb83030), 0.008, 4); });
    this.add('gondola', 12, (a, fur) => { const c = fur(0xffffff), w = a.flat(0xf0ece0); a.loft([-0.8, -0.7, 0.8, 0.7], -2.2, [-1, -0.85, 1, 0.85], -1.3, c, a.flat(0x8a6a48)); for (const x of [-0.85, 0.85]) for (const z of [-0.7, 0.7]) a.tube(x, -1.3, z, x * 0.9, -0.2, z * 0.9, 0.035, w, 0.035, 4); a.lathe(0, 0, [[1.25, -0.25], [0.1, 0.12], [0, 0.12]], c, 8); a.lathe(0, 0, [[1.25, -0.26], [0, -0.2]], w, 8); a.tube(0, 0, -0.9, 0, 0, 0.9, 0.06, a.flat(0x3a3c40), 0.06, 6); });
  }
  private build(d: Draw) { const m = new MeshBuilder(), a = new Shape(m, 0, 0, 0, 1, 0, 0, 1, 0.75, false, false); d(a, shade => ({ ...a.flat(shade), tint: 1 })); return m.build(); }
  private add(name: string, most: number, d: Draw) {
    const mesh = new THREE.InstancedMesh(this.build(d), this.mat, most); mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(most * 3).fill(1), 3); mesh.frustumCulled = false; mesh.count = 0; mesh.visible = false; this.group.add(mesh); this.kinds.set(name, { mesh });
  }
  private put(name: string, x: number, y: number, z: number, yaw: number, size: number, tint: number, pitch = 0, long = size) {
    const { mesh } = this.kinds.get(name)!; if (mesh.count >= mesh.instanceMatrix.count) return; const i = mesh.count++; mesh.setMatrixAt(i, this.M.compose(this.P.set(x, y, z), this.Q.setFromEuler(this.E.set(pitch, yaw, 0)), this.S.set(size, size, long))); mesh.setColorAt(i, this.C.setHex(tint, THREE.LinearSRGBColorSpace));
  }
  /** The part of a big wheel that turns: two rims, spokes and the lamps on them. The frame stands in src/render/sights.ts. */
  private wheel(): THREE.Object3D {
    return new THREE.Mesh(this.build(a => {
      const n = 24, R = 9, red = a.tex('steel', 0xe8e4dc, 2), wire = a.flat(0xc8ccd0); for (const z of [-1, 1]) for (const r of [R, R * 0.62]) for (let i = 0; i < n; i++) { const t = (i / n) * TAU, q = ((i + 1) / n) * TAU; a.tube(Math.cos(t) * r, Math.sin(t) * r, z, Math.cos(q) * r, Math.sin(q) * r, z, 0.09, red, 0.09, 5); }
      for (let i = 0; i < 12; i++) { const t = (i / 12) * TAU, c = Math.cos(t), s = Math.sin(t); for (const z of [-1, 1]) a.tube(0, 0, z * 1.2, c * R, s * R, z, 0.05, wire, 0.05, 4); a.tube(c * R, s * R, -1, c * R, s * R, 1, 0.07, red, 0.07, 5); for (const z of [-1.1, 1.1]) for (const r of [R, R * 0.8, R * 0.62]) a.blob(c * r, s * r, z, 0.11, 0.11, 0.11, a.flat([0xffe080, 0xff70a0, 0x70e0ff][i % 3], 1), i, 0, 5, 3); }
    }), this.mat);
  }
  update(g: Game, eye: { x: number; z: number }, dt: number) {
    this.t += dt; for (const { mesh } of this.kinds.values()) mesh.count = 0;
    for (const v of vermin(g)) {
      const size = v.rat ? 0.17 + v.tint * 0.05 : 0.14 + v.tint * 0.07, hue = v.rat ? TINTS.rats![Math.floor(v.tint * 97) % 3] : [0x6a3a1c, 0x4a2814, 0x7a4a20][Math.floor(v.tint * 97) % 3];
      // Sprayed, it hops, rolls onto its back and kicks until it shrivels away.
      const d = v.die, over = Math.min(1, d * 3.5), kick = d ? Math.sin(this.t * 46 + v.tint * 9) * 0.35 * Math.max(0, 1 - d) : v.go > 0 ? Math.sin(this.t * 40 + v.tint * 30) * 0.15 : 0;
      const lift = d ? Math.sin(Math.min(1, d * 2.6) * Math.PI) * 0.12 + over * size * (v.rat ? 0.6 : 0.34) : 0, left = 1 - Math.max(0, d - 0.9) / 0.4;
      this.put(v.rat ? 'rat' : 'roach', v.x, v.y + 0.005 + lift * left, v.z, v.yaw + kick + d * 2, size * Math.max(0.05, left), hue, over * Math.PI);
    }
    if (!g.city.life) { this.show(); return; }
    this.wheels ??= g.city.landmarks.filter(m => m.kind === 'ferris').map(m => { const hub = this.wheel(); hub.position.set(m.x, 12, m.z); this.group.add(hub); return { hub, x: m.x, z: m.z }; });
    for (const w of this.wheels) { const d = Math.hypot(w.x - eye.x, w.z - eye.z); w.hub.visible = d < 190; if (d > 190) continue; const turn = this.t * 0.12; w.hub.rotation.z = turn; for (let i = 0; i < 12; i++) { const t = turn + (i / 12) * TAU; this.put('gondola', w.x + Math.cos(t) * 9, 12 + Math.sin(t) * 9, w.z, 0, 1, [0xe05048, 0xf0b840, 0x48a0c0, 0x68b060][i % 4]); } }
    for (const [b, who] of beasts(g)) {
      const hues = TINTS[b.kind]!, hue = hues[Math.floor(b.tint * 97) % hues.length], size = SIZE[b.kind] * (b.kind === 'dog' ? 0.65 + b.tint * 0.6 : 0.9 + b.tint * 0.2);
      if (BIRDS.has(b.kind)) { if (b.mode === 'fly' || b.mode === 'land') this.put(Math.floor(b.step * (b.kind === 'sparrows' ? 18 : b.kind === 'gulls' ? 5 : 11)) % 2 && !(b.kind === 'gulls' && b.step % 5 > 1.5) ? 'down' : 'up', b.x, b.y, b.z, b.yaw, size, hue); else { const peck = b.mode === 'rest' && Math.sin(this.t * 7 + b.tint * 40) > 0.55 ? -0.6 : 0; this.put('perch', b.x, b.y + (b.kind === 'sparrows' && b.mode === 'go' ? Math.abs(Math.sin(b.step * 14)) * 0.05 : 0), b.z, b.yaw, size, hue, peck); } }
      else if (b.kind === 'rats') this.put('rat', b.x, b.y, b.z, b.yaw + (b.mode === 'go' ? Math.sin(b.step * 22) * 0.12 : 0), size, hue);
      else { const f = b.mode === 'rest' ? (b.tint < 0.3 && b.t < 1 ? '0' : 'sit') : ['0', '1', '0', '2'][Math.floor((b.step / size) * 2.4) % 4]; this.put(`${b.kind}${f}`, b.x, b.y, b.z, b.yaw, size, hue); }
      if (who) { const hx = who.x - Math.cos(who.yaw) * 0.25, hz = who.z + Math.sin(who.yaw) * 0.25, hy = who.y + 0.85, nx = b.x - Math.sin(b.yaw) * size * 0.6, nz = b.z - Math.cos(b.yaw) * size * 0.6, ny = b.y + size * 1.05, dx = nx - hx, dy = ny - hy, dz = nz - hz, flat = Math.hypot(dx, dz); this.put('lead', hx, hy, hz, Math.atan2(dx, dz), 1, 0xffffff, -Math.atan2(dy, flat), Math.hypot(flat, dy)); }
    }
    props(g, (item, a, tint) => { if ((a.x - eye.x) ** 2 + (a.z - eye.z) ** 2 < 3600) this.put(item, a.x, a.y, a.z, a.yaw, 1, [0xe8e4d8, 0xf0d060, 0xe08060, 0x80c0d0, 0xc0a0d8, 0x90c880][Math.abs(tint) % 6]); });
    for (const b of balls(g)) this.put('ball', b.x, b.y, b.z, this.t * 3, 1, 0xffffff, this.t * 5);
    this.show();
  }
  private show() {
    for (const { mesh } of this.kinds.values()) { mesh.visible = mesh.count > 0; if (mesh.visible) { mesh.instanceMatrix.needsUpdate = true; mesh.instanceColor!.needsUpdate = true; } }
  }
}
