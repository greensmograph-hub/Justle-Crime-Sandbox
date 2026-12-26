import { describe, expect, it } from 'vitest';
import { advanceRun, beginRun, runLines, scenarioReport, SCENARIOS } from '../src/tour/scenarios';
import { CHECKS } from '../src/tour/checks';
import { setScene, tourSim } from '../src/tour/run';
import { loadMarks, REAL_SAVE, saveSlot, TOUR_SAVE } from '../src/tour/store';
import { Sim } from '../src/sim/sim';
import { held, openCorner, pitchAt, worked } from '../src/sim/corners';
import { checkCount, postLookout, pressAt, warnSeller } from '../src/sim/pressure';
import { knownCrew, knownGang } from '../src/sim/unlocks';
import { advise, back, lend, riseOf, sendCash, supplyFrom, tip } from '../src/sim/rise';
import { matchOffer } from '../src/sim/turning';
import { street } from './street';
import { decorPlaces } from '../src/sim/decor';
import { planLook, sendRound } from '../src/sim/reno';
import { buyTool, cleanSpot, dirtAt, setCleaner, FULL, patchesOf, wipedOf } from '../src/sim/dirt';
import { pestsAt, spray } from '../src/sim/pests';

const weed = SCENARIOS[0];
const build = (of = weed) => { const sim = tourSim(of.start); beginRun(sim, of); const g = street(0, sim); setScene(g, of.start); return g; };

