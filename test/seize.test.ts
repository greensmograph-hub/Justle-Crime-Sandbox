import { describe, expect, it } from 'vitest';
import { hasOwed, pocketWare, search } from '../src/sim/burglary';
import { covered, owedOf, placeOf, seize } from '../src/sim/seize';
import { Sim, type Job } from '../src/sim/sim';

const setUp = (status: 'free' | 'shut') => {
  const sim = new Sim(7), open = sim.state.biz.filter(b => b.faction === -1 && b.owner >= 0 && b.status === 'free' && !['bank', 'home'].includes(sim.kind(b)));
  const [at, from] = open, giver = sim.state.people[from.owner]; at.status = status;
  const job: Job = { id: 1, giver: giver.id, kind: 'collect', target: at.lot, item: 'snacks', n: 1, pay: 110, due: sim.now() + 26, done: false };
  sim.state.jobs.push(job);
  return { sim, at, job, giver };
};
const spot = (place: number, kind: 'register' | 'counter', id: number) => ({ key: place, id, kind });
const takeAll = (sim: Sim, place: number) => { search(sim, spot(place, 'register', 1900)); search(sim, spot(place, 'counter', 1901)); };

describe('a debt made up in goods', () => {
  it('a closed down business always has enough to cover it, and the job pays on the spot', () => {
    for (const status of ['shut', 'free'] as const) {
      const { sim, at, job, giver } = setUp(status), cash = sim.state.dirty;
      takeAll(sim, at.lot);
      expect(covered(job)).toBe(true); expect(job.got).toBeGreaterThanOrEqual(owedOf(job));
      // The pay, not the goods. Money found once it is covered is the player's.
      if (status === 'shut') expect(sim.state.dirty).toBe(cash + 110); else expect(sim.state.dirty).toBeGreaterThanOrEqual(cash + 110);
      expect(sim.jobFrom(giver)).toBeUndefined();
    }
  });
  it('nothing more is planted or set aside once it is covered', () => {
    const { sim, at } = setUp('shut'); takeAll(sim, at.lot);
    expect(hasOwed(sim, spot(at.lot, 'register', 1900)) || hasOwed(sim, spot(at.lot, 'counter', 1901))).toBe(false);
    expect(seize(sim, at.lot, 40, 'Ring')).toBeNull();
  });
  it('shelf goods count at their price', () => {
    const { sim, at, job } = setUp('free'), before = sim.state.bag.snacks;
    pocketWare(sim, at.lot, { id: 100, ware: 'snacks' });
    expect(job.got).toBe(4); expect(sim.state.bag.snacks).toBe(before);
  });
  it('comes off a gambling debt, for a shop and for a home', () => {
    const sim = new Sim(7), owner = sim.state.people.find(p => p.job === 'owner' && placeOf(sim, p) !== null)!, street = sim.state.people.find(p => p.job === 'street' && placeOf(sim, p) !== null)!;
    for (const p of [owner, street]) {
      const r = { who: p.id, den: 0, trait: 'careless' as const, debt: 50, tier: 0, up: 0, purse: 0, here: false, nights: 3, stuck: 1, leaned: false, promise: null }, cash = sim.state.dirty;
      sim.state.x.gambling.regulars.push(r);
      expect(seize(sim, placeOf(sim, p)!, 30, 'Ring')).toContain('$20 left');
      expect(seize(sim, placeOf(sim, p)!, 30, 'Watch')).toContain('nothing now');
      expect(r.debt).toBe(0); expect(r.stuck).toBe(-1); expect(sim.state.dirty).toBe(cash + 60);
      expect(seize(sim, placeOf(sim, p)!, 30, 'Watch')).toBeNull();
    }
  });
  it('a shut place cannot be collected from at the counter', () => {
    const { sim, job } = setUp('shut');
    expect(sim.finishJob(job).ok).toBe(false);
  });
  it('closed down businesses are offered for collection, and only for that', () => {
    const sim = new Sim(7); let collects = 0;
    for (const b of sim.state.biz) if (b.faction === -1 && b.owner >= 0) b.status = 'shut';
    for (const p of sim.state.people.slice(0, 80)) {
      const j = sim.workFrom(p); if (typeof j === 'string') continue;
      if (j.kind === 'collect') { collects++; expect(sim.bizAt(j.target)!.status).toBe('shut'); }
    }
    expect(collects).toBeGreaterThan(0);
  });
});
