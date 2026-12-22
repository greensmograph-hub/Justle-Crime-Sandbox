import { describe, expect, it } from 'vitest';
import { CURB, ROAD_HALF, SIDEWALK, generateCity, groundHeight, lotPoint, offCut, onLot, rectPoly, stationStairs, type City } from '../src/world/city';

const CITIES = Array.from({ length: 40 }, (_, i) => generateCity(i * 7919 + 1));
const each = (f: (c: City) => void) => CITIES.forEach(f);

describe('city variety', () => {
  it('gives every city an avenue, a rail line, a dock and landmarks', () => {
    each(c => {
      expect(c.avenues.length, `${c.seed}`).toBeGreaterThanOrEqual(3);
      expect(c.dock.piers).toHaveLength(2);
      expect(c.rail.columns.length).toBeGreaterThan(40);
      const kinds = c.landmarks.map(l => l.kind);
      for (const k of ['mast', 'crane', 'lighthouse'] as const) expect(kinds).toContain(k);
      expect(new Set(kinds).size).toBeGreaterThanOrEqual(6);
      expect(c.props.filter(p => p.kind === 'payphone').length).toBeGreaterThan(15);
      expect(c.billboards.length).toBeGreaterThan(5);
    });
  });
  it('keeps buildings and street furniture off the avenues', () => {
    each(c => {
      for (const v of c.avenues) {
        const b = c.blocks[v.block], cut = b.cut!;
        for (const l of c.lots) if (l.block === b.id) {
          const o = (l.slant ? c.wedges.find(w => w.lot === l.id)!.poly : rectPoly(l)).map(([x, z]) => offCut(cut, x, z));
          expect(Math.min(...o) > ROAD_HALF + SIDEWALK - 0.01 || Math.max(...o) < -ROAD_HALF - SIDEWALK + 0.01).toBe(true);
        }
        for (const p of c.props) if (p.x > b.x0 && p.x < b.x1 && p.z > b.z0 && p.z < b.z1) expect(Math.abs(offCut(cut, p.x, p.z))).toBeGreaterThan(ROAD_HALF);
        const A = c.corners[v.a], B = c.corners[v.b];
        for (let t = 0; t <= 1; t += 0.05) expect(groundHeight(c, A.x + (B.x - A.x) * t, A.z + (B.z - A.z) * t)).toBe(0);
      }
    });
  });
  it('keeps every front door, the station stairs and flatiron corners clear', () => {
    const bad: string[] = [];
    each(c => {
      const st = stationStairs(c.rail);
      for (const l of c.lots) {
        const p = lotPoint(l, -0.9);
        for (const q of c.props) if (q.kind !== 'cone') if (Math.hypot(q.x - p.x, q.z - p.z) < 0.6) bad.push(`${c.seed} ${q.kind} at door ${l.id}`);
        if (p.x > st.x0 && p.x < st.x1 && p.z > st.z0 && p.z < st.z1) bad.push(`${c.seed} stairs at door ${l.id}`);
        for (const w of c.wedges) if (w.block === l.block) for (const [x, z] of w.poly) if (l.id !== w.lot && onLot(l, x * 0.99 + (w.poly[0][0] + w.poly[1][0] + w.poly[2][0]) / 300, z * 0.99 + (w.poly[0][1] + w.poly[1][1] + w.poly[2][1]) / 300)) bad.push(`${c.seed} flatiron in lot ${l.id}`);
      }
    });
    expect(bad).toEqual([]);
  });
  it('has walkable quays and piers', () => {
    each(c => {
      for (const p of c.dock.piers) expect(groundHeight(c, (p.x0 + p.x1) / 2, (p.z0 + p.z1) / 2)).toBe(CURB);
      expect(c.lots.filter(l => !l.mark && c.blocks[l.block].kind === 'dock')).toHaveLength(8);
      c.lots.forEach((l, i) => expect(l.id).toBe(i)); c.blocks.forEach((b, i) => expect(b.id).toBe(i));
    });
  });
});
