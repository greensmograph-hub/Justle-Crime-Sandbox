import { describe, expect, it } from 'vitest';
import { CHECKS } from '../src/tour/checks';
import { setScene, tourSim } from '../src/tour/run';
import { dailyFlows, placeStats } from '../src/sim/places';
import { exposed } from '../src/sim/risks';
import { street } from './street';

const scene = () => { const go = CHECKS.find(c => c.id === 'place-charts')!.go!, g = street(0, tourSim(go)); setScene(g, go); return g; };

describe('charts of your places', () => {
  it('counts what each place holds and draws', () => {
    const g = scene(), b = g.sim.owned().find(x => g.sim.furnIn(x.lot).some(f => f.kind === 'press'))!, s = placeStats(g.sim, b);
    expect(s.power.used).toBe(s.power.draws.reduce((n, d) => n + d.kw, 0));
    expect(s.power.used).toBeLessThanOrEqual(s.power.cap);
    expect(s.racks).toEqual({ held: 20, room: g.sim.storeRoom(b) + 20 });
    expect([s.cash.safe, s.cash.rack, s.cash.floor]).toEqual([2500, 1200, 800]);
    expect(s.crew.on).toBe(2);
  });
  it('shows each risk as covered or not, matching the warnings', () => {
    const g = scene(), b = g.sim.owned().find(x => g.sim.furnIn(x.lot).some(f => f.kind === 'press'))!, open = placeStats(g.sim, b).threats.filter(t => !t.covered);
    expect(open.map(t => t.risk)).toEqual(expect.arrayContaining(['fire', 'hacking']));
    expect(open.filter(t => t.risk !== 'hacking').map(t => `${t.risk}: ${t.fix}`)).toEqual(exposed(g.sim, b));
  });
  it('adds up an ordinary day', () => {
    const g = scene(), f = dailyFlows(g.sim);
    expect(f.out.find(x => x.label === 'Wages')!.n).toBe(g.sim.payroll());
    expect(f.in.find(x => x.label === 'Shop trade')!.n).toBeGreaterThan(0);
  });
});
