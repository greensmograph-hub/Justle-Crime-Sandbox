import { clamp, dist2, hashSeed, Rng, wrapAngle } from '../core/rng';
import { cuttersOut } from '../sim/arms';
import { BICYCLE, GRADES, RIDES, add, bicycleOf, bicycles, boost, booksOf, plainFit, roomFor, sellsBicycles, showrooms, stow, unstow, wheelIn, wheelOut, type Bicycle, type Fit, type Grade } from '../sim/bicycles';
import { pushed, withTop } from '../sim/dolly';
import { ENERGY, fatigue, fleet, tire } from '../sim/needs';
import { bustle } from '../sim/schedule';
import type { Biz } from '../sim/sim';
import { ChainCut } from '../ui/chaincut';
import { lotFrame, lotOf, lotPoint } from '../world/city';
import type { Actor } from './actors';
import { SPECS, hop, type CarKind, type CarSpec } from './carPhysics';
import { say } from './chatter';
import { letGo } from './dolly';
import type { Play } from './features';
import type { Game, Input, Near, Target } from './game';
import { surfaceAt } from './ground';
import { tooTired } from './needs';
import type { Car } from './traffic';

/**
 * Bicycles in the street: riding one, the ones at the racks and in traffic, taking somebody else's, and what people in the
 * way have to say. To the driving code a bicycle is a car of a kind with `pedal` set. Prices, theft and the shop are in src/sim/bicycles.ts.
 */
export interface Cycle { grade: Grade; fit: Fit; /** The player's, by its id in the simulation. */ id?: number; /** Its place at a rack in the street. */ rack?: string; /** Locked to the rack. */ chained?: boolean }
interface Spot { key: string; x: number; z: number; yaw: number; n: number; grade: Grade; chained: boolean }
interface Live { spots: Spot[] | null; look: number; space: boolean; crank: number; click: number; flap: number; ground: number; rise: number; grumble: number; sold: number; slow: number }
const lives = new WeakMap<Game, Live>(), live = (g: Game) => { let s = lives.get(g); if (!s) lives.set(g, s = { spots: null, look: 0, space: false, crank: 0, click: 0, flap: 0, ground: 0, rise: 0, grumble: 0, sold: -1, slow: 1 }); return s; };

const RIDE = {
  /** Turns of the wheels for one of the pedals. */ gear: 2.6, /** How hard the legs push when sprinting: fresh, tired and worn out. */ sprint: [1.22, 1.1, 0.85], /** What sprinting costs, against sprinting on foot. */ cost: 0.6,
  /** Pace on grass without knobby tires. */ grass: 0.82, /** What a wreck of a bicycle loses. */ worn: 0.35, /** Riders about at noon in a city of 49 blocks. */ riders: 7, /** How far off the ones at the racks are put out and taken in, in metres. */ out: 90, away: 115,
};

/** How a done-up bicycle rides, worked out once for each set of parts. */
const made = new Map<string, CarSpec>();
export function cycleSpec(c: Car): CarSpec {
  const f = c.bicycle?.fit, s = SPECS[c.kind]; if (!f || (!f.gears && !f.brakes && !f.knobs)) return s;
  const key = `${c.kind} ${f.gears ?? 0} ${!!f.brakes} ${!!f.knobs}`, had = made.get(key); if (had) return had;
  const b = boost(f), out = { ...s, power: s.power * b.power, top: s.top * b.top, grip: s.grip * b.grip, stop: 6.5 * b.stop }; made.set(key, out); return out;
}
const gradeOf = (kind: CarKind) => Math.max(0, (RIDES as readonly string[]).indexOf(kind)) as Grade;
/** What a bicycle in the street looks like. One in traffic gets a likely look for its number. */
export const cycleOf = (c: Car): Cycle => (c.bicycle ??= { grade: gradeOf(c.kind), fit: plainFit(c.color, gradeOf(c.kind)) });
/** How far round the pedals are, in radians. The player's stop when they coast. */
export const crankOf = (g: Game, c: Car) => (c === g.driving ? live(g).crank : c.turnR / RIDE.gear);
/** How many are out for a ride. */
export function ridersOut(g: Game) { const { roadX, roadZ } = g.city; return Math.round(((RIDE.riders * (roadX.length - 1) * (roadZ.length - 1)) / 49) * bustle(g.sim.state.hour)); }

