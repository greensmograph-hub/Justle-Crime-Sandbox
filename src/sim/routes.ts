import { lotsSell } from './carlots';
import { mouthOf, waysAt } from '../world/country';
import { handsFull, settleHand } from './dolly';
import { winBack } from './hotcar';
import { money } from '../core/money';
import { noteSold, OWN } from './tally';
import { dueIn } from './schedule';
import { clamp, dist2, hashSeed } from '../core/rng';
import { DOCK_DEPTH, ROAD_HALF, SIDEWALK, lotOf, lotPoint, nearestCornerId, outwardYaw, type City } from '../world/city';
import { BIZ, DAY_SECONDS, FURN, ITEMS, ITEM_KEYS, MATERIALS, PRODUCTS, TIERS, type Gang, type Item } from './data';
import type { Harm } from './damage';
import type { Feature } from './features';
import { denAt, denLots, putBank, takeBank } from './gambling';
import { frontAt, payersOf, settle, tillOf } from './fronts';
import { pierOf, type Via } from '../world/landings';
import { CREW, arrest, away, cutOf, learn, plight } from './crew';
import { contraband, law } from './laws';
import { VIA, closed, exports, pickUpLanded, sendOut } from './smuggling';
import { looksAway } from './precinct';
import { atPeace } from './rivals';
import type { Biz, Person, Result, Sim } from './sim';

/**
 * Rounds the player plans stop by stop, and the cars and vans the crew drive them in. After City of Gangsters: one car for
 * each of the crew, vans need parking, orders say "until there are 40" or "leave 10 behind", wear slows a driver down, and
 * whatever is on board is lost when the police pull them over. Vans really cross the city: the street draws them where they are.
 */
export interface Van {
  id: number; kind: string; color: number; /** 0 new, 1 broken down. */ wear: number; /** Where the crashes left their mark. The rest of the wear is miles. */ harm?: Harm; /** Person id, or -1. */ driver: number; x: number; z: number; yaw: number;
  /** Taken off the street, so it never sells for much. `hot` until it is resprayed. */ stolen: boolean; hot: boolean; /** When a stolen one was taken, for when the player is at its wheel. */ since?: number;
  cargo: Partial<Record<Item, number>>; cash: number; run: Run | null; /** The player is sitting in it. */ taken?: boolean;
}
export interface Run {
  route: number; stop: number; /** Points still to pass, the last one being the stop. */ path: Leg[]; /** Hours left of standing still. */ wait: number;
  state: 'drive' | 'work' | 'rest' | 'held' | 'broken'; /** The driver is on the job until then. Each hour of `shift` moves it on. */ until: number; /** Something was done on this lap. */ busy: boolean; /** When this round began, or -1. */ since: number; /** Has waited for this round already. */ rested: boolean; /** On the way back to park. */ home: boolean;
}
export type Do = 'load' | 'unload' | 'sell' | 'buy' | 'settle' | 'wash' | 'house' | 'collect' | 'repair' | 'call';
/** all: everything there is. upto: until the van (load, buy) or the place (unload) has n. leave: all but n. */
export type Rule = 'all' | 'upto' | 'leave';
export interface Order { do: Do; /** null is whatever makes sense there. */ item: Item | null; rule: Rule; n: number }
/** `at` is a place id, or the name of a stop another feature added to STOPS. */
export interface Stop { at: number | string; orders: Order[]; off?: boolean; /** What happened last time. */ last?: string }
export interface Route { id: number; name: string; driver: number; stops: Stop[]; /** Cash the driver keeps for buying. */ float: number; /** Hours between rounds, 0 for non-stop. */ every: number; today: number; yesterday: number; total: number }
export interface Haulage { vans: Van[]; list: Route[]; next: number }

/** `room` is in single goods. `pace` is metres a real second in traffic. Big ones need a parking space at a garage. */
export interface Model { cost: number; room: number; pace: number; big: boolean }
const mo = (cost: number, room: number, pace: number, big = false): Model => ({ cost, room, pace, big });
export const FLEET: Record<string, Model> = {
  hatch: mo(700, 40, 9), sedan: mo(900, 50, 9), wagon: mo(1300, 65, 8.8), coupe: mo(1600, 20, 11), pickup: mo(1700, 90, 8, true), van: mo(2600, 120, 7.6, true), truck: mo(4200, 180, 7, true),
};
export const ROUTES = {
  stops: 14, /** Share of the price the driver brings back. */ share: 0.9,
  /** Hours to pull up, and for each order carried out. */ halt: 0.08, order: 0.16, /** Rest after a round where nothing was done. */ slack: 3,
  wear: 0.00006, /** Above this a vehicle is slow, and police notice it. */ worn: 0.5, /** A garage has nothing to do below this. */ fine: 0.3,
  /** Rival corners are crossed at this pace. */ rival: 0.5, /** Odds of being pulled over at each stop, at full heat, with contraband aboard. */ police: 0.16, hot: 2.2, bribed: 0.15, held: 10, fine$: 60,
  repair: [30, 150] as [number, number], ownRepair: 0.4, tow: 2, respray: 150, used: 0.6, /** What dealers and chop shops give for one. */ dealer: 0.25, scrap: 0.4, stolenCap: 150,
  /** Van spaces everybody starts with, for each garage or chop shop owned or held as a front, for a lock-up or warehouse, and for holding the corner by the rail station. */ spaces: { start: 1, owned: 2, front: 1, unit: 1, station: 2 }, /** A runner with a car carries this much more. */ runner: 1.5,
};
/** Metres covered in an hour at one metre a real second. */
const HOUR = DAY_SECONDS / 24;

