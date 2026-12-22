import { describe, expect, it } from 'vitest';
import { WALL, generateCity, lotFrame } from '../src/world/city';
import { DOOR_H, clearance, planOf, type Level, type Rect } from '../src/world/interior';

const CITIES = Array.from({ length: 12 }, (_, i) => generateCity(i * 7919 + 1));
const over = (a: Rect, b: Rect) => Math.min(a.u1, b.u1) - Math.max(a.u0, b.u0) > 0.01 && Math.min(a.v1, b.v1) - Math.max(a.v0, b.v0) > 0.01;

/** Rooms you can walk to from the stairs without leaving the floor. */
function reach(l: Level) {
  const touch = (o: Rect) => l.rooms.filter(r => over(r, o)), seen = new Set(l.rooms.filter(r => r.kind === 'stairs' || r.kind === 'hut'));
  // A landmark that is one big hall is entered straight from the street.
  if (!seen.size) for (const o of l.openings) if (o.type === 'street') for (const r of touch(clearance(o, 0.3))) seen.add(r);
  for (let grew = true; grew;) { grew = false; for (const o of l.openings) { const t = touch(clearance(o, 0.3)); if (t.some(r => seen.has(r))) for (const r of t) if (!seen.has(r)) { seen.add(r); grew = true; } } }
  return seen;
}
describe('floor plans', () => {
  it('gives every building rooms that fit, do not overlap and can all be reached', () => {
    const bad: string[] = [];
    for (const c of CITIES) for (const l of c.lots) {
      const { w, d } = lotFrame(l), p = planOf(c, l.id), at = `${c.seed}/${l.id} ${w.toFixed(1)}x${d.toFixed(1)}`;
      for (const v of p.levels) {
        for (const r of v.rooms) {
          if (r.u0 < WALL - 0.01 || r.u1 > w - WALL + 0.01 || r.v1 > d - WALL + 0.01 || r.v0 < (r.kind === 'shop' ? 0 : WALL - 0.01)) bad.push(`${at} ${r.kind} outside`);
          if (r.u1 - r.u0 < 1.3 || r.v1 - r.v0 < 1.3) bad.push(`${at} ${r.kind} on ${v.n} is ${(r.u1 - r.u0).toFixed(2)} by ${(r.v1 - r.v0).toFixed(2)}`);
          for (const q of v.rooms) if (q !== r && over(q, r)) bad.push(`${at} ${r.kind} overlaps ${q.kind}`);
        }
        const seen = reach(v); for (const r of v.rooms) if (!seen.has(r)) bad.push(`${at} ${r.kind} on ${v.n} cut off`);
      }
      const keys = p.levels.flatMap(v => v.openings.map(o => o.key)); if (new Set(keys).size !== keys.length) bad.push(`${at} repeated door key`);
      if (p.units.size > 900) bad.push(`${at} too many units`);
    }
    expect([...new Set(bad)].slice(0, 20)).toEqual([]);
    expect(DOOR_H).toBeLessThan(2.4);
  });
  it('covers every kind of room somewhere in every city', () => {
    for (const c of CITIES) {
      const kinds = new Set(c.lots.flatMap(l => planOf(c, l.id).levels.flatMap(v => v.rooms.map(r => r.kind))));
      for (const k of ['shop', 'lobby', 'passage', 'staff', 'living', 'studio', 'bath', 'bedroom', 'loft', 'penthouse', 'office', 'executive', 'meeting', 'breakroom', 'warehouse', 'club', 'boiler', 'electrical', 'lockup'] as const) expect(kinds, `${c.seed} ${k}`).toContain(k);
    }
  });
});
