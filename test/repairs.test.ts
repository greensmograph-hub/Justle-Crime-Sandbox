import { describe, expect, it } from 'vitest';
import { Repair, type Stage } from '../src/game/handyRules';
import { LAND, askers, buyBuilding, forSale, landOf, landlord, letTo, onView, priceOf, rentFor, setSuper, viewBuilding } from '../src/sim/landlord';
import { jobAt, reno } from '../src/sim/reno';
import { CELLAR, DIRT, HALLS, cleanSpot, clearInfested, dirtAt, setDirt, sharedPlaces, FULL, patchesOf, wipedOf } from '../src/sim/dirt';
import { pestsAt } from '../src/sim/pests';
import { FAULTS, FIX, assignHand, broken, buyTools, first, fixAll, hands, idOf, mend, queue, rentShare, unlettable, wear } from '../src/sim/repairs';
import { Sim } from '../src/sim/sim';
import { faultAt, thingAt } from '../src/game/landlord';
import { CHECKS } from '../src/tour/checks';
import { setScene, tourSim } from '../src/tour/run';
import { face, stand } from '../src/tour/stage';
import { street } from './street';
import { apartments, damageOf, spotOf, type FaultKind } from '../src/world/damage';
import { unitOf } from '../src/world/interior';

const rich = (seed: number) => { const sim = new Sim(seed); sim.state.bank = 40000; sim.state.dirty = 10000; return sim; };
const bought = (seed = 7) => {
  const sim = rich(seed), lot = forSale(sim)[0]; expect(buyBuilding(sim, lot).ok).toBe(true);
  return { sim, lot, flats: Object.keys(landOf(sim).flats).map(Number) };
};
/** The player mops the halls and basement and gets rid of what was in them. */
const tidyUp = (sim: Sim) => { for (const q of sharedPlaces(sim)) { setDirt(sim, q, 0); clearInfested(sim, q); } };
/** Hours go by with the player somewhere else. */
const pass = (sim: Sim, hours: number, each?: (sim: Sim) => void) => {
  for (let i = 0; i < hours * 2; i++) {
    sim.state.hour += 0.5; if (sim.state.hour >= 24) { sim.state.hour -= 24; sim.state.day++; }
    landlord.flow(sim, 0.5); reno.flow!(sim, 0.5); each?.(sim);
  }
};
const done = (sim: Sim) => !queue(sim).length;
const operator = (sim: Sim, i: number) => { const p = sim.state.people.filter(q => q.job === 'street' && !q.crew)[i]; expect(assignHand(sim, p, true).ok).toBe(true); return p; };

describe('damage', () => {
  it('is the same every time, has a place for everything, and covers every part of a building', () => {
    const kinds = new Set<string>(), areas = new Set<string>();
    for (let seed = 1; seed <= 20; seed++) {
      const a = new Sim(seed), b = new Sim(seed);
      for (const lot of forSale(a)) {
        const list = damageOf(a.city, lot);
        expect(damageOf(b.city, lot)).toEqual(list);
        for (const w of list) { expect(spotOf(a.city, lot, w.area, w.kind), `${seed} ${w.area} ${w.kind}`).not.toBeNull(); kinds.add(w.kind); areas.add(typeof w.area === 'number' ? 'flat' : w.area); }
      }
    }
    expect([...kinds].sort()).toEqual(Object.keys(FAULTS).sort());
    expect([...areas].sort()).toEqual(['basement', 'common', 'flat', 'roof']);
  });
  it('can be walked round before buying, comes off the price, and is what the building has after', () => {
    const sim = rich(7), lot = forSale(sim)[0], flat = apartments(sim.city, lot)[0], seen = damageOf(sim.city, lot);
    expect(priceOf(sim, lot)).toBeLessThan(apartments(sim.city, lot).length * LAND.perFlat);
    expect(onView(sim, flat)).toBe(false); expect(viewBuilding(sim, lot).ok).toBe(true); expect(onView(sim, flat)).toBe(true);
    buyBuilding(sim, lot);
    expect(broken(sim).map(idOf)).toEqual(seen.map(w => `${w.area}:${w.kind}`));
  });
  it('keeps tenants away and lowers the rent until it is fixed', () => {
    const { sim, flats: [place] } = bought(); const L = landOf(sim);
    tidyUp(sim);
    L.faults = [{ area: place, kind: 'door', done: 0 }]; L.flats[place].fixed = true;
    expect(unlettable(sim, place)).toContain('door'); expect(askers(sim, place)).toEqual([]);
    expect(mend(sim, `${place}:door`, 1).ok).toBe(true); expect(askers(sim, place).length).toBeGreaterThan(0);
    L.faults = [{ area: 'basement', kind: 'boiler', done: 0 }]; expect(rentShare(sim, place)).toBeCloseTo(FIX.rent.boiler);
    L.faults = [{ area: 'basement', kind: 'fuses', done: 0 }]; expect(askers(sim, place)).toEqual([]);
  });
  it('spoils what is left in a flooded basement', () => {
    const { sim, lot } = bought(); const L = landOf(sim), l = sim.city.lots[lot];
    L.faults = [{ area: 'basement', kind: 'flood', done: 0 }];
    sim.state.crates.push({ id: sim.state.nextId++, item: 'weed', furn: null, n: 5, x: (l.x0 + l.x1) / 2, y: -2.8, z: (l.z0 + l.z1) / 2 }, { id: sim.state.nextId++, item: 'weed', furn: null, n: 5, x: (l.x0 + l.x1) / 2, y: 0.2, z: (l.z0 + l.z1) / 2 });
    const n = sim.state.crates.length; landlord.hour!(sim); expect(sim.state.crates.length).toBe(n - 1);
  });
  it('gives a building from an old save nothing new', () => {
    const { sim } = bought(), saved = JSON.parse(JSON.stringify(sim.snapshot()));
    delete saved.x.landlord.faults; delete saved.x.landlord.wrecked; delete saved.x.landlord.buys;
    const old = new Sim(saved);
    expect(broken(old)).toEqual([]); expect(landOf(old).building).toBe(landOf(sim).building);
    pass(old, 48); expect(broken(old)).toEqual([]);
  });
});

