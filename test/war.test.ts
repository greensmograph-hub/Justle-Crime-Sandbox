import { describe, expect, it } from 'vitest';
import { flashOut } from '../src/game/war';
import { BOSS, act, fear, leanings, mindOf, opinion, remember, vassal } from '../src/sim/bosses';
import { FEDS, GANGS, type Gang } from '../src/sim/data';
import { burnFile, evidence, payLawyer } from '../src/sim/feds';
import { strikeDeal, officers, raidRival } from '../src/sim/precinct';
import { askTalk, atPeace, bossOf, crossed, emptyLair, fell, outfitOf, seal, shopsOf, startWar } from '../src/sim/rivals';
import { back, bossOfCrew, riseOf, stageUp } from '../src/sim/rise';
import { Sim } from '../src/sim/sim';
import { WAR, aftermath, begin, buyOff, buyoffPrice, callOff, curfew, daysLeft, flashWon, forces, odds, parley, buyGuns, sendCrew, sendMen, standing, warNow, warrantComing, windowOpen } from '../src/sim/war';
import { WAYS, approachable, beaten, buildCase, finished, proud, takeOver, turnLieutenant } from '../src/sim/ways';
import { fileOf } from '../src/sim/nemesis';
import { MEET, halls, bribe, bribePrice, callFavor, callOut, canStrike, carries, head, lean, massacre, meetingNow, motions, propose, sit, threaten, voters, vote, walkOut, type Motion } from '../src/sim/meeting';
import { PACT, allianceNow, needed, out, strength } from '../src/sim/alliance';
import { addHelper, helpersFor, slipOdds, turnOdds } from '../src/sim/ways';
import { askAbout, askStayOut, expose, holdOf, holdOver, holding, pullFile, quiet, secretOf } from '../src/sim/leverage';
import { rivalsScreen, stance } from '../src/ui/rivals';
import { bossRows, warRows } from '../src/ui/war';
import { lotPoint } from '../src/world/city';
import { street, put } from './street';

/** A small gang of the player's raising. */
function ready(seed = 7) {
  const s = new Sim(seed), c = s.state.x.rivals.crews.find(q => !q.hustle)!; bossOfCrew(s, c).rel = 20; s.state.dirty = 9e5; expect(back(s, c).ok).toBe(true); const r = riseOf(s, c)!;
  stageUp(s, c, r); stageUp(s, c, r); r.loyalty = 90; r.shape.muscle = 45; r.care = 8;
  return { s, c, r };
}
const day = (s: Sim, each: () => void = () => {}) => { s.state.health = 100; s.state.dirty = 9e5; each(); s.advance(24); };
/** Everybody in the gang is dead by the player's hand, and the safehouse emptied. */
const wipe = (s: Sim, g: Gang) => { const o = outfitOf(s, g); while (o.members.length) fell(s, o.members[o.members.length - 1].who); emptyLair(s, o); };
/** All four, the quick way. */
const wipeAll = (s: Sim) => { for (const g of GANGS) if (!finished(s, g)) wipe(s, g); s.advance(2); };
const copy = (q: Sim) => JSON.parse(JSON.stringify(q.snapshot()));

describe('how the war starts', () => {
  it('has no start button, and nothing on the phone until the player makes a move', () => {
    const k = ready(); expect(warNow(k.s)).toBeNull(); expect(warRows(street(7, k.s))).toEqual([]);
  });
  it('takes more than a scuffle: a shop, a boss, or three of one gang', () => {
    const s = new Sim(7), o = outfitOf(s, 1), men = () => o.members.filter(m => !m.boss);
    fell(s, men()[0].who); fell(s, men()[0].who); expect(warNow(s)).toBeNull(); fell(s, men()[0].who); expect(warNow(s)).toBeTruthy();
    const two = new Sim(7); two.signOver(shopsOf(two, 2)[0], 'front'); expect(warNow(two)).toBeTruthy();
    const boss = new Sim(7); fell(boss, bossOf(outfitOf(boss, 3))!.who); expect(warNow(boss)).toBeTruthy();
  });
  it('has no clock', () => {
    const { s } = ready(); expect(sendCrew(s, 1).ok).toBe(true); callOff(s); for (let i = 0; i < 20; i++) day(s); expect(warNow(s)).toBeTruthy(); expect(aftermath(s)).toBeNull();
  });
});

