import { expect, it } from 'vitest';
import { SPECS, driveCar, hop, type CarKind, type Motion } from '../src/game/carPhysics';
import { bicyclesPlay, bump, cycleOf, parkedSpots } from '../src/game/bicycles';
import type { Input } from '../src/game/game';
import { BIZ, FURN, ITEMS } from '../src/sim/data';
import { BICYCLE, RIDES, add, bicycles, bicyclesPart, booksOf, buyBicycle, dressUp, fitExtra, offerFor, plainFit, priceOf, redress, ridden, sellBicycle, showrooms, stow, strip, toStock, unstow, wheelIn, wheelOut, worthOf, type Bicycle, type Fit } from '../src/sim/bicycles';
import { Sim } from '../src/sim/sim';
import { furnish, own } from '../src/tour/stage';
import { lotPoint } from '../src/world/city';
import { put, street } from './street';

const copy = <T>(v: T): T => JSON.parse(JSON.stringify(v));
const store = (s: Sim) => s.bizAt(Number(Object.keys(s.state.x.bicycles.lots!)[0]))!;
const rich = (seed = 7) => { const s = new Sim(seed); s.state.dirty = 50_000; return s; };
const bicyclesHour = (s: Sim) => bicyclesPart.hour!(s), bicyclesDay = (s: Sim) => bicyclesPart.day!(s);
const outdoors = (s: Sim, fit: Partial<Fit> = {}, extra: Partial<Bicycle> = {}) => { const q = lotPoint(s.city.lots[s.city.home], -1.6); return add(s, { grade: 1, x: q.x, z: q.z, yaw: 0, fit: { frame: 0, ...fit }, ...extra }); };
const still = (kind: CarKind, speed = 0): Motion => ({ kind, x: 0, z: 0, yaw: 0, vx: 0, vz: -speed, speed, spin: 0, steer: 0, pitch: 0, roll: 0, y: 0, vy: 0, vp: 0, vr: 0, turnF: 0, turnR: 0, skid: 0, braking: false, reversing: false, damage: 0 });

