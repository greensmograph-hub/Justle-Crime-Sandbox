import { money } from '../core/money';
import { Rng, dist2, hashSeed } from '../core/rng';
import { lotOf, lotPoint } from '../world/city';
import { planOf, unitOf } from '../world/interior';
import { tenantOf } from '../world/tenants';
import { officeAt } from './council';
import { away } from './crew';
import { roomAt } from './hall';
import { wholesaleAt } from './wholesale';
import { hangoutAt } from './hangouts';
import { flatAt, flats } from './landlord';
import { DIRT, clearInfested, dirtAt, hasDirtPests, isDirtPlace, sharedPlaces, sprayHold } from './dirt';
import { ITEMS, UNITS } from './data';
import type { Feature } from './features';
import { onClock } from './schedule';
import type { Person, Result, Sim } from './sim';

/**
 * Rats and roaches indoors. How likely a place is to have them goes by how well off its district is. A can of pest spray
 * clears a place for a while. The player sprays their own places for nothing and other people's for pay, either walking
 * into a shop that has them or taking one of the calls that come in each morning. Crew can be sent, or kept on the job.
 */
export interface Call { place: number; pay: number; /** Day after which they give up. */ due: number; taken: boolean; who: string }
export interface Pests {
  /** The day each sprayed place is free until. */ clear: Record<number, number>; calls: Call[]; /** The day the calls were last topped up. */ filled: number;
  /** Places where a can has been opened: how many have dropped on each floor, until the place is clear. */ dosed?: Record<number, Record<number, number>>;
  errands: Record<number, { place: number; left: number }>; /** Crew who go on their own, by id. */ duty: number[];
  /** Whether the player has come across any yet. The phone says nothing before. */ seen: boolean;
}
export const PESTS = {
  /** Odds a place has them, by the most its district's wealth may be. */ odds: [[0.8, 0.75], [0.9, 0.6], [1, 0.4], [1.1, 0.2], [99, 0.08]] as [number, number][],
  /** Rats only where wealth is at most this. */ rats: 1.05,
  /** Days a spraying holds, before the district's wealth adds to it. */ holds: 6,
  calls: 3, days: 3, /** Pay is this plus `rich` times the district's wealth. */ pay: 35, rich: 45, /** Share of it from a shopkeeper who did not call. */ walkIn: 0.6, trust: 3,
  /** Hours a crew member takes. */ hours: 2, /** Calls are picked among this many of the buildings nearest home. */ near: 40,
};
const ok = (text: string): Result => ({ ok: true, text }), no = (text: string): Result => ({ ok: false, text });
export const pestsOf = (sim: Sim): Pests => sim.state.x.pests;
const wealth = (sim: Sim, place: number) => sim.state.wealth[sim.district(place < 0 ? sim.state.x.landlord.building : lotOf(place))];
const chance = (sim: Sim, place: number) => PESTS.odds.find(([w]) => wealth(sim, place) <= w)![1];
const luck = (sim: Sim, place: number, what: string) => new Rng(hashSeed(`${sim.city.seed}:pest:${what}:${place}`)).next();

/** What is crawling about in a place, or null when it is clean. Banks, public buildings and the landmarks never have any. */
export function pestsAt(sim: Sim, place: number): { rats: number; bugs: number } | null {
  const l = sim.city.lots[lotOf(place)];
  // The only places below zero with pests are the shared parts of the player's building, which go by their dirt.
  if (place < 0 ? !isDirtPlace(sim, place) : !l || l.civic || l.former || l.mark || l.storage || (place < 1000 && (l.biz === 'bank' || l.biz === 'checks'))) return null;
  if (sim.state.day < (pestsOf(sim).clear[place] ?? 0)) return null;
  if (isDirtPlace(sim, place)) {
    if (!hasDirtPests(sim, place)) return null;
    const d = Math.max(dirtAt(sim, place), DIRT.pestAt);
    const rats = Math.max(1, Math.floor(((d - 40) / 60) * 3 + luck(sim, place, 'rats') * 2));
    return { rats, bugs: 2 + Math.floor((d / 100) * 6 + luck(sim, place, 'bugs') * 3) };
  }
  if (luck(sim, place, 'has') >= chance(sim, place)) return null;
  const rats = wealth(sim, place) <= PESTS.rats ? Math.floor(luck(sim, place, 'rats') * 3.5) : 0;
  return { rats, bugs: 3 + Math.floor(luck(sim, place, 'bugs') * 6) };
}
/** The player's own places that need spraying. */
export const infestedOwned = (sim: Sim) => [...sim.owned().map(b => b.lot), ...flats(sim), ...sharedPlaces(sim)].filter(place => pestsAt(sim, place));
export const callAt = (sim: Sim, place: number) => pestsOf(sim).calls.find(c => c.place === place);
export const payFor = (sim: Sim, place: number) => Math.round(((PESTS.pay + PESTS.rich * wealth(sim, place)) * sim.bend('job', undefined, place)) / 5) * 5;
/** The shopkeeper who would pay for a spraying nobody asked for: theirs, and open. */
const keeperOf = (sim: Sim, place: number) => { const b = sim.bizAt(place); return b && b.faction !== 0 && b.owner >= 0 && b.status !== 'shut' && !sim.isClosed(b) ? sim.state.people[b.owner] : undefined; };
const theirs = (sim: Sim, place: number) => sim.bizAt(place)?.faction !== 0;

