import { waysAt } from '../src/world/country';
import { describe, expect, it } from 'vitest';
import { FURN } from '../src/sim/data';
import type { Game } from '../src/game/game';
import { leaveCar } from '../src/game/drive';
import { seatCrew } from '../src/game/crew';
import { doorStep } from '../src/game/locks';
import { postsPlay } from '../src/game/posts';
import { carOf, routesPlay } from '../src/game/routes';
import { FEATURES, type Feature } from '../src/sim/features';
import { denAt } from '../src/sim/gambling';
import { HOURS } from '../src/sim/schedule';
import { FLEET, PICKUPS, ROUTES, STOPS, addStop, buyVan, doing, draft, editStops, forecourt, giveKeys, haul, keepStolen, load, mendCost, newRoute, order, ordersAt, parking, pointOf, respray, sellPrice, sellVan, startRoute, stopRoute, tow, vanOf, way, type Route, type Van } from '../src/sim/routes';
import { arrest, away } from '../src/sim/crew';
import { exports, seasonOf } from '../src/sim/smuggling';
import { landingOf } from '../src/world/landings';
import { Sim, type Biz } from '../src/sim/sim';
import { put, street } from './street';

const RACKS = FURN.shelf.stores! * 3;

/** A city with a driver, a van and plenty of cash, and no police about. */
function yard(seed = 11, kind = 'van') {
  const s = new Sim(seed), p = s.state.people.find(q => q.job === 'street')!, H = haul(s); p.crew = 'idle'; p.post = s.city.home; s.state.dirty = 5000;
  const v: Van = { id: H.next++, kind, color: 0, wear: 0, driver: p.id, ...pointOf(s, s.city.home), yaw: 0, stolen: false, hot: false, cargo: {}, cash: 0, run: null }; H.vans.push(v);
  for (let i = 0; i < 3; i++) s.state.furn.push({ id: s.state.nextId++, kind: 'shelf', lot: s.city.home, u: 0, v: 0, rot: 0, load: {}, left: 0, done: 0 });
  const r = newRoute(s); r.driver = p.id; return { s, p, v, r, home: s.home() };
}
const quiet = (s: Sim, hours: number) => { for (let i = 0; i < hours * 4; i++) { s.state.heat.fill(0); s.state.raid = null; s.state.dirty = Math.max(s.state.dirty, 500); s.advance(0.25); } };
const buyer = (s: Sim, not: number[] = []): Biz => { const b = s.state.biz.find(q => q.faction === -1 && s.kind(q) === 'bar' && !not.includes(q.lot))!; s.state.people[b.owner].rel = 30; b.demand.weed = 12; return b; };
const go = (s: Sim, r: Route) => { const a = startRoute(s, r); expect(a.text).toContain('on the road'); };

