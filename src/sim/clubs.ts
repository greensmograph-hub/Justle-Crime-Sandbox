import { clamp, type Rng } from '../core/rng';
import { noteSold } from './tally';
import { hiddenGoods, quiet } from './upgrades';
import { CLUB, CLUB_SIZES, DOOR_PRICES, FURN, ITEMS, ITEM_KEYS, VENUES, type ClubKind, type ClubSize, type DoorPrice, type Item, type Venue } from './data';
import { CREW, arrest, learn } from './crew';
import type { Feature } from './features';
import { around, comfort, knackOf, loseBank, managerOf, skillOf, tablesIn } from './gambling';
import { contraband, law } from './laws';
import { paidOff } from './precinct';
import type { Biz, Furn, Result, Sim } from './sim';
import { tierCapacity, tierOutput } from './tiers';

/**
 * Clubs, after the speakeasies of City of Gangsters: a room of your own that sells your goods for about twice what shops pay,
 * as long as you keep it stocked. A busy club earns respect on the streets around it, and grows from a back-room bar into
 * one of three big venues. Gambling tables in the same room get some of the crowd. Plain functions over the Sim's state.
 */
export interface Hall {
  /** Index into CLUB_SIZES, and what a big venue became. */ size: number; venue: Venue | null; /** Building work, and the hour it is finished. */ work: { size: number; venue: Venue | null; until: number } | null;
  open: boolean; price: DoorPrice; /** Takings, until you or a manager collects them. */ till: number; /** What a manager leaves in the till, sending you the rest. */ float: number;
  /** Reputation, 0 to 100. */ name: number; /** Shut by the police until this hour. */ shutUntil: number;
  /** People inside this hour, and the sum over the night so far. */ crowd: number; seen: number; /** Part of a drink still to be ordered. */ thirst: number;
  /** Units sold and money taken, tonight and last night. */ tonight: Partial<Record<Item, number>>; took: number; last: Partial<Record<Item, number>>; made: number;
  /** How full last night was, 0 to 1. It decides the respect. */ busy: number; /** Whether you have been told that the racks are empty tonight. */ dry: boolean;
}
export interface Clubs { halls: Record<number, Hall>; /** Police on their way to a club, in hours. */ raid: { lot: number; eta: number } | null; /** The club police have just raided, until the street has dealt with it, or -1. */ raided: number }
/** The hooks the rest of the simulation calls. See features.ts. */
export const clubs = {
  fresh: (): Clubs => ({ halls: {}, raid: null, raided: -1 }),
  hour: sim => hourlyClubs(sim, sim.rng), day: sim => dailyClubs(sim, sim.rng), turf: (sim, target) => turfClubs(sim, target), flow: (sim, hours) => flowClubs(sim, hours),
} satisfies Feature<Clubs>;

const ok = (text: string): Result => ({ ok: true, text }), no = (text: string): Result => ({ ok: false, text });
const cash = (n: number) => `$${Math.abs(Math.round(n)).toLocaleString('en-US')}`;
const count = (o: Partial<Record<Item, number>>) => Object.values(o).reduce((a, b) => a + b, 0);

