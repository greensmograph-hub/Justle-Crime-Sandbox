import { describe, expect, it } from 'vitest';
import { me, restFor, restedAfter, untilMorning } from '../src/sim/needs';
import { Sim } from '../src/sim/sim';

describe('sleep and rest', () => {
  it('runs the hours picked and gives back by the hour', () => {
    const s = new Sim(1); s.state.hour = 23.5; me(s).energy = 10; me(s).cups = 2; s.state.health = 20;
    restFor(s, 'bed', 2);
    expect(s.state.hour).toBeCloseTo(1.5); expect(me(s).energy).toBe(60); expect(s.state.health).toBe(90); expect(me(s).cups).toBe(2);
    restFor(s, 'bed', 5.5);
    expect(s.state.hour).toBeCloseTo(7); expect(me(s).energy).toBe(100); expect(me(s).cups).toBe(0);
  });
  it('gives less on a sofa than in a bed', () => {
    for (const h of [1, 3, 8]) expect(restedAfter(10, 10, 'sofa', h).energy).toBeLessThanOrEqual(restedAfter(10, 10, 'bed', h).energy);
    const s = new Sim(1); me(s).energy = 50; restFor(s, 'sofa', 1); expect(me(s).energy).toBeCloseTo(50 - 2.6 + 20);
  });
  it('knows how long it is until morning', () => { expect(untilMorning(22)).toBe(9); expect(untilMorning(3)).toBe(4); });
});