// ---------- riding ----------
export function pedalStep(g: Game, i: Input, dt: number) {
  const p = g.player, c = g.driving!, s = live(g), f = cycleOf(c).fit, tired = fatigue(g.sim), push = -i.z, grass = surfaceAt(g, { x: c.x, y: 0.1, z: c.z }) === 'grass';
  if (i.jump && !s.space && Math.abs(c.speed) > 0.5 && hop(c)) g.sfx('rattle', 0.5); s.space = i.jump;
  const sprint = i.run && push > 0; if (sprint && tired > 1) tooTired(g, 'sprint');
  const effort = (sprint ? RIDE.sprint[tired] * fleet(g.sim) : tired > 1 ? 0.8 : 1) * (grass && !f.knobs ? RIDE.grass : 1) * (1 - RIDE.worn * c.damage);
  if (sprint && tired < 2 && fleet(g.sim) === 1) tire(g.sim, ENERGY.sprint * RIDE.cost * dt);
  const was = { x: c.x, z: c.z }, up = c.y;
  g.traffic.drive(c, { gas: push, steer: i.x, handbrake: false, burnout: false, effort }, dt);
  // Bicycles are wheeled indoors, not ridden. The doorway stops one.
  if (g.interiors.at(c.x, c.z) && !g.interiors.at(was.x, was.z)) { Object.assign(c, was); c.vx = c.vz = c.speed = c.spin = 0; }
  if (g.driving !== c) return; // over the bars
  p.x = c.x; p.z = c.z; p.y = 0; p.lag = 0;
  sounds(g, s, c, f, push > 0, Math.abs(c.y - up) / Math.max(dt, 1e-3), dt);
}
function sounds(g: Game, s: Live, c: Car, f: Fit, pushing: boolean, jolt: number, dt: number) {
  const v = Math.abs(c.speed), went = v * dt;
  if (pushing) s.crank += ((c.speed / SPECS[c.kind].wheel) * dt) / RIDE.gear;
  else if (v > 1 && !c.braking && !c.air && (s.click += went) > 0.5) { s.click = 0; g.sfx('freewheel', 0.6 + Math.min(0.5, v / 20)); }
  if (f.cards && v > 1 && !c.air && (s.flap += went) > 0.42) { s.flap = 0; g.sfx('cards', 0.7); }
  if (v > 2 && !c.air && (s.ground += went) > 2.1) { s.ground = 0; const on = surfaceAt(g, { x: c.x, y: 0.1, z: c.z }); g.hooks.sfx('step', on === 'grass' ? 0.4 : 0.16, on); }
  if (jolt > 0.9 && s.rise <= 0) { s.rise = 0.35; g.sfx('rattle', Math.min(1, jolt * 0.4)); } s.rise -= dt; // a curb
}

