import { describe, expect, it } from 'vitest';
import { carlotsPlay, paperCar, sellRide, stolenOnLot, takeOutCar, putUpRide } from '../src/game/carlots';
import { asking, buy, carlots, stock, type Offer, type Place } from '../src/sim/carlots';
import { DEAL, buyIn, carRoom, countCar, dealing, dropOffs, fetches, fit, hire, holdBack, nightOdds, noSale, noStep, of, paper, priced, putUp, offerFor, sellCar, setPrice, site, step, takeOut, wash, washRoom } from '../src/sim/dealing';
import { finishJob, jobsLeft, locked, repairCost, toFix } from '../src/sim/carworth';
import { beatOut, harmFor } from '../src/sim/damage';
import { FIX, fitted, takeParts } from '../src/sim/fixup';
import { TUNE, restyle, tunePrice, works } from '../src/sim/tune';
import { me } from '../src/sim/needs';
import { Sim, type State } from '../src/sim/sim';
import { carLotsOf, frameOf } from '../src/world/carlots';
import { street } from './street';
import type { CarKind } from '../src/game/carPhysics';
import { tuneScreen } from '../src/ui/tune';
import type { Action, Panel } from '../src/ui/panel';
import { lotOf, lotPoint } from '../src/world/city';

const AT = { x: 0, z: 0, yaw: 0 };
const rich = (seed = 7) => { const s = new Sim(seed); s.state.dirty = s.state.bank = 200000; s.state.hour = 13; Object.assign(me(s).worn, { top: 'suit', shoes: 'loafers', chain: 'diamond', watch: 'iced' }); return s; };
const lots = (s: Sim): Place[] => carLotsOf(s.city).map((_, lot) => ({ lot }));
const owner = (level = 1, seed = 7) => { const s = rich(seed); of(s).name = 100; for (let i = 0; i < level; i++) expect(step(s).ok).toBe(true); return s; };
const worth = (s: Sim) => s.state.dirty + s.state.bank;