describe('workers', () => {
  it('finish a whole building while the player is elsewhere, through a save and reload', () => {
    let { sim } = bought(); const ops = [operator(sim, 0), operator(sim, 1)];
    expect(hands(sim).map(p => p.id).sort()).toEqual(ops.map(p => p.id).sort());
    expect(fixAll(sim).ok).toBe(true);
    pass(sim, 60); const half = queue(sim).length; expect(half).toBeGreaterThan(0);
    sim = new Sim(JSON.parse(JSON.stringify(sim.snapshot())));
    expect(queue(sim).length).toBe(half); expect(hands(sim).length).toBe(2);
    pass(sim, 24 * 30); expect(done(sim)).toBe(true);
    for (const f of Object.values(landOf(sim).flats)) expect(f.fixed).toBe(true);
    expect(sim.state.stats.mendedByCrew).toBeGreaterThan(0);
  });
  it('are on one job each, in the order the player picks', () => {
    const { sim } = bought(); const p = operator(sim, 0); sim.state.hour = 12;
    landlord.flow(sim, 0.1); expect(Object.keys(landOf(sim).on!)).toEqual([String(p.id)]);
    const groups = queue(sim).map(w => w.group); expect(groups).toEqual([...groups].sort((a, b) => ['water', 'power', 'doors', 'windows', 'walls'].indexOf(a) - ['water', 'power', 'doors', 'windows', 'walls'].indexOf(b)));
    first(sim, 'walls'); expect(queue(sim)[0].group).toBe('walls');
  });
  it('are faster and better with experience and tools, and hired labor does it with nobody posted', () => {
    const { sim } = bought(); const p = operator(sim, 0), was = sim.state.dirty;
    expect(buyTools(sim, p).ok).toBe(true); expect(sim.state.dirty).toBe(was - FIX.tools);
    assignHand(sim, p, false); expect(hands(sim)).toEqual([]);
    const bank = sim.state.bank; expect(fixAll(sim).ok).toBe(true); pass(sim, 24 * 30); expect(done(sim)).toBe(true); expect(sim.state.bank).toBeLessThan(bank);
  });
  it('use the racks first, and stop without materials when not allowed to buy', () => {
    const { sim } = bought(); operator(sim, 0); landOf(sim).buys = false; Object.assign(sim.bizAt(sim.city.home)!.store, { lumber: 0, bricks: 0, pipes: 0, sheet: 0 });
    const n = queue(sim).length; pass(sim, 48); expect(queue(sim).length).toBe(n);
    Object.assign(sim.bizAt(sim.city.home)!.store, { lumber: 200, bricks: 200, pipes: 200, sheet: 200 }); const bank = sim.state.bank + sim.state.dirty;
    pass(sim, 48); expect(queue(sim).length).toBeLessThan(n); expect(sim.state.bank + sim.state.dirty).toBe(bank);
  });
  it('include the superintendent', () => {
    const { sim } = bought(); const p = sim.state.people.find(q => q.job === 'street' && !q.crew)!; sim.assign(p, 'guard'); setSuper(sim, p);
    sim.state.hour = 9; const n = queue(sim).length; pass(sim, 30); expect(queue(sim).length).toBeLessThan(n);
  });
  it('pays for itself in about five weeks', () => {
    const days: number[] = [];
    for (let seed = 1; seed <= 12; seed++) {
      const sim = rich(seed), lot = forSale(sim)[0]; if (lot === undefined) continue;
      const start = sim.state.bank + sim.state.dirty; buyBuilding(sim, lot); fixAll(sim);
      // A few minutes with a mop and a can. Left filthy, a building takes about a week and a half longer.
      tidyUp(sim);
      let day = sim.state.day; const from = day;
      while (sim.state.day - from < 80 && sim.state.bank + sim.state.dirty < start) {
        pass(sim, 24);
        if (sim.state.day === day) continue; day = sim.state.day;
        for (const place of Object.keys(landOf(sim).flats).map(Number)) { const a = askers(sim, place)[0]; if (a) { letTo(sim, place, a.who); landOf(sim).flats[place].tenant!.kind = 'steady'; } }
        landlord.day!(sim);
        for (const place of Object.keys(landOf(sim).flats).map(Number)) if (landOf(sim).flats[place].damaged && !jobAt(sim, place)) fixAll(sim);
      }
      expect(rentFor(sim, Number(Object.keys(landOf(sim).flats)[0]))).toBeGreaterThan(0);
      days.push(sim.state.day - from);
    }
    days.sort((a, b) => a - b); console.log('payback days', days.join(' '));
    expect(days[Math.floor(days.length / 2)]).toBeGreaterThan(24); expect(days[Math.floor(days.length / 2)]).toBeLessThan(46);
  });
});

