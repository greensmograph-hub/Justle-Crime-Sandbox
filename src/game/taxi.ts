import { outOfTown, roadsAt, crossingOf } from '../world/country';
import type { PerspectiveCamera } from 'three';
import { clamp, dist2, wrapAngle } from '../core/rng';
import { pushed } from '../sim/dolly';
import { clock } from '../sim/schedule';
import { TAXI, agree, chatter, driverName, fareFor, glance, hoursFor, isLate, meter, onDuty, refusal, settle, shaken, stiff, taxis, till, type Pay } from '../sim/taxi';
import { groundHeight, entryU, lotFrame, lotOf, lotPoint, type Lot } from '../world/city';
import { SPECS } from './carPhysics';
import { enterCar } from './drive';
import type { Play } from './features';
import type { Game } from './game';
import { drive, KERB, LANE, laneAt, laneOf, lengthOf, pointOn, stopRange, yawOf, type Lane, type Spot } from './lanes';
import { beside, openDoor } from './raid';
import { route } from './route';
import { CROSS, arriveOver, comingOut } from './tunnel';
import { callIn } from './street';
import type { Car } from './traffic';

/** Taxis in the street: waving one down, the one that was called, and the back seat. Prices, drivers and what they remember are in src/sim/taxi.ts. */
interface Live {
  /** Stopping or waiting for the player, or the one they are in. */ cab: Car | null; here: boolean; /** Seconds of coming, or of waiting. */ t: number;
  /** Ones the player has just left, until they pull out. */ off: { c: Car; t: number }[];
  /** Metres of this ride in all, seconds until the driver says something, and the last sum on the meter. */ total: number; talk: number; shown: number;
  /** The last thing the driver said by the way. */ said?: string; /** The view: leaning into turns, and nodding when the car brakes. */ lean: number; nod: number; was: number;
  /** Recalibration tracking for an incoming called/waved taxi. */ driver: number; stuck: number; recal: number; lastX: number; lastZ: number;
}
const games = new WeakMap<Game, Live>();
const live = (g: Game) => { let l = games.get(g); if (!l) games.set(g, (l = { cab: null, here: false, t: 0, off: [], total: 1, talk: 3, shown: 0, lean: 0, nod: 0, was: 0, driver: -1, stuck: 0, recal: 0, lastX: 0, lastZ: 0 })); return l; };
/** How far off a taxi can be waved down, how near one has to be to get in, stuck recalibration threshold, and max arrival time before snapping to the curb. */
const WAVE = 32, DOOR = 4.2, STUCK_SECS = 5, RECAL_SECS = 16, LATEST = 35;

/** The taxi that is waiting for the player at the curb, or still on its way. */
export const cabFor = (g: Game) => { const l = live(g); return l.cab && l.cab !== g.riding ? { car: l.cab, here: l.here } : null; };
const says = (g: Game, text: string, tone?: 'good' | 'bad', driver = taxis(g.sim).trip?.driver ?? g.riding?.cab?.driver ?? -1) => g.hooks.toast(`${driverName(g.sim, driver)}: "${text}"`, tone);
/** The door of a building, from the street. */
export const doorOf = (l: Lot): Spot => { if (l.biz || l.slant) return lotPoint(l, 0); const [x, z] = lotFrame(l).at(entryU(l), 0); return { x, z }; };