describe('what each boss makes of the player', () => {
  it('keeps the reasons, and lets them fade', () => {
    const s = new Sim(7); remember(s, 1, 'police'); expect(opinion(s, 1).reasons.map(r => r.why)).toContain('You set the police on them');
    const was = opinion(s, 1).total; expect(was).toBeLessThan(0); for (let i = 0; i < 12; i++) day(s); expect(mindOf(s, 1).deeds.find(e => e.is === 'police')!.n).toBeGreaterThan(-25);
  });
  it('lets every other boss choose for themselves', () => {
    const s = new Sim(7); s.signOver(shopsOf(s, 1)[0], 'front');
    for (const g of [2, 3, 4] as Gang[]) expect(mindOf(s, g).stirred).toBe(1);
    day(s); day(s); expect([2, 3, 4].filter(g => mindOf(s, g as Gang).last?.about === 1).length).toBeGreaterThan(0);
    expect([2, 3, 4].every(g => outfitOf(s, g as Gang).war > 0)).toBe(false);
  });
  it('picks in character, and fear keeps a hater quiet', () => {
    const s = new Sim(7), o = outfitOf(s, 2), of = () => Object.fromEntries(leanings(s, 2, 1));
    for (let i = 0; i < 4; i++) remember(s, 2, 'killed');
    o.temper = 'hothead'; expect(of().strike).toBeGreaterThan(0); o.temper = 'greedy'; expect(of().profit ?? 0).toBeGreaterThan(of().strike ?? 0);
    for (let i = 0; i < 60; i++) s.bump('fallen'); expect(fear(s, 2)).toBeGreaterThanOrEqual(BOSS.scared); o.temper = 'hothead'; expect(of().strike).toBeUndefined();
  });
  it('can take your side, arm your enemy, ask for peace, or come for you', () => {
    const s = new Sim(7);
    act(s, 2, 1, 'broker'); expect(outfitOf(s, 1).wants?.kind).toBe('peace'); s.signOver(shopsOf(s, 1)[0], 'front'); expect(mindOf(s, 2).deeds.map(e => e.is)).toContain('spurned');
    const cash = s.state.gangCash[1]; act(s, 3, 1, 'arm'); expect(s.state.gangCash[1]).toBeGreaterThan(cash);
    const shops = shopsOf(s, 1).length; act(s, 4, 1, 'profit'); expect(shopsOf(s, 1).length).toBeLessThan(Math.max(1, shops));
    act(s, 3, 1, 'strike'); expect(outfitOf(s, 3).war).toBeGreaterThan(0);
  });
});

