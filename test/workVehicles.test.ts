import { Matrix4, Vector3 } from 'three';
import { expect, it } from 'vitest';
import { KINDS } from '../src/game/carPhysics';
import { KIND } from '../src/render/vehicles';
import { hinge } from '../src/render/cars';
import { loadCars } from '../src/render/carModels';

it('keeps saved kind numbers, donor wheels, paint, glass and interiors', async () => {
  expect(KINDS.slice(0, 21)).toEqual(['sedan', 'coupe', 'hatch', 'wagon', 'van', 'cruiser', 'taxi', 'police', 'truck', 'icecream', 'riot', 'vintage', 'pickup', 'limo', 'offroad', 'roadster', 'sportbike', 'steambike', 'oldbike', 'citybike', 'racebike']);
  const m = await loadCars();
  for (const [kind, donor] of [['tow', 'pickup'], ['boxtruck', 'truck'], ['ambulance', 'van'], ['armored', 'truck']] as const) {
    const model = m.kinds[kind], k = KIND[kind], base = KIND[donor];
    expect(model.wheel).toBe(m.kinds[donor].wheel);
    expect([k.front, k.back, k.r, k.track, k.inside]).toEqual([base.front, base.back, base.r, base.track, base.inside]);
    expect(model.far.index!.count / 3).toBeLessThanOrEqual(1050);
    for (const layer of k.skins) {
      const pixels = m.skins.subarray(layer * 128 * 128 * 4, (layer + 1) * 128 * 128 * 4);
      for (const alpha of [0, 190, 255]) expect(pixels.some((v, i) => i % 4 === 3 && v === alpha)).toBe(true);
    }
  }
});

it('keeps every shutter joint together around the bend and stows the door under the roof', () => {
  const slats = KIND.boxtruck.parts.filter(p => p.kind === 'roll');
  expect(slats.length).toBe(5);
  for (let tick = 0; tick <= 50; tick++) {
    let previous: Vector3 | undefined;
    for (const p of slats) {
      const matrix = hinge(new Matrix4(), new Matrix4(), p, tick / 50);
      const bottom = new Vector3().applyMatrix4(matrix);
      if (previous) expect(bottom.distanceTo(previous)).toBeLessThan(0.0001);
      previous = new Vector3(0, 0.36, 0).applyMatrix4(matrix);
      if (tick === 50) expect(bottom.y).toBeCloseTo(2.8);
    }
  }
});
