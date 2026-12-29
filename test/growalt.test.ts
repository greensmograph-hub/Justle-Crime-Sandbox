import { describe, expect, it } from 'vitest';
import { GROW_HOURS } from '../src/sim/data';
import { Sim } from '../src/sim/sim';
import { drawWater } from '../src/sim/craft';
import { GROW, fillTapWater, replantSpent, tapWaterPlant } from '../src/sim/grow';

describe('early-game grow alternatives: tap water, yard dirt, and spent soil', () => {
  it('fills empty bottles with tap water at an apartment sink and penalizes tap water toxicity', () => {
    const sim = new Sim(9);
    sim.state.bag.empties = 3;
    const r = fillTapWater(sim, sim.city.home);
    expect(r.ok).toBe(true);
    expect(sim.state.bag.empties).toBe(0);
    expect(sim.state.bag.tapwater).toBe(3);

    // Pouring clean water returns an empty bottle; falling back to tap water returns 'tap'.
    sim.state.bag.water = 1;
    expect(drawWater(sim, sim.city.home, true)).toBe('clean');
    expect(sim.state.bag.empties).toBe(1);
    expect(drawWater(sim, sim.city.home, true)).toBe('tap');

    const planter = sim.state.furn.find(f => f.kind === 'planter')!;
    const beforeHurt = planter.hurt ?? 0;
    tapWaterPlant(planter);
    expect(planter.hurt).toBeCloseTo(beforeHurt + GROW.tapHurt);
    expect(planter.burnt).toBeCloseTo(GROW.tapBurnt);
  });

  it('allows loading free yard dirt into a planter with lower yield and mold risk', () => {
    const sim = new Sim(9);
    const planter = sim.state.furn.find(f => f.kind === 'planter')!;
    planter.left = 0; planter.done = 0; planter.load = {}; delete planter.crop;
    sim.state.hand = { item: 'yarddirt', furn: null, n: 2 };
    sim.state.bag.seeds = 1;
    sim.state.bag.water = 1;
    const res = sim.load(planter);
    expect(res.ok).toBe(true);
    expect(planter.roughSoil).toBe(true);
    expect(planter.left).toBeGreaterThan(0);
    expect(planter.hurt).toBeCloseTo(GROW.yardDirtHurt);
  });

  it('marks spent soil after harvest and allows replanting with yield and time penalties', () => {
    const sim = new Sim(9);
    const planter = sim.state.furn.find(f => f.kind === 'planter')!;
    planter.left = 0; planter.done = 1;
    sim.collect(planter, { x: 0, y: 0, z: 0 }, 0);
    expect(planter.spentSoil).toBe(true);

    sim.state.bag.seeds = 1;
    sim.state.bag.water = 1;
    const r = replantSpent(sim, planter);
    expect(r.ok).toBe(true);
    expect(planter.spentSoil).toBeUndefined();
    expect(planter.hurt).toBeCloseTo(GROW.spentHurt);
    expect(planter.left).toBeGreaterThan(GROW_HOURS); // base GROW_HOURS + spentHours
  });
});