describe('the five ways to finish a gang', () => {
  it('wipes them out, but not until the safehouse is emptied', () => {
    const s = new Sim(7), o = outfitOf(s, 1); while (o.members.length) fell(s, o.members[0].who); expect(finished(s, 1)).toBe(false); expect(standing(s)).toContain(1);
    emptyLair(s, o); expect(finished(s, 1)).toBe(true); expect(standing(s)).not.toContain(1);
  });
  it('starves a gang the player went after, and leaves the others be', () => {
    const s = new Sim(7); s.signOver(shopsOf(s, 1)[0], 'front'); for (const g of [1, 2] as Gang[]) { for (const b of shopsOf(s, g)) { b.faction = -1; b.status = 'free'; } }
    for (let i = 0; i < WAYS.starve + 1; i++) day(s); expect(finished(s, 1)).toBe(true); expect(finished(s, 2)).toBe(false);
  });
  it('locks their leaders up with a detective’s help', () => {
    const s = new Sim(7); expect(buildCase(s, 1).ok).toBe(false); const o = officers(s)[0]; o.rel = 50; s.state.dirty = 9e5; expect(strikeDeal(s, 0).ok).toBe(true);
    for (let i = 0; i < 4; i++) { o.favors = 1; expect(buildCase(s, 1).ok).toBe(true); s.state.day++; }
    expect(finished(s, 1)).toBe(true);
    const k = new Sim(7), p = officers(k)[0]; p.rel = 50; k.state.dirty = 9e5; strikeDeal(k, 0); p.favors = 2; const b = k.state.biz.find(q => q.faction > 0 && q.status === 'gang' && k.district(q.lot) === 0);
    if (b) { expect(raidRival(k, 0).ok).toBe(true); expect(Math.max(...GANGS.map(g => mindOf(k, g).file))).toBe(WAYS.raid); }
  });
  /** Down to one shop, and scared. */
  function beatDown(s: Sim, g: Gang) { for (const b of shopsOf(s, g).slice(1)) { b.faction = -1; b.status = 'free'; } for (let i = 0; i < 40; i++) s.bump('fallen'); }
  it('takes them over across the table, once they are beaten down and scared', () => {
    const s = new Sim(7); expect(proud(s, 1)).toContain('Beat them down'); beatDown(s, 1); expect(proud(s, 1)).toBeNull();
    expect(takeOver(s, 1).ok).toBe(false); expect(askTalk(s, 1).ok).toBe(true); expect(takeOver(s, 1).ok).toBe(true);
    expect(vassal(s, 1)).toBe(true); expect(stance(s, outfitOf(s, 1))).toBe('works for you'); expect(atPeace(s, 1)).toBe(true); expect(standing(s)).not.toContain(1);
    const cash = s.state.dirty, their = shopsOf(s, 1).length; s.state.gangCash[1] = 5000; s.state.day++; s.advance(30); if (their) expect(s.state.dirty).toBeGreaterThan(cash - 200);
    crossed(s, 1, 4); expect(vassal(s, 1)).toBe(false); expect(outfitOf(s, 1).war).toBeGreaterThan(0);
  });
  it('breaks them from inside through a lieutenant, or starts a war trying', () => {
    let won = 0, lost = 0;
    for (const seed of [3, 4, 7, 11, 19, 23, 31, 42]) {
      const s = new Sim(seed), m = outfitOf(s, 1).members.find(q => !q.boss && fileOf(s, q.who)?.job)!, f = fileOf(s, m.who)!; expect(approachable(s, 1)).not.toContain(m); f.know.push('name', 'job'); expect(approachable(s, 1)).toContain(m);
      s.state.dirty = 9e5; const boss = bossOf(outfitOf(s, 1))!.who; expect(turnLieutenant(s, 1, m.who).ok).toBe(true); for (let i = 0; i < WAYS.plot + 1; i++) day(s);
      if (vassal(s, 1)) { won++; expect(bossOf(outfitOf(s, 1))!.who).toBe(m.who); expect(outfitOf(s, 1).members.some(q => q.who === boss)).toBe(false); } else { lost++; expect(outfitOf(s, 1).war).toBeGreaterThan(0); }
    }
    expect(won).toBeGreaterThan(0); expect(lost).toBeGreaterThan(0);
  });
  it('counts a loyal ally, but not a truce', () => {
    const s = new Sim(7); seal(s, 1, 'peace', 0); expect(beaten(s, 1)).toBe(false); seal(s, 1, 'pact', 2); expect(beaten(s, 1)).toBe(false);
    for (let i = 0; i < 3; i++) { remember(s, 1, 'kept'); remember(s, 1, 'truce'); remember(s, 1, 'gift'); } expect(beaten(s, 1)).toBe(true);
  });
});

