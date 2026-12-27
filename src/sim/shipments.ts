/**
 * Where a cartel's contact does business, and where paid and fronted goods are picked up: never out in public view.
 * Brick is left in a back room, an empty unit, a basement lock-up, the trunk of a car up in a parking garage or a dumpster.
 * Salts are in a shipping container on the docks, or in duffel bags a concierge keeps behind their desk.
 * src/game/cartel.ts puts these in the world.
 */
import { dist2, hashSeed, Rng } from '../core/rng';
import { addressOf } from '../world/address';
import { hasLobby, lotOf, lotPoint, shopLevel, type Lot } from '../world/city';
import { garagesOf, stallsOf } from '../world/garage';
import { hotelsOf } from '../world/hotels';
import { cellarClub, planOf, type Room } from '../world/interior';
import { accountOf, CARTELS, type CartelId } from './cartel';
import { ITEMS, type Item } from './data';
import { handsFull, settleHand } from './dolly';
import { newcomer, unitsNear } from './missions';
import type { Person, Result, Sim } from './sim';
import { meetRoom } from './sitdown';
import type { Spot } from './stash';

export type Hide = 'back' | 'unit' | 'basement' | 'trunk' | 'dumpster' | 'container' | 'concierge';
export const HIDES: Record<CartelId, Hide[]> = { brick: ['back', 'unit', 'basement', 'trunk', 'dumpster'], sparkle: ['container', 'concierge'] };
/** How far from home a pickup is looked for, where there is one that close. */
const NEAR = 320;
export interface Shipment {
  how: Hide; item: Item; /** What is still there to take. Nothing left keeps the door open until the player is out. */ n: number;
  spot: Spot; /** Up a parking garage. */ y?: number; /** The container has been opened. */ open?: boolean;
}

const plain = (sim: Sim, l: Lot) => !l.grown && !l.mark && !l.slant && !l.civic && !l.barn && l.id > 0 && l.id !== sim.city.home && sim.city.blocks[l.block].kind !== 'dock';
const ground = (sim: Sim, lot: number, kind: Room['kind']) => planOf(sim.city, lot).levels.find(v => v.n === 0)?.rooms.find(r => r.kind === kind);
/** A shop with a room behind it to stand in. */
export const hasBack = (sim: Sim, lot: number) => !shopLevel(sim.city.lots[lot]) && meetRoom(sim, lot)?.kind === 'stock';

/**
 * Where the salt contact can hold court: inside, off the street and somewhere with money in it. The first kind the city
 * has is used, so a new sort of place, such as a supper club, goes in this list.
 */
export const SALT_VENUES: { room: Room['kind']; level: number; says: string; fits: (sim: Sim, l: Lot, r: Room) => boolean }[] = [
  // The grand cellar clubs, two storeys with a balcony, then any cellar club.
  { room: 'club', level: -1, says: 'at the back of the cellar club under', fits: (_, __, r) => !!r.deck },
  { room: 'club', level: -1, says: 'at the back of the cellar club under', fits: () => true },
  { room: 'lobby', level: 0, says: 'in the lobby of', fits: (sim, l) => hotelsOf(sim.city).some(h => h.lot === l.id) },
];
const RICH: Partial<Record<string, number>> = { downtown: 2, oldtown: 1 };
const floor = (sim: Sim, lot: number, level: number, kind: Room['kind']) => planOf(sim.city, lot).levels.find(v => v.n === level)?.rooms.find(r => r.kind === kind);
/** The best sort of venue the city has, in the best part of town that has one. */
export function venueLot(sim: Sim): number {
  for (const v of SALT_VENUES) {
    const fit = sim.city.lots.filter(l => !l.grown && !l.mark && !l.slant && !l.civic && !l.barn && l.id > 0 && l.id !== sim.city.home && sim.bizAt(l.id)?.faction !== 0 && sim.bizAt(cellarClub(l.id))?.faction !== 0
      && (r => !!r && v.fits(sim, l, r))(floor(sim, l.id, v.level, v.room)));
    if (!fit.length) continue;
    const rank = (l: Lot) => RICH[sim.city.districts[sim.city.corners[l.corner].district].kind] ?? 0, top = Math.max(...fit.map(rank));
    return new Rng(hashSeed(`salt venue ${sim.state.seed}`)).pick(fit.filter(l => rank(l) === top)).id;
  }
  return sim.city.home;
}
/** Which of those sorts of place a building was picked as. */
export const venueAt = (sim: Sim, lot: number) => SALT_VENUES.find(v => (r => !!r && v.fits(sim, sim.city.lots[lot], r))(floor(sim, lot, v.level, v.room)));
/** The room a contact stands in: salts in their club, Brick in the back office. */
export const contactRoom = (sim: Sim, id: CartelId, lot: number): Room | undefined => {
  const v = id === 'sparkle' ? venueAt(sim, lot) : undefined;
  return (v ? floor(sim, lot, v.level, v.room) : meetRoom(sim, lot)) ?? ground(sim, lot, 'staff') ?? planOf(sim.city, lot).levels.find(k => k.n === 0)?.rooms[0];
};