/** Plays a game the way a careful player would. */
function solve(r: Repair): number {
  const dt = 1 / 60; let t = 0;
  const go = (x: number, y: number) => r.move(x - r.x, y - r.y), tick = () => { r.step(dt); t += dt; };
  const wait = (s: number) => { for (let i = 0; i < s / dt; i++) tick(); };
  while (r.state === 'open' && t < 120) {
    const stage: Stage = r.stage, open = r.items.find(q => !q.done && (stage !== 'pull' || q.want));
    if (r.pause) { tick(); continue; }
    switch (stage) {
      case 'pry': case 'screws': case 'valves': {
        const q = open!; go(q.x, q.y); r.press(true);
        for (let i = 0; i < 900 && !q.done; i++) { tick(); if ((stage === 'pry' && r.heat > 0.8) || (stage === 'screws' && q.v >= 0.95) || (stage === 'valves' && Math.abs(q.v - q.target!) < 0.01)) break; }
        r.press(false); wait(stage === 'pry' ? 0.5 : 0.05); break;
      }
      case 'pull': { wait(0.5); go(open!.x, open!.y); r.press(true); r.press(false); tick(); break; }
      case 'wires': { const a = r.items.slice(0, 4).find(q => !q.done)!, b = r.items.slice(4).find(q => q.color === a.color)!; for (const q of [a, b]) { wait(0.5); go(q.x, q.y); r.press(true); r.press(false); } tick(); break; }
      case 'pressure': case 'lift': r.press(r.v < (r.lo + r.hi) / 2); tick(); break;
      case 'pilot': case 'latch': if (r.v > r.lo + 0.02 && r.v < r.hi - 0.02) { r.press(true); r.press(false); } tick(); break;
      case 'wipe': case 'spread': go(open!.x, open!.y); r.press(true); wait(0.35); r.press(false); break;
      case 'seek': go(open!.x, open!.y); r.press(true); r.press(false); tick(); break;
      case 'crank': r.tap('left'); tick(); r.tap('right'); tick(); wait(0.15); break;
      case 'pump': if (r.heat > 0.85) r.press(false); else if (r.heat < 0.3) r.press(true); if (!r.held && r.heat < 0.3) r.press(true); tick(); break;
    }
  }
  return t;
}
describe('a leaking roof', () => {
  it('comes through the top floor until it is fixed', () => {
    let hit = false;
    for (let seed = 1; seed <= 40 && !hit; seed++) {
      const sim = new Sim(seed); sim.state.bank = 20000; const lot = forSale(sim)[0]; if (lot === undefined) continue; buyBuilding(sim, lot);
      const L = landOf(sim), top = sim.city.lots[lot].floors - 1, leak = L.faults!.find(f => f.kind === 'leak');
      const place = Object.keys(L.flats).map(Number).find(p => unitOf(sim.city, p)!.level === top);
      if (!leak || place === undefined) continue;
      L.flats[place].fixed = true;
      for (let day = 0; day < 200 && !L.flats[place].damaged; day++) { sim.state.day++; wear(sim); }
      expect(L.flats[place].damaged).toBe(true); hit = true;
    }
    expect(hit).toBe(true);
  });
});

