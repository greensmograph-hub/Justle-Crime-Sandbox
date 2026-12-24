import { describe, expect, it } from 'vitest';
import { COUNTY, OUTFITS, claimant, covered, crossed, local, payDues, sellTo, sore, stopped } from '../src/sim/county';
import { officerOf } from '../src/sim/precinct';
import { quiet } from '../src/sim/upgrades';
import { Sim } from '../src/sim/sim';

const sim = () => new Sim(7);
const county = (s: Sim) => s.city.country!.district;

describe('life in the county', () => {
  it('cools the city faster while the player is out there', () => {
    const at = (out: boolean) => { const s = sim(); s.state.heat[0] = 60; s.state.x.county.out = out; s.advance(2); return s.state.heat[0]; };
    expect(60 - at(true)).toBeCloseTo((60 - at(false)) * (COUNTY.lieLow + 1), 0);
  });

  it('costs a stranger more heat than a local', () => {
    const rise = (known: boolean) => { const s = sim(); if (known) officerOf(s, county(s)).rel = COUNTY.local; expect(local(s)).toBe(known); s.crime(county(s), 10); return s.state.heat[county(s)]; };
    expect(rise(false)).toBeCloseTo(rise(true) * (1 + COUNTY.stranger), 5);
  });

  it('only stops strangers who have something to find', () => {
    const s = sim(); expect(Array.from({ length: 50 }, () => stopped(s, 0, false))).not.toContain(true);
    expect(Array.from({ length: 50 }, () => stopped(s, COUNTY.load, false))).toContain(true);
    officerOf(s, county(s)).rel = COUNTY.local; expect(Array.from({ length: 50 }, () => stopped(s, 99, true))).not.toContain(true);
  });

  it('sells to a gang only with dues paid, up to a day\'s limit', () => {
    const s = sim(); s.state.dirty = 1000; s.state.bag.weed = 100;
    expect(sellTo(s, 'bikers', 'weed').ok).toBe(false);
    expect(payDues(s, 'bikers').ok).toBe(true); expect(s.state.dirty).toBe(1000 - OUTFITS.bikers.dues);
    const before = s.state.dirty; expect(sellTo(s, 'bikers', 'weed').ok).toBe(true);
    expect(s.state.bag.weed).toBe(100 - COUNTY.buys); expect(s.state.dirty).toBeGreaterThan(before);
    expect(sellTo(s, 'bikers', 'weed').ok).toBe(false);
  });

  it('ends the arrangement when one of them is hurt', () => {
    const s = sim(); s.state.dirty = 1000; payDues(s, 'family'); crossed(s, 'family');
    expect(covered(s, 'family')).toBe(false); expect(sore(s, 'family')).toBe(true); expect(payDues(s, 'family').ok).toBe(false);
  });

  it('gives the family a claim on stills and the club on the rest, and hides what is out there', () => {
    const s = sim(), barn = s.city.lots.find(l => l.barn)!; s.state.bank = 1e6;
    expect(s.buyFlat(barn.id, true).ok).toBe(true); const b = s.bizAt(barn.id)!;
    expect(claimant(s, b)).toBeNull(); b.store.weed = 5; expect(claimant(s, b)).toBe('bikers');
    s.state.furn.push({ id: s.state.nextId++, kind: 'still', lot: barn.id, u: 2, v: 2, rot: 0, load: {}, left: 0, done: 0 });
    expect(claimant(s, b)).toBe('family');
    expect(local(s)).toBe(true); expect(quiet(s, barn.id)).toBe(COUNTY.hidden); expect(quiet(s, s.city.home)).toBe(1);
  });

  it('does nothing in a city without a county', () => {
    const s = new Sim(7, { country: false }); s.state.x.county.out = true; s.state.heat[0] = 40; s.advance(30);
    expect(local(s)).toBe(true); expect(quiet(s, s.city.home)).toBe(1);
  });
});
