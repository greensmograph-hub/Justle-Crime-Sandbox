import { money } from '../core/money';
import { noteSold, OWN } from './tally';
import { Rng, clamp, dist2 } from '../core/rng';
import { lotOf, lotPoint, nearestCornerId } from '../world/city';
import { landingOf, type Via, VIAS } from '../world/landings';
import { makeNamer } from '../world/names';
import { giveWeapon, hasWeapon, WEAPONS, type WeaponId } from './arms';
import { FURN, ITEMS, SMUGGLING, type Item } from './data';
import type { Feature } from './features';
import { dealt, evidence, stageOf } from './feds';
import { ROOMS, buyer, roomFor } from './hall';
import { isDriver } from './taxi';
import { contraband, law } from './laws';
import { eventSellPriceMult } from './scenarioEvents';
import type { Biz, Person, Result, Sim } from './sim';

/**
 * Smuggling by train and boat. The station master and the dockmaster each run a way in and out of town. Both have to be
 * won over: an introduction, a precinct that looks away, and money for the transit police. After that the railway follows
 * the seasons (guns, then imports, then exports), while the docks swap goods all year and bring in what the city can't make.
 */
export interface Shipment {
  id: number; via: Via; item: Item; n: number;
  /** The hour it lands, and the place a driver takes it to, or -1 to fetch it yourself. */ due: number; to: number;
  /** Once landed: the crates still to be fetched, until when they are safe, and whether the police are waiting beside them. */ crates: number[]; until: number; watched: boolean;
}
export interface Smuggling {
  /** The two contacts, by person id. */ who: Record<Via, number>; open: Record<Via, boolean>;
  ships: Shipment[]; next: number; /** The hour something last landed. */ landed: Record<Via, number>;
  /** Swaps made at the docks. The first one opens the way to imports. */ swaps: number;
  /** The day of the last armory visit, and what was sold abroad so far on which day. */ raided: number; sold: Record<string, number>; soldDay: number;
}
export type Season = 'guns' | 'imports' | 'exports';
export const SEASONS: Season[] = ['guns', 'imports', 'exports'];
export const SEASON_NAMES: Record<Season, { name: string; rail: string }> = {
  guns: { name: 'Gun season', rail: 'The railway police move their guns through the station, and the lockers on the platform are full' },
  imports: { name: 'Import season', rail: 'Freight comes in half checked. The station master can have goods sent in for you' },
  exports: { name: 'Export season', rail: 'Empty freight cars go back out. The station master buys goods in bulk for other cities' },
};
/** A year is three seasons of a few days each. It starts in the export season. */
export function seasonOf(day: number): { season: Season; left: number; next: Season } {
  const len = SMUGGLING.season, i = Math.floor((day - 1) / len), k = (i + 2) % 3;
  return { season: SEASONS[k], left: len - ((((day - 1) % len) + len) % len), next: SEASONS[(k + 1) % 3] };
}
const ok = (text: string): Result => ({ ok: true, text }), no = (text: string): Result => ({ ok: false, text });
const lower = (k: Item) => ITEMS[k].name.toLowerCase();
export const VIA = { rail: { name: 'the station', title: 'Station master', at: 'on the platform' }, sea: { name: 'the docks', title: 'Dockmaster', at: 'at the end of the pier' } } as const;

