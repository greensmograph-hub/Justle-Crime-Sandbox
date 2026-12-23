import type { City } from './city';

/** The timetable of the one train on the elevated line, shared by its picture and its sound. It runs back and forth and stops at the station. */
export const TRAIN = { cars: 4, long: 13.4 };
const V = 15, BRAKE = 50, WAIT = 7, SLOW = (2 * BRAKE) / V;
/** Where the grid of streets starts and ends along the line. */
export const axisEnds = (c: City): [number, number] => { const a = c.rail.axis === 'z' ? c.roadZ : c.roadX; return [a[0], a[a.length - 1]]; };
/** Distance from the station, t seconds after leaving the far end. */
function run(t: number, near: number) {
  const cruise = (near - BRAKE) / V;
  if (t < cruise) return -near + V * t;
  t -= cruise; if (t < SLOW) return -((SLOW - t) ** 2) * (V / (2 * SLOW));
  t -= SLOW + WAIT; if (t < 0) return 0;
  return t < SLOW ? t * t * (V / (2 * SLOW)) : BRAKE + (t - SLOW) * V;
}
/** How far along the line the middle of the train is, at a time in seconds. */
export function trainAt(city: City, seconds: number): number {
  const r = city.rail, [lo, hi] = axisEnds(city), before = r.station - lo + 150, after = hi + 150 - r.station, trip = (before + after - 2 * BRAKE) / V + 2 * SLOW + WAIT + 12;
  const t = seconds % (2 * trip), back = t >= trip, d = run(back ? t - trip : t, back ? after : before);
  return r.station + (back ? -d : d);
}
