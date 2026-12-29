import { describe, expect, it } from 'vitest';
import { gangFedFile } from '../src/sim/feds';
import {
  activePrinciple,
  backExile,
  exileLeader,
  gangFriction,
  gangOpsOf,
  gangops,
  knowsGangOps,
  sellOutExile,
  stirFriction,
} from '../src/sim/gangops';
import { PRINCIPLES, fileOf, flipPrice, flipSnitch, working } from '../src/sim/nemesis';
import { bossOf, outfitOf } from '../src/sim/rivals';
import { Sim } from '../src/sim/sim';
import { turnOdds, turnPrice } from '../src/sim/ways';

describe('boss vs underboss friction, acting boss, exiles, and snitches', () => {
  it('promotes the Right Hand to Acting Boss when the Boss is jailed, then exiles the returning Boss if principles clash', () => {
    const s = new Sim(23);
    const o = outfitOf(s, 1);
    const boss = bossOf(o)!;
    const right = working(s, 1, 'right')!;
    fileOf(s, boss.who)!.principle = 'oldschool';
    fileOf(s, right.who)!.principle = 'hustler';
    gangOpsOf(s, 1).rackets = ['moonshine'];

    // Boss gets arrested for 72h -> Right Hand becomes Acting Boss and shifts rackets to hustler.
    boss.cell = s.now() + 72;
    s.state.day++;
    gangops.day!(s);
    expect(gangOpsOf(s, 1).actingBoss).toBe(right.who);
    expect(activePrinciple(s, 1)).toBe('hustler');
    expect(gangOpsOf(s, 1).rackets.every(r => PRINCIPLES.hustler.allows.includes(r))).toBe(true);

    // Boss gets out of jail -> clashing Acting Boss refuses to step down and exiles the Old Boss into a splinter crew!
    boss.cell = 0;
    s.state.day++;
    gangops.day!(s);
    const ex = gangOpsOf(s, 1).exiled;
    expect(ex).toBeTruthy();
    expect(ex!.who).toBe(boss.who);
    expect(ex!.role).toBe('boss');
    expect(bossOf(o)!.who).toBe(right.who);
    if (ex!.corner >= 0) {
      expect(s.state.x.rivals.crews.some(c => c.boss === boss.who && c.state === 'here')).toBe(true);
    }

    // Player backs the Exiled Boss's comeback -> restores them as Boss and reverts the gang's Principle.
    s.state.dirty = 2000;
    const res = backExile(s, 1);
    expect(res.ok).toBe(true);
    expect(bossOf(o)!.who).toBe(boss.who);
    expect(activePrinciple(s, 1)).toBe('oldschool');
    expect(gangOpsOf(s, 1).exiled).toBeNull();
  });

  it('builds friction on clashing principles and lowers Underboss turning cost while raising odds', () => {
    const s = new Sim(23);
    const o = outfitOf(s, 1);
    const boss = bossOf(o)!;
    const right = working(s, 1, 'right')!;
    fileOf(s, boss.who)!.principle = 'oldschool';
    fileOf(s, right.who)!.principle = 'whitecollar';

    const priceCalm = turnPrice(s, right);
    const oddsCalm = turnOdds(s, right, 1);

    stirFriction(s, 1, 50);
    expect(gangFriction(s, 1)).toBeGreaterThanOrEqual(50);
    expect(turnPrice(s, right)).toBeLessThan(priceCalm);
    expect(turnOdds(s, right, 1)).toBeGreaterThan(oddsCalm);
  });

  it('allows selling out an exiled Underboss to the current Boss for cash and reduced hostility', () => {
    const s = new Sim(23);
    const right = working(s, 2, 'right')!;
    s.state.hostility[2] = 50;
    exileLeader(s, 2, right, 'underboss', 'Exiled by a paranoid boss');
    expect(gangOpsOf(s, 2).exiled?.role).toBe('underboss');

    const cashBefore = s.state.dirty;
    const res = sellOutExile(s, 2);
    expect(res.ok).toBe(true);
    expect(s.state.dirty).toBe(cashBefore + 800);
    expect(s.state.hostility[2]).toBeLessThan(50);
    expect(gangOpsOf(s, 2).exiled).toBeNull();
  });

  it('lets the player flip a vulnerable rival into an informant and lets police snitches spike gang Fed files', () => {
    const s = new Sim(23);
    const o = outfitOf(s, 1);
    const target = o.members.find(m => !m.boss)!;
    const f = fileOf(s, target.who)!;
    f.weak = 'greedy';
    s.state.dirty = flipPrice(f) + 100;

    const r = flipSnitch(s, f, 0);
    expect(r.ok).toBe(true);
    expect(f.snitch).toBe('player');
    expect(o.found).toBe(true);
    expect(knowsGangOps(s, 1)).toBe(true);

    // A police snitch inside gang 2 spikes gang 2's Federal file each day.
    const o2 = outfitOf(s, 2);
    const rat = o2.members.find(m => !m.boss)!;
    fileOf(s, rat.who)!.snitch = 'cops';
    const fedBefore = gangFedFile(s, 2);
    s.state.day++;
    gangops.day!(s);
    expect(gangFedFile(s, 2)).toBeGreaterThan(fedBefore);
  });
});