/** The place is sprayed, by the player or for them. Pays out, and answers any call. */
function treat(sim: Sim, place: number, by: Person | null): string {
  const P = pestsOf(sim), call = callAt(sim, place), where = sim.lotName(place);
  let pay = 0;
  if (theirs(sim, place)) {
    const keeper = call ? undefined : keeperOf(sim, place);
    pay = call ? call.pay : keeper ? Math.round((payFor(sim, place) * PESTS.walkIn) / 5) * 5 : 0;
    const b = sim.bizAt(place), owner = keeper ?? (call && b && b.owner >= 0 ? sim.state.people[b.owner] : undefined);
    if (owner) sim.feel(owner, PESTS.trust, `${by ? 'Your people' : 'You'} got rid of their pests`);
  }
  const hold = PESTS.holds + Math.round(3 * wealth(sim, place));
  clearInfested(sim, place);
  delete P.dosed?.[place];
  P.clear[place] = sim.state.day + (isDirtPlace(sim, place) ? sprayHold(sim, place, hold) : hold);
  P.calls = P.calls.filter(c => c.place !== place);
  if (pay) { sim.state.dirty += pay; sim.bump('earned', pay); sim.bump('pestjobs'); }
  return `${by ? by.first : 'You'} cleared the pests out of ${where}${pay ? ` for ${money(pay)}` : ''}`;
}
/** The player uses a can from their pockets where they stand. */
export function spray(sim: Sim, place: number): Result {
  if (!pestsAt(sim, place)) return no('Nothing to spray here.');
  if (sim.state.bag.bugspray < 1) return no('You need pest spray in your pockets. Corner stores and garden supplies sell it.');
  sim.state.bag.bugspray--; pestsOf(sim).seen = true;
  return ok(`${treat(sim, place, null)}.`);
}
/** Starts a can on a place, one can however long it takes to get them all. False with none to start. */
export function openCan(sim: Sim, place: number): boolean {
  const P = pestsOf(sim), dosed = (P.dosed ??= {});
  if (dosed[place]) return true;
  if (sim.state.bag.bugspray < 1) return false;
  sim.state.bag.bugspray--; P.seen = true; dosed[place] = {};
  return true;
}
export const opened = (sim: Sim, place: number): boolean => !!pestsOf(sim).dosed?.[place];
/** How many have dropped on a floor of a place since its can was opened. */
export const felled = (sim: Sim, place: number, floor: number): number => pestsOf(sim).dosed?.[place]?.[floor] ?? 0;
export function fell(sim: Sim, place: number, floor: number) { const d = pestsOf(sim).dosed?.[place]; if (d) d[floor] = (d[floor] ?? 0) + 1; }
/** The last of them is down: the place counts as sprayed. */
export function finishSpray(sim: Sim, place: number): Result {
  return pestsAt(sim, place) && opened(sim, place) ? ok(`${treat(sim, place, null)}.`) : no('Nothing to spray here.');
}
export function takeCall(sim: Sim, place: number): Result {
  const c = callAt(sim, place); if (!c) return no('They found somebody else.');
  c.taken = true; return ok(`${c.who} is expecting you at ${sim.lotName(place)}. Bring pest spray.`);
}

/** A can for somebody on the crew: from your pockets, then your racks, then bought with cash. */
function canFor(sim: Sim): boolean {
  const s = sim.state;
  if (s.bag.bugspray > 0) { s.bag.bugspray--; return true; }
  const b = sim.owned().find(q => q.store.bugspray > 0); if (b) { b.store.bugspray--; return true; }
  if (s.dirty < ITEMS.bugspray.price) return false;
  s.dirty -= ITEMS.bugspray.price; return true;
}
const beingDone = (sim: Sim, place: number) => Object.values(pestsOf(sim).errands).some(e => e.place === place);
/** Where a crew member can be sent: your own places first, then the calls. */
export const pestWork = (sim: Sim) => [...infestedOwned(sim), ...pestsOf(sim).calls.filter(c => pestsAt(sim, c.place) && theirs(sim, c.place)).sort((a, b) => Number(b.taken) - Number(a.taken)).map(c => c.place)].filter(p => !beingDone(sim, p));
export function sendPestControl(sim: Sim, p: Person, place: number): Result {
  const P = pestsOf(sim);
  if (!p.crew) return no(`${p.first} doesn't work for you.`); if (away(sim, p)) return no(`${p.first} can't go right now.`); if (P.errands[p.id]) return no(`${p.first} is already out spraying.`);
  if (!pestsAt(sim, place)) return no('That place is clean.'); if (beingDone(sim, place)) return no('Somebody is already on the way there.');
  if (!canFor(sim)) return no(`You need pest spray, or ${money(ITEMS.bugspray.price)} in cash to buy a can.`);
  const c = callAt(sim, place); if (c) c.taken = true;
  P.errands[p.id] = { place, left: PESTS.hours };
  return ok(`${p.first} takes a can of spray to ${sim.lotName(place)}${onClock(sim, p) ? '' : ' when their shift starts'}.`);
}
export const onPestDuty = (sim: Sim, p: Person) => pestsOf(sim).duty.includes(p.id);
export function setPestDuty(sim: Sim, p: Person, on: boolean): Result {
  const P = pestsOf(sim); P.duty = P.duty.filter(id => id !== p.id); if (on) P.duty.push(p.id);
  return ok(on ? `${p.first} will spray your places and answer calls whenever there are any.` : `${p.first} is off pest control.`);
}

