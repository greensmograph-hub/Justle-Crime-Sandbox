import { describe, expect, it } from 'vitest';
import { Scan } from '../src/game/theft';
import { breakIn } from '../src/game/drive';
import { buyScanner, fobCar, hasScanner, SCANNER } from '../src/sim/fobs';
import { FURN, RISK } from '../src/sim/data';
import { burglaryChance, threats } from '../src/sim/risks';
import { setScene, tourSim } from '../src/tour/run';
import { CHECKS } from '../src/tour/checks';
import { Sim } from '../src/sim/sim';
import { street } from './street';

const scene = (id: string) => { const go = CHECKS.find(c => c.id === id)!.go!, g = street(0, tourSim(go), false); setScene(g, go); return g; };
const run = (j: Scan, seconds: number) => { let o = null; for (let t = 0; t < seconds && !o; t += 1 / 60) o = j.step(1 / 60); return o; };

describe('the fob scanner', () => {
  it('copies the code part by part, and sets the alarm off after three misses', () => {
    const j = new Scan(0.8, () => 0.9); expect(j.need).toBe(3);
    for (let i = 0; i < j.need; i++) { j.dial = j.at; j.press(true); run(j, 1.3); j.press(false); }
    expect(run(j, 1)).toBe('won');
    const bad = new Scan(0.3, () => 0.9); for (let i = 0; i < 3; i++) { bad.dial = 0.1; bad.press(true); run(bad, 0.6); bad.press(false); }
    expect(bad.strikes).toBe(3); expect(run(bad, 1)).toBe('lost');
  });
  it('is what it takes to get into a car with a key fob', () => {
    expect([fobCar('coupe'), fobCar('limo'), fobCar('sedan'), fobCar('police')]).toEqual([true, true, false, false]);
    const g = scene('fob-cars'), c = g.traffic.cars.find(q => q.kind === 'coupe' && !q.stolen)!;
    g.sim.state.x.fobs.scanner = false; breakIn(g, c); expect(g.mini).toBeFalsy(); expect(c.open).toBe(false);
    g.sim.state.dirty = 0; expect(buyScanner(g.sim).ok).toBe(false); g.sim.state.dirty = SCANNER.price; expect(buyScanner(g.sim).ok).toBe(true); expect(hasScanner(g.sim)).toBe(true);
    breakIn(g, c); expect(g.mini).toBeTruthy();
  });
});

describe('a fob lock on your own place', () => {
  it('makes burglars and raids have a harder time', () => {
    const s = new Sim(3), home = s.home(), before = burglaryChance(s, home.lot);
    s.state.furn.push({ id: s.state.nextId++, kind: 'fobdoor', lot: home.lot, u: 1, v: 1, rot: 0, done: 0, left: 0, load: {} } as unknown as (typeof s.state.furn)[number]);
    expect(burglaryChance(s, home.lot)).toBeCloseTo(before * RISK.fob); expect(FURN.fobdoor.cost).toBeGreaterThan(0);
    home.store.weed = 12; expect(threats(s, home).find(t => t.risk === 'burglars')?.covered).toBe(true);
    s.callRaid(1, home); expect(s.state.raid!.eta).toBe(5 + RISK.fobDelay);
  });
});
