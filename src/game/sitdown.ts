import { cornersBy } from '../world/country';
import { bossOf, moveTalk, outfitOf, type Talk } from '../sim/rivals';
import { meetRoom, meetY, wayIn } from '../sim/sitdown';
import { meetingNow } from '../sim/meeting';
import { moveCrewTalk } from '../sim/turning';
import type { Table as CrewTalk } from '../sim/rise';
import type { WeaponId } from '../sim/arms';
import type { Gang } from '../sim/data';
import { mate, springTrap } from '../sim/outreach';
import { CURB, lotFrame, lotOf } from '../world/city';
import { clearance, planOf, type Lock, type Rect } from '../world/interior';
import type { Actor } from './actors';
import type { Play } from './features';
import type { Game } from './game';
import type { Box } from './physics';
import { beside as byCar, drivingLine, openDoor } from './raid';
import type { Car } from './traffic';
import { dist2 } from '../core/rng';

/** A sit-down as it happens: a table with chairs, the boss in one of them, and one empty for the player. In a park it is a bench. Where it is comes from src/sim/sitdown.ts. */
export interface Table {
  x: number; y: number; z: number; /** From the boss's side of the table to the player's. */ dx: number; dz: number; outdoors: boolean;
  /** Which talk it was laid for. */ at: number; nest: string; place: number; /** Which of POSTS somebody stands at. */ post: number;
}
interface Live { think: number; table: Table | null; boxes: Box[]; /** Where the player stood before sitting down. */ up: { x: number; y: number; z: number; yaw: number } | null;
  /** The boss, the health they sat down with, and the car they left outside. */ boss: Actor | null; full: number; car: Car | null; /** Cars brought for a sit-down, until they can be taken away unseen. */ cars: Car[];
  /** The place where it came to blows, whose door stays unlocked so they can get out. Null while it is all talk. */ blood: number | null; /** Seconds the boss has been running for the car, or -1. */ bolt: number;
  /** Seconds since the boss got up to leave after the talking, or -1. */ leaving: number;
  /** The place the player was left in when the boss walked out, whose door stays unlocked so they can get out too. */ shown: number | null }
const games = new WeakMap<Game, Live>();
const live = (g: Game) => { let s = games.get(g); if (!s) games.set(g, s = { think: 0, table: null, boxes: [], up: null, boss: null, full: 0, car: null, cars: [], blood: null, bolt: -1, leaving: -1, shown: null }); return s; };
/** The table that is out right now, for the picture. */
export const tableOf = (g: Game) => live(g).table;

/** The table top, how far the chairs stand from the middle of it and from each other, and the height of a seat. */
export const TABLE = { w: 1.5, d: 0.8, h: 0.75, chair: 0.74, apart: 0.37, seat: 0.46 };
/** How near the player is when it is laid, and how far off it is cleared away. */
const NEAR = 45, FAR = 62, EYE = 1.2;
/** Out in the open there is a park bench instead, and the two of them sit side by side. */
export const BENCH = { w: 1.8, d: 0.6, seat: 0.45, apart: 0.45 };
/** How fast a boss walks out once the talking is over, and how long before they are simply gone if something is in the way. */
export const LEAVE = { walk: 1.7, most: 45 };
/** A boss with less than this share of their health left makes for the car, this fast, and gives up on it after so many seconds. */
export const ESCAPE = { hurt: 0.55, run: 4.4, most: 40 };
/** Where the boss sits and where the player does, as metres along and out from the middle. */
export const seats = (t: Pick<Table, 'outdoors'>) => (t.outdoors ? { boss: [-BENCH.apart, -0.04], you: [BENCH.apart, -0.04] } : { boss: [-TABLE.apart, -TABLE.chair], you: [-TABLE.apart, TABLE.chair] }) as { boss: [number, number]; you: [number, number] };
/** A point beside the table: metres along it to the boss's right, and out toward the player. */
export const beside = (t: Pick<Table, 'x' | 'z' | 'dx' | 'dz'>, along: number, out: number) => ({ x: t.x - t.dz * along + t.dx * out, z: t.z + t.dx * along + t.dz * out });
const yawTo = (dx: number, dz: number) => Math.atan2(-dx, -dz);

