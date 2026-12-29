/**
 * The car lots as they look: gravel, asphalt or paving, and on it the pieces of carLotPieces.ts. What stands still is
 * drawn into the city's own mesh. The gate, the turning platform, the pressed cars and the prices on the windshields are
 * CarLotView. The cars themselves are traffic, see game/carlots.ts.
 */
import * as THREE from 'three';
import type { Colliders } from '../game/physics';
import { Rng } from '../core/rng';
import { CURB, type City } from '../world/city';
import { AISLE, OUT, PLATFORM, baysOf, carLotsOf, frameOf, rectOf, type CarLot } from '../world/carlots';
import type { Car } from '../game/traffic';
import type { Glass } from './glass';
import { CAR_LOT_PIECES, carLotPiece, slideLotGate, turnDisplay, type CarLotPiece } from './carLotPieces';
import type { CarModels } from './carModels';
import type { MeshBuilder } from './mesh';
import { Shape } from './shape';

const lotsOn = (city: City, block: number) => carLotsOf(city).filter(l => l.block === block);
const shapeOf = (m: MeshBuilder, l: CarLot) => { const f = frameOf(l), [ox, oz] = f.at(0, 0); return new Shape(m, ox, CURB, oz, f.rx, f.rz, f.nx, f.nz); };

/** The ground of a block's lots, in place of whatever paving or grass was drawn there since `from`. */
export function lotGround(m: MeshBuilder, city: City, block: number, from: number) {
  for (const l of lotsOn(city, block)) {
    const { w, d } = frameOf(l), rng = new Rng((city.seed ^ (l.tier + 3) * 977) >>> 0), floor = [{ tex: 'asphalt', color: 0xc2ad8e }, { tex: 'asphalt' }, { tex: 'paving', color: 0xe2e4ea }] as const;
    const rect = (u0: number, v0: number, u1: number, v1: number) => rectOf(l, u0, v0, u1, v1);
    m.carve(from, l.x0, -0.05, l.z0, l.x1, CURB + 0.012, l.z1);
    m.quad([l.x0, CURB, l.z1], [l.x1 - l.x0, 0, 0], [0, 0, l.z0 - l.z1], (l.x1 - l.x0) / 4, (l.z1 - l.z0) / 4, floor[l.tier]);
    const mark = (u0: number, v0: number, u1: number, v1: number, color: number) => { const r = rect(u0, v0, u1, v1); m.inlay(from, r.x0, r.z0, r.x1, r.z1, CURB, { tex: 'white', color, glow: 0.3 }); };
    if (l.tier === 0) { // oil on the gravel, under the cars and along the way in
      for (let i = 0; i < 26; i++) { const u = w / 2 + rng.pick([-OUT, 0, OUT]) + rng.range(-1.2, 1.2), v = rng.range(1, d - 6), a = rng.range(0.25, 0.9), b = rng.range(0.2, 0.7); mark(u - a / 2, v - b / 2, u + a / 2, v + b / 2, rng.pick([0x4a443a, 0x5a5042, 0x383430])); }
      continue;
    }
    // Painted bays.
    const paint = l.tier === 1 ? 0xd8d4c4 : 0xf4f4f6;
    for (const b of baysOf(l)) if (b.side < 0) for (const s of [-1, 1]) for (const v of [b.v - 1.6, b.v + 1.6]) mark(w / 2 + s * (AISLE - 0.1), v - 0.05, w / 2 + s * (OUT + 2.6), v + 0.05, paint);
  }
}

/** How big the pieces' strings of pennants and panels of glass are made. */
const PENNANTS = 6.4, /** Where the ends of a string hang in its own frame. */ HUNG = 1.134, PANEL = 4;
/** Nothing that stands still on a lot asks for the car models. The pressed cars do, and they are in CarLotView. */
const NO_CARS = {} as CarModels;
const draw = (key: CarLotPiece, a: Shape) => (CAR_LOT_PIECES[key] as (a: Shape, cars: CarModels) => void)(a, NO_CARS);

