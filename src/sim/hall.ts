import { money } from '../core/money';
import { Rng, dist2 } from '../core/rng';
import { isSettled, keepDockHall, lotFrame, lotOf, lotPoint, onLot, type Lot } from '../world/city';
import { hotelsOf } from '../world/hotels';
import { mainRoom, planOf, replan, type UnitKind } from '../world/interior';
import { landingOf, VIAS, type Via } from '../world/landings';
import { ITEMS, SMUGGLING, type Item } from './data';
import type { Feature } from './features';
import { officeAt } from './council';
import { dealt, fieldOffice } from './feds';
import { hangoutAt } from './hangouts';
import { numbers } from './layout';
import { contraband } from './laws';
import { apart, newcomer, unitsNear } from './missions';
import { lairAt, stashAt } from './rivals';
import type { Person, Result, Sim } from './sim';
import { contact, have, spendFrom, type Source } from './smuggling';
import { noteSold, OWN } from './tally';

/**
 * The longshoremen's hall, after City of Gangsters: a dock union that sells nothing but the odd crate (see rare.ts), deals with nobody it has not been
 * introduced to, and buys only the best, by the barrel. The dockmaster does business in there too, and the station master
 * has a freight office of their own, so nobody has to be looked for in the street.
 */
export interface Hall {
  /** The two rooms, by place id: the hall by the pier and the freight office by the station. */ rooms: Record<Via, number>;
  /** The building that is all the hall's, or -1 where none would do and the hall is a room in somebody else's. */ lot: number;
  /** Who buys for the union, by person id, and whether somebody has introduced the player. */ who: number; vouched: boolean;
  /** Barrels there is room for right now. */ room: number;
}
export const HALL = {
  /** Only the best, and all of it to be drunk or smoked. */ takes: ['whisky', 'topshelf', 'cigars', 'jars'] as Item[],
  pays: 1.3, /** Barrels they take at most, and how many are empty again each morning. */ room: 4, drinks: 1,
  /** Shopkeepers near the hall who know the buyer. */ friends: 4,
  /** What the rooms are picked from: how far to look, floor space it should have, and metres that one flight of stairs counts for. */
  /** The building the hall takes over: how far from the pier it may be, and the narrowest and the widest that counts. */
  site: { far: 170, narrow: 12, wide: 24, floors: 4 },
  sea: { kinds: ['warehouse'] as UnitKind[], space: 45 }, rail: { kinds: ['warehouse', 'office'] as UnitKind[], space: 25 }, far: 160, stairs: 40,
};
export const ROOMS: Record<Via, string> = { sea: "Longshoremen's hall", rail: 'Freight office' };
const ok = (text: string): Result => ({ ok: true, text }), no = (text: string): Result => ({ ok: false, text });
const of = (sim: Sim) => sim.state.x.hall;

// ---------- the rooms ----------
export const roomFor = (sim: Sim, via: Via) => of(sim).rooms[via];
/** Which of the two rooms a place is, if any. Both are open day and night, and neither is for sale. */
export const roomAt = (sim: Sim, place: number): Via | null => VIAS.find(v => of(sim)?.rooms[v] === place) ?? null;
/** Close to where the goods come in, on the ground floor if there is one, and with room for a few people. Never a place that is anybody's already. */
function find(sim: Sim, via: Via): number {
  const { contact: q } = landingOf(sim.city, via), { kinds, space } = HALL[via], door = (lot: number) => lotPoint(sim.city.lots[lotOf(lot)], 0);
  const near = sim.city.lots.filter(l => !l.grown).reduce((a, b) => { const p = door(a.id), o = door(b.id); return dist2(o.x, o.z, q.x, q.z) < dist2(p.x, p.z, q.x, q.z) ? b : a; }).id;
  for (const far of [HALL.far, 1e4]) for (const least of [space, 0]) {
    const all = unitsNear(sim, near, far, k => kinds.includes(k as UnitKind)).filter(u => u.level >= 0 && roomAt(sim, u.place) === null).map(u => { const r = mainRoom(sim.city, u.place), p = door(u.place); return { place: u.place, size: (r.u1 - r.u0) * (r.v1 - r.v0), off: Math.sqrt(dist2(p.x, p.z, q.x, q.z)) + u.level * HALL.stairs }; }).filter(u => u.size >= least);
    if (all.length) return all.reduce((a, b) => (b.off < a.off ? b : a)).place;
  }
  return -1;
}