const GRUMBLES = ['Hey! Sidewalk!', 'Watch it!', 'Ride in the road!', 'Are you blind?', 'I’m walking here!', 'Get a bell!', 'Slow down, will you?', 'Nearly had my foot off!', 'There’s a street right there!'], RUNG = ['All right, all right.', 'Coming through, I guess.', 'I heard you.'];
/** People step out of a bicycle's way and say what they think. Nobody is hurt, and nobody calls the police about it. */
export function bump(g: Game, c: Car, dt: number) {
  const v = Math.hypot(c.vx, c.vz), s = live(g); if (v < 1.5) return;
  const ux = c.vx / v, uz = c.vz / v, reach = clamp(v * 0.9, 2.5, 8);
  for (const a of g.crowd.list) {
    if (a.mode === 'down' || a.y > 1 || a.floor !== null || a.seat) continue;
    const dx = a.x - c.x, dz = a.z - c.z, on = dx * ux + dz * uz; if (on < -0.8 || on > reach) continue;
    const off = dx * uz - dz * ux, side = Math.sign(off) || 1; if (Math.abs(off) > 0.85) continue;
    const q = { x: a.x + uz * side * 2.6 * dt, z: a.z - ux * side * 2.6 * dt };
    if (on < 0.9 && Math.abs(off) < 0.45) { q.x += uz * side * 0.4; q.z -= ux * side * 0.4; c.vx *= 0.6; c.vz *= 0.6; g.sfx('hit', 0.35, a); s.grumble = 0; }
    g.walls.resolve(q, 0.3, a.y); a.x = q.x; a.z = q.z;
    if (on < 3.2) grumble(g, a, GRUMBLES);
  }
}
function grumble(g: Game, a: Actor, lines: string[]) { const s = live(g); if (s.grumble > 0 || !['civ', 'clerk', 'goon', 'cop'].includes(a.kind)) return; s.grumble = 3.5; say(g, a, lines[Math.floor(Math.random() * lines.length)], lines === GRUMBLES ? 'alarm' : 'talk'); }
/** The bell: whoever is ahead gets out of the way in good time. */
function ring(g: Game, c: Car) {
  g.sfx('bikebell'); const fx = -Math.sin(c.yaw), fz = -Math.cos(c.yaw);
  for (const a of g.crowd.list) {
    const dx = a.x - c.x, dz = a.z - c.z, on = dx * fx + dz * fz, off = dx * fz - dz * fx; if (a.mode !== 'walk' || a.y > 1 || on < 0 || on > 13 || Math.abs(off) > 1.4) continue;
    const side = Math.sign(off) || 1, q = { x: a.x + fz * side * 0.5, z: a.z - fx * side * 0.5 }; g.walls.resolve(q, 0.3, a.y); a.x = q.x; a.z = q.z; if (on > 3) grumble(g, a, RUNG);
  }
}

