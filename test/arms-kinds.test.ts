import { expect, it } from 'vitest';
import { WEAPONS, WEAPON_KEYS, buyWeapon, cycle, giveWeapon, hasWeapon, inSlot, weaponsOwned } from '../src/sim/arms';
import { me } from '../src/sim/needs';
import { Sim } from '../src/sim/sim';

it('hands out weapons, keeps the rounds together and remembers what is in each slot', () => {
  const s = new Sim(4), w = s.state.weapons; expect([inSlot(s, 0), inSlot(s, 1), inSlot(s, 2)]).toEqual([null, null, null]);
  expect(giveWeapon(s, 'shotgun', 10).ok).toBe(true); expect(inSlot(s, 2)).toBe('shotgun'); expect(w.pistol).toBe(false);
  giveWeapon(s, 'pistol', 12); expect(inSlot(s, 2)).toBe('pistol'); expect(w).toEqual({ bat: false, pistol: true, ammo: 22 });
  cycle(s, 2); expect(inSlot(s, 2)).toBe('shotgun'); cycle(s, 2); expect(inSlot(s, 2)).toBe('pistol');
  expect(giveWeapon(s, 'shotgun', 4).ok).toBe(true); expect(w.ammo).toBe(26); expect(giveWeapon(s, 'shotgun').ok).toBe(false);
  expect(weaponsOwned(s, 'gun')).toEqual(['pistol', 'shotgun']); expect(new Sim(JSON.parse(JSON.stringify(s.snapshot()))).state.x.arms.own).toEqual(['shotgun']);
});
it('sells the plain ones at a pawn shop and never the military ones', () => {
  const s = new Sim(4); s.state.dirty = 1e4; for (const k of ['shotgun', 'smg', 'rifle', 'baton'] as const) expect(buyWeapon(s, k).ok).toBe(false);
  for (const k of WEAPON_KEYS.filter(k => WEAPONS[k].price)) { const cash = s.state.dirty; expect(buyWeapon(s, k).ok).toBe(true); expect(cash - s.state.dirty).toBe(WEAPONS[k].price); expect(hasWeapon(s, k)).toBe(true); expect(buyWeapon(s, k).ok).toBe(false); }
});
it('loses them only in the hardest arrests', () => {
  for (const level of ['easy', 'medium', 'hard'] as const) { const s = new Sim(6); me(s).arrest = level; giveWeapon(s, 'smg', 30); giveWeapon(s, 'bat'); s.busted(); expect(hasWeapon(s, 'smg')).toBe(level !== 'hard'); expect(hasWeapon(s, 'bat')).toBe(level !== 'hard'); }
});