/**
 * A piece's own frame at a spot, its front toward the road. It is a true turn and never a mirror image, unlike the lot's
 * own u and v, so the lettering on the signs reads the right way.
 */
const facing = (m: MeshBuilder, l: CarLot, x: number, z: number) => { const { nx, nz } = frameOf(l); return new Shape(m, x, CURB, z, -nz, nx, -nx, -nz, 0.5); };

/** What stands still on the lot. */
export function lotWorks(m: MeshBuilder, city: City, block: number, walls: Colliders, glass: Glass) {
  for (const l of lotsOn(city, block)) {
    const { w, d, rx, rz, nx, nz, at } = frameOf(l), a = shapeOf(m, l), mid = w / 2, hand = rx * nz - rz * nx > 0 ? 1 : -1;
    a.glow = 0.5;
    const wall = (p0: number, q0: number, p1: number, q1: number, y0 = 0, y1 = 2.8, clear = false) => { const r = rectOf(l, p0, q0, p1, q1), k = walls.add(r.x0, r.z0, r.x1, r.z1, y0, CURB + y1); if (clear) k.clear = true; };
    const put = (key: CarLotPiece, u: number, v: number) => draw(key, facing(m, l, ...at(u, v)));
    /** A piece run from one point of the lot to another, stretched along its length to fit. */
    const span = (key: CarLotPiece, p0: number, q0: number, p1: number, q1: number, y: number, long: number) => {
      const [ax, az] = at(p0, q0), [bx, bz] = at(p1, q1), n = Math.hypot(bx - ax, bz - az), ux = (bx - ax) / n, uz = (bz - az) / n, k = n / long;
      draw(key, new Shape(m, (ax + bx) / 2, CURB + y, (az + bz) / 2, ux * k, uz * k, -uz * hand, ux * hand, 0.5, false, false));
    };
    if (l.tier === 0) {
      // The office, its door and steps toward the road, the tow bar to one side.
      put('trailer', mid, d - 1.9); wall(mid - 2.4, d - 3.2, mid + 3.44, d - 0.6);
      put('scrapSign', 3, 0.9); for (const u of [3 - 0.86, 3 + 0.86]) wall(u - 0.1, 0.8, u + 0.1, 1, 0, 1.9);
      for (const u of [4.6, w - 4.6]) { put('tires', u, d - 1.6); wall(u - 0.7, d - 2.2, u + 0.7, d - 1, 0, 0.6); }
      // The posts and panels either side of the gate. The gate itself opens, see CarLotView.
      for (const s of [-1, 1]) wall(mid + s * 2, 0, mid + s * 4, 0.2, 0, 2.35);
      wall(w - 3.8, d - 7.2, w - 1.8, d - 2.6, 0, 1.4); // the pressed cars
    } else if (l.tier === 1) {
      put('salesOffice', mid, d - 1.9); wall(mid - 2.3, d - 3.2, mid + 2.3, d - 0.6, 0, 3.2);
      put('poleSign', 3, 1); wall(2.67, 0.67, 3.33, 1.33, 0, 4.4);
      const H = 4.4, pole = a.flat(0x9a9ea6);
      const posts: [number, number][] = [[0.35, 0.35], [mid - 4.6, 0.35], [mid + 4.6, 0.35], [w - 0.35, 0.35], [0.35, d - 0.8], [w - 0.35, d - 0.8]];
      for (const [u, v] of posts) { a.tube(u, 0, v, u, H + 0.15, v, 0.05, pole, 0.04, 5); wall(u - 0.08, v - 0.08, u + 0.08, v + 0.08, 0, H); }
      for (const [i, j] of [[2, 3], [0, 4], [3, 5], [1, 4], [2, 5]]) span('pennants', posts[i][0], posts[i][1], posts[j][0], posts[j][1], H - HUNG, PENNANTS);
    } else { // the showroom: a flat roof on glass, open in the middle of the front
      const [u0, v0, u1, v1] = [1, d - 10, w - 1, d - 0.5], frame = a.flat(0x3c4048), white = a.flat(0xeceef2), H = 3.6, door = 3.6;
      a.box(u0, 0, v1 - 0.25, u1, H, v1, a.tex('panel', 0xd8dce2, 3), white);
      a.box(u0 - 0.5, H, v0 - 1.2, u1 + 0.5, H + 0.45, v1 + 0.2, white, a.flat(0x9a9ca2), true);
      a.box(u0 - 0.52, H + 0.12, v0 - 1.22, u1 + 0.52, H + 0.24, v0 - 1.18, a.flat(0x2a6ac0, 1));
      // Lights in the ceiling.
      for (let u = u0 + 2.5; u < u1 - 1; u += 4.5) a.box(u - 0.6, H - 0.05, (v0 + v1) / 2 - 0.15, u + 0.6, H, (v0 + v1) / 2 + 0.15, a.flat(0xfff4d8, 1));
      wall(u0, v1 - 0.25, u1, v1, 0, H);
      /** A run of glass panels, with a rail closing the gap up to the roof. */
      const run = (p0: number, q0: number, p1: number, q1: number) => {
        const len = Math.hypot(p1 - p0, q1 - q0), n = Math.max(1, Math.round(len / PANEL)), at2 = (t: number): [number, number] => [p0 + (p1 - p0) * t, q0 + (q1 - q0) * t];
        for (let i = 0; i < n; i++) {
          span('glassPanels', ...at2(i / n), ...at2((i + 1) / n), 0, PANEL);
          // The two panes of the piece, where carLotPiece would hang them.
          for (const [s0, s1] of [[0.0175, 0.4925], [0.5075, 0.9825]]) {
            const [ax, az] = at(...at2((i + s0) / n)), [bx, bz] = at(...at2((i + s1) / n)), dx = bx - ax, dz = bz - az, k = Math.hypot(dx, dz) || 1;
            glass.add(0x8fcae0, 0.2, new THREE.Matrix4().set(dx, 0, -dz / k, ax, 0, 2.96, 0, CURB + 0.174, dz, 0, dx / k, az, 0, 0, 0, 1));
          }
        }
        for (const t of [0, 1]) { const [p, q] = at2(t); a.box(p - 0.07, 0, q - 0.07, p + 0.07, H, q + 0.07, frame); }
        a.box(Math.min(p0, p1) - 0.07, 3.24, Math.min(q0, q1) - 0.07, Math.max(p0, p1) + 0.07, H, Math.max(q0, q1) + 0.07, frame);
        wall(Math.min(p0, p1) - 0.06, Math.min(q0, q1) - 0.06, Math.max(p0, p1) + 0.06, Math.max(q0, q1) + 0.06, 0, H, true);
      };
      run(u0 + 0.07, v0, mid - door, v0); run(mid + door, v0, u1 - 0.07, v0); run(u0 + 0.07, v0, u0 + 0.07, v1 - 0.3); run(u1 - 0.07, v0, u1 - 0.07, v1 - 0.3);
      put('salesDesk', u0 + 2, v1 - 2); wall(u0 + 0.9, v1 - 2.5, u0 + 3.1, v1 - 1.5, 0, 0.8);
      put('dealerSign', 2.4, 1.2); wall(1.42, 0.72, 3.38, 1.68, 0, 6);
      a.can(u1 - 1.2, v1 - 1.2, 0.3, 0, 0.5, a.flat(0x6a4a3a)); a.blob(u1 - 1.2, 1.05, v1 - 1.2, 0.5, 0.65, 0.5, a.tex('leaves', 0xffffff, 1), 7);
    }
    // The light poles stand where placeCarLots put the lamps, which keep the light and the post to walk into.
    for (const p of city.props) if (p.kind === 'lamp' && p.bare && p.x > l.x0 && p.x < l.x1 && p.z > l.z0 && p.z < l.z1) draw('lightPole', facing(m, l, p.x, p.z));
  }
}

