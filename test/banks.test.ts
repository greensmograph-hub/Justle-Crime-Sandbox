import { describe, expect, it } from 'vitest';
import type { Input } from '../src/game/game';
import { rob } from '../src/game/heist';
import { HEIST, ITEMS } from '../src/sim/data';
import { CASHBOX, banksOf, begin, boxCount, cashboxCount, emptyDrawer, endHeist, goldIn, hasGuard, inBox, openStrongroom, sellBars, theBank } from '../src/sim/heist';
import { DEFAULTS } from '../src/sim/options';
import { Sim } from '../src/sim/sim';
import { generateCity, lotFrame, lotPoint, onLot } from '../src/world/city';
import { casherSafe, levelAt, planOf, tellerDrawers } from '../src/world/interior';
import { MAPS, type MapKind } from '../src/world/terrain';

const MAP_KINDS = Object.keys(MAPS) as MapKind[];
import { street } from './street';

const still: Input = { x: 0, z: 0, run: false, jump: false, brake: false, up: 0, crouch: false };
const SEEDS = [1, 2, 3, 20, 31337];

describe('banks and check cashers', () => {
  it('adds branches and check cashers to new cities without moving anything else', () => {
    for (const seed of SEEDS) for (const map of MAP_KINDS) {
      const old = generateCity(seed, DEFAULTS.size, map), now = generateCity(seed, DEFAULTS.size, map, true, true);
      const changed = now.lots.filter((l, i) => l.biz !== old.lots[i].biz);
      expect(changed.every(l => !old.lots[l.id].biz && (l.biz === 'bank' || l.biz === 'checks')), `${seed} ${map}`).toBe(true);
      expect(changed.filter(l => l.biz === 'bank').length, `${seed} ${map} branch`).toBeGreaterThan(0);
      expect(changed.filter(l => l.biz === 'checks').length, `${seed} ${map} checks`).toBeGreaterThan(0);
      expect(now.lots.map(l => [l.x0, l.z0, l.floors])).toEqual(old.lots.map(l => [l.x0, l.z0, l.floors]));
      expect(now.props).toEqual(old.props);
    }
  });
  it('gives every city a police station and a clinic in lobbies, older saves too', () => {
    for (const seed of SEEDS) for (const map of MAP_KINDS) {
      const c = generateCity(seed, DEFAULTS.size, map);
      for (const k of ['police', 'clinic'] as const) {
        const l = c.lots.find(q => q.civic === k)!; expect(l, `${seed} ${map} ${k}`).toBeTruthy(); expect(l.biz).toBeNull();
        expect(planOf(c, l.id).units.has(l.id)).toBe(false);
      }
    }
  });
  it('keeps an older save with one bank, and fills in the new heist fields', () => {
    const made = new Sim(5), data = JSON.parse(JSON.stringify(made.state));
    delete data.options.banks; for (const k of ['at', 'loose', 'bars', 'branches', 'goldGone', 'drawers', 'guardGone']) delete data.x.heist[k];
    const old = generateCity(5, data.options.size, data.options.map, true);
    data.biz = data.biz.filter((b: { lot: number }) => b.lot > 999 || old.lots[b.lot].biz);
    const sim = new Sim(data);
    expect(banksOf(sim.city).length).toBe(1); expect(sim.city.lots.some(l => l.biz === 'checks')).toBe(false); expect(sim.state.x.heist.drawers).toEqual({});
  });
  it('gives a branch a smaller strongroom than the main bank', () => {
    for (const seed of SEEDS) {
      const sim = new Sim(seed), [main, branch] = banksOf(sim.city);
      expect(main.branch).toBeFalsy(); expect(branch.branch).toBe(true); expect(theBank(sim.city)).toBe(main);
      expect(boxCount(sim, branch)).toBeLessThan(boxCount(sim, main)); expect(boxCount(sim, branch)).toBeGreaterThanOrEqual(1);
      expect(inBox(sim, branch) * boxCount(sim, branch)).toBeLessThan(inBox(sim, main) * boxCount(sim, main));
    }
  });
  it('has gold and guards more often where there is money', () => {
    let gold = 0, poor = 0, guards = 0;
    for (let seed = 1; seed <= 60; seed++) {
      const sim = new Sim(seed);
      for (const l of banksOf(sim.city)) { const n = goldIn(sim, l); if ((l.wealth ?? 1) === 0) poor += n; else gold += n; if (hasGuard(sim, l)) guards++; expect(n).toBeLessThanOrEqual(3); }
    }
    expect(gold).toBeGreaterThan(0); expect(poor).toBe(0); expect(guards).toBeGreaterThan(10);
  });
  it('empties a drawer once until it is restocked', () => {
    const sim = new Sim(3), l = theBank(sim.city)!;
    expect(cashboxCount(sim, l)).toBeGreaterThanOrEqual(2);
    expect(emptyDrawer(sim, l, CASHBOX)!.cash).toBeGreaterThan(0); expect(emptyDrawer(sim, l, CASHBOX)).toBeNull();
    sim.advance(HEIST.refill * 24 + 1); expect(emptyDrawer(sim, l, CASHBOX)).not.toBeNull();
  });
  it('closes the branch that was robbed and leaves the main bank full', () => {
    const sim = new Sim(3), [main, branch] = banksOf(sim.city);
    openStrongroom(sim, branch); sim.state.x.heist.haul = 10; endHeist(sim, true);
    expect(sim.state.x.heist.branches[branch.id]).toBeGreaterThan(sim.now()); expect(sim.state.x.heist.full).toBe(0);
    expect(sim.bizAt(branch.id)!.closedUntil).toBeGreaterThan(sim.now()); expect(sim.bizAt(main.id)!.closedUntil).toBe(0);
    begin(sim, main); expect(sim.state.x.heist.at).toBe(main.id);
  });
  it('sells gold bars over a counter', () => {
    const sim = new Sim(3); sim.state.hand = { item: 'bars', furn: null, n: 2 }; const before = sim.state.dirty;
    expect(sellBars(sim, 'jewelry').ok).toBe(true); expect(sim.state.dirty - before).toBe(2 * ITEMS.bars.price); expect(sim.state.hand).toBeNull();
  });
  it('puts an armed guard in a bank who shoots at somebody waving a gun', () => {
    for (let seed = 1; seed < 40; seed++) {
      const sim = new Sim(seed), l = theBank(sim.city)!; sim.state.hour = 12; if (!hasGuard(sim, l)) continue;
      const g = street(0, sim), at = lotPoint(l, 1.5); Object.assign(g.player, { x: at.x, z: at.z, y: 0.15 }); g.syncRooms(true);
      sim.state.weapons = { bat: false, pistol: true, ammo: 30 }; g.weapon = 2;
      for (let t = 0; t < 3; t += 1 / 30) g.update(1 / 30, still);
      const a = g.crowd.list.find(q => q.kind === 'security')!; expect(a.mode).toBe('fight'); expect(sim.state.x.heist.police).not.toBeNull(); return;
    }
    throw new Error('no guarded bank found');
  });
  it('lets you clear the drawers from behind the counter, and rob the counter itself', () => {
    const sim = new Sim(3), l = banksOf(sim.city)[1], g = street(0, sim); sim.state.hour = 12;
    const f = lotFrame(l), q = tellerDrawers(l)[0], [x, z] = f.at(q.u, q.v + 0.7); Object.assign(g.player, { x, z, y: 0.15 }); g.syncRooms(true); g.update(1 / 30, still);
    const t = g.targets().find(t => t.label === 'Empty the cash drawer')!; expect(t).toBeTruthy();
    const before = sim.state.dirty; t.act(); expect(sim.state.dirty).toBeGreaterThan(before);
    sim.state.weapons = { bat: true, pistol: false, ammo: 0 }; g.weapon = 1; expect(rob(g).ok).toBe(true); expect(sim.state.x.heist.at).toBe(l.id);
  });
  it('has a safe at the check casher that needs the drill', () => {
    const sim = new Sim(3), l = sim.city.lots.find(o => o.biz === 'checks')!, g = street(0, sim); sim.state.hour = 12;
    const s = casherSafe(l), [x, z] = lotFrame(l).at(s.u + 0.1, s.v - 0.9); expect(onLot(l, x, z)).toBe(true);
    Object.assign(g.player, { x, z, y: 0.15 }); g.syncRooms(true); g.update(1 / 30, still);
    expect(g.targets().some(t => t.label === 'Hold a core drill to open the safe')).toBe(true);
  });
});

