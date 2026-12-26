import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { CLEAN_TOOLS, DIRT, MAX_DECALS_PER_ROOM, buyTool, cleanFloor, cleanRate, cleanSpot, cleanersAt, cleaningPlace, dirt, dirtAt, dirtDust, dirtFootfall, dirtOf, dirtRates, dirtSpots, hasDirtPests, isDirtPlace, isInfested, setCleaner, setDirt, sprayHold, FULL, patchesOf, wipedOf } from '../src/sim/dirt';
import { pestsAt, sendPestControl, spray } from '../src/sim/pests';
import { openCorner } from '../src/sim/corners';
import { postLookout } from '../src/sim/pressure';
import { giveUp, rentUnit } from '../src/sim/lease';
import { learn } from '../src/sim/crew';
import { yieldOf } from '../src/sim/craft';
import { Sim, type Furn, type State } from '../src/sim/sim';
import { rundown } from '../src/world/rundown';
import { lotFrame, lotOf } from '../src/world/city';
import { mainRoom, placeY, planOf } from '../src/world/interior';
import { DirtView } from '../src/render/dirt';
import { DustView } from '../src/render/dust';
import { JuiceView } from '../src/render/juice';
import { press, takeOut, toolOut } from '../src/game/dirt';
import { CHECKS } from '../src/tour/checks';
import { setScene, tourSim } from '../src/tour/run';
import { put, street } from './street';

function ownShop(s: Sim) {
  const b = s.state.biz.find(x => x.faction === -1 && s.kind(x) === 'corner' && !s.lot(x).slant)!;
  s.signOver(b, 'owned');
  return b;
}

function addFurn(s: Sim, lot: number, kind: Furn['kind'], extra: Partial<Furn> = {}): Furn {
  const r = mainRoom(s.city, lot);
  const f: Furn = { id: s.state.nextId++, kind, lot, u: (r.u0 + r.u1) / 2, v: (r.v0 + r.v1) / 2, rot: 0, load: {}, left: 0, done: 0, ...extra };
  s.state.furn.push(f);
  return f;
}

/** Turns the player toward a spot on the floor. */
function face(g: ReturnType<typeof street>, x: number, z: number) {
  g.player.yaw = Math.atan2(g.player.x - x, g.player.z - z);
  g.player.pitch = -0.9;
}

function firstRentableUnit(s: Sim): number {
  for (const l of s.city.lots) {
    if (l.civic || l.mark || l.slant) continue;
    for (const u of planOf(s.city, l.id).units.values()) {
      if (u.kind === 'flat' || u.kind === 'studio' || u.kind === 'lockup') {
        s.state.bank = 20000;
        if (rentUnit(s, u.place).ok) return u.place;
      }
    }
  }
  throw new Error('no rentable unit found');
}

