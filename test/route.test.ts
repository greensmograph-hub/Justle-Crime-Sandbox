import { describe, expect, it } from 'vitest';
import { route } from '../src/game/route';
import { generateCity } from '../src/world/city';
import { MAPS, type MapKind } from '../src/world/terrain';

const SEEDS = Array.from({ length: 12 }, (_, i) => i * 7919 + 1);
const open = (c: ReturnType<typeof generateCity>, x: number, z: number) => !c.water.concat(c.high).some(s => x > s.x0 && x < s.x1 && z > s.z0 && z < s.z1);

describe.each(Object.keys(MAPS) as MapKind[])('the way to a marker on the %s map', map => {
  it.each([5, 7, 9])('keeps to open streets between any two businesses, %i blocks across', size => {
    for (const seed of SEEDS) {
      const c = generateCity(seed, size, map), lots = c.lots.filter(l => l.biz), from = lots[0];
      for (const to of lots) {
        const p = route(c, { x: from.x0, z: from.z0 }, { x: to.x0, z: to.z0 });
        for (let i = 1; i < p.length; i++) {
          // Every part of every stretch lies on one open street.
          for (const t of [0.25, 0.5, 0.75]) {
            const x = p[i - 1].x + (p[i].x - p[i - 1].x) * t, z = p[i - 1].z + (p[i].z - p[i - 1].z) * t;
            const on = c.edges.some(([a, b]) => { const A = c.corners[a], B = c.corners[b]; return Math.abs(Math.hypot(x - A.x, z - A.z) + Math.hypot(x - B.x, z - B.z) - Math.hypot(B.x - A.x, B.z - A.z)) < 0.01; });
            expect(on && open(c, x, z), `${map} ${size} ${seed} to lot ${to.id} leaves the street at ${x.toFixed()}, ${z.toFixed()}`).toBe(true);
          }
        }
      }
    }
  });
});

it('goes straight along one street, without a detour to a corner', () => {
  const c = generateCity(1), A = c.corners[c.edges[0][0]], B = c.corners[c.edges[0][1]];
  const at = (t: number) => ({ x: A.x + (B.x - A.x) * t, z: A.z + (B.z - A.z) * t });
  expect(route(c, at(0.2), at(0.8))).toEqual([at(0.2), at(0.8)]);
});
