import { Rng, dist2 } from '../core/rng';
import { layAirport, type Airport } from './airport';
import { backDoorsOf, backStep, footing, frontStep, meets } from './backdoors';
import { backGardens } from './yards';
import { CURB, ROAD_HALF, SIDEWALK, clip, frontDoors, houseOf, lotFrame, lotPoint, makeShed, rectPoly, shoreRect, type BizKind, type Block, type City, type Corner, type DistrictKind, type Facing, type Lot, type Prop, type Pt, type Spot, type Strip } from './city';

/**
 * The county outside town: suburbs, farms, woods and a lake. It is part of the same `City`, on the end of every list, so
 * a house or a barn out there works like any other building. It lies so far off that the fog always hides one place from
 * the other. A tunnel or a bridge joins the two, see `crossingOf`, and `game/tunnel.ts` takes the player across.
 */
export interface Country {
  name: string; /** The district it is. */ district: number;
  roadX: number[]; roadZ: number[]; edges: [number, number][];
  /** What the roads are called: those that run north to south, then those that run east to west. */ streets: [string[], string[]];
  /** Everything east of here is out of town. */ west: number;
  /** The way in from the city, and the way back. */ gates: [Gate, Gate];
  farms: Farm[]; lake: Pt[]; jetty: Strip;
  /** Left out of games begun before there was one. */ airport?: Airport;
}
/** The mouth of the crossing: which side of the road grid it is on, how far along, and the corner before it. */
export interface Gate { side: Facing; t: number; corner: number }
export type Crop = 'corn' | 'greens' | 'hay' | 'soil';
export interface Farm { block: number; /** Bare ground: the track and the farmyard. */ dirt: Strip[]; fields: (Strip & { crop: Crop })[]; silo: { x: number; z: number } | null }

/** What takes the place of the suburbs that used to be in town, for a city with one of them and for a big one with two. */
export const FILLS: readonly DistrictKind[] = ['rowhouse', 'oldtown'];
/** Metres of open land between the two, and blocks of the county each way. */
const AWAY = 1100, WIDE = 4, DEEP = 3;
/** Block and corner numbers out there start here, clear of any city's. */
export const FROM = 200;
/** Half the width of the crossing's road, and how far in a tunnel goes. */
export const BORE = 4.6, TUNNEL = 15;
/** How far out on a bridge anybody can get, and how far it is drawn: well past where the fog takes it. */
export const DECK = 44, SPAN_OUT = 240;
/** Metres of bank between the county's west road and the river, where a bridge leads out. As wide as the grass inside the old fence. */
export const BANK_OUT = 4;

export type Crossing = 'tunnel' | 'bridge';
/**
 * How the road leaves town, from what map generation put past the edge of the city: through a tunnel where hills stand
 * round it, over a bridge where it is river or sea. Worked out and never saved, so an older game gets the right one.
 */
export const crossingOf = (city: { ringed: boolean }): Crossing => (city.ringed ? 'tunnel' : 'bridge');
/** How far from its mouth the road of the crossing can be travelled. */
export const reachOf = (city: { ringed: boolean }) => (crossingOf(city) === 'bridge' ? DECK : TUNNEL);

