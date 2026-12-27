import { describe, expect, it } from 'vitest';
import { poachRisk, poached } from '../src/game/poach';
import { mindOf } from '../src/sim/bosses';
import { fillExtras } from '../src/sim/features';
import { POACH, allowed, buyPass, caughtOut, carry, hush, payCut, talkOdds, tieTo, toggleCut, turfOf, waiting } from '../src/sim/poach';
import { outfitOf } from '../src/sim/rivals';
import { Sim } from '../src/sim/sim';
import { SIDEWALK } from '../src/world/city';
import { put, street } from './street';

function set(temper: 'hothead' | 'greedy' | 'careful' | 'proud' = 'proud', day = 10) {
  const s = new Sim(7); s.state.day = day; outfitOf(s, 1).temper = temper; s.state.hostility[1] = 0; s.state.dirty = 5000;
  return s;
}
const next = (s: Sim) => { s.state.day++; return caughtOut(s, 1, true); };
const buyer = (s: Sim) => s.state.people.find(p => p.job === 'street' && tieTo(s, p, 1) === null)!;

describe('selling on a gang\'s corner', () => {
  it('builds up a step a day, and the boss remembers it', () => {
    const s = set();
    expect(caughtOut(s, 1, true)!.what).toBe('warned');
    expect(caughtOut(s, 1, true)).toBeNull();
    expect(next(s)!.what).toBe('demand');
    expect(next(s)!.what).toBe('violent');
    expect(s.state.hostility[1]).toBeGreaterThanOrEqual(70);
    expect(mindOf(s, 1).deeds.find(d => d.is === 'poached')!.n).toBe(-24);
  });
  it('goes by the boss\'s temper, and never past a warning in the first days', () => {
    const hot = set('hothead'); caughtOut(hot, 1, true); expect(next(hot)!.what).toBe('violent');
    const calm = set('careful'); caughtOut(calm, 1, true); expect(next(calm)!.what).toBe('demand');
    const young = set('hothead', 1); for (let i = 0; i < 3; i++) { expect(caughtOut(young, 1, true)!.what).toBe('warned'); young.state.day++; }
  });
  it('is let be with a pass or a cut', () => {
    const s = set(); expect(buyPass(s, 1).ok).toBe(true); expect(allowed(s, 1)).toBe(true); expect(caughtOut(s, 1, true)).toBeNull();
    s.state.day += POACH.days; expect(allowed(s, 1)).toBe(false);
    expect(toggleCut(s, 1).ok).toBe(true); const had = s.state.dirty; expect(payCut(s, 1, 100)).toBe(25); expect(s.state.dirty).toBe(had - 25);
  });
  it('depends on who the buyer is to you', () => {
    const s = set(), p = buyer(s), cold = talkOdds(s, p, 1); p.rel = 20; expect(talkOdds(s, p, 1)).toBeLessThan(cold); p.rel = -10; expect(talkOdds(s, p, 1)).toBeGreaterThan(cold);
  });
  it('reaches the gang later, unless the buyer is paid or won over', () => {
    for (const way of ['nothing', 'paid', 'won'] as const) {
      const s = set(), p = buyer(s); carry(s, p, 1, 2); expect(waiting(s, p)).toBeTruthy();
      if (way === 'paid') expect(hush(s, p).ok).toBe(true);
      if (way === 'won') p.rel += 6;
      for (let i = 0; i < 4; i++) s.advance(1);
      expect(turfOf(s, 1).level).toBe(way === 'nothing' ? 1 : 0);
    }
  });
  it('loads into an old save', () => {
    const s = set(); delete (s.state.x as { poach?: unknown }).poach; fillExtras(s.state);
    expect(turfOf(s, 1).level).toBe(0);
  });
});

describe('who sees it', () => {
  const g = street(7920), b = g.city.blocks.find(q => q.x1 - q.x0 > 60)!, z = b.z0 + SIDEWALK / 2, x = b.x0 + 14;
  it('is one of theirs in view, and nobody on an ordinary corner', () => {
    g.sim.state.day = 10; put(g, x, 0.15, z);
    const c = g.corner().id, v = g.sim.state.influence[c], p = buyer(g.sim), a = g.crowd.make('civ', x + 1.2, z, p);
    v.fill(0); expect(poachRisk(g, a, p)).toBeNull();
    v[1] = 8; expect(poachRisk(g, a, p)!.seen).toEqual([]);
    g.crowd.goon(x + 5, z, 1, -1);
    const risk = poachRisk(g, a, p)!; expect(risk.chance).toBe(1);
    poached(g, p, 'baggies', 20, risk); expect(turfOf(g.sim, 1).level).toBe(1);
  });
});
