import { beforeEach, describe, expect, it } from 'vitest';
import { detectiveRows, detectiveScreen } from '../src/ui/detective';
import { CASE, askAbout, clean, detective, enemies, expose, greet, noteTheft, partners, payOff, priceOf, recover, refuse, remove, sellWord, sendAfter, setAgainst, setCount, sleuths, takeJob, together, type Motive } from '../src/sim/detective';
import { officerOf, strikeDeal } from '../src/sim/precinct';
import { Sim } from '../src/sim/sim';

let sim: Sim, home: number;
beforeEach(() => { sim = new Sim(5); home = sim.city.home; sim.state.dirty = 5000; sim.state.heat.fill(0); });
const one = (motive: Motive) => { const d = sleuths(sim)[0]; d.motive = motive; return d; };
const at = (day: number) => { sim.state.day = day; detective.day(sim); };
const later = () => { const d = sleuths(sim)[0]; d.move!.until = sim.now(); detective.hour(sim); };
/** One who has been met, warned, and is now watching. */
const watched = (motive: Motive) => { const d = one(motive); d.met = true; d.stage = 1; d.lean = 90; sim.state.heat.fill(60); at(CASE.from); expect(d.move?.kind).toBe('watch'); return d; };

describe('the city detective', () => {
  it('is one by default, with up to three of different motives on request', () => {
    expect(sleuths(sim)).toHaveLength(1);
    setCount(sim, 3); expect(new Set(sleuths(sim).map(d => d.motive)).size).toBe(3);
    setCount(sim, 1); expect(sleuths(sim)).toHaveLength(1);
    const two = new Sim(5, { detectives: 2 }); expect(sleuths(two)).toHaveLength(2);
  });
  it('leaves precinct deals as they were', () => { officerOf(sim, 0).rel = 50; sim.state.dirty = 9e5; expect(strikeDeal(sim, 0).ok).toBe(true); });
  it('comes to introduce themselves, and again until met', () => {
    at(CASE.hello); const d = sleuths(sim)[0]; expect(d.visit?.why).toBe('hello');
    at(9); expect(d.visit?.why).toBe('hello'); greet(sim, d); expect(d.met).toBe(true); expect(d.visit).toBeNull();
  });
  it('comes round after a break-in', () => { noteTheft(sim, home, 300); expect(sleuths(sim)[0].visit?.why).toBe('theft'); });
  it('warns first, and loses interest if the player lies low', () => {
    const d = one('take'); d.met = true; d.lean = 50; sim.state.heat.fill(60); at(5); expect(d.stage).toBe(1); expect(d.visit?.why).toBe('warn'); expect(d.move).toBeNull();
    sim.state.heat.fill(0); for (let day = 6; day < 12; day++) at(day); expect(d.stage).toBe(0);
  });
  it('on the take names a price that rises with each refusal', () => {
    const d = watched('take'); later(); expect(d.move?.kind).toBe('price'); const first = d.move!.price;
    expect(refuse(sim, d.id).ok).toBe(true); expect(priceOf(sim, d)).toBeGreaterThan(first);
    sim.state.heat.fill(60); d.lean = 90; at(CASE.from + 1); later(); expect(payOff(sim, d.id).ok).toBe(true); expect(d.lean).toBe(0);
  });
  it('on a crusade searches the place', () => {
    const d = watched('crusader'), lot = d.move!.lot, b = sim.bizAt(lot)!; b.store.weed = 30; later();
    expect(d.move).toBeNull(); expect(b.store.weed).toBe(20); expect(b.closedUntil).toBeGreaterThan(sim.now());
  });
  it('after headlines takes a bigger name, or arrests', () => {
    let d = watched('climber'); later(); expect(d.move?.kind).toBe('name'); sim.state.x.unlocks.gangs = [1]; sellWord(sim, d.id, 1); expect(d.move).toBeNull();
    d = watched('climber'); later(); later(); expect(sim.state.x.detective.collar).toBe(d.id + 1);
  });
  it('with their own crew offers a job that is sometimes a setup', () => {
    const seen = new Set<boolean>();
    for (let day = 5; day < 30; day++) { const d = one('crew'); d.move = { kind: 'job', lot: home, until: sim.now() + 24, price: 0 }; sim.state.day = day; sim.state.x.detective.collar = 0; takeJob(sim, d.id); seen.add(!!sim.state.x.detective.collar); }
    expect(seen.size).toBe(2);
  });
  it('helps only a clean player with a theft', () => {
    const d = one('climber'); noteTheft(sim, home, 300); sim.crime(0, 5); expect(clean(sim)).toBe(false); expect(recover(sim, d.id).ok).toBe(false);
    sim.state.heat.fill(0); sim.state.x.detective.last = -999; expect(recover(sim, d.id).ok).toBe(true); expect(sim.state.dirty).toBe(5300);
  });
  it('can be brought down without a shot when crooked and there is proof', () => {
    const d = one('take'); d.met = true; expect(expose(sim, d.id).ok).toBe(false);
    const locals = sim.state.people.filter(q => q.job === 'owner' && sim.district(q.lot) === d.district).slice(0, 2);
    for (const p of locals) { p.rel = 40; officerOf(sim, d.district).knows.push(p.id); askAbout(sim, d.id, p); }
    // Rumors alone are not enough; needs at least 1 piece of hard proof (e.g. payoff or broker dossier).
    expect(expose(sim, d.id).ok).toBe(false);
    d.proof.push('broker');
    expect(expose(sim, d.id).ok).toBe(true); expect(sleuths(sim)).toHaveLength(0); expect(Math.max(...sim.state.heat)).toBe(0);
  });
  it('brings the city down on the player when cut down, and is replaced after two weeks', () => {
    const d = sleuths(sim)[0]; sim.state.day = 10; remove(sim, d.id, 'violence'); expect(Math.min(...sim.state.heat)).toBeGreaterThan(0);
    at(10 + CASE.replace - 1); expect(sleuths(sim)).toHaveLength(0); at(10 + CASE.replace); expect(sleuths(sim)).toHaveLength(1); expect(sleuths(sim)[0].last).not.toBe(d.last);
  });
  it('can be sent after, and remembers it if that fails', () => {
    const outcomes = new Set<string>();
    for (let day = 1; day < 30; day++) {
      const s = new Sim(5); s.state.day = day; s.state.dirty = 9e4; const d = sleuths(s)[0];
      d.hit = { at: s.now(), corner: 0, who: [] }; detective.hour(s); outcomes.add(sleuths(s).length ? (sleuths(s)[0].lean === 100 ? 'failed' : 'other') : 'done');
    }
    expect(outcomes).toEqual(new Set(['done', 'failed'])); expect(sendAfter(sim, sleuths(sim)[0].id, 999).ok).toBe(false);
  });
  it('works with its own kind, against the rest, and can be played off', () => {
    setCount(sim, 3); const [a, b, c] = sleuths(sim); a.motive = 'take'; b.motive = 'crew'; c.motive = 'crusader';
    expect(partners(sim, a)).toEqual([b]); expect(enemies(sim, a)).toEqual([c]);
    a.move = { kind: 'price', lot: home, until: sim.now() + 24, price: 500 }; expect(setAgainst(sim, c.id, a.id).ok).toBe(true); expect(a.move).toBeNull();
    expect(setAgainst(sim, a.id, b.id).ok).toBe(false); b.proof.push('paid'); expect(setAgainst(sim, a.id, b.id).ok).toBe(true); expect(together(sim, a, b)).toBe(false);
  });
  it('has a window and a place on the phone', () => {
    const d = one('take'); d.met = true; const g = { sim, city: sim.city, say: () => {} } as never;
    expect(detectiveRows(g).length).toBeGreaterThan(3); expect(detectiveScreen).toBeDefined();
  });
});
