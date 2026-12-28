import { WALL, own, shopLevel, type City, type Lot } from './city';
import { DOOR_H, type Level, type Plan } from './interior';

/**
 * Buildings whose upper floors need a fob. The lift will not stop there without one, and the door from the stairs
 * only opens from the floor side. The ground floor and the basement are open to anybody.
 */
export const FOBS = { /** Floors it takes before a building that is not a skyscraper may have readers. */ tall: 9, /** How many of those do. */ share: 0.5, /** How many lock every floor. The others lock the top half. */ whole: 0.5 };

const NICE_DISTRICTS = new Set(['downtown', 'suburb', 'oldtown']);

/** Security on a residential/mixed building's street-side lobby door: key-fobbed in nicer districts, key-locked in some others. */
export function entrySecurity(city: City, l: Lot): 'fob' | 'key' | null {
  if (l.mark || l.civic || l.storage || l.nightspot || l.biz === 'bank' || l.biz === 'home' || shopLevel(l) > 0) return null;
  const dk = city.districts[city.corners[l.corner].district]?.kind;
  const nice = NICE_DISTRICTS.has(dk) || fobFrom(l) !== null;
  if (nice) {
    if (fobFrom(l) !== null || own(l, 73) < 0.65) return 'fob';
    return own(l, 74) < 0.5 ? 'key' : null;
  }
  return own(l, 73) < 0.45 ? 'key' : null;
}

/** Security on a building's back door from the outside (always opens from inside). Most back doors are locked. */
export function backSecurity(city: City, l: Lot): 'fob' | 'key' | null {
  if (l.mark || l.civic || l.storage) return null;
  if (entrySecurity(city, l) === 'fob' || fobFrom(l) !== null) return 'fob';
  return own(l, 75) < 0.8 ? 'key' : null;
}

/** The lowest floor that needs a fob, or null for a building that has no readers. Level 1 is the second floor. */
export function fobFrom(l: Lot): number | null {
  if (l.mark || l.floors < 5 || (!l.crown && (l.floors < FOBS.tall || own(l, 61) >= FOBS.share))) return null;
  return own(l, 62) < FOBS.whole ? 1 : Math.ceil(l.floors / 2);
}
/** Whether this floor is behind the readers. A business upstairs is open to its customers. */
export function fobFloor(l: Lot, n: number): boolean {
  const from = fobFrom(l); return from !== null && n >= from && n < l.floors && !(l.biz && n === shopLevel(l)) && !(l.nightspot === 'supper' && n === l.floors - 3);
}

/**
 * Puts double doors across the way from the stairs on every floor that needs a fob. They are as wide as the way was:
 * the wall between the flights stands right behind the middle of it, so anything narrower could not be walked through.
 */
export function fitReaders(p: Plan) {
  for (const level of p.levels) {
    if (!fobFloor(p.lot, level.n)) continue;
    const o = level.openings.find(q => !q.type && q.along === 'u' && q.w > 2 && level.rooms.some(r => r.kind === 'stairs' && q.u > r.u0 && q.u < r.u1 && Math.abs(q.v - r.v0) < 0.2));
    if (o) Object.assign(o, { type: 'stair', h: DOOR_H });
  }
}

/** Where the caretaker's key cabinet hangs, with a spare fob in it: on a back wall in the basement, or by the stairs where there is none. */
export function fobCabinet(p: Plan): { level: Level; u: number; v: number } | null {
  if (fobFrom(p.lot) === null) return null;
  const under = p.levels.find(v => v.n === -1), level = under ?? p.levels.find(v => v.n === 0)!;
  const r = level.rooms.find(q => q.kind === 'boiler') ?? level.rooms.find(q => q.kind === 'corridor');
  return r ? { level, u: r.u1 - WALL - 0.3, v: r.v1 - 0.04 } : null;
}
