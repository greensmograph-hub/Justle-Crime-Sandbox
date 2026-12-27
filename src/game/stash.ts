import { dist2 } from '../core/rng';
import { dropOff, bigSpot, type Big } from '../sim/missions';
import { meetRoom } from '../sim/sitdown';
import { carries, collect, type Spot } from '../sim/stash';
import { lotOf } from '../world/city';
import { mainRoom, placeLevel, placeY, type Lock } from '../world/interior';
import { isOpen, swing, trunk } from './carDoors';
import type { Play } from './features';
import { counter, doorway, inside, type Marker } from './markers';
import type { Game, Target } from './game';
import { spotsIn } from './missions';
import { SPECS } from './carPhysics';
import type { Car } from './traffic';

/** The pickups and dead drops of src/sim/stash.ts, in the world: what is standing where, the doors left open for the player, and the trunk. */
interface Live { clock: number; /** The car each job's goods are in. */ cars: Map<number, Car>; /** Where each bundle stands, worked out once. */ at: Map<string, { x: number; y: number; z: number }> }
const games = new WeakMap<Game, Live>();
const live = (g: Game) => { let s = games.get(g); if (!s) games.set(g, (s = { clock: 0, cars: new Map(), at: new Map() })); return s; };

const jobsOf = (g: Game) => g.sim.state.x.missions.jobs.filter(j => carries(j) && !j.ready);
const indoors = (q: Spot) => q.kind === 'basement' || q.kind === 'back';
const roomOf = (g: Game, q: Spot) => (q.kind === 'back' ? meetRoom(g.sim, q.place) : mainRoom(g.city, q.place));
const floorY = (g: Game, q: Spot) => placeY(g.city, q.place);

/** A lock-up or back room with goods for the player is left open, and stays open while they are still inside it. */
export function stashOpen(g: Game, k: Lock): boolean {
  if (k.kind !== 'unit' && k.kind !== 'stock') return false;
  const p = g.player;
  return g.sim.state.x.missions.jobs.some(j => {
    const q = j.pick; if (!q || !indoors(q) || q.place !== k.place) return false; if (!q.taken) return true;
    const r = g.roomAt(p.x, p.z, p.y); return r?.lot === q.place;
  });
}

/** Where on the ground the bundle for a spot sits: clear of walls and furniture. Null while its floor is not loaded. */
export function place(g: Game, q: Spot): { x: number; y: number; z: number } | null {
  const s = live(g), key = `${q.kind}:${q.place}:${q.x}:${q.z}`, known = s.at.get(key);
  if (indoors(q)) {
    const lot = lotOf(q.place); if (!g.interiors.active.get(lot)?.floors.has(placeLevel(g.city, q.place))) return null;
    if (known) return known; const y = floorY(g, q), spot = spotsIn(g, g.city.lots[lot], roomOf(g, q), y, 3).pop(); if (!spot) return null;
    const out = { ...spot, y }; s.at.set(key, out); return out;
  }
  if (known) return known;
  // Beside the bin rather than inside it.
  for (let ring = 0; ring < 4; ring++) for (let a = 0; a < 8; a++) {
    const d = 0.7 + ring * 0.35, x = q.x + Math.cos((a * Math.PI) / 4) * d, z = q.z + Math.sin((a * Math.PI) / 4) * d;
    if (!g.walls.resolve({ x, z }, 0.3, 0.15) && g.walls.clear(q.x, q.z, x, z, 1.2)) { const out = { x, y: 0.15, z }; s.at.set(key, out); return out; }
  }
  const out = { x: q.x, y: 0.15, z: q.z }; s.at.set(key, out); return out;
}
/** The car at a pickup: the one already parked there, or one put there. */
function carAt(g: Game, j: Big): Car | null {
  const s = live(g), q = j.pick!, was = s.cars.get(j.id); if (was && g.traffic.cars.includes(was) && was.kind !== 'wreck') return was;
  if (dist2(g.player.x, g.player.z, q.x, q.z) > 90 * 90) return null;
  const fits = (c: Car) => (c.mode === 'parked' || c === g.lastCar) && c.crew === undefined && c !== g.traffic.bought() && c.kind !== 'wreck' && !SPECS[c.kind].bike;
  // A motorcycle standing there makes way: it has no trunk to hold the goods.
  g.traffic.cars = g.traffic.cars.filter(c => !(SPECS[c.kind].bike && c.y < 1 && c.mode === 'parked' && c !== g.lastCar && c !== g.traffic.bought() && dist2(c.x, c.z, q.x, q.z) < 36));
  let car: Car | null = g.traffic.park(q.x, q.z, 0, 'sedan') ?? g.traffic.cars.filter(c => fits(c) && c.y < 1 && dist2(c.x, c.z, q.x, q.z) < 36).sort((a, b) => dist2(a.x, a.z, q.x, q.z) - dist2(b.x, b.z, q.x, q.z))[0] ?? null;
  if (car) s.cars.set(j.id, car); return car;
}
/** Just behind the car's trunk. */
const rear = (c: Car) => { const d = SPECS[c.kind].len / 2 - 0.1; return { x: c.x + Math.sin(c.yaw) * d, y: c.y + 0.95, z: c.z + Math.cos(c.yaw) * d }; };