describe('planned routes', () => {
  it('load at one place, sell at the next and bring the money home', () => {
    const { s, v, r, home } = yard(), b = buyer(s); home.store.weed = 30; addStop(s, r, home.lot); addStop(s, r, b.lot); r.every = 24; const cash = s.state.dirty; go(s, r); quiet(s, 0.5); expect(v.cargo.weed).toBe(30);
    quiet(s, 18); expect(r.total).toBeGreaterThan(100); expect(home.store.weed).toBe(0); expect(v.cargo.weed).toBeLessThan(30); expect(b.demand.weed).toBeLessThan(12); expect(s.state.dirty).toBeGreaterThan(cash); expect(v.cash).toBe(0); expect(r.stops[1].last).toContain('Sold');
    expect(s.state.people[b.owner].memory[0].text).toContain('van');
  });
  it('follow "until" and "all but" amounts, and stop at a full van', () => {
    const { s, v, r, home } = yard(3, 'hatch'); home.store.weed = 100; home.store.hooch = 50; r.every = 200;
    r.stops = [{ at: home.lot, orders: [order('load', 'weed', 'leave', 85), order('load', 'hooch', 'upto', 9), order('unload', 'weed', 'upto', 90)] }]; go(s, r); quiet(s, 2); expect([v.cargo.weed, v.cargo.hooch, home.store.weed]).toEqual([10, 9, 90]);
    const t = yard(3, 'hatch'); t.home.store.weed = 100; t.r.every = 200; t.r.stops = [{ at: t.home.lot, orders: [order('load', 'weed')] }]; go(t.s, t.r); quiet(t.s, 2); expect(load(t.v)).toBe(FLEET.hatch.room);
  });
  it('buy with the float and stay inside it', () => {
    const { s, v, r, home } = yard(), shop = s.state.biz.find(q => q.faction === -1 && s.kind(q) === 'garden')!; r.float = 200; r.every = 24; r.stops = [{ at: home.lot, orders: [order('unload'), order('settle')] }, { at: shop.lot, orders: [order('buy', 'sugar', 'upto', 10)] }]; go(s, r); quiet(s, 10);
    expect(home.store.sugar + (v.cargo.sugar ?? 0)).toBe(10); expect(s.state.dirty).toBeLessThan(4800); expect(v.cash).toBeLessThanOrEqual(200); expect(v.cash).toBeGreaterThanOrEqual(0);
  });
  it('pay in, keep a gambling house topped up, and never make or lose money doing it', () => {
    const { s, v, r, home } = yard(), bank = s.state.biz.find(q => s.kind(q) === 'bank')!; s.state.furn.push({ id: s.state.nextId++, kind: 'cardtable', lot: home.lot, u: 0, v: 0, rot: 0, load: {}, left: 0, done: 0 }); s.state.hour = 9; r.float = 100; r.every = 48;
    v.cash = 1500; const sum = () => s.state.dirty + s.state.bank + v.cash + denAt(s, home.lot).bank, was = sum(); r.stops = [{ at: home.lot, orders: [order('house', null, 'upto', 600)] }, { at: bank.lot, orders: [order('wash')] }]; go(s, r);
    for (let i = 0; i < 28; i++) s.advance(0.25); expect(denAt(s, home.lot).bank).toBe(600); expect(s.state.bank).toBe(800); expect(v.cash).toBe(100); expect(sum()).toBeCloseTo(was, 3);
  });
  it('wait while the driver is spoken for, and end when they leave', () => {
    const { s, p, v, r, home } = yard(), b = buyer(s), hook = FEATURES.crew as Feature<object>; addStop(s, r, home.lot); addStop(s, r, b.lot); go(s, r); quiet(s, 1.2);
    const old = hook.shift; try { hook.shift = () => true; quiet(s, 3); const x = v.x, z = v.z; expect(doing(s, v)).toContain('Waiting'); quiet(s, 3); expect([v.x, v.z]).toEqual([x, z]); } finally { if (old) hook.shift = old; else delete hook.shift; }
    quiet(s, 3); expect(doing(s, v)).not.toContain('Waiting'); p.crew = null; quiet(s, 1); expect(v.run).toBe(null); expect(vanOf(s, p)).toBeUndefined();
  });
  it('take changes on the road, skip stops that are off, and drive home when called in', () => {
    const { s, v, r, home } = yard(), b = buyer(s), c = buyer(s, [b.lot]); for (const l of [home.lot, b.lot, c.lot]) addStop(s, r, l); r.stops[1].off = true; go(s, r); quiet(s, 8); expect(r.stops[1].last).toBeUndefined(); expect(r.stops[2].last).toBeDefined();
    editStops(s, r, q => { q.splice(1, 1); }); quiet(s, 2); editStops(s, r, q => { q.reverse(); }); quiet(s, 2); editStops(s, r, q => { q.pop(); }); quiet(s, 2); expect(v.run).not.toBe(null);
    stopRoute(s, r); expect(doing(s, v)).toBe('On the way back'); quiet(s, 12); expect(v.run).toBe(null); editStops(s, r, q => { q.length = 0; }); expect(startRoute(s, r).ok).toBe(false);
  });
  it('call at places and pick up money that other features add', () => {
    const { s, v, r, home } = yard(); let got = 0; STOPS.push({ id: 'pier', name: () => 'the pier', point: () => pointOf(s, 5), visit: (_, van) => { got++; van.cash += 40; return { text: 'Sold to the boat', earned: 40 }; } }); PICKUPS.push({ at: (_, lot) => lot === home.lot, settle: t => { t.state.dirty += 70; return { ok: true, text: '' }; } });
    try { r.every = 48; addStop(s, r, home.lot, [order('collect')]); addStop(s, r, 'pier'); go(s, r); quiet(s, 12); expect(got).toBe(1); expect(r.total).toBe(40); expect(v.cash).toBeGreaterThan(100); expect((v.cash - 40) % 70).toBe(0); } finally { STOPS.pop(); PICKUPS.pop(); }
  });
  it('survive a save in the middle of a drive', () => {
    const { s, r, home } = yard(), b = buyer(s); home.store.weed = 40; addStop(s, r, home.lot); addStop(s, r, b.lot); go(s, r); quiet(s, 1.3); const t = new Sim(JSON.parse(JSON.stringify(s.snapshot()))); quiet(s, 9); quiet(t, 9); expect(JSON.stringify(t.state.x.routes)).toBe(JSON.stringify(s.state.x.routes));
  });
  it('go by road, whatever the way', () => {
    for (const seed of [1, 7920]) { const s = new Sim(seed), { corners } = s.city; for (let i = 0; i < 60; i++) { const a = pointOf(s, (i * 7) % s.city.lots.length), path = way(s.city, a, pointOf(s, (i * 13 + 5) % s.city.lots.length)), ids = path.slice(0, -1).flatMap(([x, z]) => corners.find(c => c.x === x && c.z === z) ?? []); /* the tunnel's two mouths aren't corners */ expect(path.length).toBeLessThan(20); ids.forEach((c, k) => { if (k) expect(waysAt(s.city, c)).toContain(ids[k - 1].id); }); } }
  });
  it('can be drafted from what a place makes', () => {
    const { s, r, home } = yard(), b = buyer(s); home.store.weed = 60; draft(s, r, home.lot); expect(r.stops[0].at).toBe(home.lot); expect(r.stops.some(x => x.at === b.lot && x.orders[0].do === 'sell')).toBe(true); go(s, r); quiet(s, 20); expect(r.total).toBeGreaterThan(100);
  });
});