describe('dirt buildup and persistence', () => {
  it('starts clean, barely changes when empty and idle, and saves cleanly with old saves starting clean', () => {
    const s = new Sim(7);
    const home = s.city.home;
    // Empty out home completely so it is truly empty and idle.
    s.state.furn = [];
    s.state.crates = [];
    expect(dirtAt(s, home)).toBe(0);

    s.advance(72); // 3 full days empty & idle
    expect(dirtAt(s, home)).toBeGreaterThan(0);
    expect(dirtAt(s, home)).toBeLessThan(3);

    // Survives save & load
    setDirt(s, home, 47.5);
    const saved = JSON.parse(JSON.stringify(s.snapshot())) as State;
    const reloaded = new Sim(saved);
    expect(dirtAt(reloaded, home)).toBeCloseTo(47.5, 4);

    // Old save without `x.dirt` loads clean (0)
    const old = JSON.parse(JSON.stringify(s.snapshot())) as State;
    delete (old.x as unknown as Record<string, unknown>).dirt;
    const migrated = new Sim(old);
    expect(dirtAt(migrated, home)).toBe(0);
    expect(dirtOf(migrated).tool).toBeNull();
  });

  it('tracks rented units as well as owned places and clears on vacate', () => {
    const s = new Sim(3);
    const unit = firstRentableUnit(s);
    expect(isDirtPlace(s, unit)).toBe(true);
    expect(dirtAt(s, unit)).toBe(0);
    setDirt(s, unit, 55);
    expect(dirtAt(s, unit)).toBe(55);
    expect(giveUp(s, unit).ok).toBe(true);
    expect(dirtAt(s, unit)).toBe(0);
  });

  it('adds dirt from running machines, foot traffic, and waste at distinct rates', () => {
    const s = new Sim(11);
    const b = ownShop(s);
    s.state.hour = 12; // open hours for corner store
    s.state.furn = s.state.furn.filter(f => f.lot !== b.lot);

    const idleRates = dirtRates(s, s.city.home);
    const shopTrafficRates = dirtRates(s, b.lot);
    expect(shopTrafficRates.traffic).toBeGreaterThan(idleRates.traffic);
    expect(shopTrafficRates.traffic).toBeGreaterThan(DIRT.idle * 10);

    // Add a worker on shift
    const w = s.state.people.find(p => p.job === 'street' && !p.crew)!;
    s.assign(w, 'operator', b.lot);
    const withWorker = dirtRates(s, b.lot);
    expect(withWorker.traffic).toBeGreaterThan(shopTrafficRates.traffic);

    // Add running machines (messy planter vs regular printer)
    const printer = addFurn(s, b.lot, 'printer', { left: 3 });
    const withPrinter = dirtRates(s, b.lot);
    expect(withPrinter.machines).toBeCloseTo(DIRT.machine, 5);
    const planter = addFurn(s, b.lot, 'planter', { left: 20, crop: true, wet: 1 });
    const withPlanter = dirtRates(s, b.lot);
    expect(withPlanter.machines).toBeCloseTo(DIRT.machine + DIRT.messy, 5);
    expect(DIRT.messy).toBeGreaterThan(DIRT.machine);

    // Add waste: uncollected finished batch + moldy plant + loose crate
    printer.done = 2;
    planter.mold = true;
    const [cx, cz] = lotFrame(s.city.lots[b.lot]).at(planter.u, planter.v);
    s.state.crates.push({ id: s.state.nextId++, item: 'soil', furn: null, n: 2, x: cx, y: placeY(s.city, b.lot), z: cz });
    const withWaste = dirtRates(s, b.lot);
    expect(withWaste.waste).toBeCloseTo(2 * DIRT.uncollected + DIRT.mold + DIRT.crate, 5);
    expect(withWaste.waste).toBeGreaterThan(0.4);

    // Advancing 24h builds far more dirt in the busy shop than an empty idle place
    s.state.furn = s.state.furn.filter(f => f.lot !== s.city.home);
    s.state.crates = s.state.crates.filter(c => c.x === cx);
    s.advance(24);
    expect(dirtAt(s, b.lot)).toBeGreaterThan(dirtAt(s, s.city.home) * 10);
    expect(dirtAt(s, b.lot)).toBeLessThanOrEqual(100);
  });
  it('lets a new game finish its first weed harvest without pests, while real neglect still brings them', () => {
    // New game with a fresh 3-day home grow (plus a few extra days uncleaned): dirt stays below DIRT.pestAt and crop is untouched.
    for (const seed of [1, 7, 21]) {
      const s = new Sim(seed);
      const home = s.city.home;
      s.state.dirty = 5000;
      s.home().store.water = 50;
      const pot = s.state.furn.find(f => f.kind === 'planter' && f.lot === home)!;
      Object.assign(pot, { left: 72, crop: true, wet: 1, hurt: 0 });
      addFurn(s, home, 'pump');
      for (let d = 0; d < 3; d++) {
        s.advance(24);
        expect(dirtAt(s, home)).toBeLessThan(DIRT.pestAt);
        expect(pestsAt(s, home)).toBeNull();
      }
      s.advance(0.2);
      expect(pot.done).toBe(1);
      expect(pot.hurt ?? 0).toBe(0);
      expect(yieldOf(pot)).toEqual({ weed: 26 });

      // Even a couple more days without cleaning still costs nothing on a single home planter
      s.advance(48);
      expect(dirtAt(s, home)).toBeLessThan(DIRT.pestAt);
      expect(pestsAt(s, home)).toBeNull();
    }

    // Real neglect: an uncleaned multi-planter grow room crosses DIRT.pestAt and brings pests.
    const neglected = new Sim(21);
    const b = ownShop(neglected);
    neglected.state.dirty = 10000;
    b.store.water = 200;
    addFurn(neglected, b.lot, 'pump');
    addFurn(neglected, b.lot, 'fan');
    for (let i = 0; i < 4; i++) addFurn(neglected, b.lot, 'planter', { left: 200, crop: true, wet: 1 });
    neglected.advance(24 * 8);
    expect(dirtAt(neglected, b.lot)).toBeGreaterThanOrEqual(DIRT.pestAt);
    expect(pestsAt(neglected, b.lot)).not.toBeNull();
  });
});

