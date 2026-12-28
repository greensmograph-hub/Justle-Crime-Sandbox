import * as THREE from 'three';
import { Rng } from '../core/rng';
import { SLIP, reach, type Box, type Route, type Slip } from '../sim/slip';
import { MeshBuilder, type Paint } from './mesh';
import { PeopleView, type Body } from './people';
import { setTimeOfDay, uniforms, type PsxRenderer } from './psx';
import { CALM, Waters } from './water';

/**
 * The yard the player slips across, drawn from above and behind into the window of the game: the containers or counters,
 * the agents, and on the ground what each of them can see. It borrows the city's paint and people, so it loads nothing.
 */
const RAYS = 20, TINT = { calm: new THREE.Color(0xffd45a), seen: new THREE.Color(0xff2a1f), turned: new THREE.Color(0xff8a2a) };
const flat = (color: number, glow = 0): Paint => ({ tex: 'white', color, glow });
type Flat = (x0: number, x1: number, z0: number, z1: number, y: number, p: Paint) => void;

function cover(m: MeshBuilder, b: Box, r: Rng) {
  const { x0, x1, z0, z1, h } = b, w = x1 - x0, d = z1 - z0, cx = (x0 + x1) / 2, dark = flat(0x17181c), steel: Paint = { tex: 'metal', color: 0xa0a6ae, scale: 2 };
  switch (b.is) {
    case 'container': {
      const paint: Paint = { tex: 'rollup', color: r.pick([0x9a4a36, 0x2f6c74, 0x3c6b3c, 0x8a7430, 0x44507a]), scale: 1.2 };
      m.box(x0, 0.12, z0, x1, h, z1, paint, { tex: 'metal', color: paint.color, scale: 2 });
      for (const x of [x0, x1 - 0.14]) for (const z of [z0, z1 - 0.14]) m.box(x - 0.01, 0, z - 0.01, x + 0.15, h + 0.06, z + 0.15, dark);
      // Door bars and a stencilled plate on the side that faces the way in.
      for (let i = 1; i < 4; i++) m.box(x0 + (w * i) / 4 - 0.04, 0.3, z1, x0 + (w * i) / 4 + 0.04, h - 0.25, z1 + 0.05, steel);
      m.box(cx - 0.6, h * 0.55, z1 + 0.05, cx + 0.6, h * 0.72, z1 + 0.07, flat(0xd8d4c4));
      break;
    }
    case 'crates': {
      for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) { const s = 0.04 * r.range(0, 2), ax = x0 + (i * w) / 2 + s, az = z0 + (j * d) / 2 + s; m.box(ax, 0, az, ax + w / 2 - 0.1, 0.95, az + d / 2 - 0.1, { tex: 'crate' }); }
      m.box(x0 + 0.2, 0.96, z0 + 0.25, cx + 0.3, h, z1 - 0.3, { tex: 'crate', color: 0xd8c8a8 });
      break;
    }
    case 'truck': {
      m.box(x0, 0.55, z0 + 0.1, x1 - 1.5, h, z1 - 0.1, { tex: 'panel', color: 0xc8c4b8, scale: 3 });
      m.box(x1 - 1.45, 0.55, z0 + 0.2, x1, h * 0.85, z1 - 0.2, flat(0x35506a)); m.box(x1 - 1.3, h * 0.55, z1 - 0.2, x1 - 0.25, h * 0.78, z1 - 0.17, flat(0x9ec4d8, 0.35));
      m.box(x0, 0.4, z0 + 0.25, x1, 0.6, z1 - 0.25, dark);
      for (const x of [x0 + 0.25, x0 + 1.1, x1 - 1.2]) for (const z of [z0, z1 - 0.3]) m.box(x, 0, z, x + 0.7, 0.65, z + 0.3, flat(0x0c0c0e));
      m.box(x1 - 0.02, 0.7, z1 - 0.55, x1 + 0.03, 0.9, z1 - 0.3, flat(0xfff0c0, 1)); m.box(x0 - 0.03, 0.7, z1 - 0.45, x0 + 0.02, 0.9, z1 - 0.25, flat(0xff3a2a, 1));
      break;
    }
    case 'cart': {
      // A train of baggage carts, stacked with cases.
      m.box(x0, 0.35, z0, x1, 0.55, z1, steel); for (const x of [x0 + 0.1, x1 - 0.4]) for (const z of [z0 + 0.1, z1 - 0.4]) m.box(x, 0, z, x + 0.3, 0.35, z + 0.3, flat(0x0c0c0e));
      for (let y = 0.55, k = 0; y < h - 0.3; y += 0.46, k++) for (let i = 0; i < 3; i++) m.box(x0 + 0.08 + (i * w) / 3, y, z0 + 0.15 + (k % 2) * 0.2, x0 + (w * (i + 1)) / 3 - 0.08, y + 0.42, z1 - 0.15 - ((k + i) % 2) * 0.2, { tex: 'cloth', color: r.pick([0x7a2a24, 0x243a5a, 0x3a5a3a, 0x2a2a2e, 0x8a6a3a]) });
      for (const x of [x0, x1 - 0.08]) m.box(x, 0.55, z0, x + 0.08, h, z0 + 0.08, steel);
      break;
    }
    case 'pillar': {
      m.box(x0, 0, z0, x1, 0.3, z1, flat(0x3a3a40)); m.box(x0 + 0.25, 0.3, z0 + 0.25, x1 - 0.25, h + 0.9, z1 - 0.25, { tex: 'tiles', color: 0xc8c0b0, scale: 1.5 }); m.box(x0 + 0.22, 1.3, z1 - 0.22, x1 - 0.22, 2, z1 - 0.2, flat(0xe8b040, 0.6));
      break;
    }
    case 'counter': {
      m.box(x0, 0, z0 + 0.8, x1, 1.15, z1, { tex: 'wood', color: 0x8a5a3a, scale: 1.5 }, { tex: 'wood', color: 0xc8a070, scale: 1.5 });
      m.box(x0, 0, z0, x1, h, z0 + 0.35, { tex: 'panel', color: 0x3a4a66, scale: 2 });
      for (let x = x0 + 0.5; x < x1 - 0.8; x += 1.5) { m.box(x, 1.55, z0 + 0.35, x + 1.1, 2.15, z0 + 0.4, flat(0x10202a)); m.box(x + 0.1, 1.9, z0 + 0.4, x + 0.9, 1.98, z0 + 0.42, flat(0x6ae0a0, 1)); m.box(x + 0.1, 1.7, z0 + 0.4, x + 0.6, 1.76, z0 + 0.42, flat(0xf0c850, 1)); m.box(x + 0.3, 1.16, z1 - 0.5, x + 0.8, 1.45, z1 - 0.4, dark); }
      break;
    }
    case 'machine': {
      // Vending machines back to back.
      for (let i = 0; i < 2; i++) { const ax = x0 + (i * w) / 2 + 0.05, bx = x0 + ((i + 1) * w) / 2 - 0.05, tint = i ? 0x2a5aa8 : 0xa82a24; m.box(ax, 0, z0, bx, h, z1, flat(tint)); m.box(ax + 0.12, 0.6, z1, bx - 0.12, h - 0.2, z1 + 0.03, flat(0xbfe4ff, 0.75)); for (let y = 0.75; y < h - 0.4; y += 0.32) for (let x = ax + 0.2; x < bx - 0.25; x += 0.22) m.box(x, y, z1 + 0.03, x + 0.12, y + 0.2, z1 + 0.05, flat(r.pick([0xf0c030, 0xe04848, 0x40a050, 0xf08030]), 0.4)); }
      break;
    }
  }
}