// ---------- where to stop ----------
/** The first free place at the curb near here, or beside the parked cars when there is none. */
function pullUp(g: Game, c: Car | null, l: Lane, from = 0): { lane: Lane; out: number } {
  const [lo, hi] = stopRange(l), own = SPECS.taxi.len / 2, low = Math.max(lo, from), want = clamp(l.along, Math.min(low, hi), hi);
  for (const d of [0, 3, -3, 6, -6, 9, -9, 12, -12, 16, -16, 20, -20]) {
    const along = want + d; if (along < low || along > hi) continue; const q = pointOn(l, along, KERB);
    if (!g.traffic.cars.some(o => o !== c && o.mode !== 'traffic' && dist2(o.x, o.z, q.x, q.z) < (own + SPECS[o.kind].len / 2 + 0.6) ** 2)) return { lane: { ...l, along }, out: KERB };
  }
  return { lane: { ...l, along: want }, out: LANE - 0.3 };
}
function headFor(g: Game, c: Car, stop: { lane: Lane; out: number }) { g.traffic.send(c, drive(g.city, c, stop.lane, stop.out)); }
/** Puts a taxi where it was going, as if it had driven there. */
function setDown(g: Game, c: Car) {
  const end = c.path?.at(-1); if (end) { const before = c.path!.at(-2) ?? c, l = laneOf(g.city, { ...end, yaw: Math.atan2(-(end.x - before.x), -(end.z - before.z)) }); Object.assign(c, { x: end.x, z: end.z, y: g.ground(end.x, end.z), yaw: yawOf(l) }); }
  Object.assign(c, { mode: 'parked', path: undefined, speed: 0, vx: 0, vz: 0, spin: 0, steer: 0, pitch: 0, roll: 0, braking: false, knocked: false });
}
// ---------- the crossing out of town ----------
/** Whether the way from here to there goes over the bridge or through the tunnel. */
const across = (g: Game, from: Spot, to: Spot) => outOfTown(g.city, from.x) !== outOfTown(g.city, to.x);
const endBy = (g: Game, at: Spot): 0 | 1 => (outOfTown(g.city, at.x) ? 1 : 0);
/** The way to drive from here onto the bridge or into the tunnel on this side: up to the corner before it, then straight in on the right. */
function intoTunnel(g: Game, c: Spot & { yaw: number }): Spot[] {
  const end = endBy(g, c), gate = g.city.country!.gates[end], at = g.city.corners[gate.corner], out = comingOut(g, end).yaw, yaw = out + Math.PI;
  const l = laneOf(g.city, { x: at.x - Math.sin(out) * 20, z: at.z - Math.cos(out) * 20, yaw });
  return [...drive(g.city, c, { ...l, along: Math.max(0, l.len - 9) }, LANE), comingOut(g, end, 0, -LANE), comingOut(g, end, CROSS[crossingOf(g.city)].cab, -LANE)];
}
/** Where the taxi comes out on the other side from here, and the way on from there. */
function beyondTunnel(g: Game, from: Spot, to: Spot, out = KERB) {
  const at = comingOut(g, endBy(g, from) ? 0 : 1, CROSS[crossingOf(g.city)].arrive, LANE);
  return { at, path: drive(g.city, at, laneAt(g.city, to), out) };
}
/** Sets the taxi off for a place, or for the way out of town when the place is on the other side of it. Returns the metres of driving in all. */
function makeFor(g: Game, c: Car, to: Spot): number {
  if (!across(g, c, to)) { headFor(g, c, pullUp(g, c, laneAt(g.city, to))); return lengthOf(c, c.path!); }
  g.traffic.send(c, intoTunnel(g, c)); const b = beyondTunnel(g, c, to); return lengthOf(c, c.path!) + lengthOf(b.at, b.path);
}
/** Metres of driving left before the taxi is there, on both sides of the crossing. */
function left(g: Game, c: Car, to: Spot) {
  const n = lengthOf(c, c.path ?? []); if (!across(g, c, to)) return n; const b = beyondTunnel(g, c, to); return n + lengthOf(b.at, b.path);
}
/** Over the bridge or through the tunnel in the back seat, and on to the far place. */
function cross(g: Game, c: Car, to: Spot) {
  const { at } = beyondTunnel(g, c, to); g.sim.advance(TAXI.tunnelHours);
  Object.assign(c, at, { y: 0, speed: 0, vx: 0, vz: 0, spin: 0 }); Object.assign(g.player, { x: at.x, z: at.z, y: 0 }); g.player.yaw = g.carYaw = at.yaw;
  headFor(g, c, pullUp(g, c, laneAt(g.city, to))); arriveOver(g);
}

