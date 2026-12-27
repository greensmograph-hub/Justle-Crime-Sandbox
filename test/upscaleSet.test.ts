import { expect, it } from 'vitest';
import * as THREE from 'three';
import { UPSCALE, upscalePiece, type UpscaleKey } from '../src/render/upscaleSet';

const material = new THREE.MeshBasicMaterial();

it.each(Object.keys(UPSCALE) as UpscaleKey[])('%s shares geometry between independent placements', key => {
  const a = upscalePiece(key, material), b = upscalePiece(key, material);
  expect(a).not.toBe(b);
  expect(a.geometry).toBe(b.geometry);
  expect(a.material).toBe(material);
  expect(a.geometry.attributes.position.array.every(Number.isFinite)).toBe(true);
  let triangles = a.geometry.index!.count / 3;
  if (key === 'gunCabinet' || key === 'drinksCart') {
    const panes = a.children[0] as THREE.InstancedMesh;
    const other = b.children[0] as THREE.InstancedMesh;
    expect(panes.count).toBe(2);
    expect(panes.geometry).toBe(other.geometry);
    expect(panes.material).toBe(other.material);
    expect((panes.material as THREE.Material).transparent).toBe(true);
    triangles += panes.count * panes.geometry.index!.count / 3;
  } else expect(a.children).toHaveLength(0);
  expect(triangles).toBeGreaterThan(0);
  expect(triangles).toBeLessThan(1300);
});

it('leaves a 2 cm joint between meeting sections on 2 m centres', () => {
  const section = upscalePiece('meetingTable', material);
  const box = new THREE.Box3().setFromObject(section);
  expect(box.min.x).toBeCloseTo(-.99, 3);
  expect(box.max.x).toBeCloseTo(.99, 3);
});
