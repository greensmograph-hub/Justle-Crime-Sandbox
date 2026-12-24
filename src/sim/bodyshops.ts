import { readdress } from '../world/address';
import { isWorks, keepWorks, lotHeight, lotOf, lotPoint, makeShed, onLot, type City, type Lot } from '../world/city';
import { numbers } from './layout';
import type { State } from './sim';

/**
 * Body shops and chop shops belong in warehouses, not under somebody's flat. When a city is made, or a save from before
 * this is first loaded, each one gets a warehouse building to itself. A shop already in the industrial part of town or
 * by the docks keeps its building. Any other trades places with an empty industrial building: everything that knows the
 * shop knows it by its number, so its owner, stock, jobs and cars' records all go with it.
 *
 * A shop the player has anything to do with is left alone. The moves are part of the save.
 */
export type Move = [shop: number, site: number];
/** The least frontage and depth worth calling a warehouse. */
const WIDE = 11, DEEP = 11;

const inIndustry = (city: City, l: Lot) => { const b = city.blocks[l.block]; return b.kind === 'dock' || city.districts[b.district].kind === 'industrial'; };
const roomy = (l: Lot) => (l.face < 2 ? l.x1 - l.x0 : l.z1 - l.z0) >= WIDE && (l.face < 2 ? l.z1 - l.z0 : l.x1 - l.x0) >= DEEP;
/** The county's shops stand on their own by the road, and its barns are for farms. Neither is part of this. */
const inTown = (city: City, l: Lot) => !city.corners[l.corner].roads;
const plain = (city: City, l: Lot) => !!l.id && l.id !== city.home && !l.slant && !l.mark && !l.civic && !l.former && !l.yard && !l.grown && !l.crown;

/** Buildings a save holds the player to: theirs, or with something of theirs in or about them. */
function tied(city: City, s: State): Set<number> {
  // The league tables are takings, not places.
  const { ranks: _, ...x } = (s.x ?? {}) as Partial<State['x']> & { ranks?: unknown }, l = x.layout, out = new Set<number>();
  for (const b of s.biz) if (b.faction === 0) out.add(lotOf(b.lot));
  for (const q of [...s.furn, ...s.orders]) out.add(lotOf(q.lot));
  for (const p of s.people) if (p.crew && p.post >= 0) out.add(lotOf(p.post));
  // Rooms upstairs and down have numbers of their own, so anything that points at one tells.
  for (const n of numbers([x, s.biz.map(b => b.lot), s.people.map(p => p.lot), s.jobs])) if (n >= 1000 && n < 80000) out.add(lotOf(n));
  for (const id of [...(l?.keep ?? []), ...(l?.whole ?? []), ...(l?.plain ?? []), ...(l?.snug ?? []), ...(l?.clubs ?? []), ...(l?.low ?? []), x.hall?.lot ?? -1]) out.add(id);
  for (const q of city.lots) {
    if (s.crates.some(c => onLot(q, c.x, c.z)) || (s.at && onLot(q, s.at.x, s.at.z))) out.add(q.id);
    // A hot car left at a shop's door is off the street only while the shop is there.
    if (s.car?.hot && (q.biz === 'garage' || q.biz === 'chop')) { const at = lotPoint(q, 0); if (Math.hypot(at.x - s.car.x, at.z - s.car.z) < 14) out.add(q.id); }
  }
  return out;
}

/** Which shops go where. `s` is a save from before this, or nothing for a new city. */
export function pickMoves(city: City, s?: State): Move[] {
  const mine = s ? tied(city, s) : new Set<number>(), shops = city.lots.filter(l => (l.biz === 'garage' || l.biz === 'chop') && inTown(city, l) && !l.slant && !l.mark && !l.civic && !l.former && !mine.has(l.id));
  const stays = (l: Lot) => inIndustry(city, l) && roomy(l), moves: Move[] = shops.filter(stays).map(l => [l.id, l.id]);
  const free = city.lots.filter(l => !l.biz && inTown(city, l) && plain(city, l) && inIndustry(city, l) && roomy(l) && !mine.has(l.id));
  for (const l of shops.filter(q => !stays(q))) {
    const from = lotPoint(l, 0), far = (q: Lot) => { const p = lotPoint(q, 0); return Math.hypot(p.x - from.x, p.z - from.z) - (q.corner === l.corner ? 1000 : 0); };
    const best = free.reduce<Lot | undefined>((a, b) => (!a || far(b) < far(a) ? b : a), undefined);
    if (best) { free.splice(free.indexOf(best), 1); moves.push([l.id, best.id]); }
    // A map with no industry to spare: the building it is in becomes the warehouse.
    else moves.push([l.id, l.id]);
  }
  return moves;
}

/** What goes with a building rather than with the business in it. */
const BUILDING = ['block', 'x0', 'z0', 'x1', 'z1', 'face', 'floors', 'style', 'tint', 'corner', 'yard', 'crown'] as const;

/** Call on a new or regenerated city before anything asks where a room is. */
export function moveShops(city: City, moves: readonly Move[]) {
  for (const [shop, site] of moves) {
    const a = city.lots[shop], b = city.lots[site]; if (!a || !b || isWorks(a)) continue;
    if (a !== b) {
      const swap = (k: (typeof BUILDING)[number]) => { const v = a[k]; (a as unknown as Record<string, unknown>)[k] = b[k]; (b as unknown as Record<string, unknown>)[k] = v; };
      BUILDING.forEach(swap); makeShed(b, inIndustry(city, b));
    }
    // Two floors, so the hall has its height and there is no more building than the shop.
    a.floors = 2; keepWorks(a);
    for (const q of city.billboards) if (onLot(a, q.x, q.z) && q.y > 5) q.y = lotHeight(a) + 1.1;
  }
  readdress(city);
}
