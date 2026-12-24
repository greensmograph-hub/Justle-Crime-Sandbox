import { describe, expect, it } from 'vitest';
import { scenarioGoal, setScenarioStreet, setUpScenario, watchScenario } from '../src/game/scenarios';
import { hashSeed } from '../src/core/rng';
import { DEFAULTS, type Options } from '../src/sim/options';
import { CITY_KEYS, HOME_KEYS, PAST_KEYS, PLAIN, type Start } from '../src/sim/story';
import { MAPS, type MapKind } from '../src/world/terrain';
import { Sim } from '../src/sim/sim';
import { street } from './street';

const options = (more: Partial<Options & Start> = {}) => ({ ...DEFAULTS, ...PLAIN, cash: 800, rivals: 0 as const, ...more });
const build = (seed = 'brick-100', more: Partial<Options & Start> = {}) => {
  const sim = new Sim(hashSeed(seed), options(more)); setUpScenario(sim, 'weed');
  const g = street(0, sim); setScenarioStreet(g); return g;
};
const ready = (s: Sim) => ({
  planters: s.state.furn.filter(f => f.kind === 'planter' && f.lot === s.city.home).length,
  buyers: s.state.biz.filter(b => b.faction === -1 && s.canDeal(b) && s.price(b, 'weed') > 0 && b.demand.weed).length,
  hands: s.state.people.filter(p => p.job === 'street' && !p.crew && p.rel >= s.trustFor('hire', p)).length,
});

describe('grow house from the new game steps', () => {
  it('starts with what the menu promises, in an ordinary game', () => {
    const g = build(), s = g.sim;
    expect(s.state.dirty).toBe(800); expect(s.state.x.unlocks.all).toBe(false); expect(s.state.x.trial.id).toBe('');
    expect(ready(s)).toEqual({ planters: 1, buyers: 3, hands: 2 });
    expect(g.waypoint?.label).toContain('Garden supply');
    expect(scenarioGoal(s)).toEqual({ text: 'Sell $3,000 of weed', hint: '$0 so far' });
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
    s.state.stats.weedCash = 2999; watchScenario(s); expect(s.state.x.scenario.won).toBe(0);
    s.state.stats.weedCash = 3000; s.feed.length = 0; watchScenario(s); watchScenario(s);
    expect(s.feed.filter(f => f.text.startsWith('Grow house complete'))).toHaveLength(1);
    expect(scenarioGoal(s)).toBeNull();
    const back = new Sim(JSON.parse(JSON.stringify(g.snapshot())));
    expect(back.state.x.scenario).toEqual({ id: 'weed', from: s.state.x.scenario.from, won: 1 });
  });
  it('leaves an open game alone', () => {
    const s = new Sim(hashSeed('brick-100'), options({ cash: 180 })); setUpScenario(s, '');
    expect(s.state.x.scenario.id).toBe(''); expect(scenarioGoal(s)).toBeNull();
  });
});