describe('dirt and pests', () => {
  it('never gives pests to a clean place, latches them deterministically past threshold, keeps them if mopped, and only returns after spray if still dirty', () => {
    // 1. Clean places (below DIRT.pestAt) never get pests across any seed or day.
    for (let seed = 1; seed <= 5; seed++) {
      const s = new Sim(seed);
      const b = ownShop(s);
      for (const level of [0, 15, 40, DIRT.pestAt - 1]) {
        setDirt(s, b.lot, level);
        for (let day = 1; day <= 15; day++) {
          s.state.day = day;
          expect(pestsAt(s, b.lot)).toBeNull();
        }
      }
    }

    // 2. Once dirt passes DIRT.pestAt, pests arrive and stay every day without vanishing.
    const s = new Sim(2);
    const b = ownShop(s);
    setDirt(s, b.lot, DIRT.pestAt);
    const first = pestsAt(s, b.lot);
    expect(first).not.toBeNull();
    expect(first!.rats).toBeGreaterThanOrEqual(1);
    expect(isInfested(s, b.lot)).toBe(true);
    expect(hasDirtPests(s, b.lot)).toBe(true);
    for (let d = 1; d <= 10; d++) {
      s.state.day += 1;
      expect(pestsAt(s, b.lot)).toEqual(first);
    }

    // 3. Mopping an infested place clean does NOT remove existing pests — they stay until sprayed (and survive save/load).
    s.state.dirty = 100;
    expect(buyTool(s, 'mop').ok).toBe(true);
    for (let i = 0; i < 40 && dirtAt(s, b.lot) > 0; i++) {
      const spot = patchesOf(s, b.lot).find(p => wipedOf(s, b.lot, p.id) !== FULL)!;
      expect(cleanSpot(s, b.lot, spot.id).ok).toBe(true);
    }
    expect(dirtAt(s, b.lot)).toBe(0);
    expect(isInfested(s, b.lot)).toBe(true);
    expect(pestsAt(s, b.lot)).not.toBeNull();
    s.state.day += 3;
    expect(pestsAt(s, b.lot)).not.toBeNull();
    const reloaded = new Sim(JSON.parse(JSON.stringify(s.snapshot())) as State);
    expect(pestsAt(reloaded, b.lot)).not.toBeNull();

    // 4. Spray clears pests. If the place is still dirty when spray wears off, they return.
    setDirt(s, b.lot, 90);
    s.state.bag.bugspray = 3;
    const holdDirty = sprayHold(s, b.lot, 6);
    expect(spray(s, b.lot).ok).toBe(true);
    expect(pestsAt(s, b.lot)).toBeNull();
    expect(isInfested(s, b.lot)).toBe(false);
    s.state.day += holdDirty - 1;
    expect(pestsAt(s, b.lot)).toBeNull();
    s.state.day += 1; // spray wore off while still dirty
    expect(pestsAt(s, b.lot)).not.toBeNull();

    // 5. Spray + clean below DIRT.pestAt keeps pests away even long after spray wears off.
    expect(spray(s, b.lot).ok).toBe(true);
    setDirt(s, b.lot, 0);
    s.state.day += 30;
    expect(pestsAt(s, b.lot)).toBeNull();
    expect(isInfested(s, b.lot)).toBe(false);
  });

  it('leaves rundown city places with their pests as before', () => {
    const s = new Sim(1);
    const wornLots = s.city.lots.filter(l => !l.civic && !l.mark && !l.former && rundown(s.city, l) && !isDirtPlace(s, l.id));
    expect(wornLots.length).toBeGreaterThan(5);
    const infested = wornLots.filter(l => pestsAt(s, l.id));
    expect(infested.length).toBeGreaterThan(0);
  });
});

