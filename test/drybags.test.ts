import { describe, expect, it } from 'vitest';
import { DRY, ask, buyerOf, dryBuyer, sellDry } from '../src/sim/drybuyer';
import { FURN } from '../src/sim/data';
import { Sim } from '../src/sim/sim';
import { furnish } from '../src/tour/stage';

const bench = (s: Sim) => furnish(s, s.city.home, 'bagger')!;
const at = { x: 0, y: 0, z: 0 };
/** Mornings, one after another, until the pillow stuffer asks, or null. */
const wait = (s: Sim, days: number) => { for (let i = 0; i < days; i++) { s.advance(24); if (dryBuyer(s).offer) return i + 1; } return null; };

describe('dry weed', () => {
  it('is refused loose in the street, without using the person up, and bought bagged', () => {
    const s = new Sim(7), p = s.state.people.find(q => q.job === 'street' && !q.crew)!; p.rel = 0; p.chatDay = 0;
    s.state.bag.shake = 10; for (let i = 0; i < 50; i++) expect(s.sellStreet(p, 'shake').ok).toBe(false);
    expect(s.carrying('shake')).toBe(10); s.state.bag.drybags = 3; expect(s.sellStreet(p, 'drybags').ok).toBe(true);
  });
  it('bags at the table and comes out as dry bags, extras and all', () => {
    const s = new Sim(30), f = bench(s);
    Object.assign(s.state.bag, { weed: 0, baggies: 0, shake: 8 }); expect(s.load(f).ok).toBe(true); (f as { care?: number }).care = 1; s.advance(1.1); expect(s.collect(f, at).ok).toBe(true);
    expect(s.carrying('baggies')).toBe(0); expect(s.carrying('drybags')).toBeGreaterThan(8); expect(s.carrying('shake')).toBe(0);
  });
  it('uses good weed first, and keeps the two apart', () => {
    const s = new Sim(30), f = bench(s);
    Object.assign(s.state.bag, { weed: 8, shake: 8 }); s.load(f); expect(s.carrying('shake')).toBe(8); s.state.bag.weed = 0; s.load(f); expect(s.carrying('shake')).toBe(0);
    s.advance(3); expect(f.done).toBe(2); s.collect(f, at); expect([s.carrying('baggies'), s.carrying('drybags')]).toEqual([FURN.bagger.recipe!.out.baggies, 8]);
  });
  it('waits for a full batch', () => {
    const s = new Sim(30), f = bench(s); Object.assign(s.state.bag, { weed: 0, shake: 5 }); expect(s.load(f).text).toContain('8'); s.advance(3); expect(f.done).toBe(0);
  });
  it('brings the pillow stuffer only to a player sitting on some, now and then', () => {
    const s = new Sim(11); expect(wait(s, 30)).toBeNull(); expect(dryBuyer(s).who).toBe(-1);
    const gaps: number[] = [];
    for (let seed = 1; seed <= 12; seed++) { const g = new Sim(seed); g.state.bag.shake = 24; g.state.day = 10; const n = wait(g, 30); expect(n).not.toBeNull(); gaps.push(n!); }
    const mean = gaps.reduce((a, n) => a + n, 0) / gaps.length; expect(mean).toBeGreaterThan(1); expect(mean).toBeLessThan(6);
  });
  it('takes up to their fill at a poor price, then stays away a while', () => {
    const s = new Sim(5); ask(s); const q = dryBuyer(s).offer!; expect(buyerOf(s)).toBeDefined();
    s.state.bag.shake = 24; const had = s.state.dirty; expect(sellDry(s).ok).toBe(true); expect(s.state.dirty - had).toBe(24 * DRY.each); expect(q.left).toBe(DRY.most - 24);
    s.state.bag.shake = 50; sellDry(s); expect(s.carrying('shake')).toBe(14); expect(dryBuyer(s).offer).toBeNull(); expect(dryBuyer(s).next).toBe(s.state.day + DRY.rest);
  });
  it('goes home if nothing is brought', () => {
    const s = new Sim(5); ask(s); s.advance(24 * (DRY.stands + 1)); expect(dryBuyer(s).offer).toBeNull();
  });
  it('loads a save from before dry bags and pillows', () => {
    const s = new Sim(3), old = JSON.parse(JSON.stringify(s.snapshot()));
    delete old.bag.drybags; for (const b of old.biz) { delete b.store.drybags; delete b.demand.drybags; } for (const m of old.market) delete m.drybags; delete old.x.drybuyer;
    const back = new Sim(old); expect(back.state.bag.drybags).toBe(0); expect(dryBuyer(back).offer).toBeNull(); back.advance(48); expect(Number.isFinite(back.state.dirty)).toBe(true);
  });
});