describe('the city', () => {
  it('is yours when no boss is left against you', () => {
    const s = new Sim(7), cash = s.state.dirty; wipeAll(s);
    expect(warNow(s)).toBeNull(); expect(aftermath(s)!.outcome).toBe('won'); expect(s.state.dirty).toBeGreaterThanOrEqual(cash + WAR.reward.cash);
    expect(s.state.biz.filter(b => b.faction === 0 && b.status === 'front').length).toBeGreaterThan(0);
  });
  it('goes jumpy when a gang falls, and calms down again', () => {
    const s = new Sim(7); s.state.hour = 21; wipe(s, 1); expect(curfew(s)).toBe(true); for (let i = 0; i <= WAR.jumpy; i++) day(s); s.state.hour = 21; expect(curfew(s)).toBe(false); expect(warNow(s)).toBeTruthy();
  });
  it('can set a raised crew on a gang, with guns, guards and a flashpoint', () => {
    const { s } = ready(); expect(forces(s).length).toBe(1); expect(sendCrew(s, 1).ok).toBe(true); expect(outfitOf(s, 1).war).toBeGreaterThan(0);
    const was = odds(s); expect(buyGuns(s).ok).toBe(true); expect(odds(s)).toBeGreaterThan(was);
    expect(sendMen(s).ok).toBe(false); const p = s.state.people.find(q => q.job === 'street' && !q.crew)!; s.assign(p, 'guard', s.city.home); expect(sendMen(s).ok).toBe(true);
    const shops = shopsOf(s, 1).length; flashWon(s); flashWon(s); expect(shopsOf(s, 1).length).toBe(shops - 1);
    day(s); expect(warNow(s)!.log.length).toBeGreaterThan(1);
  });
  it('lets a war be bought off or talked out of', () => {
    const { s } = ready(); sendCrew(s, 1); expect(parley(s, 1).ok).toBe(true); expect(s.state.x.rivals.talk?.gang).toBe(1);
    s.state.x.rivals.talk = null; s.state.dirty = buyoffPrice(s, 1); expect(buyOff(s, 1).ok).toBe(true); expect(outfitOf(s, 1).war).toBe(0); expect(warNow(s)!.target).toBe(0);
  });
  it('can be fought in the street', () => {
    const { s } = ready(), g = street(7, s); sendCrew(s, 1); const f = warNow(s)!.flash!, q = lotPoint(g.city.lots[f.lot], -6);
    put(g, q.x, 0, q.z); flashOut(g); const foes = g.crowd.list.filter(a => a.kept === 'war'); expect(foes).toHaveLength(3); expect(foes[0].gang).toBe(1);
    for (const a of foes) a.mode = 'down'; flashOut(g); expect(f.done).toBe(true);
  });
  it('shows each boss and the ways on the phone', () => {
    const { s } = ready(), g = street(7, s); s.signOver(shopsOf(s, 1)[0], 'front');
    expect(warRows(g)[0]).toMatchObject({ h: 'The city' }); expect(rivalsScreen.tab!.rows(g, {} as never)[0]).toMatchObject({ h: 'The city' });
    const rows = bossRows(g, 2), open = rows.find(r => 'label' in r && r.label === 'Ways to finish them') as { run(): void }; open.run(); expect(bossRows(g, 2).length).toBeGreaterThan(rows.length + 4);
  });
});

describe('after it', () => {
  /** The city just won, with an operation loud enough that an ordinary day adds to the file. */
  function loud() { const s = new Sim(7); wipeAll(s); expect(s.state.x.feds.file).toBe(WAR.top); return s; }
  const noisy = (s: Sim) => day(s, () => { s.state.heat.fill(100); s.state.x.feds.last = s.now(); });
  it('gives the full 4 days at the top of the federal list, then a warrant, and the game goes on', () => {
    const s = loud(); expect(windowOpen(s)).toBe(true); expect(daysLeft(s)).toBe(WAR.window);
    for (let i = 1; i < WAR.window; i++) { noisy(s); expect(s.state.x.feds.indicted).toBe(false); expect(windowOpen(s)).toBe(true); }
    s.advance(22); expect(s.state.x.feds.indicted).toBe(false);
    s.advance(3); expect(windowOpen(s)).toBe(false); expect(s.state.x.feds.indicted).toBe(true); day(s); day(s); expect(s.state.day).toBeGreaterThan(WAR.window);
  });
  it('is stopped by paying the lawyer in those days', () => {
    const s = loud(); s.state.bank = FEDS.lawyer.cost; noisy(s); expect(payLawyer(s).ok).toBe(true); expect(warrantComing(s)).toBe(false);
    for (let i = 0; i < WAR.window; i++) noisy(s); expect(windowOpen(s)).toBe(false); expect(s.state.x.feds.indicted).toBe(false); expect(s.state.x.feds.hold).toBeUndefined();
  });
  it('is stopped by burning their file in those days', () => {
    const s = loud(); noisy(s); s.state.hand = { item: 'file', n: 1, furn: null }; expect(burnFile(s).ok).toBe(true); expect(warrantComing(s)).toBe(false);
    for (let i = 0; i < WAR.window; i++) noisy(s); expect(windowOpen(s)).toBe(false); expect(s.state.x.feds.indicted).toBe(false);
  });
  it('still comes if new crimes put the file back after the lawyer', () => {
    const s = loud(); s.state.bank = FEDS.lawyer.cost; payLawyer(s); evidence(s, 'robbery', 'A bank, the week after'); expect(warrantComing(s)).toBe(true); expect(s.state.x.feds.indicted).toBe(false);
    for (let i = 0; i < WAR.window; i++) day(s); expect(s.state.x.feds.indicted).toBe(true);
  });
  it('happens once', () => {
    const s = loud(); startWar(s, 1, 'again'); expect(sendCrew(s, 1).ok).toBe(false); expect(warNow(s)).toBeNull();
  });
});