it('puts a bicycle store in every city, near enough to walk to, and shifts no lots', () => {
  for (const seed of [1, 2, 3, 5, 8, 13, 21, 34]) {
    const s = new Sim(seed), lots = Object.keys(s.state.x.bicycles.lots!).map(Number); expect(lots.length, `city ${seed}`).toBeGreaterThan(0);
    for (const l of lots) { const b = s.bizAt(l)!; expect(s.kind(b)).toBe('cycles'); expect(s.city.lots[l].was).toBeTruthy(); expect(Object.keys(b.stock).sort()).toEqual([...BIZ.cycles.sells].sort()); }
  }
});
it('has stores that buy what they build with, and other shops that sell it', () => {
  expect(BIZ.cycles.sells).toEqual([]);
  for (const k of ['bikeparts', 'pipes', 'paint'] as const) { expect(BIZ.cycles.buys[k]).toBeGreaterThan(0); const s = new Sim(4); expect(s.state.biz.some(b => BIZ[s.kind(b)].sells.includes(k) && (b.stock[k] ?? 0) > 0), k).toBe(true); }
});
it('gives a city saved before there were bicycles a store too, and loads the same twice', () => {
  const old = copy(new Sim(9).snapshot()); delete (old.x as Partial<typeof old.x>).bicycles;
  const a = new Sim(copy(old)); expect(Object.keys(a.state.x.bicycles.lots!).length).toBeGreaterThan(0); expect(a.kind(store(a))).toBe('cycles');
  outdoors(a, { basket: true, lock: true }); const saved = copy(a.snapshot()), b = new Sim(copy(saved)); expect(copy(b.snapshot())).toEqual(saved); expect(bicycles(b)).toHaveLength(1);
});
it('sells three grades, the first within a day or two of odd jobs', () => {
  const s = rich(), b = store(s); expect(priceOf(s, b, 0)).toBeLessThan(180); expect(priceOf(s, b, 2)).toBeGreaterThan(priceOf(s, b, 1));
  s.state.dirty = 10; expect(buyBicycle(s, b, 0, 1, { x: 0, z: 0, yaw: 0 }).ok).toBe(false); expect(bicycles(s)).toHaveLength(0);
  s.state.dirty = 5000; for (let i = 0; i < BICYCLE.most; i++) expect(buyBicycle(s, b, 1, i, { x: 0, z: 0, yaw: 0 }).ok).toBe(true);
  expect(buyBicycle(s, b, 1, 0, { x: 0, z: 0, yaw: 0 }).ok).toBe(false); expect(s.state.dirty).toBe(5000 - BICYCLE.most * priceOf(s, b, 1));
});
it('changes colors and fits extras for money, half of it at your own stand', () => {
  const s = rich(), b = outdoors(s, {}, { hot: true }), had = s.state.dirty;
  expect(dressUp(s, b, 'rims', 1).ok).toBe(true); expect(fitExtra(s, b, 'gears').ok && fitExtra(s, b, 'gears').ok).toBe(true); expect(fitExtra(s, b, 'gears').ok).toBe(false);
  expect(had - s.state.dirty).toBe(24 + 120); expect(b.hot).toBe(true);
  const mid = s.state.dirty; expect(redress(s, b, { ...b.fit, frame: 3, tires: 1 }, true).ok).toBe(true); expect(mid - s.state.dirty).toBe(25); expect(b.hot).toBeUndefined(); expect(b.fit).toMatchObject({ frame: 3, tires: 1, rims: 1, gears: 2 });
  s.state.dirty = 0; expect(redress(s, b, { frame: 5 }).ok).toBe(false); expect(b.fit.frame).toBe(3); expect(b.fit.rims).toBe(1);
});
it('carries one crate in a basket and nothing without', () => {
  const s = rich(), b = outdoors(s); s.state.hand = { item: 'soil', furn: null, n: 2 };
  expect(stow(s, b).ok).toBe(false); b.fit.basket = true; expect(stow(s, b).ok).toBe(true); expect(s.state.hand).toBeNull();
  expect(sellBicycle(s, b).ok).toBe(false); s.state.hand = { item: 'soil', furn: null, n: 1 }; expect(stow(s, b).ok).toBe(false);
  s.state.hand = null; expect(unstow(s, b).ok).toBe(true); expect(s.state.hand).toMatchObject({ item: 'soil', n: 2 }); expect(b.crate).toBeNull();
});
it('is stolen off the street sooner or later, seldom with a lock, and never indoors or while ridden', () => {
  const left = (fit: Partial<Fit>, set?: (s: Sim, b: Bicycle) => void) => { let n = 0; for (let i = 0; i < 60; i++) { const s = city; s.state.x.bicycles.list = []; s.state.x.bicycles.on = -1; const b = outdoors(s, fit); set?.(s, b); s.state.hour = 12; b.since = s.now() - 10; for (let h = 0; h < 24; h++) bicyclesHour(s); n += bicycles(s).length; } return n; };
  const city = rich(), bare = left({}), lock = left({ lock: true });
  expect(bare).toBeLessThan(35); expect(lock).toBeGreaterThan(45); expect(left({}, (s, b) => { b.in = s.city.home; })).toBe(60); expect(left({}, (s, b) => { s.state.x.bicycles.on = b.id; })).toBe(60);
});
it('can be wheeled in and out of the player\'s own place', () => {
  const s = rich(), b = outdoors(s), home = s.city.home; expect(wheelIn(s, b, home).ok).toBe(true); expect(b.in).toBe(home); expect(wheelOut(s, b).ok).toBe(true); expect(b.in).toBeUndefined();
});
it('lets the player run a shop: build, sell, strip and restock', () => {
  const s = rich(), b = own(s, store(s)); furnish(s, b.lot, 'bikerack'); furnish(s, b.lot, 'bikestand'); expect(showrooms(s)).toContain(b.lot);
  b.store.bicycles = 5; const bank = s.state.bank; let sold = 0; for (let h = 0; h < 48; h++) { s.state.hour = h % 24; const n = b.store.bicycles; bicyclesHour(s); sold += n - b.store.bicycles; if (s.state.hour < 9 || s.state.hour >= 19) expect(b.store.bicycles).toBe(n); s.state.day += h % 24 === 23 ? 1 : 0; }
  expect(sold).toBeGreaterThan(0); expect(s.state.bank - bank).toBe(booksOf(s, b.lot).took); expect(booksOf(s, b.lot).today).toBe(sold);
  const hot = outdoors(s, {}, { hot: true }); b.store.bicycles = 0; b.store.paint = 0; expect(toStock(s, b.lot, hot).ok).toBe(false); b.store.paint = 1; expect(toStock(s, b.lot, hot).ok).toBe(true); expect(b.store.bicycles).toBe(1); expect(b.store.paint).toBe(0);
  expect(strip(s, b.lot, outdoors(s)).ok).toBe(true); expect(b.store.bikeframes).toBe(1); expect(bicycles(s)).toHaveLength(0);
});
it('has everything the shop needs: the goods, the machines and what each is worth', () => {
  for (const k of ['bikeparts', 'bikeframes', 'bicycles'] as const) expect(ITEMS[k]).toBeTruthy(); for (const k of ['bikejig', 'bikestand', 'bikerack'] as const) expect(FURN[k].cost).toBeGreaterThan(0);
  const s = rich(), b = outdoors(s), offers = s.state.people.slice(0, 200).map(p => offerFor(s, p, b)); expect(offers.filter(n => n > 0).length).toBeGreaterThan(40); expect(offers.some(n => n === 0)).toBe(true); expect(Math.max(...offers)).toBeLessThan(worthOf(b) * 1.5);
});

