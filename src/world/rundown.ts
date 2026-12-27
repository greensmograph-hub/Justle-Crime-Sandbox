import { own, type City, type Lot } from './city';
import { unitOf, type Room } from './interior';

/** Share of the buildings in each kind of district that have been let go: windows boarded, webs, stains and dust indoors. */
const SHARE: Partial<Record<City['districts'][number]['kind'], number>> = { projects: 0.8, industrial: 0.7, oldtown: 0.15, rowhouse: 0.15 };
/** Public buildings, landmarks and new builds never are. Goes by the building alone, so spraying or buying does not move it. */
export const rundown = (city: City, l: Lot) => !l.mark && !l.storage && !l.civic && !l.grown && own(l, 51) < (SHARE[city.districts[city.blocks[l.block].district].kind] ?? 0);
/** Whether a room shows it. Whoever takes a room cleans it up, and shops, clubs and penthouses look after themselves. */
export const neglected = (city: City, l: Lot, r: Room, owned: (place: number) => boolean) =>
  rundown(city, l) && !['shop', 'club', 'vault', 'hut', 'penthouse'].includes(r.kind) && !(r.place >= 0 && (owned(r.place) || unitOf(city, r.place)?.kind === 'penthouse'));