// ---------- calls ----------
/** Somebody to ring about pests in this building: its shop, or a flat or office upstairs. */
function callerIn(sim: Sim, lot: number, r: Rng): { place: number; who: string } | null {
  const found: { place: number; who: string }[] = [], b = sim.bizAt(lot);
  if (b && b.faction !== 0 && b.owner >= 0 && b.status !== 'shut') found.push({ place: lot, who: sim.name(sim.state.people[b.owner]) });
  for (const u of planOf(sim.city, lot).units.values()) {
    if (sim.bizAt(u.place) || flatAt(sim, u.place) || (u.kind !== 'flat' && u.kind !== 'studio' && u.kind !== 'loft' && u.kind !== 'office')) continue;
    // Rooms that are somebody else's already: the hall, a council office, a den.
    if (roomAt(sim, u.place) || wholesaleAt(sim, u.place) >= 0 || officeAt(sim, u.place) !== null || hangoutAt(sim, u.place) !== null) continue;
    if (u.kind === 'office' && !tenantOf(sim.city, u.place)) continue;
    found.push({ place: u.place, who: tenantOf(sim.city, u.place)?.name ?? 'The tenant' });
  }
  const dirty = found.filter(q => pestsAt(sim, q.place));
  return dirty.length ? r.pick(dirty) : null;
}
/** Each morning the old calls lapse and new ones come in. Its own luck, so the rest of the game rolls as it did. */
function fill(sim: Sim) {
  const P = pestsOf(sim), day = sim.state.day; if (P.filled === day) return; P.filled = day;
  P.calls = P.calls.filter(c => c.due >= day && pestsAt(sim, c.place) && theirs(sim, c.place));
  const r = new Rng(hashSeed(`${sim.city.seed}:calls:${day}`)), h = lotPoint(sim.city.lots[sim.city.home], 0);
  const far = (i: number) => { const p = lotPoint(sim.city.lots[i], 0); return dist2(p.x, p.z, h.x, h.z); };
  const near = sim.city.lots.map(l => l.id).filter(i => i !== sim.city.home).sort((a, b) => far(a) - far(b)).slice(0, PESTS.near);
  for (const lot of r.shuffle(near)) {
    if (P.calls.length >= PESTS.calls) break;
    if (P.calls.some(c => lotOf(c.place) === lot)) continue;
    const q = callerIn(sim, lot, r); if (q) P.calls.push({ ...q, pay: payFor(sim, q.place), due: day + PESTS.days, taken: false });
  }
}
/** The kind of unit or shop a call is in, for the list on the phone. */
export const kindOfPlace = (sim: Sim, place: number) => { const u = unitOf(sim.city, place); return u ? UNITS[u.kind].label : 'Shop'; };

export const pests = {
  fresh: (): Pests => ({ clear: {}, calls: [], filled: 0, errands: {}, duty: [], seen: false }),
  ready: fill,
  day(sim) {
    fill(sim);
    const P = pestsOf(sim); P.duty = P.duty.filter(id => sim.state.people[id]?.crew);
  },
  hour(sim) {
    const P = pestsOf(sim); if (sim.state.bag.bugspray > 0) P.seen = true;
    for (const id of P.duty) {
      const p = sim.state.people[id]; if (!p?.crew || P.errands[id] || away(sim, p) || !onClock(sim, p)) continue;
      const place = pestWork(sim)[0]; if (place === undefined) break;
      if (!sendPestControl(sim, p, place).ok) break;
    }
  },
  shift(sim, p) {
    const P = pestsOf(sim), e = P.errands[p.id]; if (!e) return false;
    if (--e.left > 0) return true;
    delete P.errands[p.id]; if (pestsAt(sim, e.place)) sim.say(treat(sim, e.place, p), 'good');
    return true;
  },
} satisfies Feature<Pests>;
