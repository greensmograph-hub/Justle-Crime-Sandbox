import { localKind } from '../src/game/traffic';
import { expect, it } from 'vitest';
import { KINDS, SPECS } from '../src/game/carPhysics';
import { loadCars, SKIN } from '../src/render/carModels';
import { KIND } from '../src/render/vehicles';

const variants = [
  ['lowrider', 'cruiser'], ['compact', 'hatch'], ['gt', 'coupe'], ['minivan', 'van'],
  ['hearse', 'wagon'], ['trail', 'pickup'], ['luxsuv', 'wagon'],
  ['wedge', 'coupe'], ['executive', 'cruiser'], ['roundback', 'sedan'],
] as const;

it('appends the street models after the work vehicles in save order', () => {
  expect(KINDS.slice(21, 35)).toEqual(['tow', 'boxtruck', 'ambulance', 'armored', ...variants.map(([kind]) => kind)]);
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

it('keeps the revised shells on their existing axles and hinges', () => {
  for (const [name, axles, pivots] of [
    ['gt', [1.257, 1.002, .824, .349], [[-.977, -.061, -.586], [.977, -.061, -.586], [0, .963, 1.235]]],
    ['hearse', [1.761, 1.234, .727, .335], [[-.813, 0, -1.16], [.813, 0, -1.16], [-.84, 0, 0], [.84, 0, 0], [0, 1.529, 1.772]]],
    ['trail', [1.283, 1.022, .758, .413], [[-.899, .185, -.598], [.899, .185, -.598], [0, .827, 2.223], [0, 1.78, 2.196]]],
  ] as const) {
    const k = KIND[name];
    expect([k.front, k.back, k.track[0], k.r], name).toEqual(axles);
    expect(k.track[1], name).toBe(k.track[0]);
    expect(k.parts.map(p => p.at), name).toEqual(pivots);
  }
});

it('puts the new models in place of plain cars only, a few at a time', () => {
  expect(localKind('police', 'downtown', 1)).toBe('police'); expect(localKind('sportbike', 'industrial', 1)).toBe('sportbike');
  const took = Array.from({ length: 4000 }, (_, i) => localKind('sedan', 'industrial', i)).filter(k => k !== 'sedan');
  expect(took.length).toBeGreaterThan(700); expect(took.length).toBeLessThan(1300); expect(took).toContain('tow'); expect(took).toContain('boxtruck'); expect(took).not.toContain('gt');
});

it('keeps glass damage and repaint masks on every new factory finish', async () => {
  const { skins } = await loadCars();
  const stride = SKIN * SKIN * 4;
  for (const kind of ['wedge', 'executive', 'roundback']) {
    for (const layer of KIND[kind].skins) {
      const pixels = skins.subarray(layer * stride, (layer + 1) * stride);
      const mask = pixels.filter((_, i) => i % 4 === 3);
      expect(mask.includes(0), kind).toBe(true);
      expect(mask.includes(255), kind).toBe(true);
    }
  }
});
