import { Hills } from './hills';
import { inYard, yardOf } from '../sim/exporter';
import { directory, ownSign } from '../world/tenants';
import { barnTop, county, countyArea, countyGrass, crossing, mouth, roadblock, round, wild } from './country';
import * as terrain from './terrain';
import * as THREE from 'three';
import { Rng } from '../core/rng';
import { DECK, LOCKERS, PLATFORM_IN, PLATFORM_OUT, PLATFORM_Y } from '../world/landings';
import { TRAIN, axisEnds, trainAt } from '../world/train';
import { CURB, DOCK_DEPTH, FLOOR, GROUND_FLOOR, PLATFORM, ROAD_HALF, besideCut, lotFrame, BAY_H, baysIn, highBay, BAY_CEIL, entryU, openBarn, frontDoors, houseOf, shopCentre, shopDepth, shopFrom, shopSpan, streetShop, vacant, shoreRect, skeleton, stationStairs, type Block, type City, type DistrictKind, type Lot, type Prop, type Pt, type Rail, type Strip } from '../world/city';
import { SPAN_OUT, crossingOf, outOfTown } from '../world/country';
import { addressOf } from '../world/address';
import { DOOR_H } from '../world/interior';
import { GROUND_TOP, baysOf, facadeOf, groundWalls, slantOf } from '../world/facade';
import { frontKind } from '../world/fixtures';
import { litter } from '../world/litter';
import { shopFixtures, shopLook } from '../interiors/rooms/shopfront';
import type { Glass } from './glass';
import { hasAwning, storefront } from './storefront';
import { Colliders, type Box } from '../game/physics';
import { CityBuilder, flatPaint, upward } from './cityKit';
import { OPEN, Waters } from './water';
import { billboard, landmark, paved, quay } from './landmarks';
import { yardFloor } from './exporter';
import { lotGround, lotWorks } from './carlots';
import { MeshBuilder, shadeOf, type Paint } from './mesh';
import { Decals, heap } from './decals';
import { lampMap } from './light';
import { signalPosts } from './signals';
import { glowMaterial, worldMaterial } from './psx';
import { sky } from './sky';
import { signs } from './signs';
import { sheetMaterial } from './signkit';
import { openSide, productsOf } from '../world/ads';
import { brandingOf } from '../world/branding';
import { disc } from './models';
import { PALETTES, crown, dressDistrict, houseWalls } from './district';
import { BACK_W, backDoorsOf } from '../world/backdoors';
import { dressBack, dressFront, roofGear } from './rooftops';
import { Shape } from './shape';
import { streetProp } from './street';
import { type Layer } from './textures';

const TINTS: Record<string, number[]> = {
  downtown: [0xd8d8dc, 0xc0b8a8, 0x9aa4b0], oldtown: [0xb86a50, 0xa8785c, 0xc8a078, 0x8a5a4c], projects: [0xc8b494, 0xb0a898, 0xa86c54],
  industrial: [0x8c9698, 0xa8765c, 0x7c8a78, 0xb0a088], rowhouse: [0xd8c8a0, 0x9cb0a4, 0xb87a68, 0xc8bcb0, 0x8c9cac],
  suburb: [0xe8e4d8, 0xb8c8c4, 0xd8c8a8, 0xc8a090, 0xa8b4c4, 0xc8d0b0],
};
/** Barns are red, or were. */
const BARNS = [0xb84a3a, 0xa8443a, 0x98605a, 0xc8c0b0];
/** The wall colours of a district in this city. */
const tintsOf = (city: City, kind: DistrictKind) => (city.type && PALETTES[city.type]?.[kind]) || TINTS[kind];
/** Pale cladding, the same in every district. */
const STORE_TINT: number[] = [0xe6ded0];
const add = (a: readonly number[], b: readonly number[], k = 1): [number, number, number] => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];

/** How close a block has to be, in metres, for its small things to be drawn in full. */
const NEAR = 40;
/** Remembers where a mesh stands so off-screen/fogged blocks can be hidden. */
const show = (m: THREE.Mesh, at: Strip) => { m.userData.seen = at; };
type LodPair = { at: Strip; full?: THREE.Mesh; lite?: THREE.Mesh; near: boolean };
/** Hides the blocks that are lost in the fog, and picks how finely the rest are drawn. */
export function cullCity(city: THREE.Group, eye: { x: number; z: number }, far: number) {
  (city.userData.decals as Decals | undefined)?.update(eye);
  for (const w of (city.userData.waters as Waters[] | undefined) ?? []) w.update(eye);
  const distTo = (at: Strip) => Math.hypot(Math.max(at.x0 - eye.x, 0, eye.x - at.x1), Math.max(at.z0 - eye.z, 0, eye.z - at.z1));
  for (const m of city.children) if (m.userData.seen) m.visible = distTo(m.userData.seen as Strip) < far;
  for (const lod of (city.userData.lods as LodPair[] | undefined) ?? []) {
    const d = distTo(lod.at);
    if (d >= far) { if (lod.full) lod.full.visible = false; if (lod.lite) lod.lite.visible = false; continue; }
    lod.near = lod.near ? d < NEAR + 1.5 : d < NEAR - 1.5;
    if (lod.full) lod.full.visible = lod.near;
    if (lod.lite) lod.lite.visible = !lod.near;
  }
}

/** Paint tints that let the shader cut a surface away over the building the player is in: the ground beneath it, and the roof over its stairs. */
const GROUND_CUT = 2, ROOF_CUT = 3;
/** Counter and back-room positions, shared by the renderer, collision and interaction. */
export function shopLayout(l: Lot) {
  const f = lotFrame(l), D = shopDepth(l), at = (u: number, v: number) => { const [x, z] = f.at(u, shopFrom(l) + v); return { x, z }; };
  return { clerk: at(shopCentre(l), D - 1.1), counter: at(shopCentre(l), D - 2.6), door: at(shopCentre(l), 0), depth: D };
}

/** Takes windows and does nothing with them: they were registered when the county was run dry. */
const NO_GLASS = { add: () => -1, drop() {} } as unknown as Glass;

/** Builds the county's meshes, if they aren't built yet, and returns what is new in the group. */
export const visitCounty = (city: THREE.Group): THREE.Object3D[] => (city.userData.visit as () => THREE.Object3D[])();

