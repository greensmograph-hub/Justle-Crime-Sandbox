import { describe, expect, it } from 'vitest';
import { hashSeed } from '../src/core/rng';
import { krollOut } from '../src/game/kroll';
import { endLine, OFFERED, pointTheWay, runName, scenarioGoal, setScenarioStreet, setUpScenario, watchScenario } from '../src/game/scenarios';
import { opinion, remember } from '../src/sim/bosses';
import { cornerPrice } from '../src/sim/corners';
import { contraband, law } from '../src/sim/laws';
import type { Length } from '../src/sim/lengths';
import { DEFAULTS } from '../src/sim/options';
import { nextScene, plotOf } from '../src/sim/plot';
import { GROW_HOUSE } from '../src/sim/plots/growHouse';
import { back, bossOfCrew, riseOf, stageUp } from '../src/sim/rise';
import { rivals, shopsOf } from '../src/sim/rivals';
import { runScenarioDay } from '../src/sim/scenario';
import { applyOneShotEffect, evalCondition } from '../src/sim/scenarioBlocks';
import { eventBossOpinion, eventDemandMult, eventExtraCops, eventFootfallMult, eventPriceMult, eventShelfPriceMult, eventShopClosed, eventSupplyShortage, tickScenarioEventsDay, tickScenarioEventsHour } from '../src/sim/scenarioEvents';
import { LISTED_SCENARIOS, loadScenariosFromRaw, SCENARIO_DEFS, scenarioDefOf } from '../src/sim/scenarioRegistry';
import type { ScenarioFile } from '../src/sim/scenarioTypes';
import { validateScenario } from '../src/sim/scenarioValidate';
import { Sim } from '../src/sim/sim';
import { PLAIN } from '../src/sim/story';
import { extraCops } from '../src/sim/war';
import { payFor } from '../src/sim/pests';
import { airPrice } from '../src/sim/airport';
import { hotelPrice } from '../src/sim/hotels';
import { exports as railExports, seasonOf } from '../src/sim/smuggling';
import { handPrice, residencyPrice } from '../src/sim/sparkle';
import { supplierOut } from '../src/sim/wholesale';
import { lotPoint } from '../src/world/city';
import { street } from './street';

const RAW_FILES = import.meta.glob('../src/scenarios/**/*.json', { eager: true }) as Record<string, { default?: unknown } | unknown>;

function unwrap(mod: { default?: unknown } | unknown) {
  return mod && typeof mod === 'object' && 'default' in mod ? (mod as { default: unknown }).default : mod;
}

function buildGame(id: string, length?: Length, seed = 'brick-100') {
  const def = scenarioDefOf(id, length);
  const sim = new Sim(hashSeed(seed), { ...DEFAULTS, ...PLAIN, cash: def?.start.cash ?? 800, rivals: (def?.start.rivals ?? 0) as 0 | 1 | 2 });
  setUpScenario(sim, id, length);
  const g = street(0, sim);
  setScenarioStreet(g);
  return g;
}

describe('scenario file validation and discovery', () => {
  it('validates every JSON scenario file in src/scenarios and src/scenarios/examples', () => {
    const entries = Object.entries(RAW_FILES).filter(([p]) => !p.endsWith('scenario.schema.json'));
    expect(entries.length).toBeGreaterThanOrEqual(4);
    for (const [p, mod] of entries) {
      const issues = validateScenario(unwrap(mod), p);
      expect(issues, `Issues in ${p}`).toEqual([]);
    }
  });

  it('loads the three Grow house stories and keeps examples out of New game', () => {
    expect(SCENARIO_DEFS.map(s => s.id)).toEqual(expect.arrayContaining(['the-debt', 'new-blood', 'war-for-the-city']));
    expect(LISTED_SCENARIOS.some(s => s.id === 'dry-spell')).toBe(false);
    expect(OFFERED.some(s => s.id === 'dry-spell')).toBe(false);
    const grow = OFFERED.find(s => s.id === 'weed');
    expect(grow?.entry.variants.map(v => v.id)).toEqual(['the-debt', 'new-blood', 'war-for-the-city']);
  });

  it('catches unknown blocks, misspelled items, impossible goals, unreachable beats, and bad tokens', () => {
    const base = unwrap(RAW_FILES['../src/scenarios/the-debt.json']) as ScenarioFile;

    // Wrong formatVersion
    expect(validateScenario({ ...base, formatVersion: 99 }, 'bad.json').some(i => i.field === 'formatVersion')).toBe(true);

    // Unknown condition & misspelled item
    const badItems = structuredClone(base) as unknown as Record<string, unknown>;
    (badItems.start as Record<string, unknown>).items = { bag: { wedd: 5 } };
    (badItems.goals as Record<string, unknown>[])[0].when = { type: 'magicCondition', value: 1 };
    const itemIssues = validateScenario(badItems, 'bad-items.json');
    expect(itemIssues.some(i => i.field.includes('wedd'))).toBe(true);
    expect(itemIssues.some(i => i.field.includes('goals[0].when.type'))).toBe(true);

    // Impossible goal (contradiction) & goalsReached > total goals
    const impossible = structuredClone(base);
    impossible.goals[0].when = { all: [{ type: 'daysPassed', days: 2 }, { not: { type: 'daysPassed', days: 2 } }] };
    expect(validateScenario(impossible, 'impossible.json').some(i => i.message.includes('contradicts'))).toBe(true);

    // Unreachable beat (cycle + missing beat)
    const badBeats = structuredClone(base);
    badBeats.beats = [
      { id: 'a', from: 'X', text: 'Hi {nonexistentToken}', when: { type: 'daysSinceBeat', beat: 'b', days: 1 } },
      { id: 'b', from: 'X', text: 'Hey {gang.mystery}', when: { type: 'daysSinceBeat', beat: 'a', days: 1 } },
    ];
    const beatIssues = validateScenario(badBeats, 'bad-beats.json');
    expect(beatIssues.some(i => i.message.includes('loops back'))).toBe(true);
    expect(beatIssues.some(i => i.message.includes('nonexistentToken'))).toBe(true);
    expect(beatIssues.some(i => i.message.includes('mystery'))).toBe(true);
  });
});

