import { describe, expect, it } from 'vitest';
import { Sim } from '../src/sim/sim';
import { HEAT_TIP_DAYS, askHeat, askedHeatToday, canAskHeat, knowsHeat, seeCop } from '../src/sim/unlocks';
import { officers } from '../src/sim/precinct';

describe('district heat visibility and contact tips', () => {
  it('hides district heat everywhere until known to the precinct or tipped by a contact/broker', () => {
    const sim = new Sim(7);
    const homeDistrict = sim.district(sim.owned()[0].lot);
    const remote = sim.city.districts.find(d => d.id !== homeDistrict && !sim.owned().some(b => sim.district(b.lot) === d.id))!;

    // Standing in or owning a place in a district no longer reveals exact police heat.
    expect(knowsHeat(sim, homeDistrict, homeDistrict)).toBe(false);
    expect(knowsHeat(sim, remote.id, homeDistrict)).toBe(false);
    expect(knowsHeat(sim, remote.id, remote.id)).toBe(false);

    seeCop(sim, remote.id, false);
    expect(knowsHeat(sim, remote.id, homeDistrict)).toBe(true);
    expect(knowsHeat(sim, homeDistrict, homeDistrict)).toBe(false);
  });

  it('lets a trusted contact share word on remote district heat for a few days', () => {
    const sim = new Sim(7);
    const homeDistrict = sim.district(sim.owned()[0].lot);
    const remote = sim.city.districts.find(d => d.id !== homeDistrict && !sim.owned().some(b => sim.district(b.lot) === d.id))!;
    sim.state.heat[remote.id] = 48;

    const contact = sim.state.people.find(p => !p.crew && p.job === 'owner')!;
    contact.rel = 0;
    expect(canAskHeat(sim, contact, homeDistrict)).toBe(false);

    contact.rel = Math.max(40, sim.trustFor('deal', contact));
    officers(sim)[remote.id].knows.push(contact.id);
    expect(canAskHeat(sim, contact, homeDistrict)).toBe(true);
    expect(askedHeatToday(sim, contact)).toBe(false);

    const line = askHeat(sim, contact, homeDistrict);
    expect(line).toContain(remote.name);
    expect(line).toContain('48');
    expect(askedHeatToday(sim, contact)).toBe(true);
    expect(knowsHeat(sim, remote.id, homeDistrict)).toBe(true);

    sim.state.day += HEAT_TIP_DAYS + 1;
    expect(knowsHeat(sim, remote.id, homeDistrict)).toBe(false);
  });
});