export function buildCity(city: City, material: THREE.Material, walls: Colliders, glass: Glass): THREE.Group {
  const group = new THREE.Group();
  const hills = new Hills(city.seed), lods: LodPair[] = [];
  group.userData.hills = hills.patches;
  function flushHills(grass?: number) {
    hills.finish(grass);
    for (const chunk of hills.chunks.values()) {
      const full = mesh(chunk.full), lite = mesh(chunk.lite);
      full.visible = false;
      lite.userData.shade = true;
      lods.push({ at: chunk.at, full, lite, near: false });
    }
    hills.chunks.clear();
  }
  const mesh = (b: MeshBuilder) => { if (b.dry) return new THREE.Mesh(); const m = new THREE.Mesh(b.build(), material); m.matrixAutoUpdate = false; group.add(m); return m; };
  // The county is out of sight from town, so its meshes wait for the first visit. Its walls and windows can't wait, so each
  // part is run dry at once, which registers them, and again for the picture when somebody gets there.
  // Water is noted as the city is drawn, and built into meshes of its own at the end. The county's waits with the county.
  let wet = new Waters();
  const waters = group.userData.waters = [wet], splash = () => { for (const p of city.props) if (p.kind === 'lamp') wet.light(p.x, CURB + 4.95, p.z); group.add(...wet.build()); };
  const county_: ((dry: boolean) => void)[] = [], builder = (dry: boolean) => Object.assign(new CityBuilder(), { dry, water: dry ? undefined : wet }), pen = (dry: boolean) => Object.assign(new MeshBuilder(), { dry });
  const later = (part: (dry: boolean) => void) => { part(true); county_.push(part); };
  const X0 = city.roadX[0] - ROAD_HALF, X1 = city.roadX[city.roadX.length - 1] + ROAD_HALF, Z0 = city.roadZ[0] - ROAD_HALF, Z1 = city.roadZ[city.roadZ.length - 1] + ROAD_HALF;

  // Ground, water and sea wall.
  const ground = builder(false), markings = new MeshBuilder();
  const step = 24, shaped = city.water.length + city.high.length > 0;
  const road: Paint = { tex: 'asphalt', color: 0xc4c4c8, tint: GROUND_CUT };
  if (!shaped) for (let x = X0; x < X1; x += step) for (let z = Z0; z < Z1; z += step) {
    const w = Math.min(step, X1 - x), d = Math.min(step, Z1 - z);
    ground.quad([x, 0, z + d], [w, 0, 0], [0, 0, -d], w / 5, d / 5, road);
  }
  else terrain.ground(ground, city, walls, road, hills);
  // The sea stops at the city's edge, or it would show inside basements.
  // Where hills ring the town there is sea on the quay side only.
  const past = city.ringed ? 160 : 0;
  for (const [x0, z0, x1, z1] of [[X0 - 160, Z0 - 160, X1 + 160, Z0], [X0 - 160, Z1, X1 + 160, Z1 + 160], [X0 - 160, Z0 - past, X0, Z1 + past], [X1, Z0 - past, X1 + 160, Z1 + past]].filter((_, side) => !city.ringed || side === city.dock.side))
    ground.water!.add({ x0, z0, x1, z1 }, OPEN);
  // A bridge goes further out than the sea does, so there is more of it that way.
  if (city.country && crossingOf(city) === 'bridge') {
    const g = city.country.gates[0];
    ground.water!.add(shoreRect(city, g.side, g.t - 130, 160, g.t + 130, SPAN_OUT + 60), OPEN);
  }
  const wall: Paint = { tex: 'panel', scale: 3, color: 0xb0aca4 };
  const { dock } = city, seawall = (s: Strip, y: number) => { ground.water!.solid(s.x0, s.z0, s.x1, s.z1); ground.box(s.x0, -1.6, s.z0, s.x1, y, s.z1, wall); walls.add(s.x0, s.z0, s.x1, s.z1, 0, 2); };
  if (!shaped) for (const side of [0, 1, 2, 3] as const) {
    const [a, b] = side < 2 ? [X0 - 1, X1 + 1] : [Z0, Z1];
    for (const [t0, t1] of side === dock.side ? [[a, dock.t0], [dock.t1, b]] : round(a, b, mouth(city, side))) if (t1 - t0 > 0.1) seawall(shoreRect(city, side, t0, 0, t1, 1), 1);
  }
  // The quay has a low kerb, open where a pier runs out.
  const shore = (t0: number, q0: number, t1: number, q1: number) => shoreRect(city, dock.side, t0, q0, t1, q1), Q = DOCK_DEPTH, onX = dock.side < 2;
  { const q = shore(dock.t0, 0, dock.t1, Q + 0.5); ground.water!.solid(q.x0, q.z0, q.x1, q.z1); }
  const piers = dock.piers.map(p => { const [a, b] = onX ? [p.x0, p.x1] : [p.z0, p.z1]; return { a, b, out: onX ? p.z1 - p.z0 : p.x1 - p.x0 }; }).sort((p, q) => p.a - q.a);
  let from = dock.t0;
  for (const p of piers) { seawall(shore(from, Q, p.a, Q + 0.5), 0.5); from = p.b; }
  seawall(shore(from, Q, dock.t1, Q + 0.5), 0.5); seawall(shore(dock.t0 - 0.5, 1, dock.t0, Q + 0.5), 0.5); seawall(shore(dock.t1, 1, dock.t1 + 0.5, Q + 0.5), 0.5);
  for (const p of piers) for (const s of [shore(p.a - 0.3, Q, p.a, Q + p.out), shore(p.b, Q, p.b + 0.3, Q + p.out), shore(p.a - 0.3, Q + p.out, p.b + 0.3, Q + p.out + 0.3)]) { ground.box(s.x0, -0.4, s.z0, s.x1, 0.4, s.z1, { tex: 'wood', scale: 2, color: 0xa09080 }); walls.add(s.x0, s.z0, s.x1, s.z1, 0, 2); }
  for (const v of city.avenues) {
    const A = city.corners[v.a], B = city.corners[v.b], len = Math.hypot(B.x - A.x, B.z - A.z), dx = (B.x - A.x) / len, dz = (B.z - A.z) / len;
    for (let t = 11; t < len - 11; t += 7) markings.quad([A.x + dx * t - dz * 0.08, 0.02, A.z + dz * t + dx * 0.08], [dx * 3, 0, dz * 3], [dz * 0.16, 0, -dx * 0.16], 1, 1, { tex: 'line' });
  }
  railEnds(ground, city.rail, axisEnds(city));
  signalPosts(city, ground, markings, walls);
  for (const [a, b] of city.edges) {
    const A = city.corners[a], B = city.corners[b], v = A.i === B.i, len = v ? B.z - A.z : B.x - A.x;
    if (!v && A.j !== B.j) continue;
    for (let t = 9; t < len - 9; t += 7) {
      const x = v ? A.x - 0.08 : A.x + t, z = v ? A.z + t : A.z - 0.08, w = v ? 0.16 : 3, d = v ? 3 : 0.16;
      markings.quad([x, 0.02, z + d], [w, 0, 0], [0, 0, -d], 1, 1, { tex: 'line' });
    }
    for (const t of [6.2, len - 7.6]) for (let k = -4; k <= 4; k += 1.3) {
      const x = v ? A.x + k - 0.3 : A.x + t, z = v ? A.z + t : A.z + k - 0.3, w = v ? 0.6 : 1.5, d = v ? 1.5 : 0.6;
      markings.quad([x, 0.02, z + d], [w, 0, 0], [0, 0, -d], 1, 1, { tex: 'line', color: 0xd0d8e8 });
    }
  }
  /** Paving is kept clean downtown and has been left to darken elsewhere. */
  const PAVED: Record<string, number> = { downtown: 0xffffff, rowhouse: 0xece8e0, suburb: 0xf4f0e8, oldtown: 0xd6ccbe, projects: 0xc2baac, industrial: 0xb0a89a };
  for (const a of city.alleys) ground.quad([a.x0, CURB, a.z1], [a.x1 - a.x0, 0, 0], [0, 0, a.z0 - a.z1], (a.x1 - a.x0) / 3, (a.z1 - a.z0) / 3, { tex: 'paving' });
  if (city.country) crossing(ground, city, 0, road, walls);
  // The police's barrier at each end of a bridge, out of sight until they want the player.
  const blocks: THREE.Object3D[] = group.userData.blocks = [], barrier = (i: 0 | 1) => { const b = new CityBuilder(); roadblock(b, city, i); const q = mesh(b); q.visible = false; blocks.push(q); };
  if (city.country && crossingOf(city) === 'bridge') barrier(0);
  const land = mesh(ground); land.frustumCulled = false; land.userData.shade = true;
  if (markings.triangles) {
    const markMat = material instanceof THREE.ShaderMaterial ? worldMaterial() : material.clone(); markMat.polygonOffset = true; markMat.polygonOffsetFactor = -1; markMat.polygonOffsetUnits = -2;
    const markMesh = new THREE.Mesh(markings.build(), markMat); markMesh.matrixAutoUpdate = false; markMesh.frustumCulled = false; group.add(markMesh);
    // The county has ground of its own, which is hidden from town, and the other way round.
    if (city.country) {
      const at = countyArea(city.country);
      later(dry => {
        const c = builder(dry), lines = pen(dry), stops = dry ? walls : new Colliders(); county(c, lines, city, road, stops, hills); crossing(c, city, 1, road, stops);
        const far = mesh(c); far.userData.shade = true; show(far, at);
        if (!dry && crossingOf(city) === 'bridge') barrier(1);
        if (!dry) { const paint = new THREE.Mesh(lines.build(), markMat); paint.matrixAutoUpdate = false; group.add(paint); show(paint, at); }
      });
      const town = { x0: X0 - 160, x1: X1 + 160, z0: Z0 - 160, z1: Z1 + 160 }; show(land, town); show(markMesh, town);
    }
  }

  const loaded = (l: Lot) => [...city.landmarks, ...city.billboards].some(o => o.y > 5 && o.x > l.x0 - 1 && o.x < l.x1 + 1 && o.z > l.z0 - 1 && o.z < l.z1 + 1);
  const shops: Shops = new Map(); group.userData.shops = shops;
  const swept = yardOf(city), kept = (q: { x: number; z: number }) => !inYard(swept, q.x, q.z, 0.8), mess = litter(city), marks = mess.marks.filter(kept), heaps = mess.heaps.filter(kept), growing: Growing = { sites: new Map(), built: new Map() };
  const { rail } = city, railLines = rail.axis === 'z' ? city.roadZ : city.roadX;
  /** Props no block has drawn yet. */
  const loose = new Set(city.props);
  // Seats and tables can make way for barrel fires and barriers, so where each one is in the meshes is noted.
  const swaps: Swappable = new Map(), drawn = new WeakMap<MeshBuilder, THREE.Mesh>(); group.userData.swaps = swaps; group.userData.drawn = drawn;
  const drawProps = (d: MeshBuilder, p: Prop, walls: Colliders, smart: boolean, lite: boolean) => {
    const from = d.verts; streetProp(d, p, walls, smart, lite);
    if (!d.dry && (p.kind === 'cafe' || p.kind === 'chess' || p.kind === 'picnic' || p.kind === 'bench')) { const list = swaps.get(p) ?? []; if (!list.length) swaps.set(p, list); list.push({ of: d, from, to: d.verts }); }
  };
  // One mesh per block, so off-screen blocks cost nothing.
  const drawBlock = (b: Block, dry: boolean, walls: Colliders, glass: Glass) => {
    let m = builder(dry); const kind = b.kind === 'dock' ? 'industrial' : city.districts[b.district].kind, slab: Paint = { tex: 'sidewalk', scale: 3, tint: GROUND_CUT, color: PAVED[kind] };
    // Where a building is going up, or has, the ground and the site are drawn apart so they can be drawn again.
    const site = city.landmarks.find(l => l.kind === 'site' && l.block === b.id), grows = !!site || city.lots.some(l => l.grown && l.block === b.id);
    const slabMark = m.mark, hasSlab = !!b.cut || b.kind === 'built' || b.kind === 'dock';
    if (b.kind === 'hill') terrain.hill(m, city, b, hills);
    else if (b.kind === 'field' || b.kind === 'wood' || b.kind === 'lake') wild(m, city, b, walls);
    else if (b.kind === 'water') { /* drawn with the ground */ }
    else if (b.cut) for (const side of [-1, 1]) m.prism(besideCut(b, b.cut, side, ROAD_HALF), 0, CURB, slab);
    else if (city.life && b.kind === 'built' && (b.yard || kind === 'suburb')) gardens(m, city, b, slab);
    else if (b.kind === 'built' || b.kind === 'dock') m.box(b.x0, 0, b.z0, b.x1, CURB, b.z1, slab);
    if (hasSlab) for (const l of city.lots) if (l.block === b.id && !l.mark && streetShop(l)) {
      const f = lotFrame(l), [a, b0] = shopSpan(l), D = shopDepth(l);
      const [x0, z0] = f.at(a, 0), [x1, z1] = f.at(b0, D);
      m.carve(slabMark, Math.min(x0, x1), -0.05, Math.min(z0, z1), Math.max(x0, x1), CURB + 0.05, Math.max(z0, z1));
    }
    if (b.kind === 'dock') quay(m, city, b);
    else if (b.kind === 'park' || b.kind === 'lot') {
      // Pavement goes around the middle, not under it: vertex snapping makes stacked flat surfaces flicker.
      const w = b.x1 - b.x0 - 5, d = b.z1 - b.z0 - 5, e = 2.5;
      m.box(b.x0, 0, b.z0, b.x1, CURB, b.z0 + e, slab); m.box(b.x0, 0, b.z1 - e, b.x1, CURB, b.z1, slab); m.box(b.x0, 0, b.z0 + e, b.x0 + e, CURB, b.z1 - e, slab); m.box(b.x1 - e, 0, b.z0 + e, b.x1, CURB, b.z1 - e, slab);
      m.quad([b.x0 + 2.5, CURB, b.z1 - 2.5], [w, 0, 0], [0, 0, -d], w / 4, d / 4, { tex: b.plaza ? 'paving' : b.kind === 'park' ? 'grass' : 'asphalt' });
      // No ground under a landmark with rooms: its own floor lies there.
      for (const l of city.lots) if (l.mark && l.block === b.id) m.carve(slabMark, l.x0 + 0.1, -0.05, l.z0 + 0.1, l.x1 - 0.1, CURB + 0.012, l.z1 - 0.1);
    }
    // Ground that lays its own surface takes the place of the paving, so that nothing lies just over anything else.
    if (b.id === swept.block) yardFloor(m, city, slabMark);
    for (const l of city.landmarks) if (l.block === b.id) for (const r of paved(l)) m.carve(slabMark, r.x0, -0.05, r.z0, r.x1, CURB + 0.012, r.z1);
    lotGround(m, city, b.id, slabMark); lotWorks(m, city, b.id, walls, glass);
    let soil: THREE.Mesh | undefined;
    if (grows) { soil = mesh(m); show(soil, b); soil.userData.shade = true; m = builder(dry); }
    for (const l of city.lots) if (l.block === b.id && !l.mark && !l.grown) building(m, l, facadeOf(city, l), l.storage ? STORE_TINT : l.barn ? BARNS : tintsOf(city, kind), walls, glass, [openSide(city, l, 0), openSide(city, l, 1)], brandingOf(city, l).board, backDoorsOf(city, l.id).map(q => q.u), shops);
    for (const l of city.landmarks) if (l.block === b.id && l !== site) landmark(m, l, city, walls);
    if (site) { const own = new CityBuilder(), kept = recording(walls); landmark(own, site, city, kept.walls); const q = mesh(own); show(q, b); q.userData.shade = true; growing.sites.set(b.id, { meshes: [q], boxes: kept.boxes, soil: soil! }); }
    else if (soil) growing.sites.set(b.id, { meshes: [], boxes: [], soil });
    for (const a of city.billboards) if (a.block === b.id) billboard(m, a, walls);
    // The rail viaduct is drawn with the block on its east or south side.
    if (b.kind !== 'dock' && (rail.axis === 'z' ? b.i : b.j) === rail.line) { const k = rail.axis === 'z' ? b.j : b.i; viaduct(m, rail, railLines[k], railLines[k + 1], walls, (x, z) => terrain.floor(city, x, z)); }
    const pier = city.dock.piers.find(p => p.block === b.id), within = (p: Prop, s: Strip) => p.x >= s.x0 && p.x <= s.x1 && p.z >= s.z0 && p.z <= s.z1;
    const main = mesh(m); show(main, b); main.userData.shade = true;
    for (const l of city.lots) if (l.block === b.id && !l.grown) { const q = shops.get(l.id); if (q && !dry) q.mesh = main; }
    // Everything small is drawn twice, in full for blocks nearby and plainly for the rest.
    const props = city.props.filter(p => within(p, b) || (pier && within(p, pier))); for (const p of props) loose.delete(p); const lots = city.lots.filter(l => l.block === b.id && !l.grown), lod: LodPair = { at: b, near: false };
    for (const lite of [false, true]) {
      const d = pen(dry); for (const p of props) drawProps(d, p, lite ? new Colliders() : walls, kind === 'downtown' || kind === 'projects', lite);
      for (const l of lots) if (!l.slant && !l.mark && !l.storage) { const [plain, win] = facadeOf(city, l), color = tone(l, l.storage ? STORE_TINT : l.barn ? BARNS : tintsOf(city, kind)), rng = new Rng(city.seed + l.id * 131 + 77); dressFront(d, l, plain, win, color, rng, lite, ownSign(city, l)); for (const q of backDoorsOf(city, l.id)) dressBack(d, l, q.u, lite);
        if (l.barn) { barnTop(d, l, lite ? null : walls, color, lite); continue; }
        if (city.life) { dressDistrict(d, l, kind, plain, color, new Rng(city.seed + l.id * 257 + 5), lite); if (l.crown) crown(d, l, plain, win, color, lite ? null : walls, lite); if (l.yard && !lite) houseWalls(l, walls); if (l.crown || l.yard || (kind === 'industrial' && l.id % 3 === 0)) continue; }
        roofGear(d, l, plain, color, rng, lite ? null : walls, loaded(l), lite); }
      if (!lite) for (const h of heaps) if (h.block === b.id) heap(d, h, CURB);
      if (d.triangles) { const small = mesh(d); drawn.set(d, small); if (lite) lod.lite = small; else lod.full = small; small.visible = lite; small.userData.shade = lite; } // the plain version is enough to cast a shadow
    }
    if (lod.full || lod.lite) lods.push(lod);
    for (const l of city.lots) if (l.grown && l.block === b.id) raise(l);
  };
  for (const b of city.blocks) if (outOfTown(city, b.x0)) later(dry => drawBlock(b, dry, dry ? walls : new Colliders(), dry ? glass : NO_GLASS)); else drawBlock(b, false, walls, glass);
  // Alleys lie between blocks, and what stands in them is drawn an alley at a time. Whatever is still left stands on its own.
  const inside = (p: Prop, a: Strip) => p.x >= a.x0 && p.x <= a.x1 && p.z >= a.z0 && p.z <= a.z1, rest = [...loose];
  const strays = city.alleys.map(a => ({ at: a, props: rest.filter(p => inside(p, a) && loose.delete(p)) }));
  for (const p of loose) strays.push({ at: { x0: p.x, z0: p.z, x1: p.x, z1: p.z }, props: [p] });
  for (const { at, props } of strays) {
    const draw = (dry: boolean) => {
      const lod: LodPair = { at, near: false };
      for (const lite of [false, true]) {
        const d = pen(dry); for (const p of props) drawProps(d, p, lite || (!dry && outOfTown(city, at.x0)) ? new Colliders() : walls, false, lite);
        if (d.triangles) { const small = mesh(d); drawn.set(d, small); if (lite) lod.lite = small; else lod.full = small; small.visible = lite; small.userData.shade = lite; }
      }
      if (lod.full || lod.lite) lods.push(lod);
    };
    if (outOfTown(city, at.x0)) later(draw); else draw(false);
  }

  flushHills(); splash();
  const decals = new Decals(marks); group.userData.decals = decals; group.userData.lods = lods; lampMap(city);
  let posted = paint(); group.add(decals.mesh, sky(), ...posted, train(city, material));
  group.userData.grow = () => {
    const added: Lot[] = []; let changed = false;
    for (const l of city.lots) {
      if (!l.grown) continue;
      const had = growing.built.get(l.id), open = !vacant(l, l.id);
      if (had) { if (had.open !== open) { take(had); glass.drop(l.id); raise(l); changed = true; } continue; }
      const b = city.blocks[l.block], old = growing.sites.get(b.id); if (!old) continue;
      take(old); old.soil.geometry.dispose(); group.remove(old.soil);
      const m = new CityBuilder(), kind = city.districts[b.district].kind, mark = m.mark;
      gardens(m, city, b, { tex: 'sidewalk', scale: 3, tint: GROUND_CUT, color: PAVED[kind] });
      for (const o of city.lots) if (o.block === b.id && !o.mark && streetShop(o)) { const f = lotFrame(o), [a, c] = shopSpan(o), [x0, z0] = f.at(a, 0), [x1, z1] = f.at(c, shopDepth(o)); m.carve(mark, Math.min(x0, x1), -0.05, Math.min(z0, z1), Math.max(x0, x1), CURB + 0.05, Math.max(z0, z1)); }
      const soil = mesh(m); show(soil, b); soil.userData.shade = true; old.soil = soil; old.meshes = []; old.boxes = [];
      raise(l); added.push(l); changed = true;
    }
    if (changed) {
      for (const q of posted) { group.remove(q); q.geometry.dispose(); const mat = q.material as THREE.ShaderMaterial; mat.uniforms?.uMap?.value.dispose(); mat.dispose(); }
      posted = paint(); group.add(...posted);
    }
    return added;
  };
  group.userData.visit = () => {
    if (!county_.length) return [];
    const before = group.children.length; waters.push((wet = new Waters())); for (const part of county_.splice(0)) part(false);
    flushHills(countyGrass); splash();
    return group.children.slice(before);
  };
  return group;

  /** Signs, numbers, boards by the doors and the light from shop windows, which all go by the whole list of buildings. */
  function paint(): (THREE.Mesh | THREE.InstancedMesh)[] { return [...signs(city, id => productsOf(city).find(p => p.id === id || p.item === id)), plates(city), ...storageSign(city), directories(city), glows(city, glass)]; }
  /** A building that has gone up, with meshes and walls of its own. */
  function raise(l: Lot) {
    const b = city.blocks[l.block], kind = city.districts[b.district].kind, kept = recording(walls), m = new CityBuilder();
    building(m, l, facadeOf(city, l), tintsOf(city, kind), kept.walls, glass, [true, true], brandingOf(city, l).board, [], shops);
    const meshes = [mesh(m)]; show(meshes[0], b); meshes[0].userData.shade = true;
    const shop = shops.get(l.id); if (shop) shop.mesh = meshes[0];
    const lod: LodPair = { at: b, near: false };
    for (const lite of [false, true]) {
      const d = new MeshBuilder(), [plain, win] = facadeOf(city, l), color = tone(l, tintsOf(city, kind)), rng = new Rng(city.seed + l.id * 131 + 77);
      dressFront(d, l, plain, win, color, rng, lite, ownSign(city, l));
      if (city.life) dressDistrict(d, l, kind, plain, color, new Rng(city.seed + l.id * 257 + 5), lite);
      roofGear(d, l, plain, color, rng, lite ? null : kept.walls, false, lite);
      if (d.triangles) { const small = mesh(d); if (lite) lod.lite = small; else lod.full = small; small.visible = lite; small.userData.shade = lite; meshes.push(small); }
    }
    lods.push(lod); growing.built.set(l.id, { meshes, boxes: kept.boxes, lod, open: !vacant(l, l.id) });
  }
  function take(q: { meshes: THREE.Mesh[]; boxes: Box[]; lod?: LodPair }) {
    for (const m of q.meshes) { group.remove(m); m.geometry.dispose(); }
    walls.remove(q.boxes); if (q.lod) lods.splice(lods.indexOf(q.lod), 1);
  }
}