describe('selling cars', () => {
  it('never pays back a car that nothing was done to, whoever buys it', () => {
    for (const seed of [1, 7, 21]) for (const p of lots(rich(seed))) for (const o of stock(rich(seed), p)) for (const to of ['lot', 'private'] as const) {
      const s = rich(seed), before = worth(s); if (!buy(s, o, false, AT).ok) continue;
      expect(sellCar(s, to, false).ok).toBe(true); expect(worth(s), `${o.kind} ${to}`).toBeLessThan(before);
    }
  }, 180000);
  it('prices a $600 saloon near $480 as it is and $1,050 with every job done, a job at a time', () => {
    const c = { kind: 'sedan', damage: 0.5, paid: 600, bad: 0.5, rough: toFix(undefined, 0.5) };
    const at = () => offerFor(c, 'private'), seen = [at()];
    expect(seen[0]).toBe(480);
    const h = harmFor(0.5, 3); c.damage = beatOut(c.damage, h, 1, locked(c)); seen.push(at());
    expect(c.damage).toBeGreaterThanOrEqual(locked(c));
    for (const job of ['paint', 'glass', 'engine'] as const) { c.damage = finishJob(c, job); seen.push(at()); }
    expect([...seen].sort((x, y) => x - y)).toEqual(seen); expect(seen.at(-1)).toBeGreaterThan(1020); expect(seen.at(-1)).toBeLessThanOrEqual(1050);
    expect(jobsLeft(c)).toEqual([]);
  });
  it('earns about $400 a day at most from doing every job by hand, over 30 days', () => {
    const days = 30, seeds = [1, 7, 21];
    let total = 0, sales = 0;
    for (const seed of seeds) {
      const s = rich(seed), shop = s.state.biz.find(b => works(s, b))!, start = worth(s);
      for (let d = 2; d < 2 + days; d++) {
        s.state.day = d; s.state.hour = 13;
        // The two that promise most, of everything on the lots and outside the body shops.
        const places: Place[] = [...lots(s), ...s.state.biz.filter(b => ['garage', 'chop'].includes(s.kind(b))).map(b => ({ shop: b.lot }))];
        const gain = (o: Offer) => offerFor({ kind: o.kind, damage: 0, paid: o.price, bad: o.damage, rough: { ...toFix(o.rough, o.damage)!, todo: 0 } }, 'private') - o.price;
        const best = places.flatMap(p => stock(s, p)).filter(o => o.damage >= 0.08).sort((a, b) => gain(b) - gain(a));
        let done = 0;
        for (const o of best) {
          if (done === 2) break;
          me(s).ride = null; if (!buy(s, o, false, AT).ok) continue;
          const car = me(s).ride!; car.harm ??= harmFor(car.damage, d);
          s.state.dirty -= TUNE.filler; car.damage = beatOut(car.damage, car.harm, 1, locked(car));
          expect(restyle(s, shop, false, { paint: (car.tune?.paint ?? 0) + 1 }, 1).ok).toBe(true);
          for (const job of ['glass', 'engine'] as const) { expect(takeParts(s).ok).toBe(true); fitted(car, job, 1); }
          expect(jobsLeft(car)).toEqual([]); expect(sellCar(s, done ? 'lot' : 'private', false).ok).toBe(true); done++; sales++;
        }
        carlots.day(s);
      }
      total += worth(s) - start;
    }
    const daily = total / seeds.length / days;
    console.log(`flipping by hand: ${Math.round(daily)} a day, ${Math.round(total / sales)} a car, ${(sales / seeds.length / days).toFixed(2)} cars a day`);
    expect(daily).toBeGreaterThan(250); expect(daily).toBeLessThanOrEqual(430);
  }, 180000);
  it('shares one day\u2019s limit between beaters and stolen cars on new IDs, over a full day of both', () => {
    const s = rich(), done = (paid: number) => ({ kind: 'sedan', color: 0, damage: 0, paid, bad: 0.5, rough: { rust: 0, odd: -1, caps: false, todo: 0, was: 0.5 }, x: 0, z: 0, yaw: 0 });
    const before = worth(s);
    me(s).ride = done(600); expect(sellCar(s, 'private', false).ok).toBe(true);
    const beater = worth(s) - before - 600 - DEAL.work; expect(beater).toBeGreaterThan(150);
    // A stolen car that cost $220 in papers and would fetch far more.
    const stolen = countCar(s, 2000, DEAL.papers) - DEAL.papers;
    expect(beater + stolen).toBeLessThanOrEqual(DEAL.day); expect(carRoom(s)).toBeLessThan(10);
    expect(countCar(s, 2000, DEAL.papers)).toBeLessThanOrEqual(DEAL.papers + 10);
    s.state.day++; expect(carRoom(s)).toBe(DEAL.day);
    // Stolen first leaves less for the beater, never more for both.
    countCar(s, 2000, DEAL.papers); const was = worth(s); me(s).ride = done(600); sellCar(s, 'private', false);
    expect(worth(s) - was).toBeLessThanOrEqual(600 + DEAL.work + 10);
  });
  it('takes only so many a day', () => {
    const s = rich();
    for (let i = 0; i < 3; i++) { me(s).ride = { kind: 'sedan', color: 0, damage: 0.2, paid: 800, x: 0, z: 0, yaw: 0 }; sellCar(s, 'private', false); }
    expect(noSale(s, 'private')).not.toBe(''); expect(me(s).ride).not.toBeNull();
    s.state.day++; expect(noSale(s, 'private')).toBe('');
  });
});

