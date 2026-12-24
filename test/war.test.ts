import { describe, expect, it } from 'vitest';
import { flashOut } from '../src/game/war';
import { GANGS } from '../src/sim/data';
import { seal, shopsOf, outfitOf } from '../src/sim/rivals';
import { back, bossOfCrew, riseOf, stageUp } from '../src/sim/rise';
import { Sim } from '../src/sim/sim';
import { FEDS } from '../src/sim/data';
import { WAR, WAYS_OUT, aftermath, barred, begin, buyGuns, buyOff, buyoffPrice, curfew, daysLeft, enemies, flashWon, forces, odds, parley, sendMen, warNow, warrantComing, windowOpen } from '../src/sim/war';
import { burnFile, evidence, payLawyer } from '../src/sim/feds';
import { rivalsScreen } from '../src/ui/rivals';
import { warRows } from '../src/ui/war';
import { street, put } from './street';
import { lotPoint } from '../src/world/city';

/** A small gang of the player's raising, strong enough for a war. */
function ready(seed = 7) {
  const s = new Sim(seed), c = s.state.x.rivals.crews.find(q => !q.hustle)!; bossOfCrew(s, c).rel = 20; s.state.dirty = 9e5; expect(back(s, c).ok).toBe(true); const r = riseOf(s, c)!;
  stageUp(s, c, r); stageUp(s, c, r); r.loyalty = 90; r.shape.muscle = 45; r.care = 8;
  expect(r.more.length).toBeGreaterThanOrEqual(2); return { s, c, r };
}
const day = (s: Sim, each: () => void = () => {}) => { s.state.health = 100; s.state.dirty = 9e5; each(); s.advance(24); };
const out = (s: Sim) => { for (let i = 0; i < 12 && warNow(s); i++) day(s); expect(warNow(s)).toBeNull(); return aftermath(s)!; };

