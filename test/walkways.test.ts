import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { Colliders } from '../src/game/physics';
import { buildCity } from '../src/render/cityMesh';
import { Glass } from '../src/render/glass';
import { CURB, SEA, generateCity, groundHeight, isWater, walkways, type City } from '../src/world/city';
import type { MapKind } from '../src/world/terrain';

/** A canvas that swallows whatever is drawn on it, for the shop signs. */
const blank = (): unknown => new Proxy(() => {}, { get: (_, k) => (k === Symbol.toPrimitive ? () => 0 : k === 'width' ? 10 : blank()), set: () => true, apply: () => blank() });
function solids(city: City) {
  const doc = globalThis as { document?: unknown }, had = doc.document; doc.document = { createElement: () => blank() };
  const walls = new Colliders(); buildCity(city, new THREE.MeshBasicMaterial(), walls, new Glass(3000)); doc.document = had; return walls;
}
const WET: MapKind[] = ['coast', 'river', 'islands', 'forks'];

describe('footways on bridges', () => {
  it('run along both sides of every bridge that has water there, and stop being water', () => {
    let spans = 0;
    for (const map of WET) for (const seed of [1, 7, 23]) {
      const city = generateCity(seed, 7, map);
      for (const s of walkways(city)) {
        const x = (s.x0 + s.x1) / 2, z = (s.z0 + s.z1) / 2;
        expect(isWater(city, x, z)).toBe(false); expect(groundHeight(city, x, z)).toBe(CURB);
        if (s.span) spans++;
      }
      expect(walkways(city).filter(s => s.span).length).toBeGreaterThanOrEqual(city.bridges.length);
    }
    expect(spans).toBeGreaterThan(50);
  });

  it('can be walked from end to end, with a fence between the walker and the water', () => {
    for (const map of WET) {
      const city = generateCity(7, 7, map), walls = solids(city);
      for (const s of walkways(city).filter(s => s.span)) {
        const onX = s.span === 'x', mid = onX ? (s.z0 + s.z1) / 2 : (s.x0 + s.x1) / 2;
        const [from, to] = onX ? [s.x0, s.x1] : [s.z0, s.z1];
        for (let q = from - 0.4; q <= to + 0.4; q += 0.25) {
          const p = onX ? { x: q, z: mid } : { x: mid, z: q }, was = { ...p };
          walls.resolve(p, 0.35, CURB, 0.45);
          expect(Math.hypot(p.x - was.x, p.z - was.z), `${map} ${p.x.toFixed(1)},${p.z.toFixed(1)}`).toBeLessThan(0.01);
          expect(groundHeight(city, p.x, p.z)).toBeGreaterThan(SEA);
        }
        // Straight out to either side there is the cage.
        const q = (from + to) / 2;
        for (const e of [-1, 1]) expect(walls.clear(onX ? q : mid, onX ? mid : q, onX ? q : mid + e * 2, onX ? mid + e * 2 : q, CURB, 'gate')).toBe(false);
      }
    }
  });

  it('leave a town with no water as it was', () => { expect(walkways(generateCity(7, 7, 'classic'))).toEqual([]); });
});