/** A rope of posts round the edge, so the edge of the yard reads. */
function rail(m: MeshBuilder, x: number, p: Paint) { for (let z = -SLIP.long; z <= 0; z += 3) m.box(x - 0.08, 0, z - 0.08, x + 0.08, 0.9, z + 0.08, p); m.box(x - 0.03, 0.78, -SLIP.long, x + 0.03, 0.86, 0, p); }

function ride(m: MeshBuilder, route: Route, gx: number, lay: Flat) {
  const L = SLIP.long, z = -L, white = flat(0xd8d6cc), dark = flat(0x14161c);
  if (route === 'ship') {
    // The freighter alongside the end of the pier, and the gangway up to it.
    m.box(-14, -1.2, z - 7, 14, 2.4, z - 2.2, { tex: 'metal', color: 0x34404a, scale: 3 }, { tex: 'metal', color: 0x50555c, scale: 3 }); m.box(-14, -1.2, z - 2.2, 14, -0.2, z - 2.17, flat(0x8a2a22));
    m.box(5, 2.4, z - 6.5, 11, 5.4, z - 3.5, white); for (let x = 5.5; x < 10.5; x += 1.1) m.box(x, 4.3, z - 3.5, x + 0.6, 4.9, z - 3.47, flat(0xffd97a, 1)); m.box(7, 5.4, z - 5.5, 8.4, 7.4, z - 4.3, flat(0xc4140a));
    m.box(-11, 2.4, z - 6, -4, 3.6, z - 3, { tex: 'rollup', color: 0x9a4a36, scale: 1.2 });
    for (let i = 0; i < 9; i++) m.box(gx - 0.8, i * 0.27, z + 0.9 - i * 0.36, gx + 0.8, i * 0.27 + 0.14, z + 1.26 - i * 0.36, { tex: 'wood', color: 0xb89060, scale: 1 });
    for (const x of [gx - 0.9, gx + 0.82]) for (let i = 0; i < 4; i++) m.box(x, i * 0.8, z + 0.8 - i * 1.05, x + 0.08, i * 0.8 + 1.1, z + 0.88 - i * 1.05, white);
  } else if (route === 'jet') {
    // The business jet side on: a narrow body with a pointed nose, a swept wing, its tail in red, the door open and the steps down.
    m.box(gx - 7, 1.3, z - 3.8, gx + 5, 2.9, z - 2.2, white); m.box(gx + 5, 1.45, z - 3.6, gx + 6.2, 2.6, z - 2.4, white); m.box(gx + 6.2, 1.6, z - 3.3, gx + 7.2, 2.2, z - 2.7, white);
    m.box(gx + 4.4, 2.35, z - 2.2, gx + 5.7, 2.75, z - 2.16, flat(0x1c2c40)); m.box(gx - 7, 1.75, z - 2.2, gx + 5, 1.9, z - 2.17, flat(0xc4140a));
    for (let x = gx - 6; x < gx - 1.6; x += 0.9) m.box(x, 2.15, z - 2.2, x + 0.4, 2.55, z - 2.17, flat(0xffe6a0, 1));
    for (let i = 0; i < 4; i++) m.box(gx + 2 - i * 0.5, 1.4, z - 2.2 + i * 0.45, gx + 4 - i * 0.7, 1.55, z - 1.75 + i * 0.45, flat(0xb8bcc4));
    for (let i = 0; i < 4; i++) m.box(gx - 7 - i * 0.45, 2.9 + i * 0.55, z - 3.15, gx - 5.4 - i * 0.55, 3.45 + i * 0.55, z - 2.85, flat(0xc4140a)); m.box(gx - 9.4, 5.1, z - 4.2, gx - 7.9, 5.22, z - 1.8, white);
    m.box(gx - 5.6, 2.2, z - 2.2, gx - 3.4, 3, z - 1.4, flat(0x50545c)); m.box(gx - 3.4, 2.35, z - 2.05, gx - 3.3, 2.85, z - 1.55, dark);
    m.box(gx - 0.65, 1.4, z - 2.2, gx + 0.65, 2.8, z - 2.16, flat(0xffd97a, 1));
    for (let i = 0; i < 6; i++) m.box(gx - 0.7, i * 0.23, z - 0.1 - i * 0.36, gx + 0.7, i * 0.23 + 0.1, z + 0.26 - i * 0.36, { tex: 'metal', color: 0xb8bcc4, scale: 1 });
    for (const x of [gx - 2.6, gx + 3.4]) m.box(x - 0.25, 0, z - 3.3, x + 0.25, 1.3, z - 2.8, dark);
    // A hangar behind it, its door rolled down.
    m.box(-15, 0, z - 15, 15, 7, z - 11, { tex: 'metal', color: 0x4a5460, scale: 3 }, { tex: 'roof', color: 0x33363c, scale: 4 }); m.box(-7, 0, z - 11, 7, 5, z - 10.96, { tex: 'rollup', color: 0x6a6e76, scale: 2 });
  } else {
    // The gate: a wall with its doors lit, and the little aeroplane out past the glass.
    for (const [a, b] of [[-SLIP.wide, gx - 1.4], [gx + 1.4, SLIP.wide]]) if (b > a) { m.box(a, 0, z - 0.4, b, 1, z, { tex: 'panel', color: 0x586478, scale: 2 }); for (let x = a; x < b; x += 2) m.box(x, 1, z - 0.3, x + 0.14, 3.2, z - 0.16, flat(0xb8bcc4)); m.box(a, 3.2, z - 0.4, b, 3.8, z, flat(0x2a3448)); }
    m.box(gx - 1.4, 3, z - 0.4, gx + 1.4, 3.8, z, flat(0x14241c)); m.box(gx - 1, 3.2, z, gx + 1, 3.6, z + 0.03, flat(0x6ae0a0, 1));
    m.box(gx - 1.25, 0, z - 0.3, gx - 0.05, 2.9, z - 0.24, flat(0x9ec4d8, 0.5)); m.box(gx + 0.05, 0, z - 0.3, gx + 1.25, 2.9, z - 0.24, flat(0x9ec4d8, 0.5));
    m.box(-7, 1.2, z - 7, 5, 2.6, z - 5, white); m.box(-9, 1.5, z - 9, 1, 1.7, z - 4, white); for (let x = -6; x < 3; x += 1.2) m.box(x, 1.9, z - 5, x + 0.5, 2.3, z - 4.96, flat(0xffe6a0, 1));
  }
  // Where to get to.
  lay(gx - 1.2, gx + 1.2, z + 1.15, z + 1.3, 0.02, flat(0x6ae0a0, 1)); lay(gx - 1.2, gx + 1.2, z + 2.6, z + 2.75, 0.02, flat(0x6ae0a0, 1));
}

