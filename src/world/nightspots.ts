import { Rng } from '../core/rng';
import { PASSAGE, WALL, hasLobby, lotFrame, shedOf, type City, type Lot } from './city';
import { styleOf } from './facade';
import { hotelsOf } from './hotels';
import { replan } from './interior';

/**
 * Clubs that are not in a cellar: one on the ground floor of a building in a part of town with shops, one in an industrial
 * warehouse, and a supper club high up in a tall building in a good part of town. They are picked when a game is made and
 * the list is part of the save, so a city from before them stays exactly as it was.
 */
export type Nightspot = 'street' | 'warehouse' | 'supper';
export type Spot = [lot: number, kind: Nightspot, name: string];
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
  const w = lotFrame(l).w, style = styleOf(city, l);
  if (kind === 'warehouse') return !!shedOf(l) && w - WALL - PASSAGE >= 9;
  if (shedOf(l)) return false;
  if (kind === 'street') return style !== 'suburb' && style !== 'industrial' && !hasLobby(l) && l.floors >= 2 && w - WALL - PASSAGE >= 7;
  return l.floors >= 6 && w - 2 * WALL >= 11 && (style === 'downtown' || style === 'oldtown');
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
    // Supper clubs want height, and the crown of a skyscraper most of all.
    if (kind === 'supper') left.sort((a, b) => Number(!!b.crown) - Number(!!a.crown) || b.floors - a.floors);
    for (const far of [140, 60, 0]) for (const l of left) {
      if (out.filter(s => s[1] === kind).length >= most) break;
      if (out.some(s => s[0] === l.id || apart(city.lots[s[0]], l) < far)) continue;
      out.push([l.id, kind, names[out.filter(s => s[1] === kind).length]]);
    }
  }
  return out;
}
/** Marks the buildings, before anything asks where their rooms are. */
export function placeNightspots(city: City, spots: readonly Spot[]) {
  for (const [id, kind, name] of spots) { const l = city.lots[id]; if (!l) continue; l.nightspot = kind; l.name = name; replan(city, id); }
}
