import { describe, expect, it } from 'vitest';
import { BIG, MARKS, SIDEWALK, generateCity, lotFrame, streetShop, type City, type Marked } from '../src/world/city';
import { planOf } from '../src/world/interior';
import { wishes } from '../src/world/variety';
import { BRANDS, brandOf } from '../src/world/brands';
import type { CityType } from '../src/world/types';
import type { MapKind } from '../src/world/terrain';

const TYPES: CityType[] = ['metro', 'border', 'resort', 'mill', 'capital', 'oldport'], MAPS: MapKind[] = ['classic', 'coast', 'river', 'forks', 'islands', 'hills'], SIZES = [5, 7, 9];
const make = (seed: number, size: number, map: MapKind, type: CityType) => generateCity(seed, size, map, true, true, type, null, true);
const ALL: { at: string; c: City; size: number; map: MapKind; type: CityType }[] = [];
TYPES.forEach((type, t) => MAPS.forEach((map, m) => { const size = SIZES[(t + m) % 3]; ALL.push({ at: `${type} ${map} ${size}`, c: make(t * 31 + m * 7 + 1, size, map, type), size, map, type }); }));

describe('a city with variety', () => {
  it('is the same every time, and leaves the plain city alone', () => {
    expect(JSON.stringify(make(5, 7, 'classic', 'metro'))).toBe(JSON.stringify(make(5, 7, 'classic', 'metro')));
    const plain = generateCity(5, 7, 'classic', true, true); expect(plain.life).toBeUndefined(); expect('type' in plain).toBe(false); expect(plain.districts.some(d => d.kind === 'suburb')).toBe(false);
  });
  it('keeps its buildings apart and in reach', () => {
    for (const { at, c } of ALL) {
      expect(c.lots.length, at).toBeLessThan(1000); expect(c.lots.every((l, i) => l.id === i), at).toBe(true);
      const seen = new Set([c.edges[0][0]]), todo = [...seen]; while (todo.length) for (const n of c.corners[todo.pop()!].adj) if (!seen.has(n)) { seen.add(n); todo.push(n); }
      for (const l of c.lots) {
        expect(seen.has(l.corner), `${at} lot ${l.id}`).toBe(true); expect(lotFrame(l).w, `${at} lot ${l.id}`).toBeGreaterThan(3);
        for (const o of c.lots) if (o.id > l.id && o.block === l.block && !o.slant && !l.slant) expect(l.x0 < o.x1 - 0.05 && l.x1 > o.x0 + 0.05 && l.z0 < o.z1 - 0.05 && l.z1 > o.z0 + 0.05, `${at} ${l.id} ${o.id}`).toBe(false);
      }
    }
  });
  it('has suburbs of houses that stand back from the street', () => {
    for (const { at, c } of ALL) {
      expect(c.districts.some(d => d.kind === 'suburb'), at).toBe(true); const homes = c.lots.filter(l => l.yard);
      for (const l of homes) { const b = c.blocks[l.block], gap = l.face ? b.z1 - l.z1 : l.z0 - b.z0; expect(gap, at).toBeCloseTo(l.yard! + SIDEWALK, 1); expect(l.floors, at).toBeLessThan(3); if (!l.biz) expect([...planOf(c, l.id).units.values()].some(u => u.level >= 0), `${at} ${l.id}`).toBe(true); }
    }
    expect(ALL.reduce((n, { c }) => n + c.lots.filter(l => l.yard).length, 0)).toBeGreaterThan(300);
  });
  it('grows skyscrapers, most of all in the biggest cities', () => {
    for (const { at, c, size } of ALL) {
      const top = Math.max(...c.lots.map(l => l.floors)); if (size >= BIG) expect(top, at).toBeGreaterThan(19); if (size === 7) expect(top, at).toBeGreaterThan(12);
      for (const l of c.lots.filter(q => q.crown)) { const p = planOf(c, l.id); expect(p.use, at).toBe('offices'); expect(p.lift, at).toBe(true); for (const id of p.units.keys()) if (id < 80000) expect(id, `${at} ${l.id}`).toBeLessThan(80 * 1000); }
    }
  });
  it('gives every type of city and every map landmarks of its own', () => {
    for (const { at, c, size, map, type } of ALL) {
      const have = c.landmarks.map(l => l.kind), want = wishes(type, map, size); expect(have, at).toContain(want[1].kind); expect(have, at).toContain('canopy'); if (size > 5) for (const k of ['garage', want[3].kind, want[4].kind]) expect(have, `${at} ${k}`).toContain(k);
      for (const m of c.landmarks) if (m.kind in MARKS) { const l = c.lots.find(q => q.mark === m.kind as Marked && q.block === m.block)!; expect(l, at).toBeTruthy(); expect(planOf(c, l.id).levels[0].rooms.length, at).toBeGreaterThan(0); }
    }
    expect(new Set(TYPES.map(t => wishes(t, 'classic', 7).map(w => w.kind).join())).size).toBe(TYPES.length);
  });
  it('sells under many names', () => {
    const seen = new Set<string>();
    for (const { at, c } of ALL) {
      for (const k of ['gas', 'liquor', 'gym', 'tattoo', 'records', 'arcade'] as const) expect(c.lots.some(l => l.biz === k), `${at} ${k}`).toBe(true);
      for (const l of c.lots) { const b = brandOf(l); if (b) { seen.add(b.name); expect(l.name, at).toBe(b.name); expect(b.biz).toBe(l.biz); } if (l.biz === 'gas') expect(streetShop(l), at).toBe(true); }
    }
    expect(seen.size).toBe(Object.keys(BRANDS).length);
  });
  it('gives people and animals plenty to do, on dry land and out of the road', () => {
    for (const { at, c } of ALL) {
      expect(c.life!.spots.length, at).toBeGreaterThan(30); expect(c.life!.animals.length, at).toBeGreaterThan(10); expect(new Set(c.life!.spots.map(s => s.kind)).size, at).toBeGreaterThan(9);
      for (const p of c.props) if (['foodcart', 'hoop', 'grill', 'tent', 'pool', 'stall', 'gazebo', 'cafe'].includes(p.kind)) expect(c.lots.some(l => p.x > l.x0 && p.x < l.x1 && p.z > l.z0 && p.z < l.z1), `${at} ${p.kind}`).toBe(false);
    }
  });
});
