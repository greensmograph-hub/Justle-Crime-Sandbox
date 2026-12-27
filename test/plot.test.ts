import { describe, expect, it } from 'vitest';
import { runName, setScenarioStreet, setUpScenario, watchScenario } from '../src/game/scenarios';
import { krollOut } from '../src/game/kroll';
import { hashSeed } from '../src/core/rng';
import { DEFAULTS } from '../src/sim/options';
import type { Length } from '../src/sim/lengths';
import { nextScene, plotOf, PLOTS } from '../src/sim/plot';
import { AGENT, leash } from '../src/sim/plots/growHouse';
import { PLAIN } from '../src/sim/story';
import { outfitOf, shopsOf } from '../src/sim/rivals';
import { back, bossOfCrew, riseOf, stageUp } from '../src/sim/rise';
import { forces, sendCrew, standing } from '../src/sim/war';
import { seal } from '../src/sim/rivals';
import { opinion, BOSS, remember } from '../src/sim/bosses';
import type { Gang } from '../src/sim/data';
import { Sim } from '../src/sim/sim';
import { lotPoint } from '../src/world/city';
import { street } from './street';

const build = (length: Length, seed = 'brick-100') => {
  const sim = new Sim(hashSeed(seed), { ...DEFAULTS, ...PLAIN, cash: 800, rivals: 0 }); setUpScenario(sim, 'weed', length);
  const g = street(0, sim); setScenarioStreet(g); return g;
};
/** Everything the story has to say right now. */
const hear = (s: Sim) => { const out: string[] = []; for (let q = nextScene(s); q; q = nextScene(s)) out.push(q.text); return out; };
const days = (s: Sim, n: number) => { s.state.day += n; };

describe('the stories of grow house', () => {
  it('names each run after its story', () => {
    expect((['quick', 'medium', 'full'] as const).map(l => runName(build(l).sim))).toEqual(['The Debt', 'New Blood', 'War For The City']);
    expect(Object.keys(PLOTS.weed)).toHaveLength(3);
  });
  it('tells The Debt once each, as the money comes in, and closes it', () => {
    const s = build('quick').sim;
    expect(hear(s)).toHaveLength(1); expect(hear(s)).toHaveLength(0);
    for (const n of [1200, 2600, 4000]) { s.state.stats.weedCash = n; expect(hear(s)).toHaveLength(1); }
    s.state.stats.weedCash = 5000; watchScenario(s);
    expect(plotOf(s)!.closing(s)[0]).toContain('Sal');
  });
  it('tells nothing to a game begun before the stories', () => {
    const s = build('quick').sim; delete s.state.x.scenario.told;
    expect(nextScene(s)).toBeNull(); expect(runName(s)).toBe('Grow house');
  });
  it.each(['brick-100', 'neon-214', 'harbor-7'])('takes the nearest gang off the board in New Blood (%s)', seed => {
    const s = build('medium', seed).sim, g = s.state.x.scenario.locked as Gang;
    expect(outfitOf(s, g).gone).toBeTruthy(); expect(shopsOf(s, g)).toHaveLength(0); expect(outfitOf(s, g).members).toHaveLength(0);
    expect(hear(s)[0]).toContain(s.factionName(g));
    s.advance(48); expect(shopsOf(s, g)).toHaveLength(0);
  });
  const gang = (s: Sim) => {
    const c = s.state.x.rivals.crews.find(q => !q.hustle && q.state === 'here')!;
    bossOfCrew(s, c).rel = 20; back(s, c); const r = riseOf(s, c)!; stageUp(s, c, r); stageUp(s, c, r);
    while (r.more.length < 2) r.more.push(s.city.corners[c.corner].adj[r.more.length]);
    r.shape.muscle = 60; r.loyalty = 90;
    return forces(s)[0];
  };
  const toWar = () => {
    const g = build('full'), s = g.sim;
    expect(hear(s)).toHaveLength(1);
    s.state.stats.weedCash = 5000; watchScenario(s);
    const heard = hear(s); expect(heard.at(-1)).toContain('found behind the bar');
    days(s, 1); expect(hear(s)[0]).toContain('Kroll'); days(s, 1); hear(s);
    const f = gang(s); watchScenario(s); expect(sendCrew(s, s.state.x.scenario.target as Gang).ok).toBe(true); expect(f).toBeTruthy();
    hear(s); days(s, 1); expect(hear(s).some(t => t.includes('Kroll drinks'))).toBe(true);
    return g;
  };
  it('kills the cousin, keeps the bar buying and puts the player on the agents’ leash', () => {
    const g = build('full'), s = g.sim, kin = s.state.x.scenario.kin!;
    const bar = s.state.people.find(p => p.first === kin && p.memory.some(m => m.text.startsWith('Family')))!;
    hear(s); s.state.stats.weedCash = 5000; watchScenario(s); hear(s);
    expect(bar.first).toBe('Dolores'); expect(s.canDeal(s.bizAt(bar.lot)!)).toBe(true);
    days(s, 1); hear(s); s.state.dirty = 2000; days(s, AGENT.every); leash(s); expect(s.state.dirty).toBe(1800);
  });
  it('wants the target finished, and won\'t take an alliance with them, and Kroll there to be taken out during the war', () => {
    const g = toWar(), s = g.sim, run = s.state.x.scenario;
    const G = run.target as Gang, other = ([1, 2, 3, 4] as Gang[]).find(q => q !== G && !outfitOf(s, q).gone)!;
    remember(s, G, 'kept'); remember(s, G, 'kept'); for (let i = 0; i < 3; i++) remember(s, G, 'truce'); seal(s, G, 'pact', other); expect(opinion(s, G).total).toBeGreaterThanOrEqual(BOSS.loyal); expect(standing(s)).toContain(G);
    const at = lotPoint(s.city.lots[run.agent!.lot], 3); Object.assign(g.player, { x: at.x, z: at.z });
    krollOut(g); const kroll = g.crowd.list.find(a => a.kept === 'kroll')!; expect(kroll.title).toBe(AGENT.name);
    const file = s.state.x.feds.file; g.crowd.hurt(kroll, 999, true); krollOut(g);
    expect(run.agent!.down).toBeGreaterThan(0); expect(run.leash).toBeUndefined(); expect(s.state.x.feds.file).toBeGreaterThanOrEqual(Math.min(100, file + 1));
    s.state.x.war.over = { outcome: 'won', day: s.state.day, due: 0, closed: true, text: '' };
    expect(plotOf(s)!.closing(s)[1]).toContain('Kroll is gone');
  });
});
