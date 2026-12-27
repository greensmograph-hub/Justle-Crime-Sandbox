import { Rng } from '../core/rng';
import { makeNamer } from '../world/names';
import { lotOf, vacant, type City, type Lot, type Strip } from '../world/city';
import { addressOf } from '../world/address';
import { inside, outFront, raiseSite, sites } from '../world/growth';
import { placeTerminal } from '../world/airport';
import { placeCarLots } from '../world/carlots';
import { placePrecinct, placeStations, stationGround } from '../world/precinct';
import { planOf } from '../world/interior';
import { corporationOf, lessee } from '../world/tenants';
import { BIZ, PRODUCTS } from './data';
import type { Feature } from './features';
import { numbers } from './layout';
import type { Item } from './data';
import type { Bag, Person, Sim, State } from './sim';

/**
 * The city grows: construction sites are finished one after another, and each new building fills up a tenant at a time.
 * `from` is the day the count started, `built` the finished sites in order, and `in` every place somebody has moved into.
 */
export interface Growth { from: number; built: { block: number; day: number }[]; in: number[] }
export const GROWTH = { /** Days until the first site is finished, and between one and the next. */ first: 6, apart: 4, /** Days a new building stands before anybody moves in. */ wait: 1, /** New neighbors who become people you can meet, at most, per building. */ people: 12 };
const HOMES = ['flat', 'studio', 'loft', 'penthouse'];
/** How many tenants move into each kind of building in a day. */
const PACE = { commercial: 1, residential: 2, industrial: 1 };

const of = (s: State) => (s.x as { growth?: Growth }).growth;
/**
 * The station houses join the buildings once, after however many sites a saved game had already seen finished, so their
 * numbers stay as they were. `after` is that count for the full Central Booking and `small` for the small houses, which
 * came later. Both are written down the first time.
 */
/** Puts back the buildings a saved game has seen go up. Call before anything looks at the buildings. */
export function regrow(city: City, s: State) {
  const x = s.x ? of(s) : undefined, built = x?.built ?? [], moved = new Set(x?.in ?? []);
  const first = !s.station, station = (s.station ??= { after: built.length }), later = station.small === undefined, small = (station.small ??= built.length);
  const raise = (b: Growth['built'][number]) => { const l = raiseSite(city, b.block); if (l) for (const p of moved) if (lotOf(p) === l.id) l.grown!.in.add(p); };
  built.slice(0, station.after).forEach(raise);
  const full = placePrecinct(city);
  built.slice(station.after, small).forEach(raise);
  const added = placeStations(city);
  const lots = placeCarLots(city);
  // The airfield's terminal came later still, so sites finished before it keep their numbers.
  const unbuilt = station.terminal === undefined, terminal = (station.terminal ??= built.length);
  built.slice(small, terminal).forEach(raise);
  const field = placeTerminal(city);
  built.slice(terminal).forEach(raise);
  if (full && first) moveOut(s, full, stationGround(full));
  if (later) for (const l of added) moveOut(s, l, stationGround(l));
  if (field && unbuilt) moveOut(s, field, field);
  // Car lots came later again, and whatever of the player's lay on their ground is moved off it.
  if (!s.lotsCleared) { s.lotsCleared = true; for (const l of lots) moveOut(s, l as unknown as Lot, l); }
}
/** Nothing of an older game is left inside the walls that have gone up, and nobody is standing in them. */
function moveOut(s: State, l: Lot, g: Strip) {
  const out = outFront(l), covered = (p: { x: number; z: number }) => p.x > g.x0 && p.x < g.x1 && p.z > g.z0 && p.z < g.z1;
  const ride = s.x?.needs?.ride;
  for (const c of [...(s.crates ?? []), ...(s.x?.dolly?.list ?? []), ...(s.car ? [s.car] : []), ...(ride ? [ride] : []), ...(s.at ? [s.at] : [])]) if (covered(c)) { c.x = out.x; c.z = out.z; }
}

/** Who is coming to a new building, in the order they arrive. Places that are one tenant's come together. */
export function comers(city: City, l: Lot): number[][] {
  const plan = planOf(city, l.id), units = [...plan.units.values()].filter(u => u.level >= 0), rng = new Rng((city.seed ^ Math.imul(l.id + 1, 0x3c6ef372)) >>> 0);
  if (l.grown!.kind === 'commercial') {
    const firm = corporationOf(city, l), lets = new Map<string, number[]>();
    for (const u of units) { const t = u.kind === 'office' && lessee(city, u.place); if (!t) continue; const key = firm?.name === t.name ? t.name : String(u.with ?? u.place); (lets.get(key) ?? lets.set(key, []).get(key)!).push(u.place); }
    return [...(l.biz ? [[l.id]] : []), ...rng.shuffle([...lets.values()])];
  }
  const homes = units.filter(u => HOMES.includes(u.kind)).map(u => [u.place]);
  if (l.grown!.kind === 'residential') return rng.shuffle(homes);
  return [...units.filter(u => u.kind === 'warehouse').map(u => [u.place]), ...rng.shuffle(homes)];
}

