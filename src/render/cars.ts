import * as THREE from 'three';
import { RIM, SPECS, type CarKind } from '../game/carPhysics';
import { CURB, type Landmark, type Prop } from '../world/city';
import { DECKS } from '../world/garage';
import { fresh, lostTires, type Harm } from '../sim/damage';
import type { Car, Traffic } from '../game/traffic';
import { type Part } from './carData';
import { KIND } from './vehicles';
import { SKIN, UNIT, wheelSpots, type CarModels } from './carModels';
import { LIGHT } from './light';
import type { IndoorCar } from './indoorCars';
import { uniforms } from './psx';
import { NEONS, PAINTS, RIMS, STRIPES, TINTS, boostOf } from '../sim/tune';

/** Closer than this a car has turning wheels and working doors. */
const NEAR = 55, PIECES = 900, SPRITES = 900;
/** Damaged cars drawn at once. Each has a row in a small table the shader reads: its dents, glass, state, and where its doors hang. */
export const HARMED = 64, COLS = 22, DOORS = 10, /** Paint, stripes, rims and window tint, after the doors. */ TUNED = 18;
/** What a piece is, for the shader: the body, a door (from 1), a bare rim, its barrel, a tire with no wheel in it, or a wheel with new rims. */
const PIECE = { body: 0, rim: 20, barrel: 21, tire: 22, /** A wheel with other rims in it. */ custom: 23 };
type Ids = { whole: number; open: number; inside: number; far: number; wheel: number; parts: number[]; stand: number };

