import { describe, expect, it } from 'vitest';
import { Sim, type State } from '../src/sim/sim';
import { isOpen, unlock } from '../src/sim/unlocks';
import { furnish, shop, own } from '../src/tour/stage';

const save = (s: Sim) => JSON.parse(JSON.stringify(s.snapshot())) as State;

describe('phone pages', () => {
  it('start closed until earned, and the basics are always open', () => {
    const s = new Sim(4);
    for (const p of ['Map', 'Bag', 'Empire', 'Order', 'Help', 'You']) expect(isOpen(s, p)).toBe(true);
    for (const p of ['Online', 'Heist', 'Rivals', 'Smuggling', 'City', 'Tables', 'Feds']) expect(isOpen(s, p)).toBe(false);
  });
  it('open once, say so, and stay open', () => {
    const s = new Sim(4); furnish(s, s.city.home, 'computer'); s.feed.length = 0;
    unlock(s); unlock(s);
    expect(isOpen(s, 'Online')).toBe(true);
    expect(s.feed.filter(f => f.text.includes('Online'))).toHaveLength(1);
    s.state.furn = []; expect(isOpen(s, 'Online')).toBe(true);
  });
  it('are already open in an old save that earned them, without a notice', () => {
    const s = new Sim(4); own(s, shop(s, 'corner', 'video', 'diner'));
    const state = save(s); delete (state.x as Partial<State['x']>).unlocks;
    const loaded = new Sim(state);
    expect(isOpen(loaded, 'Rivals')).toBe(true); expect(isOpen(loaded, 'City')).toBe(true);
    expect(loaded.feed.filter(f => f.text.includes('New on your phone'))).toHaveLength(0);
  });
});
