import { describe, expect, it } from 'vitest';
import { GANGS, type Gang, type Item } from '../src/sim/data';
import { crewBy, fell, outfitOf, type CornerCrew } from '../src/sim/rivals';
import { RISE, advise, answers, attacked, back, beaten, bossOfCrew, called, crewRecords, cutPay, giveKit, growthOf, handGoods, helper, lend, riseOf, seatOf, sendCash, setCut, shapeOf, stageUp, standsBy, supplyFrom, takeBack, takeOf, tally, settleTrouble, tip, tradeOf, turfOf, type Rise } from '../src/sim/rise';
import { Sim } from '../src/sim/sim';
import { TURNING, askSit, bossOdds, cutOff, goToWar, helpedRival, matchOffer, needed, newBoss, putTo, reasons, strike, turn } from '../src/sim/turning';
import { street } from './street';
import { crewsOut } from '../src/game/rise';
import { rivalView } from '../src/ui/rivals';
import { backedRows } from '../src/ui/rise';
import * as stage from '../src/tour/stage';
import { lotPoint } from '../src/world/city';

const set = (seed = 7, hustle = false) => { const s = new Sim(seed), c = s.state.x.rivals.crews.find(q => !!q.hustle === hustle)!; bossOfCrew(s, c).rel = 12; s.state.dirty = 9e5; expect(back(s, c).ok).toBe(true); return { s, c, r: riseOf(s, c)! }; };
/** A day with the player around, healthy and with money. */
const day = (s: Sim, each: () => void = () => {}) => { s.state.health = 100; s.state.dirty = 9e5; each(); s.advance(24); };
/** Looked after every day: a tip, goods, some advice, and help when it is needed. Returns the days on which they went up. */
function well(s: Sim, c: CornerCrew, r: Rise, days: number, item: Item) {
  const up: number[] = [], b = s.home();
  for (let d = 1; d <= days; d++) { const was = r.stage; day(s, () => { b.store[item] = 60; tip(s, c); if (d % 3 === 1) advise(s, c, 'low'); if (!r.deal) supplyFrom(s, c, b.lot, item); if (r.trouble) sendCash(s, c); if (r.offer) matchOffer(s, c); }); if (r.stage > was) up.push(d); }
  return up;
}

