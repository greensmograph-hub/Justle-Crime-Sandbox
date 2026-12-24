import { readdress } from './address';
import { CURB, MARKS, SIDEWALK, lotPoint, type Block, type City, type Lot, type Strip } from './city';

/** Where the police cars stand behind the station house, and how much room they take past its back wall. */
export const PARKING = 9.5;
const SETBACK = 0.5;
/** Half the width of the fenced ground, and how near the obelisk's pool it may come. */
const FENCE = 9.7, POOL = 7;

/** The ground the station house and its parking take up. */
export function stationGround(l: Lot): Strip { return { x0: l.x0 - 2, x1: l.x1 + 2, z0: l.z0 - SETBACK, z1: l.z1 + PARKING }; }

/**
 * Puts Central Booking in a house of its own, on the open block nearest home, with the police cars behind it. Where every
 * open block is taken it goes to one side of the Memorial park, beside the obelisk. It goes on the end of `city.lots` and
 * draws no random numbers, so every other building, place id and address stays as it was. The lobby that was Central
 * Booking becomes an ordinary lobby. A city with room for neither keeps the lobby station.
 */
export function placePrecinct(city: City): Lot | undefined {
  const there = city.lots.find(l => l.mark === 'precinct'); if (there) return there;
  const { half, front, back, floors } = MARKS.precinct, deep = front + back, home = lotPoint(city.lots[city.home], 0);
  const off = (x: number, z: number) => (x - home.x) ** 2 + (z - home.z) ** 2;
  const long = (b: Block) => b.z1 - b.z0 >= SIDEWALK * 2 + SETBACK + deep + PARKING;
  const middle = (b: Block) => off((b.x0 + b.x1) / 2, (b.z0 + b.z1) / 2);
  const open = city.blocks.filter(b => (b.kind === 'park' || b.kind === 'lot') && !b.cut && !b.plaza && !city.landmarks.some(m => m.block === b.id) && !city.lots.some(l => l.block === b.id)
    && b.x1 - b.x0 >= half * 2 + SIDEWALK * 2 + 2 && long(b)).sort((a, b) => middle(a) - middle(b))[0];
  const memorial = open ? undefined : beside(city, long, off);
  const block = open ?? memorial?.block;
  if (!block) return;
  const x = memorial?.x ?? (block.x0 + block.x1) / 2, z0 = block.z0 + SIDEWALK + SETBACK, z = z0 + front;
  const l: Lot = { id: city.lots.length, block: block.id, x0: x - half, x1: x + half, z0, z1: z0 + deep, face: 0, floors, style: 0, tint: 0.5, corner: 0, biz: null, name: 'Central Booking', mark: 'precinct', civic: 'police' };
  const near = (q: { x: number; z: number }) => (q.x - x) ** 2 + (q.z - z) ** 2;
  l.corner = city.corners.reduce((a, b) => (near(b) < near(a) ? b : a)).id;
  for (const old of city.lots) if (old.civic === 'police') { delete old.civic; old.former = true; old.name = ''; }
  city.lots.push(l); city.landmarks.push({ kind: 'precinct', name: l.name, x, z, y: CURB, block: block.id });
  // An open block is the station's alone, and is paved. The Memorial park keeps its grass, and gives up only the station's ground.
  if (memorial) memorial.obelisk.paved = Math.abs(memorial.obelisk.x - x) - FENCE; else block.plaza = true;
  // Whatever stood or grew there, inside the pavements, comes away. In the park that takes the railings in front of the station too.
  const g = stationGround(l), ground = memorial ? { x0: g.x0 - 1.5, x1: g.x1 + 1.5, z0: block.z0, z1: g.z1 + 1.5 } : block, kerb = memorial ? SIDEWALK - 0.3 : SIDEWALK;
  const inside = (p: { x: number; z: number }) => p.x > Math.max(ground.x0, block.x0 + kerb) && p.x < Math.min(ground.x1, block.x1 - kerb) && p.z > Math.max(ground.z0, block.z0 + kerb) && p.z < Math.min(ground.z1, block.z1 - kerb);
  city.props.splice(0, city.props.length, ...city.props.filter(p => !inside(p)));
  city.parked.splice(0, city.parked.length, ...city.parked.filter(p => !inside(p)));
  city.billboards.splice(0, city.billboards.length, ...city.billboards.filter(b => b.block !== block.id));
  if (city.life) city.life.spots = city.life.spots.filter(s => !inside(s));
  // Three cruisers in their bays, noses to the building. These join the end of the list, so the other parked cars keep their kinds.
  for (const du of [-5, -0.8, 3.4]) city.parked.push({ x: x + du, z: l.z1 + 5, yaw: 0, kind: 'police' });
  readdress(city);
  return l;
}

/** Room for the station on one side of the obelisk, clear of its pool: the side nearer home. */
function beside(city: City, long: (b: Block) => boolean, off: (x: number, z: number) => number) {
  const obelisk = city.landmarks.find(m => m.kind === 'obelisk'), block = obelisk && city.blocks[obelisk.block];
  if (!obelisk || !block || block.cut || !long(block) || city.lots.some(l => l.block === block.id)) return;
  const x = [block.x0 + SIDEWALK + FENCE, block.x1 - SIDEWALK - FENCE].filter(x => Math.abs(obelisk.x - x) - FENCE >= POOL).sort((a, b) => off(a, block.z0) - off(b, block.z0))[0];
  return x === undefined ? undefined : { block, obelisk, x };
}
