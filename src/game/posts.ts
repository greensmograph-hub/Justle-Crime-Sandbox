import { dist2, wrapAngle } from '../core/rng';
import { away } from '../sim/crew';
import { jobOf, looksAfter, isMachine, racksOf } from '../sim/posts';
import { ASSIGN, FURN, spoken } from '../sim/data';
import type { Furn, Person, Role } from '../sim/sim';
import { CURB, SIDEWALK, entryU, lotFrame, lotOf, skeleton } from '../world/city';
import { shopDoor } from '../world/fixtures';
import { levelY, placeLevel } from '../world/interior';
import { onRoad } from '../sim/routes';
import type { Actor } from './actors';
import type { Play } from './features';
import type { Game } from './game';
import { spotAt } from './seating';

/**
 * Crew at work where the player can see them: operators go round their machines and racks, runners load up at a rack and
 * head out of the door, managers walk the tables. What they earn is worked out by the simulation; this only shows it.
 */
interface Spot { x: number; y: number; z: number }
export interface Station extends Spot { yaw: number; furn: Furn | null; /** No short way was found to it. */ boxed?: boolean }
interface Hand {
  actor: Actor; post: number; role: Role;
  /** Where they are headed, or working. */ goal: Station | null; /** Seconds left of work there. */ work: number; /** Seconds spent getting there. */ spent: number;
  /** Out on the pavement, walking away until they are out of sight. */ away?: boolean;
  /** A runner on the way out, or anybody who has no business here any more. */ out: boolean; leaving: boolean; /** Places since the last rack, and which station is next. */ turn: number; rack: boolean; doing: string;
}
interface Roster { hands: Map<number, Hand>; /** Runners who are out, and for how much longer. */ away: Map<number, number>; /** Floors that were there last time. */ loaded: Set<string> }
const rosters = new WeakMap<Game, Roster>();
const rosterOf = (g: Game) => { let r = rosters.get(g); if (!r) rosters.set(g, (r = { hands: new Map(), away: new Map(), loaded: new Set() })); return r; };
/** Most of your own people drawn at one place, and most people on a floor. */
const SHOWN = 6, FLOOR_FULL = 16;
const WALK = 1.7;

const nestOf = (g: Game, post: number) => `${lotOf(post)}:${placeLevel(g.city, post)}`;
const floorUp = (g: Game, post: number) => !!g.interiors.active.get(lotOf(post))?.floors.has(placeLevel(g.city, post));
/** Far enough off that nobody sees them go: well down the street, or some way off and behind the player or a wall. */
const unseen = (g: Game, q: Spot) => { const d = Math.hypot(q.x - g.player.x, q.z - g.player.z); return d > 40 || (d > 18 && !inView(g, q)); };
const inView = (g: Game, q: Spot) => { const p = g.player, dx = q.x - p.x, dz = q.z - p.z, d = Math.hypot(dx, dz); return d < 25 && Math.abs(q.y - p.y) < 2 && (dx * -Math.sin(p.yaw) + dz * -Math.cos(p.yaw)) / (d || 1) > 0.3 && g.walls.clear(p.x, p.z, q.x, q.z, q.y); };

/** Where somebody comes from and goes to: the pavement outside the door, or the stair landing on other floors. */
export function wayIn(g: Game, post: number): Spot {
  const l = g.city.lots[lotOf(post)], f = lotFrame(l), n = placeLevel(g.city, post);
  if (n === 0) { const [x, z] = f.at(post === l.id && l.biz ? shopDoor(l).u : entryU(l), -SIDEWALK / 2); return { x, y: CURB, z }; }
  const k = skeleton(l), [x, z] = f.at(k.u + 1.5, k.s0 - 0.6); return { x, y: levelY(n), z };
}
const chosen = new WeakMap<Game, Map<string, Station | null>>();
/**
 * A clear spot to work a piece of furniture from: in front of it if there is room, unless another side is a much shorter walk
 * from the way in, as when its front faces a wall or a row of machines.
 */