describe('a lot of one\u2019s own', () => {
  it('needs a name and money for each step', () => {
    const s = rich(); expect(noStep(s)).toMatch(/Sell 3 more/);
    of(s).name = 3; s.state.bank = 10; expect(noStep(s)).toMatch(/this needs/);
    s.state.bank = 100000; expect(step(s).ok).toBe(true); expect(noStep(s)).toMatch(/Sell 9 more/);
  });
  it('is stocked from what is brought round, from the car in hand, and sells through a salesman', () => {
    const s = owner(1), o = dropOffs(s)[0];
    expect(buyIn(s, o.key).ok).toBe(true); expect(of(s).cars[0].paid).toBe(asking(s, o));
    me(s).ride = { kind: 'sedan', color: 0, damage: 0.2, x: 0, z: 0, yaw: 0 }; expect(putUp(s).ok).toBe(true); expect(me(s).ride).toBeNull();
    for (const u of of(s).cars) setPrice(s, u.id, 0);
    hire(s, 'salesman', true); const bank = s.state.bank;
    for (let h = 0; h < 24 * 8; h++) { s.state.day = 2 + Math.floor(h / 24); s.state.hour = h % 24; dealing.hour(s); }
    expect(of(s).cars.length).toBe(0); expect(s.state.bank).toBeGreaterThan(bank);
  });
  it('sells nothing for more than it cost unless it was put right, at any level or price', () => {
    for (const level of [1, 2, 3]) {
      const s = owner(level);
      for (const o of dropOffs(s)) { buyIn(s, o.key); }
      for (const u of of(s).cars) for (let p = 0; p < 3; p++) { setPrice(s, u.id, p); expect(priced(s, u)).toBeLessThan(u.paid!); u.damage = 0; expect(priced(s, u)).toBeLessThanOrEqual(u.paid! + DEAL.levels[level - 1].most + repairCost(u.kind, u.bad!)); u.damage = u.bad!; }
    }
    expect(fetches({ kind: 'limo', damage: 0, paid: 500, bad: 0 }, 2, 800)).toBeLessThan(500);
  });
  it('gives back a car to drive, with the old one taking its bay', () => {
    const s = owner(1); buyIn(s, dropOffs(s)[0].key); const u = of(s).cars[0];
    me(s).ride = { kind: 'coupe', color: 1, damage: 0.1, paid: 2000, bad: 0.1, x: 0, z: 0, yaw: 0 };
    expect(takeOut(s, u.id).ok).toBe(true); expect(me(s).ride!.paid).toBe(u.paid); expect(of(s).cars.map(c => c.kind)).toEqual(['coupe']);
  });
  it('keeps false papers to one car a day, and never lets it be driven off', () => {
    const s = owner(1), car = { kind: 'limo', color: 0, damage: 0 };
    expect(paper(s, car).ok).toBe(true); expect(paper(s, car).ok).toBe(false);
    const u = of(s).cars[0]; expect(priced(s, u)).toBeLessThanOrEqual(DEAL.hotMost); expect(takeOut(s, u.id).ok).toBe(false);
  });
  it('washes only so much a day', () => {
    const s = owner(1), bank = s.state.bank; expect(wash(s, 1e6).ok).toBe(true); expect(washRoom(s)).toBe(0); expect(wash(s, 1).ok).toBe(false);
    expect(s.state.x.cash.washing[0].n).toBe(DEAL.levels[0].wash); expect(s.state.bank).toBe(bank);
  });
  it('is safer with everything fitted, and loses cars at night without', () => {
    const s = owner(1), bare = nightOdds(s); for (const k of ['fence', 'dog', 'lights', 'cameras'] as const) fit(s, k); hire(s, 'guard', true);
    expect(nightOdds(s)).toBeLessThan(bare / 5);
    const t = owner(3); for (const o of dropOffs(t)) buyIn(t, o.key);
    const sum = () => of(t).cars.reduce((n, u) => n + 1 - u.damage, 0), was = sum();
    for (let d = 2; d < 40; d++) { t.state.day = d; dealing.day(t); }
    expect(sum()).toBeLessThan(was);
  });
  it('comes through a save, and an older save starts with none', () => {
    const s = owner(2); buyIn(s, dropOffs(s)[0].key);
    const back = new Sim(JSON.parse(JSON.stringify(s.snapshot())) as State); expect(of(back)).toEqual(of(s));
    const old = JSON.parse(JSON.stringify(new Sim(7).snapshot())) as State; delete (old.x as Partial<State['x']>).dealing;
    expect(of(new Sim(old)).level).toBe(0);
  });
});