/** Places outside the shops where a van can call, added by other features: a station, a dock. `visit` moves goods and cash in and out of the van and says what was done, or null when there was nothing to do. */
export interface Hub { id: string; name(sim: Sim): string; /** Where the van pulls up, in the middle of a road. */ point(sim: Sim): { x: number; z: number }; /** Whether it can be put on a route yet. */ open?(sim: Sim): boolean; visit(sim: Sim, van: Van, by: Person): { text: string; earned?: number } | null }
/** The station and the docks. A van fetches what has landed, and sells to the station master in the export season. */
const landing = (via: Via, point: Hub['point']): Hub => ({
  id: via, name: () => (via === 'rail' ? 'The station' : 'The docks'), point, open: sim => sim.state.x.smuggling.open[via],
  visit(sim, v) {
    if (closed(sim, via)) return null; const said: string[] = []; let earned = 0;
    // Sold first, so that there is room for what came in.
    if (via === 'rail') { earned = purse(sim, v, 0, () => { for (const { item } of exports(sim)) sendOut(sim, item, { van: v.cargo }); }); if (earned) said.push(`Sold goods for ${money(earned)}`); }
    const got = pickUpLanded(sim, via, v.cargo, roomIn(v)); if (got) said.push(got > 0 ? `Picked up ${got}` : `Officers were watching the crates ${VIA[via].at}`);
    return said.length ? { text: said.join('. '), earned } : null;
  },
});
export const STOPS: Hub[] = [
  landing('rail', ({ city: { rail: r } }) => (r.axis === 'z' ? { x: r.at, z: r.station } : { x: r.station, z: r.at })),
  landing('sea', ({ city }) => { const [x, z] = pierOf(city).at(0, -DOCK_DEPTH - ROAD_HALF); return { x, z }; }),
];
/** Money waiting at the player's places, or owed to them, added by the feature that keeps it. `settle` works on `state.dirty`, which holds the driver's cash meanwhile. */
export interface Pickup { at(sim: Sim, lot: number): boolean; settle(sim: Sim, lot: number, by: Person): Result }
export const PICKUPS: Pickup[] = [
  { at: (sim, lot) => !!frontAt(sim, lot) || tillOf(sim, lot) !== 0 || (sim.bizAt(lot)?.faction === 0 && payersOf(sim, lot).length > 0), settle: (sim, lot, by) => settle(sim, lot, by) },
];
const hubOf = (at: number | string) => STOPS.find(h => h.id === at);
/** Vans the street is holding up: somebody is standing in front of them. Set every frame, never saved. */
export const blocked = new Set<number>();
/** Vans whose driver is on foot. A stop's work goes on, but they don't drive off. Set by the street, never saved. */
export const afoot = new Set<number>();

const ok = (text: string): Result => ({ ok: true, text }), no = (text: string): Result => ({ ok: false, text });
export const haul = (sim: Sim): Haulage => sim.state.x.routes;
export const vanOf = (sim: Sim, p: Person | number) => { const id = typeof p === 'number' ? p : p.id; return id < 0 ? undefined : haul(sim).vans.find(v => v.driver === id); };
export const routeOf = (sim: Sim, p: Person) => haul(sim).list.find(r => r.driver === p.id);
export const running = (sim: Sim, r: Route) => haul(sim).vans.find(v => v.run?.route === r.id && !v.run.home);
/** Whether somebody is out with a van, so nothing else should be asked of them. */
export const onRoad = (sim: Sim, p: Person) => !!vanOf(sim, p)?.run;
export const load = (v: Van) => ITEM_KEYS.reduce((n, k) => n + (v.cargo[k] ?? 0), 0);
export const roomIn = (v: Van) => FLEET[v.kind].room - load(v);
export const stopName = (sim: Sim, at: Stop['at']) => (typeof at === 'number' ? sim.lotName(at) : hubOf(at)?.name(sim) ?? 'a place that is gone');

// ---------- parking ----------
export function parking(sim: Sim) {
  const S = ROUTES.spaces, { vans } = haul(sim); let big = S.start;
  for (const b of sim.owned()) {
    const k = sim.kind(b); if (k === 'garage' || k === 'chop') big += b.status === 'owned' ? S.owned : S.front;
    if (b.lot > 999 && sim.city.lots[lotOf(b.lot)] && /^(lock-up|warehouse)/.test(sim.lotName(b.lot))) big += S.unit;
  }
  const { rail } = sim.city, at = rail.axis === 'z' ? [rail.at, rail.station] : [rail.station, rail.at]; if (sim.control(nearestCornerId(sim.city, at[0], at[1])) === 0) big += S.station;
  const isBig = (v: Van) => FLEET[v.kind].big;
  return { cars: Math.max(1, sim.crew().length), big, usedCars: vans.filter(v => !isBig(v)).length, usedBig: vans.filter(isBig).length };
}
/** Why there is no room for one more of these, or null. */
export function noSpace(sim: Sim, kind: string): string | null {
  const p = parking(sim);
  if (FLEET[kind].big) return p.usedBig < p.big ? null : 'No parking space left for a van. Garages, chop shops, lock-ups and warehouses add some.';
  return p.usedCars < p.cars ? null : 'One car for each of your crew. Hire somebody to drive it first.';
}

