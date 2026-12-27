import { describe, expect, it } from 'vitest';
import { LOT, carlotsPlay, purchase, testDrive } from '../src/game/carlots';
import { leaveCar } from '../src/game/drive';
import { street } from './street';
import { buy, buyForCrew, haggle, places, stock, stolenFrom, forSale, due, noBuy, asking, offerAt, type Place } from '../src/sim/carlots';
import { exchangeValue, repairCost } from '../src/sim/carworth';
import { me, tradeValue, valet, VALET } from '../src/sim/needs';
import { resale } from '../src/sim/racing';
import { FLEET, ROUTES, haul, sellPrice, sellVan } from '../src/sim/routes';
import { Sim, type State } from '../src/sim/sim';
import { WINDSHIELD } from '../src/render/carlots';
import { PLATFORM, bayPoint, baysOf, carLotsOf, frameOf, onCarLot, placeCarLots } from '../src/world/carlots';
import { SIDEWALK, generateCity, groundHeight } from '../src/world/city';
import type { CarKind } from '../src/game/carPhysics';

const AT = { x: 0, z: 0, yaw: 0 };
const rich = (seed = 7) => { const s = new Sim(seed); s.state.dirty = s.state.bank = 100000; s.state.hour = 13; Object.assign(me(s).worn, { top: 'suit', shoes: 'loafers', chain: 'diamond', watch: 'iced' }); return s; };
const lots = (s: Sim): Place[] => carLotsOf(s.city).map((_, lot) => ({ lot }));
/** A save read back. */
const older = (seed: number) => new Sim(JSON.parse(JSON.stringify(new Sim(seed).snapshot())) as State);

