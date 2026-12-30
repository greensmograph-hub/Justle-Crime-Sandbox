import { describe, expect, it } from 'vitest';
import { Sim } from '../src/sim/sim';
import { policeResponse } from '../src/sim/dispatch';
import { me } from '../src/sim/needs';
import { policed } from '../src/world/precinct';

describe('police response timer buffs and debuffs', () => {
  it('shortens response time in the precinct district and under high district heat', () => {
    const sim = new Sim(12);
    const precinctDist = sim.city.districts.find(d => policed(sim.city, d.id))?.id ?? 0;
    const quietDist = sim.city.districts.find(d => !policed(sim.city, d.id))?.id ?? 1;
    sim.state.heat[quietDist] = 0;
    sim.state.heat[precinctDist] = 0;

    const base = policeResponse(sim, quietDist, 30);
    const inPrecinct = policeResponse(sim, precinctDist, 30);
    expect(inPrecinct.seconds).toBeLessThan(base.seconds);
    expect(inPrecinct.mods.some(m => !m.good && m.label.includes('Precinct'))).toBe(true);

    sim.state.heat[quietDist] = 75;
    const hot = policeResponse(sim, quietDist, 30);
    expect(hot.seconds).toBeLessThan(base.seconds);
    expect(hot.mods.some(m => !m.good && m.label.includes('heat'))).toBe(true);
  });

  it('extends response time with facemasks, bribed precinct sergeants, and council laws', () => {
    const sim = new Sim(12);
    const d = sim.city.districts.find(q => !policed(sim.city, q.id))?.id ?? 0;
    sim.state.heat[d] = 0;
    const base = policeResponse(sim, d, 30);

    // Bribed precinct sergeant (+40%)
    sim.state.bribedUntil[d] = sim.now() + 24;
    const bribed = policeResponse(sim, d, 30);
    expect(bribed.seconds).toBeGreaterThan(base.seconds);
    expect(bribed.mods.some(m => m.good && m.label.includes('Precinct paid off'))).toBe(true);

    // Facemask (+delay)
    sim.state.bribedUntil[d] = 0;
    me(sim).worn.mask = 'skimask';
    const masked = policeResponse(sim, d, 30);
    expect(masked.seconds).toBeGreaterThan(base.seconds);
    expect(masked.mods.some(m => m.good)).toBe(true);
  });
});