// ---------- buying, selling and mending ----------
export interface Offer { kind: string; cost: number; wear: number }
/** What stands on the forecourt. It changes every three days. Chop shops sell worn ones for less. */
export function forecourt(sim: Sim, b: Biz): Offer[] {
  const used = sim.kind(b) === 'chop', kinds = Object.keys(FLEET), spell = Math.floor(sim.state.day / 3), h = (n: number) => hashSeed(`${sim.state.seed}/${b.lot}/${spell}/${n}`);
  if (!used && (sim.kind(b) !== 'garage' || lotsSell(sim))) return [];
  const picked = kinds.filter((_, i) => h(i) % 100 < 55); if (!picked.some(k => FLEET[k].big)) picked.push(['pickup', 'van'][h(20) % 2]);
  return picked.map((kind, i) => ({ kind, cost: Math.round((FLEET[kind].cost * (used ? ROUTES.used : 1) * law(sim).vehicles) / 10) * 10, wear: used ? 0.4 + (h(40 + i) % 25) / 100 : 0 }));
}
const add = (sim: Sim, v: Omit<Van, 'id' | 'driver' | 'cargo' | 'cash' | 'run'>): Van => { const H = haul(sim), van: Van = { id: H.next++, driver: -1, cargo: {}, cash: 0, run: null, ...v }; H.vans.push(van); return van; };
/** Paid in cash, and left outside the shop. */
export function buyVan(sim: Sim, b: Biz, kind: string): Result {
  const o = forecourt(sim, b).find(q => q.kind === kind); if (!o) return no('That one has gone.');
  const full = noSpace(sim, kind); if (full) return no(full);
  if (sim.state.dirty < o.cost) return no(`You need ${money(o.cost)} in cash.`);
  sim.state.dirty -= o.cost; b.till += Math.min(o.cost, 1000) * 0.2;
  add(sim, { kind, color: hashSeed(`${b.lot}/${haul(sim).next}`) % 97, wear: o.wear, stolen: false, hot: false, ...kerbOf(sim.city, b.lot) });
  return ok('It is parked outside. Give it to one of your crew.');
}
/** A car the player stole becomes the crew's. Everybody is still looking for it. */
export function keepStolen(sim: Sim, c: { kind: string; color: number; damage: number; harm?: Harm; x: number; z: number; yaw: number; hot?: { since: number } }): Result {
  if (c.harm?.burnt || c.harm?.fire) return no('Nobody is going to drive that.');
  if (!FLEET[c.kind]) return no('Too easy to recognise. The crew need something plain.');
  const full = noSpace(sim, c.kind); if (full) return no(full);
  add(sim, { kind: c.kind, color: c.color, wear: clamp(c.damage, 0, 0.95), harm: c.harm, stolen: true, hot: true, since: c.hot?.since, x: c.x, z: c.z, yaw: c.yaw });
  return ok('The crew can use it. A respray would stop the police looking for it.');
}
export function sellPrice(sim: Sim, b: Biz, v: Van) { const n = Math.round(FLEET[v.kind].cost * (sim.kind(b) === 'chop' ? ROUTES.scrap : ROUTES.dealer) * (1 - v.wear * 0.7) * law(sim).vehicles); return v.stolen ? Math.min(ROUTES.stolenCap, n) : n; }
export function sellVan(sim: Sim, b: Biz, v: Van): Result {
  if (v.run || v.taken) return no('It is out on the road.');
  if (load(v) || v.cash >= 1) return no('Empty it first.');
  const n = sellPrice(sim, b, v); sim.state.dirty += n; drop(sim, v); return ok(`Sold for ${money(n)}.`);
}
function drop(sim: Sim, v: Van) { const H = haul(sim); H.vans = H.vans.filter(x => x !== v); }
export const mendCost = (v: Van, share = 1) => Math.round((ROUTES.repair[0] + ROUTES.repair[1] * v.wear) * share);
/** Garages and chop shops mend for anybody they don't dislike, and for less when they are the player's. Null when they won't. */
export function mendsFor(sim: Sim, b: Biz | undefined): number | null { return !b || !['garage', 'chop'].includes(sim.kind(b)) || sim.offline(b) || b.status === 'shut' ? null : b.faction === 0 ? ROUTES.ownRepair : b.faction === -1 && sim.state.people[b.owner].rel >= 0 ? 1 : null; }
function mended(v: Van) { v.wear = 0; delete v.harm; if (v.run?.state === 'broken') { v.run.state = 'drive'; v.run.wait = 0; } }
/** Pays a tow truck to fix it wherever it is, which costs more than a garage. */
export function tow(sim: Sim, v: Van): Result {
  const n = mendCost(v, ROUTES.tow); if (v.wear < ROUTES.fine) return no('There is nothing wrong with it.');
  if (sim.state.dirty < n) return no(`You need ${money(n)}.`); sim.state.dirty -= n; mended(v); return ok('Good as new.');
}
export function mendAt(sim: Sim, b: Biz, v: Van): Result {
  const share = mendsFor(sim, b); if (share === null) return no("They won't touch it.");
  const n = mendCost(v, share); if (sim.state.dirty < n) return no(`You need ${money(n)}.`); sim.state.dirty -= n; mended(v); return ok('Good as new.');
}
export function respray(sim: Sim, v: Van): Result {
  if (!v.hot) return no('Nobody is looking for it.'); if (sim.state.dirty < ROUTES.respray) return no(`You need ${money(ROUTES.respray)}.`);
  sim.state.dirty -= ROUTES.respray; v.hot = false; v.color += 1; if (v.since !== undefined) winBack(sim, v as { since: number }); return ok('New paint, new plates.');
}
/** Everything a van carries goes to one of the player's places, as far as the racks have room. */
export function emptyInto(sim: Sim, v: Van, b: Biz): Result {
  let n = 0; for (const k of ITEM_KEYS) { const a = Math.min(v.cargo[k] ?? 0, sim.storeRoom(b)); if (a > 0) { b.store[k] += a; v.cargo[k]! -= a; n += a; } }
  const c = Math.floor(v.cash); v.cash = 0; sim.state.dirty += c; return n || c ? ok(`Took ${[n ? `${n} goods` : '', c ? money(c) : ''].filter(Boolean).join(' and ')}.`) : no('Nothing to take, or no room on the racks.');
}