/** What of the city may be drawn again: the sites with the ground round them, and the buildings that have gone up. */
interface Growing { sites: Map<number, { meshes: THREE.Mesh[]; boxes: Box[]; soil: THREE.Mesh }>; built: Map<number, { meshes: THREE.Mesh[]; boxes: Box[]; lod: LodPair; open: boolean }> }
/** Walls that remember what was added, so it can be taken away again. */
function recording(walls: Colliders) {
  const boxes: Box[] = [], add: Colliders['add'] = (...a) => { const b = walls.add(...a); boxes.push(b); return b; };
  return { boxes, walls: Object.assign(Object.create(walls) as Colliders, { add }) };
}
/** Where each seat or table is: the meshes it was drawn into and its corners there. */
type Swappable = Map<Prop, { of: MeshBuilder; from: number; to: number }[]>;
const hidden = new WeakMap<object, Float32Array>();
/** Takes a seat or table of the city's out of the picture, or puts it back. Its corners are all moved to one point. */
export function hideProp(city: THREE.Group, p: Prop, hide: boolean) {
  for (const q of (city.userData.swaps as Swappable).get(p) ?? []) {
    const mesh = (city.userData.drawn as WeakMap<MeshBuilder, THREE.Mesh>).get(q.of); if (!mesh || hide === hidden.has(q)) continue;
    const at = mesh.geometry.getAttribute('position') as THREE.BufferAttribute, v = at.array as Float32Array;
    if (hide) { const had = v.slice(q.from * 3, q.to * 3); hidden.set(q, had); for (let i = q.from; i < q.to; i++) v.set(had.subarray(0, 3), i * 3); }
    else { v.set(hidden.get(q)!, q.from * 3); hidden.delete(q); }
    at.addUpdateRange(q.from * 3, (q.to - q.from) * 3); at.needsUpdate = true;
  }
}
/** Draws whatever has gone up, or opened, since the last look. Returns the buildings that are new. */
export const growCity = (city: THREE.Group): Lot[] => (city.userData.grow as () => Lot[])();

