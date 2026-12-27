import { describe, expect, it } from 'vitest';
import { accountOf, angered, approach, CARTEL, contactOf, meetLot, order, priceOf, shut } from '../src/sim/cartel';
import { ITEMS } from '../src/sim/data';
import { contactRoom, hide, HIDES, takeShipment } from '../src/sim/shipments';
import { Sim, type State } from '../src/sim/sim';
import { lotOf } from '../src/world/city';
import { planOf } from '../src/world/interior';
import { Rng } from '../src/core/rng';

const sim = (seed: number) => { const s = new Sim(seed); s.state.dirty = 100000; return s; };

describe('where the cartels do business', () => {
  it('puts the Brick supplier in a back room at a garage, and the salt contact in a club', () => {
    for (const seed of [1, 4, 23, 99]) {
      const s = sim(seed); s.state.bag.chip = 5; s.state.bag.sparkle = 1; approach(s, 'brick'); approach(s, 'sparkle');
      expect(['stock', 'staff']).toContain(contactRoom(s, 'brick', meetLot(s, 'brick'))!.kind);
      const lot = meetLot(s, 'sparkle'); expect(contactRoom(s, 'sparkle', lot)!.kind).toBe('club'); expect(contactOf(s, 'sparkle').lot).toBe(lot);
    }
  });
  it('moves a contact from an older save to the back', () => {
    const s = sim(23); s.state.bag.sparkle = 1; approach(s, 'sparkle');
    const x = accountOf(s, 'sparkle'); contactOf(s, 'sparkle').lot = 0; delete x.at;
    const back = new Sim(JSON.parse(JSON.stringify(s.snapshot())) as State);
    expect(contactOf(back, 'sparkle').lot).toBe(meetLot(back, 'sparkle')); expect(contactRoom(back, 'sparkle', meetLot(back, 'sparkle'))!.kind).toBe('club');
  });
});

describe('pickups', () => {
  it('has somewhere of every kind in the test cities, indoors on a floor with a room for it', () => {
    for (const seed of [1, 4, 23, 99]) {
      const s = sim(seed);
      for (const how of [...HIDES.brick, ...HIDES.sparkle]) {
        const got = hide(s, how, new Rng(seed)); expect(got, `${how} in city ${seed}`).not.toBeNull();
        if (how === 'back') expect(contactRoom(s, 'brick', got!.spot.place)!.kind).toBe('stock');
        if (how === 'unit' || how === 'basement') expect(planOf(s.city, lotOf(got!.spot.place)).units.get(got!.spot.place)).toBeTruthy();
        if (how === 'trunk') expect(got!.y).toBeGreaterThan(1);
      }
    }
  });
  it('is taken a crate at a time, is saved, and changes its kind from one order to the next', () => {
    const s = sim(4); s.state.bag.chip = 5; approach(s, 'brick'); s.state.hand = null;
    expect(order(s, 'brick', 20, false).ok).toBe(true);
    const back = new Sim(JSON.parse(JSON.stringify(s.snapshot())) as State), q = accountOf(back, 'brick').ship![0];
    expect(takeShipment(back, q).ok).toBe(true); expect(back.state.hand).toMatchObject({ item: 'brick', n: ITEMS.brick.crate });
    expect(takeShipment(back, q).ok).toBe(false); expect(q.n).toBe(20 - ITEMS.brick.crate);
    accountOf(back, 'brick').next = 0; expect(order(back, 'brick', 10, false).ok).toBe(true);
    const [a, b] = accountOf(back, 'brick').ship!; expect(b.how).not.toBe(a.how);
  });
});

describe('turning on the salt contact', () => {
  it('stops the dealing for a few days and puts the price up', () => {
    const s = sim(23); s.state.bag.sparkle = 1; approach(s, 'sparkle'); const price = priceOf(s, 'sparkle');
    angered(s, 'sparkle'); expect(order(s, 'sparkle', 12, false).ok).toBe(false); expect(priceOf(s, 'sparkle')).toBeGreaterThan(price);
    s.advance(CARTEL.cold + 1); expect(shut(s, 'sparkle')).toBe(''); expect(priceOf(s, 'sparkle')).toBeGreaterThan(price);
  });
});
