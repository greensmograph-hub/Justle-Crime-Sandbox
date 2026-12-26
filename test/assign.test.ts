import { describe, expect, it } from 'vitest';
import { Sim } from '../src/sim/sim';
import { furnish } from '../src/tour/stage';
import { HANDFUL, assigned, jobOf } from '../src/sim/posts';
import { autoAssign, badges, cycleRole, drop, lift, move, unassigned } from '../src/ui/assign';

const setUp = () => {
  const s = new Sim(4), home = s.city.home; for (let i = 0; i < 7; i++) furnish(s, home, 'planter'); furnish(s, home, 'shelf'); furnish(s, home, 'computer');
  const hands = s.state.people.filter(p => p.job === 'street').slice(0, 4); for (const p of hands) s.assign(p, 'idle', home);
  return { s, home, hands, planters: s.state.furn.filter(f => f.lot === home && f.kind === 'planter') };
};

describe('crew dropped on the floor', () => {
  it('leaves a new operator unassigned until placed, and pins no more than a handful', () => {
    const { s, home, hands: [p], planters } = setUp();
    while (p.crew !== 'operator') cycleRole(s, p);
    expect(unassigned(s, p)).toBe(true); expect(planters.some(f => assigned(s, p, f))).toBe(false); expect(badges(s, 'auto', home)).toEqual([]);
    expect(drop(s, p, 'm-planter', home).ok).toBe(true);
    expect(jobOf(s, p)!.at!.length).toBe(Math.min(HANDFUL, planters.length)); expect(badges(s, 'm-planter', home)).toEqual([p]);
    lift(s, p, 'm-planter'); expect(unassigned(s, p)).toBe(true);
    drop(s, p, 'auto', home); expect(badges(s, 'auto', home)).toEqual([p]); expect(planters.some(f => assigned(s, p, f))).toBe(true);
  });
  it('gives the job that goes with the station, and takes it back', () => {
    const { s, home, hands: [a, b, c] } = setUp(), pc = s.state.furn.find(f => f.kind === 'computer')!;
    drop(s, a, 'rack', home); drop(s, b, `pc-${pc.id}`, home); drop(s, c, 'door', home);
    expect([a.crew, b.crew, c.crew]).toEqual(['runner', 'hacker', 'guard']); expect(badges(s, 'door', home)).toEqual([c]);
    lift(s, c, 'door'); expect(c.crew).toBe('idle');
  });
  it('fills the gaps from whoever is spare and leaves picks alone', () => {
    const { s, home, hands } = setUp(); drop(s, hands[0], 'm-planter', home); const was = jobOf(s, hands[0])!.at;
    expect(autoAssign(s, home).ok).toBe(true);
    expect(hands.map(p => p.crew)).toEqual(['operator', 'hacker', 'guard', 'runner']); expect(jobOf(s, hands[0])!.at).toEqual(was);
  });
  it('forgets the stations on a move', () => {
    const { s, home, hands: [p] } = setUp(), there = s.state.biz.find(b => b.lot !== home)!.lot;
    drop(s, p, 'm-planter', home); move(s, p, there); expect([p.post, unassigned(s, p)]).toEqual([there, true]);
  });
});
