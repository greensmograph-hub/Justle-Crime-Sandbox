import { describe, expect, it } from 'vitest';
import { Sim, type State } from '../src/sim/sim';
import { BAY_CEIL, highBay } from '../src/world/city';
import { planOf } from '../src/world/interior';
import { liftCars } from '../src/render/indoorCars';

const copy = (s: Sim) => JSON.parse(JSON.stringify(s.snapshot())) as State;

describe('body shops in warehouse spaces', () => {
  it('have a ceiling two floors high and nothing on the floor over it', () => {
    const sim = new Sim(21), lots = sim.city.lots.filter(highBay); expect(lots.length).toBeGreaterThan(0);
    for (const l of lots) {
      const [ground, first] = [0, 1].map(n => planOf(sim.city, l.id).levels.find(v => v.n === n)!), shop = ground.rooms.find(r => r.kind === 'shop')!;
      expect(ground.rooms.every(r => r.kind !== 'shop' || Math.abs(ground.y + r.high! - BAY_CEIL) < 0.01)).toBe(true);
      expect(first.rooms.some(r => r.v0 < shop.v1 - 0.1)).toBe(false);
    }
  });
  it('stay as they were in a save with something of the player\'s upstairs', () => {
    const sim = new Sim(21), l = sim.city.lots.find(l => highBay(l) && l.floors > 2)!, old = copy(sim);
    old.crates.push({ id: 90001, item: 'soil', furn: null, n: 1, x: (l.x0 + l.x1) / 2, y: 4, z: (l.z0 + l.z1) / 2 });
    delete old.x.layout.low;
    const again = new Sim(old); expect(again.state.x.layout.low).toContain(l.id); expect(highBay(again.city.lots[l.id])).toBe(false);
    expect(planOf(again.city, l.id).levels.find(v => v.n === 1)!.rooms.length).toBeGreaterThan(planOf(sim.city, l.id).levels.find(v => v.n === 1)!.rooms.length);
  });
  it('put a real car on a lift that is stripping one', () => {
    const sim = new Sim(21), lot = sim.city.lots.find(highBay)!.id, lift = { id: 90002, kind: 'lift' as const, lot, u: 5, v: 4, rot: 0, left: 5, done: 0, load: {} };
    expect(liftCars(sim.city, [{ ...lift, left: 0 }])).toEqual([]);
    expect([5, 2.5, 1].map(left => liftCars(sim.city, [{ ...lift, left }])[0].stage)).toEqual(['whole', 'bare', 'stripped']);
  });
});
