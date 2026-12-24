import { isBike, KIND } from './vehicles';
import type { Car } from '../game/traffic';
import type { Body } from './people';
import { BICYCLE } from './bicycleData';
import { isPedaled } from './vehicles';

/** A car draws no driver, but whoever is on a motorcycle is out in the open: the player, or a grown passer-by in traffic. */
const seats = new WeakMap<Car, { you: boolean; body: Body }>();
export function riders(cars: readonly Car[], driving: Car | null, you: Partial<Body>, eye: { x: number; z: number }, out: Body[], /** How far round a bicycle's pedals are. */ crank: (c: Car) => number = () => 0) {
  for (const c of cars) {
    const own = c === driving;
    if (!isBike(c.kind) || c.down || (!own && (c.mode !== 'traffic' || c.knocked || (c.x - eye.x) ** 2 + (c.z - eye.z) ** 2 > 110 * 110))) continue;
    let s = seats.get(c);
    if (!s || s.you !== own) seats.set(c, s = { you: own, body: { x: 0, y: 0, z: 0, yaw: 0, look: own ? 4 : 1009 + c.color * 977, kind: own ? 'guard' : 'civ', walk: 0, swing: 0, down: 0 } });
    const [seat, back] = KIND[c.kind].seat!, legs = isPedaled(c.kind);
    out.push(Object.assign(s.body, own ? you : null, { x: c.x + Math.sin(c.yaw) * back, y: c.y + (legs ? (c.air ?? 0) - BICYCLE.axle + BICYCLE.r : 0), z: c.z + Math.cos(c.yaw) * back, yaw: c.yaw, seat, astride: c.roll, pedal: legs ? crank(c) : undefined }));
  }
}
