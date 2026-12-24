import { fobFloor, fobFrom } from '../world/fobs';
import { levelAt, planOf } from '../world/interior';
import { lotOf, onLot } from '../world/city';
import { money } from '../core/money';
import type { Feature } from './features';
import { officeAt } from './council';
import { fieldOffice } from './feds';
import { hangoutAt } from './hangouts';
import { roomAt } from './hall';
import { tipped } from './missions';
import { callAt } from './pests';
import { lairAt } from './rivals';
import type { Result, Sim } from './sim';

const ok = (text: string): Result => ({ ok: true, text }), no = (text: string): Result => ({ ok: false, text });

/** The fobs the player has come by, by building. Living or owning in a building, or holding keys to a home there, does as well. */
export interface Fobs { have: number[] }
export const fobs = { fresh: (): Fobs => ({ have: [] }) } satisfies Feature<Fobs>;

export function hasFob(sim: Sim, lot: number): boolean {
  const s = sim.state, here = (place: number) => lotOf(place) === lot;
  return s.x.fobs.have.includes(lot) || s.biz.some(b => b.faction === 0 && here(b.lot)) || Object.keys(s.x.lease.places).some(k => here(+k)) || s.x.street.loot.some(t => t.place !== undefined && here(t.place));
}

/**
 * Whether the player gets onto a floor: it has no reader, they have the fob, they have things there, or somebody
 * or something is expecting them.
 */
export function floorOpen(sim: Sim, lot: number, n: number): boolean {
  const l = sim.city.lots[lot]; if (!fobFloor(l, n) || hasFob(sim, lot)) return true;
  const s = sim.state;
  if (s.furn.some(f => lotOf(f.lot) === lot && planOf(sim.city, lot).units.get(f.lot)?.level === n) || s.crates.some(c => onLot(l, c.x, c.z) && levelAt(c.y) === n)) return true;
  return [...planOf(sim.city, lot).units.values()].some(({ place, level }) => level === n && (roomAt(sim, place) !== null || officeAt(sim, place) !== null || hangoutAt(sim, place) !== null
    || !!callAt(sim, place)?.taken || !!lairAt(sim, place)?.found || place === fieldOffice(sim) || s.x.missions.party?.place === place || tipped(sim, place)));
}

/** What the caretaker wants for a fob, in cash. */
export const fobPrice = (sim: Sim, lot: number) => Math.round((300 + 20 * sim.city.lots[lot].floors) / 10) * 10;
export function giveFob(sim: Sim, lot: number) { const { have } = sim.state.x.fobs; if (!have.includes(lot)) have.push(lot); }
export function buyFob(sim: Sim, lot: number): Result {
  if (fobFrom(sim.city.lots[lot]) === null || hasFob(sim, lot)) return no('You have no use for one.');
  const price = fobPrice(sim, lot); if (sim.state.dirty < price) return no(`The caretaker wants ${money(price)} in cash.`);
  sim.state.dirty -= price; giveFob(sim, lot); return ok(`${money(price)} to the caretaker. You have a fob for ${sim.lotName(lot)}`);
}
