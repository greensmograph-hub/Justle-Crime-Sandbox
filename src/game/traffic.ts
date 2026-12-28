import { roadGrip, weatherNow } from '../sim/weather';
import type { Place } from '../sim/carlots';
import type { Rough } from '../sim/carworth';
import { outOfTown, roadsAt } from '../world/country';
import { isShut } from '../sim/rundown';
import { clamp, dist2, wrapAngle } from '../core/rng';
import { groundHeight, nearestCornerId, type DistrictKind } from '../world/city';
import { garageAt, garagesOf, stallsOf } from '../world/garage';
import { bustle } from '../sim/schedule';
import { FIRE, shot, batter, burnOut, fireOdds, fresh, harmFor, lostTires, type Harm } from '../sim/damage';
import { PEDALED } from '../render/vehicles';
import { KINDS, RIM, SPECS, specWith, bounce, driveCar, road, sway, type CarKind, type Motion, type Pedals } from './carPhysics';
import { outNow, TAXI } from '../sim/taxi';
import { laneOf } from './lanes';
import { stopAhead } from '../world/signals';
import { spareDrivers } from './taxi';
import { swing, trunk, turnHinges, type Hinge } from './carDoors';
import { joltCargo, loseCargo } from './cargo';
import { leaveCar } from './drive';
import type { HotCar } from '../sim/hotcar';
import type { Mark as CarMark } from '../sim/exporter';
import type { Game } from './game';
import { fling } from './thrown';
import { bump, cycleSpec, ridersOut, type Cycle } from './bicycles';
import type { Ride } from '../sim/needs';
import { TUNE, grade, type Tune } from '../sim/tune';

export interface Car extends Motion {
  /** Standing on a lot with a price on it, see carlots.ts. `demo` is out on a test drive. */ sale?: { key: string; place: Place; slot: number }; demo?: boolean; /** One of the player's own, for sale on their lot: its number there. */ unit?: number; /** The worn look of one that was bought used. */ rough?: Rough; harm: Harm;
  /** Which of its kind's skins it wears. */ color: number; mode: 'parked' | 'traffic' | 'player' | /** Driven by somebody to a place of their choosing. */ 'route' | /** One of the crew is driving a route. */ 'crew'; /** The points still to drive through. */ path?: { x: number; z: number }[]; from: number; to: number; next: number; leg: 0 | 1; stuck: number;
  /** Running without its key. */ stolen: boolean; /** Somebody saw it being taken. */ seen?: boolean; /** How long it has been stolen. Only on a car the player took. */ hot?: HotCar; /** What sets this one apart: on a list, watched, tracked. */ mark?: CarMark; /** Corners its driver keeps going round, instead of wandering. */ beat?: number[]; /** The door lock has been beaten. */ open: boolean; /** Seconds of alarm left. */ alarm: number;
  /** Shoved, and sliding until it comes to rest. */ knocked: boolean; /** Seconds until the next hit counts. */ dent: number; /** Doors and trunk, while any of them is open. */ hinges: Hinge[] | null; /** Paid for, so it is nobody else's. */ bought?: boolean; /** Belongs to the crew: the id of a van in sim/routes.ts. */ crew?: number; /** Crates to draw in the back. */ boxes?: number; /** The work done to the player's own car. The same object as on the `Ride`, except while a new look is being tried on. */ tune?: Tune; /** The station its speakers play while nobody drives it, counted from 1. */ loud?: number; /** What a bicycle is and looks like. */ bicycle?: Cycle;
  /** A working taxi: who drives it, see sim/taxi.ts. Its roof sign is lit unless it is `taken`, and `held` while it is there for the player. `dolly`: the hand truck in its trunk. */ cab?: { driver: number; taken: boolean; held?: boolean; dolly?: number };
}
/** Smoke and tyre marks, kept as plain numbers for the renderer. */
export interface Puff { x: number; y: number; z: number; vx: number; vy: number; vz: number; age: number; life: number; dark: boolean; /** Against the size of tyre smoke. */ size?: number; /** Something other than smoke. Sparks and glass fall. */ kind?: 'flame' | 'spark' | 'glass' }
/** A tire that has come off and is rolling away, or lying in the road. */
export interface LooseTire { kind: CarKind; color: number; x: number; y: number; z: number; vx: number; vy: number; vz: number; yaw: number; turn: number; /** 0 upright, up to a quarter turn when it lies flat. */ lean: number }
export interface Mark { x: number; y: number; z: number; yaw: number; len: number; t: number }
/** Cars come and go no nearer than this. */
const FAR = 140;
/** How hard a motorcycle has to hit, in m/s straight into something, to throw its rider. */
const THROWN = 5.5;
const MIDDLE = 2, /** Bicycles keep out to the side. */ EDGE = 2.7, PUFFS = 110, TIRES = 12, MARKS = 260;
/** Plain cars fill the streets; the rest turn up now and then. */
const MIX: CarKind[] = ['sedan', 'hatch', 'cruiser', 'wagon', 'sedan', 'coupe', 'hatch', 'taxi', 'van', 'cruiser', 'pickup', 'sedan', 'truck', 'wagon', 'hatch', 'offroad', 'cruiser', 'sedan', 'police', 'van', 'hatch', 'vintage', 'pickup', 'taxi', 'wagon', 'coupe', 'limo', 'sedan', 'icecream', 'cruiser', 'hatch', 'wreck', 'offroad', 'sedan', 'van', 'riot', 'wagon'];
const DRIVEN = MIX.filter(k => k !== 'wreck' && k !== 'taxi');
/** What takes a plain car's place now and then, by the part of town. The rarer a model, the less often it is named. */
const LOCAL: Record<DistrictKind, CarKind[]> = {
  downtown: ['gt', 'luxsuv', 'compact', 'gt', 'luxsuv', 'compact', 'minivan', 'gt', 'luxsuv', 'armored', 'ambulance'],
  suburb: ['minivan', 'luxsuv', 'trail', 'minivan', 'gt', 'compact', 'minivan', 'luxsuv', 'trail', 'ambulance'],
  rowhouse: ['minivan', 'compact', 'trail', 'minivan', 'lowrider', 'compact', 'hearse', 'minivan', 'trail', 'ambulance'],
  oldtown: ['lowrider', 'compact', 'minivan', 'lowrider', 'trail', 'compact', 'hearse', 'minivan', 'armored'],
  projects: ['lowrider', 'minivan', 'lowrider', 'compact', 'trail', 'lowrider', 'minivan', 'hearse', 'ambulance'],
  industrial: ['boxtruck', 'tow', 'boxtruck', 'trail', 'tow', 'boxtruck', 'tow', 'trail', 'armored'],
};
const PLAIN: ReadonlySet<CarKind> = new Set<CarKind>(['sedan', 'hatch', 'wagon', 'cruiser', 'van', 'coupe', 'pickup', 'truck']);
/** The car that stands or drives here in place of `kind`: about one plain car in four makes way, so there are no more cars than before. */
export function localKind(kind: CarKind, district: DistrictKind, n: number): CarKind {
  const h = Math.imul(n ^ 0x5bd1e995, 2654435761) >>> 0;
  return PLAIN.has(kind) && (h >>> 9) % 4 === 0 ? LOCAL[district][(h >>> 17) % LOCAL[district].length] : kind;
}
/** Motorcycles take the place of a car here and there, street bikes most often. */
const BIKES: CarKind[] = ['roadster', 'sportbike', 'roadster', 'steambike'];
const bikeFor = (n: number) => BIKES[Math.abs(n) % BIKES.length];
/** Longer than this a car needs a free space beside it to park. */
const LONG = 5.1;

