import { describe, expect, it } from 'vitest';
import { settleOld } from '../src/sim/layout';
import { Sim } from '../src/sim/sim';
import { generateCity, isWhole } from '../src/world/city';
import { planOf } from '../src/world/interior';
import { corporationOf, directory, officeTenants, tenantOf } from '../src/world/tenants';

const units = (city: ReturnType<typeof generateCity>) => city.lots.flatMap(l => [...planOf(city, l.id).units.values()]);

describe('offices and tenants', () => {
  it('puts several firms on a floor and lists them by the door', () => {
    const city = generateCity(7), shared = city.lots.filter(l => { const t = officeTenants(city, l); return t.some(a => t.some(b => a !== b && a.suite[0] === b.suite[0])); });
    expect(shared.length).toBeGreaterThan(5);
    expect(city.lots.some(l => l.biz && directory(city, l).length > 1 && planOf(city, l.id).use === 'homes')).toBe(true);
    const all = units(city).map(u => u.place);
    expect(new Set(all).size).toBe(all.length);
    expect(units(city).some(u => u.kind === 'office' && !tenantOf(city, u.place))).toBe(true);
  });
  it('fills several floors with one firm, on one line of the board', () => {
    const city = generateCity(7), l = city.lots.find(q => corporationOf(city, q))!, firm = corporationOf(city, l)!;
    expect(firm.to).toBeGreaterThan(firm.from);
    const theirs = officeTenants(city, l).filter(t => t.name === firm.name);
    expect(new Set(theirs.map(t => planOf(city, l.id).units.get(t.place)!.level)).size).toBe(firm.to - firm.from + 1);
    expect(directory(city, l).filter(r => r.name === firm.name)).toEqual([{ suite: `2-${firm.to + 1}`, name: firm.name }]);
  });
  it('does not sell an office a firm rents', () => {
    const sim = new Sim(7), firm = sim.city.lots.flatMap(l => officeTenants(sim.city, l))[0];
    sim.state.bank = 1e6;
    expect(sim.buyFlat(firm.place).ok).toBe(false);
  });
  it('leaves a building alone in a save that has something in it', () => {
    const sim = new Sim(7), city = sim.city, lot = city.lots.find(l => officeTenants(city, l).length > 2)!.id, saved = JSON.parse(JSON.stringify(sim.state)) as Sim['state'];
    saved.furn.push({ ...saved.furn[0], id: 99999, lot: lot + 1000 });
    delete saved.x.layout.whole;
    const again = generateCity(7);
    settleOld(again, saved);
    expect(isWhole(again.lots[lot])).toBe(true);
    expect(officeTenants(again, again.lots[lot])).toEqual([]);
    expect(saved.x.layout.whole).toContain(lot);
    // An undivided building has the rooms it had before: no new numbers in it.
    expect([...planOf(again, lot).units.keys()].every(id => id < 400000)).toBe(true);
  });
});
