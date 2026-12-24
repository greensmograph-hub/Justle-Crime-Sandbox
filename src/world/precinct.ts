import { readdress } from './address';
import { CURB, MARKS, SIDEWALK, lotPoint, type City, type Lot, type Strip } from './city';

/** Where the police cars stand behind the station house, and how much room they take past its back wall. */
export const PARKING = 9.5;
const SETBACK = 0.5;

/** The ground the station house and its parking take up. */
export function stationGround(l: Lot): Strip { return { x0: l.x0 - 2, x1: l.x1 + 2, z0: l.z0 - SETBACK, z1: l.z1 + PARKING }; }

/**
 * Puts Central Booking in a house of its own, on the open block nearest home, with the police cars behind it. It goes on
 * the end of `city.lots` and draws no random numbers, so every other building, place id and address stays as it was.
 * The lobby that was Central Booking becomes an ordinary lobby. A city with no open block left keeps the lobby station.
 */
export function placePrecinct(city: City): Lot | undefined {
  const there = city.lots.find(l => l.mark === 'precinct'); if (there) return there;
  const { half, front, back, floors } = MARKS.precinct, deep = front + back, home = lotPoint(city.lots[city.home], 0);
  const off = (b: { x0: number; x1: number; z0: number; z1: number }) => ((b.x0 + b.x1) / 2 - home.x) ** 2 + ((b.z0 + b.z1) / 2 - home.z) ** 2;
  const block = city.blocks.filter(b => (b.kind === 'park' || b.kind === 'lot') && !b.cut && !b.plaza && !city.landmarks.some(m => m.block === b.id) && !city.lots.some(l => l.block === b.id)
    && b.x1 - b.x0 >= half * 2 + SIDEWALK * 2 + 2 && b.z1 - b.z0 >= SIDEWALK * 2 + SETBACK + deep + PARKING).sort((a, b) => off(a) - off(b))[0];
  if (!block) return;
  const x = (block.x0 + block.x1) / 2, z0 = block.z0 + SIDEWALK + SETBACK, z = z0 + front;
  const l: Lot = { id: city.lots.length, block: block.id, x0: x - half, x1: x + half, z0, z1: z0 + deep, face: 0, floors, style: 0, tint: 0.5, corner: 0, biz: null, name: 'Central Booking', mark: 'precinct', civic: 'police' };
  const near = (q: { x: number; z: number }) => (q.x - x) ** 2 + (q.z - z) ** 2;
  l.corner = city.corners.reduce((a, b) => (near(b) < near(a) ? b : a)).id;
  for (const old of city.lots) if (old.civic === 'police') { delete old.civic; old.former = true; old.name = ''; }
  city.lots.push(l); city.landmarks.push({ kind: 'precinct', name: l.name, x, z, y: CURB, block: block.id }); block.plaza = true;
  // Whatever stood or grew on the block inside its pavements comes away.
  const inside = (p: { x: number; z: number }) => p.x > block.x0 + SIDEWALK && p.x < block.x1 - SIDEWALK && p.z > block.z0 + SIDEWALK && p.z < block.z1 - SIDEWALK;
  city.props.splice(0, city.props.length, ...city.props.filter(p => !inside(p)));
  city.parked.splice(0, city.parked.length, ...city.parked.filter(p => !inside(p)));
  city.billboards.splice(0, city.billboards.length, ...city.billboards.filter(b => b.block !== block.id));
  if (city.life) city.life.spots = city.life.spots.filter(s => !inside(s));
  // Three cruisers in their bays, noses to the building. These join the end of the list, so the other parked cars keep their kinds.
  for (const du of [-5, -0.8, 3.4]) city.parked.push({ x: x + du, z: l.z1 + 5, yaw: 0, kind: 'police' });
  readdress(city);
  return l;
}
