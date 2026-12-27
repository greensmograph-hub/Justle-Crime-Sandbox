import { it, expect } from 'vitest';
import * as THREE from 'three';
import { CityBuilder } from '../src/render/cityKit';
import { surface } from '../src/render/hillSurface';
import { Hills } from '../src/render/hills';
import { Rng } from '../src/core/rng';
import { Colliders } from '../src/game/physics';
import { generateCity } from '../src/world/city';
import { ground } from '../src/render/terrain';

const box = { x0: -31, z0: 3, x1: 29, z1: 55 };

it('samples the actual triangles, including both terraces and the flat house pad', () => {
  const m = new CityBuilder(), height = surface(m, 87, box, 13, 14, true);
  const mesh = new THREE.Mesh(m.build(), new THREE.MeshBasicMaterial());
  const ray = new THREE.Raycaster(new THREE.Vector3(), new THREE.Vector3(0, -1, 0));
  const rng = new Rng(123);
  for (let i=0; i<180; i++) {
    const x = rng.range(-31,29), z = rng.range(3,55);
    ray.ray.origin.set(x, 45, z);
    const hits = ray.intersectObject(mesh);
    expect(hits[0].point.y).toBeCloseTo(height(x,z), 4);
    if (x > -17 && x < 15 && z > 17 && z < 41) expect(height(x,z)).toBeCloseTo(13);
  }
  expect(height(0,3.2)).toBeCloseTo(.91);
  expect(height(0,4)).toBeCloseTo(.8);
  expect(height(0,6)).toBeCloseTo(1.65);
});

it('keeps relief bounded, meets the ground at its edges and matches across tree detail levels', () => {
  const hills = new Hills(12), rng = new Rng(33);
  hills.add(box, 24, 16, rng, 18);
  const {full,lite} = [...hills.chunks.values()][0];
  const {height} = hills.patches[0];
  expect(full.triangles).toBeGreaterThan(lite.triangles);
  const surfaceOnly = new CityBuilder();
  surface(surfaceOnly, 12, box, 24);
  const vertices = surfaceOnly.build().attributes.position.array;
  for (const mesh of [full,lite]) {
    expect(mesh.build().attributes.position.array.slice(0,vertices.length)).toEqual(vertices);
  }
  for (let x=-31; x<=29; x++) for (let z=3; z<=55; z++) {
    const y = height(x,z);
    expect(y >= 0 && y <= 24.00001).toBe(true);
    if (x===-31 || x===29 || z===3 || z===55) expect(y).toBeCloseTo(0);
  }
});

it.each([true,false])('keeps drones out of hill blocks through the 45 m ceiling (ring %s)', ring => {
  const city = generateCity(11,7,'hills',ring);
  const walls = new Colliders(), hills = new Hills(city.seed);
  ground(new CityBuilder(), city, walls, {tex:'asphalt'}, hills);
  const block = city.blocks.find(b => b.kind === 'hill')!;
  for (const y of [1, 8, 16, 45]) {
    const drone = {x:block.x0-.2, z:(block.z0+block.z1)/2};
    expect(walls.resolve(drone,.5,y)).toBe(true);
    expect(drone.x).toBeLessThanOrEqual(block.x0-.49);
  }
});