/** Who is coming: a gang's boss, or the leader of a crew the player backs. There is never more than one of these at a time. */
const talkOn = (g: Game): Talk | CrewTalk | null => { const { rivals, rise } = g.sim.state.x, t = rivals.talk ?? rise.talk, now = g.sim.now(); return t && now >= t.at && now < t.until ? t : null; };
const crewIn = (g: Game, t: Talk | CrewTalk) => ('corner' in t ? g.sim.state.x.rivals.crews.find(c => c.corner === t.corner) : undefined);
/** Who sits down, with what they carry, and whose people they are. */
function leader(g: Game, t: Talk | CrewTalk): { who: number; gun: WeaponId | null; gang: Gang | 0 } | null {
  if (!('corner' in t)) { const b = bossOf(outfitOf(g.sim, t.gang)); return b ? { who: b.who, gun: b.gun, gang: t.gang } : null; }
  const c = crewIn(g, t); return c ? { who: c.boss, gun: c.taste === 'fists' ? 'bat' : 'blade', gang: 0 } : null;
}
/** The people waiting see to the lock. */
export const expected = (g: Game, k: Lock) => { const t = talkOn(g), s = games.get(g), place = s?.blood ?? (t ? t.place : s?.shown ?? -1); return (place >= 0 && k.place === place || k.place === meetingNow(g.sim)?.place) && (k.kind === 'unit' || k.kind === 'stock'); };

