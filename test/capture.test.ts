import { describe, expect, it } from 'vitest';
import { gangOpsOf, gangops } from '../src/sim/gangops';
import { fileOf, working } from '../src/sim/nemesis';
import { ELECTION, politics, wards } from '../src/sim/politics';
import {
  dealCost,
  gangPaidPrecinct,
  officerOf,
  raidRival,
  strikeDeal,
} from '../src/sim/precinct';
import { bossOf, outfitOf, shopsOf } from '../src/sim/rivals';
import { Sim } from '../src/sim/sim';

describe('underboss prison-release splinter & institutional capture (elections and precincts)', () => {
  it('causes an unsatisfied Underboss to walk out and start a splinter crew upon release from prison', () => {
    const s = new Sim(23);
    const o = outfitOf(s, 1);
    const boss = bossOf(o)!;
    const right = working(s, 1, 'right')!;
    fileOf(s, boss.who)!.principle = 'oldschool';
    fileOf(s, right.who)!.principle = 'hustler';

    // Underboss goes to jail -> tracked as jailedRight.
    right.cell = s.now() + 72;
    s.state.day++;
    gangops.day!(s);
    expect(gangOpsOf(s, 1).jailedRight).toBe(right.who);

    // Underboss gets out of prison -> walks out to start a splinter crew!
    right.cell = 0;
    s.state.day++;
    gangops.day!(s);
    expect(gangOpsOf(s, 1).exiled?.who).toBe(right.who);
    expect(gangOpsOf(s, 1).exiled?.role).toBe('underboss');
  });

  it('lets rich rival gangs fund ward election candidates and capture council seats', () => {
    const s = new Sim(23);
    const shop = shopsOf(s, 1)[0];
    const d = s.district(shop.lot);
    s.state.gangCash[1] = 3000;

    // Advance to nomination day so gang 1 backs a candidate in ward `d`.
    s.state.day = ELECTION.nominate;
    const w = wards(s)[d];
    expect(w.gangBack?.gang).toBe(1);

    // Force gang-backed candidate ahead and count the election.
    w.polls = w.polls.map((_, idx) => (idx === w.gangBack!.index ? 85 : 15 / Math.max(1, w.polls.length - 1)));
    s.state.day = ELECTION.vote;
    s.state.hour = ELECTION.count;
    politics.hour!(s);
    expect(wards(s)[d].gangSeat).toBe(1);
  });

  it('lets rival gangs put precinct sergeants on payroll, raising outbid cost and shielding their shops until outbid', () => {
    const s = new Sim(23);
    const shop = shopsOf(s, 1)[0];
    const d = s.district(shop.lot);
    const o = officerOf(s, d);
    const baseCost = dealCost(s, o);

    // Gang 1 puts sergeant on payroll.
    o.gangDeal = { gang: 1, until: s.now() + 7 * 24 };
    expect(gangPaidPrecinct(s, d)).toBe(1);
    expect(dealCost(s, o)).toBeGreaterThan(baseCost);

    // Sergeant refuses to raid gang 1 while on their payroll (even if player tries).
    o.rel = 40; o.favors = 3; o.until = s.now() + 72;
    const blockedRaid = raidRival(s, d, false);
    if (shopsOf(s, 1).filter(b => s.district(b.lot) === d).length === s.state.biz.filter(b => b.faction > 0 && b.status === 'gang' && s.district(b.lot) === d).length) {
      expect(blockedRaid.ok).toBe(false);
    }

    // Player outbids gang 1 to take over the precinct!
    o.until = 0;
    s.state.dirty = dealCost(s, o) + 500;
    const outbid = strikeDeal(s, d);
    expect(outbid.ok).toBe(true);
    expect(gangPaidPrecinct(s, d)).toBe(0);
  });
});