/** Puts the crate in the player's arms into a van. */
export function putIn(sim: Sim, v: Van): Result {
  const h = sim.state.hand; if (!h?.item || h.item === 'parcel') return no('Only goods go in the van.');
  const a = Math.min(h.n, roomIn(v)); if (a < 1) return no('The van is full.');
  v.cargo[h.item] = (v.cargo[h.item] ?? 0) + a; h.n -= a; if (!h.n) sim.state.hand = null; return ok(`Loaded ${a}. ${load(v)} of ${FLEET[v.kind].room} on board.`);
}
export function takeOut(sim: Sim, v: Van, k: Item): Result {
  const full = handsFull(sim); if (full) return no(full); const n = Math.min(v.cargo[k] ?? 0, ITEMS[k].crate); if (n < 1) return no('None left.');
  v.cargo[k]! -= n; sim.state.hand = { item: k, furn: null, n }; settleHand(sim); return ok(`Took ${n} ${ITEMS[k].name.toLowerCase()}.`);
}

// ---------- drivers and plans ----------
/** Hands somebody the keys, or takes them away. Everybody drives one vehicle at most. */
export function giveKeys(sim: Sim, v: Van, p: Person | null): Result {
  if (v.run) return no('It is out on a route. Stop that first.');
  if (p) { const old = vanOf(sim, p); if (old?.run) return no(`${p.first} is out on a route. Stop that first.`); if (old) old.driver = -1; }
  v.driver = p?.id ?? -1; return ok(p ? `${p.first} has the keys.` : 'The keys are on the hook.');
}
export function newRoute(sim: Sim): Route { const H = haul(sim), n = H.next++, r: Route = { id: n, name: `Route ${[...'ABCDEFGHJKLMNPQRSTUVWXYZ'].find(c => !H.list.some(q => q.name === `Route ${c}`)) ?? n}`, driver: -1, stops: [], float: 0, every: 0, today: 0, yesterday: 0, total: 0 }; H.list.push(r); return r; }
export function scrapRoute(sim: Sim, r: Route) { stopRoute(sim, r); const H = haul(sim); H.list = H.list.filter(q => q !== r); }
/** Orders that can be given at a place. */
export function ordersAt(sim: Sim, at: Stop['at']): Do[] {
  if (typeof at === 'string') return ['call'];
  const b = sim.bizAt(at); if (!b) return []; const k = sim.kind(b), spec = BIZ[k], out: Do[] = [];
  if (k === 'bank') return ['wash'];
  if (b.faction === 0 && b.status === 'owned') out.push('settle', 'load', 'unload');
  if (Object.keys(spec.buys).length) out.push('sell'); if (spec.sells.length) out.push('buy');
  if (b.faction === 0 && b.status === 'owned' && spec.launder) out.push('wash');
  if (denLots(sim).includes(at)) out.push('house'); if (PICKUPS.some(q => q.at(sim, at))) out.push('collect'); if (k === 'garage' || k === 'chop') out.push('repair');
  return out;
}
export const order = (what: Do, item: Item | null = null, rule: Rule = 'all', n = 0): Order => ({ do: what, item, rule, n });
/** What most people would want done at a place. */
export function usual(sim: Sim, at: Stop['at']): Order[] {
  const can = ordersAt(sim, at); if (can.includes('settle')) return [...(can.includes('collect') ? [order('collect')] : []), order('settle'), order('load')];
  return can.filter(d => d === 'call' || d === 'collect' || d === 'wash' || d === 'sell' || d === 'repair').slice(0, 2).map(d => order(d));
}
export function addStop(sim: Sim, r: Route, at: Stop['at'], orders = usual(sim, at)): Result {
  if (r.stops.length >= ROUTES.stops) return no(`${ROUTES.stops} stops are as many as anybody can remember.`);
  if (!ordersAt(sim, at).length) return no('There is nothing to do there.');
  r.stops.push({ at, orders }); return ok(`${stopName(sim, at)} is stop ${r.stops.length}.`);
}
/** Moves or removes a stop, and keeps a van on the road heading for the same place. */
export function editStops(sim: Sim, r: Route, change: (s: Stop[]) => void) {
  const v = running(sim, r), next = v && r.stops[v.run!.stop]; change(r.stops); if (!v) return;
  const i = next ? r.stops.indexOf(next) : -1; if (!r.stops.some(s => !s.off)) stopRoute(sim, r); else if (i >= 0 && !next!.off) v.run!.stop = i; else if (v.run!.state !== 'held') head(sim, r, v, Math.max(0, i >= 0 ? i : v.run!.stop)); else v.run!.stop = Math.min(v.run!.stop, r.stops.length - 1);
}
/** A sensible round from one place: load up, visit the best buyers nearby in a loop, have the van looked at, and come back. */
export function draft(sim: Sim, r: Route, base: number, most = 9) {
  const b = sim.bizAt(base)!, goods = new Set<Item>(PRODUCTS.filter(k => b.store[k] > 0)); for (const f of sim.furnIn(base)) for (const k of Object.keys(FURN[f.kind].recipe?.out ?? {}) as Item[]) goods.add(k);
  const from = pointOf(sim, base), far = (x: Biz, p = from) => Math.sqrt(dist2(p.x, p.z, pointOf(sim, x.lot).x, pointOf(sim, x.lot).z));
  const worth = (x: Biz) => [...goods].reduce((n, k) => n + (BIZ[sim.kind(x)].buys[k] ?? 0) * sim.price(x, k), 0) / (120 + far(x));
  const buyers = sim.state.biz.filter(x => x.lot !== base && x.status !== 'shut' && sim.canDeal(x) && worth(x) > 0).sort((x, y) => worth(y) - worth(x)).slice(0, most);
  const garage = sim.state.biz.filter(x => mendsFor(sim, x) !== null).sort((x, y) => far(x) - far(y))[0]; if (garage && !buyers.includes(garage)) buyers.push(garage);
  r.stops = [{ at: base, orders: [order('settle'), order('load')] }]; let at = from;
  while (buyers.length) { buyers.sort((x, y) => far(x, at) - far(y, at)); const x = buyers.shift()!; r.stops.push({ at: x.lot, orders: [...(worth(x) > 0 ? [order('sell')] : []), ...(x === garage ? [order('repair')] : [])] }); at = pointOf(sim, x.lot); }
}
export function startRoute(sim: Sim, r: Route): Result {
  const p = sim.state.people[r.driver], v = vanOf(sim, r.driver);
  if (!p?.crew) return no('Pick a driver first.'); if (away(sim, p)) return no(`${p.first} can't drive: ${plight(sim, p)}.`); if (!v) return no(`${p.first} needs a car or a van.`);
  if (p.crew === 'guard' || p.crew === 'manager' || p.crew === 'hacker') return no(`${p.first} is busy as a ${p.crew}. Take them off that first.`);
  if (v.taken) return no("You're sitting in it."); if (v.run && !v.run.home) return no(`${p.first} is already on the road.`);
  if (!r.stops.some(s => !s.off)) return no('Add a stop first.');
  v.run = { route: r.id, stop: -1, path: [], wait: 0, state: 'drive', until: sim.now() + 1.01, busy: true, since: -1, rested: false, home: false }; onward(sim, r, v);
  return ok(`${p.first} is on the road.`);
}
/** Calls the driver in. They park at the first stop and keep what is on board. */
export function stopRoute(sim: Sim, r: Route) { const v = running(sim, r); if (!v) return; const back = r.stops[0]?.at ?? sim.city.home; v.run!.home = true; if (v.run!.state !== 'broken') { v.run!.state = 'drive'; v.run!.wait = 0; } v.run!.path = way(sim.city, v, pointOf(sim, back)); }

