/**
 * The car being taken apart, in the garage: the real car model, cut into the parts that come off it. It is drawn like the
 * race, into the main canvas and copied into the window before the city is drawn over it. The car is at the origin with
 * its nose toward -z.
 */
import * as THREE from 'three';
import { SPECS, type CarKind } from '../game/carPhysics';
import type { Car } from '../game/traffic';
import { geometry, UNIT, wheelSpots, type CarModels } from './carModels';
import { carMaterial, COLS, dressRow, hinge, HARMED } from './cars';
import { garageLight, garageSet } from './garageSet';
import { MeshBuilder } from './mesh';
import { uniforms, type PsxRenderer } from './psx';
import { Shape } from './shape';
import { KIND } from './vehicles';

/** What the picture has to know about the job, each frame. */
export interface Scene {
  /** A new one for every car. */ car: Pick<Car, 'kind' | 'color' | 'tune' | 'harm'>;
  /** Parts that have come away, in order. */ gone: readonly string[];
  /** The section in hand and, within it, which door or wheel. */ on: string | null; sub: number;
  /** The part being pulled or hoisted, and how far, 0 to 1. */ pulled: string | null; progress: number; /** How hard the engine is swinging, 0 to 1. */ swing: number; clock: number; shake: number;
}

type V3 = [number, number, number];
// ---------- cutting the meshes ----------
type Corner = number[]; // x y z u v shade
interface Plane { axis: 0 | 1 | 2; at: number; /** Which side is kept: below (-1) or above (1). */ keep: -1 | 1 }
const between = (a: Corner, b: Corner, t: number) => a.map((v, i) => v + (b[i] - v) * t);
function halve(poly: Corner[], p: Plane): [Corner[], Corner[]] {
  const inside: Corner[] = [], outside: Corner[] = [];
  poly.forEach((a, i) => {
    const b = poly[(i + 1) % poly.length], da = (a[p.axis] - p.at / UNIT) * p.keep, db = (b[p.axis] - p.at / UNIT) * p.keep;
    (da >= 0 ? inside : outside).push(a); if ((da >= 0) !== (db >= 0)) { const c = between(a, b, da / (da - db)); inside.push(c); outside.push(c); }
  });
  return [inside, outside];
}
function build(polys: Corner[][]): THREE.BufferGeometry | null {
  const n = polys.reduce((a, p) => a + p.length, 0); if (!n) return null;
  const pos = new Int16Array(n * 4), uv = new Uint16Array(n * 2), light = new Uint8Array(n), idx: number[] = []; let at = 0;
  for (const p of polys) { p.forEach((c, i) => { pos.set([Math.round(c[0]), Math.round(c[1]), Math.round(c[2])], (at + i) * 4); uv.set([Math.round(c[3]), Math.round(c[4])], (at + i) * 2); light[at + i] = Math.round(c[5]); if (i > 1) idx.push(at, at + i - 1, at + i); }); at += p.length; }
  return geometry(pos, uv, new Uint16Array(idx), light);
}
/** Splits a mesh into what is within all the planes and the rest. `take` says which faces may come away at all. */
export function cut(g: THREE.BufferGeometry, planes: Plane[], take: (tri: Corner[]) => boolean = () => true): [THREE.BufferGeometry | null, THREE.BufferGeometry | null] {
  const pos = g.attributes.position.array, uv = g.attributes.uv.array, light = g.attributes.shade.array, idx = g.index!.array, part: Corner[][] = [], rest: Corner[][] = [];
  for (let i = 0; i < idx.length; i += 3) {
    const tri = [idx[i], idx[i + 1], idx[i + 2]].map(k => [pos[k * 4], pos[k * 4 + 1], pos[k * 4 + 2], uv[k * 2], uv[k * 2 + 1], light[k]]);
    if (!take(tri)) { rest.push(tri); continue; }
    let poly = tri; for (const p of planes) { const [a, b] = halve(poly, p); if (b.length > 2) rest.push(b); poly = a; if (poly.length < 3) break; }
    if (poly.length > 2) part.push(poly);
  }
  return [build(part), build(rest)];
}
/** Faces that look mostly up (or down, as the pack winds them either way). */
const flatish = (t: Corner[]) => { const [a, b, c] = t, x1 = b[0] - a[0], y1 = b[1] - a[1], z1 = b[2] - a[2], x2 = c[0] - a[0], y2 = c[1] - a[1], z2 = c[2] - a[2], nx = y1 * z2 - z1 * y2, ny = z1 * x2 - x1 * z2, nz = x1 * y2 - y1 * x2; return Math.abs(ny) > 0.45 * Math.hypot(nx, ny, nz); };
const box = (x0: number, x1: number, y0: number, y1: number, z0: number, z1: number): Plane[] => [{ axis: 0, at: x0, keep: 1 }, { axis: 0, at: x1, keep: -1 }, { axis: 1, at: y0, keep: 1 }, { axis: 1, at: y1, keep: -1 }, { axis: 2, at: z0, keep: 1 }, { axis: 2, at: z1, keep: -1 }];

