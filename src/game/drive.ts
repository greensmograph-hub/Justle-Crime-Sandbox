import { foldAway, loadOf, pushed, withTop } from '../sim/dolly';
import { behindDoor } from './exporter';
import type { PerspectiveCamera } from 'three';
import { clamp, wrapAngle } from '../core/rng';
import { HotWire } from '../ui/hotwire';
import { frontDoor, hasTrunk, isDoor, isOpen, partsOf, swing, trunk } from './carDoors';
import { SPECS } from './carPhysics';
import { KIND } from '../render/vehicles';
import type { Game, Input, Near, Target } from './game';
import { SlimJim, WireUp } from './theft';
import type { Car } from './traffic';
import { grade } from '../sim/tune';
import { dexterity } from '../sim/needs';
import { fobCar, hasScanner } from '../sim/fobs';
import { scanFob } from './scan';
import { pedalStep } from './bicycles';
import { alarmOdds } from '../sim/hotcar';
import { took } from './hotcar';
import { nose } from './cartrouble';
import { robbed, stepOut } from './taxi';

/** The player and cars: getting in, driving, the view from behind, and what can be done with one from outside. */
export function enterCar(g: Game, c: Car) {
  if (c.mode === 'traffic') {
    robbed(g, c); const law = c.kind === 'police' || c.kind === 'riot', a = g.crowd.make(law ? 'cop' : 'civ', c.x + Math.cos(c.yaw) * -1.8, c.z + Math.sin(c.yaw) * 1.8, null); a.mode = law ? 'fight' : 'flee'; a.hold = 10;
    c.open = true; c.mode = 'parked'; c.speed = c.vx = c.vz = c.spin = 0; c.knocked = false; takeCar(g, c); if (law) g.setWanted(2); g.commit(7); c.seen = true; // the driver saw it, so it is reported at once
  }
  sitIn(g, c);
}
/** It is the player's car now, with nothing in the trunk. */
function takeCar(g: Game, c: Car) { c.stolen = true; c.alarm = 0; took(g, c); if (keeps(g, c)) return; if (c !== g.lastCar) g.sim.state.trunk = []; g.lastCar = c; }
/** A motorcycle has no trunk, so getting on one leaves a loaded car, and its load, as the player's. */
const keeps = (g: Game, c: Car) => SPECS[c.kind].bike && !!g.lastCar && g.lastCar !== c && g.sim.state.trunk.length > 0;
function sitIn(g: Game, c: Car) {
  c.down = false;
  swing(c, () => true, false); swing(c, frontDoor(-1), true, 0.35, 0.8); // the door you came in by falls shut behind you
  if (c.loud) { g.radio = c.loud; c.loud = undefined; }
  c.mode = 'player'; c.knocked = false; g.driving = c; if (c.stolen && !c.demo && c.crew === undefined && !keeps(g, c)) g.lastCar = c; g.player.yaw = c.yaw; g.player.pitch = 0; g.carYaw = null; g.sfx(SPECS[c.kind].bike ? 'pickup' : 'door');
}
/** First the door, then the wires. Getting it wrong three times sets the alarm off, and people look round. */
export function breakIn(g: Game, c: Car) {
  if (fobCar(c.kind)) { fobIn(g, c); return; }
  // Nothing to force on a motorcycle: straight to the wires.
  if (SPECS[c.kind].bike && !c.open) { c.open = true; if (g.commit(7)) c.seen = true; }
  if (c.open) { sitIn(g, c); hotWire(g, c); return; }
  g.startMini(new HotWire(new SlimJim(SPECS[c.kind].lock, Math.random, dexterity(g.sim)), n => g.sfx(n)), o => {
    if (o === 'won') { c.open = true; if (g.commit(7)) c.seen = true; sitIn(g, c); hotWire(g, c); tripped(g, c); } else if (o === 'lost') alarm(g, c);
  });
}
/** A car that locks by fob. The scanner's copy opens it, and then it takes the wires and the revs like any other. */
function fobIn(g: Game, c: Car) {
  if (c.open) { sitIn(g, c); hotWire(g, c); return; }
  if (!hasScanner(g.sim)) { g.sfx('tick'); g.hooks.toast(`The ${SPECS[c.kind].name} locks by key fob. You need a fob scanner, sold at phone and chop shops`, 'bad'); return; }
  scanFob(g, SPECS[c.kind].lock, o => {
    if (o === 'lost') alarm(g, c);
    if (o !== 'won') return;
    c.open = true; if (g.commit(7)) c.seen = true; g.hooks.toast(`The ${SPECS[c.kind].name} takes your copy of its fob. Now get it started`, 'good'); sitIn(g, c); hotWire(g, c); tripped(g, c);
  });
}
function hotWire(g: Game, c: Car) {
  g.startMini(new HotWire(new WireUp(SPECS[c.kind].lock, Math.random, dexterity(g.sim)), n => g.sfx(n)), o => {
    if (o === 'won') { takeCar(g, c); g.hooks.toast(`The ${SPECS[c.kind].name} is running`, 'good'); return; }
    if (o === 'lost') alarm(g, c);
    if (g.driving === c) leaveCar(g);
  });
}
/** Where a few cars have gone lately, the next one may well have an alarm. */
function tripped(g: Game, c: Car) { if (Math.random() < alarmOdds(g.sim, g.corner().district)) alarm(g, c); }
function alarm(g: Game, c: Car) { c.alarm = 12; g.sfx('horn'); g.hooks.toast('You set the alarm off', 'bad'); g.commit(4); c.seen = true; }