describe('crew cars and vans', () => {
  const garage = (s: Sim, k = 'garage') => s.state.biz.find(b => b.faction === -1 && s.kind(b) === k)!;
  it('need a driver each, and vans need parking', () => {
    const s = new Sim(4), g = garage(s, 'chop'); s.state.dirty = 90000; const offers = forecourt(s, g), big = offers.find(o => FLEET[o.kind].big)!; expect(big).toBeDefined(); expect(buyVan(s, g, big.kind).ok).toBe(true); expect(buyVan(s, g, big.kind).ok).toBe(false);
    const was = parking(s).big; g.status = 'owned'; g.faction = 0; expect(parking(s).big).toBe(was + ROUTES.spaces.owned); expect(buyVan(s, g, big.kind).ok).toBe(true);
    const [a, b] = haul(s).vans, p = s.state.people.find(q => q.job === 'street')!; p.crew = 'idle'; giveKeys(s, a, p); giveKeys(s, b, p); expect(a.driver).toBe(-1); expect(vanOf(s, p)).toBe(b);
  });
  it('wear out, slow down, break down and can be mended', () => {
    const { s, v, r, home } = yard(), b = buyer(s); addStop(s, r, home.lot); addStop(s, r, b.lot); go(s, r); v.wear = 0.9999; quiet(s, 14); expect(doing(s, v)).toBe('Broken down'); expect(mendCost(v)).toBeGreaterThan(100); expect(tow(s, v).ok).toBe(true); quiet(s, 1); expect(doing(s, v)).not.toBe('Broken down');
    const g = garage(s); s.state.people[g.owner].rel = 5; v.wear = 0.6; r.every = 48; editStops(s, r, q => { q.splice(0, 9, { at: g.lot, orders: [order('repair')] }); }); quiet(s, 16); expect(v.wear).toBeLessThan(0.05);
  });
  it('lose what they carry when the police stop them, and stolen ones are taken', () => {
    let lost = 0; for (let i = 0; i < 12; i++) { const { s, v, r, home } = yard(20 + i), b = buyer(s); home.store.weed = 60; addStop(s, r, home.lot); addStop(s, r, b.lot); go(s, r); for (let k = 0; k < 96; k++) { s.state.heat.fill(100); s.advance(0.5); if (s.feed.some(f => f.text.includes('pulled over'))) { lost++; expect(load(v)).toBe(0); break; } } } expect(lost).toBeGreaterThan(6);
    let gone = 0; for (let i = 0; i < 8; i++) { const { s, v, r, home } = yard(40 + i); v.hot = v.stolen = true; home.store.weed = 60; addStop(s, r, home.lot); addStop(s, r, buyer(s).lot); go(s, r); for (let k = 0; k < 96; k++) { s.state.heat.fill(100); s.advance(0.5); } if (!haul(s).vans.length) gone++; } expect(gone).toBeGreaterThan(4);
  });
  it('are not a way to get rich by stealing them', () => {
    const s = new Sim(4), g = garage(s, 'chop') ?? garage(s); s.state.dirty = 1000; expect(keepStolen(s, { kind: 'truck', color: 1, damage: 0, x: 0, z: 0, yaw: 0 }).ok).toBe(true); const v = haul(s).vans[0]; respray(s, v); expect(v.hot).toBe(false); expect(sellPrice(s, g, v)).toBeLessThanOrEqual(ROUTES.stolenCap);
    v.cargo.weed = 1; expect(sellVan(s, g, v).ok).toBe(false); v.cargo.weed = 0; expect(sellVan(s, g, v).ok).toBe(true); expect(haul(s).vans).toHaveLength(0); expect(keepStolen(s, { kind: 'police', color: 1, damage: 0, x: 0, z: 0, yaw: 0 }).ok).toBe(false);
  });
  it('help a runner carry more', () => {
    const sold = (car: boolean) => { const { s, p, home } = yard(); p.crew = 'runner'; if (!car) haul(s).vans = []; home.store.weed = RACKS; const b = buyer(s); b.demand.weed = 60; s.state.hour = HOURS[s.kind(b)][0]; quiet(s, 5); return RACKS - home.store.weed; }; expect(sold(true)).toBeGreaterThan(sold(false) * 1.2);
  });
});

