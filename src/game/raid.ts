/**
 * A rival gang raid as it happens in the street. They drive over, get out, go for the shop, and whoever is left gets
 * back in and drives off. Whether it was beaten back is settled by the simulation.
 */
import { cornersBy } from '../world/country';
import type { Gang } from '../sim/data';
import { raidLoadout } from '../sim/gangops';
import { dist2 } from '../core/rng';
import { ROAD_HALF, lotOf, lotPoint, type City } from '../world/city';
import type { Actor } from './actors';
import { frontDoor, isDoor, partsOf, swing } from './carDoors';
import { SPECS, type CarKind } from './carPhysics';
import type { Game } from './game';
import { route } from './route';
import type { Car } from './traffic';

export const RAID = { /** The player has to be this close for the gang to turn up in the street. */ near: 60, /** How far off their car starts, along the streets. */ from: [70, 140] as [number, number], /** Walking this far off leaves the shop to them. */ away: 75, /** Seconds between one getting out and the next. */ step: 0.3 };
/** Skins for each gang's car. */
const PAINT = [0, 1, 2];

export interface Convoy {
  car: Car; gang: Gang; lot: number; crew: Actor[];
  /** drive: on the way. out: getting out. fight: at work. back: making for the car. gone: driving off. */
  phase: 'drive' | 'out' | 'fight' | 'back' | 'gone';
  t: number; /** How many there are to get out. */ size: number;
}

type Spot = { x: number; z: number };
/** How far to the right of the middle of the road they drive, and how far out they pull up. */
const LANE = 2, KERB = ROAD_HALF - 1.3;

/** The way there along the right-hand side of the streets, pulling in toward the kerb at the end. */
export function drivingLine(city: City, from: Spot, to: Spot): Spot[] {
  const way = route(city, from, to), side = (a: Spot, b: Spot) => { const l = Math.hypot(b.x - a.x, b.z - a.z) || 1; return { x: -(b.z - a.z) / l, z: (b.x - a.x) / l }; };
  return way.map((p, i) => {
    const a = i ? side(way[i - 1], p) : side(p, way[1]), b = i < way.length - 1 ? side(p, way[i + 1]) : a, out = i === way.length - 1 ? KERB : LANE;
    const k = out / Math.max(0.5, 1 + a.x * b.x + a.z * b.z);
    return { x: p.x + (a.x + b.x) * k, z: p.z + (a.z + b.z) * k };
  });
}
const length = (p: Spot[]) => p.reduce((n, q, i) => (i ? n + Math.hypot(q.x - p[i - 1].x, q.z - p[i - 1].z) : 0), 0);

/** A street corner a fair drive from there, and out of the player's sight if one can be had. */
function startFrom(g: Game, to: Spot) {
  const all = cornersBy(g.city, to.x).map(c => ({ c, d: length(route(g.city, c, to)) })), far = (c: Spot) => dist2(c.x, c.z, g.player.x, g.player.z) > 40 * 40;
  const good = all.filter(q => q.d >= RAID.from[0] && q.d <= RAID.from[1]), hidden = good.filter(q => far(q.c)), pool = hidden.length ? hidden : good.length ? good : [...all].sort((a, b) => Math.abs(a.d - RAID.from[0]) - Math.abs(b.d - RAID.from[0])).slice(0, 1);
  return pool[Math.floor(Math.random() * pool.length)].c;
}

/** Puts a car load of them on the road to a shop. */
function setOff(g: Game, gang: Gang, lot: number, size: number): Convoy {
  const to = lotPoint(g.city.lots[lotOf(lot)], -4), path = drivingLine(g.city, startFrom(g, to), to), kind: CarKind = size > 4 ? 'van' : 'sedan';
  const [a, b] = path, yaw = Math.atan2(-(b.x - a.x), -(b.z - a.z));
  const car = g.traffic.leave(a.x, a.z, yaw, kind); Object.assign(car, { x: a.x, z: a.z, color: PAINT[gang], speed: 6 });
  g.traffic.send(car, path);
  return { car, gang, lot, crew: [], phase: 'drive', t: 0, size };
}

/** Where somebody stands to get in or out, beside one of the doors. */
export function beside(g: Game, c: Car, i: number) {
  const s = SPECS[c.kind], side = i % 2 ? 1 : -1, along = (i < 2 ? -0.3 : 0.9) + (i > 3 ? 0.9 : 0), out = side * (s.wide / 2 + 0.55), sn = Math.sin(c.yaw), cs = Math.cos(c.yaw);
  const q = { x: c.x + out * cs + along * sn, z: c.z - out * sn + along * cs }; g.walls.resolve(q, 0.35, 0);
  return q;
}
export function openDoor(c: Car, i: number) {
  const side = i % 2 ? 1 : -1;
  swing(c, i < 2 ? frontDoor(side) : p => isDoor(p) && (partsOf(c.kind).some(q => isDoor(q) && q.row! > 0) ? p.row! > 0 : true) && p.side === side, true, 2.5);
}

