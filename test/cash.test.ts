import { describe, expect, it } from 'vitest';
import { bundle, cashAway, keptAt, lockPocket, onFloor, pocketCash, safeCash, stashHeld, stow, takeCash, washThrough } from '../src/sim/cash';
import { bookIt, ejectCrook, rollCrook, roughUp } from '../src/sim/crooks';
import { CASH, TRUST_TO_WASH, type FurnKind, type GameKind } from '../src/sim/data';
import { denAt, putBank, takeBank, type Gambler } from '../src/sim/gambling';
import { Sim, type Furn, type State } from '../src/sim/sim';
import { Rng } from '../src/core/rng';

const piece = (s: Sim, lot: number, kind: FurnKind | GameKind, u = 0, v = 0): Furn => { const f: Furn = { id: s.state.nextId++, kind, lot, u, v, rot: 0, load: {}, left: 0, done: 0 }; s.state.furn.push(f); return f; };
function place(seed: number) { const s = new Sim(seed); s.state.furn = []; return { s, lot: s.city.home }; }
const regular = (s: Sim, lot: number, more: Partial<Gambler>): Gambler => { const p = s.state.people.find(q => q.job === 'street' && !q.crew && !s.state.x.gambling.regulars.some(r => r.who === q.id))!, r: Gambler = { who: p.id, den: lot, trait: 'cautious', debt: 0, tier: 0, up: 0, purse: 500, here: true, nights: 3, stuck: -1, leaned: false, promise: null, ...more }; s.state.x.gambling.regulars.push(r); return r; };

describe('cash you can hold', () => {
  it('moves between pockets, duffels and safes without losing a dollar', () => {
    const { s, lot } = place(5); piece(s, lot, 'shelf', 2, 2); piece(s, lot, 'safe', 4, 2); s.state.dirty = 9000;
    const total = () => s.state.dirty + cashAway(s);
    expect(bundle(s, 3000).ok).toBe(true); expect([s.state.dirty, s.state.hand!.n]).toEqual([6000, 3000]);
    expect(pocketCash(s).ok).toBe(false); // pockets are already past what they take
    const rack = s.state.furn.find(f => f.kind === 'shelf')!; expect(s.load(rack).ok).toBe(false); expect(s.state.hand!.n).toBe(3000); // racks take no cash
    expect(stashHeld(s, lot).ok).toBe(true); expect(safeCash(s, lot)).toBe(3000);
    expect(lockPocket(s, lot, 5000).ok).toBe(true); expect(safeCash(s, lot)).toBe(8000); expect(total()).toBe(9000);
    expect(s.unplace(s.state.furn.find(f => f.kind === 'safe')!.id).ok).toBe(false);
    takeCash(s, lot); expect(s.state.hand!.n).toBe(CASH.bag); expect(pocketCash(s).ok).toBe(true); expect(s.state.dirty).toBe(CASH.pocket); expect(total()).toBe(9000);
    const c = s.drop({ x: 0, y: 0.2, z: 0 })!; expect(c.item).toBe('cash'); expect(total()).toBe(9000);
    for (let i = 0; i < 120; i++) { s.state.hand = { item: 'weed', furn: null, n: 1 }; s.drop({ x: 0, y: 0.2, z: 0 }); }
    expect(s.state.crates.some(q => q.item === 'cash')).toBe(true); expect(total()).toBe(9000);
  });
  it('packs a duffel with no less than its least and no more than its most', () => {
    const { s, lot } = place(10); piece(s, lot, 'safe', 4, 2); s.state.dirty = 20000;
    expect(bundle(s, CASH.bagMin - 1).ok).toBe(false); expect(s.state.hand).toBeNull();
    expect(bundle(s, 1e9).ok).toBe(true); expect(s.state.hand!.n).toBe(CASH.bag); expect(bundle(s, 500).ok).toBe(false);
    // Pocketing does not leave a scrap in the bag.
    s.state.dirty = CASH.pocket - 4800; expect(pocketCash(s).ok).toBe(true); expect(s.state.hand!.n).toBe(CASH.bagMin);
    s.state.hand = null; s.state.dirty = 0; stow(s, lot, 100); s.state.x.cash.safe[lot].cash = 300;
    expect(takeCash(s, lot).ok).toBe(true); expect([s.state.hand, s.state.dirty, safeCash(s, lot)]).toEqual([null, 300, 0]);
  });
  it('splits a big sum into duffels that are none of them too small', () => {
    const { s, lot } = place(11); stow(s, lot, 10200);
    const bags = s.state.crates.filter(c => c.item === 'cash').map(c => c.n);
    expect(bags.reduce((a, b) => a + b, 0)).toBe(10200); for (const n of bags) { expect(n).toBeGreaterThanOrEqual(CASH.bagMin); expect(n).toBeLessThanOrEqual(CASH.bag); }
  });
  it('bags up what an older save had stacked on its racks', () => {
    const { s, lot } = place(12); stow(s, lot, 700);
    const old = JSON.parse(JSON.stringify(s.snapshot())) as State; old.x.cash.rack = { [lot]: 12345 };
    const back = new Sim(old); expect(back.state.x.cash.rack).toBeUndefined(); expect(onFloor(back, lot)).toBe(13045); expect(cashAway(back)).toBe(13045);
    expect(back.state.crates.every(c => c.item !== 'cash' || c.n <= CASH.bag)).toBe(true);
  });
  it('is laundered from what is at the shop, or carried in', () => {
    const { s } = place(6), b = s.state.biz.find(q => s.kind(q) === 'laundry')!; b.faction = 0; b.status = 'owned';
    s.state.dirty = 100; stow(s, b.lot, 900); expect(keptAt(s, b.lot)).toBe(900);
    s.state.hand = { item: 'cash', furn: null, n: 500 };
    expect(s.launder(b, 1e9).ok).toBe(true); expect(b.wash).toBe(1500); expect(s.state.hand).toBeNull(); expect(keptAt(s, b.lot)).toBe(0); expect(s.state.dirty).toBe(0);
    expect(s.launder(b, 100).ok).toBe(false);
  });
  it('can be washed by somebody who trusts you, for a bigger cut, by the next morning', () => {
    const { s } = place(7), p = s.state.people.find(q => q.job === 'street')!; s.state.dirty = 5000;
    p.rel = TRUST_TO_WASH - 1; expect(washThrough(s, p, 1000).ok).toBe(false);
    p.rel = TRUST_TO_WASH; const bank = s.state.bank; expect(washThrough(s, p, 1e9).ok).toBe(true); expect(s.state.dirty).toBe(5000 - CASH.washer); expect(washThrough(s, p, 100).ok).toBe(false);
    s.advance(24); expect(s.state.bank).toBe(bank + CASH.washer * (1 - CASH.fee));
  });
  it('comes out of a house bank in a duffel when it will not fit your pockets', () => {
    const { s, lot } = place(8); piece(s, lot, 'slots', 2, 2); s.state.dirty = 9000; putBank(s, lot, 9000); expect(denAt(s, lot).float).toBe(9000);
    takeBank(s, lot, 1e9); expect(s.state.dirty).toBe(CASH.pocket); expect(onFloor(s, lot)).toBe(4000);
  });
  it('survives a save from before there was any, losing nothing', () => {
    const { s } = place(9); s.state.dirty = 42000; s.state.bank = 777;
    const old = JSON.parse(JSON.stringify(s.snapshot())) as State; delete (old.x as unknown as Record<string, unknown>).cash;
    const back = new Sim(old as State); expect([back.state.dirty, back.state.bank]).toEqual([42000, 777]); expect(back.state.x.cash).toEqual({ safe: {}, washing: [], washed: {} });
  });
});

