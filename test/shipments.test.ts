import { describe, expect, it } from 'vitest';
import { accountOf, approach, contactOf, meetLot, order } from '../src/sim/cartel';
import { ITEMS } from '../src/sim/data';
import { contactRoom, hide, HIDES, takeShipment } from '../src/sim/shipments';
import { Sim, type State } from '../src/sim/sim';
import { lotOf } from '../src/world/city';
import { planOf } from '../src/world/interior';
import { Rng } from '../src/core/rng';

const sim = (seed: number) => { const s = new Sim(seed); s.state.dirty = 100000; return s; };

describe('where the cartels do business', () => {
  it('puts the Brick supplier in a back room at a garage, and the salt contact in an ordinary utility room', () => {
    for (const seed of [1, 4, 23, 99]) {
      const s = sim(seed); s.state.bag.chip = 5; s.state.bag.sparkle = 1; approach(s, 'brick'); approach(s, 'sparkle');
      expect(['stock', 'staff']).toContain(contactRoom(s, 'brick', meetLot(s, 'brick'))!.kind);
      const lot = meetLot(s, 'sparkle'); expect(contactRoom(s, 'sparkle', lot)!.kind).toBe('staff'); expect(s.city.lots[lot].biz).toBeNull(); expect(contactOf(s, 'sparkle').lot).toBe(lot);
    }
  });
  it('moves a contact from an older save to the back', () => {
    const s = sim(23); s.state.bag.sparkle = 1; approach(s, 'sparkle');
    const x = accountOf(s, 'sparkle'); contactOf(s, 'sparkle').lot = 0; delete x.at;
    const back = new Sim(JSON.parse(JSON.stringify(s.snapshot())) as State);
    expect(contactOf(back, 'sparkle').lot).toBe(meetLot(back, 'sparkle')); expect(contactRoom(back, 'sparkle', meetLot(back, 'sparkle'))!.kind).toBe('staff');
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
