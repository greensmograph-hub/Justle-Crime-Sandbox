import { describe, expect, it } from 'vitest';
import { AuctionRules } from '../src/game/auction';
import { Sim } from '../src/sim/sim';
import { BROKEN, SALE, endRent, listingAt, lotStore, openTo, othersAt, rentStorage, saleOn, unitsOf, secondHand, sellSecondHand, winUnit, wonAt, type Thing } from '../src/sim/storage';
import { WALL, generateCity, lotFrame } from '../src/world/city';
import { clearance, planOf, type Level, type Rect } from '../src/world/interior';
import { placeStorage } from '../src/world/storage';
import { WATCH, cameras, frontOf, onCamera, prying, unitAround } from '../src/game/storage';
import { levelY } from '../src/world/interior';
import { put, street } from './street';

const over = (a: Rect, b: Rect) => Math.min(a.u1, b.u1) - Math.max(a.u0, b.u0) > 0.01 && Math.min(a.v1, b.v1) - Math.max(a.v0, b.v0) > 0.01;
function cutOff(l: Level) {
  const touch = (o: Rect) => l.rooms.filter(r => over(r, o)), seen = new Set(l.rooms.filter(r => r.kind === 'stairs' || r.kind === 'hut'));
  for (let grew = true; grew;) { grew = false; for (const o of l.openings) { const t = touch(clearance(o, 0.3)); if (t.some(r => seen.has(r))) for (const r of t) if (!seen.has(r)) { seen.add(r); grew = true; } } }
  return l.rooms.filter(r => !seen.has(r)).map(r => `${r.kind} on ${l.n}`);
}
const until = (sim: Sim, day: number, hour: number) => { while (sim.state.day < day || (sim.state.day === day && sim.state.hour < hour)) sim.advance(1); };

