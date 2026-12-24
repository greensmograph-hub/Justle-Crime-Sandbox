import { expect, it } from 'vitest';
import type { Game, Input } from '../src/game/game';
import { CHECKS } from '../src/tour/checks';
import { setScene, tourSim } from '../src/tour/run';
import { street } from './street';
import { SPECS, driveCar, type Motion, type Pedals } from '../src/game/carPhysics';
import { throughCar } from '../src/game/ballistics';
import type { Car } from '../src/game/traffic';
import { loadCars, UNIT } from '../src/render/carModels';
import { fresh } from '../src/sim/damage';
import { carWorth } from '../src/sim/data';
import { KIND } from '../src/render/vehicles';

const BIKES = ['roadster', 'sportbike', 'steambike'] as const;
const bike = (kind: (typeof BIKES)[number], v: number): Motion => ({ kind, x: 0, z: 0, yaw: 0, vx: 0, vz: -v, spin: 0, speed: v, steer: 0, y: 0, pitch: 0, roll: 0, vy: 0, vp: 0, vr: 0, turnF: 0, turnR: 0, skid: 0, braking: false, reversing: false, damage: 0 });
const run = (c: Motion, seconds: number, p: Partial<Pedals>) => { for (let i = 0; i < seconds * 60; i++) driveCar(c, SPECS[c.kind], { gas: 0, steer: 0, handbrake: false, burnout: false, ...p }, 1 / 60); };

it.each(BIKES)('%s leans into a bend, each way, and stands up again', kind => {
  for (const way of [1, -1]) {
    const c = bike(kind, 14); run(c, 1.2, { gas: 1, steer: way });
    // Right is positive steer, and a positive roll tips to the left.
    expect(c.roll * way).toBeLessThan(-0.25); expect(Math.abs(c.roll)).toBeLessThan(0.75);
    run(c, 4, { gas: 1 }); expect(Math.abs(c.roll)).toBeLessThan(0.02);
  }
});
it('keeps the models light, on the ground and the size they ride at', async () => {
  const m = await loadCars();
  for (const kind of BIKES) {
    const k = m.kinds[kind], s = SPECS[kind], box = (k.far.computeBoundingBox(), k.far.boundingBox!);
    expect(k.far.index!.count / 3).toBeLessThanOrEqual(850); expect(k.parts).toEqual([]);
    expect(Math.abs((box.max.z - box.min.z) * UNIT - s.len)).toBeLessThan(0.15); expect(Math.abs(box.min.y * UNIT)).toBeLessThan(0.05); expect(Math.abs(box.max.y * UNIT - s.tall)).toBeLessThan(0.05);
    expect(KIND[kind].skins).toHaveLength(3); for (const skin of KIND[kind].skins) expect(skin).toBeLessThan(m.layers);
  }
});
it('has no glass to shoot out, and is worth less than a car in parts', () => {
  const c = { ...bike('sportbike', 0), harm: fresh() } as Car;
  const hit = throughCar(c, -3, 0.9, 0, 6, 0, 0); expect(hit).not.toBeNull(); expect(hit!.pane).toBeUndefined();
  expect(carWorth({ bike: true })).toBeLessThan(carWorth({}));
});

const still: Input = { x: 0, z: 0, run: false, jump: false, brake: false, up: 0, crouch: false };
const scene = () => { const go = CHECKS.find(c => c.id === 'motorcycles')!.go!, g = street(0, tourSim(go)); setScene(g, go); return g; };
const play = (g: Game, seconds: number, i: Partial<Input> = {}) => { for (let t = 0; t < seconds; t += 1 / 30) g.update(1 / 30, { ...still, ...i }); };
const nearest = (g: Game) => g.traffic.cars.filter(c => SPECS[c.kind].bike && c.mode === 'parked').sort((a, b) => Math.hypot(a.x - g.player.x, a.z - g.player.z) - Math.hypot(b.x - g.player.x, b.z - g.player.z))[0];