/** What a trip there costs, how far the taxi drives, and the hours it takes on the clock. */
export function quote(g: Game, to: Spot) {
  const from = g.riding ?? g.player, c = g.riding ?? { x: from.x, z: from.z, yaw: g.player.yaw };
  const streets = (a: Spot, b: Spot) => { const path = route(g.city, a, b); return lengthOf(path[0], path); };
  if (!across(g, from, to)) { const metres = streets(from, to), long = lengthOf(c, drive(g.city, c, laneAt(g.city, to))); return { metres, long, fare: fareFor(metres, isLate(g.sim)), hours: hoursFor(g.sim, long) }; }
  // The crossing itself is a flat charge and a set time, however far off the county really lies.
  const end = endBy(g, from), mouth = g.city.corners[g.city.country!.gates[end].corner], b = beyondTunnel(g, from, to), first = intoTunnel(g, c);
  const metres = streets(from, mouth) + streets(b.at, to), long = lengthOf(c, first) + lengthOf(b.at, b.path);
  return { metres, long, fare: fareFor(metres, isLate(g.sim), true), hours: hoursFor(g.sim, long) + TAXI.tunnelHours };
}

// ---------- getting one ----------
const free = (c: Car) => !!c.cab && !c.cab.taken && !c.cab.held && c.mode === 'traffic' && !c.knocked;
const inStreet = (g: Game) => !g.riding && !g.driving && !g.drone.on && !g.flung && g.player.y < 1 && !g.interiors.at(g.player.x, g.player.z);
/** Where a passing taxi could stop for the player: at or past them on the street it is on, if it still has room to brake. */
function stopFor(g: Game, c: Car): { lane: Lane; out: number } | null {
  const l = laneOf(g.city, c), p = g.player, by = (p.x - l.x) * l.ux + (p.z - l.z) * l.uz, soon = l.along + 9; if (l.along > by + 6 || soon > stopRange(l)[1]) return null;
  return pullUp(g, c, { ...l, along: Math.max(soon, by) }, soon);
}
/** The free taxi the player could wave down now: near, in plain view, and able to stop. */
export function passing(g: Game): Car | null {
  if (!inStreet(g) || live(g).cab) return null; const p = g.player;
  return g.traffic.cars.filter(c => free(c) && dist2(c.x, c.z, p.x, p.z) < WAVE ** 2 && g.walls.clear(p.x, p.z, c.x, c.z, p.y) && !!stopFor(g, c)).sort((a, b) => dist2(a.x, a.z, p.x, p.z) - dist2(b.x, b.z, p.x, p.z))[0] ?? null;
}
export function wave(g: Game, c: Car) {
  const stop = stopFor(g, c), why = refusal(g.sim, g.wanted > 0, c.cab!.driver), l = live(g); g.hooks.reach(false);
  if (!stop) { g.hooks.toast('It drove on'); return; }
  if (why) { c.cab!.taken = true; says(g, why, 'bad', c.cab!.driver); return; }
  taxis(g.sim).call = null; hold(g, c); l.t = 0; headFor(g, c, stop); g.hooks.toast('The taxi pulls over', 'good');
}
function hold(g: Game, c: Car) { const l = live(g); c.cab!.held = true; l.cab = c; l.here = false; l.driver = c.cab!.driver; l.stuck = 0; l.lastX = c.x; l.lastZ = c.z; }
/** Finds a same-side street spawn point near `at`, widening its search and falling back to the pickup street so a taxi always spawns. */
function spawnPointFor(g: Game, at: Spot, stop: { lane: Lane; out: number }): Spot & { yaw: number } {
  const p = g.player, rural = outOfTown(g.city, at.x);
  const scan = (lo: number, hi: number) => g.city.corners.flatMap(a => {
    if (outOfTown(g.city, a.x) !== rural) return [];
    const d = Math.hypot(a.x - at.x, a.z - at.z);
    if (d < lo || d > hi) return [];
    return roadsAt(a).map(b => {
      const B = g.city.corners[b];
      const s = laneOf(g.city, { x: a.x + (B.x - a.x) * 0.2, z: a.z + (B.z - a.z) * 0.2, yaw: Math.atan2(-(B.x - a.x), -(B.z - a.z)) });
      const q = pointOn(s), c = { ...q, yaw: yawOf(s) }, long = lengthOf(c, drive(g.city, c, stop.lane, stop.out));
      return { c, long, seen: dist2(q.x, q.z, p.x, p.z) < 100 ** 2 && g.walls.clear(p.x, p.z, q.x, q.z, 0) };
    });
  }).filter(w => Number.isFinite(w.long) && w.long > 0 && w.long < 900);
  const ways = scan(45, 190);
  const pool = ways.length ? ways : scan(18, 320);
  if (pool.length) return pool.sort((a, b) => Number(a.seen) - Number(b.seen) || Math.abs(a.long - 90) - Math.abs(b.long - 90))[0].c;
  // Last-resort fallback: spawn directly up the pickup street so the cab never fails to appear.
  const along = Math.max(stopRange(stop.lane)[0], stop.lane.along - 24);
  const q = pointOn(stop.lane, along, LANE);
  return { x: q.x, z: q.z, yaw: yawOf(stop.lane) };
}
/** The one that was called sets off from a few streets away, where nobody sees it appear. */
function dispatch(g: Game, atOverride?: Spot, driverOverride?: number) {
  const t = taxis(g.sim), at = atOverride ?? t.call!, l = live(g);
  const driver = driverOverride ?? t.call?.driver ?? -1;
  if (!atOverride) t.call = null;
  const stop = pullUp(g, null, laneAt(g.city, at)), best = spawnPointFor(g, at, stop);
  const c = g.traffic.addCab(best.x, best.z, best.yaw, driver);
  hold(g, c); l.t = 0; l.recal = 0; c.speed = 6; headFor(g, c, stop);
}
/** Cancels either a pending phone call or an already-dispatched/waiting taxi and sends it back into traffic. */
export function cancelTaxi(g: Game): string {
  const t = taxis(g.sim), l = live(g);
  if (l.cab && l.cab !== g.riding) {
    const c = l.cab;
    l.here = false; l.t = 0; l.recal = 0; l.stuck = 0;
    sendOff(g, c, 0);
    t.call = null;
    return '"Suit yourself. Cab cancelled."';
  }
  if (t.call) { t.call = null; return '"Suit yourself."'; }
  return 'No taxi on the way.';
}
/** Puts a taxi waiting at the curb by the player, or a free one driving toward them down the street. For the test tour. */
export function bringCab(g: Game, waiting: boolean): Car {
  const at = laneAt(g.city, g.player), stop = waiting ? pullUp(g, null, at) : null, l = stop?.lane ?? { ...at, along: Math.max(stopRange(at)[0], at.along - 45) }, q = pointOn(l, l.along, stop?.out), c = g.traffic.addCab(q.x, q.z, yawOf(l), onDuty(g.sim)[0] ?? 0);
  if (waiting) { c.mode = 'parked'; c.speed = 0; hold(g, c); const s = live(g); s.here = true; s.t = 0; } else { c.cab!.taken = false; g.traffic.rejoin(c); } return c;
}
/** Back into the traffic, free for somebody else. */
function sendOff(g: Game, c: Car, wait = 0) { const l = live(g); if (l.cab === c) l.cab = null; l.off.push({ c, t: wait }); }
/** Somebody has the driver out of the seat, or their money. */
export function robbed(g: Game, c: Car, text = 'Dragged them out of their taxi') { if (!c.cab) return; shaken(g.sim, c.cab.driver, text); c.cab = undefined; const l = live(g); if (l.cab === c) l.cab = null; l.off = l.off.filter(o => o.c !== c); }

