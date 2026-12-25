import type { CarKind } from '../game/carPhysics';
import { lotFrame, lotOf, type City } from '../world/city';
import { placeY } from '../world/interior';
import { FURN } from '../sim/data';
import type { Furn } from '../sim/sim';
import { STORE, type Stored } from '../sim/carstore';
import type { Harm } from '../sim/damage';
import type { Tune } from '../sim/tune';
import { KIND } from './vehicles';

/** A car standing indoors, drawn with the other cars. `whole` it has all four wheels, `jacked` one is off, `bare` none are on, and `stripped` has lost its doors and lids too. */
export interface IndoorCar { x: number; y: number; z: number; yaw: number; kind: CarKind; color: number; size: number; stage: 'whole' | 'jacked' | 'bare' | 'stripped'; /** The work done to it, and its dents. */ tune?: Tune; harm?: Harm }
/** What turns up in a body shop. */
export const SHOP_CARS: CarKind[] = ['sedan', 'hatch', 'coupe', 'wagon', 'pickup', 'offroad', 'vintage', 'cruiser'];
/** How much to shrink a car so that it is no longer than `len` and no wider than `wide`. */
export const fitCar = (kind: CarKind, len: number, wide = 2.2) => Math.min(1, len / KIND[kind].len, wide / KIND[kind].wide);

/** The car on each of the player's lifts that is stripping one. It comes apart as the job goes. */
export function liftCars(city: City, list: readonly Furn[]): IndoorCar[] {
  const out: IndoorCar[] = [];
  for (const f of list) {
    if (f.kind !== 'lift' || !f.left) continue;
    const fr = lotFrame(city.lots[lotOf(f.lot)]), along = [0, 1];
    for (let i = 0; i < f.rot; i++) [along[0], along[1]] = [-along[1], along[0]];
    const [x, z] = fr.at(f.u, f.v), [ax, az] = fr.at(f.u + along[0], f.v + along[1]), done = 1 - f.left / FURN.lift.recipe!.hours, kind = SHOP_CARS[f.id % SHOP_CARS.length];
    out.push({ x, y: placeY(city, f.lot) + 0.32, z, yaw: Math.atan2(x - ax, z - az), kind, color: f.id, size: fitCar(kind, 3.6, 1.6), stage: done < 0.35 ? 'whole' : done < 0.6 ? 'bare' : 'stripped' });
  }
  return out;
}

/** The cars the player has put away, each nose to the street. */
export function storedCars(city: City, list: readonly Stored[]): IndoorCar[] {
  return list.map(c => {
    const fr = lotFrame(city.lots[lotOf(c.place)]), [x, z] = fr.at(c.u, c.v), [ax, az] = fr.at(c.u, c.v - 1);
    return { x, y: placeY(city, c.place), z, yaw: Math.atan2(x - ax, z - az), kind: c.kind, color: c.color, size: fitCar(c.kind, STORE.len, STORE.wide), stage: 'whole', tune: c.tune, harm: c.harm };
  });
}
