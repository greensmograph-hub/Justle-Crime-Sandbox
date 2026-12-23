import { describe, expect, it } from 'vitest';
import { BIZ, FURN, ITEMS, PRODUCTS, RARE, SIDE, SMUGGLING } from '../src/sim/data';
import { RARE_TRADE, buyRare, rareBuyers, rareCost, rareLeft, rareOn, rareRoom, rareShut, sellRare } from '../src/sim/rare';
import { Sim } from '../src/sim/sim';

const AT = { x: 0, y: 0, z: 0 };
const known = (seed: number) => { const s = new Sim(seed); s.state.x.hall.vouched = true; s.state.dirty = 20000; return s; };

describe('rare imports', () => {
  it('can be had from nobody else', () => {
    const made = [...Object.values(FURN).flatMap(f => Object.keys(f.recipe?.out ?? {})), ...Object.values(BIZ).flatMap(b => [...b.sells, ...Object.keys(b.buys)]), ...Object.values(SIDE).flatMap(v => JSON.stringify(v).match(/[a-z_]+/g)!), ...JSON.stringify(SMUGGLING).match(/[a-z_]+/g)!, ...PRODUCTS];
    for (const k of RARE) expect(made, k).not.toContain(k);
  });
  it('has shops that pay for each in every city', () => {
    for (let i = 0; i < 25; i++) { const s = new Sim(i * 7919 + 1); for (const k of RARE) expect(rareBuyers(s, k, AT).length, `${i} ${k}`).toBe(2); }
  });
  it('sells one crate of each kind a ship brings, to somebody who was introduced', () => {
    const s = new Sim(3); s.state.dirty = 40000; const first = rareOn(s.state.day); expect(buyRare(s, first[0], AT).ok).toBe(false);
    s.state.x.hall.vouched = true;
    for (const k of first) { const had = s.state.dirty, cost = rareCost(s, k); expect(buyRare(s, k, AT).ok, k).toBe(true); expect(s.state.dirty).toBe(had - cost); expect(buyRare(s, k, AT).ok).toBe(false); }
    expect(rareShut(s)).not.toBe(''); s.state.day += RARE_TRADE.every; expect(rareShut(s)).toBe(''); expect(rareLeft(s).length).toBe(RARE_TRADE.kinds);
    for (const k of rareOn(s.state.day)) expect(first).not.toContain(k);
  });
  it('brings every kind round', () => {
    const seen = new Set([0, 1, 2, 3].flatMap(n => rareOn(1 + n * RARE_TRADE.every)));
    expect(seen.size).toBe(RARE.length);
  });
  it('pays well, and no one shop takes the whole crate', () => {
    for (let ship = 0; ship < 3; ship++) for (const k of rareOn(1 + ship * RARE_TRADE.every)) {
      const s = known(5); s.state.day = 1 + ship * RARE_TRADE.every; const cost = rareCost(s, k), n = ITEMS[k].crate; buyRare(s, k, AT);
      const [a, b] = rareBuyers(s, k, AT), had = s.state.dirty;
      s.state.people[a.owner].rel = -1; expect(sellRare(s, a, k).ok).toBe(false);
      for (const shop of [a, b]) { s.state.people[shop.owner].rel = 30; expect(sellRare(s, shop, k).ok, sellRare(s, shop, k).text).toBe(true); expect(rareRoom(s, shop, k)).toBe(0); expect(sellRare(s, shop, k).ok).toBe(false); }
      expect(s.carrying(k), k).toBe(n - 2 * Math.ceil(n * RARE_TRADE.share)); expect(s.state.dirty - had, k).toBeGreaterThan(cost * 1.3);
    }
  });
});
