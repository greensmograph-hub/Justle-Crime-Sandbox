import * as THREE from 'three';
import { crankOf, cycleOf } from '../game/bicycles';
import { SPECS } from '../game/carPhysics';
import type { Game } from '../game/game';
import type { Car } from '../game/traffic';
import { TIERS, shownIn } from '../interiors/onShow';
import { DRESS, bicycles, plainFit, type Fit, type Grade } from '../sim/bicycles';
import { lotFrame, lotOf } from '../world/city';
import { placeY } from '../world/interior';
import { BICYCLE, BICYCLE_DATA } from './bicycleData';
import { MeshBuilder } from './mesh';
import { pedalAt } from './pedaling';
import type { Load } from './people';
import { Shape } from './shape';

/** Drawn at once, how near one has moving parts, and how near the ones on show in a shop are drawn at all. */
const MOST = 64, NEAR = 26, SHOWN = 34;
/** The tires of the model float this far above the ground. */
const LOW = BICYCLE.axle - BICYCLE.r;
/** The steering axis, leaning back. */
const HEAD = new THREE.Vector3(0, Math.cos(0.33), Math.sin(0.33));
const PAINT = 0, RUBBER = 1, METAL = 2, GLOW = 0.45;
const COLOR = { rust: 0x6a4a34, tire: 0x26282c, rim: 0xc4c8cc, saddle: 0x2a2624, metal: 0xaab0b4, dark: 0x2a2c30 };
type Piece = keyof typeof BICYCLE.pieces;
type Part = 'frame' | 'saddle' | 'fork' | 'tire' | 'rim' | 'crank' | 'pedal' | 'far' | 'basket' | 'guards' | 'pegs' | 'cards' | 'chain' | 'lights' | 'stand';
const unpacked = new Response(new Blob([Uint8Array.from(atob(BICYCLE_DATA), c => c.charCodeAt(0))]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer();

/** One piece of the model, or only what it has of some materials. The ones in `tinted` take the color of the bicycle. */
function read(raw: ArrayBuffer, piece: Piece, tinted: number[], only: number[] = [PAINT, RUBBER, METAL]) {
  const [at, n, count] = BICYCLE.pieces[piece], m = new MeshBuilder(), src = new Int16Array(raw, at, n * 3 + count), light = new Uint8Array(raw, at + (n * 3 + count) * 2, n), mat = new Uint8Array(raw, at + (n * 3 + count) * 2 + n, n), pos = new Float32Array(n * 3), as = new Int32Array(n).fill(-1);
  for (let c = 0; c < 3; c++) for (let i = 0, v = 0; i < n; i++) pos[i * 3 + c] = (v += src[c * n + i]) / BICYCLE.unit;
  const corner = (i: number) => { if (as[i] < 0) { const t = tinted.includes(mat[i]); m.pen({ tex: 'white', color: t ? 0xffffff : mat[i] === RUBBER ? COLOR.dark : COLOR.metal, glow: GLOW, tint: t ? 1 : 0 }); as[i] = m.vert(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2], 0, 0, light[i] / 220); } return as[i]; };
  for (let i = 0, v = 0, t: number[] = []; i < count; i++) { t.push(v += src[n * 3 + i]); if (t.length < 3) continue; if (only.includes(mat[t[0]])) m.tri(corner(t[0]), corner(t[1]), corner(t[2])); t = []; }
  return m.build();
}
/** Something made here, around the middle of the bicycle unless said otherwise. White takes the color of the bicycle. */
function drawn(draw: (a: Shape) => void) { const m = new MeshBuilder(); draw(new Shape(m, 0, 0, 0, 1, 0, 0, 1, GLOW, false, false)); return m.build(); }
const ring = (a: Shape, x: number, y: number, z: number, r: number, thick: number, p: Parameters<Shape['tube']>[7], n: number, from = 0, to = Math.PI * 2) => { for (let i = 0; i < n; i++) { const t = from + ((to - from) * i) / n, q = from + ((to - from) * (i + 1)) / n; a.tube(x, y + Math.sin(t) * r, z - Math.cos(t) * r, x, y + Math.sin(q) * r, z - Math.cos(q) * r, thick, p, thick, 4); } };
const tint = (a: Shape) => ({ ...a.flat(0xffffff), tint: 1 });
function shapes(raw: ArrayBuffer): Record<Part, THREE.BufferGeometry> {
  const { front: F, back: B, axle: A, r: R, crank: [cy, cz] } = BICYCLE;
  return {
    frame: read(raw, 'frame', [PAINT]), saddle: read(raw, 'saddle', [PAINT, RUBBER, METAL]), fork: read(raw, 'fork', [PAINT]), tire: read(raw, 'wheel', [RUBBER], [RUBBER]), rim: read(raw, 'wheel', [METAL, PAINT], [METAL, PAINT]), crank: read(raw, 'crank', []), pedal: read(raw, 'pedal', []),
    // From afar: two hoops, five tubes, a saddle and bars.
    far: drawn(a => {
      const c = tint(a), k = a.flat(COLOR.tire), rod = (y0: number, z0: number, y1: number, z1: number, t = 0.022) => a.tube(0, y0, z0, 0, y1, z1, t, c, t, 4); for (const z of [-F, B]) ring(a, 0, A, z, R * 0.95, 0.024, k, 10);
      rod(cy, cz, 0.76, 0.18); rod(0.7, 0.16, 0.74, -0.42); rod(cy, cz, 0.68, -0.44); rod(A, B, cy, cz, 0.014); rod(A, B, 0.7, 0.16, 0.014); rod(A, -F, 0.92, -0.44); a.box(-0.06, 0.78, 0.08, 0.06, 0.83, 0.3, k); a.tube(-0.22, 1.0, -0.36, 0.22, 1.0, -0.36, 0.014, k, 0.014, 4);
    }),
    // On the bars, about the front hub.
    basket: drawn(a => {
      const w = a.flat(0x8a8e92), y0 = 0.48, y1 = 0.72, z0 = -0.24, z1 = 0.1; for (const y of [y0, (y0 + y1) / 2, y1]) { const g = y === y0 ? 0.03 : 0, t = y === y1 ? 0.008 : 0.005; for (const x of [-0.2 + g, 0.2 - g]) a.tube(x, y, z0 + g, x, y, z1 - g, t, w, t, 4); for (const z of [z0 + g, z1 - g]) a.tube(-0.2 + g, y, z, 0.2 - g, y, z, t, w, t, 4); }
      for (let i = 0; i <= 5; i++) { const x = -0.2 + i * 0.08; for (const z of [z0, z1]) a.tube(x * 0.85, y0, z === z0 ? z0 + 0.03 : z1 - 0.03, x, y1, z, 0.004, w, 0.004, 3); a.tube(x * 0.85, y0, z0 + 0.03, x * 0.85, y0, z1 - 0.03, 0.004, w, 0.004, 3); } for (let i = 1; i < 4; i++) for (const s of [-1, 1]) { const z = z0 + i * 0.085; a.tube(s * 0.17, y0, z, s * 0.2, y1, z, 0.004, w, 0.004, 3); }
      for (const s of [-1, 1]) a.tube(s * 0.07, 0.02, -0.01, s * 0.12, y0, -0.08, 0.007, w, 0.007, 4);
    }),
    // One wheel's, about its hub.
    guards: drawn(a => { const c = tint(a), n = 9, r = R + 0.035; for (let i = 0; i < n; i++) { const t = 0.55 + (i * 2.3) / n, q = 0.55 + ((i + 1) * 2.3) / n, at = (k: number, x: number, d = 0) => [x, Math.sin(k) * (r + d), -Math.cos(k) * (r + d)]; a.quad(at(t, -0.035), at(t, 0.035), at(q, 0.035), at(q, -0.035), c); a.quad(at(q, -0.035), at(q, 0.035), at(t, 0.035), at(t, -0.035), c, 0.6); } for (const s of [-1, 1]) a.tube(s * 0.05, 0, 0, s * 0.034, Math.sin(2.75) * r, -Math.cos(2.75) * r, 0.005, a.flat(COLOR.metal), 0.005, 4); }),
    pegs: drawn(a => { for (const s of [-1, 1]) { a.tube(s * 0.06, 0, 0, s * 0.17, 0, 0, 0.02, a.flat(COLOR.metal), 0.02, 8, true); } }),
    cards: drawn(a => { for (const [t, c] of [[0.9, 0xf4f0e4], [2.6, 0xe8503c], [4.6, 0xf4f0e4]]) { const y = Math.sin(t) * 0.2, z = -Math.cos(t) * 0.2; a.box(0.018, y - 0.045, z - 0.03, 0.022, y + 0.045, z + 0.03, a.flat(c)); a.box(-0.022, y - 0.045, z - 0.03, -0.018, y + 0.045, z + 0.03, a.flat(c)); } }),
    lights: drawn(a => { const c = { ...a.flat(0xffffff, 1), tint: 1 }; for (const x of [-0.02, 0.02]) for (let i = 0; i < 14; i++) { const t = (i / 14) * Math.PI * 2, y = Math.sin(t) * R * 0.78, z = -Math.cos(t) * R * 0.78; a.box(x - 0.006, y - 0.012, z - 0.012, x + 0.006, y + 0.012, z + 0.012, c, c, true); } }),
    // Through the back wheel and round the frame, with its padlock.
    chain: drawn(a => { const c = a.flat(0x7a8088), n = 12; for (let i = 0; i < n; i++) { const p = (k: number) => { const t = (k / n) * Math.PI * 2; return [Math.cos(t) * 0.1, 0.44 + Math.sin(t) * 0.1 - 0.05 * Math.cos(t), 0.4 + Math.sin(t) * 0.09]; }, [x, y, z] = p(i), [u, v, w] = p(i + 1); a.tube(x, y, z, u, v, w, 0.014, c, 0.014, 5); } a.block(-0.13, 0.34, 0.36, -0.085, 0.4, 0.42, a.flat(0xc8a040), undefined, 0.008); }),
    stand: drawn(a => a.tube(-0.05, 0.22, 0.12, -0.19, 0.012, 0.2, 0.01, a.flat(COLOR.metal), 0.01, 5)),
  };
}
const hex = (list: readonly { hex: number }[], i: number | undefined, plain: number) => (i === undefined ? plain : list[i]?.hex ?? plain);

/** Every bicycle near the player: ridden, parked, in traffic, indoors and for sale. One instanced draw for each part that is in sight, in the material of the rest of the city. */
export class BicycleView {
  readonly group = new THREE.Group(); /** What is in the baskets, for CrateView. */ readonly crates: { kind: Load | 'furn'; at: THREE.Matrix4 }[] = [];
  private parts = new Map<Part, THREE.InstancedMesh>(); private B = new THREE.Matrix4(); private M = new THREE.Matrix4(); private W = new THREE.Matrix4(); private T = new THREE.Matrix4(); private E = new THREE.Euler(0, 0, 0, 'YXZ'); private C = new THREE.Color(); private D = new THREE.Color();
  constructor(mat: THREE.Material) {
    void unpacked.then(raw => { for (const [k, geo] of Object.entries(shapes(raw))) { const i = new THREE.InstancedMesh(geo, mat, MOST * 2); i.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(MOST * 6).fill(1), 3); i.frustumCulled = false; i.count = 0; i.visible = false; this.parts.set(k as Part, i); this.group.add(i); } });
  }
  private put(p: Part, m: THREE.Matrix4, color: THREE.Color | number = 0xffffff) { const i = this.parts.get(p)!; if (i.count >= MOST * 2) return; i.setColorAt(i.count, typeof color === 'number' ? this.C.setHex(color) : color); i.setMatrixAt(i.count++, m); }
  /** Draws one standing on matrix B. */
  private one(fit: Fit, grade: Grade, far: boolean, o: { steer?: number; front?: number; back?: number; crank?: number; chained?: boolean; stand?: boolean; crate?: Load | 'furn' | null } = {}) {
    const { B, M, W, T, D } = this, { front, back, axle, r, crank: [cy, cz] } = BICYCLE, paint = D.setHex(hex(DRESS.frame.from, fit.frame, 0xb03a2c)); if (!grade) paint.lerp(this.C.setHex(COLOR.rust), 0.4);
    B.multiply(T.makeTranslation(0, -LOW, 0)); if (far) { this.put('far', B, paint); return; }
    this.put('frame', B, paint); this.put('saddle', B, hex(DRESS.saddle.from, fit.saddle, COLOR.saddle));
    if (o.stand) this.put('stand', B); if (o.chained) this.put('chain', B);
    const turn = (a: number) => a % (Math.PI * 2), wheel = (a: number) => {
      M.copy(W).multiply(T.makeRotationX(-turn(a))); if (fit.lights !== undefined) this.put('lights', M, hex(DRESS.lights.from, fit.lights, 0xffffff)); if (fit.cards) this.put('cards', M);
      if (fit.pegs) this.put('pegs', W); if (fit.guards) this.put('guards', W, paint);
      M.multiply(T.makeScale(r, r, r)); this.put('tire', M, hex(DRESS.tires.from, fit.tires, COLOR.tire)); this.put('rim', M, hex(DRESS.rims.from, fit.rims, grade ? COLOR.rim : 0x9a8c7c));
    };
    W.copy(B).multiply(T.makeTranslation(0, axle, back)); wheel(o.back ?? 0);
    W.copy(B).multiply(T.makeTranslation(0, axle, -front)); if (o.steer) W.multiply(T.makeRotationAxis(HEAD, -o.steer));
    if (fit.fork === undefined) this.put('fork', W, paint); else this.put('fork', W, hex(DRESS.fork.from, fit.fork, 0));
    if (fit.basket) { this.put('basket', W); if (o.crate) this.crates.push({ kind: o.crate, at: new THREE.Matrix4().makeScale(0.6, 0.6, 0.6).setPosition(0, 0.49, -0.07).premultiply(W) }); }
    wheel(o.front ?? 0);
    const c = o.crank ?? 0; W.copy(B).multiply(T.makeTranslation(0, cy, cz)); this.put('crank', M.copy(W).multiply(T.makeRotationX(-turn(c))));
    for (const s of [1, -1]) { const [f, u] = pedalAt(c, s); this.put('pedal', M.copy(W).multiply(T.makeTranslation(s * BICYCLE.out, u, -f))); }
  }
  private ride(g: Game, c: Car, far: boolean) {
    const y = cycleOf(c), parked = c.mode === 'parked' && !c.knocked && !c.down, own = y.id === undefined ? undefined : bicycles(g.sim).find(b => b.id === y.id), h = own?.crate, lean = c.down ? 1.42 : parked ? 0.1 : c.roll;
    this.B.makeRotationFromEuler(this.E.set(parked || c.down ? 0 : c.pitch, c.yaw, lean)).setPosition(c.x, c.y + (c.air ?? 0) + (c.down ? 0.2 : 0), c.z);
    this.one(y.fit, y.grade, far, { steer: c.down ? 0.5 : c.mode === 'parked' ? 0 : Math.max(-0.6, Math.min(0.6, c.steer)), front: c.turnF, back: c.turnR, crank: c.mode === 'parked' ? 0.6 : crankOf(g, c), chained: parked && (y.chained || (!!own && !!y.fit.lock)), stand: parked, crate: h ? h.furn ? 'furn' : h.item : null });
  }
  private still(x: number, y: number, z: number, yaw: number, fit: Fit, grade: Grade, far: boolean, o = {}) { this.B.makeRotationY(yaw).setPosition(x, y, z); this.one(fit, grade, far, o); }
  update(g: Game, camera: THREE.Camera, reach: number) {
    this.crates.length = 0; if (!this.parts.size) return; for (const i of this.parts.values()) i.count = 0;
    const eye = camera.position, look = camera.getWorldDirection(new THREE.Vector3()), t = g.traffic, off = (x: number, z: number) => { const dx = x - eye.x, dz = z - eye.z; return dx * look.x + dz * look.z < -3 ? Infinity : Math.hypot(dx, dz); };
    for (const c of t.cars) { if (!SPECS[c.kind].pedal || (t.shown && c !== t.shown && off(c.x, c.z) < 5)) continue; const d = off(c.x, c.z); if (d < reach) this.ride(g, c, d > NEAR && c !== g.driving); }
    for (const b of bicycles(g.sim)) if (b.in !== undefined && off(b.x, b.z) < SHOWN) this.still(b.x, b.y ?? 0, b.z, b.yaw, b.fit, b.grade, false, { stand: true, crate: b.crate ? b.crate.furn ? 'furn' : b.crate.item : null });
    // On show in the shops, and on the racks of the player's own.
    for (const l of Object.keys(g.sim.state.x.bicycles.lots ?? {})) { const lot = g.city.lots[+l]; if (off((lot.x0 + lot.x1) / 2, (lot.z0 + lot.z1) / 2) < SHOWN) for (const q of shownIn(lot)) { const d = off(q.x, q.z); if (d < SHOWN) this.still(q.x, q.y, q.z, q.yaw, plainFit(q.seed, q.grade), q.grade, d > 9); } }
    const left = new Map<number, number>();
    for (const f of g.sim.state.furn) {
      if (f.kind !== 'bikerack') continue; const fr = lotFrame(g.city.lots[lotOf(f.lot)]), [x, z] = fr.at(f.u, f.v), n = left.get(f.lot) ?? g.sim.bizAt(f.lot)?.store.bicycles ?? 0; if (off(x, z) > SHOWN) continue;
      let [u, v] = [1, 0]; for (let i = 0; i < f.rot; i++) [u, v] = [-v, u]; const [ax, az] = fr.at(f.u + u, f.v + v), y = placeY(g.city, f.lot) + 0.02;
      for (let i = 0; i < Math.min(TIERS.length, n); i++) this.still(x, y + TIERS[i], z, Math.atan2(-(ax - x), -(az - z)), plainFit(f.id * 31 + n - i, 1), 1, false); left.set(f.lot, Math.max(0, n - TIERS.length));
    }
    for (const i of this.parts.values()) { i.visible = i.count > 0; if (i.visible) { i.instanceMatrix.needsUpdate = true; i.instanceColor!.needsUpdate = true; } }
  }
}
