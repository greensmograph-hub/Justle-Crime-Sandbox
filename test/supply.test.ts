import { describe, expect, it } from 'vitest';
import { Sim } from '../src/sim/sim';
import { BIZ, ITEMS, SUPPLY, type Item } from '../src/sim/data';

const econ = (s: Sim) => { s.state.day++; (s as unknown as { economy(): void }).economy(); };
const maker = (s: Sim, k: Item) => s.state.biz.find(b => b.faction === -1 && b.status === 'free' && s.uses(b).includes(k))!;
const at = { x: 0, y: 0, z: 0 };

describe('shops that make things', () => {
  it('leaves a spare to buy most days, and what is spare changes', () => {
    let days = 0, none = 0; const seen: Record<string, Set<number>> = {};
    for (const seed of [1, 4, 9]) {
      const s = new Sim(seed);
      for (let d = 0; d < 40; d++) { econ(s); for (const b of s.state.biz) if (b.status !== 'shut') for (const k of s.uses(b)) { days++; const n = s.spare(b, k); if (!n) none++; (seen[`${seed} ${b.lot} ${k}`] ??= new Set()).add(n); } }
    }
    console.log('nothing to spare', (none / days).toFixed(2), 'shop-days', days);
    expect(none / days).toBeGreaterThan(0.002); expect(none / days).toBeLessThan(0.45);
    expect(Object.values(seen).filter(v => v.size > 3).length / Object.keys(seen).length).toBeGreaterThan(0.9);
  });

  it('keeps some back, and buys what it is short of at list price', () => {
    const s = new Sim(4), b = maker(s, 'stones'), owner = s.state.people[b.owner]; owner.rel = 60; s.state.dirty = 5000;
    b.stock.stones = Math.ceil(s.shelfMax(b, 'stones') * SUPPLY.keep); expect(s.spare(b, 'stones')).toBe(0); expect(s.buyGoods(b, 'stones', 4, at).ok).toBe(false);
    b.stock.stones = 2; b.demand.stones = 14; s.state.hand = { item: 'stones', furn: null, n: 10 };
    expect(s.price(b, 'stones')).toBe(ITEMS.stones.price); expect(s.sell(b, 'stones').ok).toBe(true); expect(b.stock.stones).toBe(12); expect(b.demand.stones).toBe(4);
  });

  it('leaves plain shops and the player\'s own as they were', () => {
    const s = new Sim(4), corner = s.state.biz.find(b => s.kind(b) === 'corner')!; expect(s.uses(corner)).toEqual([]);
    const b = maker(s, 'stones'); b.faction = 0; expect(s.uses(b)).toEqual([]); b.stock.stones = 3; expect(s.spare(b, 'stones')).toBe(3);
    for (const spec of Object.values(BIZ)) for (const k of spec.uses ?? []) { expect(spec.sells).toContain(k); expect(spec.buys[k]).toBeUndefined(); }
  });
});