/** Where things are on a kind of car, in metres. */
export function layout(kind: CarKind) {
  const s = SPECS[kind], k = KIND[kind], doors = k.parts.filter(p => p.row !== undefined), gate = k.parts.filter(p => p.row === undefined), door = doors.length ? doors[0].at[2] : -s.len * 0.17;
  const nose = -s.len / 2, cowl = Math.max(nose + 0.45, door - 0.06), bay = (nose + cowl) / 2 + 0.05;
  return { s, doors, gate, door, nose, cowl, bay, wheels: wheelSpots(kind), bike: s.bike };
}

// ---------- the parts that aren't in the model ----------
const CHROME = 0xb8bec6, BLOCK = 0x777d86, DARK = 0x1a1b1e, RUBBER = 0x16161a, RED = 0xc23a2c, RUST = 0x7a4a30;
const mesh = (material: THREE.Material, draw: (a: Shape) => void): THREE.Mesh => { const m = new MeshBuilder(); draw(new Shape(m, 0, 0, 0, 1, 0, 0, 1, 0.85, false, false)); const o = new THREE.Mesh(m.build(), material); o.frustumCulled = false; o.matrixAutoUpdate = false; return o; };
function engine(a: Shape, k = 1) {
  const c = (v: number) => a.flat(v), steel = a.tex('steel', BLOCK, 0.5);
  a.block(-0.24 * k, -0.2, -0.3 * k, 0.24 * k, 0.04, 0.3 * k, steel, steel, 0.03); a.block(-0.22 * k, -0.27, -0.24 * k, 0.22 * k, -0.2, 0.24 * k, c(DARK)); // block and sump
  for (const x of [-0.14, 0.14]) { a.block(x * k - 0.09, 0.04, -0.28 * k, x * k + 0.09, 0.13, 0.28 * k, steel); a.block(x * k - 0.075, 0.13, -0.26 * k, x * k + 0.075, 0.18, 0.26 * k, c(RED), c(RED), 0.02); for (let i = 0; i < 4; i++) a.can(x * k, (-0.19 + i * 0.127) * k, 0.018, 0.18, 0.2, c(CHROME), c(CHROME), 6); }
  for (let i = 0; i < 4; i++) for (const s of [-1, 1]) { const z = (-0.19 + i * 0.127) * k; a.tube(0, 0.22, z, s * 0.15 * k, 0.11, z, 0.028, c(CHROME), 0.028, 6); a.tube(s * 0.24 * k, -0.02, z, s * 0.31 * k, -0.2, z + 0.05, 0.022, c(RUST), 0.022, 5); }
  a.block(-0.08, 0.18, -0.16 * k, 0.08, 0.25, 0.16 * k, c(BLOCK), c(CHROME), 0.03); a.can(0, 0, 0.11 * k, 0.25, 0.29, c(DARK), c(CHROME), 12); // intake and filter
  for (const [y, z, r] of [[-0.14, -0.32, 0.09], [0.06, -0.32, 0.055], [-0.02, -0.32, 0.045]] as const) { const x = y === -0.02 ? 0.17 : y === 0.06 ? -0.14 : 0; a.tube(x, y, z * k - 0.03, x, y, z * k + 0.01, r, c(DARK), r, 12, true); a.tube(x, y, z * k - 0.045, x, y, z * k - 0.03, r * 0.35, c(CHROME), r * 0.35, 8, true); }
  a.tube(-0.14, 0.1, -0.35 * k, 0, -0.05, -0.35 * k, 0.012, c(RUBBER), 0.012, 4); a.tube(0.17, 0.02, -0.35 * k, 0.03, -0.2, -0.35 * k, 0.012, c(RUBBER), 0.012, 4);
  a.tube(-0.1, 0.16, 0.2 * k, -0.2, 0.24, 0.34 * k, 0.02, c(RUBBER), 0.02, 5); a.tube(0.12, 0.02, -0.24 * k, 0.2, 0.2, -0.36 * k, 0.035, c(RUBBER), 0.035, 7);
}
function battery(a: Shape) {
  const c = (v: number) => a.flat(v); a.block(-0.13, -0.1, -0.09, 0.13, 0.09, 0.09, c(0x22242a), c(0x2f6fb0), 0.015); a.box(-0.131, -0.03, -0.091, 0.131, 0.02, 0.091, c(0xd8d4c8));
  for (const [x, v] of [[-0.08, DARK], [0.08, RED]] as const) { a.can(x, 0, 0.022, 0.09, 0.13, c(CHROME), c(CHROME), 8); a.box(x - 0.035, 0.11, -0.02, x + 0.035, 0.14, 0.02, c(v)); a.tube(x, 0.125, 0, x * 1.9, 0.08, -0.17, 0.012, c(v), 0.012, 5); }
}
function stereo(a: Shape) {
  const c = (v: number) => a.flat(v); a.block(-0.13, -0.05, -0.11, 0.13, 0.05, 0.08, c(0x2a2c32), c(0x3a3d44), 0.01); a.box(-0.1, -0.025, 0.08, 0.04, 0.025, 0.086, a.flat(0x45e36b, 1)); for (const x of [0.075, 0.108]) a.tube(x, 0, 0.08, x, 0, 0.1, 0.016, c(CHROME), 0.012, 8, true);
  for (const [x, v] of [[-0.06, RED], [0, 0xd8c020], [0.06, 0x2a60c0]] as const) { a.tube(x, 0, -0.11, x * 1.5, -0.09, -0.19, 0.008, c(v), 0.008, 4); a.tube(x * 1.5, -0.09, -0.19, x * 0.6, -0.2, -0.2, 0.008, c(v), 0.008, 4); }
}
/** Along the car from the engine to the back bumper, hung from y = 0, `len` long. */
function exhaust(a: Shape, len: number) {
  const pipe = a.tex('steel', 0x8a7a6c, 0.6), can = a.tex('steel', 0x9aa0a8, 0.6);
  a.tube(0.05, 0, 0, 0.32, 0, len * 0.22, 0.04, a.flat(RUST), 0.04, 7); a.tube(0.32, 0, len * 0.22, 0.32, 0, len * 0.5, 0.038, pipe, 0.038, 7);
  a.tube(0.32, 0, len * 0.5, 0.32, 0, len * 0.66, 0.085, a.flat(RUST), 0.085, 10, true); a.tube(0.32, 0, len * 0.66, 0.4, 0, len * 0.76, 0.038, pipe, 0.038, 7);
  a.tube(0.4, 0, len * 0.76, 0.4, 0, len * 0.92, 0.12, can, 0.12, 12, true); a.tube(0.4, 0, len * 0.92, 0.4, 0, len, 0.042, a.flat(CHROME), 0.046, 9);
  for (const z of [0.3, 0.72]) a.tube(0.33, 0, len * z, 0.3, 0.14, len * z, 0.01, a.flat(RUBBER), 0.01, 4);
}
/** What is left on the axle when a wheel is off: the disc, its caliper and five studs. Its axle runs along x, outward to +x. */
function hub(a: Shape, r: number) {
  const c = (v: number) => a.flat(v); a.tube(-0.1, 0, 0, -0.06, 0, 0, r * 0.55, c(0x9a9ea4), r * 0.55, 14, true); a.tube(-0.06, 0, 0, -0.02, 0, 0, r * 0.22, c(RUST), r * 0.2, 10, true);
  for (let i = 0; i < 5; i++) { const t = (i / 5) * Math.PI * 2; a.tube(-0.02, Math.cos(t) * r * 0.14, Math.sin(t) * r * 0.14, 0.05, Math.cos(t) * r * 0.14, Math.sin(t) * r * 0.14, 0.012, c(CHROME), 0.012, 5, true); }
  a.block(-0.12, r * 0.22, -r * 0.3, -0.03, r * 0.6, r * 0.3, c(RED), c(RED), 0.02);
}

