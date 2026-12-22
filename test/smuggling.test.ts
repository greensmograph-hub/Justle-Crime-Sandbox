import { describe, expect, it } from 'vitest';
import { dist2 } from '../src/core/rng';
import { armoryClock, smugglingPlay, startVisit } from '../src/game/smuggling';
import { boatAt, boatPath } from '../src/render/smuggling';
import { hasWeapon } from '../src/sim/arms';
import { BIZ, ITEMS, SMUGGLING, type Item } from '../src/sim/data';
import { Sim, type State } from '../src/sim/sim';
import { ARMORY, armoryShut, cargo, coming, contact, depots, exports, have, imports, loot, openUp, payPatrol, racks, risk, runs, seasonOf, sendFor, sendOut, stationCrew, steps, swap, workplace } from '../src/sim/smuggling';
import { VIAS, landingOf, onPlatform, pierOf, stationOf, type Via } from '../src/world/landings';
import { pass, put, street } from './street';

const SEEDS = Array.from({ length: 25 }, (_, i) => i * 7919 + 1);
const day = (s: Sim, season: string) => { while (seasonOf(s.state.day).season !== season) s.state.day++; };
/** A city where both ways in are open and there is money to spend. */
function open(seed: number, season = 'imports') { const s = new Sim(seed); s.state.dirty = 50000; day(s, season); for (const v of VIAS) { s.state.x.smuggling.open[v] = true; contact(s, v).rel = 10; } return s; }
/** Whether the police turn up, decided in advance. */
const luck = (s: Sim, caught: boolean) => { s.rng.chance = () => caught; };
const crates = (s: Sim, item: Item) => s.state.crates.filter(c => c.item === item).reduce((n, c) => n + c.n, 0);

describe('the station and the docks', () => {
  it('has room for contacts and crates in every city', () => {
    for (const seed of SEEDS) {
      const { city } = new Sim(seed), st = stationOf(city), pier = pierOf(city);
      for (const q of [st.top, ...st.slots, ...st.lockers]) expect(onPlatform(city, q), `${seed}`).toBe(true);
      expect(onPlatform(city, st.foot)).toBe(false);
      for (const q of pier.slots) expect(q.x > pier.zone.x0 && q.x < pier.zone.x1 && q.z > pier.zone.z0 && q.z < pier.zone.z1).toBe(true);
    }
  });
  it('adds the same two people to new games and old saves, once', () => {
    for (const seed of SEEDS.slice(0, 8)) {
      const s = new Sim(seed), old = JSON.parse(JSON.stringify(s.snapshot())) as State, n = s.state.people.length;
      expect(new Sim(JSON.parse(JSON.stringify(old))).state.people.length).toBe(n);
      const who = VIAS.map(v => contact(s, v)); for (const p of who) { old.people = old.people.filter(q => q.id !== p.id); for (const q of old.people) q.links = q.links.filter(l => l.id !== p.id); } delete (old.x as Partial<State['x']>).smuggling;
      const t = new Sim(old); expect(t.state.people.length).toBe(n); expect(VIAS.map(v => contact(t, v).last)).toEqual(who.map(p => p.last));
      for (const v of VIAS) { expect(runs(t, contact(t, v))).toBe(v); expect(contact(t, v).links.length).toBeGreaterThan(1); expect(workplace(t, contact(t, v))).toMatch(/station|docks/); }
      t.advance(24 * 6);
    }
  });
  it('goes through three seasons, over and over', () => {
    const seen = Array.from({ length: 24 }, (_, i) => seasonOf(i + 1)); expect(seen[0]).toEqual({ season: 'exports', left: 4, next: 'guns' }); expect(seen[4].season).toBe('guns'); expect(seen[8].season).toBe('imports'); expect(seen[12]).toEqual(seen[0]);
  });
  it('wants trust, a paid officer and money, in that order', () => {
    const s = new Sim(3), p = contact(s, 'rail'); s.state.dirty = 5000;
    expect(openUp(s, 'rail').ok).toBe(false); p.rel = 10; expect(openUp(s, 'rail').text).toContain('precinct');
    s.state.bribedUntil.fill(s.now() + 50); const cash = s.state.dirty; expect(openUp(s, 'rail').ok).toBe(true); expect(s.state.dirty).toBe(cash - SMUGGLING.entry); expect(openUp(s, 'rail').ok).toBe(false); expect(steps(s, 'rail').every(q => q.done)).toBe(true);
  });
});