/**
 * Where the price card goes on each kind: the foot and the head of its windshield, as how far ahead of the middle and
 * how high, measured from the models. Motorcycles carry a small one in front of the rider.
 */
export const WINDSHIELD: Record<string, [number, number, number, number]> = {
  sedan: [0.95, 1.1, 0.26, 1.57], hatch: [0.87, 1.06, 0.37, 1.51], wagon: [1.14, 1.03, 0.69, 1.52], pickup: [0.56, 1.07, 0.02, 1.47],
  van: [1.5, 1.42, 0.86, 1.96], truck: [1.58, 1.43, 1.28, 2.25], coupe: [0.55, 1.07, 0, 1.39], cruiser: [0.92, 1.08, 0.4, 1.46],
  offroad: [1.1, 1.3, 0.7, 1.73], vintage: [0.61, 1.36, 0.55, 2], limo: [1.45, 1.08, 0.92, 1.46], boxtruck: [1.58, 1.43, 1.28, 2.25],
  tow: [0.56, 1.07, 0.02, 1.47], roadster: [0.34, 0.98, 0.32, 1.25], sportbike: [0.58, 1.06, 0.56, 1.33], steambike: [0.5, 0.9, 0.48, 1.17],
  lowrider: [0.92, 1.02, 0.4, 1.39], compact: [0.87, 1.02, 0.32, 1.44], gt: [0.5, 0.97, -0.2, 1.25], minivan: [1.45, 1.33, 0.6, 1.84],
  hearse: [1.35, 0.99, 0.79, 1.58], trail: [0.6, 1.26, 0.0, 1.82], luxsuv: [1.28, 1.0, 0.7, 1.65],
  wedge: [0.55, 0.96, 0.12, 1.21], executive: [0.85, 1.02, 0.29, 1.4], roundback: [0.96, 1.08, 0.34, 1.45],
};
const BIKES = new Set(['roadster', 'sportbike', 'steambike']);
/** How near a gate opens for somebody, and how far off a lot's moving pieces and prices are still drawn. */
const GATE = 14, SEEN = 140;

