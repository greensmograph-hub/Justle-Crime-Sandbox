import { describe, expect, it } from 'vitest';
import { BALLISTICS } from '../src/game/ballistics';
import { WEAPONS, hasWeapon, isLongGun } from '../src/sim/arms';
import { BIKER_ARMS, BIKER_CRATE, buyBikerArm, buyBikerGunsCrate, payDues } from '../src/sim/county';
import { PRINCIPLE_ARMS } from '../src/sim/gangops';
import { Sim } from '../src/sim/sim';

describe('0.90.0 weapons arsenal, ballistics, principle loadouts, and county biker hardware', () => {
  it('defines machete, .357 magnum, and carbine with ballistics and long-gun classification', () => {
    expect(WEAPONS.machete.slot).toBe('melee');
    expect(WEAPONS.magnum.slot).toBe('gun');
    expect(WEAPONS.carbine.slot).toBe('gun');
    expect(BALLISTICS.magnum?.speed).toBeGreaterThan(BALLISTICS.pistol!.speed);
    expect(BALLISTICS.carbine?.speed).toBeGreaterThan(BALLISTICS.smg!.speed);
    expect(isLongGun('carbine')).toBe(true);
    expect(isLongGun('shotgun')).toBe(true);
    expect(isLongGun('pistol')).toBe(false);
    expect(isLongGun('magnum')).toBe(false);
  });

  it('gives each gang Boss Principle a distinct signature arsenal', () => {
    expect(PRINCIPLE_ARMS.oldschool).toContain('shotgun');
    expect(PRINCIPLE_ARMS.hustler).toContain('carbine');
    expect(PRINCIPLE_ARMS.whitecollar).toContain('pistol');
    expect(PRINCIPLE_ARMS.neighborhood).toContain('machete');
  });

  it('lets the player buy heavy hardware and handgun crates from the county bikers once dues are paid', () => {
    const s = new Sim(23);
    s.state.dirty = 5000;
    // Blocked before paying weekly dues.
    expect(buyBikerArm(s, 'carbine').ok).toBe(false);
    expect(payDues(s, 'bikers').ok).toBe(true);

    // Can buy carbine & bulk handgun crate once paid up.
    expect(BIKER_ARMS.some(a => a.id === 'carbine')).toBe(true);
    expect(buyBikerArm(s, 'carbine').ok).toBe(true);
    expect(hasWeapon(s, 'carbine')).toBe(true);

    const crateRes = buyBikerGunsCrate(s, { x: 0, y: 0, z: 0 });
    expect(crateRes.ok).toBe(true);
    expect(s.state.hand?.item === 'guns' || s.state.crates.some(c => c.item === 'guns' && c.n === BIKER_CRATE.guns)).toBe(true);
  });
});