// ---------- the people ----------
export const contact = (sim: Sim, via: Via): Person => sim.state.people[sim.state.x.smuggling.who[via]];
/** Which way in this person runs, if any. */
export const runs = (sim: Sim, p: Person): Via | null => VIAS.find(v => sim.state.x.smuggling.who[v] === p.id) ?? null;
/** Where somebody with a business works, by name, and the door to walk to. The two contacts and the hall's buyer have no shop of their own, but a room. */
const roomOf = (sim: Sim, p: Person): Via | null => runs(sim, p) ?? (buyer(sim) === p ? 'sea' : null);
export const workplace = (sim: Sim, p: Person) => { const v = roomOf(sim, p); return v ? `the ${ROOMS[v].toLowerCase()}` : isDriver(sim, p) ? 'a taxi' : sim.lotName(p.lot); };
export const doorstep = (sim: Sim, p: Person) => { const v = roomOf(sim, p); return lotPoint(sim.city.lots[lotOf(v ? roomFor(sim, v) : p.lot)], 0); };
const corners = new WeakMap<object, Record<Via, number>>();
const cornerOf = (sim: Sim, via: Via) => { let c = corners.get(sim.city); if (!c) corners.set(sim.city, c = Object.fromEntries(VIAS.map(v => { const { contact: q } = landingOf(sim.city, v); return [v, nearestCornerId(sim.city, q.x, q.z)]; })) as Record<Via, number>); return c[via]; };
export const districtOf = (sim: Sim, via: Via) => sim.city.corners[cornerOf(sim, via)].district;
/** Whose turf the station or the docks are on. */
export const holder = (sim: Sim, via: Via) => sim.control(cornerOf(sim, via));
/** The station in your turf brings one more person looking for work. */
export const stationCrew = (sim: Sim) => (holder(sim, 'rail') === 0 ? SMUGGLING.crew : 0);
/** What everything costs through here: less on your own turf, more where a gang wants its cut. */
export const toll = (sim: Sim, via: Via) => { const h = holder(sim, via); return (h === 0 ? SMUGGLING.mine : h > 0 ? SMUGGLING.theirs : 1) * sim.bend('port'); };

/** Two people are added to every city the first time it is loaded, with friends nearby who can vouch for you. */
function arrive(sim: Sim) {
  const s = sim.state, x = s.x.smuggling; if (x.who.rail >= 0) return;
  const rng = new Rng(s.seed ^ 0x2f6e2b1), names = makeNamer(rng), at = (lot: number) => lotPoint(sim.city.lots[lotOf(lot)], 0);
  for (const via of VIAS) {
    const { contact: q } = landingOf(sim.city, via), far = (lot: number) => { const p = at(lot); return dist2(p.x, p.z, q.x, q.z); };
    const lot = sim.city.lots.filter(l => !l.grown && !l.biz && !l.mark).reduce((a, b) => (far(a.id) < far(b.id) ? a : b)).id, id = s.people.length;
    const p: Person = { id, first: names.first(), last: names.surname(), family: 20000 + id, job: 'owner', lot, rel: 0, favors: 0, progress: 0, links: [], memory: [], met: false, chatDay: -1, leanDay: -9, look: rng.int(0, 1e6), crew: null, post: -1 };
    const near = s.people.filter(o => o.job === 'owner' && sim.bizAt(o.lot)?.owner === o.id).sort((a, b) => far(a.lot) - far(b.lot)).slice(0, SMUGGLING.friends);
    s.people.push(p); for (const o of near) { p.links.push({ id: o.id, good: true }); o.links.push({ id, good: true }); }
    x.who[via] = id;
  }
}

// ---------- getting in ----------
export const paidOff = (sim: Sim, via: Via) => sim.state.bribedUntil[districtOf(sim, via)] > sim.now();
/** What still stands between the player and a contact. */
export const steps = (sim: Sim, via: Via) => [
  { text: `Get ${contact(sim, via).first} to trust you`, done: contact(sim, via).rel >= sim.trustFor('deal', contact(sim, via)) },
  { text: `Pay an officer in ${sim.city.districts[districtOf(sim, via)].name} to look away`, done: paidOff(sim, via) },
  { text: `Hand over ${money(SMUGGLING.entry)} for the transit police`, done: sim.state.x.smuggling.open[via] },
];
export function openUp(sim: Sim, via: Via): Result {
  const s = sim.state, x = s.x.smuggling, p = contact(sim, via);
  if (x.open[via]) return no('You are already in business.');
  if (p.rel < sim.trustFor('deal', p)) return no(`${p.first} doesn't know you well enough to talk about that.`);
  if (!paidOff(sim, via)) return no(`"Not while the precinct in ${sim.city.districts[districtOf(sim, via)].name} is watching. Pay them first."`);
  if (s.dirty < SMUGGLING.entry) return no(`It takes ${money(SMUGGLING.entry)} to keep the transit police quiet.`);
  s.dirty -= SMUGGLING.entry; x.open[via] = true; sim.bump('smuggling'); sim.feel(p, 5, 'You paid the transit police together');
  return ok(via === 'rail' ? `"The gate to the platform is open for you. Mind the season."` : `"Bring me something to trade and I'll show you what a boat is good for."`);
}
/** Why nothing can be done here at the moment, or an empty string. */
export function closed(sim: Sim, via: Via): string {
  const x = sim.state.x.smuggling, p = contact(sim, via);
  if (!x.open[via]) return 'You are not in business here yet.';
  if (p.rel < 0) return `${p.first} won't deal with you after what you did.`;
  return '';
}