/** Where the one who stays standing can be: at either shoulder of the boss, or at an end of the table. */
const POSTS = [[1.1, -0.75], [-1.1, -0.75], [1.15, 0], [-1.15, 0]];
/** Whether the table, its chairs and the people at it all fit on clear floor. Returns which of the posts is free, or -1. */
function fits(g: Game, t: Pick<Table, 'x' | 'z' | 'dx' | 'dz'>, y: number): number {
  for (const a of [-0.6, -0.2, 0.2, 0.6]) for (const o of [-0.85, -0.45, 0, 0.45, 0.85]) if (g.walls.resolve(beside(t, a, o), 0.18, y)) return -1;
  // The player needs a way to the chair.
  if (g.walls.resolve(beside(t, -TABLE.apart, 1.4), 0.32, y)) return -1;
  return POSTS.findIndex(([a, o]) => !g.walls.resolve(beside(t, a, o), 0.28, y));
}
/** The floor of a room that can be walked on, in steps of `S` metres, to tell whether a chair can be reached from the door. */
const S = 0.2;
function floorOf(g: Game, r: Rect, y: number, at: (u: number, v: number) => [number, number]) {
  const w = Math.floor((r.u1 - r.u0) / S) + 1, d = Math.floor((r.v1 - r.v0) / S) + 1, free = Array.from({ length: w * d }, (_, i) => { const [x, z] = at(r.u0 + (i % w) * S, r.v0 + Math.floor(i / w) * S); return !g.walls.resolve({ x, z }, 0.3, y); });
  const near = (u: number, v: number) => { let best = -1, least = 0.5; free.forEach((ok, i) => { if (!ok) return; const q = Math.hypot(r.u0 + (i % w) * S - u, r.v0 + Math.floor(i / w) * S - v); if (q < least) { least = q; best = i; } }); return best; };
  /** Whether one point leads to another round a block of furniture. */
  return (u0: number, v0: number, u1: number, v1: number, block: Rect) => {
    if (u0 > block.u0 && u0 < block.u1 && v0 > block.v0 && v0 < block.v1) return false; // the furniture would stand in the way in
    const from = near(u0, v0), to = near(u1, v1), seen = new Set([from]), todo = [from]; if (from < 0 || to < 0) return false;
    while (todo.length) {
      const i = todo.pop()!; if (i === to) return true;
      for (const n of [i % w ? i - 1 : -1, i % w < w - 1 ? i + 1 : -1, i - w, i + w]) { if (!free[n] || seen.has(n)) continue; const u = r.u0 + (n % w) * S, v = r.v0 + Math.floor(n / w) * S; if (u > block.u0 && u < block.u1 && v > block.v0 && v < block.v1) continue; seen.add(n); todo.push(n); }
    }
    return false;
  };
}
/** Lays the table in the clearest part of the room, with the boss facing the way in. Null if there is no room for it, or no way to it. */
function lay(g: Game, t: Talk | CrewTalk): Table | null {
  const base = { at: t.at, place: t.place };
  if (t.place < 0) {
    for (let r = 0; r < 5; r += 0.6) for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2, q = { x: t.x + Math.sin(a) * r, z: t.z + Math.cos(a) * r, dx: Math.sin(a), dz: Math.cos(a) }; const post = fits(g, q, CURB); if (post >= 0) return { ...base, ...q, y: CURB, outdoors: true, nest: '', post }; }
    return null;
  }
  const l = g.city.lots[lotOf(t.place)], f = lotFrame(l), [ox, oz] = f.at(0, 0), level = planOf(g.city, l.id).levels.find(k => k.n === 0)!, y = meetY(g.sim, t)!, r = meetRoom(g.sim, t.place), cu = (r.u0 + r.u1) / 2, cv = (r.v0 + r.v1) / 2;
  const by = level.openings.filter(o => { const c = clearance(o, 0.3); return c.u0 < r.u1 && c.u1 > r.u0 && c.v0 < r.v1 && c.v1 > r.v0; }), doors = by.filter(o => o.type), door = doors.find(o => o.along === 'u' && Math.abs(o.v - r.v1) < 0.2) ?? doors[0] ?? by[0]; // some back rooms have an archway and no door
  const spots: { u: number; v: number; d: number }[] = []; for (let u = r.u0 + 0.8; u < r.u1 - 0.75; u += 0.1) for (let v = r.v0 + 0.8; v < r.v1 - 0.75; v += 0.1) spots.push({ u, v, d: Math.hypot(u - cu, v - cv) });
  // Just inside the door from the hall.
  const leads = floorOf(g, r, y, (u, v) => f.at(u, v)), inside = door && (door.along === 'u' ? { u: door.u, v: door.v + (door.v > cv ? -0.6 : 0.6) } : { u: door.u + (door.u > cu ? -0.6 : 0.6), v: door.v });
  for (const q of spots.sort((a, b) => a.d - b.d)) {
    if (doors.some(o => Math.hypot(o.u - q.u, o.v - q.v) < 1.45)) continue;
    const [x, z] = f.at(q.u, q.v), ways = [[1, 0], [-1, 0], [0, 1], [0, -1]].sort((a, b) => (door ? (b[0] - a[0]) * (door.u - q.u) + (b[1] - a[1]) * (door.v - q.v) : 0));
    for (const [du, dv] of ways) { const s = { x, z, dx: f.rx * du + f.nx * dv, dz: f.rz * du + f.nz * dv }; const post = fits(g, s, y); if (post < 0) continue;
      // The chair has to be reachable from the door, round the table.
      const long = TABLE.chair + 0.45, wide = TABLE.w / 2 + 0.25, a = du ? long : wide, b = du ? wide : long, chair = beside(s, -TABLE.apart, TABLE.chair + 0.65), cu1 = (chair.x - ox) * f.rx + (chair.z - oz) * f.rz, cv1 = (chair.x - ox) * f.nx + (chair.z - oz) * f.nz;
      if (!inside || leads(inside.u, inside.v, cu1, cv1, { u0: q.u - a, u1: q.u + a, v0: q.v - b, v1: q.v + b })) return { ...base, ...s, y, outdoors: false, nest: `${l.id}:0`, post }; }
  }
  return null;
}
const sitters = (g: Game) => g.crowd.list.filter(a => a.kept === 'talk');
/** The boss's car, at the kerb nearest the table. */
function waiting(g: Game, t: Talk | CrewTalk): Car {
  const from = cornersBy(g.city, t.x).reduce((a, b) => (dist2(b.x, b.z, t.x, t.z) > dist2(a.x, a.z, t.x, t.z) ? b : a)), way = drivingLine(g.city, from, t), a = way[way.length - 2], b = way[way.length - 1];
  const c = g.traffic.leave(b.x, b.z, Math.atan2(-(b.x - a.x), -(b.z - a.z)), 'sedan'); return Object.assign(c, { color: 'corner' in t ? t.corner : t.gang - 1, stolen: false, open: false });
}
const mine = (g: Game, c: Car) => c === g.driving || c === g.lastCar;
const fit = (g: Game, c: Car) => g.traffic.cars.includes(c) && c.mode !== 'player' && !c.harm.fire && !c.harm.burnt && c.damage < 1;
/** Once it comes to blows the two of them are no longer part of the talk, so they are not cleared away with it. Badly hurt, the boss runs for the car and drives off. */
function fight(g: Game, s: Live, dt: number) {
  const party = sitters(g);
  if (party.some(a => a.mode === 'fight' || a.mode === 'down')) { for (const a of party) Object.assign(a, { kept: 'bolt', nest: '' }); s.blood = s.table?.place ?? -1; }
  const b = s.boss, c = s.car; if (s.blood === null || !b || !c || b.mode === 'down' || !g.crowd.list.includes(b)) return;
  if (s.bolt < 0) { if (b.hp >= s.full * ESCAPE.hurt || !fit(g, c)) return; s.bolt = 0; g.hooks.toast(`${b.person!.first} is making for the car`, 'info'); }
  // No car to get to any more: they stand and fight.
  if ((s.bolt += dt) > ESCAPE.most || !fit(g, c)) { s.car = null; s.bolt = -1; b.mode = 'fight'; return; }
  Object.assign(b, { mode: 'stand', windup: 0, armed: false });
  const door = { ...byCar(g, c, 0), y: c.y };
  if (dist2(b.x, b.z, door.x, door.z) > 1 && !g.crowd.travel(b, door, ESCAPE.run, dt)) { b.rest = b.yaw; return; }
  openDoor(c, 0); g.sfx('door', 1, { x: c.x, z: c.z }); g.crowd.list = g.crowd.list.filter(a => a !== b); g.hooks.toast(`${b.person!.first} got away`, 'bad');
  const far = cornersBy(g.city, c.x).reduce((a, q) => (dist2(q.x, q.z, c.x, c.z) > dist2(a.x, a.z, c.x, c.z) ? q : a)); g.traffic.send(c, drivingLine(g.city, c, far));
  s.boss = null; s.car = null; s.bolt = -1;
}
/** The talking is over: everybody who came for the gang gets up and walks out to the car. */
function dismiss(g: Game, s: Live, deal: boolean) {
  const boss = s.boss!;
  for (const a of sitters(g)) if (a.kind === 'goon') Object.assign(a, { kept: 'bolt', nest: '', seat: 0 });
  boss.use = () => g.hooks.toast(deal ? `"It's done."` : `"We're finished here."`); s.leaving = 0; s.shown = s.table && s.table.place >= 0 ? s.table.place : null;
  g.hooks.toast(deal ? `${boss.person!.first} nods. "Done." They get up to leave` : `${boss.person!.first} gets up to leave`, deal ? 'good' : 'bad');
}
function walkOut(g: Game, s: Live, dt: number) {
  const b = s.boss, c = s.car; if (s.leaving < 0 || !b) return;
  const party = g.crowd.list.filter(a => a.kind === 'goon' && a.kept === 'bolt' && a.gang === b.gang);
  // Laying hands on them ends the polite part, and fight() takes over.
  if (party.some(a => a.mode === 'fight' || a.mode === 'down')) { s.leaving = -1; s.blood = s.shown; return; }
  const gone = () => { g.crowd.list = g.crowd.list.filter(a => !party.includes(a)); s.boss = null; s.leaving = -1; };
  s.leaving += dt;
  // Held up, or the car is gone: they are not seen again once the player looks away.
  if (s.leaving > LEAVE.most || !c || !fit(g, c)) { if (s.leaving > LEAVE.most || Math.hypot(b.x - g.player.x, b.z - g.player.z) > 14) gone(); return; }
  const door = { ...byCar(g, c, 0), y: c.y }, there = (a: Actor) => dist2(a.x, a.z, door.x, door.z) <= 1.4 || g.crowd.travel(a, door, LEAVE.walk, dt);
  // Whoever stood guard follows them out.
  const arrived = party.map(there)[party.indexOf(b)]; for (const a of party) a.rest = a.yaw;
  if (!arrived) return;
  openDoor(c, 0); g.sfx('door', 1, { x: c.x, z: c.z }); gone(); s.car = null;
  const far = cornersBy(g.city, c.x).reduce((a, q) => (dist2(q.x, q.z, c.x, c.z) > dist2(a.x, a.z, c.x, c.z) ? q : a)); g.traffic.send(c, drivingLine(g.city, c, far));
}
/** Takes away whoever fought, and the cars, once the player is well away. */
function sweep(g: Game, s: Live, all = false) {
  const off = (q: { x: number; z: number }) => all || Math.hypot(q.x - g.player.x, q.z - g.player.z) > FAR;
  g.crowd.list = g.crowd.list.filter(a => a.kept !== 'bolt' || !off(a));
  if (!g.crowd.list.some(a => a.kept === 'bolt')) { s.blood = null; s.bolt = -1; }
  // Once the player is out, the door locks behind them.
  if (s.shown !== null && g.roomAt(g.player.x, g.player.z, g.player.y)?.lot !== lotOf(s.shown)) s.shown = null;
  s.cars = s.cars.filter(c => { if (mine(g, c)) return false; if (!off(c) || (s.table && s.car === c)) return true; g.traffic.cars = g.traffic.cars.filter(o => o !== c); if (s.car === c) s.car = null; return false; });
}
function clear(g: Game, s: Live) { g.walls.remove(s.boxes); s.boxes = []; s.table = null; g.crowd.list = g.crowd.list.filter(a => a.kept !== 'talk' || a.mode === 'down'); }

