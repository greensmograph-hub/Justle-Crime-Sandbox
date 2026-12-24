import { dist2 } from '../core/rng';
import { lotOf, lotPoint } from '../world/city';
import { hotelsOf } from '../world/hotels';
import { mainRoom, placeLevel, planOf, wardOffices, type UnitKind } from '../world/interior';
import { tenantOf } from '../world/tenants';
import { fieldOffice } from './feds';
import type { Feature } from './features';
import { numbers } from './layout';
import { isHideout } from './rivals';
import type { Sim } from './sim';

/**
 * Council offices. Whoever holds a ward's seat has an office in the ward, on the ground floor where there is one, and is
 * found there instead of on the pavement. The office goes with the seat, so it stays put when somebody new wins.
 */
export interface Council { /** Place id of each ward's office, by district, or -1. */ offices: number[] }
export const OFFICE = {
  /** What a room is picked by: metres from the middle of the ward, plus this for the kind of room and for each floor up. */
  kinds: { office: 0, studio: 25, flat: 30, loft: 35, warehouse: 60 } as Partial<Record<UnitKind, number>>, stairs: 90, /** Floor space the main room should have. */ space: 14,
};
const of = (sim: Sim) => sim.state.x.council;

export const officeOf = (sim: Sim, district: number) => of(sim)?.offices[district] ?? -1;
/** The ward whose office a place is, or null. Nobody else gets to use one, and it is not for sale. */
export function officeAt(sim: Sim, place: number): number | null { const d = of(sim)?.offices.indexOf(place) ?? -1; return d < 0 || place < 0 ? null : d; }

/** Somewhere that is nobody's already, as near the middle of the ward as can be had. */
function find(sim: Sim, district: number, used: Set<number>): number {
  const { city } = sim, mid = city.districts[district], office = fieldOffice(sim), hotels = new Set(hotelsOf(city).map(h => h.lot));
  let best = -1, least = Infinity;
  for (const l of city.lots) {
    // The first lot's warehouse has a number its own door does not know.
    if (!l.id || l.grown || l.mark || l.civic || l.former || l.slant || l.id === city.home || hotels.has(l.id) || sim.district(l.id) !== district) continue;
    const p = lotPoint(l, 0), off = Math.sqrt(dist2(p.x, p.z, mid.x, mid.z)), plan = planOf(city, l.id);
    for (const u of plan.units.values()) {
      const kind = OFFICE.kinds[u.kind], score = off + (kind ?? 0) + Math.max(0, u.level) * OFFICE.stairs;
      if (kind === undefined || u.level < 0 || score >= least || used.has(u.place) || u.place === office || sim.bizAt(u.place) || isHideout(sim, u.place) || tenantOf(city, u.place) || placeLevel(city, u.place) !== u.level) continue;
      if (!plan.levels.find(k => k.n === u.level)!.openings.some(o => o.type === 'unit' && o.place === u.place)) continue;
      const r = mainRoom(city, u.place); if ((r.u1 - r.u0) * (r.v1 - r.v0) < OFFICE.space) continue;
      best = u.place; least = score;
    }
  }
  return best;
}
/** Every ward gets an office once, saved games included. Nothing the save already points at is taken over. */
function arrive(sim: Sim) {
  const x = of(sim);
  if (x.offices.length < sim.city.districts.length) {
    const used = numbers(sim.state);
    for (let d = x.offices.length; d < sim.city.districts.length; d++) x.offices.push(find(sim, d, used));
  }
  wardOffices.set(sim.city, new Set(x.offices.filter(p => p >= 0)));
}
/** The building an office is in. */
export const officeLot = (sim: Sim, district: number) => { const p = officeOf(sim, district); return p < 0 ? undefined : sim.city.lots[lotOf(p)]; };

export const council = { fresh: (): Council => ({ offices: [] }), ready: arrive } satisfies Feature<Council>;
