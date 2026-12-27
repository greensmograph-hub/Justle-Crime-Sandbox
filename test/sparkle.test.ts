import { describe, expect, it } from 'vitest';
import { CARTELS, accept, accountOf, approach, limitOf, order, payDebt, priceOf, refuse } from '../src/sim/cartel';
import { BIZ, FURN, ITEMS, type FurnKind } from '../src/sim/data';
import { Sim } from '../src/sim/sim';
import { SPARKLE, appetite, deliver, finishTank, handSale, nightOf, promoted, sign, weekday } from '../src/sim/sparkle';

const at = { x: 0, y: 0, z: 0 };
let id = 5000;
function room(...kinds: FurnKind[]) {
  const s = new Sim(23); s.state.furn = []; const lot = s.city.home;
  for (const kind of kinds) s.state.furn.push({ id: id++, kind, lot, u: 2, v: 2, rot: 0, load: {}, left: 0, done: 0 });
  s.state.dirty = 100000; s.state.x.risks.allow[lot] = 99;
  return { s, lot, tank: s.state.furn.find(f => f.kind === 'trap')! };
}

describe('crystal tanks', () => {
  it('give one harvest a night, and nothing grows by day', () => {
    const { s, tank } = room('trap', 'cooler', 'blackout', 'tester'); s.state.hour = 9; s.state.bag.neon = 6;
    expect(s.load(tank).ok).toBe(true); s.advance(10); expect(tank.done).toBe(0);
    s.advance(12); expect(tank.done).toBe(1); s.advance(6); expect(tank.done).toBe(1);
    s.collect(tank, at); expect(s.carrying('shimmer')).toBeGreaterThanOrEqual(4);
  });
  it('lose a batch to a lamp, and half of it without cooling', () => {
    const lamp = room('trap', 'cooler', 'lamp'); lamp.tank.done = 1; expect(finishTank(lamp.s, lamp.tank)).toContain('light'); expect(lamp.tank.done).toBe(0);
    const warm = room('trap', 'tester'); warm.tank.done = 1; expect(finishTank(warm.s, warm.tank)).toContain('warm'); expect(warm.tank.extra).toBe(-4 * SPARKLE.warm);
  });
  it('net about $1,500 a day from six tanks', () => {
    const costs = 12 * priceOf(new Sim(23), 'sparkle') + 24 * ITEMS.inhaler.price + 6 * SPARKLE.coolant;
    expect(24 * ITEMS.sparkle.price - costs).toBeGreaterThan(1350);
    expect(24 * ITEMS.sparkle.price - costs).toBeLessThan(1750);
  });
  it('lets a save from before keep what was growing', () => {
    const { s, tank } = room('trap'); tank.left = 3; s.state.bag.neon = 7; const save = JSON.parse(JSON.stringify(s.snapshot())); delete save.x.sparkle; delete save.x.cartel;
    const back = new Sim(save), t = back.state.furn.find(f => f.kind === 'trap')!;
    expect(back.carrying('neon')).toBe(7); expect(accountOf(back, 'sparkle').met).toBe(true); expect(t.was).toBe(4);
    back.state.hour = 22; back.advance(4); back.collect(t, at); expect(back.carrying('shimmer')).toBeGreaterThanOrEqual(6);
  });
});

describe('the salt contact', () => {
  it('is the only one who sells, and only finds a player worth the trouble', () => {
    expect(Object.values(BIZ).some(b => b.sells.includes('neon'))).toBe(false);
    const s = new Sim(23); approach(s, 'sparkle'); expect(accountOf(s, 'sparkle').met).toBe(false);
    s.state.bag.sparkle = 1; approach(s, 'sparkle'); expect(accountOf(s, 'sparkle').met).toBe(true);
  });
  it('drops crates somewhere with a marker, and sells more to a steady buyer', () => {
    const s = new Sim(23); s.state.dirty = 10000; const most = limitOf(s, 'sparkle');
    expect(order(s, 'sparkle', 24, false).ok).toBe(true);
    expect(s.state.crates.filter(c => c.item === 'neon' && c.drop).reduce((n, c) => n + c.n, 0)).toBe(24);
    expect(s.state.dirty).toBe(10000 - 24 * CARTELS.sparkle.price);
    expect(limitOf(s, 'sparkle')).toBeGreaterThan(most); expect(order(s, 'sparkle', 12, false).ok).toBe(false);
  });
  it('fronts salts on a deadline', () => {
    const s = new Sim(23); s.state.bag.sparkle = 1; approach(s, 'sparkle');
    expect(order(s, 'sparkle', 12, true).ok).toBe(true); const x = accountOf(s, 'sparkle'), owed = x.debt!.amount;
    s.advance(73); expect(x.debt!.missed).toBe(1); expect(x.debt!.amount).toBeGreaterThan(owed);
    s.state.dirty = 5000; expect(payDebt(s, 'sparkle').ok).toBe(true); expect(x.debt).toBeNull();
  });
  it('asks favors, with a price for saying no', () => {
    const s = new Sim(23), x = accountOf(s, 'sparkle'), price = priceOf(s, 'sparkle');
    x.favor = { kind: 'wash', until: s.now() + 24, taken: false, lot: -1 }; expect(refuse(s, 'sparkle').ok).toBe(true); expect(priceOf(s, 'sparkle')).toBeGreaterThan(price);
    s.state.bank = 2000; x.favor = { kind: 'wash', until: s.now() + 24, taken: false, lot: -1 }; expect(accept(s, 'sparkle').ok).toBe(true); expect(s.state.bank).toBe(1000);
  });
});

describe('selling at night', () => {
  it('starts on a Friday', () => { expect(weekday(1)).toBe(5); });
  it('sells by hand only at night, until the room has had enough', () => {
    const s = new Sim(23); s.state.bag.sparkle = 60; s.state.hour = 14; expect(handSale(s, 9, 9, 'bar', 10).ok).toBe(false);
    s.state.hour = 23; const room = appetite(s, 9, 'bar'); let tries = 0;
    while (appetite(s, 9, 'bar') && tries++ < 40) { s.state.x.sparkle.banned = {}; handSale(s, 9, 9, 'bar', 10); }
    expect(s.carrying('sparkle')).toBe(60 - room); expect(s.state.dirty).toBeGreaterThan(room * ITEMS.sparkle.price);
  });
  it('turns into a residency', () => {
    const s = new Sim(23); s.state.x.sparkle.total[9] = SPARKLE.promoter; expect(promoted(s, 9)).toBe(true); expect(sign(s, 9).ok).toBe(true);
    s.state.bag.sparkle = 20; s.state.hour = 18; expect(deliver(s, 9, 9).ok).toBe(true); expect(s.state.x.sparkle.residency[9].n).toBe(SPARKLE.first + SPARKLE.grows);
    expect(nightOf(s)).toBe(1);
  });
  it('puts curtains and a testing kit on sale', () => { expect(FURN.blackout.cost).toBeGreaterThan(0); expect(FURN.tester.cost).toBeGreaterThan(0); });
});