describe('car lots', () => {
  it('are in every new city, one of each tier, beside a road and clear of each other', () => {
    for (let seed = 1; seed <= 12; seed++) {
      const s = new Sim(seed), l = carLotsOf(s.city);
      expect(l.map(q => q.tier), `${seed}`).toEqual([0, 1, 2]);
      for (const p of lots(s)) { const n = places(s, p), t = carLotsOf(s.city)[(p as { lot: number }).lot].tier; expect(n).toBeGreaterThanOrEqual(4); expect(n).toBeLessThanOrEqual(10); expect(baysOf(carLotsOf(s.city)[(p as { lot: number }).lot]).length, `${seed} tier ${t}`).toBeGreaterThanOrEqual(n > 8 ? 8 : n); }
      for (const a of l) for (const b of s.city.lots) expect(a.x0 < b.x1 && a.x1 > b.x0 && a.z0 < b.z1 && a.z1 > b.z0, `${seed} ${a.name}`).toBe(false);
    }
  });
  it('change no building, and are in the same places after a save', () => {
    for (let seed = 1; seed <= 12; seed++) {
      const plain = generateCity(seed, 7, 'classic', true, true, 'metro', null, true, true, true, true), before = JSON.stringify(plain.lots);
      placeCarLots(plain); expect(JSON.stringify(plain.lots) === before, `${seed}`).toBe(true);
      expect(carLotsOf(older(seed).city)).toEqual(carLotsOf(new Sim(seed).city));
    }
  });
  it('can be driven out of from every bay', () => {
    for (const s of [new Sim(1), new Sim(7), older(7), older(21)]) {
      const g = street(s.state.seed, s);
      for (const l of carLotsOf(s.city)) for (const b of baysOf(l)) {
        const f = frameOf(l), from = bayPoint(l, b), [ax, az] = f.at(f.w / 2, b.v), [ox, oz] = f.at(f.w / 2, -SIDEWALK - 3);
        for (const [p, q] of [[from, { x: ax, z: az }], [{ x: ax, z: az }, { x: ox, z: oz }]]) {
          const n = Math.ceil(Math.hypot(q.x - p.x, q.z - p.z) / 0.5);
          for (let i = 0; i <= n; i++) { const at = { x: p.x + ((q.x - p.x) * i) / n, z: p.z + ((q.z - p.z) * i) / n }; expect(g.walls.resolve({ ...at }, 1, 0, 0.25), `${s.state.seed} ${l.name} bay ${b.u},${b.v} at ${at.x.toFixed(1)},${at.z.toFixed(1)}`).toBe(false); }
        }
        expect(onCarLot(l, from.x, from.z)).toBe(true);
      }
    }
  });
  it('have a place for the price on the windshield of every kind they sell', () => {
    for (let seed = 1; seed <= 30; seed++) { const s = rich(seed); for (let day = 1; day < 30; day += 3) { s.state.day = day; for (const p of lots(s)) for (const o of stock(s, p)) expect(WINDSHIELD[o.kind], o.kind).toBeTruthy(); } }
  });
  it('refuse and say why', () => {
    const s = rich(); s.state.dirty = s.state.bank = 200;
    for (const p of lots(s)) for (const o of stock(s, p)) expect(noBuy(s, o, false)).toMatch(/this needs \$/);
  });
  it('never give back more than was paid, straight back or traded on', () => {
    for (const seed of [1, 7, 21]) {
      const s = rich(seed);
      for (const p of lots(s)) for (const o of stock(s, p)) {
        const t = rich(seed); haggle(t, o, 0.15); haggle(t, o, 0.1); haggle(t, o, 0.05);
        const paid = asking(t, o); expect(buy(t, o, false, AT).ok, o.kind).toBe(true);
        const car = me(t).ride!;
        expect(tradeValue(t), o.kind).toBeLessThan(paid);
        expect(resale({ ...car, kind: car.kind as CarKind }), o.kind).toBeLessThan(paid);
        // Paying to have it put right adds no more to what it fetches than it costs.
        const was = tradeValue(t), bank = t.state.dirty; valet(t);
        expect(tradeValue(t) - was, o.kind).toBeLessThanOrEqual(bank - t.state.dirty);
        expect(exchangeValue(car.kind, 0, paid) - exchangeValue(car.kind, o.damage, paid)).toBeLessThanOrEqual(repairCost(car.kind, o.damage) + VALET);
        expect(forSale(t, o)).toBe(false);
      }
    }
  });
  it('lose money on every part exchange in a row', () => {
    const s = rich(7), worth = () => s.state.dirty + s.state.bank + tradeValue(s);
    let last = worth();
    for (let round = 0; round < 4; round++) {
      for (const p of lots(s)) for (const o of stock(s, p)) { if (due(s, o, true) <= 0 && tradeValue(s) > asking(s, o)) continue; if (!buy(s, o, true, AT).ok) continue; expect(worth(), o.kind).toBeLessThan(last); last = worth(); }
      s.state.day += 3;
    }
  });
  it('sell the crew nothing that can be turned round at a profit, repaired or not', () => {
    for (let seed = 1; seed <= 30; seed++) {
      const s = rich(seed);
      for (const p of lots(s)) for (const o of stock(s, p)) {
        if (o.crew === undefined) continue;
        const best = Math.round(o.crew * 0.85);
        expect(Math.round(FLEET[o.kind].cost * ROUTES.scrap), `${seed} ${o.kind}`).toBeLessThan(best);
      }
    }
    const s = rich(7), o = lots(s).flatMap(p => stock(s, p)).find(q => q.crew !== undefined && FLEET[q.kind].big)!;
    const cash = s.state.dirty + s.state.bank;
    expect(buyForCrew(s, o, AT).ok).toBe(true);
    const v = haul(s).vans.at(-1)!, shop = s.city.lots.find(l => l.biz === 'chop') ?? s.city.lots.find(l => l.biz === 'garage')!, b = s.bizAt(shop.id)!; expect(sellPrice(s, b, v)).toBeLessThan(cash - s.state.dirty - s.state.bank); sellVan(s, b, v); expect(s.state.dirty + s.state.bank).toBeLessThan(cash);
  });
  it('take a stolen car out of the stock and remember who took it', () => {
    const s = rich(7), p = lots(s)[0], o = stock(s, p)[0];
    stolenFrom(s, o); expect(forSale(s, o)).toBe(false); expect(stock(s, p).some(q => q.key === o.key)).toBe(false);
  });
});