// ---------- goods, wherever they are ----------
/** Goods come from your hands and pockets, and the car if it stands close by, or from the racks of a place of yours by driver. */
export type Source = { car: boolean } | { from: Biz } | { van: Partial<Record<Item, number>> };
export function have(sim: Sim, k: Item, src: Source) { return 'van' in src ? src.van[k] ?? 0 : 'from' in src ? Math.floor(src.from.store[k]) : sim.carrying(k) + (src.car ? sim.state.trunk.reduce((n, c) => n + (c.item === k ? c.n : 0), 0) : 0); }
export function spendFrom(sim: Sim, k: Item, n: number, src: Source) {
  const s = sim.state; if ('from' in src) { src.from.store[k] -= n; return; } if ('van' in src) { src.van[k] = (src.van[k] ?? 0) - n; return; }
  const me = Math.min(n, sim.carrying(k)); sim.spend(k, me); n -= me;
  for (const c of s.trunk) if (c.item === k && n > 0) { const a = Math.min(n, c.n); c.n -= a; n -= a; }
  s.trunk = s.trunk.filter(c => c.furn || c.n > 0);
}
/** Places a driver can go to: yours, with a rack in the room. */
export const depots = (sim: Sim) => sim.owned().filter(b => b.status === 'owned' && sim.furnIn(b.lot).some(f => FURN[f.kind].stores));
const fare = (o: { to?: number } | Source) => (('from' in o) || ('to' in o && (o.to ?? -1) >= 0) ? SMUGGLING.driver : 0);

