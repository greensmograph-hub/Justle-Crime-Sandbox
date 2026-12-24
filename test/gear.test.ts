import { expect, it } from 'vitest';
import { BULLET, SHARE, batter, beatOut, bodywork, fresh, newWheel } from '../src/sim/damage';
import { SPECS, specWith } from '../src/game/carPhysics';
import { Dents, Wheel, bare, dented, gearPlay, listening, outside, searchCar } from '../src/game/gear';
import { enterCar, leaveCar } from '../src/game/drive';
import { patience } from '../src/game/heist';
import { me } from '../src/sim/needs';
import { GEAR_KEYS, PARTS, TUNE, fitPart, tuneStyle } from '../src/sim/tune';
import { CHECKS } from '../src/tour/checks';
import { setScene, tourSim } from '../src/tour/run';
import { street } from './street';

const scene = (id: string) => { const go = CHECKS.find(c => c.id === id)!.go!, g = street(0, tourSim(go)); setScene(g, go); return { g, s: g.sim, c: g.traffic.bought()! }; };
const dice = (n: number) => () => (n = (n * 16807) % 2147483647) / 2147483647;

it('hides the hottest crates from a search and loses the rest', () => {
  const { g, s, c } = scene('car-extras'); expect(g.lastCar).toBe(c); me(s).arrest = 'medium';
  const says = searchCar(g); expect(says).toContain('missed the 2'); expect(says).toContain('took 1 crate,');
  expect(s.state.trunk.map(q => q.item).sort()).toEqual(['chip', 'snacks', 'soil', 'weed']); expect(s.state.trunk.find(q => q.item === 'weed')!.n).toBe(10);
  // What is left is all hidden or legal, so a second search finds nothing more.
  expect(searchCar(g)).toContain('missed'); expect(s.state.trunk.length).toBe(4);
});
it('takes everything illegal without a compartment, and leaves a car streets away alone', () => {
  const { g, s, c } = scene('car-extras'); me(s).arrest = 'medium'; delete c.tune!.parts!.stash; g.player.x += 200; expect(searchCar(g)).toBe(''); expect(s.state.trunk.length).toBe(5);
  g.player.x -= 200; searchCar(g); expect(s.state.trunk.map(q => q.item)).toEqual(['soil', 'snacks']);
});
it('stops most of a bullet, and keeps run-flats on', () => {
  const { g, c } = scene('car-extras'), plain = g.traffic.park(c.x + 40, c.z, c.yaw, 'coupe')!, s = SPECS.coupe;
  for (let i = 0; i < 8; i++) for (const q of [c, plain]) g.traffic.shoot(q, 30, -s.wide / 2, -s.front, { low: true, pane: 2 });
  expect(plain.harm.tires[0]).toBe(1); expect(c.harm.tires[0]).toBeLessThan(1); expect(c.harm.glass[2]).toBe(0); expect(plain.harm.glass[2]).toBe(2); expect(c.damage).toBeLessThan(plain.damage / 2); expect(BULLET.tire).toBeGreaterThan(0);
  for (let i = 0; i < 30; i++) g.traffic.knock(c, 14, s.front, 1, 0); expect(Math.max(...c.harm.tires)).toBeLessThan(1);
  expect(specWith('coupe', c.tune).power).toBeCloseTo(s.power * 0.9);
});
it('plays on when the player steps out, and T turns it off', () => {
  const { g, c } = scene('car-extras'); enterCar(g, c); expect(g.driving).toBe(c); expect(listening(g)).toBe(true); const quick = patience(g); g.radio = 2; leaveCar(g, true); expect(c.loud).toBe(2); expect(patience(g)).toBeGreaterThan(quick);
  expect(gearPlay.key!(g, 'KeyT')).toBe(true); expect(c.loud).toBeUndefined(); expect(gearPlay.key!(g, 'KeyT')).toBe(true); expect(c.loud).toBe(2); g.player.x += 30; expect(gearPlay.key!(g, 'KeyT')).toBe(false);
});
it('marks officers near the car on the map, only while driving', () => {
  const { g, c } = scene('car-extras'), cop = g.crowd.list.find(a => a.kind === 'cop')!; gearPlay.step!(g, 1); expect(cop.tagged).toBeFalsy(); enterCar(g, c); gearPlay.step!(g, 1); expect(cop.tagged).toBe(true);
});
it('has neighbors call about loud music at night, and not by day', () => {
  const { g, s, c } = scene('car-extras'), d = s.city.corners.reduce((a, b) => ((a.x - c.x) ** 2 + (a.z - c.z) ** 2 <= (b.x - c.x) ** 2 + (b.z - c.z) ** 2 ? a : b)).district; s.city.districts[d].kind = 'suburb'; c.loud = 1;
  const hours = (from: number) => { s.state.hour = from; s.state.heat[d] = 10; for (let i = 0; i < 30; i++) { gearPlay.step!(g, 0.1); s.state.hour += 0.05; } return s.state.heat[d] - 10; };
  expect(hours(12)).toBe(0); expect(hours(1)).toBeGreaterThan(0.5); c.loud = undefined; expect(hours(1)).toBe(0);
});
it('sells each extra where it should, and only a scanner for a motorcycle', () => {
  const { s, g } = scene('car-workshop'), chop = s.state.biz.find(b => s.kind(b) === 'chop')!, garage = s.state.biz.find(b => s.kind(b) === 'garage')!; for (const b of [chop, garage]) { b.faction = -1; b.status = 'free'; } s.state.dirty = 20000;
  expect(fitPart(s, garage, false, 'stash').ok).toBe(false); expect(fitPart(s, garage, false, 'scanner').ok).toBe(false); expect(fitPart(s, garage, false, 'armor').ok).toBe(true); expect(fitPart(s, garage, false, 'armor').ok).toBe(false);
  for (const p of GEAR_KEYS) if (p !== 'scanner') expect(fitPart(s, chop, true, p).ok, p).toBe(false); expect(fitPart(s, chop, true, 'scanner').ok).toBe(true);
  for (const _ of PARTS.sound.steps) expect(fitPart(s, garage, false, 'sound').ok).toBe(true); expect(tuneStyle({ parts: { sound: 3 } })).toBe(3.5); expect(g.traffic.bought()).toBeTruthy();
});