function scenery(slip: Slip, water: Waters): THREE.BufferGeometry {
  const m = new MeshBuilder(), r = new Rng(31), { route, yard } = slip, W = SLIP.wide, L = SLIP.long;
  const lay: Flat = (x0, x1, z0, z1, y, p) => m.quad([x0, y, z1], [x1 - x0, 0, 0], [0, 0, z0 - z1], p.scale ? (x1 - x0) / p.scale : 1, p.scale ? (z1 - z0) / p.scale : 1, p);
  const floor: Paint = route === 'ship' ? { tex: 'wood', color: 0x8a7a68, scale: 4 } : route === 'jet' ? { tex: 'asphalt', color: 0x8e8e96, scale: 6 } : { tex: 'tiles', color: 0xa8a498, scale: 2.5 };
  // In pieces, so that corners snap to the pixels without tearing.
  for (let z = -L; z < 9; z += 5) for (let x = -W; x < W; x += 5) lay(x, x + 5, z, z + 5, 0, floor);
  if (route === 'ship') {
    for (const s of [-1, 1]) { water.add({ x0: s < 0 ? -W - 40 : W, x1: s < 0 ? -W : W + 40, z0: -L - 30, z1: 12 }, CALM); m.box(s * W - 0.25, -0.9, -L, s * W + 0.25, 0.04, 9, { tex: 'wood', color: 0x5a4432, scale: 2 }); for (let z = -L + 2; z < 6; z += 5) m.box(s * (W - 0.35) - 0.18, 0, z - 0.18, s * (W - 0.35) + 0.18, 0.55, z + 0.18, flat(0x1c1c20)); }
  } else {
    for (const s of [-1, 1]) for (let z = -L - 8; z < 12; z += 10) lay(s < 0 ? -W - 14 : W, s < 0 ? -W : W + 14, z, z + 10, -0.02, route === 'jet' ? { tex: 'grass', color: 0x5a6a50, scale: 5 } : { tex: 'tiles', color: 0x6a665e, scale: 2.5 });
    if (route === 'jet') { for (const x of [-W + 0.6, 0, W - 0.7]) for (let z = -L; z < 4; z += 4) lay(x, x + 0.14, z, z + 2.4, 0.012, flat(0xd8b64a)); for (const s of [-1, 1]) rail(m, s * (W + 0.2), flat(0x8a9098)); }
    else for (const s of [-1, 1]) { rail(m, s * (W + 0.2), flat(0xc4a040)); for (let z = -L + 4; z < 2; z += 7) { const x = s * (W + 2.4); m.box(x - 0.5, 0, z - 1.6, x + 0.5, 0.5, z + 1.6, { tex: 'fabric', color: 0x2a4a7a }); m.box(x + s * 0.3, 0.5, z - 1.6, x + s * 0.5, 1.1, z + 1.6, { tex: 'fabric', color: 0x2a4a7a }); if (r.chance(0.7)) m.box(x - s * 0.9, 0, z + 1.8, x - s * 0.4, 0.6, z + 2.3, { tex: 'cloth', color: 0x6a3a2a }); } }
  }
  // Lamp posts down both sides.
  for (let z = -L + 3; z < 3; z += 9) for (const s of [-1, 1]) { const x = s * (W + 0.7); m.box(x - 0.07, 0, z - 0.07, x + 0.07, 4.2, z + 0.07, flat(0x50545c)); m.box(x - 0.3 - s * 0.25, 4.1, z - 0.18, x + 0.3 - s * 0.25, 4.3, z + 0.18, flat(0xffdf9c, 1)); }
  for (const b of yard.boxes) cover(m, b, r);
  ride(m, route, yard.goal.x, lay);
  return m.build();
}

