import { expect, it } from 'vitest';
import { buildLevel } from '../src/interiors/build';
import { SALT_CORNERS } from '../src/interiors/rooms/clublayout';
import { generateCity } from '../src/world/city';
import { planOf } from '../src/world/interior';

it('gives the salt contact a corner of their own in every cellar club they could hold', () => {
  for (const seed of [1, 7920, 23758]) {
    const c = generateCity(seed);
    for (const l of c.lots) {
      if (l.nightspot || l.slant) continue;
      const plan = planOf(c, l.id), v = plan.levels.find(v => v.n === -1 && v.rooms.some(r => r.kind === 'club')); if (!v) continue;
      l.salt = true;
      const b = buildLevel(c, plan, v, () => false);
      expect(SALT_CORNERS.get(l), `${seed}/${l.id}`).toBeDefined();
      expect(b.triangles, `${seed}/${l.id}`).toBeLessThanOrEqual(12000);
    }
  }
});