describe('imports and exports', () => {
  it('lands crates that wait, and clears away what nobody fetches', () => {
    for (const via of VIAS) {
      const s = open(5); s.state.x.smuggling.swaps = 1; luck(s, false); const o = imports(s, via)[0], had = s.state.dirty;
      expect(sendFor(s, via, o.item).ok).toBe(true); expect(s.state.dirty).toBe(had - o.cost); expect(sendFor(s, via, o.item).ok).toBe(false);
      s.advance(SMUGGLING.hours[via] + 0.5); const h = coming(s, via)!; expect(crates(s, o.item)).toBe(o.n); expect(h.watched).toBe(false);
      const q = landingOf(s.city, via).zone; for (const c of s.state.crates.filter(c => h.crates.includes(c.id))) expect(c.x > q.x0 && c.x < q.x1 && c.z > q.z0 && c.z < q.z1).toBe(true);
      const id = h.crates[0]; expect(s.pickUp(id).ok).toBe(true); s.advance(SMUGGLING.waits + 0.5);
      expect(coming(s, via)).toBeUndefined(); expect(crates(s, o.item)).toBe(0); expect(s.state.hand?.item).toBe(o.item);
    }
  });
  it('sends a driver to a place with a rack, unless the police stop the driver', () => {
    for (const caught of [false, true]) {
      const s = open(6), lot = s.city.home; s.state.furn.push({ id: s.state.nextId++, kind: 'shelf', lot, u: 1, v: 1, rot: 0, load: {}, left: 0, done: 0 }); expect(depots(s).map(b => b.lot)).toContain(lot);
      luck(s, caught); const o = imports(s, 'rail')[0], had = s.state.dirty, before = s.bizAt(lot)!.store[o.item], heat = Math.max(...s.state.heat); sendFor(s, 'rail', o.item, lot); expect(s.state.dirty).toBe(had - o.cost - SMUGGLING.driver);
      s.advance(SMUGGLING.hours.rail + 0.5); expect(coming(s, 'rail')).toBeUndefined();
      expect(s.bizAt(lot)!.store[o.item] - before + crates(s, o.item)).toBe(caught ? 0 : o.n); if (caught) expect(Math.max(...s.state.heat)).toBeGreaterThan(heat);
    }
  });
  it('trades plain goods up at the docks, which opens the way to foreign goods', () => {
    const s = open(7), w = SMUGGLING.swaps[0]; expect(imports(s, 'sea')).toEqual([]); expect(swap(s, 0, { car: false }).ok).toBe(false);
    s.state.trunk = [{ item: w.give, furn: null, n: w.n + 3 }]; s.spend(w.give, s.carrying(w.give)); expect(have(s, w.give, { car: false })).toBe(0); expect(swap(s, 0, { car: true }).ok).toBe(true);
    expect(s.state.trunk[0].n).toBe(3); expect(coming(s, 'sea')!.item).toBe(w.get); expect(imports(s, 'sea')[0].item).toBe(cargo(s.state.day));
    for (const q of SMUGGLING.swaps) expect(q.m * ITEMS[q.get].price - q.n * ITEMS[q.give].price - SMUGGLING.swapCost, q.get).toBeGreaterThan(100);
  });
  it('buys a few kinds in the export season, up to a limit each day', () => {
    const s = open(8, 'exports'), list = exports(s); expect(list.length).toBe(SMUGGLING.exports.kinds); const o = list[0]; s.state.trunk = [{ item: o.item, furn: null, n: o.left + 5 }];
    const had = s.state.dirty; expect(sendOut(s, o.item, { car: true }).ok).toBe(true); expect(s.state.dirty).toBe(had + o.left * o.price); expect(exports(s)[0].left).toBe(0); expect(sendOut(s, o.item, { car: true }).ok).toBe(false);
    s.state.day += SMUGGLING.season; expect(exports(s)).toEqual([]);
  });
  it('is riskier with heat and cheaper to risk with a paid officer', () => {
    const s = open(9), calm = risk(s, 'sea'); s.state.heat.fill(80); const hot = risk(s, 'sea'); expect(hot).toBeGreaterThan(calm * 2); s.state.bribedUntil.fill(s.now() + 9); expect(risk(s, 'sea')).toBeLessThan(hot / 2);
  });
  it('makes room for one more in the crew while the station is in your turf', () => {
    const s = open(10), before = s.crewCap(); expect(stationCrew(s)).toBe(0); s.control = () => 0 as never; expect(stationCrew(s)).toBe(1); expect(before).toBeGreaterThanOrEqual(0);
  });
  it('brings in nothing that no shop would buy', () => {
    const sold = new Set(Object.values(BIZ).flatMap(b => Object.keys(b.buys))); for (const k of [...SMUGGLING.imports.rail, ...SMUGGLING.imports.sea, 'guns', ...SMUGGLING.swaps.map(w => w.get)]) expect(sold.has(k), k).toBe(true);
  });
});

