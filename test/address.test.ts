import { describe, expect, it } from 'vitest';
import { addressOf, buildingAt } from '../src/world/address';
import { generateCity, lotPoint } from '../src/world/city';
import { MAPS, type MapKind } from '../src/world/terrain';

describe('street addresses', () => {
  for (const map of Object.keys(MAPS) as MapKind[]) it(`gives every building its own address on ${map}`, () => {
    for (const seed of [1, 7, 4242]) {
      const city = generateCity(seed, 7, map, true, true), all = city.lots.map(l => addressOf(city, l.id).text);
      expect(all.every(a => /^\d{3,4} .+ St$/.test(a))).toBe(true);
      expect(new Set(all).size).toBe(all.length);
    }
  });
  it('knows the building whose door you stand at', () => {
    const city = generateCity(7);
    for (const l of city.lots.filter(l => !l.slant && !l.mark)) { const p = lotPoint(l, -1); expect(buildingAt(city, p.x, p.z)?.id).toBe(l.id); }
  });
});
