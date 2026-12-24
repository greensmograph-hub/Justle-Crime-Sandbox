import { describe, expect, it } from 'vitest';
import { BIZ, type Item } from '../src/sim/data';
import { Sim, type Biz, type State } from '../src/sim/sim';
import { LEGACY, TROPHIES } from '../src/sim/story';
import { TIED, appetite, askTied, canRenew, chance, couldTie, daysLeft, goBetween, isTied, tiedBlock, tiedCost, tiedLots } from '../src/sim/tied';

/** Shops that would deal, with owners who like the player, and money to spend. */
function friendly(seed: number, rel = 60) {
  const s = new Sim(seed); s.state.dirty = 50000; const all = s.state.biz.filter(b => b.faction === -1 && b.status === 'free' && b.owner >= 0); for (const b of all) s.state.people[b.owner].rel = rel;
  return { s, shops: all.filter(b => couldTie(s, b)) };
}
const boss = (s: Sim, b: Biz) => s.state.people[b.owner];
/** Asks until they agree. */
function tie(s: Sim, b: Biz) { for (let i = 0; i < 40 && !isTied(s, b.lot); i++) { if (!askTied(s, b.lot, boss(s, b)).ok) s.state.day += TIED.rest; } expect(isTied(s, b.lot)).toBe(true); }

describe('exclusive deals', () => {
  it('want trust and money, and are not always agreed to', () => {
    const { s, shops } = friendly(3), b = shops[0], p = boss(s, b); p.rel = s.trustFor('deal', p); expect(tiedBlock(s, b.lot, p)).toContain('trust'); expect(askTied(s, b.lot, p).ok).toBe(false);
    p.rel = s.trustFor('deal', p) + TIED.trust; const low = chance(s, b.lot, p); p.rel += 10; expect(chance(s, b.lot, p)).toBeGreaterThan(low); s.state.dirty = 10; expect(askTied(s, b.lot, p).text).toContain('up front');
    let yes = 0, all = 0; for (let seed = 1; seed < 8; seed++) { const f = friendly(seed, 0); for (const q of f.s.state.biz.filter(o => o.faction === -1 && o.status === 'free' && o.owner >= 0).slice(0, 30)) { const o = boss(f.s, q); o.rel = f.s.trustFor('deal', o) + TIED.trust; if (!couldTie(f.s, q)) continue; const cash = f.s.state.dirty, r = askTied(f.s, q.lot, o); all++; if (r.ok) yes++; else { expect(f.s.state.dirty).toBe(cash); expect(tiedBlock(f.s, q.lot, o)).toMatch(/said no|Needs/); } } }
    expect(all).toBeGreaterThan(60); expect(yes / all).toBeGreaterThan(0.25); expect(yes / all).toBeLessThan(0.75);
  });
  it('make a shop want more and pay more, and run out', () => {
    const { s, shops } = friendly(4), b = shops[0], k = Object.keys(BIZ[s.kind(b)].buys)[0] as Item, was = s.price(b, k); tie(s, b); expect(s.price(b, k)).toBeGreaterThan(was); expect(appetite(s, b.lot)).toBe(TIED.wants); expect(daysLeft(s, b.lot)).toBe(TIED.days); expect(canRenew(s, b.lot)).toBe(false);
    s.advance(24 * 5); expect(b.demand[k]!).toBeGreaterThan(BIZ[s.kind(b)].buys[k]!); s.feed.length = 0; boss(s, b).rel = 60; s.advance(24 * (TIED.days - 5) - 6); expect(isTied(s, b.lot)).toBe(true); expect(canRenew(s, b.lot)).toBe(true); expect(s.feed.some(f => f.text.includes('one more day'))).toBe(true);
    s.advance(8); expect(isTied(s, b.lot)).toBe(false); expect(s.state.x.tied.until[b.lot]).toBeUndefined(); expect(s.feed.some(f => f.text.includes('is over'))).toBe(true); s.advance(24); expect(b.demand[k]!).toBeLessThanOrEqual(BIZ[s.kind(b)].buys[k]!);
  });
  it('are cheaper with a friend of theirs on the crew', () => {
    const { s, shops } = friendly(5), b = shops[0], p = boss(s, b), cost = tiedCost(s, b.lot, p), odds = chance(s, b.lot, p), q = s.state.people.find(o => o.job === 'street' && !o.crew)!; p.rel = 12; const before = chance(s, b.lot, p); q.crew = 'idle'; expect(goBetween(s, p)).toBeUndefined(); p.links.push({ id: q.id, good: true });
    expect(goBetween(s, p)).toBe(q); expect(tiedCost(s, b.lot, p)).toBeLessThan(cost * 0.75); expect(chance(s, b.lot, p)).toBeGreaterThan(before); expect(odds).toBeLessThanOrEqual(TIED.most);
  });
  it('end when the owner has had enough, or the shop is not theirs any more', () => {
    const { s, shops } = friendly(6); for (const b of shops.slice(0, 3)) tie(s, b); expect(tiedLots(s).length).toBe(3); boss(s, shops[0]).rel = -20; shops[1].status = 'gang'; shops[1].faction = 1; s.signOver(shops[2], 'owned'); s.advance(1.1); expect(tiedLots(s).length).toBe(0);
  });
  it('keep gangs out', () => {
    const taken = (deals: boolean) => { const { s, shops } = friendly(7); for (let d = 0; d < 25; d++) { for (const b of shops) if (b.faction === -1) { boss(s, b).rel = 12; b.till = 900; if (deals) s.state.x.tied.until[b.lot] = 1e6; } s.state.gangCash[1] = s.state.gangCash[2] = 1e5; s.advance(24); } return shops.filter(b => b.status === 'gang').length; };
    expect(taken(false)).toBeGreaterThan(0); expect(taken(true)).toBe(0);
  });
  it('can tie a hotel after a couple of orders, which is a legacy goal, and nine at once win a trophy', () => {
    const { s, shops } = friendly(8), h = s.state.x.missions.hotels[0], p = s.state.people[h.who], goal = LEGACY.find(g => g.id === 'tied')!; p.rel = 60; expect(tiedBlock(s, h.lot, p)).toContain('orders'); h.deal = { item: 'topshelf', n: 10, got: 0, due: s.now() + 999, filled: 2, missed: 0, runners: false };
    expect(goal.have(s)).toBe(0); for (let i = 0; i < 40 && !isTied(s, h.lot); i++) if (!askTied(s, h.lot, p).ok) s.state.day += TIED.rest; expect(isTied(s, h.lot)).toBe(true); expect(goal.have(s)).toBe(1);
    s.state.dirty = 1e6; for (const b of shops.slice(0, 7)) s.state.x.tied.until[b.lot] = 1e6; expect(TROPHIES.beertap.won(s)).toBe(false); tie(s, shops[8]); expect(TROPHIES.beertap.won(s)).toBe(true);
  });
  it('are new to an old save', () => { const { s } = friendly(9), old = JSON.parse(JSON.stringify(s.snapshot())) as State; delete (old.x as Partial<State['x']>).tied; const t = new Sim(old); expect(tiedLots(t)).toEqual([]); t.advance(30); });
});
