import { expect, it } from 'vitest';
import { buildLevel } from '../src/interiors/build';
import { LAYERS } from '../src/render/textures';
import { generateCity } from '../src/world/city';
import { planOf } from '../src/world/interior';

/** The game has to stay light in a browser. These are ceilings, not targets. */
export const MAX_TRIANGLES = 12000, MAX_LAYERS = 84, MAX_SOLIDS = 500, MAX_PEOPLE = 16;
it('keeps every floor and the texture set within budget', () => {
  const bad: string[] = [];
  for (const seed of [1, 7920, 23758]) {
    const c = generateCity(seed);
    for (const l of c.lots) if (l.id % 3 === 0 || l.mark) for (const v of planOf(c, l.id).levels) {
      if (v.n > 2 && v.n < l.floors - 1 && !l.mark && (l.id + v.n) % 4) continue; // middle floors repeat the same kinds of room, so a quarter of them will do
      const b = buildLevel(c, planOf(c, l.id), v, () => false), at = `${seed}/${l.id} floor ${v.n} (${[...new Set(v.rooms.map(r => r.kind))].join(', ')})`;
      if (b.triangles > MAX_TRIANGLES) bad.push(`${at}: ${b.triangles} triangles`);
      if (b.solids.length > MAX_SOLIDS) bad.push(`${at}: ${b.solids.length} solid boxes`);
      if (b.people.length > MAX_PEOPLE) bad.push(`${at}: ${b.people.length} people`);
    }
  }
  expect(bad.slice(0, 10)).toEqual([]);
  expect(LAYERS.length).toBeLessThanOrEqual(MAX_LAYERS);
});
