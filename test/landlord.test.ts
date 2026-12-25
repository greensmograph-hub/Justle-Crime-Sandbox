import { describe, expect, it } from 'vitest';
import { LAND, askers, buyBuilding, cantEvict, check, included, forSale, giveNotice, landOf, landlord, letTo, priceOf, rentFor, setSuper } from '../src/sim/landlord';
import { accountOf, lease, rentUnit } from '../src/sim/lease';
import { jobAt, planRepair, reno, workStep } from '../src/sim/reno';
import { Sim } from '../src/sim/sim';
import { livesAt } from '../src/sim/visits';
import { planOf } from '../src/world/interior';

const bought = (seed = 7) => {
  const sim = new Sim(seed); sim.state.bank = 20000; sim.state.dirty = 5000;
  const lot = forSale(sim)[0]; expect(buyBuilding(sim, lot).ok).toBe(true);
  Object.assign(sim.bizAt(sim.city.home)!.store, { lumber: 200, bricks: 200, pipes: 200 });
  return { sim, lot, flats: Object.keys(landOf(sim).flats).map(Number) };
};
const repair = (sim: Sim, place: number) => { landOf(sim).faults = []; planRepair(sim, place); const j = jobAt(sim, place)!; while (jobAt(sim, place)) { j.again = 0; expect(workStep(sim, place, 1).ok).toBe(true); } };

describe('the apartment building', () => {
  it('can be found in most cities, at about the price of the plan', () => {
    let found = 0;
    for (let seed = 1; seed <= 20; seed++) { const sim = new Sim(seed), list = forSale(sim); if (!list.length) continue; found++; const price = priceOf(sim, list[0]); expect(price).toBeGreaterThanOrEqual(LAND.perFlat * LAND.flats[0] * LAND.floor); expect(price).toBeLessThanOrEqual(11000); }
    expect(found).toBe(20);
  });
  it('is bought whole, repaired and let, and the tenant lives there', () => {
    const { sim, flats } = bought(), [place] = flats;
    expect(flats.length).toBeGreaterThanOrEqual(LAND.flats[0]); expect(sim.buyFlat(place).ok).toBe(false);
    expect(askers(sim, place)).toEqual([]);
    repair(sim, place); expect(landOf(sim).flats[place].fixed).toBe(true);
    const [a] = askers(sim, place); expect(a.rent).toBeGreaterThanOrEqual(rentFor(sim, place)); expect(check(sim, place, a.who).ok).toBe(true);
    expect(letTo(sim, place, a.who).ok).toBe(true); expect(livesAt(sim, sim.state.people[a.who])).toBe(place);
  });
  it('bills each morning, and puts out whoever does not pay', () => {
    const { sim, flats: [place] } = bought(); repair(sim, place); const [a] = askers(sim, place); letTo(sim, place, a.who);
    const t = landOf(sim).flats[place].tenant!; t.kind = 'steady';
    const bank = sim.state.bank; sim.state.day++; landlord.day!(sim); expect(sim.state.bank).toBeGreaterThan(bank - 80);
    expect(cantEvict(sim, place)).not.toBeNull(); t.owed = t.rent * 3; expect(giveNotice(sim, place).ok).toBe(true);
    for (let i = 0; i < 49; i++) { sim.state.hour++; if (sim.state.hour >= 24) { sim.state.hour -= 24; sim.state.day++; } landlord.hour!(sim); }
    expect(landOf(sim).flats[place].tenant).toBeUndefined();
  });
  it('is repaired by the superintendent', () => {
    const { sim, flats: [place] } = bought();
    const p = sim.state.people.find(q => q.job === 'street' && !q.crew)!; sim.assign(p, 'guard'); expect(setSuper(sim, p).ok).toBe(true);
    sim.state.hour = 12; landlord.shift!(sim, p); expect(jobAt(sim, place)).toBeDefined();
    for (let i = 0; i < 1500 && jobAt(sim, place); i++) { sim.state.hour = 12; landlord.flow(sim, 0.5); reno.flow!(sim, 0.5); }
    expect(landOf(sim).flats[place].fixed).toBe(true);
  });
});

describe('the stores in the building', () => {
  const stores = (sim: Sim, lot: number) => [...planOf(sim.city, lot).units.values()].filter(u => u.kind === 'lockup' || u.kind === 'warehouse').map(u => u.place);
  it('come with it, with nothing to pay', () => {
    const { sim, lot } = bought(), list = stores(sim, lot); expect(list.length).toBeGreaterThan(0);
    for (const p of list) { expect(sim.bizAt(p)?.faction).toBe(0); expect(included(sim, p)).toBe(true); expect(sim.buyFlat(p).ok).toBe(false); }
    const bank = sim.state.bank; lease.day!(sim); for (const p of list) expect(accountOf(sim, p)).toBeUndefined();
    expect(sim.state.bank).toBe(bank);
  });
  it('are handed over in a save from before, and a lease on one ends with the deposit back', () => {
    const sim = new Sim(7); sim.state.bank = 20000; const lot = forSale(sim)[0], [first] = stores(sim, lot);
    expect(rentUnit(sim, first).ok).toBe(true); expect(buyBuilding(sim, lot).ok).toBe(true); expect(accountOf(sim, first)).toBeUndefined(); expect(sim.bizAt(first)?.faction).toBe(0);
    // As 0.71.0 left it: the building bought, the stores not handed over.
    for (const p of stores(sim, lot)) sim.removePlace(p);
    const loaded = new Sim(structuredClone(sim.state));
    for (const p of stores(loaded, lot)) expect(loaded.bizAt(p)?.faction).toBe(0);
    const n = loaded.state.biz.length; landlord.ready!(loaded); expect(loaded.state.biz.length).toBe(n);
  });
});
