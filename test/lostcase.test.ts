import { describe, expect, it } from 'vitest';
import { CREW, arrest, bailCost, heldIn, inJail, learn, memberOf, promote } from '../src/sim/crew';
import { PRECINCT, captainsHeld, loseCase, loseCost, officerDown, officerOf } from '../src/sim/precinct';
import { Sim, type State } from '../src/sim/sim';
import { caseRows } from '../src/ui/politics';
import { street } from './street';

/** Somebody with a post at home, made a captain if asked for, in a cell. */
function taken(sim: Sim, captain = true) {
  const p = sim.state.people.find(q => q.job === 'street' && !q.crew)!; sim.assign(p, 'guard'); sim.state.dirty = 9000;
  if (captain) { while (memberOf(sim, p).level < CREW.captain) learn(sim, p, 10); learn(sim, p, 1, 'fights'); learn(sim, p, 1, 'fights'); expect(promote(sim, p, 'enforcer').ok).toBe(true); }
  arrest(sim, p); const d = heldIn(sim, p), o = officerOf(sim, d); return { p, d, o };
}
describe('losing the case on a captain', () => {
  it('takes trust, a favor and cash, and wipes the record', () => {
    const s = new Sim(3), { p, d, o } = taken(s); expect(loseCase(s, d, p).ok).toBe(false); o.rel = 40; expect(loseCase(s, d, p).ok).toBe(false); o.favors = 1; s.state.dirty = 10; expect(loseCase(s, d, p).ok).toBe(false); expect(inJail(s, p)).toBe(true); expect(o.favors).toBe(1);
    s.state.dirty = 9000; const cost = loseCost(s, o, p), rel = p.rel; expect(loseCase(s, d, p).ok).toBe(true); expect(s.state.dirty).toBe(9000 - cost); expect(o.favors).toBe(0); expect(inJail(s, p)).toBe(false); expect(memberOf(s, p).deeds.arrests).toBe(0); expect(p.rel).toBeGreaterThan(rel); expect(loseCase(s, d, p).ok).toBe(false);
  });
  it('costs less than bail, whoever the detective is, and bail for a captain is steep', () => {
    const s = new Sim(3), { p, o } = taken(s); for (const t of ['greedy', 'upright', 'careful', 'loud'] as const) { o.temper = t; expect(loseCost(s, o, p)).toBeLessThan(bailCost(s, p)); }
    const other = new Sim(3), q = taken(other, false).p; expect(bailCost(s, p)).toBeGreaterThan(bailCost(other, q) * 2); expect(bailCost(other, q)).toBe(CREW.bail);
  });
  it('is only for captains, only in the precinct that has them, wherever their post is moved', () => {
    const s = new Sim(3), a = taken(s, false); expect(captainsHeld(s, a.d)).toEqual([]);
    const t = new Sim(3), { p, d } = taken(t), else_ = t.city.districts.map(q => q.id).find(q => q !== d)!; expect(captainsHeld(t, else_)).toEqual([]); p.post = t.city.lots.find(l => l.biz && t.district(l.id) === else_)!.id; expect(captainsHeld(t, d)).toEqual([p]); expect(captainsHeld(t, else_)).toEqual([]);
  });
  it('is off the table after an officer goes down, and a loose talker is overheard', () => {
    const s = new Sim(3), { p, d, o } = taken(s); o.rel = 50; o.favors = 1; officerDown(s, d); o.rel = 50; expect(loseCase(s, d, p).ok).toBe(false);
    o.grudge = 0; o.temper = 'loud'; const was = s.state.x.feds.proof.length; expect(loseCase(s, d, p).ok).toBe(true); expect(s.state.x.feds.proof.length).toBe(was + 1); expect(PRECINCT.lose).toBeGreaterThan(0);
  });
  it('is on the captain\'s card, which names the detective only once they are known', () => {
    const g = street(11), s = g.sim, { p, d, o } = taken(s); s.state.x.unlocks.all = false; s.state.x.unlocks.cops = []; expect(JSON.stringify(caseRows(g, p))).not.toContain(o.last); s.state.x.unlocks.cops.push(d); expect(JSON.stringify(caseRows(g, p))).toContain(o.last);
  });
  it('works for somebody jailed in an older save', () => {
    const s = new Sim(3), { p, d } = taken(s), old = JSON.parse(JSON.stringify(s.snapshot())) as State; delete old.x.crew.members[p.id].held; expect(captainsHeld(new Sim(old), d).map(q => q.id)).toEqual([p.id]);
  });
});