describe('the war for the city', () => {
  it('needs a strong small gang the player raised', () => {
    const s = new Sim(7), c = s.state.x.rivals.crews.find(q => !q.hustle)!; expect(forces(s)).toEqual([]); expect(begin(s, c, 'you').ok).toBe(false);
    const k = ready(); k.r.shape.muscle = 0; expect(barred(k.s, k.c, 'you')).toContain('guns'); k.r.shape.muscle = 45; k.r.loyalty = 62; expect(barred(k.s, k.c, 'you')).toBeNull(); expect(barred(k.s, k.c, 'crew')).not.toBeNull();
  });
  it('puts the federal agents on a player who runs it, and only hints at one who advises', () => {
    const you = ready(), crew = ready();
    expect(begin(you.s, you.c, 'you').ok).toBe(true); expect(begin(crew.s, crew.c, 'crew').ok).toBe(true);
    expect(you.s.state.x.feds.file).toBeGreaterThanOrEqual(WAR.named); expect(crew.s.state.x.feds.file).toBeLessThan(FEDS.stages[1]);
    expect(enemies(you.s).length).toBeGreaterThan(0); expect(begin(you.s, you.c, 'you').ok).toBe(false);
    for (const o of enemies(you.s)) expect(o.war).toBeGreaterThan(0); for (const o of enemies(crew.s)) expect(o.war).toBe(0);
  });
  it('shuts shops early and puts heat on the streets while it lasts', () => {
    const { s, c } = ready(); const b = s.state.biz.find(q => q.faction === -1 && s.kind(q) === 'bar')!; s.state.hour = 21; expect(s.afterHours(b)).toBe(false);
    begin(s, c, 'you'); expect(curfew(s)).toBe(true); expect(s.afterHours(b)).toBe(true); s.state.hour = 12; expect(curfew(s)).toBe(false);
    const heat = s.state.heat.reduce((a, n) => a + n, 0); day(s); if (warNow(s)) expect(s.state.heat.reduce((a, n) => a + n, 0)).toBeGreaterThan(heat - 25 * s.state.heat.length);
  });
  it('gets better odds with guns and guards, and counts a flashpoint once', () => {
    const { s, c } = ready(); begin(s, c, 'you'); const was = odds(s); expect(buyGuns(s).ok).toBe(true); expect(odds(s)).toBeGreaterThan(was);
    expect(sendMen(s).ok).toBe(false); const p = s.state.people.find(q => q.job === 'street' && !q.crew)!; s.assign(p, 'guard', s.city.home);
    const score = warNow(s)!.score; flashWon(s); flashWon(s); expect(warNow(s)?.score ?? score + WAR.flash).toBe(score + WAR.flash);
  });
  it('can be settled by buying the other side off, and always ends within a week', () => {
    const { s, c } = ready(); begin(s, c, 'you');
    for (const o of enemies(s)) { s.state.dirty = buyoffPrice(s, o.gang); expect(buyOff(s, o.gang).ok).toBe(true); }
    expect(warNow(s)).toBeNull(); expect(aftermath(s)!.outcome).toBe('settled'); expect(begin(s, c, 'you').ok).toBe(false);
    for (const seed of [3, 4, 11, 19]) { const k = ready(seed); begin(k.s, k.c, 'you'); expect(['won', 'lost', 'settled']).toContain(out(k.s).outcome); }
  });
  it('can be settled at the table', () => {
    const { s, c } = ready(); begin(s, c, 'you'); const foes = enemies(s).map(o => o.gang); expect(parley(s, foes[0]).ok).toBe(true); expect(s.state.x.rivals.talk?.gang).toBe(foes[0]);
    for (const g of foes) seal(s, g, 'peace', 0); s.advance(2); expect(warNow(s)).toBeNull();
  });
  it('leaves the winner richer with their shops, and the loser with nothing of the crew', () => {
    const won = ready(); begin(won.s, won.c, 'you'); const foes = enemies(won.s).map(o => o.gang), cash = won.s.state.dirty, fronts = () => won.s.state.biz.filter(b => b.faction === 0).length, had = fronts();
    warNow(won.s)!.score = WAR.win; won.s.advance(2);
    expect(aftermath(won.s)!.outcome).toBe('won'); expect(won.s.state.dirty).toBeGreaterThan(cash); expect(fronts()).toBeGreaterThan(had); for (const g of foes) { expect(shopsOf(won.s, g)).toHaveLength(0); expect(outfitOf(won.s, g).war).toBe(0); }
    expect(Object.values(won.s.state.x.corners.moods).some(m => m.rough >= 40)).toBe(true);
    const lost = ready(); begin(lost.s, lost.c, 'you'); warNow(lost.s)!.score = -WAR.win; const money = lost.s.state.dirty; lost.s.advance(2);
    expect(aftermath(lost.s)!.outcome).toBe('lost'); expect(lost.s.state.dirty).toBeLessThan(money); expect(lost.c.state).toBe('beaten'); expect(lost.r.standing).toBe('over');
  });
  it('lets a crew that runs it come apart under the strain', () => {
    const { s, c, r } = ready(); begin(s, c, 'crew'); r.loyalty = 15; day(s); expect(aftermath(s)!.outcome).toBe('lost'); expect(r.standing).not.toBe('with');
  });
  /** A war just won, with an operation loud enough that an ordinary day adds to the file. */
  function loud() {
    const k = ready(); begin(k.s, k.c, 'you'); warNow(k.s)!.score = WAR.win; k.s.advance(2); expect(k.s.state.x.feds.file).toBe(WAR.top); return k.s;
  }
  const noisy = (s: Sim) => day(s, () => { s.state.heat.fill(100); s.state.x.feds.last = s.now(); });
  it('gives the full 4 days at the top of the federal list, then a warrant, and the game goes on', () => {
    const s = loud(); expect(windowOpen(s)).toBe(true); expect(daysLeft(s)).toBe(WAR.window); expect(WAYS_OUT).toEqual([]);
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
  it('signs no warrant while the war is still on', () => {
    const { s, c } = ready(); begin(s, c, 'you'); evidence(s, 'robbery', 'In the middle of it', 10); expect(s.state.x.feds.file).toBeLessThan(100); expect(s.state.x.feds.indicted).toBe(false);
  });
  it('loads a save from before it, and keeps a war across a save', () => {
    const copy = (q: Sim) => JSON.parse(JSON.stringify(q.snapshot()));
    const { s, c } = ready(), old = copy(s); delete old.x.war; expect(new Sim(old).state.x.war).toEqual({ now: null, over: null });
    begin(s, c, 'you'); const two = new Sim(copy(s)); expect(warNow(two)).toEqual(warNow(s)); expect(out(two).outcome).toBeTruthy();
  });
  it('stays off the phone until a small gang exists', () => {
    const s = new Sim(7), g = street(7, s); expect(warRows(g)).toEqual([]);
    const k = ready(), h = street(7, k.s); expect(warRows(h).length).toBeGreaterThan(0); expect(rivalsScreen.tab!.rows(h, {} as never)[0]).toMatchObject({ h: 'The war for the city' });
  });
  it('can be fought in the street', () => {
    const { s, c } = ready(), g = street(7, s); begin(s, c, 'you'); const f = warNow(s)!.flash!, q = lotPoint(g.city.lots[f.lot], -6);
    put(g, q.x, 0, q.z); flashOut(g); const foes = g.crowd.list.filter(a => a.kept === 'war'); expect(foes).toHaveLength(3); expect(foes[0].gang).toBe(f.gang);
    const score = warNow(s)!.score; for (const a of foes) a.mode = 'down'; flashOut(g); expect(f.done).toBe(true); expect(warNow(s)!.score).toBeGreaterThan(score); expect(GANGS).toContain(f.gang);
  });
});