// ---------- the scene ----------
interface Loose { key: string; /** Pieces of the batch and their place on the car. */ inst: [number, THREE.Matrix4][]; meshes: [THREE.Mesh, THREE.Matrix4][]; /** Its middle, on the car. */ mid: V3; /** Where and how it lies once it is off. */ pile: V3; lie: [number, number]; /** How far a whole pull takes it. */ pull: V3 }
const FALL = 0.7;

export class BreakerScene {
  private scene = new THREE.Scene(); private camera = new THREE.PerspectiveCamera(40, 1.4, 0.1, 60);
  private table = new Float32Array(HARMED * COLS * 4); private harmTex = new THREE.DataTexture(this.table, COLS, HARMED, THREE.RGBAFormat, THREE.FloatType); private carLook: THREE.ShaderMaterial;
  private job: Scene['car'] | null = null; private rig = new THREE.Group(); private batch: THREE.BatchedMesh | null = null; private loose = new Map<string, Loose>(); private fixed: [number, THREE.Matrix4][] = []; private hubs: THREE.Mesh[] = []; private deck: THREE.Mesh; private legs: THREE.Mesh; private stand: THREE.Mesh; private crane: THREE.Group; private chain: THREE.Mesh;
  private lift = 0; private eye = new THREE.Vector3(); private look = new THREE.Vector3(); private fell = new Map<string, number>(); private place = layout('sedan'); private crop = { x: 0, y: 0, w: 1, h: 1, W: 1, H: 1 };
  /** Parts that hit the floor since this was last read, and where, in the picture's 0 to 1. */ landed: { key: string; at: [number, number] }[] = [];
  constructor(private material: THREE.Material, private models: CarModels) {
    this.harmTex.needsUpdate = true; this.carLook = carMaterial(models, this.harmTex); this.camera.rotation.order = 'YXZ';
    const set = new THREE.Mesh(garageSet({ hoist: false, lift: false }), material); set.frustumCulled = false;
    // A scissor lift flush with the floor, so that nothing stands between the eye and the car. A bike goes on a table.
    this.deck = mesh(material, a => { for (const s of [-1, 1]) { a.block(s * 0.52 - 0.13, 0.11, -1.25, s * 0.52 + 0.13, 0.2, 1.25, a.tex('steel', 0x2a5aa0, 1), a.flat(0x25272b), 0.02); for (const e of [-1, 1]) a.box(s * 0.52 - 0.1, 0.2, e * 0.9 - 0.1, s * 0.52 + 0.1, 0.23, e * 0.9 + 0.1, a.flat(RUBBER)); } });
    this.legs = mesh(material, a => { for (const x of [-0.56, -0.48, 0.48, 0.56]) for (const e of [-1, 1]) a.tube(x, 0, -0.8 * e, x, 1, 0.8 * e, 0.028, a.flat(0xd8a820), 0.028, 6, true); for (const x of [-0.52, 0.52]) a.tube(x - 0.09, 0.5, 0, x + 0.09, 0.5, 0, 0.03, a.flat(CHROME), 0.03, 8, true); });
    this.stand = mesh(material, a => { a.block(-0.3, -0.07, -0.95, 0.3, 0, 0.95, a.tex('steel', 0xb02a22, 1), a.flat(0x25272b), 0.02); a.box(-0.14, -0.4, -0.3, 0.14, -0.07, 0.3, a.flat(DARK)); });
    this.chain = mesh(material, a => { for (let i = 0; i < 20; i++) a.box(-(i % 2 ? 0.022 : 0.008), -i / 20 - 0.05, -(i % 2 ? 0.008 : 0.022), i % 2 ? 0.022 : 0.008, -i / 20, i % 2 ? 0.008 : 0.022, a.flat(CHROME)); });
    const red = mesh(material, a => { const p = a.tex('steel', 0xb02a22, 1); a.box(1.85, 0, -0.09, 2.03, 2.95, 0.09, p); a.box(1.3, 0, -0.6, 2.4, 0.12, -0.45, p); a.box(1.3, 0, 0.45, 2.4, 0.12, 0.6, p); a.box(1.85, 0, -0.55, 2.03, 0.12, 0.55, p); a.box(-0.12, 2.85, -0.07, 2.03, 2.98, 0.07, p); a.tube(1.9, 1.6, 0, 0.9, 2.86, 0, 0.05, a.flat(CHROME), 0.035, 7); a.can(0, 0, 0.1, 2.72, 2.87, a.flat(0xd8a820), a.flat(DARK), 10); });
    this.crane = new THREE.Group(); this.crane.add(red, this.chain); this.crane.matrixAutoUpdate = false;
    this.scene.add(set, this.deck, this.legs, this.stand, this.crane, this.rig);
  }

