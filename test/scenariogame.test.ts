import { describe, expect, it } from 'vitest';
import { pointTheWay, scenarioGoal, setScenarioStreet, setUpScenario, watchScenario } from '../src/game/scenarios';
import type { Length } from '../src/sim/lengths';
import { runRecord } from '../src/sim/record';
import { back, bossOfCrew, riseOf, stageUp } from '../src/sim/rise';
import { hashSeed } from '../src/core/rng';
import { DEFAULTS, type Options } from '../src/sim/options';
import { CITY_KEYS, HOME_KEYS, PAST_KEYS, PLAIN, type Start } from '../src/sim/story';
import { MAPS, type MapKind } from '../src/world/terrain';
import { Sim } from '../src/sim/sim';
import { street } from './street';

const options = (more: Partial<Options & Start> = {}) => ({ ...DEFAULTS, ...PLAIN, cash: 800, rivals: 0 as const, ...more });
const build = (seed = 'brick-100', more: Partial<Options & Start> = {}, length?: Length) => {
  const sim = new Sim(hashSeed(seed), options(more)); setUpScenario(sim, 'weed', length);
  const g = street(0, sim); setScenarioStreet(g); return g;
};
const ready = (s: Sim) => ({
  planters: s.state.furn.filter(f => f.kind === 'planter' && f.lot === s.home().lot).length,
  buyers: s.state.biz.filter(b => b.faction === -1 && s.canDeal(b) && s.price(b, 'weed') > 0 && b.demand.weed).length,
  hands: s.state.people.filter(p => p.job === 'street' && !p.crew && p.rel >= s.trustFor('hire', p)).length,
});

describe('grow house from the new game steps', () => {
  it('starts with what the menu promises, in an ordinary game', () => {
    const g = build(), s = g.sim;
    expect(s.state.dirty).toBe(800); expect(s.state.x.unlocks.all).toBe(false); expect(s.state.x.trial.id).toBe('');
    expect(s.home().lot).toBeGreaterThan(999);
    expect(ready(s)).toEqual({ planters: 1, buyers: 3, hands: 2 });
    expect(g.waypoint?.label).toContain('Garden supply');
    expect(scenarioGoal(s)).toEqual({ text: 'Sell $5,000 of weed', hint: '$0 so far' });
  });
  it.each([
    ...(Object.keys(MAPS) as MapKind[]).map(map => [map, { map }] as const),
    ...[5, 9].map(size => [`size ${size}`, { size }] as const),
    ...CITY_KEYS.map(city => [city, { city }] as const),
    ...HOME_KEYS.map(from => [from, { from }] as const),
    ...PAST_KEYS.map(past => [past, { past }] as const),
  ])('sets up in a %s city', (_, more) => {
    const { planters, buyers, hands } = ready(build('neon-214', more).sim);
    expect(planters).toBeGreaterThanOrEqual(1); expect(buyers).toBeGreaterThanOrEqual(3); expect(hands).toBeGreaterThanOrEqual(2);
  });
  it('says once that the goal is met, keeps that through a save and hands the goals back', () => {
    const g = build(), s = g.sim;
    s.state.stats.weedCash = 4999; expect(watchScenario(s)).toBeNull(); expect(s.state.x.scenario.won).toBe(0);
    s.state.stats.weedCash = 5000; s.feed.length = 0; watchScenario(s); watchScenario(s);
    expect(s.feed.filter(f => f.text.startsWith('The Debt complete'))).toHaveLength(1);
    expect(scenarioGoal(s)).toBeNull();
    const back = new Sim(JSON.parse(JSON.stringify(g.snapshot())));
    expect(back.state.x.scenario).toMatchObject({ id: 'weed', from: s.state.x.scenario.from, won: 1, length: 'quick', want: 5000, done: 1, show: true });
  });
  it('keeps the $3,000 goal for a game begun before it was raised', () => {
    const s = build().sim, run = s.state.x.scenario;
    delete run.length; delete run.want; delete run.done;
    expect(scenarioGoal(s)?.text).toBe('Sell $3,000 of weed');
    s.state.stats.weedCash = 3000; expect(watchScenario(s)).toBe('end');
  });
  const smallGang = (s: Sim) => {
    const c = s.state.x.rivals.crews.find(q => !q.hustle && q.state === 'here')!;
    bossOfCrew(s, c).rel = 20; expect(back(s, c).ok).toBe(true);
    const r = riseOf(s, c)!; stageUp(s, c, r); stageUp(s, c, r);
    return c;
  };
  it('goes on to a small gang in a medium game, and says what to do next', () => {
    const g = build('brick-100', {}, 'medium'), s = g.sim;
    s.state.stats.weedCash = 5000; expect(watchScenario(s)).toBe('next');
    expect(scenarioGoal(s)).toEqual({ text: 'Raise a street crew to a small gang', hint: 'Find a crew on a street corner and get to know their leader' });
    pointTheWay(g); expect(g.waypoint?.label).toBe('A corner crew');
    const c = s.state.x.rivals.crews.find(q => !q.hustle && q.state === 'here')!;
    bossOfCrew(s, c).rel = 20; expect(scenarioGoal(s)!.hint).toContain('offer to help');
    smallGang(s); expect(watchScenario(s)).toBe('end');
    expect(s.state.x.scenario.won).toBe(1);
  });
  it.each([['won', 'end'], ['settled', 'end']] as const)('finishes a full game when the war is %s', (outcome, result) => {
    const s = build('brick-100', {}, 'full').sim;
    s.state.stats.weedCash = 5000; s.state.x.war.over = { outcome, day: 1, due: 99, closed: false, text: '' };
    expect(watchScenario(s)).toBe(result); expect(s.state.x.scenario.won).toBe(1);
    expect(runRecord(s).map(([k]) => k)).toContain('War for the city');
  });
  it('ends a full game when the war is lost', () => {
    const s = build('brick-100', {}, 'full').sim;
    s.state.stats.weedCash = 5000; smallGang(s); s.state.x.war.over = { outcome: 'lost', day: 1, due: 99, closed: false, text: '' };
    expect(watchScenario(s)).toBe('end'); expect(s.state.x.scenario).toMatchObject({ won: 0, lost: 1, show: true });
    expect(scenarioGoal(s)).toBeNull(); expect(watchScenario(s)).toBeNull();
  });
  it('leaves an open game alone', () => {
    const s = new Sim(hashSeed('brick-100'), options({ cash: 180 })); setUpScenario(s, '');
    expect(s.state.x.scenario.id).toBe(''); expect(scenarioGoal(s)).toBeNull();
  });
});