/** The ground of a block that is not paved from wall to wall: lawns with paths and drives round houses, or tarmac round a gas station or a row of shops. */
function gardens(m: CityBuilder, city: City, b: Block, slab: Paint) {
  const e = 3, X0 = b.x0 + e, X1 = b.x1 - e, Z0 = b.z0 + e, Z1 = b.yard ? b.yard.z1 : b.z1 - e, flat = (x0: number, z0: number, x1: number, z1: number, p: Paint) => { if (x1 - x0 > 0.02 && z1 - z0 > 0.02) m.quad([x0, CURB, z1], [x1 - x0, 0, 0], [0, 0, z0 - z1], (x1 - x0) / (p.scale ?? 4), (z1 - z0) / (p.scale ?? 4), p); };
  m.box(b.x0, 0, b.z0, b.x1, CURB, Z0, slab); m.box(b.x0, 0, Z1, b.x1, CURB, b.z1, slab); m.box(b.x0, 0, Z0, X0, CURB, Z1, slab); m.box(X1, 0, Z0, b.x1, CURB, Z1, slab);
  const tar: Paint = { tex: 'asphalt', color: 0xb8b8bc, tint: GROUND_CUT }; if (b.yard) { flat(X0, Z0, X1, Z1, tar); return; }
  const lawn: Paint = { tex: 'grass', tint: GROUND_CUT }, path: Paint = { tex: 'paving', scale: 2, tint: GROUND_CUT }, drive: Paint = { tex: 'sidewalk', color: 0xc8c4bc, scale: 3, tint: GROUND_CUT }, mid = (Z0 + Z1) / 2;
  // Each row is cut into strips from the pavement to the middle of the block, so that nothing lies on top of anything else.
  for (const face of [0, 1]) {
    const [z0, z1] = face ? [mid, Z1] : [Z0, mid], cuts: [number, number, Paint, number][] = [];
    for (const l of city.lots) if (l.block === b.id && l.face === face && l.yard) { for (const q of frontDoors(l)) { const [d] = lotFrame(l).at(q.u, 0); cuts.push([d - 0.65, d + 0.65, path, l.yard]); } cuts.push([l.x1 + 0.35, l.x1 + 3.55, drive, l.yard + 8]); }
    let x = X0; for (const [a, c, p, far] of cuts.sort((p, q) => p[0] - q[0])) { const q0 = Math.max(x, a), q1 = Math.min(X1, c), [n0, n1] = face ? [z1 - far, z1] : [z0, z0 + far]; flat(x, z0, q0, z1, lawn); flat(q0, n0, q1, n1, p); if (face) flat(q0, z0, q1, n0, lawn); else flat(q0, n1, q1, z1, lawn); x = Math.max(x, q1); }
    flat(x, z0, X1, z1, lawn);
  }
}