describe('old saves', () => {
  it('loads one from before any of it', () => {
    const { s } = ready(), old = copy(s); delete old.x.war; delete old.x.bosses; delete old.x.ways; const two = new Sim(old);
    expect(two.state.x.war).toEqual({ now: null, over: null }); expect(two.state.x.bosses.minds).toHaveLength(4);
  });
  it('carries on a war that was under way', () => {
    const { s, c, r } = ready(), old = copy(s); r.war = true;
    old.x.war = { now: { by: 'crew', crew: c.corner, since: 1, sides: { 1: 'against', 2: 'out' }, score: 12, target: 1, crates: 1, help: 0, helped: -1, flash: null, ask: null, asked: 1, named: false, fought: [], seen: { fallen: 0, takeovers: 0, lairs: 0 }, log: ['Day 1: war'] }, over: null };
    old.x.feds.hold = 'war'; old.x.rise.crews[c.corner].war = true;
    const two = new Sim(old), w = warNow(two)!; expect(w).toMatchObject({ crew: c.corner, target: 1, crates: 1, freed: [], jumpy: 0 }); expect('sides' in w).toBe(false); expect(two.state.x.feds.hold).toBeUndefined();
    day(two); expect(warNow(two)).toBeTruthy();
  });
  it('keeps a war and the bosses across a save', () => {
    const { s } = ready(); sendCrew(s, 1); const two = new Sim(copy(s)); expect(warNow(two)).toEqual(warNow(s)); expect(two.state.x.bosses).toEqual(s.state.x.bosses);
  });
});

