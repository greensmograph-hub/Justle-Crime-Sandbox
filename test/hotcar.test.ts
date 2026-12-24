import { describe, expect, it } from 'vitest';
import { HOTCAR, alarmOdds, hotStage, noteTheft, sprayHot, watched } from '../src/sim/hotcar';
import { HOT_CUT, carWorth } from '../src/sim/data';
import { Sim } from '../src/sim/sim';
import { CHECKS } from '../src/tour/checks';
import { setScene, tourSim } from '../src/tour/run';
import { impound, stageOfCar, took, yardOf } from '../src/game/hotcar';
import type { Game, Input } from '../src/game/game';
import { street } from './street';

const still: Input = { x: 0, z: 0, run: false, jump: false, brake: false, up: 0, crouch: false };
const run = (g: Game, seconds: number) => { for (let t = 0; t < seconds; t += 1 / 30) g.update(1 / 30, still); };
const scene = () => { const go = CHECKS.find(c => c.id === 'hot-car')!.go!, g = street(0, tourSim(go)); setScene(g, go); run(g, 0.2); return g; };

describe('how hot a stolen car is', () => {
  it('climbs with the hours, and a theft that was seen starts reported', () => {
    const sim = new Sim(1), h = { since: sim.now() };
    expect(hotStage(sim, h)).toBe(0); expect(hotStage(sim, h, true)).toBe(1);
    for (const [hours, stage] of [[HOTCAR.listed, 1], [HOTCAR.hot, 2], [HOTCAR.burning, 3], [48, 3]]) expect(hotStage(sim, { since: sim.now() - hours })).toBe(stage);
  });
  it('is worth less the hotter it is', () => {
    expect([0, 1, 2, 3].map(heat => carWorth({ heat }))).toEqual(HOT_CUT);
  });
  it('gets one respray, which only buys time', () => {
    const sim = new Sim(1); sim.state.dirty = 1000; const h = { since: sim.now() - 20 };
    expect(sprayHot(sim, h).ok).toBe(true); expect(hotStage(sim, h)).toBe(2); expect(sprayHot(sim, h).ok).toBe(false);
  });
  it('brings patrols and alarms where cars keep going, until it is forgotten', () => {
    const sim = new Sim(1); expect(watched(sim, 0)).toBe(false); noteTheft(sim, 0); noteTheft(sim, 0);
    expect(watched(sim, 0)).toBe(true); expect(alarmOdds(sim, 0)).toBeGreaterThan(0);
    sim.advance(48); expect(watched(sim, 0)).toBe(false);
  });
});

describe('a stolen car in the street', () => {
  it('starts its clock when it is taken, and not for a bought one', () => {
    const g = scene(), c = g.lastCar!; delete c.hot; took(g, c); expect(c.hot!.since).toBeCloseTo(g.sim.now(), 3);
    delete c.hot; c.bought = true; took(g, c); expect(c.hot).toBeUndefined();
  });
  it('is kept over a save, and an older save gets a fresh clock', () => {
    const g = scene(), since = g.lastCar!.hot!.since, saved = JSON.parse(JSON.stringify(g.snapshot()));
    expect(street(0, new Sim(saved)).lastCar!.hot!.since).toBeCloseTo(since, 3);
    delete saved.car.hot;
    const old = street(0, new Sim(saved)); run(old, 0.2); expect(stageOfCar(old, old.lastCar!)).toBe(0);
  });
  it('is nearly always gone after a day and a half left outside home', () => {
    let gone = 0;
    for (let i = 0; i < 12; i++) { const g = scene(); g.sim.rng.next(); for (let k = 0; k < i; k++) g.sim.rng.next(); g.sim.advance(36); run(g, 0.2); if (!g.lastCar) gone++; }
    expect(gone).toBeGreaterThanOrEqual(11);
  });
  it('waits, clock stopped, at a chop shop that takes it in', () => {
    const g = scene(), c = g.lastCar!, shop = g.sim.state.biz.find(b => g.sim.kind(b) === 'chop')!; shop.faction = 0;
    const l = g.city.lots[shop.lot], q = { x: (l.x0 + l.x1) / 2, z: (l.z0 + l.z1) / 2 };
    const before = c.hot!.since; Object.assign(c, q); expect(yardOf(g, c)).toBeDefined();
    g.sim.advance(10); run(g, 0.2); expect(g.lastCar).toBe(c); expect(c.hot!.since - before).toBeGreaterThan(9.5);
  });
  it('goes with the police on an arrest beside it', () => {
    const g = scene(); Object.assign(g.player, { x: g.lastCar!.x, z: g.lastCar!.z });
    expect(impound(g)).toContain('stays with them'); expect(g.lastCar).toBeNull();
  });
});
