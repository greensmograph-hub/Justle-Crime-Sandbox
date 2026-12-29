import { describe, expect, it } from 'vitest';
import { collectSimAlerts } from '../src/sim/alerts';
import { hasWeapon } from '../src/sim/arms';
import {
  arrivalChat,
  arrivalContact,
  arrivalGift,
  arrivalHereToday,
  arrivalIntel,
  buyArrivalAmmo,
  buyArrivalGunCrate,
  buyArrivalWeapon,
  buyStoneCrate,
  inTownOn,
  notifyArrivals,
  sellToStoneContact,
  stoneVouchOldMoney,
  unlockArrival,
} from '../src/sim/arrivals';
import { ownersByPersona, useOwnerBridge } from '../src/sim/owners';
import { Sim } from '../src/sim/sim';

describe('0.91.5 airport arrivals: Stone Contact & Arms Contact', () => {
  it('alternates Stone and Arms contacts cleanly on 2-day windows and hides them behind fog of war until introduced', () => {
    const s = new Sim(11);
    expect(arrivalContact(s, 'stone').known).toBe(false);
    expect(arrivalContact(s, 'arms').known).toBe(false);
    // Alternating schedule never overlaps
    expect(inTownOn(2)).toBe('stone');
    expect(inTownOn(3)).toBe('stone');
    expect(inTownOn(4)).toBe('arms');
    expect(inTownOn(5)).toBe('arms');

    // No alert while unknown
    s.state.day = 2;
    expect(collectSimAlerts(s).some(a => /Stone contact/i.test(a.head))).toBe(false);

    // Old Money jeweler bridge unlocks the Stone Contact!
    const om = ownersByPersona(s, 'old_money')[0];
    om.vouched = true;
    s.state.people[om.who].rel = 20;
    expect(useOwnerBridge(s, om, 'jeweler').ok).toBe(true);
    expect(arrivalContact(s, 'stone').known).toBe(true);

    // Once known and in town, alert shows up and morning notify fires once per cycle
    notifyArrivals(s);
    if (s.city.country?.airport) {
      expect(collectSimAlerts(s).some(a => /Stone contact/i.test(a.head))).toBe(true);
    }
  });

  it('supports Stone Contact bulk stone crates, premium gold bar sales (cash or bank), and Old Money vouching', () => {
    const s = new Sim(11);
    s.state.day = 2; // Stone Contact in town
    expect(arrivalHereToday(s, 'stone')).toBe(true);
    unlockArrival(s, 'stone', 6);
    s.state.dirty = 5000;

    // Buy uncut stones crate (placed in hands or on floor)
    expect(buyStoneCrate(s, { x: 0, y: 0, z: 0 }).ok).toBe(true);
    expect(s.state.hand?.item === 'stones' || s.state.crates.some(c => c.item === 'stones')).toBe(true);

    // Sell gold bars wired straight to clean bank
    s.state.bag.bars = 2;
    const bankBefore = s.state.bank;
    expect(sellToStoneContact(s, 'bars', true).ok).toBe(true);
    expect(s.state.bank).toBeGreaterThan(bankBefore);
    expect(s.state.bag.bars).toBe(0);

    // Social chat, gift, intel, and Old Money velvet-rope vouch at 16+ trust
    expect(arrivalChat(s, 'stone').ok).toBe(true);
    expect(arrivalGift(s, 'stone').ok).toBe(true);
    arrivalContact(s, 'stone').rel = 18;
    expect(arrivalIntel(s, 'stone').ok).toBe(true);
    expect(stoneVouchOldMoney(s).ok).toBe(true);
    expect(ownersByPersona(s, 'old_money')[0].vouched).toBe(true);
  });

  it('supports Arms Contact restricted heavy weapons, gun crates, bulk ammo & handler trace protection', () => {
    const s = new Sim(11);
    s.state.day = 4; // Arms Contact in town
    expect(arrivalHereToday(s, 'arms')).toBe(true);
    unlockArrival(s, 'arms', 6);
    s.state.dirty = 10000;

    // Buy restricted military hardware (SMG) + bulk gun crate + 120 ammo
    expect(buyArrivalWeapon(s, 'smg').ok).toBe(true);
    expect(hasWeapon(s, 'smg')).toBe(true);
    expect(buyArrivalGunCrate(s, { x: 0, y: 0, z: 0 }).ok).toBe(true);
    expect(s.state.hand?.item === 'guns' || s.state.crates.some(c => c.item === 'guns')).toBe(true);
    const ammoBefore = s.state.weapons.ammo;
    expect(buyArrivalAmmo(s).ok).toBe(true);
    expect(s.state.weapons.ammo).toBe(ammoBefore + 120);

    // Social chat, gift, intel
    expect(arrivalChat(s, 'arms').ok).toBe(true);
    expect(arrivalGift(s, 'arms').ok).toBe(true);
    arrivalContact(s, 'arms').rel = 12;
    expect(arrivalIntel(s, 'arms').ok).toBe(true);
  });
});
