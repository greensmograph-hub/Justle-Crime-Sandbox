import { describe, expect, it } from 'vitest';
import { CHECKS } from '../src/tour/checks';
import { setScene, tourSim } from '../src/tour/run';
import { street } from './street';
import { BAG, hitPower, punchBag, takeAway, takeout, warmFor } from '../src/sim/needs';
import { eatAny } from '../src/sim/street';
import { guestsNow, guestsOn, spotLots } from '../src/sim/talent';
import { Sim } from '../src/sim/sim';

describe('eating, the punching bag and the pool hall', () => {
  it('eats pocket food before a meal to go', () => {
    const s = new Sim(1), b = s.state.biz.find(q => q.lot < 1000 && s.kind(q) === 'diner') ?? s.state.biz[0];
    expect(eatAny(s).ok).toBe(false);
    s.state.dirty = 500; s.state.health = 40; s.state.bag.snacks = 1; expect(takeAway(s, b, 'burger').ok).toBe(true);
    expect(eatAny(s).ok).toBe(true); expect([s.state.bag.snacks, takeout(s).length]).toEqual([0, 1]);
    expect(eatAny(s).ok).toBe(true); expect(takeout(s)).toHaveLength(0);
  });
  it('warms the player up after enough punches, for a while', () => {
    const s = new Sim(1), before = hitPower(s);
    for (let i = 0; i < BAG.punches; i++) punchBag(s);
    expect(hitPower(s)).toBeCloseTo(before * BAG.hit); expect(warmFor(s)).toBe(BAG.hours);
    s.state.day++; expect(hitPower(s)).toBeCloseTo(before);
  });
  it('brings corner crews to the player\'s pool hall on most evenings', () => {
    const s = new Sim(1), b = s.state.biz.find(q => q.lot < 1000 && q.faction !== 0 && s.kind(q) !== 'bank')!; b.faction = 0; b.status = 'owned';
    s.state.furn.push({ id: s.state.nextId++, kind: 'pooltable', lot: b.lot, u: 2, v: 3, rot: 0, load: {}, left: 0, done: 0 });
    let came = 0; for (let d = 1; d <= 20; d++) if (guestsOn(s, b.lot, d)) came++;
    expect(came).toBeGreaterThan(8);
  });
  it('puts two of the visiting crew in the room', () => {
    const go = CHECKS.find(c => c.id === 'own-pool-hall')!.go!, g = street(0, tourSim(go)); setScene(g, go);
    const lot = spotLots(g.sim, 'hall')[0]; while (!guestsNow(g.sim, lot)) g.sim.state.day++;
    for (let t = 0; t < 8; t += 1 / 30) g.update(1 / 30, { x: 0, z: 0, run: false, jump: false, brake: false, up: 0, crouch: false });
    expect(g.crowd.list.filter(a => a.kept?.startsWith('guest'))).toHaveLength(2);
  });
});
