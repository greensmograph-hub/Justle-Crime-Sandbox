import { describe, expect, it } from 'vitest';
import { gangops, rebuilding } from '../src/sim/gangops';
import { working } from '../src/sim/nemesis';
import { crewsHere, die, outfitOf, poachPatronCrew, rivals } from '../src/sim/rivals';
import { Sim } from '../src/sim/sim';

describe('dynasty goals: corner crew satellites and rebuilding/rearming posture', () => {
  it('pays tribute from a vassalized corner crew to its patron gang and lets the player poach them away', () => {
    const s = new Sim(23);
    const crew = crewsHere(s).find(c => !c.hustle)!;
    crew.patron = 1;
    const cashBefore = s.state.gangCash[1];
    const infBefore = s.state.influence[crew.corner][1] ?? 0;

    s.state.day++;
    rivals.day!(s);
    expect(s.state.gangCash[1]).toBeGreaterThanOrEqual(cashBefore);
    expect(s.state.influence[crew.corner][1]).toBeGreaterThan(infBefore);

    // Player poaches the crew away once trusted.
    s.state.people[crew.boss].rel = 15;
    s.state.dirty = 1000;
    const res = poachPatronCrew(s, crew);
    expect(res.ok).toBe(true);
    expect(crew.patron).toBe(0);
    expect(s.state.hostility[1]).toBeGreaterThan(0);
  });

  it('switches a gang into Rebuilding & Rearming posture when its Enforcer falls and rearms unarmed members', () => {
    const s = new Sim(23);
    const o = outfitOf(s, 1);
    const enf = working(s, 1, 'enforcer')!;
    die(s, o, enf, true);
    const unarmed = o.members.find(m => !m.boss)!;
    unarmed.gun = null;
    s.state.gangCash[1] = 1000;

    s.state.day++;
    gangops.day!(s);
    expect(rebuilding(s, 1)).toBe(true);
    expect(unarmed.gun).toBe('pistol');
  });
});