describe('crews the player backs', () => {
  it('says what changed, and by how much, when they handle a gang without the player', () => {
    const { s, c, r } = set(); r.loyalty = 60; attacked(s, c, GANGS[0]); s.feed.length = 0; const moved = tally(s, c); settleTrouble(s, c, r, true, false);
    expect(s.feed[0].text).toContain('(Loyalty -6, now 54)'); expect(moved()).toBe(' (Loyalty -6, now 54)');
  });
  it('needs some trust first, and leaves every other crew as it was', () => {
    const s = new Sim(7), c = s.state.x.rivals.crews[0]; bossOfCrew(s, c).rel = RISE.trust - 1; expect(back(s, c).ok).toBe(false); expect(s.state.x.rise.crews).toEqual({}); expect(crewRecords(s)).toEqual([]);
  });
  it('grows from one corner to a small gang over weeks of care, and gets a name on the way', () => {
    const { s, c, r } = set(); expect(turfOf(s, c)).toEqual([c.corner]); const up = well(s, c, r, 40, 'weed');
    expect(up).toHaveLength(2); expect(up[0]).toBeGreaterThanOrEqual(6); expect(up[0]).toBeLessThanOrEqual(16); expect(up[1] - up[0]).toBeGreaterThanOrEqual(8); expect(up[1]).toBeLessThanOrEqual(36);
    expect(r.name).not.toBe(''); expect(called(s, c)).toBe(`the ${r.name}`); expect(turfOf(s, c).length).toBeGreaterThanOrEqual(3); expect(turfOf(s, c).length).toBeLessThanOrEqual(RISE.most[2]); expect(new Set(turfOf(s, c)).size).toBe(turfOf(s, c).length);
    expect(crewRecords(s)[0]).toMatchObject({ corner: c.corner, stage: 2, stageName: 'Small gang', standing: 'with', name: r.name });
  });
  it('stops growing when nobody looks after them, and goes back when they are beaten', () => {
    const { s, c, r } = set(); for (let i = 0; i < 14; i++) day(s); expect(r.stage).toBe(0); expect(growthOf(s, c, r)).toMatchObject({ rate: 0 }); expect(reasons(s, r)).toContain('alone');
    r.standing = 'with'; r.grown = 80; stageUp(s, c, r); r.grown = 80; const n = turfOf(s, c).length; beaten(s, c, r); expect(r.grown).toBeLessThan(80); expect(turfOf(s, c)).toHaveLength(n - 1);
  });
  it('is shaped by what it is given', () => {
    const { s, c, r } = set(); s.state.weapons = { bat: true, pistol: true, ammo: 40 }; expect(lend(s, c, 'gun').ok).toBe(true); expect(s.state.weapons.pistol).toBeFalsy(); expect(shapeOf(r)).toBe('muscle');
    const love = r.loyalty; expect(takeBack(s, c).ok).toBe(true); expect(s.state.weapons.pistol).toBe(true); expect(r.loyalty).toBeLessThan(love);
    s.state.bag.weed = 6; const cash = s.state.dirty; expect(handGoods(s, c, 'weed').ok).toBe(true); expect(s.state.dirty).toBeGreaterThan(cash); expect(handGoods(s, c, 'weed').ok).toBe(false);
    const rich = r.shape.cash; expect(rich).toBeGreaterThan(0); const poor = takeOf(s, c, { ...r, shape: { ...r.shape, cash: 0 } }); expect(takeOf(s, c, { ...r, shape: { ...r.shape, cash: 100 } })).toBeGreaterThan(poor);
    expect(advise(s, c, 'low').ok).toBe(true); expect(advise(s, c, 'low').ok).toBe(false); expect(r.shape.sense).toBeGreaterThan(0);
  });
  it('pays less than selling on the same corners yourself, whatever the cut', () => {
    // One corner run directly nets about $100 to $180 a day after wages and stock.
    for (const seed of [4, 7, 11]) { const { s, c, r } = set(seed); stageUp(s, c, r); stageUp(s, c, r); r.shape.cash = 100; r.cut = 0.4; const n = turfOf(s, c).length; expect(cutPay(s, c, r) / n).toBeLessThan(82); r.cut = RISE.fair; expect(cutPay(s, c, r) / n).toBeLessThan(42); }
  });
  it('makes hackers, forgers or hype sellers out of a hustle crew', () => {
    const { s, c, r } = set(7, true); expect(tradeOf(r)).toBeNull(); s.state.bag.parts = 12; expect(giveKit(s, c, 'hack').ok).toBe(true); expect(tradeOf(r)).toBe('hack'); s.state.hand = { item: 'snacks', n: 0, furn: 'printer' } as never; expect(giveKit(s, c, 'forge').ok).toBe(true); expect(s.state.hand).toBeNull(); expect(tradeOf(r)).toBe('forge');
    const up = well(s, c, r, 30, 'sims'); expect(up).toHaveLength(2); expect(turfOf(s, c)).toEqual([]); expect(r.clients).toBeGreaterThan(RISE.clients[1]); expect(tradeOf(r)).toBe('hype'); expect(crewRecords(s)[0]).toMatchObject({ hustle: true, stageName: 'Syndicate', trade: 'hype' });
  });
});

