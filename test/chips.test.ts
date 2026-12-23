import { describe, expect, it } from 'vitest';
import { CHIPS, ITEMS, POCKET } from '../src/sim/data';
import { Sim } from '../src/sim/sim';

describe('Brick chips', () => {
  it('breaks Brick in your arms or on a rack into pocket goods, and only with room', () => {
    const s = new Sim(23), b = s.bizAt(s.city.home)!;
    expect(ITEMS.brick.pocket).toBe(false); expect(ITEMS.chip.pocket).toBe(true);
    s.state.hand = { item: 'brick', furn: null, n: 2 };
    expect(s.pocketHeld().ok).toBe(true); expect(s.state.bag.chip).toBe(CHIPS.per); expect(s.state.hand!.n).toBe(1);
    expect(s.pocketHeld().ok).toBe(true); expect(s.state.hand).toBeNull();
    b.store.brick = 1; s.state.bag.snacks = POCKET - s.pocketUsed() - CHIPS.per + 1;
    expect(s.breakBrick(b).ok).toBe(false); expect(b.store.brick).toBe(1);
    s.state.bag.weed = 0; s.state.bag.snacks = 0; expect(s.breakBrick(b).ok).toBe(true); expect(b.store.brick).toBe(0); expect(s.state.bag.chip).toBe(CHIPS.per * 3);
  });
  it('sells a few in the street, once a day each, and agents hear of it', () => {
    const s = new Sim(23), p = s.state.people.find(q => q.job === 'street' && q.rel >= -5)!;
    s.state.day = 2; s.state.bag.chip = 10;
    expect(s.sellStreet(p, 'chip').ok).toBe(true); expect(s.state.bag.chip).toBeLessThan(10); expect(s.state.bag.chip).toBeGreaterThanOrEqual(7);
    expect(s.state.dirty).toBeGreaterThan(0); expect(s.state.x.feds.file).toBeGreaterThan(0);
    expect(s.sellStreet(p, 'chip').ok).toBe(false);
  });
});