export const outOfTown = (c: { country?: Country }, x: number) => !!c.country && x > c.country.west;
/** The corners on the same side of the crossing as here. */
export const cornersBy = (city: City, x: number) => { const out = outOfTown(city, x); return city.country ? city.corners.filter(c => !!c.roads === out) : city.corners; };
/** The streets that meet at a corner. A crossroads in the county is nobody's turf, so its roads are not in `adj`. */
export const roadsAt = (c: Corner): number[] => { const all = c.roads ?? c.adj, shut = c.shut; return shut ? all.filter(n => !shut.includes(n)) : all; };
/** The same, with the crossing counted as a road, for anything that plans a way. */
export function waysAt(city: City, c: Corner): number[] {
  const g = city.country?.gates; if (!g) return roadsAt(c);
  const other = c.id === g[0].corner ? g[1].corner : c.id === g[1].corner ? g[0].corner : -1; return other < 0 ? roadsAt(c) : [...roadsAt(c), other];
}
const gridOf = (city: City, i: 0 | 1) => (i ? city.country! : city);
/** The ground from the mouth of a tunnel or bridge to `deep` metres in, `half` to each side of the middle. */
export function bore(city: City, i: 0 | 1, half = BORE, deep = reachOf(city), from = 0): Strip { const g = city.country!.gates[i]; return shoreRect(gridOf(city, i), g.side, g.t - half, from, g.t + half, deep); }
/** Which way leads out over a crossing: a unit step along x and z. */
export const inward = (g: Gate): [number, number] => ([[0, -1], [0, 1], [-1, 0], [1, 0]] as const)[g.side] as [number, number];
/** The middle of the road well inside a mouth, where whoever goes through leaves one side and turns up on the other. */
export const mouthOf = (city: City, i: 0 | 1) => { const s = bore(city, i, 0, 0), [x, z] = inward(city.country!.gates[i]); return { x: s.x0 + x * 9, z: s.z0 + z * 9 }; };
export const inBore = (city: City, x: number, z: number): 0 | 1 | null => { if (city.country) for (const i of [0, 1] as const) { const s = bore(city, i); if (x >= s.x0 && x <= s.x1 && z >= s.z0 && z <= s.z1) return i; } return null; };
export const inLake = (c: Country, x: number, z: number) => !(x > c.jetty.x0 && x < c.jetty.x1 && z > c.jetty.z0 && z < c.jetty.z1) && c.lake.every((p, i) => { const q = c.lake[(i + 1) % c.lake.length]; return (q[0] - p[0]) * (z - p[1]) - (q[1] - p[1]) * (x - p[0]) >= 0; });

const NAMES = ['Haskell', 'Dunmore', 'Wexley', 'Pell', 'Orrin', 'Tarrant', 'Colby', 'Marlow'], NS = ['Quarry Rd', 'Mill Rd', 'Church Rd', 'Creek Rd', 'Barn Rd', 'Ridge Rd', 'Ferry Rd'], EW = ['Lake Rd', 'Pine Rd', 'Farm Rd', 'Hollow Rd', 'Orchard Rd'];
const mid = (s: Strip) => ({ x: (s.x0 + s.x1) / 2, z: (s.z0 + s.z1) / 2 });

/** The way out of town: a street that runs straight at the edge of the land, clear of the quay, the railway and the water. */
function wayOut(city: City): Gate {
  const { roadX, roadZ, rail, dock } = city, wet = (x: number, z: number) => [...city.water, ...city.high].some(s => x > s.x0 - 12 && x < s.x1 + 12 && z > s.z0 - 12 && z < s.z1 + 12), out: (Gate & { off: number })[] = [];
  for (const side of [3, 2, 1, 0] as const) {
    if (side === dock.side) continue; const onX = side < 2, [ax, az] = inward({ side, t: 0, corner: 0 });
    for (const c of city.corners) {
      if (onX ? c.z !== (side ? roadZ[roadZ.length - 1] : roadZ[0]) : c.x !== (side === 3 ? roadX[roadX.length - 1] : roadX[0])) continue;
      const t = onX ? c.x : c.z, line = onX ? roadX : roadZ; if (t === line[0] || t === line[line.length - 1] || wet(c.x, c.z)) continue;
      if ((rail.axis === 'z') === onX && Math.abs(rail.at - t) < 26) continue;
      // The street that leads there has to come straight at it.
      if (!c.adj.some(n => { const q = city.corners[n]; return onX ? q.x === c.x && (c.z - q.z) * az > 0 : q.z === c.z && (c.x - q.x) * ax > 0; })) continue;
      out.push({ side, t, corner: c.id, off: Math.abs(t) + (c.adj.length < 3 ? 40 : 0) });
    }
  }
  const best = out.sort((a, b) => a.off - b.off)[0]; if (best) return { side: best.side, t: best.t, corner: best.corner };
  // Hardly ever: every street that ends at the edge is in the way of something, so it leaves from the driest corner on a side.
  const edge = city.corners.filter(c => c.adj.length > 1 && !wet(c.x, c.z) && dock.side !== 3 && c.x === roadX[roadX.length - 1])[0] ?? city.corners.filter(c => c.adj.length > 1 && c.x === roadX[0])[0] ?? city.corners[0];
  return { side: edge.x === roadX[0] ? 2 : 3, t: edge.z, corner: edge.id };
}

