import { describe, expect, it } from 'vitest';
import { Sim, type State } from '../src/sim/sim';
import { isOpen, knownCop, knownCrew, knownGang, seeGang, seenHolder, unlock } from '../src/sim/unlocks';
import { GANGS } from '../src/sim/data';
import { furnish, shop, own } from '../src/tour/stage';

const save = (s: Sim) => JSON.parse(JSON.stringify(s.snapshot())) as State;

describe('phone pages', () => {
  it('start closed until earned, and the basics are always open', () => {
    const s = new Sim(4);
    for (const p of ['Map', 'Bag', 'Empire', 'Order', 'Help', 'You']) expect(isOpen(s, p)).toBe(true);
    for (const p of ['Online', 'Bank jobs', 'Rivals', 'Smuggling', 'City', 'Tables', 'Feds']) expect(isOpen(s, p)).toBe(false);
  });
  it('open once, say so, and stay open', () => {
    const s = new Sim(4); unlock(s); expect(isOpen(s, 'Online')).toBe(false); furnish(s, s.city.home, 'rig'); s.feed.length = 0;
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

  it('knows no gangs or sergeants in a new game, and learns them from dealings', () => {
    const s = new Sim(4); unlock(s);
    for (const g of GANGS) expect(knownGang(s, g)).toBe(false);
    for (let c = 0; c < s.city.corners.length; c++) expect(seenHolder(s, c)).toBeLessThanOrEqual(0);
    expect(knownCop(s, 0)).toBe(false); expect(knownCrew(s, s.state.x.rivals.crews[0].corner)).toBe(false);
    s.feed.length = 0; s.state.x.rivals.outfits[0].found = true; unlock(s);
    expect(knownGang(s, s.state.x.rivals.outfits[0].gang)).toBe(true);
    expect(isOpen(s, 'Rivals')).toBe(true);
    seeGang(s, s.state.x.rivals.outfits[0].gang);
    expect(s.feed.filter(f => f.text.startsWith("You've run into"))).toHaveLength(1);
  });
  it('gives a game already under way the gangs and sergeant near home', () => {
    const s = new Sim(4); s.advance(72);
    const state = save(s); delete (state.x as Partial<State['x']>).unlocks;
    const loaded = new Sim(state), home = loaded.city.lots[loaded.city.home].corner;
    expect(knownCop(loaded, loaded.city.corners[home].district)).toBe(true);
    const held = loaded.control(home); if (held > 0) expect(knownGang(loaded, held as 1)).toBe(true);
    expect(loaded.feed.filter(f => f.text.startsWith("You've run into"))).toHaveLength(0);
  });
});

describe('bank jobs on the Scores page', () => {
  it('stay open in a save that had the Heist page, and say where they are when earned', () => {
    const s = new Sim(4); s.state.x.unlocks.open.push('Heist'); unlock(s, false); expect(isOpen(s, 'Bank jobs')).toBe(true);
    const n = new Sim(4); n.feed.length = 0; n.state.bag.drill = 1; unlock(n);
    expect(n.feed.filter(f => f.text.includes('under Scores'))).toHaveLength(1);
  });
});
