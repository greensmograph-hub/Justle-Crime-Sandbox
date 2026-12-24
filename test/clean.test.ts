import { describe, expect, it } from 'vitest';
import { BUST, noteCollection, offerBust } from '../src/sim/bust';
import { ITEMS } from '../src/sim/data';
import { offerFrom } from '../src/sim/missions';
import { Sim } from '../src/sim/sim';
import { isStraight } from '../src/sim/straight';

describe('shopkeepers who keep it clean', () => {
  it('only ever ask for honest work', () => {
    const small = new Set<string>(), big = new Set<string>();
    for (let seed = 1; seed <= 4; seed++) {
      const s = new Sim(seed);
      for (const b of s.state.biz.filter(q => q.owner >= 0 && isStraight(s, q))) {
        const p = s.state.people[b.owner]; p.rel = 30;
        for (let d = 0; d < 30; d++, s.state.day++) {
          expect(typeof offerBust(s, p)).toBe('string');
          const j = s.workFrom(p);
          if (typeof j !== 'string') { small.add(j.kind); expect(ITEMS[j.item].illegal).toBe(false); }
          const o = offerFrom(s, p);
          if (typeof o !== 'string') { big.add(o.kind); if (o.kind === 'stock') expect(ITEMS[o.item].illegal).toBe(false); expect(o.rewards.some(r => r.kind === 'gun')).toBe(false); }
        }
      }
    }
    expect([...small]).toEqual(['fetch']);
    for (const k of big) expect(['stock', 'money', 'guard']).toContain(k);
    expect(big.size).toBeGreaterThan(0);
  });
});

describe('bust up jobs', () => {
  it('come after three collections for the same person', () => {
    const s = new Sim(3);
    const p = s.state.biz.filter(q => q.owner >= 0 && q.faction === -1 && !isStraight(s, q)).map(q => s.state.people[q.owner])
      .find(q => { q.rel = BUST.trust; for (let i = 0; i < 3; i++) noteCollection(s, q); const ok = typeof offerBust(s, q) !== 'string'; delete s.state.x.bust.collected![q.id]; return ok; })!;
    let days = 0;
    for (let done = 0; done < BUST.collections; days++, s.state.day++) {
      expect(offerBust(s, p)).toMatch(/Collect/);
      p.rel = BUST.trust;
      const j = s.workFrom(p); if (typeof j === 'string' || j.kind !== 'collect') continue;
      s.askForWork(p); const taken = s.state.jobs[0]; taken.got = 1e6; expect(s.finishJob(taken).ok).toBe(true); done++;
    }
    expect(days).toBeLessThan(20);
    p.rel = BUST.trust; expect(typeof offerBust(s, p)).toBe('object');
    p.rel = BUST.trust - 1; expect(offerBust(s, p)).toMatch(/trust/);
  });
});
