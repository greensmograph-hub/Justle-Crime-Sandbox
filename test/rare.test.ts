import { describe, expect, it } from 'vitest';
import { BIZ, FURN, ITEMS, PRODUCTS, RARE, SIDE, SMUGGLING } from '../src/sim/data';
import { RARE_TRADE, buyRare, rareBuyers, rareCost, rareLot, rareOn, rareRoom, rareShut, sellRare } from '../src/sim/rare';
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
  it('sells one crate a ship, to somebody who was introduced', () => {
    const s = new Sim(3); s.state.dirty = 20000; expect(buyRare(s, AT).ok).toBe(false);
    s.state.x.hall.vouched = true; const k = rareOn(s.state.day), cost = rareCost(s);
    expect(buyRare(s, AT).ok).toBe(true); expect(s.state.dirty).toBe(20000 - cost); expect(s.carrying(k)).toBe(ITEMS[k].crate); expect(buyRare(s, AT).ok).toBe(false);
    s.state.day += RARE_TRADE.every; expect(rareShut(s)).toBe(''); expect(rareOn(s.state.day)).not.toBe(k);
  });
  it('pays well, and no one shop takes the whole crate', () => {
    for (let day = 1; day <= 7; day += RARE_TRADE.every) {
      const s = known(5); s.state.day = day; const k = rareOn(day), cost = rareCost(s), n = rareLot(s); buyRare(s, AT);
      const [a, b] = rareBuyers(s, k, AT), had = s.state.dirty;
      s.state.people[a.owner].rel = -1; expect(sellRare(s, a, k).ok).toBe(false);
      for (const shop of [a, b]) { s.state.people[shop.owner].rel = 30; expect(sellRare(s, shop, k).ok, sellRare(s, shop, k).text).toBe(true); expect(rareRoom(s, shop, k)).toBe(0); expect(sellRare(s, shop, k).ok).toBe(false); }
      expect(s.carrying(k)).toBe(n - 2 * Math.ceil(n * RARE_TRADE.share)); expect(s.state.dirty - had).toBeGreaterThan(cost * 1.3);
    }
  });
});
