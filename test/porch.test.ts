import { describe, expect, it } from 'vitest';
import { buyWeapon, cuttersOut } from '../src/sim/arms';
import { giveUp, rentOf, rentUnit } from '../src/sim/lease';
import { NAME_LENGTH, customName, rename } from '../src/sim/names';
import { PORCH } from '../src/sim/porch';
import { isHideout } from '../src/sim/rivals';
import { fieldOffice } from '../src/sim/feds';
import { Sim } from '../src/sim/sim';
import { planOf } from '../src/world/interior';
import { tenantOf } from '../src/world/tenants';

const spare = (s: Sim) => s.city.lots.filter(l => !l.mark).flatMap(l => [...planOf(s.city, l.id).units.values()]).find(u => u.kind === 'flat' && !s.bizAt(u.place) && !tenantOf(s.city, u.place) && u.place !== fieldOffice(s) && !isHideout(s, u.place))!.place;
const sleep = (s: Sim, hours: number) => { for (let i = 0; i < hours; i++) s.advance(1); };
/** A lamp ordered to home and dropped outside. */
function order(s: Sim) {
  s.state.bank = 5000; s.state.dirty = 5000; expect(s.order('lamp', s.city.home).ok).toBe(true); sleep(s, 3);
  return s.state.crates.find(c => c.porch)!;
}

describe('names for places', () => {
  it('names a rented place, and drops the name with the lease', () => {
    const s = new Sim(3), p = spare(s), plain = s.lotName(p);
    expect(rename(s, p, 'The Nest').ok).toBe(false);
    s.state.bank = rentOf(s, p).deposit; rentUnit(s, p);
    rename(s, p, '  The   Nest  '); expect(s.lotName(p)).toBe('The Nest');
    rename(s, p, 'x'.repeat(99)); expect(s.lotName(p)).toHaveLength(NAME_LENGTH);
    rename(s, p, ''); expect(s.lotName(p)).toBe(plain);
    rename(s, p, 'The Nest'); giveUp(s, p); expect(s.lotName(p)).toBe(plain); expect(s.state.x.names.places[p]).toBeUndefined();
  });
  it('drops the name of a place somebody else takes', () => {
    const s = new Sim(3), home = s.city.home; rename(s, home, 'HQ'); expect(customName(s, home)).toBe('HQ');
    s.bizAt(home)!.faction = 1; expect(customName(s, home)).toBeUndefined(); sleep(s, 1); expect(s.state.x.names.places[home]).toBeUndefined();
  });
});

describe('bolt cutters', () => {
  it('count only when they are in the hand', () => {
    const s = new Sim(3); expect(cuttersOut(s, 1)).toBe(false);
    s.state.dirty = 100; expect(buyWeapon(s, 'cutters').ok).toBe(true);
    expect(cuttersOut(s, 1)).toBe(true); expect(cuttersOut(s, 0)).toBe(false);
    s.state.hand = { item: 'snacks', furn: null, n: 1 }; expect(cuttersOut(s, 1)).toBe(false);
  });
});

describe('orders left outside', () => {
  it('are safe for half a day, warned about, then stolen', () => {
    const s = new Sim(3); s.state.at = null; const c = order(s);
    sleep(s, PORCH.safe - 3); expect(s.state.crates).toContain(c);
    sleep(s, 24 * 10); expect(s.state.crates.some(k => k.id === c.id)).toBe(false);
  });
  it('are left alone while the player is near, or once carried off', () => {
    const s = new Sim(3), c = order(s); s.state.at = { x: c.x, y: 0, z: c.z, yaw: 0 };
    sleep(s, 24 * 10); expect(s.state.crates.some(k => k.id === c.id)).toBe(true);
    s.state.at = null; s.pickUp(c.id); const d = s.drop({ x: c.x, y: 0, z: c.z })!;
    sleep(s, 24 * 10); expect(s.state.crates.some(k => k.id === d.id)).toBe(true);
  });
});
