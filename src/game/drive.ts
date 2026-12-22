import type { PerspectiveCamera } from 'three';
import { clamp, wrapAngle } from '../core/rng';
import { HotWire } from '../ui/hotwire';
import { SPECS } from './carPhysics';
import type { Game, Input, Near, Target } from './game';
import { SlimJim, WireUp } from './theft';
import type { Car } from './traffic';

/** The player and cars: getting in, driving, the view from behind, and what can be done with one from outside. */
export function enterCar(g: Game, c: Car) {
  if (c.mode === 'traffic') {
    const a = g.crowd.make('civ', c.x + Math.cos(c.yaw) * -1.8, c.z + Math.sin(c.yaw) * 1.8, null); a.mode = 'flee'; a.hold = 10;
    c.open = true; c.mode = 'parked'; c.speed = c.vx = c.vz = c.spin = 0; c.knocked = false; takeCar(g, c); g.commit(7);
  }
  sitIn(g, c);
}
/** It is the player's car now, with nothing in the trunk. */
function takeCar(g: Game, c: Car) { c.stolen = true; c.alarm = 0; if (c !== g.lastCar) g.sim.state.trunk = []; g.lastCar = c; }
function sitIn(g: Game, c: Car) {
  c.mode = 'player'; c.knocked = false; g.driving = c; if (c.stolen) g.lastCar = c; g.player.yaw = c.yaw; g.player.pitch = 0; g.carYaw = null; g.sfx('door');
}
/** First the door, then the wires. Getting it wrong three times sets the alarm off, and people look round. */
export function breakIn(g: Game, c: Car) {
  if (c.open) { sitIn(g, c); hotWire(g, c); return; }
  g.startMini(new HotWire(new SlimJim(SPECS[c.kind].lock), n => g.sfx(n)), o => {
    if (o === 'won') { c.open = true; g.commit(7); sitIn(g, c); hotWire(g, c); } else if (o === 'lost') alarm(g, c);
  });
}
function hotWire(g: Game, c: Car) {
  g.startMini(new HotWire(new WireUp(SPECS[c.kind].lock), n => g.sfx(n)), o => {
    if (o === 'won') { takeCar(g, c); g.hooks.toast(`The ${SPECS[c.kind].name} is running`, 'good'); return; }
    if (o === 'lost') alarm(g, c);
    if (g.driving === c) leaveCar(g);
  });
}
function alarm(g: Game, c: Car) { c.alarm = 12; g.sfx('horn'); g.hooks.toast('You set the alarm off', 'bad'); g.commit(4); }

/** Too fast to step out. */
const JUMP = 5;
export function leaveCar(g: Game, asked = false) {
  const c = g.driving; if (!c) return;
  if (asked && Math.hypot(c.vx, c.vz) > JUMP) { g.hooks.toast('Slow down first', 'bad'); return; }
  const w = SPECS[c.kind].wide / 2 + 0.8;
  // The driver's side, or the other one when that is against a wall.
  for (const s of [-w, w]) { const q = { x: c.x + Math.cos(c.yaw) * s, z: c.z - Math.sin(c.yaw) * s }, at = { ...q }; const hit = g.walls.resolve(q, 0.35, 0); Object.assign(g.player, q); if (!hit || Math.hypot(q.x - at.x, q.z - at.z) < 0.4) break; }
  g.player.yaw = c.yaw; g.player.pitch = 0; g.player.y = g.ground(g.player.x, g.player.z);
  c.mode = 'parked'; c.knocked = true; c.skid = 0; c.braking = c.reversing = false; g.driving = null; g.sfx('door');
}
/** One frame at the wheel. */
export function driveStep(g: Game, i: Input, dt: number) {
  const p = g.player, c = g.driving!;
  g.traffic.drive(c, { gas: c.stolen ? -i.z : 0, steer: i.x, handbrake: i.brake, burnout: i.run && c.stolen }, dt);
  if (g.driving !== c) return; // the crash put the player in hospital
  p.x = c.x; p.z = c.z; p.y = 0; p.lag = 0; behind = i.up < 0;
}
/** What the player can do with a car while standing next to it. */
export function carTargets(g: Game, near: Near, out: Target[]) {
  const s = g.sim.state;
  if (!s.hand) for (const c of g.traffic.cars) if (near(c.x, c.z, 3.2)) {
    const own = c === g.lastCar, label = own || c.stolen ? 'Drive' : c.mode === 'traffic' ? 'Drag the driver out' : c.open ? 'Hot-wire the car' : `Break into the ${SPECS[c.kind].name}`;
    out.push({ x: c.x, y: 0.9, z: c.z, reach: 3.4, label, act: () => (c.stolen || c.mode === 'traffic' ? enterCar(g, c) : breakIn(g, c)), alt: own ? { label: 'Open the trunk', act: () => g.hooks.trunk() } : undefined });
  }
  if (s.hand && g.lastCar && near(g.lastCar.x, g.lastCar.z, 3.2)) out.push({ x: g.lastCar.x, y: 0.9, z: g.lastCar.z, reach: 3.4, label: 'Put it in the trunk', act: () => g.say(g.sim.toTrunk()) });
}