// ---------- shipments ----------
export const coming = (sim: Sim, via: Via) => sim.state.x.smuggling.ships.find(h => h.via === via);
/** The chance that somebody in uniform takes an interest in a shipment. */
export function risk(sim: Sim, via: Via) {
  const R = SMUGGLING.risk, cut = sim.state.x.brokers?.customsTip ? 0.5 : 1;
  return clamp((R.base + sim.state.heat[districtOf(sim, via)] * R.heat + stageOf(sim) * R.feds) * (paidOff(sim, via) ? R.bribed : 1) * law(sim).patrols * cut, 0, R.most);
}
function send(sim: Sim, via: Via, item: Item, n: number, to: number) {
  const x = sim.state.x.smuggling; x.ships.push({ id: x.next++, via, item, n, due: sim.now() + SMUGGLING.hours[via], to, crates: [], until: 0, watched: false }); sim.bump(`ships:${via}`);
  if (sim.state.x.brokers?.customsTip) sim.state.x.brokers.customsTip = false;
  return `${n} ${lower(item)} will be ${to >= 0 ? `on the road to ${sim.lotName(to)}` : VIA[via].at} in ${SMUGGLING.hours[via]} hours.`;
}
const busy = (sim: Sim, via: Via) => (coming(sim, via) ? 'One shipment at a time. The last one has not been dealt with.' : '');
export interface Offer { item: Item; n: number; cost: number }
/** What can be sent for today. The railway only in its season, the docks one kind a day once you have shown you can trade. */
export function imports(sim: Sim, via: Via): Offer[] {
  const I = SMUGGLING.imports, { season } = seasonOf(sim.state.day), offer = (item: Item, budget: number, share: number): Offer => { const n = Math.round(budget / (ITEMS[item].price * share)); return { item, n, cost: Math.round((n * ITEMS[item].price * share * toll(sim, via) * sim.bend('cost', contact(sim, via))) / 10) * 10 }; };
  if (via === 'rail') return season === 'imports' ? I.rail.map(k => offer(k, I.railCost, I.railShare)) : [];
  return sim.state.x.smuggling.swaps ? [offer(cargo(sim.state.day), I.seaCost, I.seaShare[season])] : [];
}
/** What the boats carry on a given day. */
export const cargo = (day: number): Item => SMUGGLING.imports.sea[(((day - 1) % SMUGGLING.imports.sea.length) + SMUGGLING.imports.sea.length) % SMUGGLING.imports.sea.length];
export function sendFor(sim: Sim, via: Via, item: Item, to = -1): Result {
  const why = closed(sim, via) || busy(sim, via); if (why) return no(why);
  const o = imports(sim, via).find(q => q.item === item), s = sim.state; if (!o) return no('Not today.');
  const cost = o.cost + fare({ to }); if (s.dirty < cost) return no(`You need ${money(cost)}.`);
  s.dirty -= cost; sim.feel(contact(sim, via), 2, 'You had a shipment sent in'); return ok(send(sim, via, item, o.n, to));
}
/** At the docks: a load of something plain, and some cash, for a load of something better. */
export const swapCost = (sim: Sim) => Math.round((SMUGGLING.swapCost * toll(sim, 'sea') * sim.bend('cost', contact(sim, 'sea'))) / 10) * 10;
export function swap(sim: Sim, i: number, src: Source, to = -1): Result {
  const why = closed(sim, 'sea') || busy(sim, 'sea'); if (why) return no(why);
  const w = SMUGGLING.swaps[i], s = sim.state, cost = swapCost(sim) + fare(src) + fare({ to });
  if (have(sim, w.give, src) < w.n) return no(`You need ${w.n} ${lower(w.give)}.`);
  if (s.dirty < cost) return no(`You need ${money(cost)}.`);
  s.dirty -= cost; spendFrom(sim, w.give, w.n, src); s.x.smuggling.swaps++; sim.feel(contact(sim, 'sea'), 3, 'You traded at the docks');
  return ok(send(sim, 'sea', w.get, w.m, to));
}
/** What the station master buys today, only in the export season. */
export function exports(sim: Sim): { item: Item; price: number; left: number }[] {
  const s = sim.state, E = SMUGGLING.exports, x = s.x.smuggling; if (seasonOf(s.day).season !== 'exports') return [];
  const rng = new Rng((s.seed ^ Math.imul(s.day + 5, 0x9e3779b1)) >>> 0);
  return rng.shuffle([...E.goods]).slice(0, E.kinds).map(item => ({ item, price: Math.round((ITEMS[item].price * E.pays * sim.bend('price', contact(sim, 'rail')) * eventSellPriceMult(sim, item, undefined, districtOf(sim, 'rail'))) / toll(sim, 'rail')), left: Math.max(0, Math.round(E.worth / ITEMS[item].price) - (x.soldDay === s.day ? x.sold[item] ?? 0 : 0)) }));
}
export function sendOut(sim: Sim, item: Item, src: Source): Result {
  const why = closed(sim, 'rail'); if (why) return no(why);
  const o = exports(sim).find(q => q.item === item), s = sim.state, x = s.x.smuggling; if (!o) return no('Nobody is asking for that today.');
  const n = Math.min(o.left, have(sim, item, src)), total = n * o.price - fare(src);
  if (n < 1) return no(o.left ? "You don't have any here." : 'The car is full. Come back tomorrow.'); if (total <= 0) return no('That would not even pay the driver.');
  if (x.soldDay !== s.day) { x.soldDay = s.day; x.sold = {}; }
  spendFrom(sim, item, n, src); x.sold[item] = (x.sold[item] ?? 0) + n; s.dirty += total; noteSold(sim, 'from' in src ? src.from.lot : OWN, item, n, total); sim.bump('sales'); sim.bump('ships:rail'); sim.bump('earned', total); if (contraband(sim, item)) sim.crime(districtOf(sim, 'rail'), 3); dealt(sim, item, n);
  sim.feel(contact(sim, 'rail'), 1, `You sent ${n} ${lower(item)} out of town`); return ok(`${n} ${lower(item)} on their way out of town for ${money(total)}.`);
}

