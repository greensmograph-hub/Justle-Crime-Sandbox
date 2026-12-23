import { describe, expect, it } from 'vitest';
import { dailyFlows } from '../src/sim/places';
import { Sim } from '../src/sim/sim';
import { noteMade, noteSold, OWN, perDay, soFar } from '../src/sim/tally';

const hire = (s: Sim) => { const p = s.state.people.find(q => q.job === 'street' && !q.crew && !s.state.x.missions.hotels.some(h => h.who === q.id))!; p.crew = 'runner'; p.post = s.home().lot; return p; };

describe('what places make and sell', () => {
  it('shows today until a whole day has passed, then averages the full days', () => {
    const s = new Sim(3), lot = s.home().lot;
    noteMade(s, lot, { weed: 40 }); expect([soFar(s), perDay(s, lot).made.weed]).toEqual([true, 40]);
    s.state.day++; noteMade(s, lot, { weed: 20 }); noteSold(s, lot, 'weed', 6, 90);
    s.state.day++; noteMade(s, lot, { weed: 10 });
    s.state.day++;
    expect(soFar(s)).toBe(false);
    expect(perDay(s, lot).made.weed).toBe(15); // the first day is only part of one
    expect([perDay(s, lot).sold.weed, perDay(s, lot).money]).toEqual([3, 45]);
  });
  it('keeps only the last few days', () => {
    const s = new Sim(3), lot = s.home().lot; noteMade(s, lot, { weed: 5 });
    for (let i = 0; i < 6; i++) s.advance(24);
    expect(Object.keys(s.state.x.tally.days).length).toBeLessThanOrEqual(3);
  });
  it("puts a runner's sales against the place they are posted at, and in the day's total", () => {
    const s = new Sim(3), b = s.home(); hire(s); b.store.weed = 60; for (const x of s.state.biz) if (x.owner >= 0) s.state.people[x.owner].rel = 40; s.state.heat.fill(0); s.advance(5);
    const d = perDay(s, b.lot); expect(d.sold.weed).toBeGreaterThan(0); expect(d.money).toBeGreaterThan(0); expect(perDay(s, OWN).money).toBe(0);
    expect(dailyFlows(s).in.find(f => f.label === 'Place sales')!.n).toBeGreaterThan(0);
  });
  it('keeps your own sales apart from any place', () => {
    const s = new Sim(3); for (const x of s.state.biz) if (x.owner >= 0) s.state.people[x.owner].rel = 60; const b = s.state.biz.find(x => x.faction === -1 && x.owner >= 0 && s.canDeal(x))!;
    s.state.bag.weed = 5; b.demand.weed = 5; expect(s.sell(b, 'weed').ok).toBe(true);
    expect(perDay(s, OWN).sold.weed).toBe(5); expect(dailyFlows(s).in.find(f => f.label === 'Your sales')!.n).toBeGreaterThan(0);
  });
  it('gives an old save an empty history', () => {
    const s = new Sim(3); const data = JSON.parse(JSON.stringify(s.state)); delete data.x.tally; data.day = 9;
    const t = new Sim(data); expect(t.state.x.tally).toEqual({ since: 9, days: {} });
  });
});