/**
 * A building near the pier for the hall to take over whole: as wide as there is, two floors or more so the roof is high, and then
 * the closest. Never one with a shop or a house in it, or anything of anybody's: the player's, another feature's, or the save's.
 */
function siteFor(sim: Sim): number {
  const { city, state: s } = sim, q = landingOf(city, 'sea').contact, { far, narrow, wide, floors } = HALL.site, { ranks: _, ...x } = s.x, used = numbers({ ...s, x }), hotels = new Set(hotelsOf(city).map(h => h.lot)), office = fieldOffice(sim);
  const taken = new Set([...s.biz.filter(b => b.faction === 0).map(b => lotOf(b.lot)), ...s.furn.map(f => lotOf(f.lot))]);
  const off = (l: Lot) => { const p = lotPoint(l, 0); return Math.sqrt(dist2(p.x, p.z, q.x, q.z)); };
  const fit = city.lots.filter(l => {
    if (!l.id || l.id === city.home || l.storage || l.biz || l.slant || l.mark || l.civic || l.former || l.yard || l.grown || l.nightspot || isSettled(l) || hotels.has(l.id) || taken.has(l.id)) return false;
    if (l.floors > floors || lotFrame(l).w < narrow || off(l) >= far) return false;
    if (s.crates.some(c => onLot(l, c.x, c.z)) || (s.at && onLot(l, s.at.x, s.at.z))) return false;
    const plan = planOf(city, l.id);
    return ![...plan.units.values()].some(u => u.kind === 'penthouse' || u.place === office || lairAt(sim, u.place) || hangoutAt(sim, u.place) !== null || stashAt(sim, u.place) || officeAt(sim, u.place) !== null || (u.place >= 1000 && used.has(u.place)));
  });
  const score = (l: Lot) => (l.floors > 1 ? 1000 : 0) + Math.min(wide, lotFrame(l).w) * 20 - off(l);
  return fit.length ? fit.reduce((a, b) => (score(b) > score(a) ? b : a)).id : -1;
}
/** Gives the hall its building. A save from before it had one moves there with everything the player has done with the hall. */
function moveIn(sim: Sim) {
  const x = of(sim), lot = x.lot < 0 ? siteFor(sim) : -1; if (lot < 0) return;
  x.lot = x.rooms.sea = lot; keepDockHall(sim.city.lots[lot]); replan(sim.city, lot); if (x.who >= 0) buyer(sim).lot = lot;
}

