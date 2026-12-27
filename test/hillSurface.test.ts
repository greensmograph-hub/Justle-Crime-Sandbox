import { it, expect } from 'vitest';
import * as THREE from 'three';
import { CityBuilder } from '../src/render/cityKit';
import { townGrade } from '../src/render/townGrade';
import { turf } from '../src/render/hillSurface';
import { rangeSurface } from '../src/render/rangeSurface';
import { layer } from '../src/render/textures';
import { crossing } from '../src/render/country';
import { bore, inward, TUNNEL } from '../src/world/country';
import { Hills } from '../src/render/hills';
import { Rng } from '../src/core/rng';
import { Colliders } from '../src/game/physics';
import { generateCity } from '../src/world/city';
import { ground } from '../src/render/terrain';

const box = { x0: -31, z0: 3, x1: 29, z1: 55 };

it('samples the actual triangles, including grassy banks and the flat house pad', () => {
  const m = new CityBuilder(), lite = new CityBuilder();
  const height = townGrade(87, [box], [{ bounds: box, h: 13, inset: 14 }], () => ({ full: m, lite }));
  const mesh = new THREE.Mesh(m.build(), new THREE.MeshBasicMaterial());
  const ray = new THREE.Raycaster(new THREE.Vector3(), new THREE.Vector3(0, -1, 0));
  const rng = new Rng(123);
  for (let i = 0; i < 180; i++) {
    const x = rng.range(-31, 29), z = rng.range(3, 55);
    ray.ray.origin.set(x, 45, z);
    const hits = ray.intersectObject(mesh);
    expect(hits.find(hit => mesh.geometry.attributes.aData.getX(hit.face!.a) === layer('grass'))?.point.y).toBeCloseTo(height(x, z), 4);
    if (x > -17 && x < 15 && z > 17 && z < 41) expect(height(x, z)).toBeCloseTo(13);
  }
  expect(height(0, 3)).toBe(0);
  expect(height(0, 4)).toBeGreaterThanOrEqual(1);
  expect(height(0, 6)).toBeGreaterThan(height(0, 4));
});

it('joins fractional block, road and ring boundaries but leaves the exit open', () => {
  const full = new CityBuilder(), lite = new CityBuilder();
  const parts = [
    {x0: -31.7, x1: 29.3, z0: 3, z1: 55},
    {x0: 29.3, x1: 39.3, z0: 3, z1: 55},
    {x0: 39.3, x1: 93, z0: 3, z1: 24},
    {x0: 39.3, x1: 93, z0: 34, z1: 55},
  ];
  const height = townGrade(42, parts, [], () => ({full, lite}));
  for (const x of [29.3, 39.3]) {
    expect(height(x, 15)).toBeGreaterThan(5);
    expect(height(x - .001, 15)).toBeCloseTo(height(x + .001, 15), 2);
  }
  expect(height(40, 29)).toBe(0);
  expect(height(39.3, 29)).toBe(0);
  expect(height(-31.6, 19)).toBeGreaterThan(0);
  // Foliage has fewer cards at distance. The underlying triangles must match.
  function grassTriangles(builder: CityBuilder) {
    const mesh = builder.build(), { position, aData } = mesh.attributes;
    const result: number[] = [];
    for (const i of mesh.index!.array) {
      if (aData.getX(i) === layer('grass')) result.push(position.getX(i), position.getY(i), position.getZ(i));
    }
    return result;
  }
  const triangles = grassTriangles(full);
  expect(triangles.length).toBeGreaterThan(0);
  expect(triangles).toEqual(grassTriangles(lite));
});

it('keeps a continuous grade across old mound boundaries, with open gaps and matching LODs', () => {
  const hills = new Hills(12), rng = new Rng(33);
  for (const x0 of [-50, -2, 61]) hills.add({ x0, x1: x0 + 50, z0: 0, z1: 75 }, 24, 16, rng, 18);
  hills.finish();
  const { height } = hills.patches[0];
  expect(height(0, 35)).toBeGreaterThan(6);
  expect(height(54, 35)).toBe(0);
  expect(height(60, 35)).toBe(0);
  for (let x = -50; x <= 111; x++) for (let z = 0; z <= 75; z++) {
    const y = height(x, z);
    expect(y >= 0 && y <= 26.00001).toBe(true);
    if (x === -50 || x === 111 || z === 0 || z === 75) expect(y).toBeCloseTo(0);
  }
  const batches = [...hills.chunks.values()];
  expect(batches.some(({ full, lite }) => full.triangles > lite.triangles)).toBe(true);
});