describe('vans in the street', () => {
  const setUp = () => {
    const g = street(5), s = g.sim, home = s.home(), p = s.state.people.find(q => q.job === 'street')!; p.crew = 'idle'; p.post = home.lot; s.state.dirty = 5000; const at = pointOf(s, home.lot);
    haul(s).vans.push({ id: haul(s).next++, kind: 'van', color: 0, wear: 0, driver: p.id, ...at, yaw: 0, stolen: false, hot: false, cargo: { weed: 30 }, cash: 0, run: null }); const r = newRoute(s); r.driver = p.id; addStop(s, r, home.lot); const b = buyer(s); addStop(s, r, b.lot); return { g, s, r, b, v: haul(s).vans[0] };
  };
  const step = (g: Game, seconds: number, each?: () => void) => { for (let i = 0; i < seconds * 30; i++) { g.sim.tick(1 / 30); g.traffic.update(1 / 30); routesPlay.step!(g, 1 / 30); each?.(); } };
  it('stay on the road, clear of the buildings, and end up parked', () => {
    const { g, s, r, v } = setUp(); g.traffic.cars = g.traffic.cars.filter(c => c.mode === 'parked'); step(g, 0.1); const c = carOf(g, v)!; expect(c.mode).toBe('parked'); expect(startRoute(s, r).ok).toBe(true); let far = 0, inside = 0, top = 0, was = { x: c.x, z: c.z }, first = 0;
    step(g, 90, () => { if (first++ > 60) { top = Math.max(top, Math.hypot(c.x - was.x, c.z - was.z) * 30); far = Math.max(far, Math.hypot(c.x - v.x, c.z - v.z)); } was = { x: c.x, z: c.z }; if (s.city.lots.some(l => !l.slant && c.x > l.x0 && c.x < l.x1 && c.z > l.z0 && c.z < l.z1)) inside++; });
    expect(inside).toBe(0); expect(far).toBeLessThan(9); expect(top).toBeLessThan(16); expect(r.total).toBeGreaterThan(0);
    stopRoute(s, r); step(g, 90); expect(v.run).toBe(null); expect(c.mode).toBe('parked'); expect(g.traffic.cars.filter(o => o !== c && o.mode === 'parked' && Math.hypot(o.x - c.x, o.z - c.z) < 3)).toHaveLength(0);
  });
  it('wait for somebody in the road, but not for ever', () => {
    const { g, s, r, v } = setUp(); g.traffic.cars = []; startRoute(s, r); step(g, 3); const c = carOf(g, v)!; const stand = () => Object.assign(g.player, { x: c.x - Math.sin(c.yaw) * 4, z: c.z - Math.cos(c.yaw) * 4 }); stand(); const at = { x: v.x, z: v.z }; step(g, 4, stand); expect(Math.hypot(v.x - at.x, v.z - at.z)).toBeLessThan(1); step(g, 5, stand); expect(Math.hypot(v.x - at.x, v.z - at.z)).toBeGreaterThan(5);
  });
  it('can be loaded by hand, driven, and lose their car when sold', () => {
    const { g, s, v } = setUp(); step(g, 0.1); const c = carOf(g, v)!; Object.assign(g.player, { x: c.x + Math.sin(c.yaw) * 3.2, y: 0, z: c.z + Math.cos(c.yaw) * 3.2 }); s.state.hand = { item: 'sugar', furn: null, n: 12 }; const put = g.targets().find(t => t.label.startsWith('Put it in the van'))!; put.act(); expect(v.cargo.sugar).toBe(12); expect(s.state.hand).toBe(null);
    Object.assign(g.player, { x: c.x + Math.cos(c.yaw) * 1.8, z: c.z - Math.sin(c.yaw) * 1.8 }); const drive = g.targets().find(t => t.label === 'Drive')!; expect(drive).toBeDefined(); drive.act(); expect(g.driving).toBe(c); step(g, 0.1); expect(v.taken).toBe(true); c.x += 3; c.damage = 0.4; step(g, 0.1); expect(v.x).toBeCloseTo(c.x); expect(v.wear).toBeCloseTo(0.4);
    leaveCar(g); step(g, 2); v.cargo = {}; sellVan(s, s.state.biz.find(q => s.kind(q) === 'garage')!, v); step(g, 0.1); expect(g.traffic.cars).not.toContain(c);
  });
  it('cost less once the levy goes, and keep goods that a law has made legal', () => {
    const { s } = yard(), garage = s.state.biz.find(b => s.kind(b) === 'garage')!, was = forecourt(s, garage).map(o => o.cost); s.state.x.laws.repealed.levy = 1; forecourt(s, garage).forEach((o, i) => expect(Math.abs(o.cost - was[i] * 0.75)).toBeLessThanOrEqual(5));
    const lost = (legal: boolean) => { let n = 0; for (let i = 0; i < 8; i++) { const { s, r, home } = yard(20 + i), b = buyer(s); if (legal) s.state.x.laws.passed.weed = 1; home.store.weed = 60; addStop(s, r, home.lot); addStop(s, r, b.lot); go(s, r); for (let k = 0; k < 96; k++) { s.state.heat.fill(100); s.advance(0.5); } if (s.feed.some(f => /The police took \d+ goods/.test(f.text))) n++; } return n; };
    expect(lost(false)).toBeGreaterThan(2); expect(lost(true)).toBe(0);
  });
  it('collect protection envelopes for the player', () => {
    const { s, v, r, home } = yard(), front = buyer(s); front.faction = 0; front.status = 'front'; s.state.x.fronts.fronts[front.lot] = { grown: [], most: 2, next: -1, left: 0, red: 0 }; s.state.x.fronts.tills[front.lot] = 120;
    expect(ordersAt(s, front.lot)).toContain('collect'); r.every = 48; r.float = 0; addStop(s, r, home.lot, [order('settle')]); addStop(s, r, front.lot, [order('collect')]); const cash = s.state.dirty; go(s, r); s.state.hour = 8;
    for (let i = 0; i < 100 && !r.stops[1].last; i++) { s.state.heat.fill(0); s.advance(0.1); } expect(r.stops[1].last).toContain('Picked up $'); expect(v.cash).toBeGreaterThanOrEqual(120); expect(s.state.x.fronts.tills[front.lot] ?? 0).toBeLessThan(1); expect(s.state.dirty).toBeLessThanOrEqual(cash);
  });
});