describe('in the building', () => {
  it('shows a prompt for every broken thing, the basement included', () => {
    const go = CHECKS.find(c => c.id === 'repair-games')!.go!, g = street(0, tourSim(go)); setScene(g, go);
    for (const f of broken(g.sim)) {
      const at = faultAt(g, f)!, to = thingAt(g, f)!; stand(g, at); face(g, { x: to.x, z: to.z, y: to.y + (f.kind === 'windows' ? 1.5 : 1) });
      // Furniture may nudge the player aside, so look at it again from wherever that leaves them.
      g.update(1 / 30, { x: 0, z: 0, run: false, jump: false, brake: false, up: 0, crouch: false }); face(g, { x: to.x, z: to.z, y: to.y + (f.kind === 'windows' ? 1.5 : 1) }); g['aim']();
      expect(g.target?.label, idOf(f)).toMatch(/^Repair: /);
    }
  });
});

describe('repair games', () => {
  const kinds = Object.keys(FAULTS) as FaultKind[];
  it('can each be won cleanly in well under a minute', () => {
    for (const kind of kinds) for (let seed = 1; seed <= 8; seed++) for (const steady of [0.6, 1]) {
      const r = new Repair(kind, seed, steady), t = solve(r);
      expect(r.state, `${kind} ${seed} ${r.stage}`).toBe('won'); expect(r.stars, kind).toBe(3); expect(t, kind).toBeGreaterThan(4); expect(t, kind).toBeLessThan(32);
    }
  });
  it('are lost after four slips', () => {
    const r = new Repair('windows', 3), q = r.items[0]; r.move(q.x - r.x, q.y - r.y);
    for (let i = 0; i < 4; i++) { r.press(true); for (let k = 0; k < 120; k++) r.step(1 / 60); r.press(false); }
    expect(r.state).toBe('lost'); expect(r.score).toBe(0);
  });
});

describe('cleaning the shared parts', () => {
  it('start filthy with pests, and that costs rent and brings complaints', () => {
    const { sim, flats: [place] } = bought();
    expect(sharedPlaces(sim)).toEqual([HALLS, CELLAR]); for (const q of sharedPlaces(sim)) { expect(dirtAt(sim, q)).toBeGreaterThan(80); expect(pestsAt(sim, q)).toBeTruthy(); }
    landOf(sim).faults = [];
    expect(rentShare(sim, place)).toBeCloseTo(FIX.filthy * FIX.crawling);
    landOf(sim).flats[place] = { fixed: true, tenant: { who: sim.state.people.find(p => p.job === 'street')!.id, rent: 50, owed: 0, kind: 'steady' } as never };
    for (let day = 0; day < 10; day++) { sim.state.day++; wear(sim); }
    expect(sim.state.stats.complaints).toBeGreaterThan(0);
  });
  it('can be mopped by the player, one patch at a time', () => {
    const { sim } = bought();
    for (const q of [HALLS, CELLAR]) {
      sim.state.x.dirt.tool = 'mop';
      for (let i = 0; i < 200 && dirtAt(sim, q) > 0; i++) { const s = patchesOf(sim, q).find(p => wipedOf(sim, q, p.id) !== FULL)!; expect(s, `${q}`).toBeTruthy(); expect(cleanSpot(sim, q, s.id).ok).toBe(true); }
      expect(dirtAt(sim, q)).toBe(0);
    }
  });
  it('are cleaned by the people on the building once there is time, through a save and reload', () => {
    let { sim } = bought(); const [p] = sim.state.people.filter(q => q.job === 'street' && !q.crew);
    sim.assign(p, 'guard'); setSuper(sim, p); landOf(sim).faults = []; for (const f of Object.values(landOf(sim).flats)) f.fixed = true;
    sim = new Sim(JSON.parse(JSON.stringify(sim.snapshot())));
    sim.advance(96);
    for (const q of sharedPlaces(sim)) { expect(dirtAt(sim, q)).toBeLessThan(DIRT.filthy); expect(pestsAt(sim, q)).toBeNull(); }
  });
  it('leave a building from an old save alone', () => {
    const { sim } = bought(); delete landOf(sim).wrecked;
    expect(sharedPlaces(sim)).toEqual([]);
  });
});
