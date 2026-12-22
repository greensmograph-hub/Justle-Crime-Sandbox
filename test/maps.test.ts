import { describe, expect, it } from 'vitest';
import { cornersToWin, Sim, turf } from '../src/sim/sim';
import { generateCity, offCut, type City, type Strip } from '../src/world/city';
import { MAPS, type MapKind } from '../src/world/terrain';

const SHAPED = (Object.keys(MAPS) as MapKind[]).filter(m => m !== 'classic');
const SIZES = [5, 7, 9], SEEDS = Array.from({ length: 30 }, (_, i) => i * 7919 + 1);
const over = (list: Strip[], x: number, z: number) => list.some(s => x > s.x0 && x < s.x1 && z > s.z0 && z < s.z1);
/** Corners with a road, all reachable from one another. */
function joined(c: City) {
  const used = c.corners.filter(k => k.adj.length), seen = new Set([used[0].id]), todo = [used[0].id];
  while (todo.length) for (const n of c.corners[todo.pop()!].adj) if (!seen.has(n)) { seen.add(n); todo.push(n); }
  return seen.size === used.length;
}

describe.each(SHAPED)('the %s map', map => {
  it.each(SIZES)('is one whole town with everything in it, %i blocks across', size => {
    for (const seed of SEEDS) {
      const c = generateCity(seed, size, map), at = `${map} ${size} ${seed}`;
      expect(joined(c), `${at} is in pieces`).toBe(true);
      for (const k of ['bar', 'garden', 'corner', 'diner', 'print', 'laundry', 'pawn', 'garage', 'bank', 'phones', 'chop', 'streetwear', 'clicks', 'miner', 'render', 'jewelry', 'home'] as const) expect(c.lots.some(l => l.biz === k), `${at} ${k}`).toBe(true);
      const wet = [...c.water, ...c.high];
      for (const l of c.lots) expect(over(wet, (l.x0 + l.x1) / 2, (l.z0 + l.z1) / 2), `${at}: building on water or hill`).toBe(false);
      for (const p of [...c.props, ...c.parked]) expect(over(wet, p.x, p.z), `${at}: something on water or hill at ${p.x.toFixed()}, ${p.z.toFixed()}`).toBe(false);
      for (const [a, b] of c.edges) { const A = c.corners[a], B = c.corners[b]; if (A.i === B.i || A.j === B.j) expect(over(wet, (A.x + B.x) / 2, (A.z + B.z) / 2), `${at}: road under water`).toBe(false); }
      for (const v of c.avenues) expect(['water', 'hill'], at).not.toContain(c.blocks[v.block].kind);
      for (const v of c.avenues) { const b = c.blocks[v.block]; for (const l of c.lots) if (l.block === b.id) expect(Math.abs(offCut(b.cut!, (l.x0 + l.x1) / 2, (l.z0 + l.z1) / 2))).toBeGreaterThan(5); }
      // The station's stairs, and the quay, are on dry land.
      const r = c.rail, p = r.at + 5.7;
      expect(over(wet, r.axis === 'z' ? p : r.station, r.axis === 'z' ? r.station : p), `${at}: station in the water`).toBe(false);
      expect(c.dock.piers, at).toHaveLength(2);
      const s = new Sim(seed, { size, map });
      for (const g of [1, 2]) expect(s.state.biz.filter(q => q.faction === g).length, `${at} gang ${g}`).toBe(5);
    }
  });
  it.each(SIZES)('can be won at size %i, even for three quarters of it', size => {
    for (const seed of SEEDS) {
      const s = new Sim(seed, { size, map });
      for (const b of s.state.biz) if (s.kind(b) !== 'bank' && s.kind(b) !== 'home') { b.status = 'owned'; b.faction = 0; }
      for (let k = 0; k < 8; k++) (s as unknown as { spreadInfluence(): void }).spreadInfluence();
      expect(s.corners(0), `${map} ${seed}: ${s.corners(0)} of ${turf(s.city)}`).toBeGreaterThanOrEqual(cornersToWin(turf(s.city), 0.75));
    }
  });
  it('keeps its map through a save', () => {
    const s = new Sim(4, { map }), again = new Sim(JSON.parse(JSON.stringify(s.snapshot())));
    expect(again.city.map).toBe(map);
    expect([again.city.water, again.city.high, again.city.edges]).toEqual([s.city.water, s.city.high, s.city.edges]);
  });
});

it('gives each map its own kind of land', () => {
  for (const size of SIZES) for (const seed of SEEDS) {
    const count = (map: MapKind, kind: string) => generateCity(seed, size, map).blocks.filter(b => b.kind === kind).length;
    for (const map of ['coast', 'river', 'forks', 'islands'] as const) expect(count(map, 'water'), `${map} ${size} ${seed}`).toBeGreaterThanOrEqual(4);
    for (const map of ['river', 'forks', 'islands'] as const) expect(generateCity(seed, size, map).bridges.length, `${map} ${size} ${seed}`).toBeGreaterThanOrEqual(2);
    expect(count('hills', 'hill'), `hills ${size} ${seed}`).toBeGreaterThanOrEqual(3);
  }
});
