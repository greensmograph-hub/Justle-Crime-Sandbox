import { describe, expect, it } from 'vitest';
import { BIZ, FURN, ITEMS, PRODUCTS, RARE } from '../src/sim/data';
import { flawChance, threats } from '../src/sim/risks';
import { Sim } from '../src/sim/sim';

const shop = () => { const s = new Sim(3), b = s.state.biz.find(q => s.kind(q) === 'streetwear')!; b.faction = 0; b.status = 'owned'; return { s, b }; };
const put = (s: Sim, lot: number, kind: 'jeanssew' | 'bagsew' | 'stitchlamp') => { const f = { id: 900 + s.state.furn.length, kind, lot, u: 2, v: 2, rot: 0, load: {}, left: 0, done: 0 }; s.state.furn.push(f); return f; };

describe('sewing', () => {
  it('sells every supply somewhere and every product somewhere', () => {
    for (const k of ['jeanssew', 'bagsew'] as const) {
      const r = FURN[k].recipe!;
      for (const need of Object.keys(r.needs)) expect(BIZ.streetwear.sells).toContain(need);
      for (const out of Object.keys(r.out)) { expect(PRODUCTS).toContain(out); expect(Object.values(BIZ).some(b => out in b.buys)).toBe(true); }
    }
    expect(RARE).toEqual(expect.arrayContaining(['designerbag', 'designerglasses']));
    expect(ITEMS.knockoffs.name).toBe('Bootleg t-shirts');
  });
  it('loads, runs and is protected by a stitching lamp', () => {
    const { s, b } = shop(), f = put(s, b.lot, 'jeanssew');
    s.state.bag.thread = 1; s.state.hand = { item: 'rawdenim', furn: null, n: 8 };
    expect(s.load(f).ok).toBe(true); expect(f.left).toBeGreaterThan(0);
    const bare = flawChance(s, f); expect(bare).toBeGreaterThan(0);
    expect(threats(s, b).find(t => t.risk === 'crooked seams')!.covered).toBe(false);
    put(s, b.lot, 'stitchlamp');
    expect(flawChance(s, f)).toBeLessThan(bare);
    expect(threats(s, b).find(t => t.risk === 'crooked seams')!.covered).toBe(true);
  });
  it('gives an older save the new goods at none', () => {
    const s = new Sim(3), old = JSON.parse(JSON.stringify(s.snapshot()));
    old.bag.knockoffs = 7; for (const k of ['denim', 'bags', 'designerbag', 'rawdenim']) delete old.bag[k];
    const back = new Sim(old);
    expect([back.state.bag.knockoffs, back.state.bag.denim, back.state.bag.bags, back.state.bag.designerbag, back.state.bag.rawdenim]).toEqual([7, 0, 0, 0, 0]);
  });
});