describe('self storage', () => {
  it('has units that fit and can all be walked to, in many cities', () => {
    const bad: string[] = [];
    for (let i = 0; i < 24; i++) {
      const c = generateCity(i * 7919 + 1); placeStorage(c);
      const l = c.lots.find(q => q.storage)!; expect(l, `city ${c.seed}`).toBeDefined();
      const { w, d } = lotFrame(l), p = planOf(c, l.id);
      expect(p.units.size, `city ${c.seed}`).toBeGreaterThanOrEqual(9);
      for (const v of p.levels) {
        for (const r of v.rooms) {
          if (r.u0 < WALL - 0.01 || r.u1 > w - WALL + 0.01 || r.v1 > d - WALL + 0.01 || r.u1 - r.u0 < 1.3 || r.v1 - r.v0 < 1.3) bad.push(`${c.seed} ${r.kind} on ${v.n}`);
          for (const q of v.rooms) if (q !== r && over(q, r)) bad.push(`${c.seed} ${r.kind} overlaps ${q.kind}`);
        }
        bad.push(...cutOff(v).map(s => `${c.seed} ${s} cut off`));
      }
    }
    expect(bad).toEqual([]);
  });
  it('is built in new games only, and leaves an old save and its city alone', () => {
    const s = new Sim(1), l = lotStore(s)!; expect(l).toBeTruthy(); expect(s.options.storage).toBe(true);
    const again = new Sim(JSON.parse(JSON.stringify(s.snapshot()))); expect(lotStore(again)!.id).toBe(l.id);
    const old = JSON.parse(JSON.stringify(s.snapshot())); delete old.options.storage; delete old.x.storage;
    const w = new Sim(old);
    expect(lotStore(w)).toBeFalsy(); expect(w.city.lots.some(q => q.storage)).toBe(false);
    expect(w.city.lots[l.id].name).not.toBe('Padlock Self Storage');
    until(w, w.state.day + 5, 12); expect(saleOn(w)).toBe(false); expect(w.state.x.storage.sale).toBeNull();
  });
  it('announces a sale ahead, lets the winner clear the unit and takes it back after two days', () => {
    const s = new Sim(2), x = s.state.x.storage; expect(x.sale).toBeTruthy(); expect(x.sale!.day).toBeGreaterThan(s.state.day);
    until(s, x.sale!.day, SALE.from); expect(saleOn(s)).toBe(true);
    const q = x.sale!.units[0]; s.state.dirty = 1000;
    expect(winUnit(s, q.place, 2000).ok).toBe(false);
    expect(winUnit(s, q.place, 80).ok).toBe(true); expect(s.state.dirty).toBe(920); expect(openTo(s, q.place)).toBe(true); expect(listingAt(s, q.place)!.state).toBe('sold');
    until(s, s.state.day + 3, 0); expect(wonAt(s, q.place)).toBeUndefined(); expect(openTo(s, q.place)).toBe(false);
  });
  it('rents a unit by the month and locks it when the rent cannot be paid', () => {
    const s = new Sim(3), u = unitsOf(s).find(u => !listingAt(s, u.place))!; s.state.dirty = 500; s.state.bank = 0;
    expect(rentStorage(s, u.place).ok).toBe(true); expect(openTo(s, u.place)).toBe(true); expect(rentStorage(s, u.place).ok).toBe(false);
    until(s, s.state.day + 31, 1); expect(openTo(s, u.place)).toBe(false); expect(s.state.x.storage.rented[u.place]).toBeTruthy();
    until(s, s.state.day + 4, 1); expect(s.state.x.storage.rented[u.place]).toBeUndefined();
  });
  it('has regulars who stop bidding, and only takes bids the player can pay', () => {
    const things: Thing[] = [{ name: 'Sofa', furn: 'sofa', n: 1 }, { name: 'Box', item: 'oldgoods', n: 60 }];
    let n = 0; const random = () => ((n = (n * 9301 + 49297) % 233280) / 233280);
    const r = new AuctionRules(things, 30, random);
    for (let i = 0; i < 1200 && (r.state === 'look' || r.state === 'open'); i++) r.step(0.1);
    expect(r.state).toBe('lost'); expect(r.leader).toBeGreaterThanOrEqual(0); expect(r.can()).toBe(false);
    const rich = new AuctionRules(things, 100000, random); rich.step(20);
    for (let i = 0; i < 2000 && rich.state === 'open'; i++) { rich.bid(); rich.step(0.1); }
    expect(rich.state).toBe('won');
  });
  it('brings the camera down on somebody at another renter\'s lock, and not on a renter', () => {
    const g = street(2), s = g.sim, u = unitsOf(s).find(u => u.level === 1 && !listingAt(s, u.place))!;
    const inUnit = () => { const o = frontOf(g, u.place), f = lotFrame(lotStore(s)!), [x, z] = f.at(o.u, o.v - o.out * 1.4); put(g, x, levelY(u.level), z); };
    // Stood where a camera looks, the moment it looks there.
    const watched = () => { const c = cameras(g).find(c => c.level === u.level)!; return c; };
    inUnit(); expect(unitAround(g)).toBe(u.place); expect(prying(g)).toBe(true);
    s.state.dirty = 1000; rentStorage(s, u.place); expect(prying(g)).toBe(false);
    const c = watched(), still = { x: 0, z: 0, run: false, jump: false, brake: false, up: 0, crouch: false };
    delete s.state.x.storage.rented[u.place];
    put(g, c.x - Math.sin(c.yaw) * 2, levelY(u.level), c.z - Math.cos(c.yaw) * 2);
    let seen = false; for (let i = 0; i < 30 * WATCH.period; i++) { g.update(1 / 30, still); seen ||= onCamera(g); }
    expect(seen).toBe(true);
  });
  it('sells what came out of a unit second hand', () => {
    const s = new Sim(2); s.state.hand = { item: 'oldrecords', furn: null, n: 200 };
    const q = secondHand(s); expect(q.pay).toBeGreaterThan(0);
    const before = s.state.dirty; expect(sellSecondHand(s).ok).toBe(true); expect(s.state.dirty).toBe(before + q.pay); expect(s.state.hand).toBeNull();
  });

  it('stays bare when rented and handed back, and fills again another week', () => {
    const sim = new Sim(7), place = unitsOf(sim)[0].place; sim.state.dirty = 1000;
    expect(othersAt(sim, place).length).toBeGreaterThan(0);
    expect(rentStorage(sim, place).ok).toBe(true); expect(endRent(sim, place).ok).toBe(true);
    expect(othersAt(sim, place)).toEqual([]);
    sim.state.day += 7;
    expect(othersAt(sim, place).length).toBeGreaterThan(0);
  });

  it('warns before what was won is thrown out', () => {
    const sim = new Sim(7); sim.state.dirty = 5000; until(sim, 1, SALE.from);
    const sale = sim.state.x.storage.sale!; until(sim, sale.day, SALE.from);
    const place = sale.units[0].place; expect(winUnit(sim, place, 100).ok).toBe(true);
    const won = wonAt(sim, place)!; while (sim.now() < won.until - SALE.warn - 1) sim.advance(1);
    expect(won.warned).toBeUndefined();
    while (sim.now() < won.until - SALE.warn + 1) sim.advance(1);
    expect(won.warned).toBe(true); expect(wonAt(sim, place)).toBeDefined();
    while (sim.now() < won.until + 1) sim.advance(1);
    expect(wonAt(sim, place)).toBeUndefined();
  });

  it('leaves only a couple of ordinary things in other people\'s units', () => {
    const sim = new Sim(7);
    for (let week = 0; week < 6; week++) {
      sim.state.day = week * 7 + 1;
      for (const u of unitsOf(sim)) {
        const things = othersAt(sim, u.place);
        expect(things.length).toBeLessThanOrEqual(BROKEN.things);
        expect(things.filter(t => t.car || t.cash)).toEqual([]);
        expect(things.filter(t => t.find).length).toBeLessThanOrEqual(1);
      }
    }
  });
});