  /** Cuts the car into its parts and stands it on the lift. */
  private make(car: Scene['car']) {
    this.job = car; this.batch?.dispose(); this.rig.traverse(o => { if (o instanceof THREE.Mesh && o !== this.batch) o.geometry.dispose(); }); this.rig.clear(); this.loose.clear(); this.fell.clear(); this.fixed = []; this.hubs = []; this.landed = []; this.lift = 0; this.eye.set(0, 0, 0);
    const kind = car.kind, P = (this.place = layout(kind)), { s, bay, nose } = P, shape = this.models.kinds[kind], k = KIND[kind], M = () => new THREE.Matrix4(), T = (x: number, y: number, z: number) => M().makeTranslation(x, y, z);
    dressRow(this.table, 1, car, this.models.coat); this.harmTex.needsUpdate = true;
    const skin = k.skins[car.color % k.skins.length], geos: { g: THREE.BufferGeometry; m: THREE.Matrix4; skin: number; piece: number; key: string | null }[] = [];
    const add = (g: THREE.BufferGeometry | null | undefined, key: string | null, m = M(), sk = skin, piece = 0) => { if (g) geos.push({ g, m, skin: sk, piece, key }); };
    let body: THREE.BufferGeometry | null = shape.open;
    const take = (key: string, planes: Plane[], filter?: (t: Corner[]) => boolean) => { if (!body) return; const [part, rest] = cut(body, planes, filter); add(part, key); body = rest; };
    if (P.bike) {
      take('tank', box(-1, 1, 0.66, 2, -0.42, 0.12)); take('seat', box(-1, 1, 0.6, 2, 0.12, 0.8)); take('engine', box(-1, 1, 0.18, 0.66, -0.34, 0.28)); take('exhaust', box(-1, 1, 0, 0.56, 0.28, 1.2));
    } else take('hood', box(-s.wide / 2 + 0.09, s.wide / 2 - 0.09, s.wheel * 1.9, 3, nose + 0.14, P.cowl), flatish);
    add(body, null);
    if (shape.inside) {
      // The seats are the faces wearing the same swatch as the first one.
      const uv = shape.inside.attributes.uv.array, u = uv[0], v = uv[1], [seats, rest] = cut(shape.inside, [], t => t.every(c => c[3] === u && c[4] === v));
      add(seats, 'seats', M(), 0); add(rest, null, M(), 0);
    }
    k.parts.forEach((p, i) => add(shape.parts[i], p.row === undefined ? 'trunk' : `door${P.doors.indexOf(p)}`, hinge(M(), M(), p, 0), skin, 1 + i));
    P.wheels.forEach((w, i) => { const key = `wheel${i}`; add(shape.wheel, key, T(w.x, s.wheel, w.z).multiply(M().makeRotationY(w.x > 0 ? Math.PI : 0)).multiply(M().makeScale(s.wheel, s.wheel, s.wheel))); });
    let corners = 0, indices = 0; for (const { g } of geos) { corners += g.attributes.position.count; indices += g.index!.count; }
    const batch = (this.batch = new THREE.BatchedMesh(geos.length, corners, indices, this.carLook)); batch.frustumCulled = batch.perObjectFrustumCulled = batch.sortObjects = false; this.rig.add(batch);
    const ids = new Map<THREE.BufferGeometry, number>(), color = new THREE.Color();
    const loose = (key: string): Loose => { let l = this.loose.get(key); if (!l) this.loose.set(key, l = { key, inst: [], meshes: [], mid: [0, 0, 0], pile: [0, 0, 0], lie: [0, 0], pull: [0, 0.35, 0] }); return l; };
    const bounds = new Map<string, THREE.Box3>(), grow = (key: string, b: THREE.Box3) => (bounds.has(key) ? bounds.get(key)!.union(b) : bounds.set(key, b.clone()));
    const unit = M().makeScale(UNIT, UNIT, UNIT);
    for (const q of geos) {
      let id = ids.get(q.g); if (id === undefined) ids.set(q.g, id = batch.addGeometry(q.g));
      const i = batch.addInstance(id), local = q.m.clone().multiply(unit); batch.setMatrixAt(i, local); batch.setColorAt(i, color.setRGB(q.skin, 1, q.piece));
      if (!q.key) { this.fixed.push([i, local]); continue; }
      loose(q.key).inst.push([i, local]); q.g.computeBoundingBox(); grow(q.key, q.g.boundingBox!.clone().applyMatrix4(local));
    }
    const own = (key: string, at: V3, draw: (a: Shape) => void) => { const o = mesh(this.material, draw); this.rig.add(o); o.geometry.computeBoundingBox(); const local = T(...at); loose(key).meshes.push([o, local]); grow(key, o.geometry.boundingBox!.clone().applyMatrix4(local)); };
    if (!P.bike) {
      // What the hood was hiding.
      this.rig.add(mesh(this.material, a => {
        const w = s.wide / 2 - 0.12, y = s.wheel * 1.05, c = a.flat(0x222327); a.box(-w, y - 0.04, nose + 0.16, w, y, P.cowl, c);
        for (const e of [-1, 1]) { a.box(e * w - 0.03, y, nose + 0.16, e * w + 0.03, y + 0.3, P.cowl, a.flat(0x2e3036)); a.can(e * (w - 0.15), P.cowl - 0.18, 0.09, y, y + 0.3, a.flat(DARK), a.flat(CHROME), 12); }
        a.box(-w * 0.7, y, nose + 0.18, w * 0.7, y + 0.32, nose + 0.24, a.tex('metal', 0x6a7078, 0.2)); a.tube(-0.1, y + 0.3, nose + 0.24, -0.16, y + 0.2, bay - 0.2, 0.04, a.flat(RUBBER), 0.04, 7);
      }));
      const low = Math.min(0.2, (s.tall - 1) * 0.3);
      own('engine', [0.08, s.wheel * 1.9 + low * 0.3, bay + 0.08], a => engine(a)); own('battery', [-s.wide / 2 + 0.33, s.wheel * 1.9 + 0.08 + low * 0.3, bay - 0.1], battery);
      own('stereo', [0, 0.98 + low, P.door + 0.12], stereo); own('exhaust', [0, s.wheel * 0.8, bay + 0.2], a => exhaust(a, s.len / 2 - bay - 0.1));
      // Brake discs, behind the wheels.
      for (const w of P.wheels) { const o = mesh(this.material, a => hub(a, s.wheel)); o.matrix.copy(T(w.x - Math.sign(w.x) * 0.04, s.wheel, w.z).multiply(M().makeRotationY(w.x > 0 ? 0 : Math.PI))); this.rig.add(o); this.hubs.push(o); }
    }
    // Where each part ends up and how it lies there.
    const side = (x: number) => (x < 0 ? -1 : 1);
    for (const l of this.loose.values()) {
      const b = bounds.get(l.key)!, mid = b.getCenter(new THREE.Vector3()), size = b.getSize(new THREE.Vector3()); l.mid = [mid.x, mid.y, mid.z];
      const door = /^door(\d)/.exec(l.key), wheel = /^wheel(\d)/.exec(l.key);
      if (door) { const e = P.doors[+door[1]].side, row = P.doors[+door[1]].row ?? 0; l.lie = [0, (e * Math.PI) / 2]; l.pile = [e * (2.55 + row * 0.25), size.x / 2 + row * 0.1, -0.5 + row * 1.5]; l.pull = [e * 0.12, 0.32, 0]; }
      else if (wheel) { const w = P.wheels[+wheel[1]]; if (P.bike) { l.lie = [0, Math.PI / 2]; l.pile = [(+wheel[1] ? 1.5 : -1.5), 0.1, w.z * 1.4]; l.pull = [0, 0, w.front ? -0.5 : 0.5]; } else { l.lie = [0, (side(w.x) * Math.PI) / 2]; l.pile = [side(w.x) * 2.3, size.x / 2 + 0.02, w.z * 1.75]; l.pull = [side(w.x) * 0.45, 0, 0]; } }
      else {
        const spot: Record<string, [V3, V3]> = {
          hood: [[-2.5, 0.12, -2.6], [0, 0.45, 0]], battery: [[-2.2, size.y / 2, -3.6], [0, 0.4, 0]], engine: [[2.6, size.y / 2, -2.8], [0, 1.15, 0]], seats: [[-2.9, size.y / 2, 2.4], [-0.9, 0.1, 0]], stereo: [[-1.6, size.y / 2, -3.9], [-0.35, 0, 0.1]], exhaust: [[2.0, size.y / 2, 2.6], [0, -0.3, 0]], trunk: [[0.4, Math.min(size.y, size.z) / 2 + 0.05, 3.9], [0, 0.45, 0.1]],
          tank: [[-1.5, size.y / 2, -0.9], [0, 0.4, 0]], seat: [[-1.5, size.y / 2, 0.6], [0, 0.35, 0]],
        };
        [l.pile, l.pull] = spot[l.key] ?? [[2.5, size.y / 2, 0], [0, 0.3, 0]]; if (l.key === 'trunk' && size.y > size.z) l.lie = [-Math.PI / 2, 0]; if (P.bike && l.key === 'engine') l.pile = [1.6, size.y / 2, -0.5]; if (P.bike && l.key === 'exhaust') l.pile = [1.6, size.y / 2, 0.8];
      }
    }
  }

