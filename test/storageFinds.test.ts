import { expect, it } from 'vitest';
import { MeshBuilder } from '../src/render/mesh';
import { Shape } from '../src/render/shape';
import { FINDS, modelOf } from '../src/render/storageFinds';

it.each(Object.keys(FINDS) as (keyof typeof FINDS)[])('%s stays in its storage footprint', key => {
  const m = new MeshBuilder();
  FINDS[key](new Shape(m,0,0,0,1,0,0,1,.85,true));
  const g = m.build();
  g.computeBoundingBox();
  const {min,max} = g.boundingBox!;
  const car = key==='coupe'||key==='vintage', bike = key==='motorcycle';
  const radius = ['watch','ring','necklace','player'].includes(key)?.18:.26;
  expect(Math.max(-min.x,max.x)).toBeLessThanOrEqual((car?.55:bike?.36:radius)+.0001);
  expect(Math.max(-min.z,max.z)).toBeLessThanOrEqual((car?1.05:bike?.95:radius)+.0001);
  expect(min.y).toBeGreaterThanOrEqual(-.001);
  expect(m.triangles).toBeGreaterThan(0);
  expect(m.triangles).toBeLessThan(650);
});

it('distinguishes like-named cars and shares one motorcycle cover', () => {
  const vehicle = (kind: 'coupe'|'vintage'|'sportbike'|'oldbike') => modelOf({name:'Covered',car:{kind,color:1,damage:0}});
  expect(vehicle('coupe')).not.toBe(vehicle('vintage'));
  expect(vehicle('sportbike')).toBe(vehicle('oldbike'));
});