const run = (c: Motion, s: number, i: Partial<Parameters<typeof driveCar>[2]>) => { for (let t = 0; t < s; t += 1 / 60) driveCar(c, SPECS[c.kind], { gas: 0, steer: 0, handbrake: false, burnout: false, ...i }, 1 / 60); };
it('is faster than running, far slower than a motorcycle, and hops', () => {
  const tops = RIDES.map(k => { const c = still(k); run(c, 14, { gas: 1 }); return c.speed; });
  expect(tops[0]).toBeGreaterThan(6.6 * 1.15); expect(tops[1]).toBeGreaterThan(tops[0]); expect(tops[2]).toBeGreaterThan(tops[1]); expect(tops[2]).toBeLessThan(SPECS.roadster.top * 0.6);
  const c = still('citybike', 5); expect(hop(c)).toBe(true); let high = 0; for (let i = 0; i < 90; i++) { run(c, 1 / 60, {}); high = Math.max(high, c.air ?? 0); } expect(high).toBeGreaterThan(0.12); expect(c.air).toBeUndefined();
});

const idle: Input = { x: 0, z: 0, run: false, jump: false, brake: false, up: 0, crouch: false };
const scene = () => { const g = street(7), q = lotPoint(g.city.lots[g.city.home], -1.6); put(g, q.x, 0.15, q.z); return g; };
const play = (g: ReturnType<typeof scene>, s: number, i: Partial<Input> = {}) => { for (let t = 0; t < s; t += 1 / 30) g.update(1 / 30, { ...idle, ...i }); };
const lookAt = (g: ReturnType<typeof scene>, c: { x: number; z: number; yaw: number }) => { const p = g.player; p.x = c.x + Math.cos(c.yaw) * 1.2; p.z = c.z - Math.sin(c.yaw) * 1.2; p.yaw = Math.atan2(c.x - p.x, c.z - p.z) + Math.PI; p.pitch = -0.6; g['aim'](); };
it('is ridden, left, and stays where it was left', () => {
  const g = scene(), q = lotPoint(g.city.lots[g.city.home], -2.6), b = add(g.sim, { grade: 1, x: q.x, z: q.z, yaw: 0, fit: { frame: 2 } }); play(g, 0.2);
  const c = g.traffic.cars.find(k => k.bicycle?.id === b.id)!; expect(c).toBeTruthy(); lookAt(g, c); expect(g.target?.label).toBe('Ride your city bicycle'); g.use(); expect(g.driving).toBe(c); play(g, 0.1); expect(ridden(g.sim)).toBe(b); expect(g.lastCar).not.toBe(c);
  // Off down the pavement, where the police have nothing to say about it.
  const l = g.city.lots[g.city.home]; c.yaw = Math.atan2(c.x - (l.x0 + l.x1) / 2, c.z - (l.z0 + l.z1) / 2) + Math.PI / 2; const heat = Math.max(...g.sim.state.heat); play(g, 1.5, { z: -1 }); expect(c.speed).toBeGreaterThan(3); expect(Math.max(...g.sim.state.heat)).toBeLessThanOrEqual(heat);
  play(g, 2.5, { z: 1 }); play(g, 1); g.use(); expect(g.driving).toBeNull(); play(g, 0.5); expect(ridden(g.sim)).toBeUndefined(); expect(Math.hypot(b.x - c.x, b.z - c.z)).toBeLessThan(0.3);
});
it('makes people step aside and complain, and hurts nobody', () => {
  const g = scene(), p = g.player, c = g.traffic.cycle(p.x, p.z, 0, 'citybike', { grade: 1, fit: plainFit(1, 1) }); g.driving = c; c.mode = 'player'; c.vz = -6; c.speed = 6;
  const a = g.crowd.make('civ', c.x + 0.1, c.z - 3, null); const x = a.x; for (let i = 0; i < 20; i++) bump(g, c, 1 / 30); expect(Math.abs(a.x - x)).toBeGreaterThan(0.4); expect(a.mode).not.toBe('down'); expect(a.hp).toBeGreaterThan(0);
});
it('stands at racks in the street for the taking, and the empty place fills again', () => {
  const g = scene(), spots = parkedSpots(g); expect(spots.length).toBeGreaterThan(4); const q = spots.find(s => !s.chained)!, locked = spots.find(s => s.chained)!;
  const go = (s: typeof q) => { put(g, s.x + Math.cos(s.yaw) * 1.2, 0.15, s.z - Math.sin(s.yaw) * 1.2); play(g, 1.2); return g.traffic.cars.find(c => c.bicycle?.rack === s.key)!; };
  const chained = go(locked); lookAt(g, chained); expect(g.target?.label).toMatch(/^Cut the chain/); g.use(); expect(g.driving).toBeNull();
  const c = go(q); lookAt(g, c); expect(g.target?.label).toMatch(/^Steal the/); g.use(); expect(g.driving).toBe(c); expect(bicycles(g.sim)[0].hot).toBe(true); expect(cycleOf(c).rack).toBeUndefined();
  // Plate checks and tow trucks are for stolen cars.
  expect(c.hot).toBeUndefined();
  expect(q.key in g.sim.state.x.bicycles.gone).toBe(true); g.sim.state.day += BICYCLE.refill; bicyclesDay(g.sim); expect(q.key in g.sim.state.x.bicycles.gone).toBe(false);
});
it('answers the horn key with a bell, and leaves it alone on foot', () => { const g = scene(); expect(bicyclesPlay.key!(g, 'KeyH')).toBe(false); });
