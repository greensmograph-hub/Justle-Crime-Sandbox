import { describe, expect, it } from 'vitest';
import { gangFedFile } from '../src/sim/feds';
import {
  gangOpsOf,
  gangops,
  interceptHeist,
  layingLow,
  partnerHeist,
  tipOffPolice,
} from '../src/sim/gangops';
import { outfitOf, shopsOf } from '../src/sim/rivals';
import { Sim } from '../src/sim/sim';

describe('gang heat survival posture and active gang heists', () => {
  it('puts a gang into Laying Low posture under high Fed heat and launders cash to cool off', () => {
    const s = new Sim(23);
    s.state.gangCash[1] = 2000;
    s.state.x.feds.gangFiles = { 1: 65 };

    s.state.day++;
    gangops.day!(s);
    expect(layingLow(s, 1)).toBe(true);

    const fedAfterEnter = gangFedFile(s, 1);
    s.state.day++;
    gangops.day!(s);
    expect(gangFedFile(s, 1)).toBeLessThan(fedAfterEnter);
  });

  it('lets the player tip off police on a planned gang heist so the gang walks into a sting', () => {
    const s = new Sim(23);
    const lot = shopsOf(s, 1)[0]?.lot ?? s.city.home;
    const c = gangOpsOf(s, 1);
    c.heist = { kind: 'bank', lot, day: s.state.day + 1, take: 2000, known: true };
    c.posture = 'heist';

    const tip = tipOffPolice(s, 1);
    expect(tip.ok).toBe(true);
    expect(c.heist.trapped).toBe(true);

    const fedBefore = gangFedFile(s, 1);
    s.state.day++;
    gangops.day!(s);
    expect(c.heist).toBeNull();
    expect(gangFedFile(s, 1)).toBeGreaterThan(fedBefore);
    expect(outfitOf(s, 1).members.some(m => m.cell > s.now())).toBe(true);
  });

  it('lets the player ambush and steal a planned gang heist or partner for a 50/50 split', () => {
    const s1 = new Sim(23);
    const lot1 = shopsOf(s1, 1)[0]?.lot ?? s1.city.home;
    gangOpsOf(s1, 1).heist = { kind: 'dock', lot: lot1, day: s1.state.day + 2, take: 1600, known: true };
    s1.state.dirty = 500;
    const hit = interceptHeist(s1, 1);
    expect(hit.ok).toBe(true);
    expect(s1.state.dirty).toBe(500 - 300 + Math.round(1600 * 0.65));
    expect(gangOpsOf(s1, 1).heist).toBeNull();

    const s2 = new Sim(23);
    const lot2 = shopsOf(s2, 2)[0]?.lot ?? s2.city.home;
    s2.state.hostility[2] = 10;
    gangOpsOf(s2, 2).heist = { kind: 'dock', lot: lot2, day: s2.state.day + 1, take: 1600, known: true };
    const join = partnerHeist(s2, 2);
    expect(join.ok).toBe(true);
    const cashBefore = s2.state.dirty;
    s2.state.day++;
    gangops.day!(s2);
    expect(s2.state.dirty).toBe(cashBefore + 800);
    expect(gangOpsOf(s2, 2).heist).toBeNull();
  });
});