describe('at a lot, in the street', () => {
  /** The player standing on the used car lot at one in the afternoon, with the cars and the salesman out. */
  const onLot = () => {
    const s = rich(7), g = street(7, s), lot = carLotsOf(g.city).findIndex(l => l.tier === 1), l = carLotsOf(g.city)[lot], f = frameOf(l), [x, z] = f.at(f.w / 2, 3);
    Object.assign(g.player, { x, y: 0, z }); carlotsPlay.step!(g, 1 / 30);
    const car = g.traffic.cars.find(c => c.sale && 'lot' in c.sale.place && c.sale.place.lot === lot)!;
    return { s, g, l, car, key: car.sale!.key, tick: (dt = 1 / 30) => carlotsPlay.step!(g, dt) };
  };
  it('takes a test drive and gets the car back', () => {
    const { s, g, car, key, tick } = onLot(), at = { x: car.x, z: car.z };
    expect(testDrive(g, key).ok).toBe(true); expect(g.driving).toBe(car);
    car.x += 8; tick(); leaveCar(g); tick();
    expect([car.x, car.z]).toEqual([at.x, at.z]); expect(car.sale?.key).toBe(key); expect(car.stolen).toBe(false); expect(g.wanted).toBe(0); expect(forSale(s, offerAt(s, car.sale!.place, car.sale!.slot))).toBe(true);
  });
  it('counts driving off on a test drive as theft', () => {
    const { s, g, car, key, tick } = onLot(), was = offerAt(s, car.sale!.place, car.sale!.slot);
    expect(testDrive(g, key).ok).toBe(true); car.x += LOT.far + 50;
    for (let i = 0; i < LOT.grace + 2; i++) tick(1);
    expect(car.sale).toBeUndefined(); expect(car.stolen).toBe(true); expect(g.wanted).toBeGreaterThan(0); expect(forSale(s, was)).toBe(false);
  });
  it('sells a car that is then the player\u2019s own, with no heat on it', () => {
    const { g, car, key } = onLot(), kind = car.kind;
    expect(purchase(g, key, false).ok).toBe(true);
    const mine = g.traffic.bought()!; expect(mine.kind).toBe(kind); expect(mine.bought).toBe(true); expect(mine.hot).toBeUndefined(); expect(mine.sale).toBeUndefined(); expect(g.wanted).toBe(0);
  });
  it('turns the showroom\u2019s first car on the platform, and lifts it down when it is bought', () => {
    const s = rich(7), g = street(7, s), lot = carLotsOf(g.city).findIndex(l => l.tier === 2), l = carLotsOf(g.city)[lot], f = frameOf(l), [x, z] = f.at(f.w / 2, 3);
    Object.assign(g.player, { x, y: 0, z }); g.traffic.clock = 0; carlotsPlay.step!(g, 1 / 30);
    const car = g.traffic.cars.find(c => c.sale && 'lot' in c.sale.place && c.sale.place.lot === lot && baysOf(l)[c.sale.slot].turn)!;
    const yaw = car.yaw, floor = groundHeight(g.city, car.x, car.z);
    expect(car.y).toBeCloseTo(floor + PLATFORM.high);
    g.traffic.clock = 9; carlotsPlay.step!(g, 1 / 30); expect(car.yaw - yaw).toBeCloseTo(Math.PI / 2);
    const kind = car.kind; expect(purchase(g, car.sale!.key, false).ok).toBe(true);
    const mine = g.traffic.bought()!; expect(mine.kind).toBe(kind); expect(mine.y).toBeCloseTo(floor);
  });
});
