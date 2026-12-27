import { describe, expect, it } from 'vitest';
import { carlotsPlay, paperCar, sellRide, stolenOnLot, takeOutCar, putUpRide } from '../src/game/carlots';
import { asking, buy, offerAt, stock, type Place } from '../src/sim/carlots';
import { DEAL, buyIn, dealing, dropOffs, fetches, fit, hire, nightOdds, noSale, noStep, of, offerFor, paper, priced, putUp, sellCar, setPrice, site, step, takeOut, wash, washRoom } from '../src/sim/dealing';
import { me, valet } from '../src/sim/needs';
import { Sim, type State } from '../src/sim/sim';
import { carLotsOf, frameOf } from '../src/world/carlots';
import { street } from './street';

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
  it('pays a modest profit on a beater that has been put right, by a shop or by hand', () => {
    let best = -1e9;
    for (const seed of [1, 7, 21]) for (const o of stock(rich(seed), { lot: site(rich(seed)) })) {
      const s = rich(seed), before = worth(s); buy(s, o, false, AT); valet(s); sellCar(s, 'private', false);
      const gain = worth(s) - before; expect(gain).toBeLessThanOrEqual(DEAL.flip); best = Math.max(best, gain);
      const h = rich(seed), was = worth(h); buy(h, o, false, AT); me(h).ride!.damage = 0; sellCar(h, 'private', false);
      expect(worth(h) - was).toBeLessThanOrEqual(DEAL.flip);
    }
    expect(best).toBeGreaterThan(100);
  }, 180000);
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
      for (const u of of(s).cars) for (let p = 0; p < 3; p++) { setPrice(s, u.id, p); expect(priced(s, u)).toBeLessThan(u.paid!); u.damage = 0; expect(priced(s, u)).toBeLessThanOrEqual(u.paid! + DEAL.levels[level - 1].most); u.damage = u.bad!; }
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