/** Parked cars, traffic that keeps to its lane, and the car you are driving. */
export class Traffic {
  /** Cars that are only for show and rusted shells, part of the look of a block (game/blockScene.ts). Nobody can use them. */
  decor: Car[] = []; scrap: { x: number; y: number; z: number; yaw: number; of: unknown }[] = [];
  cars: Car[] = []; puffs: Puff[] = []; marks: Mark[] = []; tires: LooseTire[] = []; clock = 0;
  /** The car the view is on while it is worked on. Others that stop in front of the view are left out of the picture. */ shown: Car | null = null; /** The one the player rides in the back of, seen from inside. */ inside: Car | null = null;
  private nextMark = 0; private lastMark: { x: number; z: number }[] = []; private puffAt = 0;
  constructor(private g: Game) {
    g.city.parked.forEach((s, i) => {
      let kind = this.local(MIX[(i * 5 + g.city.seed) % MIX.length], s.x, s.z, i + g.city.seed); if (SPECS[kind].len > LONG && g.city.parked.some(o => o !== s && dist2(o.x, o.z, s.x, s.z) < 64)) kind = 'sedan';
      if ((i * 7 + g.city.seed) % 13 === 4) kind = bikeFor(i + g.city.seed);
      if (s.kind) kind = s.kind;
      this.cars.push(this.make(s.x, s.z, s.yaw, kind === 'ambulance' ? 0 : i * 7 + g.city.seed, kind)); // its first coat is the white one
    });
    for (const l of garagesOf(g.city)) for (const s of stallsOf(g.city, l)) this.cars.push(Object.assign(this.make(s.x, s.z, s.yaw, s.color, s.kind), { y: s.y }));
    for (let i = this.drivers(); i > 0; i--) this.join(i);
    for (let i = ridersOut(g); i > 0; i--) this.join(i, 0, PEDALED[i % 2]);
    const own = g.sim.state.x.needs.ride; if (own) { const y = own.y ?? groundHeight(g.city, own.x, own.z); this.cars = this.cars.filter(c => c.mode !== 'parked' || dist2(c.x, c.z, own.x, own.z) > 20 || Math.abs(c.y - y) > 1.5); this.mine(own, own); } // whoever used to park there finds somewhere else
    const s = g.sim.state.car; if (s) { const c = Object.assign(this.make(s.x, s.z, s.yaw, s.color, KINDS[s.kind ?? 0] ?? 'sedan'), { stolen: true, open: true, damage: s.damage ?? 0, seen: !!s.seen, ...(s.y !== undefined && { y: s.y }), hot: s.hot === undefined ? { since: g.sim.now(), old: true } : s.hot ?? undefined, ...(s.mark && { mark: s.mark, ...(s.mark.paint !== undefined && { tune: { paint: s.mark.paint } }) }) }); this.cars.push(c); this.look(c, s.harm); }
  }
  private local(kind: CarKind, x: number, z: number, n: number): CarKind { const { city } = this.g; return outOfTown(city, x) ? kind : localKind(kind, city.districts[city.corners[nearestCornerId(city, x, z)].district].kind, n); }
  /** Whether the player is out in the county, where the roads are quiet and no taxi goes. */
  private get away() { return outOfTown(this.g.city, this.g.player.x); }
  /** Everybody on the road where the player was goes home, and others are out where they are now. Cars with something to do, and the player's own, stay. */
  resettle() { const busy = (c: Car) => c.mode !== 'traffic' || !!c.mark || !!c.beat || c.stolen || !!c.sale || c.unit !== undefined || !!c.cab?.held || !!c.bicycle?.id; this.cars = this.cars.filter(busy); for (let i = this.drivers(); i > 0; i--) this.join(i, 45); for (let i = this.away ? 1 : ridersOut(this.g); i > 0; i--) this.join(i, 45, PEDALED[i % 2]); }
  /** How many are out driving: 22 in a city of 7 by 7 blocks, the same crowding at other sizes, and fewer by night. */
  private drivers() { const { roadX, roadZ } = this.g.city; if (this.away) return Math.round(6 * Math.max(0.35, bustle(this.g.sim.state.hour))); return Math.round(((22 * (roadX.length - 1) * (roadZ.length - 1)) / 49) * Math.max(0.35, bustle(this.g.sim.state.hour))); }
  /** Puts another car on a random stretch of road, at least this far from the player. */
  private join(i: number, clear = 0, rides?: CarKind) {
    // Taxis make up their own number, with a driver each.
    const { g } = this, cabs = this.cars.filter(c => c.cab).length, off = spareDrivers(g, this.cars), spare = !rides && !this.away && cabs < outNow(g.sim, g.city) ? off[Math.floor(Math.random() * off.length)] : undefined;
    const all = (this.away ? g.city.country!.edges : g.city.edges).filter(([p, q]) => !isShut(g.city, p, q)), [a, b] = all[Math.floor(Math.random() * all.length)], flip = Math.random() < 0.5, c = this.make(0, 0, 0, i, rides ?? (spare === undefined ? i % 8 === 3 ? bikeFor(i >> 3) : DRIVEN[(i * 5 + g.city.seed) % DRIVEN.length] : 'taxi')); if (spare !== undefined) c.cab = { driver: spare, taken: Math.random() < TAXI.taken };
    Object.assign(c, { speed: 7, mode: 'traffic', from: flip ? a : b, to: flip ? b : a, leg: 1 });
    this.choose(c);
    const A = g.city.corners[c.from], B = g.city.corners[c.to], [ox, oz] = this.lane(c.from, c.to, c), t = 0.2 + Math.random() * 0.6;
    c.x = A.x + (B.x - A.x) * t + ox; c.z = A.z + (B.z - A.z) * t + oz; if (!rides && !c.cab) { c.kind = this.local(c.kind, c.x, c.z, Math.floor(Math.random() * 1e6)); if (c.kind === 'ambulance') c.color = 0; } c.yaw = Math.atan2(-(B.x - A.x), -(B.z - A.z)); c.y = 0;
    if (!clear || dist2(c.x, c.z, g.player.x, g.player.z) > clear * clear) this.cars.push(c);
  }
  /** The roads fill up in the morning and empty at night, one car at a time and well out of sight. */
  private flow() {
    this.flowOf(false, this.drivers()); this.flowOf(true, this.away ? 1 : ridersOut(this.g));
  }
  private flowOf(pedal: boolean, want: number) {
    const { player: p } = this.g, out = this.cars.filter(c => c.mode === 'traffic' && !c.knocked && !c.mark && SPECS[c.kind].pedal === pedal), n = Math.floor(Math.random() * 1000), gone = (c: Car) => dist2(c.x, c.z, p.x, p.z) > FAR * FAR, cabs = out.filter(c => c.cab && gone(c));
    // Out of sight, taxis pick people up and drop them off, and go home when there are too many.
    if (!pedal && cabs.length) { const c = cabs[Math.floor(Math.random() * cabs.length)]; if (Math.random() < 0.05) c.cab!.taken = Math.random() < TAXI.taken; if (this.cars.filter(q => q.cab).length > outNow(this.g.sim, this.g.city)) { this.cars = this.cars.filter(q => q !== c); return; } }
    if (out.length < want) this.join(n, FAR, pedal ? PEDALED[n % 2] : undefined); else if (out.length > want) { const c = out.find(q => !q.cab && gone(q)); if (c) this.cars = this.cars.filter(q => q !== c); }
  }
  /** Gives a car the damage it was saved with, or a likely look for its number, and sets it down on the wheels it has. */
  look(c: Car, harm?: Harm) { const was = lostTires(c.harm); c.harm = harm ?? harmFor(c.damage, c.color); if (was + lostTires(c.harm)) this.settle(c); return c; }
  private settle(c: Car) { if (c.y > 1 && garageAt(this.g.city, c.x, c.z)) return; /* its deck may not be built yet */ const s = SPECS[c.kind]; this.wheels(c); const [a, b, d, e] = road; c.y = (a + b + d + e) / 4; c.pitch = (a + b - d - e) / 2 / (s.front + s.back); c.roll = (b + e - a - d) / 2 / s.wide; }
  private make(x: number, z: number, yaw: number, color: number, kind: CarKind): Car {
    return { kind, x, z, yaw, color, vx: 0, vz: 0, spin: 0, speed: 0, steer: 0, y: groundHeight(this.g.city, x, z), pitch: 0, roll: 0, vy: 0, vp: 0, vr: 0, turnF: x, turnR: z, skid: 0, braking: false, reversing: false, damage: 0, harm: fresh(),
      mode: 'parked', from: 0, to: 0, next: 0, leg: 0, stuck: 0, stolen: false, open: false, alarm: 0, knocked: false, dent: 0, hinges: null };
  }
  dress(x: number, z: number, yaw: number, color: number, kind: CarKind): Car { const c = this.make(x, z, yaw, color, kind); this.decor.push(c); return c; }
  /** A car in a parking garage space, up on its deck. */
  stall(x: number, y: number, z: number, yaw: number, kind: CarKind): Car { const c = Object.assign(this.make(x, z, yaw, 0x3a3c40, kind), { y }); this.cars.push(c); return c; }
  /** The car the player paid for, if there is one. */
  bought() { return this.cars.find(c => c.bought); }
  private mine(r: Ride, at: { x: number; y?: number; z: number; yaw: number }) { const c = Object.assign(this.make(at.x, at.z, at.yaw, r.color, r.kind as CarKind), { stolen: true, open: true, bought: true, damage: r.damage, tune: r.tune, rough: r.rough }); if (at.y !== undefined) c.y = at.y; this.cars.push(c); return this.look(c, r.harm); }
  /** The nearest parked car whose place at the kerb the player's own could take. */
  kerb(kind: string): Car | undefined {
    const p = this.g.player, old = this.bought(), space = (c: Car) => SPECS[kind as CarKind].len <= LONG || !this.cars.some(o => o !== c && o !== old && o.mode === 'parked' && dist2(o.x, o.z, c.x, c.z) < 64);
    return this.cars.filter(c => c.mode === 'parked' && c.y < 1 && !SPECS[c.kind].pedal && !c.stolen && !c.open && !c.knocked && !c.cab && !c.sale && c.unit === undefined && dist2(c.x, c.z, p.x, p.z) > 36).sort((a, b) => dist2(a.x, a.z, p.x, p.z) - dist2(b.x, b.z, p.x, p.z)).find(space);
  }
  /** Parks the player's own car in that place. */
  bring(r: Ride, spot: Car): Car { const old = this.bought(); this.cars = this.cars.filter(c => c !== spot && c !== old); return this.mine(r, spot); }
  /** Leaves a car by the kerb with its key in it, in the first gap from here along the street. */
  leave(x: number, z: number, yaw: number, kind: CarKind): Car {
    const fx = -Math.sin(yaw), fz = -Math.cos(yaw), room = SPECS[kind].len + 1; let at = 0;
    for (const t of [0, 5, -5, 10, -10, 15]) if (!this.cars.some(o => o.mode === 'parked' && o.y < 1 && dist2(o.x, o.z, x + fx * t, z + fz * t) < room * room)) { at = t; break; }
    const c = Object.assign(this.make(x + fx * at, z + fz * at, yaw, Math.floor(x + z) & 7, kind), { stolen: true, open: true }); this.cars.push(c); return c;
  }
  /** Puts a car at the kerb, or null when another one is in the way. `gap` is how near the next one may be, less for bays side by side. */
  park(x: number, z: number, yaw: number, kind: CarKind, color = 0, gap = 4.8): Car | null { if (this.cars.some(o => o.mode !== 'traffic' && o.y < 1 && !SPECS[o.kind].pedal && dist2(o.x, o.z, x, z) < gap * gap)) return null; const c = this.make(x, z, yaw, color, kind); this.cars.push(c); return c; }
  /** Stands a bicycle somewhere. */
  cycle(x: number, z: number, yaw: number, kind: CarKind, bicycle: Cycle, damage = 0): Car { const c = Object.assign(this.make(x, z, yaw, 0, kind), { bicycle, damage, turnF: 0, turnR: 0 }); this.cars.push(c); return c; }
  /** Somebody rides away on one from here, into the traffic. */
  rideOff(x: number, z: number, kind: CarKind, bicycle: Cycle) {
    const { corners } = this.g.city, from = corners.reduce((a, b) => (dist2(b.x, b.z, x, z) < dist2(a.x, a.z, x, z) ? b : a)), to = roadsAt(from).map(n => corners[n]).reduce((a, b) => (dist2(b.x, b.z, x, z) < dist2(a.x, a.z, x, z) ? b : a));
    const c = Object.assign(this.make(x, z, Math.atan2(-(to.x - from.x), -(to.z - from.z)), 0, kind), { bicycle, mode: 'traffic' as const, from: from.id, to: to.id, leg: 1 as const }); this.choose(c); this.cars.push(c);
  }
  private lane(a: number, b: number, c: Car): [number, number] {
    const LANE = SPECS[c.kind].pedal ? EDGE : MIDDLE;
    const A = this.g.city.corners[a], B = this.g.city.corners[b], l = Math.hypot(B.x - A.x, B.z - A.z);
    return [(-(B.z - A.z) / l) * LANE, ((B.x - A.x) / l) * LANE];
  }
  /** A taxi with this driver, there for the player. */
  addCab(x: number, z: number, yaw: number, driver: number): Car { const c = Object.assign(this.make(x, z, yaw, 0, 'taxi'), { cab: { driver, taken: false, held: true } }); this.cars.push(c); return c; }
  /** Pulls out from the curb and drives on with the rest. */
  rejoin(c: Car) { const l = laneOf(this.g.city, c); Object.assign(c, { mode: 'traffic', path: undefined, from: l.a, to: l.b, leg: 1, stuck: 0, y: 0, pitch: 0, roll: 0 }); swing(c, () => true, false); this.choose(c); }
  /** Sets somebody driving round and round these corners. */
  circle(c: Car, beat: number[]) {
    const [a, b] = beat, A = this.g.city.corners[a], B = this.g.city.corners[b], [ox, oz] = this.lane(a, b, c); Object.assign(c, { mode: 'traffic', beat, from: a, to: b, leg: 1, speed: 6, y: 0, x: A.x + (B.x - A.x) * 0.3 + ox, z: A.z + (B.z - A.z) * 0.3 + oz, yaw: Math.atan2(-(B.x - A.x), -(B.z - A.z)) }); this.choose(c);
  }
  private choose(c: Car) { if (c.beat) { c.next = c.beat[(c.beat.indexOf(c.to) + 1) % c.beat.length]; return; } const o = roadsAt(this.g.city.corners[c.to]).filter(n => n !== c.from); c.next = o[Math.floor(Math.random() * o.length)] ?? c.from; }