describe('cleaning by player and crew', () => {
  it('lets the player buy a cheap broom or mop and scrub dirty spots cleanly', () => {
    const g = street(4), s = g.sim;
    const b = ownShop(s);
    addFurn(s, b.lot, 'oven', { left: 2 });
    setDirt(s, b.lot, 65);
    const spotsBefore = dirtSpots(s, b.lot);
    expect(spotsBefore.length).toBeGreaterThanOrEqual(2);

    // Cannot clean without a tool
    expect(cleanSpot(s, b.lot, spotsBefore[0].id).ok).toBe(false);

    // Buy cheap broom ($10), then upgrade to mop ($18)
    s.state.dirty = 50;
    expect(buyTool(s, 'broom').ok).toBe(true);
    expect(s.state.dirty).toBe(50 - CLEAN_TOOLS.broom.price);
    expect(buyTool(s, 'mop').ok).toBe(true);
    expect(s.state.dirty).toBe(50 - CLEAN_TOOLS.broom.price - CLEAN_TOOLS.mop.price);

    // Stand in the shop with the mop out, look down at a stain and hold the button
    const spot = spotsBefore[0];
    put(g, spot.x, spot.y, spot.z + 1.2);
    face(g, spot.x, spot.z);
    expect(takeOut(g, 'mop')).toBe(true);
    press(g, true, false);
    const puffs: string[] = [], levels = [dirtAt(s, b.lot)];
    const still = { x: 0, z: 0, run: false, jump: false, brake: false, up: 0, crouch: false };
    for (let t = 0; t < 2.5; t += 1 / 30) {
      g.update(1 / 30, still);
      for (const p of g.puffs.splice(0)) puffs.push(p.kind);
      levels.push(dirtAt(s, b.lot));
    }
    expect(toolOut(g)!.working).toBe(true);
    // Bit by bit: the level never rises and drops in more than one step
    expect(levels.every((v, k) => !k || v <= levels[k - 1] + 1e-9)).toBe(true);
    expect(new Set(levels).size).toBeGreaterThan(2);
    expect(dirtAt(s, b.lot)).toBeLessThan(65);
    expect(puffs).toContain('dust');
    expect(puffs).toContain('suds');
  });

  it('lets a crew member keep a place clean and improve with experience', () => {
    const s = new Sim(9);
    const b = ownShop(s);
    const [green, vet] = s.state.people.filter(p => p.job === 'street' && !p.crew);
    s.assign(green, 'guard', b.lot);
    s.assign(vet, 'guard', b.lot);
    // Give veteran real experience
    learn(s, vet, 400);
    s.state.x.dirt.exp[vet.id] = 20;

    expect(cleanRate(s, vet)).toBeGreaterThan(cleanRate(s, green) * 1.5);
    expect(cleanFloor(s, vet)).toBeLessThan(cleanFloor(s, green));
    expect(cleanFloor(s, vet)).toBe(0);

    // Assign green cleaner and run shift hours
    setDirt(s, b.lot, 80);
    expect(setCleaner(s, green, b.lot).ok).toBe(true);
    expect(cleaningPlace(s, green)).toBe(b.lot);
    expect(cleanersAt(s, b.lot)).toContain(green);

    const beforeExp = dirtOf(s).exp[green.id] ?? 0;
    s.state.hour = 10;
    for (let h = 0; h < 6; h++) dirt.hour!(s);
    expect(dirtAt(s, b.lot)).toBeLessThan(50);
    expect(dirtOf(s).exp[green.id] ?? 0).toBeGreaterThan(beforeExp);

    // Veteran scrubs it all the way to spotless
    setCleaner(s, green, null);
    setCleaner(s, vet, b.lot);
    for (let h = 0; h < 4; h++) dirt.hour!(s);
    expect(dirtAt(s, b.lot)).toBe(0);
  });

  it('only lets a worker keep clean the place they are posted at, and not while doing another job elsewhere', () => {
    const s = new Sim(12);
    const home = s.city.home;
    const shop = ownShop(s);
    const [w, guard] = s.state.people.filter(p => p.job === 'street' && !p.crew);

    // Idle worker (day off) cannot be put on cleaning duty
    s.assign(w, 'idle', shop.lot);
    expect(setCleaner(s, w, shop.lot).ok).toBe(false);
    expect(cleaningPlace(s, w)).toBeNull();

    // Worker posted at home cannot be assigned to clean the shop
    s.assign(w, 'guard', home);
    expect(setCleaner(s, w, shop.lot).ok).toBe(false);
    expect(cleaningPlace(s, w)).toBeNull();

    // Posting them at the shop allows cleaning the shop (and leaves home untouched)
    s.assign(w, 'guard', shop.lot);
    expect(setCleaner(s, w, shop.lot).ok).toBe(true);
    expect(cleaningPlace(s, w)).toBe(shop.lot);
    setDirt(s, home, 50);
    setDirt(s, shop.lot, 50);
    s.state.hour = 10;
    for (let h = 0; h < 3; h++) dirt.hour!(s);
    expect(dirtAt(s, shop.lot)).toBeLessThan(35);
    expect(dirtAt(s, home)).toBeGreaterThanOrEqual(50);

    // Moving the worker to another post immediately stops them from cleaning the old post
    const shopDirtBeforeMove = dirtAt(s, shop.lot);
    s.assign(w, 'guard', home);
    expect(cleaningPlace(s, w)).toBeNull();
    expect(cleanersAt(s, shop.lot)).not.toContain(w);
    for (let h = 0; h < 3; h++) dirt.hour!(s);
    expect(dirtAt(s, shop.lot)).toBeGreaterThanOrEqual(shopDirtBeforeMove);

    // A worker out on a street corner, lookout, or pest errand does not clean their post while away
    const corner = s.lot(shop).corner;
    s.state.influence[corner] = s.state.influence[corner].map((_, f) => (f ? 0 : 9));
    addFurn(s, shop.lot, 'shelf');
    s.assign(w, 'runner', shop.lot);
    expect(setCleaner(s, w, shop.lot).ok).toBe(true);
    expect(openCorner(s, corner, w, 'weed').ok).toBe(true);
    setDirt(s, shop.lot, 50);
    for (let h = 0; h < 3; h++) dirt.hour!(s);
    expect(dirtAt(s, shop.lot)).toBeGreaterThanOrEqual(50);

    // Guard standing lookout on a corner does not clean their post while out on lookout
    s.assign(guard, 'guard', shop.lot);
    expect(setCleaner(s, guard, shop.lot).ok).toBe(true);
    expect(postLookout(s, corner, guard).ok).toBe(true);
    const dirtBeforeLookout = dirtAt(s, shop.lot);
    for (let h = 0; h < 3; h++) dirt.hour!(s);
    expect(dirtAt(s, shop.lot)).toBeGreaterThanOrEqual(dirtBeforeLookout);

    // Worker sent out on a pest errand does not clean their post while away
    const [errandCrew] = s.state.people.filter(p => p.job === 'street' && !p.crew);
    s.assign(errandCrew, 'operator', home);
    expect(setCleaner(s, errandCrew, home).ok).toBe(true);
    setDirt(s, shop.lot, 90);
    s.state.bag.bugspray = 2;
    expect(sendPestControl(s, errandCrew, shop.lot).ok).toBe(true);
    setDirt(s, home, 50);
    for (let h = 0; h < 2; h++) dirt.hour!(s);
    expect(dirtAt(s, home)).toBeGreaterThanOrEqual(50);
  });
});

