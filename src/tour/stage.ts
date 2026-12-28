import { wallSpot } from '../sim/wallfit';
/** What a jump uses to set a scene: find the right place, stand the player there and put people in front of them. */
import type { Actor, ActorKind } from '../game/actors';
import type { Game, Target } from '../game/game';
import type { CarKind } from '../game/carPhysics';
import type { Car } from '../game/traffic';
import { shopLayout } from '../render/cityMesh';
import { FURN, type FurnKind } from '../sim/data';
import type { Biz, Person, Sim } from '../sim/sim';
import { CURB, SIDEWALK, entryU, lotFrame, lotOf, lotPoint, outwardYaw, shopDepth, type BizKind, type Lot } from '../world/city';
import { roomsOf } from '../world/interior';

export interface Spot { x: number; y: number; z: number }
export const home = (sim: Sim) => sim.city.lots[sim.city.home];
const far = (sim: Sim, l: Lot) => { const a = lotPoint(l, 0), b = lotPoint(home(sim), 0); return (a.x - b.x) ** 2 + (a.z - b.z) ** 2; };
/** Shops by how near they are to home. */
export const shops = (sim: Sim, ok: (b: Biz, kind: BizKind) => boolean) => sim.state.biz.filter(b => b.lot < 1000 && b.owner >= 0 && !sim.lot(b).slant && ok(b, sim.kind(b))).sort((a, b) => far(sim, sim.lot(a)) - far(sim, sim.lot(b)));
/** The nearest shop of a kind that no gang holds. A gang's one is handed back if that is all there is. */
export function shop(sim: Sim, ...kinds: BizKind[]): Biz {
  const b = shops(sim, (b, k) => kinds.includes(k) && b.status === 'free')[0] ?? shops(sim, (_, k) => kinds.includes(k))[0];
  b.status = 'free'; b.faction = -1; return b;
}
export const owner = (sim: Sim, b: Biz): Person => sim.state.people[b.owner];
export function own(sim: Sim, b: Biz) { sim.signOver(b, 'owned'); return b; }

/** Puts a piece of furniture in the first place in a room where it fits. */
export function furnish(sim: Sim, lot: number, kind: FurnKind) {
  const put = (u: number, v: number, rot: number) => { const piece = { id: sim.state.nextId++, kind, lot, u, v, rot, load: {}, left: 0, done: 0 }; sim.state.furn.push(piece); return piece; };
  const tryAt = (u: number, v: number) => {
    for (const rot of [0, 1]) {
      if (!sim.fits(lot, kind, u, v, rot)) continue;
      const at = FURN[kind].wall ? wallSpot(sim, lot, kind, u, v) : null;
      return at ? put(at.u, at.v, at.rot) : put(u, v, rot);
    }
    return null;
  };
  if (lot > 999) {
    for (const r of roomsOf(sim.city, lot)) {
      for (let v = r.v1 - 0.3; v > r.v0 + 0.3; v -= 0.4)
        for (let u = r.u0 + 0.3; u < r.u1 - 0.3; u += 0.4) {
          const hit = tryAt(u, v); if (hit) return hit;
        }
    }
    return null;
  }
  const f = lotFrame(sim.city.lots[lotOf(lot)]), D = shopDepth(sim.city.lots[lotOf(lot)]);
  for (let v = D - 0.5 - FURN[kind].d / 2; v > 1; v -= 0.4) for (let u = 0.3 + FURN[kind].w / 2; u < f.w - 0.3; u += 0.4) {
    const hit = tryAt(u, v); if (hit) return hit;
  }
  return null;
}
export function crate(sim: Sim, at: Spot, item: Parameters<Sim['give']>[0]['item'], n: number) { sim.state.crates.push({ id: sim.state.nextId++, item, furn: null, n, x: at.x, y: at.y + 0.05, z: at.z }); }

