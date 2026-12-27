import { describe, expect, it } from 'vitest';
import { LockRules } from '../src/game/lockpick';
import { GRADES } from '../src/game/lockpick';
import { frisk } from '../src/sim/flash';
import { PICKS, buyPicks, sellsPicks, snapPick } from '../src/sim/picks';
import { is } from '../src/sim/persona';
import { POCKET } from '../src/sim/data';
import { Sim } from '../src/sim/sim';
import { isStraight } from '../src/sim/straight';
import { cousin } from '../src/sim/story';

const owner = (sim: Sim, kind: string) => { const b = sim.state.biz.find(q => sim.kind(q) === kind && q.faction === -1)!; return { b, p: sim.state.people[b.owner] }; };
/** Let go well short of the line on the pin that binds. */
const slip = (r: LockRules) => { r.select(r.binding); r.press(true); r.step(0.3); r.press(false); r.step(1); };

describe('lock picks', () => {
  it('start a new game and an older save with a few', () => {
    const sim = new Sim(7); expect(sim.state.bag.picks).toBe(PICKS.start);
    const old = JSON.parse(JSON.stringify(sim.state)); delete old.bag.picks;
    expect(new Sim(old).state.bag.picks).toBe(PICKS.start);
    old.bag.picks = 0; expect(new Sim(old).state.bag.picks).toBe(0);
  });
  it('are given to an older save with full pockets, and nothing is lost', () => {
    const old = JSON.parse(JSON.stringify(new Sim(7).state)); delete old.bag.picks;
    for (const k of Object.keys(old.bag)) old.bag[k] = 0; old.bag.snacks = POCKET;
    const sim = new Sim(old); expect(sim.state.bag.snacks).toBe(POCKET); expect(sim.state.bag.picks).toBe(PICKS.start);
    expect(sim.pocketRoom('weed')).toBe(0);
  });
  it('break one at each slip, and the game ends with the last', () => {
    const r = new LockRules(GRADES.plain, () => 0.5, 2);
    slip(r); expect(r.state).toBe('open'); slip(r); expect(r.state).toBe('lost'); expect(r.slips).toBe(2);
    const plenty = new LockRules(GRADES.plain, () => 0.5, 9); slip(plenty); slip(plenty); expect(plenty.state).toBe('open'); slip(plenty); expect(plenty.state).toBe('lost');
  });
  it('never go below none', () => {
    const sim = new Sim(7); sim.state.bag.picks = 1; snapPick(sim); snapPick(sim); expect(sim.state.bag.picks).toBe(0);
  });
  it('are sold by a pawn shop only to somebody it trusts', () => {
    const sim = new Sim(7), { p } = owner(sim, 'pawn'); sim.state.dirty = 500; p.rel = 0;
    expect(sellsPicks(sim, p)).toBe(false); expect(buyPicks(sim, p, 1).ok).toBe(false);
    p.rel = 30; expect(buyPicks(sim, p, 5).ok).toBe(true); expect(sim.state.bag.picks).toBe(PICKS.start + 5); expect(sim.state.dirty).toBe(425);
    // Each takes a place in the pockets, and no more are sold than there is room for.
    const used = sim.pocketUsed(); expect(buyPicks(sim, p, 2).ok).toBe(true); expect(sim.pocketUsed()).toBe(used + 2);
    const room = sim.pocketRoom('picks'), had = sim.state.bag.picks; sim.state.dirty = 5000; expect(buyPicks(sim, p, 99).ok).toBe(true);
    expect(sim.state.bag.picks).toBe(had + room); expect(sim.pocketUsed()).toBe(POCKET); expect(buyPicks(sim, p, 1).ok).toBe(false);
  });
  it('can always be had from the cousin, and from a crooked soul in the street', () => {
    for (const seed of [1, 2, 3, 4, 5]) {
      const sim = new Sim(seed); expect(sellsPicks(sim, cousin(sim)!)).toBe(true);
      expect(sim.state.people.some(p => p.job === 'street' && is(p, 'crooked'))).toBe(true);
    }
  });
  it('are never sold by a shopkeeper who keeps it clean, or by most trades', () => {
    const sim = new Sim(7), family = cousin(sim);
    for (const b of sim.state.biz) { const p = sim.state.people[b.owner]; if (!p || p === family) continue; p.rel = 40; if (isStraight(sim, b) || !['pawn', 'chop'].includes(sim.kind(b))) expect(sellsPicks(sim, p)).toBe(false); }
  });
  it('may be taken by an officer', () => {
    let kept = 0, left = 0;
    for (let i = 0; i < 40; i++) { const sim = new Sim(3); sim.state.bag.weed = 0; sim.state.stats.frisked = i; frisk(sim, 0); if (sim.state.bag.picks) left++; else kept++; }
    expect(kept).toBeGreaterThan(5); expect(left).toBeGreaterThan(5);
  });
});
