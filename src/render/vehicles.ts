import { BIKE_META } from './bikeData';
import { BICYCLE } from './bicycleData';
import { META, type Kind } from './carData';

/** Every vehicle's measurements: the cars from build-cars.py and the motorcycles from build-bikes.py. */
export interface Vehicle extends Kind { /** A motorcycle's side stand. */ stand?: [number, number, number] | null; /** Where a rider sits: how high, and how far back of the middle. */ seat?: [number, number] }
export const KIND: Record<string, Vehicle> = { ...META.kinds };
// Motorcycle skins go on the end of the car skins.
for (const [name, k] of Object.entries(BIKE_META.kinds)) KIND[name] = { ...(k as unknown as Vehicle), skins: k.skins.map(s => s + META.layers.length) };
/** The bicycles: three grades of one model, drawn by bicycles.ts and not with the cars, so they need no skin. */
export const PEDALED = ['oldbike', 'citybike', 'racebike'] as const;
export const isPedaled = (kind: string) => (PEDALED as readonly string[]).includes(kind);
for (const name of PEDALED) KIND[name] = { ...KIND.roadster, stand: null, skins: [0], len: BICYCLE.len, wide: 0.5, tall: BICYCLE.tall, front: BICYCLE.front, back: BICYCLE.back, r: BICYCLE.r, thick: 0.05, rear: BICYCLE.len / 2, parts: [], seat: [BICYCLE.saddle[0] - 0.02, BICYCLE.saddle[1]] };
export const isBike = (kind: string) => Object.prototype.hasOwnProperty.call(BIKE_META.kinds, kind) || isPedaled(kind);
