import { describe, expect, it } from 'vitest';
import { isLocked } from '../src/game/locks';
import { CHECKS } from '../src/tour/checks';
import { setScene, tourSim } from '../src/tour/run';
import { street } from './street';
import { denOf, hallOf, hangoutAt, answer, hustlers, posting } from '../src/sim/hangouts';
import { crewAt, isHideout } from '../src/sim/rivals';
import { knowsOf, rough, send, worksOf } from '../src/sim/rough';
import { Sim, type State } from '../src/sim/sim';
import { knownCrew, seeGang } from '../src/sim/unlocks';
import { buildLevel } from '../src/interiors/build';
import { lotOf } from '../src/world/city';
import { placeLevel, planOf } from '../src/world/interior';

const copy = (s: Sim) => JSON.parse(JSON.stringify(s.snapshot())) as State;
const lucky = (s: Sim) => { const { rng } = s; rng.chance = () => true; rng.range = (a, b) => (a + b) / 2; rough.day(s); };

describe('crew hangouts and hustle crews', () => {
  it('give every city a pool hall, a gaming den and hustle crews, which saves keep and old saves get', () => {
    for (const seed of [1, 7, 23, 42]) {
      const s = new Sim(seed), hall = hallOf(s), den = denOf(s); expect(hall).toBeGreaterThan(0); expect(den).toBeGreaterThan(0); expect(lotOf(hall)).not.toBe(lotOf(den));
      expect(hangoutAt(s, hall)).toBe('poolhall'); expect(isHideout(s, den)).toBe(true); expect(hustlers(s)).toHaveLength(3);
      for (const c of hustlers(s)) { expect(crewAt(s, c.corner)).toBeUndefined(); expect(worksOf(c)).toEqual(['scam', 'scrub', 'dig', 'press']); }
      for (const place of [hall, den]) expect(buildLevel(s.city, planOf(s.city, lotOf(place)), planOf(s.city, lotOf(place)).levels.find(l => l.n === placeLevel(s.city, place))!, () => false).triangles).toBeGreaterThan(500);
      const back = new Sim(copy(s)); expect([hallOf(back), denOf(back), back.state.x.rivals.crews.length]).toEqual([hall, den, s.state.x.rivals.crews.length]);
      const old = copy(s); delete (old.x as unknown as Record<string, unknown>).hangouts; old.x.rivals.crews = old.x.rivals.crews.filter(c => !c.hustle); expect(hustlers(new Sim(old))).toHaveLength(3);
    }
  });
  it('are found on the local board, not by asking around', () => {
    const s = new Sim(1); s.state.furn = s.state.furn.filter(f => f.kind !== 'computer'); expect(posting(s)).toBeNull();
    for (const p of s.state.people) expect(knowsOf(s, p)?.hustle).toBeUndefined();
    s.state.furn.push({ id: s.state.nextId++, kind: 'computer', lot: s.city.home, u: 2, v: 2, rot: 0, load: {}, left: 0, done: 0 });
    const c = posting(s)!; expect(answer(s, c).ok).toBe(true); expect(knownCrew(s, c.corner)).toBe(true); expect(posting(s)).not.toBe(c);
  });
  it('do digital and production work, with what the player lends them', () => {
    const s = new Sim(1), [a, b, c] = hustlers(s); s.state.dirty = 5000; s.state.bag.parts = 6; s.state.bag.discs = 20; seeGang(s, 1, false);
    s.state.heat[0] = 60; expect(send(s, a, 'hit', 1).ok).toBe(false); expect(send(s, a, 'scrub', 0, ['parts']).ok).toBe(true); expect(s.carrying('parts')).toBe(0);
    expect(send(s, b, 'press', 0, ['discs']).ok).toBe(true); expect(send(s, c, 'dig', 1).ok).toBe(true); const cash = s.state.dirty; lucky(s);
    expect(s.state.heat[0]).toBe(20); expect(s.state.x.rivals.drops).toHaveLength(1); expect(s.state.dirty).toBe(cash);
    send(s, a, 'scam', 0); const was = s.state.dirty; lucky(s); expect(s.state.dirty).toBeGreaterThan(was);
  });
});

describe('the rooms', () => {
  it('keep their crews there, and the door is never locked', () => {
    for (const id of ['gaming-den', 'pool-hall']) {
      const go = CHECKS.find(c => c.id === id)!.go!, g = street(0, tourSim(go)); setScene(g, go);
      const place = id === 'gaming-den' ? denOf(g.sim) : hallOf(g.sim), door = [...g.doors.all.values()].find(d => d.lock?.place === place)!; expect(isLocked(g, door)).toBe(false);
      const seen = new Set<number>();
      for (let t = 0; t < 4; t += 1 / 30) { g.update(1 / 30, { x: 0, z: 0, run: false, jump: false, brake: false, up: 0, crouch: false }); if (t > 1) seen.add(g.crowd.list.filter(a => a.kept?.startsWith('hang')).length); }
      expect([...seen]).toHaveLength(1); expect([...seen][0]).toBeGreaterThanOrEqual(2);
    }
  });
});
