import { describe, expect, it } from 'vitest';
import { EXPORT, MODELS, introduce, inYard, keeper, newList, of, offerFor, handOver, onYard, out, spotsFor, sweep, turnedAway, yardOf, type Mark } from '../src/sim/exporter';
import { CARWORK, addOrder, deliverOrder, fitSalvage, finishRework, setStripping, startRework, stripped, of as workOf, yieldOf } from '../src/sim/carwork';
import { TROUBLE, bossRepaid, bossRobbed, jackOdds, of as troubleOf } from '../src/sim/cartrouble';
import { CHOP_PAY, CHOP_SHOP_BONUS, ITEMS, carWorth } from '../src/sim/data';
import { Sim, type Biz } from '../src/sim/sim';
import { me } from '../src/sim/needs';
import { Rng } from '../src/core/rng';
import { CHECKS } from '../src/tour/checks';
import { SCENARIOS, advanceRun, beginRun } from '../src/tour/scenarios';
import { setScene, tourSim } from '../src/tour/run';
import { brought, garageDoor, garageNow, garages, nameOf, onLot } from '../src/game/exporter';
import { signs } from '../src/game/cartrouble';
import { PH, PW, Strip } from '../src/game/strip';
import { Sweep } from '../src/game/theft';
import { breakIn, enterCar, leaveCar } from '../src/game/drive';
import type { Game, Input } from '../src/game/game';
import { hotStage } from '../src/sim/hotcar';
import { fetch } from '../src/game/carwork';
import { street } from './street';
import { hasFob } from '../src/sim/fobs';
import { CURB, lotFrame } from '../src/world/city';

const still: Input = { x: 0, z: 0, run: false, jump: false, brake: false, up: 0, crouch: false };
const run = (g: Game, seconds: number) => { for (let t = 0; t < seconds; t += 1 / 30) g.update(1 / 30, still); };
const scene = (id: string) => { const go = CHECKS.find(c => c.id === id)!.go!, g = street(0, tourSim(go)); setScene(g, go); return g; };
const met = (seed = 1) => { const s = new Sim(seed); s.state.stats.cars = 9; introduce(s, s.state.people[0], true); return s; };
const chop = (s: Sim) => { const b = s.state.biz.find(q => s.kind(q) === 'chop')!; s.signOver(b, 'owned'); return b as Biz; };