// ---------- the buyer ----------
export const buyer = (sim: Sim): Person => sim.state.people[of(sim).who];
/** People who could introduce the player. The dockmaster does it for free once they are in business together. */
export const introducers = (sim: Sim) => buyer(sim).links.filter(l => l.good).map(l => sim.state.people[l.id]).filter(p => p.job === 'owner');
/** Somebody the hall trusts has put in a word. */
export function vouchHall(sim: Sim, q: Person) { if (q.id === of(sim).who) of(sim).vouched = true; }
/** Whether the player still has to be introduced to this person, however well they get on. */
export const needsWord = (sim: Sim, q: Person) => q.id === of(sim).who && !of(sim).vouched;
export const canVouch = (sim: Sim, p: Person) => !of(sim).vouched && p.id === contact(sim, 'sea').id && sim.state.x.smuggling.open.sea && p.rel >= 0;
export function bringIn(sim: Sim, p: Person): Result {
  if (!canVouch(sim, p)) return no(`${p.first} won't stick their neck out for you yet.`);
  const q = buyer(sim); of(sim).vouched = true; sim.feel(q, 6, `${p.first} vouched for you`, false); return ok(`"${q.first}! This one's all right. Buy something off them."`);
}
/** What they give for one. */
export const hallPrice = (sim: Sim, k: Item) => Math.round(ITEMS[k].price * HALL.pays * sim.bend('price', buyer(sim), roomFor(sim, 'sea')));
export const barrel = (k: Item) => ITEMS[k].crate;
/** Why they won't buy right now, or an empty string. */
export function hallShut(sim: Sim): string {
  const p = buyer(sim); if (!of(sim).vouched) return `"I don't know you. Come back with somebody who does."`;
  if (p.rel < 0) return `${p.first} won't deal with you after what you did.`;
  return of(sim).room < 1 ? 'Every barrel in the place is still full. There is room for another one tomorrow.' : '';
}
/** By the barrel, and only full ones. */
export function sellBarrels(sim: Sim, k: Item, barrels: number, src: Source): Result {
  const why = hallShut(sim), s = sim.state, x = of(sim), each = barrel(k), lot = roomFor(sim, 'sea'); if (why) return no(why); if (!HALL.takes.includes(k)) return no('"We only drink the best in here."');
  const b = Math.min(barrels, x.room, Math.floor(have(sim, k, src) / each)), n = b * each; if (b < 1) return no(`They only buy it by the barrel. That is ${each} ${ITEMS[k].name.toLowerCase()}.`);
  const total = n * hallPrice(sim, k) - ('from' in src ? SMUGGLING.driver : 0); if (total <= 0) return no('That would not even pay the driver.'); spendFrom(sim, k, n, src); x.room -= b; s.dirty += total;
  noteSold(sim, 'from' in src ? src.from.lot : OWN, k, n, total); sim.bump('sales'); sim.bump('hall', b); sim.bump('earned', total); if (contraband(sim, k)) sim.crime(sim.district(lot), 2, buyer(sim)); dealt(sim, k, n);
  if (sim.control(sim.city.lots[lotOf(lot)].corner) === 0) sim.bump('hallHeld');
  sim.feel(buyer(sim), 2, `You brought ${b === 1 ? 'a barrel' : `${b} barrels`} to the hall`); return ok(`${b === 1 ? 'A barrel' : `${b} barrels`} of ${ITEMS[k].name.toLowerCase()} for ${money(total)}.`);
}

/** The rooms and the buyer are added to every city once, saved games included. */
function arrive(sim: Sim) {
  const s = sim.state, x = of(sim); moveIn(sim); for (const v of VIAS) if (x.rooms[v] < 0) x.rooms[v] = find(sim, v);
  if (x.who >= 0) return;
  const lot = roomFor(sim, 'sea'), p = newcomer(sim, new Rng(s.seed ^ 0x51c0a7e9), lot), dock = contact(sim, 'sea'); p.job = 'owner'; x.who = p.id;
  const near = s.people.filter(o => o.job === 'owner' && sim.bizAt(o.lot)?.owner === o.id).sort((a, b) => apart(sim, a.lot, lot) - apart(sim, b.lot, lot)).slice(0, HALL.friends);
  for (const o of [dock, ...near]) { p.links.push({ id: o.id, good: true }); o.links.push({ id: p.id, good: true }); }
}

// ---------- stone off the boats ----------
/** What a crate of marble costs. The steward sells it to anybody who has been introduced. */
export const marblePrice = (sim: Sim) => Math.round((ITEMS.marble.price * ITEMS.marble.crate * sim.bend('cost', buyer(sim))) / 10) * 10;
export function buyMarble(sim: Sim, at: { x: number; y: number; z: number }): Result {
  if (!of(sim).vouched) return no(`"I don't know you. Come back with somebody who does."`);
  if (buyer(sim).rel < 0) return no(`${buyer(sim).first} won't deal with you after what you did.`);
  const cost = marblePrice(sim); if (sim.state.dirty < cost) return no(`You need ${money(cost)}.`);
  sim.state.dirty -= cost; sim.give({ item: 'marble', furn: null, n: ITEMS.marble.crate }, at);
  return ok(`A crate of ${ITEMS.marble.crate} marble slabs.`);
}

export const hall = {
  fresh: (): Hall => ({ rooms: { rail: -1, sea: -1 }, lot: -1, who: -1, vouched: false, room: HALL.room }),
  ready: arrive,
  day(sim) { const x = of(sim); x.room = Math.min(HALL.room, x.room + HALL.drinks); },
} satisfies Feature<Hall>;
