import { describe, expect, it } from 'vitest';
import { DEFAULTS } from '../src/sim/options';
import { cornersToWin, Sim } from '../src/sim/sim';
import { generateCity } from '../src/world/city';

const SIZES = [5, 7, 9], SEEDS = Array.from({ length: 30 }, (_, i) => i * 7919 + 1);

describe('new game options', () => {
  it.each(SIZES)('builds a whole city %i blocks across', size => {
    for (const seed of SEEDS) {
      const c = generateCity(seed, size), seen = new Set([0]), todo = [0];
      while (todo.length) for (const n of c.corners[todo.pop()!].adj) if (!seen.has(n)) { seen.add(n); todo.push(n); }
      expect(c.corners.length).toBe((size + 1) ** 2);
      expect(seen.size).toBe(c.corners.length);
      for (const k of ['bar', 'garden', 'corner', 'bank', 'home', 'garage', 'jewelry', 'render'] as const) expect(c.lots.some(l => l.biz === k), `${seed} ${k}`).toBe(true);
      const s = new Sim(seed, { size });
      for (const g of [1, 2]) expect(s.state.biz.filter(b => b.faction === g).length, `${seed} gang ${g}`).toBe(5);
    }
  });
  it('starts you with what you chose, and keeps it through a save', () => {
    const s = new Sim(3, { size: 5, cash: 5000, bank: 10000, rivals: 2, day: 300, win: 0.75 });
    expect([s.state.dirty, s.state.bank, s.state.hostility[1]]).toEqual([5000, 10000, 40]);
    expect(s.state.biz.filter(b => b.faction === 1).length).toBe(8);
    expect(s.goals.at(-1)!.hint).toBe('Hold 27 corners.');
    s.tick(300); expect(s.now()).toBeCloseTo(24 + 9 + 24, 0);
    const again = new Sim(JSON.parse(JSON.stringify(s.snapshot())));
    expect(again.city.corners.filter(c => !c.roads).length).toBe(36);
    expect(again.options).toEqual(s.options);
  });
  it('loads a save made before there were choices', () => {
    const state = JSON.parse(JSON.stringify(new Sim(9, { country: false }).snapshot()));
    delete state.options;
    const s = new Sim(state);
    expect(s.options).toEqual(DEFAULTS);
    expect(s.goals.at(-1)!.hint).toBe('Hold 32 corners.');
    expect(s.goals[7].text).toBe('Control 10 corners');
  });
  it('police settings change how much a crime draws', () => {
    const heat = ([0, 1, 2] as const).map(police => { const s = new Sim(2, { police }); s.crime(0, 10); return s.state.heat[0]; });
    expect(heat).toEqual([6, 10, 15]);
  });
  it.each(SIZES)('can be won at size %i, even for three quarters of it', size => {
    for (const seed of SEEDS) {
      const s = new Sim(seed, { size });
      for (const b of s.state.biz) if (s.kind(b) !== 'bank' && s.kind(b) !== 'home') { b.status = 'owned'; b.faction = 0; }
      for (let k = 0; k < 8; k++) (s as unknown as { spreadInfluence(): void }).spreadInfluence();
      expect(s.corners(0), `${seed}: ${s.corners(0)} held with every shop`).toBeGreaterThanOrEqual(cornersToWin(s.city.corners.filter(c => !c.roads).length, 0.75));
    }
  });
});