describe('the Exporter', () => {
  it('has a lot on the quay in every city, with nothing stacked on it', () => {
    for (let i = 0; i < 14; i++) { const { city } = new Sim(i * 77 + 3), y = yardOf(city); sweep(city); expect(city.blocks[y.block].kind).toBe('dock'); expect(city.props.filter(p => p.kind !== 'bollard' && inYard(y, p.x, p.z)).length).toBe(0); }
  });
  it('is only met through somebody who vouches, after proof', () => {
    const s = new Sim(1), p = s.state.people.find(q => q.job === 'owner')!; p.rel = 90; expect(introduce(s, p).ok).toBe(false); s.state.stats.cars = EXPORT.proof; p.rel = 0; expect(introduce(s, p).ok).toBe(false); p.rel = EXPORT.trust; expect(introduce(s, p).ok).toBe(true); expect(keeper(s)).toBeTruthy(); expect(of(s).list.length).toBe(EXPORT.few);
  });
  it('writes lists of two or three cars that are somewhere, pay enough and can be reached', () => {
    for (let i = 0; i < 10; i++) {
      const s = met(i * 31 + 5), x = of(s); s.state.people[x.who].rel = 50; s.state.x.fobs.scanner = true; for (let k = 0; k < 6; k++) { newList(s); expect(x.list.length).toBeGreaterThanOrEqual(2); expect(x.list.length).toBeLessThanOrEqual(3); for (const w of x.list) { expect(w.pay).toBeGreaterThanOrEqual(EXPORT.least); expect(w.due).toBeGreaterThan(s.now() + 48); expect(MODELS.some(m => m[0] === w.kind)).toBe(true); expect([w.x, w.z, w.yaw].every(Number.isFinite)).toBe(true); if (w.where === 'road') expect(w.beat).toHaveLength(4); } }
      for (const w of ['kerb', 'tower', 'road'] as const) expect(spotsFor(s, w).length, `${w} ${i}`).toBeGreaterThan(3);
    }
  });
  it('starts with a car that needs no scanner when the player has none', () => { for (let i = 0; i < 12; i++) expect(['steambike', 'vintage']).toContain(of(met(i * 13 + 1)).list[0].kind); });
  it('pays in full only for a clean car', () => {
    const w = { pay: 2000, wear: 0 }, at = (damage: number, heat: 0 | 1 | 2 | 3, mark: Mark = {}) => offerFor(w, { damage, heat, mark }).pay;
    expect(at(0, 0)).toBe(2000); expect(at(0, 1)).toBe(2000); expect(at(0.02, 0)).toBeLessThan(1850); expect(at(0.2, 0)).toBeLessThan(at(0.1, 0)); expect(at(0, 0, { chased: true })).toBeLessThan(1500); expect(at(0, 3)).toBeLessThan(1000); expect(at(0, 3, { papers: true, chased: true })).toBe(2000); expect(at(0.15, 2, { chased: true })).toBeLessThan(600);
  });
  it('sends back trackers, a boss\'s car and anything not asked for', () => {
    const s = met(), w = of(s).list[0], car = (mark: Mark, kind = w.kind) => turnedAway(s, { kind, damage: 0, heat: 0, mark });
    expect(car({ paint: w.paint })).toBe(''); expect(car({ paint: w.paint, tracker: 'live' })).toContain('tracker'); expect(car({ gang: 1, papers: true })).toContain('whose'); expect(car({ paint: (w.paint + 1) % 16 })).toContain('list'); expect(car({ papers: true }, 'sedan')).toBe('');
    const had = s.state.dirty, r = handOver(s, { kind: w.kind, damage: 0, heat: 0, mark: { paint: w.paint } }, 5); expect(r.clean).toBe(true); expect(s.state.dirty - had).toBe(w.pay); expect(w.state).toBe('done');
  });
  it('is out at the hours the list says', () => { const w = { ...of(met()).list[0], where: 'road' as const, from: 22 }; expect([21, 22, 0.5, 1, 1.9, 2].map(h => out(w, h))).toEqual([null, 'road', 'road', 'stop', 'stop', null]); });
  it('keeps everything over a save, and an older save loads', () => {
    const s = met(), saved = JSON.parse(JSON.stringify(s.snapshot())); expect(of(new Sim(saved)).list).toEqual(of(s).list); for (const k of ['exporter', 'carwork', 'cartrouble']) delete saved.x[k]; const old = new Sim(saved); expect(of(old).vouched).toBe(false); old.advance(80);
  });
});