  /** Where the camera stands and what it looks at, for the work in hand. */
  private view(q: Scene): [eye: V3, at: V3] {
    const P = this.place, { s } = P, up = this.lift, round = (az: number, d: number, y: number, at: V3): [V3, V3] => [[at[0] + Math.sin(az) * d, y, at[2] + Math.cos(az) * d], at], pi = Math.PI;
    if (P.bike) {
      if (q.on === 'Wheels') { const w = P.wheels[q.sub]; return round(-pi / 2, 1.9, s.wheel + up, [0, s.wheel + up, w.z]); }
      if (q.on === 'Exhaust') return round(pi * 0.34, 2.6, 1.0 + up, [0, 0.5 + up, 0.4]);
      return q.on ? round(-pi * 0.55, 2.6, 1.45 + up, [0, 0.65 + up, 0]) : round(-pi * 0.64 + Math.sin(q.clock * 0.25) * 0.08, 3.9, 1.7, [0, 0.6, 0]);
    }
    switch (q.on) {
      case 'Hood': case 'Battery': return round(pi * 1.16, 3.7, 2.7 + up, [0, 0.8 + up, P.bay]);
      case 'Engine': return q.progress > 0 || q.pulled === 'engine' ? round(pi * 1.24, 4.9, 2.7, [0.3, 1.35, P.bay]) : round(pi * 1.12, 3.5, 2.8, [0, 0.75, P.bay]);
      case 'Doors': { const d = P.doors[q.sub]; return round((d.side * pi) / 2 * 1.18, 4.1, 1.8, [d.at[0], 0.9, d.at[2] + 0.55]); }
      case 'Seats': return round(-pi * 0.56, 3.9, 2.25, [0, 0.85, P.door + 0.8]);
      case 'Stereo': return round(-pi * 0.66, 3.3, 2.0, [0, 0.9, P.door + 0.2]);
      case 'Trunk': return round(pi * 0.14, 4.3, 2.4, [0, 0.95, s.len / 2 - 0.55]);
      case 'Exhaust': return round(pi * 0.3, 4.4, 0.55, [0.2, s.wheel * 0.8 + up, s.len * 0.2]);
      case 'Wheels': { const w = P.wheels[q.sub], e = w.x < 0 ? -1 : 1; return [[w.x + e * 2.1, s.wheel + up, w.z], [w.x, s.wheel + up, w.z]]; }
      default: return round(-pi * 0.73 + Math.sin(q.clock * 0.25) * 0.08, s.len * 1.45, 2.6 + up, [0, 0.55 + up * 0.7, 0]);
    }
  }

