import { describe, expect, it } from 'vitest';
import { Sim } from '../src/sim/sim';
import { damage, stageOf } from '../src/sim/breaking';
import { isQuiet, securityOf } from '../src/sim/burglary';
import { equipmentOf } from '../src/sim/shopfit';

describe('emergent breaking: material durability, crates, and security devices', () => {
  it('applies material durability (mirrors shatter faster than heavy machines)', () => {
    const gym = equipmentOf('gym'); // [treadmill (machine 1.6), wall mirror (mirror 0.45)]
    expect(gym[1].hard).toBeLessThan(gym[0].hard!);
  });

  it('destroys any non-cash crate globally and penalizes shop stock crates', () => {
    const sim = new Sim(9);
    // Player's own soil crate
    const own = sim.state.crates[0];
    expect(own).toBeTruthy();
    const b1 = damage(sim, 'crate', own.id, 0, 50, 'player');
    expect(b1?.destroyed).toBe(true);
    expect(sim.state.crates.some(c => c.id === own.id)).toBe(false);

    // Stolen shop stock crate
    const shop = sim.state.biz.find(b => b.faction === -1 && b.owner >= 0 && b.lot < 1000)!;
    shop.till = 200;
    const beforeRel = sim.state.people[shop.owner].rel;
    const stockId = sim.state.nextId++;
    sim.state.crates.push({ id: stockId, item: 'snacks', furn: null, n: 4, x: 0, y: 0, z: 0, fromShop: shop.lot });
    const b2 = damage(sim, 'crate', stockId, 0, 50, 'player');
    expect(b2?.destroyed).toBe(true);
    expect(sim.state.crates.some(c => c.id === stockId)).toBe(false);
    expect(shop.till).toBeLessThan(200);
    expect(sim.state.people[shop.owner].rel).toBeLessThan(beforeRel);
  });

  it('lets cameras be knocked out and distinguishes basic vs advanced alarms', () => {
    const sim = new Sim(9);
    const basic = sim.state.biz.find(b => b.faction === -1 && b.lot < 1000 && securityOf(sim.city, b.lot) === 1);
    const adv = sim.state.biz.find(b => b.faction === -1 && b.lot < 1000 && securityOf(sim.city, b.lot) >= 2);
    if (basic) {
      const cam = damage(sim, 'sec', basic.lot, 0, 40, 'player');
      expect(cam?.destroyed).toBe(true);
      expect(stageOf(sim, 'sec', basic.lot, 0)).toBe(2);
      const pad = damage(sim, 'sec', basic.lot, 1, 90, 'player');
      expect(pad?.destroyed).toBe(true);
      expect(isQuiet(sim, basic.lot)).toBe(true);
    }
    if (adv) {
      const pad = damage(sim, 'sec', adv.lot, 1, 90, 'player');
      expect(pad?.destroyed).toBe(true);
      // Advanced alarm is NOT hushed when smashed!
      expect(isQuiet(sim, adv.lot)).toBe(false);
    }
  });
});