describe('wanted cars in the street', () => {
  it('stand where the list says, in their color', () => {
    const g = scene('exporter'); run(g, 1);
    for (const w of of(g.sim).list.slice(1)) { if (w.where === 'tower') { expect(garages(g)).toContain(w); continue; } if (!out(w, g.sim.state.hour)) continue; const c = g.traffic.cars.find(q => q.mark?.want === w.id)!; expect(c, w.where).toBeTruthy(); expect(c.kind).toBe(w.kind); expect(c.tune?.paint).toBe(w.paint); }
  });
  it('are taken, marked by a chase, and sold on the lot', () => {
    const g = scene('exporter'), c = onLot(g)!; expect(c).toBeTruthy(); expect(turnedAway(g.sim, brought(g, c))).toBe(''); expect(g.target?.label).toMatch(/^Talk to/);
    enterCar(g, c); g.wanted = 1; run(g, 0.2); expect(c.mark!.chased).toBe(true); g.wanted = 0; leaveCar(g); expect(offerFor(of(g.sim).list[0], brought(g, c)).clean).toBe(false); expect(nameOf(c)).toMatch(/ /);
  });
  it('are remembered with the car the player left', () => { const g = scene('exporter'), saved = new Sim(JSON.parse(JSON.stringify(g.snapshot()))), h = street(0, saved); expect(h.lastCar!.mark).toEqual(g.lastCar!.mark); expect(h.lastCar!.tune?.paint).toBe(g.lastCar!.mark!.paint); });
  it('drive round their corners and stop when the owner does', () => {
    const go = CHECKS.find(c => c.id === 'exporter')!.go!, s = tourSim(go), w = of(s).list[1], q = spotsFor(s, 'road')[0]; Object.assign(w, { ...q, where: 'road', from: 12, kind: 'vintage' }); s.state.hour = 12.5; const g = street(0, s); setScene(g, go); run(g, 1);
    const find = () => g.traffic.cars.find(c => c.mark?.want === w.id)!; expect(find().mode).toBe('traffic'); run(g, 25); expect(w.beat).toContain(find().to);
    g.sim.state.hour = 15.2; run(g, 1); expect(find().mode).not.toBe('traffic'); expect(Math.hypot(find().x - w.x, find().z - w.z)).toBeLessThan(25);
  });
  it('wait behind a garage door in a tower, and are driven out of it', () => {
    // Several cities, since towers differ in width and in what is at the foot of them.
    for (let k = 0; k < 4; k++) {
      const go = CHECKS.find(c => c.id === 'exporter-tower')!.go!, sim = k ? met(k * 77 + 3) : tourSim(go);
      if (k) { const q = spotsFor(sim, 'tower')[k], w = of(sim).list[0]; Object.assign(w, { ...q, where: 'tower', kind: 'limo' }); }
      const g = street(0, sim); setScene(g, go); run(g, 1);
      const w = of(g.sim).list[0], c = g.traffic.cars.find(q => q.mark?.want === w.id)!, l = g.city.lots[w.lot], f = lotFrame(l), d = garageDoor(l);
      expect(g.target?.label, `city ${k}`).toContain('garage');
      // Nothing of the car is on offer while the door is down.
      expect(g['targets']().filter(t => /Look it over|Steal/.test(t.label) && Math.hypot(t.x - c.x, t.z - c.z) < 4)).toHaveLength(0); expect(c, `city ${k}`).toBeTruthy(); expect(c.open).toBe(false);
      // The door is solid until it is lifted.
      const [dx, dz] = f.at(d.u + d.w / 2, 0), at = { x: dx, z: dz }; expect(g.walls.resolve(at, 0.3, CURB)).toBe(true);
      g.sim.state.x.fobs.have.push(l.id); g['aim'](); g.target!.act(); expect(hasFob(g.sim, l.id), 'the fob the test hands over').toBe(true); run(g, 2.5);
      expect(garageNow(g)!.open).toBe(1); expect(c.open).toBe(true); const through = { x: dx, z: dz }; expect(g.walls.resolve(through, 0.3, CURB), `doorway ${k}`).toBe(false);
      breakIn(g, c); g.endMini('won'); const from = { x: c.x, z: c.z }; expect(g.driving, `in ${k}`).toBe(c); for (let t = 0; t < 4 && Math.hypot(c.x - from.x, c.z - from.z) < 6; t += 1 / 30) g.update(1 / 30, { ...still, z: -1 });
      expect(Math.hypot(c.x - from.x, c.z - from.z), `drive ${k}`).toBeGreaterThan(5); expect(c.damage, `scrape ${k}`).toBeLessThanOrEqual(w.wear + 0.01); expect(w.state).toBe('taken');
    }
  });
});

describe('the lot', () => {
  it('can be driven onto from the street, through the gate', () => {
    for (let k = 0; k < 3; k++) { const go = CHECKS.find(c => c.id === 'exporter')!.go!, s = k ? met(k * 41) : tourSim(go), g = street(0, s), y = yardOf(s.city), q = onYard(y, 0, -28), c = g.traffic.leave(q.x, q.z, Math.atan2(-y.sx, -y.sz), 'coupe'); run(g, 0.1); g.traffic.cars = [c]; Object.assign(c, q); enterCar(g, c); for (let t = 0; t < 12 && !inYard(y, c.x, c.z, -2); t += 1 / 30) g.update(1 / 30, { ...still, z: Math.hypot(c.vx, c.vz) < 6 ? -1 : 0 }); expect(inYard(y, c.x, c.z, -1), `city ${k}`).toBe(true); expect(c.damage).toBeLessThan(0.01); }
  });
});