  /** Where a point of the car, or of the room, shows in the picture, 0 to 1. */
  spot(x: number, y: number, z: number, onCar = true): [number, number] {
    const v = new THREE.Vector3(x, y + (onCar ? this.lift : 0), z).project(this.camera), c = this.crop; return [(((v.x + 1) / 2) * c.W - c.x) / c.w, (((1 - v.y) / 2) * c.H - c.y) / c.h];
  }

  /** Draws the garage over the whole canvas and copies its middle into the picture, `w` by `h` of it. */
  draw(psx: PsxRenderer, q: Scene, dt: number, into: CanvasRenderingContext2D, w: number, h: number) {
    const fresh = q.car !== this.job; if (fresh) this.make(q.car);
    const P = this.place, canvas = psx.gl.domElement, up = q.on === 'Exhaust' ? 1.15 : q.on === 'Wheels' ? 0.55 : P.bike ? 0.35 : q.gone.includes('wheel0') ? 0.35 : 0;
    this.lift += (up - this.lift) * Math.min(1, dt * 3); this.deck.visible = this.legs.visible = !P.bike; this.stand.visible = P.bike; this.deck.matrix.makeTranslation(0, this.lift, 0); this.legs.matrix.makeScale(1, this.lift + 0.12, 1); this.stand.matrix.makeTranslation(0, this.lift + 0.02, 0); this.rig.position.y = this.lift;
    const M = new THREE.Matrix4(), R = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), batch = this.batch!;
    let hoisted: V3 | null = null;
    for (const l of this.loose.values()) {
      const at = q.gone.indexOf(l.key), pulled = q.pulled === l.key ? q.progress : 0;
      let x = l.mid[0] + l.pull[0] * pulled, y = l.mid[1] + l.pull[1] * pulled, z = l.mid[2] + l.pull[2] * pulled, rx = 0, rz = 0;
      if (l.key === 'engine' && pulled) z += Math.sin(q.clock * 9) * q.swing * 0.12;
      if (l.key === 'engine' && pulled) hoisted = [x, y, z];
      if (at >= 0) {
        // It leaves from the end of the pull, arcs over and lands flat. The floor does not ride the lift.
        let t = this.fell.get(l.key); if (t === undefined) this.fell.set(l.key, t = fresh ? FALL : 0);
        const next = Math.min(FALL, t + dt), k = next / FALL, e = k * k * (3 - 2 * k), from = [l.mid[0] + l.pull[0], l.mid[1] + l.pull[1], l.mid[2] + l.pull[2]], to = [l.pile[0], l.pile[1] - this.lift, l.pile[2]];
        this.fell.set(l.key, next); [x, y, z] = from.map((v, i) => v + (to[i] - v) * e); y += Math.sin(Math.PI * k) * 0.45; rx = l.lie[0] * e; rz = l.lie[1] * e;
        if (t < FALL && next >= FALL) this.landed.push({ key: l.key, at: this.spot(l.pile[0], l.pile[1], l.pile[2], false) });
      }
      M.makeTranslation(x, y, z).multiply(R.makeRotationFromQuaternion(Q.setFromEuler(E.set(rx, 0, rz)))).multiply(R.makeTranslation(-l.mid[0], -l.mid[1], -l.mid[2]));
      for (const [i, local] of l.inst) batch.setMatrixAt(i, R.multiplyMatrices(M, local));
      for (const [o, local] of l.meshes) o.matrix.multiplyMatrices(M, local);
    }
    for (const [i, o] of this.hubs.entries()) o.visible = q.gone.includes(`wheel${i}`);
    // The crane, over the engine while it is on the chain.
    this.crane.visible = !!hoisted; if (hoisted) { this.crane.matrix.makeTranslation(0, 0, hoisted[2] - Math.sin(q.clock * 9) * q.swing * 0.12); const top = hoisted[1] + this.lift + 0.28; this.chain.matrix.makeTranslation(hoisted[0], 2.74, hoisted[2] - this.crane.matrix.elements[14]).multiply(R.makeScale(1, Math.max(0.05, 2.74 - top), 1)); this.crane.matrixWorldNeedsUpdate = true; }