describe('drivers and the landings', () => {
  it('wait for a driver in jail, and never start with one', () => {
    const { s, p, v, r, home } = yard(), b = buyer(s); addStop(s, r, home.lot); addStop(s, r, b.lot); go(s, r); quiet(s, 0.1); arrest(s, p); expect(away(s, p)).toBeTruthy();
    const at = [v.x, v.z]; for (let i = 0; i < 8; i++) s.advance(0.1); expect([v.x, v.z]).toEqual(at); expect(doing(s, v)).toContain(p.first);
    stopRoute(s, r); expect(startRoute(s, r).text).toContain("can't drive");
  });
  it('fetch what has landed, but leave crates that are watched', () => {
    for (const via of ['rail', 'sea'] as const) for (const watched of [false, true]) {
      const { s, v, r, home } = yard(), slot = landingOf(s.city, via).slots[0]; s.state.x.smuggling.open[via] = true; s.state.hour = 9; const id = s.state.nextId++;
      s.state.crates.push({ id, item: 'hooch', furn: null, n: 6, x: slot.x, y: slot.y + 0.05, z: slot.z });
      s.state.x.smuggling.ships.push({ via, item: 'hooch', n: 6, to: -1, crates: [id], watched, until: s.now() + 99 } as never);
      r.every = 200; addStop(s, r, home.lot, []); addStop(s, r, via, []); go(s, r); quiet(s, 8);
      expect(r.stops[1].last, via).toContain(watched ? 'watching' : 'Picked up 6'); expect(v.cargo.hooch ?? 0).toBe(watched ? 0 : 6); expect(s.state.crates.some(c => c.id === id)).toBe(watched);
    }
  });
  it('sell exports from the van at the station', () => {
    const { s, v, r, home } = yard(); s.state.x.smuggling.open.rail = true; while (seasonOf(s.state.day).season !== 'exports') s.state.day++; s.state.hour = 9; const o = exports(s)[0], left = o.left; v.cargo[o.item] = 3;
    r.every = 200; addStop(s, r, home.lot, []); addStop(s, r, 'rail', []); go(s, r); quiet(s, 6); expect(r.stops[1].last).toContain('Sold goods'); expect(v.cargo[o.item]).toBeLessThan(3); expect(v.cash).toBeGreaterThan(0); expect(exports(s).find(e => e.item === o.item)?.left ?? 0).toBeLessThan(left);
  });
});