describe('taking a car apart', () => {
  /** Does the work of each section named, as hands would, letting go of bolts at `at`. */
  const work = (j: Strip, order: string[], at = 0.74) => {
    const wait = (t: number) => { for (let i = 0; i < t * 120; i++) j.step(1 / 120); }, to = (p: number[]) => { j.x = p[0]; j.y = p[1]; };
    for (const n of order) {
      const p = j.pieces.find(q => q.name === n)!; j.hit(`Digit${j.pieces.indexOf(p) + 1}`);
      let nut = 0;
      while (j.on === p) {
        const s = j.now!;
        if (s.kind === 'bolts' || s.kind === 'terminals') { const i = s.at.findIndex((_, k) => !j.did.has(k)); to(s.at[i]); j.press(true); while (j.bolt >= 0 && j.turn < at) wait(1 / 120); j.press(false); }
        else if (s.kind === 'star') { if (!j.did.size) nut = 0; to(s.at[nut]); j.press(true); j.press(false); wait(0.4); nut = (nut + 2) % 5; }
        else if (s.kind === 'snip') { for (const q of s.at) { to(q); j.press(true); j.press(false); } }
        else if (s.kind === 'hoist') { to(s.at[0]); wait(0.5); j.press(true); j.press(false); }
        else if (s.kind === 'drag') { to(s.at[0]); j.press(true); for (let i = 1; i <= 20; i++) { to([s.at[0][0] + (s.dir![0] * i * 8) / PW, s.at[0][1] + (s.dir![1] * i * 8) / PH]); wait(1 / 30); if (j.now !== s) break; } j.press(false); }
        else { to(s.at[0]); j.press(true); for (let i = 0; i < 400 && j.now === s; i++) { to([s.at[0][0] + Math.sin(i / 6) * 0.1, s.at[0][1]]); wait(1 / 60); } j.press(false); }
      }
    }
  };
  const ALL = ['Hood', 'Battery', 'Exhaust', 'Engine', 'Doors', 'Seats', 'Stereo', 'Wheels'];
  it('rewards the right order and a light hand', () => {
    const good = new Strip(false); work(good, ALL); expect(good.done).toBe(true); expect(good.score).toBeGreaterThan(0.95);
    const rough = new Strip(false); work(rough, ['Engine', 'Seats', ...ALL], 0.99); expect(rough.wrong).toBe(2); expect(rough.score).toBeLessThan(good.score - 0.6);
    const bike = new Strip(true); work(bike, ['Seat', 'Battery', 'Tank', 'Exhaust', 'Engine', 'Wheels']); expect(bike.done).toBe(true); expect(bike.score).toBeGreaterThan(0.95);
  });
  it('takes parts off the car one at a time, and as many doors as it has', () => {
    const j = new Strip(false, 1, Math.random, { doors: 4, trunk: true }); work(j, [...ALL.slice(0, -1), 'Trunk', 'Wheels']); expect(j.done).toBe(true);
    expect(j.gone).toEqual(['hood', 'battery', 'exhaust', 'engine', 'door0', 'door1', 'door2', 'door3', 'seats', 'stereo', 'trunk', 'wheel0', 'wheel1', 'wheel2', 'wheel3']);
  });
  it('wants the black lead first and nuts crossed over', () => {
    const j = new Strip(false); work(j, ['Hood']); j.hit('Digit2'); const [black, red] = j.now!.at; j.x = red[0]; j.y = red[1]; j.press(true); j.press(false); expect(j.says).toMatch(/Black lead first/); expect(j.did.size).toBe(0); expect(black).toBeTruthy();
    const w = new Strip(false); work(w, ['Hood', 'Battery', 'Exhaust', 'Engine']); w.hit('Digit8'); for (const i of [0, 1]) { const p = w.now!.at[i]; w.x = p[0]; w.y = p[1]; w.press(true); w.press(false); for (let t = 0; t < 60; t++) w.step(1 / 60); } expect(w.did.size).toBe(1); expect(w.says).toMatch(/star/);
    w.hit('KeyQ'); expect(w.on).toBe(null); w.hit('Digit8'); expect(w.did.size).toBe(1);
  });
  it('costs a crate for every mistake made by hand, and nothing for a clean job', () => {
    const clean = new Strip(false); work(clean, ALL); expect(clean.faults).toEqual([]); expect(clean.score).toBe(1);
    const one = new Strip(false); work(one, ['Engine']); work(one, ['Engine']); expect(one.faults.map(f => f.section)).toEqual(['Engine']);
    const s = new Sim(2), b = chop(s), car = { kind: 'coupe', damage: 0 }, full = stripped(s, b, car, 1, 0), worse = stripped(s, b, car, 0.7, 3);
    expect(full.n - worse.n).toBe(3); expect(worse.good).toBeTruthy(); expect(worse.text).toMatch(/spoiled 3/);
    workOf(s).hand.n = 0; expect(stripped(s, b, car, 0, 40).n).toBeGreaterThanOrEqual(Math.round(full.n * 0.45));
  });
  it('makes about $400 from two ordinary cars a day', () => { const two = 2 * yieldOf('sedan', 0, 0.9).n * ITEMS.carparts.price; expect(two).toBeGreaterThan(330); expect(two).toBeLessThan(460); });
  it('stops at two a day, and saves a good part that fits the player\'s car', () => {
    const s = new Sim(2), b = chop(s); me(s).ride = { kind: 'coupe', color: 0, damage: 0, x: 0, z: 0, yaw: 0 }; expect(stripped(s, b, { kind: 'coupe', damage: 0 }, 0.9).good).toBeTruthy(); stripped(s, b, { kind: 'sedan', damage: 0 }, 0.9); expect(workOf(s).hand.n).toBe(CARWORK.aDay);
    expect(fitSalvage(s, b, false, 0).ok).toBe(true); expect(me(s).ride!.tune!.parts!.engine).toBe(2); expect(workOf(s).shelf).toHaveLength(0);
  });
  it('can be left to a skilled operator', () => {
    const s = new Sim(2), b = chop(s), p = s.state.people.find(q => q.job === 'street')!; expect(setStripping(s, b, { kind: 'sedan', damage: 0 }).ok).toBe(false); p.crew = 'operator'; p.post = b.lot; s.state.x.crew.members[p.id] = { ...s.state.x.crew.members[p.id], level: 3, health: 100 } as never; s.state.hour = 12;
    const r = setStripping(s, b, { kind: 'sedan', damage: 0 }); expect(r.ok, r.text).toBe(true); s.advance(CARWORK.crewHours + 1); expect(b.store.carparts).toBeGreaterThan(3);
  });
});

