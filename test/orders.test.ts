import { describe, expect, it } from 'vitest';
import { refusal } from '../src/sim/features';
import { covered, orderFor, ordersOf, setOrder, setOwn } from '../src/sim/orders';
import { setShift } from '../src/sim/schedule';
import { Sim, type Person, type Role } from '../src/sim/sim';
import { bodyOf, mealOf, resting } from '../src/sim/wellbeing';
import { own, shop } from '../src/tour/stage';

function crew(roles: Role[]): [Sim, Person[]] {
  const s = new Sim(5), b = own(s, shop(s, 'laundry', 'diner')); s.state.dirty = 90000;
  const free = s.state.people.filter(p => p.job === 'street' && !p.crew && !refusal(s, 'hire', p)).slice(-roles.length);
  free.forEach((p, i) => { p.rel = 50; p.crew = roles[i]; p.post = b.lot; setShift(s, p, 'all'); });
  return [s, free];
}
const tired = (s: Sim, p: Person, energy = 30) => { s.state.x.wellbeing.crew[p.id] = { ...bodyOf(s, p), energy, clean: 0.4 }; };
const hour = (s: Sim) => { s.state.hour = 12; s.state.dirty = Math.max(s.state.dirty, 3000); s.advance(1); };

describe('standing orders', () => {
  it('do nothing until given', () => {
    const [s, [p]] = crew(['guard']); tired(s, p); expect(covered(s, p)).toBe(false); hour(s); expect(mealOf(s, p)).toBeNull(); expect(resting(s, p)).toBe(false);
  });
  it('feed and wash the crew, and count what it costs', () => {
    const [s, [p]] = crew(['guard']); tired(s, p); setOrder(s, null, { food: 'meals', looks: true }); hour(s);
    expect(mealOf(s, p)?.id).toBe('steak'); expect(bodyOf(s, p).clean).toBe(1); expect(ordersOf(s).spent).toBe(28 + 37);
  });
  it('stop at the limit for the day', () => {
    const [s, [p]] = crew(['guard']); tired(s, p); setOrder(s, null, { food: 'meals' }); ordersOf(s).limit = 10; hour(s); expect(mealOf(s, p)).toBeNull(); expect(ordersOf(s).spent).toBe(0);
  });
  it('give one line of work its own orders', () => {
    const [s, [g, r]] = crew(['guard', 'runner']); setOrder(s, null, { rest: 35 }); setOwn(s, 'runner', true); setOrder(s, 'runner', { rest: 0 });
    expect(orderFor(s, g).rest).toBe(35); expect(orderFor(s, r).rest).toBe(0); tired(s, g); tired(s, r); hour(s); expect(resting(s, g)).toBe(true); expect(resting(s, r)).toBe(false);
    setOwn(s, 'runner', false); expect(orderFor(s, r).rest).toBe(35);
  });
  it('send home one at a time for each job in a place', () => {
    const [s, [a, b]] = crew(['guard', 'guard']); setOrder(s, null, { rest: 35 }); tired(s, a); tired(s, b, 25); hour(s); expect([resting(s, a), resting(s, b)]).toEqual([false, true]);
  });
  it('answer somebody who wants a word', () => {
    const [s, [p]] = crew(['guard']); tired(s, p, 80); s.state.x.wellbeing.crew[p.id].waiting = true; setOrder(s, null, { pay: 'pay' }); hour(s); expect(bodyOf(s, p).waiting).toBe(false); expect(bodyOf(s, p).raise).toBe(true);
  });
  it('start empty', () => { expect(new Sim(5).state.x.orders.all.food).toBe('none'); });
});