describe('favors and secrets', () => {
  const sergeant = (s: Sim) => { officers(s)[0].rel = 50; s.state.dirty = 9e5; strikeDeal(s, 0); officers(s)[0].favors = 3; };
  it('earns a favor for going after a gang they are feuding with, and spends it once', () => {
    const { s } = ready(); s.state.x.rivals.feuds['1-2'] = s.state.day; remember(s, 1, 'shop');
    expect(holdOf(s, 2).favors).toBe(1);
    expect(askStayOut(s, 2).ok).toBe(true); expect(quiet(s, 2)).toBe(true); expect(holdOf(s, 2).favors).toBe(0);
    expect(askStayOut(s, 2).ok).toBe(false);
    expect(leanings(s, 2, 1).map(q => q[0])).not.toContain('strike');
    remember(s, 2, 'shop'); expect(quiet(s, 2)).toBe(false);
  });
  it('holds a secret over a boss until it gets out', () => {
    const { s } = ready(); sergeant(s); startWar(s, 1, 'war');
    expect(pullFile(s, 1).ok).toBe(true); expect(holding(s, 1)).toBe(false);
    expect(holdOver(s, 1).ok).toBe(true); expect(holding(s, 1)).toBe(true); expect(outfitOf(s, 1).war).toBe(0);
    expect(opinion(s, 1).reasons.map(r => r.why)).toContain('You are holding something over them');
    s.state.hostility[1] = 100; const size = outfitOf(s, 1).members.length;
    remember(s, 1, 'shop');
    expect(holding(s, 1)).toBe(false); expect(secretOf(s, 1)).toBeNull(); expect(outfitOf(s, 1).members.length).toBe(size - 1);
  });
  it('can be put in the street on purpose, and dies with the boss', () => {
    const { s } = ready(); sergeant(s); pullFile(s, 1); s.state.gangCash[1] = 4000;
    expect(expose(s, 1).ok).toBe(true); expect(s.state.gangCash[1]).toBe(2000); expect(secretOf(s, 1)).toBeNull();
    expect(opinion(s, 1).reasons.map(r => r.why)).toContain('You put their business in the street');
    pullFile(s, 2); holdOver(s, 2); fell(s, bossOf(outfitOf(s, 2))!.who); expect(holding(s, 2)).toBe(false);
  });
  it('gets one boss’s secret out of another for a favor, and makes a held boss fold sooner', () => {
    const { s } = ready(); holdOf(s, 2).favors = 1;
    expect(askAbout(s, 2, 1).ok).toBe(true); expect(secretOf(s, 1)).not.toBeNull();
    for (const b of shopsOf(s, 1).slice(1)) { b.faction = -1; b.status = 'free'; }
    const before = proud(s, 1); holdOver(s, 1); expect(proud(s, 1)).not.toBe(before);
  });
  it('shows on the phone only once there is something to show', () => {
    const { s } = ready(), g = { sim: s } as never, labels = () => JSON.stringify(bossRows(g, 1));
    expect(labels()).not.toContain('Favors and secrets');
    holdOf(s, 1).favors = 1; expect(labels()).toContain('Favors and secrets');
  });
});

describe('quiet alliances', () => {
  /** A war on, and these gangs with every reason to hate the player. */
  function sour(gangs: Gang[] = [1, 2]) { const { s } = ready(); begin(s, 'test'); for (const g of gangs) for (let i = 0; i < 3; i++) remember(s, g, 'robbed'); return s; }
  const run = (s: Sim, days: number, each: () => void = () => {}) => { for (let i = 0; i < days; i++) day(s, () => { s.state.x.rivals.talk = null; each(); }); };
  const form = (s: Sim, members: Gang[] = [1, 2]) => (s.state.x.alliance.now = { members, since: s.state.day, at: 0, known: true, moved: false });
  it('forms only among unhappy bosses, and never takes every gang', () => {
    let formed = 0;
    for (const seed of [3, 7, 11, 19]) { const s = new Sim(seed); begin(s, 'test'); run(s, 12); expect(allianceNow(s)).toBeNull(); for (const g of GANGS) for (let i = 0; i < 3; i++) remember(s, g, 'robbed'); run(s, 20, () => { const a = allianceNow(s); if (a) { formed++; expect(a.members.length).toBeLessThan(GANGS.length); for (const g of a.members) expect(opinion(s, g).total).toBeLessThan(0); } }); }
    expect(formed).toBeGreaterThan(0);
  });
  it('moves once strong enough, with days of warning', () => {
    const s = sour(); form(s); expect(strength(s)).toBeGreaterThanOrEqual(needed(s));
    run(s, PACT.talks + 1); expect(allianceNow(s)!.at).toBeGreaterThan(s.state.day - 1); expect(allianceNow(s)!.moved).toBe(false);
    run(s, PACT.warning); expect(allianceNow(s)!.moved).toBe(true); for (const g of [1, 2] as Gang[]) expect(outfitOf(s, g).war).toBeGreaterThan(0);
  });
  it('breaks up when one of two is won round, held or scared', () => {
    const a = sour(); form(a); seal(a, 1, 'peace', 0); run(a, 1); expect(allianceNow(a)).toBeNull();
    const b = sour(); form(b); holdOf(b, 2).quiet = b.state.day + 6; run(b, 1); expect(allianceNow(b)).toBeNull();
    const c = sour(); form(c); for (let i = 0; i < 60; i++) c.bump('fallen'); run(c, 1); expect(allianceNow(c)).toBeNull();
    expect(out(c, 1)).toBe('scared');
  });
  it('shows on the phone only once the player has heard', () => {
    const s = sour(), g = { sim: s } as never, text = () => JSON.stringify(warRows(g)); form(s); s.state.x.alliance.now!.known = false;
    expect(text()).not.toContain('Talks against you'); s.state.x.alliance.now!.known = true; expect(text()).toContain('Talks against you');
  });
});