const TRAIN_LEN = TRAIN.long, STEEL: Paint = { tex: 'steel', color: 0x4f7468, scale: 3 };
/** Boxes along the line: q runs with the track, p across it from the centre. */
function railBox(m: MeshBuilder, r: Rail) {
  return (p0: number, y0: number, q0: number, p1: number, y1: number, q1: number, side: Paint, top: Paint = side): Strip => {
    const s = r.axis === 'z' ? { x0: r.at + p0, x1: r.at + p1, z0: q0, z1: q1 } : { x0: q0, x1: q1, z0: r.at + p0, z1: r.at + p1 };
    m.box(s.x0, y0, s.z0, s.x1, y1, s.z1, side, top); return s;
  };
}
function track(m: MeshBuilder, r: Rail, q0: number, q1: number) {
  const b = railBox(m, r), steel = flatPaint(0x8a8c90), tie: Paint = { tex: 'wood', scale: 2, color: 0x90806c };
  b(-2.7, DECK - 0.5, q0, -2.4, DECK + 0.55, q1, STEEL); b(2.4, DECK - 0.5, q0, 2.7, DECK + 0.55, q1, STEEL); b(-2.4, DECK - 0.1, q0, 2.4, DECK, q1, tie);
  for (const p of [-0.8, 0.7]) b(p, DECK, q0, p + 0.1, DECK + 0.12, q1, steel);
}
function viaduct(m: MeshBuilder, r: Rail, q0: number, q1: number, walls: Colliders, floor: (x: number, z: number) => number) {
  const b = railBox(m, r), P = ROAD_HALF + 0.45;
  track(m, r, q0, q1); { const s = r.axis === 'z' ? { x0: r.at - 2.7, x1: r.at + 2.7, z0: q0, z1: q1 } : { x0: q0, x1: q1, z0: r.at - 2.7, z1: r.at + 2.7 }; walls.add(s.x0, s.z0, s.x1, s.z1, DECK - 0.5, DECK); }
  const rows = new Set<number>(), brace = new Shape(m, 0, 0, 0, 1, 0, 0, 1, 0, false, false);
  for (const c of r.columns) {
    const q = r.axis === 'z' ? c.z : c.x, p = (r.axis === 'z' ? c.x : c.z) - r.at;
    if (q < q0 || q >= q1) continue;
    const s = b(p - 0.2, floor(c.x, c.z), q - 0.2, p + 0.2, DECK - 1, q + 0.2, STEEL); if (floor(c.x, c.z) < 0) (m as CityBuilder).water?.solid(s.x0, s.z0, s.x1, s.z1); walls.add(s.x0, s.z0, s.x1, s.z1, 0, DECK); rows.add(q);
    b(p - 0.32, 0, q - 0.32, p + 0.32, 0.3, q + 0.32, STEEL); b(p - 0.3, DECK - 1.25, q - 0.3, p + 0.3, DECK - 1, q + 0.3, STEEL); const X = (u: number, v: number): [number, number] => (r.axis === 'z' ? [r.at + u, v] : [v, r.at + u]), i = Math.sign(-p) * 1.3; for (const [du, dv] of [[i, 0], [0, 1.3], [0, -1.3]]) { const [x0, z0] = X(p, q), [x1, z1] = X(p + du, q + dv); brace.tube(x0, DECK - 2.4, z0, x1, DECK - 0.95, z1, 0.09, STEEL, 0.09, 4); }
  }
  for (const q of rows) b(-P - 0.2, DECK - 1, q - 0.25, P + 0.2, DECK - 0.5, q + 0.25, STEEL);
  if (r.station < q0 || r.station >= q1) return;
  const L = PLATFORM / 2, roof: Paint = { tex: 'metal', color: 0x8a4a3c, scale: 2 };
  for (const s of [-1, 1]) {
    const [i, o] = s < 0 ? [-5.6, -2.75] : [2.75, 5.6], q = r.station, edge = s < 0 ? -5.6 : 5.45;
    b(i, DECK - 0.1, q - L, o, DECK + 0.95, q + L, { tex: 'wood', scale: 2 }, { tex: 'paving', scale: 3 }); b(edge, DECK + 0.95, q - L, edge + 0.15, DECK + 2, q + L, STEEL);
    b(i, DECK + 3.9, q - L * 0.7, o, DECK + 4.1, q + L * 0.7, roof); b(i + 1.3, DECK + 3.7, q - L * 0.6, i + 1.5, DECK + 3.9, q + L * 0.6, flatPaint(0xffe8b0, 1));
    for (let k = -2; k <= 2; k++) b(edge, DECK + 0.95, q + k * 5.6 - 0.1, edge + 0.15, DECK + 3.9, q + k * 5.6 + 0.1, STEEL);
  }
  // The platform the stairs lead to can be walked on. Nobody gets down onto the track, or over the railing.
  {
    const q = r.station, wall = (p0: number, q0: number, p1: number, q1: number, y0: number, y1: number, clear = false) => { const s = r.axis === 'z' ? { x0: r.at + p0, x1: r.at + p1, z0: q0, z1: q1 } : { x0: q0, x1: q1, z0: r.at + p0, z1: r.at + p1 }, k = walls.add(s.x0, s.z0, s.x1, s.z1, y0, y1); if (clear) k.clear = true; }, Y = PLATFORM_Y;
    wall(PLATFORM_IN, q - L, PLATFORM_OUT, q + L, DECK - 0.1, Y); wall(PLATFORM_IN - 0.1, q - L, PLATFORM_IN, q + L, Y, Y + 3, true); wall(PLATFORM_OUT - 0.15, q - L, PLATFORM_OUT, q + L, Y, Y + 1.05); wall(PLATFORM_OUT - 0.05, q - L, PLATFORM_OUT + 0.05, q + L, Y + 1.05, Y + 3, true);
    for (const e of [-1, 1]) { const k = q + e * L; wall(PLATFORM_IN, k - 0.06, PLATFORM_OUT, k + 0.06, Y, Y + 3, true); b(PLATFORM_IN, Y, k - 0.06, PLATFORM_OUT, Y + 1.05, k + 0.06, STEEL); }
    for (const k of [-11.2, -5.6, 0, 5.6, 11.2]) b(PLATFORM_IN + 0.02, Y, q + k - 1.2, PLATFORM_IN + 0.14, Y + 0.012, q + k + 1.2, flatPaint(0xe8c040, 0.7));
    // The railway police's lockers stand against the railing.
    const a = q + LOCKERS.q, p1 = PLATFORM_OUT - 0.15, p0 = p1 - LOCKERS.deep, w = LOCKERS.long / 5, T = Y + LOCKERS.tall; wall(p0, a, p1, a + LOCKERS.long, Y, T);
    b(p0, Y, a, p1, T, a + LOCKERS.long, { tex: 'steel', color: 0x3a5068, scale: 2 }); b(p0 - 0.02, T - 0.28, a + 0.1, p0, T - 0.08, a + LOCKERS.long - 0.1, flatPaint(0xe8e4d8, 0.8));
    for (let i = 0; i < 5; i++) { b(p0 - 0.025, Y + 0.1, a + i * w + 0.04, p0, T - 0.34, a + (i + 1) * w - 0.04, { tex: 'steel', color: 0x4c6680, scale: 2 }); b(p0 - 0.05, Y + 0.9, a + i * w + 0.1, p0 - 0.02, Y + 1.1, a + i * w + 0.15, flatPaint(0xd0d4d8)); for (const h of [1.3, 1.38, 1.46]) b(p0 - 0.035, Y + h, a + i * w + 0.2, p0 - 0.025, Y + h + 0.03, a + (i + 1) * w - 0.2, flatPaint(0x1c2630)); }
  }
  // Stairs down to the pavement, shut behind a gate.
  const st = stationStairs(r), [p0, p1, a, z] = r.axis === 'z' ? [st.x0 - r.at, st.x1 - r.at, st.z0, st.z1] : [st.z0 - r.at, st.z1 - r.at, st.x0, st.x1], N = 9;
  for (let k = 0; k < N; k++) b(p0, k < 3 ? 0 : (k / N) * (DECK + 0.9) - 0.7, a + ((z - a) * k) / N, p1, ((k + 1) / N) * (DECK + 0.9), a + ((z - a) * (k + 1)) / N, { tex: 'metal', color: 0x708078, scale: 2 }, { tex: 'paving' });
  b(p0, 0, a - 0.08, p1, 2.3, a, flatPaint(0x26282a)); b(p0, 2.3, a - 0.1, p1, 2.8, a, flatPaint(0x2f6b52, 0.6));
  walls.add(st.x0, st.z0, st.x1, st.z1, 0, DECK);
}
/** The line carries on over the water at both ends, out into the fog. */
function railEnds(m: MeshBuilder, r: Rail, [lo, hi]: [number, number]) {
  for (const [a, b] of [[lo - 160, lo], [hi, hi + 160]]) { track(m, r, a, b); for (let q = a + 8; q < b; q += 16) if (q < lo - 8 || q > hi + 8) railBox(m, r)(-1.6, -1.6, q - 0.8, 1.6, DECK - 0.5, q + 0.8, { tex: 'panel', scale: 3 }); }
}

/** One train that runs back and forth and stops at the station. It moves itself just before it is drawn. */
function train(city: City, material: THREE.Material): THREE.Mesh {
  const m = new MeshBuilder(), r = city.rail, CARS = TRAIN.cars, body: Paint = { tex: 'steel', color: 0xd0d4d8, scale: 3 }, L = CARS * TRAIN_LEN;
  for (let i = 0; i < CARS; i++) {
    const z = -L / 2 + i * TRAIN_LEN, D = TRAIN_LEN - 0.5, dark = flatPaint(0x202224), a = new Shape(m, 0, 0, z, 1, 0, 0, 1, 0, false, false), lit = flatPaint(0xffe6a8, 0.95), rim = flatPaint(0x9a9ea2);
    a.box(-1.35, 0.7, 0, 1.35, 2.95, D, body); for (const s of [-1, 1]) { // the roof curves in from both sides
      const P = [[1.35, 2.95], [1.22, 3.25], [0.85, 3.46], [0, 3.55]]; for (let k = 1; k < 4; k++) { const [p, q] = P[k - 1], [r, t] = P[k], A = [[s * p, q, s > 0 ? D : 0], [s * p, q, s > 0 ? 0 : D], [s * r, t, s > 0 ? 0 : D], [s * r, t, s > 0 ? D : 0]]; a.quad(A[0], A[1], A[2], A[3], rim); }
      const f = s > 0 ? a.at(1.35, 0, D, Math.PI / 2) : a.at(-1.35, 0, 0, -Math.PI / 2); f.box(0.02, 1.32, 0, D - 0.02, 1.5, 0.02, flatPaint(0xb83a2a)); for (const u of [2.6, 6.45, 10.3]) { f.face(u - 0.7, 0.85, u + 0.7, 2.75, 0.025, rim); for (const e of [-0.64, 0.03]) { f.face(u + e, 0.88, u + e + 0.61, 2.7, 0.04, body); f.face(u + e + 0.1, 1.65, u + e + 0.51, 2.5, 0.055, lit); } }
      for (const [u, w] of [[0.35, 1.3], [3.55, 1.95], [7.4, 1.95], [11.25, 1.3]]) { f.face(u, 1.65, u + w, 2.55, 0.025, dark); f.face(u + 0.07, 1.72, u + w - 0.07, 2.48, 0.04, lit); }
    }
    for (const e of [a.at(0, 0, D), a.at(0, 0, 0, Math.PI)]) { e.quad([-1.35, 2.95, 0], [1.35, 2.95, 0], [0.85, 3.46, 0], [-0.85, 3.46, 0], rim); e.quad([-0.85, 3.46, 0], [0.85, 3.46, 0], [0, 3.55, 0], [0, 3.55, 0], rim); e.face(-1.1, 1.7, -0.45, 2.6, 0.02, dark); e.face(0.45, 1.7, 1.1, 2.6, 0.02, dark); e.face(-0.36, 0.8, 0.36, 2.7, 0.02, rim); e.face(-0.24, 1.75, 0.24, 2.55, 0.035, dark); e.box(-0.15, 0.55, 0, 0.15, 0.75, 0.25, dark); }
    for (const c of [2.2, D - 2.2]) { a.box(-1.0, 0.3, c - 1.1, 1.0, 0.62, c + 1.1, dark); for (const w of [-0.75, 0.75]) for (const s of [-1, 1]) a.tube(s * 0.7, 0.42, c + w, s * 0.95, 0.42, c + w, 0.32, rim, 0.32, 10, true); } a.box(-1.05, 0.35, 4.6, 1.05, 0.7, D - 4.6, dark); for (const q of [3.4, D - 3.4]) a.block(-0.7, 3.42, q - 0.9, 0.7, 3.72, q + 0.9, rim, undefined, 0.05);
  }
  for (const e of [1, -1]) { const f = new Shape(m, 0, 0, (e * L) / 2 - (e > 0 ? 0.5 : 0), e, 0, 0, e, 0, false, false); for (const x of [-0.95, 0.95]) disc(f, x, 1.12, 0.05, 0.16, 0, 0.09, flatPaint(0xfff4d0, 1), 9); f.face(-0.5, 2.72, 0.5, 2.92, 0.03, flatPaint(0xffb040, 1)); }
  const mesh = new THREE.Mesh(m.build(), material), turn = new THREE.Matrix4().makeRotationY(r.axis === 'z' ? 0 : Math.PI / 2);
  mesh.matrixAutoUpdate = false; mesh.matrixWorldAutoUpdate = false; mesh.frustumCulled = false; mesh.name = 'train';
  mesh.onBeforeRender = () => {
    const q = trainAt(city, performance.now() / 1000);
    mesh.matrixWorld.copy(turn).setPosition(r.axis === 'z' ? r.at : q, DECK, r.axis === 'z' ? q : r.at);
  };
  return mesh;
}

