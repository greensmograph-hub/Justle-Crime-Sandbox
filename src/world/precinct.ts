import { readdress } from './address';
import { CURB, MARKS, SIDEWALK, lotPoint, type Block, type City, type Landmark, type Lot, type Strip } from './city';

/** How much room the police cars take past each station house's back wall, and where they stand in it. */
const PARKING = { precinct: 9.5, substation: 7 }, BAYS = { precinct: [-5, -0.8, 3.4], substation: [-2.2, 2.2] };
const SETBACK = 0.5;
/** How near a fenced station ground may come to the obelisk's pool, and to the walls of anything else in a park. */
const POOL = 7, APART = 3;
/** Small stations beyond Central Booking, by the number of blocks across the city, and how far apart any two are. */
export const BRANCHES = (size: number) => (size >= 9 ? 2 : size >= 7 ? 1 : 0);
const FAR = 90;
/**
 * What a branch station does to the district it stands in: police answer alarms and calls sooner, one more officer walks the
 * beat, and crimes draw more heat. Central Booking's own district is as it always was.
 */
export const POLICING = { response: 0.75, heat: 1.1, officers: 1 };

type Size = keyof typeof PARKING;
const sizeOf = (l: Lot): Size => (l.mark === 'substation' ? 'substation' : 'precinct');
/** Half the width of the fenced ground. */
const fence = (size: Size) => MARKS[size].half + 1.7;

/** The ground a station house and its parking take up. */
export function stationGround(l: Lot): Strip { return { x0: l.x0 - 2, x1: l.x1 + 2, z0: l.z0 - SETBACK, z1: l.z1 + PARKING[sizeOf(l)] }; }

/** Whether this district has a branch station. */
export const policed = (city: City, district: number) => city.lots.some(l => l.mark === 'substation' && l.civic !== 'police' && city.corners[l.corner].district === district);

/** Somewhere a station house could go: its block, the middle of its front, and the obelisk if it shares that park. */
interface Site { block: Block; x: number; obelisk?: Landmark }

/** Every open block, and either side of the landmark in a park, with room for a station of this size. */
function sitesFor(city: City, size: Size): { open: Site[]; shared: Site[] } {
  const { half, front, back } = MARKS[size], wide = fence(size), deep = SIDEWALK * 2 + SETBACK + front + back + PARKING[size], open: Site[] = [], shared: Site[] = [];
  for (const b of city.blocks) {
    if ((b.kind !== 'park' && b.kind !== 'lot') || b.cut || b.plaza || b.z1 - b.z0 < deep) continue;
    const marks = city.landmarks.filter(m => m.block === b.id), lots = city.lots.filter(l => l.block === b.id);
    if (!marks.length && !lots.length) { if (b.x1 - b.x0 >= half * 2 + SIDEWALK * 2 + 2) open.push({ block: b, x: (b.x0 + b.x1) / 2 }); continue; }
    if (b.kind !== 'park' || marks.some(m => m.w || !['obelisk', 'clocktower', 'church', 'cityhall', 'precinct', 'substation'].includes(m.kind)) || marks.some(m => m.kind === 'precinct' || m.kind === 'substation')) continue;
    const obelisk = marks.find(m => m.kind === 'obelisk'), z0 = b.z0 + SIDEWALK, z1 = z0 + SETBACK + front + back + PARKING[size];
    for (const x of [b.x0 + SIDEWALK + wide, b.x1 - SIDEWALK - wide]) {
      if (obelisk && Math.abs(obelisk.x - x) - wide < POOL) continue;
      if (lots.some(l => l.x0 < x + wide + APART && l.x1 > x - wide - APART && l.z0 < z1 + APART && l.z1 > z0 - APART)) continue;
      shared.push({ block: b, x, obelisk });
    }
  }
  return { open, shared };
}