describe('trouble at the tables', () => {
  /** A house that is open, with cash left on the floor and these regulars in the room. */
  function house(seed: number, guard = false, camera = false) {
    const { s, lot } = place(seed); piece(s, lot, 'cardtable', 2, 3); if (camera) piece(s, lot, 'camera', 5, 1); denAt(s, lot).bank = 5000; denAt(s, lot).float = 1e9;
    if (guard) { const p = s.state.people.filter(q => q.job === 'street').at(-1)!; s.assign(p, 'guard', lot); }
    s.state.dirty = 2000; s.advance(9.5); stow(s, lot, 3000); return { s, lot };
  }
  const night = (s: Sim, r: Gambler) => { for (let i = 0; i < 8; i++) { r.here = true; s.advance(1); } };
  it('has thieves who take exposed cash, and a camera that shows them up', () => {
    let lost = 0, caught = 0;
    for (let i = 0; i < 16; i++) { const { s, lot } = house(100 + i, false, true), r = regular(s, lot, { crook: 'thief' }); night(s, r); lost += 3000 - keptAt(s, lot); caught += r.exposed ? 1 : 0; }
    expect(lost).toBeGreaterThan(1000); expect(caught).toBeGreaterThan(5);
  });
  it('rarely gets into a safe', () => {
    let lost = 0;
    for (let i = 0; i < 10; i++) { const { s, lot } = place(150 + i); piece(s, lot, 'cardtable', 2, 3); piece(s, lot, 'safe', 5, 2); denAt(s, lot).bank = 5000; denAt(s, lot).float = 1e9; s.advance(9.5); stow(s, lot, 3000); const r = regular(s, lot, { crook: 'thief' }); night(s, r); lost += 3000 - keptAt(s, lot); }
    expect(lost).toBeLessThan(600);
  });
  it('has a guard who walks a cheat out quietly', () => {
    let out = 0;
    for (let i = 0; i < 10; i++) { const { s, lot } = house(200 + i, true, true), r = regular(s, lot, { crook: 'cheat' }); night(s, r); if (!s.state.x.gambling.regulars.includes(r)) out++; }
    expect(out).toBeGreaterThan(7);
  });
  it('lets you decide what happens to somebody you caught', () => {
    const { s, lot } = house(300), heat = s.state.heat[s.district(lot)];
    const a = regular(s, lot, { crook: 'thief', exposed: true, stolen: 400 }), b = regular(s, lot, { crook: 'thief', exposed: true, stolen: 400 }), c = regular(s, lot, { crook: 'thief', exposed: true, stolen: 400 });
    const before = keptAt(s, lot); expect(ejectCrook(s, a).ok).toBe(true); expect(keptAt(s, lot)).toBe(before + 300);
    expect(roughUp(s, b).ok).toBe(true); expect(s.state.heat[s.district(lot)]).toBeGreaterThan(heat);
    expect(bookIt(s, c).ok).toBe(true); expect(c.debt).toBe(1000); expect(c.crook).toBeNull();
    const rng = new Rng(1), rolls = Array.from({ length: 500 }, () => rollCrook(rng)); expect(rolls.filter(Boolean).length).toBeGreaterThan(80); expect(rolls.filter(x => !x).length).toBeGreaterThan(300);
  });
});