function arrive(g: Game, s: Live, talk: Talk | CrewTalk) {
  const t = lay(g, talk), boss = leader(g, talk), crew = crewIn(g, talk); if (!boss) return;
  // Machines or crates in the way: they send word and wait somewhere else.
  if (!t) { g.waypoint = crew ? moveCrewTalk(g.sim, crew) : moveTalk(g.sim); return; }
  s.table = t; const solid = (a0: number, o0: number, a1: number, o1: number, h: number) => { const p = beside(t, a0, o0), q = beside(t, a1, o1); s.boxes.push(g.walls.add(p.x, p.z, q.x, q.z, t.y, t.y + h)); };
  if (t.outdoors) solid(-BENCH.w / 2, -BENCH.d / 2, BENCH.w / 2, BENCH.d / 2, BENCH.seat);
  else solid(-TABLE.w / 2, -TABLE.d / 2, TABLE.w / 2, TABLE.d / 2, TABLE.h);
  if (!t.outdoors) for (const a of [-1, 1]) for (const b of [-1, 1]) solid(a * TABLE.apart - 0.2, b * TABLE.chair - 0.2, a * TABLE.apart + 0.2, b * TABLE.chair + 0.2, 0.9);
  const put = (along: number, out: number, seat: number) => { const q = beside(t, along, out), a = g.crowd.goon(q.x, q.z, boss.gang, talk.place); a.yaw = a.rest = yawTo(t.dx, t.dz); a.kept = 'talk'; a.seat = seat; if (!t.outdoors) { a.y = a.floor = t.y; a.nest = t.nest; a.place = t.place; } return a; };
  const lead = g.crowd.name(put(...seats(t).boss, t.outdoors ? BENCH.seat : TABLE.seat), boss.who, boss.gun, true); lead.use = () => sit(g, lead);
  s.boss = lead; s.full = lead.hp; s.car = waiting(g, talk); s.cars.push(s.car); s.blood = null; s.bolt = -1; s.leaving = -1; s.shown = null;
  const friend = mate(g.sim), side = friend && (t.outdoors ? [[1.3, 0.4], [1.3, -0.4], [-1.3, 0.6]] : [[0.5, 1.1], [0.9, 0.85], [-1.1, 0.9], [0.2, 1.35]]).find(([a, o]) => !g.walls.resolve(beside(t, a, o), 0.28, t.y));
  if (friend && side) {
    g.crowd.list = g.crowd.list.filter(a => a.person?.id !== friend.id);
    const q = beside(t, side[0], side[1]), a = g.crowd.make('guard', q.x, q.z, friend); a.yaw = a.rest = yawTo(-t.dx, -t.dz); Object.assign(a, { kept: 'talk', arms: 'pistol', hp: 100 }); if (!t.outdoors) { a.y = a.floor = t.y; a.nest = t.nest; a.place = t.place; }
  }
  const [along, out] = POSTS[t.post]; Object.assign(put(along, out, 0), { arms: crew ? 'bat' : 'pistol', title: `${g.sim.state.people[boss.who].first}'s ${crew ? 'friend' : 'guard'}` });
}
/** Takes the chair across from the boss, or the other end of the bench. Getting up again happens once the talking stops. */
function sit(g: Game, boss: Actor) {
  const s = live(g), t = s.table; if (!t || boss.mode !== 'stand') return;
  // Somebody may have meant this to end another way.
  const lead = mate(g.sim), was = springTrap(g.sim);
  if (was === 'ambush') { for (const a of sitters(g)) a.mode = 'fight'; g.hooks.toast("It's a setup!", 'bad'); return; }
  if (was === 'deterred') g.hooks.toast(`They see ${lead!.first} at your shoulder, and think better of it`, 'good');
  const p = g.player; s.up ??= { x: p.x, y: p.y, z: p.z, yaw: p.yaw }; const at = beside(t, ...seats(t).you), look = beside(t, ...(t.outdoors ? [-BENCH.apart, 0.35] : [-TABLE.apart, -TABLE.chair]) as [number, number]); Object.assign(p, at, { y: t.y, yaw: yawTo(look.x - at.x, look.z - at.z), pitch: 0, vy: 0, lag: 0 }); g.body.eye = EYE;
  g.hooks.talk(boss);
}

