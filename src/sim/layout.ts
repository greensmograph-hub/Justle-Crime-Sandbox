import { houseOf, keepPlain, keepSnug, keepWhole, lotOf, onLot, settle, tallOf, type City } from '../world/city';
import { planOf, replan } from '../world/interior';
import type { Feature } from './features';
import type { Sim, State } from './sim';

/** Buildings that stay as they were before shops, upstairs suites and warehouses came in different sizes. A new game has none. */
/** `whole`: the ones that stay as they were before offices were divided into suites and let to firms. */
/** `plain`: the ones that stay as they were before houses and the tallest penthouses were re-planned. */
/** `snug`: tall penthouses that keep the bedrooms they had before they were given more. */
export interface Layout { keep: number[]; whole?: number[]; plain?: number[]; snug?: number[] }
export const layout = { fresh: (): Layout => ({ keep: [], whole: [], plain: [], snug: [] }) } satisfies Feature<Layout>;

/** Every whole number anywhere in a save, as a value or a key. Looks and seeds are numbers too, but never places. */
export function numbers(v: unknown, out = new Set<number>()): Set<number> {
  if (typeof v === 'number') { if (Number.isInteger(v)) out.add(v); }
  else if (Array.isArray(v)) for (const q of v) numbers(q, out);
  else if (v && typeof v === 'object') for (const [k, q] of Object.entries(v)) if (k !== 'look' && k !== 'seed' && k !== 'rng') { if (/^\d+$/.test(k)) out.add(+k); numbers(q, out); }
  return out;
}
/**
 * Call on a loaded save before anything asks where a room is. A save from before sizes differed keeps the old rooms wherever the
 * player owns or left something, and wherever anything in the save points at a room that would be gone. The list is then part of the save.
 */
export function settleOld(city: City, s: State) {
  let keep = (s.x as Partial<Sim['state']['x']> | undefined)?.layout?.keep;
  if (!keep) {
    const lots = new Set<number>(), used = numbers(s);
    for (const b of s.biz) if (b.faction === 0) lots.add(lotOf(b.lot));
    for (const f of s.furn) lots.add(lotOf(f.lot));
    for (const l of city.lots) if (s.crates.some(c => onLot(l, c.x, c.z)) || [...planOf(city, l.id).gone.keys()].some(id => used.has(id))) lots.add(l.id);
    keep = [...lots].sort((a, b) => a - b); (s.x ??= {} as State['x']).layout = { keep };
  }
  for (const id of keep) { settle(city.lots[id]); replan(city, id); }
  // The same for offices, over every unit there is: any number in the save that could be a room in a building keeps it whole.
  const x = s.x.layout!;
  if (!x.whole) {
    const lots = new Set<number>(), used = numbers(s);
    for (const b of s.biz) if (b.faction === 0) lots.add(lotOf(b.lot));
    for (const f of s.furn) lots.add(lotOf(f.lot));
    for (const l of city.lots) { const p = planOf(city, l.id); if (s.crates.some(c => onLot(l, c.x, c.z)) || [...p.units.keys(), ...p.gone.keys()].some(id => used.has(id))) lots.add(l.id); }
    x.whole = [...lots].sort((a, b) => a - b);
  }
  for (const id of x.whole) { keepWhole(city.lots[id]); replan(city, id); }
  // And for houses and tall penthouses, which changed shape whole: anything of the player's keeps the old rooms, furniture and all.
  if (!x.plain) {
    const lots = new Set<number>(), used = numbers(s);
    for (const b of s.biz) if (b.faction === 0) lots.add(lotOf(b.lot));
    for (const f of s.furn) lots.add(lotOf(f.lot));
    x.plain = city.lots.filter(l => {
      if (!houseOf(l) && !tallOf(l)) return false;
      const ids = (p: ReturnType<typeof planOf>) => [...p.units.keys(), ...p.gone.keys()], now = planOf(city, l.id);
      if (!houseOf(l) && ![...now.units.values()].some(u => u.grade)) return false;
      if (lots.has(l.id) || s.crates.some(c => onLot(l, c.x, c.z))) return true;
      // Small numbers are everywhere in a save, so only the ids that could not be a count or a building tell.
      const after = ids(now); keepPlain(l); replan(city, l.id); const before = ids(planOf(city, l.id)); keepPlain(l, false); replan(city, l.id);
      return [...after, ...before].some(id => id >= 1000 && used.has(id));
    }).map(l => l.id);
  }
  for (const id of x.plain) { keepPlain(city.lots[id]); replan(city, id); }
  // Tall penthouses only gained bedrooms, so every number stays good: just the ones with the player's things in them keep their walls.
  x.snug ??= city.lots.filter(l => tallOf(l) && (s.biz.some(b => b.faction === 0 && lotOf(b.lot) === l.id) || s.furn.some(f => lotOf(f.lot) === l.id) || s.crates.some(c => onLot(l, c.x, c.z)))).map(l => l.id);
  for (const id of x.snug) { keepSnug(city.lots[id]); replan(city, id); }
}