/** Moves the player and loads whatever is around them. */
export function stand(g: Game, at: Spot) {
  Object.assign(g.player, { x: at.x, y: at.y, z: at.z, vy: 0, lag: 0, pitch: 0 });
  for (let i = 0; i < 12; i++) g.interiors.update(g.player);
  g.syncRooms(true);
}
export function face(g: Game, to: { x: number; z: number; y?: number }) {
  const p = g.player, dx = to.x - p.x, dz = to.z - p.z;
  p.yaw = Math.atan2(-dx, -dz); p.pitch = to.y === undefined ? 0 : Math.atan2(to.y - p.y - g.body.eye, Math.hypot(dx, dz));
}
/** Stands somewhere near a thing, looking at it, so that the prompt for it is showing. Says whether a place was found. */
export function standBy(g: Game, thing: Spot, wanted: (t: Target) => boolean, floor = thing.y): boolean {
  for (const d of [1.3, 1.7, 2.1, 1, 2.6, 3.2]) for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2, q = { x: thing.x + Math.sin(a) * d, z: thing.z + Math.cos(a) * d }, was = { ...q };
    if (g.walls.resolve(q, 0.35, floor) || Math.hypot(q.x - was.x, q.z - was.z) > 0.01 || !g.walls.clear(q.x, q.z, thing.x + (q.x - thing.x) * (0.35 / d), thing.z + (q.z - thing.z) * (0.35 / d), floor, 'gate')) continue;
    Object.assign(g.player, { x: q.x, y: floor, z: q.z });
    face(g, thing);
    for (const t of g.targets()) if (wanted(t) && Math.hypot(t.x - thing.x, t.z - thing.z) < 1) {
      face(g, t); g['aim']();
      if (g.target && wanted(g.target)) return true;
    }
  }
  return false;
}

/** Somebody standing still where they are put. */
export function person(g: Game, kind: ActorKind, x: number, z: number, who: Person | null, lot = -1): Actor {
  const a = g.crowd.make(kind, x, z, who, lot); a.mode = 'stand'; return a;
}
/** At the counter of a shop, facing whoever runs it. */
export function counter(g: Game, b: Biz) {
  const l = g.sim.lot(b), s = shopLayout(l), who = owner(g.sim, b); who.met = true;
  stand(g, { ...s.counter, y: CURB });
  g.crowd.list = g.crowd.list.filter(a => !(a.kind === 'clerk' && a.lot === b.lot));
  const a = person(g, 'clerk', s.clerk.x, s.clerk.z, who, b.lot); a.yaw = outwardYaw(l);
  g.walls.resolve(g.player, 0.35, CURB); face(g, { x: a.x, z: a.z, y: a.y + 1.4 }); g['aim']();
  return a;
}
/** A point out from the front of a building: metres along it from its door, and out from its wall. */
export function front(l: Lot, out: number, along = 0): Spot { const f = lotFrame(l), [x, z] = f.at((l.biz ? f.w / 2 : entryU(l)) + along, -out); return { x, y: out < SIDEWALK ? CURB : 0.02, z }; }
/** On the pavement, looking along the street. */
export function pavement(g: Game, l: Lot) { stand(g, front(l, 1.6)); face(g, front(l, 1.6, 12)); }
/** People standing in rows in the road outside home, facing the player, for looking at. */
export function lineup(g: Game, folk: (Partial<Pick<Actor, 'gang' | 'role' | 'at'>> & { kind: ActorKind; look: number })[]) {
  const l = home(g.sim), wide = Math.min(10, Math.max(8, Math.ceil(folk.length / 2))); stand(g, front(l, 1.2)); face(g, front(l, 9));
  folk.forEach(({ kind, ...how }, i) => { const row = Math.floor(i / wide), q = front(l, 5 + row * 1.6, ((wide - 1) / 2 - (i % wide)) * 0.95 - row * 0.4), a = person(g, kind, q.x, q.z, null); Object.assign(a, how, { at: how.at ?? a.at }); a.yaw = a.rest = outwardYaw(l) + Math.PI; a.kept = 'tour'; });
}
/** A car of this kind at the kerb outside, with nothing else parked on top of it. */
export function park(g: Game, l: Lot, kind: CarKind, along = 0): Car | null {
  const q = front(l, SIDEWALK + 1.3, along);
  g.traffic.cars = g.traffic.cars.filter(c => (c.x - q.x) ** 2 + (c.z - q.z) ** 2 > 36);
  return g.traffic.park(q.x, q.z, outwardYaw(l) + Math.PI / 2, kind);
}