/** The avenue side of a corner building, its roof, and a parapet round the three edges. */
function slantedEnd(m: CityBuilder, l: Lot, base: Paint, upper: Paint, H: number) {
  const f = lotFrame(l), s = slantOf(l), G = GROUND_FLOOR, at = (u: number, v: number): Pt => { const [x, z] = f.at(u, v); return [x, z]; };
  const p = at(s.u, s.v), q = at(s.u + s.du * s.len, s.v + s.dv * s.len), e: [number, number, number] = [q[0] - p[0], 0, q[1] - p[1]], k = shadeOf(-e[2] / s.len, 0, e[0] / s.len);
  m.quad([p[0], 0, p[1]], e, [0, GROUND_TOP, 0], s.bays, 1, upper, k); m.quad([p[0], GROUND_TOP, p[1]], e, [0, G - GROUND_TOP, 0], s.bays, 0.2, base, k);
  if (l.floors > 1) m.quad([p[0], G, p[1]], e, [0, H - G, 0], s.bays, l.floors - 1, upper, k);
  // Moving every edge of a triangle in or out by the same distance is the same as scaling it about the middle of its inscribed circle.
  const tri = upward([at(skeleton(l).u ? f.w : 0, 0), p, q]), side = tri.map((_, i) => Math.hypot(tri[(i + 1) % 3][0] - tri[(i + 2) % 3][0], tri[(i + 1) % 3][1] - tri[(i + 2) % 3][1])), sum = side[0] + side[1] + side[2];
  const cx = tri.reduce((n, t, i) => n + (t[0] * side[i]) / sum, 0), cz = tri.reduce((n, t, i) => n + (t[1] * side[i]) / sum, 0), r = Math.abs((tri[1][0] - tri[0][0]) * (tri[2][1] - tri[0][1]) - (tri[2][0] - tri[0][0]) * (tri[1][1] - tri[0][1])) / sum;
  const grown = (n: number) => tri.map(([x, z]): Pt => [cx + (x - cx) * (1 + n / r), cz + (z - cz) * (1 + n / r)]), brick: Paint = { ...base, scale: 3 }, stone: Paint = { tex: 'panel', color: 0xc8c0b0, scale: 3 };
  m.flat(tri, H, { tex: 'roof', tint: ROOF_CUT }, 0.9);
  const rim = (a: Pt[], ya: number, b: Pt[], yb: number, paint: Paint, shade?: number) => a.forEach((s0, i) => {
    const j = (i + 1) % 3, s1 = a[j], t0 = b[i], t1 = b[j], w = Math.hypot(s1[0] - s0[0], s1[1] - s0[1]) / 3; m.pen(paint); const h = shade ?? shadeOf(-(s1[1] - s0[1]) / (w * 3), 0, (s1[0] - s0[0]) / (w * 3));
    const n = m.vert(s0[0], ya, s0[1], 0, 0, h); m.vert(s1[0], ya, s1[1], w, 0, h); m.vert(t1[0], yb, t1[1], w, 0.2, h); m.vert(t0[0], yb, t0[1], 0, 0.2, h); m.tri(n, n + 1, n + 2); m.tri(n, n + 2, n + 3);
  });
  const o = grown(0.18), i = grown(-0.28), Y = H + 0.55;
  rim(tri, H - 0.3, o, H - 0.1, stone, 0.55); rim(o, H - 0.1, o, Y, stone); rim(o, Y, i, Y, stone, 1); const back = [...i].reverse(); rim(back, H, back, Y, brick);
  if (l.floors > 2) { const b = grown(0.08); rim(tri, G - 0.12, b, G - 0.08, stone, 0.5); rim(b, G - 0.08, b, G + 0.14, stone); rim(b, G + 0.14, tri, G + 0.18, stone, 1); }
}
const tone = (l: Lot, tints: number[]) => tints[Math.floor(l.tint * tints.length)];
/** One face of a shop's inside, as it was drawn, so that it can be drawn again in another surface. `len` and `tall` are in metres. */
interface Face { at: number; floor: boolean; p: V3; e1: V3; e2: V3; len: number; tall: number; shade: number }
type V3 = readonly [number, number, number];
/** A shop's inside walls and floor in its block's mesh, what they came with, and which theme they wear now. */
interface ShopSkin { mesh: THREE.Mesh | null; faces: Face[]; look: ReturnType<typeof shopLook>; height: number; on: string }
type Shops = Map<number, ShopSkin>;
/** Which of the four walls a face belongs to, from the way it runs. */
const sideOf = (q: Face) => (Math.abs(q.e1[0]) > Math.abs(q.e1[2]) ? (q.e1[0] > 0 ? 0 : 1) : q.e1[2] > 0 ? 2 : 3);
type Coat = { wall: Omit<Paint, 'glow'>; floor: Omit<Paint, 'glow'> } | undefined;
/** Puts each shop's theme on its walls and floor, or takes it off again, a side at a time. Cheap when nothing has changed. */
export function paintShops(group: THREE.Group, key: (lot: number) => string, coat: (lot: number, side: number) => Coat) {
  for (const [lot, s] of group.userData.shops as Shops) {
    const id = key(lot); if (id === s.on || !s.mesh) continue;
    s.on = id;
    const geo = s.mesh.geometry, names = ['uv', 'color', 'aData'] as const;
    for (const q of s.faces) {
      const theme = coat(lot, q.floor ? 4 : sideOf(q));
      const paint: Paint = theme ? { ...(q.floor ? theme.floor : theme.wall), glow: s.look.glow * (q.floor ? 0.9 : 1) } : q.floor ? { ...s.look.floor, glow: s.look.glow * 0.9 } : { ...s.look.wall, glow: s.look.glow };
      const k = paint.scale || 3, m = new MeshBuilder();
      m.quad(q.p, q.e1, q.e2, q.len / k, q.floor || (!theme && paint.scale) ? q.tall / k : q.tall / s.height, paint, q.shade);
      const one = m.build();
      for (const n of names) { const to = geo.attributes[n] as THREE.BufferAttribute, from = one.attributes[n].array; (to.array as Float32Array).set(from, q.at * to.itemSize); to.needsUpdate = true; }
      one.dispose();
    }
  }
}