export function standAt(g: Game, f: Furn): Station | null {
  const { w, d } = FURN[f.kind], sides = [
    { x: w / 2, z: d + 0.42, dx: 0, dz: -1 }, { x: -0.42, z: d / 2, dx: 1, dz: 0 }, { x: w + 0.42, z: d / 2, dx: -1, dz: 0 }, { x: w / 2, z: -0.42, dx: 0, dz: 1 },
    { x: w / 2, z: d + 0.75, dx: 0, dz: -1 },
  ];
  // Worked out once for each place a piece stands among the same neighbours.
  let memo = chosen.get(g); if (!memo) chosen.set(g, (memo = new Map()));
  const key = `${f.id}:` + g.sim.state.furn.filter(o => o.lot === f.lot).map(o => `${o.u},${o.v},${o.rot}`).join(';'), had = memo.get(key); if (had !== undefined) return had;
  const door = wayIn(g, f.lot); let best: Station | null = null, cost = Infinity;
  sides.forEach((s, i) => {
    const q = spotAt(g, f, { ...s, seat: 0 }), was = { x: q.x, z: q.z };
    if (g.walls.resolve(was, 0.29, q.y) && Math.hypot(was.x - q.x, was.z - q.z) >= 0.06) return;
    // Other sides have to save about three metres to be preferred to the front.
    const c = g.crowd.walkSteps(door, q) + (i ? 10 : 0); if (c < cost || !best) { cost = c; best = { ...q, furn: f }; }
  });
  // With no way found, perhaps a door has not come unlocked yet, so ask again next time.
  if (cost < Infinity) memo.set(key, best);
  // Reached only by going far out of the way, round the back of the building or through a row of fixtures.
  const found = best as Station | null; if (found) found.boxed = cost > Math.hypot(found.x - door.x, found.z - door.z) * 8 + 20;
  return best;
}
/** The furniture a worker goes round, and the racks they go back to. */
export function beat(g: Game, p: Person): { work: Furn[]; racks: Furn[] } {
  const { sim } = g, here = sim.state.furn.filter(f => f.lot === p.post), racks = racksOf(sim, p);
  if (p.crew === 'operator') return { work: here.filter(f => isMachine(f) && looksAfter(sim, p, f)), racks };
  if (p.crew === 'manager') return { work: here.filter(f => FURN[f.kind].game), racks };
  return { work: [], racks };
}
const role = (p: Person) => p.crew === 'operator' || p.crew === 'runner' || p.crew === 'manager';
const named = (f: Furn) => spoken(f.kind);
/** Whether this is somebody who goes round at their work, and whether this figure is one already doing so. */
export const walks = role;
export const held = (g: Game, a: Actor) => !!a.person && rosters.get(g)?.hands.get(a.person.id)?.actor === a;

/** What to do next: a machine that wants seeing to, then a rack, then on round the rest. */
function next(g: Game, p: Person, h: Hand) {
  const { work, racks } = beat(g, p), rack = racks[h.turn % Math.max(1, racks.length)];
  h.work = 0; h.spent = 0; h.out = false;
  // Something walled in by the rest of the room is left alone while there is anything else to walk to.
  const open = [...work, ...racks].some(f => { const s = standAt(g, f); return s && !s.boxed; });
  const go = (f: Furn, doing: string) => { const s = standAt(g, f); if (!s || (s.boxed && open)) return false; h.goal = s; h.doing = doing; return true; };
  if (p.crew === 'runner') {
    if (h.rack) { h.rack = false; h.out = true; h.goal = { ...wayIn(g, p.post), yaw: 0, furn: null }; h.doing = 'Heading out to sell'; return; }
    h.rack = true; if (rack && go(rack, `Loading up at the ${named(rack)}`)) return; h.goal = null; return;
  }
  if (!h.rack && rack && h.goal?.furn && isMachine(h.goal.furn)) { h.rack = true; if (go(rack, `At the ${named(rack)}`)) return; }
  h.rack = false;
  const need = (f: Furn) => (f.id === h.goal?.furn?.id ? 3 : f.done > 0 ? 0 : f.left <= 0 ? 1 : 2), order = work.map((f, i) => [f, i] as const).sort((a, b) => need(a[0]) - need(b[0]) || ((a[1] - h.turn + work.length * 99) % work.length) - ((b[1] - h.turn + work.length * 99) % work.length));
  h.turn++;
  for (const [f] of order) if (go(f, `${p.crew === 'manager' ? 'Watching' : 'Working'} the ${named(f)}`)) return;
  if (rack && go(rack, `At the ${named(rack)}`)) return;
  h.goal = null; h.doing = 'Waiting for something to work on';
}

