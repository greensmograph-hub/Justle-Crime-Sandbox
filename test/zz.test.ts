import { it } from 'vitest';
import { buildLevel } from '../src/interiors/build';
import { generateCity } from '../src/world/city';
import { planOf } from '../src/world/interior';
it('x', () => { const seen = new Set<string>(); for (const t of ['metro','border','resort','mill','capital','oldport'] as const) { const c = generateCity(7, 9, 'classic', true, true, t, null, true); for (const l of c.lots) if (l.mark && !seen.has(l.mark)) { seen.add(l.mark); for (const v of planOf(c, l.id).levels) { const b = buildLevel(c, planOf(c, l.id), v, () => false); console.log(l.mark, v.n, b.triangles, b.solids.length, b.people.length); } } } });
