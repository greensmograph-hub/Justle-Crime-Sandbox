import { describe, expect, it } from 'vitest';
import { CHIPS, ITEMS } from '../src/sim/data';
import { Sim } from '../src/sim/sim';

describe('Brick chips', () => {
  it('is cut at the table, not broken by hand', () => {
    const s = new Sim(23);
    expect(ITEMS.brick.pocket).toBe(false); expect(ITEMS.chip.pocket).toBe(true);
    s.state.hand = { item: 'brick', furn: null, n: 3 };
    expect(s.pocketHeld().ok).toBe(false); expect(s.state.hand!.n).toBe(3); expect(s.state.bag.chip).toBe(0);
    s.state.furn = [{ id: 900, kind: 'cutting', lot: s.city.home, u: 2, v: 2, rot: 0, load: {}, left: 0, done: 0 }];
    const f = s.state.furn[0];
    expect(s.load(f).ok).toBe(true); expect(s.state.hand).toBeNull(); expect(f.load.brick).toBe(1);
    s.advance(2.1); expect(f.done).toBe(1);
    s.state.bag.weed = 0; s.state.bag.snacks = 0;
    expect(s.collect(f, { x: 0, y: 0, z: 0 }).ok).toBe(true); expect(s.state.bag.chip).toBe(2 * CHIPS.per);
  });
  it('sells a few in the street, once a day each, and agents hear of it', () => {
    const s = new Sim(23), p = s.state.people.find(q => q.job === 'street' && q.rel >= -5)!;
    s.state.day = 2; s.state.bag.chip = 10;
    expect(s.sellStreet(p, 'chip').ok).toBe(true); expect(s.state.bag.chip).toBeLessThan(10); expect(s.state.bag.chip).toBeGreaterThanOrEqual(7);
    expect(s.state.dirty).toBeGreaterThan(0); expect(s.state.x.feds.file).toBeGreaterThan(0);
    expect(s.sellStreet(p, 'chip').ok).toBe(false);
  });
});
