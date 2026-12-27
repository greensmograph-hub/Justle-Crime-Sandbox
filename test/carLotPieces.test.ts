import * as THREE from 'three';
import { beforeAll, expect, it } from 'vitest';
import { CAR_LOT_PIECES, carLotPiece, slideLotGate, turnDisplay, type CarLotPiece } from '../src/render/carLotPieces';
import { loadCars, type CarModels } from '../src/render/carModels';

const material = new THREE.MeshBasicMaterial();
let cars: CarModels;
beforeAll(async () => { cars = await loadCars(); });

it('bakes the three pressed cars without moving donor vertices', () => {
  const donors = [cars.kinds.sedan, cars.kinds.wreck, cars.kinds.hatch];
  const positions = donors.map(k => k.whole.attributes.position.array.slice());
  const stack = carLotPiece('crushed',material,cars);
  expect(stack.geometry.index!.count).toBeGreaterThanOrEqual(donors.reduce((n,k) => n+k.whole.index!.count,0));
  donors.forEach((k,i) => expect(k.whole.attributes.position.array).toEqual(positions[i]));
});

it.each(Object.keys(CAR_LOT_PIECES) as CarLotPiece[])('shares %s geometry and stays within budget', key => {
  const model = carLotPiece(key,material,cars,2490);
  expect(model.geometry).toBe(carLotPiece(key,material,cars).geometry);
  let triangles = 0;
  model.traverse(child => {
    if (!(child instanceof THREE.Mesh)) return;
    const g = child.geometry;
    expect(g.attributes.position.array.every(Number.isFinite)).toBe(true);
    expect(Math.max(...g.index.array)).toBeLessThan(g.attributes.position.count);
    triangles += g.index.count/3*(child instanceof THREE.InstancedMesh?child.count:1);
  });
  expect(triangles).toBeGreaterThan(0);
  expect(triangles).toBeLessThanOrEqual(1300);
});

it('moves the gate and display top independently of their bases', () => {
  const fence = carLotPiece('fence',material,cars), platform = carLotPiece('platform',material,cars);
  slideLotGate(fence,1);
  expect(fence.position.x).toBe(0);
  expect(fence.children[0].position.x).toBe(-4);
  turnDisplay(platform,9);
  expect(platform.rotation.y).toBe(0);
  expect(platform.children[0].rotation.y).toBeCloseTo(Math.PI/2);
});

it('uses two transparent panes in a shared showroom frame', () => {
  const panes = carLotPiece('glassPanels',material,cars).children[0] as THREE.InstancedMesh;
  expect(panes.count).toBe(2);
  expect((panes.material as THREE.Material).transparent).toBe(true);
});