describe('light customer effect and untouched production', () => {
  it('reduces customers slightly in a filthy owned shop without changing production numbers', () => {
    const s = new Sim(5);
    const b = ownShop(s);
    const cleanFoot = s.footfall(b);
    expect(dirtFootfall(s, b.lot)).toBe(1);

    setDirt(s, b.lot, 50); // dirty, not filthy yet
    expect(s.footfall(b)).toBeCloseTo(cleanFoot, 6);

    setDirt(s, b.lot, 100); // filthy: loses 15% of customers
    expect(s.footfall(b)).toBeCloseTo(cleanFoot * (1 - DIRT.customerLoss), 6);

    // Production numbers (yield and pace) are completely unchanged by dirt
    const runBatch = (dirtLevel: number) => {
      const sim = new Sim(21);
      sim.state.furn = [];
      sim.state.dirty = 5000;
      sim.home().store.water = 50;
      const f = addFurn(sim, sim.city.home, 'oven', { load: { weed: 5, snacks: 5 } });
      setDirt(sim, sim.city.home, dirtLevel);
      sim.state.x.pests.clear[sim.city.home] = sim.state.day + 10;
      sim.load(f);
      sim.advance(3.1);
      return { done: f.done, yield: yieldOf(f) };
    };
    expect(runBatch(95)).toEqual(runBatch(0));
  });
});

