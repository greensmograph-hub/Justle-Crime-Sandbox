import { describe, expect, it } from 'vitest';
import { generateCity, lotFrame, lotPoint } from '../src/world/city';
import { Sim, type State } from '../src/sim/sim';
import { DEPOSIT_CAP, GROW_HOURS } from '../src/sim/data';

const SEEDS = Array.from({ length: 40 }, (_, i) => i * 7919 + 1);

describe('city generation', () => {
  it('is deterministic per seed and differs between seeds', () => {
    expect(JSON.stringify(generateCity(5))).toBe(JSON.stringify(generateCity(5)));
    expect(JSON.stringify(generateCity(5))).not.toBe(JSON.stringify(generateCity(6)));
  });
  it('always yields a connected, playable city', () => {
    for (const seed of SEEDS) {
      const c = generateCity(seed), seen = new Set([0]), todo = [0];
      while (todo.length) for (const n of c.corners[todo.pop()!].adj) if (!seen.has(n)) { seen.add(n); todo.push(n); }
      expect(seen.size).toBe(c.corners.length);
      for (const k of ['bar', 'garden', 'corner', 'diner', 'print', 'laundry', 'pawn', 'garage', 'bank']) expect(c.lots.some(l => l.biz === k), `${seed} ${k}`).toBe(true);
      expect(c.lots.filter(l => l.biz === 'home')).toHaveLength(1);
      for (const l of c.lots) if (!l.mark) { const f = lotFrame(l); expect(f.w).toBeGreaterThan(5); expect(f.d).toBeGreaterThan(5); }
    }
  });
  it('does not overlap buildings', () => {
    for (const seed of SEEDS.slice(0, 10)) {
      const { lots } = generateCity(seed);
      for (const a of lots) for (const b of lots) if (a.id < b.id && a.block === b.block && !(a.slant && b.slant))
        expect(a.x0 < b.x1 - 0.01 && b.x0 < a.x1 - 0.01 && a.z0 < b.z1 - 0.01 && b.z0 < a.z1 - 0.01).toBe(false);
    }
  });
  it('keeps related shop owners rare while preserving street family ties', () => {
    const s = new Sim(21);
    const owners = s.state.people.filter(p => p.job === 'owner');
    const byFamily = new Map<number, number>();
    for (const p of owners) byFamily.set(p.family, (byFamily.get(p.family) ?? 0) + 1);
    const maxPerFamily = Math.max(...byFamily.values());
    const relatedOwners = owners.filter(p => (byFamily.get(p.family) ?? 0) > 1).length;
    expect(maxPerFamily).toBeLessThanOrEqual(2);
    expect(relatedOwners / owners.length).toBeLessThan(0.35);
  });
});

const cousinBar = (s: Sim) => s.state.biz.find(b => b.owner >= 0 && s.state.people[b.owner].rel === 20)!;

describe('rooms and crates', () => {
  it('runs a grow by hand: pick up, load, water, collect, sell', () => {
    const s = new Sim(21), at = { x: 0, y: 0, z: 0 }, planter = s.state.furn.find(f => f.kind === 'planter')!;
    expect(planter.left).toBe(GROW_HOURS / 2); planter.left = 0; delete planter.crop; // a new game's plant is half grown
    expect(s.pickUp(s.state.crates[0].id).ok).toBe(true);
    expect(s.pickUp(999).ok).toBe(false);
    expect(s.load(planter).ok).toBe(true);
    expect(s.state.hand).toBeNull();
    for (let day = 0; day < 3; day++) { s.advance(24); planter.wet = 1; } // watered every day
    expect(planter.done).toBe(1);
    const had = s.carrying('weed');
    s.collect(planter, at);
    expect(s.carrying('weed')).toBe(had + 26);
  });
  it('only places furniture where it fits, in rooms you own', () => {
    const s = new Sim(22), home = s.city.home, bed = s.state.furn.find(f => f.kind === 'bed')!;
    s.state.hand = { item: null, furn: 'table', n: 1 };
    expect(s.place(home, bed.u, bed.v, 0).ok).toBe(false);
    expect(s.place(home, 0, 3, 0).ok).toBe(false);
    expect(s.place(cousinBar(s).lot, 3, 2, 0).ok).toBe(false);
    expect(s.place(home, lotFrame(s.city.lots[home]).w / 2, 3, 1).ok).toBe(true);
    expect(s.unplace(s.state.furn.at(-1)!.id).ok).toBe(true);
    expect(s.state.hand).toEqual({ item: null, furn: 'table', n: 1 });
  });
  it('starts every home with a valid layout', () => {
    for (const seed of SEEDS) { const s = new Sim(seed); for (const f of s.state.furn) expect(s.fits(f.lot, f.kind, f.u, f.v, f.rot, f.id), `${seed} ${f.kind}`).toBe(true); }
  });
});