// ---------- the room ----------
/** Places of yours with a club bar in them. */
export const clubLots = (sim: Sim) => [...new Set(sim.state.furn.filter(f => f.kind === 'clubbar').map(f => f.lot))].filter(l => sim.bizAt(l)?.faction === 0);
export function hallAt(sim: Sim, lot: number): Hall {
  return (sim.state.x.clubs.halls[lot] ??= { size: 0, venue: null, work: null, open: true, price: 'fair', till: 0, float: CLUB.startFloat, name: 30, shutUntil: 0, crowd: 0, seen: 0, thirst: 0, tonight: {}, took: 0, last: {}, made: 0, busy: 0, dry: false });
}
const pieces = (sim: Sim, lot: number, k: ClubKind) => sim.state.furn.reduce((n, f) => n + (f.lot === lot && f.kind === k ? 1 : 0), 0);
const holdsOf = (f: Furn) => Math.round((FURN[f.kind].club?.holds ?? (f.kind === 'sofa' ? 2 : 0)) * (FURN[f.kind].club ? tierCapacity(f.kind, f.tier) : 1));
/** How many guests the furniture has room for. */
export const holds = (sim: Sim, lot: number) => sim.state.furn.reduce((n, f) => n + (f.lot === lot ? holdsOf(f) : 0), 0);
const clubTierBoost = (sim: Sim, lot: number) => {
  const cs = sim.state.furn.filter(f => f.lot === lot && FURN[f.kind].club);
  return cs.length ? cs.reduce((n, f) => n + tierOutput(f.kind, f.tier), 0) / cs.length : 1;
};
/** The best music in the room, as a share more guests. */
export const music = (sim: Sim, lot: number) => sim.state.furn.reduce((n, f) => (f.lot === lot ? Math.max(n, FURN[f.kind].club?.music ?? 0) : n), 0);
/** Most guests at once: what this size allows, what fits with some standing, and what one person can serve. */
export function capacity(sim: Sim, lot: number) {
  const h = hallAt(sim, lot), most = CLUB_SIZES[h.size].cap * (h.venue ? VENUES[h.venue].crowd : 1), fits = holds(sim, lot) * 1.5;
  return Math.floor(Math.min(most, fits, managerOf(sim, lot) ? Infinity : CLUB.alone));
}
export const isLate = (hour: number) => hour >= CLUB.opens || hour < CLUB.closes;
/** What this club may sell, and what of that is on the racks. */
export const menu = (sim: Sim, lot: number): Item[] => CLUB_SIZES[hallAt(sim, lot).size].sells;
export const inStock = (sim: Sim, lot: number): Item[] => { const b = sim.bizAt(lot); return b ? menu(sim, lot).filter(k => b.store[k] >= 1) : []; };
/** What a guest pays for one of these. */
export function clubPrice(sim: Sim, lot: number, k: Item) {
  const h = hallAt(sim, lot); return Math.round(ITEMS[k].price * DOOR_PRICES[h.price].mult * (h.venue ? VENUES[h.venue].price : 1) * (sim.state.market[sim.district(lot)][k] ?? 1) * sim.bend('price', undefined, lot));
}
/** Why a club is not serving, or null if it is. */
export function whyQuiet(sim: Sim, lot: number): string | null {
  const h = hallAt(sim, lot), b = sim.bizAt(lot);
  if (!b || b.faction !== 0) return 'Not yours';
  if (h.shutUntil > sim.now() || sim.isClosed(b)) return 'Shut down';
  if (!h.open) return 'Closed by you';
  if (!inStock(sim, lot).length) return 'Nothing to sell';
  return isLate(sim.state.hour) ? null : `Opens at ${CLUB.opens - 12} pm`;
}
/** How many people would like to be here in an hour, whether or not there is room. */
export function draw(sim: Sim, lot: number) {
  const s = sim.state, h = hallAt(sim, lot), d = sim.district(lot), m = managerOf(sim, lot), near = sim.lot(sim.bizAt(lot)!).corner, beside = sim.city.corners[near].adj;
  // Clubs of yours close together split the same crowd.
  const others = clubLots(sim).filter(l => l !== lot && [near, ...beside].includes(sim.lot(sim.bizAt(l)!).corner)).length, choice = 0.7 + 0.12 * Math.min(4, inStock(sim, lot).length);
  return around(sim.city, lot) * CLUB.draw * law(sim).nightlife * sim.bend('nightlife', undefined, lot) * s.wealth[d] * (1 - s.heat[d] / 160) * (0.4 + h.name / 100) * (1 + comfort(sim, lot) + music(sim, lot) + (m && knackOf(m) === 'host' ? skillOf(sim, m) * 0.1 : 0)) * choice * DOOR_PRICES[h.price].crowd * (h.venue ? VENUES[h.venue].crowd : 1) * clubTierBoost(sim, lot) / (1 + others * 0.5);
}

