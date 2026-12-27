import { expect, it } from 'vitest';
import { KINDS, SPECS } from '../src/game/carPhysics';
import { loadCars } from '../src/render/carModels';
import { KIND } from '../src/render/vehicles';

const variants = [
  ['lowrider', 'cruiser'], ['compact', 'hatch'], ['gt', 'coupe'], ['minivan', 'van'],
  ['hearse', 'wagon'], ['trail', 'pickup'], ['luxsuv', 'wagon'],
] as const;

it('appends the street models after the work vehicles in save order', () => {
  expect(KINDS.slice(21, 32)).toEqual(['tow', 'boxtruck', 'ambulance', 'armored', ...variants.map(([kind]) => kind)]);
  expect(KIND.minivan.parts.some(p => p.kind === 'slide')).toBe(true);
  expect(SPECS.gt.top).toBeGreaterThan(SPECS.compact.top);
  expect(SPECS.compact.mass).toBeLessThan(SPECS.gt.mass);
});

it('keeps donor body UVs and round wheels within the street model triangle budget', async () => {
  const { kinds } = await loadCars();
  for (const [kind, donor] of variants) {
    const car = kinds[kind], uv = kinds[donor].open.attributes.uv.array;
    expect(car.open.attributes.uv.array.subarray(0, uv.length), kind).toEqual(uv);
    expect(car.far.index!.count / 3, kind).toBeLessThanOrEqual(1050);
    expect(car.inside, kind).toBeTruthy();
    const wheel = car.wheel!.attributes.position;
    const span = (axis: number) => {
      const values = Array.from({ length: wheel.count }, (_, i) => wheel.getComponent(i, axis));
      return Math.max(...values) - Math.min(...values);
    };
    expect(span(1), kind).toBe(span(2));
  }
});