/** Builds a station house on a site: on the end of `city.lots`, drawing no random numbers, so nothing else changes its number. */
function build(city: City, size: Size, { block, x, obelisk }: Site, name: string): Lot {
  const { half, front, back, floors } = MARKS[size], z0 = block.z0 + SIDEWALK + SETBACK, z = z0 + front;
  // A full station has an open block to itself, and paves it. A small one, or one in a park with a landmark, takes only its own ground.
  const whole = size === 'precinct' && !city.landmarks.some(m => m.block === block.id);
  const l: Lot = { id: city.lots.length, block: block.id, x0: x - half, x1: x + half, z0, z1: z0 + front + back, face: 0, floors, style: 0, tint: 0.5, corner: 0, biz: null, name, mark: size };
  const near = (q: { x: number; z: number }) => (q.x - x) ** 2 + (q.z - z) ** 2;
  l.corner = city.corners.reduce((a, b) => (near(b) < near(a) ? b : a)).id;
  city.lots.push(l); city.landmarks.push({ kind: size, name, x, z, y: CURB, block: block.id });
  if (obelisk) obelisk.paved = Math.abs(obelisk.x - x) - fence(size);
  if (whole) block.plaza = true;
  // Whatever stood or grew there, inside the pavements, comes away. In a shared park that takes the railings in front of the station too.
  const g = stationGround(l), ground = whole ? block : { x0: g.x0 - 1.5, x1: g.x1 + 1.5, z0: block.z0, z1: g.z1 + 1.5 }, kerb = whole ? SIDEWALK : SIDEWALK - 0.3;
  const inside = (p: { x: number; z: number }) => p.x > Math.max(ground.x0, block.x0 + kerb) && p.x < Math.min(ground.x1, block.x1 - kerb) && p.z > Math.max(ground.z0, block.z0 + kerb) && p.z < Math.min(ground.z1, block.z1 - kerb);
  city.props.splice(0, city.props.length, ...city.props.filter(p => !inside(p)));
  city.parked.splice(0, city.parked.length, ...city.parked.filter(p => !inside(p)));
  city.billboards.splice(0, city.billboards.length, ...city.billboards.filter(b => !inside(b)));
  if (city.life) city.life.spots = city.life.spots.filter(s => !inside(s));
  // Cruisers in their bays, noses to the building. These join the end of the list, so the other parked cars keep their kinds.
  for (const du of BAYS[size]) city.parked.push({ x: x + du, z: l.z1 + 5, yaw: 0, kind: 'police' });
  return l;
}

/** Central Booking moves into a new house, and the lobby it was in becomes an ordinary lobby. */
function book(city: City, l: Lot) {
  for (const old of city.lots) if (old !== l && old.civic === 'police') { delete old.civic; old.former = true; old.name = ''; }
  l.civic = 'police';
}
const homeOf = (city: City) => lotPoint(city.lots[city.home], 0);
const middle = (s: Site) => ({ x: s.x, z: (s.block.z0 + s.block.z1) / 2 });
const apart = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z);

/**
 * Puts Central Booking in a house of its own, on the open block nearest home, with the police cars behind it. Where every
 * open block is taken it goes to one side of the Memorial park, beside the obelisk. A city with room for neither is left
 * for `placeStations`, which has a smaller house.
 */
export function placePrecinct(city: City): Lot | undefined {
  const there = city.lots.find(l => l.mark === 'precinct'); if (there) return there;
  const home = homeOf(city), { open, shared } = sitesFor(city, 'precinct'), near = (a: Site, b: Site) => apart(middle(a), home) - apart(middle(b), home);
  const site = open.sort(near)[0] ?? shared.filter(s => s.obelisk).sort(near)[0];
  if (!site) return;
  const l = build(city, 'precinct', site, 'Central Booking'); book(city, l); readdress(city);
  return l;
}

/**
 * The small station houses, after `placePrecinct`. A city with no room for the full one gets a small one as Central
 * Booking, and bigger cities get branches, each in a district with no station, as far from the others as can be.
 */
export function placeStations(city: City): Lot[] {
  if (city.lots.some(l => l.mark === 'substation')) return [];
  const out: Lot[] = [], home = homeOf(city), stations = () => city.lots.filter(l => l.civic === 'police' && l.mark || l.mark === 'substation');
  const all = () => { const s = sitesFor(city, 'substation'); return [...s.open, ...s.shared]; };
  if (!city.lots.some(l => l.mark === 'precinct')) {
    const site = all().sort((a, b) => apart(middle(a), home) - apart(middle(b), home))[0];
    if (site) { const l = build(city, 'substation', site, 'Central Booking'); book(city, l); out.push(l); }
  }
  const districtAt = (p: { x: number; z: number }) => city.corners.reduce((a, b) => (apart(b, p) < apart(a, p) ? b : a)).district;
  for (let n = BRANCHES(city.roadX.length - 1); n > 0; n--) {
    const have = stations(), taken = new Set(have.map(l => city.corners[l.corner].district)), room = (s: Site) => Math.min(...have.map(l => apart(middle(s), lotPoint(l, 0))));
    const site = all().filter(s => room(s) >= FAR && !taken.has(districtAt(middle(s)))).sort((a, b) => room(b) - room(a))[0];
    if (!site) break;
    const d = city.districts[districtAt(middle(site))];
    out.push(build(city, 'substation', site, `${d.name} Station`));
  }
  if (out.length) readdress(city);
  return out;
}