/** Brings somebody onto the floor where they work. Whoever was already at it when it loads is found there. */
function arrive(g: Game, r: Roster, p: Person, settled: boolean) {
  const post = p.post, nest = nestOf(g, post), lot = lotOf(post), there = g.crowd.list.filter(a => a.nest === nest);
  if (there.length >= FLOOR_FULL || there.filter(a => a.person?.crew).length >= SHOWN) return;
  const door = wayIn(g, post), seen = g.crowd.list.find(a => a.person === p);
  let a: Actor;
  if (seen) {
    // Already in sight somewhere, like the person who was just hired: they walk over from where they are.
    if ((seen.mode !== 'stand' && seen.mode !== 'walk') || seen.seat || seen.kind === 'guard' || Math.abs(seen.y - door.y) > 1.5 || dist2(seen.x, seen.z, door.x, door.z) > 45 * 45) return;
    a = seen; a.floor = seen.floor ?? (placeLevel(g.city, post) ? door.y : null);
  } else {
    a = g.crowd.make('resident', door.x, door.z, p, lot); a.y = door.y; a.floor = placeLevel(g.city, post) ? door.y : null;
    // A runner coming back while the player is about walks in from the corner.
    if (!settled && p.crew === 'runner' && !placeLevel(g.city, post) && dist2(door.x, door.z, g.player.x, g.player.z) < 40 * 40) { const q = g.crowd.farCorner(lot); a.x = q.x; a.z = q.z; }
  }
  const h: Hand = { actor: a, post, role: p.crew!, goal: null, work: 0, spent: 0, out: false, leaving: false, turn: p.id, rack: false, doing: '' };
  Object.assign(a, { kind: 'resident', nest, lot, place: post, role: 'crew', mode: 'stand', visit: null, rest: a.yaw, via: null });
  r.hands.set(p.id, h); next(g, p, h);
  if (settled && !seen && h.goal && !h.out) { const q = h.goal; Object.assign(a, { x: q.x, y: q.y, z: q.z, floor: q.y, yaw: q.yaw, rest: q.yaw }); h.work = 1 + (p.id % 5); }
}
function gone(g: Game, r: Roster, id: number) { const h = r.hands.get(id)!; g.crowd.list = g.crowd.list.filter(a => a !== h.actor); r.hands.delete(id); }

