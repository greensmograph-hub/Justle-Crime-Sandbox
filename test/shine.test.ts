import { describe, expect, it } from 'vitest';
import { canWork, workByHand, yieldOf } from '../src/sim/craft';
import { BIZ, FURN, type FurnKind, type Item } from '../src/sim/data';
import { SHINE, dueAt, setSplit, shares, shareOut, caught, roughOdds, spread, spotsFake, upscale, weekend, workerPour } from '../src/sim/shine';
import { Rng } from '../src/core/rng';
import { Sim, type Furn } from '../src/sim/sim';

const at = { x: 0, y: 0, z: 0 };
const put = (s: Sim, id: number, kind: FurnKind, u = 2, more: Partial<Furn> = {}) => { const f: Furn = { id, kind, lot: s.city.home, u, v: 2, rot: 0, load: {}, left: 0, done: 0, ...more }; s.state.furn.push(f); return f; };
const fresh = (seed = 21) => { const s = new Sim(seed); s.state.furn = []; return s; };
const load = (s: Sim, f: Furn, goods: Partial<Record<Item, number>>) => { Object.assign(s.state.bag, goods); expect(s.load(f).ok).toBe(true); };

describe('moonshine', () => {
  it('ferments for two days, then runs six hours to sixteen bottles', () => {
    const s = fresh(), barrel = put(s, 900, 'mashbarrel'), still = put(s, 901, 'still', 5);
    load(s, barrel, { sugar: 8, water: 4 }); s.advance(47); expect(barrel.done).toBe(0); s.advance(1.1); expect(barrel.done).toBe(1);
    expect(s.collect(barrel, at).ok).toBe(true); expect(s.carrying('mash')).toBe(1);
    s.state.bag.propane = 1; s.state.bag.empties = 16; expect(s.load(still).ok).toBe(true); expect(still.left).toBeCloseTo(6); workByHand(still, 1);
    s.advance(6.1); expect(yieldOf(still)).toEqual({ hooch: 16 });
  });
  it('goes rough now and then when nobody pours off the first jar, and never after a good pour', () => {
    expect(roughOdds(undefined)).toBe(SHINE.jar.skipped); expect(roughOdds(1)).toBe(0);
    const rough = (care?: number) => { let n = 0; for (let i = 0; i < 60; i++) { const s = fresh(), still = put(s, 900 + i, 'still'); s.state.furn.push(); load(s, still, { mash: 1, propane: 1, empties: 16 }); if (care !== undefined) workByHand(still, care); const y = (s.advance(6.1), yieldOf(still)); if (y.rotgut) n++; } return n; };
    expect(rough(1)).toBe(0); expect(rough()).toBeGreaterThan(15);
  });
  it('is poured off by an operator, better with experience', () => {
    const s = fresh(), p = s.state.people.find(q => q.job === 'street')!; expect(workerPour(s, p)).toBeCloseTo(SHINE.jar.worker + SHINE.jar.level);
    s.state.x.crew.members[p.id] = { xp: 0, level: 6, points: 0, skills: {}, deeds: {}, health: 100, doctor: false, jail: 0, captain: null };
    expect(workerPour(s, p)).toBeGreaterThan(0.8);
  });
  it('ages in oak into something worth three times as much', () => {
    const s = fresh(), oak = put(s, 900, 'oakbarrel'); s.state.hand = { item: 'hooch', furn: null, n: 16 }; expect(s.load(oak).ok).toBe(true);
    s.advance(119); expect(oak.done).toBe(0); s.advance(1.1); expect(yieldOf(oak)).toEqual({ aged: 16 }); expect(FURN.oakbarrel.recipe!.hours).toBe(120);
  });
  it('spreads a fire to what stands close, not across the room', () => {
    const s = fresh(), still = put(s, 900, 'still'), near = put(s, 901, 'mashbarrel', 3, { left: 20 }), far = put(s, 902, 'mashbarrel', 7, { left: 20 });
    for (let i = 0; i < 40 && near.left > 0; i++) spread(s, still, new Rng(i));
    expect(near.left).toBe(0); expect(far.left).toBe(20);
  });
  it('lets upscale places see through a fake label, and only a fake', () => {
    let s = fresh(), b = s.state.biz[0], found = false;
    for (let seed = 1; seed < 30 && !found; seed++) { s = fresh(seed); for (const q of s.state.biz) if (upscale(s, q) && spotsFake(s, q)) { b = q; found = true; break; } }
    expect(found).toBe(true); expect(caught(s, b, 'aged')).toBe(false); expect(caught(s, b, 'topshelf')).toBe(true);
  });
  it('wants more in bars at the weekend', () => {
    expect([5, 6, 7, 8].map(weekend)).toEqual([false, true, true, false]);
    const s = fresh(), bar = s.state.biz.find(q => s.kind(q) === 'bar')!; bar.demand.hooch = 100;
    while (s.state.day < 5) s.advance(24); const usual = bar.demand.hooch!; while (s.state.day < 6) s.advance(24); expect(bar.demand.hooch!).toBeGreaterThan(usual);
    expect(BIZ.bar.buys.rotgut).toBeGreaterThan(0);
  });
  it('carries an old save over: batches keep their old size and loaded supplies are not lost', () => {
    const s = fresh(), still = put(s, 900, 'still', 2, { left: 2, done: 1 }), idle = put(s, 901, 'still', 5, { load: { sugar: 4 } }), table = put(s, 902, 'bottler', 7, { load: { paper: 1 } });
    const state = JSON.parse(JSON.stringify(s.state)); delete state.x.shine;
    const t = new Sim(state), [a, b, c] = [still, idle, table].map(f => t.state.furn.find(q => q.id === f.id)!);
    expect(yieldOf(a)).toEqual({ hooch: 8 }); expect(canWork(a)).toBe(false); expect(b.load).toEqual({}); expect(t.bizAt(t.city.home)!.store.sugar).toBe(4); expect(c.load).toEqual({ labels: 1 });
    t.advance(2.5); expect(yieldOf(a)).toEqual({ hooch: 16 }); expect(a.done).toBe(2);
  });
  it('shares each run between the table, the oak and plain selling, as the player says', () => {
    const s = fresh(), lot = s.city.home; put(s, 900, 'still'); put(s, 901, 'bottler', 5);
    // With no oak barrel its share is sold plain.
    expect(shares(s, lot)).toEqual({ bottle: 50, age: 0 }); put(s, 902, 'oakbarrel', 8); expect(shares(s, lot)).toEqual({ bottle: 50, age: 25 });
    s.bizAt(lot)!.store.hooch = 0; dueAt(s, lot); s.bizAt(lot)!.store.hooch = 16; shareOut(s, lot, 16); expect(dueAt(s, lot)).toEqual({ bottle: 8, age: 4 }); expect(s.keptBack(lot).hooch).toBe(12);
    setSplit(s, lot, 'age', 100); expect(shares(s, lot)).toEqual({ bottle: 0, age: 100 }); expect(s.keptBack(lot).hooch).toBe(16);
  });
  it('has an operator bottle only what is set aside', () => {
    const run = (bottle: number) => {
      const s = fresh(), lot = s.city.home, b = s.bizAt(lot)!, table = put(s, 901, 'bottler', 5); put(s, 900, 'still'); b.store.hooch = 16; b.store.labels = 4; setSplit(s, lot, 'bottle', bottle); const p = s.state.people.find(q => q.job === 'street')!; p.crew = 'idle'; s.assign(p, 'operator', lot); s.state.dirty = 500; s.state.hour = 9; s.advance(1.1);
      return [table.load.hooch ?? 0, table.left > 0, b.store.hooch];
    };
    expect(run(0)).toEqual([0, false, 16]); expect(run(25)).toEqual([0, false, 16]); expect(run(50)).toEqual([0, true, 8]);
  });
});
