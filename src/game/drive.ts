import type { PerspectiveCamera } from 'three';
import type { Game, Input, Near, Target } from './game';
import type { Car } from './traffic';

/** The player and cars: getting in, driving, the view from the car, and what can be done with one from outside. */
export function enterCar(g: Game, c: Car) {
  if (c.mode === 'traffic') { const a = g.crowd.make('civ', c.x + Math.cos(c.yaw) * -1.8, c.z + Math.sin(c.yaw) * 1.8, null); a.mode = 'flee'; a.hold = 10; }
  if (!c.stolen) { c.stolen = true; g.commit(7); g.sim.state.trunk = c === g.lastCar ? g.sim.state.trunk : []; }
  c.mode = 'player'; g.driving = c; g.lastCar = c; g.player.yaw = c.yaw; g.player.pitch = 0; g.sfx('door');
}
export function leaveCar(g: Game) {
  const c = g.driving; if (!c) return;
  const side = { x: c.x - Math.cos(c.yaw) * 1.7, z: c.z + Math.sin(c.yaw) * 1.7 };
  g.walls.resolve(side, 0.35, 0); Object.assign(g.player, side); c.mode = 'parked'; c.speed = 0; g.driving = null; g.sfx('door');
}
/** One frame at the wheel. */
export function driveStep(g: Game, i: Input, dt: number) {
  const p = g.player;
  const c = g.driving!; g.traffic.drive(c, -i.z, i.x, i.brake, dt); p.yaw += c.yaw - (g.carYaw ?? c.yaw); g.carYaw = c.yaw;
  p.x = c.x; p.z = c.z; p.y = 0; p.lag = 0;
}
/** What the player can do with a car while standing next to it. */
export function carTargets(g: Game, near: Near, out: Target[]) {
  const s = g.sim.state;
  if (!s.hand) for (const c of g.traffic.cars) if (near(c.x, c.z, 3)) out.push({ x: c.x, y: 0.9, z: c.z, reach: 3.2, label: c === g.lastCar ? 'Drive' : c.mode === 'traffic' ? 'Drag the driver out' : 'Steal the car', act: () => enterCar(g, c), alt: c === g.lastCar ? { label: 'Open the trunk', act: () => g.hooks.trunk() } : undefined });
  if (s.hand && g.lastCar && near(g.lastCar.x, g.lastCar.z, 3)) out.push({ x: g.lastCar.x, y: 0.9, z: g.lastCar.z, reach: 3.2, label: 'Put it in the trunk', act: () => g.say(g.sim.toTrunk()) });
}
/** The view while driving. */
export function driveCamera(g: Game, camera: PerspectiveCamera, _dt: number) {
  const c = g.driving!, p = g.player; camera.position.set(c.x - Math.cos(c.yaw) * 0.35, 1.24, c.z + Math.sin(c.yaw) * 0.35); camera.rotation.set(p.pitch, p.yaw, 0);
}
