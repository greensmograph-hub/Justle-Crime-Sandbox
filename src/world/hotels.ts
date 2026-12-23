import { Rng } from '../core/rng';
import { hasLobby, lotFrame, type City } from './city';
import { planOf } from './interior';

/** Two apartment buildings with a lobby are hotels. Worked out from the city, so nothing about them is saved. Naming them makes `sim.lotName` and the sign over the door agree. */
export interface Hotel { lot: number; name: string }
const NAMES = 'Meridian,Alcott,Grand Pier,Ambassador,Belvedere,Regent,Carlisle,Lantern'.split(','), APART = 120;
const known = new WeakMap<City, Hotel[]>();
export function hotelsOf(city: City): Hotel[] {
  let list = known.get(city); if (list) return list;
  const rank = { downtown: 2, oldtown: 1, rowhouse: 0, projects: -1, industrial: -2, suburb: -3 }, mid = (id: number) => { const l = city.lots[id]; return [(l.x0 + l.x1) / 2, (l.z0 + l.z1) / 2]; };
  const fit = city.lots.filter(l => !l.grown && hasLobby(l) && !l.biz && planOf(city, l.id).use === 'homes').sort((a, b) => rank[city.districts[city.corners[b.corner].district].kind] - rank[city.districts[city.corners[a.corner].district].kind] || b.floors - a.floors || lotFrame(b).w - lotFrame(a).w || a.id - b.id);
  const first = fit[0], far = fit.find(l => { const [x, z] = mid(l.id), [p, q] = mid(first.id); return Math.hypot(x - p, z - q) > APART; }), names = new Rng(city.seed ^ 0x40e1).shuffle([...NAMES]);
  list = [first, far].filter(l => !!l).map((l, i) => ({ lot: l.id, name: `Hotel ${names[i]}` }));
  for (const h of list) city.lots[h.lot].name = h.name;
  known.set(city, list); return list;
}
/** The room behind the stairs on the ground floor, where deliveries come in. */
export const serviceRoom = (city: City, lot: number) => planOf(city, lot).levels.find(l => l.n === 0)!.rooms.find(r => r.kind === 'staff')!;
