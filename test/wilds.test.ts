import { describe, expect, it } from 'vitest';
import { Sim } from '../src/sim/sim';
import { footing, frontStep } from '../src/world/backdoors';
import { ROAD_HALF, frontDoors } from '../src/world/city';
import { inLake } from '../src/world/country';
import { hillCover, wilds } from '../src/world/wilds';
import { airportPaving, inStrip } from '../src/world/airport';

describe('what grows wild in the county', () => {
  const cities = [1, 2, 7, 12, 31].map(seed => new Sim(seed).city);

  it('is plentiful, and the same every time', () => {
    for (const city of cities) expect(wilds(city).length).toBeGreaterThan(5000);
    expect(wilds(cities[0])).toEqual(wilds(cities[0]));
  });

  it('keeps off roads, buildings, doors, fields, tracks and water, and out of town', () => {
    for (const city of cities) {
      const c = city.country!, X = c.roadX, Z = c.roadZ, H = ROAD_HALF;
      const bare = [...city.lots.filter(l => l.x0 > c.west), ...c.farms.flatMap(f => [...f.fields, ...f.dirt]), ...city.lots.filter(l => l.x0 > c.west).flatMap(l => frontDoors(l).map(q => frontStep(l, q.u, 2))),
        ...city.props.filter(p => p.x > c.west && (p.kind === 'pool' || p.kind === 'shed' || p.kind === 'tent' || p.kind === 'bench')).map(p => footing(p)), ...(c.airport ? [...airportPaving(c.airport, city.blocks[c.airport.block]), c.airport.terminal] : [])];
      const wrong = wilds(city).filter(p => p.x <= c.west || inLake(c, p.x, p.z) || bare.some(s => inStrip(s, p.x, p.z))
        || (p.z > Z[0] - H && p.z < Z[Z.length - 1] + H && X.some(x => Math.abs(p.x - x) < H)) || (p.x > X[0] - H && p.x < X[X.length - 1] + H && Z.some(z => Math.abs(p.z - z) < H)));
      expect(wrong).toEqual([]);
    }
  });

  it('is thicker round the trees than out in the open', () => {
    const city = cities[0], c = city.country!, all = wilds(city), trees = city.props.filter(p => p.x > c.west && p.kind === 'tree');
    const by = (x: number, z: number) => all.filter(p => (p.x - x) ** 2 + (p.z - z) ** 2 < 4).length;
    const wood = city.blocks.find(b => b.x0 > c.west && b.kind === 'wood')!, mean = all.filter(p => inStrip(wood, p.x, p.z)).length / ((wood.x1 - wood.x0) * (wood.z1 - wood.z0)) * Math.PI * 4;
    const round = trees.filter(t => inStrip(wood, t.x, t.z));
    expect(round.reduce((n, t) => n + by(t.x, t.z), 0) / round.length).toBeGreaterThan(mean);
  });

  it('keeps county growth separate from terrain patches and supports pre-airfield saves', () => {
    expect(wilds(new Sim(7, { airport: false }).city).length).toBeGreaterThan(5000);
    expect(wilds(new Sim(7, { country: false }).city)).toEqual([]);
  });
});

describe('hillside ground cover', () => {
  it('grows independently of county generation and covers former walls but stays off house pads', () => {
    const patch = { bounds: { x0: 0, x1: 60, z0: 0, z1: 50 }, height: (x: number, z: number) => .2*x + .1*z, pad: 14, seed: 71 };
    const plants = hillCover(patch);
    expect(plants).toEqual(hillCover(patch));
    expect(plants.length).toBeGreaterThan(500);
    expect(plants.some(p => p.kind === 'fern')).toBe(true);
    expect(plants.some(p => p.x < 2.35)).toBe(true);
    expect(plants.some(p => p.x > 2.35 && p.x < 3.7 && p.z > 5 && p.z < 45)).toBe(true);
    for (const p of plants) {
      const edge = Math.min(p.x, 60-p.x, p.z, 50-p.z);
      expect(edge >= .8 && edge < 14).toBe(true);
      expect(p.y).toBe(patch.height(p.x, p.z));
    }
  });
});