const work = () => ({ paint: 3, parts: { engine: 2 } });
const beater = () => ({ kind: 'sedan', color: 0, damage: 0.5, paid: 600, bad: 0.5, x: 0, z: 0, yaw: 0 });

describe('earning from the lot', () => {
  it('counts the repair when it caps the profit, and still loses on a straight sale back', () => {
    const done = { kind: 'sedan', damage: 0, paid: 600, bad: 0.5 };
    expect(fetches(done, 2, 300)).toBe(600 + 300 + repairCost('sedan', 0.5));
    expect(fetches({ ...done, damage: 0.5 }, 2, 300)).toBeLessThan(600);
  });
  it('holds a car back from the salesman until the mechanic has fixed it', () => {
    const s = owner(1); hire(s, 'salesman', true); hire(s, 'mechanic', true);
    me(s).ride = beater(); putUp(s); const u = of(s).cars[0]; setPrice(s, u.id, 0); expect(holdBack(s, u.id, true).ok).toBe(true);
    const open = (day: number) => { for (let h = 9; h < 19; h++) { s.state.day = day; s.state.hour = h; dealing.hour(s); } };
    open(2); open(3); expect(of(s).cars.length).toBe(1);
    s.state.day = 4; dealing.day(s); expect(u.damage).toBe(0); expect(u.hold).toBe(false);
    for (let d = 4; d < 30; d++) open(d); expect(of(s).cars.length).toBe(0);
  });
  it('holds what is bought in damaged while there is a mechanic to fix it', () => {
    const s = owner(1); buyIn(s, dropOffs(s)[0].key); expect(of(s).cars[0].hold).toBe(false);
    hire(s, 'mechanic', true); buyIn(s, dropOffs(s)[0].key); expect(of(s).cars[1].hold).toBe(true);
  });
  it('keeps the work done to a car through the lot and back', () => {
    const s = owner(1);
    me(s).ride = { ...beater(), tune: work() }; putUp(s); expect(of(s).cars[0].tune).toEqual(work());
    me(s).ride = { ...beater(), tune: { paint: 5 } }; expect(takeOut(s, of(s).cars[0].id).ok).toBe(true);
    expect(me(s).ride!.tune).toEqual(work()); expect(of(s).cars[0].tune).toEqual({ paint: 5 });
  });
  it('charges a salesman\u2019s day to one who is let go before the morning', () => {
    const s = owner(1), had = () => worth(s);
    s.state.day = 2; s.state.hour = 8; dealing.day(s); hire(s, 'salesman', true); s.state.hour = 10; dealing.hour(s); hire(s, 'salesman', false);
    let was = had(); s.state.day = 3; dealing.day(s); expect(was - had()).toBe(DEAL.wage.salesman);
    was = had(); s.state.day = 4; dealing.day(s); expect(had()).toBe(was);
    hire(s, 'salesman', true); hire(s, 'salesman', false); s.state.day = 5; dealing.day(s); expect(had()).toBe(was);
  });
  it.each([1, 2, 3])('pays back the price of level %i in three to seven weeks, over 30 days', level => {
    const days = 30, seeds = [1, 7, 21];
    let total = 0;
    for (const seed of seeds) {
      const s = owner(level, seed);
      for (const k of ['fence', 'dog', 'lights', 'cameras'] as const) fit(s, k);
      hire(s, 'salesman', true); hire(s, 'mechanic', true);
      // Stock still on the lot counts at what it cost.
      const have = () => worth(s) + of(s).cars.reduce((n, u) => n + (u.paid ?? 0), 0), was = have();
      for (let d = 2; d < 2 + days; d++) {
        s.state.day = d; s.state.hour = 7; dealing.day(s);
        for (const o of dropOffs(s)) buyIn(s, o.key);
        for (let h = DEAL.hours[0]; h < DEAL.hours[1]; h++) { s.state.hour = h; dealing.hour(s); }
      }
      total += have() - was;
    }
    const payback = DEAL.levels[level - 1].cost / (total / seeds.length / days);
    console.log(`level ${level}: ${Math.round(total / seeds.length / days)} a day, pays back in ${Math.round(payback)} days`);
    expect(payback).toBeGreaterThan(20); expect(payback).toBeLessThan(50);
  }, 180000);
});

