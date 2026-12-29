import { describe, expect, it } from 'vitest';
import { GANGS } from '../src/sim/data';
import {
  RACKET_MACHINE,
  checkPrincipleOffense,
  gangOpsOf,
  gangops,
  sabotageGangMachine,
} from '../src/sim/gangops';
import {
  PRINCIPLES,
  RACKETS,
  bossPrinciple,
  fileOf,
  working,
} from '../src/sim/nemesis';
import { bossOf, die, outfitOf, shopsOf } from '../src/sim/rivals';
import { Sim } from '../src/sim/sim';

describe('autonomous gang rackets, operations roles, and boss principles', () => {
  it('assigns each gang a distinct boss principle, allowed starter racket, and operations staff', () => {
    const s = new Sim(23);
    const seen = new Set<string>();
    for (const g of GANGS) {
      const p = bossPrinciple(s, g);
      seen.add(p);
      const ops = gangOpsOf(s, g);
      expect(ops.rackets.length).toBeGreaterThanOrEqual(1);
      for (const r of ops.rackets) expect(PRINCIPLES[p].allows).toContain(r);
      expect(working(s, g, 'operator')).toBeTruthy();
      expect(working(s, g, 'runner')).toBeTruthy();
    }
    expect(seen.size).toBe(4);
  });

  it('produces stock, stocks storefronts, expands rackets with surplus cash, and earns real revenue each day', () => {
    const s = new Sim(23);
    const ops = gangOpsOf(s, 1);
    const item = RACKETS[ops.rackets[0]].item;

    // With surplus cash ($1,500), the gang autonomously invests in a 2nd allowed racket.
    s.state.day++;
    gangops.day!(s);
    expect(ops.rackets.length).toBeGreaterThanOrEqual(2);
    expect(ops.producedToday).toBeGreaterThan(0);
    expect(ops.soldToday).toBeGreaterThan(0);
    expect(ops.earnedToday).toBeGreaterThan(0);

    // Without expansion spend, gangCash increases cleanly by earnedToday.
    s.state.gangCash[1] = 200;
    s.state.day++;
    gangops.day!(s);
    expect(s.state.gangCash[1]).toBe(200 + ops.earnedToday);
    const shops = shopsOf(s, 1);
    if (shops.length) {
      expect(shops.some(b => (b.store[item] ?? 0) > 0)).toBe(true);
    }
  });

  it('stalls production when the Operator is taken out and chokes sales when the Runner is down', () => {
    const s = new Sim(23);
    const o = outfitOf(s, 1);
    const op = working(s, 1, 'operator')!;
    die(s, o, op, true);

    s.state.day++;
    gangops.day!(s);
    expect(gangOpsOf(s, 1).status).toBe('no_operator');
    expect(gangOpsOf(s, 1).producedToday).toBe(0);

    const s2 = new Sim(23);
    const o2 = outfitOf(s2, 1);
    const run = working(s2, 1, 'runner')!;
    die(s2, o2, run, true);

    s2.state.day++;
    gangops.day!(s2);
    expect(gangOpsOf(s2, 1).status).toBe('no_runner');
    expect(gangOpsOf(s2, 1).producedToday).toBeGreaterThan(0);
    expect(gangOpsOf(s2, 1).soldToday).toBe(0);
  });

  it('pivots active rackets to the new Boss principle after succession', () => {
    const s = new Sim(23);
    const o = outfitOf(s, 1);
    const boss = bossOf(o)!;
    const right = working(s, 1, 'right')!;
    // Force an Old-School Boss (weed/moonshine) -> Street Hustler Underboss (brick/sparkle) contrast.
    fileOf(s, boss.who)!.principle = 'oldschool';
    fileOf(s, right.who)!.principle = 'hustler';
    gangOpsOf(s, 1).rackets = ['moonshine'];

    die(s, o, boss, true);
    expect(bossPrinciple(s, 1)).toBe('hustler');

    s.state.day++;
    gangops.day!(s);
    const rackets = gangOpsOf(s, 1).rackets;
    expect(rackets.every(r => PRINCIPLES.hustler.allows.includes(r))).toBe(true);
    expect(rackets).not.toContain('moonshine');
  });

  it('spawns physical racket machines in gang safehouses and pauses that line when smashed', () => {
    const s = new Sim(23);
    const o = outfitOf(s, 1);
    const racket = gangOpsOf(s, 1).rackets[0];
    const kind = RACKET_MACHINE[racket];
    expect(s.state.furn.some(f => f.lot === o.lair && f.kind === kind)).toBe(true);

    sabotageGangMachine(s, 1, kind);
    expect(gangOpsOf(s, 1).pausedUntil?.[racket]).toBeGreaterThan(s.state.day);
    expect(s.state.hostility[1]).toBeGreaterThan(0);
  });

  it('reacts angrily when hard drugs are pushed on an Old-School gang turf and squeezes revenue under high district heat', () => {
    const s = new Sim(23);
    const o = outfitOf(s, 1);
    const shop = shopsOf(s, 1)[0];
    fileOf(s, bossOf(o)!.who)!.principle = 'oldschool';
    const hostBefore = s.state.hostility[1];

    checkPrincipleOffense(s, s.district(shop.lot), s.lot(shop).corner, 'hard_drug');
    expect(s.state.hostility[1]).toBeGreaterThan(hostBefore);

    // High district heat squeezes gang racket revenue compared to a cool district.
    const sCool = new Sim(23), sHot = new Sim(23);
    sCool.state.gangCash[1] = 100; sHot.state.gangCash[1] = 100;
    sCool.state.heat.fill(0); sHot.state.heat.fill(95);
    sCool.state.day++; gangops.day!(sCool);
    sHot.state.day++; gangops.day!(sHot);
    expect(gangOpsOf(sHot, 1).earnedToday).toBeLessThan(gangOpsOf(sCool, 1).earnedToday);
  });
});
