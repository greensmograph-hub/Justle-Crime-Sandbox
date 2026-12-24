import { describe, expect, it } from 'vitest';
import { Sim, type State } from '../src/sim/sim';
import { arrivesKnowing } from '../src/sim/crew';
import { equip, gradeOf, gradeWord, kitOf, takeBack, wageAs } from '../src/sim/grade';

function set(role: 'guard' | 'runner' = 'guard') {
  const s = new Sim(4), p = s.state.people.find(q => !q.crew && q.job === 'street')!; s.assign(p, role, s.city.home); s.state.dirty = 2000;
  return { s, p };
}

describe('how good a guard is', () => {
  it('goes up with experience and with what they carry, and the wage with it', () => {
    const { s, p } = set(), green = gradeOf(s, p), cheap = s.wage(p); expect(gradeWord(green)).toBe('Green');
    s.state.weapons.bat = true; expect(equip(s, p, 'bat').ok).toBe(true); expect(gradeOf(s, p)).toBeGreaterThan(green); expect(s.wage(p)).toBeGreaterThan(cheap); expect(s.state.weapons.bat).toBe(false);
    arrivesKnowing(s, p, 5, 'careful', 0); expect(equip(s, p, 'pistol').ok).toBe(false); s.state.weapons.pistol = true; expect(equip(s, p, 'pistol').ok).toBe(true); expect(gradeWord(gradeOf(s, p))).toBe('Seasoned'); expect(s.state.weapons.pistol).toBe(false); expect(s.state.weapons.bat).toBe(true);
    expect(s.wage(p)).toBeGreaterThan(cheap * 1.4); expect(s.bend('fight', p)).toBeGreaterThan(1.6);
  });
  it('says what they would be before they are hired or armed', () => {
    const { s, p } = set('runner'), said = wageAs(s, p, 'guard'); s.assign(p, 'guard', s.city.home); expect(Math.abs(s.wage(p) - said)).toBeLessThanOrEqual(1);
  });
  it('hands the weapon back when taken or when they stop working for you, and keeps it over a save', () => {
    const { s, p } = set(); s.state.weapons.bat = true; equip(s, p, 'bat');
    const back = new Sim(JSON.parse(JSON.stringify(s.snapshot())) as State); expect(kitOf(back, back.state.people[p.id])).toBe('bat');
    expect(takeBack(s, p).ok).toBe(true); expect(s.state.weapons.bat).toBe(true); equip(s, p, 'bat'); s.dismiss(p); s.advance(1.01); expect(kitOf(s, p)).toBeUndefined(); expect(s.state.weapons.bat).toBe(true);
  });
  it('is only for guards so far', () => { const { s, p } = set('runner'); s.state.weapons.bat = true; expect(equip(s, p, 'bat').ok).toBe(false); expect(s.state.weapons.bat).toBe(true); });
  it('loads a save from before guards had gear', () => {
    const { s, p } = set(), old = JSON.parse(JSON.stringify(s.snapshot())) as State; delete (old.x as unknown as Record<string, unknown>).grade;
    const back = new Sim(old); expect(kitOf(back, back.state.people[p.id])).toBeUndefined(); back.advance(2);
  });
});