it('is ridden from the kerb, and a hard crash throws the rider and lays it down', () => {
  const g = scene(), c = nearest(g);
  g.player.x = c.x + Math.cos(c.yaw) * -1.2; g.player.z = c.z - Math.sin(c.yaw) * -1.2; g.player.yaw = Math.atan2(c.x - g.player.x, c.z - g.player.z) + Math.PI; g.player.pitch = -0.6;
  g['aim'](); expect(g.target?.label).toMatch(/^Steal the /);
  c.stolen = c.open = true; g['aim'](); expect(g.target?.label).toBe('Ride'); g.use(); expect(g.driving).toBe(c);
  // Straight at the front of the building it is parked outside.
  const l = g.city.lots[g.city.home]; c.yaw = Math.atan2(c.x - (l.x0 + l.x1) / 2, c.z - (l.z0 + l.z1) / 2); c.vx = -Math.sin(c.yaw) * 16; c.vz = -Math.cos(c.yaw) * 16; c.speed = 16;
  const health = g.sim.state.health; play(g, 3, { z: -1 });
  expect(g.driving).toBeNull(); expect(c.down).toBe(true); expect(g.sim.state.health).toBeLessThan(health);
  // Back on their feet, and neither has gone far.
  expect(g.flung).toBeNull(); expect(Math.hypot(g.player.x - c.x, g.player.z - c.z)).toBeLessThan(9); expect(Math.hypot(c.vx, c.vz)).toBeLessThan(0.2);
});
it('leaves a loaded car as the player\'s own while they ride', () => {
  const g = scene(), bike = nearest(g), car = g.traffic.cars.find(c => !SPECS[c.kind].bike && c.kind !== 'wreck' && c.mode === 'parked')!;
  g.lastCar = car; g.sim.state.trunk = [{ item: 'soil', furn: null, n: 2 }];
  bike.stolen = bike.open = true; g.player.x = bike.x + Math.cos(bike.yaw) * -1.2; g.player.z = bike.z - Math.sin(bike.yaw) * -1.2; g.player.yaw = Math.atan2(bike.x - g.player.x, bike.z - g.player.z) + Math.PI; g.player.pitch = -0.6;
  g['aim'](); g.use(); expect(g.driving).toBe(bike); expect(g.lastCar).toBe(car); expect(g.sim.state.trunk).toHaveLength(1);
});
it('throws the rider through the air first, and takes no orders until they are up', () => {
  const g = scene(), c = nearest(g);
  c.stolen = c.open = true; g.player.x = c.x + Math.cos(c.yaw) * -1.2; g.player.z = c.z - Math.sin(c.yaw) * -1.2; g.player.yaw = Math.atan2(c.x - g.player.x, c.z - g.player.z) + Math.PI; g.player.pitch = -0.6;
  g['aim'](); g.use(); const l = g.city.lots[g.city.home]; c.yaw = Math.atan2(c.x - (l.x0 + l.x1) / 2, c.z - (l.z0 + l.z1) / 2); c.vx = -Math.sin(c.yaw) * 16; c.vz = -Math.cos(c.yaw) * 16; c.speed = 16;
  let high = 0; for (let t = 0; t < 1.2; t += 1 / 30) { play(g, 1 / 30, { z: -1 }); if (g.flung) high = Math.max(high, g.flung.y - g.ground(g.flung.x, g.flung.z)); }
  expect(g.flung).not.toBeNull(); expect(high).toBeGreaterThan(0.8); g.use(); expect(g.driving).toBeNull();
});
it('does not slide its back wheel out under power', () => {
  const c = bike('sportbike', 19); let most = 0;
  for (let i = 0; i < 150; i++) { run(c, 1 / 60, { gas: 1, steer: 1 }); const s = Math.sin(c.yaw), k = Math.cos(c.yaw); most = Math.max(most, Math.abs(Math.atan2(c.vx * k - c.vz * s, -c.vx * s - c.vz * k))); }
  expect(most).toBeLessThan(0.17);
});
