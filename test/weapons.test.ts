import { describe, expect, it } from 'vitest';
import { BALLISTICS } from '../src/game/ballistics';
import { WEAPONS, giveWeapon, hasWeapon, isLongGun } from '../src/sim/arms';
import { BIKER_ARMS, BIKER_CRATE, buyBikerArm, buyBikerGunsCrate, payDues } from '../src/sim/county';
import { PRINCIPLE_ARMS } from '../src/sim/gangops';
import { equip, equipFromStock, grade, gunsInStock, kitOf, takeBack } from '../src/sim/grade';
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

describe('0.90.1 physical crew arming from guns stock and weapon-tier guard scaling', () => {
  it('equips guards from physical guns stock, preserves duplicate handguns on return, and scales combat by weapon tier', () => {
    const s = new Sim(29);
    const p = s.state.people.find(q => !q.crew && q.job !== 'gone')!;
    p.crew = 'guard';
    p.post = s.city.home;
    const home = s.bizAt(s.city.home)!;

    // Fails when no physical guns stock is available.
    expect(gunsInStock(s, p)).toBe(0);
    expect(equipFromStock(s, p).ok).toBe(false);

    // Add physical guns to home rack and equip guard from stock.
    home.store.guns = 2;
    expect(gunsInStock(s, p)).toBe(2);
    expect(equipFromStock(s, p).ok).toBe(true);
    expect(kitOf(s, p)).toBe('pistol');
    expect(home.store.guns).toBe(1);

    // If player already has a personal pistol, taking back the guard's pistol returns it to stock instead of losing it.
    giveWeapon(s, 'pistol', 12);
    expect(takeBack(s, p).ok).toBe(true);
    expect(kitOf(s, p)).toBeUndefined();
    expect(home.store.guns).toBe(2);

    // Weapon-tier combat scaling: long gun > handgun > machete > bat > unarmed.
    const unarmed = grade.bend(s, 'fight', p);
    giveWeapon(s, 'bat');
    equip(s, p, 'bat');
    const withBat = grade.bend(s, 'fight', p);
    giveWeapon(s, 'machete');
    equip(s, p, 'machete');
    const withMachete = grade.bend(s, 'fight', p);
    equipFromStock(s, p);
    const withPistol = grade.bend(s, 'fight', p);
    giveWeapon(s, 'carbine', 20);
    equip(s, p, 'carbine');
    const withCarbine = grade.bend(s, 'fight', p);

    expect(withBat).toBeGreaterThan(unarmed);
    expect(withMachete).toBeGreaterThan(withBat);
    expect(withPistol).toBeGreaterThan(withMachete);
    expect(withCarbine).toBeGreaterThan(withPistol);
  });
});
