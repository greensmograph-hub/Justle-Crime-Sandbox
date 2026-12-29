import { outOfTown } from '../src/world/country';
import { describe, expect, it } from 'vitest';
import type { Game, Input } from '../src/game/game';
import { enterCar } from '../src/game/drive';
import { drive, laneAt, lengthOf, pointOn, yawOf } from '../src/game/lanes';
import { cabFor, cancelTaxi, doorOf, getIn, holdUp, passing, payUp, quote, rideKeys, runOff, setOff, skip, stopHere, wave } from '../src/game/taxi';
import { add, board } from '../src/sim/dolly';
import { ITEM_KEYS } from '../src/sim/data';
import { SHOWROOM } from '../src/sim/needs';
import { Sim } from '../src/sim/sim';
import { TAXI, agree, callTaxi, driverOf, fareFor, glance, goodTip, hoursFor, meter, onDuty, outNow, refusal, settle, shaken, taxis, wary } from '../src/sim/taxi';
import { ROAD_HALF, generateCity, groundHeight, lotPoint } from '../src/world/city';
import { put, street } from './street';

const still: Input = { x: 0, z: 0, run: false, jump: false, brake: false, up: 0, crouch: false };
const run = (g: Game, seconds: number, until: () => boolean = () => false) => { let t = 0; while (t < seconds && !until()) { g.update(1 / 30, still); t += 1 / 30; } return t; };
const reload = (s: Sim) => new Sim(JSON.parse(JSON.stringify(s.snapshot())));
function outside(seed = 3) { const g = street(seed), q = lotPoint(g.city.lots[g.city.home], -1.4); put(g, q.x, 0.15, q.z); return g; }
/** In the back of a taxi that was called to the player's door. */
function seated(seed = 3) { const g = outside(seed); callTaxi(g.sim, g.player); run(g, 90, () => !!cabFor(g)?.here); getIn(g, cabFor(g)!.car); return g; }
const shops = (g: Game) => { const p = { x: g.player.x, z: g.player.z }, far = (l: { x0: number; z0: number }) => Math.hypot(l.x0 - p.x, l.z0 - p.z); return g.city.lots.filter(l => l.biz && !l.slant && !outOfTown(g.city, l.x0)).sort((a, b) => far(a) - far(b)); };
const to = (g: Game, l: ReturnType<typeof shops>[number]) => ({ ...doorOf(l), label: g.sim.lotName(l.id) });

