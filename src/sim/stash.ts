import { Rng, dist2 } from '../core/rng';
import { lotFrame, lotOf, lotPoint } from '../world/city';
import { openAt } from './burglary';
import { unitsNear, type Big } from './missions';
import { meetRoom } from './sitdown';
import type { Biz, Result, Sim } from './sim';

/**
 * Where goods for a bigger job change hands when it is not across a counter: a dead drop behind the bins, the trunk of a parked
 * car, a lock-up in a basement, or a shop's back room. Only the back room keeps hours, and a job moves off it, and off a shop's
 * counter, when the shop shuts. src/game/stash.ts puts these in the world.
 */
export type SpotKind = 'drop' | 'car' | 'basement' | 'back';
export interface Spot {
  kind: SpotKind; /** The building it is by or in. */ lot: number; /** The room it is behind the door of, or -1 in the open. */ place: number; x: number; z: number;
  /** The goods have been picked up. */ taken?: boolean;
}
export const STASH = {
  /** A shop has to stay open this many hours from when the job is taken for its counter or back room to be used. */ open: 6,
  /** How far from whoever asks, or from the door it stands in for, each kind is looked for. */ far: { drop: 45, car: 120, basement: 190, back: 160 },
  /** How often each kind of pickup is picked, against the others. */ odds: { drop: 3, car: 3, basement: 3, back: 2 } as Record<SpotKind, number>,
};

/** Whether a shop can be walked into now and for so many hours more. */
export const openFor = (sim: Sim, b: Biz, hours: number) => !sim.offline(b) && (b.faction === 0 || Array.from({ length: hours + 1 }, (_, h) => openAt(sim.kind(b), (sim.state.hour + h) % 24)).every(Boolean));

const door = (sim: Sim, lot: number) => lotPoint(sim.city.lots[lotOf(lot)], 0);
const near = <T extends { x: number; z: number }>(list: T[], at: { x: number; z: number }, far: number) => list.filter(q => dist2(q.x, q.z, at.x, at.z) < far * far).sort((a, b) => dist2(a.x, a.z, at.x, at.z) - dist2(b.x, b.z, at.x, at.z));

/** A dead drop close to a building: beside a bin or a dumpster, or else by the corner of its front. */
export function dropBy(sim: Sim, lot: number, used: Spot[] = []): Spot {
  const at = door(sim, lot), bin = near(sim.city.props.filter(p => (p.kind === 'bin' || p.kind === 'dumpster') && !used.some(u => dist2(u.x, u.z, p.x, p.z) < 4)), at, STASH.far.drop)[0];
  if (bin) return { kind: 'drop', lot: lotOf(lot), place: -1, x: bin.x, z: bin.z };
  const [x, z] = lotFrame(sim.city.lots[lotOf(lot)]).at(0.5, -0.6); return { kind: 'drop', lot: lotOf(lot), place: -1, x, z };
}

/** Somewhere to collect from, not far from `lot`, that the player can get into at this hour. */
export function pickupNear(sim: Sim, lot: number, rng: Rng): Spot {
  const at = door(sim, lot), found: Partial<Record<SpotKind, Spot>> = { drop: dropBy(sim, rng.pick(near(sim.city.lots.filter(l => l.id !== lotOf(lot) && !l.mark && l.id !== sim.city.home).map(l => ({ ...lotPoint(l, 0), id: l.id })), at, 110).slice(0, 8))?.id ?? lot) };
  const cars = near(sim.city.parked, at, STASH.far.car).slice(0, 8), car = cars.length ? rng.pick(cars) : null;
  if (car) found.car = { kind: 'car', lot: sim.city.lots.reduce((a, b) => { const p = lotPoint(a, 0), q = lotPoint(b, 0); return dist2(q.x, q.z, car.x, car.z) < dist2(p.x, p.z, car.x, car.z) ? b : a; }).id, place: -1, x: car.x, z: car.z };
  const cellars = unitsNear(sim, lot, STASH.far.basement, k => k === 'lockup').filter(u => u.level < 0).slice(0, 6);
  if (cellars.length) { const u = rng.pick(cellars); found.basement = { kind: 'basement', lot: lotOf(u.place), place: u.place, ...door(sim, u.place) }; }
  const backs = sim.state.biz.filter(b => b.lot !== lot && b.lot < 1000 && b.faction === -1 && b.status === 'free' && openFor(sim, b, STASH.open) && !['bank', 'home', 'checks'].includes(sim.kind(b)) && dist2(door(sim, b.lot).x, door(sim, b.lot).z, at.x, at.z) < STASH.far.back ** 2 && meetRoom(sim, b.lot)?.kind === 'stock');
  if (backs.length) { const b = rng.pick(backs); found.back = { kind: 'back', lot: b.lot, place: b.lot, ...door(sim, b.lot) }; }
  const kinds = Object.keys(found) as SpotKind[]; return found[rng.weighted<SpotKind>(kinds.map(k => [k, STASH.odds[k]]))]!;
}

export function spotText(sim: Sim, q: Spot): string {
  const at = sim.directions(q.lot);
  return q.kind === 'drop' ? `the dead drop by ${at}` : q.kind === 'car' ? `the trunk of a parked sedan near ${at}` : q.kind === 'basement' ? `a basement lock-up under ${at}` : `the back room of ${at}`;
}

/** Sets up a job that carries parcels: where they are collected, and a dead drop for every address that will not stay open. */
export function setUp(sim: Sim, j: Big) {
  const rng = new Rng(Math.imul(sim.state.seed ^ Math.imul(j.id + 3, 0x9e3779b1), 31) + j.giver), giver = sim.state.people[j.giver];
  j.pick = pickupNear(sim, giver.lot, rng); j.drops = {}; shutOut(sim, j);
}
/** Moves whatever is behind a locked door to somewhere open. Returns what changed, for the player. */
export function shutOut(sim: Sim, j: Big, hours: number = STASH.open): string[] {
  const out: string[] = [];
  if (j.pick?.kind === 'back' && !j.pick.taken) { const b = sim.bizAt(j.pick.lot); if (!b || !openFor(sim, b, hours)) { j.pick = dropBy(sim, j.pick.lot); out.push(`The goods are at ${spotText(sim, j.pick)} now`); } }
  for (const lot of j.stops) {
    if (j.drops?.[lot]) continue; const b = sim.bizAt(lot); if (b && openFor(sim, b, hours)) continue;
    (j.drops ??= {})[lot] = dropBy(sim, lot, Object.values(j.drops)); out.push(`Leave it at ${spotText(sim, j.drops[lot])} instead`);
  }
  return out;
}

/** Whether a job carries parcels, and how many of them the player has on them for it. */
export const carries = (j: Big) => j.kind === 'run' || j.kind === 'fetch';
export const held = (j: Big) => (carries(j) && !j.ready && (!j.pick || j.pick.taken) ? j.stops.length : 0);

export function collect(sim: Sim, j: Big): Result {
  if (!j.pick || j.pick.taken || !sim.state.x.missions.jobs.includes(j)) return { ok: false, text: 'There is nothing here for you.' };
  j.pick.taken = true; sim.state.bag.parcel += j.stops.length; return { ok: true, text: j.stops.length === 1 ? 'You have the parcel.' : `You have all ${j.stops.length} parcels.` };
}
