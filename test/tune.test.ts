import { expect, it } from 'vitest';
import { SPECS, driveCar, specWith, KINDS, type CarKind, type Motion, type Pedals } from '../src/game/carPhysics';
import { Spray, Timing, carAt, enterBay, leaveBay, tryOn } from '../src/game/tune';
import { me, ridePrice } from '../src/sim/needs';
import { PARTS, PART_KEYS, TUNE, carShow, fitPart, lookPrice, restyle, tuneStyle, tuneUp, type Tune } from '../src/sim/tune';
import { Sim, type State } from '../src/sim/sim';
import { loadCars, SKIN } from '../src/render/carModels';
import { KIND } from '../src/render/vehicles';
import { CHECKS } from '../src/tour/checks';
import { setScene, tourSim } from '../src/tour/run';
import { street } from './street';

const scene = () => { const go = CHECKS.find(c => c.id === 'car-workshop')!.go!, g = street(0, tourSim(go)); setScene(g, go); const c = g.traffic.bought()!, b = g.sim.state.biz.find(b => g.sim.kind(b) === 'chop' && carAt(g, b))!; return { g, c, b, s: g.sim }; };
const best: Tune = { parts: { engine: 3, tires: 2, brakes: 2, springs: 2 }, tuned: 1 };
const car = (kind: CarKind, v = 0): Motion => ({ kind, x: 0, z: 0, yaw: 0, vx: 0, vz: -v, spin: 0, speed: v, steer: 0, y: 0, pitch: 0, roll: 0, vy: 0, vp: 0, vr: 0, turnF: 0, turnR: 0, skid: 0, braking: false, reversing: false, damage: 0 });
const run = (c: Motion, t: Tune | undefined, seconds: number, p: Partial<Pedals>) => { for (let i = 0; i < seconds * 60; i++) driveCar(c, specWith(c.kind, t), { gas: 0, steer: 0, handbrake: false, burnout: false, ...p }, 1 / 60); };