describe('a new identity', () => {
  it('takes two days, hides the car from police for a while, and works once', () => {
    const g = scene('new-identity'), { sim } = g, b = sim.bizAt(workOf(sim).rework[0].lot)!; expect(fetch(g, b).ok).toBe(true); const c = g.lastCar!; expect(c.mark!.papers).toBe(true); expect(hotStage(sim, c.hot!)).toBe(0); expect(hotStage(sim, { since: c.hot!.since - 30 })).toBe(3);
    const car = { kind: 'coupe', color: 0, damage: 0, mark: {} as Mark }; expect(startRework(sim, b, { ...car, mark: { papers: true } }).ok).toBe(false); expect(startRework(sim, b, { ...car, mark: { tracker: 'live' } }).ok).toBe(false); expect(startRework(sim, b, car).ok).toBe(true); expect(finishRework(sim, b.lot)).toBeNull(); sim.advance(CARWORK.identity); expect(finishRework(sim, b.lot)?.mark.papers).toBe(true);
  });
});

describe('trackers', () => {
  it('bring police to a car left standing', () => { const g = scene('car-tracker'); run(g, 0.5); expect(g.wanted).toBe(0); expect(g.target?.label).toBe('Look for a tracker'); run(g, 45); expect(g.lastCar?.mark?.chased || !g.lastCar).toBeTruthy(); });
  it('are found against a clock', () => {
    const j = new Sweep(0.5, () => 0.4); for (let t = 0; t < Sweep.TIME + 1 && !j.done; t += 1 / 60) j.step(1 / 60); expect(j.done).toBe('lost');
    const k = new Sweep(0.5, () => 0.4); for (let t = 0; t < Sweep.TIME && !k.done; t += 1 / 60) { k.dial = k.at; k.press(true); k.step(1 / 60); } expect(k.done).toBe('won');
  });
});

