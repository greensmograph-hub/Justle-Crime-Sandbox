import { describe, expect, it } from 'vitest';
import { Sim } from '../src/sim/sim';
import { damage, stageOf } from '../src/sim/breaking';
import { isQuiet, securityOf } from '../src/sim/burglary';
import { BUST, checkBusts, noteCollection, offerBust, takeBust } from '../src/sim/bust';
import { clubSpots } from '../src/sim/nightlife';
import { is } from '../src/sim/persona';
import { porch } from '../src/sim/porch';
import { equipmentOf } from '../src/sim/shopfit';
import { cellarClub } from '../src/world/interior';

describe('emergent breaking: material durability, crates, clubs, gambling gear, bust-ups & street contraband', () => {
  it('applies material durability (mirrors shatter faster than heavy machines)', () => {
    const gym = equipmentOf('gym'); // [treadmill (machine 1.6), wall mirror (mirror 0.45)]
    expect(gym[1].hard).toBeLessThan(gym[0].hard!);
  });

  it('destroys any non-cash crate globally and penalizes shop stock crates', () => {
    const sim = new Sim(9);
    const own = sim.state.crates[0];
    expect(own).toBeTruthy();
    const b1 = damage(sim, 'crate', own.id, 0, 50, 'player');
    expect(b1?.destroyed).toBe(true);
    expect(sim.state.crates.some(c => c.id === own.id)).toBe(false);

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
      expect(isQuiet(sim, adv.lot)).toBe(false);
    }
  });

  it('destroys placed gambling tables and club equipment, and NPC club gear', () => {
    const sim = new Sim(9);
    const tableId = sim.state.nextId++;
    sim.state.furn.push({ id: tableId, kind: 'cardtable', lot: sim.city.home, u: 2, v: 2, rot: 0, load: {}, left: 0, done: 0 });
    const decksId = sim.state.nextId++;
    sim.state.furn.push({ id: decksId, kind: 'decks', lot: sim.city.home, u: 4, v: 2, rot: 0, load: {}, left: 0, done: 0 });

    const bt = damage(sim, 'furn', tableId, 0, 100, 'player');
    expect(bt?.destroyed).toBe(true);
    expect(sim.state.furn.some(f => f.id === tableId)).toBe(false);

    const bd = damage(sim, 'furn', decksId, 0, 100, 'player');
    expect(bd?.destroyed).toBe(true);
    expect(sim.state.furn.some(f => f.id === decksId)).toBe(false);

    const clubLot = clubSpots(sim)[0];
    expect(clubLot).toBeTruthy();
    const clubPlace = cellarClub(clubLot.id);
    const c1 = damage(sim, 'club', clubPlace, 0, 120, 'player');
    expect(c1?.destroyed).toBe(true);
    expect(stageOf(sim, 'club', clubPlace, 0)).toBe(2);
  });

  it('completes damage-value bust-up jobs via mixed stock crates + security, and favors hotheads', () => {
    const sim = new Sim(9);
    const hot = sim.state.people.find(p => p.job === 'owner' && is(p, 'hothead'))!;
    const calm = sim.state.people.find(p => p.job === 'owner' && !is(p, 'hothead'))!;
    expect(hot).toBeTruthy();
    expect(calm).toBeTruthy();

    hot.rel = BUST.hotTrust;
    calm.rel = BUST.hotTrust;
    noteCollection(sim, hot);
    noteCollection(sim, calm);

    // Hothead offers at 10 trust & 1 collection; non-hothead still needs more trust.
    expect(typeof offerBust(sim, calm)).toBe('string');
    const offer = offerBust(sim, hot);
    expect(typeof offer).toBe('object');
    const res = takeBust(sim, hot);
    expect(res.ok).toBe(true);

    // Manually test completing a shop bust-up using only backroom stock crates + security camera (0 front fixtures smashed).
    const shop = sim.state.biz.find(b => b.faction === -1 && b.owner >= 0 && b.lot < 1000)!;
    const job = { id: 999, giver: hot.id, lot: shop.lot, why: 0, pay: 250, due: sim.now() + 48, done: false, damage: 0, need: 400, kind: 'shop' as const };
    sim.state.x.bust.jobs.push(job);
    const cId = sim.state.nextId++;
    sim.state.crates.push({ id: cId, item: 'snacks', furn: null, n: 4, x: 0, y: 0, z: 0, fromShop: shop.lot });
    damage(sim, 'crate', cId, 0, 50, 'player'); // +140
    damage(sim, 'sec', shop.lot, 0, 50, 'player'); // +280 -> 420 >= 400
    const done = checkBusts(sim);
    expect(done.some(j => j.id === 999)).toBe(true);
    expect(job.done).toBe(true);
  });

  it('clears unattended loose crates left outdoors overnight at dawn', () => {
    const sim = new Sim(9);
    const cId = sim.state.nextId++;
    // Place well outside any lot footprint and away from player
    sim.state.day = 2;
    sim.state.hour = 6;
    sim.state.at = { x: 9999, y: 0, z: 9999, yaw: 0 };
    sim.state.crates.push({ id: cId, item: 'weed', furn: null, n: 4, x: -5000, y: 0, z: -5000, outSince: sim.now() - 6 });
    porch.hour(sim);
    expect(sim.state.crates.some(c => c.id === cId)).toBe(false);
  });
});
