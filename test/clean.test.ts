import { describe, expect, it } from 'vitest';
import { offerBust } from '../src/sim/bust';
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