describe('the police lockers', () => {
  it('open once a day in gun season, for money', () => {
    const s = open(11, 'imports'); expect(armoryShut(s)).toContain('gun season'); day(s, 'guns'); const had = s.state.dirty; expect(payPatrol(s).ok).toBe(true); expect(s.state.dirty).toBe(had - SMUGGLING.armory.cost); expect(payPatrol(s).ok).toBe(false); s.state.day++; expect(armoryShut(s)).toBe('');
  });
  it('hold guns you do not have, then cases to sell on', () => {
    const s = open(12, 'guns'), at = { x: 0, y: 0, z: 0 }; expect(racks(s).filter(r => 'gun' in r).length).toBe(3);
    for (const gun of ARMORY) { expect(loot(s, { gun }, at).ok).toBe(true); expect(hasWeapon(s, gun)).toBe(true); }
    const left = racks(s); expect(left.some(r => 'gun' in r)).toBe(false); expect(left.length).toBe(5); loot(s, left[0], at); expect(s.carrying('guns') + crates(s, 'guns')).toBe(SMUGGLING.armory.guns);
  });
  it('can be reached by the stairs, and the patrol comes back', () => {
    const g = street(13), s = g.sim, st = stationOf(g.city), use = (label: string) => { const t = g.targets().find(q => q.label.includes(label)); expect(t, label).toBeTruthy(); t!.act(); };
    put(g, st.foot.x, st.foot.y, st.foot.z); use('locked'); expect(onPlatform(g.city, g.player)).toBe(false);
    s.state.x.smuggling.open.rail = true; use('Climb'); expect(onPlatform(g.city, g.player)).toBe(true); expect(g.walls.top(g.player.x, g.player.z, g.player.y + 0.3, 0)).toBeCloseTo(st.y, 2);
    const q = st.lockers[0]; Object.assign(g.player, { x: q.x, z: q.z }); use('Locked'); startVisit(g); const n = s.state.weapons.ammo; g.player.x = st.lockers[3].x; g.player.z = st.lockers[3].z; g.targets().filter(t => t.label.startsWith('Take 24 rounds'))[0].act(); expect(s.state.weapons.ammo).toBe(n + 24); expect(armoryClock(g)).toBe(SMUGGLING.armory.time - SMUGGLING.armory.each);
    for (let i = 0; i < 41 * 10; i++) smugglingPlay.step!(g, 0.1); expect(armoryClock(g)).toBeNull(); expect(g.wanted).toBe(2); expect(g.crowd.list.filter(a => a.kind === 'cop' && onPlatform(g.city, a)).length).toBe(2);
  });
});

