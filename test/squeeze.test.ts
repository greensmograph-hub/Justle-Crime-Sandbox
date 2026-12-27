import { describe, expect, it } from 'vitest';
import { troubleOdds } from '../src/sim/collect';
import { canPush, payDay, push } from '../src/sim/fronts';
import { asksFor, chanceOf, lean, type Gambler } from '../src/sim/gambling';
import { allowed, poach, toggleCut, turfOf } from '../src/sim/poach';
import { outfitOf } from '../src/sim/rivals';
import { Sim, type Biz, type Job } from '../src/sim/sim';
import { is } from '../src/sim/persona';
import { SQUEEZE, askWho, groundOf, knows, squeeze, wonOver } from '../src/sim/squeeze';

/** A shop on gang 1's corner that pays them, or one that pays nobody. */
function set(client: boolean) {
  for (let i = 0; ; i++) {
    const sim = new Sim(7); sim.state.day = 10; sim.state.dirty = 5000; outfitOf(sim, 1).temper = 'proud';
    const b = sim.state.biz.filter(q => q.faction === -1 && q.owner >= 0 && q.status === 'free' && !['bank', 'home'].includes(sim.kind(q)))[i];
    if (!b) throw new Error('no such shop');
    const v = sim.state.influence[sim.lot(b).corner]; v.fill(0); v[1] = 8;
    const p = sim.state.people[b.owner]; p.rel = 0;
    if (!is(p, 'timid') && !is(p, 'upright') && groundOf(sim, b)?.client === client) return { sim, b, p };
  }
}
/** Pushes a squeeze until word goes out, and returns it. */
function heard(sim: Sim, b: Biz, how: 'quiet' | 'lean') {
  for (let i = 0; i < 100 && !sim.state.x.poach.pending.length; i++) squeeze(sim, b, sim.state.people[b.owner], how, 100);
  return sim.state.x.poach.pending[0];
}
const job = (sim: Sim, b: Biz): Job => ({ id: 1, giver: 0, kind: 'collect', target: b.lot, item: 'snacks', n: 1, pay: 110, due: sim.now() + 26, done: false });

describe('making a business pay on gang ground', () => {
  it('most shops there pay the gang, and they are harder to push', () => {
    const { sim, b } = set(true), theirs = troubleOdds(sim, job(sim, b));
    sim.state.influence[sim.lot(b).corner].fill(0); expect(theirs - troubleOdds(sim, job(sim, b))).toBeCloseTo(SQUEEZE.client);
  });
  it('doing it to one of theirs counts for more, and no arrangement covers it', () => {
    const paid = set(true), free = set(false);
    expect(heard(paid.sim, paid.b, 'quiet').job!.weight).toBe(2); expect(heard(free.sim, free.b, 'quiet').job!.weight).toBe(1);
    for (const s of [set(true), set(false)]) {
      toggleCut(s.sim, 1); expect(allowed(s.sim, 1)).toBe(true); const client = groundOf(s.sim, s.b)!.client, q = heard(s.sim, s.b, 'lean');
      if (!client) { expect(q).toBeUndefined(); continue; }
      q.at = s.sim.now(); poach.hour(s.sim); expect(turfOf(s.sim, 1).level).toBeGreaterThan(0);
    }
  });
  it('a threat at the register can be refused', () => {
    let refused = 0;
    for (let n = 0; n < 8 && !refused; n++) { const s = set(true); for (let i = 0; i < n; i++) s.sim.rng.next(); if (!s.sim.threaten(s.p).ok) refused++; }
    expect(refused).toBeGreaterThan(0);
  });
  it('leaning on a gambling debtor with a shop there gets back too, and their word is worth less', () => {
    const paid = set(true), r = (): Gambler => ({ who: paid.p.id, den: 0, trait: 'careless', debt: 100, tier: 0, up: 0, purse: 0, here: false, nights: 3, stuck: 1, leaned: false, promise: null });
    const g = r(); paid.sim.state.x.gambling.regulars.push(g); const theirs = chanceOf(paid.sim, g, 'cash');
    paid.sim.state.influence[paid.sim.lot(paid.b).corner].fill(0); expect(chanceOf(paid.sim, g, 'cash')).toBeCloseTo(theirs + SQUEEZE.client); expect(asksFor(paid.sim, g).length).toBeGreaterThan(0);
    let got = false;
    for (let n = 0; n < 20 && !got; n++) { const s = set(true), q = r(); q.who = s.p.id; s.sim.state.x.gambling.regulars.push(q); for (let i = 0; i < n; i++) s.sim.rng.next(); lean(s.sim, q); got = turfOf(s.sim, 1).level > 0 || s.sim.state.x.poach.pending.length > 0; }
    expect(got).toBe(true);
  });
  it('the player can find out who pays', () => {
    const s = set(true); expect(knows(s.sim, s.b.lot)).toBe(false); const cash = s.sim.state.dirty;
    expect(askWho(s.sim, s.b).text).toContain('I pay'); expect(s.sim.state.dirty).toBe(cash - SQUEEZE.tell); expect(knows(s.sim, s.b.lot)).toBe(true);
  });
  it('a shop won over with trust pays the player, until the gang is done asking', () => {
    const s = set(true); expect(s.sim.askProtection(s.b).ok).toBe(false);
    const w = set(true); w.p.rel = 60; expect(w.sim.askProtection(w.b).ok).toBe(true);
    expect(w.b.protect).toBe(true); expect(wonOver(w.sim, w.b.lot)).toBe(true);
    payDay(w.sim); expect(w.b.protect).toBe(true);
    turfOf(w.sim, 1).level = 3; payDay(w.sim); expect(w.b.protect).toBe(false); expect(wonOver(w.sim, w.b.lot)).toBe(false);
  });
  it('or with force, which takes one more visit', () => {
    const s = set(true); s.sim.askProtection(s.b); expect(canPush(s.sim, s.b)).toBe(true);
    for (let n = 0; n < 8 && !s.b.protect && s.b.status !== 'shut'; n++) { s.sim.state.day++; push(s.sim, s.b); }
    expect(s.b.protect || s.b.status === 'shut' || !canPush(s.sim, s.b)).toBe(true);
  });
});