// ---------- getting about ----------
/** Where a van pulls up for a place: the middle of the road outside the door. The street keeps to the right of it. Where the road is closed to cars, that is the nearer end of the alley. */
export function pointOf(sim: Sim, at: Stop['at']): { x: number; z: number } {
  const hub = typeof at === 'string' ? hubOf(at) : undefined; if (hub) return hub.point(sim);
  const p = lotPoint(sim.city.lots[typeof at === 'number' ? lotOf(at) : sim.city.home], -SIDEWALK - ROAD_HALF), a = sim.city.alleys.find(q => p.x > q.x0 && p.x < q.x1 && p.z > q.z0 && p.z < q.z1); if (!a) return p;
  const end = (v: number, lo: number, hi: number) => (v - lo < hi - v ? lo - 2 : hi + 2); return a.x1 - a.x0 > a.z1 - a.z0 ? { x: end(p.x, a.x0, a.x1), z: p.z } : { x: p.x, z: end(p.z, a.z0, a.z1) };
}
/** A place at the kerb outside a building. */
export function kerbOf(city: City, lot: number) { const l = city.lots[lotOf(lot)]; return { ...lotPoint(l, -4.1), yaw: outwardYaw(l) + Math.PI / 2 }; }
/** A point to drive through. One marked `through` is the far end of the bridge or tunnel: the van is taken straight there from the point before it. */
export type Leg = [x: number, z: number, through?: 1];
/** The hours a van takes over the bridge or through the tunnel. */
const TUNNEL_HOURS = 1 / 3;
/** The shortest way by road, as points to drive through. */
export function way(city: City, a: { x: number; z: number }, b: { x: number; z: number }): Leg[] {
  const near = nearestCornerId(city, a.x, a.z), last = nearestCornerId(city, b.x, b.z), C = city.corners, end: [number, number] = [b.x, b.z];
  if (near === last && (Math.abs(a.x - b.x) < 5 || Math.abs(a.z - b.z) < 5)) return [end]; // further along the same street
  const cost = C.map(() => Infinity), from = C.map(() => -1), open = new Set([near]); cost[near] = 0;
  while (open.size) {
    let c = -1; for (const o of open) if (c < 0 || cost[o] < cost[c]) c = o; if (c === last) break; open.delete(c);
    for (const n of waysAt(city, C[c])) { const d = cost[c] + Math.hypot(C[n].x - C[c].x, C[n].z - C[c].z); if (d < cost[n]) { cost[n] = d; from[n] = c; open.add(n); } }
  }
  const out: Leg[] = [end], gates = city.country?.gates;
  for (let c = last; c >= 0; c = from[c]) {
    out.unshift([C[c].x, C[c].z]);
    // The only road between the two gate corners is the crossing: in at one mouth and out of the other.
    const to = gates?.findIndex(g => g.corner === c) ?? -1; if (to < 0 || from[c] !== gates![1 - to].corner) continue;
    const near = mouthOf(city, to ? 0 : 1), there = mouthOf(city, to as 0 | 1); out.unshift([near.x, near.z], [there.x, there.z, 1]);
  }
  return out;
}
/** Sets off for the next stop. A round starts and ends at the first one: the driver rests there until the next is due, then loads up again. */
function onward(sim: Sim, r: Route, v: Van) {
  const run = v.run!, first = r.stops.findIndex(s => !s.off); if (first < 0) return stopRoute(sim, r);
  if (run.stop === first && !run.rested) {
    // Off their shift, the driver goes home between rounds.
    const due = run.since < 0 ? 0 : Math.max(r.every ? run.since + r.every - sim.now() : 0, run.busy ? 0 : ROUTES.slack, dueIn(sim, sim.state.people[v.driver]));
    if (due > 0) { run.wait = due; run.state = 'rest'; run.rested = true; run.path = []; return; }
  }
  if (run.stop === first) { run.since = sim.now(); run.busy = run.rested = false; }
  head(sim, r, v, run.stop + 1);
}
/** Drives to this stop, or to the next one after it that isn't off. */
function head(sim: Sim, r: Route, v: Van, i: number) { const n = r.stops.length, run = v.run!; i %= n; while (r.stops[i].off) i = (i + 1) % n; run.stop = i; run.wait = 0; run.path = way(sim.city, v, pointOf(sim, r.stops[i].at)); run.state = run.state === 'broken' ? 'broken' : 'drive'; }
const slow = (v: Van) => (v.wear > 0.75 ? 0.5 : v.wear > ROUTES.worn ? 0.75 : 1);
function move(sim: Sim, v: Van, hours: number) {
  const run = v.run!, H = haul(sim), p = sim.state.people[v.driver]; let h = hours;
  if (!p?.crew) { sim.say(`Nobody is driving the ${v.kind} any more`, 'bad'); v.run = null; v.driver = -1; park(sim, v, null); return; }
  if (away(sim, p)) return; // hurt or in jail: the van waits for them
  if (sim.now() > run.until || run.state === 'broken' || (blocked.has(v.id) && hours < 0.05)) return; // their hour was needed elsewhere, or the road is
  for (let guard = 0; h > 1e-6 && guard < 60; guard++) {
    if (run.wait > 0) { const t = Math.min(run.wait, h); run.wait -= t; h -= t; if (run.wait > 1e-6) return; const was = run.state; run.wait = 0; run.state = 'drive'; if (was === 'work') { const r = H.list.find(q => q.id === run.route); if (r && !run.home) { onward(sim, r, v); continue; } } }
    const next = run.path[0];
    if (next && afoot.has(v.id) && hours < 0.05) return;
    if (next?.[2]) { v.x = next[0]; v.z = next[1]; run.path.shift(); run.wait = TUNNEL_HOURS; continue; }
    if (!next) {
      const r = H.list.find(q => q.id === run.route);
      if (run.home || !r) { v.run = null; park(sim, v, r?.stops[0]?.at ?? null); return; }
      if (!r.stops[run.stop]) { onward(sim, r, v); continue; }
      run.wait = visit(sim, r, v, p); if (!v.run) return; if (run.wait > ROUTES.held - 1) run.state = 'held'; else run.state = 'work'; continue;
    }
    const d = Math.hypot(next[0] - v.x, next[1] - v.z), turf = sim.control(nearestCornerId(sim.city, next[0], next[1])), pace = FLEET[v.kind].pace * HOUR * slow(v) * (turf > 0 && !atPeace(sim, turf as Gang) ? ROUTES.rival : 1), far = pace * h;
    if (d > 0.01) v.yaw = Math.atan2(-(next[0] - v.x), -(next[1] - v.z));
    const go = Math.min(d, far); v.wear += go * ROUTES.wear; h -= go / pace;
    if (go >= d - 1e-6) { v.x = next[0]; v.z = next[1]; run.path.shift(); } else { v.x += ((next[0] - v.x) * go) / d; v.z += ((next[1] - v.z) * go) / d; }
    if (v.wear >= 1) { v.wear = 1; run.state = 'broken'; sim.say(`${p.first}'s ${v.kind} broke down near ${sim.city.corners[nearestCornerId(sim.city, v.x, v.z)].name}. Go and fix it, or call a tow`, 'bad'); return; }
  }
}
function park(sim: Sim, v: Van, at: Stop['at'] | null) {
  const lot = typeof at === 'number' ? at : sim.city.lots.reduce((a, b) => { const p = lotPoint(a, -4.1), q = lotPoint(b, -4.1); return dist2(p.x, p.z, v.x, v.z) <= dist2(q.x, q.z, v.x, v.z) ? a : b; }).id; Object.assign(v, kerbOf(sim.city, lot));
}

