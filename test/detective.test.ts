import { beforeEach, describe, expect, it } from 'vitest';
import { askAbout, clean, complain, detective, moveIn, noteTheft, payOff, recover, refuse, sellWord, thefts } from '../src/sim/detective';
import { officerOf, officers, refusal, strikeDeal } from '../src/sim/precinct';
import { Sim } from '../src/sim/sim';

let sim: Sim, home: number, d: number;
beforeEach(() => { sim = new Sim(5); home = sim.state.biz.find(b => b.faction === 0)!.lot; d = sim.district(home); sim.state.day = 10; sim.state.dirty = 1000; sim.state.heat.fill(0); });
const night = () => { sim.state.x.detective.move!.until = sim.now(); detective.hour(sim); };

describe('detectives', () => {
  it('deals motives that differ between games, and never gives home the one who cannot be paid', () => {
    const seen = new Set<string>();
    for (let seed = 1; seed <= 12; seed++) {
      const s = new Sim(seed), at = s.district(s.state.biz.find(b => b.faction === 0)!.lot);
      expect(officerOf(s, at).motive).not.toBe('crusader'); seen.add(officers(s).map(o => o.motive).join());
    }
    expect(seen.size).toBeGreaterThan(3);
  });
  it('gives a save from before motives some, keeping trust and favors', () => {
    const o = officerOf(sim, d); o.rel = 20; o.favors = 2; delete o.motive;
    expect(officerOf(sim, d).motive).toBeDefined(); expect(officerOf(sim, d)).toMatchObject({ rel: 20, favors: 2 });
  });
  it('cannot be paid when on a crusade', () => {
    const o = officerOf(sim, d); o.motive = 'crusader'; o.rel = 50;
    expect(refusal(sim, o)).toContain('does not take money'); expect(strikeDeal(sim, d).ok).toBe(false);
  });
  it('gets a clean owner their money back, and nobody else', () => {
    officerOf(sim, d).motive = 'climber'; noteTheft(sim, home, 300);
    sim.crime(d, 5); expect(clean(sim, d)).toBe(false); expect(recover(sim, d).ok).toBe(false);
    sim.state.heat[d] = 0; sim.state.x.detective.last = {};
    expect(recover(sim, d).ok).toBe(true); expect(sim.state.dirty).toBe(1300); expect(thefts(sim, d)).toHaveLength(0);
  });
  it('takes a cut when crooked', () => {
    officerOf(sim, d).motive = 'take'; noteTheft(sim, home, 300); recover(sim, d); expect(sim.state.dirty).toBe(1210);
  });
  it('pays for word about a gang the player knows', () => {
    officerOf(sim, d).motive = 'climber'; sim.state.x.unlocks.gangs = [1];
    expect(sellWord(sim, d, 1).ok).toBe(true); expect(sim.state.dirty).toBe(1300); expect(sellWord(sim, d, 1).ok).toBe(false);
  });
  it('takes no complaint when there is nothing to complain of', () => { expect(complain(sim, d).ok).toBe(false); });
  it('tells a shopkeeper\'s rumor and remembers the motive', () => { expect(askAbout(sim, d).ok).toBe(true); expect(officerOf(sim, d).known).toBe(true); });
  it('watches a place once interest is high, can be paid off, and otherwise searches it', () => {
    const o = officerOf(sim, d); o.motive = 'take'; o.lean = 90; sim.state.heat[d] = 60; detective.day(sim);
    expect(moveIn(sim, d)?.price).toBeGreaterThan(0); const price = moveIn(sim, d)!.price;
    expect(payOff(sim, d).ok).toBe(true); expect(sim.state.dirty).toBe(1000 - price); expect(moveIn(sim, d)).toBeNull();
    o.lean = 90; detective.day(sim); expect(refuse(sim, d).ok).toBe(true);
    const b = sim.bizAt(home)!; b.store.weed = 30; night();
    expect(moveIn(sim, d)).toBeNull(); expect(b.store.weed).toBe(10); expect(b.closedUntil).toBeGreaterThan(sim.now());
  });
  it('leaves a clean player alone', () => { const o = officerOf(sim, d); o.lean = 50; detective.day(sim); expect(o.lean).toBeLessThan(50); expect(moveIn(sim, d)).toBeNull(); });
});