/** The concierge who keeps bags, in an apartment building with a lobby. The same one every time. */
export function conciergeOf(sim: Sim): Person {
  const x = accountOf(sim, 'sparkle');
  if (x.desk) return sim.state.people[x.desk.who];
  const hotels = new Set(hotelsOf(sim.city).map(h => h.lot)), rng = new Rng(hashSeed(`concierge ${sim.state.seed}`));
  const fit = sim.city.lots.filter(l => plain(sim, l) && !l.biz && !hotels.has(l.id) && hasLobby(l) && planOf(sim.city, l.id).use === 'homes' && ground(sim, l.id, 'lobby'));
  const lot = fit.length ? rng.pick(fit).id : hotelsOf(sim.city)[0]?.lot ?? sim.city.home;
  const p = newcomer(sim, rng, lot); p.job = 'owner'; x.desk = { who: p.id, lot };
  return p;
}

const closest = <T,>(sim: Sim, list: T[], at: (t: T) => { x: number; z: number }) => {
  const h = lotPoint(sim.city.lots[sim.city.home], 0), near = list.filter(t => dist2(at(t).x, at(t).z, h.x, h.z) < NEAR * NEAR);
  return near.length ? near : list;
};
const nearestLot = (sim: Sim, x: number, z: number) => sim.city.lots.reduce((a, b) => { const p = lotPoint(a, 0), q = lotPoint(b, 0); return dist2(q.x, q.z, x, z) < dist2(p.x, p.z, x, z) ? b : a; }).id;
/** The way each prop faces. A container's doors are on the end a quarter turn round from that. */
const FACE = [[0, -1], [0, 1], [-1, 0], [1, 0]] as const;
/** In front of a container's doors. */
export const containerDoor = (p: { x: number; z: number; face?: number }, out = 3.6) => { const [nx, nz] = FACE[p.face ?? 0]; return { x: p.x + nz * out, z: p.z - nx * out }; };

