import { describe, expect, it } from 'vitest';
import { evidence, pressFile } from '../src/sim/feds';
import { PRISON, charges, keeperOf, pickKeeper, sentence, serve } from '../src/sim/prison';
import { Sim } from '../src/sim/sim';
import { runRecord } from '../src/sim/record';
import { rentUnit, accounts } from '../src/sim/lease';
import { WAYS_OUT, aftermath, begin, sendCrew, warNow, windowOpen } from '../src/sim/war';
import { back, bossOfCrew, riseOf, stageUp } from '../src/sim/rise';
import { setUpScenario, watchScenario } from '../src/game/scenarios';
import { endingsOpen } from '../src/sim/endings';
import { timeRows } from '../src/ui/prison';
import { SCENE, lapseSeconds, served } from '../src/ui/prisonScene';
import { planOf, unitOf } from '../src/world/interior';

const wanted = (s: Sim) => pressFile(s, 100, 'Everything');
const robber = (seed = 7) => { const s = new Sim(seed); s.state.dirty = 5000; s.state.bank = 20000; s.bump('heists', 2); wanted(s); return s; };
/** Puts two people on the payroll, the first of them devoted. */
function crew(s: Sim) {
  const [a, b] = s.state.people.filter(p => p.job === 'street' && p.lot < 1000);
  for (const p of [a, b]) { p.met = true; p.rel = 30; s.assign(p, 'guard', s.city.home); } a.rel = 60; return [a, b];
}

describe('federal prison', () => {
  it('leaves a smaller federal arrest as it was', () => {
    const s = new Sim(7); s.state.bank = 1000; wanted(s); expect(sentence(s)).toBe(0); const day = s.state.day;
    expect(s.busted()).toContain('federal charges cost you another day'); expect(s.state.day - day).toBeLessThan(4); expect(s.state.x.prison.terms).toBe(0);
  });
  it('leaves a local arrest alone whatever is on the file', () => {
    const s = new Sim(7); s.bump('heists', 3); const day = s.state.day; expect(s.busted()).toContain('Busted'); expect(s.state.day - day).toBeLessThan(3); expect(s.state.x.prison.terms).toBe(0);
  });
  it('costs years for something serious, more for more, and never over ten', () => {
    const s = new Sim(7); s.bump('heists'); expect(sentence(s)).toBe(2); s.bump('cityWars'); expect(sentence(s)).toBe(6);
    evidence(s, 'agent', 'A federal agent was hurt', 5); expect(sentence(s)).toBe(8); s.bump('sold:brick', 500); expect(sentence(s)).toBe(PRISON.most);
    expect(sentence(s, true)).toBeLessThan(PRISON.most);
  });
  it('jumps the calendar, closes the case and does not charge the same thing twice', () => {
    const s = robber(), day = s.state.day, years = sentence(s); expect(runRecord(s).map(r => r[0])).not.toContain('Years inside');
    const text = s.busted(); expect(text).toContain('years in federal prison');
    expect(s.state.day).toBeGreaterThanOrEqual(day + years * PRISON.year); expect(s.state.x.feds.indicted).toBe(false); expect(s.state.x.feds.file).toBe(PRISON.file);
    expect(s.state.bank).toBeLessThan(20000); expect(runRecord(s)).toContainEqual(['Years inside', `${years}`]); expect(charges(s)).toEqual([]); expect(s.state.x.prison.unread).toBe(true); expect(s.state.x.prison.last!.lines.length).toBeGreaterThan(1);
    wanted(s); expect(sentence(s)).toBe(0);
  });
  it('goes better with somebody good looking after things', () => {
    let kept = 0, alone = 0;
    for (const seed of [3, 7, 11, 19, 23]) {
      const a = robber(seed), b = robber(seed); const [p] = crew(a); expect(keeperOf(a)).toBe(p);
      a.state.x.crew.members[p.id] = { xp: 0, level: 9, points: 0, skills: {}, deeds: {}, health: 100, doctor: false, jail: 0, captain: null };
      serve(a, 6); serve(b, 6); expect(p.crew).toBe('guard'); kept += a.state.dirty; alone += b.state.dirty;
    }
    expect(kept).toBeGreaterThan(alone);
  });
  it('lets the player pick who that is', () => {
    const s = robber(), [, b] = crew(s); expect(pickKeeper(s, b).ok).toBe(true); expect(keeperOf(s)).toBe(b);
    expect(timeRows({ sim: s } as never).some(r => 'label' in r && r.label.includes(b.first) && r.on)).toBe(true);
    b.crew = null; expect(keeperOf(s)).not.toBe(b);
  });
  it('loses a rented place nobody pays for', () => {
    const s = robber(), l = s.city.lots.find(q => [...planOf(s.city, q.id).units.keys()].some(id => unitOf(s.city, id)?.kind === 'flat' && !s.bizAt(id)))!;
    const id = [...planOf(s.city, l.id).units.keys()].find(id => unitOf(s.city, id)?.kind === 'flat' && !s.bizAt(id))!; expect(rentUnit(s, id).ok).toBe(true);
    serve(s, 3); expect(accounts(s)).toEqual([]); expect(s.bizAt(id)?.faction).not.toBe(0);
  });
  it('changes the town, and the game carries on afterwards', () => {
    const s = robber(), open = () => s.state.biz.filter(b => b.status === 'shut').length, was = open(), names = s.state.people.map(p => p.first).join();
    crew(s); serve(s, 10);
    expect(open()).toBeGreaterThan(was); expect(s.state.people.map(p => p.first).join()).not.toBe(names);
    s.feed = []; s.state.dirty = 9e4; for (let i = 0; i < 6; i++) { s.state.health = 100; s.advance(24); }
    expect(s.feed.filter(m => /Too late|Job expired|walked/.test(m.text))).toEqual([]);
  });
  it('survives a save, and old saves load', () => {
    const s = robber(); s.busted(); const loaded = new Sim(JSON.parse(JSON.stringify(s.snapshot()))); expect(loaded.state.x.prison.served).toBe(s.state.x.prison.served);
    const old = JSON.parse(JSON.stringify(new Sim(7).snapshot())); delete old.x.prison; expect(new Sim(old).state.x.prison.terms).toBe(0);
  });
  it('offers a plea after the war that costs less time', () => {
    const way = WAYS_OUT.find(w => w.label === 'Take a plea')!, s = new Sim(7); expect(way.off!(s)).not.toBeNull();
    s.bump('cityWars'); s.bump('heists', 2); expect(way.off!(s)).toBeNull(); const full = sentence(s); expect(way.take(s).ok).toBe(true);
    expect(s.state.x.prison.served).toBeLessThan(full); expect(s.state.x.prison.last!.plea).toBe(true);
  });
});

