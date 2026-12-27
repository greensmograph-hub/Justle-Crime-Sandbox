import { expect, test } from 'vitest';
import { flyersOf, liveAds } from '../src/sim/adverts';
import { askAbout, clubSpots, knownSpots, learnSpot } from '../src/sim/nightlife';
import { displaysOf } from '../src/world/ads';
import { Sim } from '../src/sim/sim';
import { brandingOf } from '../src/world/branding';
import { baysIn } from '../src/world/city';
import { planOf, unitOf, cellarClub } from '../src/world/interior';

const fresh = (seed: number) => new Sim(seed);
const spotsOf = (sim: Sim) => sim.state.x.layout.spots!;

test('a new game has each kind of club, with a way in from the hall', () => {
  const seen = new Set<string>();
  for (const seed of [1, 7, 42]) {
    const sim = fresh(seed);
    for (const [id, kind, name] of spotsOf(sim)) {
      seen.add(kind);
      const l = sim.city.lots[id], plan = planOf(sim.city, id), u = unitOf(sim.city, cellarClub(id))!;
      expect(l.name).toBe(name); expect(u.kind).toBe('club'); expect(brandingOf(sim.city, l).form).toBe('neon'); expect(baysIn(l)).toEqual([]);
      const level = plan.levels.find(v => v.n === u.level)!, room = level.rooms.find(r => r.kind === 'club')!;
      expect(u.level).toBe(kind === 'supper' ? l.floors - 3 : 0);
      expect(level.openings.some(o => o.type && o.along === 'u' && Math.abs(o.v - room.v1) < 0.3 && o.u > room.u0 && o.u < room.u1)).toBe(true);
      // No fob is asked for on the club's floor, and no other room stands in it.
      expect(level.openings.some(o => o.type === 'stair')).toBe(false);
      expect(level.rooms.filter(r => r !== room && r.u0 < room.u1 - 0.01 && r.u1 > room.u0 + 0.01 && r.v0 < room.v1 - 0.01 && r.v1 > room.v0 + 0.01)).toEqual([]);
      expect(plan.levels.flatMap(v => v.rooms).filter(r => r.kind === 'club')).toHaveLength(1);
    }
  }
  expect([...seen].sort()).toEqual(['street', 'supper', 'warehouse']);
});

test('a save keeps its clubs, and a save from before them keeps its city', () => {
  const sim = fresh(7), shape = (s: Sim) => JSON.stringify(s.city.lots.map(l => [l.name, planOf(s.city, l.id).levels]));
  const save = JSON.parse(JSON.stringify(sim.state));
  expect(shape(new Sim(save))).toBe(shape(sim));
  const old = JSON.parse(JSON.stringify(sim.state)); delete old.x.layout.spots;
  const loaded = new Sim(old);
  expect(loaded.city.lots.some(l => l.nightspot)).toBe(false);
});

test('clubs are unknown until somebody or something tells of them', () => {
  const sim = fresh(7), all = clubSpots(sim);
  expect(all.length).toBeGreaterThan(sim.state.x.layout.spots!.length); // the cellar clubs too
  expect(knownSpots(sim)).toEqual([]);
  expect(learnSpot(sim, all[0], 'You found')).toBe(true); expect(learnSpot(sim, all[0], 'You found')).toBe(false);
  let told = 0;
  for (const p of sim.state.people.slice(0, 60)) { p.rel = 20; const before = knownSpots(sim).length; askAbout(sim, p, 0, 0); told += knownSpots(sim).length - before; expect(askAbout(sim, p, 0, 0).ok).toBe(false); }
  expect(told).toBeGreaterThan(3);
});

test('flyers for a club are pasted nearby', () => {
  const sim = fresh(7), { hung } = displaysOf(sim.city), flyers = flyersOf(sim, hung), live = liveAds(sim, hung).ads();
  expect(flyers.size).toBeGreaterThan(0);
  for (const [i, lot] of flyers) expect(live.get(i)!.key).toBe(`n:club${lot}`);
});

test('a save from before clubs were marked still loads, and knows none', () => {
  const old = JSON.parse(JSON.stringify(fresh(7).state)); delete old.x.nightlife;
  expect(new Sim(old).state.x.nightlife.known).toEqual([]);
});