describe('crews that turn', () => {
  it('shows three signs, days apart, before anything happens', () => {
    for (const seed of [4, 7, 11, 23]) {
      const { s, c, r } = set(seed); setCut(s, c, 0.4); const at: number[] = [];
      for (let d = 1; d < 40 && r.standing === 'with'; d++) { const was = r.sign; day(s, () => tip(s, c)); if (r.sign > was) { expect(r.sign).toBe(was + 1); at.push(d); } if (r.standing !== 'with') at.push(d); }
      expect(at).toHaveLength(4); for (let i = 1; i < 4; i++) expect(at[i] - at[i - 1]).toBeGreaterThanOrEqual(TURNING.apart); expect(r.grudges.cut).toBeDefined(); expect(r.standing).not.toBe('with');
    }
  });
  it('pays late, then not at all, and stops talking', () => {
    const { s, c, r } = set(); r.loyalty = 40; r.sign = 1; s.state.day += s.state.day % 2 ? 1 : 0; let late = false; for (let i = 0; i < 2; i++) { r.loyalty = 40; day(s); late ||= r.owed > 0; } expect(late).toBe(true);
    r.sign = 2; expect(answers(r)).toBe(false); expect(tip(s, c).ok).toBe(false); r.sign = 3; r.loyalty = 21; r.signed = s.state.day; day(s); expect(r.paid).toBe(0);
  });
  it('counts broken promises, missing help, a foe who is served and a better offer', () => {
    const { s, c, r } = set(), b = s.home(), g = GANGS[0]; r.loyalty = 90; supplyFrom(s, c, b.lot, 'weed'); b.store.weed = 0; day(s); expect(r.deal).not.toBeNull(); day(s); expect(r.deal).toBeNull(); expect(r.grudges.promise).toBeDefined();
    r.trouble = null; r.shape.muscle = 0; let n = r.loyalty; attacked(s, c, g); expect(r.trouble).toMatchObject({ gang: g }); helpedRival(s, g); expect(r.grudges.rival).toBeDefined(); expect(r.loyalty).toBeLessThan(n);
    n = r.loyalty; s.advance(RISE.wait + 1); expect(r.trouble).toBeNull(); expect(r.grudges.help).toBeDefined(); r.offer = { gang: g, until: s.now() + 1 }; s.advance(2); expect(r.offer).toBeNull(); expect(r.grudges.offer).toBeDefined(); expect(r.gang).toBe(g);
  });
  it('can stop paying, go to war, talk to police or join a gang, and each one costs something', () => {
    const quit = set(); turn(quit.s, quit.c, quit.r, 'quit'); day(quit.s); expect(quit.r.paid).toBe(0); expect(quit.c.state).toBe('here');
    const war = set(), store = own(war.s); turn(war.s, war.c, war.r, 'war'); let hurt = false; for (let i = 0; i < 12 && !hurt; i++) { store.store.weed = 40; day(war.s); hurt = war.s.feed.some(l => /broke into|came for|jumped/.test(l.text)); } expect(hurt).toBe(true);
    const talks = set(), file = talks.s.state.x.feds.file; turn(talks.s, talks.c, talks.r, 'talks'); expect(talks.s.state.x.feds.file).toBeGreaterThan(file);
    const join = set(), g = 2 as Gang, had = outfitOf(join.s, g).members.length; join.r.gang = g; stageUp(join.s, join.c, join.r); const spots = turfOf(join.s, join.c); turn(join.s, join.c, join.r, 'joined'); expect(join.c.state).toBe('gone'); expect(outfitOf(join.s, g).members.length).toBeGreaterThanOrEqual(had); for (let i = 0; i < 6; i++) day(join.s); expect(spots.some(q => join.s.control(q) === g)).toBe(true); expect(crewRecords(join.s)[0].standing).toBe('joined');
    const net = set(7, true); net.s.state.bank = 5000; turn(net.s, net.c, net.r, 'war'); for (let i = 0; i < 12; i++) day(net.s); expect(net.s.feed.some(l => l.text.includes('got into your account'))).toBe(true);
  });
  it('can be put right at a table, with enough on it', () => {
    const { s, c, r } = set(); expect(askSit(s, c).ok).toBe(false); r.sign = 2; r.loyalty = 25; r.cut = 0.4; r.grudges.cut = s.state.day; expect(askSit(s, c).ok).toBe(true); const t = s.state.x.rise.talk!; s.advance(t.at - s.now()); expect(s.state.x.rise.talk).not.toBeNull();
    expect(needed(s, r)).toBeGreaterThan(12); expect(putTo(s, c, ['supply']).ok).toBe(false); expect(putTo(s, c, ['cut', 'cash', 'help']).ok).toBe(true); expect(r).toMatchObject({ sign: 0, cut: RISE.cut, standing: 'with' }); expect(r.loyalty).toBeGreaterThanOrEqual(TURNING.mended); expect(s.state.x.rise.talk).toBeNull();
    const n = r.loyalty; setCut(s, c, 0.3); expect(r.loyalty).toBeLessThan(n - 10); expect(r.grudges.promise).toBeDefined();
  });
  it('can also get a new boss, be cut off, or be beaten in a war', () => {
    let won = 0, lost = 0; for (let seed = 1; seed < 14; seed++) { const s = new Sim(seed), c = s.state.x.rivals.crews.find(q => !q.hustle); if (!c) continue; bossOfCrew(s, c).rel = 12; s.state.dirty = 9e4; back(s, c); const r = riseOf(s, c)!; stageUp(s, c, r); r.sign = 2; r.loyalty = 25; expect(bossOdds(s, r)).toBeGreaterThan(0.2); const old = c.boss; expect(newBoss(s, c).ok).toBe(true); if (c.boss !== old) { won++; expect(r.standing).toBe('with'); expect(crewBy(s, c.boss)).toBe(c); } else { lost++; expect(r.standing).toBe('war'); } } expect(won).toBeGreaterThan(0); expect(lost).toBeGreaterThan(0);
    const cut = set(); cut.r.sign = 1; cut.r.shape.cash = 80; expect(cutOff(cut.s, cut.c).ok).toBe(true); expect(cut.r.shape.cash).toBeLessThan(80);
    const { s, c, r } = set(); const at = own(s); stageUp(s, c, r); r.shape.muscle = 0; goToWar(s, c); expect(r.standing).toBe('war'); for (const p of s.state.people.filter(q => q.job === 'street' && !q.crew).slice(0, 4)) s.assign(p, 'guard', at.lot);
    for (let i = 0; i < 40 && r.standing === 'war'; i++) { s.state.hour = 15; strike(s, c); if (r.standing === 'war') { day(s); for (const p of s.crew()) { const m = s.state.x.crew.members[p.id]; if (m) m.health = 100; } } } expect(r.standing).toBe('over'); expect(['beaten', 'gone']).toContain(c.state); // another gang may have moved in on them since
  });
  it('goes on under somebody new when the player kills the boss of a small gang', () => {
    const { s, c, r } = set(); stageUp(s, c, r); stageUp(s, c, r); const old = c.boss; fell(s, old); expect(c.state).toBe('here'); expect(c.boss).not.toBe(old); expect(r.standing).toBe('war');
    const small = set(); fell(small.s, small.c.boss); expect(small.c.state).toBe('beaten'); expect(small.r.standing).toBe('over');
  });
  it('stands with a player who treated it well', () => {
    const { s, c, r } = set(); expect(helper(s)).toBeNull(); expect(standsBy(s)).toBe(0); expect(seatOf(s)).toBe(1); stageUp(s, c, r); stageUp(s, c, r); r.loyalty = 90; expect(helper(s)?.c).toBe(c); expect(standsBy(s)).toBeGreaterThan(0.2); expect(seatOf(s)).toBeLessThan(1);
    r.loyalty = 40; expect(helper(s)).toBeNull(); expect(standsBy(s)).toBe(0);
  });
});