describe('officers and the platform', () => {
  it('come up the stairs after the player, and go back down', () => {
    for (const seed of [14, 15, 16]) {
      const g = street(seed), st = stationOf(g.city); put(g, st.slots[2].x, st.y, st.slots[2].z); const a = g.crowd.make('cop', st.foot.x + 2, st.foot.z + 2, null); g.walls.resolve(a, 0.35, 0.15);
      g.setWanted(2); let up = 1e9; for (let i = 0; i < 30 * 25 && up > 1e8; i++) { g.crowd.tip(); g.wanted = 2; pass(g); if (onPlatform(g.city, a)) up = i; } expect(up, `up in ${seed}`).toBeLessThan(1e8);
      put(g, st.foot.x, st.foot.y, st.foot.z); g.crowd.list = [a]; g.player.x += 60; g.wanted = 0; for (let i = 0; i < 30 * 40 && onPlatform(g.city, a); i++) pass(g); expect(onPlatform(g.city, a), `down in ${seed}`).toBe(false);
    }
  });
  it('wait beside crates they were told about, and give chase if they see them taken', () => {
    for (const via of VIAS as Via[]) {
      const g = street(17), s = g.sim; Object.assign(s.state, { dirty: 9000 }); s.state.x.smuggling.open[via] = true; contact(s, via).rel = 10; day(s, 'imports'); s.state.x.smuggling.swaps = 1; luck(s, true);
      const o = imports(s, via)[0]; sendFor(s, via, o.item); s.advance(SMUGGLING.hours[via] + 0.5); const h = coming(s, via)!, q = landingOf(g.city, via).slots[1]; expect(h.watched).toBe(true);
      put(g, q.x, q.y, q.z); smugglingPlay.step!(g, 0.1); const men = g.crowd.list.filter(a => a.kind === 'cop'); expect(men.length).toBe(2); expect(g.wanted).toBe(0);
      expect(men.every(a => dist2(a.x, a.z, q.x, q.z) < 64)).toBe(true); expect(s.pickUp(h.crates[0]).ok).toBe(true); for (const a of men) a.yaw = Math.atan2(-(g.player.x - a.x), -(g.player.z - a.z)); smugglingPlay.step!(g, 0.1); expect(g.wanted).toBe(2);
    }
  });
  it('leave once they have been paid', () => {
    const g = street(18), s = g.sim; s.state.dirty = 9000; s.state.x.smuggling.open.rail = true; contact(s, 'rail').rel = 10; day(s, 'imports'); luck(s, true); sendFor(s, 'rail', imports(s, 'rail')[0].item); s.advance(6.5);
    const q = stationOf(g.city).top; put(g, q.x, q.y, q.z); smugglingPlay.step!(g, 0.1); s.state.bribedUntil.fill(s.now() + 20); smugglingPlay.step!(g, 0.1); expect(coming(s, 'rail')!.watched).toBe(false); expect(g.crowd.list.filter(a => a.kind === 'cop').every(a => a.back)).toBe(true);
  });
  it('find both contacts at work', () => {
    const g = street(19); for (const via of VIAS) { const q = landingOf(g.city, via).contact; put(g, q.x + 1.2, q.y, q.z + 1.2); smugglingPlay.step!(g, 1); const a = g.crowd.list.find(o => o.person === contact(g.sim, via))!; expect(a, via).toBeTruthy(); expect(g.walls.resolve({ x: a.x, z: a.z }, 0.3, q.y), `${via} stands free`).toBeFalsy(); }
  });
});

describe('the boat', () => {
  it('is at the pier when the goods land, and gone afterwards', () => {
    const s = open(20); s.state.x.smuggling.swaps = 1; luck(s, false); expect(boatAt(s)).toBeNull(); sendFor(s, 'sea', cargo(s.state.day)); expect(boatAt(s)).toBeNull();
    s.advance(SMUGGLING.hours.sea - 0.5); expect(boatAt(s)!).toBeLessThan(1); s.advance(0.8); expect(boatAt(s)).toBe(1); s.advance(3); expect(boatAt(s)!).toBeGreaterThan(1); s.advance(3); expect(boatAt(s)).toBeNull();
  });
  it('moves smoothly and never through the pier', () => {
    let was = boatPath(0, 30); for (let t = 0.002; t <= 2; t += 0.002) { const b = boatPath(t, 30); expect(b.q).toBeGreaterThanOrEqual(32.5); const step = Math.hypot(b.u - was.u, b.q - was.q); expect(step).toBeLessThan(1); if (step > 0.02) expect(((b.u - was.u) * b.du + (b.q - was.q) * b.dq) / step).toBeGreaterThan(0.95); was = b; }
  });
});
