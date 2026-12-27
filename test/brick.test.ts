import { describe, expect, it } from 'vitest';
import { brick, STASH } from '../src/sim/brick';
import { CARTEL, CARTELS, accept, accountOf, approach, contactOf, lent, limitOf, meetLot, order, payDebt, priceOf, refuse } from '../src/sim/cartel';
import { Sim, type State } from '../src/sim/sim';
import { furnish, own, shop } from '../src/tour/stage';

const place = (seed = 4) => { const s = new Sim(seed), b = own(s, shop(s, 'corner', 'laundry', 'diner', 'video')); furnish(s, b.lot, 'shelf'); s.state.dirty = 9000; return { s, b }; };

describe('the Brick cartel', () => {
  it('leaves a new player alone, and comes to one who holds Brick', () => {
    const { s } = place(); approach(s, 'brick'); expect(accountOf(s, 'brick').met).toBe(false);
    s.state.bag.chip = 5; approach(s, 'brick'); expect(accountOf(s, 'brick').met).toBe(true); expect(accountOf(s, 'sparkle').met).toBe(false);
    expect(s.lot(s.bizAt(meetLot(s, 'brick'))!).biz).toBe('garage'); expect(contactOf(s, 'brick').lot).toBe(meetLot(s, 'brick'));
  });
  it('sells in bulk, cheaper and more of it to a good customer', () => {
    const { s } = place(); s.state.bag.chip = 5; approach(s, 'brick'); const c = CARTELS.brick;
    expect([priceOf(s, 'brick'), limitOf(s, 'brick')]).toEqual([c.price, c.cap]);
    const cash = s.state.dirty; expect(order(s, 'brick', c.min, false).ok).toBe(true); expect(cash - s.state.dirty).toBe(c.min * c.price);
    expect(accountOf(s, 'brick').ship!.map(q => [q.item, q.n])).toEqual([['brick', c.min]]); expect(s.state.crates.some(q => q.item === 'brick')).toBe(false);
    expect([priceOf(s, 'brick'), limitOf(s, 'brick')]).toEqual([c.price - c.step, c.cap + c.grows]); expect(order(s, 'brick', c.min, false).ok).toBe(false);
    for (let i = 0; i < 20; i++) accountOf(s, 'brick').orders++; expect([priceOf(s, 'brick'), limitOf(s, 'brick')]).toEqual([c.floor, c.most]);
  });
  it('gives two days on credit and takes a fifth more for a missed date', () => {
    const { s } = place(); s.state.bag.chip = 5; approach(s, 'brick'); order(s, 'brick', 10, true); const d = accountOf(s, 'brick').debt!;
    expect(d.by - s.now()).toBe(CARTELS.brick.credit); s.advance(CARTELS.brick.credit + 1); expect(accountOf(s, 'brick').debt!.amount).toBe(Math.round(800 * 1.2));
    expect(payDebt(s, 'brick').ok).toBe(true);
  });
  it('borrows a guard, who is not on the door meanwhile and comes back with the fee', () => {
    const { s, b } = place(), p = s.state.people.filter(q => q.job === 'street').at(-1)!; s.assign(p, 'guard', b.lot); s.state.hour = 12;
    const x = accountOf(s, 'brick'); x.met = true; x.favor = { kind: 'muscle', until: s.now() + 24, taken: false, lot: b.lot };
    expect(accept(s, 'brick').ok).toBe(true); expect(lent(s, p.id)).toBe(true); expect(s.guards(b)).not.toContain(p);
    const cash = s.state.dirty; s.advance(CARTEL.muscle.hours + 1); expect(lent(s, p.id)).toBe(false); expect(s.state.dirty).toBeGreaterThanOrEqual(cash + CARTEL.muscle.fee - 500); expect(x.favor).toBeNull();
  });
  it('charges more after a no', () => {
    const { s, b } = place(), x = accountOf(s, 'brick'); x.met = true; x.favor = { kind: 'store', until: s.now() + 24, taken: false, lot: b.lot };
    expect(refuse(s, 'brick').ok).toBe(true); expect(priceOf(s, 'brick')).toBe(CARTELS.brick.price + CARTELS.brick.sour);
  });
});

describe('stick-ups', () => {
  const nights = (stock: number, guard: boolean) => {
    const { s, b } = place(); accountOf(s, 'brick').met = true;
    const g = s.state.people.filter(q => q.job === 'street').at(-1)!;
    let hit = 0;
    // Fights wear a guard down, so a fresh one stands there each night.
    for (let d = 0; d < 200; d++) { s.state.day = d + 2; b.store.brick = stock; if (guard) { delete (s.state.x.crew as { members: Record<number, unknown> }).members[g.id]; s.assign(g, 'guard', b.lot); } brick.day(s); if (b.store.brick < stock) hit++; }
    return hit;
  };
  it('go after a big stash, not a small one, and guards hold most of them off', () => {
    expect(nights(STASH.from - 1, false)).toBe(0); const open = nights(40, false); expect(open).toBeGreaterThan(8); expect(nights(40, true)).toBeLessThan(open / 2);
  });
});

describe('a save with homemade Brick', () => {
  const old = () => {
    const { s, b } = place(); furnish(s, b.lot, 'cutting');
    const raw = JSON.parse(JSON.stringify(s.snapshot())) as State & { x: Record<string, unknown> }, store = raw.biz.find(q => q.lot === b.lot)!.store as unknown as Record<string, number>;
    delete (raw.x as Record<string, unknown>).brick; raw.dirty = 100;
    raw.furn.push({ id: 900, kind: 'kneader' as never, lot: b.lot, u: 1, v: 1, rot: 0, load: { clay: 6 } as never, left: 0, done: 0 });
    raw.furn.push({ id: 901, kind: 'kiln' as never, lot: b.lot, u: 2, v: 2, rot: 0, load: {}, left: 2, done: 0 });
    Object.assign(store, { clay: 10, slab: 3, brick: 1 }); (raw.bag as unknown as Record<string, number>).clay = 2;
    raw.crates.push({ id: 902, item: null, furn: 'kiln' as never, n: 1, x: 0, y: 0, z: 0 });
    raw.hand = { item: 'slab' as never, furn: null, n: 2 };
    // Its price stayed behind in every district, high enough to be the best one going.
    for (const m of raw.market as Record<string, number>[]) m.slab = 5;
    return { raw, lot: b.lot };
  };
  it('gets the money back, keeps its Brick, and hears from the cartel', () => {
    const { raw, lot } = old(), s = new Sim(raw);
    // kneader 350 and its clay 48, kiln 600 twice (one boxed), 12 clay at 8, 5 slabs at 20
    expect(s.state.dirty).toBe(100 + 350 + 48 + 1200 + 96 + 100);
    expect(s.bizAt(lot)!.store.brick).toBe(5); expect(s.state.hand).toBeNull();
    expect(JSON.stringify(s.snapshot())).not.toMatch(/"(clay|slab|kneader|kiln)"/);
    expect(accountOf(s, 'brick').met).toBe(true); s.advance(1); expect(s.feed.some(t => t.text.includes('Homemade Brick is finished'))).toBe(true);
    const again = new Sim(JSON.parse(JSON.stringify(s.snapshot())) as State); expect(again.state.dirty).toBe(s.state.dirty);
  });
});