describe('the driver at a stop', () => {
  const run = (seed: number, shop: boolean) => {
    const g = street(seed), s = g.sim, home = s.home(), p = s.state.people.find(q => q.job === 'street')!; p.crew = 'runner'; p.post = home.lot; s.state.dirty = 5000; home.store.weed = 30;
    s.state.furn.push({ id: s.state.nextId++, kind: 'shelf', lot: home.lot, u: 1, v: 1, rot: 0, load: {}, left: 0, done: 0 });
    const v: Van = { id: haul(s).next++, kind: 'van', color: 0, wear: 0, driver: p.id, ...pointOf(s, home.lot), yaw: 0, stolen: false, hot: false, cargo: {}, cash: 0, run: null }; haul(s).vans.push(v);
    const r = newRoute(s); r.driver = p.id; r.every = 200; addStop(s, r, home.lot); const b = buyer(s); addStop(s, r, b.lot);
    const at = pointOf(s, shop ? b.lot : home.lot); put(g, at.x, 0.15, at.z); g.traffic.cars = [];
    return { g, s, p, v, r, b };
  };
  it('gets out, walks to each stop and back, and the van waits', () => {
    for (const shop of [false, true]) {
      const { g, s, p, v, r } = run(5, shop); go(s, r);
      const figures = () => g.crowd.list.filter(a => a.person === p);
      let most = 0, outings = 0, was = 0, long = 0, stretch = 0, moved = 0, last = { x: v.x, z: v.z }, far = 0;
      const crates = new Set<string>();
      for (let i = 0; i < 30 * 120; i++) {
        s.state.heat.fill(0); s.tick(1 / 30); g.interiors.update(g.player); g.crowd.update(1 / 30); doorStep(g, 1 / 30); g.traffic.update(1 / 30); routesPlay.step!(g, 1 / 30); postsPlay.step!(g, 1 / 30); seatCrew(g, true);
        const n = figures().length; const held = figures()[0]?.carries; if (held) crates.add(held); most = Math.max(most, n); if (n && !was) outings++; was = n; stretch = n ? stretch + 1 / 30 : 0; long = Math.max(long, stretch);
        if (n) { const a = figures()[0]; far = Math.max(far, Math.hypot(a.x - v.x, a.z - v.z)); if (v.run) moved += Math.hypot(v.x - last.x, v.z - last.z); }
        last = { x: v.x, z: v.z };
      }
      expect(most).toBe(1); expect(outings).toBeGreaterThan(0); expect(far).toBeGreaterThan(3); expect(long).toBeLessThan(25); // nobody gets stuck on the way
      expect(moved).toBeLessThan(0.5); expect(r.stops[1].last).toContain('Sold');
      expect([...crates]).toContain('weed'); // in their arms on the way
    }
  });
});
