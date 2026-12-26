/** The Exporter's side of the street: the lot and whoever stands on it, and the cars on the list, put where the list says they are. Rules are in src/sim/exporter.ts. */
import { dist2 } from '../core/rng';
import { beaten, fills, inYard, keeper, of, onYard, out, paintName, successor, turnedAway, wantOf, yardOf, type Brought, type Mark, type Want } from '../sim/exporter';
import { hasFob, hasScanner } from '../sim/fobs';
import { lotFrame, type Lot } from '../world/city';
import type { Actor } from './actors';
import { onOrder } from './carwork';
import { onTrouble } from './cartrouble';
import { SPECS, type CarKind } from './carPhysics';
import type { Play } from './features';
import type { Game, Near, Target } from './game';
import type { Box } from './physics';
import { garageDoor, garageHoles, garageRoom, garageSpot, garageWalls, type Room as GarageRoom } from './towerGarage';
import { stageOfCar } from './hotcar';
import { onTracked } from './tracker';
import { scanFob } from './scan';
import type { Car } from './traffic';

const KEY = 'exporter', /** Cars come and go no nearer than this. */ SEEN = 60, /** How far the person on the lot is drawn from. */ NEAR = 55;
/** Puts a car at the kerb in place of whatever the city parked there. Null if it would land on something of the player's. */
export function place(g: Game, q: { x: number; z: number; yaw: number }, kind: CarKind, mark: Mark, damage = 0): Car | null {
  const room = Math.max(4.9, SPECS[kind].len / 2 + 2.8), there = g.traffic.cars.filter(c => c.mode !== 'traffic' && c.y < 1 && !SPECS[c.kind].pedal && dist2(c.x, c.z, q.x, q.z) < room * room);
  if (there.some(c => c === g.driving || c === g.lastCar || c.bought || c.hot || c.mark || c.crew !== undefined)) return null;
  g.traffic.cars = g.traffic.cars.filter(c => !there.includes(c)); const c = g.traffic.park(q.x, q.z, q.yaw, kind); if (!c) return null;
  c.mark = mark; if (mark.paint !== undefined) c.tune = { paint: mark.paint }; if (damage) { c.damage = damage; g.traffic.look(c); } return c;
}
export const nameOf = (c: Pick<Car, 'kind' | 'mark'>) => `${c.mark?.paint === undefined ? '' : `${paintName(c.mark.paint)} `}${SPECS[c.kind].name}`;
/** A car as the Exporter looks at it. */
export const brought = (g: Game, c: Car): Brought => ({ kind: c.kind, damage: c.damage, harm: c.harm, heat: stageOfCar(g, c) ?? 0, mark: c.mark });
/** The car the player has left on the lot. */
export const onLot = (g: Game): Car | null => { const c = g.lastCar; return c && c !== g.driving && c.hot && !c.bought && inYard(yardOf(g.city), c.x, c.z, 2.5) ? c : null; };
/** The player's car is gone for good, sold or shipped. */
export function gone(g: Game, c: Car) { if (g.lastCar === c) { g.lastCar = null; g.sim.state.trunk = []; } g.traffic.cars = g.traffic.cars.filter(o => o !== c); }

/** The player has just got one of the city's cars going. */
export function taken(g: Game, c: Car) {
  const m = (c.mark ??= {}), w = wantOf(g.sim, m.want); c.beat = undefined; onTracked(g, c, w?.tracker);
  if (w?.state === 'open') { w.state = 'taken'; g.sim.bump('wantTaken'); g.hooks.toast(`That is the ${nameOf(c)} on the list. Bring it to the quay clean`, 'good'); }
  onOrder(g, c); onTrouble(g, c);
}