// ---------- getting on ----------
function sitOn(g: Game, c: Car) {
  letGo(g); const b = bicycleOf(g.sim, c.bicycle?.id);
  if (g.sim.state.hand && !(b && stow(g.sim, b).ok)) { g.hooks.toast(b && !b.fit.basket ? 'Both hands are full. A basket would hold 1 crate' : 'Put down what you are carrying first', 'bad'); g.sfx('deny'); return; }
  c.mode = 'player'; c.down = c.knocked = false; c.stolen = c.open = true; g.driving = c; g.player.yaw = c.yaw; g.player.pitch = 0; g.carYaw = null; live(g).crank = 0; g.sim.bump('rides'); g.sfx('pickup');
}
/** It goes with the player now. With no room for another it is only borrowed. */
function claim(g: Game, c: Car, hot: boolean) {
  const y = cycleOf(c); if (y.rack) g.sim.state.x.bicycles.gone[y.rack] = g.sim.state.day + BICYCLE.refill; delete y.rack; delete y.chained;
  if (!roomFor(g.sim)) { g.hooks.toast(`You keep ${BICYCLE.most} already, so this one will be gone once you leave it`); return; }
  y.id = add(g.sim, { grade: y.grade, x: c.x, z: c.z, yaw: c.yaw, fit: y.fit, damage: c.damage, ...(hot ? { hot: true } : {}) }).id;
}
function steal(g: Game, c: Car) {
  const y = cycleOf(c);
  if (c.mode === 'traffic') {
    const a = g.crowd.make('civ', c.x + Math.cos(c.yaw) * -1.2, c.z + Math.sin(c.yaw) * 1.2, null); a.mode = 'flee'; a.hold = 10; c.mode = 'parked'; c.speed = c.vx = c.vz = c.spin = 0; g.commit(5);
  } else if (y.rack) {
    g.commit(3);
    // Out of the rack, along the pavement beside it.
    const bx = Math.sin(c.yaw), bz = Math.cos(c.yaw), q = { x: c.x + bx * 1.3, z: c.z + bz * 1.3 }; g.walls.resolve(q, 0.3, 0); c.x = q.x; c.z = q.z; c.yaw = wrapAngle(c.yaw + Math.PI / 2);
  }
  g.sim.bump('bicyclesTaken'); claim(g, c, true); sitOn(g, c);
}
function cutLoose(g: Game, c: Car) {
  if (!cuttersOut(g.sim, g.weapon)) { g.sfx('tick'); g.hooks.toast('It is chained up. Bolt cutters go through that. Have them in your hands', 'bad'); return; }
  g.startMini(new ChainCut(`Chain on a ${GRADES[cycleOf(c).grade].name.toLowerCase()}`, n => g.sfx(n)), o => {
    if (o === 'lost') { g.hooks.toast('The cutters slipped and the chain rang down the street', 'bad'); g.commit(3); }
    if (o !== 'won' || !g.traffic.cars.includes(c)) return; delete cycleOf(c).chained; g.sfx('latch'); steal(g, c);
  });
}
/** The player's own place whose door this stands at. */
function doorway(g: Game, x: number, z: number): Biz | undefined {
  let best: Biz | undefined, d = 7 ** 2; for (const b of g.sim.owned()) { if (b.status !== 'owned') continue; const q = lotPoint(g.city.lots[lotOf(b.lot)], 0), e = dist2(q.x, q.z, x, z); if (e < d) { d = e; best = b; } } return best;
}
const taking = (g: Game, b: Bicycle) => ({ label: `Take ${g.sim.heldName(b.crate!).toLowerCase()} from the basket`, act: () => { g.say(unstow(g.sim, b)); } });
function targets(g: Game, near: Near, out: Target[]) {
  const { sim } = g, p = g.player, hand = sim.state.hand;
  for (const c of g.traffic.cars) {
    if (!SPECS[c.kind].pedal || c.mode === 'player' || !near(c.x, c.z, c.mode === 'traffic' ? 3 : 2.6)) continue;
    const y = cycleOf(c), at = { x: c.x, y: c.y + (c.down ? 0.3 : 0.75), z: c.z, reach: 2.9 }, b = bicycleOf(sim, y.id), name = GRADES[y.grade].name.toLowerCase();
    if (b) {
      const home = doorway(g, c.x, c.z), full = !!hand && !!b.fit.basket && !b.crate;
      const inside = home ? { label: `Wheel it inside ${sim.lotName(home.lot)}`, act: () => { const r = wheelIn(sim, b, home.lot); g.say(r); } } : undefined;
      out.push({ ...at, label: full ? 'Put it in the basket' : c.down ? `Pick up and ride your ${name}` : `Ride your ${name}`, act: () => (full ? void g.say(stow(sim, b)) : sitOn(g, c)), alt: b.crate && !hand ? taking(g, b) : full ? { label: `Ride your ${name}`, act: () => sitOn(g, c) } : inside });
    } else if (hand) continue;
    else out.push({ ...at, label: c.mode === 'traffic' ? 'Pull the rider off' : y.chained ? `Cut the chain off the ${name}` : y.rack ? `Steal the ${name}` : `Take the ${name}`, act: () => (y.chained ? cutLoose(g, c) : steal(g, c)) });
  }
  for (const b of bicycles(sim)) if (b.in !== undefined && Math.abs((b.y ?? 0) - p.y) < 1.5 && near(b.x, b.z, 2.2)) out.push({ x: b.x, y: (b.y ?? 0) + 0.75, z: b.z, label: 'Wheel it outside', act: () => { g.say(wheelOut(sim, b)); }, alt: b.crate && !hand ? taking(g, b) : g.sim.has(b.in, 'bikestand') && !hand ? { label: 'Work on it', act: () => g.hooks.cycles(b.in!, b.id) } : hand && b.fit.basket && !b.crate ? { label: 'Put it in the basket', act: () => { g.say(stow(sim, b)); } } : undefined });
}

