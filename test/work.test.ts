import { describe, expect, it } from 'vitest';
import { JOB, Sim, type Person } from '../src/sim/sim';

const owners = (s: Sim) => s.state.biz.filter(b => b.faction === -1 && b.owner >= 0).map(b => s.state.people[b.owner]);

describe('asking a shopkeeper for work', () => {
  const s = new Sim(10), [p, q] = owners(s) as Person[];
  it('takes nothing until the player says yes, and shows the same job when asked again', () => {
    const offer = s.workFrom(p); expect(typeof offer).toBe('object');
    const rel = p.rel; expect(s.workFrom(p)).toEqual(offer); s.workFrom(q); expect(s.workFrom(p)).toEqual(offer);
    expect(s.state.jobs).toHaveLength(0); expect(s.carrying('parcel')).toBe(0); expect(p.rel).toBe(rel);
    expect(s.askForWork(p).ok).toBe(true); expect(s.state.jobs).toEqual([offer]);
    expect(typeof s.workFrom(p)).toBe('string'); expect(s.askForWork(p).ok).toBe(false);
  });
  it('costs trust only when a job taken is left too long', () => {
    const rel = p.rel; s.advance(JOB.hours + 2); expect(s.state.jobs).toHaveLength(0); expect(p.rel).toBeLessThan(rel);
  });
});