describe('waking up', () => {
  const where = (kind: 'police' | 'clinic', lose: (g: ReturnType<typeof street>) => void) => {
    const g = street(0, new Sim(3)); g.update(1 / 30, still); lose(g);
    const l = g.city.lots.find(q => q.civic === kind)!; expect(onLot(l, g.player.x, g.player.z)).toBe(true); expect(levelAt(g.player.y)).toBe(0);
    const { x, z } = g.player; for (let t = 0; t < 4; t += 1 / 30) g.update(1 / 30, { ...still, z: -1 });
    expect(Math.hypot(g.player.x - x, g.player.z - z)).toBeGreaterThan(3);
    // The street door is at the far end of the lobby.
    g.target = null; const door = g.targets().find(t => t.label === 'Go in' || t.label === 'Open the door' || t.label === 'Close the door')!; expect(door).toBeTruthy(); if (door.label !== 'Close the door') door.act();
    for (let t = 0; t < 4; t += 1 / 30) g.update(1 / 30, { ...still, z: -1 });
    expect(onLot(l, g.player.x, g.player.z)).toBe(false);
  };
  it('is Central Booking after an arrest, and you can walk out', () => where('police', g => { g.setWanted(1); for (let i = 0; i < 100 && g.wanted; i++) g.cuff(0.1); }));
  it('is the clinic after being knocked out, and you can walk out', () => where('clinic', g => g.hurtPlayer(500)));
});
