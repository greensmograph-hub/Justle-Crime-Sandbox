import * as THREE from 'three';
import { expect, it } from 'vitest';
import { NEW_YORK, newYorkPiece, type NewYorkKey } from '../src/render/newYorkSet';
import { MeshBuilder } from '../src/render/mesh';
import { Shape } from '../src/render/shape';

const material = new THREE.MeshBasicMaterial();

it.each(Object.keys(NEW_YORK) as NewYorkKey[])('%s stands on the floor and shares its geometry', key => {
  const first = newYorkPiece(key, material), other = newYorkPiece(key, material);
  expect(first).not.toBe(other);
  expect(first.geometry).toBe(other.geometry);
  expect(first.material).toBe(material);
  expect(first.children).toHaveLength(0);
  expect(first.geometry.attributes.position.array.every(Number.isFinite)).toBe(true);
  expect(new THREE.Box3().setFromObject(first).min.y).toBeCloseTo(0, 4);
  const triangles = first.geometry.index!.count / 3;
  expect(triangles).toBeGreaterThan(0);
  expect(triangles).toBeLessThan(700);
  const m = new MeshBuilder(), a = new Shape(m, 0, 0, 0);
  a.lite = true;
  NEW_YORK[key](a);
  expect(m.mark / 3).toBeLessThanOrEqual(triangles);
});

it('leaves room for the vinyl chair to tuck under the tabletop', () => {
  const chair = newYorkPiece('vinylChair', material);
  chair.rotation.y = Math.PI;
  chair.position.z = 0.59;
  chair.updateMatrixWorld();
  const p = chair.geometry.attributes.position;
  let tucked = false;
  for (let i = 0; i < p.count; i++) {
    const v = new THREE.Vector3().fromBufferAttribute(p, i).applyMatrix4(chair.matrixWorld);
    const radius = Math.hypot(v.x, v.z);
    expect(radius).toBeGreaterThan(0.32);
    if (radius < 0.5) {
      expect(v.y).toBeLessThan(0.69);
      tucked = true;
    }
  }
  expect(tucked).toBe(true);
});

it('covers the rug once with no layered pattern faces', () => {
  const rug = newYorkPiece('diamondRug', material).geometry.toNonIndexed();
  const p = rug.attributes.position;
  const at = (i: number) => new THREE.Vector3().fromBufferAttribute(p, i);
  let area = 0;
  for (let i = 0; i < p.count; i += 3) {
    const n = at(i + 1).sub(at(i)).cross(at(i + 2).sub(at(i)));
    expect(n.y).toBeGreaterThanOrEqual(0);
    area += n.y / 2;
  }
  expect(area).toBeCloseTo(2.46 * 1.62, 5);
});
