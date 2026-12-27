import { describe, expect, it } from 'vitest';
import { demand } from '../src/game/collect';
import { mindOf } from '../src/sim/bosses';
import { COLLECT, ask, jobTurf, leanFor, payer, riskPay, troubleOdds } from '../src/sim/collect';
import { caughtOut, payDue, poach, toggleCut, turfOf } from '../src/sim/poach';
import { outfitOf } from '../src/sim/rivals';
import { owedOf } from '../src/sim/seize';
import { Sim, type Job } from '../src/sim/sim';
import { street } from './street';

/** A collection job on a shop, on gang 1's corner unless told otherwise, owed by a stranger. */
function set(turf = true, day = 10) {
  const sim = new Sim(7); sim.state.day = day; sim.state.dirty = 5000; outfitOf(sim, 1).temper = 'proud';
  const [at, from] = sim.state.biz.filter(b => b.faction === -1 && b.owner >= 0 && b.status === 'free' && !['bank', 'home'].includes(sim.kind(b)));
  const v = sim.state.influence[sim.lot(at).corner]; v.fill(0); if (turf) v[1] = 8;
  const job: Job = { id: 1, giver: from.owner, kind: 'collect', target: at.lot, item: 'snacks', n: 1, pay: 110, due: sim.now() + 26, done: false };
  sim.state.jobs.push(job); const p = payer(sim, job)!; p.rel = 0;
  return { sim, job, p };
}
/** Tries seeds of the job until asking comes out this way. */
function until(what: string, turf = true) {
  for (let id = 1; id < 500; id++) { const s = set(turf); s.job.id = id; const r = ask(s.sim, s.job); if (r.what === what) return { ...s, r }; }
  throw new Error(`never ${what}`);
}

describe('collecting on a gang\'s corner', () => {
  it('pays more, without asking more of whoever owes', () => {
    const { sim, job } = set(), owed = owedOf(job); expect(jobTurf(sim, job)).toBe(1);
    riskPay(sim, job); expect(job.pay).toBe(150); expect(owedOf(job)).toBe(owed); expect(sim.jobText(job)).toContain('corner, so it pays $40 more');
    const free = set(false); riskPay(free.sim, free.job); expect(free.job.pay).toBe(110);
  });
  it('reaches the gang later, and counts for more when it was rough', () => {
    for (const loud of [undefined, 'fight' as const]) {
      let heard = false;
      for (let n = 0; n < 40 && !heard; n++) {
        const { sim, job } = set(); job.loud = loud; for (let i = 0; i < n; i++) sim.rng.next();
        sim.finishJob(job); const q = sim.state.x.poach.pending[0]; if (!q) continue;
        heard = true; expect(q.job!.weight).toBe(loud ? 2 : 1);
        q.at = sim.now(); poach.hour(sim);
        expect(turfOf(sim, 1).level).toBe(loud ? 2 : 1); expect(mindOf(sim, 1).deeds.some(d => d.is === 'collected')).toBe(true);
        expect(turfOf(sim, 1).due ?? 0).toBe(loud ? q.job!.due : 0);
      }
      expect(heard).toBe(true);
    }
  });
  it('their end can be paid, and going without is a step further', () => {
    const { sim } = set(); caughtOut(sim, 1, false, { weight: 2, due: 30 }); expect(turfOf(sim, 1).due).toBe(30);
    const cash = sim.state.dirty; expect(payDue(sim, 1).ok).toBe(true); expect(sim.state.dirty).toBe(cash - 30); expect(turfOf(sim, 1).level).toBe(0);
    const late = set(); caughtOut(late.sim, 1, false, { weight: 2, due: 30 });
    late.sim.state.day++; poach.day(late.sim); expect(turfOf(late.sim, 1).level).toBe(3); expect(turfOf(late.sim, 1).due).toBe(0);
  });
  it('a standing cut takes their share, and nothing more comes of it', () => {
    const { sim, job } = set(); toggleCut(sim, 1); const cash = sim.state.dirty;
    sim.finishJob(job); expect(sim.state.dirty).toBe(cash + 110 - 28); expect(sim.state.x.poach.pending).toEqual([]);
  });
});

describe('pressing somebody who does not trust the player', () => {
  it('somebody who does simply pays', () => {
    const { sim, job, p } = set(false); p.rel = 20; expect(troubleOdds(sim, job)).toBe(0); expect(ask(sim, job).what).toBe('pays');
    p.rel = -30; const bad = set(false); bad.p.rel = -30; expect(troubleOdds(bad.sim, bad.job)).toBeGreaterThan(COLLECT.trouble);
  });
  it('a stall runs out and they pay', () => {
    const { sim, job } = until('stalls'); expect(job.done).toBe(false);
    sim.state.hour += COLLECT.wait; expect(ask(sim, job).what).toBe('pays'); expect(job.done).toBe(true);
  });
  it('leaning on them either gets the money or gets something done about it', () => {
    const seen = new Set<string>();
    for (let id = 1; id < 200; id++) {
      const { sim, job } = set(); job.id = id; job.push = { mood: 'no', until: 0 };
      const r = leanFor(sim, job); seen.add(r.what); expect(job.loud).toBeTruthy(); if (seen.has('pays') && seen.size > 1) id = 200;
      if (r.what !== 'pays') expect(job.push.mood).toBe('done');
    }
    expect(seen.has('pays')).toBe(true); expect(seen.size).toBeGreaterThan(1);
  });
  it('somebody close to the gang rings them', () => {
    for (let id = 1; id < 2000; id++) {
      const { sim, job, p } = set(); job.id = id;
      outfitOf(sim, 1).members[0] && (sim.state.people[outfitOf(sim, 1).members[0].who].family = p.family);
      const r = ask(sim, job); if (r.what !== 'gang') continue;
      expect(['warned', 'demand']).toContain(r.step); expect(job.rang).toBe(true); expect(turfOf(sim, 1).level).toBeGreaterThan(0); return;
    }
    throw new Error('never rang');
  });
  it('out in the world, one who fights goes for the player', () => {
    for (let id = 1; id < 500; id++) {
      const { sim, job, p } = set(false); job.id = id;
      const g = street(7, sim), a = g.crowd.make('clerk', 0, 0, p, job.target);
      const r = demand(g, job, 'ask'); if (a.mode !== 'fight') continue;
      expect(r.loud).toBe(true); expect(job.loud).toBe('fight'); expect(job.done).toBe(false); return;
    }
    throw new Error('never fought');
  }, 60000);
});
