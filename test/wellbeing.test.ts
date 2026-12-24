import { describe, expect, it } from 'vitest';
import { cutOf, extraFrom, plight } from '../src/sim/crew';
import { refusal } from '../src/sim/features';
import { DISHES, ENERGY, fatigueOf } from '../src/sim/needs';
import { hoursOf, setShift, working } from '../src/sim/schedule';
import { Sim, type Person, type Role } from '../src/sim/sim';
import { WELLBEING, answerRaise, bodyOf, buyCoffee, buyMeal, cleanUp, energyOf, handsOf, hasCot, nightOff, styleFor, tiredness, treat } from '../src/sim/wellbeing';
import { furnish, own, shop } from '../src/tour/stage';

const free = (s: Sim) => s.state.people.filter(p => p.job === 'street' && !p.crew && !refusal(s, 'hire', p)).at(-1)!;
function worker(seed: number, role: Role = 'guard', shift: 'day' | 'all' = 'all'): [Sim, Person, number] {
  const s = new Sim(seed), b = own(s, shop(s, 'laundry', 'diner')), p = free(s); p.rel = 50; s.state.dirty = 9000; expect(s.recruit(p).ok).toBe(true); s.assign(p, role, b.lot); if (shift === 'all') setShift(s, p, 'all'); return [s, p, b.lot];
}
const body = (s: Sim, p: Person) => s.state.x.wellbeing.crew[p.id];
const run = (s: Sim, hours: number) => { for (let i = 0; i < hours; i++) { s.state.dirty = Math.max(s.state.dirty, 3000); s.state.health = 100; s.advance(1); } };