it('beats dents out in proportion, and never more than was dented', () => {
  const h = fresh(); let d = 0; for (let i = 0; i < 12; i++) { d = Math.min(1, d + 0.05); batter(h, { len: 4.6, wide: 1.8, front: 1.4, back: 1.4 }, d, 12, -1, -1); }
  const broken = d - bodywork(d, h), after = beatOut(d, h, 1); expect(after).toBeGreaterThanOrEqual(broken - 1e-9); expect(after).toBeLessThan(d); expect(beatOut(after, h, 0)).toBeCloseTo(after); expect(h.dents.length).toBe(0);
  const w = { ...fresh(), tires: [1, 0, 0, 0] }; expect(newWheel(0.3, w, 0, 0.9)).toBeCloseTo(0.3 - SHARE.tire); expect(w.tires[0]).toBe(0); w.tires[0] = 1; newWheel(0.3, w, 0, 0.1); expect(w.tires[0]).toBeGreaterThan(0.5); expect(w.tires[0]).toBeLessThan(1);
});
it('rewards keeping the beat, and not hammering the button', () => {
  const play = (aim: boolean, seed: number) => { const j = new Dents(1, dice(seed)); for (let i = 0; i < 60 * 40 && !j.done; i++) { j.step(1 / 60); if (aim ? Math.abs(j.due) < 0.03 : i % 8 === 0) { j.press(true); j.press(false); } } expect(j.done).toBe(true); return j.score; };
  expect(play(true, 5)).toBeGreaterThan(0.95); expect(play(false, 5)).toBeLessThan(0.4); const idle = new Dents(1, dice(3)); for (let i = 0; i < 60 * 40; i++) idle.step(1 / 60); expect(idle.done).toBe(true); expect(idle.score).toBe(0);
});
it('wants the nuts across from each other, and stopped in the green', () => {
  const play = (order: number[], stop: number) => { const j = new Wheel(1, dice(9)); for (const n of order) { expect(j.hit(`Digit${n}`)).toBe(true); expect(j.under).toBe(n - 1); j.press(true); while (j.turn < stop && j.held && j.on >= 0) j.step(1 / 60); j.press(false); } expect(j.done).toBe(true); return j; };
  const star = play([1, 3, 5, 2, 4], 0.75); expect(star.crooked).toBe(0); expect(star.score).toBeGreaterThan(0.95); const round = play([1, 2, 3, 4, 5], 0.75); expect(round.crooked).toBeGreaterThan(1); expect(round.score).toBeLessThan(0.6); expect(play([1, 3, 5, 2, 4], 1).score).toBeLessThan(0.2);
});
it('fixes the car outside: the spare once, then the dents', () => {
  const { g, s, c } = scene('car-mend'), b = s.state.biz.find(q => s.kind(q) === 'chop' && outside(g, q))!; expect(b).toBeTruthy(); expect(dented(c)).toBe(true); expect(bare(c)).toBe(0); expect(c.harm.dents.length).toBe(4);
  const out: { label: string; act: () => void }[] = []; gearPlay.targets!(g, () => true, out as never); expect(out[0].label).toBe('Put the spare wheel on'); out[0].act(); const view = g.mini!.game as unknown as { job: Wheel; draw(): void }, j = view.job; view.draw = () => {};
  for (const n of [1, 3, 5, 2, 4]) { j.hit(`Digit${n}`); j.press(true); while (j.turn < 0.75) j.step(1 / 60); j.press(false); } for (let i = 0; i < 120 && g.mini; i++) g.update(1 / 60, { x: 0, z: 0, run: false, aim: false, jump: false, brake: false, up: 0, crouch: false } as never);
  expect(g.mini).toBeNull(); expect(bare(c)).toBe(-1); expect(c.harm.spent).toBe(true); expect(g.bay).toBeNull(); expect(c.damage).toBeCloseTo(0.42 - SHARE.tire, 2); expect(TUNE.wheel).toBeGreaterThan(0);
});
