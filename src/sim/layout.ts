import { highBay, houseOf, keepDockHall, keepLowBay, keepOldBarn, keepPlain, keepSnug, keepWhole, lotFrame, lotOf, onLot, settle, tallOf, type City } from '../world/city';
import { cellarClub, hits, keepClub, levelAt, planOf, replan, washAt } from '../world/interior';
import { FURN } from './data';
import type { Spot } from '../world/nightspots';
import type { Feature } from './features';
import type { Sim, State } from './sim';

/** Buildings that stay as they were before shops, upstairs suites and warehouses came in different sizes. A new game has none. */
/** `whole`: the ones that stay as they were before offices were divided into suites and let to firms. */
/** `plain`: the ones that stay as they were before houses and the tallest penthouses were re-planned. */
/** `snug`: tall penthouses that keep the bedrooms they had before they were given more. */
/** `barns`: barns that stay as they were before they were one open floor, because the player has something in them. */
/** `clubs`: cellars that stay one storey. `unwashed`: those of them with something where the washroom would go. */
/** `low`: body shops that keep the low ceiling, and the floor over it. */
export interface Layout { /** Clubs that are not in cellars, see world/nightspots.ts. */ spots?: Spot[]; /** Body shops given a warehouse, see bodyshops.ts. */ moved?: [number, number][]; low?: number[]; keep: number[]; whole?: number[]; plain?: number[]; snug?: number[]; clubs?: number[]; unwashed?: number[]; barns?: number[] }
export const layout = { fresh: (): Layout => ({ low: [], keep: [], whole: [], plain: [], snug: [], clubs: [], unwashed: [], barns: [] }) } satisfies Feature<Layout>;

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
  // Barns became one open floor. One the player holds, or has left anything in, keeps its old rooms, so nothing of theirs is moved or walled in.
  s.x.layout!.barns ??= (() => {
    const used = numbers(s);
    return city.lots.filter(l => {
      if (!l.barn) return false;
      if (s.biz.some(b => b.faction === 0 && lotOf(b.lot) === l.id) || s.furn.some(f => lotOf(f.lot) === l.id) || s.crates.some(c => onLot(l, c.x, c.z)) || (!!s.at && onLot(l, s.at.x, s.at.z))) return true;
      // Or anything else in the save that points at a room upstairs or below that the open barn does not have.
      const open = planOf(city, l.id).units; keepOldBarn(l); replan(city, l.id);
      const gone = [...planOf(city, l.id).units.keys()].some(id => id >= 1000 && !open.has(id) && used.has(id));
      keepOldBarn(l, false); replan(city, l.id); return gone;
    }).map(l => l.id);
  })();
  for (const id of s.x.layout!.barns) { keepOldBarn(city.lots[id]); replan(city, id); }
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
  // And for cellar clubs, which gained washrooms and balconies: one of the player's, or with anything of theirs about, stays at its depth.
  if (!x.clubs) {
    const lots = new Set<number>(), used = numbers(s);
    for (const b of s.biz) if (b.faction === 0) lots.add(lotOf(b.lot));
    for (const f of s.furn) lots.add(lotOf(f.lot));
    const mine = city.lots.filter(l => {
      const cellar = planOf(city, l.id).levels.find(v => v.n === -1); if (!cellar?.rooms.some(r => r.kind === 'club')) return false;
      return lots.has(l.id) || used.has(cellarClub(l.id)) || s.crates.some(c => onLot(l, c.x, c.z)) || (!!s.at && levelAt(s.at.y) === -1 && onLot(l, s.at.x, s.at.z));
    });
    x.clubs = mine.map(l => l.id);
    // Nothing of theirs is ever walled in.
    x.unwashed = mine.filter(l => {
      const wash = washAt(planOf(city, l.id).levels.find(v => v.n === -1)!.rooms.find(r => r.kind === 'club')!), [ox, oz] = lotFrame(l).at(0, 0), f = lotFrame(l);
      const spot = (px: number, pz: number) => ({ u: (px - ox) * f.rx + (pz - oz) * f.rz, v: (px - ox) * f.nx + (pz - oz) * f.nz });
      const things = [
        ...s.furn.filter(q => q.lot === cellarClub(l.id)).map(q => { const [w, d] = q.rot % 2 ? [FURN[q.kind].d, FURN[q.kind].w] : [FURN[q.kind].w, FURN[q.kind].d]; return { u0: q.u - w / 2, u1: q.u + w / 2, v0: q.v - d / 2, v1: q.v + d / 2 }; }),
        ...[...s.crates.filter(c => levelAt(c.y) === -1 && onLot(l, c.x, c.z)), ...(s.at && levelAt(s.at.y) === -1 && onLot(l, s.at.x, s.at.z) ? [s.at] : [])].map(c => { const q = spot(c.x, c.z); return { u0: q.u - 0.4, u1: q.u + 0.4, v0: q.v - 0.4, v1: q.v + 0.4 }; }),
      ];
      return things.some(t => hits(t, wash));
    }).map(l => l.id);
  }
  for (const id of x.clubs) { keepClub(city.lots[id], !x.unwashed!.includes(id)); replan(city, id); }
  // Body shops moved into warehouse spaces, which take the floor over them: not where the player has anything up there.
  x.low ??= (() => {
    const used = numbers(s), mine = city.lots.filter(l => {
      if (!highBay(l)) return false;
      const now = planOf(city, l.id).units; keepLowBay(l); replan(city, l.id); const before = planOf(city, l.id).units; keepLowBay(l, false); replan(city, l.id);
      return [...before.keys()].some(id => !now.has(id) && used.has(id)) || s.crates.some(c => c.y > 3 && onLot(l, c.x, c.z)) || (!!s.at && s.at.y > 3 && onLot(l, s.at.x, s.at.z));
    });
    return mine.map(l => l.id);
  })();
  for (const id of x.low) { keepLowBay(city.lots[id]); replan(city, id); }
  // The longshoremen's hall, once it has moved into its building.
  const dock = s.x.hall?.lot; if (dock !== undefined && dock >= 0) { keepDockHall(city.lots[dock]); replan(city, dock); }
}
