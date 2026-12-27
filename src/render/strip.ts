import * as THREE from 'three';
import { Rng } from '../core/rng';
import { LANES, carFor, type Drag } from '../game/race';
import { STRIP } from '../sim/dragrace';
import type { Car } from '../game/traffic';
import type { CarModels } from './carModels';
import { CarView } from './cars';
import { MeshBuilder, type Paint } from './mesh';
import { PeopleView, type Body } from './people';
import { setTimeOfDay, uniforms, type PsxRenderer } from './psx';
import { riders } from './riders';

/**
 * The strip: a dark road behind some warehouses, out of town, where nobody else drives. It is drawn small, from the side,
 * into the window of the race. It borrows the city's paint, cars and people, so it loads nothing of its own.
 */
const LAMPS = 28, SIDE = -10.5, /** How far behind the start and past the finish there is something to see. */ BACK = 40, ON = 130;
/** Where people stand: by the start, by the finish, and a few in between. */
const CROWD: [z: number, n: number][] = [[4, 18], [-STRIP.long, 18], [-110, 5], [-230, 5]];
/** Where the lamps that flash are: across the frame over the finish, on two posts by the start, and on the parked cars. */
const FINISH = Array.from({ length: 8 }, (_, i): [number, number, number] => [-6.65 + i * 1.4, 5.65, -STRIP.long]);