export class SlipView {
  private scene = new THREE.Scene(); private camera = new THREE.PerspectiveCamera(44, 2, 0.3, 120); private people = new PeopleView(); private slip: Slip | null = null; private ground: THREE.Mesh | null = null; private bodies: Body[] = []; private trail: { x: number; z: number }[] = []; private lamps = lamps();
  private water: Waters | null = null; private pools: THREE.Mesh[] = [];
  private cones: { mesh: THREE.Mesh; pos: THREE.BufferAttribute; mat: THREE.MeshBasicMaterial }[] = []; private bottle: THREE.Mesh; private mates: Body[] = []; private walked = 0; private point = new THREE.Vector3();
  constructor(private material: THREE.Material) {
    const m = new MeshBuilder(); m.box(-0.07, -0.14, -0.07, 0.07, 0.1, 0.07, flat(0x3a8a4a, 0.5)); m.box(-0.03, 0.1, -0.03, 0.03, 0.22, 0.03, flat(0x3a8a4a, 0.5)); this.bottle = new THREE.Mesh(m.build(), material); this.bottle.frustumCulled = false;
    this.scene.add(this.people.group, this.bottle);
  }
  private build(slip: Slip) {
    this.slip = slip; this.trail = []; this.walked = 0;
    if (this.ground) { this.scene.remove(this.ground); this.ground.geometry.dispose(); }
    for (const q of this.pools) { this.scene.remove(q); q.geometry.dispose(); } this.water?.dispose();
    this.water = new Waters(-0.9);
    this.ground = new THREE.Mesh(scenery(slip, this.water), this.material); this.ground.frustumCulled = false; this.scene.add(this.ground);
    this.pools = this.water.build(); if (this.pools.length) this.scene.add(...this.pools);
    for (const c of this.cones) { this.scene.remove(c.mesh); c.mesh.geometry.dispose(); c.mat.dispose(); }
    this.cones = slip.agents.map(() => {
      // A fan from their feet, each edge as far as they can see that way.
      const g = new THREE.BufferGeometry(), pos = new THREE.BufferAttribute(new Float32Array((RAYS + 2) * 3), 3), index: number[] = []; pos.setUsage(THREE.DynamicDrawUsage);
      for (let i = 1; i <= RAYS; i++) index.push(0, i, i + 1);
      g.setAttribute('position', pos); g.setIndex(index);
      const mat = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.3, depthWrite: false, side: THREE.DoubleSide }), mesh = new THREE.Mesh(g, mat); mesh.frustumCulled = false; mesh.renderOrder = 1; this.scene.add(mesh); return { mesh, pos, mat };
    });
  }
  /** Draws the yard over the whole canvas and copies its middle into the window. The city is drawn over it afterwards. */
  draw(psx: PsxRenderer, slip: Slip, dt: number, into: CanvasRenderingContext2D, wears: Body['wears'], company: { look: number; first: string }[]) {
    if (slip !== this.slip) { this.build(slip); this.mates = company.map(c => ({ x: slip.x, y: 0, z: slip.z + 1, yaw: 0, look: c.look, first: c.first, kind: 'civ', walk: 0, swing: 0, down: 0 })); }
    const u = uniforms, was = { lamps: u.uLamps.value, area: u.uLampArea.value.clone(), lot: u.uLot.value.clone(), room: u.uRoomOn.value, shade: u.uShadeOn.value, dark: u.uDarkN.value, far: u.uFogFar.value, shaft: u.uShaft.value.clone() };
    setTimeOfDay(slip.route === 'ticket' ? 18.4 : 19.4); u.uLamps.value = this.lamps; u.uLampArea.value.set(-20, -44, 1 / 40, 1 / 56); u.uLot.value.set(0, 0, -1, -1); u.uShaft.value.set(0, 0, -1, -1); u.uRoomOn.value = 0; u.uShadeOn.value = 0; u.uDarkN.value = 0; u.uFogFar.value = 120;

    const bodies = this.bodies; bodies.length = 0;
    if (slip.walking) this.walked += dt * (slip.hurrying ? SLIP.hurry : SLIP.walk);
    bodies.push(this.me(slip, wears));
    // Whoever came along keeps to your steps.
    const last = this.trail[this.trail.length - 1]; if (!last || Math.hypot(last.x - slip.x, last.z - slip.z) > 0.25) this.trail.push({ x: slip.x, z: slip.z });
    this.mates.forEach((q, i) => { const p = this.trail[Math.max(0, this.trail.length - 1 - (i + 1) * 4)], dx = p.x - q.x, dz = p.z - q.z, d = Math.hypot(dx, dz); if (d > 0.05) { const s = Math.min(1, (dt * SLIP.hurry) / d); q.x += dx * s; q.z += dz * s; q.yaw = Math.atan2(-dx, -dz); q.walk += dt * 6; q.swing = 1; } else q.swing = 0; bodies.push(q); });
    slip.agents.forEach((a, i) => {
      const q = (this.agents[i] ??= { x: 0, y: 0, z: 0, yaw: 0, look: 7100 + i * 97, kind: 'cop', role: 'agent', walk: 0, swing: 0, down: 0 });
      q.x = a.x; q.z = a.z; q.yaw = a.yaw; if (a.walking) { q.walk += dt * SLIP.agent * 2.6; q.swing = 1; } else q.swing = 0; bodies.push(q);
      const c = this.cones[i], p = c.pos.array as Float32Array; p[0] = a.x; p[1] = 0.04; p[2] = a.z;
      for (let k = 0; k <= RAYS; k++) { const yaw = a.yaw - SLIP.half + (k / RAYS) * SLIP.half * 2, dx = -Math.sin(yaw), dz = -Math.cos(yaw), d = reach(slip.yard.boxes, a.x, a.z, dx, dz, slip.range), j = (k + 1) * 3; p[j] = a.x + dx * d; p[j + 1] = 0.04; p[j + 2] = a.z + dz * d; }
      c.pos.needsUpdate = true; c.mat.color.copy(a.seeing ? TINT.seen : a.hold > 0 ? TINT.turned : TINT.calm); c.mat.opacity = a.seeing ? 0.5 : 0.28;
    });
    const b = slip.bottle; this.bottle.visible = !!b && b.t < 0.55;
    if (b && b.t < 0.55) { const k = b.t / 0.55; this.bottle.position.set(b.from.x + (b.x - b.from.x) * k, 1.3 + Math.sin(k * Math.PI) * 1.4 - k * 1.2, b.from.z + (b.z - b.from.z) * k); this.bottle.rotation.x = k * 9; }

    const { width: W, height: H } = into.canvas, canvas = psx.gl.domElement, cam = this.camera;
    cam.aspect = canvas.width / canvas.height; const crop = Math.min(1, (canvas.width / W) * H / canvas.height); cam.fov = (2 * Math.atan(Math.tan(23 * Math.PI / 180) / crop) * 180) / Math.PI; cam.updateProjectionMatrix();
    const z = Math.max(-SLIP.long + 1.5, Math.min(-3, slip.z)); cam.position.set(slip.x * 0.55, 12.4, z + 8.6); cam.lookAt(slip.x * 0.55, 0, z - 3); cam.updateMatrixWorld();
    this.people.update(bodies, cam, dt);
    this.water?.update(cam.position); psx.render(this.scene, cam);
    const h = (canvas.width * H) / W, sh = Math.min(canvas.height, h), sw = (sh * W) / H, sx = (canvas.width - sw) / 2, sy = (canvas.height - sh) / 2;
    into.imageSmoothingEnabled = false; into.drawImage(canvas, sx, sy, sw, sh, 0, 0, W, H);
    u.uLamps.value = was.lamps; u.uLampArea.value.copy(was.area); u.uLot.value.copy(was.lot); u.uShaft.value.copy(was.shaft); u.uRoomOn.value = was.room; u.uShadeOn.value = was.shade; u.uDarkN.value = was.dark; u.uFogFar.value = was.far;
    /** Where a point in the yard falls in the window. */
    return (x: number, y: number, pz: number): [number, number] => { const v = this.point.set(x, y, pz).project(cam); return [((((v.x + 1) / 2) * canvas.width - sx) / sw) * W, ((((1 - v.y) / 2) * canvas.height - sy) / sh) * H]; };
  }
  private agents: Body[] = []; private self: Body = { x: 0, y: 0, z: 0, yaw: 0, look: 4, kind: 'guard', walk: 0, swing: 0, down: 0 };
  private me(slip: Slip, wears: Body['wears']): Body { return Object.assign(this.self, { x: slip.x, z: slip.z, yaw: slip.yaw, walk: this.walked * 2.6, swing: slip.walking ? 1 : 0, wears }); }
}
/** A picture that says where the nearest lamp is, the way the city's streets have one. */
function lamps(): THREE.DataTexture {
  const W = 40, H = 56, d = new Float32Array(W * H * 2);
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const x = -20 + i + 0.5, z = -44 + j + 0.5, k = Math.max(0, Math.min(4, Math.round((z + SLIP.long - 3) / 9))); d[(j * W + i) * 2] = x < 0 ? -SLIP.wide - 0.4 : SLIP.wide + 0.4; d[(j * W + i) * 2 + 1] = -SLIP.long + 3 + k * 9; }
  const t = new THREE.DataTexture(d, W, H, THREE.RGFormat, THREE.FloatType); t.needsUpdate = true; return t;
}