export function raidStep(g: Game, dt: number) {
  const r = g.sim.state.raid;
  if (r && (!g.convoy || g.convoy.phase === 'back' || g.convoy.phase === 'gone')) {
    // A game loaded in the middle of a raid has no car yet: they set off again.
    r.active = false;
    const q = lotPoint(g.city.lots[lotOf(r.biz)], -1);
    if (r.eta < 1.5 && dist2(q.x, q.z, g.player.x, g.player.z) < RAID.near ** 2) {
      r.active = true; g.hooks.toast('A car full of them is on its way', 'bad');
      g.convoy = setOff(g, r.gang, r.biz, 3 + Math.min(2, Math.floor(g.sim.corners(0) / 10)));
    }
  } else if (r && g.convoy) r.active = true;
  const v = g.convoy; if (!v) return;
  const c = v.car, ours = c.mode !== 'player' && g.traffic.cars.includes(c);
  const up = v.crew.filter(a => a.mode !== 'down' && g.crowd.list.includes(a));
  if (v.phase === 'drive' || v.phase === 'out' || v.phase === 'fight') {
    const home = lotPoint(g.city.lots[lotOf(v.lot)], -1), left = dist2(home.x, home.z, g.player.x, g.player.z) > RAID.away ** 2;
    if (!r) v.phase = 'back';
    else if (left) finish(g, v, false);
    else if (v.phase === 'drive') {
      v.t += dt;
      // Stopped, blocked for good, or knocked off the road: they get out where they are.
      if (c.mode === 'parked' || v.t > 30) { c.mode = 'parked'; c.path = undefined; v.phase = 'out'; v.t = 0; g.hooks.toast('They are here', 'bad'); g.sfx('door', 1, { x: c.x, z: c.z }); }
    } else if (v.phase === 'out') {
      if ((v.t -= dt) <= 0) {
        const i = v.crew.length, q = beside(g, c, i), a = g.crowd.goon(q.x, q.z, v.gang, v.lot, true);
        const spec = raidLoadout(g.sim, v.gang, i);
        a.arms = spec.weapon; a.hp = spec.hp; a.full = spec.hp; a.speed = spec.speed;
        if (i === 0) {
          g.hooks.toast(spec.starved
            ? `${g.sim.factionName(v.gang)} raiders showed up short on guns — mostly street melee!`
            : `Heavily armed ${g.sim.factionName(v.gang)} war squad is piling out!`, spec.starved ? 'good' : 'bad');
        }
        a.yaw = c.yaw; v.crew.push(a); openDoor(c, i); v.t = RAID.step;
        if (v.crew.length >= v.size) v.phase = 'fight';
      }
    } else if (!up.length) finish(g, v, true);
    // The last one standing has had enough and runs for the car.
    else if (up.length === 1 && v.size >= 3 && ours) finish(g, v, true);
    return;
  }
  v.t += dt;
  if (v.phase === 'back') {
    for (const [i, a] of v.crew.entries()) {
      if (!up.includes(a) || a.mode === 'flee') continue;
      if (!ours || v.t > 20) { a.mode = 'flee'; a.hold = 20; continue; }
      a.mode = 'stand'; a.rest = NaN; const q = beside(g, c, i);
      if (dist2(a.x, a.z, q.x, q.z) < 1 || g.crowd.travel(a, { ...q, y: c.y }, 4.4, dt)) { openDoor(c, i); g.crowd.list = g.crowd.list.filter(b => b !== a); g.sfx('door', 1, { x: c.x, z: c.z }); }
    }
    const waiting = v.crew.some(a => a.mode === 'stand' && g.crowd.list.includes(a)), aboard = v.crew.some(a => !g.crowd.list.includes(a) && a.mode !== 'down');
    if (waiting) return;
    if (!ours || !aboard) { g.convoy = null; return; }
    // Away to the far side of town.
    const far = cornersBy(g.city, c.x).reduce((a, b) => (dist2(b.x, b.z, c.x, c.z) > dist2(a.x, a.z, c.x, c.z) ? b : a));
    g.traffic.send(c, drivingLine(g.city, c, far)); v.phase = 'gone'; v.t = 0;
  } else if (!ours) g.convoy = null;
  else if (dist2(c.x, c.z, g.player.x, g.player.z) > 90 * 90 || v.t > 40) { g.traffic.cars = g.traffic.cars.filter(o => o !== c); g.convoy = null; }
}

/** Settles it. Whoever is still up heads back to the car. */
function finish(g: Game, v: Convoy, won: boolean) {
  g.sim.resolveRaid(won);
  for (const a of v.crew) { a.raider = false; a.windup = 0; a.armed = false; if (a.mode === 'fight') a.mode = 'stand'; }
  if (v.phase === 'drive') { g.traffic.cars = g.traffic.cars.filter(o => o !== v.car || o.mode === 'player'); g.convoy = null; return; }
  v.phase = 'back'; v.t = 0;
}

/** The player was taken out of it: the raid goes against them and the gang is gone. */
export function abandonRaid(g: Game) {
  const v = g.convoy; if (!v) return;
  if (g.sim.state.raid?.active) g.sim.resolveRaid(false);
  g.traffic.cars = g.traffic.cars.filter(o => o !== v.car || o.mode === 'player'); g.convoy = null;
}