/** A spot of one kind, or null if this city has nowhere of that sort. */
export function hide(sim: Sim, how: Hide, rng: Rng): { spot: Spot; y?: number } | null {
  const home = sim.city.home, at = (lot: number) => lotPoint(sim.city.lots[lotOf(lot)], 0), mine = (lot: number) => sim.bizAt(lot)?.faction === 0;
  if (how === 'back') {
    const fit = sim.state.biz.filter(b => b.lot < 1000 && b.faction === -1 && b.status === 'free' && plain(sim, sim.city.lots[b.lot]) && !['bank', 'home', 'checks'].includes(sim.kind(b)) && hasBack(sim, b.lot));
    if (!fit.length) return null; const b = rng.pick(closest(sim, fit, q => at(q.lot)));
    return { spot: { kind: 'back', lot: b.lot, place: b.lot, ...at(b.lot) } };
  }
  if (how === 'unit' || how === 'basement') {
    const fit = unitsNear(sim, home, 1e6, k => (how === 'basement' ? k === 'lockup' : k === 'warehouse' || k === 'office' || k === 'studio' || k === 'flat'))
      .filter(u => (how === 'basement' ? u.level < 0 : u.level === 0) && u.place >= 1000 && !mine(lotOf(u.place)) && lotOf(u.place) !== home);
    if (!fit.length) return null; const u = rng.pick(closest(sim, fit, q => at(q.place)));
    return { spot: { kind: 'basement', lot: lotOf(u.place), place: u.place, ...at(u.place) } };
  }
  if (how === 'trunk') {
    const fit = garagesOf(sim.city).flatMap(l => stallsOf(sim.city, l));
    if (!fit.length) return null; const q = rng.pick(closest(sim, fit, s => s));
    return { spot: { kind: 'car', lot: nearestLot(sim, q.x, q.z), place: -1, x: q.x, z: q.z }, y: q.y };
  }
  if (how === 'dumpster' || how === 'container') {
    const kind = how === 'dumpster' ? 'dumpster' : 'container';
    const clear = (p: (typeof sim.city.props)[number]) => { if (kind === 'dumpster') return true; const d = containerDoor(p); return sim.city.props.every(o => o === p || dist2(o.x, o.z, d.x, d.z) > (o.kind === 'container' ? 9 : 0.5)); };
    const fit = sim.city.props.filter(p => p.kind === kind && clear(p));
    if (!fit.length) return null; const p = rng.pick(closest(sim, fit, q => q)), q = kind === 'container' ? containerDoor(p) : p;
    return { spot: { kind: 'drop', lot: nearestLot(sim, p.x, p.z), place: -1, x: q.x, z: q.z } };
  }
  conciergeOf(sim); const lot = accountOf(sim, 'sparkle').desk!.lot;
  return { spot: { kind: 'basement', lot, place: -1, ...at(lot) } };
}

/** A building by its name and address, whatever is inside it. */
export const building = (sim: Sim, lot: number) => { const l = sim.city.lots[lotOf(lot)], at = addressOf(sim.city, l.id).text; return l.name && !l.name.includes(at) ? `${l.name}, ${at}` : l.name || at; };
export function hideText(sim: Sim, q: Shipment): string {
  const at = building(sim, q.spot.lot);
  return q.how === 'back' ? `the back room of ${at}` : q.how === 'unit' ? `an empty unit at ${at}` : q.how === 'basement' ? `a basement lock-up under ${at}`
    : q.how === 'trunk' ? `the trunk of a car up in the parking garage near ${at}` : q.how === 'dumpster' ? `a dumpster by ${at}`
    : q.how === 'container' ? `a shipping container on the docks by ${at}` : `duffel bags with ${conciergeOf(sim).first}, the concierge at ${at}`;
}

/** Hides an order somewhere. A kind that was not used last time, where there is a choice. */
export function ship(sim: Sim, id: CartelId, n: number): Shipment {
  const x = accountOf(sim, id), rng = new Rng(hashSeed(`drop ${id} ${sim.state.seed} ${sim.state.day} ${sim.state.nextId}`));
  const all = rng.shuffle([...HIDES[id]]), order = [...all.filter(h => h !== x.last), ...all.filter(h => h === x.last)];
  let how: Hide = 'dumpster', got: ReturnType<typeof hide> = null;
  for (const h of order) if ((got = hide(sim, h, rng))) { how = h; break; }
  // Every city has a back door somewhere.
  got ??= { spot: { kind: 'drop', lot: sim.city.home, place: -1, ...lotPoint(sim.city.lots[sim.city.home], 0.5) } };
  const out: Shipment = { how, item: CARTELS[id].item, n, spot: got.spot, ...(how === 'trunk' && { y: got.y }) };
  (x.ship ??= []).push(out); x.last = how;
  return out;
}
/** Takes a crate or a bag of it into the player's hands, or onto the hand truck they push. */
export function takeShipment(sim: Sim, q: Shipment): Result {
  if (q.n <= 0) return { ok: false, text: 'There is nothing left here.' };
  const full = handsFull(sim, { furn: null, item: q.item }); if (full) return { ok: false, text: full };
  const n = Math.min(q.n, ITEMS[q.item].crate);
  sim.state.hand = { item: q.item, furn: null, n }; q.n -= n; settleHand(sim);
  return { ok: true, text: `${n} ${ITEMS[q.item].name.toLowerCase()}.${q.n ? ` ${q.n} more still here.` : ' That is all of it.'}` };
}