function scenery(): THREE.BufferGeometry {
  const m = new MeshBuilder(), r = new Rng(77), z0 = -STRIP.long - ON, z1 = BACK, road: Paint = { tex: 'asphalt', color: 0x8e8e96, scale: 6 }, white: Paint = { tex: 'white', color: 0xcfcfc8 }, dark: Paint = { tex: 'white', color: 0x1b1b1e }, steel: Paint = { tex: 'metal', color: 0x8a9098, scale: 2 };
  const flat = (x0: number, x1: number, a: number, b: number, y: number, p: Paint) => m.quad([x0, y, b], [x1 - x0, 0, 0], [0, 0, a - b], p.scale ? (x1 - x0) / p.scale : 1, p.scale ? (b - a) / p.scale : 1, p);
  // In pieces, so that corners snap to the pixels without tearing.
  for (let z = z0; z < z1; z += 20) { flat(-7, 7, z, z + 20, 0, road); flat(-34, -7, z, z + 20, -0.01, { tex: 'asphalt', color: 0x6a6660, scale: 7 }); flat(7, 24, z, z + 20, -0.01, { tex: 'asphalt', color: 0x5c5a56, scale: 7 }); for (const x of [-6.6, 6.5]) flat(x, x + 0.12, z, z + 20, 0.012, white); }
  for (let z = z0; z < z1; z += 9) flat(-0.07, 0.07, z, z + 4.5, 0.012, { tex: 'white', color: 0xd8b64a });
  flat(-6.6, 6.6, -2.4, -2.05, 0.014, white);
  for (let i = 0; i < 22; i++) for (let j = 0; j < 3; j++) flat(-6.6 + i * 0.6, -6 + i * 0.6, -STRIP.long - 0.6 * (j + 1), -STRIP.long - 0.6 * j, 0.014, (i + j) % 2 ? white : dark);
  // Black streaks where everybody has spun their wheels.
  for (const x of [LANES / 2, -LANES / 2]) for (const s of [-0.75, 0.75]) flat(x + s - 0.11, x + s + 0.11, -26, 1, 0.013, { tex: 'white', color: 0x26262a });
  // A rail along the far side, and the lamps behind it.
  for (let z = z0; z < z1; z += 8) { m.box(-8.1, 0.45, z, -8, 0.78, z + 8, steel); m.box(-8.2, 0, z, -8.06, 0.7, z + 0.14, steel); }
  for (let z = -STRIP.long - 84; z < z1; z += LAMPS) { m.box(SIDE - 0.09, 0, z - 0.09, SIDE + 0.09, 5.4, z + 0.09, steel); m.box(SIDE, 5.3, z - 0.07, SIDE + 1.9, 5.42, z + 0.07, steel); m.box(SIDE + 1.1, 5.18, z - 0.16, SIDE + 1.9, 5.3, z + 0.16, { tex: 'white', color: 0xffdf9c, glow: 1 }); }
  // Warehouses, with a light on here and there, and what is left lying about in front of them.
  for (let z = z1; z > z0;) {
    const w = r.range(18, 34), h = r.range(6, 13), wall = r.pick(['brick', 'metal', 'panel', 'painted'] as const), color = r.pick([0x7a5a4c, 0x6d7680, 0x80786a, 0x5c6a62]); const x = -22 - r.range(0, 5);
    m.box(x - 14, 0, z - w, x, h, z, { tex: wall, color, scale: 3 }, { tex: 'roof', color: 0x555555, scale: 4 });
    for (let d = z - 4; d > z - w + 5; d -= r.range(6, 9)) { const lit = r.chance(0.3); m.quad([x + 0.03, 0, d], [0, 0, -3.4], [0, 3.2, 0], 1, 1, { tex: 'rollup', color: 0x8c8c90 }, 0.8); if (h > 7) m.quad([x + 0.03, 4.4, d], [0, 0, -2.6], [0, 1.1, 0], 1, 1, { tex: 'white', color: lit ? 0xe8b860 : 0x20262e, glow: lit ? 0.85 : 0 }); }
    if (r.chance(0.8)) { const a = z - r.range(3, w - 3); m.box(-14.5, 0, a - 2.2, -12.9, 1.35, a, { tex: 'dumpster', color: 0x5f7a66 }); } if (r.chance(0.6)) { const a = z - r.range(3, w - 3); for (let k = 0; k < 3; k++) m.box(-13.4 - k * 0.7, 0, a - 0.6, -12.8 - k * 0.7, 0.9, a, { tex: 'drumRust' }); }
    z -= w + r.range(1, 7);
  }
  // A frame over the finish with its lights on, and tires stacked at both ends.
  const f = -STRIP.long; m.box(-7.6, 0, f - 0.12, -7.4, 5.6, f + 0.12, steel); m.box(-7.6, 5.2, f - 0.3, 4.6, 6.1, f + 0.3, { tex: 'white', color: 0x141418 }, { tex: 'white', color: 0x222228 }); for (const z of [1.6, -3.4]) m.box(-7.75, 0, z - 0.06, -7.63, 2.6, z + 0.06, steel);
  for (const z of [6, 3, f - 3, f + 3]) for (let k = 0; k < 4; k++) m.box(-7.9, k * 0.22, z - 0.35, -7.25, k * 0.22 + 0.2, z + 0.35, dark);
  return m.build();
}
/** Lamps that take turns, red and amber. One mesh each, shown and hidden. */
function beacons(cars: Car[]): [THREE.BufferGeometry, THREE.BufferGeometry] {
  return [0, 1].map(turn => {
    const m = new MeshBuilder(), lamp = (x: number, y: number, z: number, w: number, h: number, color: number) => m.box(x - w / 2, y, z - w / 2, x + w / 2, y + h, z + w / 2, { tex: 'white', color, glow: 1 });
    FINISH.forEach(([x, , z], i) => { if (i % 2 === turn) m.box(x - 0.35, 5.45, z - 0.37, x + 0.35, 5.85, z + 0.37, { tex: 'white', color: turn ? 0xffb02e : 0xff3a2a, glow: 1 }); });
    for (const [i, z] of [1.6, -3.4].entries()) lamp(-7.69, 2.6, z, 0.28, 0.24, i === turn ? 0xffb02e : 0x3a2a14);
    // Hazards on the cars that came to watch.
    cars.forEach((c, i) => { if (i % 2 === turn) for (const e of [-0.7, 0.7]) lamp(c.x + Math.sin(c.yaw) * 2.1 + Math.cos(c.yaw) * e, 0.72, c.z + Math.cos(c.yaw) * 2.1 - Math.sin(c.yaw) * e, 0.2, 0.14, 0xffa020); });
    return m.build();
  }) as [THREE.BufferGeometry, THREE.BufferGeometry];
}
/** Phones going off in the crowd: a few small white squares each time, in three sets. */
function flashes(crowd: Body[]): THREE.BufferGeometry[] {
  return [0, 1, 2].map(k => {
    const m = new MeshBuilder(); crowd.forEach((q, i) => { if (i % 7 === k * 2) m.box(q.x + 0.28, 1.72, q.z - 0.09, q.x + 0.3, 1.9, q.z + 0.09, { tex: 'white', color: 0xffffff, glow: 1 }); }); return m.build();
  });
}
/** A picture that says which lamp is nearest, the way the city's streets have one. */
function lampLight(): THREE.DataTexture {
  const N = 256, d = new Float32Array(N * 2), len = STRIP.long + ON + BACK; for (let j = 0; j < N; j++) { const z = -STRIP.long - ON + ((j + 0.5) / N) * len, first = -STRIP.long - 84, k = Math.max(0, Math.min(Math.floor((BACK - first - 0.01) / LAMPS), Math.round((z - first) / LAMPS))); d[j * 2] = SIDE + 1.5; d[j * 2 + 1] = first + k * LAMPS; }
  const t = new THREE.DataTexture(d, 1, N, THREE.RGFormat, THREE.FloatType); t.needsUpdate = true; return t;
}