// ---------- growing ----------
/** What still has to stand in the room before the builders can start, in words. */
export function missing(sim: Sim, lot: number, size: number, venue: Venue | null): string[] {
  const q: ClubSize = CLUB_SIZES[size], needs = { ...q.needs, ...(venue ? VENUES[venue].needs : {}) }, out: string[] = [];
  for (const k of Object.keys(needs) as ClubKind[]) { const n = needs[k]! - pieces(sim, lot, k); if (n > 0) { const name = FURN[k].name; out.push(k === 'decks' ? name : `${n} ${n === 1 ? name.toLowerCase() : `${name.toLowerCase()}s`}`); } }
  if (q.music && !music(sim, lot)) out.push('music'); const more = q.holds - holds(sim, lot); if (more > 0) out.push(`room for ${more} more ${more === 1 ? 'guest' : 'guests'}`);
  return out;
}
/** Pays the builders. The club stays open while they work. */
export function expand(sim: Sim, lot: number, venue: Venue | null = null): Result {
  const h = hallAt(sim, lot), size = h.size + 1, q = CLUB_SIZES[size]; if (!q) return no('It is as big as it gets.'); if (h.work) return no('The builders are already in.');
  const last = size === CLUB_SIZES.length - 1; if (last && !venue) return no('Pick what it should become.');
  const lack = missing(sim, lot, size, last ? venue : null); if (lack.length) return no(`It still needs ${lack.join(', ')}.`);
  if (sim.state.dirty < q.cost) return no(`You need ${cash(q.cost)} in cash.`);
  sim.state.dirty -= q.cost; h.work = { size, venue: last ? venue : null, until: sim.now() + q.days * 24 };
  return ok(`The builders need ${q.days === 1 ? 'a day' : `${q.days} days`}. You can stay open.`);
}
export const titleOf = (h: Hall) => (h.venue ? VENUES[h.venue].name : CLUB_SIZES[h.size].name);

// ---------- money ----------
export function emptyTill(sim: Sim, lot: number): Result {
  const h = hallAt(sim, lot), n = Math.floor(h.till); if (n < 1) return no('The till is empty.');
  h.till -= n; sim.state.dirty += n; return ok(`Took ${cash(n)}.`);
}