describe('living economy', () => {
  it('moves on its own without collapsing or booming', () => {
    for (const seed of SEEDS.slice(0, 12)) {
      const s = new Sim(seed), before = JSON.stringify(s.state.market);
      s.advance(24 * 60);
      const trade = s.state.biz.filter(b => !['home', 'bank'].includes(s.kind(b))), shut = trade.filter(b => b.status === 'shut').length;
      expect(JSON.stringify(s.state.market)).not.toBe(before);
      expect(shut / trade.length).toBeLessThan(0.35);
      expect(s.state.news.length).toBeGreaterThan(3);
      expect(s.corners(1) + s.corners(2)).toBeLessThan(60);
      for (const b of s.state.biz) for (const v of [...Object.values(b.demand), ...Object.values(b.stock), ...Object.values(b.store)]) expect(v).toBeGreaterThanOrEqual(0);
    }
  });
  it('drops the local price when you flood a district', () => {
    const s = new Sim(30), b = cousinBar(s), p = s.price(b, 'weed');
    s.state.bag.weed = 200;
    for (let i = 0; i < 6; i++) { b.demand.weed = 14; s.sell(b, 'weed'); }
    expect(s.price(b, 'weed')).toBeLessThan(p);
  });
});

describe('empire', () => {
  it('starts every seed with a trusted buyer who can introduce you', () => {
    for (const seed of SEEDS) {
      const s = new Sim(seed), b = cousinBar(s);
      expect(b.faction).toBe(-1);
      expect(s.canDeal(b)).toBe(true);
      expect(s.introductions(s.state.people[b.owner]).length).toBeGreaterThan(0);
      expect(s.corners(1)).toBeGreaterThan(2);
      expect(s.corners(2)).toBeGreaterThan(2);
    }
  });
  it('gates illegal trade on trust and fills up demand', () => {
    const s = new Sim(3), b = cousinBar(s), stranger = s.state.biz.find(x => x.faction === -1 && x !== b && s.state.people[x.owner].rel === 0 && x.demand.weed)!;
    s.state.bag.weed = 100;
    expect(s.sell(stranger, 'weed').ok).toBe(false);
    expect(s.sell(b, 'weed').ok).toBe(true);
    expect(s.sell(b, 'weed').ok).toBe(false);
    s.advance(24);
    expect(s.sell(b, 'weed').ok).toBe(true);
  });
  it('spreads feelings one step only', () => {
    const s = new Sim(4), p = s.state.people.find(q => q.links.some(l => l.good) && q.links.length < 6)!;
    const near = new Set([p.id, ...p.links.map(l => l.id)]), before = s.state.people.map(q => q.rel);
    s.feel(p, -20, 'test');
    s.state.people.forEach((q, i) => { if (!near.has(q.id)) expect(q.rel).toBe(before[i]); });
    expect(s.state.people.filter((q, i) => q.rel !== before[i]).length).toBeGreaterThan(1);
  });
  it('caps deposits per day and launders the rest through owned shops', () => {
    const s = new Sim(9), b = cousinBar(s);
    s.state.dirty = 10000;
    s.deposit(5000);
    expect(s.state.bank).toBe(DEPOSIT_CAP);
    expect(s.deposit(1).ok).toBe(false);
    s.state.bank = 9000; s.state.people[b.owner].rel = 30;
    expect(s.buyOut(b).ok).toBe(true);
    const bank = s.state.bank;
    expect(s.launder(b, 500).ok).toBe(true);
    s.advance(24);
    expect(s.state.bank).toBeGreaterThan(bank + 440);
  });
  it('lets the cousin be the first front in every city', () => {
    for (const seed of SEEDS) { const s = new Sim(seed); s.state.dirty = 1000; expect(s.makeFront(cousinBar(s)).ok).toBe(true); }
  });
  it('survives a save and a long unattended run', () => {
    for (const seed of SEEDS.slice(0, 8)) {
      const a = new Sim(seed);
      a.state.dirty = 1000; a.makeFront(cousinBar(a));
      a.advance(24 * 5 + 3.3);
      const b = new Sim(JSON.parse(JSON.stringify(a.snapshot())) as State);
      a.advance(24 * 30); b.advance(24 * 30);
      expect(JSON.stringify(b.snapshot())).toBe(JSON.stringify(a.snapshot()));
      expect(a.state.day).toBe(36);
      expect(Number.isFinite(a.state.dirty)).toBe(true);
      expect(lotPoint(a.city.lots[0], 0).x).toBeDefined();
    }
  });
});
