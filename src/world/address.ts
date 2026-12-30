/**
 * Street addresses. They are worked out from the city as it stands and never stored, so every save has them.
 * A hundred numbers go to each block along a street, odd on one side and even on the other, the way American streets run.
 */
import { lotFrame, lotPoint, onLot, ROAD_HALF, type City, type Lot } from './city';
import { ordinal } from './names';
import { FROM, outOfTown } from './country';

export interface Address { number: number; street: string; /** "214 Delancey St" */ text: string }

/** Where the street a building fronts on runs: along x (the numbered streets) or along z (the named ones), and which one. */
function frontage(city: City, l: Lot) {
  const b = city.blocks[l.block], across = l.face < 2;
  return { across, road: across ? b.j + (l.face === 1 ? 1 : 0) : b.i + (l.face === 3 ? 1 : 0), // Past the last street, out on a quay, counts as the first block or one after the last, and shares its run of numbers.
  block: Math.max(0, across ? b.i : b.j) };
}

const cache = new WeakMap<City, Address[]>();
function build(city: City): Address[] {
  const sides = new Map<string, Lot[]>();
  for (const l of city.lots) {
    const f = frontage(city, l), odd = l.face === 1 || l.face === 3, key = `${f.across ? 'x' : 'z'} ${f.road} ${f.block} ${odd ? 1 : 2}`;
    (sides.get(key) ?? sides.set(key, []).get(key)!).push(l);
  }
  const out: Address[] = [];
  for (const [key, lots] of sides) {
    const [axis, road, block, first] = key.split(' '), across = axis === 'x';
    const street = +road >= FROM ? city.country!.streets[across ? 1 : 0][+road - FROM] : across ? `${ordinal(+road + 1)} St` : `${city.corners[+road].name.split(' & ')[0]} St`;
    const along = (l: Lot) => { const p = lotPoint(l, 0); return across ? p.x : p.z; };
    lots.sort((a, b) => along(a) - along(b) || a.id - b.id);
    const hundred = ((+block >= FROM ? +block - FROM : +block) + 1) * 100;
    lots.forEach((l, k) => { const number = hundred + +first + k * 2; out[l.id] = { number, street, text: `${number} ${street}` }; });
  }
  return out;
}
/** Call after a building is added, so that it gets a number too. Numbers already given out don't change. */
export const readdress = (city: City) => { cache.delete(city); };
export function addressOf(city: City, lot: number): Address {
  let all = cache.get(city); if (!all) cache.set(city, (all = build(city)));
  return all[lot];
}

/** The building you are in, or whose front you are standing at. */
export function buildingAt(city: City, x: number, z: number, reach = 5): Lot | undefined {
  let best: Lot | undefined, near = reach;
  for (const l of city.lots) {
    if (onLot(l, x, z)) return l;
    // How far out from the front, and only while level with it.
    const f = lotFrame(l), [ox, oz] = f.at(0, 0), u = (x - ox) * f.rx + (z - oz) * f.rz, out = -((x - ox) * f.nx + (z - oz) * f.nz);
    if (u >= 0 && u <= f.w && out >= 0 && out < near) { near = out; best = l; }
  }
  return best;
}

/** The street (or intersection) the player is currently on or standing beside. */
export function streetAt(city: City, x: number, z: number): string {
  const inside = city.lots.find(l => onLot(l, x, z));
  if (inside) return addressOf(city, inside.id).street;
  const out = outOfTown(city, x);
  const rx = out ? city.country!.roadX : city.roadX;
  const rz = out ? city.country!.roadZ : city.roadZ;
  let bi = 0, dx = Infinity, bj = 0, dz = Infinity;
  for (let i = 0; i < rx.length; i++) { const d = Math.abs(x - rx[i]); if (d < dx) { dx = d; bi = i; } }
  for (let j = 0; j < rz.length; j++) { const d = Math.abs(z - rz[j]); if (d < dz) { dz = d; bj = j; } }
  const ns = out ? city.country!.streets[0][bi] : `${city.corners[bi].name.split(' & ')[0]} St`;
  const ew = out ? city.country!.streets[1][bj] : `${ordinal(bj + 1)} St`;
  if (dx <= ROAD_HALF + 2 && dz <= ROAD_HALF + 2) return `${ns} & ${ew}`;
  return dx <= dz ? ns : ew;
}
