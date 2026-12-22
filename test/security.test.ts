import { describe, expect, it } from 'vitest';
import type { Game, Input } from '../src/game/game';
import { isLocked } from '../src/game/locks';
import { armed, CALL, closedPlace, ENTRY_DELAY, looseThings, onCamera, shelvesNear, systemOf, take, takeWare } from '../src/game/security';
import { KeypadRules } from '../src/game/keypad';
import { openAt, ownedIn, pocketWare, securityOf, shelfStock } from '../src/sim/burglary';
import { POCKET } from '../src/sim/data';
import { Sim } from '../src/sim/sim';
import { SHOP_KEY } from '../src/render/doors';
import { CHECKS } from '../src/tour/checks';
import { setScene, tourSim } from '../src/tour/run';
import { lotFrame, lotOf } from '../src/world/city';
import { street } from './street';

const still: Input = { x: 0, z: 0, run: false, jump: false, brake: false, up: 0, crouch: false };
const run = (g: Game, seconds: number) => { for (let t = 0; t < seconds; t += 1 / 30) g.update(1 / 30, still); };
const scene = (id: string) => { const go = CHECKS.find(c => c.id === id)!.go!, g = street(0, tourSim(go)); setScene(g, go); return g; };
const shopOf = (g: Game) => { const p = g.waypoint!; return g.sim.state.biz.filter(b => b.lot < 1000).map(b => ({ b, f: lotFrame(g.city.lots[lotOf(b.lot)]) })).map(({ b, f }) => { const [x, z] = f.at(f.w / 2, 0); return { b, d: (x - p.x) ** 2 + (z - p.z) ** 2 }; }).sort((a, c) => a.d - c.d)[0].b; };
/** Puts the player at a place in a shop, in its own metres across and back. */
const goIn = (g: Game, lot: number, u: number, v: number) => { const [x, z] = lotFrame(g.city.lots[lot]).at(u, v); Object.assign(g.player, { x, z, y: 0.15, vy: 0 }); g.interiors.update(g.player); };

describe('opening hours', () => {
  it('runs night trades past midnight', () => {
    expect([openAt('bar', 12), openAt('bar', 18), openAt('bar', 2), openAt('bar', 4)]).toEqual([false, true, true, false]);
    expect([openAt('garden', 7), openAt('garden', 9), openAt('garden', 22)]).toEqual([false, true, false]);
  });
  it('shuts other people\'s shops and never your own', () => {
    const sim = new Sim(7), b = sim.state.biz.find(q => q.faction === -1 && sim.kind(q) === 'bar')!;
    sim.state.hour = 12; expect(sim.isClosed(b)).toBe(true); expect(sim.offline(b)).toBe(false);
    sim.signOver(b, 'owned'); expect(sim.isClosed(b)).toBe(false);
  });
  it('locks the front door from outside only', () => {
    const g = scene('hours'), b = shopOf(g); run(g, 0.3);
    const door = g.doors.all.get(SHOP_KEY(b.lot))!; expect(isLocked(g, door)).toBe(true);
    g.sim.state.hour = 18; expect(isLocked(g, door)).toBe(false);
    g.sim.state.hour = 12; goIn(g, b.lot, lotFrame(g.city.lots[b.lot]).w / 2, 2); expect(isLocked(g, door)).toBe(false);
  });
  it('loads a save from before any of this', () => {
    const s = JSON.parse(JSON.stringify(new Sim(3).snapshot())); delete s.x.burglary;
    expect(new Sim(s).state.x.burglary).toEqual({ taken: {}, quiet: {} });
  });
});

describe('owned things', () => {
  it('lie in a shop, belong to its keeper, and stay gone once taken', () => {
    const g = scene('owned-things'), b = shopOf(g); goIn(g, b.lot, lotFrame(g.city.lots[b.lot]).w / 2, 2); run(g, 1);
    const here = looseThings(g).filter(q => q.place === b.lot); expect(here.length).toBeGreaterThan(0);
    const n = ownedIn(g.sim, b.lot).length, keeper = g.sim.state.people[b.owner], before = keeper.rel;
    g.crowd.list = []; take(g, here[0]); expect(ownedIn(g.sim, b.lot).length).toBe(n - 1); expect(keeper.rel).toBe(before); expect(g.wanted).toBe(0);
    // Now with the keeper looking right at you.
    const a = g.crowd.make('clerk', g.player.x, g.player.z + 1.2, keeper, b.lot); a.y = g.player.y; a.yaw = 0;
    const shelf = shelvesNear(g).find(q => q.place === b.lot)!; expect(takeWare(g, shelf, shelfStock(g.sim, b.lot, shelf.index)[0]).seen).toBe(true);
    expect(keeper.rel).toBeLessThan(before); expect(g.wanted).toBe(1);
  });
  it('are not to be had in your own place', () => {
    const sim = new Sim(7), b = sim.state.biz.find(q => q.faction === -1 && sim.kind(q) === 'corner')!;
    expect(ownedIn(sim, b.lot).length).toBeGreaterThan(0); sim.signOver(b, 'owned'); expect(ownedIn(sim, b.lot)).toEqual([]);
  });
});

