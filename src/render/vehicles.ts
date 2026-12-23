import { BIKE_META } from './bikeData';
import { META, type Kind } from './carData';

/** Every vehicle's measurements: the cars from build-cars.py and the motorcycles from build-bikes.py. */
export interface Vehicle extends Kind { /** A motorcycle's side stand. */ stand?: [number, number, number] | null; /** Where a rider sits: how high, and how far back of the middle. */ seat?: [number, number] }
export const KIND: Record<string, Vehicle> = { ...META.kinds };
// Motorcycle skins go on the end of the car skins.
for (const [name, k] of Object.entries(BIKE_META.kinds)) KIND[name] = { ...(k as unknown as Vehicle), skins: k.skins.map(s => s + META.layers.length) };
export const isBike = (kind: string) => Object.prototype.hasOwnProperty.call(BIKE_META.kinds, kind);