describe('fares and drivers', () => {
  it('starts low, grows with the way, and costs more late at night', () => {
    expect(fareFor(0, false)).toBe(TAXI.start); expect(fareFor(500, false)).toBeGreaterThan(fareFor(250, false)); expect(fareFor(500, true)).toBeGreaterThan(fareFor(500, false));
    // Affordable on the first day, and a car is still worth saving for.
    const s = new Sim(3), across = fareFor(520, false); expect(across).toBeLessThan(s.state.dirty / 6);
    const car = Math.min(...SHOWROOM.filter(r => r.kind !== 'roadster').map(r => r.cost)); expect(car / across).toBeGreaterThan(60);
  });
  it('has fewer taxis late, and none of the ones who were robbed', () => {
    const s = new Sim(3); s.state.hour = 13; const day = outNow(s, s.city), who = onDuty(s).length; s.state.hour = 2; expect(outNow(s, s.city)).toBeLessThan(day); expect(onDuty(s).length).toBeLessThan(who);
    s.state.hour = 13; shaken(s, 1, 'test'); expect(onDuty(s)).not.toContain(1); expect(driverOf(s, 1)!.rel).toBeLessThan(0); s.advance(TAXI.home + 0.1); s.state.hour = 13; expect(onDuty(s)).toContain(1); expect(wary(s, 1)).toBe(true);
  });
  it('always answers a call, even with every driver at home', () => {
    const s = new Sim(3); for (let i = 0; i < TAXI.drivers; i++) shaken(s, i, 'test'); expect(outNow(s, s.city)).toBe(0); expect(callTaxi(s, { x: 0, z: 0 }).ok).toBe(true); expect(taxis(s).call!.driver).toBe(-1); expect(callTaxi(s, { x: 0, z: 0 }).ok).toBe(false);
  });
  it('takes pockets, but no crates, loaded hand trucks or wanted people', () => {
    const s = new Sim(3); s.state.hand = null; s.state.bag.weed = 5; expect(refusal(s, false)).toBe(''); expect(refusal(s, true)).toMatch(/police/);
    s.state.hand = { item: 'soil', furn: null, n: 4 }; expect(refusal(s, false)).toMatch(/fit/); s.state.hand = null;
    const t = add(s, { x: 0, y: 0, z: 0 }); t.by = 'you'; expect(refusal(s, false)).toBe(''); board(s, t, { item: 'soil', furn: null, n: 1 }); expect(refusal(s, false)).toMatch(/hand truck/);
  });
  it('remembers what it saw, unless the tip is good', () => {
    const ride = (how: 'exact' | 'good') => { const s = new Sim(3); s.state.bag.weed = 20; s.state.dirty = 200; agree(s, 0, { x: 0, z: 0 }, 'There', 12); const t = taxis(s).trip!; t.saw = true; t.done = 1; const heat = s.state.heat[0], r = settle(s, how, 0); return { r, rel: driverOf(s, 0)!.rel, heat: s.state.heat[0] - heat, cash: s.state.dirty }; };
    const bad = ride('exact'), good = ride('good'); expect(bad.rel).toBeLessThan(0); expect(bad.heat).toBeGreaterThan(0); expect(bad.cash).toBe(188); expect(good.rel).toBeGreaterThan(0); expect(good.heat).toBe(0); expect(good.r.rings).toBeUndefined(); expect(good.cash).toBe(188 - goodTip(12));
    let seen = 0; const s = new Sim(3); s.state.bag.weed = 10; for (let i = 0; i < 200; i++) { s.rng.state = i * 977 + 1; taxis(s).trip = null; agree(s, 0, { x: 0, z: 0 }, 'There', 12); if (glance(s, taxis(s).trip!)) seen++; } expect(seen).toBeGreaterThan(20); expect(seen).toBeLessThan(140);
    const clean = new Sim(3); agree(clean, 0, { x: 0, z: 0 }, 'There', 12); expect(glance(clean, taxis(clean).trip!)).toBe(false);
  });
  it('loads old saves, and keeps a call and a ride', () => {
    const old = JSON.parse(JSON.stringify(new Sim(4).snapshot())); delete old.x.taxi; expect(taxis(new Sim(old)).drivers).toHaveLength(TAXI.drivers);
    const s = new Sim(3); callTaxi(s, { x: 1, z: 2 }); expect(taxis(reload(s)).call).toEqual(taxis(s).call); agree(s, 2, { x: 5, z: 6 }, 'There', 9); expect(taxis(reload(s)).trip).toEqual(taxis(s).trip);
  });
});

describe('the way there', () => {
  it('stops on the side of the door, keeps right, and never turns round in the road unless it must', () => {
    for (const seed of [3, 7920, 23758]) {
      const c = generateCity(seed), n = c.lots.length; let round = 0, all = 0;
      for (let i = 0; i < 60; i++) {
        const a = c.lots[(i * 37) % n], b = c.lots[(i * 91 + 13) % n]; if (a === b) continue; const s = laneAt(c, doorOf(a)), from = { ...pointOn(s), yaw: yawOf(s) }, door = doorOf(b), t = laneAt(c, door), way = drive(c, from, t), end = way.at(-1)!;
        // The curb by the door is nearer than the one across the road.
        const over = pointOn(t, t.along, -3.7); if (Math.hypot(door.x - pointOn(t).x, door.z - pointOn(t).z) < 12) expect(Math.hypot(door.x - end.x, door.z - end.z)).toBeLessThan(Math.hypot(door.x - over.x, door.z - over.z));
        for (const q of way) expect(groundHeight(c, q.x, q.z)).toBe(0);
        let yaw = from.yaw, p: { x: number; z: number } = from; for (const q of way) { if (Math.hypot(q.x - p.x, q.z - p.z) > 3) { const to = Math.atan2(-(q.x - p.x), -(q.z - p.z)); all++; if (Math.cos(to - yaw) < -0.5) round++; yaw = to; } p = q; }
        expect(lengthOf(from, way)).toBeLessThan(2500);
      }
      expect(round / all).toBeLessThan(0.03);
    }
    expect(ROAD_HALF).toBeGreaterThan(3.7);
  });
});