function building(m: CityBuilder, l: Lot, [plain, win]: [Layer, Layer], tints: number[], walls: Colliders, glass: Glass, open: [boolean, boolean], cloth: number, rearDoors: number[] = [], shops: Shops = new Map()) {
  const f = lotFrame(l), color = tone(l, tints), G = GROUND_FLOOR, H = G + (l.floors - 1) * FLOOR, y = CURB;
  const P = (u: number, h: number, v: number): [number, number, number] => { const [x, z] = f.at(u, v); return [x, h, z]; };
  const R: [number, number, number] = [f.rx, 0, f.rz], N: [number, number, number] = [f.nx, 0, f.nz], up = (h: number): [number, number, number] => [0, h, 0];
  const S = (a: readonly number[], k: number): [number, number, number] => [a[0] * k, a[1] * k, a[2] * k];
  const shade = [0.76, 0.95, 0.7, 0.86][l.face], base: Paint = { tex: plain, color }, upper: Paint = { tex: win, color };
  const bays = baysOf(l), sk = skeleton(l), sideBays = Math.max(1, Math.round(f.d / 3.4));

  // Upper floors, blank side walls and roof.
  if (l.floors > 1) {
    m.quad(P(0, G, 0), S(R, f.w), up(H - G), bays, l.floors - 1, upper, shade);
    if (!l.slant) m.quad(P(f.w, G, f.d), S(R, -f.w), up(H - G), bays, l.floors - 1, upper, shade * 0.85);
  }
  // A side wall has windows where it looks out over a street or a yard.
  for (const [i, p, e, k] of [[0, P(0, 0, f.d), S(N, -f.d), 0.74], [1, P(f.w, 0, 0), S(N, f.d), 0.84]] as const) {
    if (l.slant && i === (sk.u ? 0 : 1)) continue;
    if (!open[i] || l.floors < 2) { m.quad(p, e, up(H), sideBays, H / FLOOR, base, k); continue; }
    m.quad(p, e, up(G), sideBays, 1, base, k); m.quad([p[0], G, p[2]], e, up(H - G), sideBays, l.floors - 1, upper, k);
  }
  if (l.slant) slantedEnd(m, l, base, upper, H);
  else {
    const rear = (u0: number, u1: number, y0 = 0, y1 = G) => m.quad(P(u1, y0, f.d), S(R, u0 - u1), up(y1 - y0), (bays * (u1 - u0)) / f.w, (y1 - y0) / G, base, 0.7, y0 / G), h = BACK_W / 2;
    if (!rearDoors.length) rear(0, f.w); else { const top = CURB + DOOR_H, lap = 0.03; let from = 0; for (const u of [...rearDoors].sort((p, q) => p - q)) { rear(from, u - h, 0, top + lap); from = u + h; } rear(from, f.w, 0, top + lap); rear(0, f.w, top); } // they overlap a little, or the sky shows through the seam
  }
  // An open barn is one floor to the rafters: no flat roof, and no hut for stairs.
  if (!l.slant && !openBarn(l)) m.quad(P(0, H, 0), S(R, f.w), S(N, f.d), f.w / 4, f.d / 4, { tex: 'roof', tint: ROOF_CUT }, 0.9);

  // The hut over the stairs. Its door is painted on until somebody is close enough to use the real one. A house has none.
  if (!houseOf(l) && !openBarn(l)) {
    const u0 = sk.u + 0.2, u1 = sk.u + 2.9, v0 = sk.s0 - 0.12, v1 = sk.back + 0.15, h = H + 2.5, brick: Paint = { tex: plain, color, scale: 3 }, c = sk.u + 1.55, e = 0.525;
    m.quad(P(u0, H, v0), S(R, c - e - u0), up(2.5), 0.3, 0.8, brick, shade); m.quad(P(c + e, H, v0), S(R, u1 - c - e), up(2.5), 0.3, 0.8, brick, shade); m.quad(P(c - e, H + DOOR_H, v0), S(R, e * 2), up(2.5 - DOOR_H), 0.4, 0.1, brick, shade);
    m.quad(P(c - e, H, sk.s0 - 0.03), S(R, e * 2), up(DOOR_H), 1, 1, { tex: 'door', color: 0x9aa4a0, tint: ROOF_CUT }, shade);
    m.quad(P(u1, H, v1), S(R, u0 - u1), up(2.5), 0.9, 0.8, brick, shade * 0.85); m.quad(P(u0, H, v1), S(N, v0 - v1), up(2.5), 1.2, 0.8, brick, 0.74); m.quad(P(u1, H, v0), S(N, v1 - v0), up(2.5), 1.2, 0.8, brick, 0.84); m.quad(P(u0, h, v0), S(R, u1 - u0), S(N, v1 - v0), 0.7, 0.9, { tex: 'roof' }, 0.9);
  }

  // Ground floor front: a street door to the stairs, and either a shop front with its own door or a wall with windows.
  const D = shopDepth(l), top = GROUND_TOP, door = entryU(l), look = shopLook(l), glow = look.glow, inside: Paint = { ...look.wall, glow }, bigDoors = baysIn(l);
  const strip = (u0: number, u1: number, y0: number, y1: number, paint = base, reps = (u1 - u0) / 3) => { if (u1 - u0 > 0.01) m.quad(P(u0, y0, 0), S(R, u1 - u0), up(y1 - y0), reps, (y1 - y0) / G, paint, shade); };
  { // Whatever is not a door, a window or a shop is plain wall.
    const ways = houseOf(l) ? frontDoors(l).map(q => q.u) : openBarn(l) ? [] : [door];
    let from = 0; for (const [p, q] of [...ways.map(u => [u - 0.6, u + 0.6]), ...groundWalls(l).map(g => [g.u0, g.u1]), ...(streetShop(l) ? [shopSpan(l)] : []), ...bigDoors.map(b => [b.u - b.w / 2, b.u + b.w / 2]), [f.w, f.w]].sort((p, q) => p[0] - q[0])) { strip(from, p, 0, top); from = q; }
    strip(0, f.w, top, G);
  }
  // Big doors have a striped lintel and posts to stop a van from taking the wall with it.
  for (const b of bigDoors) {
    const p = b.u - b.w / 2, q = b.u + b.w / 2, barn = openBarn(l), stripes: Paint = barn ? { tex: 'white', color: 0xe8e4d8 } : { tex: 'hazard', scale: 0.6 }; strip(p, q, y + BAY_H, top, stripes, b.w / 0.6);
    if (!barn) for (const u of [p - 0.2, q]) { const [x0, z0] = f.at(u, -0.12), [x1, z1] = f.at(u + 0.2, 0); m.box(Math.min(x0, x1), 0, Math.min(z0, z1), Math.max(x0, x1), 1.1, Math.max(z0, z1), stripes, flatPaint(0xc8a020)); }
  }
  for (const u of houseOf(l) ? frontDoors(l).map(q => q.u) : openBarn(l) ? [] : [door]) strip(u - 0.6, u + 0.6, y + DOOR_H, top);
  for (const g of groundWalls(l)) m.quad(P(g.u0, 0, 0), S(R, g.u1 - g.u0), up(top), g.reps, 1, upper, shade);
  if (!streetShop(l)) return;

  // Each business has its own surfaces. A surface without a scale covers a wall once from floor to ceiling.
  const faces: Face[] = [], face = (floor: boolean, p: V3, e1: V3, e2: V3, shade: number) => faces.push({ at: m.verts, floor, p, e1, e2, len: Math.hypot(...e1), tall: Math.hypot(...e2), shade });
  shops.set(l.id, { mesh: null, faces, look, height: top - y, on: '' });
  // A body shop's walls and ceiling go on up: the inside of the front above the windows, too.
  const high = highBay(l) ? BAY_CEIL : top;
  const [a, b] = shopSpan(l), e0 = b - 0.9 - 0.475, e1 = e0 + 0.95, back: Paint = look.back ? { ...look.back, glow } : inside, fs = look.floor.scale ?? 3;
  const lined = (p: readonly [number, number, number], e: [number, number, number], len: number, y0: number, y1: number, m: Paint, k: number) => m.scale ? { p, e, u: len / m.scale, v: (y1 - y0) / m.scale, y0, y1, m, k } : { p, e, u: len / 3, v: (y1 - y0) / (top - y), y0, y1, m, k };
  for (const q of [
    lined(P(a, y, 0), S(N, D), D, y, high, inside, 0.8), lined(P(b, y, D), S(N, -D), D, y, high, inside, 0.9),
    ...(high > top ? [lined(P(b, top, 0.06), S(R, a - b), b - a, top, high, inside, 0.9), lined(P(a, top, D), S(R, b - a), b - a, top, high, inside, 0.95)] : []),
    // The back wall has a staff door in it.
    lined(P(a, y, D), S(R, e0 - a), e0 - a, y, top, back, 0.95), lined(P(e1, y, D), S(R, b - e1), b - e1, y, top, inside, 0.95), lined(P(e0, y + DOOR_H, D), S(R, e1 - e0), e1 - e0, y + DOOR_H, top, inside, 0.95),
  ]) { face(false, q.p, q.e, up(q.y1 - q.y0), q.k); m.quad(q.p, q.e, up(q.y1 - q.y0), q.u, q.v, q.m, q.k); }
  face(true, P(a, y + 0.02, 0), S(R, b - a), S(N, D), 1);
  m.quad(P(a, y + 0.02, 0), S(R, b - a), S(N, D), (b - a) / fs, D / fs, { ...look.floor, glow: glow * 0.9 });
  m.quad(P(a, high, D), S(R, b - a), S(N, -D), 2, 2, { tex: 'white', color: look.ceil ?? 0xd8d2c4, glow }, 0.8);
  if (hasAwning(l)) m.quad(P(a, 2.75, -1.2), S(R, b - a), add(S(N, 1.2), up(0.35)), (b - a) / 2, 1, { tex: 'awning', color: cloth }, 0.95);
  const M = new THREE.Matrix4(), solids = (u0: number, v0: number, u1: number, v1: number) => [...f.at(a + u0, v0), ...f.at(a + u1, v1)] as const;
  storefront(l, {
    slab: (u0, y0, u1, y1, v0, v1, out, inn, edges) => {
      const w = u1 - u0, h = y1 - y0, d = v1 - v0, r = (n: number, p: Paint) => (p.scale ? n / p.scale : 1);
      m.quad(P(a + u0, y + y0, v0), S(R, w), up(h), r(w, out), r(h, out), out, shade); if (inn.tex === look.wall.tex && inn.color === look.wall.color) face(false, P(a + u1, y + y0, v1), S(R, -w), up(h), 0.92); m.quad(P(a + u1, y + y0, v1), S(R, -w), up(h), r(w, inn), r(h, inn), inn, 0.92);
      if (edges.includes('l')) m.quad(P(a + u0, y + y0, v1), S(N, -d), up(h), r(d, out), r(h, out), out, 0.74); if (edges.includes('r')) m.quad(P(a + u1, y + y0, v0), S(N, d), up(h), r(d, out), r(h, out), out, 0.84);
      if (edges.includes('t')) m.quad(P(a + u0, y + y1, v0), S(R, w), S(N, d), r(w, out), r(d, out), out, 1); if (edges.includes('b')) m.quad(P(a + u0, y + y0, v1), S(R, w), S(N, -d), r(w, out), r(d, out), out, 0.5);
    },
    glass: (u0, y0, u1, y1, v, tone, alpha) => { const [x, z] = f.at(a + u0, v), w = u1 - u0; glass.add(tone, alpha, M.set(f.rx * w, 0, -f.nx, x, 0, y1 - y0, 0, y + y0, f.rz * w, 0, -f.nz, z, 0, 0, 0, 1), l.id); },
    solid: (u0, y0, u1, y1, v0, v1, clear) => { const box = walls.add(...solids(u0, v0, u1, v1), y + y0 - (y0 ? 0 : y), y + y1); if (clear) box.clear = true; },
  }, glow, look.wall);
  shopFixtures(l, {
    box: (u0, v0, u1, v1, y0, y1, side, topP = side, solid = false, detailOnly = false) => {
      const [x0, z0] = f.at(a + u0, v0), [x1, z1] = f.at(a + u1, v1);
      if (!detailOnly) m.box(Math.min(x0, x1), y + y0, Math.min(z0, z1), Math.max(x0, x1), y + y1, Math.max(z0, z1), side, topP);
      if (solid) walls.add(x0, z0, x1, z1, 0, y + y1);
    },
    face: (ua, va, ub, vb, y0, y1, p) => {
      const [x0, z0] = f.at(a + ua, va), [x1, z1] = f.at(a + ub, vb), len = Math.hypot(ub - ua, vb - va);
      m.quad([x0, y + y0, z0], [x1 - x0, 0, z1 - z0], up(y1 - y0), p.scale ? len / p.scale : 1, p.scale ? (y1 - y0) / p.scale : 1, p, 0.95);
    },
  });
}

