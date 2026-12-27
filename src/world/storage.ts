import { lotFrame, type City, type Lot } from './city';

/**
 * The self-storage building. One plain building in the city of a new game is turned into it, after the city is made, so
 * nothing else about the city moves. Games saved before there was one are left as they were.
 */
export const STORAGE_NAME = 'Padlock Self Storage';
/** The least a building must measure to have a corridor of units on each floor. */
const WIDE = 11.5, DEEP = 12;

export function placeStorage(city: City): Lot | null {
  const plain = city.lots.filter(l => !l.biz && !l.slant && !l.mark && !l.civic && !l.former && !l.grown && !l.barn && !l.yard && !l.crown && l.id !== city.home
    && city.blocks[l.block].kind === 'built' && !city.corners[l.corner].roads && lotFrame(l).w >= WIDE && lotFrame(l).d >= DEEP);
  const kindOf = (l: Lot) => city.districts[city.blocks[l.block].district].kind, rank = (l: Lot) => (l.floors === 3 ? 0 : l.floors === 4 ? 1 : l.floors === 2 ? 3 : 4) + (kindOf(l) === 'industrial' ? 0 : kindOf(l) === 'downtown' ? 2 : 1) * 0.5;
  const l = plain.sort((a, b) => rank(a) - rank(b) || Math.abs(lotFrame(a).w - 15) - Math.abs(lotFrame(b).w - 15) || a.id - b.id)[0];
  if (!l) return null;
  l.storage = true; l.floors = Math.min(4, Math.max(3, l.floors)); l.name = STORAGE_NAME;
  return l;
}
export const storageLot = (city: City): Lot | undefined => city.lots.find(l => l.storage);