describe('the time-lapse', () => {
  it('counts from nothing to the whole sentence, never going back, with long enough on each year to take it in', () => {
    for (const years of [1, 4, 10]) {
      const length = lapseSeconds(years); expect(length).toBeGreaterThanOrEqual(SCENE.least); expect(length / Math.max(2, years)).toBeGreaterThanOrEqual(SCENE.year[0]); expect(length).toBeLessThanOrEqual(10 * SCENE.year[1]);
      expect(served(0, years)).toEqual({ years: 0, months: 0, done: false }); expect(served(length, years)).toEqual({ years, months: 0, done: true });
      let last = 0; for (let t = 0; t <= length; t += 0.1) { const s = served(t, years), m = s.years * 12 + s.months; expect(m).toBeGreaterThanOrEqual(last); last = m; }
    }
  });
  it('loses a war that is still being fought, and the Full story with it', () => {
    for (const by of ['you', 'crew'] as const) {
      const s = new Sim(7); setUpScenario(s, 'weed', 'full'); s.state.x.scenario.done = 2;
      const c = s.state.x.rivals.crews.find(q => !q.hustle)!; bossOfCrew(s, c).rel = 20; s.state.dirty = 9e5; back(s, c); const r = riseOf(s, c)!;
      stageUp(s, c, r); stageUp(s, c, r); r.loyalty = 90; r.shape.muscle = 45; r.care = 8;
      if (by === 'crew') expect(sendCrew(s, 1).ok).toBe(true); else expect(begin(s, 'You went after them')).toBeTruthy(); serve(s, 5);
      expect(warNow(s)).toBeNull(); expect(aftermath(s)).toMatchObject({ outcome: 'lost', closed: true }); expect(windowOpen(s)).toBe(false); expect(endingsOpen(s)).toBe(false);
      expect(s.state.x.feds.hold).toBeUndefined(); expect(s.state.x.prison.last!.lines.map(l => l.text)).toContain('The war for the city was lost when they took you.');
      s.advance(48); expect(aftermath(s)!.outcome).toBe('lost'); watchScenario(s); expect(s.state.x.scenario.lost).toBeGreaterThan(0); expect(s.state.x.scenario.won).toBeFalsy();
    }
  });
});