/** The hour has come: a driver gets through or doesn't, or the crates are set down and wait. */
function land(sim: Sim, h: Shipment) {
  const s = sim.state, x = s.x.smuggling, caught = sim.rng.chance(risk(sim, h.via)), what = `${h.n} ${lower(h.item)}`; x.landed[h.via] = sim.now();
  const drop = (n: number, at: { x: number; y: number; z: number }) => { const id = s.nextId++; s.crates.push({ id, item: h.item, furn: null, n, x: at.x, y: at.y, z: at.z }); return id; };
  if (h.to >= 0) {
    x.ships = x.ships.filter(o => o !== h);
    if (caught) { sim.crime(districtOf(sim, h.via), SMUGGLING.heat); evidence(sim, 'found', `A driver stopped with ${what}`, SMUGGLING.proof); sim.say(`Police stopped the driver from ${VIA[h.via].name} and took ${what}`, 'bad'); return; }
    const b = sim.bizAt(h.to), n = b?.faction === 0 ? Math.min(h.n, Math.max(0, sim.storeRoom(b))) : 0; if (b) b.store[h.item] += n;
    const p = lotPoint(sim.city.lots[lotOf(h.to)], -1.6); for (let left = h.n - n; left > 0; left -= ITEMS[h.item].crate) drop(Math.min(left, ITEMS[h.item].crate), { x: p.x, y: 0.2, z: p.z });
    sim.say(`${what} came in at ${sim.lotName(h.to)}${n < h.n ? '. What did not fit on the racks is outside' : ''}`, 'good'); return;
  }
  const { slots } = landingOf(sim.city, h.via); let left = h.n;
  for (let i = 0; left > 0; i++) { const n = Math.min(left, ITEMS[h.item].crate), q = slots[i % slots.length]; h.crates.push(drop(n, { ...q, y: q.y + 0.05 + Math.floor(i / slots.length) * 0.4 })); left -= n; }
  h.watched = caught; h.until = sim.now() + SMUGGLING.waits;
  sim.say(`${what} landed ${VIA[h.via].at}. Fetch them within ${SMUGGLING.waits} hours`, 'good');
  // A contact who likes you passes on what they see.
  if (caught && contact(sim, h.via).rel >= SMUGGLING.warns) sim.say(`${contact(sim, h.via).first} calls: "Two officers are hanging around your crates. Watch yourself."`, 'bad');
}
/** Crates of a shipment that nobody has carried off yet. */
export function untouched(sim: Sim, h: Shipment) { const { zone: k, y } = landingOf(sim.city, h.via); return sim.state.crates.filter(c => h.crates.includes(c.id) && Math.abs(c.y - y) < 2.5 && c.x > k.x0 && c.x < k.x1 && c.z > k.z0 && c.z < k.z1); }
/** One of the crew takes what has landed into a van, as far as it fits. They leave crates alone that somebody is watching. Returns how many goods, or -1 for those. */
export function pickUpLanded(sim: Sim, via: Via, cargo: Partial<Record<Item, number>>, room: number): number {
  const h = sim.state.x.smuggling.ships.find(q => q.via === via && q.until > sim.now()), crates = h ? untouched(sim, h) : []; if (!crates.length) return 0; if (h!.watched) return -1;
  let got = 0; for (const c of crates) { const n = Math.min(c.n, room - got); if (n < 1) break; c.n -= n; got += n; cargo[h!.item] = (cargo[h!.item] ?? 0) + n; }
  sim.state.crates = sim.state.crates.filter(c => c.n > 0 || !crates.includes(c)); return got;
}
/** What is left when the time is up goes to the lost property of the transit police. */
function clear(sim: Sim, h: Shipment) {
  const s = sim.state, left = untouched(sim, h);
  s.crates = s.crates.filter(c => !left.includes(c)); s.x.smuggling.ships = s.x.smuggling.ships.filter(o => o !== h);
  if (left.length) sim.say(`The transit police cleared away ${left.length} of your crates ${VIA[h.via].at}`, 'bad');
}