export interface Husk { x: number; y: number; z: number; yaw: number }
/** The abandoned cars among a city's props. A car is long on its own z axis, the plot it was given on x. */
export const husksOf = (props: readonly Prop[]): Husk[] => props.filter(p => p.kind === 'wreck').map(p => ({ x: p.x, y: CURB, z: p.z, yaw: ((p.face ?? 0) < 2 ? Math.PI / 2 : 0) + ((p.face ?? 0) % 2) * Math.PI }));
/** Every car on screen. One call draws all bodies, wheels, doors, seats and cargo of every kind, and one their lamps, shadows, smoke and tyre marks. */
export class CarView {
  readonly group = new THREE.Group();
  /** Burnt out husks that never move, lying where the city left them: their walls are part of the city's. */
  husks: Husk[] = [];
  /** Parking garages, and where the player stands, to leave out the decks that a floor hides. */
  garages: readonly Landmark[] = []; viewer = { x: 0, y: 0, z: 0 };
  /** Cars in body shops and on lifts, set each frame. */
  indoors: readonly IndoorCar[] = [];
  private batch: THREE.BatchedMesh; private ids = {} as Record<CarKind, Ids>; private crate: number; private used = 0; private shown = 0; private sprites = new Sprites(); private shape: number[] = []; private rows = 1;
  private table = new Float32Array(HARMED * COLS * 4); private harmTex = new THREE.DataTexture(this.table, COLS, HARMED, THREE.RGBAFormat, THREE.FloatType);
  private coat: number[];
  constructor(models: CarModels) {
    this.coat = models.coat;
    this.harmTex.needsUpdate = true;
    const all = new Set<THREE.BufferGeometry>([models.crate]); for (const k of Object.values(models.kinds)) for (const g of [k.whole, k.open, k.inside, k.far, k.wheel, k.stand ?? null, ...k.parts]) if (g) all.add(g);
    let corners = 0, indices = 0; for (const g of all) { corners += g.attributes.position.count; indices += g.index!.count; }
    this.batch = new THREE.BatchedMesh(PIECES, corners, indices, carMaterial(models, this.harmTex));
    this.batch.frustumCulled = this.batch.perObjectFrustumCulled = this.batch.sortObjects = false;
    const at = new Map([...all].map(g => [g, this.batch.addGeometry(g)])), id = (g: THREE.BufferGeometry | null) => (g ? at.get(g)! : -1);
    for (const [k, s] of Object.entries(models.kinds)) this.ids[k as CarKind] = { whole: id(s.whole), open: id(s.open), inside: id(s.inside), far: id(s.far), wheel: id(s.wheel), parts: s.parts.map(id), stand: id(s.stand ?? null) };
    this.crate = id(models.crate);
    for (let i = 0; i < PIECES; i++) { this.batch.addInstance(this.crate); this.batch.setVisibleAt(i, false); this.shape.push(this.crate); }
    this.group.add(this.batch, this.sprites.mesh);
  }
  private M = new THREE.Matrix4(); private B = new THREE.Matrix4(); private G = new THREE.Matrix4(); private T = new THREE.Matrix4(); private S = new THREE.Matrix4().makeScale(UNIT, UNIT, UNIT); private E = new THREE.Euler(0, 0, 0, 'YXZ'); private C = new THREE.Color(); private V = new THREE.Vector3(); private Q = new THREE.Matrix4();
  /** Adds one piece at matrix `m`, wearing a skin. */
  private put(shape: number, m: THREE.Matrix4, skin: number, row = 0, piece = 0) {
    if (this.used >= PIECES || shape < 0) return;
    const i = this.used++; if (this.shape[i] !== shape) this.batch.setGeometryIdAt(i, this.shape[i] = shape);
    this.batch.setMatrixAt(i, this.Q.multiplyMatrices(m, this.S)); this.batch.setColorAt(i, this.C.setRGB(skin, row, piece));
  }
  /** Writes a car into the table and returns its row. Row 0 is a sound car in the paint it came with. */
  private harm(c: Pick<Car, 'harm' | 'kind' | 'tune' | 'color'>): number {
    const h = c.harm; const bike = SPECS[c.kind].bike;
    const u = c.tune, dressed = !!u && (u.paint ?? u.stripe ?? u.rims ?? u.tint) !== undefined;
    if (this.rows >= HARMED || (!dressed && !h.burnt && (bike ? !h.fire : !h.dents.length && !h.glass.some(v => v > 0)))) return 0;
    const row = this.rows++; dressRow(this.table, row, c, this.coat); return row;
  }
  /** `cargo` is how many crates are in the car the player last drove. `alert` sets police lights flashing. */
  update(t: Pick<Traffic, 'cars' | 'decor' | 'scrap' | 'tires' | 'marks' | 'puffs' | 'clock' | 'shown' | 'inside'>, camera: THREE.Camera, far: number, night: number, loaded: Car | null = null, cargo = 0, alert = false) {
    const eye = camera.position, look = camera.getWorldDirection(this.V), { M, B, G, T, E, sprites } = this; this.used = 0; this.rows = 1; sprites.begin();
    const p = this.viewer, within = (l: Landmark, x: number, z: number) => Math.abs(x - l.x) < l.w! / 2 && Math.abs(z - l.z) < l.d! / 2, inside = this.garages.find(l => within(l, eye.x, eye.z) && within(l, p.x, p.z) && eye.y < 4 * DECKS.high);
    for (const c of t.decor.length ? [...t.cars, ...t.decor] : t.cars) {
      if (inside && c !== t.shown && Math.abs(c.y - p.y) > 2.2 && within(inside, c.x, c.z)) continue; // on another floor of the garage you are in
      const dx = c.x - eye.x, dz = c.z - eye.z, d = Math.hypot(dx, dz); if (d > far || dx * look.x + dz * look.z < -7) continue; // behind the camera
      if (SPECS[c.kind].pedal) continue; // see bicycles.ts
      if (t.shown && c !== t.shown && d < 5) continue; // in the way of the one being looked at
      const s = SPECS[c.kind], k = KIND[c.kind], id = this.ids[c.kind], skin = k.skins[c.color % k.skins.length];
      G.makeRotationY(c.yaw).setPosition(c.x, c.y, c.z);
      if (s.bike) { this.bike(c, d > NEAR && c.mode !== 'player', skin, night, t.clock, alert); continue; }
      if (d > NEAR && c.mode !== 'player') { this.put(id.far, G, skin, this.harm(c)); this.lamps(c, G, night, t.clock, false, alert); continue; }
      if (c === t.inside) { B.copy(G); if (night > 0.15) this.beam(c, night); continue; } // cabin.ts draws it from inside
      const row = this.harm(c), h = c.harm, lost = lostTires(h), up = (lost * (1 - RIM.size) * s.wheel) / 4;
      // The body leans about a point near the road while the wheels stay down.
      B.makeRotationFromEuler(E.set(c.pitch, c.yaw, c.roll)).setPosition(c.x, c.y - boostOf(c.tune).low, c.z);
      const rim = c.tune?.rims !== undefined && row ? PIECE.custom : 0;
      if (c.hinges) { this.put(id.open, B, skin, row); this.put(id.inside, B, 0, row); k.parts.forEach((p, i) => this.put(id.parts[i], hinge(M.copy(B), T, p, c.hinges![i].at), skin, row, 1 + i)); } else this.put(id.whole, B, skin, row);
      const boxes = c === loaded ? cargo : c.boxes; if (boxes && k.cargo && (c.hinges || k.bed)) this.crates(k.cargo, s.wide, boxes);
      for (const [i, w] of wheelSpots(c.kind).entries()) {
        // Right wheels are the same mesh turned round, so they roll the other way.
        const right = w.x > 0, a = w.front ? c.turnF : c.turnR, gone = h.tires[i] >= 1, loose = h.tires[i] > 0.5 ? (h.tires[i] - 0.5) * 0.28 : 0; M.copy(G).multiply(T.makeTranslation(w.x, up + s.wheel * (gone ? RIM.size : 1), w.z));
        M.multiply(T.makeRotationY((w.front ? -c.steer : 0) + (right ? Math.PI : 0))); if (loose) M.multiply(T.makeRotationZ(loose * Math.sin(a))); // about to come off
        M.multiply(T.makeRotationX((right ? a : -a) % (Math.PI * 2))).multiply(T.makeScale(s.wheel, s.wheel, s.wheel));
        if (gone) { this.put(id.wheel, M, skin, h.burnt ? row : 0, PIECE.rim); this.put(id.wheel, M.multiply(T.makeScale(0.94, RIM.size, RIM.size)), skin, h.burnt ? row : 0, PIECE.barrel); } else this.put(id.wheel, M, skin, rim ? row : 0, rim);
      }
      sprites.add(M.copy(G).multiply(T.makeTranslation(0, 0.035, 0)).multiply(T.makeRotationX(-Math.PI / 2)).multiply(T.makeScale(s.wide * 1.32, s.len * 1.14, 1)), 0x000000, 0.62, 2);
      this.glow(c, night); this.lamps(c, B, night, t.clock, true, alert);
    }
    for (const q of t.scrap.length ? [...this.husks, ...t.scrap] : this.husks) {
      const dx = q.x - eye.x, dz = q.z - eye.z; if (dx * dx + dz * dz > far * far || dx * look.x + dz * look.z < -7) continue;
      G.makeRotationY(q.yaw).setPosition(q.x, q.y, q.z); this.put(this.ids.wreck.far, G, KIND.wreck.skins[0]);
      sprites.add(M.copy(G).multiply(T.makeTranslation(0, 0.035, 0)).multiply(T.makeRotationX(-Math.PI / 2)).multiply(T.makeScale(SPECS.wreck.wide * 1.32, SPECS.wreck.len * 1.14, 1)), 0x000000, 0.62, 2);
    }
    for (const q of this.indoors) {
      const dx = q.x - eye.x, dz = q.z - eye.z; if (dx * dx + dz * dz > NEAR * NEAR || dx * look.x + dz * look.z < -7) continue;
      const k = KIND[q.kind], id = this.ids[q.kind], s = SPECS[q.kind], skin = k.skins[q.color % k.skins.length], row = q.tune || q.harm ? this.harm({ kind: q.kind, color: q.color, tune: q.tune, harm: q.harm ?? fresh() }) : 0, rim = q.tune?.rims !== undefined && row ? PIECE.custom : 0;
      G.makeRotationY(q.yaw).setPosition(q.x, q.y, q.z).multiply(T.makeScale(q.size, q.size, q.size));
      if (q.stage === 'stripped') { this.put(id.open, G, skin); this.put(id.inside, G, 0); } else this.put(id.whole, G, skin, row);
      // A motorcycle is put away on its stand, its wheels in line.
      if (s.bike) { this.put(id.stand, G, skin, row); for (const w of wheelSpots(q.kind)) this.put(id.wheel, M.copy(G).multiply(T.makeTranslation(0, s.wheel, w.z)).multiply(T.makeScale(s.wheel, s.wheel, s.wheel)), skin, rim ? row : 0, rim); continue; }
      if (q.stage === 'whole' || q.stage === 'jacked') for (const [i, w] of wheelSpots(q.kind).entries()) {
        if (q.stage === 'jacked' && i === 0) continue;
        this.put(id.wheel, M.copy(G).multiply(T.makeTranslation(w.x, s.wheel, w.z)).multiply(T.makeRotationY(w.x > 0 ? Math.PI : 0)).multiply(T.makeScale(s.wheel, s.wheel, s.wheel)), skin, rim ? row : 0, rim);
      }
    }
    for (const q of t.tires) {
      const dx = q.x - eye.x, dz = q.z - eye.z; if (dx * dx + dz * dz > NEAR * NEAR) continue; const r = SPECS[q.kind].wheel, k = KIND[q.kind];
      this.put(this.ids[q.kind].wheel, M.makeTranslation(q.x, q.y, q.z).multiply(T.makeRotationY(q.yaw)).multiply(T.makeRotationZ(q.lean)).multiply(T.makeRotationX(-(q.turn % (Math.PI * 2)))).multiply(T.makeScale(r, r, r)), k.skins[q.color % k.skins.length], 0, PIECE.tire);
    }
    for (const q of t.marks) { if (!q || (q.x - eye.x) ** 2 + (q.z - eye.z) ** 2 > 4900) continue; const a = 0.5 * Math.min(1, (40 - (t.clock - q.t)) / 15); if (a > 0) sprites.add(M.makeRotationY(q.yaw).setPosition(q.x, q.y, q.z).multiply(T.makeRotationX(-Math.PI / 2)).multiply(T.makeScale(0.19, q.len, 1)), 0x080808, a, 0); }
    for (const q of t.puffs) {
      const k = q.age / q.life; if (q.kind) { const f = q.kind === 'flame', r = f ? (0.35 + Math.sin(k * Math.PI) * 0.75) * (q.size ?? 1) : 0.045; sprites.add(M.copy(T.extractRotation(camera.matrixWorld)).setPosition(q.x, q.y, q.z).multiply(T.makeScale(f ? r * 0.8 : r, r, 1)), f ? (k < 0.25 ? 0xfff0a0 : k < 0.55 ? 0xffa628 : 0xe04a10) : q.kind === 'spark' ? 0xffc860 : 0xcfe2e2, f ? 0.95 * (1 - k * k) : 1, f ? 1 : 0, q.kind === 'glass'); continue; }
      const r = (0.35 + k * 1.5) * (q.size ?? 1); sprites.add(M.copy(T.extractRotation(camera.matrixWorld)).setPosition(q.x, q.y + r * 0.3, q.z).multiply(T.makeScale(r, r, 1)), (q.size ?? 1) > 1 && q.dark ? 0x1b1b1d : q.dark ? 0x4a4a4c : 0xdedede, ((q.size ?? 1) > 1 && q.dark ? 1 : 0.42) * (1 - k) * Math.min(1, k * 8), 1, true);
    }
    if (this.rows > 1) this.harmTex.needsUpdate = true;
    sprites.end();
    for (let i = Math.min(this.used, this.shown); i < Math.max(this.used, this.shown); i++) this.batch.setVisibleAt(i, i < this.used);
    this.shown = this.used; this.batch.visible = this.used > 0;
  }
  /** A motorcycle leans as one piece, wheels and all. Parked it rests on its stand, and knocked over it lies on its side. */
  private bike(c: Car, far: boolean, skin: number, night: number, clock: number, alert: boolean) {
    const { B, M, T, E, sprites } = this, s = SPECS[c.kind], id = this.ids[c.kind], row = this.harm(c), parked = c.mode === 'parked' && !c.knocked;
    const rim = c.tune?.rims !== undefined && row ? PIECE.custom : 0; if (!far) this.glow(c, night);
    const lean = c.down ? 1.38 : parked ? 0.14 : c.roll;
    B.makeRotationFromEuler(E.set(parked || c.down ? 0 : c.pitch, c.yaw, lean)).setPosition(c.x, c.y + (c.down ? 0.12 : 0), c.z);
    if (far) this.put(id.far, B, skin, row);
    else {
      this.put(id.whole, B, skin, row); if (parked && !c.down) this.put(id.stand, B, skin, row);
      for (const w of wheelSpots(c.kind)) {
        M.copy(B).multiply(T.makeTranslation(0, s.wheel, w.z)).multiply(T.makeRotationY(w.front ? -Math.max(-0.2, Math.min(0.2, c.steer)) : 0));
        this.put(id.wheel, M.multiply(T.makeRotationX((w.front ? c.turnF : c.turnR) % (Math.PI * 2))).multiply(T.makeScale(s.wheel, s.wheel, s.wheel)), skin, rim ? row : 0, rim);
      }
      sprites.add(M.makeRotationY(c.yaw).setPosition(c.x, c.y + 0.035, c.z).multiply(T.makeRotationX(-Math.PI / 2)).multiply(T.makeScale(c.down ? 1.3 : 0.6, s.len * 1.05, 1)), 0x000000, 0.55, 2);
    }
    if (!c.down) this.lamps(c, B, night, clock, !far, alert);
  }
  /** Neon under the car: a pool of light on the road, wider than the car so it shows all round it. */
  private glow(c: Car, night: number) {
    const n = c.tune?.neon; if (n === undefined || c.harm.burnt || c.down) return; const s = SPECS[c.kind], { M, T, sprites } = this;
    M.makeRotationY(c.yaw).setPosition(c.x, c.y + 0.045, c.z).multiply(T.makeRotationX(-Math.PI / 2));
    sprites.add(this.Q.copy(M).multiply(T.makeScale(s.wide + 2.1, s.len + 1.9, 1)), NEONS[n].hex, 0.3 + 0.65 * night, 1); sprites.add(M.multiply(T.makeScale(s.wide + 0.7, s.len + 0.5, 1)), NEONS[n].hex, 0.25 + 0.5 * night, 2);
  }
  /** Boxes stacked two wide from the back of the trunk forwards. */
  private crates([y, z0, z1]: [number, number, number], wide: number, n: number) {
    const size = Math.min(0.62, (wide - 0.55) / 2 / 0.44, (z1 - z0) / 2 / 0.44), step = 0.44 * size + 0.02;
    for (let i = 0; i < Math.min(8, n); i++) this.put(this.crate, this.M.copy(this.B).multiply(this.T.makeTranslation((i % 2 ? 1 : -1) * step * 0.52, y + (i >> 2) * 0.365 * size, z1 - 0.12 - step * (0.5 + ((i >> 1) % 2)))).multiply(this.T.makeScale(size, size, size)), 0);
  }
  /** Lit glass on the nose and tail, and the pool of light ahead at night. */
  private lamps(c: Car, B: THREE.Matrix4, night: number, clock: number, near: boolean, alert: boolean) {
    const { M, T, sprites } = this, l = KIND[c.kind], flash = c.alarm > 0 && clock % 0.8 < 0.4, on = (c.mode !== 'parked' && (c.mode === 'traffic' || c.stolen) && night > 0.15) || flash, stop = c.braking && c.mode !== 'parked';
    if (l.bar && (c.kind === 'tow' || c.kind === 'ambulance')) {
      const [x, y, z] = l.bar;
      if (on) for (const side of [-1, 1]) for (const end of [-1, 1]) {
        const color = c.kind === 'tow' ? 0xffa32b : 0xff3021;
        M.copy(B).multiply(T.makeTranslation(side * x, y, z + end * 0.104));
        if (end < 0) M.multiply(T.makeRotationY(Math.PI));
        sprites.add(this.Q.copy(M).multiply(T.makeScale(0.28, 0.13, 1)), color, 1, 0);
        sprites.add(M.multiply(T.makeScale(0.86, 0.62, 1)), color, 0.7, 1);
      }
    } else if (l.bar && alert && c.mode !== 'parked') { // red on one side, blue on the other, turn about
      const red = clock % 0.5 < 0.25, [x, y, z] = l.bar, color = red ? 0xff2418 : 0x2850ff; sprites.add(M.copy(B).multiply(T.makeTranslation(red ? -x : x, y, z)).multiply(T.makeScale(0.5, 0.22, 1)), color, 1, 0); sprites.add(M.multiply(T.makeScale(4, 7, 1)), color, 0.5, 1);
    }
    // A taxi's roof sign: lit when it is free.
    if (c.cab) for (const end of [-1, 1]) { M.copy(B).multiply(T.makeTranslation(SIGN.x, SIGN.y, SIGN.z + end * SIGN.deep)); if (end < 0) M.multiply(T.makeRotationY(Math.PI)); sprites.add(this.Q.copy(M).multiply(T.makeScale(SIGN.w, SIGN.h, 1)), c.cab.taken ? 0x3a3222 : 0xffe27a, 1, 0); if (!c.cab.taken && near) sprites.add(M.multiply(T.makeScale(SIGN.w * 2.6, SIGN.h * 5, 1)), 0xffc840, 0.3 + 0.35 * night, 1); }
    if (!on && !stop && !c.reversing) return;
    const put = ([x, y, z, w, h]: number[], end: number, color: number, grow = 1, out = 0.03) => { for (const k of x ? [-1, 1] : [1]) { if (broken(c.harm, k * x, z, c.kind)) continue; M.copy(B).multiply(T.makeTranslation(k * x, y, z + end * out)); if (end < 0) M.multiply(T.makeRotationY(Math.PI)); sprites.add(M.multiply(T.makeScale(w * grow, h * grow, 1)), color, grow > 1 ? 0.45 : 1, grow > 1 ? 1 : 0); } };
    const tail = !c.hinges; // a raised lid takes its lamps with it
    if (on) { put(l.head, -1, 0xfff3cf); if (near) put(l.head, -1, 0xffe9b0, 3.2, 0.06); }
    if ((on || stop) && tail) { put(l.tail, 1, stop ? 0xff2a1c : 0xb01810); if (near && stop) put(l.tail, 1, 0xff2010, 3, 0.06); }
    if (c.reversing && tail) { const t = l.tail; put([t[0] - t[3] * 0.32, t[1], t[2], 0.08, t[4]], 1, 0xffffff, 1, 0.04); }
    if (on && near && !flash) this.beam(c, night);
  }
  private beam(c: Car, night: number) { const { M, T } = this; this.sprites.add(M.makeRotationY(c.yaw).setPosition(c.x, c.y > 0.3 ? c.y + 0.05 : 0.05, c.z).multiply(T.makeTranslation(0, 0, -SPECS[c.kind].len / 2 - 6.6)).multiply(T.makeRotationX(-Math.PI / 2)).multiply(T.makeScale(7, 15, 1)), 0xffdf9c, 0.4 * night, 1); }
}
/** One car's row of the table: its dents, glass, state, new paint, and where its doors hang. */
export function dressRow(t: Float32Array, row: number, c: Pick<Car, 'kind' | 'color' | 'tune' | 'harm'>, coat: number[]) {
  const s = SPECS[c.kind], h = c.harm, u = c.tune, at = row * COLS * 4; t.fill(0, at, at + COLS * 4);
  // A dent sized for a car would fold a motorcycle up.
  if (!s.bike) h.dents.forEach((d, i) => { const [px, pz] = inwards(d); t.set([(d.x * s.wide) / 2, (d.z * s.len) / 2, d.deep, Math.atan2(px, pz)], at + i * 4); });
  t.set(h.glass, at + 32); t.set([h.burnt ? 1 : h.fire ? Math.min(0.6, h.fire / 30) : 0, s.tall, s.len / 2, coat[KIND[c.kind].skins[c.color % KIND[c.kind].skins.length]]], at + 36);
  if (u && (u.paint ?? u.stripe ?? u.rims ?? u.tint) !== undefined) {
    const put = (col: number, hex: number, w: number) => { t.set([((hex >> 16) & 255) / 255, ((hex >> 8) & 255) / 255, (hex & 255) / 255, w], at + (TUNED + col) * 4); };
    // The finish is the whole number, and how badly it went on is the rest.
    if (u.paint !== undefined) put(0, PAINTS[u.paint].hex, 1 + (u.finish ?? 0) + 0.9 * (1 - (u.coat ?? 1)));
    if (u.stripe !== undefined) put(1, STRIPES[u.stripe].hex, 1); if (u.rims !== undefined) put(2, RIMS[u.rims].hex, 1 + RIMS[u.rims].cut); if (u.tint !== undefined) put(3, TINTS[u.tint].hex, 1);
  }
  KIND[c.kind].parts.forEach((p, i) => t.set(p.at, at + (DOORS + i) * 4));
}
/** The box on the roof of a taxi, in metres from the middle of the car on the road. */
const SIGN = { x: 0, y: 1.55, z: 0.2, w: 0.5, h: 0.12, deep: 0.1 };
/** Which way a dent pushes the metal: straight in from the side or end it is on, and at a slant from a corner. */
function inwards(d: { x: number; z: number }): [number, number] { const x = -Math.sign(d.x) * d.x ** 4, z = -Math.sign(d.z) * d.z ** 4 || 1e-6, l = Math.hypot(x, z); return [x / l, z / l]; }
/** A lamp goes out when the metal round it has been pushed in. */
const broken = (h: Harm, x: number, z: number, kind: CarKind) => h.burnt || h.dents.some(d => d.deep > 0.09 && Math.hypot((d.x * SPECS[kind].wide) / 2 - x, (d.z * SPECS[kind].len) / 2 - z) < 0.35 + d.deep * 1.6);
/** Turns `m` from the body's place into the place of one of its doors. */
export function hinge(m: THREE.Matrix4, T: THREE.Matrix4, p: Part, at: number) {
  const [x, y, z] = p.at;
  if (p.kind === 'roll') {
    // The upper edge turns the corner first. Keep each panel rigid and
    // its lower edge touching the next panel as it runs under the roof.
    const h = 0.36, lift = at * 5 * h, left = p.travel! - lift;
    const up = Math.max(0, Math.min(h, left));
    const bend = (-left / h) % 1;
    const run = left < 0 ? h * (Math.floor(-left / h) + Math.sqrt(bend * (2 - bend))) : 0;
    return m.multiply(T.makeTranslation(x, y + Math.min(lift, p.travel!), z - run)).multiply(T.makeRotationX(-Math.acos(up / h)));
  }
  if (p.kind === 'slide') { const out = Math.min(1, at * 5) * 0.07; return m.multiply(T.makeTranslation(x + p.side * out, y, z + Math.max(0, at - 0.1) * 1.11 * p.travel!)); }
  m.multiply(T.makeTranslation(x, y, z));
  if (p.kind === 'door') return m.multiply(T.makeRotationY(p.side * at * 1.15));
  if (p.kind === 'leaf') return m.multiply(T.makeRotationY(p.side * at * 1.75));
  return m.multiply(T.makeRotationX(p.kind === 'up' ? -at * 1.2 : at * 1.5));
}
/** The world's look, with its own small skins. The colour slot of each piece carries the number of its skin. */
export function carMaterial(models: CarModels, table: THREE.DataTexture) {
  const tex = new THREE.DataArrayTexture(models.skins, SKIN, SKIN, models.layers); tex.magFilter = THREE.NearestFilter; tex.minFilter = THREE.LinearMipmapLinearFilter; tex.generateMipmaps = true; tex.anisotropy = 4; tex.needsUpdate = true;
  return new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3, side: THREE.DoubleSide, uniforms: { ...uniforms, uSkins: { value: tex }, uHarm: { value: table } },
    vertexShader: /* glsl */ `
      #include <batching_pars_vertex>
      in float shade; uniform vec2 uGrid; uniform sampler2D uHarm; out vec3 vBody; flat out ivec2 vPiece; out vec3 vWorld; out vec2 vUv; out float vLight; out float vDist; flat out float vSkin;
      void main() {
        float id = getIndirectIndex(gl_DrawID); vec3 look = getBatchingColor(id).rgb, at = position.xyz; int row = int(look.g + 0.5), piece = int(look.b + 0.5); vPiece = ivec2(row, piece);
        // Where this corner is on the car, doors included, before anything bent it.
        vBody = at * ${UNIT}; if (row > 0 && piece > 0 && piece < 8) vBody += texelFetch(uHarm, ivec2(${DOORS} - 1 + piece, row), 0).xyz;
        if (row > 0 && piece < 8) {
          float buckle = sin(vBody.x * 9.0 + vBody.z * 5.0) * sin(vBody.z * 11.0 + vBody.y * 7.0), low = mix(1.0, 0.3, smoothstep(0.85, 1.3, vBody.y));
          for (int i = 0; i < 8; i++) {
            vec4 d = texelFetch(uHarm, ivec2(i, row), 0); if (d.z <= 0.0) break;
            float k = max(0.0, 1.0 - length(vBody.xz - d.xy) / (0.6 + d.z * 2.2)); k *= k * (3.0 - 2.0 * k) * low;
            at.xz += vec2(sin(d.w), cos(d.w)) * d.z * k * (1.0 + 0.55 * buckle) * ${(1 / UNIT).toFixed(1)}; at.y += d.z * k * 0.45 * buckle * ${(1 / UNIT).toFixed(1)};
          }
        }
        vec4 w = modelMatrix * getBatchingMatrix(id) * vec4(at, 1.0), mv = viewMatrix * w; vWorld = w.xyz;
        vSkin = look.r; vUv = uv; vLight = shade; vDist = length(mv.xyz);
        vec4 p = projectionMatrix * mv; if (p.w > 0.0) p.xy = floor(p.xy / p.w * uGrid + 0.5) / uGrid * p.w; gl_Position = p;
      }`,
    fragmentShader: /* glsl */ `
      precision highp sampler2DArray;
      uniform sampler2DArray uSkins; uniform sampler2D uHarm; uniform float uFogFar; in vec3 vBody; flat in ivec2 vPiece; ${LIGHT} in vec3 vWorld; in vec2 vUv; in float vLight; in float vDist; flat in float vSkin; out vec4 frag;
      float hash(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5); }
      /** Glass with a star in it, or mostly gone. Side windows get a star every 80 cm, so each has its own. */
      vec3 pane(vec3 c, vec2 p, float level, float tall, bool side) {
        p = floor(p * 90.0) / 90.0; float cell = side ? floor(p.x / 0.8) : 0.0; vec2 q = p - vec2(side ? (cell + 0.5) * 0.8 : 0.18, tall * 0.79);
        float r = length(q), turn = atan(q.y, q.x) / 6.2832 + 0.5, spoke = floor(turn * 11.0), bent = turn * 11.0 + 0.22 * sin(r * 23.0 + spoke * 2.0);
        float ray = abs(fract(bent) - 0.5) * r * 6.2832 / 11.0, ring = abs(fract(r / 0.11 + 0.5 * hash(vec2(spoke, cell))) - 0.5) * 0.11;
        bool line = ray < 0.007 || (ring < 0.007 && r < 0.42) || r < 0.035;
        if (level > 1.5) { float edge = (side ? 0.36 : 0.5) * (0.72 + 0.5 * hash(vec2(floor(turn * 17.0), cell))); if (r < edge) return vec3(0.012, 0.012, 0.014); if (r < edge + 0.03) return vec3(0.75, 0.84, 0.84); }
        return line ? vec3(0.7, 0.78, 0.78) : mix(c, vec3(0.3, 0.35, 0.35), level > 1.5 ? 0.35 : 0.12);
      }
      vec3 harmed(vec3 c, bool glass) {
        vec4 state = texelFetch(uHarm, ivec2(9, vPiece.x), 0), panes = texelFetch(uHarm, ivec2(8, vPiece.x), 0);
        if (vPiece.y < 8) {
          if (glass) {
            vec3 n = normalize(cross(dFdx(vBody), dFdy(vBody))); bool side = abs(n.x) > 0.62;
            float level = side ? (vBody.x < 0.0 ? panes.z : panes.w) : vBody.z < 0.0 ? panes.x : panes.y;
            if (level > 0.5) c = pane(c, side ? vBody.zy : vBody.xy, level, state.y, side);
          } else {
            float bad = 0.0; for (int i = 0; i < 8; i++) { vec4 d = texelFetch(uHarm, ivec2(i, vPiece.x), 0); if (d.z <= 0.0) break; float k = max(0.0, 1.0 - length(vec3(vBody.xz - d.xy, (vBody.y - 0.6) * 0.8)) / (0.5 + d.z * 1.7)); bad = max(bad, k * min(1.0, 0.35 + d.z * 3.0)); }
            vec2 g = floor(vec2(vBody.x + vBody.z, vBody.y) * vec2(14.0, 55.0)); float scrape = hash(g) * 0.6 + hash(floor(g / vec2(3.0, 5.0))) * 0.4;
            c *= 1.0 - 0.5 * bad; if (scrape < bad * 0.75) c = mix(c, vec3(0.42, 0.41, 0.4) * (0.6 + 0.5 * hash(g.yx)), 0.75);
          }
        }
        if (state.x > 0.0) { float soot = state.x > 0.9 ? 0.94 : state.x * smoothstep(1.2, -1.0, vBody.z + state.z); vec2 g = floor(vec2(vBody.x + vBody.z * 0.7, vBody.y) * 22.0); c = mix(c, mix(vec3(0.03), vec3(0.16, 0.085, 0.05), step(0.62, hash(floor(g / 3.0)) * 0.7 + hash(g) * 0.3)), soot); }
        return c;
      }
      /** New paint, stripes and window film, with the shading of the skin under them. */
      vec3 dressed(vec3 c, float mark, vec3 n) {
        vec4 paint = texelFetch(uHarm, ivec2(${TUNED}, vPiece.x), 0), film = texelFetch(uHarm, ivec2(${TUNED + 3}, vPiece.x), 0); vec3 eye = normalize(cameraPosition - vWorld); float rim = pow(1.0 - abs(dot(n, eye)), 3.0);
        if (mark < 0.5) return film.w > 0.0 ? film.rgb * (0.55 + 0.5 * smoothstep(0.5, 1.25, vBody.y)) + 0.22 * rim : c;
        if (mark < 0.87) return c;
        vec4 stripe = texelFetch(uHarm, ivec2(${TUNED + 1}, vPiece.x), 0); float tone = clamp(max(c.r, max(c.g, c.b)) / texelFetch(uHarm, ivec2(9, vPiece.x), 0).w, 0.45, 1.5);
        if (paint.w > 0.0) {
          float kind = floor(paint.w), bad = fract(paint.w) / 0.9; vec3 p = paint.rgb;
          if (kind > 2.5) p = mix(p, p.gbr * 0.6 + vec3(0.25), 0.42 * smoothstep(0.3, 1.0, 1.0 - abs(dot(n, eye)))); // pearl turns another color at a slant
          // Runs hang down from where too much went on, and thin places show what was there before.
          if (bad > 0.15) { float side = floor((vBody.x + vBody.z) * 26.0), run = step(n.y, 0.4) * step(1.0 - bad * 0.45, hash(vec2(side, 3.0))) * step(hash(vec2(side, 9.0)) * 0.9, vBody.y); p = mix(p * (1.0 - 0.45 * run), c, 0.55 * bad * step(0.72, hash(floor(vBody.zy * 5.0) + floor(vBody.x * 5.0)))); }
          c = p * tone; c += (kind > 1.5 && kind < 2.5 ? 0.0 : 0.3) * rim * vec3(0.8, 0.9, 1.0);
        }
        float x = abs(vBody.x); if (stripe.w > 0.0 && n.y > 0.3 && x > 0.07 && x < 0.27) c = stripe.rgb * clamp(tone, 0.8, 1.15);
        return c;
      }
      /** The face of a wheel with new rims in it, inside a tire that stays as it was. */
      vec3 rims(vec3 c, float r) {
        vec4 rim = texelFetch(uHarm, ivec2(${TUNED + 2}, vPiece.x), 0); if (rim.w <= 0.0 || r > 0.7) return c;
        float turn = atan(vBody.z, vBody.y) / 6.2832 + 0.5, cut = rim.w - 1.0, lit = 1.0; vec3 dark = vec3(0.035);
        if (cut < 0.5) { float l = max(c.r, max(c.g, c.b)); return l > 0.2 ? rim.rgb * (0.45 + l) : c; }
        bool metal = r > 0.61 || r < 0.14;
        if (cut < 1.5) metal = metal || abs(fract(turn * 5.0) - 0.5) * r * 1.2566 < 0.075 + 0.05 * r;
        else if (cut < 2.5) { metal = metal || r < 0.36; lit = r > 0.36 ? 1.15 : 0.75 + 0.25 * step(0.3, r); if (!metal) return rim.rgb * mix(0.3, 0.7, smoothstep(0.36, 0.61, r)); }
        else { float a = turn * 10.0 + r * 3.0, b = turn * 10.0 - r * 3.0; metal = metal || min(abs(fract(a) - 0.5), abs(fract(b) - 0.5)) * r < 0.07; }
        return metal ? rim.rgb * lit * (0.75 + 0.35 * smoothstep(0.0, 0.7, r)) : dark;
      }
      void main() {
        float r = length(vBody.yz); if (vPiece.y == 20 && r > 0.7) discard; if (vPiece.y == 22 && r < 0.68 && abs(vBody.x) > 0.05) discard;
        vec4 skin = texture(uSkins, vec3(vUv, vSkin)); vec3 c = skin.rgb; if (vPiece.y == 21) c = vec3(0.2, 0.2, 0.21); vec3 n = facing(vWorld);
        if (vPiece.y == 23) c = rims(c, r); else if (vPiece.x > 0) { if (vPiece.y < 8) c = dressed(c, skin.a, n); c = harmed(c, skin.a < 0.5); }
        c *= vLight * lightAt(vWorld, n, 0.0); if (!gl_FrontFacing) c = c * 0.3; // the inside of a door or the shell
        float f = clamp(vDist / uFogFar, 0.0, 1.0); frag = vec4(mix(c, haze((vWorld - cameraPosition) / vDist), f * f), 1.0);
      }`,
  });
}