// ---------- the ones that stand about ----------
const OUT: [number, number][] = [[0, -1], [0, 1], [-1, 0], [1, 0]];
/** Every place where somebody leaves a bicycle: the racks in the street, and outside the bicycle stores. */
export function parkedSpots(g: Game): Spot[] {
  const s = live(g); if (s.spots) return s.spots; const out: Spot[] = [];
  const put = (key: string, x: number, z: number, yaw: number, odds: number) => { const n = hashSeed(`rack ${g.city.seed} ${key}`), r = new Rng(n); if (!r.chance(odds)) return; out.push({ key, x, z, yaw, n: n % 9973, grade: r.chance(0.5) ? 1 : r.chance(0.3) ? 2 : 0, chained: r.chance(0.5) }); };
  for (const p of g.city.props) if (p.kind === 'bikes') {
    const [nx, nz] = OUT[p.face ?? 0]; for (const [i, u] of [-0.55, 0.15, 0.85].entries()) put(`${Math.round(p.x)},${Math.round(p.z)}/${i}`, p.x + nz * u - nx * 0.6, p.z - nx * u - nz * 0.6, Math.atan2(-nx, -nz), 0.6);
  }
  for (const b of g.sim.state.biz) if (sellsBicycles(g.sim, b)) { const l = g.city.lots[lotOf(b.lot)], f = lotFrame(l), q = lotPoint(l, -0.75); for (const [i, k] of [2.4, 4.6].entries()) put(`s${b.lot}/${i}`, q.x + f.rx * k, q.z + f.rz * k, Math.atan2(-f.rx, -f.rz), 1); }
  return (s.spots = out);
}
/** Keeps the bicycles in the street in step with the ones in the simulation, and fills the racks near the player. */
function sync(g: Game) {
  const { sim, traffic: t } = g, x = sim.state.x.bicycles, on = g.driving?.bicycle?.id ?? -1, had = new Set<number>(); let gone = false;
  for (const c of t.cars) {
    const id = c.bicycle?.id; if (id === undefined) continue; const b = bicycleOf(sim, id);
    if ((!b || b.in !== undefined) && c !== g.driving) { c.kind = 'wreck'; c.bicycle = undefined; c.x = 1e6; gone = true; continue; }
    if (!b) continue; had.add(id); b.x = c.x; b.z = c.z; b.yaw = c.yaw; b.damage = c.damage; b.harm = c.harm; if (g.bay?.car !== c) c.bicycle!.fit = b.fit;
  }
  if (gone) t.cars = t.cars.filter(c => c.x < 1e6);
  for (const b of x.list) if (b.in === undefined && !had.has(b.id)) { const c = t.cycle(b.x, b.z, b.yaw, RIDES[b.grade], { grade: b.grade, fit: b.fit, id: b.id }, b.damage); if (b.harm) c.harm = b.harm; }
  if (x.on !== on) { const b = bicycleOf(sim, x.on); if (b) { b.since = sim.now(); if (b.fit.lock && !g.flung && !g.fallen) g.sfx('latch', 0.7); } x.on = on; }
}
/** Twice a second: racks fill and empty out of sight, and nobody steals what the player stands beside. */
function look(g: Game) {
  const { sim, traffic: t } = g, p = g.player, x = sim.state.x.bicycles, there = new Set(t.cars.flatMap(c => (c.bicycle?.rack ? [c.bicycle.rack] : [])));
  const far = t.cars.filter(c => SPECS[c.kind].pedal && c.mode === 'parked' && c.bicycle?.id === undefined && dist2(c.x, c.z, p.x, p.z) > RIDE.away ** 2); if (far.length) t.cars = t.cars.filter(c => !far.includes(c));
  for (const q of parkedSpots(g)) if (!there.has(q.key) && !(q.key in x.gone) && dist2(q.x, q.z, p.x, p.z) < RIDE.out ** 2) t.cycle(q.x, q.z, q.yaw, RIDES[q.grade], { grade: q.grade, fit: plainFit(q.n, q.grade), rack: q.key, chained: q.chained });
  for (const b of x.list) if (b.in === undefined && dist2(b.x, b.z, p.x, p.z) < BICYCLE.watch ** 2) b.since = sim.now();
  // Somebody who has just bought one rides off on it, if the player is there to see.
  const sold = showrooms(sim).reduce((n, l) => n + booksOf(sim, l).today, 0);
  if (s0(g) >= 0 && sold > s0(g)) for (const l of showrooms(sim)) { const q = lotPoint(g.city.lots[lotOf(l)], -2.4); if (booksOf(sim, l).today && dist2(q.x, q.z, p.x, p.z) < 45 ** 2) { g.sfx('cash', 0.7); t.rideOff(q.x, q.z, 'citybike', { grade: 1, fit: plainFit(sold * 31 + l, 1) }); g.hooks.toast(`${sim.lotName(l)} sold a bicycle`, 'good'); break; } }
  live(g).sold = sold;
}
const s0 = (g: Game) => live(g).sold;
/** Somebody in the street has bought the player's bicycle and is off on it. */
export function ridesAway(g: Game, a: Actor, b: Bicycle) {
  const c = g.traffic.cars.find(q => q.bicycle?.id === b.id), at = c ?? b; g.traffic.rideOff(at.x, at.z, RIDES[b.grade], { grade: b.grade, fit: b.fit }); g.crowd.list = g.crowd.list.filter(o => o !== a);
}
/** The player's bicycles within reach of a shop's door, to be worked on or sold. */
export function outside(g: Game, lot: number): Bicycle[] {
  const q = lotPoint(g.city.lots[lotOf(lot)], 0); return bicycles(g.sim).filter(b => b.id !== g.sim.state.x.bicycles.on && (b.in === lot || (b.in === undefined && dist2(b.x, b.z, q.x, q.z) < BICYCLE.near ** 2)));
}
/** Where a new one is stood: beside the shop's door. */
export function beside(g: Game, lot: number) { const l = g.city.lots[lotOf(lot)], f = lotFrame(l), q = lotPoint(l, -1.6), n = outside(g, lot).filter(b => b.in === undefined).length; return { x: q.x - f.rx * (1.8 + n * 2.1), z: q.z - f.rz * (1.8 + n * 2.1), yaw: Math.atan2(-f.rx, -f.rz) }; }
/** Looks a bicycle over in the street, with the work tried on it. */
export function lookOver(g: Game, lot: number, b: Bicycle, fit: Fit): boolean {
  const c = g.traffic.cars.find(q => q.bicycle?.id === b.id); if (!c) return false; const l = g.city.lots[lotOf(lot)];
  if (g.bay?.car !== c) { c.down = false; g.bay = { car: c, lot, out: Math.atan2(c.x - (l.x0 + l.x1) / 2, c.z - (l.z0 + l.z1) / 2), t: 0 }; g.traffic.shown = c; } c.bicycle!.fit = fit; return true;
}

export const bicyclesPlay: Play = {
  step(g, dt) {
    const s = live(g); s.grumble -= dt; sync(g); if ((s.look -= dt) <= 0) { s.look = 0.5; look(g); }
  },
  targets,
  furn(g, f) {
    if (f.kind !== 'bikerack') return null; const arms = g.sim.state.hand?.item || pushed(g.sim);
    return arms ? { label: 'Put on the rack', act: () => { g.say(withTop(g.sim, () => g.sim.load(f))); } } : { label: 'Look over your bicycle shop', act: () => g.hooks.cycles(f.lot) };
  },
  key(g, code) { const c = g.driving; if (code !== 'KeyH' || !c || !SPECS[c.kind].pedal) return false; ring(g, c); return true; },
};