// ---------- at a stop ----------
/** Does something that takes or gives the player's cash with the driver's instead, holding back `keep`. Returns how much the driver is up, or down. */
function purse(sim: Sim, v: Van, keep: number, f: () => void) { const s = sim.state, mine = s.dirty, had = Math.max(0, Math.floor(v.cash - keep)); s.dirty = had; f(); const change = s.dirty - had; s.dirty = mine; v.cash += change; return Math.round(change); }
/** Carries out the orders of a stop. Returns how long it takes, in hours. */
function visit(sim: Sim, r: Route, v: Van, p: Person): number {
  const s = sim.state, stop = r.stops[v.run!.stop], b = typeof stop.at === 'number' ? sim.bizAt(stop.at) : undefined, said: string[] = [], corner = sim.city.corners[nearestCornerId(sim.city, v.x, v.z)], d = corner.district;
  let n = 0; const held = pulledOver(sim, r, v, p, d); if (held) { stop.last = 'Pulled over'; return held; }
  const did = (text: string) => { said.push(text); n++; };
  if (typeof stop.at === 'string') { const got = hubOf(stop.at)?.visit(sim, v, p); if (got) { did(got.text); r.today += got.earned ?? 0; r.total += got.earned ?? 0; } }
  else if (!b || b.status === 'shut' || sim.offline(b)) said.push('Closed');
  else for (const o of stop.orders) {
    const mine = b.faction === 0 && b.status === 'owned';
    if (o.do === 'settle' && mine) {
      const over = Math.floor(v.cash - r.float); if (over > 0) { v.cash -= over; s.dirty += over; did(`Handed over ${money(over)}`); }
      else if (over < 0) { const a = Math.min(-over, Math.max(0, Math.floor(s.dirty))); if (a >= 1) { s.dirty -= a; v.cash += a; did(`Took ${money(a)} for buying`); } }
    } else if (o.do === 'load' && mine) {
      const need: Partial<Record<Item, number>> = {}; if (!o.item) for (const f of sim.furnIn(b.lot)) { const q = FURN[f.kind].recipe?.needs ?? {}; for (const k of Object.keys(q) as Item[]) need[k] = (need[k] ?? 0) + q[k]! * 2; }
      let took = 0; for (const k of o.item ? [o.item] : [...PRODUCTS].sort((x, y) => ITEMS[y].price - ITEMS[x].price)) {
        const spare = b.store[k] - (o.rule === 'leave' ? o.n : need[k] ?? 0), a = Math.floor(Math.min(spare, roomIn(v), o.rule === 'upto' ? o.n - (v.cargo[k] ?? 0) : Infinity)); if (a < 1) continue;
        b.store[k] -= a; v.cargo[k] = (v.cargo[k] ?? 0) + a; took += a;
      }
      if (took) did(`Loaded ${took}`); else said.push(roomIn(v) < 1 ? 'No room left' : 'Nothing to load');
    } else if (o.do === 'unload' && mine) {
      let put = 0; for (const k of o.item ? [o.item] : ITEM_KEYS) { const a = Math.floor(Math.min(v.cargo[k] ?? 0, sim.storeRoom(b), o.rule === 'upto' ? o.n - b.store[k] : Infinity)); if (a < 1) continue; v.cargo[k]! -= a; b.store[k] += a; put += a; }
      if (put) did(`Unloaded ${put}`); else said.push(sim.storeRoom(b) < 1 ? 'The racks are full' : 'Nothing to unload');
    } else if (o.do === 'sell') {
      const honest = sim.canDeal(b) ? null : sim.canSupply(b) ? sim.uses(b) : [];
      if (honest && !honest.length) { said.push('They would not deal'); continue; }
      let sum = 0, sold = 0; for (const k of (o.item ? [o.item] : sim.wantsFrom(b)).filter(q => !honest || honest.includes(q))) { const a = Math.floor(Math.min(v.cargo[k] ?? 0, b.demand[k] ?? 0)); if (a < 1) continue; v.cargo[k]! -= a; const took = sim.handOver(p, b, k, a, ROUTES.share + cutOf(sim, p) - 0.85); noteSold(sim, OWN, k, a, took); sum += took; sold += a; }
      if (!sold) { said.push('Nothing they wanted'); continue; }
      v.cash += sum; r.today += sum; r.total += sum; did(`Sold ${sold} for ${money(sum)}`); learn(sim, p, CREW.learn.sale, 'sales');
      // Shops like a delivery that turns up when it should.
      if (b.faction === -1 && b.dealDay !== s.day) { b.dealDay = s.day; sim.feel(s.people[b.owner], TIERS[sim.tierOf(b)].rel, 'Your van came by, as agreed'); }
    } else if (o.do === 'buy' && b.faction <= 0) {
      let got = 0; for (const k of o.item ? [o.item] : BIZ[sim.kind(b)].sells.filter(q => !MATERIALS.includes(q))) {
        const each = sim.shelfPrice(b, k), a = Math.floor(Math.min(sim.spare(b, k), roomIn(v), v.cash / each, o.rule === 'upto' ? o.n - (v.cargo[k] ?? 0) : Infinity)); if (a < 1) continue;
        b.stock[k]! -= a; v.cash -= a * each; b.till += a * each * 0.4; v.cargo[k] = (v.cargo[k] ?? 0) + a; got += a;
      }
      if (got) did(`Bought ${got}`); else said.push(v.cash < 5 ? 'No cash to buy with' : 'Nothing bought');
    } else if (o.do === 'wash') { const a = purse(sim, v, r.float, () => { if (sim.kind(b) === 'bank') sim.deposit(1e9); else if (mine) sim.launder(b, 1e9); }); if (a) did(`Paid in ${money(-a)}`); }
    else if (o.do === 'house' && denLots(sim).includes(b.lot)) {
      const lack = o.n - denAt(sim, b.lot).bank, a = purse(sim, v, 0, () => { if (lack >= 1) putBank(sim, b.lot, lack); else if (lack <= -1) takeBank(sim, b.lot, -lack); });
      if (a) did(a < 0 ? `Put ${money(-a)} in the bank` : `Brought out ${money(a)}`);
    } else if (o.do === 'collect') {
      const a = purse(sim, v, 0, () => { for (const q of PICKUPS) if (q.at(sim, b.lot)) q.settle(sim, b.lot, p); }); if (a) did(a > 0 ? `Picked up ${money(a)}` : `Left them ${money(-a)}`);
    } else if (o.do === 'repair') { const share = mendsFor(sim, b); if (v.wear < ROUTES.fine) continue; if (share === null) { said.push('They would not fix it'); continue; } const c = mendCost(v, share), own = Math.min(c, v.cash); if (own + s.dirty < c) { said.push('No money for repairs'); continue; } v.cash -= own; s.dirty -= c - own; mended(v); did(`Repaired for ${money(c)}`); }
  }
  stop.last = said.join('. ') || 'Nothing to do'; if (n) v.run!.busy = true;
  return (ROUTES.halt + ROUTES.order * n) / Math.max(0.3, sim.bend('work', p));
}
/** Police at the kerb. Contraband, stolen plates and a wreck of a car all give them a reason. Returns the hours lost, or 0. */
function pulledOver(sim: Sim, r: Route, v: Van, p: Person, d: number): number {
  const s = sim.state, bad = ITEM_KEYS.filter(k => contraband(sim, k) && (v.cargo[k] ?? 0) > 0), why = (bad.length ? 1 : 0.25) * (v.hot ? ROUTES.hot : 1) * (v.wear > ROUTES.worn ? 1.5 : 1);
  if (!sim.rng.chance((s.heat[d] / 100) * ROUTES.police * why * sim.bend('heat', p) * (s.bribedUntil[d] > sim.now() || looksAway(sim, d) ? ROUTES.bribed : 1))) return 0;
  const where = sim.city.districts[d].name, taken = bad.reduce((n, k) => n + v.cargo[k]!, 0), cash = Math.floor(v.cash);
  if (v.hot) { sim.say(`${p.first} was pulled over in ${where}. The police took the stolen ${v.kind} and everything in it`, 'bad'); drop(sim, v); v.run = null; if (sim.rng.chance(CREW.arrest)) arrest(sim, p); return ROUTES.held; }
  if (!taken) { const f = Math.min(ROUTES.fine$, cash); v.cash -= f; sim.say(`${p.first} was pulled over in ${where} and fined ${money(f)}`, 'bad'); return ROUTES.halt * 4; }
  for (const k of bad) v.cargo[k] = 0; v.cash = 0; sim.crime(d, 3, p);
  sim.say(`${p.first} was pulled over in ${where}. The police took ${taken} goods${cash ? ` and ${money(cash)}` : ''}, and are holding them`, 'bad'); if (sim.rng.chance(CREW.arrest)) arrest(sim, p);
  return ROUTES.held;
}