describe('trouble', () => {
  it('a bait car gives itself away, and dies under whoever takes it', () => {
    const g = scene('bait-car'), c = g.traffic.cars.find(q => q.mark?.bait)!; expect(c).toBeTruthy(); expect(signs(g, c).text).toContain('Too good'); expect(g.traffic.cars.some(q => q.mark?.watch)).toBe(true);
    c.stolen = false; enterCar(g, Object.assign(c, { mode: 'traffic' })); g.wanted = 0; run(g, 5); expect(g.wanted).toBe(2); expect(c.stolen).toBe(false); expect(g.sim.state.stats.baited).toBe(1);
  });
  it('a boss\'s car can be put back', () => {
    const g = scene('boss-car'), b = troubleOf(g.sim).boss!, h = g.sim.state.hostility[b.gang]; expect(b.taken).toBeGreaterThan(0); Object.assign(g.player, { x: b.x + 15, z: b.z + 15 }); run(g, 1.5); expect(troubleOf(g.sim).boss).toBeNull(); expect(g.sim.state.hostility[b.gang]).toBeLessThan(h); expect(g.lastCar).toBeNull();
    const s = new Sim(1); expect(bossRepaid(s, 0)).toBe(false); bossRobbed(s);
  });
  it('carjackers can be left standing, and never keep the car', () => {
    const g = scene('carjack'), c = g.driving!; expect(c.bought).toBe(true); run(g, 12); expect(g.driving).toBeNull(); run(g, 10); expect(g.traffic.bought()).toBe(c); expect(c.mode).toBe('parked'); expect(Math.hypot(c.x - g.player.x, c.z - g.player.z)).toBeGreaterThan(60); expect(g.waypoint?.label).toBe('Your car');
    const h = scene('carjack'); for (let t = 0; t < 8; t += 1 / 30) h.update(1 / 30, { ...still, z: -1 }); expect(h.driving).toBeTruthy();
  });
  it('is rare, and only for a showy car', () => { const s = new Sim(1), c = s.city.corners.findIndex((_, i) => s.control(i) !== 0); s.state.hour = 23; expect(jackOdds(s, TROUBLE.show - 1, c)).toBe(0); expect(jackOdds(s, 30, c)).toBeGreaterThan(0); expect(jackOdds(s, 40, c)).toBeLessThan(0.08); troubleOf(s).jumped = s.now(); expect(jackOdds(s, 40, c)).toBe(0); });
});

describe('customers', () => {
  it('pay into the bank for good work and not for bad', () => {
    const s = new Sim(3), b = chop(s), rng = new Rng(1), had = s.state.bank; expect(deliverOrder(s, addOrder(s, b, rng, 'paint'), 0.95).ok).toBe(true); expect(s.state.bank - had).toBeGreaterThan(130); expect(s.state.bank - had).toBeLessThan(260); const now = s.state.bank; expect(deliverOrder(s, addOrder(s, b, rng, 'tune'), 0.1).ok).toBe(false); expect(s.state.bank).toBe(now);
  });
  it('leave their cars outside, where the work can be started', () => {
    const g = scene('custom-work'); run(g, 1.5); const c = g.traffic.cars.find(q => q.mark?.order !== undefined)!, k = 3.2; expect(c).toBeTruthy(); Object.assign(g.player, { x: c.x - Math.sin(c.yaw) * k, z: c.z - Math.cos(c.yaw) * k, y: 0.02, yaw: c.yaw + Math.PI, pitch: -0.25 }); g['aim'](); expect(g.target?.label).toMatch(/\$\d+/);
  });
});

