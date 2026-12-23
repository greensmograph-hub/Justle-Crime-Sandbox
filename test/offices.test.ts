import { describe, expect, it } from 'vitest';
import { buildLevel } from '../src/interiors/build';
import { generateCity, lotFrame } from '../src/world/city';
import { FIRM_DOOR, clearance, planOf } from '../src/world/interior';
import { corporationOf, tenantOf } from '../src/world/tenants';

const CITIES = [7, 11, 1234, 90210].map(s => generateCity(s));

describe('office floors', () => {
  it('leaves empty offices as one plain room or a room and its meeting room', () => {
    for (const c of CITIES) for (const l of c.lots) for (const u of planOf(c, l.id).units.values()) if (u.kind === 'office' && !l.slant && !tenantOf(c, u.place)) {
      const level = planOf(c, l.id).levels.find(k => k.n === u.level)!;
      expect(level.rooms.filter(r => r.place === u.place).every(r => r.kind !== 'manager')).toBe(true);
      expect(u.with).toBeUndefined();
    }
  });
  it('gives a corporation one open floor, double doors, private offices and somewhere to meet', () => {
    let floors = 0;
    for (const c of CITIES) for (const l of c.lots) {
      const firm = corporationOf(c, l); if (!firm) continue;
      for (const v of planOf(c, l.id).levels) {
        const units = [...planOf(c, l.id).units.values()].filter(u => u.level === v.n && u.kind === 'office' && u.place % 100000 !== 9);
        if (v.n < firm.from || v.n > firm.to || v.n === l.floors - 1 || !v.rooms.some(r => r.kind === 'manager')) continue;
        floors++;
        const suites = units.filter(u => v.openings.some(o => o.type === 'unit' && o.place === u.place && o.w === FIRM_DOOR));
        expect(suites.length).toBeGreaterThan(0);
        expect(suites.filter(u => !u.with).length).toBe(1);
        expect(v.rooms.some(r => r.kind === 'meeting')).toBe(true);
      }
    }
    expect(floors).toBeGreaterThan(5);
  });
  it('joins some rented suites into one, under one name', () => {
    let joined = 0;
    for (const c of CITIES) for (const l of c.lots) if (!corporationOf(c, l)) for (const u of planOf(c, l.id).units.values()) if (u.with) {
      joined++; expect(tenantOf(c, u.place)!.name).toBe(tenantOf(c, u.with)!.name);
    }
    expect(joined).toBeGreaterThan(3);
  });
  /** Walks a grid over each furnished floor from the stairs, round walls and furniture, with doors open. */
  it('can be walked: every office room is reached past the furniture', () => {
    const bad: string[] = [], G = 0.15, R = 0.2; let checked = 0;
    for (const c of CITIES.slice(0, 2)) for (const l of c.lots.filter(q => !q.slant && !q.mark)) {
      const plan = planOf(c, l.id), { w, d } = lotFrame(l);
      for (const v of plan.levels.filter(k => k.rooms.some(r => r.kind === 'office'))) {
        const built = buildLevel(c, plan, v, () => false), solid = built.solids.filter(s => s.y1 > v.y + 0.45 && s.y0 < v.y + 1.6);
        const nu = Math.ceil(w / G), nv = Math.ceil(d / G), free = (i: number, j: number) => { const u = i * G, q = j * G; return u > 0 && q > 0 && u < w && q < d && solid.every(s => u <= s.u0 - R || u >= s.u1 + R || q <= s.v0 - R || q >= s.v1 + R); };
        const seen = new Set<number>(), stairs = v.rooms.find(r => r.kind === 'corridor')!, start = [Math.round(((stairs.u0 + stairs.u1) / 2) / G), Math.round(((stairs.v0 + stairs.v1) / 2) / G)], todo = [start];
        seen.add(start[0] + start[1] * nu);
        while (todo.length) { const [i, j] = todo.pop()!; for (const [a, b] of [[i + 1, j], [i - 1, j], [i, j + 1], [i, j - 1]]) if (a >= 0 && b >= 0 && a < nu && b < nv && !seen.has(a + b * nu) && free(a, b)) { seen.add(a + b * nu); todo.push([a, b]); } }
        const at = [...seen].map(k => [(k % nu) * G, Math.floor(k / nu) * G]);
        for (const r of v.rooms.filter(q => ['office', 'manager', 'meeting'].includes(q.kind))) { checked++; if (!at.some(([u, q]) => u > r.u0 && u < r.u1 && q > r.v0 && q < r.v1)) bad.push(`${c.seed}/${l.id} floor ${v.n} ${r.kind} ${(r.u1 - r.u0).toFixed(1)}x${(r.v1 - r.v0).toFixed(1)}`); }
        // The ways through between suites are clear too.
        for (const o of v.openings.filter(q => !q.type && q.along === 'v' && v.rooms.some(r => r.kind === 'office' && clearance(q, 0.3).u1 > r.u0 && Math.abs(q.u - r.u0) < 0.1))) if (!at.some(([u, q]) => Math.abs(u - o.u) < 0.2 && Math.abs(q - o.v) < o.w / 2)) bad.push(`${c.seed}/${l.id} floor ${v.n} way through blocked`);
      }
    }
    expect(checked).toBeGreaterThan(100);
    expect(bad.slice(0, 20)).toEqual([]);
  });
});