export class StripView {
  private scene = new THREE.Scene(); private camera = new THREE.PerspectiveCamera(34, 1, 0.3, 260); private lamps = lampLight(); private cars: CarView; private people = new PeopleView(); private crowd: Body[] = []; private bodies: Body[] = []; private race: Drag | null = null; private parked: Car[] = []; private beacons: THREE.Mesh[] = []; private flashes: THREE.Mesh[] = []; private stand: { x: number; z: number }[] = []; private at = 0; private gap = 0;
  constructor(material: THREE.Material, models: CarModels) {
    this.cars = new CarView(models); this.camera.rotation.order = 'YXZ'; const road = new THREE.Mesh(scenery(), material); road.frustumCulled = false; this.scene.add(road, this.cars.group, this.people.group);
    const r = new Rng(11); for (const [i, kind] of (['sedan', 'coupe', 'pickup', 'cruiser'] as const).entries()) this.parked.push(carFor({ kind, color: 3 + i * 7, tune: { neon: i % 2 ? 0 : i + 1 } }, -13.6, (i < 2 ? 7 : -STRIP.long + 6) - (i % 2) * 9, Math.PI / 2 + 0.2)); for (const [z, n] of CROWD) for (let i = 0; i < n; i++) this.crowd.push({ x: -9.1 - (i % 3) * 0.85 - r.next() * 0.3, y: 0, z: z + (i - n / 2) * 0.95 + r.next() * 0.4, yaw: -Math.PI / 2 + r.range(-0.5, 0.5), look: r.int(0, 1e6), kind: 'civ', walk: 0, swing: 0, down: 0 });
    const add = (g: THREE.BufferGeometry) => { const mesh = new THREE.Mesh(g, material); mesh.frustumCulled = false; this.scene.add(mesh); return mesh; };
    this.beacons = beacons(this.parked).map(add); this.flashes = flashes(this.crowd).map(add); this.stand = this.crowd.map(q => ({ x: q.x, z: q.z }));
  }
  /** Draws the race over the whole canvas, and copies its middle into the window. The city is drawn over it afterwards. */
  draw(psx: PsxRenderer, race: Drag, dt: number, into: CanvasRenderingContext2D, wears: Body['wears']) {
    const u = uniforms, fresh = race !== this.race, [a, b] = race.runs; if (fresh) { this.race = race; this.at = 0; this.gap = 0; }
    const was = { lamps: u.uLamps.value, area: u.uLampArea.value.clone(), lot: u.uLot.value.clone(), room: u.uRoomOn.value, shade: u.uShadeOn.value, dark: u.uDarkN.value, far: u.uFogFar.value, shaft: u.uShaft.value.clone() };
    setTimeOfDay(20.6); u.uLamps.value = this.lamps; u.uLampArea.value.set(-1e4, -STRIP.long - ON, 1 / 2e4, 1 / (STRIP.long + ON + BACK)); u.uLot.value.set(0, 0, -1, -1); u.uShaft.value.set(0, 0, -1, -1); u.uRoomOn.value = 0; u.uShadeOn.value = 0; u.uDarkN.value = 0; u.uFogFar.value = 130;
    // Beside the cars and a little ahead, further back when they are apart and with every meter a second.
    const { width: W, height: H } = into.canvas, canvas = psx.gl.domElement, lead = Math.max(a.x, b.x), mid = race.mine ? a.x + Math.max(-5, Math.min(7, (b.x - a.x) / 2)) : (a.x + b.x) / 2 + Math.max(0, lead - (a.x + b.x) / 2 - 9), v = race.runs[0].v, k = fresh ? 1 : Math.min(1, dt * 5);
    this.gap += (Math.min(5, Math.abs(a.x - b.x) * 0.3) - this.gap) * k; this.at = fresh ? mid : this.at + (mid - this.at) * Math.min(1, dt * 9);
    const j = race.shake * race.shake * 0.09, shake = (n: number) => Math.sin(race.clock * n) * j, cam = this.camera, ahead = -0.4 + Math.min(3.2, v * 0.07) - race.kick * 0.5;
    cam.aspect = canvas.width / canvas.height; const crop = Math.min(1, (canvas.width / W) * H / canvas.height); cam.fov = (2 * Math.atan(Math.tan((15 + (a.boosting > 0 ? 1.6 : 0)) * Math.PI / 180) / crop) * 180) / Math.PI; cam.updateProjectionMatrix();
    cam.position.set(12.6 + this.gap + v * 0.03, 1.55 + shake(71) + this.gap * 0.1, -this.at - ahead + shake(53)); cam.rotation.set(0.01 + shake(61) * 0.1, Math.PI / 2 - 0.1, 0); cam.updateMatrixWorld();
    const bodies = this.bodies; bodies.length = 0;
    for (const [i, q] of this.crowd.entries()) if (Math.abs(q.z + this.at) < 34) {
      // The louder it gets, the more of them are at it: waving, then jumping, then everybody with their hands up and pressing forward.
      const wild = race.roar > 0.35 + (i % 7) * 0.08, mad = race.roar > 0.86, far = race.cars[0].z - q.z, home = this.stand[i]; q.yaw = -Math.PI / 2 - Math.max(-0.9, Math.min(0.9, far * 0.05)); q.pose = wild ? { upper: i % 3 === 0 ? 'point' : 'wave', raise: i % 4 === 1 || (mad && i % 4 !== 3) ? 1 : 0 } : i % 4 === 2 ? { clip: 'crossArms' } : undefined; q.y = wild && (mad || i % 2) ? Math.abs(Math.sin(race.clock * (6 + (i % 4)) + i * 1.7)) * (mad ? 0.22 : 0.09) : 0;
      // Whoever the cars are passing leans in to see.
      const near = Math.max(0, 1 - Math.abs(far) / 9); q.x = home.x + (wild ? near * 0.35 : 0); q.z = home.z + (wild ? Math.sin(race.clock * (2 + (i % 3)) + i) * 0.14 * race.roar : 0); bodies.push(q);
    }
    // Red and amber take turns, faster once somebody has won. Never more than three times a second.
    const turn = Math.floor(race.clock * (race.won !== null ? 5 : race.t >= 0 ? 3 : 1.4)) % 2; this.beacons.forEach((q, i) => { q.visible = i === turn; });
    const pop = Math.floor(race.clock * 9); this.flashes.forEach((q, i) => { q.visible = race.roar > 0.75 && pop % 5 === i; });
    riders(race.cars, race.mine ? race.cars[0] : null, { wears }, cam.position, bodies);
    this.people.update(bodies, cam, dt); this.cars.update({ cars: [...race.cars, ...this.parked], decor: [], scrap: [], inside: null, tires: [], marks: race.marks, puffs: race.puffs, clock: race.clock, shown: null }, cam, 130, 1);
    psx.render(this.scene, cam);
    const h = canvas.width * H / W, sh = Math.min(canvas.height, h), sw = sh * W / H; into.imageSmoothingEnabled = false; into.drawImage(canvas, (canvas.width - sw) / 2, (canvas.height - sh) / 2, sw, sh, 0, 0, W, H);
    u.uLamps.value = was.lamps; u.uLampArea.value.copy(was.area); u.uLot.value.copy(was.lot); u.uShaft.value.copy(was.shaft); u.uRoomOn.value = was.room; u.uShadeOn.value = was.shade; u.uDarkN.value = was.dark; u.uFogFar.value = was.far;
  }
}