/** Too fast to step out. */
const JUMP = 5;
export function leaveCar(g: Game, asked = false) {
  if (g.riding) stepOut(g); const c = g.driving; if (!c) return;
  if (asked && Math.hypot(c.vx, c.vz) > JUMP) { g.hooks.toast('Slow down first', 'bad'); return; }
  const w = SPECS[c.kind].wide / 2 + 0.8;
  // The driver's side, or the other one when that is against a wall.
  for (const s of [-w, w]) { const q = { x: c.x + Math.cos(c.yaw) * s, z: c.z - Math.sin(c.yaw) * s }, at = { ...q }; const hit = g.walls.resolve(q, 0.35, c.y > 0.3 ? c.y : 0); Object.assign(g.player, q); if (!hit || Math.hypot(q.x - at.x, q.z - at.z) < 0.4) { swing(c, frontDoor(Math.sign(s)), true, 0.7, 0.7); break; } }
  g.player.yaw = c.yaw; g.player.pitch = 0; g.player.y = c.y > 0.3 ? g.traffic.floor(g.player.x, g.player.z, c.y) : g.ground(g.player.x, g.player.z);
  if (asked && g.radio && grade(c.tune, 'sound')) c.loud = g.radio; // the speakers play on
  c.mode = 'parked'; c.knocked = true; c.skid = 0; c.braking = c.reversing = false; g.driving = null; cam.car = null; g.sfx(SPECS[c.kind].bike ? 'pickup' : 'door');
}
/** One frame at the wheel. */
export function driveStep(g: Game, i: Input, dt: number) {
  const p = g.player, c = g.driving!; if (SPECS[c.kind].pedal) { behind = false; pedalStep(g, i, dt); return; }
  g.traffic.drive(c, { gas: c.stolen ? -i.z : 0, steer: i.x, handbrake: i.brake, burnout: i.run && c.stolen && !c.harm.burnt }, dt);
  if (c.hinges && Math.hypot(c.vx, c.vz) > 2.5) swing(c, isDoor, false); // doors blow shut
  if (g.driving !== c) return; // the crash put the player in hospital
  p.x = c.x; p.z = c.z; p.y = c.y > 0.3 ? c.y : 0; p.lag = 0; behind = i.up < 0;
}
/** What the player can do with a car while standing next to it: the body for driving, each side for the doors, the back for the trunk. */
export function carTargets(g: Game, near: Near, out: Target[]) {
  const s = g.sim.state, p = g.player, push = pushed(g.sim), load = push ? loadOf(g.sim, push).length : 0, both = !!s.hand || !!push;
  /** What is in the arms, the top crate off the hand truck, or the empty hand truck itself. */
  const stow = () => g.say(push && !load ? foldAway(g.sim) : withTop(g.sim, () => g.sim.toTrunk())), word = push ? load ? `Put a crate in the trunk · ${load} on the hand truck` : 'Put the hand truck in the trunk' : 'Put it in the trunk';
  for (const c of g.traffic.cars) {
    if (c.kind === 'wreck' || c.sale || c.unit !== undefined || c.mode === 'player' || c.mode === 'route' || c.mode === 'crew' || SPECS[c.kind].pedal || c.cab?.held || !near(c.x, c.z, 5) || behindDoor(g, c) || Math.abs(c.y - p.y) > 1.6) continue;
    const spec = SPECS[c.kind], own = c === g.lastCar, free = c.open || c.stolen, sn = Math.sin(c.yaw), cs = Math.cos(c.yaw), dx = p.x - c.x, dz = p.z - c.z, across = dx * cs - dz * sn, along = dx * sn + dz * cs;
    const spot = (x: number, y: number, z: number) => ({ x: c.x + x * cs + z * sn, y: c.y + y, z: c.z - x * sn + z * cs });
    if (spec.bike && both) continue; // no trunk, and both hands are needed to ride
    if (c.crew !== undefined && (both || along > spec.len / 2 - 0.35)) continue; // see routes.ts
    // Behind the car: the trunk.
    if (!spec.bike && along > spec.len / 2 - 0.35 && along < spec.len / 2 + 2.6 && Math.abs(across) < spec.wide / 2 + 0.8 && c.mode === 'parked' && free) {
      const at = { ...spot(0, 0.95, KIND[c.kind].rear - 0.15), reach: 2.9 }, lid = hasTrunk(c.kind), open = isOpen(c, trunk);
      const lift = (hold = Infinity) => { if (!lid) return; if (!open) g.sfx('door'); swing(c, trunk, true, hold); };
      if (both) { if (own) out.push({ ...at, label: word, act: () => { lift(open ? Infinity : 1.6); stow(); }, alt: push && s.trunk.length ? { label: 'Unload the trunk', act: () => { lift(); g.hooks.trunk(); } } : undefined }); continue; }
      const shut = open ? { label: 'Shut the trunk', act: () => swing(c, trunk, false) } : undefined;
      if (own) out.push({ ...at, label: !lid ? 'Look behind the seats' : open ? 'Unload the trunk' : 'Open the trunk', act: () => { if (open || !lid) g.hooks.trunk(); else lift(); }, alt: shut });
      else if (lid) out.push(shut ? { ...at, ...shut } : { ...at, label: 'Open the trunk', act: () => lift() });
      continue;
    }
    if (Math.abs(along) > spec.len / 2 + 0.9 || Math.abs(across) > spec.wide / 2 + 2.3) continue;
    if (both) { if (own) out.push({ x: c.x, y: c.y + 0.9, z: c.z, reach: 3.4, label: word, act: () => { swing(c, trunk, true, 1.6); stow(); } }); continue; }
    if (along < -spec.len / 2 + 0.2 && Math.abs(across) < spec.wide / 2 + 0.3 && nose(c)) continue; // see cartrouble.ts, tracker.ts and carwork.ts
    // Beside it: the nearest door on this side.
    if (c.harm.burnt) { out.push({ x: c.x, y: c.y + 0.9, z: c.z, reach: 3.4, label: 'Burned out. It will not drive', act: () => g.hooks.toast('Nothing left to drive. A garage still pays a little for the shell', 'bad') }); continue; }
    const side = Math.sign(across) || 1, door = partsOf(c.kind).filter(q => isDoor(q) && q.side === side).sort((a, b) => Math.abs(a.z! - along) - Math.abs(b.z! - along))[0], open = door && isOpen(c, q => q === door);
    const label = spec.bike ? own || c.stolen ? c.down ? 'Stand it up and ride' : 'Ride' : c.mode === 'traffic' ? 'Drag the rider off' : `Steal the ${spec.name}`
      : own || c.stolen ? 'Drive' : c.mode === 'traffic' ? 'Drag the driver out' : c.open ? 'Hot-wire the car' : fobCar(c.kind) ? `Break into the ${spec.name} (key fob)` : `Break into the ${spec.name}`;
    const at = Math.abs(across) > spec.wide / 2 && door ? spot((side * spec.wide) / 2, 0.95, Math.max(-spec.len / 2, Math.min(spec.len / 2, along))) : { x: c.x, y: c.y + 0.9, z: c.z };
    out.push({ ...at, reach: 3.4, label, act: () => (c.stolen || c.mode === 'traffic' ? enterCar(g, c) : breakIn(g, c)), alt: door && free && c.mode === 'parked' ? { label: open ? 'Shut the door' : 'Open the door', act: () => { if (!open) g.sfx('door'); swing(c, q => q === door, !open); } } : undefined });
  }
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
  const yaw = cam.yaw + (behind ? Math.PI : 0), cp = Math.cos(cam.pitch), hx = c.x, hy = (c.y > 0.3 ? c.y : 0) + s.tall + 0.45, hz = c.z;
  const bx = Math.sin(yaw) * cp, by = -Math.sin(cam.pitch), bz = Math.cos(yaw) * cp, want = s.len * 0.62 + 3.1 + Math.min(1.3, v * 0.045);
  const room = Math.max(0.6, g.walls.ray(hx, hy, hz, bx, by, bz, want + 0.35) - 0.35);
  cam.dist = Math.min(room, cam.dist + (want - cam.dist) * (1 - Math.exp(-dt * 5)));
  const shake = cam.shake * 0.25, r = () => (Math.random() - 0.5) * shake;
  camera.position.set(hx + bx * cam.dist + r(), Math.max(0.35, hy + by * cam.dist + r()), hz + bz * cam.dist + r());
  camera.rotation.set(cam.pitch, yaw, 0);
  camera.fov = WIDE + Math.min(12, v * 0.38); camera.updateProjectionMatrix();
}