/** The number and street over every street door. */
function plates(city: City): THREE.Mesh {
  const COLS = 16, CW = 128, CH = 48, cv = document.createElement('canvas');
  cv.width = COLS * CW; cv.height = THREE.MathUtils.ceilPowerOfTwo(Math.ceil(city.lots.length / COLS) * CH);
  const g = cv.getContext('2d')!, pos: number[] = [], uv: number[] = [], idx: number[] = [];
  g.textAlign = 'center'; g.textBaseline = 'middle';
  city.lots.forEach((l, i) => {
    const cx = (i % COLS) * CW, cy = Math.floor(i / COLS) * CH, f = lotFrame(l), a = addressOf(city, l.id);
    g.fillStyle = '#d8c48a'; g.fillRect(cx, cy, CW, CH); g.fillStyle = '#17181c'; g.fillRect(cx + 3, cy + 3, CW - 6, CH - 6);
    g.fillStyle = '#f2e6c9'; g.font = '700 28px "Arial Narrow", Arial, sans-serif'; g.fillText(String(a.number), cx + CW / 2, cy + 18, CW - 12);
    g.font = '700 13px "Arial Narrow", Arial, sans-serif'; g.fillText(a.street.toUpperCase(), cx + CW / 2, cy + 37, CW - 12);
    const u = entryU(l), n = pos.length / 3;
    for (const [du, y] of [[-0.48, 2.22], [0.48, 2.22], [0.48, 2.58], [-0.48, 2.58]]) { const [x, z] = f.at(u + du, -0.08); pos.push(x, CURB + y, z); }
    const s0 = cx / cv.width, s1 = (cx + CW) / cv.width, t0 = 1 - (cy + CH) / cv.height, t1 = 1 - cy / cv.height;
    uv.push(s0, t0, s1, t0, s1, t1, s0, t1); idx.push(n, n + 1, n + 2, n, n + 2, n + 3);
  });
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); geo.setIndex(idx);
  const tex = new THREE.CanvasTexture(cv); tex.magFilter = THREE.NearestFilter; tex.minFilter = THREE.LinearMipmapLinearFilter; tex.anisotropy = 4;
  const mesh = new THREE.Mesh(geo, sheetMaterial(tex));
  mesh.frustumCulled = false;
  return mesh;
}

/** The name across the front of the self storage building, orange so it can be found from down the street. */
function storageSign(city: City): THREE.Mesh[] {
  const l = city.lots.find(q => q.storage); if (!l) return [];
  const cv = document.createElement('canvas'); cv.width = 512; cv.height = 128;
  const g = cv.getContext('2d')!; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillStyle = '#e8742c'; g.fillRect(0, 0, 512, 128); g.fillStyle = '#17181c'; g.fillRect(0, 106, 512, 8);
  g.fillStyle = '#fff6e4'; g.font = '900 62px "Arial Narrow", Arial, sans-serif'; g.fillText('SELF STORAGE', 256, 44, 492);
  g.fillStyle = '#17181c'; g.font = '700 30px "Arial Narrow", Arial, sans-serif'; g.fillText('PADLOCK  ·  AUCTIONS', 256, 86, 492);
  const f = lotFrame(l), pos: number[] = [], wide = lotFrame(l).w, w = Math.min(9, wide - 1.4), y = CURB + GROUND_FLOOR + 0.15;
  for (const [du, h] of [[-w / 2, 0], [w / 2, 0], [w / 2, w / 4], [-w / 2, w / 4]]) { const [x, z] = f.at(wide / 2 + du, -0.12); pos.push(x, y + h, z); }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 1], 2)); geo.setIndex([0, 1, 2, 0, 2, 3]);
  const tex = new THREE.CanvasTexture(cv); tex.magFilter = THREE.NearestFilter; tex.minFilter = THREE.LinearMipmapLinearFilter;
  return [new THREE.Mesh(geo, sheetMaterial(tex))];
}

/** The board by the street door of a building with more than one firm in it: who is in which suite. */
function directories(city: City): THREE.Mesh {
  const boards = city.lots.map(l => ({ l, rows: directory(city, l) })).filter(b => b.rows.length), COLS = 10, CW = 192, CH = 240, cv = document.createElement('canvas');
  cv.width = COLS * CW; cv.height = THREE.MathUtils.ceilPowerOfTwo(Math.max(1, Math.ceil(boards.length / COLS)) * CH);
  const g = cv.getContext('2d')!, pos: number[] = [], uv: number[] = [], idx: number[] = [];
  g.textBaseline = 'middle';
  boards.forEach(({ l, rows }, i) => {
    const cx = (i % COLS) * CW, cy = Math.floor(i / COLS) * CH, f = lotFrame(l), list = rows.length > 8 ? [...rows.slice(0, 7), { suite: '', name: `and ${rows.length - 7} more upstairs` }] : rows;
    g.fillStyle = '#c8b070'; g.fillRect(cx, cy, CW, CH); g.fillStyle = '#17181c'; g.fillRect(cx + 4, cy + 4, CW - 8, CH - 8);
    g.textAlign = 'center'; g.fillStyle = '#f2e6c9'; g.font = '700 22px "Arial Narrow", Arial, sans-serif'; g.fillText(String(addressOf(city, l.id).number), cx + CW / 2, cy + 22);
    g.textAlign = 'left';
    list.forEach((r, k) => {
      const y = cy + 52 + k * 23;
      g.fillStyle = '#e0b850'; g.font = '700 15px "Arial Narrow", Arial, sans-serif'; g.fillText(r.suite, cx + 12, y);
      g.fillStyle = '#e8ecec'; g.fillText(r.name, cx + 42, y, CW - 52);
    });
    const u = entryU(l) - 1.02, n = pos.length / 3;
    for (const [du, y] of [[-0.36, 1.05], [0.36, 1.05], [0.36, 1.95], [-0.36, 1.95]]) { const [x, z] = f.at(u + du, -0.08); pos.push(x, CURB + y, z); }
    const s0 = cx / cv.width, s1 = (cx + CW) / cv.width, t0 = 1 - (cy + CH) / cv.height, t1 = 1 - cy / cv.height;
    uv.push(s0, t0, s1, t0, s1, t1, s0, t1); idx.push(n, n + 1, n + 2, n, n + 2, n + 3);
  });
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); geo.setIndex(idx);
  const tex = new THREE.CanvasTexture(cv); tex.magFilter = THREE.NearestFilter; tex.minFilter = THREE.LinearMipmapLinearFilter; tex.anisotropy = 4;
  const mesh = new THREE.Mesh(geo, sheetMaterial(tex));
  mesh.frustumCulled = false;
  return mesh;
}

/** Halos round the street lamps, and light from open shops on the pavement in front of them. */
function glows(city: City, glass: Glass): THREE.InstancedMesh {
  const lamps = city.props.filter(p => p.kind === 'lamp'), shops = city.lots.filter(l => streetShop(l) && l.biz !== 'home' && !['blank', 'roller'].includes(frontKind(l))), n = lamps.length + shops.length, geo = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  const kind = new THREE.InstancedBufferAttribute(new Float32Array(n), 1); geo.setAttribute('aKind', kind);
  const m = new THREE.InstancedMesh(geo, glowMaterial(), n), M = new THREE.Matrix4(), C = new THREE.Color(), spill = new Map<number, [number, number]>();
  lamps.forEach((p, i) => { m.setMatrixAt(i, M.makeTranslation(p.x, CURB + 4.95, p.z)); m.setColorAt(i, C.setHex(0xffb860)); });
  shops.forEach((l, k) => {
    // One metre deep into the pavement for each of its three, brightest at the glass.
    const i = lamps.length + k, f = lotFrame(l), [a, b] = shopSpan(l), w = b - a + 0.6, [x, z] = f.at((a + b) / 2, -1.45), hue = l.biz === 'bar' ? 0xff7a50 : l.biz === 'phones' || l.biz === 'video' ? 0x9ac0ff : l.biz === 'arcade' ? 0xb080ff : l.biz === 'tattoo' ? 0xff7090 : 0xffdca0;
    kind.setX(i, 1); spill.set(l.id, [i, hue]); m.setColorAt(i, C.setHex(hue)); m.setMatrixAt(i, M.set(f.rx * w, 0, -f.nx * 2.9, x, 0, 1, 0, CURB + 0.03, f.rz * w, 0, -f.nz * 2.9, z, 0, 0, 0, 1));
  });
  glass.onPaper = (lot, shut) => { const s = spill.get(lot); if (s) { m.setColorAt(s[0], C.setHex(shut ? 0 : s[1])); m.instanceColor!.needsUpdate = true; } };
  m.frustumCulled = false; m.renderOrder = 3;
  return m;
}

/** Closed front doors of flats, one instanced draw. An open door swings inward and stops blocking. */