  update(dt: number) {
    const { city, player: p } = this.g; if (Math.floor(this.clock) !== Math.floor(this.clock + dt)) this.flow(); this.clock += dt;
    for (const c of this.cars) {
      if (c.dent > 0) c.dent -= dt;
      if (c.alarm > 0) { const was = c.alarm; c.alarm -= dt; if (Math.floor(was / 0.8) !== Math.floor(c.alarm / 0.8)) this.g.sfx('horn', 1, { x: c.x, z: c.z }); }
      if (c.harm.fire) this.burn(c, dt);
      if (c.mode === 'player') continue;
      if (c.knocked) { this.slide(c, dt); continue; }
      if (c.mode === 'route') { this.driven(c, dt); continue; }
      if (c.mode !== 'traffic') continue;
      // Leg 1 runs down the block to the stop line; leg 0 crosses the junction into the next lane.
      const A = city.corners[c.from], B = city.corners[c.to], [ox, oz] = this.lane(c.from, c.to, c), l = Math.hypot(B.x - A.x, B.z - A.z), ux = (B.x - A.x) / l, uz = (B.z - A.z) / l;
      const tx = c.leg ? B.x - ux * 6 + ox : A.x + ux * 6 + ox, tz = c.leg ? B.z - uz * 6 + oz : A.z + uz * 6 + oz, dx = tx - c.x, dz = tz - c.z, d = Math.hypot(dx, dz);
      if (d < 1.2 || (c.leg && dx * ux + dz * uz < 0)) { if (c.leg) { c.from = c.to; c.to = c.next; c.leg = 0; this.choose(c); } else c.leg = 1; continue; }
      const s = SPECS[c.kind]; let want = s.pedal ? 5.5 : c.leg ? 8.5 : 5;
      const close = dist2(c.x, c.z, p.x, p.z) < 90 * 90; if (close && this.blocked(c)) want = 0; else if (close && !s.pedal) want = this.behind(c, want);
      c.stuck = want ? 0 : c.stuck + dt; if (c.stuck > 6) want = 3;
      // Red lights, and whoever is already waiting at them. Nobody loses patience with either.
      const held = Math.min(this.atLights(c), this.queued(c)); if (held < want) { want = held; if (held < 0.5) c.stuck = 0; }
      const was = c.speed, turn = wrapAngle(Math.atan2(-dx, -dz) - c.yaw) * Math.min(1, dt * 4);
      c.speed += (want - c.speed) * Math.min(1, dt * (want < c.speed ? 5 : 1.5)); c.braking = want < c.speed - 0.5;
      c.yaw += turn; c.spin = turn / Math.max(dt, 1e-3);
      c.vx = (dx / d) * c.speed; c.vz = (dz / d) * c.speed; c.x += c.vx * dt; c.z += c.vz * dt;
      c.steer += (clamp((-c.spin * (s.front + s.back)) / Math.max(2, c.speed), -0.5, 0.5) - c.steer) * Math.min(1, dt * 8);
      c.turnF += (c.speed / s.wheel) * dt; c.turnR = c.turnF;
      if (close) { road.fill(0); sway(c, s, clamp((c.speed - was) / Math.max(dt, 1e-3), -8, 8), -c.spin * c.speed, dt); }
    }
    for (const t of this.tires) this.rollOff(t, dt);
    for (const q of this.puffs) { q.age += dt; if (q.kind && q.kind !== 'flame') { q.vy -= 9 * dt; if (q.y < 0.05) q.vy = Math.abs(q.vy) * 0.3; } q.x += q.vx * dt; q.y += q.vy * dt; q.z += q.vz * dt; }
    if (this.puffs.some(q => q.age >= q.life)) this.puffs = this.puffs.filter(q => q.age < q.life);
  }
  /** Somebody drives this car along the streets through these points, and parks at the last one. */
  send(c: Car, path: { x: number; z: number }[]) { c.mode = 'route'; c.path = path.slice(); c.stuck = 0; c.knocked = false; swing(c, () => true, false); }
  private driven(c: Car, dt: number) {
    const path = c.path!, p = this.g.player;
    while (path.length > 1 && dist2(c.x, c.z, path[0].x, path[0].z) < 6) path.shift();
    const dx = path[0].x - c.x, dz = path[0].z - c.z, d = Math.hypot(dx, dz);
    if (path.length === 1 && d < 0.4) { c.mode = 'parked'; c.path = undefined; c.speed = c.vx = c.vz = c.spin = c.steer = 0; c.braking = false; return; }
    let left = d; for (let i = 1; i < path.length; i++) left += Math.hypot(path[i].x - path[i - 1].x, path[i].z - path[i - 1].z);
    // Quick down the street, slow into a corner and gently to a stop.
    let want = Math.min(12, 1 + Math.sqrt(8 * left), path.length > 1 && d < 10 ? 5 : 12);
    const fx = -Math.sin(c.yaw), fz = -Math.cos(c.yaw), s = SPECS[c.kind];
    const blocked = (x: number, z: number, half: number) => { const rx = x - c.x, rz = z - c.z, f = rx * fx + rz * fz; return f > 0.5 && f < 6 && Math.abs(rx * fz - rz * fx) < half; };
    if (c.cab ? this.blocked(c) : blocked(p.x, p.z, 1.4) || this.cars.some(o => o !== c && o.mode !== 'parked' && blocked(o.x, o.z, 1.4))) want = 0;
    c.stuck = want ? 0 : c.stuck + dt; if (c.stuck > 3) want = 3; // they don't wait long
    if (c.cab) { const held = this.atLights(c); if (held < want) { want = held; if (!held) c.stuck = 0; } } // taxis stop at red lights; somebody running from something doesn't
    const was = c.speed, turn = wrapAngle(Math.atan2(-dx, -dz) - c.yaw) * Math.min(1, dt * 6), m = Math.min(d, c.speed * dt);
    c.speed += (want - c.speed) * Math.min(1, dt * (want < c.speed ? 5 : 1.8)); c.braking = want < was - 0.5;
    c.yaw += turn; c.spin = turn / Math.max(dt, 1e-3);
    c.vx = (dx / (d || 1)) * c.speed; c.vz = (dz / (d || 1)) * c.speed; c.x += (dx / (d || 1)) * m; c.z += (dz / (d || 1)) * m; c.y = groundHeight(this.g.city, c.x, c.z);
    c.turnF += (c.speed / s.wheel) * dt; c.turnR = c.turnF;
  }
  /** The most this car may be doing with the lights as they are. */
  private atLights(c: Car) {
    const rest = stopAhead(this.g.city, c.x, c.z, -Math.sin(c.yaw), -Math.cos(c.yaw), SPECS[c.kind].front, c.speed, this.clock);
    return rest === null ? Infinity : rest < 0.3 ? 0 : Math.max(1, Math.sqrt(7 * rest));
  }
  /** The same for the car in front on this stretch, so that a line forms at a red light even out of sight. */
  private queued(c: Car) {
    const A = this.g.city.corners[c.from], B = this.g.city.corners[c.to], l = Math.hypot(B.x - A.x, B.z - A.z), ux = (B.x - A.x) / l, uz = (B.z - A.z) / l, at = (c.x - A.x) * ux + (c.z - A.z) * uz; let most = Infinity;
    for (const o of this.cars) {
      if (o === c || o.from !== c.from || o.to !== c.to || o.mode !== 'traffic' || o.knocked || SPECS[o.kind].pedal) continue;
      const gap = (o.x - A.x) * ux + (o.z - A.z) * uz - at; if (gap <= 0 || gap > 20) continue;
      most = Math.min(most, Math.max(o.speed, Math.sqrt(6 * Math.max(0, gap - SPECS[c.kind].front - SPECS[o.kind].back - 1.2))));
    }
    return most;
  }
  /** Drivers stay behind a bicycle, at its pace. */
  private behind(c: Car, want: number) {
    const fx = -Math.sin(c.yaw), fz = -Math.cos(c.yaw);
    for (const o of this.cars) if (o.mode === 'traffic' && SPECS[o.kind].pedal) { const rx = o.x - c.x, rz = o.z - c.z, f = rx * fx + rz * fz; if (f > 0 && f < 11 && Math.abs(rx * fz - rz * fx) < 1.6) want = Math.min(want, Math.max(0, o.speed + (f - 6) * 0.6)); }
    return want;
  }
  /** Somebody or something is right in front of this car. */
  blocked(c: Car) {
    const p = this.g.player, fx = -Math.sin(c.yaw), fz = -Math.cos(c.yaw), ahead = (x: number, z: number, half: number) => { const rx = x - c.x, rz = z - c.z, f = rx * fx + rz * fz; return f > 0.5 && f < 7.5 && Math.abs(rx * fz - rz * fx) < half; };
    return ahead(p.x, p.z, 1.6) || this.cars.some(o => o !== c && o.mode !== 'parked' && !(o.mode === 'traffic' && SPECS[o.kind].pedal) && ahead(o.x, o.z, 1.5)) || this.g.crowd.list.some(a => a.mode !== 'down' && ahead(a.x, a.z, 1.2));
  }
  /** A car of the crew's, wherever it is. */
  crewCar(id: number, x: number, z: number, yaw: number, kind: CarKind, color: number): Car { const c = Object.assign(this.make(x, z, yaw, color, kind), { stolen: true, open: true, crew: id }); this.cars.push(c); return c; }
  /** Eases a crew car towards where the simulation has it. Returns how far off it still is. */
  follow(c: Car, x: number, z: number, dt: number): number {
    const s = SPECS[c.kind], dx = x - c.x, dz = z - c.z, d = Math.hypot(dx, dz), k = 1 - Math.exp(-dt * 2.6), was = c.speed;
    if (d > 30) { Object.assign(c, { x, z, speed: 0, vx: 0, vz: 0, y: groundHeight(this.g.city, x, z), pitch: 0, roll: 0 }); return 0; } // time was skipped
    // Rolling back a little is fine; otherwise the nose points where it goes.
    const v = (d * k) / Math.max(dt, 1e-3), turn = v > 0.5 ? wrapAngle(Math.atan2(-dx, -dz) - c.yaw) * Math.min(1, dt * 5) : 0;
    c.x += dx * k; c.z += dz * k; c.vx = (dx * k) / Math.max(dt, 1e-3); c.vz = (dz * k) / Math.max(dt, 1e-3); c.speed = v; c.yaw = wrapAngle(c.yaw + turn); c.spin = turn / Math.max(dt, 1e-3); c.braking = v < was - 0.03;
    c.steer += (clamp((-c.spin * (s.front + s.back)) / Math.max(2, v), -0.5, 0.5) - c.steer) * Math.min(1, dt * 8); c.turnF += (v / s.wheel) * dt; c.turnR = c.turnF;
    if (dist2(c.x, c.z, this.g.player.x, this.g.player.z) < 8100) { this.wheels(c); sway(c, s, clamp((v - was) / Math.max(dt, 1e-3), -6, 6), -c.spin * v, dt); if (c.damage > 0.55) this.trail(c, dt); }
    return d;
  }
  /** The first free place at the kerb, from here along the street. */
  gap(c: Car, x: number, z: number, yaw: number) {
    const fx = -Math.sin(yaw), fz = -Math.cos(yaw), own = SPECS[c.kind].len / 2;
    for (const t of [0, 6, -6, 12, -12, 18, -18, 24, -24]) { const at = { x: x + fx * t, z: z + fz * t }; if (!this.cars.some(o => o !== c && o.mode !== 'traffic' && o.y < 1 && dist2(o.x, o.z, at.x, at.z) < (own + SPECS[o.kind].len / 2 + 0.5) ** 2)) return at; }
    return { x, z };
  }
  /** Moves doors and trunks. Called with the picture, so they also move behind an open panel. */
  hinges(dt: number) {
    for (const c of this.cars) if (c.hinges) turnHinges(c, dt, () => this.g.sfx('door', 1, { x: c.x, z: c.z }));
  }
  /** A car nobody is steering: it slides, spins and stops. */
  private slide(c: Car, dt: number) {
    const s = SPECS[c.kind], sn = Math.sin(c.yaw), cs = Math.cos(c.yaw); let u = -c.vx * sn - c.vz * cs, w = c.vx * cs - c.vz * sn;
    const less = (v: number, by: number) => Math.sign(v) * Math.max(0, Math.abs(v) - by * dt), was = u; u = less(u, 5); w = less(w, 9);
    c.vx = -u * sn + w * cs; c.vz = -u * cs - w * sn; c.spin = less(c.spin, 4); c.speed = u;
    c.x += c.vx * dt; c.z += c.vz * dt; c.yaw += c.spin * dt; c.turnF += (u / s.wheel) * dt; c.turnR = c.turnF;
    for (const o of ends(c)) this.wall(c, o);
    this.wheels(c); sway(c, s, (u - was) / Math.max(dt, 1e-3), clamp(w, -8, 8), dt);
    if (Math.hypot(c.vx, c.vz) < 0.15 && Math.abs(c.spin) < 0.05 && Math.abs(c.vr) + Math.abs(c.vp) + Math.abs(c.vy) < 0.02) { c.knocked = false; c.vx = c.vz = c.spin = c.speed = 0; }
  }
  /** What a wheel at `y` rolls on here: the street, or in a parking garage the deck or ramp under it. */
  floor(x: number, z: number, y: number) { const ground = groundHeight(this.g.city, x, z); return garageAt(this.g.city, x, z) ? this.g.walls.top(x, z, y, ground, 0.7) : ground; }
  /** Finds the road under each wheel, so kerbs rock the body. */
  private wheels(c: Car) {
    const s = SPECS[c.kind], fx = -Math.sin(c.yaw), fz = -Math.cos(c.yaw), rx = -fz, rz = fx, half = s.wide / 2 - 0.15;
    [[s.front, -half], [s.front, half], [-s.back, -half], [-s.back, half]].forEach(([f, r], i) => { road[i] = Math.max(c.y > 1 ? c.y - 0.5 : -Infinity, this.floor(c.x + fx * f + rx * r, c.z + fz * f + rz * r, c.y)) - (c.harm.tires[i] >= 1 ? (1 - RIM.size) * s.wheel : 0); });
  }
  /** Which way the last wall faced. */ private push = { nx: 0, nz: 0 };
  /** Keeps one end of a car out of the walls. Returns how hard it hit. */
  private wall(c: Car, o: number): number {
    const r = SPECS[c.kind].wide / 2, fx = -Math.sin(c.yaw), fz = -Math.cos(c.yaw), q = { x: c.x + fx * o, z: c.z + fz * o }, bx = q.x, bz = q.z;
    // In a parking garage only what is level with the car is in its way, and a ramp rising ahead is not.
    const up = c.y > 1 || !!garageAt(this.g.city, q.x, q.z);
    if (!this.g.walls.resolve(q, r, up ? c.y : 0, up ? 0.7 : 0.05)) return 0;
    const dx = q.x - bx, dz = q.z - bz, d = Math.hypot(dx, dz); if (d < 1e-6) return 0;
    c.x += dx; c.z += dz; this.push = { nx: dx / d, nz: dz / d };
    return bounce(c, o, dx / d, dz / d);
  }
  /** One frame of the player's car. */
  drive(c: Car, pedals: Pedals, dt: number) {
    const g = this.g, dry = c.bicycle ? cycleSpec(c) : specWith(c.kind, c.tune), wet = roadGrip(weatherNow(g.sim)), s = wet < 1 ? { ...dry, grip: dry.grip * wet, stop: dry.stop && dry.stop * wet } : dry, n = Math.max(1, Math.ceil((Math.hypot(c.vx, c.vz) * dt) / 0.4));
    let hit = 0, at = { o: 0, nx: 0, nz: 0 }; const others = new Map<Car, { hit: number; o: number; nx: number; nz: number }>();
    this.wheels(c);
    const going = { vx: c.vx, vz: c.vz };
    for (let i = 0; i < n; i++) {
      driveCar(c, s, pedals, dt / n);
      for (const o of ends(c)) {
        const w = this.wall(c, o); if (w > hit) { hit = w; at = { o, ...this.push }; }
        for (const e of this.cars) {
          if (e === c || Math.abs(e.y - c.y) > 1.5 || dist2(e.x, e.z, c.x, c.z) > 50) continue;
          const reach = s.wide / 2 + SPECS[e.kind].wide / 2;
          for (const oe of ends(e)) {
            const qx = c.x - Math.sin(c.yaw) * o, qz = c.z - Math.cos(c.yaw) * o, ex = e.x - Math.sin(e.yaw) * oe, ez = e.z - Math.cos(e.yaw) * oe, dx = qx - ex, dz = qz - ez, d = Math.hypot(dx, dz);
            if (d >= reach || d < 0.01) continue;
            const nx = dx / d, nz = dz / d, me = s.mass, it = SPECS[e.kind].mass, k = (reach - d) / (me + it), vx = c.vx, vz = c.vz;
            c.x += nx * k * it; c.z += nz * k * it; e.x -= nx * k * me; e.z -= nz * k * me;
            const h = bounce(c, o, nx, nz, e.vx, e.vz, it / (me + it)); if (h > hit) { hit = h; at = { o, nx, nz }; } if (h > (others.get(e)?.hit ?? 0)) others.set(e, { hit: h, o: oe, nx: -nx, nz: -nz }); bounce(e, oe, -nx, -nz, vx, vz, me / (me + it));
            e.knocked = true; if (!e.stolen && e.mode === 'parked' && hit > 4 && e.alarm <= 0 && !SPECS[e.kind].pedal) e.alarm = 9;
          }
        }
      }
    }
    for (const [e, h] of others) if (h.hit > 3.5 && e.dent <= 0) { this.knock(e, h.hit, h.o, h.nx, h.nz); if (SPECS[e.kind].bike) this.topple(e); }
    if (hit > 3.5 && c.dent <= 0) {
      g.sfx('crash', clamp(hit / 13, 0.25, 1)); const was = c.damage; this.knock(c, hit, at.o, at.nx, at.nz);
      if (!s.pedal && was < FIRE.from && c.damage >= FIRE.from) g.hooks.toast('The engine is smoking badly. It could catch fire', 'bad');
      if (c.stolen && Math.random() < fireOdds(c.damage, FIRE.knock)) this.ignite(c);
      if (!s.pedal) for (let i = 0; i < 4; i++) this.puff(c.x - Math.sin(c.yaw) * s.front, 0.6, c.z - Math.cos(c.yaw) * s.front, true, 0.5);
      if (hit > 10) swing(c, trunk, true, 5); // the lid flies up
      joltCargo(g, c, hit);
      if (s.bike) { if (hit > THROWN && g.driving === c) this.thrown(c, hit, going.vx, going.vz); else c.spin *= 0.35; } // a knock does not send a bike spinning
      else if (hit > 12) g.hurtPlayer(Math.round((hit - 11) * 1.6));
    }
    if (c.stolen && Math.random() < fireOdds(c.damage, FIRE.second) * dt) this.ignite(c);
    if (s.pedal) { bump(g, c, dt); return; }
    this.trail(c, dt); this.runOver(c);
  }
  /** A motorcycle goes over. Whoever was riding it in traffic picks themself up and runs. */
  private topple(c: Car) {
    if (c.down) return;
    if (c.mode === 'traffic') { const a = this.g.crowd.make('civ', c.x + Math.cos(c.yaw) * -1.3, c.z + Math.sin(c.yaw) * 1.3, null); a.mode = 'flee'; a.hold = 10; c.mode = 'parked'; c.knocked = true; }
    c.down = true;
  }
  /** A crash on a motorcycle sends the player over the bars. The bike drops where it hit instead of sliding away. */
  private thrown(c: Car, hit: number, vx: number, vz: number) {
    const g = this.g; leaveCar(g); fling(g, c, vx, vz); c.down = true; c.vx *= 0.2; c.vz *= 0.2; c.spin *= 0.2; g.hooks.toast('You came off the bike', 'bad'); g.hurtPlayer(SPECS[c.kind].pedal ? Math.min(6, Math.round(hit * 0.5)) : Math.max(3, Math.round((hit - 6) * 2.5)));
  }
  /** One hard knock, `o` metres ahead of the middle, from a surface facing (nx, nz): dents, glass and tires. */
  knock(c: Car, hit: number, o: number, nx: number, nz: number) {
    const g = this.g, s = SPECS[c.kind], sn = Math.sin(c.yaw), cs = Math.cos(c.yaw), x = clamp(-(nx * cs - nz * sn), -1, 1), z = clamp((-o - ((nx * sn + nz * cs) * s.wide) / 2) / (s.len / 2), -1, 1), near = dist2(c.x, c.z, g.player.x, g.player.z);
    c.dent = 0.35; c.damage = Math.min(1, c.damage + ((hit - 3.5) * 0.013) / Math.max(0.8, s.mass));
    // Drivers who keep to their lane, and the crew, always have four tires.
    const broke = batter(c.harm, s, c.damage, hit, x, z, !s.bike && !grade(c.tune, 'flats') && (c.mode === 'player' || c.mode === 'parked'));
    if (s.bike) c.harm.glass.fill(0);
    if (!s.bike && broke.glass.length && near < 900) {
      g.sfx('glass', 1, { x: c.x, z: c.z }); const w = this.spot(c, (x * s.wide) / 2, s.tall * 0.75, (z * s.len) / 4);
      for (let i = 0; i < 10; i++) this.bit('glass', w.x, w.y, w.z, 2.4, 1);
    }
    for (const i of broke.tires) this.shed(c, i);
  }
  /** A bullet into a car. `lx` is metres right of its middle and `lz` metres behind it. */
  shoot(c: Car, bite: number, lx: number, lz: number, at: { pane?: number; low?: boolean }) {
    const s = SPECS[c.kind], was = c.damage, plate = grade(c.tune, 'armor'), x = clamp(lx / (s.wide / 2), -1, 1), z = clamp(lz / (s.len / 2), -1, 1);
    const hit = shot(c.harm, s, was, (bite * TUNE.armor[plate]) / Math.max(0.8, s.mass), x, z, plate > 1 ? { low: at.low } : at, c.kind !== 'wreck' && !s.bike && !grade(c.tune, 'flats') && (c.mode === 'player' || c.mode === 'parked')); c.damage = hit.damage;
    if (hit.glass >= 0) { this.g.sfx('glass', 0.7, { x: c.x, z: c.z }); const w = this.spot(c, lx, s.tall * 0.75, lz); for (let i = 0; i < 5; i++) this.bit('glass', w.x, w.y, w.z, 2, 0.8); }
    if (hit.tire >= 0) this.shed(c, hit.tire);
    if (s.pedal) return;
    if (!c.stolen && c.mode === 'parked' && c.alarm <= 0) c.alarm = 9;
    if (was < FIRE.from && c.damage >= FIRE.from && c === this.g.driving) this.g.hooks.toast('The engine is smoking badly. It could catch fire', 'bad');
    if (Math.random() < fireOdds(c.damage, FIRE.knock / 8)) this.ignite(c);
  }
  /** A place on a car, in the world: metres right of, above and behind its middle. */
  private spot(c: Car, x: number, y: number, z: number) { const sn = Math.sin(c.yaw), cs = Math.cos(c.yaw); return { x: c.x + x * cs + z * sn, y: c.y + y, z: c.z - x * sn + z * cs }; }
  /** A tire comes off its rim and rolls on without the car. */
  private shed(c: Car, i: number) {
    const s = SPECS[c.kind], side = i % 2 ? 1 : -1, q = this.spot(c, side * (s.wide / 2 + 0.15), 0, i < 2 ? -s.front : s.back), out = 1.5 + Math.random() * 1.5, on = 3.5 + Math.random() * 2;
    const vx = c.vx * 0.5 - Math.sin(c.yaw) * on + side * Math.cos(c.yaw) * out, vz = c.vz * 0.5 - Math.cos(c.yaw) * on - side * Math.sin(c.yaw) * out;
    if (this.tires.length >= TIRES) this.tires.shift();
    this.tires.push({ kind: c.kind, color: c.color, x: q.x, y: this.floor(q.x, q.z, c.y) + s.wheel, z: q.z, vx, vy: 2.2, vz, yaw: Math.atan2(-vx, -vz), turn: 0, lean: 0 });
    if (c === this.g.driving) this.g.hooks.toast(`The ${i < 2 ? 'front' : 'back'} ${i % 2 ? 'right' : 'left'} tire came off. The car pulls to that side`, 'bad');
    if (c.mode === 'parked' && !c.knocked) this.settle(c);
  }
  private rollOff(t: LooseTire, dt: number) {
    const r = SPECS[t.kind].wheel, v = Math.hypot(t.vx, t.vz); if (t.lean >= Math.PI / 2) return;
    const q = { x: t.x + t.vx * dt, z: t.z + t.vz * dt }, bx = q.x, bz = q.z;
    if (this.g.walls.resolve(q, r * 0.8, t.y > 1.5 ? t.y - r : 0)) { const dx = q.x - bx, dz = q.z - bz, d = Math.hypot(dx, dz); if (d > 1e-6) { const k = Math.min(0, (t.vx * dx + t.vz * dz) / d) * 1.5; t.vx -= (dx / d) * k; t.vz -= (dz / d) * k; } }
    t.x = q.x; t.z = q.z; t.vy -= 9.8 * dt; t.y += t.vy * dt; t.turn += (v / r) * dt; if (v > 0.3) t.yaw = Math.atan2(-t.vx, -t.vz);
    const slow = Math.exp(-dt * 0.55); t.vx *= slow; t.vz *= slow;
    if (v < 1.6) t.lean = Math.min(Math.PI / 2, t.lean + dt * (0.4 + t.lean * 3)); // it wobbles over
    const floor = this.floor(t.x, t.z, t.y - r) + r * Math.cos(t.lean) + r * 0.3 * Math.sin(t.lean); if (t.y < floor) { t.y = floor; t.vy = t.vy < -1 ? -t.vy * 0.45 : 0; }
  }
  ignite(c: Car) {
    if (c.harm.fire || c.harm.burnt || SPECS[c.kind].pedal) return; c.harm.fire = 0.01;
    if (c === this.g.driving) this.g.hooks.toast('The engine is on fire. Stop, get out and save what you can', 'bad');
  }
  /** An engine fire: it eats what is left of the car, burns whoever stays in it, and leaves a shell. */
  private burn(c: Car, dt: number) {
    const g = this.g, h = c.harm, s = SPECS[c.kind], was = h.fire, d = Math.sqrt(dist2(c.x, c.z, g.player.x, g.player.z)); h.fire += dt;
    if (h.fire >= FIRE.length) {
      c.damage = 1; burnOut(h); c.alarm = 0; const inside = g.driving === c;
      g.sfx('crash', 1, { x: c.x, z: c.z }); loseCargo(g, c, 'The car has burned out');
      if (inside) { leaveCar(g); g.hooks.toast('The car has burned out', 'bad'); g.hurtPlayer(20); }
      this.settle(c); return;
    }
    c.damage += (1 - c.damage) * Math.min(1, dt / (FIRE.length - was));
    if (d > 70) return;
    const big = Math.min(1, 0.35 + h.fire / 8), v = Math.random, lick = (kind: 'flame' | undefined, per: number, y: number) => {
      if (v() > per * dt) return; const q = this.spot(c, (v() - 0.5) * s.wide * 0.6 * big, y, -s.front - 0.25 + (v() - 0.5) * 0.8 + (big >= 1 ? v() * 0.9 : 0));
      this.puff(q.x, q.y, q.z, true, kind ? 0.5 : 2.2); const f = this.puffs[this.puffs.length - 1]; f.kind = kind; f.size = kind ? 0.4 + big * 0.35 : 1.1 + big * 0.7; f.vy = kind ? 1.6 + v() : 1.6; f.vx += c.vx * 0.4; f.vz += c.vz * 0.4;
    };
    lick('flame', 55 * big, 0.75); lick(undefined, 22, 1.35);
    if (Math.floor(was / 0.35) !== Math.floor(h.fire / 0.35) && d < 40) g.sfx('crackle', big, { x: c.x, z: c.z });
    if (g.driving === c && h.fire > FIRE.safe && Math.floor(was) !== Math.floor(h.fire)) g.hurtPlayer(FIRE.hurt);
  }
  /** Something small and bright thrown clear. */
  private bit(kind: 'spark' | 'glass', x: number, y: number, z: number, fast: number, life: number) { const v = () => (Math.random() - 0.5) * 2 * fast; this.puff(x, y, z, false, life); const q = this.puffs[this.puffs.length - 1]; Object.assign(q, { kind, size: 1, vx: v(), vy: Math.random() * fast, vz: v() }); }
  private runOver(c: Car) {
    const v = Math.hypot(c.vx, c.vz), s = SPECS[c.kind]; if (v < 3.5) return;
    const cs = Math.cos(c.yaw), sn = Math.sin(c.yaw);
    for (const a of this.g.crowd.list) {
      if (a.mode === 'down' || Math.abs(a.y - c.y) > 1) continue;
      const dx = a.x - c.x, dz = a.z - c.z; if (dx * dx + dz * dz > 12 || dx * c.vx + dz * c.vz < 0) continue;
      if (Math.abs(dx * cs - dz * sn) < s.wide / 2 + 0.2 && Math.abs(dx * sn + dz * cs) < s.len / 2 + 0.25) { this.g.crowd.hurt(a, v * 7, true); c.vx *= 0.93; c.vz *= 0.93; this.g.sfx('hit', 1, a); }
    }
  }
  private puff(x: number, y: number, z: number, dark: boolean, life: number) {
    const r = () => Math.random() - 0.5;
    if (this.puffs.length >= PUFFS) this.puffs.shift();
    this.puffs.push({ x: x + r() * 0.3, y, z: z + r() * 0.3, vx: r() * 0.9, vy: 0.5 + Math.random() * 0.6, vz: r() * 0.9, age: 0, life: life * (0.8 + Math.random() * 0.4), dark });
  }
  /** A thin wisp off something cooking. */
  wisp(x: number, y: number, z: number) { this.puff(x, y, z, false, 1.6); const q = this.puffs[this.puffs.length - 1]; q.size = 0.3; q.vx *= 0.15; q.vz *= 0.15; q.vy *= 0.6; }
  /** Tyre smoke, black lines on the road, and steam from a wrecked engine. */
  private trail(c: Car, dt: number) {
    const s = SPECS[c.kind], fx = -Math.sin(c.yaw), fz = -Math.cos(c.yaw), half = s.bike ? 0 : s.wide / 2 - 0.15; this.puffAt -= dt;
    if (c.skid > 0.3) for (const side of [0, 1]) {
      const k = side ? half : -half, x = c.x - fx * s.back - fz * k, z = c.z - fz * s.back + fx * k, last = this.lastMark[side];
      if (this.puffAt <= 0 && c.skid > 0.45) this.puff(x, 0.2, z, false, 0.9);
      if (last) {
        const dx = x - last.x, dz = z - last.z, d = Math.hypot(dx, dz);
        if (d > 0.45) { if (d < 3) { this.marks[this.nextMark] = { x: (x + last.x) / 2, y: this.floor(x, z, c.y) + 0.03, z: (z + last.z) / 2, yaw: Math.atan2(-dx, -dz), len: d + 0.08, t: this.clock }; this.nextMark = (this.nextMark + 1) % MARKS; } this.lastMark[side] = { x, z }; }
      } else this.lastMark[side] = { x, z };
    } else this.lastMark = [];
    // A bare rim throws sparks.
    const v = Math.hypot(c.vx, c.vz);
    if (v > 3) for (let i = 0; i < 4; i++) if (c.harm.tires[i] >= 1 && Math.random() < dt * Math.min(30, v * 2.5)) { const q = this.spot(c, i % 2 ? half : -half, 0, i < 2 ? -s.front : s.back); this.bit('spark', q.x, this.floor(q.x, q.z, c.y) + 0.08, q.z, 1.6, 0.4); }
    if (!c.harm.fire && !c.harm.burnt && c.damage > 0.55 && this.puffAt <= 0 && Math.random() < c.damage) this.puff(c.x + fx * s.front * 1.2, 0.95, c.z + fz * s.front * 1.2, c.damage > 0.85, 1.4);
    if (this.puffAt <= 0) this.puffAt = 0.05;
  }
}
/** Where a car's collision circles sit along its length. Long ones have a third in the middle. */
const ends = (c: Car): number[] => { const s = SPECS[c.kind], o = s.len / 2 - s.wide / 2; return s.len > 5.2 ? [o, -o, 0] : [o, -o]; };