// ---------- in the back ----------
export function getIn(g: Game, c: Car) {
  const why = refusal(g.sim, g.wanted > 0, c.cab!.driver); if (why) { says(g, why, 'bad', c.cab!.driver); g.sfx('deny', 0.5); return; }
  const push = pushed(g.sim); if (push) { delete push.by; push.y = -50; } // folded up in the trunk
  hold(g, c); live(g).here = true; seat(g, c); c.cab!.dolly = push?.id; g.player.yaw = c.yaw; g.player.pitch = 0; openDoor(c, 3); g.sfx('door'); g.hooks.taxi();
}
function seat(g: Game, c: Car) { const l = live(g), p = g.player; g.riding = c; g.traffic.inside = c; g.carYaw = c.yaw; g.aiming = false; g.body.vx = g.body.vz = 0; Object.assign(p, { x: c.x, z: c.z, y: c.y, vy: 0, lag: 0 }); Object.assign(l, { lean: 0, nod: 0, was: 0, talk: 2.5 }); }
/** Agrees on the fare and sets off. */
export function setOff(g: Game, to: Spot & { label: string }): boolean {
  const c = g.riding, l = live(g); if (!c?.cab || taxis(g.sim).trip) return false;
  const { fare } = quote(g, to), r = agree(g.sim, c.cab.driver, to, to.label, fare); if (!r.ok) return g.say(r);
  const t = taxis(g.sim).trip!; t.yaw = c.yaw; t.dolly = c.cab.dolly; l.total = Math.max(1, makeFor(g, c, to)); l.shown = meter(t); g.sfx('shut'); return true;
}
/** "Stop here": the meter stops, and the taxi pulls in at the next free place along the street. */
export function stopHere(g: Game) {
  const c = g.riding, t = taxis(g.sim).trip; if (!c || !t || t.there || t.cut) return; t.cut = true;
  let l = laneOf(g.city, c), from = l.along + 10;
  // Too close to the corner: the next street the way they are going.
  if (from > stopRange(l)[1]) { const next = c.path?.find(q => { const n = laneAt(g.city, q); return n.a !== l.a || n.b !== l.b; }); if (next) l = laneAt(g.city, next); from = 0; }
  headFor(g, c, pullUp(g, c, { ...l, along: Math.max(from, stopRange(l)[0]) }, from));
}
/** Sits back until they are there. The clock moves on by the time the way left would take, with everything that was due in it. */
export function skip(g: Game) {
  const c = g.riding, t = taxis(g.sim).trip; if (!c?.path || !t || t.there) return;
  look(g); if (across(g, c, t.to) && !t.cut) { g.sim.advance(hoursFor(g.sim, lengthOf(c, c.path))); cross(g, c, t.to); }
  g.sim.advance(hoursFor(g.sim, lengthOf(c, c.path!))); setDown(g, c); Object.assign(g.player, { x: c.x, z: c.z, y: c.y }); g.interiors.update(g.player);
  g.hooks.fade(`${t.label}\n${clockText(g.sim.state.hour)}`); arrive(g);
}
export const clockText = (h: number) => { const [n, half] = clock(Math.floor(h) % 24).split(' '); return `${n}:${String(Math.floor((h % 1) * 6) * 10).padStart(2, '0')} ${half}`; };
function look(g: Game) { const t = taxis(g.sim).trip!; if (glance(g.sim, t)) says(g, 'What have you got on you? No. Don\'t tell me. We can talk about it when you pay.', 'bad'); }
function arrive(g: Game) {
  const t = taxis(g.sim).trip!; t.there = true; if (!t.cut) t.done = 1; look(g); says(g, t.cut ? `Here is fine. $${meter(t)}.` : `Here we are. $${t.fare}.`); g.sfx('tick', 0.6);
  if (g.wanted) { says(g, 'I don\'t want any trouble. Out.', 'bad'); payUp(g, 'exact'); } else g.hooks.taxi();
}
/** Out on the curb side, with the hand truck if there was one. */
export function stepOut(g: Game) {
  const c = g.riding; if (!c) return; const p = g.player, q = beside(g, c, 3), id = taxis(g.sim).trip?.dolly ?? c.cab?.dolly;
  // The last step up from the road.
  for (let i = 0; i < 8 && !groundHeight(g.city, q.x, q.z); i++) { q.x += Math.cos(c.yaw) * 0.2; q.z -= Math.sin(c.yaw) * 0.2; }
  g.riding = null; g.traffic.inside = null; g.carYaw = null; taxis(g.sim).trip = null; if (c.mode === 'route') Object.assign(c, { mode: 'parked', path: undefined, speed: 0, vx: 0, vz: 0 });
  g.walls.resolve(q, 0.35, 0);
  // Something at the curb can push them back off it. They step up past it.
  for (let i = 0; i < 4 && !groundHeight(g.city, q.x, q.z); i++) { q.x += Math.cos(c.yaw) * 0.4; q.z -= Math.sin(c.yaw) * 0.4; g.walls.resolve(q, 0.35, 0); }
  Object.assign(p, { x: q.x, z: q.z, y: g.ground(q.x, q.z), vy: 0, lag: 0, pitch: 0, yaw: c.yaw - Math.PI / 2 }); g.interiors.update(p); openDoor(c, 3); g.sfx('door');
  const d = g.sim.state.x.dolly.list.find(o => o.id === id); if (d) Object.assign(d, { x: p.x - Math.sin(p.yaw) * 1.1, z: p.z - Math.cos(p.yaw) * 1.1, y: p.y, yaw: p.yaw }); if (c.cab) c.cab.dolly = undefined;
  sendOff(g, c, 2.6);
}
export function payUp(g: Game, how: Pay) {
  const c = g.riding; if (!c) return; const district = g.corner().district, r = settle(g.sim, how, district), at = { x: g.player.x, y: 0.15, z: g.player.z };
  g.hooks.toast(r.text, r.rings ? 'bad' : 'info'); g.sfx('cash', 0.6); stepOut(g); if (r.rings) callIn(g, at, 'The driver is calling the police');
}
/** Out of the door and gone. It is a small crime, and the driver is a witness with a phone. */
export function runOff(g: Game) {
  const c = g.riding; if (!c) return; stiff(g.sim); stepOut(g); g.hooks.toast('"Hey! You owe me money!"', 'bad');
  if (!g.commit(3) && Math.random() < 0.5) callIn(g, g.player, 'The driver is calling the police');
}
/** Takes the driver's money from the back seat. They drive off and stay home for a while. */
export function holdUp(g: Game) {
  const c = g.riding; if (!c?.cab) return; const n = till(g.sim); g.sim.state.dirty += n; g.hooks.strike(); stepOut(g); robbed(g, c, 'Robbed them in their own taxi'); live(g).off.push({ c, t: 0.8 });
  g.sfx('cash'); g.hooks.toast(`$${n} from the bag under the seat`, 'good'); if (!g.commit(9)) callIn(g, g.player, 'The driver is calling the police');
}

