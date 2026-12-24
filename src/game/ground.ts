import type { Surface } from '../audio';
import { blockAt, groundHeight, isStation } from '../world/city';
import type { RoomKind } from '../world/interior';
import { stationGround } from '../world/precinct';
import type { Game } from './game';

const HARD = new Set<RoomKind>(['boiler', 'electrical', 'warehouse', 'stock', 'lockup', 'stairs', 'staff', 'hut', 'turbine', 'lighthouse']), TILED = new Set<RoomKind>(['kitchen', 'bath', 'lobby', 'passage', 'club', 'laundry', 'breakroom', 'vault', 'penthouse', 'nave']);
/** What somebody is walking on, for footsteps. */
export function surfaceAt(g: Game, p: { x: number; y: number; z: number }): Surface {
  const r = g.roomAt(p.x, p.z, p.y);
  if (r) return HARD.has(r.kind) ? 'concrete' : TILED.has(r.kind) || (r.kind === 'shop' && !['home', 'bar'].includes(g.city.lots[r.building].biz!)) ? 'tile' : 'wood';
  if (p.y > 1) return 'concrete';
  const b = blockAt(g.city, p.x, p.z); if (!b) return groundHeight(g.city, p.x, p.z) ? 'concrete' : 'asphalt';
  const inner = p.x > b.x0 + 2.5 && p.x < b.x1 - 2.5 && p.z > b.z0 + 2.5 && p.z < b.z1 - 2.5;
  // The station house's cars stand on tarmac, in the Memorial park as anywhere.
  const tarmac = g.city.lots.some(l => { if (!isStation(l)) return false; const q = stationGround(l); return p.x > q.x0 && p.x < q.x1 && p.z > q.z0 && p.z < q.z1; });
  return tarmac ? 'asphalt' : (inner && b.kind === 'park') || b.kind === 'field' || b.kind === 'wood' || b.kind === 'lake' ? 'grass' : inner && b.kind === 'lot' ? 'asphalt' : 'concrete';
}