/** What a van is up to, in a few words. */
export function doing(sim: Sim, v: Van): string {
  const run = v.run; if (!run) return v.taken ? 'You are driving it' : v.wear >= 1 ? 'Broken down' : 'Parked';
  const r = haul(sim).list.find(q => q.id === run.route), to = r?.stops[run.stop];
  if (run.state === 'broken') return 'Broken down'; if (run.state === 'held') return `Held by the police, ${Math.ceil(run.wait)}h`; if (away(sim, sim.state.people[v.driver])) return `Waiting for ${sim.state.people[v.driver].first}, ${plight(sim, sim.state.people[v.driver])}`; if (sim.now() > run.until) return 'Waiting for the driver';
  if (run.home) return 'On the way back'; if (run.state === 'rest') return `Next round in ${Math.ceil(run.wait)}h`; return `${run.state === 'work' ? 'At' : 'Driving to'} ${to ? stopName(sim, to.at) : 'the next stop'}`;
}

/** Rounds you plan stop by stop, and the cars and vans that drive them. */
export const routes = {
  fresh: (): Haulage => ({ vans: [], list: [], next: 1 }),
  flow: (sim, hours) => { const { vans } = haul(sim); for (let i = vans.length - 1; i >= 0; i--) if (vans[i].run) move(sim, vans[i], hours); },
  hour: sim => { for (const v of haul(sim).vans) if (v.driver >= 0 && !v.run && !sim.state.people[v.driver].crew) v.driver = -1; },
  // Asked only if nothing else keeps them, such as a hospital or a cell, so this is also how a van knows its driver is there.
  shift: (sim, p) => { const v = vanOf(sim, p); if (!v?.run) return false; v.run.until = sim.now() + 1.01; return true; },
  day: sim => { for (const r of haul(sim).list) { if (r.today >= 1) sim.say(`${r.name} brought in ${money(r.today)}`, 'good'); r.yesterday = r.today; r.today = 0; } },
} satisfies Feature<Haulage>;
