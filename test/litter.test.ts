import { expect, it } from 'vitest';
import { groundHeight, onLot, generateCity, type DistrictKind } from '../src/world/city';
import { litter } from '../src/world/litter';

const SEEDS = [1, 7920, 23758], TIDY = new Set(['manhole', 'drain', 'survey', 'patch']);

it('leaves downtown clean and the projects and the works dirty', () => {
  const area: Partial<Record<DistrictKind, number>> = {}, dirt: Partial<Record<DistrictKind, number>> = {};
  for (const seed of SEEDS) {
    const c = generateCity(seed), { marks, heaps } = litter(c);
    for (const b of c.blocks) if (b.kind === 'built') {
      const k = c.districts[b.district].kind; area[k] = (area[k] ?? 0) + (b.x1 - b.x0) * (b.z1 - b.z0);
      dirt[k] = (dirt[k] ?? 0) + marks.filter(m => !TIDY.has(m.kind) && m.x > b.x0 && m.x < b.x1 && m.z > b.z0 && m.z < b.z1).length + heaps.filter(h => h.block === b.id).length * 3;
    }
  }
  const per = (k: DistrictKind) => dirt[k]! / area[k]!;
  expect(per('downtown') * 5).toBeLessThan(per('projects')); expect(per('downtown') * 5).toBeLessThan(per('industrial'));
  expect(per('downtown')).toBeLessThan(per('rowhouse')); expect(per('rowhouse')).toBeLessThan(per('projects')); expect(per('oldtown')).toBeLessThan(per('projects'));
});
it('lies flat on open ground, is the same every time, and leaves the city alone', () => {
  for (const seed of SEEDS) {
    const c = generateCity(seed), before = JSON.stringify(c), { marks, heaps } = litter(c); expect(JSON.stringify(c)).toBe(before);
    expect(litter(c).marks).toEqual(marks); expect(marks.length).toBeGreaterThan(1500); expect(marks.length).toBeLessThan(16000);
    for (const m of marks) { expect(m.y).toBe(groundHeight(c, m.x, m.z)); expect(c.lots.some(l => onLot(l, m.x, m.z))).toBe(false); }
    for (const h of heaps) expect(c.lots.some(l => onLot(l, h.x, h.z))).toBe(false);
  }
});
it('never puts more round the player than one draw call holds', () => {
  for (const seed of SEEDS) {
    const { marks } = litter(generateCity(seed)); let most = 0;
    for (const p of marks) if (marks.indexOf(p) % 25 === 0) { let n = 0; for (const m of marks) if ((m.x - p.x) ** 2 + (m.z - p.z) ** 2 < 62 * 62) n++; most = Math.max(most, n); }
    expect(most).toBeLessThan(2200);
  }
});
