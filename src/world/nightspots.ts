import { Rng } from '../core/rng';
import { PASSAGE, WALL, hasLobby, lotFrame, shedOf, skeleton, type City, type Lot } from './city';
import { staffRoom } from './backdoors';
import { styleOf } from './facade';
import { hotelsOf } from './hotels';
import { replan } from './interior';

/**
 * Clubs that are not in a cellar: one on the ground floor of a building in a part of town with shops, one in an industrial
 * warehouse, and a supper club high up in a tall building in a good part of town. They are picked when a game is made and
 * the list is part of the save, so a city from before them stays exactly as it was.
 */
export type Nightspot = 'street' | 'warehouse' | 'supper';
export type Spot = [lot: number, kind: Nightspot, name: string, large?: boolean];
/** A cellar club is small. A medium one has the front of its floor, and a large one has the whole floor, round behind the stairs. */
export const clubSize = (l: Lot): 'small' | 'medium' | 'large' => (!l.nightspot ? 'small' : l.bigClub ? 'large' : 'medium');
/** A large club has at least this much floor, in square metres. */
const LARGE = 200;
/** The floor a club of each size would have, in square metres. */
function floorArea(l: Lot, kind: Nightspot, large: boolean) {
  const w = lotFrame(l).w, k = skeleton(l), front = (w - WALL - (kind === 'supper' ? WALL : PASSAGE)) * (k.c0 - 0.12 - WALL);
  return large ? front + (w - WALL - staffRoom(l)) * (k.back - k.c0) : front;
}
export const NIGHTSPOT = { street: 'Night club', warehouse: 'Warehouse club', supper: 'Supper club' } as const;

const NAMES: Record<Nightspot, string[]> = {
  street: ['The Velvet Room', 'Pulse', 'The Blue Door', 'Afterglow', 'Halo', 'The Side Pocket', 'Mirage', 'Club Ruby'],
  warehouse: ['Dock 9', 'The Foundry', 'Static', 'Cargo', 'The Boiler Works', 'Low End', 'Sector 7', 'The Press'],
  supper: ['The Skylark', 'The Ivory Terrace', 'Cloud Nine', 'The Starlight Room', 'The Marquis', 'Altitude', 'The Gilded Perch', 'The Monarch'],
};
/** The floor a supper club takes: under the penthouses, and well above the street. */
export const supperFloor = (l: Lot) => l.floors - 3;

/** Whether a kind of club could go into this building. */
function fits(city: City, l: Lot, kind: Nightspot) {
  if (!l.id || l.id === city.home || l.storage || l.biz || l.slant || l.mark || l.civic || l.former || l.yard || l.grown || l.barn) return false;
  const style = styleOf(city, l);
  // Nothing poky: there is room for a crowd in all of them.
  if (floorArea(l, kind, false) < (kind === 'warehouse' ? 80 : 90)) return false;
  if (kind === 'warehouse') return !!shedOf(l);
  if (shedOf(l)) return false;
  if (kind === 'street') return style !== 'suburb' && style !== 'industrial' && !hasLobby(l) && l.floors >= 2;
  return l.floors >= 6 && (style === 'downtown' || style === 'oldtown');
}
/** Which buildings get one. A bigger city has more, spread apart from each other. */
export function pickNightspots(city: City): Spot[] {
  const rng = new Rng((city.seed ^ 0x6b1d5c3) >>> 0), hotels = new Set(hotelsOf(city).map(h => h.lot)), out: Spot[] = [];
  const mid = (l: Lot) => [(l.x0 + l.x1) / 2, (l.z0 + l.z1) / 2], apart = (a: Lot, b: Lot) => Math.hypot(mid(a)[0] - mid(b)[0], mid(a)[1] - mid(b)[1]);
  const each = city.lots.length > 500 ? 3 : 2;
  for (const kind of ['supper', 'warehouse', 'street'] as const) {
    const left = rng.shuffle(city.lots.filter(l => !hotels.has(l.id) && fits(city, l, kind) && !out.some(s => s[0] === l.id))), names = rng.shuffle([...NAMES[kind]]);
    // Warehouses are wanted for other things too: clubs take one in three at most, and never the widest.
    const most = kind === 'warehouse' ? Math.min(each, Math.floor(left.length / 3)) : each;
    if (kind === 'warehouse' && left.length) left.splice(left.indexOf(left.reduce((a, b) => (lotFrame(b).w * lotFrame(b).d > lotFrame(a).w * lotFrame(a).d ? b : a))), 1);
    for (let i = 0; i < most; i++) {
      // Warehouses are all large. Of the others every second one is, supper clubs first. The large ones take the widest floors going.
      const wanted = kind === 'warehouse' || (kind === 'supper' ? i % 2 === 0 : i % 2 === 1);
      const wide = wanted ? left.filter(l => floorArea(l, kind, true) >= LARGE).sort((a, b) => floorArea(b, kind, true) - floorArea(a, kind, true)) : [];
      // A city with no floor wide enough left gets a medium one instead.
      const large = wide.length > 0, order = large ? wide : left;
      let found: Lot | undefined;
      for (const far of [140, 60, 0]) if ((found ??= order.find(l => !out.some(s => s[0] === l.id || apart(city.lots[s[0]], l) < far)))) break;
      if (found) out.push([found.id, kind, names[i], large]);
    }
  }
  return out;
}
/** Marks the buildings, before anything asks where their rooms are. */
export function placeNightspots(city: City, spots: readonly Spot[]) {
  for (const [id, kind, name, large] of spots) { const l = city.lots[id]; if (!l) continue; l.nightspot = kind; l.bigClub = !!large; l.name = name; replan(city, id); }
}