describe('shop shelves', () => {
  const shopping = () => { const g = scene('owned-things'), b = shopOf(g); goIn(g, b.lot, lotFrame(g.city.lots[b.lot]).w / 2, 2); run(g, 1); return { g, b, shelves: shelvesNear(g).filter(q => q.place === b.lot) }; };
  it('hold goods that go into the pockets once and are gone', () => {
    const { g, b, shelves } = shopping(); expect(shelves.length).toBeGreaterThan(1); g.crowd.list = [];
    const stock = shelfStock(g.sim, b.lot, shelves[0].index), unit = stock[0], things = () => g.sim.pocketUsed() + g.sim.state.x.street.loot.length, had = things();
    expect(takeWare(g, shelves[0], unit).ok).toBe(true); expect(things()).toBeGreaterThanOrEqual(had); expect(shelfStock(g.sim, b.lot, shelves[0].index).length).toBe(stock.length - 1);
  });
  it('keep their goods when the pockets are full', () => {
    const { g, b, shelves } = shopping(); g.sim.state.bag.snacks = POCKET;
    const unit = { id: 100, ware: 'snacks' as const }; expect(pocketWare(g.sim, b.lot, unit).ok).toBe(false); expect(g.sim.state.x.burglary.taken[b.lot]).toBeUndefined(); expect(shelves.length).toBeGreaterThan(0);
  });
});

describe('closed for the night', () => {
  it('has nobody in a bar until it opens, and then they come', () => {
    let tried = 0, filled = 0;
    for (let seed = 1; seed < 6 && !filled; seed++) {
      const g = scene('hours'), b = shopOf(g); goIn(g, b.lot, -0.6 + lotFrame(g.city.lots[b.lot]).w / 2, -1); run(g, 1); tried++;
      const inBar = () => g.crowd.list.filter(a => a.kind === 'resident' && a.place === b.lot).length;
      expect(closedPlace(g, b.lot)).toBe(true); expect(inBar()).toBe(0);
      g.sim.state.hour = 18; run(g, 0.5); expect(closedPlace(g, b.lot)).toBe(false); filled = inBar();
    }
    expect(tried).toBeGreaterThan(0); expect(filled).toBeGreaterThan(0);
  });
});

describe('security', () => {
  const guarded = () => {
    const g = scene('alarm'), b = shopOf(g); expect(securityOf(g.city, b.lot)).toBe(3); const sys = systemOf(g, b)!;
    expect(armed(g, b)).toBe(true); return { g, b, sys };
  };
  it('has a keypad, a camera and two beams in the best guarded shops', () => {
    const { sys } = guarded(); expect(sys.keypad).toBeTruthy(); expect(sys.camera).toBeTruthy(); expect(sys.beams.map(b => b.high)).toEqual([false, true]);
  });
  it('rings when the keypad runs out of time, and police follow', () => {
    const { g, b, sys } = guarded(); goIn(g, b.lot, sys.room.u0 + 0.4, 0.4); run(g, 1); expect(armed(g, b)).toBe(true);
    run(g, ENTRY_DELAY + 2); expect(armed(g, b)).toBe(false); expect(g.sim.state.stats.alarms).toBe(1);
    // The police take their time.
    expect(g.wanted).toBe(0); run(g, CALL); expect(g.wanted).toBeGreaterThan(0);
  });
  it('rings on a broken beam', () => {
    const { g, b, sys } = guarded(); goIn(g, b.lot, (sys.room.u0 + sys.room.u1) / 2, sys.beams[0].v); run(g, 0.2); expect(g.sim.state.stats.alarms).toBe(1);
  });
  it('sees you only while its sweep is on you', () => {
    const { g, b, sys } = guarded(); goIn(g, b.lot, (sys.room.u0 + sys.room.u1) / 2, 2.2);
    g.sim.state.hour = 12; // shut off, so watching sets nothing off
    let seen = 0, not = 0; for (let i = 0; i < 70; i++) { run(g, 0.1); if (onCamera(g, sys)) seen++; else not++; }
    expect(seen).toBeGreaterThan(0); expect(not).toBeGreaterThan(0);
  });
  it('tells which places of a code were right, and opens on the right one', () => {
    const pad = new KeypadRules(5, () => 0.3), [a, b, c, d] = pad.code;
    for (const n of [b, a, c, d]) pad.type(n);
    expect(pad.past[0].right).toEqual([false, false, true, true]);
    pad.type(a); pad.type(b); // the two known places fill themselves in
    expect(pad.state).toBe('won');
  });
});
