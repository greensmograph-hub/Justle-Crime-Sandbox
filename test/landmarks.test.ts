import { expect, it } from 'vitest';
import { buildLevel } from '../src/interiors/build';
import { MARKS, generateCity, lotFrame } from '../src/world/city';
import { planOf } from '../src/world/interior';

const CITIES = [1, 7920, 15839, 39596].map(s => generateCity(s));

it('puts rooms inside every landmark that has an inside', () => {
  const seen = new Set<string>();
  for (const c of CITIES) for (const m of c.landmarks) {
    const l = c.lots.find(q => q.mark && q.name === m.name); expect(!!l).toBe(m.kind in MARKS); if (!l) continue;
    seen.add(m.kind); expect(l.mark).toBe(m.kind); expect([l.x0 < m.x, l.x1 > m.x, l.z0 < m.z, l.z1 > m.z]).toEqual([true, true, true, true]);
    const p = planOf(c, l.id), way = p.levels[0].openings.find(o => o.type === 'street')!; expect(way.u).toBeCloseTo(lotFrame(l).w / 2);
    for (const v of p.levels) expect(buildLevel(c, p, v, () => false).triangles).toBeGreaterThan(100);
  }
  expect([...seen].sort()).toEqual(['church', 'cityhall', 'clocktower', 'lighthouse', 'powerplant']);
});
it('keeps other buildings off the landmarks', () => {
  for (const c of CITIES) for (const l of c.lots) if (l.mark) for (const o of c.lots) if (o !== l) expect(o.x0 >= l.x1 || o.x1 <= l.x0 || o.z0 >= l.z1 || o.z1 <= l.z0).toBe(true);
});