// ---------- a tower's garage ----------
export { garageDoor };
const doorSpot = (l: Lot, off: number) => { const d = garageDoor(l), [x, z] = lotFrame(l).at(d.u + d.w / 2, -off); return { x, z }; };
/** Tower entries still on the list with their car behind the door. */
export const garages = (g: Game) => (of(g.sim).vouched ? of(g.sim).list.filter(w => w.where === 'tower' && w.state === 'open') : []);
/** The one garage that is really there: the one the player is near. `open` runs from 0, shut, to 1, right up. */
export interface Garage { want: number; lot: number; room: GarageRoom; open: number; lifting: boolean; walls: Box[]; door: Box | null }
const bays = new WeakMap<Game, Garage>();
export const garageNow = (g: Game) => bays.get(g) ?? null;
/** A car nobody can get at from outside, because the door in front of it is still down. */
export const behindDoor = (g: Game, c: Car) => { const q = bays.get(g); return !!q?.door && c.mark?.want === q.want; };
/** A garage is cut into its building from this far off, and filled in again from a bit further. */
const BUILD = 60, GONE = 75;
function shutGarage(g: Game, q: Garage) {
  g.walls.remove(q.door ? [...q.walls, q.door] : q.walls); g.walls.holes = []; bays.delete(g);
  const c = carOf(g, { id: q.want }); if (c && !c.hot && c !== g.driving) drop(g, c);
}
/** Puts the near garage in and takes a far one out. */
function keepGarage(g: Game) {
  const { player: p, city } = g, at = (lot: number) => { const q = doorSpot(city.lots[lot], 0); return dist2(q.x, q.z, p.x, p.z); };
  let q = bays.get(g);
  if (q) {
    const l = city.lots[q.lot], box = garageHoles(l, q.room)[0], mine = [g.driving, g.lastCar].some(c => c && c.x > box.x0 && c.x < box.x1 && c.z > box.z0 && c.z < box.z1);
    if (at(q.lot) > GONE * GONE && !mine) { shutGarage(g, q); q = undefined; }
  }
  if (!q) {
    const w = garages(g).find(o => at(o.lot) < BUILD * BUILD); if (!w) return;
    const l = city.lots[w.lot], room = garageRoom(l, w.kind as CarKind), made = garageWalls(g.walls, l, room);
    g.walls.holes = garageHoles(l, room); bays.set(g, (q = { want: w.id, lot: w.lot, room, open: 0, lifting: false, ...made }));
  }
  const w = wantOf(g.sim, q.want);
  if (w?.state === 'open' && !carOf(g, w)) { const s = garageSpot(city.lots[q.lot], w.kind as CarKind), c = g.traffic.park(s.x, s.z, s.yaw, w.kind as CarKind, 0, 2); if (c) { c.mark = { want: w.id, paint: w.paint }; c.tune = { paint: w.paint }; c.open = q.open > 0; if (w.wear) { c.damage = w.wear; g.traffic.look(c); } } }
}
/** The door goes up once the code is right. */
function liftDoor(g: Game, q: Garage, dt: number) {
  if (!q.lifting || q.open >= 1) return; q.open = Math.min(1, q.open + dt / 1.8);
  if (q.door && q.open > 0.85) { g.walls.remove([q.door]); q.door = null; const c = carOf(g, { id: q.want }); if (c) c.open = true; }
}
function openGarage(g: Game, q: Garage, w: Want) {
  const l = g.city.lots[w.lot], roll = () => { q.lifting = true; g.sfx('unlock'); g.sfx('door'); g.commit(4); g.hooks.toast(`The door rolls up on the ${nameOf({ kind: w.kind as CarKind, mark: { paint: w.paint } })}, with its fob in it. Drive it out`, 'good'); };
  if (hasFob(g.sim, l.id)) { roll(); return; }
  if (!hasScanner(g.sim)) { g.sfx('tick'); g.hooks.toast('It opens by key fob. You need a fob scanner, sold at phone and chop shops', 'bad'); return; }
  scanFob(g, 0.6, o => { if (o === 'won') roll(); else if (o === 'lost') { g.sfx('horn'); g.hooks.toast('The door sounds its alarm', 'bad'); g.commit(6); } });
}

// ---------- the cars ----------
const carOf = (g: Game, w: { id: number }) => g.traffic.cars.find(c => c.mark?.want === w.id);
const far = (g: Game, q: { x: number; z: number }, d = SEEN) => dist2(q.x, q.z, g.player.x, g.player.z) > d * d;
const drop = (g: Game, c: Car) => { g.traffic.cars = g.traffic.cars.filter(o => o !== c); };
function keepCars(g: Game, first: boolean) {
  const { sim } = g, x = of(sim), hour = sim.state.hour;
  for (const c of [...g.traffic.cars]) if (c.mark?.want !== undefined && !c.hot && c !== g.driving) { const w = wantOf(sim, c.mark.want); if ((!w || w.state === 'gone' || w.state === 'done') && far(g, c)) drop(g, c); }
  for (const w of x.list) {
    const c = carOf(g, w);
    if (w.state === 'taken') {
      // One left behind when the game was closed is back where it was. One lost while playing is lost.
      if (!c && !sim.state.x.carwork.rework.some(r => r.car.mark.want === w.id)) { w.state = first ? 'open' : 'gone'; if (!first) sim.say('The car from the list is gone, and nobody will pay for it now', 'bad'); }
      continue;
    }
    if (w.state !== 'open' || w.where === 'tower') continue; const now = out(w, hour), clear = first || far(g, w);
    if (!c) {
      if (!now || !clear) continue; const n = place(g, w, w.kind as CarKind, { want: w.id, paint: w.paint }, w.wear);
      if (n && now === 'road') { if (first || far(g, g.city.corners[w.beat[0]])) g.traffic.circle(n, w.beat); else drop(g, n); } continue;
    }
    if (c.hot || c === g.driving || w.where !== 'road') continue;
    if (!now) { if (far(g, c)) drop(g, c); }
    else if (now === 'road' && c.mode === 'parked' && far(g, c) && far(g, g.city.corners[w.beat[0]])) { c.open = false; g.traffic.circle(c, w.beat); }
    else if (now === 'stop' && c.mode === 'traffic') {
      // Seen, they pull in as they pass the place. Unseen, they are there already.
      if (far(g, c) && far(g, w)) { drop(g, c); place(g, w, w.kind as CarKind, { want: w.id, paint: w.paint }, w.wear); }
      else if (dist2(c.x, c.z, w.x, w.z) < 400) { drop(g, c); const spot = place(g, w, w.kind as CarKind, c.mark!, w.wear); if (spot) { Object.assign(spot, { x: c.x, z: c.z, yaw: c.yaw, speed: c.speed }); c.beat = undefined; g.traffic.send(spot, [{ x: w.x, z: w.z }]); } }
    }
  }
}