describe('slow schemes', () => {
  it('takes helpers, who add to the odds and to the risk', () => {
    const s = new Sim(7), m = outfitOf(s, 1).members.find(q => !q.boss && fileOf(s, q.who)?.job)!; fileOf(s, m.who)!.know.push('name', 'job');
    officers(s)[0].rel = 50; s.state.dirty = 9e5; strikeDeal(s, 0); officers(s)[0].favors = 1;
    expect(turnLieutenant(s, 1, m.who).ok).toBe(true); const odds = turnOdds(s, m, 1), risk = slipOdds(s, 1);
    expect(helpersFor(s, 1)).toContain('sergeant'); expect(addHelper(s, 1, 'sergeant').ok).toBe(true); expect(officers(s)[0].favors).toBe(0);
    expect(turnOdds(s, m, 1)).toBeGreaterThan(odds); expect(slipOdds(s, 1)).toBeGreaterThan(risk); expect(addHelper(s, 1, 'sergeant').ok).toBe(false);
  });
  it('can be given away before the day', () => {
    let early = 0;
    for (let seed = 1; seed <= 40; seed++) {
      const s = new Sim(seed), m = outfitOf(s, 1).members.find(q => !q.boss && fileOf(s, q.who)?.job); if (!m) continue;
      fileOf(s, m.who)!.know.push('name', 'job'); s.state.dirty = 9e5; turnLieutenant(s, 1, m.who); day(s); day(s); day(s);
      if (!mindOf(s, 1).plot) { early++; expect(outfitOf(s, 1).war).toBeGreaterThan(0); }
    }
    expect(early).toBeGreaterThan(0); expect(early).toBeLessThan(12);
  });
});