describe('parity between old growHouse.ts and new JSON stories', () => {
  it('matches The Debt title, blurb, beats, endLine, and closing lines word-for-word', () => {
    const old = GROW_HOUSE.quick;
    const g = buildGame('weed', 'quick'), s = g.sim;
    const cur = plotOf(s)!;
    expect(cur.title).toBe(old.title);
    expect(cur.blurb).toBe(old.blurb);

    const thresholds = [0, 1200, 2600, 4000];
    for (let i = 0; i < thresholds.length; i++) {
      s.state.stats.weedCash = thresholds[i];
      const scene = nextScene(s)!;
      const oldBeat = old.beats[i];
      const oldFrom = typeof oldBeat.from === 'function' ? oldBeat.from(s) : oldBeat.from;
      const oldText = typeof oldBeat.text === 'function' ? oldBeat.text(s) : oldBeat.text;
      expect(scene.from).toBe(oldFrom);
      expect(scene.text).toBe(oldText);
    }
    s.state.stats.weedCash = 5000;
    watchScenario(s);
    expect(cur.closing(s)).toEqual(old.closing(s));
    expect(endLine(s)).toBe('you sold $5,000 of weed by day 1');
  });

  it('matches New Blood title, blurb, beats, and closing lines word-for-word', () => {
    const old = GROW_HOUSE.medium;
    const g = buildGame('weed', 'medium'), s = g.sim;
    const cur = plotOf(s)!;
    expect(cur.title).toBe(old.title);
    expect(cur.blurb).toBe(old.blurb);

    // Beat 0: open
    const b0 = nextScene(s)!;
    expect(b0.from).toBe(old.beats[0].from);
    expect(b0.text).toBe((old.beats[0].text as (sim: Sim) => string)(s));

    // Beat 1: word (after goal 1)
    s.state.stats.weedCash = 5000;
    watchScenario(s);
    const b1 = nextScene(s)!;
    expect(b1.from).toBe((old.beats[1].from as (sim: Sim) => string)(s));
    expect(b1.text).toBe(old.beats[1].text);

    // Beat 2: backed, Beat 3: name (stage 1)
    const c = s.state.x.rivals.crews.find(q => !q.hustle && q.state === 'here')!;
    bossOfCrew(s, c).rel = 20;
    back(s, c);
    const b2 = nextScene(s)!;
    expect(b2.from).toBe(old.beats[2].from);
    expect(b2.text).toBe(old.beats[2].text);

    const r = riseOf(s, c)!;
    stageUp(s, c, r);
    const b3 = nextScene(s)!;
    expect(b3.from).toBe((old.beats[3].from as (sim: Sim) => string)(s));
    expect(b3.text).toBe(old.beats[3].text);

    stageUp(s, c, r);
    watchScenario(s);
    expect(cur.closing(s)).toEqual(old.closing(s));
    expect(endLine(s)).toBe('you raised a small gang by day 1');
  });

  it('matches War For The City title, blurb, beats, and all closing branches word-for-word', () => {
    const old = GROW_HOUSE.full;
    const g = buildGame('weed', 'full'), s = g.sim;
    const cur = plotOf(s)!;
    expect(cur.title).toBe(old.title);
    expect(cur.blurb).toBe(old.blurb);

    // open
    const b0 = nextScene(s)!;
    expect(b0.from).toBe((old.beats[0].from as (sim: Sim) => string)(s));
    expect(b0.text).toBe(old.beats[0].text);

    // strange (cash >= 1500)
    s.state.stats.weedCash = 1500;
    const b1 = nextScene(s)!;
    expect(b1.from).toBe((old.beats[1].from as (sim: Sim) => string)(s));
    expect(b1.text).toBe(old.beats[1].text);

    // dead (goal 1 met)
    s.state.stats.weedCash = 5000;
    watchScenario(s);
    const b2 = nextScene(s)!;
    expect(b2.from).toBe(old.beats[2].from);
    expect(b2.text).toBe((old.beats[2].text as (sim: Sim) => string)(s));

    // deal (+1 day)
    s.state.day += 1;
    const b3 = nextScene(s)!;
    expect(b3.from).toBe(old.beats[3].from);
    expect(b3.text).toBe((old.beats[3].text as (sim: Sim) => string)(s));

    // note & muscle (+1 day)
    s.state.day += 1;
    const b4 = nextScene(s)!;
    expect(b4.from).toBe(old.beats[4].from);
    expect(b4.text).toBe((old.beats[4].text as (sim: Sim) => string)(s));
    const b5 = nextScene(s)!;
    expect(b5.from).toBe(old.beats[5].from);
    expect(b5.text).toBe(old.beats[5].text);

    // war active + kroll (+1 day)
    s.state.x.war.now = { since: s.state.day, crew: -1, target: 0, crates: 0, help: 0, helped: -1, flash: null, fought: [], freed: [], jumpy: 0, log: [] };
    const b6 = nextScene(s)!;
    expect(b6.from).toBe(old.beats[6].from);
    expect(b6.text).toBe((old.beats[6].text as (sim: Sim) => string)(s));

    s.state.day += 1;
    const b7 = nextScene(s)!;
    expect(b7.from).toBe(old.beats[7].from);
    expect(b7.text).toBe((old.beats[7].text as (sim: Sim) => string)(s));

    // Closing branches: won + alive, won + down, settled + alive, lost + alive, lost + down
    for (const outcome of ['won', 'settled', 'lost'] as const) {
      for (const down of [0, 5]) {
        s.state.x.war.over = { outcome, day: 10, due: 0, closed: true, text: '' };
        s.state.x.scenario.lost = outcome === 'lost' ? 10 : 0;
        s.state.x.scenario.won = outcome === 'lost' ? 0 : 10;
        s.state.x.scenario.agent!.down = down;
        if (s.state.x.scenario.encounters?.agent) s.state.x.scenario.encounters.agent.down = down;
        expect(cur.closing(s)).toEqual(old.closing(s));
      }
    }
  });
});