/** Flat, see-through squares drawn in one call. Shape 0 is square, 1 a soft round spot, 2 a soft-edged block. */
class Sprites {
  readonly mesh: THREE.InstancedMesh; private look = new THREE.InstancedBufferAttribute(new Float32Array(SPRITES * 3), 3); private n = 0; private C = new THREE.Color();
  constructor() {
    const g = new THREE.PlaneGeometry(1, 1); g.setAttribute('aLook', this.look); this.look.setUsage(THREE.DynamicDrawUsage);
    this.mesh = new THREE.InstancedMesh(g, new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3, uniforms, transparent: true, depthWrite: false, side: THREE.DoubleSide,
      vertexShader: /* glsl */ `in vec3 aLook; out vec2 vUv; out vec3 vCol; out vec3 vLook; out float vDist;
        void main() { vec4 mv = modelViewMatrix * instanceMatrix * vec4(position, 1.0); vUv = uv * 2.0 - 1.0; vCol = instanceColor; vLook = aLook; vDist = length(mv.xyz); gl_Position = projectionMatrix * mv; }`,
      fragmentShader: /* glsl */ `uniform vec3 uDay; uniform float uFogFar; in vec2 vUv; in vec3 vCol; in vec3 vLook; in float vDist; out vec4 frag;
        void main() {
          float a = vLook.x;
          if (vLook.y > 1.5) { vec2 e = smoothstep(1.0, 0.62, abs(vUv)); a *= e.x * e.y; } else if (vLook.y > 0.5) { float d = max(0.0, 1.0 - dot(vUv, vUv)); a *= d * d; }
          float f = clamp(vDist / uFogFar, 0.0, 1.0); frag = vec4(vLook.z > 0.5 ? vCol * uDay : vCol, a * (1.0 - f * f));
        }`,
    }), SPRITES);
    this.mesh.setColorAt(0, new THREE.Color()); this.mesh.frustumCulled = false; this.mesh.renderOrder = 5; this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  }
  begin() { this.n = 0; }
  add(m: THREE.Matrix4, color: number, alpha: number, shape: 0 | 1 | 2, lit = false) { if (this.n >= SPRITES) return; this.mesh.setMatrixAt(this.n, m); this.mesh.setColorAt(this.n, this.C.setHex(color)); this.look.setXYZ(this.n++, alpha, shape, lit ? 1 : 0); }
  end() { this.mesh.count = this.n; this.mesh.visible = this.n > 0; if (this.n > 0) { this.mesh.instanceMatrix.needsUpdate = true; this.mesh.instanceColor!.needsUpdate = true; this.look.needsUpdate = true; } }
}
