import { describe, expect, it } from 'vitest';
import { bringOut, sendAway } from '../src/game/carstore';
import { me } from '../src/sim/needs';
import { CHECKS } from '../src/tour/checks';
import { setScene, tourSim } from '../src/tour/run';
import { nearest } from '../src/ui/carstore';
import { stations } from '../src/ui/stations';
import { street } from './street';
import { STORE, freeAt, garages, onCar, putAway, sellStored, swapOut, takesCar, withRoom } from '../src/sim/carstore';
import { plan, meetNow, stowPrize, racerOf } from '../src/sim/racing';
import { Sim, type State } from '../src/sim/sim';
import { storedCars } from '../src/render/indoorCars';
import { KIND } from '../src/render/vehicles';
import { baysIn } from '../src/world/city';
import { floorFree, unitOf } from '../src/world/interior';

/** Every warehouse unit with a big door, and every garage or chop shop, in the city. */
const places = (s: Sim) => { const probe = new Sim(s.state.seed); return { sheds: s.city.lots.flatMap(l => baysIn(l).map(b => b.place)).filter(p => unitOf(s.city, p)?.kind === 'warehouse' && !s.bizAt(p) && probe.buyFlat(p, true).ok), shops: s.city.lots.filter(l => (l.biz === 'garage' || l.biz === 'chop') && !l.slant && !s.city.corners[l.corner].roads).map(l => l.id) }; };
const own = (s: Sim, place: number) => { const b = s.bizAt(place); if (b) { b.faction = 0; b.status = 'owned'; return place; } return s.buyFlat(place, true).ok ? place : -1; };
const car = { kind: 'coupe', color: 3, damage: 0.2, tune: { paint: 4, parts: { engine: 2 } } };
const start = (seed = 7) => { const s = new Sim(seed); s.state.dirty = 1000; return s; };

describe('cars put away', () => {
  it('have floor in the warehouses and body shops of several cities', () => {
    for (const seed of [1, 7, 21, 99]) {
      const s = start(seed), q = places(s); expect(q.sheds.length + q.shops.length, `${seed}`).toBeGreaterThan(2);
      for (const p of [...q.sheds, ...q.shops]) { expect(own(s, p)).toBe(p); expect(takesCar(s, p), `${seed}: ${s.lotName(p)}`).toBe(true); expect(freeAt(s, p).length, `${seed}: ${s.lotName(p)}`).toBeGreaterThan(0); for (const at of freeAt(s, p)) expect(floorFree(s.city, p, { u0: at.u - 1, u1: at.u + 1, v0: at.v - 2, v1: at.v + 2 })).toBe(true); }
    }
  });
  it('stand on a patch each, until there are none, and nothing is built on them', () => {
    const s = start(), p = own(s, places(s).sheds[0]), n = freeAt(s, p).length;
    for (let i = 0; i < n; i++) expect(putAway(s, p, car).ok).toBe(true);
    expect(putAway(s, p, car).ok).toBe(false); expect(freeAt(s, p)).toEqual([]); expect(withRoom(s)).toEqual([]); expect(garages(s)[0].held).toBe(n);
    const c = s.state.x.carstore.cars[0]; expect(onCar(s, p, 'table', c.u, c.v, 0)).toBe(true); expect(s.fits(p, 'table', c.u, c.v, 0)).toBe(false);
    for (const q of storedCars(s.city, s.state.x.carstore.cars)) expect(KIND[q.kind].len * q.size).toBeLessThanOrEqual(STORE.len + 0.001);
    expect(s.state.x.carstore.cars[0].tune).not.toBe(car.tune);
  });
  it('are driven for a fee when there is no crew, and keep through a save', () => {
    const s = start(), p = own(s, places(s).sheds[0]), was = s.state.dirty; putAway(s, p, car); expect(was - s.state.dirty).toBe(STORE.drive);
    const again = new Sim(JSON.parse(JSON.stringify(s.snapshot())) as State); expect(again.state.x.carstore.cars).toEqual(s.state.x.carstore.cars);
  });
  it('swap with the car the player drives, or are sold', () => {
    const s = start(), p = own(s, places(s).sheds[0]); putAway(s, p, car); me(s).ride = { kind: 'sedan', color: 1, damage: 0, x: 5, z: 6, yaw: 0 };
    const id = s.state.x.carstore.cars[0].id; expect(swapOut(s, id).ok).toBe(true); expect(me(s).ride).toMatchObject({ kind: 'coupe', damage: 0.2, x: 5 }); expect(s.state.x.carstore.cars).toMatchObject([{ kind: 'sedan', place: p }]);
    const was = s.state.dirty; expect(sellStored(s, id).ok).toBe(true); expect(s.state.dirty).toBeGreaterThan(was); expect(s.state.x.carstore.cars).toEqual([]);
  });
  it('move, or are sold, when a place is no longer the player\'s', () => {
    const s = start(), [a, b] = places(s).sheds.slice(0, 2).map(p => own(s, p)); putAway(s, a, car);
    s.bizAt(a)!.faction = -1; s.advance(2); expect(s.state.x.carstore.cars).toMatchObject([{ place: b }]);
    s.bizAt(b)!.faction = -1; const was = s.state.dirty; s.advance(2); expect(s.state.x.carstore.cars).toEqual([]); expect(s.state.dirty).toBeGreaterThan(was);
  });
  it('take a car won at a race', () => {
    const s = start(), p = own(s, places(s).sheds[0]); plan(s, true); const x = s.state.x.racing, id = meetNow(s)?.who[0] ?? x.meet!.who[0], r = racerOf(s, id); x.prize = id;
    expect(stowPrize(s, r, p).ok).toBe(true); expect(x.prize).toBeNull(); expect(s.state.x.carstore.cars).toHaveLength(1); expect(stowPrize(s, r, p).ok).toBe(false);
  });
});

describe('cars put away, in the street', () => {
  it('leave the street and come back to the kerb, solid where they stand', () => {
    const go = CHECKS.find(c => c.id === 'car-store')!.go!, g = street(0, tourSim(go)); setScene(g, go);
    const x = g.sim.state.x.carstore, first = x.cars[0]; expect(x.cars).toHaveLength(1);
    g.update(1 / 30, { x: 0, z: 0, run: false, jump: false, brake: false, up: 0, crouch: false });
    const at = storedCars(g.city, x.cars)[0]; expect(g.walls.resolve({ x: at.x, z: at.z }, 0.3, at.y)).toBe(true);
    const acts = stations(g, {} as never, g.sim.bizAt(first.place)!, { crewCard: () => {}, computer: () => {} }).flatMap(st => st.acts.map(a => a.label));
    expect(acts.filter(r => r.startsWith('Bring the'))).toHaveLength(1);
    expect(acts.some(r => r.startsWith('Put your'))).toBe(true);
    const out = bringOut(g, first.id); expect(out.ok, out.text).toBe(true); expect(g.traffic.bought()?.kind).toBe('coupe'); expect(x.cars).toMatchObject([{ kind: 'sedan', place: first.place }]);
    const to = nearest(g); expect(to.length).toBeGreaterThan(0); const back = sendAway(g, to[0].place); expect(back.ok, back.text).toBe(true); expect(g.traffic.bought()).toBeUndefined(); expect(me(g.sim).ride).toBeNull(); expect(x.cars).toHaveLength(2);
  });
});