interface Tag { card: THREE.Mesh; price: number; car: Car }
interface Moving { lot: number; mesh: THREE.Mesh; open: number }

/** The gates, the turning platform, the pressed cars and the price on each windshield. */
export class CarLotView {
  readonly group = new THREE.Group();
  /** What the player has added to their own lot, and as what it was last put up. */ private mine = new THREE.Group(); private built = '';
  private city: City | null = null; private gates: Moving[] = []; private stills: Moving[] = []; private tags = new Map<Car, Tag>();
  constructor(private material: THREE.Material, private cars: CarModels) {}
  private build(city: City) {
    this.city = city; this.group.clear(); this.group.add(this.mine); this.built = ''; this.gates = []; this.stills = []; this.drop();
    carLotsOf(city).forEach((l, lot) => {
      const f = frameOf(l), put = (key: CarLotPiece, u: number, v: number, turn = 0) => {
        const mesh = carLotPiece(key, this.material, this.cars), [x, z] = f.at(u, v);
        // Its own front toward the road.
        mesh.position.set(x, CURB, z); mesh.rotation.y = Math.atan2(-f.nx, -f.nz) + turn; this.group.add(mesh); return { lot, mesh, open: 0 };
      };
      if (l.tier === 0) { this.gates.push(put('fence', f.w / 2, 0.1)); this.stills.push(put('crushed', f.w - 2.8, f.d - 4.9, Math.PI / 2)); }
      if (l.tier === 2) this.stills.push(put('platform', f.w / 2 - PLATFORM.u, f.d - PLATFORM.v));
    });
  }
  private drop(car?: Car) {
    for (const [c, t] of this.tags) { if (car && c !== car) continue; this.group.remove(t.card); (t.card.getObjectByName('price') as THREE.Mesh).geometry.dispose(); this.tags.delete(c); }
  }
  /**
   * The player's own lot shows what it has become: a used lot gets pennants and a sign, a dealership its tower sign, and
   * floodlights their poles.
   */
  dress(city: City, lot: number, level: number, lights: boolean) {
    const key = `${lot}:${level}:${lights}`, l = carLotsOf(city)[lot]; if (key === this.built || this.city !== city) return;
    this.built = key; this.mine.clear(); if (!l || !level) return;
    const f = frameOf(l), put = (k: CarLotPiece, u: number, v: number, y = 0, wide = 1) => {
      const mesh = carLotPiece(k, this.material, this.cars), [x, z] = f.at(u, v);
      mesh.position.set(x, CURB + y, z); mesh.rotation.y = Math.atan2(-f.nx, -f.nz); mesh.scale.x = wide; this.mine.add(mesh);
    };
    if (level > 1) { put('pennants', f.w / 2, 0.5, 4.4 - HUNG, (f.w - 1.4) / PENNANTS); for (const u of [0.7, f.w - 0.7]) put('lightPole', u, 0.5); }
    if (level === 2) put('poleSign', f.w - 3, 1.2);
    if (level === 3) put('dealerSign', f.w - 2.4, 1.2);
    if (lights) for (const u of [0.6, f.w - 0.6]) put('lightPole', u, f.d / 2);
  }
  /** `open` says whether a lot is trading. `seconds` turns the platform, the same clock that turns the car on it. */
  update(city: City, all: Car[], price: (c: Car) => number, open: (lot: number) => boolean, eye: { x: number; z: number }, seconds: number, dt: number) {
    if (this.city !== city) this.build(city);
    const near = (p: { x: number; z: number }, d: number) => (p.x - eye.x) ** 2 + (p.z - eye.z) ** 2 < d * d;
    for (const q of [...this.gates, ...this.stills]) q.mesh.visible = near(q.mesh.position, SEEN);
    for (const q of this.stills) turnDisplay(q.mesh, seconds);
    // Open for business, or for whoever comes up to it, so that nothing is ever shut in.
    for (const g of this.gates) {
      const want = open(g.lot) || near(g.mesh.position, GATE) ? 1 : 0;
      g.open += Math.max(-dt / 1.6, Math.min(dt / 1.6, want - g.open)); slideLotGate(g.mesh, g.open);
    }
    const seen = new Set<Car>();
    for (const c of all) {
      const fit = (c.sale || c.unit !== undefined) && WINDSHIELD[c.kind]; if (!fit || c.demo || c.mode !== 'parked' || !near(c, SEEN)) continue;
      seen.add(c);
      const cost = price(c);
      let t = this.tags.get(c);
      if (t && t.price !== cost) { this.drop(c); t = undefined; }
      if (!t) { const card = carLotPiece('windshield', this.material, this.cars, cost); card.rotation.order = 'YXZ'; this.group.add(card); this.tags.set(c, (t = { card, price: cost, car: c })); }
      place(t.card, c, fit);
    }
    for (const c of [...this.tags.keys()]) if (!seen.has(c)) this.drop(c);
  }
}

/** Lays the card on the glass: a little way up it, just clear of it, leaning as it leans. */
export function place(card: THREE.Object3D, c: { kind: string; x: number; y: number; z: number; yaw: number }, [z0, y0, z1, y1]: [number, number, number, number]) {
  const lean = Math.atan2(z0 - z1, y1 - y0), size = BIKES.has(c.kind) ? 0.55 : 1;
  const ahead = z0 + (z1 - z0) * 0.12 + Math.cos(lean) * 0.05, up = y0 + (y1 - y0) * 0.12 + Math.sin(lean) * 0.05;
  card.position.set(c.x - Math.sin(c.yaw) * ahead, c.y + up, c.z - Math.cos(c.yaw) * ahead);
  card.rotation.set(-lean, c.yaw + Math.PI, 0); card.scale.setScalar(size);
}
