import { describe, expect, it } from 'vitest';
import {
  detective,
  handOverSnitch,
  outbidGang,
  sellWord,
  sleuths,
} from '../src/sim/detective';
import { gangOpsOf, gangops } from '../src/sim/gangops';
import { fileOf, working } from '../src/sim/nemesis';
import { bossOf, crossed, outfitOf } from '../src/sim/rivals';
import { Sim } from '../src/sim/sim';
import { seeGang } from '../src/sim/unlocks';

describe('detective integration with gang rackets, acting bosses, payroll, and snitches', () => {
  it('lets a Climber detective arrest a gang Boss when given real lair intel, kicking off an Acting Boss takeover', () => {
    const s = new Sim(23);
    const d = sleuths(s)[0];
    d.motive = 'climber';
    seeGang(s, 1);
    const o = outfitOf(s, 1);
    o.found = true;
    const boss = bossOf(o)!;
    const right = working(s, 1, 'right')!;

    const res = sellWord(s, d.id, 1);
    expect(res.ok).toBe(true);
    expect(boss.cell).toBeGreaterThan(s.now());
    expect(d.focusGang).toBe(1);

    // Next morning, the Right Hand steps up as Acting Boss because the Boss is locked up!
    s.state.day++;
    gangops.day!(s);
    expect(gangOpsOf(s, 1).actingBoss).toBe(right.who);
  });

  it('lets the player hand over a flipped rival informant to a Crusader detective for a major sting', () => {
    const s = new Sim(23);
    const d = sleuths(s)[0];
    d.motive = 'crusader';
    d.lean = 70;
    const o = outfitOf(s, 2);
    const rat = o.members.find(m => !m.boss)!;
    fileOf(s, rat.who)!.snitch = 'player';

    const res = handOverSnitch(s, d.id, 2);
    expect(res.ok).toBe(true);
    expect(fileOf(s, rat.who)!.snitch).toBe('cops');
    expect(bossOf(o)!.cell).toBeGreaterThan(s.now());
    expect(d.lean).toBe(0);
  });

  it('makes a crooked gang-backed detective lean on the player when that gang is hit, and lets the player outbid them', () => {
    const s = new Sim(23);
    const d = sleuths(s)[0];
    d.motive = 'take';
    d.backedBy = 1;
    d.lean = 10;

    crossed(s, 1, 5);
    expect(d.lean).toBeGreaterThanOrEqual(22);

    s.state.dirty = 1000;
    const res = outbidGang(s, d.id);
    expect(res.ok).toBe(true);
    expect(d.backedBy).toBe(0);
    expect(d.proof).toContain('paid');
  });

  it('shifts a Crusader detective focus toward a loud hard-drug gang with a police snitch, easing pressure on the player', () => {
    const s = new Sim(23);
    const d = sleuths(s)[0];
    d.motive = 'crusader';
    d.lean = 30;
    const o = outfitOf(s, 2);
    const rat = o.members.find(m => !m.boss)!;
    fileOf(s, rat.who)!.snitch = 'cops';

    s.state.day++;
    detective.day!(s);
    expect(d.focusGang).toBe(2);
    expect(d.lean).toBeLessThan(30);
  });
});
