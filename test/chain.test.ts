import { describe, expect, it } from 'vitest';
import { CHAIN, accept, awaited, blocked, calling, deposit, drinks, fee, greeted, passTime, payUp, progress, sendWord, stranger, tieOf, vouch } from '../src/sim/chain';
import { GANGS, type Gang } from '../src/sim/data';
import { fileOf, haunt } from '../src/sim/nemesis';
import { bossOf, crossed, die, memberBy, outfitOf, person, startWar, whereIs } from '../src/sim/rivals';
import { Sim, type State } from '../src/sim/sim';
import { CHECKS } from '../src/tour/checks';
import { setScene, tourSim } from '../src/tour/run';
import { lotPoint } from '../src/world/city';
import { street } from './street';

/** A player with cash whom the gang has seen around. */
function known(seed = 1) { const s = new Sim(seed); s.state.dirty = 5000; s.state.hostility[1] = 20; tieOf(s, 1).face = CHAIN.trusted; return s; }
const until = (s: Sim, ok: () => boolean, most = 60) => { for (let i = 0; i < most && !ok(); i++) { s.state.hostility[1] = 20; s.advance(1); } expect(ok()).toBe(true); };

describe('getting close to a gang', () => {
  it('starts as a stranger nobody carries a message for, and takes more than one day of talk', () => {
    const s = new Sim(1), o = outfitOf(s, 1), p = person(s, o.members.find(m => !m.boss)!); s.state.dirty = 1000; expect(GANGS.every(g => stranger(s, g))).toBe(true); expect(sendWord(s, 1).ok).toBe(false);
    expect(passTime(s, 1, p).ok).toBe(true); expect(passTime(s, 1, p).ok).toBe(false); expect(drinks(s, 1, p).ok).toBe(true); expect(drinks(s, 1, p).ok).toBe(false); expect(s.state.dirty).toBe(1000 - CHAIN.round); expect(stranger(s, 1)).toBe(true);
  });
  it('is quicker with a word from somebody who owes a favor', () => { const s = new Sim(1), p = s.state.people[s.state.biz.find(b => b.owner >= 0)!.owner]; expect(vouch(s, p, 1).ok).toBe(false); p.favors = 1; expect(vouch(s, p, 1).ok).toBe(true); expect(p.favors).toBe(0); expect(stranger(s, 1)).toBe(false); });
  it('goes up through a lieutenant and the right hand until the boss calls', () => {
    const s = known(), o = outfitOf(s, 1), t = tieOf(s, 1); expect(accept(s, 1).ok).toBe(false); expect(sendWord(s, 1).ok).toBe(true); expect(sendWord(s, 1).ok).toBe(false);
    until(s, () => t.step === 'lieutenant'); const first = t.who; expect(awaited(s, 1, first)).toBe('lieutenant'); expect(progress(s, 1).place).toBe(memberBy(s, first)!.m.post); expect(progress(s, 1).place).toBeGreaterThanOrEqual(0);
    expect(deposit(s, 1).ok).toBe(false); const cash = s.state.dirty, f = fee(s, 1); expect(payUp(s, 1).ok).toBe(true); expect(s.state.dirty).toBe(cash - f.cash); expect(t.step).toBe('right'); expect(t.who).not.toBe(first); expect(fileOf(s, t.who)!.job).toBe('right');
    expect(deposit(s, 1).ok).toBe(true); expect(t.held).toBe(CHAIN.deposit); until(s, () => calling(s, 1)); expect(s.state.hour).toBeGreaterThanOrEqual(9); expect(s.state.hour).toBeLessThan(23);
    expect(accept(s, 1).ok).toBe(true); const before = s.state.dirty; greeted(s, 1); greeted(s, 1); expect(s.state.dirty).toBe(before + CHAIN.deposit); expect(t.boss).toBe(bossOf(o)!.who);
    // Once they have met, one message is enough.
    s.state.x.rivals.talk = null; s.advance(1); expect(t.step).toBe('none'); expect(sendWord(s, 1).ok).toBe(true); expect(t.step).toBe('boss');
  });
  it('takes goods the gang is short of in place of cash', () => { const s = known(); sendWord(s, 1); until(s, () => tieOf(s, 1).step === 'lieutenant'); const q = fee(s, 1).goods[0], cash = s.state.dirty; expect(payUp(s, 1, q.item).ok).toBe(false); s.state.bag[q.item] = q.n; expect(payUp(s, 1, q.item).ok).toBe(true); expect(s.carrying(q.item)).toBe(0); expect(s.state.dirty).toBe(cash); });
  it('keeps the deposit of somebody who does not answer, or does not turn up', () => {
    for (const answer of [false, true]) {
      const s = known(), t = tieOf(s, 1); sendWord(s, 1); until(s, () => t.step === 'lieutenant'); payUp(s, 1); deposit(s, 1); until(s, () => t.step === 'called'); if (answer) accept(s, 1); const cash = s.state.dirty;
      for (let i = 0; i < CHAIN.wait + 2; i++) { s.state.hostility[1] = 20; s.advance(1); } expect(t.held).toBe(0); expect(t.step).toBe('none'); expect(s.state.dirty).toBeLessThanOrEqual(cash);
    }
  });
  it('finds the next one when somebody on the way dies, and goes straight up when nobody is left between', () => {
    const s = known(), o = outfitOf(s, 1), t = tieOf(s, 1); sendWord(s, 1); until(s, () => t.step === 'lieutenant'); const q = memberBy(s, t.who)!; die(s, o, q.m, false); s.advance(1); expect(t.who).not.toBe(q.m.who); expect(['lieutenant', 'right']).toContain(t.step);
    for (const m of o.members.filter(x => !x.boss)) die(s, o, m, false); s.advance(1); expect(t.step).toBe('boss');
  });
  it('ends with a war, and hurting them sets the player back', () => {
    const s = known(), t = tieOf(s, 1); sendWord(s, 1); startWar(s, 1, 'War'); s.advance(1); expect(t.step).toBe('none'); expect(blocked(s, 1)).toContain('war'); const q = known(); crossed(q, 1, 4); expect(tieOf(q, 1).face).toBe(CHAIN.trusted - CHAIN.blow);
  });
  it('lets the player answer a boss who wants something', () => { const s = new Sim(1), o = outfitOf(s, 1); o.wants = { kind: 'turf', against: 0, until: s.now() + 72 }; expect(calling(s, 1)).toBe(true); expect(accept(s, 1).ok).toBe(true); expect(s.state.x.rivals.talk!.theirs!.kind).toBe('turf'); });
  it('survives saving, and an old save remembers who the player dealt with', () => {
    const s = known(); sendWord(s, 1); s.advance(30); const again = new Sim(JSON.parse(JSON.stringify(s.snapshot())) as State); expect(tieOf(again, 1)).toEqual(tieOf(s, 1));
    const old = JSON.parse(JSON.stringify(s.snapshot())) as State; delete (old.x as unknown as Record<string, unknown>).chain; old.x.rivals.outfits[1].treaties = [{ kind: 'peace', until: 9999, against: 0 }]; const back = new Sim(old); expect(tieOf(back, 2).boss).toBe(bossOf(outfitOf(back, 2))!.who); expect(tieOf(back, 3).face).toBe(0);
  });
});
describe('a boss', () => {
  it('is never at a shop, and the board says so', () => { for (const seed of [1, 23]) { const s = new Sim(seed); for (const g of GANGS) { const o = outfitOf(s, g), b = bossOf(o)!; for (let h = 0; h < 24; h++) { s.state.hour = h; expect(whereIs(s, o, b)).toBe('lair'); } const f = fileOf(s, b.who)!; f.know.push('post'); s.state.x.unlocks.all = true; expect(haunt(s, f)!.text).toContain('safehouse'); } } });
  it('has a right hand out on the street', () => { for (const seed of [1, 23, 7920]) { const s = new Sim(seed); s.advance(24); for (const g of GANGS) { const m = outfitOf(s, g).members.find(q => fileOf(s, q.who)?.job === 'right'); if (m) expect(m.post).toBeGreaterThanOrEqual(0); } } });
});
describe('their people in the street', () => {
  const still = { x: 0, z: 0, run: false, jump: false, brake: false, up: 0, crouch: false };
  /** Seconds until they go for somebody who stands at the door of their shop, or 60 if they never do. */
  function patience(face: number) {
    const go = CHECKS.find(c => c.id === 'loiter')!.go!, g = street(0, tourSim(go)); setScene(g, go); const men = () => g.crowd.list.filter(a => a.kind === 'goon' && !a.raider), lot = men()[0].home, b = g.sim.bizAt(lot)!, door = lotPoint(g.city.lots[lot % 1000], -1);
    tieOf(g.sim, b.faction as Gang).face = face; Object.assign(g.player, { x: door.x, z: door.z }); for (let t = 0; t < 60; t += 1 / 30) { g.update(1 / 30, still); if (men().some(a => a.mode === 'fight')) return t; } return 60;
  }
  it('lose patience with a stranger, and not with a face they know', () => { const cold = patience(0); expect(cold).toBeGreaterThan(10); expect(cold).toBeLessThan(45); expect(patience(CHAIN.known)).toBe(60); });
});
