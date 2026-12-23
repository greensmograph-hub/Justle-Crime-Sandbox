import { dist2, wrapAngle } from '../core/rng';
import { ITEM_KEYS } from '../sim/data';
import { FLEET, blocked, haul, load, putIn, type Van } from '../sim/routes';
import { swing, trunk } from './carDoors';
import { dismiss, driverStep, driving, type Driving } from './drivers';
import { SPECS, type CarKind } from './carPhysics';
import type { Play } from './features';
import type { Game } from './game';
import type { Car } from './traffic';

/** How far right of the middle of the road vans keep, and how close they are drawn parking. */
const LANE = 2, WATCH = 110;
/** What the street remembers about each van. Nothing here is saved. */
interface Street { car: Car; driver: Driving; /** Damage already counted as wear. */ dent: number; /** Seconds of waiting behind something. */ stuck: number; /** Where it is about to park. */ spot: { x: number; z: number; yaw: number } | null }
const seen = new WeakMap<Game, Map<number, Street>>();
const live = (g: Game) => { let m = seen.get(g); if (!m) seen.set(g, m = new Map()); return m; };
export const carOf = (g: Game, v: Van) => live(g).get(v.id)?.car;

function keepUp(g: Game, v: Van, dt: number) {
  const m = live(g), t = g.traffic, p = g.player; let s = m.get(v.id);
  if (!s) {
    const car = t.cars.find(c => c.crew === v.id) ?? t.crewCar(v.id, v.x, v.z, v.yaw, v.kind as CarKind, v.color); m.set(v.id, s = { car, driver: driving(), dent: v.wear, stuck: 0, spot: null });
    if (!v.run) { const at = t.gap(car, v.x, v.z, v.yaw); Object.assign(car, at); }
  }
  const c = s.car, near = dist2(c.x, c.z, p.x, p.z) < WATCH * WATCH;
  // Bumps wear a van out, and mending it takes the dents away.
  if (c.damage > s.dent) v.wear = Math.min(1, v.wear + c.damage - s.dent); c.damage = s.dent = v.wear; c.color = v.color;
  if (!v.harm) v.harm = t.look(c).harm; else if (c.harm !== v.harm) t.look(c, v.harm);
  if (c.harm.burnt && load(v)) { v.cargo = {}; g.hooks.toast(`The ${SPECS[c.kind].name} has burned out with its whole load`, 'bad'); }
  c.boxes = Math.ceil((load(v) / FLEET[v.kind].room) * 8); v.taken = c.mode === 'player'; blocked.delete(v.id);
  driverStep(g, v, c, s.driver, near, dt);
  if (c.mode === 'player') { v.x = c.x; v.z = c.z; v.yaw = c.yaw; return; }
  if (c.knocked) { if (v.run) blocked.add(v.id); else { v.x = c.x; v.z = c.z; v.yaw = c.yaw; } return; }
  if (v.run) {
    c.mode = 'crew'; s.spot = null; const { run } = v, still = run.state !== 'drive';
    if (near && !still && t.blocked(c)) { s.stuck += dt; if (s.stuck < 6) blocked.add(v.id); } else s.stuck = 0;
    t.follow(c, v.x + Math.cos(v.yaw) * LANE, v.z - Math.sin(v.yaw) * LANE, dt); if (still && near) c.yaw += wrapAngle(v.yaw - c.yaw) * Math.min(1, dt * 2);
    if (c.hinges && c.speed > 1) swing(c, () => true, false);
    return;
  }
  if (c.mode === 'crew') { // back from a round: find a place to park
    s.spot ??= { ...t.gap(c, v.x, v.z, v.yaw), yaw: v.yaw }; const off = near ? t.follow(c, s.spot.x, s.spot.z, dt) : 0; c.yaw += wrapAngle(s.spot.yaw - c.yaw) * Math.min(1, dt * 3);
    if (near && (off > 0.15 || Math.abs(wrapAngle(s.spot.yaw - c.yaw)) > 0.05)) return;
    Object.assign(c, s.spot, { mode: 'parked', speed: 0, vx: 0, vz: 0, spin: 0, steer: 0, braking: false, pitch: 0, roll: 0 }); s.spot = null;
  }
  v.x = c.x; v.z = c.z; v.yaw = c.yaw;
}

/** Rounds you plan stop by stop, and the cars and vans that drive them. */
export const routesPlay: Play = {
  step(g, dt) {
    const { vans } = haul(g.sim), m = live(g);
    for (const v of vans) keepUp(g, v, dt);
    // Sold, or taken by the police.
    if (m.size > vans.length) for (const [id, s] of m) if (!vans.some(v => v.id === id)) { dismiss(g, id, s.driver); m.delete(id); blocked.delete(id); if (g.driving === s.car) s.car.crew = undefined; else g.traffic.cars = g.traffic.cars.filter(c => c !== s.car); }
  },
  targets(g, near, out) {
    const p = g.player, { hand } = g.sim.state;
    for (const v of haul(g.sim).vans) {
      const c = carOf(g, v); if (!c || c.mode === 'player' || !near(c.x, c.z, 6)) continue;
      const s = SPECS[c.kind], sn = Math.sin(c.yaw), cs = Math.cos(c.yaw), dx = p.x - c.x, dz = p.z - c.z, across = dx * cs - dz * sn, along = dx * sn + dz * cs, back = along > s.len / 2 - 0.35, who = v.run && !live(g).get(v.id)!.driver.walk && g.sim.state.people[v.driver];
      if (Math.abs(across) > s.wide / 2 + 2 || Math.abs(along) > s.len / 2 + 2.4 || (c.mode === 'crew' && c.speed > 2.5)) continue;
      const at = back ? { x: c.x + sn * (s.len / 2 - 0.1), y: c.y + 0.95, z: c.z + cs * (s.len / 2 - 0.1), reach: 3 } : { x: c.x, y: c.y + 0.95, z: c.z, reach: 3.6 }, see = () => { if (back) swing(c, trunk, true, 3); g.hooks.van(v.id); };
      if (hand?.item) out.push({ ...at, label: `Put it in the ${s.name}`, act: () => { swing(c, trunk, true, 1.6); g.say(putIn(g.sim, v)); } });
      else if (who) out.push({ ...at, label: `Talk to ${who.first}`, act: see });
      else if (back) out.push({ ...at, label: ITEM_KEYS.some(k => v.cargo[k]) ? `Unload the ${s.name}` : `Look in the ${s.name}`, act: see });
    }
  },
};
