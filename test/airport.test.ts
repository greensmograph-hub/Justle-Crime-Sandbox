import { describe, expect, it } from 'vitest';
import { AIRPORT, checkGuns, payHandler, returnGuns, screen, sendByAir, shipCar, shipRefusal } from '../src/sim/airport';
import { Sim } from '../src/sim/sim';
import { inStrip } from '../src/world/airport';

describe('the county airfield', () => {
  it('stands on a farm field in new games, with everybody on its own ground', () => {
    for (let seed = 1; seed <= 20; seed++) {
      const { city } = new Sim(seed), c = city.country!, a = c.airport!, b = city.blocks[a.block];
      expect(b.kind).toBe('field'); expect(c.farms.map(f => f.block)).not.toContain(a.block); expect(c.farms.length).toBeGreaterThan(0);
      for (const s of [a.airside, a.freight, a.terminal, a.hangar, a.runway, a.tower]) { expect(s.x0).toBeGreaterThan(b.x0); expect(s.x1).toBeLessThan(b.x1); expect(s.z0).toBeGreaterThan(b.z0); expect(s.z1).toBeLessThan(b.z1); }
      for (const [k, q] of Object.entries(a.spots)) expect(inStrip(a.airside, q.x, q.z), k).toBe(k === 'pilot');
    }
  });

  it('leaves older games their farm', () => {
    const { city } = new Sim(5, { airport: false }); expect(city.country!.airport).toBeUndefined(); expect(city.country!.farms).toHaveLength(5);
    const saved = new Sim(5, { airport: false }).state, again = new Sim(JSON.parse(JSON.stringify(saved))); expect(again.city.country!.airport).toBeUndefined();
  });

  it('keeps guns at the gate and gives them back', () => {
    const s = new Sim(5); s.state.weapons = { bat: true, pistol: true, ammo: 9 }; s.state.x.arms.own = ['shotgun', 'crowbar'];
    expect(checkGuns(s)).toBe(true); expect(s.state.weapons.pistol).toBe(false); expect(s.state.x.arms.own).toEqual(['crowbar']); expect(s.state.weapons.bat).toBe(true);
    expect(returnGuns(s)).toBe(true); expect(s.state.weapons.pistol).toBe(true); expect([...s.state.x.arms.own].sort()).toEqual(['crowbar', 'shotgun']);
  });

  it('sometimes finds what is in a bag, unless the handler was paid', () => {
    const tries = (paid: boolean) => Array.from({ length: 40 }, (_, i) => { const s = new Sim(5); s.rng.state = i * 977 + 1; s.state.bag.weed = 5; if (paid) { s.state.dirty = 500; payHandler(s); } return screen(s); });
    expect(tries(false).filter(n => n === 5).length).toBeGreaterThan(10); expect(tries(true).every(n => n === null)).toBe(true);
  });

  it('flies goods out for a paid handler, up to the day\'s room', () => {
    const s = new Sim(5); s.state.bag.weed = 30; expect(sendByAir(s, 'weed').ok).toBe(false);
    s.state.dirty = AIRPORT.handler; payHandler(s); expect(sendByAir(s, 'weed').ok).toBe(true); expect(s.state.bag.weed).toBe(30 - AIRPORT.cargo); expect(sendByAir(s, 'weed').ok).toBe(false);
  });

  it('sends one car abroad a day, and no hot one', () => {
    const s = new Sim(5); s.state.dirty = 1000;
    expect(shipRefusal(s, { heat: 2 })).toMatch(/hot/); expect(shipRefusal(s, { wanted: 1 })).toBeTruthy();
    expect(shipCar(s, {}).ok).toBe(true); expect(s.state.dirty).toBeGreaterThan(1000 - AIRPORT.papers + 400); expect(shipCar(s, {}).ok).toBe(false);
  });
});