describe('saves and the street', () => {
  it('loads a save from before crews could be backed, and keeps one that has them', () => {
    const old = JSON.parse(JSON.stringify(new Sim(7).snapshot())); delete old.x.rise; const s = new Sim(old); expect(s.state.x.rise).toEqual({ crews: {}, talk: null }); s.advance(48);
    const now = set(); stageUp(now.s, now.c, now.r); const again = new Sim(JSON.parse(JSON.stringify(now.s.snapshot()))); expect(again.state.x.rise).toEqual(now.s.state.x.rise); again.advance(24);
  });
  it('shows more people as a crew grows, all of them somebody to talk to, and a gang when it leans on them', () => {
    const s = new Sim(7), g = street(0, s), c = s.state.x.rivals.crews.find(q => !q.hustle)!, p = bossOfCrew(s, c); p.rel = 12; s.state.hour = 15; s.state.dirty = 5000; back(s, c); const r = riseOf(s, c)!, at = lotPoint(s.city.lots[c.lot], -6); Object.assign(g.player, { x: at.x, z: at.z });
    crewsOut(g); expect(g.crowd.list.some(a => a.kept === `more${c.corner}`)).toBe(false); stageUp(s, c, r); stageUp(s, c, r); crewsOut(g); expect(g.crowd.list.filter(a => a.kept === `more${c.corner}`)).toHaveLength(2);
    attacked(s, c, GANGS[0]); crewsOut(g); const lean = g.crowd.list.filter(a => a.kept === `lean${c.corner}`); expect(lean).toHaveLength(2); for (const a of lean) a.mode = 'down'; const n = r.loyalty; crewsOut(g); expect(r.trouble).toBeNull(); expect(r.loyalty).toBeGreaterThanOrEqual(n);
    // Every screen draws, at every stage of trouble.
    const boss = g.crowd.name(g.crowd.goon(at.x, at.z, 0, c.lot), c.boss, 'bat', false); boss.kept = `crew${c.corner}`; expect(JSON.stringify(rivalView(g, boss).rows)).toContain('Help them along'); r.sign = 2; expect(JSON.stringify(rivalView(g, boss).rows)).not.toContain('Help them along');
    for (const standing of ['with', 'quit', 'war', 'talks'] as const) { r.standing = standing; expect(backedRows(g).length).toBeGreaterThan(4); } askSit(s, c); boss.kept = 'talk'; expect(JSON.stringify(rivalView(g, boss).rows)).toContain('What it takes');
  });
});
/** A shop of the player's besides home. */
function own(s: Sim) { return stage.own(s, stage.shop(s, 'corner', 'laundry', 'diner', 'video')); }
