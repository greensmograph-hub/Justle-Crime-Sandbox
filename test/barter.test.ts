import { describe, expect, it } from 'vitest';
import { BARTER, askDemand, blank, crates, cutWorth, canDeliver, deliver, duesWith, enough, grace, handover, most, owedTo, goodWorth, lean, propose, shopWorth, shortOf, snag, tableOf, theirShop, theirTips, verdict, weigh, yourShops, yourTips } from '../src/sim/barter';
import { GANGS, RIVALS } from '../src/sim/data';
import { askTalk, atPeace, dealWith, learnLair, outfitOf, shopsOf, startWar, terms, type Deal, type Temper } from '../src/sim/rivals';
import { Sim, type State } from '../src/sim/sim';

/** At the table with the first gang, with cash and a boss of this temper. */
function sit(temper: Temper = 'careful', dirty = 20000): Sim { const s = new Sim(1), o = outfitOf(s, 1); o.temper = temper; s.state.hostility[1] = 30; s.state.gangCash[1] = 5000; s.state.dirty = dirty; expect(askTalk(s, 1).ok).toBe(true); const t = s.state.x.rivals.talk!; t.at = s.now(); t.met = true; return s; }
const want = (s: Sim, kind: Deal | null) => { const t = tableOf(s, 1); t.offer = blank(); if (kind) t.offer.deals = [{ kind, against: 0 }]; return t; };

/** A deal is final, so another one takes another sit-down. */
function again(s: Sim) { expect(askTalk(s, 1).ok).toBe(true); const t = s.state.x.rivals.talk!; t.at = s.now(); t.met = true; }