describe('fixing up at a garage', () => {
  it('offers each job for the car parked out front, and the price goes up with each', () => {
    const s = rich(), g = street(7, s), b = s.state.biz.find(q => works(s, q) && s.kind(q) === 'garage')!;
    const o = stock(s, { lot: site(s) })[0]; expect(buy(s, o, false, AT).ok).toBe(true);
    const q = lotPoint(g.city.lots[lotOf(b.lot)], 0); g.traffic.bring(me(s).ride!, g.traffic.dress(q.x, q.z, 0, 0, o.kind as CarKind));
    const rows = () => tuneScreen.shop!(g, b, s.state.people[b.owner], { close: () => {} } as unknown as Panel);
    const labels = () => rows().map(r => ('label' in r ? r.label : 'h' in r ? r.h : ''));
    expect(labels().join()).toMatch(/Fix it up to sell.*New glass and wheels.*Rebuild and tune.*Have them rebuild/);
    const before = offerFor(me(s).ride!, 'private'), had = s.state.dirty, row = rows().find(r => 'label' in r && r.label.startsWith('Have them rebuild'));
    (row as Action).run!();
    expect(had - s.state.dirty).toBe(FIX.parts * FIX.part + tunePrice(s, b, false)); expect(offerFor(me(s).ride!, 'private')).toBeGreaterThan(before);
    expect(labels().join()).not.toMatch(/rebuild/);
  });
});

describe('the lot in the street', () => {
  const onLot = () => {
    const s = owner(1), g = street(7, s), l = carLotsOf(g.city)[site(s)], f = frameOf(l), [x, z] = f.at(f.w / 2, 3);
    buyIn(s, dropOffs(s)[0].key); Object.assign(g.player, { x, y: 0, z });
    const tick = () => carlotsPlay.step!(g, 1); tick();
    return { s, g, l, f, tick, mine: () => g.traffic.cars.filter(c => c.unit !== undefined) };
  };
  it('stands the player\u2019s cars in the bays and nobody else\u2019s', () => {
    const { s, g, mine } = onLot();
    expect(mine().length).toBe(1); expect(g.traffic.cars.some(c => c.sale && 'lot' in c.sale.place && c.sale.place.lot === site(s))).toBe(false);
  });
  it('drives one off and puts it back', () => {
    const { s, g, mine, tick } = onLot(), id = of(s).cars[0].id;
    expect(takeOutCar(g, id).ok).toBe(true); tick(); expect(mine().length).toBe(0); expect(g.traffic.bought()).toBeTruthy();
    expect(putUpRide(g).ok).toBe(true); tick(); expect(mine().length).toBe(1); expect(g.traffic.bought()).toBeUndefined();
  });
  it('sells the car in the street along with the papers', () => {
    const { s, g, tick } = onLot(); takeOutCar(g, of(s).cars[0].id); tick();
    expect(sellRide(g, 'private', false).ok).toBe(true); expect(g.traffic.bought()).toBeUndefined(); expect(me(s).ride).toBeNull();
  });
  it('papers a stolen car that was driven onto it', () => {
    const { s, g, f, tick, mine } = onLot(), [x, z] = f.at(f.w / 2, 8), c = g.traffic.dress(x, z, 0, 0, 'sedan');
    g.traffic.decor.pop(); g.traffic.cars.push(c); c.stolen = c.open = true; g.lastCar = c;
    expect(stolenOnLot(g)).toBe(c); expect(paperCar(g).ok).toBe(true); tick(); expect(mine().length).toBe(2); expect(of(s).cars.at(-1)!.hot).toBe(true);
  });
});
