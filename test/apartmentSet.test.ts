import * as THREE from 'three';
import { expect, it } from 'vitest';
import { APARTMENT, apartmentPiece, type ApartmentKey } from '../src/render/apartmentSet';
import { MeshBuilder } from '../src/render/mesh';
import { Shape } from '../src/render/shape';

const material = new THREE.MeshBasicMaterial();

it.each(Object.keys(APARTMENT) as ApartmentKey[])('%s shares one mesh geometry and stands on its origin', key => {
  const first = apartmentPiece(key, material), second = apartmentPiece(key, material);
  expect(first).not.toBe(second);
  expect(first.geometry).toBe(second.geometry);
  expect(first.material).toBe(material);
  expect(first.children).toHaveLength(0);
  expect(first.geometry.attributes.position.array.every(Number.isFinite)).toBe(true);
  expect(new THREE.Box3().setFromObject(first).min.y).toBeCloseTo(0, 4);
  const triangles = first.geometry.index!.count / 3;
  expect(triangles).toBeGreaterThan(0);
  expect(triangles).toBeLessThan(650);
  const m = new MeshBuilder(), a = new Shape(m, 0, 0, 0);
  a.lite = true;
  APARTMENT[key](a);
  expect(m.mark / 3).toBeLessThanOrEqual(triangles);
});

it('fits the twin bed in a 1.07 by 2.04 m footprint with the headboard at the back', () => {
  const bed = apartmentPiece('twinBed', material);
  const bounds = new THREE.Box3().setFromObject(bed);
  expect(bounds.getSize(new THREE.Vector3()).toArray()).toEqual([
    expect.closeTo(1.064, 3), expect.closeTo(0.96, 3), expect.closeTo(2.04, 3),
  ]);
  const p = bed.geometry.attributes.position;
  for (let i = 0; i < p.count; i++) if (p.getY(i) > 0.75) expect(p.getZ(i)).toBeLessThan(-0.9);
});

it('fits the bedside lamp on the nightstand', () => {
  const table = new THREE.Box3().setFromObject(apartmentPiece('nightstand', material));
  const lamp = apartmentPiece('ceramicLamp', material);
  lamp.position.y = table.max.y;
  const shade = new THREE.Box3().setFromObject(lamp);
  expect(shade.min.y).toBeCloseTo(0.59);
  expect(Math.max(-shade.min.x, shade.max.x)).toBeLessThan(0.27);
  expect(Math.max(-shade.min.z, shade.max.z)).toBeLessThan(0.23);
});