// ---------- the view from behind ----------
let behind = false;
const cam = { car: null as Car | null, yaw: 0, pitch: 0, /** Where the view was left last frame, to notice the mouse. */ lookYaw: 0, lookPitch: 0, idle: 9, dist: 6, blend: 0, shake: 0, damage: 0 };
const REST = -0.16, WIDE = 58;
/**
 * A chase camera. It trails the car's turn, so a slide shows the side of the car. The mouse looks around, and the view
 * settles behind the car again once the mouse is left alone. It shortens when a wall is in the way.
 */
export function driveCamera(g: Game, camera: PerspectiveCamera, dt: number) {
  const c = g.driving!, p = g.player, s = SPECS[c.kind], v = Math.hypot(c.vx, c.vz);
  if (cam.car !== c) Object.assign(cam, { car: c, yaw: c.yaw, pitch: REST, lookYaw: p.yaw, lookPitch: p.pitch, idle: 9, dist: 1.2, damage: c.damage, shake: 0 });
  // `player.yaw` and `player.pitch` are the view itself, so whatever the mouse added since last frame is the player looking.
  const dy = wrapAngle(p.yaw - cam.lookYaw), dp = p.pitch - cam.lookPitch;
  if (Math.abs(dy) + Math.abs(dp) > 1e-5) { cam.idle = 0; cam.yaw += dy; cam.pitch = clamp(cam.pitch + dp, -1.1, 0.25); } else cam.idle += dt;
  const turned = g.carYaw === null ? 0 : wrapAngle(c.yaw - g.carYaw); g.carYaw = c.yaw;
  if (cam.idle < 1.1) cam.yaw += turned; // looking around rides along with the car
  else {
    // Aim part way between where the car points and where it is going.
    const going = c.speed > 4 ? wrapAngle(Math.atan2(-c.vx, -c.vz) - c.yaw) : 0, k = 1 - Math.exp(-dt * (v < 0.5 ? 1.5 : 4.2));
    cam.yaw += wrapAngle(c.yaw + clamp(going, -0.9, 0.9) * 0.45 - cam.yaw) * k; cam.pitch += (REST - cam.pitch) * (1 - Math.exp(-dt * 3));
  }
  cam.yaw = wrapAngle(cam.yaw); p.yaw = cam.lookYaw = cam.yaw; p.pitch = cam.lookPitch = cam.pitch;

  if (c.damage > cam.damage + 0.01) cam.shake = Math.min(0.5, 0.12 + (c.damage - cam.damage) * 3); cam.damage = c.damage; cam.shake *= Math.exp(-dt * 6);
  const yaw = cam.yaw + (behind ? Math.PI : 0), cp = Math.cos(cam.pitch), hx = c.x, hy = s.tall + 0.45, hz = c.z;
  const bx = Math.sin(yaw) * cp, by = -Math.sin(cam.pitch), bz = Math.cos(yaw) * cp, want = s.len * 0.62 + 3.1 + Math.min(1.3, v * 0.045);
  const room = Math.max(0.6, g.walls.ray(hx, hy, hz, bx, by, bz, want + 0.35) - 0.35);
  cam.dist = Math.min(room, cam.dist + (want - cam.dist) * (1 - Math.exp(-dt * 5)));
  const shake = cam.shake * 0.25, r = () => (Math.random() - 0.5) * shake;
  camera.position.set(hx + bx * cam.dist + r(), Math.max(0.35, hy + by * cam.dist + r()), hz + bz * cam.dist + r());
  camera.rotation.set(cam.pitch, yaw, 0);
  lens(camera, WIDE + Math.min(12, v * 0.38));
}
let base = 0;
function lens(camera: PerspectiveCamera, fov: number) { base ||= camera.fov; if (Math.abs(camera.fov - fov) > 0.05) { camera.fov = fov; camera.updateProjectionMatrix(); } }
/** Hands the camera back once the player is on foot. */
export function restoreLens(camera: PerspectiveCamera) { cam.car = null; if (base) { lens(camera, base); base = 0; } }