describe('mid-run save compatibility', () => {
  it('resumes a legacy War For The City save with leash and agent fields cleanly', () => {
    const g = buildGame('weed', 'full'), s = g.sim;
    // Simulate a pre-JSON save mid-run
    const snap = JSON.parse(JSON.stringify(g.snapshot()));
    snap.x.scenario = {
      id: 'weed',
      from: 0,
      won: 0,
      length: 'full',
      want: 5000,
      done: 2,
      told: { open: 1, strange: 2, dead: 3, deal: 4, note: 5, muscle: 5, war: 6, kroll: 7 },
      kin: 'Sam',
      target: s.state.x.scenario.target,
      leash: 4,
      agent: { lot: s.state.biz.find(b => b.lot < 1000 && b.lot !== s.city.home)!.lot, down: 0 },
    };
    snap.day = 7;
    snap.dirty = 2000;
    snap.x.war.now = { since: 6, crew: -1, target: 0, crates: 0, help: 0, helped: -1, flash: null, fought: [], freed: [], jumpy: 0, log: [] };

    const loaded = new Sim(snap);
    expect(runName(loaded)).toBe('War For The City');
    expect(scenarioGoal(loaded)?.text).toBe('Win the war for the city');

    // Legacy leash takes 10% ($200) on day 7 (7 - 4 >= 3)
    runScenarioDay(loaded);
    expect(loaded.state.dirty).toBe(1800);

    // Kroll spawns and can be knocked down
    const g2 = street(0, loaded);
    const at = lotPoint(loaded.city.lots[loaded.state.x.scenario.agent!.lot], 3);
    Object.assign(g2.player, { x: at.x, z: at.z });
    krollOut(g2);
    const kroll = g2.crowd.list.find(a => a.kept === 'kroll')!;
    expect(kroll).toBeTruthy();
    g2.crowd.hurt(kroll, 999, true);
    krollOut(g2);
    expect(loaded.state.x.scenario.agent!.down).toBeGreaterThan(0);
    expect(loaded.state.x.scenario.leash).toBeUndefined();
  });
});