it('shows a look before it is paid for, and takes it off again', () => {
  const { g, c, b, s } = scene(), cash = s.state.dirty; enterBay(g, b, c);
  tryOn(g, { paint: 4, neon: 1 }); expect(c.tune?.paint).toBe(4); expect(me(s).ride!.tune).toBeUndefined(); leaveBay(g); expect(c.tune).toBeUndefined(); expect(s.state.dirty).toBe(cash);
});
it('charges for what is new, keeps the parts, and lasts through a save', () => {
  const { g, c, b, s } = scene(); let cash = s.state.dirty; const paid = () => { const n = cash - s.state.dirty; cash = s.state.dirty; return n; };
  expect(restyle(s, b, false, { paint: 4, finish: 0, neon: 1 }).ok).toBe(true); expect(paid()).toBe(TUNE.paint + TUNE.neon);
  expect(lookPrice(s, b, false, { paint: 4, finish: 0, neon: 1 })).toBe(0); expect(restyle(s, b, false, { paint: 4, finish: 0 }).ok).toBe(true); expect(paid()).toBe(0); expect(me(s).ride!.tune!.neon).toBeUndefined();
  for (const step of PARTS.engine.steps) { expect(fitPart(s, b, false, 'engine').ok).toBe(true); expect(paid()).toBe(step.cost); }
  expect(fitPart(s, b, false, 'engine').ok).toBe(false); expect(tuneUp(s, b, false).ok).toBe(true); expect(tuneUp(s, b, false).ok).toBe(false); expect(tuneUp(s, b, false, 0.2).ok).toBe(true); expect(me(s).ride!.tune!.tuned).toBe(TUNE.hiredTune);
  const saved = me(new Sim(JSON.parse(JSON.stringify(g.snapshot())) as State)).ride!; expect(saved.tune).toEqual({ paint: 4, finish: 0, coat: TUNE.hiredCoat, parts: { engine: 3 }, tuned: TUNE.hiredTune });
  leaveBay(g); expect(c.kind).toBe('coupe');
});
it('leaves neon and the race engine to chop shops, and window film to cars', () => {
  const { b, s } = scene(), garage = s.state.biz.find(q => s.kind(q) === 'garage')!; garage.faction = -1; garage.status = 'free';
  expect(restyle(s, garage, false, { neon: 0 }).ok).toBe(false); expect(fitPart(s, garage, false, 'engine').ok).toBe(true); expect(fitPart(s, garage, false, 'engine').ok).toBe(true); expect(fitPart(s, garage, false, 'engine').ok).toBe(false);
  expect(restyle(s, b, true, { tint: 0 }).ok).toBe(false); expect(restyle(s, b, true, { rims: 0, paint: 2 }).ok).toBe(true);
  s.state.dirty = 0; expect(restyle(s, b, false, { paint: 5 }).ok).toBe(false); expect(fitPart(s, b, false, 'tires').ok).toBe(false);
});
it('never pays back what the work cost', () => {
  const { b, s } = scene(), plain = ridePrice(s, 'limo'), before = s.state.dirty; restyle(s, b, false, { paint: 4, rims: 5 }); for (const p of PART_KEYS) for (const _ of PARTS[p].steps) fitPart(s, b, false, p);
  const back = plain - ridePrice(s, 'limo'); expect(back).toBeGreaterThan(200); expect(back).toBeLessThan((before - s.state.dirty) / 2);
});
it('makes a car showier, and a bad paint job does the opposite', () => {
  expect(tuneStyle(undefined)).toBe(0); expect(tuneStyle({ paint: 1, coat: 0.1 })).toBeLessThan(0); expect(tuneStyle({ paint: 1, coat: 1, finish: 2, stripe: 0, rims: 5, tint: 0, neon: 0 })).toBeLessThanOrEqual(TUNE.style);
  expect(carShow('sedan', 0, true, { rims: 4 })).toBeGreaterThan(carShow('sedan', 0, true)); expect(carShow('hatch', 0, true, { paint: 0, coat: 0 })).toBeGreaterThanOrEqual(0); expect(carShow('sedan', 1, true, { rims: 4 })).toBe(0);
});
it.each(KINDS.filter(k => ['roadster', 'cruiser', 'steambike', 'offroad', 'vintage', 'sportbike', 'coupe', 'limo', 'compact', 'gt'].includes(k)))('%s goes faster with everything on it, and still drives', kind => {
  expect(specWith(kind, undefined)).toBe(SPECS[kind]); expect(specWith(kind, { paint: 3 })).toBe(SPECS[kind]);
  const stock = car(kind), quick = car(kind); run(stock, undefined, 4, { gas: 1 }); run(quick, best, 4, { gas: 1 }); expect(quick.speed).toBeGreaterThan(stock.speed * 1.08);
  const a = car(kind, 20), b = car(kind, 20); run(a, undefined, 1, { gas: -1 }); run(b, best, 1, { gas: -1 }); expect(b.speed).toBeLessThan(a.speed - 1.5);
  const bend = car(kind, 18); run(bend, best, 2, { gas: 1, steer: 1 }); run(bend, best, 2.5, { gas: 1 }); expect(Math.abs(bend.spin)).toBeLessThan(0.2); expect(Math.abs(bend.roll)).toBeLessThan(0.1);
});
it('finds the paint on every car that can be bought, and never on its glass', async () => {
  const m = await loadCars(), size = SKIN * SKIN * 4;
  for (const kind of ['roadster', 'cruiser', 'steambike', 'offroad', 'vintage', 'sportbike', 'coupe', 'limo', 'compact', 'gt']) for (const l of KIND[kind].skins) {
    const marks = m.skins.subarray(l * size, (l + 1) * size).filter((_, i) => i % 4 === 3), paint = marks.filter(v => v === 255).length / marks.length; expect(paint, kind).toBeGreaterThan(0.04); expect(paint, kind).toBeLessThan(0.8); expect(m.coat[l]).toBeGreaterThan(0.05);
    if (!SPECS[kind as CarKind].bike) expect(marks.some(v => v === 0), kind).toBe(true);
  }
});

const dice = (n: number) => () => (n = (n * 16807) % 2147483647) / 2147483647;
/** Sweeps from side to side, a row at a time. */
function sweep(j: Spray, across: number) { let t = 0; j.press(true); while (!j.done && t < 40) { t += 1 / 60; const n = t / across, row = Math.floor(n) % 6, k = n % 1; j.x = Math.floor(n) % 2 ? 1 - k : k; j.y = 0.14 + row * 0.15; if (j.covered > 0.985) j.press(false); j.step(1 / 60); } return j.score; }
it('rewards even sweeps, and runs where the can stays put', () => {
  for (const bike of [false, true]) { expect(sweep(new Spray(bike, 1, dice(5)), 1.1), String(bike)).toBeGreaterThan(0.8); }
  const lazy = new Spray(false, 1, dice(7)); lazy.x = 0.5; lazy.press(true); for (let i = 0; i < 60 * 20; i++) lazy.step(1 / 60); expect(lazy.done).toBe(true); expect(lazy.runs.length).toBeGreaterThan(5); expect(lazy.score).toBeLessThan(0.15);
});
it('tunes well when each cylinder is locked on its mark, and badly by hammering the button', () => {
  const play = (aim: boolean, seed: number) => { const j = new Timing(1, dice(seed)); for (let i = 0; i < 60 * 50 && !j.done; i++) { j.step(1 / 60); if (aim ? Math.abs(j.needle - j.spot[Math.min(3, j.set.length)]) < 0.03 : i % 25 === 0) { j.press(true); j.press(false); } } return j.score; };
  let good = 0, bad = 0; for (let s = 1; s <= 20; s++) { good += play(true, s * 77) / 20; bad += play(false, s * 77) / 20; } expect(good).toBeGreaterThan(0.95); expect(bad).toBeLessThan(0.5);
});