describe('the bosses’ meeting', () => {
  it('has big rooms to be held in, and opens in the evening', () => {
    for (const seed of [3, 7, 11, 19]) expect(halls(new Sim(seed)).length).toBeGreaterThan(3);
    const s = new Sim(7); s.state.x.meeting.now = { motion: 'truce', on: 0, day: s.state.day, place: 1, x: 0, z: 0, pledged: [], silenced: [], seated: false, backed: 0, trap: 0 }; s.state.hour = 12; expect(sit(s).ok).toBe(false); s.state.hour = 20; expect(sit(s).ok).toBe(true);
  });
  function table(motion: Motion = 'truce') { const { s } = ready(); begin(s, 'test'); s.state.x.meeting.now = { motion, on: 0, day: s.state.day + 3, place: 1, x: 0, z: 0, pledged: [], silenced: [], seated: false, backed: 0, trap: 0 }; s.state.dirty = 9e5; return s; }
  const today = (s: Sim) => { s.state.x.meeting.now!.day = s.state.day; s.state.hour = 21; };
  it('is only called once a war has been on a while, with days of notice', () => {
    let called = 0;
    for (const seed of [3, 7, 11, 19]) {
      const s = new Sim(seed); for (let i = 0; i < 6; i++) day(s); expect(meetingNow(s)).toBeNull(); begin(s, 'test');
      for (let i = 0; i < 40 && !meetingNow(s); i++) day(s, () => { s.state.heat.fill(90); });
      const m = meetingNow(s); if (m) { called++; expect(m.day - s.state.day).toBe(MEET.notice); }
    }
    expect(called).toBeGreaterThan(2);
  });
  it('can be worked on beforehand', () => {
    const s = table('head'); expect(carries(s)).toBe(false);
    holdOf(s, 1).favors = 1; expect(callFavor(s, 1).ok).toBe(true); expect(lean(s, 1)).toBeGreaterThan(0); expect(callFavor(s, 1).ok).toBe(false);
    outfitOf(s, 2).temper = 'greedy'; expect(bribe(s, 2).ok).toBe(false); s.state.x.meeting.now!.motion = 'truce'; const cash = s.state.dirty; expect(bribe(s, 2).ok).toBe(true); expect(s.state.dirty).toBe(cash - bribePrice(s, 2));
    expect(threaten(s, 3).ok).toBe(false); expect(opinion(s, 3).reasons.map(r => r.why)).toContain('You threatened them');
  });
  it('wins the city without a death when every boss puts you at the head', () => {
    const s = table('head'); s.state.x.meeting.standing = 1; for (const g of GANGS) holdOf(s, g).favors = 1; for (const g of GANGS) expect(callFavor(s, g).ok).toBe(true);
    today(s); expect(sit(s).ok).toBe(true); vote(s); s.advance(2); expect(head(s)).toBe(true); expect(standing(s)).toHaveLength(0); expect(aftermath(s)?.outcome).toBe('settled');
  });
  it('gives a seat, and then the player chooses what is put to them', () => {
    const s = table('seat'); expect(motions(s)).toHaveLength(0); for (const g of GANGS) { holdOf(s, g).favors = 1; callFavor(s, g); } today(s); sit(s); vote(s); expect(s.state.x.meeting.standing).toBe(1);
    s.state.x.meeting.now = { motion: 'truce', on: 0, day: s.state.day, place: 1, x: 0, z: 0, pledged: [], silenced: [], seated: false, backed: 0, trap: 0 };
    expect(propose(s, 'hit', 1).ok).toBe(true); for (const g of GANGS) if (g !== 1) { holdOf(s, g).favors = 1; callFavor(s, g); } vote(s);
    const before = opinion(s, 2).total; remember(s, 1, 'shop'); expect(opinion(s, 2).total).toBe(before);
  });
  it('votes without you, and can turn on you', () => {
    const s = table('you'); for (const g of GANGS) for (let i = 0; i < 3; i++) remember(s, g, 'robbed'); today(s); day(s);
    expect(meetingNow(s)).toBeNull(); expect(GANGS.filter(g => outfitOf(s, g).war).length).toBeGreaterThan(1);
  });
  it('can be a trap, or a massacre', () => {
    const a = table(); a.state.x.meeting.now!.trap = 2; today(a); expect(sit(a).ok).toBe(false); expect(outfitOf(a, 2).war).toBeGreaterThan(0); expect(meetingNow(a)).toBeNull();
    const c = new Sim(7); c.state.hour = 21; c.state.x.meeting.now = { motion: 'truce', on: 0, day: c.state.day, place: 1, x: 0, z: 0, pledged: [], silenced: [], seated: false, backed: 0, trap: 0 }; sit(c); expect(massacre(c).ok).toBe(false);
    const b = table(), bosses = GANGS.map(g => bossOf(outfitOf(b, g))!.who); today(b); sit(b); expect(canStrike(b)).toBe(true); expect(massacre(b).ok).toBe(true);
    for (const g of GANGS) expect(bossOf(outfitOf(b, g))?.who).not.toBe(bosses[g - 1]); expect(b.state.heat[0]).toBe(100); expect(meetingNow(b)).toBeNull();
  });
  it('lets you call out a secret at the table, or walk out', () => {
    const s = table(); s.state.x.leverage.holds[0].secret = { boss: bossOf(outfitOf(s, 1))!.who, what: 0, held: false }; today(s);
    expect(callOut(s, 1).ok).toBe(false); sit(s); expect(callOut(s, 1).ok).toBe(true); expect(voters(s)).not.toContain(1); expect(walkOut(s).ok).toBe(true); expect(meetingNow(s)).toBeNull();
  });
  it('shows on the phone when it is called', () => {
    const s = table(), g = { sim: s } as never; expect(JSON.stringify(warRows(g))).toContain('The bosses');
  });
});