describe('what is on the table', () => {
  it('starts with what the boss would want, and is not only cash', () => {
    for (const temper of ['hothead', 'careful', 'proud'] as Temper[]) { const s = sit(temper), t = tableOf(s, 1), { give, deals } = t.offer; expect(deals).toHaveLength(1); expect(give.cash).toBeLessThan(weigh(s, 1, t.offer).need * 0.7); expect(give.cut + give.shops.length + give.tips.length + Object.keys(give.goods).length).toBeGreaterThan(0); expect(enough(weigh(s, 1, t.offer))).toBe(true); expect(propose(s, 1).ok, temper).toBe(true); }
    const g = sit('greedy'), t = tableOf(g, 1); expect(t.offer.give.cut).toBe(0); expect(t.offer.give.cash).toBeGreaterThan(200);
  });
  it('is the same table after a save', () => { const s = sit(), t = tableOf(s, 1); t.offer.give.cash = 123; const again = new Sim(JSON.parse(JSON.stringify(s.snapshot())) as State); expect(tableOf(again, 1).offer.give.cash).toBe(123); });
  it('asks for goods they are short of, when the player has them', () => { const s = sit('hothead'), k = shortOf(s, 1)[0]; s.state.bag[k] = 20; expect(tableOf(s, 1).offer.give.goods[k]).toBeGreaterThan(0); expect(goodWorth(s, 1, k)).toBeGreaterThan(0); });
});
describe('an even trade', () => {
  it('takes cash for half of a deal at most, unless they are greedy', () => {
    const s = sit('careful'), t = want(s, 'peace'), { need } = weigh(s, 1, t.offer); t.offer.give.cash = Math.ceil(need); expect(weigh(s, 1, t.offer).wasted).toBeGreaterThan(0); expect(enough(weigh(s, 1, t.offer))).toBe(false); expect(propose(s, 1).ok).toBe(false);
    const g = sit('greedy'), u = want(g, 'peace'); u.offer.give.cash = Math.ceil(weigh(g, 1, u.offer).need); expect(propose(g, 1).ok).toBe(true); expect(atPeace(g, 1)).toBe(true);
  });
  it('depends on how the two sides stand', () => {
    const s = sit(), calm = lean(s, 1); s.state.hostility[1] = 90; expect(lean(s, 1)).toBeGreaterThan(calm); const angry = lean(s, 1); s.state.x.rivals.word = 100; expect(lean(s, 1)).toBeLessThan(angry);
    s.state.hostility[1] = 0; const t = want(s, null); t.offer.take.cash = 1000; t.offer.give.cash = 850; expect(lean(s, 1)).toBeLessThan(0.86); expect(enough(weigh(s, 1, t.offer))).toBe(true);
  });
  it('makes a gang that is losing pay for peace', () => { const s = sit('hothead'), o = outfitOf(s, 1); startWar(s, 1, 'War'); o.score = 90; const was = s.state.dirty, t = want(s, 'peace'); expect(askDemand(s, 1).ok).toBe(true); expect(t.offer.take.cash || tableOf(s, 1).offer.take.cash).toBeGreaterThan(0); expect(propose(s, 1).ok).toBe(true); expect(s.state.dirty).toBeGreaterThan(was); expect(o.war).toBe(0); });
  it('talks only peace in a war', () => { const s = sit(); startWar(s, 1, 'War'); const t = want(s, null); t.offer.give.cash = 100; expect(snag(s, 1, t.offer)).not.toBe(''); });
  it('makes them less angry when it is more than fair, or a gift', () => { const s = sit(); s.state.hostility[1] = 60; want(s, null).offer.give.cash = 1000; expect(verdict(weigh(s, 1, tableOf(s, 1).offer))).toBe('More than fair'); expect(propose(s, 1).ok).toBe(true); expect(s.state.hostility[1]).toBeLessThan(25); });
  it('ends when the boss has heard enough bad offers', () => { const s = sit('proud'); let n = 0; while (s.state.x.rivals.talk && n++ < 9) { const t = want(s, 'turf'); t.offer.give.cash = 10; expect(propose(s, 1).ok).toBe(false); } expect(n).toBe(2); expect(s.state.x.rivals.talk).toBeNull(); expect(s.state.hostility[1]).toBeGreaterThan(30); });
});
describe('what can be traded', () => {
  it('goods, both ways', () => {
    const s = sit(), c = crates(s, 1)[0], t = want(s, null); s.state.bag.weed = 40; t.offer.take.goods[c.item] = c.n; t.offer.give.goods.weed = 40; t.offer.give.cash = 2000; expect(propose(s, 1).ok).toBe(true); expect(s.state.bag.weed).toBe(40); expect(owedTo(s, 1)!.goods.weed).toBe(40);
    const n = s.state.crates.length; s.advance(3); expect(s.state.crates.length).toBe(n + 1); expect(s.state.crates.at(-1)).toMatchObject(c);
  });
  it('shops, without breaking the deals between them', () => {
    const s = sit(), t = want(s, 'turf'); while (shopsOf(s, 1).length < 4) { const b = s.state.biz.find(q => q.faction === -1 && q.status === 'free' && q.owner >= 0)!; b.faction = 1; b.status = 'gang'; } s.state.dirty = 90000;
    const b = theirShop(s, 1)!; t.offer.take.shops = [b.lot]; askDemand(s, 1); expect(propose(s, 1).ok).toBe(true); expect(b.faction).toBe(0); expect(b.status).toBe('front'); expect(dealWith(s, 1, 'turf')).toBeDefined(); expect(outfitOf(s, 1).war).toBe(0);
    again(s);
    const mine = yourShops(s)[0], u = want(s, null); expect(shopWorth(s, mine, true)).toBeGreaterThan(0); u.offer.give.shops = [mine.lot]; expect(propose(s, 1).ok).toBe(true); expect(mine.faction).toBe(1); expect(yourShops(s)).not.toContain(mine);
  });
  it('where another gang sleeps, once', () => {
    const s = sit(); expect(yourTips(s, 1)).toEqual([]); learnLair(s, 2); expect(yourTips(s, 1)).toEqual([2]); want(s, null).offer.give.tips = [2]; expect(propose(s, 1).ok).toBe(true); expect(yourTips(s, 1)).toEqual([]);
    again(s); s.state.x.rivals.feuds['1-3'] = s.state.day; expect(theirTips(s, 1)).toContain(3); const t = want(s, null); t.offer.take.tips = [3]; t.offer.give.cash = 600; expect(propose(s, 1).ok).toBe(true); expect(outfitOf(s, 3).found).toBe(true);
  });
  it('a cut every day, which has to be paid', () => {
    const s = sit(), t = want(s, 'turf'); t.offer.give.cut = Math.ceil(weigh(s, 1, t.offer).need / cutWorth(1)); const n = t.offer.give.cut; expect(propose(s, 1).ok).toBe(true); expect(duesWith(s, 1)).toHaveLength(1);
    const cash = s.state.gangCash[1]; s.state.dirty = 5000; s.advance(24); expect(s.state.dirty).toBeLessThanOrEqual(5000 - n + s.state.biz.length * 500); expect(cash).toBeGreaterThan(0);
    s.state.dirty = 0; s.advance(24); expect(duesWith(s, 1)).toHaveLength(0); expect(dealWith(s, 1, 'turf')).toBeUndefined(); expect(s.state.x.rivals.word).toBeLessThan(RIVALS.word);
  });
  it('nothing the player does not have', () => {
    const s = sit('careful', 100), t = want(s, 'turf'); for (const f of [() => { t.offer.give.cash = 500; }, () => { t.offer.give.goods.weed = 500; }, () => { t.offer.give.shops = [s.city.home]; }, () => { t.offer.give.tips = [2]; }, () => { t.offer.take.cash = 1e6; }, () => { t.offer.take.cash = 100; t.offer.give.cut = 50; }]) { t.offer = { ...blank(), deals: [{ kind: 'turf', against: 0 }] }; f(); expect(snag(s, 1, t.offer)).not.toBe(''); expect(propose(s, 1).ok).toBe(false); }
    expect(t.patience).toBe(BARTER.patience.careful);
  });
});
describe('goods promised at the table', () => {
  /** Shakes hands on twenty of something they are short of, against cash for the player. */
  function promise(hostility = 30) { const s = sit(), k = shortOf(s, 1)[0], t = want(s, null); s.state.hostility[1] = hostility; const n = most(s, 1, k); t.offer.give.goods[k] = n; t.offer.take.cash = 25; expect(propose(s, 1).text).toContain('within 2 days'); return { s, k, n, d: owedTo(s, 1)! }; }
  const wait = (s: Sim, until: number) => { for (let i = 0; i < 200 && s.now() < until; i++) s.advance(1); };
  it('are brought later, in as many trips as it takes', () => {
    const { s, k, n, d } = promise(), word = s.state.x.rivals.word; expect(d.lot).toBe(handover(s, 1)); expect(canDeliver(s, 1)).toBe(false); expect(deliver(s, 1).ok).toBe(false);
    s.state.bag[k] = 2; expect(deliver(s, 1).text).toContain('Still to come'); expect(owedTo(s, 1)!.goods[k]).toBe(n - 2); s.state.hand = { item: k, furn: null, n: n + 8 }; expect(deliver(s, 1).ok).toBe(true); expect(owedTo(s, 1)).toBeUndefined(); expect(s.carrying(k)).toBe(10); expect(s.state.x.rivals.word).toBeGreaterThan(word);
  });
  it('can not be promised twice, or past a crate, or with a worthless word', () => {
    const { s, k } = promise(), t = want(s, null); t.offer.give.goods[k] = 1; expect(snag(s, 1, t.offer)).toContain('already owe'); const q = sit(), j = shortOf(q, 1)[0]; expect(most(q, 1, j)).toBeGreaterThan(0); q.state.x.rivals.word = 0; expect(most(q, 1, j)).toBe(0);
  });
  it('are waited for longer by somebody on good terms', () => { const s = sit(); s.state.hostility[1] = 20; const good = grace(s, 1); s.state.hostility[1] = 45; const poor = grace(s, 1); s.state.hostility[1] = 80; expect(good).toBeGreaterThan(poor); expect(poor).toBeGreaterThan(0); expect(grace(s, 1)).toBe(0); });
  it('cost the player, if they never come', () => {
    const { s, d } = promise(), word = s.state.x.rivals.word; wait(s, d.due + 1); expect(owedTo(s, 1)).toBeDefined(); expect(d.warned).toBe(true); expect(s.state.x.rivals.word).toBeGreaterThanOrEqual(word);
    const hostility = s.state.hostility[1]; wait(s, d.by + 1); expect(owedTo(s, 1)).toBeUndefined(); expect(s.state.x.rivals.word).toBeLessThan(word); expect(s.state.hostility[1]).toBeGreaterThan(hostility);
  });
  it('are war when a deal hung on them', () => { const s = sit(), k = shortOf(s, 1)[0]; want(s, 'turf'); s.state.dirty = 50000; askDemand(s, 1); tableOf(s, 1).offer.give.goods[k] = most(s, 1, k); expect(propose(s, 1).ok).toBe(true); wait(s, owedTo(s, 1)!.by + 1); expect(outfitOf(s, 1).war).toBeGreaterThan(0); });
  it('survive saving', () => { const { s, d } = promise(); expect(owedTo(new Sim(JSON.parse(JSON.stringify(s.snapshot())) as State), 1)).toEqual(d); });
});
it('gives every gang a price for every deal it would make', () => { const s = new Sim(3); for (const g of GANGS) for (const q of terms(s, g)) expect(Number.isFinite(q.price)).toBe(true); });