// ---------- a night ----------
function hourlyClubs(sim: Sim, rng: Rng) {
  const s = sim.state, C = s.x.clubs, lots = clubLots(sim), hour = Math.floor(s.hour + 1e-6) % 24;
  for (const key in C.halls) {
    const lot = Number(key), h = C.halls[lot]; if (lots.includes(lot)) continue;
    // The bar was boxed up, or the place is gone. Money left in the till is only yours if the place still is.
    h.crowd = 0; h.busy = 0; if (sim.bizAt(lot)?.faction !== 0) delete C.halls[lot]; else if (h.till >= 1) { s.dirty += Math.floor(h.till); h.till = 0; }
  }
  for (const lot of lots) {
    const h = hallAt(sim, lot);
    if (h.work && h.work.until <= sim.now() + 1e-6) { h.size = h.work.size; h.venue = h.work.venue; h.work = null; h.name = Math.min(100, h.name + 8); sim.bump('clubSize', 1); sim.say(`${sim.lotName(lot)} is a ${titleOf(h).toLowerCase()} now`, 'good'); }
    restock(sim, rng, lot);
    if (hour === CLUB.opens) { h.tonight = {}; h.took = 0; h.seen = 0; h.dry = false; }
    if (hour === CLUB.closes) closeUp(sim, lot, h);
    const why = whyQuiet(sim, lot);
    if (why) { h.crowd = 0; if (why === 'Nothing to sell' && isLate(hour) && h.seen > 0) ranDry(sim, lot, h); continue; }
    serve(sim, rng, lot, h, hour);
  }
}
function serve(sim: Sim, rng: Rng, lot: number, h: Hall, hour: number) {
  const b = sim.bizAt(lot)!, m = managerOf(sim, lot), peak = hour >= 22 || hour < 2 ? 1.15 : 0.8;
  h.crowd = Math.max(0, Math.min(capacity(sim, lot), Math.round(draw(sim, lot) * peak * rng.range(0.85, 1.15)))); h.seen += h.crowd;
  h.thirst += h.crowd * CLUB.thirst * (1 + (m && knackOf(m) === 'eye' ? skillOf(sim, m) * 0.1 : 0));
  let took = 0, sold = 0;
  for (; h.thirst >= 1; h.thirst--) {
    const have = inStock(sim, lot); if (!have.length) { h.thirst = 0; ranDry(sim, lot, h); break; }
    const k = rng.pick(have); b.store[k]--; sim.bump(`sold:${k}`); h.tonight[k] = (h.tonight[k] ?? 0) + 1; const paid = clubPrice(sim, lot, k); took += paid; sold++; noteSold(sim, lot, k, 1, paid);
  }
  h.till += took; h.took += took; if (sold) { sim.bump('clubSold', sold); sim.bump('earned', took); }
  h.name = clamp(h.name + h.crowd * 0.02, 0, 100);
  const under = lot > 999 ? 0.75 : 1; sim.crime(sim.district(lot), h.crowd * CLUB.heat * under * (m && knackOf(m) === 'quiet' ? 1 - skillOf(sim, m) * 0.15 : 1), m ?? undefined);
  if (rng.chance(h.crowd * CLUB.fight)) {
    if (sim.guards(b).length) { sim.say(`Your guard threw a drunk out of ${sim.lotName(lot)} before it got ugly`, 'good'); return; }
    const bill = Math.min(h.till, rng.int(40, 140)); h.till -= bill; h.took -= bill; h.name = Math.max(0, h.name - 8); sim.crime(sim.district(lot), 3);
    sim.say(`A fight broke out at ${sim.lotName(lot)}${bill >= 1 ? ` and cost you ${cash(bill)}` : ''}. A guard on the door would have stopped it.`, 'bad');
  }
}
function ranDry(sim: Sim, lot: number, h: Hall) { if (h.dry) return; h.dry = true; h.name = Math.max(0, h.name - 6); sim.say(`${sim.lotName(lot)} has nothing left to sell, and people are leaving`, 'bad'); }
/** A manager brings goods over from your other racks, leaving what the machines there still need. */
function restock(sim: Sim, rng: Rng, lot: number) {
  const m = managerOf(sim, lot), b = sim.bizAt(lot)!; if (!m || b.closedUntil > sim.now()) return; let left = CLUB.haul;
  for (const k of [...menu(sim, lot)].sort((p, q) => b.store[p] - b.store[q])) {
    let want = Math.min(CLUB.par - b.store[k], left, sim.storeRoom(b)); if (want < 1) continue;
    for (const from of sim.owned()) {
      if (from === b || from.status !== 'owned' || from.store[k] < 1 || (pieces(sim, from.lot, 'clubbar') && menu(sim, from.lot).includes(k))) continue;
      const kept = sim.furnIn(from.lot).reduce((n, f) => n + 2 * (FURN[f.kind].recipe?.needs[k] ?? 0), 0), n = Math.floor(Math.min(want, from.store[k] - kept)); if (n < 1) continue;
      from.store[k] -= n; left -= n; want -= n;
      if (rng.chance((sim.state.heat[sim.district(lot)] / 500) * sim.bend('heat', m, lot))) { sim.say(`${m.first} was stopped on the way to ${sim.lotName(lot)} and lost ${n} ${ITEMS[k].name.toLowerCase()}`, 'bad'); return; }
      b.store[k] += n; if (want < 1) break;
    }
  }
}
function closeUp(sim: Sim, lot: number, h: Hall) {
  const hours = 24 - CLUB.opens + CLUB.closes, m = managerOf(sim, lot), sold = count(h.tonight); h.crowd = 0; h.thirst = 0;
  h.busy = clamp(h.seen / hours / CLUB_SIZES[h.size].cap, 0, 1); h.last = h.tonight; h.tonight = {}; h.made = h.took; h.took = 0; const came = h.seen; h.seen = 0;
  if (!came) return;
  // Staff, ice and glasses. What the till can't cover comes out of your pocket.
  const bill = CLUB_SIZES[h.size].upkeep, short = Math.max(0, bill - h.till); h.till = Math.max(0, h.till - bill); sim.state.dirty = Math.max(0, sim.state.dirty - short); h.made -= bill;
  h.name = clamp(h.name + DOOR_PRICES[h.price].name, 0, 100); let sent = '';
  if (m) {
    if (!tablesIn(sim, lot).length) { sim.state.x.gambling.days[m.id] = (sim.state.x.gambling.days[m.id] ?? 0) + 1; learn(sim, m, CREW.learn.night, 'nights'); } // the tables count their own nights
    const n = Math.floor(h.till - h.float); if (n >= 1) { h.till -= n; sim.state.dirty += n; sent = ` ${m.first} sent you ${cash(n)}.`; }
  }
  sim.bump('clubNights'); sim.say(`${sim.lotName(lot)} sold ${sold} and ${h.made < 0 ? 'lost' : 'made'} ${cash(h.made)} last night.${sent}`, h.made < 0 ? 'bad' : 'good');
}