export const sitdownPlay: Play = {
  step(g, dt) {
    const s = live(g); if (s.up) { Object.assign(g.player, s.up, { yaw: g.player.yaw }); s.up = null; }
    fight(g, s, dt);
    const over = g.sim.state.x.barter.closed;
    if (s.table && s.leaving < 0 && s.boss?.mode === 'stand' && s.boss.kept === 'talk' && over?.at === s.table.at && !talkOn(g)) dismiss(g, s, over.deal);
    walkOut(g, s, dt);
    if ((s.think -= dt) > 0) return; s.think = 0.4;
    sweep(g, s);
    const talk = talkOn(g), t = s.table, p = g.player;
    if (t) {
      const d = Math.hypot(t.x - p.x, t.z - p.z), gone = !t.outdoors && !g.interiors.active.get(lotOf(t.place))?.floors.has(0);
      // They stay in their seats until nobody is there to see them go.
      if (gone || d > FAR || (talk?.at !== t.at && d > 14)) clear(g, s);
    }
    if (talk && !s.table && Math.hypot(talk.x - p.x, talk.z - p.z) < NEAR && (talk.place < 0 || g.interiors.active.get(lotOf(talk.place))?.floors.has(0))) {
      g.crowd.list = g.crowd.list.filter(a => a.kept !== 'talk' && a.kept !== 'bolt'); arrive(g, s, talk);
    }
    // Whoever works in there has been told to take a walk.
    if (talk && talk.place >= 0) g.crowd.list = g.crowd.list.filter(a => a.place !== talk.place || a.kind !== 'resident');
    // The marker leads to the building first, and then to the table.
    if (talk && s.table && talk.place >= 0 && !talk.met && !g.waypoint && g.interiors.at(p.x, p.z)?.plan.lot.id === lotOf(talk.place)) { if (Math.hypot(s.table.x - p.x, s.table.z - p.z) > 6) { g.waypoint = { x: s.table.x, z: s.table.z, label: 'The table' }; g.hooks.toast(wayIn(talk)); } }
  },
  targets(g, near, out) {
    const t = live(g).table, boss = sitters(g).find(a => a.role === 'boss'); if (!t || !boss || boss.mode !== 'stand' || !talkOn(g)) return;
    const q = beside(t, ...seats(t).you); if (near(q.x, q.z, 2)) out.push({ ...q, y: t.y + 0.6, label: `Sit down with ${boss.person!.first}`, act: () => sit(g, boss) });
  },
  home(g) { const s = live(g); s.up = null; clear(g, s); sweep(g, s, true); s.boss = null; s.leaving = -1; s.shown = null; },
};