describe('crew energy', () => {
  it('never runs out for somebody who goes home', () => {
    const [s, p] = worker(7, 'guard', 'day'); for (let i = 0; i < 24 * 8; i++) { run(s, 1); expect(bodyOf(s, p).energy).toBeGreaterThan(60); }
    s.state.hour = hoursOf(s, p)[0]; expect(tiredness(s, p)).toBe(0); expect(bodyOf(s, p).clean).toBe(1);
  });
  it('wears down in about three days around the clock, and stops there', () => {
    const [s, p] = worker(7); run(s, 48); expect(tiredness(s, p)).toBe(0); run(s, 48); expect(tiredness(s, p)).toBe(1);
    // No gang has a grudge, so that the only thing wearing them down is the hours.
    for (let i = 0; i < 24 * 8; i++) { s.state.hostility.fill(0); run(s, 1); }
    expect(bodyOf(s, p).energy).toBeCloseTo(ENERGY.breath, 0); expect(fatigueOf(bodyOf(s, p).energy)).toBe(1); expect(working(s, p)).toBe(true); expect(handsOf(s, p)).toBeGreaterThan(0.75); expect(bodyOf(s, p).clean).toBeLessThan(0.6);
  });
  it('keeps up with a bed at work, one for each', () => {
    const [s, p, lot] = worker(7); furnish(s, lot, 'sofa'); expect(hasCot(s, p)).toBe(true); run(s, 24 * 8); expect(tiredness(s, p)).toBe(0);
    const q = free(s); q.crew = 'guard'; q.post = lot; expect([p, q].filter(x => hasCot(s, x))).toHaveLength(1);
    q.post = p.post = s.city.home; expect(s.has(s.city.home, 'bed')).toBe(true); expect(hasCot(s, p)).toBe(false);
  });
  it('makes tired hands slower, clumsier and easier to catch', () => {
    const [s, p] = worker(7, 'operator'), at = (e: number) => { s.bend('work', p); body(s, p).energy = e; return { work: s.bend('work', p), fight: s.bend('fight', p), heat: s.bend('heat', p), goods: Array.from({ length: 400 }, () => extraFrom(s, p, 10)).reduce((a, b) => a + b, 0) }; };
    run(s, 1); const a = at(90), b = at(20); expect(b.work).toBeLessThan(a.work * 0.9); expect(b.fight).toBeLessThan(a.fight); expect(b.heat).toBeGreaterThan(a.heat); expect(a.goods).toBe(0); expect(b.goods).toBeLessThan(-200);
    body(s, p).energy = 0; for (let i = 0; i < 50; i++) expect(extraFrom(s, p, 1)).toBeGreaterThanOrEqual(-1);
  });
  it('comes back with coffee, less each time, and only while somewhere is open', () => {
    const [s, p] = worker(7); run(s, 1); s.state.hour = 12; body(s, p).energy = 20; buyCoffee(s, p); const first = bodyOf(s, p).energy - 20; expect(first).toBe(ENERGY.coffee); buyCoffee(s, p); expect(bodyOf(s, p).energy - 20 - first).toBeLessThan(first);
    s.state.hour = 3; expect(buyCoffee(s, p).ok).toBe(false);
  });
  it('comes back with a night off, during which they do nothing', () => {
    const [s, p] = worker(7); run(s, 1); expect(nightOff(s, p).ok).toBe(false); body(s, p).energy = 20; expect(nightOff(s, p).ok).toBe(true); expect(working(s, p)).toBe(false); expect(plight(s, p)).toContain('asleep');
    run(s, WELLBEING.off); expect(working(s, p)).toBe(true); expect(tiredness(s, p)).toBe(0);
  });
});
describe('crew meals, looks and pay', () => {
  it('gives each dish its own effect for a while', () => {
    const [s, p] = worker(7, 'runner'); run(s, 1); s.state.hour = 12; const was = { fight: s.bend('fight', p), work: s.bend('work', p) };
    expect(buyMeal(s, p, 'burger').ok).toBe(true); expect(s.bend('fight', p)).toBeCloseTo(was.fight * 1.35); expect(buyMeal(s, p, 'noodles').ok).toBe(false);
    body(s, p).fed = null; buyMeal(s, p, 'noodles'); expect(s.bend('work', p)).toBeCloseTo(was.work * 1.2); run(s, DISHES.noodles.hours + 1); expect(s.bend('work', p)).toBeCloseTo(was.work, 1);
  });
  it('sells for a little more when they look sharp and less when filthy', () => {
    const [s, p] = worker(7, 'runner'); run(s, 1); const plain = cutOf(s, p); body(s, p).clean = 0.4; expect(cutOf(s, p)).toBeLessThan(plain); expect(cleanUp(s, p).ok).toBe(true); expect(cutOf(s, p)).toBeGreaterThan(plain);
  });
  it('asks for more pay when it never sleeps, which ends when it goes home', () => {
    const [s, p] = worker(11); let days = 0; 
    // Being hurt by a gang means resting, so none has a grudge here.
    while (!body(s, p)?.waiting && days++ < 60) for (let i = 0; i < 24; i++) { s.state.hostility.fill(0); run(s, 1); }
    expect(bodyOf(s, p).waiting).toBe(true); expect(days).toBeGreaterThan(3);
    const was = s.wage(p); expect(answerRaise(s, p, true).ok).toBe(true); expect(s.wage(p)).toBeGreaterThan(was); setShift(s, p, 'day'); s.advance(24); expect(bodyOf(s, p).raise).toBe(false);
  });
  it('starts older saves rested, and leaves no record of whoever has gone', () => {
    const [s, p] = worker(7); run(s, 30); const old = JSON.parse(JSON.stringify(s.snapshot())); delete old.x.wellbeing; const t = new Sim(old); expect(energyOf(t, t.state.people[p.id])).toBe(100); t.advance(30); expect(t.state.people[p.id].crew).toBe('guard');
    s.dismiss(p); s.advance(24); expect(body(s, p)).toBeUndefined();
  });
});
describe('everybody else', () => {
  const s = new Sim(23), all = s.state.people.filter(p => !p.crew);
  it('is worked out, not saved', () => { s.advance(48); expect(Object.keys(s.state.x.wellbeing.crew)).toHaveLength(0); });
  it('is mostly rested in the morning, and some are tired by night', () => {
    const tired = (h: number) => { s.state.hour = h; return all.filter(p => tiredness(s, p)).length / all.length; }; expect(tired(9)).toBeLessThan(0.05); expect(tired(22)).toBeGreaterThan(0.04); expect(tired(22)).toBeLessThan(0.3);
    for (let h = 0; h < 24; h++) { s.state.hour = h; for (const p of all) { const e = energyOf(s, p); expect(e).toBeGreaterThanOrEqual(ENERGY.breath); expect(e).toBeLessThanOrEqual(100); } }
  });
  it('dresses every way there is', () => { const n = all.map(p => styleFor(s, p)); expect(Math.min(...n)).toBeLessThan(20); expect(Math.max(...n)).toBeGreaterThan(50); expect(n.reduce((a, b) => a + b, 0) / n.length).toBeLessThan(40); });
  it('likes a coffee, once a day', () => { const p = all[4]; s.state.hour = 12; s.state.dirty = 100; const was = p.rel; expect(treat(s, p).ok).toBe(true); expect(p.rel).toBeGreaterThan(was); expect(treat(s, p).ok).toBe(false); s.advance(24); s.state.hour = 12; expect(treat(s, p).ok).toBe(true); });
});