// ---------- the morning after ----------
/** The respect last night earned on the club's own corner, the ones beside it, and those one further. */
export function respectOf(sim: Sim, lot: number): [number, number, number] {
  const h = hallAt(sim, lot), k = h.busy * (h.venue ? VENUES[h.venue].respect : 1); return CLUB_SIZES[h.size].respect.map(n => n * k) as [number, number, number];
}
function turfClubs(sim: Sim, target: number[][]) {
  for (const lot of clubLots(sim)) {
    const [own, beside, far] = respectOf(sim, lot), at = sim.lot(sim.bizAt(lot)!).corner, ring = new Set(sim.city.corners[at].adj), next = new Set([...ring].flatMap(c => sim.city.corners[c].adj)); next.delete(at); for (const c of ring) next.delete(c);
    target[at][0] += own; for (const c of ring) target[c][0] += beside; for (const c of next) target[c][0] += far;
  }
}
function dailyClubs(sim: Sim, rng: Rng) {
  const s = sim.state, C = s.x.clubs;
  for (const lot of clubLots(sim)) {
    const h = hallAt(sim, lot), b = sim.bizAt(lot)!;
    if (C.raid || s.x.gambling.raid?.lot === lot || !h.open || h.shutUntil > sim.now() || !h.seen && !h.crowd || !rng.chance(searchRisk(sim, lot))) continue;
    C.raid = { lot, eta: CLUB.warning };
    if (warned(sim, b)) sim.say(`Police are on their way to ${sim.lotName(lot)}. Two hours to close the doors.`, 'bad');
  }
}
/** Whether somebody or something there would see the police coming. */
export const warned = (sim: Sim, b: Biz) => sim.guards(b).length > 0 || sim.has(b.lot, 'camera') || !!managerOf(sim, b.lot);
export function searchRisk(sim: Sim, lot: number) { const d = sim.district(lot); if (paidOff(sim, d)) return 0; return clamp((sim.state.heat[d] - CLUB.raidHeat) / 160, 0, 0.3) * quiet(sim, lot) * (sim.state.bribedUntil[d] > sim.now() ? 0.25 : 1); }
function flowClubs(sim: Sim, hours: number) {
  const C = sim.state.x.clubs, r = C.raid; if (!r || (r.eta -= hours) > 0) return;
  C.raid = null; const b = sim.bizAt(r.lot); if (!b || !clubLots(sim).includes(r.lot)) return;
  const h = hallAt(sim, r.lot), d = sim.district(r.lot), G = sim.state.x.gambling; sim.state.heat[d] = Math.max(0, sim.state.heat[d] - 25);
  if (!h.open) { sim.say(`Police searched ${sim.lotName(r.lot)} and found a quiet room.`, 'good'); return; }
  let n = 0; const safe = hiddenGoods(sim, b); for (const k of ITEM_KEYS) if (contraband(sim, k)) { n += b.store[k] - (safe[k] ?? 0); b.store[k] = safe[k] ?? 0; }
  const lost = loseBank(sim, r.lot), den = G.dens[r.lot]; if (den) { den.shutUntil = sim.now() + 48; den.crowd = 0; for (const g of G.regulars) if (g.den === r.lot) g.here = false; }
  const boss = managerOf(sim, r.lot); if (boss) arrest(sim, boss);
  C.raided = r.lot; h.shutUntil = sim.now() + 48; h.crowd = 0; h.name = Math.max(0, h.name - 15); sim.bump('clubRaids');
  sim.say(`Police raided ${sim.lotName(r.lot)}. They took ${cash(lost)} and ${n} items off the racks. Shut for two days.`, 'bad');
}