// ---------- the armory ----------
/** Guns the railway police keep, that no pawn shop sells, and one everybody can use. */
export const ARMORY: WeaponId[] = ['shotgun', 'smg', 'carbine', 'rifle', 'magnum', 'pistol'];
export type Rack = { gun: WeaponId } | { rounds: number } | { guns: number };
/** The five lockers: guns you don't have yet first, then cases of guns to sell on, then rounds. */
export function racks(sim: Sim): Rack[] {
  const A = SMUGGLING.armory, out: Rack[] = ARMORY.filter(k => !hasWeapon(sim, k)).slice(0, 3).map(gun => ({ gun }));
  while (out.length < 3) out.push({ guns: A.guns }); out.push({ rounds: A.rounds }, { rounds: A.rounds }); return out;
}
export const rackName = (r: Rack) => ('gun' in r ? WEAPONS[r.gun].name : 'guns' in r ? `Case of ${r.guns} handguns` : `${r.rounds} rounds`);
export function armoryShut(sim: Sim): string {
  const s = sim.state, why = closed(sim, 'rail'); if (why) return why;
  if (seasonOf(s.day).season !== 'guns') return 'The lockers are empty until gun season.';
  return s.x.smuggling.raided === s.day ? 'Once a day is all they will overlook.' : '';
}
/** The patrol takes a walk. What happens on the platform after that is up to the player. */
export function payPatrol(sim: Sim): Result {
  const s = sim.state, why = armoryShut(sim), cost = SMUGGLING.armory.cost; if (why) return no(why);
  if (s.dirty < cost) return no(`The patrol wants ${money(cost)} to go for a walk.`);
  s.dirty -= cost; s.x.smuggling.raided = s.day; sim.bump('armory'); return ok(`"They're off for a smoke. The lockers are at the far end of the platform. Go!"`);
}
/** One gun a visit. Rounds can be taken as long as there is time. */
export function loot(sim: Sim, r: Rack, at: { x: number; y: number; z: number }): Result {
  sim.crime(districtOf(sim, 'rail'), 'rounds' in r ? 1 : SMUGGLING.armory.heat);
  if ('gun' in r) return giveWeapon(sim, r.gun, SMUGGLING.armory.loaded);
  if ('rounds' in r) { sim.state.weapons.ammo += r.rounds; return ok(`${r.rounds} rounds.`); }
  sim.give({ item: 'guns', furn: null, n: r.guns }, at); return ok(`${r.guns} handguns. Gangs, pawn shops and chop shops want them.`);
}

export const smuggling = {
  fresh: (): Smuggling => ({ who: { rail: -1, sea: -1 }, open: { rail: false, sea: false }, ships: [], next: 1, landed: { rail: -99, sea: -99 }, swaps: 0, raided: -9, sold: {}, soldDay: -1 }),
  ready: arrive, crewRoom: stationCrew,
  flow(sim) {
    const x = sim.state.x.smuggling, now = sim.now(); if (!x.ships.length) return;
    for (const h of [...x.ships]) {
      if (!h.until) { if (now >= h.due) land(sim, h); }
      else if (now >= h.until || !sim.state.crates.some(c => h.crates.includes(c.id))) clear(sim, h);
    }
  },
  day(sim) {
    const s = sim.state, x = s.x.smuggling, a = seasonOf(s.day), b = seasonOf(s.day - 1);
    if (x.open.rail && a.season !== b.season) sim.say(`${SEASON_NAMES[a.season].name} has started at the station`);
  },
} satisfies Feature<Smuggling>;