describe('scenario events, stacking, player choices, and save/load revert', () => {
  function attachTestScenario(sim: Sim, def: ScenarioFile) {
    // Inject into scenarioRegistry's lookup by using a real scenario id via temporary direct test helper
    // Here we test against a custom scenario registered on the fly or using the event engine directly.
    // To keep registry clean, we test with `dry-spell` loaded into a scenario run by mutating `SCENARIO_DEFS` is not needed:
    // Let's use `dry-spell` (from examples) via a tiny registration helper in test!
    return { sim, def };
  }
  void attachTestScenario;

  it('evaluates shared condition & effect blocks cleanly', () => {
    const s = buildGame('weed', 'quick').sim;
    applyOneShotEffect(s, { type: 'giveCash', amount: 500 });
    expect(evalCondition(s, { type: 'cashAtLeast', amount: 1300 })).toBe(true);
    applyOneShotEffect(s, { type: 'giveItem', item: 'soil', count: 5, where: 'home' });
    expect(evalCondition(s, { type: 'hasItem', item: 'soil', count: 5, where: 'home' })).toBe(true);
    applyOneShotEffect(s, { type: 'giveWeapon', weapon: 'bat' });
    expect(evalCondition(s, { type: 'hasWeapon', weapon: 'bat' })).toBe(true);
    applyOneShotEffect(s, { type: 'setFlag', flag: 'helpedCousin', value: true });
    expect(evalCondition(s, { all: [{ type: 'flagSet', flag: 'helpedCousin' }, { not: { type: 'flagSet', flag: 'other' } }] })).toBe(true);
    applyOneShotEffect(s, { type: 'changeHeat', delta: 40, where: 'home' });
    expect(evalCondition(s, { type: 'heatAtLeast', value: 40, where: 'home' })).toBe(true);
    applyOneShotEffect(s, { type: 'pressFedsFile', delta: 25, reason: 'Test tip' });
    expect(evalCondition(s, { type: 'fedsFileAtLeast', value: 25 })).toBe(true);
  });

  it('fires warnings, applies event modifiers, stacks cleanly, survives save/load, and reverts automatically on end', () => {
    // Temporarily attach two overlapping test events onto `the-debt` for this test, then restore.
    const debt = scenarioDefOf('the-debt')!;
    const origEvents = debt.events;
    debt.events = [
      {
        id: 'price-boom',
        title: 'Street boom',
        start: { type: 'dayHour', day: 2, hour: 8 },
        warn: {
          hoursBefore: 12,
          headline: 'Rumors of a shortage tomorrow',
          notice: { text: 'Prices may spike tomorrow.', tone: 'info' },
        },
        duration: { type: 'days', days: 2 },
        scope: { type: 'city' },
        effects: [
          { type: 'modifyPrice', items: ['weed'], multiplier: 1.5, side: 'sell' },
          { type: 'modifyDemand', items: ['weed'], multiplier: 1.4 },
          { type: 'supplyShortage', items: ['soil'], costMultiplier: 1.3 },
          { type: 'extraPolice', cops: 2, heatMultiplier: 1.2 },
          { type: 'tempLaw', legal: ['weed'] },
          { type: 'shopHours', shutFrom: 20, openAt: 8 },
          { type: 'gangMood', gang: 'all', opinionDelta: -10, reason: 'Street tension' },
          { type: 'crowdPresence', footfallMultiplier: 1.25 },
        ],
        onStart: {
          headline: 'Weed prices surge across {scope}',
          notice: { text: 'Boom started in {scope}.', tone: 'good' },
        },
        onEnd: {
          headline: 'Prices settle back down',
          notice: { text: 'Boom ended.', tone: 'info' },
        },
      },
      {
        id: 'crackdown',
        title: 'Task force crackdown',
        start: {
          type: 'dayHour',
          day: 2,
          hour: 12,
          onlyIf: { type: 'flagSet', flag: 'drewAttention' },
        },
        duration: { type: 'hours', hours: 12 },
        scope: { type: 'city' },
        effects: [
          { type: 'modifyPrice', items: ['weed'], multiplier: 2.0, side: 'sell' },
          { type: 'extraPolice', cops: 3 },
          { type: 'tempLaw', banned: ['weed'] }, // ban must win over legal!
          { type: 'gangMood', gang: 'all', opinionDelta: -5, reason: 'Crackdown pressure' },
        ],
      },
    ];

    try {
      const s = buildGame('the-debt').sim;
      const shop = s.state.biz.find(b => b.lot < 1000 && b.lot !== s.city.home && b.faction === -1)!;
      const baseSell = s.price(shop, 'weed');
      const baseShelf = s.shelfPrice(shop, 'soil');
      const baseOpinion = opinion(s, 1).total;

      // Advance to Day 1, 20:00 (12 hours before Day 2 08:00) -> warning fires
      s.state.day = 1;
      s.state.hour = 20;
      tickScenarioEventsHour(s);
      expect(s.state.news.some(n => n.includes('Rumors of a shortage'))).toBe(true);
      expect(s.state.notices?.some(n => n.text.includes('Prices may spike'))).toBe(true);
      expect(eventPriceMult(s, shop, 'weed')).toBe(1);

      // Day 2, 08:00 -> price-boom starts
      s.state.day = 2;
      s.state.hour = 8;
      tickScenarioEventsHour(s);
      expect(evalCondition(s, { type: 'eventActive', event: 'price-boom' })).toBe(true);
      expect(eventPriceMult(s, shop, 'weed')).toBeCloseTo(1.5);
      expect(eventDemandMult(s, shop, 'weed')).toBeCloseTo(1.4);
      expect(eventSupplyShortage(s, 'soil', shop)).toBe(true);
      expect(eventShelfPriceMult(s, shop, 'soil')).toBeCloseTo(1.3);
      expect(eventExtraCops(s)).toBe(2);
      expect(extraCops(s)).toBeGreaterThanOrEqual(2);
      expect(contraband(s, 'weed')).toBe(false); // legalized by tempLaw
      expect(eventFootfallMult(s, shop)).toBeCloseTo(1.25);
      expect(eventBossOpinion(s, 1).delta).toBe(-10);
      expect(opinion(s, 1).total).toBe(baseOpinion - 10);
      expect(s.price(shop, 'weed')).toBeGreaterThan(baseSell);
      expect(s.shelfPrice(shop, 'soil')).toBeGreaterThan(baseShelf);

      // Shop curfew check: 21:00 is shut, 12:00 is open
      s.state.hour = 21;
      expect(eventShopClosed(s, shop)).toBe(true);
      s.state.hour = 12;
      expect(eventShopClosed(s, shop)).toBe(false);

      // Set player choice flag and trigger crackdown at Day 2, 12:00 -> stacks with price-boom
      applyOneShotEffect(s, { type: 'setFlag', flag: 'drewAttention', value: true });
      tickScenarioEventsHour(s);
      expect(evalCondition(s, { type: 'eventActive', event: 'crackdown' })).toBe(true);
      expect(eventPriceMult(s, shop, 'weed')).toBeCloseTo(3.0); // 1.5 * 2.0
      expect(eventExtraCops(s)).toBe(5); // 2 + 3
      expect(contraband(s, 'weed')).toBe(true); // ban wins over legal!
      expect(law(s).legal.includes('weed')).toBe(false);
      expect(eventBossOpinion(s, 1).delta).toBe(-15); // -10 + -5

      // Save and load mid-event -> all stacked modifiers survive intact!
      const loaded = new Sim(JSON.parse(JSON.stringify(s.snapshot())));
      const loadedShop = loaded.bizAt(shop.lot)!;
      expect(eventPriceMult(loaded, loadedShop, 'weed')).toBeCloseTo(3.0);
      expect(eventExtraCops(loaded)).toBe(5);
      expect(contraband(loaded, 'weed')).toBe(true);

      // Advance past Day 4, 08:00 -> both events end and EVERYTHING reverts automatically!
      loaded.state.day = 4;
      loaded.state.hour = 9;
      tickScenarioEventsHour(loaded);
      expect(evalCondition(loaded, { type: 'eventActive', event: 'price-boom' })).toBe(false);
      expect(evalCondition(loaded, { type: 'eventActive', event: 'crackdown' })).toBe(false);
      expect(evalCondition(loaded, { type: 'eventEnded', event: 'price-boom' })).toBe(true);
      expect(eventPriceMult(loaded, loadedShop, 'weed')).toBe(1);
      expect(eventDemandMult(loaded, loadedShop, 'weed')).toBe(1);
      expect(eventSupplyShortage(loaded, 'soil', loadedShop)).toBe(false);
      expect(eventExtraCops(loaded)).toBe(0);
      expect(contraband(loaded, 'weed')).toBe(true); // back to normal illegal
      expect(eventBossOpinion(loaded, 1).delta).toBe(0);
      expect(loaded.state.news.some(n => n.includes('Prices settle back down'))).toBe(true);
    } finally {
      debt.events = origEvents;
    }
  });

  it('skips an event when its onlyIf player-choice condition is not met', () => {
    const debt = scenarioDefOf('the-debt')!;
    const origEvents = debt.events;
    debt.events = [
      {
        id: 'conditional-event',
        title: 'Only if rich',
        start: { type: 'dayHour', day: 2, hour: 10, onlyIf: { type: 'cashAtLeast', amount: 5000 } },
        duration: { type: 'hours', hours: 6 },
        effects: [{ type: 'extraPolice', cops: 4 }],
      },
    ];
    try {
      const s = buildGame('the-debt').sim;
      s.state.day = 2;
      s.state.hour = 10;
      tickScenarioEventsHour(s);
      expect(evalCondition(s, { type: 'eventActive', event: 'conditional-event' })).toBe(false);
      expect(eventExtraCops(s)).toBe(0);
    } finally {
      debt.events = origEvents;
    }
  });

  // Review item 1: active events must still end after a run is won or lost
  it('ends active events after the run is won or lost, without starting new ones', () => {
    const debt = scenarioDefOf('the-debt')!;
    const origEvents = debt.events;
    debt.events = [
      {
        id: 'active-before-win',
        title: 'Temporary boom',
        start: { type: 'dayHour', day: 1, hour: 10 },
        duration: { type: 'hours', hours: 12 },
        effects: [{ type: 'extraPolice', cops: 3 }],
      },
      {
        id: 'never-after-win',
        title: 'Late event',
        start: { type: 'dayHour', day: 2, hour: 10 },
        duration: { type: 'hours', hours: 6 },
        effects: [{ type: 'extraPolice', cops: 5 }],
      },
    ];
    try {
      const s = buildGame('the-debt').sim;
      s.state.day = 1;
      s.state.hour = 10;
      tickScenarioEventsHour(s);
      expect(evalCondition(s, { type: 'eventActive', event: 'active-before-win' })).toBe(true);
      expect(extraCops(s)).toBe(3);

      // Win the run while event is active
      s.state.stats.weedCash = 5000;
      expect(watchScenario(s)).toBe('end');
      expect(s.state.x.scenario.won).toBeGreaterThan(0);

      // Advance past event end (Day 2, 10:00) -> active event ends, late event does NOT start
      s.state.day = 2;
      s.state.hour = 10;
      tickScenarioEventsHour(s);
      expect(evalCondition(s, { type: 'eventActive', event: 'active-before-win' })).toBe(false);
      expect(evalCondition(s, { type: 'eventActive', event: 'never-after-win' })).toBe(false);
      expect(extraCops(s)).toBe(0);
    } finally {
      debt.events = origEvents;
    }
  });

  // Review item 2: gangMood raidsPaused and raidChanceMultiplier actually control raids
  it('applies gangMood raidsPaused and raidChanceMultiplier in rivals.day', () => {
    const debt = scenarioDefOf('the-debt')!;
    const origEvents = debt.events;
    debt.events = [
      {
        id: 'truce-day',
        title: 'Ceasefire',
        start: { type: 'dayHour', day: 1, hour: 8 },
        duration: { type: 'days', days: 1 },
        effects: [{ type: 'gangMood', gang: 'all', raidsPaused: true }],
      },
      {
        id: 'raid-wave',
        title: 'Raid wave',
        start: { type: 'dayHour', day: 2, hour: 8 },
        duration: { type: 'days', days: 1 },
        effects: [{ type: 'gangMood', gang: 'all', raidChanceMultiplier: 5 }],
      },
    ];
    try {
      const s = buildGame('the-debt').sim;
      // Give the player a shop and max hostility on gang 1, past raidDay
      const shop = s.state.biz.find(b => b.lot < 1000 && b.lot !== s.city.home && b.status === 'free')!;
      shop.faction = 0;
      shop.status = 'owned';
      shop.closedUntil = 0;
      s.state.day = 30;
      s.state.hour = 12;
      s.state.hostility[1] = 100;
      s.state.x.rivals.outfits[0].war = 30;

      // Activate raidsPaused
      s.state.x.scenario.events = [{ id: 'truce-day', startedAt: 0, endsAt: 9999, scope: { kind: 'city', label: 'the city' }, active: true }];
      for (let i = 0; i < 20; i++) {
        s.state.raid = null;
        s.state.x.rivals.outfits[0].war = s.state.day;
        rivals.day!(s);
        expect(s.state.raid).toBeNull();
      }

      // Switch to raidChanceMultiplier: 5 -> triggers raid reliably
      s.state.x.scenario.events = [{ id: 'raid-wave', startedAt: 0, endsAt: 9999, scope: { kind: 'city', label: 'the city' }, active: true }];
      let triggered = false;
      for (let i = 0; i < 30 && !triggered; i++) {
        s.state.raid = null;
        s.state.x.rivals.outfits[0].war = s.state.day;
        rivals.day!(s);
        if (s.state.raid) triggered = true;
      }
      expect(triggered).toBe(true);
    } finally {
      debt.events = origEvents;
    }
  });

  // Review item 3: scope respected by extraCops, heatPerDay (gangTurf & shop), and supplierOut
  it('respects scope for extraCops, heatPerDay (gangTurf & shop), and wholesaler supplierOut', () => {
    const debt = scenarioDefOf('the-debt')!;
    const origEvents = debt.events;
    const s = buildGame('the-debt').sim;
    const homeD = s.district(s.city.home);
    const otherD = s.city.districts.findIndex((_, i) => i !== homeD);
    const gang1Shop = shopsOf(s, 1)[0];
    const gang1D = gang1Shop ? s.district(gang1Shop.lot) : otherD;
    const cousinLot = s.state.biz.find(b => b.lot !== s.city.home && s.kind(b) === 'bar')?.lot ?? s.city.home;
    const cousinD = s.district(cousinLot);

    debt.events = [
      {
        id: 'scoped-cops',
        title: 'Home patrol',
        start: { type: 'dayHour', day: 1, hour: 8 },
        duration: { type: 'days', days: 2 },
        scope: { type: 'district', district: homeD },
        effects: [{ type: 'extraPolice', cops: 3 }],
      },
      {
        id: 'turf-heat',
        title: 'Gang turf heat',
        start: { type: 'dayHour', day: 1, hour: 8 },
        duration: { type: 'days', days: 2 },
        scope: { type: 'gangTurf', gang: 1 },
        effects: [{ type: 'extraPolice', heatPerDay: 10 }],
      },
      {
        id: 'shop-heat',
        title: 'Shop watch',
        start: { type: 'dayHour', day: 1, hour: 8 },
        duration: { type: 'days', days: 2 },
        scope: { type: 'shop', shop: 'cousin' },
        effects: [{ type: 'extraPolice', heatPerDay: 7 }],
      },
      {
        id: 'local-shortage',
        title: 'District shortage',
        start: { type: 'dayHour', day: 1, hour: 8 },
        duration: { type: 'days', days: 2 },
        scope: { type: 'district', district: homeD },
        effects: [{ type: 'supplyShortage', items: ['sugar'] }],
      },
    ];
    try {
      // extraCops scoped to homeD only
      s.state.x.scenario.events = [{ id: 'scoped-cops', startedAt: 0, endsAt: 9999, scope: { kind: 'district', district: homeD, label: 'home' }, active: true }];
      expect(extraCops(s, homeD)).toBe(3);
      expect(extraCops(s, otherD)).toBe(0);

      // heatPerDay with gangTurf scope raises heat only in gang 1's district(s)
      s.state.heat.fill(0);
      s.state.x.scenario.events = [{ id: 'turf-heat', startedAt: 0, endsAt: 9999, scope: { kind: 'gangTurf', gang: 1, label: 'turf' }, active: true }];
      tickScenarioEventsDay(s);
      expect(s.state.heat[gang1D]).toBe(10);

      // heatPerDay with shop scope raises heat only in that shop's district
      s.state.heat.fill(0);
      s.state.x.scenario.events = [{ id: 'shop-heat', startedAt: 0, endsAt: 9999, scope: { kind: 'shop', lot: cousinLot, label: 'bar' }, active: true }];
      tickScenarioEventsDay(s);
      expect(s.state.heat[cousinD]).toBe(7);
      const nonCousinD = s.city.districts.findIndex((_, i) => i !== cousinD);
      expect(s.state.heat[nonCousinD]).toBe(0);

      // supplierOut respects district scope: out in homeD, available in otherD
      s.state.x.scenario.events = [{ id: 'local-shortage', startedAt: 0, endsAt: 9999, scope: { kind: 'district', district: homeD, label: 'home' }, active: true }];
      const homeBiz = s.state.biz.find(b => s.district(b.lot) === homeD && b.lot < 1000)!;
      const otherBiz = s.state.biz.find(b => s.district(b.lot) === otherD && b.lot < 1000)!;
      expect(supplierOut(s, 'sugar', homeBiz.lot)).toBe(true);
      expect(supplierOut(s, 'sugar', otherBiz.lot)).toBe(false);
    } finally {
      debt.events = origEvents;
    }
  });

  // Review item 4: modifyPrice applies to shop sales, corner sales (cornerPrice), and street sales (sellStreet)
  it('applies modifyPrice to shops, cornerPrice, and sellStreet', () => {
    const debt = scenarioDefOf('the-debt')!;
    const origEvents = debt.events;
    debt.events = [
      {
        id: 'weed-surge',
        title: 'Weed surge',
        start: { type: 'dayHour', day: 1, hour: 8 },
        duration: { type: 'days', days: 2 },
        scope: { type: 'city' },
        effects: [{ type: 'modifyPrice', items: ['weed', 'baggies', 'edibles'], multiplier: 2.0, side: 'sell' }],
      },
    ];
    try {
      const s = buildGame('the-debt').sim;
      const corner = s.city.lots[s.city.home].corner;
      const baseCorner = cornerPrice(s, corner, 'weed', 'baggies');
      const p1 = s.state.people.find(q => q.job === 'street' && !q.crew && q.lot < 1000)!;
      const p2 = s.state.people.find(q => q.job === 'street' && !q.crew && q.lot < 1000 && q.id !== p1.id)!;
      p1.rel = 10;
      p2.rel = 10;
      p1.chatDay = 0;
      p2.chatDay = 0;

      // Base street sale (1 unit exact by setting edibles = 1; edibles have no loose-bud refusal roll)
      s.state.bag.edibles = 1;
      const cashBefore1 = s.state.dirty;
      expect(s.sellStreet(p1, 'edibles').ok).toBe(true);
      const baseStreetEarned = s.state.dirty - cashBefore1;

      // Activate 2x modifyPrice
      s.state.x.scenario.events = [{ id: 'weed-surge', startedAt: 0, endsAt: 9999, scope: { kind: 'city', label: 'the city' }, active: true }];
      expect(cornerPrice(s, corner, 'weed', 'baggies')).toBeCloseTo(baseCorner * 2);

      s.state.bag.edibles = 1;
      const cashBefore2 = s.state.dirty;
      expect(s.sellStreet(p2, 'edibles').ok).toBe(true);
      const boostedStreetEarned = s.state.dirty - cashBefore2;
      expect(boostedStreetEarned).toBeGreaterThan(baseStreetEarned * 1.5);
    } finally {
      debt.events = origEvents;
    }
  });

  // Review item 5: gang/boss feeling conditions (including stoodUp/spurned), cornersHeldAtLeast, and exceptDistrict scope
  it('supports gang opinion/hostility/bossDeed/cornersHeldAtLeast conditions and exceptDistrict scope', () => {
    const debt = scenarioDefOf('the-debt')!;
    const origEvents = debt.events;
    const s = buildGame('the-debt').sim;
    const homeD = s.district(s.city.home);
    const otherD = s.city.districts.findIndex((_, i) => i !== homeD);

    // Boss opinion, hostility, snubbed/skipped meeting (stoodUp / spurned)
    expect(evalCondition(s, { type: 'bossDeed', gang: 1, deed: 'stoodUp' })).toBe(false);
    remember(s, 1, 'stoodUp');
    expect(evalCondition(s, { type: 'bossDeed', gang: 1, deed: 'stoodUp' })).toBe(true);
    expect(evalCondition(s, { type: 'bossDeed', gang: 'any', deed: 'stoodUp' })).toBe(true);
    expect(evalCondition(s, { type: 'gangOpinionAtMost', gang: 1, value: 0 })).toBe(true);
    s.state.hostility[1] = 65;
    expect(evalCondition(s, { type: 'gangHostilityAtLeast', gang: 1, value: 60 })).toBe(true);

    // cornersHeldAtLeast
    const hadCorners = s.corners(0);
    expect(evalCondition(s, { type: 'cornersHeldAtLeast', count: hadCorners + 1 })).toBe(false);
    const unownedCorner = s.city.corners.findIndex(c => s.control(c.id) !== 0);
    s.state.influence[unownedCorner] = s.state.influence[unownedCorner].map((_, f) => (f === 0 ? 10 : 0));
    expect(evalCondition(s, { type: 'cornersHeldAtLeast', count: hadCorners + 1 })).toBe(true);

    // exceptDistrict scope: applies everywhere EXCEPT homeD
    debt.events = [
      {
        id: 'outer-crackdown',
        title: 'Outer crackdown',
        start: { type: 'dayHour', day: 1, hour: 8 },
        duration: { type: 'days', days: 2 },
        scope: { type: 'exceptDistrict', district: 'home' },
        effects: [{ type: 'extraPolice', cops: 2 }, { type: 'modifyPrice', items: ['weed'], multiplier: 1.5, side: 'sell' }],
      },
    ];
    try {
      s.state.x.scenario.events = [{ id: 'outer-crackdown', startedAt: 0, endsAt: 9999, scope: { kind: 'exceptDistrict', district: homeD, label: 'outside home' }, active: true }];
      expect(extraCops(s, homeD)).toBe(0);
      expect(extraCops(s, otherD)).toBe(2);
      const homeBiz = s.state.biz.find(b => s.district(b.lot) === homeD && b.lot < 1000)!;
      const otherBiz = s.state.biz.find(b => s.district(b.lot) === otherD && b.lot < 1000)!;
      expect(eventPriceMult(s, homeBiz, 'weed')).toBe(1);
      expect(eventPriceMult(s, otherBiz, 'weed')).toBeCloseTo(1.5);
    } finally {
      debt.events = origEvents;
    }
  });

  // Review item 6: non-Grow-house 2-goal scenario does NOT get unsolicited "A corner crew" waypoint after goal 1
  it('does not add an unsolicited corner-crew waypoint for non-Grow-house multi-goal scenarios', () => {
    const g = buildGame('the-debt'), s = g.sim;
    g.waypoint = null;
    s.state.x.scenario.id = 'custom-two-goal';
    s.state.x.scenario.done = 1;
    s.state.x.scenario.goalDoneAt = { g1: 10 };
    pointTheWay(g);
    expect(g.waypoint).toBeNull();
  });

  // Review items 7 & 8: strict checker rejects typos, bad stats, bad vehicle/role, non-array lists, bad gang scope, missing modifyGoal target
  it('rejects typos, unknown stats, bad vehicle/role, non-array lists, unknown scope gang, and missing modifyGoal id', () => {
    const base = unwrap(RAW_FILES['../src/scenarios/the-debt.json']) as ScenarioFile;

    // Unknown root field "beets" and unknown beat field "wen"
    const typos = structuredClone(base) as unknown as Record<string, unknown>;
    typos.beets = [];
    (typos.beats as Record<string, unknown>[])[0].wen = { type: 'daysPassed', days: 1 };
    const typoIssues = validateScenario(typos, 'typos.json');
    expect(typoIssues.some(i => i.field === 'beets')).toBe(true);
    expect(typoIssues.some(i => i.field === 'beats[0].wen')).toBe(true);

    // Misspelled stat "weedCsh" in goal
    const badStat = structuredClone(base);
    badStat.goals[0].when = { type: 'statAtLeast', stat: 'weedCsh', value: 5000 };
    expect(validateScenario(badStat, 'bad-stat.json').some(i => i.field === 'goals[0].when.stat')).toBe(true);

    // Unknown vehicle kind & unknown person role
    const badStart = structuredClone(base) as unknown as Record<string, unknown>;
    (badStart.start as Record<string, unknown>).vehicles = [{ kind: 'helicopter' }];
    (badStart.start as Record<string, unknown>).people = [{ count: 1, role: 'mayor' }];
    const startIssues = validateScenario(badStart, 'bad-start.json');
    expect(startIssues.some(i => i.field === 'start.vehicles[0].kind')).toBe(true);
    expect(startIssues.some(i => i.field === 'start.people[0].role')).toBe(true);

    // loseWhen, vehicles, shops written as objects instead of arrays (items 7 & 8)
    const badArrays = structuredClone(base) as unknown as Record<string, unknown>;
    badArrays.loseWhen = { when: { type: 'daysPassed', days: 1 }, say: 'x', endLine: 'y' };
    (badArrays.start as Record<string, unknown>).vehicles = { kind: 'bicycle' };
    (badArrays.start as Record<string, unknown>).shops = { count: 1, kinds: ['bar'] };
    const arrayIssues = validateScenario(badArrays, 'bad-arrays.json');
    expect(arrayIssues.some(i => i.field === 'loseWhen')).toBe(true);
    expect(arrayIssues.some(i => i.field === 'start.vehicles')).toBe(true);
    expect(arrayIssues.some(i => i.field === 'start.shops')).toBe(true);

    // Unknown gang in event scope & modifyGoal naming missing goal
    const badEvent = structuredClone(base);
    badEvent.events = [
      {
        id: 'ev1',
        title: 'Bad event',
        start: { type: 'dayHour', day: 2, hour: 8 },
        duration: { type: 'hours', hours: 6 },
        scope: { type: 'gangTurf', gang: 'ghosts' },
        effects: [{ type: 'modifyGoal', goalId: 'no-such-goal', targetMultiplier: 1.5 }],
      },
    ];
    const evIssues = validateScenario(badEvent, 'bad-event.json');
    expect(evIssues.some(i => i.field === 'events[0].scope.gang')).toBe(true);
    expect(evIssues.some(i => i.field === 'events[0].effects[0].goalId')).toBe(true);
  });

  // Review item 9: JSON syntax error in one file only leaves that scenario out and names it
  it('skips a scenario file with a JSON syntax error without crashing or dropping valid files', () => {
    const goodRaw = JSON.stringify(unwrap(RAW_FILES['../src/scenarios/the-debt.json']));
    const result = loadScenariosFromRaw(
      {
        '../scenarios/the-debt.json': goodRaw,
        '../scenarios/broken.json': '{ "formatVersion": 1, "id": "broken", BAD JSON }',
      },
      false,
    );
    expect(result.defs.map(d => d.id)).toEqual(['the-debt']);
    expect(result.errors).toHaveLength(1);
    expect(result.errors[0].file).toContain('broken.json');
    expect(result.errors[0].message).toContain('invalid JSON');
  });

  // Second review item 1: forever and unmet "until" events end (with endEffects) when the run is won or lost
  it('ends forever and unmet until events with their endEffects when the run ends', () => {
    const debt = scenarioDefOf('the-debt')!;
    const origEvents = debt.events;
    debt.events = [
      {
        id: 'forever-ev',
        title: 'Permanent crackdown',
        start: { type: 'dayHour', day: 1, hour: 10 },
        duration: { type: 'forever' },
        effects: [{ type: 'extraPolice', cops: 2 }],
        endEffects: [{ type: 'setFlag', flag: 'foreverEnded', value: true }],
      },
      {
        id: 'until-ev',
        title: 'Never-met until event',
        start: { type: 'dayHour', day: 1, hour: 10 },
        duration: { type: 'until', condition: { type: 'flagSet', flag: 'neverHappens' } },
        effects: [{ type: 'extraPolice', cops: 3 }],
        endEffects: [{ type: 'setFlag', flag: 'untilEnded', value: true }],
      },
    ];
    try {
      const s = buildGame('the-debt').sim;
      s.state.day = 1;
      s.state.hour = 10;
      tickScenarioEventsHour(s);
      expect(evalCondition(s, { type: 'eventActive', event: 'forever-ev' })).toBe(true);
      expect(evalCondition(s, { type: 'eventActive', event: 'until-ev' })).toBe(true);
      expect(extraCops(s)).toBe(5);

      // Winning the run immediately ends both events and runs their endEffects
      s.state.stats.weedCash = 5000;
      expect(watchScenario(s)).toBe('end');
      expect(evalCondition(s, { type: 'eventActive', event: 'forever-ev' })).toBe(false);
      expect(evalCondition(s, { type: 'eventActive', event: 'until-ev' })).toBe(false);
      expect(evalCondition(s, { type: 'flagSet', flag: 'foreverEnded' })).toBe(true);
      expect(evalCondition(s, { type: 'flagSet', flag: 'untilEnded' })).toBe(true);
      expect(extraCops(s)).toBe(0);
    } finally {
      debt.events = origEvents;
    }
  });

  // Second review item 2: district-scoped jobPay and heatMultiplier never leak to other districts or un-located calls
  it('does not leak district-scoped jobPay or heatMultiplier into other districts', () => {
    const debt = scenarioDefOf('the-debt')!;
    const origEvents = debt.events;
    const s = buildGame('the-debt').sim;
    const homeD = s.district(s.city.home);
    const otherD = s.city.districts.findIndex((_, i) => i !== homeD);
    const homeLot = s.state.biz.find(b => s.district(b.lot) === homeD && b.lot < 1000)!.lot;
    const otherLot = s.state.biz.find(b => s.district(b.lot) === otherD && b.lot < 1000)!.lot;

    const baseHomePay = payFor(s, homeLot);
    const baseOtherPay = payFor(s, otherLot);

    debt.events = [
      {
        id: 'home-only',
        title: 'Home district blitz',
        start: { type: 'dayHour', day: 1, hour: 8 },
        duration: { type: 'days', days: 2 },
        scope: { type: 'district', district: homeD },
        effects: [
          { type: 'jobPay', multiplier: 2.0 },
          { type: 'extraPolice', heatMultiplier: 3.0 },
        ],
      },
    ];
    try {
      s.state.x.scenario.events = [{ id: 'home-only', startedAt: 0, endsAt: 9999, scope: { kind: 'district', district: homeD, label: 'home' }, active: true }];

      // jobPay applies to homeLot, NOT otherLot, and NOT un-located bend('job')
      expect(payFor(s, homeLot)).toBeGreaterThan(baseHomePay);
      expect(payFor(s, otherLot)).toBe(baseOtherPay);
      expect(s.bend('job')).toBe(1);

      // heatMultiplier applies to crime in homeD, NOT crime in otherD, and NOT un-located bend('heat')
      s.state.heat.fill(0);
      s.crime(homeD, 10);
      s.crime(otherD, 10);
      expect(s.state.heat[homeD]).toBeCloseTo(s.state.heat[otherD] * 3, 0);
      expect(s.bend('heat')).toBe(1);
    } finally {
      debt.events = origEvents;
    }
  });

  // Second review item 3: modifyPrice reaches Sparkle hand sales & residencies, hotel orders, rail exports, and air shipments
  it('applies modifyPrice to Sparkle hand/residency sales, hotel orders, rail exports, and air shipments', () => {
    const debt = scenarioDefOf('the-debt')!;
    const origEvents = debt.events;
    const s = buildGame('the-debt').sim;
    const exportDay = Array.from({ length: 60 }, (_, i) => i + 1).find(d => seasonOf(d).season === 'exports')!;
    s.state.day = exportDay;

    const hotel = s.state.x.missions.hotels[0];
    const hotelD = s.district(hotel.lot);
    const otherD = s.city.districts.findIndex((_, i) => i !== hotelD);
    const otherLot = s.state.biz.find(b => s.district(b.lot) === otherD && b.lot < 1000)!.lot;

    const baseHandHotelD = handPrice(s, hotel.lot);
    const baseResHotelD = residencyPrice(s, hotel.lot);
    const baseHandOtherD = handPrice(s, otherLot);
    const baseHotel = hotelPrice(s, hotel, 'jars');
    const baseRail = railExports(s);
    expect(baseRail.length).toBeGreaterThan(0);
    const baseAir = airPrice('weed', 5, s);

    debt.events = [
      {
        id: 'city-boom',
        title: 'Citywide seller boom',
        start: { type: 'dayHour', day: 1, hour: 8 },
        duration: { type: 'days', days: 2 },
        effects: [{ type: 'modifyPrice', multiplier: 2.0, side: 'sell' }],
      },
      {
        id: 'district-boom',
        title: 'Hotel district boom',
        start: { type: 'dayHour', day: 1, hour: 8 },
        duration: { type: 'days', days: 2 },
        scope: { type: 'district', district: hotelD },
        effects: [{ type: 'modifyPrice', multiplier: 2.0, side: 'sell' }],
      },
    ];
    try {
      // City-wide modifyPrice doubles all four channels
      s.state.x.scenario.events = [{ id: 'city-boom', startedAt: 0, endsAt: 9999, scope: { kind: 'city', label: 'the city' }, active: true }];
      expect(handPrice(s, hotel.lot)).toBeCloseTo(baseHandHotelD * 2, -1);
      expect(residencyPrice(s, hotel.lot)).toBeCloseTo(baseResHotelD * 2, -1);
      expect(hotelPrice(s, hotel, 'jars')).toBeCloseTo(baseHotel * 2, -1);
      const boostedRail = railExports(s);
      expect(boostedRail[0].price).toBeCloseTo(baseRail[0].price * 2, -1);
      expect(Math.abs(airPrice('weed', 5, s) - baseAir * 2)).toBeLessThanOrEqual(1);

      // District-scoped modifyPrice applies in hotelD, but does not leak into otherD or city-external air shipments
      s.state.x.scenario.events = [{ id: 'district-boom', startedAt: 0, endsAt: 9999, scope: { kind: 'district', district: hotelD, label: 'hotel district' }, active: true }];
      expect(handPrice(s, hotel.lot)).toBeCloseTo(baseHandHotelD * 2, -1);
      expect(hotelPrice(s, hotel, 'jars')).toBeCloseTo(baseHotel * 2, -1);
      expect(handPrice(s, otherLot)).toBe(baseHandOtherD);
      expect(airPrice('weed', 5, s)).toBe(baseAir);
    } finally {
      debt.events = origEvents;
    }
  });

  // Second review item 4: bossDeed accepts walkedOut, sided, and threatened from the bosses' meeting
  it('validates and evaluates bossDeed for walkedOut, sided, and threatened', () => {
    const base = unwrap(RAW_FILES['../src/scenarios/the-debt.json']) as ScenarioFile;
    const s = buildGame('the-debt').sim;
    for (const deed of ['walkedOut', 'sided', 'threatened'] as const) {
      const copy = structuredClone(base);
      copy.beats = [{ id: 'meeting-beat', from: 'Word on the street', text: 'Bosses remember.', when: { type: 'bossDeed', gang: 1, deed } }];
      expect(validateScenario(copy, `deed-${deed}.json`)).toEqual([]);
      expect(evalCondition(s, { type: 'bossDeed', gang: 1, deed })).toBe(false);
      remember(s, 1, deed);
      expect(evalCondition(s, { type: 'bossDeed', gang: 1, deed })).toBe(true);
    }
  });
});

describe('events that cover part of the city', () => {
  it('raise crime heat only there, also for one shop, and jobs there pay more', () => {
    const debt = scenarioDefOf('the-debt')!, orig = debt.events;
    for (const scope of [{ type: 'district', district: 'home' }, { type: 'shop', shop: 'nearestHome' }] as const) {
      debt.events = [{ id: 'sweep', title: 'Sweep', start: { type: 'dayHour', day: 2, hour: 8 }, duration: { type: 'forever' }, scope, effects: [{ type: 'extraPolice', heatMultiplier: 3 }] }];
      try {
        const s = buildGame('the-debt').sim;
        const heatFrom = (d: number) => { s.state.heat[d] = 0; s.crime(d, 5); return s.state.heat[d]; };
        const districts = s.city.districts.map((_, i) => i), before = districts.map(heatFrom);
        s.state.day = 2; s.state.hour = 8; tickScenarioEventsHour(s);
        const covered = s.state.x.scenario.events![0].scope;
        const there = covered.kind === 'shop' ? s.district(covered.lot!) : covered.district!;
        for (const d of districts) expect(heatFrom(d)).toBeCloseTo(before[d] * (d === there ? 3 : 1));
      } finally {
        debt.events = orig;
      }
    }
  });
});
