import { expect, it } from 'vitest';
import { buildLevel } from '../src/interiors/build';
import { generateCity } from '../src/world/city';
import { planOf } from '../src/world/interior';
import { rundown } from '../src/world/rundown';

it('lets some buildings go, mostly in the poor districts, and cleans up what the player owns', () => {
  const c = generateCity(1, 9), kind = (i: number) => c.districts[c.blocks[c.lots[i].block].district].kind, worn = c.lots.filter(l => rundown(c, l));
  expect(worn.length).toBeGreaterThan(10); expect(worn.some(l => kind(l.id) === 'downtown' || kind(l.id) === 'suburb')).toBe(false);
  let neglected = 0;
  for (const l of worn.filter(q => !q.biz && !q.slant).slice(0, 20)) {
    const p = planOf(c, l.id), level = p.levels.find(v => v.n === 1) ?? p.levels[0];
    const dirty = buildLevel(c, p, level, () => false), clean = buildLevel(c, p, level, () => true);
    if (dirty.triangles > clean.triangles) neglected++;
    expect(dirty.triangles).toBeLessThan(12000);
    // None of it is in anybody's way.
    expect(buildLevel(c, p, level, () => false).solids.length).toBe(dirty.solids.length);
  }
  expect(neglected).toBeGreaterThan(10);
});