it('uses the same slope in both batches and anchors the sprites to their triangles', () => {
  const full = new CityBuilder(), lite = new CityBuilder();
  const height = rangeSurface(7, [box], () => ({ full, lite }));
  const mesh = new THREE.Mesh(full.build(), new THREE.MeshBasicMaterial());
  const other = lite.build();
  expect(mesh.geometry.index!.array).toEqual(other.index!.array);
  expect(mesh.geometry.attributes.position.array).toEqual(other.attributes.position.array);
  const ray = new THREE.Raycaster(new THREE.Vector3(), new THREE.Vector3(0, -1, 0));
  for (let x = -28; x < 24; x += 3.25) for (let z = 7; z < 53; z += 3.25) {
    ray.ray.origin.set(x, 45, z);
    const hits = ray.intersectObject(mesh);
    // Rock ledges are separate geometry above the sampled grass layer.
    const turf = hits.find(hit => mesh.geometry.attributes.aData.getX(hit.face!.a) === layer('grass'));
    expect(turf?.point.y ?? 0).toBeCloseTo(height(x, z), 4);
  }
});

it('keeps turf above both tunnel roofs and leaves the bores unobstructed', () => {
  const city = generateCity(11, 7, 'hills', true, false, 'metro', null, false, false, true);
  for (const i of [0, 1] as const) {
    const m = new CityBuilder(), gate = city.country!.gates[i];
    crossing(m, city, i, { tex: 'asphalt' }, new Colliders());
    const mesh = new THREE.Mesh(m.build(), new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }));
    const [dx, dz] = inward(gate), start = bore(city, i, 0, 0);
    for (const t of [-3, 0, 3]) {
      const x = start.x0 - t * dz, z = start.z0 + t * dx;
      const ray = new THREE.Raycaster(new THREE.Vector3(x, 2, z), new THREE.Vector3(dx, 0, dz));
      expect(ray.intersectObject(mesh)[0].distance).toBeCloseTo(TUNNEL, 3);
      ray.set(new THREE.Vector3(x + dx * 8, 45, z + dz * 8), new THREE.Vector3(0, -1, 0));
      expect(ray.intersectObject(mesh)[0].point.y).toBeGreaterThan(7.4);
    }
  }
});

it.each([true, false])('keeps drones out of hill blocks through the 45 m ceiling (ring %s)', ring => {
  const city = generateCity(11, 7, 'hills', ring);
  const walls = new Colliders(), hills = new Hills(city.seed);
  ground(new CityBuilder(), city, walls, { tex: 'asphalt'}, hills);
  const block = city.blocks.find(b => b.kind === 'hill')!;
  for (const y of [1, 8, 16, 45]) {
    const drone = { x: block.x0 - .2, z: (block.z0 + block.z1) / 2 };
    expect(walls.resolve(drone, .5, y)).toBe(true);
    expect(drone.x).toBeLessThanOrEqual(block.x0 - .49);
  }
});

it('meets the field colour exactly and shades exposed turf progressively', () => {
  for (const sheet of [0xffffff, 0xd8d8b0]) {
    expect(turf(.8, 1, 0, sheet)).toBe(sheet);
    const green = (slope: number) => (turf(slope, 0, 1, sheet) >> 8) & 255;
    expect(green(0)).toBeGreaterThan(green(.5));
    expect(green(.5)).toBeGreaterThan(green(1));
    expect(Math.abs(green(.759) - green(.761))).toBeLessThanOrEqual(1);
  }
});

it('keeps the next hill seed and range heights independent of pine grouping and footprint order', () => {
  const a = new Rng(42), b = new Rng(42);
  const hills = new Hills(42);
  hills.add(box, 20, 15, a, 14);
  for (let i = 0; i < 14 * 4; i++) b.next();
  expect(a.next()).toBe(b.next());

  const other = { x0: 26, x1: 76, z0: 6, z1: 56 };
  const build = (parts: typeof box[]) => {
    const full = new CityBuilder(), lite = new CityBuilder();
    return rangeSurface(42, parts, () => ({ full, lite }));
  };
  const first = build([box, other]), reversed = build([other, box]);
  for (let x = -30; x < 76; x += 2) {
    expect(first(x, 28)).toBe(reversed(x, 28));
  }
});