/** Thirty days of stealing cars, with the game's own lists and prices. Only how well it goes is made up. */
interface Way { ordinary: number; skill: number; listed: number; chased: number; dent: number; slow: number; jobs: number; caught: number; looks: boolean }
const WAYS: Record<string, Way> = {
  careless: { ordinary: 5, skill: 0.35, listed: 0.8, chased: 0.65, dent: 0.2, slow: 0.45, jobs: 0, caught: 0.16, looks: false },
  average: { ordinary: 3, skill: 0.7, listed: 0.6, chased: 0.25, dent: 0.04, slow: 0.15, jobs: 0.5, caught: 0.05, looks: false },
  careful: { ordinary: 1, skill: 0.92, listed: 0.85, chased: 0.05, dent: 0, slow: 0.03, jobs: 1, caught: 0.01, looks: true },
};
function month(way: Way, seed: number) {
  const s = met(seed), r = new Rng(seed * 7 + 1), b = chop(s), x = of(s); s.state.people[x.who].rel = 12; s.state.x.fobs.scanner = true; const parts = ITEMS.carparts.price * 0.85, sum = { chop: 0, parts: 0, listed: 0, jobs: 0, lost: 0 };
  for (let day = 0; day < 30; day++) {
    if (day % (EXPORT.every / 24) === 0) newList(s); let took = 0; const heat = () => (r.chance(way.slow) ? 2 : 1) as 1 | 2;
    for (let i = 0; i < way.ordinary; i++) { const damage = way.dent * r.range(0.5, 1.5); if (i < CARWORK.aDay) { const y = yieldOf('sedan', damage, way.skill); took += y.n * parts; sum.parts += y.n * parts; } else if (i === CARWORK.aDay) { const pay = ((CHOP_PAY[0] + CHOP_PAY[1]) / 2) * CHOP_SHOP_BONUS * carWorth({ damage, heat: heat(), seen: r.chance(way.chased) }); took += pay; sum.chop += pay; } }
    for (const w of x.list) if (w.state === 'open' && r.chance(way.listed / 4 * 1.6)) { const pay = offerFor(w, { damage: way.dent * r.range(0, 1.5), heat: heat(), mark: { chased: r.chance(way.chased) } }).pay; w.state = 'done'; took += pay; sum.listed += pay; }
    const had = s.state.bank; if (r.chance(way.jobs)) deliverOrder(s, addOrder(s, b, r), way.skill); sum.jobs += s.state.bank - had;
    // Caught, or in a bait car: the day's money goes, and a few hundred with it.
    if (r.chance(way.caught) || (!way.looks && day % 9 === 8 && r.chance(0.5))) sum.lost += took + 300;
  }
  return { ...sum, total: sum.chop + sum.parts + sum.listed + sum.jobs - sum.lost };
}
describe('thirty days', () => {
  it('pays a careful thief most, with the fewest cars', () => {
    const N = 24, mean = Object.fromEntries(Object.entries(WAYS).map(([k, w]) => { const all = Array.from({ length: N }, (_, i) => month(w, i + 1)), keys = Object.keys(all[0]) as (keyof (typeof all)[0])[]; return [k, Object.fromEntries(keys.map(q => [q, Math.round(all.reduce((n, a) => n + a[q], 0) / N)]))]; }));
    expect(mean.careful.total).toBeGreaterThan(mean.average.total * 1.15); expect(mean.average.total).toBeGreaterThan(mean.careless.total * 1.3); expect(mean.careful.total).toBeLessThan(50000);
  });
});

describe('Made to order', () => {
  it('starts with a list and is won by one clean car', () => {
    const it = SCENARIOS.find(s => s.id === 'order')!, sim = tourSim(it.start); beginRun(sim, it); const g = street(0, sim); setScene(g, it.start); run(g, 0.6); expect(advanceRun(sim)).toEqual([]); expect(of(sim).list.length).toBeGreaterThan(1);
    const w = of(sim).list[0]; expect(handOver(sim, { kind: w.kind, damage: 0, heat: 0, mark: { paint: w.paint } }, 5).clean).toBe(true); expect(advanceRun(sim).map(t => t.id)).toContain('order.goal');
  });
});