    const [eye, look] = this.view(q), k = fresh ? 1 : Math.min(1, dt * 5); if (fresh) { this.eye.set(...eye); this.look.set(...look); } else { this.eye.lerp(new THREE.Vector3(...eye), k); this.look.lerp(new THREE.Vector3(...look), k); }
    const cam = this.camera, j = q.shake * 0.035; cam.aspect = canvas.width / canvas.height; const crop = Math.min(1, ((canvas.width / w) * h) / canvas.height);
    cam.fov = (2 * Math.atan(Math.tan((20 * Math.PI) / 180) / crop) * 180) / Math.PI; cam.updateProjectionMatrix(); cam.position.set(this.eye.x + Math.sin(q.clock * 71) * j, this.eye.y + Math.sin(q.clock * 53) * j, this.eye.z); cam.lookAt(this.look); cam.updateMatrixWorld();
    const ch = (canvas.width * h) / w, sh = Math.min(canvas.height, ch), sw = (sh * w) / h; this.crop = { x: (canvas.width - sw) / 2, y: (canvas.height - sh) / 2, w: sw, h: sh, W: canvas.width, H: canvas.height };
    const restore = garageLight(uniforms); psx.render(this.scene, cam); restore();
    into.imageSmoothingEnabled = false; into.drawImage(canvas, this.crop.x, this.crop.y, sw, sh, 0, 0, w, h);
  }
}