/** What the two keys do in the back seat. */
export function rideKeys(g: Game): { label: string; act: () => void; alt?: { label: string; act: () => void } } {
  const t = taxis(g.sim).trip;
  if (!t) return { label: 'Get out', act: () => stepOut(g), alt: { label: 'Say where to', act: () => g.hooks.taxi() } };
  if (t.there) return { label: 'Pay the driver', act: () => g.hooks.taxi(), alt: { label: `Pay $${meter(t)} and get out`, act: () => payUp(g, 'exact') } };
  return { label: t.cut ? 'Pulling over' : 'Ask to stop here', act: () => stopHere(g), alt: { label: 'Skip ahead', act: () => skip(g) } };
}
/** The view from the back seat, right behind the empty front one. The mouse looks round, and the car's own turns carry the view along. */
const CALM = !!globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
export const SEAT = { x: 0.36, y: 1.17, z: 0.72 };
export function rideCamera(g: Game, camera: PerspectiveCamera, dt: number) {
  const c = g.riding!, p = g.player, l = live(g), sn = Math.sin(c.yaw), cs = Math.cos(c.yaw), k = CALM ? 0 : 1; if (g.carYaw !== null) p.yaw += wrapAngle(c.yaw - g.carYaw); g.carYaw = c.yaw;
  const slow = dt > 0 ? (l.was - c.speed) / dt : 0; l.was = c.speed; l.lean += (clamp(c.spin * c.speed * 0.014, -0.09, 0.09) - l.lean) * Math.min(1, dt * 3.5); l.nod += (clamp(slow * 0.006, -0.02, 0.04) - l.nod) * Math.min(1, dt * 5);
  const x = SEAT.x + l.lean * 0.7 * k, shake = Math.sin(c.turnF * 1.7) * 0.004 * Math.min(1, c.speed / 6) * k;
  camera.position.set(c.x + x * cs + SEAT.z * sn, c.y + SEAT.y + shake, c.z - x * sn + SEAT.z * cs); camera.rotation.set(p.pitch - l.nod * k, p.yaw, -l.lean * 0.6 * k);
}