// ---------- the lot ----------
const spotOf = (g: Game) => { const y = yardOf(g.city); return { ...onYard(y, -5.4, -1.2), yaw: Math.atan2(y.sx, y.sz) }; };
/** What stands on the lot and can be walked into, in its own metres: two sides, the back, the office and two boxes ready to ship. */
export const YARD_WALLS: [number, number, number, number, number][] = [[-9, -7.3, -8.9, 7.3, 2], [8.9, -7.3, 9, 7.3, 2], [-9, 7.2, 9, 7.3, 1.1], [-9, -7.35, -2.6, -7.25, 2], [2.6, -7.35, 9, -7.25, 2], [-8.7, 0.4, -5.9, 3.2, 2.6], [-8.7, 4.6, -2.6, 7, 2.6], [-2.2, 4.6, 3.9, 7, 2.6]];
function build(g: Game) {
  const y = yardOf(g.city);
  for (const [u0, v0, u1, v1, h] of YARD_WALLS) { const a = onYard(y, u0, v0), b = onYard(y, u1, v1); g.walls.add(Math.min(a.x, b.x), Math.min(a.z, b.z), Math.max(a.x, b.x), Math.max(a.z, b.z), 0, h + 0.15); }
}
const seen = new WeakSet<Actor>();
function keepPerson(g: Game) {
  const { sim } = g, who = keeper(sim), there = g.crowd.list.find(a => a.kept === KEY), q = spotOf(g), here = !!who && of(sim).shut <= sim.now();
  if (there?.mode === 'down') {
    if (seen.has(there) || there.person !== who) return; seen.add(there);
    // A bullet kills. A beating shuts the lot for two days.
    if (dist2(there.x, there.z, g.player.x, g.player.z) > 14 || Math.random() < 0.3) { successor(sim, 'is dead'); return; }
    beaten(sim); sim.say('The lot is shut for a couple of days while they get over it', 'bad'); return;
  }
  if (there && (!here || there.person !== who || far(g, q, NEAR + 12))) { if (far(g, there, 9) || there.person !== who) g.crowd.list = g.crowd.list.filter(a => a !== there); return; }
  if (there || !here || far(g, q, NEAR)) return;
  g.crowd.list = g.crowd.list.filter(a => a.person !== who); const a = g.crowd.make('civ', q.x, q.z, who); a.kept = KEY; a.mode = 'stand'; a.yaw = a.rest = q.yaw; a.hp = 90; a.title = 'the Exporter'; a.role = 'politician'; // which dresses them for an office
}
export const isExporter = (g: Game, a: Actor) => a.kept === KEY && !!a.person && a.person === keeper(g.sim);

const state = new WeakMap<Game, { t: number }>();
export const exporterPlay: Play = {
  step(g, dt) {
    let s = state.get(g); const first = !s; if (!s) { state.set(g, (s = { t: 0 })); build(g); }
    // Police on the player's tail while they drive it: it isn't a clean car any more.
    const d = g.driving; if (g.wanted && d?.hot && !d.bought) (d.mark ??= {}).chased = true;
    const bay = bays.get(g); if (bay) liftDoor(g, bay, dt);
    if ((s.t -= dt) > 0) return; s.t = 0.5; if (!of(g.sim).vouched) return; keepGarage(g); keepCars(g, first); keepPerson(g);
  },
  targets(g, near, out) { doorTargets(g, near, out); if (!of(g.sim).vouched) { const q = onYard(yardOf(g.city), 3.1, -7.4); if (near(q.x, q.z, 2.6)) out.push({ ...q, y: 1.5, label: 'Ring the bell', act: () => { g.sfx('tick'); g.hooks.toast('Nobody comes. Somebody would have to put in a word for you'); } }); } },
  markers(g) {
    const c = g.lastCar; if (!of(g.sim).vouched || !c?.hot || of(g.sim).shut > g.sim.now() || (!fills(g.sim, c.kind, c.mark) && !c.mark?.papers) || turnedAway(g.sim, brought(g, c))) return [];
    const q = spotOf(g); return [{ x: q.x, y: 2.4, z: q.z, kind: 'meet' }];
  },
  home(g) { g.crowd.list = g.crowd.list.filter(a => a.kept !== KEY); },
};
function doorTargets(g: Game, near: Near, out: Target[]) {
  const bay = bays.get(g), w = bay && !bay.lifting ? garages(g).find(o => o.id === bay.want) : undefined; if (!bay || !w) return;
  const q = doorSpot(g.city.lots[w.lot], 0.25); if (near(q.x, q.z, 3)) out.push({ ...q, y: 1.4, reach: 3.2, label: 'Open the garage (key fob)', act: () => openGarage(g, bay, w) });
}