function move(g: Game, r: Roster, id: number, h: Hand, dt: number) {
  const { sim } = g, p = sim.state.people[id], a = h.actor;
  if (!g.crowd.list.includes(a)) { r.hands.delete(id); return; }
  // Locked up, hurt or off on a job, they are not here at all.
  if (away(sim, p) && a.mode !== 'down') return gone(g, r, id);
  // Seen off down the street.
  if (h.away && a.mode === 'walk') { if (unseen(g, a)) { r.away.set(id, 12 + (id % 9) * 2); gone(g, r, id); } return; }
  // Hurt or frightened, they are on their own.
  if (a.mode !== 'stand') { a.errand = a.working = false; r.hands.delete(id); r.away.set(id, 30); return; }
  a.working = false;
  const wanted = role(p);
  if (!wanted && !h.leaving) { h.leaving = true; h.spent = 0; h.goal = { ...wayIn(g, h.post), yaw: 0, furn: null }; h.doing = 'Heading off'; }
  else if (wanted && (h.leaving || p.post !== h.post || p.crew !== h.role)) {
    // Moved somewhere in walking distance, they walk there. Anywhere else, they leave first.
    const moved = p.post !== h.post, near = !moved || (floorUp(g, p.post) && !placeLevel(g.city, p.post) && !placeLevel(g.city, h.post) && dist2(a.x, a.z, wayIn(g, p.post).x, wayIn(g, p.post).z) < 45 * 45);
    if (near) { Object.assign(h, { post: p.post, role: p.crew!, leaving: false, goal: null, rack: false }); Object.assign(a, { nest: nestOf(g, p.post), lot: lotOf(p.post), place: p.post }); next(g, p, h); }
    else if (!h.leaving) { h.leaving = true; h.spent = 0; h.goal = { ...wayIn(g, h.post), yaw: 0, furn: null }; h.doing = 'Heading off'; }
  }
  if (h.leaving && !h.away && !inView(g, a)) return gone(g, r, id);
  if (a.greet > 0) { a.errand = false; return; }
  // Furniture that was boxed up or moved is no longer somewhere to stand.
  const f = h.goal?.furn; if (f && !sim.state.furn.includes(f)) { next(g, p, h); return; }
  if (!h.goal) { if ((h.work -= dt) <= 0) { next(g, p, h); if (!h.goal) h.work = 3; } return; }
  if (h.work > 0) {
    a.working = !!h.goal.furn; a.rest = h.goal.yaw; a.yaw += wrapAngle(h.goal.yaw - a.yaw) * Math.min(1, dt * 8);
    if ((h.work -= dt) <= 0) next(g, p, h);
    return;
  }
  const there = g.crowd.travel(a, h.goal, h.leaving || h.out ? 2.1 : WALK, dt); a.rest = a.yaw;
  if (!there && (h.spent += dt) > 30) {
    // Stuck. Out of sight they are simply put there, and otherwise they think of something else.
    if (!inView(g, a) && !inView(g, h.goal)) Object.assign(a, { x: h.goal.x, y: h.goal.y, z: h.goal.z, floor: h.goal.y, stairs: null, via: null });
    else if (h.leaving) return gone(g, r, id); else next(g, p, h);
    h.spent = 0; return;
  }
  if (!there) return;
  if (h.leaving || h.out) {
    // Out of the street door, then along the pavement until nobody can see them go.
    const lot = lotOf(h.post), l = g.city.lots[lot];
    if (placeLevel(g.city, h.post) && Math.abs(h.goal.y - CURB) > 0.5) { const [x, z] = lotFrame(l).at(entryU(l), -SIDEWALK / 2); h.goal = { x, y: CURB, z, yaw: 0, furn: null }; h.spent = 0; return; }
    if (unseen(g, a)) { if (h.out) r.away.set(id, 12 + (id % 9) * 2); return gone(g, r, id); }
    h.away = true; h.doing = h.out ? 'Out selling' : h.doing; g.crowd.walkOff(a, lot); return;
  }
  a.floor = h.goal.furn ? h.goal.y : a.floor; h.work = p.crew === 'runner' ? 2.5 : h.rack ? 2 : 4 + (id % 4);
}

/** Somebody else is walking them now, or hands them back. */
export function release(g: Game, p: Person) { const r = rosterOf(g); r.hands.delete(p.id); r.away.delete(p.id); }

export const postsPlay: Play = {
  step(g, dt) {
    const r = rosterOf(g), { sim } = g;
    for (const [id, t] of r.away) if (t <= dt) r.away.delete(id); else r.away.set(id, t - dt);
    for (const p of sim.state.people) {
      if (!p.crew || !role(p) || away(sim, p) || onRoad(sim, p) || !floorUp(g, p.post)) continue;
      if (!r.hands.has(p.id) && !r.away.has(p.id)) arrive(g, r, p, !r.loaded.has(nestOf(g, p.post)));
    }
    // Floors that are up now, whether or not anybody works on them, so a new arrival there is seen to walk in.
    r.loaded = new Set([...g.interiors.active].flatMap(([b, a]) => [...a.floors.keys()].map(n => `${b}:${n}`)));
    for (const [id, h] of r.hands) move(g, r, id, h, dt);
  },
  home(g) { rosters.delete(g); },
};
/** What a worker in sight is doing just now, or nothing for one who is somewhere else. */
export const doing = (g: Game, p: Person) => rosters.get(g)?.hands.get(p.id)?.doing ?? '';
export const jobLabel = (g: Game, p: Person) => {
  const j = jobOf(g.sim, p); if (!j) return '';
  return j.chain ? ASSIGN.chains.find(c => c.id === j.chain)?.name ?? '' : `${j.at?.length ?? 0} picked`;
};