/** Every bundle there is to draw. */
export function bundles(g: Game): { x: number; y: number; z: number }[] {
  return jobsOf(g).flatMap(j => {
    const q = j.pick; if (!q || q.taken || q.kind === 'car') return [];
    const at = place(g, q); return at ? [at] : [];
  });
}

/** Over the doorway until the player is in the building, then over the thing itself. */
export function over(g: Game, q: Spot): { x: number; y: number; z: number } {
  if (!indoors(q)) { const at = place(g, q) ?? { x: q.x, y: 0.15, z: q.z }; return { x: at.x, y: at.y + 1.3, z: at.z }; }
  const at = inside(g, q.place) ? place(g, q) : null; return at ? { x: at.x, y: at.y + 1.2, z: at.z } : doorway(g, q.lot);
}
/** Every pickup still waiting, and, once the goods are in hand, everywhere they still have to go. */
function marks(g: Game): Marker[] {
  return jobsOf(g).flatMap((j): Marker[] => {
    const q = j.pick;
    if (q && !q.taken) {
      if (q.kind !== 'car') return [{ ...over(g, q), kind: 'pickup' }];
      const c = carAt(g, j), at = c ? rear(c) : { x: q.x, y: 1.1, z: q.z }; return [{ x: at.x, y: at.y + 0.9, z: at.z, kind: 'pickup' }];
    }
    return j.stops.map(lot => ({ ...(j.drops?.[lot] ? over(g, j.drops[lot]) : counter(g, lot)), kind: 'drop' }));
  });
}

function heading(g: Game, j: Big) { if (j.ready || !g.sim.state.x.missions.jobs.includes(j)) return; const q = bigSpot(g.sim, j); g.waypoint = { x: q.x, z: q.z, label: 'Next stop' }; }

export const stashPlay: Play = {
  markers: marks,
  step(g, dt) {
    const s = live(g); if ((s.clock += dt) < 0.4) return; s.clock = 0;
    for (const j of jobsOf(g)) if (j.pick?.kind === 'car' && !j.pick.taken) carAt(g, j);
  },
  targets(g, near, out) {
    for (const j of jobsOf(g)) {
      const q = j.pick, giver = g.sim.state.people[j.giver];
      if (q && !q.taken) {
        const take = () => { const r = collect(g.sim, j); g.say(r); if (r.ok) { g.sfx('latch'); heading(g, j); } };
        if (q.kind === 'car') {
          const c = carAt(g, j); if (!c) continue; const at = rear(c); if (!near(at.x, at.z, 2.9) || g.sim.state.hand) continue;
          // This takes the place of the usual thing to do at this trunk.
          for (let i = out.length - 1; i >= 0; i--) if (dist2(out[i].x, out[i].z, at.x, at.z) < 1.2) out.splice(i, 1);
          const t: Target = { ...at, reach: 2.9, label: `Take ${giver.first}'s goods from the trunk`, act: () => { if (!isOpen(c, trunk)) g.sfx('door'); swing(c, trunk, true, 2); take(); } }; out.push(t);
        } else {
          const at = place(g, q); if (at && near(at.x, at.z, 2.4) && Math.abs(g.player.y - at.y) < 1.5) out.push({ x: at.x, y: at.y + 0.3, z: at.z, reach: 2.4, label: `Pick up ${giver.first}'s goods`, act: take });
        }
        continue;
      }
      for (const lot of j.stops) {
        const d = j.drops?.[lot]; if (!d) continue; const at = place(g, d); if (!at || !near(at.x, at.z, 2.4) || Math.abs(g.player.y - at.y) > 1.5) continue;
        out.push({ x: at.x, y: at.y + 0.3, z: at.z, reach: 2.4, label: `Leave ${giver.first}'s parcel at the dead drop`, act: () => { const r = dropOff(g.sim, j, lot); g.say(r); if (r.ok) { g.sfx('latch'); heading(g, j); } } });
      }
    }
  },
};