describe('dirt visuals, decal cap, dust fade and performance', () => {
  it('places stains near doors and machines, fades dust, caps decals per room, and stays fast', () => {
    const g = street(1), s = g.sim;
    const b = ownShop(s);
    const r = mainRoom(g.city, b.lot), f = lotFrame(g.city.lots[b.lot]), y = placeY(g.city, b.lot);
    for (let i = 0; i < 4; i++) {
      const u = r.u0 + 1 + (i % 2) * 1.8, v = r.v0 + 1.5 + Math.floor(i / 2) * 1.4;
      s.state.furn.push({ id: s.state.nextId++, kind: i % 2 ? 'planter' : 'oven', lot: b.lot, u, v, rot: 0, load: {}, left: 10, done: 0 });
    }
    setDirt(s, b.lot, 95);
    const [px, pz] = f.at((r.u0 + r.u1) / 2, (r.v0 + r.v1) / 2);
    put(g, px, y, pz);

    const spots = dirtSpots(s, b.lot);
    expect(spots.some(q => q.kind === 'door')).toBe(true);
    expect(spots.some(q => q.kind === 'machine')).toBe(true);

    const dirtView = new DirtView(), dustView = new DustView(), juiceView = new JuiceView();
    const eye = new THREE.Vector3(px, y + 1.6, pz);

    // Visuals fade in with dirt and strictly obey the per-room decal cap
    dirtView.update(g);
    expect(dirtView.mesh.visible).toBe(true);
    for (const count of dirtView.lastCounts.values()) {
      expect(count).toBeGreaterThan(0);
      expect(count).toBeLessThanOrEqual(MAX_DECALS_PER_ROOM);
    }
    const dirtyTris = dirtView.mesh.geometry.index!.count / 3;
    // Two coats of 5 by 5 squares and a little litter for each patch
    expect(dirtyTris).toBeLessThanOrEqual(MAX_DECALS_PER_ROOM * 170);

    // Lowering dirt reduces decals and dust intensity
    const highDust = dirtDust(s, b.lot);
    setDirt(s, b.lot, 25);
    dirtView.update(g);
    const lightTris = dirtView.mesh.geometry.index!.count / 3;
    expect(lightTris).toBeLessThan(dirtyTris);
    expect(dirtDust(s, b.lot)).toBeLessThan(highDust);
    expect(dirtDust(s, b.lot)).toBeGreaterThan(0);

    // DustView smoothly approaches target level
    const d1 = dustView.update(eye, dirtDust(s, b.lot), 1);
    expect(d1).toBeCloseTo(dirtDust(s, b.lot), 2);

    // Performance benchmark in filthy shop (matches baseline benchmark setup)
    setDirt(s, b.lot, 95);
    dirtView.update(g);
    const input = { x: 0, z: 0, run: false, jump: false, brake: false, up: 0, crouch: false };
    for (let i = 0; i < 60; i++) {
      g.update(1 / 60, input);
      dirtView.update(g);
      dustView.update(eye, dirtDust(s, b.lot), 1 / 60);
      juiceView.update(g, 1 / 60);
    }
    const N = 600;
    const t0 = performance.now();
    for (let i = 0; i < N; i++) {
      g.update(1 / 60, input);
      dirtView.update(g);
      dustView.update(eye, dirtDust(s, b.lot), 1 / 60);
      juiceView.update(g, 1 / 60);
    }
    const totalMs = (performance.now() - t0) / N;
    const t1 = performance.now();
    for (let i = 0; i < N; i++) {
      dirtView.update(g);
      dustView.update(eye, dirtDust(s, b.lot), 1 / 60);
      juiceView.update(g, 1 / 60);
    }
    const viewMs = (performance.now() - t1) / N;
    console.log(`AFTER: full step+views = ${totalMs.toFixed(4)} ms/frame, views only (dirt+dust+juice) = ${viewMs.toFixed(4)} ms/frame`);
    expect(viewMs).toBeLessThan(1.0);
  });

  it('sets up the dirt-cleaning tour check with visible stains, pests, and mop target', () => {
    const go = CHECKS.find(c => c.id === 'dirt-cleaning')!.go!;
    const g = street(0, tourSim(go));
    setScene(g, go);
    const b = g.sim.state.biz.find(x => x.faction === 0 && x.status === 'owned' && x.lot !== g.sim.city.home)!;
    expect(dirtAt(g.sim, b.lot)).toBeGreaterThan(80);
    expect(pestsAt(g.sim, b.lot)).not.toBeNull();
    expect(g.targets().some(t => t.label === 'Take out the mop (B)')).toBe(true);
    expect(lotOf(b.lot)).toBe(b.lot);
  });
});