/** The shop on the ground floor of a new office building waits, shut, for its tenant. */
function fitShop(sim: Sim, l: Lot) {
  const s = sim.state, rng = new Rng(s.seed ^ Math.imul(l.id + 1, 0x510e527f)), names = makeNamer(rng), id = s.people.length;
  s.people.push(person(id, names.first(), names.surname(), 'owner', l.id, rng));
  const bag = Object.fromEntries(Object.keys(s.bag).map(k => [k, 0])) as Bag;
  for (const m of s.market) for (const k of PRODUCTS) m[k] ??= 1;
  sim.addShop({ lot: l.id, owner: id, status: 'shut', faction: -1, since: s.day, demand: {}, tier: 'standard', tierUntil: 0, goodwillDay: -1, goodwill: 0, dealDay: -1, chopDay: -1, protect: false, store: bag, stock: {}, till: 0, wash: 0, closedUntil: Number.MAX_SAFE_INTEGER });
}
const person = (id: number, first: string, last: string, job: Person['job'], lot: number, rng: Rng): Person => ({ id, first, last, family: 30000 + id, job, lot, rel: 0, favors: 0, progress: 0, links: [], memory: [], met: false, chatDay: -1, leanDay: -9, look: rng.int(0, 1e6), crew: null, post: -1 });
function openShop(sim: Sim, l: Lot) {
  const b = sim.bizAt(l.id); if (!b || b.status !== 'shut') return;
  const spec = BIZ[l.biz!];
  b.status = 'free'; b.closedUntil = 0; b.since = sim.state.day; b.till = 400; b.stock = Object.fromEntries(spec.sells.map(k => [k, sim.stockMax(k)]));
  for (const k in spec.buys) b.demand[k as Item] = Math.round(spec.buys[k as Item]! * 0.8);
}

/** Finishes the site in a block: the building goes up empty. */
export function finish(sim: Sim, block: number): Lot | undefined {
  const l = raiseSite(sim.city, block); if (!l) return;
  const s = sim.state, x = of(s)!; x.built.push({ block, day: s.day }); x.in.push(...l.grown!.in);
  if (l.biz) fitShop(sim, l);
  // Nothing of the player's is left inside the walls.
  const out = outFront(l);
  for (const c of [...s.crates, ...s.x.dolly.list, ...(s.car ? [s.car] : []), ...(s.at ? [s.at] : [])]) if (inside(l, c.x, c.z)) { c.x = out.x; c.z = out.z; }
  sim.say(`The building at ${addressOf(sim.city, l.id).text} is finished. Tenants will be moving in.`, 'good');
  return l;
}
/** Moves in the next `n` tenants of a new building. Anywhere the player has taken, or the save already points at, is left alone. */
export function moveIn(sim: Sim, l: Lot, n: number) {
  const s = sim.state, x = of(s)!, rng = new Rng(s.seed ^ Math.imul(l.id * 1000 + l.grown!.in.size + 1, 0x1f83d9ab)), names = makeNamer(rng);
  let used: Set<number> | undefined;
  for (const group of comers(sim.city, l)) {
    if (n < 1) return;
    if (group.every(p => !vacant(l, p))) continue;
    const taken = group.some(p => sim.bizAt(p) && p !== l.id) || (group[0] !== l.id && group.some(p => (used ??= numbers({ ...s, people: [], x: { ...s.x, growth: undefined } })).has(p)));
    if (taken) continue;
    for (const p of group) { l.grown!.in.add(p); x.in.push(p); }
    n--;
    if (group[0] === l.id) { openShop(sim, l); sim.say(`${sim.lotName(l.id)} has opened.`); }
    else if (l.grown!.kind === 'residential' && s.people.filter(p => p.lot === l.id && p.job === 'street').length < GROWTH.people) s.people.push(person(s.people.length, names.first(), names.surname(), 'street', l.id, rng));
  }
}

export const growth = {
  fresh: (): Growth => ({ from: 0, built: [], in: [] }),
  ready(sim) {
    const x = of(sim.state)!; x.from ||= sim.state.day;
    // A shop the player took over before it opened is theirs to fit out.
    for (const b of x.built) { const l = sim.city.lots.find(q => q.grown && q.block === b.block); if (l && sim.bizAt(l.id)?.faction === 0) l.grown!.in.add(l.id); }
  },
  day(sim) {
    const s = sim.state, x = of(s)!, next = sites(sim.city)[0];
    if (next && s.day >= x.from + GROWTH.first + x.built.length * GROWTH.apart) finish(sim, next.block);
    for (const b of x.built) {
      const l = sim.city.lots.find(q => q.grown && q.block === b.block); if (!l) continue;
      if (sim.bizAt(l.id)?.faction === 0 && vacant(l, l.id)) { l.grown!.in.add(l.id); x.in.push(l.id); }
      if (s.day > b.day + GROWTH.wait) moveIn(sim, l, PACE[l.grown!.kind]);
    }
  },
} satisfies Feature<Growth>;