describe('test tour scenarios', () => {
  it('gives every task its own id, apart from the checks', () => {
    const ids = [...CHECKS.map(c => c.id), ...SCENARIOS.flatMap(s => s.tasks.map(t => t.id))];
    expect(new Set(ids).size).toBe(ids.length);
  });
  it('saves a run apart from the real game and the tour game', () => {
    expect(new Set([saveSlot(true, true), saveSlot(true), REAL_SAVE]).size).toBe(3); expect(saveSlot(true)).toBe(TOUR_SAVE);
  });
  it('starts the grow house with nothing ticked off and what it promises', () => {
    const g = build(), s = g.sim;
    expect(advanceRun(s)).toEqual([]);
    expect(s.state.dirty).toBe(800); expect(s.state.x.unlocks.all).toBe(false);
    expect(s.state.furn.filter(f => f.kind === 'planter')).toHaveLength(1);
    expect(s.state.biz.filter(b => b.faction === -1 && s.canDeal(b) && s.price(b, 'weed') > 0 && b.demand.weed)).toHaveLength(3);
    expect(s.state.people.filter(p => p.job === 'street' && !p.crew && p.rel >= s.trustFor('hire', p))).toHaveLength(2);
    expect(g.waypoint?.label).toContain('Garden supply');
  });
  it('ticks tasks off from ordinary play, keeps them through a save, and reports the numbers', () => {
    const s = build().sim, bar = s.state.biz.find(b => b.faction === -1 && s.canDeal(b) && b.demand.weed)!;
    expect(s.sell(bar, 'weed').ok).toBe(true);
    expect(advanceRun(s).map(t => t.id)).toEqual(['weed.shop']);
    // The half-grown plant finishes and is collected.
    s.advance(48); const pot = s.state.furn.find(f => f.kind === 'planter')!; expect(pot.done).toBeGreaterThan(0);
    expect(s.collect(pot, { x: 0, y: 0, z: 0 }).ok).toBe(true);
    expect(advanceRun(s).map(t => t.id)).toEqual(['weed.harvest']);
    expect(s.state.stats.weedGrown).toBeGreaterThan(0); expect(s.state.stats.paidLights).toBeGreaterThan(0);
    const again = new Sim(JSON.parse(JSON.stringify(s.snapshot())));
    expect(again.state.x.trial).toEqual(s.state.x.trial);
    const lines = runLines(again).join('\n');
    expect(lines).toContain('Not finished'); expect(lines).toContain('Grow lights: $'); expect(lines).toContain('Done, day');
    const m = loadMarks({ getItem: () => null, setItem: () => {} }); m.runs.weed = runLines(again); m.notes['weed.shop'] = { mark: 'broken', note: 'paid nothing' };
    expect(scenarioReport(m)).toContain('SCENARIO: Grow house'); expect(scenarioReport(m)).toContain('paid nothing');
  });
  it('marks the goal once the sales add up, and stops the clock there', () => {
    const s = build().sim; s.state.stats.weedCash = 5000;
    expect(advanceRun(s).map(t => t.id)).toContain('weed.goal');
    s.advance(30); expect(runLines(s)[0]).toBe('Goal reached on day 1 (0 hours in)');
  });
  it('starts the two corners with trouble on one, and can be won in about the days it says', () => {
    const run = SCENARIOS.find(q => q.id === 'corner')!, g = build(run), s = g.sim, [c] = worked(s); expect(advanceRun(s)).toEqual([]); expect(s.state.dirty).toBe(900); expect(held(s).length).toBeGreaterThan(1); expect(pressAt(s, c)).toBeTruthy(); expect(knownGang(s, 1)).toBe(true);
    const helpers = s.state.people.filter(p => p.job === 'street' && !p.crew && p.met && p.rel >= s.trustFor('hire', p)), shop = s.state.people[pitchAt(s, c)!.who].post; expect(helpers).toHaveLength(3); expect(g.crowd.list.some(a => a.kept === `press${c}`)).toBe(true);
    expect(checkCount(s, c).ok).toBe(true); expect(warnSeller(s, c).ok).toBe(true); const [w, r] = helpers; for (const p of [w, r]) expect(s.recruit(p).ok).toBe(true);
    s.assign(w, 'guard', shop); s.assign(r, 'runner', shop); expect(postLookout(s, c, w).ok).toBe(true); const next = held(s).filter(k => k !== c && !worked(s).includes(k)); expect(openCorner(s, next[0], r, 'chip').ok).toBe(true); expect(openCorner(s, c, s.state.people[pitchAt(s, c)!.who], 'weed', 'vapes').ok).toBe(true);
    expect(advanceRun(s).map(t => t.id.split('.')[1])).toEqual(['count', 'lookout', 'second', 'both']); expect(s.crew()).toHaveLength(3);
    let day = 0; for (let h = 0; h < 24 * 20 && !day; h++) { s.advance(1); if (!pitchAt(s, next[0]) && r.crew === 'runner' && held(s).includes(next[0])) openCorner(s, next[0], r, 'chip'); if (advanceRun(s).some(t => t.id === 'corner.goal')) day = h / 24; }
    expect(day).toBeGreaterThan(3); expect(day).toBeLessThan(18); expect(runLines(s).join('\n')).toContain('Sold on corners');
  });
  it('lets a crew grow from one corner to a small gang in about the days it says', () => {
    const run = SCENARIOS.find(q => q.id === 'crew')!, g = build(run), s = g.sim; expect(advanceRun(s)).toEqual([]); expect(s.state.dirty).toBe(900); const c = s.state.x.rivals.crews.find(q => !q.hustle && s.state.people[q.boss].met)!; expect(knownCrew(s, c.corner)).toBe(true); expect(g.crowd.list.some(a => a.person?.id === c.boss)).toBe(true);
    const shop = s.state.biz.find(b => b.faction === 0 && b.store.weed === 60)!; expect(back(s, c).ok).toBe(true); expect(supplyFrom(s, c, shop.lot, 'weed').ok).toBe(true); expect(lend(s, c, 'gun').ok).toBe(true); expect(advise(s, c, 'low').ok).toBe(true); s.advance(24); expect(advanceRun(s).map(t => t.id.split('.')[1])).toEqual(['back', 'supply', 'gear', 'advice']);
    const r = riseOf(s, c)!; let day = 0; for (let d = 2; d < 45 && !day; d++) { s.state.health = 100; shop.store.weed = Math.max(shop.store.weed, 30); tip(s, c); if (d % 3 === 0) advise(s, c, 'low'); if (r.trouble) sendCash(s, c); if (r.offer) matchOffer(s, c); s.advance(24); if (advanceRun(s).some(t => t.id === 'crew.goal')) day = d; }
    expect(day).toBeGreaterThan(13); expect(day).toBeLessThan(36); expect(runLines(s).join('\n')).toContain('Small gang');
  });
  it('leaves an ordinary game without a scenario', () => { const s = new Sim(5); expect(advanceRun(s)).toEqual([]); expect(runLines(s)).toEqual([]); });
  it('can finish the fixer-upper with what it starts with', () => {
    const fixer = SCENARIOS.find(q => q.id === 'reno')!, s = tourSim(fixer.start); beginRun(s, fixer); setScene(street(0, s), fixer.start);
    expect(advanceRun(s)).toEqual([]);
    const places = decorPlaces(s); expect(places).toHaveLength(2);
    // Somebody sells every material in the two plain looks, the cash covers both, and there is a site to lift from.
    for (const lot of places) { expect(planLook(s, lot, 'fresh').ok).toBe(true); const had = s.state.dirty; expect(sendRound(s, lot).ok).toBe(true); expect(s.state.dirty).toBeLessThan(had); }
    expect(s.city.landmarks.some(m => m.kind === 'site')).toBe(true);
    expect(advanceRun(s).map(t => t.id)).toEqual(['reno.plan']);
  });
  it('runs the clean house scenario: dirty shop gets pests and cleaning fixes it', () => {
    const cleanRun = SCENARIOS.find(q => q.id === 'clean')!, g = build(cleanRun), s = g.sim;
    expect(advanceRun(s)).toEqual([]);
    const shop = s.state.biz.find(b => b.faction === 0 && b.status === 'owned' && b.lot !== s.city.home && b.lot < 1000)!;
    expect(dirtAt(s, shop.lot)).toBeGreaterThan(90);
    expect(pestsAt(s, shop.lot)).not.toBeNull();

    // Buy a mop, spray pests, scrub the shop clean, assign a crew cleaner, and advance a day
    expect(buyTool(s, 'mop').ok).toBe(true);
    expect(spray(s, shop.lot).ok).toBe(true);
    for (let i = 0; i < 40 && dirtAt(s, shop.lot) > 0; i++) {
      const spot = patchesOf(s, shop.lot).find(p => wipedOf(s, shop.lot, p.id) !== FULL)!;
      expect(spot).toBeDefined();
      expect(cleanSpot(s, shop.lot, spot.id).ok).toBe(true);
    }
    expect(dirtAt(s, shop.lot)).toBe(0);
    const helper = s.state.people.find(p => p.job === 'street' && !p.crew && p.met && p.rel >= s.trustFor('hire', p))!;
    expect(s.recruit(helper).ok).toBe(true);
    s.assign(helper, 'guard', shop.lot);
    expect(setCleaner(s, helper, shop.lot).ok).toBe(true);
    expect(advanceRun(s).map(t => t.id.split('.')[1])).toEqual(['tool', 'spray', 'scrub', 'crew']);

    // Advance into day 2: shop stays clean and pest-free, finishing the scenario
    s.advance(16);
    expect(dirtAt(s, shop.lot)).toBeLessThan(20);
    expect(pestsAt(s, shop.lot)).toBeNull();
    expect(advanceRun(s).map(t => t.id)).toEqual(['clean.goal']);
    expect(runLines(s).join('\n')).toContain('Goal reached');
  });
});