describe('a taxi in the street', () => {
  it('pulls over when it is waved down', () => {
    const g = outside(5), s = laneAt(g.city, g.player), c = g.traffic.addCab(0, 0, 0, 0); s.along = Math.max(7, s.along - 22); Object.assign(c, pointOn(s), { yaw: yawOf(s), speed: 8 }); c.cab!.held = false; g.traffic.rejoin(c); g.traffic.cars = g.traffic.cars.filter(o => o === c || o.mode !== 'traffic');
    expect(passing(g)).toBe(c); c.cab!.taken = true; expect(passing(g)).toBeNull(); c.cab!.taken = false; wave(g, c); expect(cabFor(g)!.car).toBe(c); run(g, 20, () => cabFor(g)!.here);
    expect(cabFor(g)!.here).toBe(true); expect(Math.hypot(c.x - g.player.x, c.z - g.player.z)).toBeLessThan(26); getIn(g, c); expect(g.riding).toBe(c);
  });
  it('comes when it is called, and drives trips all over town without getting stuck', () => {
    const g = seated(3); for (const k of ITEM_KEYS) g.sim.state.bag[k] = 0; g.sim.state.dirty = 5000; g.sim.options.day = 48000; // the clock nearly stands still, so that it stays day
    const list = shops(g), rows: string[] = []; expect(rideKeys(g).label).toBe('Get out');
    for (const k of [0.15, 0.95, 0.4, 0.99, 0.65]) {
      if (!g.riding) { callTaxi(g.sim, g.player); taxis(g.sim).call!.due = 0.0001 + g.sim.now(); run(g, 90, () => !!cabFor(g)?.here); getIn(g, cabFor(g)!.car); }
      const l = list[Math.floor((list.length - 1) * k)], q = quote(g, to(g, l)); if (q.metres < 40) continue; expect(setOff(g, to(g, l))).toBe(true);
      const t = run(g, 400, () => !!taxis(g.sim).trip!.there), end = doorOf(l); rows.push(`${Math.round(q.metres)} m by street, ${Math.round(q.long)} m driven: $${q.fare}, ${t.toFixed(0)} s, ${(q.long / t).toFixed(1)} m/s, walking ${(q.metres / 4).toFixed(0)} s`);
      expect(taxis(g.sim).trip!.there, l.name).toBe(true); expect(Math.hypot(g.player.x - end.x, g.player.z - end.z), rows.at(-1)).toBeLessThan(30); expect(meter(taxis(g.sim).trip!)).toBe(q.fare);
      const cash = g.sim.state.dirty; payUp(g, 'exact'); expect(cash - g.sim.state.dirty).toBe(q.fare); expect(g.riding).toBeNull(); expect(groundHeight(g.city, g.player.x, g.player.z)).toBeGreaterThan(0); run(g, 4);
    }
  });
  it('skips the ride, and the clock and everything due move on', () => {
    const g = seated(3), l = shops(g).at(-1)!, q = quote(g, to(g, l)); g.sim.state.dirty = 100; g.sim.state.orders.push({ furn: 'lamp', lot: g.city.home, eta: q.hours * 0.9 }); setOff(g, to(g, l)); const was = g.sim.now(), crates = g.sim.state.crates.length;
    skip(g); expect(g.sim.now() - was).toBeCloseTo(hoursFor(g.sim, quoteLong(q)), 0); expect(g.sim.state.crates.length).toBe(crates + 1); expect(taxis(g.sim).trip!.there).toBe(true); const d = doorOf(l); expect(Math.hypot(g.player.x - d.x, g.player.z - d.z)).toBeLessThan(30);
  });
  it('stops early for what the meter shows', () => {
    const g = seated(3), l = shops(g).at(-1)!, q = quote(g, to(g, l)); setOff(g, to(g, l)); run(g, 12); stopHere(g); run(g, 40, () => !!taxis(g.sim).trip!.there); expect(taxis(g.sim).trip!.there).toBe(true); const n = meter(taxis(g.sim).trip!); expect(n).toBeLessThan(q.fare); expect(n).toBeGreaterThanOrEqual(TAXI.start);
    const cash = g.sim.state.dirty; payUp(g, 'exact'); expect(cash - g.sim.state.dirty).toBe(n);
  });
  it('goes on from a save made during the ride', () => {
    const g = seated(3), l = shops(g).at(-1)!; setOff(g, to(g, l)); run(g, 8); const done = taxis(g.sim).trip!.done, s = new Sim(JSON.parse(JSON.stringify(g.snapshot())) as ConstructorParameters<typeof Sim>[0]), h = street(3, s); expect(done).toBeGreaterThan(0);
    run(h, 0.1); expect(h.riding).not.toBeNull(); expect(taxis(h.sim).trip!.done).toBeGreaterThanOrEqual(done * 0.95); run(h, 200, () => !!taxis(h.sim).trip?.there); const d = doorOf(l); expect(Math.hypot(h.player.x - d.x, h.player.z - d.z)).toBeLessThan(30);
    // Sitting in one that has not set off is saved as standing beside it.
    const w = seated(3); w.snapshot(); expect(Math.hypot(w.sim.state.at!.x - w.player.x, w.sim.state.at!.z - w.player.z)).toBeGreaterThan(1);
  });
  it('counts running off and robbery as crimes, and drivers stay home after', () => {
    const there = () => { const g = seated(3), l = shops(g)[20]; setOff(g, to(g, l)); skip(g); return g; };
    const a = there(), i = a.riding!.cab!.driver, cash = a.sim.state.dirty; runOff(a); expect(a.sim.state.dirty).toBe(cash); expect(a.riding).toBeNull(); expect(driverOf(a.sim, i)!.rel).toBeLessThan(0); expect(Math.max(...a.sim.state.heat)).toBeGreaterThan(0);
    const b = there(), j = b.riding!.cab!.driver, had = b.sim.state.dirty; holdUp(b); expect(b.sim.state.dirty).toBeGreaterThan(had); expect(onDuty(b.sim)).not.toContain(j);
    const d = outside(3); callTaxi(d.sim, d.player); run(d, 90, () => !!cabFor(d)?.here); const c = cabFor(d)!.car, k = c.cab!.driver; c.mode = 'traffic'; enterCar(d, c); expect(d.driving).toBe(c); expect(onDuty(d.sim)).not.toContain(k); expect(cabFor(d)).toBeNull();
  });
  it('puts the player out when the police want them, and lets go when they go down', () => {
    const g = seated(3); setOff(g, to(g, shops(g).at(-1)!)); run(g, 5); g.wanted = 1; g.unseen = -999; run(g, 40, () => !g.riding); expect(g.riding).toBeNull(); expect(taxis(g.sim).trip).toBeNull();
    const h = seated(3); setOff(h, to(h, shops(h).at(-1)!)); run(h, 5); h.hurtPlayer(500); expect(h.riding).toBeNull(); run(h, 4); expect(taxis(h.sim).trip).toBeNull();
  });
  it('keeps an empty hand truck in the trunk', () => {
    const g = outside(3), t = add(g.sim, g.player); callTaxi(g.sim, g.player); run(g, 90, () => !!cabFor(g)?.here); t.by = 'you'; getIn(g, cabFor(g)!.car); expect(g.riding).not.toBeNull(); setOff(g, to(g, shops(g)[25])); skip(g); payUp(g, 'exact'); expect(Math.hypot(t.x - g.player.x, t.z - g.player.z)).toBeLessThan(2); expect(t.y).toBeGreaterThanOrEqual(0);
  });
  it('recalibrates when a called taxi despawns and lets the player cancel an active cab', () => {
    const g = outside(3);
    callTaxi(g.sim, g.player);
    taxis(g.sim).call!.due = g.sim.now() + 0.0001;
    run(g, 2, () => !!cabFor(g));
    const first = cabFor(g)!.car;
    expect(first).toBeTruthy();

    // Simulate the cab despawning before arriving: dispatch automatically sends a replacement.
    g.traffic.cars = g.traffic.cars.filter(c => c !== first);
    run(g, 0.5);
    expect(cabFor(g)).not.toBeNull();
    expect(cabFor(g)!.car).not.toBe(first);

    // Cancelling an active incoming/waiting cab releases it cleanly.
    const msg = cancelTaxi(g);
    expect(msg).toMatch(/cancel/i);
    expect(cabFor(g)).toBeNull();
    expect(taxis(g.sim).call).toBeNull();
  });
});
const quoteLong = (q: { long: number }) => q.long;