// ---------- every frame ----------
/** A game saved during a ride goes on from the same spot. */
function resume(g: Game) {
  const t = taxis(g.sim).trip!, p = g.player, l = live(g), c = g.traffic.addCab(p.x, p.z, t.yaw ?? p.yaw, t.driver); hold(g, c); l.here = true; c.cab!.dolly = t.dolly; seat(g, c); l.shown = meter(t);
  if (t.cut) t.there = true; if (t.there) { c.mode = 'parked'; return; }
  l.total = makeFor(g, c, t.to) / Math.max(0.05, 1 - t.done);
}
function rideOn(g: Game, dt: number) {
  const c = g.riding!, p = g.player, l = live(g), t = taxis(g.sim).trip; Object.assign(p, { x: c.x, z: c.z, y: c.y, vy: 0, lag: 0 });
  if (!g.traffic.cars.includes(c)) { stepOut(g); return; }
  if (!t) { if (g.wanted) { says(g, 'Police? Not in my taxi. Out.', 'bad'); stepOut(g); } return; }
  t.yaw = c.yaw; if (t.there) { if (g.wanted) { says(g, 'I don\'t want any trouble. Out.', 'bad'); payUp(g, 'exact'); } return; }
  if (c.mode === 'parked') { if (!t.cut && across(g, c, t.to)) cross(g, c, t.to); else arrive(g); return; }
  if (!t.cut) {
    t.done = clamp(1 - left(g, c, t.to) / l.total, t.done, 1); const n = meter(t); if (n !== l.shown) { l.shown = n; g.sfx('tick', 0.45); }
    if (t.done > 0.4) look(g); if (g.wanted) { says(g, 'Is that for you? I\'m pulling over.', 'bad'); stopHere(g); }
  }
  if ((l.talk -= dt) <= 0) { l.talk = 11 + Math.random() * 8; l.said = chatter(g.sim, t, g.corner().district, l.said); says(g, l.said); }
}
/** The one that is coming, or waiting. Recalibrates route or respawns nearby if stuck, despawned, or taking too long. */
function expect(g: Game, dt: number) {
  const l = live(g), c = l.cab!, p = g.player, leave = (why: string) => { sendOff(g, c); g.hooks.toast(why, 'bad'); };
  if (!c.cab || c.mode === 'player') { l.cab = null; return; }
  if (!g.traffic.cars.includes(c)) {
    l.cab = null;
    if (!l.here && !g.wanted && l.recal < 2) {
      const prevRecal = l.recal;
      dispatch(g, { x: p.x, z: p.z }, l.driver);
      l.recal = prevRecal + 1;
      g.hooks.toast('Dispatch sent a closer taxi', 'info');
    }
    return;
  }
  l.t += dt; if (g.wanted) { leave('The taxi sees the police and drives off'); return; }
  if (!l.here) {
    if (c.mode === 'parked') { l.here = true; l.t = 0; l.stuck = 0; g.sfx('horn', 0.35, { x: c.x, z: c.z }); g.hooks.toast('Your taxi is here', 'good'); return; }
    // Track movement progress to detect stalled/blocked pathfinding early.
    if (dist2(c.x, c.z, l.lastX, l.lastZ) > 1.5 ** 2) { l.lastX = c.x; l.lastZ = c.z; l.stuck = 0; }
    else l.stuck += dt;
    const tooLong = l.t >= RECAL_SECS && l.recal === 0 && dist2(c.x, c.z, p.x, p.z) > 22 ** 2;
    const stalled = l.stuck >= STUCK_SECS || c.knocked;
    if ((stalled || tooLong) && l.t < LATEST) {
      const stop = pullUp(g, c, laneAt(g.city, p));
      if (l.recal === 0) {
        // First recalibration: re-plan a clean route from current position to the player's current curb.
        l.recal = 1; l.stuck = 0; c.knocked = false; c.speed = Math.max(c.speed, 4);
        headFor(g, c, stop);
      } else if (l.recal === 1) {
        // Second recalibration: relocate cleanly around the nearest block / up the pickup street and drive straight in.
        l.recal = 2; l.stuck = 0;
        const fresh = spawnPointFor(g, { x: p.x, z: p.z }, stop);
        Object.assign(c, { x: fresh.x, z: fresh.z, y: g.ground(fresh.x, fresh.z), yaw: fresh.yaw, speed: 6, vx: 0, vz: 0, spin: 0, steer: 0, knocked: false });
        headFor(g, c, stop);
        l.lastX = c.x; l.lastZ = c.z;
      } else {
        // Still blocked after relocating: pull it straight to the curb so the player is never softlocked waiting.
        headFor(g, c, stop);
        setDown(g, c);
        l.here = true; l.t = 0; l.stuck = 0; g.sfx('horn', 0.35, { x: c.x, z: c.z }); g.hooks.toast('Your taxi is here', 'good');
        return;
      }
    }
    if (l.t >= LATEST) {
      const stop = pullUp(g, c, laneAt(g.city, p));
      headFor(g, c, stop);
      setDown(g, c);
      l.here = true; l.t = 0; l.stuck = 0; g.sfx('horn', 0.35, { x: c.x, z: c.z }); g.hooks.toast('Your taxi is here', 'good');
    }
    return;
  }
  if (l.t > TAXI.stays || (l.t > 15 && dist2(c.x, c.z, p.x, p.z) > 90 ** 2)) leave('The taxi got tired of waiting');
}
export const taxiPlay: Play = {
  step(g, dt) {
    const l = live(g), t = taxis(g.sim), now = g.sim.now(); if (t.trip && !g.riding) { if (g.fallen) t.trip = null; else resume(g); }
    for (const o of l.off) if ((o.t -= dt) <= 0 && g.traffic.cars.includes(o.c) && o.c.mode !== 'player' && !o.c.stolen) { if (o.c.cab) { o.c.cab.held = false; o.c.cab.taken = false; } g.traffic.rejoin(o.c); } l.off = l.off.filter(o => o.t > 0);
    if (g.riding) { rideOn(g, dt); return; }
    if (l.cab) { expect(g, dt); return; }
    if (!t.call || now < t.call.due) return;
    if (now > t.call.due + 2 || dist2(t.call.x, t.call.z, g.player.x, g.player.z) > 170 ** 2) { t.call = null; g.hooks.toast('Your taxi came and went', 'bad'); } else if (g.wanted) { t.call = null; g.hooks.toast('Your taxi turned round when it saw the police', 'bad'); } else dispatch(g);
  },
  targets(g, near, out) {
    const l = live(g), c = l.cab, p = g.player; if (g.riding) return;
    if (c && l.here && c.cab && near(c.x, c.z, DOOR)) out.push({ x: c.x, y: c.y + 0.9, z: c.z, reach: DOOR, label: 'Get in the back', act: () => getIn(g, c), alt: { label: 'Drag the driver out', act: () => { c.mode = 'traffic'; enterCar(g, c); } } });
    const q = passing(g); if (!q || near(q.x, q.z, 5)) return;
    // Offered in the direction of the taxi, not at it, so that looking its way is enough.
    const d = Math.hypot(q.x - p.x, q.z - p.z); out.push({ x: p.x + ((q.x - p.x) / d) * 2.3, y: p.y + g.body.eye, z: p.z + ((q.z - p.z) / d) * 2.3, label: 'Wave down the taxi', act: () => wave(g, q) });
  },
  markers: g => { const l = live(g); return l.cab && l.here && l.cab !== g.riding ? [{ x: l.cab.x, y: 2.1, z: l.cab.z, kind: 'pickup' }] : []; },
  home(g) { games.delete(g); taxis(g.sim).trip = null; taxis(g.sim).call = null; },
};
/** Which drivers could take another taxi out: on duty, and not in one already. */
export const spareDrivers = (g: Game, cars: readonly Car[]) => { const busy = new Set(cars.map(c => c.cab?.driver)); return onDuty(g.sim).filter(i => !busy.has(i)); };
export const placeSpot = (g: Game, lot: number) => doorOf(g.city.lots[lotOf(lot)]);