/** Adds the county to a city that has just been laid out. It draws from its own random numbers and only ever adds to the end of a list. */
export function addCountry(city: City, airport = false): City {
  const rng = new Rng(city.seed ^ 0x4c0f2b7d), axis = (n: number, from: number) => { const at = [from]; for (let i = 0; i < n; i++) at.push(at[i] + rng.range(96, 116)); return at; };
  const west = city.roadX[city.roadX.length - 1] + AWAY - 400, roadX = axis(WIDE, west + 400), roadZ = axis(DEEP, 0), half = roadZ[DEEP] / 2; roadZ.forEach((z, i) => { roadZ[i] = z - half; });
  const name = `${rng.pick(NAMES)} County`, main = rng.int(1, 2), streets: Country['streets'] = [rng.shuffle([...NS]).slice(0, WIDE + 1), rng.shuffle([...EW]).slice(0, DEEP + 1)]; streets[1][main] = `Route ${rng.int(2, 9)}`;
  const district = city.districts.length, base = city.corners.length, lot0 = city.lots.length, cid = (i: number, j: number) => base + j * (WIDE + 1) + i;
  city.districts.push({ id: district, name, kind: 'suburb', x: (roadX[0] + roadX[WIDE]) / 2, z: 0 });
  const edges: [number, number][] = [];
  for (let j = 0; j <= DEEP; j++) for (let i = 0; i <= WIDE; i++) city.corners.push({ id: cid(i, j), i: FROM + i, j: FROM + j, x: roadX[i], z: roadZ[j], name: `${streets[0][i]} & ${streets[1][j]}`, district, adj: [], roads: [] });
  const join = (a: number, b: number) => { edges.push([a, b]); city.corners[a].roads!.push(b); city.corners[b].roads!.push(a); };
  for (let j = 0; j <= DEEP; j++) for (let i = 0; i <= WIDE; i++) { if (i < WIDE) join(cid(i, j), cid(i + 1, j)); if (j < DEEP) join(cid(i, j), cid(i, j + 1)); }
  const nearest = (x: number, z: number) => { let b = base; for (let k = base; k < city.corners.length; k++) if (dist2(x, z, city.corners[k].x, city.corners[k].z) < dist2(x, z, city.corners[b].x, city.corners[b].z)) b = k; return b; };

  // The shops stand at the second crossing on the main road, with houses round them, and the farms and the wild land further out.
  const cells = Array.from({ length: WIDE * DEEP }, (_, n) => ({ i: n % WIDE, j: Math.floor(n / WIDE) })), hub = { i: 1, j: main - 1 }, off = (c: { i: number; j: number }) => Math.abs(c.i - hub.i) + Math.abs(c.j - hub.j) + (Math.abs(c.j + 0.5 - main) > 1 ? 0.5 : 0);
  const order = cells.map(c => ({ c, r: off(c) + rng.next() * 0.4 })).sort((a, b) => a.r - b.r).map(q => q.c), uses = new Map<string, Block['kind'] | 'shops' | 'houses'>();
  const wild = rng.shuffle<Block['kind']>(['lake', 'wood', 'wood', 'field', 'field', 'field', 'field', 'field']); order.forEach((c, n) => uses.set(`${c.i},${c.j}`, n === 0 ? 'shops' : n < 4 ? 'houses' : wild[n - 4]));

  const props: Prop[] = [], parked: Spot[] = [], farms: Farm[] = []; let lake: Pt[] = [], jetty: Strip = { x0: 0, x1: 0, z0: 0, z1: 0 }, field: Airport | undefined;
  // The airfield takes the last farm field, which is the furthest from the shops.
  const site = airport ? [...order].reverse().find(c => uses.get(`${c.i},${c.j}`) === 'field') : undefined;
  const put = (kind: Prop['kind'], x: number, z: number, s = 1, face?: Facing, more: Partial<Prop> = {}) => { props.push({ kind, x, z, s, ...(face !== undefined && { face }), tint: rng.next(), ...more }); };
  const add = (b: Block, x0: number, z0: number, x1: number, z1: number, face: Facing, floors: number, extra: Partial<Lot> = {}): Lot => {
    const l: Lot = { id: city.lots.length, block: b.id, x0, z0, x1, z1, face, floors, style: rng.int(0, 2), tint: rng.next(), corner: 0, biz: null, name: '', ...extra }, p = lotPoint(l, 0); l.corner = nearest(p.x, p.z); city.lots.push(l); return l;
  };
  const rails = (x0: number, z0: number, x1: number, z1: number, gap?: [number, number]) => { // a post and rail fence, two metres a panel
    const along = Math.abs(x1 - x0) > Math.abs(z1 - z0), len = along ? x1 - x0 : z1 - z0, n = Math.floor(len / 2); for (let k = 0; k < n; k++) { const t = (along ? x0 : z0) + (len - n * 2) / 2 + k * 2 + 1; if (gap && t > gap[0] && t < gap[1]) continue; put('fence', along ? t : x0, along ? z0 : t, 1, along ? 1 : 3, { fence: 'rails' }); }
  };
  const grove = (s: Strip, n: number, keep: (x: number, z: number) => boolean = () => true) => { const at: { x: number; z: number }[] = []; for (let t = 0; t < n * 4 && at.length < n; t++) { const x = rng.range(s.x0, s.x1), z = rng.range(s.z0, s.z1); if (!keep(x, z) || at.some(q => dist2(q.x, q.z, x, z) < 7)) continue; at.push({ x, z }); put('tree', x, z, rng.range(0.9, 1.7)); if (rng.chance(0.3)) put('bush', x + rng.range(-2, 2), z + rng.range(-2, 2), rng.range(0.8, 1.3)); } };

  for (const { i, j } of cells) {
    const use = uses.get(`${i},${j}`)!, b: Block = { id: city.blocks.length, i: FROM + i, j: FROM + j, x0: roadX[i] + ROAD_HALF, x1: roadX[i + 1] - ROAD_HALF, z0: roadZ[j] + ROAD_HALF, z1: roadZ[j + 1] - ROAD_HALF, district, kind: use === 'shops' || use === 'houses' ? 'built' : use }; city.blocks.push(b);
    const x0 = b.x0 + SIDEWALK, x1 = b.x1 - SIDEWALK, z0 = b.z0 + SIDEWALK, z1 = b.z1 - SIDEWALK, cx = (x0 + x1) / 2;
    if (use === 'shops') {
      // The gas station looks at one road and the rest at the other, back to back over a yard of tarmac.
      const deep = 16, y: Strip = { x0, x1, z0, z1: z1 - deep - 2.6 }; b.yard = y;
      add(b, cx - 8, y.z1 - 11.6, cx + 8, y.z1 - 0.4, 0, 1, { biz: 'gas', name: 'County Gas' }); city.landmarks.push({ kind: 'canopy', name: `${name} Gas`, x: cx, z: z0 + 5.6, y: CURB, block: b.id, w: 14, d: 7.4 });
      const trades: [BizKind, string, number][] = [['bar', `${rng.pick(['Red Lantern', 'Last Chance', 'Broken Wheel', 'Route House', 'Two Moons'])} Roadhouse`, 1.25], ['corner', `${name.split(' ')[0]} General Store`, 0.9], ['garden', 'Feed & Seed', 0.95], ['garage', `${streets[0][1].split(' ')[0]} Road Auto`, 0.9]];
      const sum = trades.reduce((n, t) => n + t[2], 0); let x = x0; for (const [biz, title, k] of trades) { const w = ((x1 - x0) * k) / sum; add(b, x, z1 - deep, x + w - 1.6, z1, 1, 1, { biz, name: title }); x += w; }
      for (let q = x0 + 4; q < x1 - 3; q += 3.6) if (rng.chance(0.3) && Math.abs(q - cx) > 11) parked.push({ x: q, z: y.z1 - 4, yaw: 0 });
      for (const [px, pz] of [[b.x0 + 0.8, b.z0 + 0.8], [b.x1 - 0.8, b.z0 + 0.8], [b.x0 + 0.8, b.z1 - 0.8], [b.x1 - 0.8, b.z1 - 0.8], [cx, b.z1 - 0.8]]) put('lamp', px, pz);
      put('payphone', x0 + 14, b.z1 - 0.8, 1, 1); put('dumpster', x0 + 5, y.z1 - 3, 1, 1); put('mailbox', x1 - 12, b.z1 - 0.8, 1, 1);
    } else if (use === 'houses') {
      const n = Math.max(3, Math.floor((x1 - x0) / 20)), w = (x1 - x0) / n, S = 7, D = 11.4;
      for (const face of [0, 1] as const) for (let k = 0; k < n; k++) {
        const hw = Math.min(w - 5, rng.range(12.4, 14)), hx = x0 + k * w + 0.8, z = face ? z1 - S - D : z0 + S, l = add(b, hx, z, hx + hw, z + D, face, rng.chance(0.6) ? 2 : 1, { yard: S }), f = lotFrame(l), P = (u: number, v: number) => f.at(u, v);
        if (rng.chance(0.65)) parked.push({ x: l.x1 + 1.95, z: face ? z1 - 4.4 : z0 + 4.4, yaw: face ? Math.PI : 0 });
        put('postbox', ...P(f.w * 0.5 + 1.6, -S - 0.35), 1, face); for (const u of [1.4, f.w - 1.4]) if (rng.chance(0.7)) put('hedge', ...P(u, -1.1), 1, face);
        if (rng.chance(0.7)) put('tree', ...P(rng.pick([1.8, f.w - 1.8]), -S * 0.6), rng.range(0.8, 1.2)); if (rng.chance(0.8)) put(rng.pick(['pool', 'shed', 'grill', 'washline', 'gazebo', 'picnic'] as const), ...P(f.w * 0.5, f.d + 3.4), 1, face); if (rng.chance(0.6)) put('tree', ...P(f.w * rng.next(), f.d + 9), rng.range(0.9, 1.4));
      }
      for (const [px, pz] of [[b.x0 + 0.8, b.z0 + 0.8], [b.x1 - 0.8, b.z1 - 0.8]]) put('lamp', px, pz);
    } else if (use === 'field' && site?.i === i && site.j === j) {
      field = layAirport(b);
    } else if (use === 'field') {
      // A farm: the house by the road, a track beside it, barns round a yard, and fields on every other side.
      const face = rng.int(0, 1) as 0 | 1, flip = rng.chance(0.5), X = (u: number) => (flip ? b.x1 - u : b.x0 + u), Z = (v: number) => (face ? b.z1 - v : b.z0 + v), box = (u0: number, v0: number, u1: number, v1: number): Strip => ({ x0: Math.min(X(u0), X(u1)), x1: Math.max(X(u0), X(u1)), z0: Math.min(Z(v0), Z(v1)), z1: Math.max(Z(v0), Z(v1)) }), W = b.x1 - b.x0, H = b.z1 - b.z0;
      const at = (s: Strip, floors: number, extra: Partial<Lot>) => add(b, s.x0, s.z0, s.x1, s.z1, face, floors, extra);
      const house = at(box(5, 10, 18, 21.4), 2, { yard: 10, style: 0 }), barn = at(box(5, 42, 24, 57), 1, { barn: true, style: 0 }), shed = rng.chance(0.6) ? at(box(29, 45, 42, 57), 1, { barn: true, style: 0 }) : null; makeShed(barn); if (shed) makeShed(shed);
      const tall = rng.pick<Crop>(['corn', 'corn', 'greens', 'hay']), far = rng.pick<Crop>(['hay', 'soil', 'greens', 'corn']);
      farms.push({ block: b.id, dirt: [box(20.5, 0, 25.5, 28), box(4, 28, 44, 41.6)], fields: [{ ...box(48, 5, W - 4, H - 4), crop: tall }, { ...box(5, 62, 44, H - 4), crop: far }], silo: { x: X(shed ? 26.5 : 28), z: Z(shed ? 60.5 : 52) } });
      const f = lotFrame(house); put('postbox', ...f.at(f.w * 0.5 + 1.8, -9.4), 1, face); put('washline', ...f.at(f.w * 0.4, f.d + 3.2), 1, face); put('tree', X(33), Z(12), 1.6); put('tree', X(38), Z(20), 1.3); put('tree', X(3), Z(26), 1.4);
      put('pallet', X(41), Z(31), 1, face); put('barrel', X(6), Z(39.6), 1, face); put('crate', X(8), Z(39.4), 1.1); parked.push({ x: X(23), z: Z(20), yaw: face ? Math.PI : 0 });
      const road = Z(2.6), [a, c] = [X(47), X(W - 3)].sort((p, q) => p - q); rails(a, road, c, road, [(a + c) / 2 - 2.5, (a + c) / 2 + 2.5]);
    } else if (use === 'lake') {
      const c = mid(b), rx = (b.x1 - b.x0) * 0.34, rz = (b.z1 - b.z0) * 0.32, turn = rng.next(); lake = Array.from({ length: 12 }, (_, k): Pt => { const a = ((k + turn) / 12) * Math.PI * 2; return [c.x + Math.cos(a) * rx, c.z + Math.sin(a) * rz]; });
      jetty = { x0: c.x - 1.3, x1: c.x + 1.3, z0: c.z - rz - 2, z1: c.z - rz * 0.35 }; put('bench', c.x + 5, c.z - rz - 3, 1, 1); put('picnic', c.x - 7, c.z - rz - 4, 1, 0);
      grove({ x0: b.x0 + 3, x1: b.x1 - 3, z0: b.z0 + 3, z1: b.z1 - 3 }, 34, (x, z) => ((x - c.x) / (rx + 3)) ** 2 + ((z - c.z) / (rz + 3)) ** 2 > 1 && !(Math.abs(x - c.x) < 9 && z < c.z));
    } else { const c = mid(b); grove({ x0: b.x0 + 2, x1: b.x1 - 2, z0: b.z0 + 2, z1: b.z1 - 2 }, 95, (x, z) => dist2(x, z, c.x, c.z) > 60); put('tent', c.x + 2, c.z + 1, 1, 0); put('firebarrel', c.x - 2, c.z, 1, 0); }
  }
  // A few trees along the roads, on the grass and never on a pavement.
  city.country = { name, district, roadX, roadZ, edges, streets, west, gates: [wayOut(city), { side: 2, t: roadZ[main], corner: cid(0, main) }], farms, lake, jetty, ...(field && { airport: field }) };
  const mine = city.lots.slice(lot0); props.push(...backGardens(city.seed ^ 0x77, city.blocks, city.districts, mine, props, () => false));
  // Nothing in a yard stands in the way of a door, and nothing stands in a building.
  const steps = mine.filter(houseOf).flatMap(l => [...backDoorsOf({ lots: city.lots } as City, l.id).map(q => backStep(l, q.u, 1.2, 0.6)), ...frontDoors(l).map(q => frontStep(l, q.u, l.yard!))]);
  city.props.push(...props.filter(p => !steps.some(s => meets(s, footing(p))) && !mine.some(l => meets(l, footing(p, p.kind === 'tree' ? 0.4 : 0))))); city.parked.push(...parked);
  // Nothing is left standing in the mouth of the crossing either, back in town.
  const g = city.country.gates[0], way = shoreRect(city, g.side, g.t - BORE - 5, -14, g.t + BORE + 5, 0), clear = <T extends { x: number; z: number }>(list: T[]) => { const kept = list.filter(p => !(p.x > way.x0 && p.x < way.x1 && p.z > way.z0 && p.z < way.z1)); list.length = 0; list.push(...kept); }; clear(city.parked);
  return city;
}
/** The grass round a lake: what is left of the block when the water is cut out of it, in convex pieces. */
export function shoreOf(b: Strip, lake: Pt[]): Pt[][] {
  const out: Pt[][] = []; let rest = rectPoly(b);
  lake.forEach((p, i) => { const q = lake[(i + 1) % lake.length], a = -(q[1] - p[1]), c = q[0] - p[0], at = p[0] * a + p[1] * c, piece = clip(rest, -a, -c, -at); if (piece.length > 2) out.push(piece); rest = clip(rest, a, c, at); });
  return out;
}
