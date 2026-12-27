import { wrapAngle } from '../core/rng';
import { money } from '../core/money';
import type { Door } from '../render/doors';
import { me, type Ride } from '../sim/needs';
import { resale } from '../sim/racing';
import { putAway, withRoom, carName } from '../sim/carstore';
import { closeUnit, guardOf, keeperOf, listingAt, lotStore, openTo, othersAt, refuses, regularsOf, saleOn, takeThing, unitName, unitsOf, winUnit, wonAt, type Thing } from '../sim/storage';
import { lotFrame, lotOf, lotPoint } from '../world/city';
import type { CarKind } from './carPhysics';
import { levelAt, levelY, mainRoom, placeLevel, planOf } from '../world/interior';
import { Auction } from '../ui/auction';
import type { Actor } from './actors';
import type { Play } from './features';
import type { Game } from './game';
import { paid, puff } from './juice';
import { settle } from './missions';

/** Seconds the camera wants to see somebody before it knows, how far it sees and half its cone; and how the guard goes round. */
export const WATCH = { seconds: 1.5, far: 8, cone: 0.42, sweep: 0.7, period: 8, /** Seconds the guard stays on one floor, and their pace. */ floor: 24, pace: 0.85, sight: 7 };
export interface Cam { x: number; y: number; z: number; /** The middle of its sweep. */ yaw: number; level: number }

interface Live { t: number; seen: number; /** Seconds before anybody will act on seeing the player again. */ cool: number; thought: number; guard: Actor | null }
const games = new WeakMap<Game, Live>();
const live = (g: Game) => { let s = games.get(g); if (!s) games.set(g, s = { t: 0, seen: 0, cool: 0, thought: 0, guard: null }); return s; };
export const clockOf = (g: Game) => live(g).t;
export const cameraYaw = (c: Cam, t: number) => c.yaw + Math.sin(((t + c.level * 2.7) / WATCH.period) * Math.PI * 2) * WATCH.sweep;

/** A camera at the far end of every corridor of doors, looking back toward the stairs. */
export function cameras(g: Game): Cam[] {
  const l = lotStore(g.sim); if (!l) return [];
  const f = lotFrame(l);
  return planOf(g.city, l.id).levels.flatMap(level => level.rooms.filter(r => (r.kind === 'storehall' && r.u1 - r.u0 > r.v1 - r.v0) || (r.kind === 'corridor' && level.n < l.floors)).map(r => {
    const [x, z] = f.at(r.u1 - 0.2, (r.v0 + r.v1) / 2), [ax, az] = f.at(r.u0, (r.v0 + r.v1) / 2);
    return { x, z, y: level.y + 2.4, yaw: Math.atan2(-(ax - x), -(az - z)), level: level.n };
  }));
}
/** The unit the player is standing in, or -1. */
export function unitAround(g: Game): number {
  const l = lotStore(g.sim), p = g.player; if (!l) return -1;
  const r = g.roomAt(p.x, p.z, p.y); return r?.building === l.id && r.kind === 'storage' ? r.lot : -1;
}
/** Up to something: at another renter's lock, or inside their unit. */
export function prying(g: Game): boolean {
  const d = g.lockAt; if (d?.o.type === 'rollup' && !openTo(g.sim, d.o.place)) return true;
  const u = unitAround(g); return u >= 0 && !openTo(g.sim, u) && !(saleOn(g.sim) && listingAt(g.sim, u)?.state === 'open');
}
export function onCamera(g: Game): boolean {
  const p = g.player;
  return cameras(g).some(c => {
    const dx = p.x - c.x, dz = p.z - c.z, d = Math.hypot(dx, dz); if (d > WATCH.far || Math.abs(p.y + 1 - c.y) > 2) return false;
    if (Math.abs(wrapAngle(Math.atan2(-dx, -dz) - cameraYaw(c, live(g).t))) > WATCH.cone) return false;
    return d < 0.8 || g.walls.clear(c.x, c.z, p.x, p.z, p.y);
  });
}
function caught(g: Game, why: string) {
  const s = live(g), l = lotStore(g.sim)!; s.cool = 40; s.seen = 0;
  g.sfx('horn', 0.7, g.player); g.hooks.toast(why, 'bad'); g.sim.crime(g.sim.district(l.id), 8); g.sim.bump('alarms');
  if (g.mini) g.endMini('quit'); g.setWanted(1);
}
function watch(g: Game, dt: number) {
  const s = live(g); s.cool = Math.max(0, s.cool - dt);
  if (s.cool || !prying(g)) { s.seen = Math.max(0, s.seen - dt); return; }
  if (onCamera(g)) { if (!s.seen) { g.sfx('tick'); g.hooks.toast('The camera is on you', 'bad'); } if ((s.seen += dt) >= WATCH.seconds) caught(g, 'The camera saw you. Somebody is calling it in'); }
  else s.seen = Math.max(0, s.seen - dt / 2);
}

/** Which floor the guard is on, and how far along it, 0 by the stairs to 1. */
export function rounds(t: number, floors: number) {
  const n = Math.floor(t / WATCH.floor) % floors, span = WATCH.floor / 2, k = (t % WATCH.floor) / span;
  return { n, k: k < 1 ? k : 2 - k, back: k >= 1 };
}
export const loadedFloor = (g: Game, n: number) => { const l = lotStore(g.sim); return !!l && !!g.interiors.active.get(l.id)?.floors.has(n); };

function guardStep(g: Game, dt: number) {
  const s = live(g), l = lotStore(g.sim)!, f = lotFrame(l), { n, k, back } = rounds(s.t, l.floors);
  const hall = planOf(g.city, l.id).levels.find(v => v.n === n)!.rooms.find(r => r.kind === 'corridor')!;
  const u = hall.u0 + 0.6 + (hall.u1 - hall.u0 - 1.2) * (1 - k), [x, z] = f.at(u, (hall.v0 + hall.v1) / 2), y = levelY(n), p = guardOf(g.sim);
  let a = g.crowd.list.find(o => o.person === p);
  if (!loadedFloor(g, n)) { if (a && a.kept === 'storage') g.crowd.list.splice(g.crowd.list.indexOf(a), 1); return; }
  if (!a) { a = settle(g, p, l.id, n, -1, 'guard', { x, z }, y, 0); a.kept = 'storage'; }
  if (a.mode === 'down' || a.mode === 'fight' || a.mode === 'flee') return;
  const [ax, az] = f.at(u + (back ? 1 : -1), (hall.v0 + hall.v1) / 2), yaw = Math.atan2(-(ax - x), -(az - z));
  Object.assign(a, { x, z, y, floor: y, nest: `${l.id}:${n}`, mode: 'stand', yaw, rest: yaw, walk: a.walk + dt * WATCH.pace * 5 });
  const at = g.player, d = Math.hypot(at.x - x, at.z - z);
  if (!s.cool && d < WATCH.sight && Math.abs(at.y - y) < 1.5 && prying(g) && g.walls.clear(x, z, at.x, at.z, y)) caught(g, 'The guard walked in on you');
}
/** The manager is behind the counter by day, and the regulars stand about when there is a sale on. */
function people(g: Game) {
  const l = lotStore(g.sim)!, f = lotFrame(l), sim = g.sim, hour = sim.state.hour;
  const stand = (p: ReturnType<typeof keeperOf>, n: number, role: string, u: number, v: number, toU: number, toV: number, want: boolean) => {
    const a = g.crowd.list.find(o => o.person === p);
    if (!want || !loadedFloor(g, n)) { if (a?.kept === 'storage') g.crowd.list.splice(g.crowd.list.indexOf(a), 1); return; }
    if (a) return;
    const [x, z] = f.at(u, v), [tx, tz] = f.at(toU, toV);
    settle(g, p, l.id, n, -1, role, { x, z }, levelY(n), Math.atan2(-(tx - x), -(tz - z))).kept = 'storage';
  };
  const office = planOf(g.city, l.id).levels[0].rooms.find(r => r.kind === 'storedesk')!;
  stand(keeperOf(sim), 0, 'manager', office.u0 + 1.3, office.v1 - 0.55, office.u0 + 1.3, office.v0, hour >= 7 && hour < 22);
  // They gather in front of the first unit still to be sold.
  const next = saleOn(sim) ? sim.state.x.storage.sale!.units.find(q => q.state === 'open') : undefined;
  if (!next) { for (const i of sim.state.x.storage.regulars) { const a = g.crowd.list.find(o => o.person?.id === i && o.kept === 'storage'); if (a) g.crowd.list.splice(g.crowd.list.indexOf(a), 1); } return; }
  const n = placeLevel(g.city, next.place), spot = frontOf(g, next.place);
  regularsOf(sim).forEach((p, i) => {
    const u = spot.u + (i - 1) * 0.95 + 0.25, v = spot.v + spot.out * (i === 1 ? 0.35 : 0.15);
    stand(p, n, 'bidder', u, v, spot.u, spot.v - spot.out * 2, true);
  });
}
/** Just outside a unit's door, in the lot's u and v, and which way is out. */
export function frontOf(g: Game, place: number) {
  const level = planOf(g.city, lotOf(place)).levels.find(k => k.n === placeLevel(g.city, place))!, r = mainRoom(g.city, place), o = level.openings.find(q => q.type === 'rollup' && q.place === place)!;
  const out = o.v > (r.v0 + r.v1) / 2 ? 1 : -1;
  return { u: o.u, v: o.v + out * 0.75, out };
}

// ---------- the sale ----------
export function startAuction(g: Game, door: Door) {
  const sim = g.sim, place = door.o.place, q = listingAt(sim, place); if (!q || q.state !== 'open' || !saleOn(sim) || g.mini) return;
  const p = g.player; p.yaw = Math.atan2(-(door.x - p.x), -(door.z - p.z)); p.pitch = -0.12;
  g.doors.set(door, true, p); g.sfx('rollup', 1, door); g.unlocked.add(place);
  const game = new Auction(`${unitName(sim, place)} · up for auction`, q.things, Math.floor(sim.state.dirty), n => g.sfx(n === 'bid' ? 'pin' : n === 'gavel' ? 'gavel' : n === 'out' ? 'slip' : 'tick'),
    (dx, dy) => { p.yaw -= dx * 0.002; p.pitch = Math.max(-1, Math.min(1, p.pitch - dy * 0.002)); });
  g.startMini(game, o => {
    g.unlocked.delete(place);
    const r = game.rules;
    // A bid is binding: walking away while high still buys it.
    if (o === 'won' || (o === 'quit' && r.leader === -1)) {
      const a = winUnit(sim, place, r.price); g.say(a);
      if (a.ok) { paid(g, r.price); puff(g, { x: door.x, y: door.y + 1.6, z: door.z }, 'shine'); g.hooks.save(); return; }
      q.state = 'passed';
    } else { q.state = r.leader >= 0 ? 'sold' : 'passed'; if (r.leader >= 0) g.hooks.toast(`${r.bidders[r.leader].name} takes it for ${money(r.price)}`, 'info'); }
    g.doors.set(door, false); g.hooks.save();
  });
}

// ---------- what is inside ----------
/** The units with something to see on a floor: won, broken into, or on the block with the door up. */
export interface Pile { place: number; level: number; things: Thing[]; mine: boolean; take: boolean }
export function piles(g: Game): Pile[] {
  const sim = g.sim;
  return unitsOf(sim).filter(u => loadedFloor(g, u.level)).flatMap((u): Pile[] => {
    const w = wonAt(sim, u.place); if (w) return [{ place: u.place, level: u.level, things: w.things, mine: true, take: true }];
    if (sim.state.x.storage.rented[u.place]) return [];
    const q = listingAt(sim, u.place);
    if (q?.state === 'open' && saleOn(sim)) return g.unlocked.has(u.place) ? [{ place: u.place, level: u.level, things: q.things, mine: false, take: false }] : [];
    return g.unlocked.has(u.place) ? [{ place: u.place, level: u.level, things: othersAt(sim, u.place), mine: false, take: true }] : [];
  });
}
/** Where each thing in a unit stands, in the lot's u and v: two abreast from the back wall forward, and then on top. */
export function spotOf(g: Game, place: number, i: number) {
  const r = mainRoom(g.city, place), o = frontOf(g, place), k = i % 6, W = r.u1 - r.u0, D = r.v1 - r.v0;
  const deep = 0.5 + Math.floor(k / 2) * Math.min(0.85, (D - 0.9) / 2);
  return { u: r.u0 + W * (k % 2 ? 0.72 : 0.28), v: o.out > 0 ? r.v0 + deep : r.v1 - deep, y: levelY(placeLevel(g.city, place)) + Math.floor(i / 6) * 0.7 };
}
function car(g: Game, pile: Thing[], i: number, taken: Thing[] | undefined, sell: boolean) {
  const sim = g.sim, t = pile[i], c = t.car!, what = carName(c);
  const done = (text: string) => { pile.splice(i, 1); taken?.push(t); g.sfx('cash'); g.hooks.toast(text, 'good'); g.hooks.save(); };
  const ride = { ...c, x: 0, z: 0, yaw: 0 } as Ride & { kind: CarKind }, to = withRoom(sim)[0];
  if (!sell && to) { const r = putAway(sim, to.place, ride); if (r.ok) return done(`${r.text} It was wheeled round the back way`); return g.say(r); }
  const spot = !sell && !me(sim).ride ? g.traffic.kerb(c.kind) : undefined;
  if (spot) {
    const n = g.traffic.bring(ride, spot); g.lastCar = n; me(sim).ride = { ...c, x: n.x, z: n.z, yaw: n.yaw }; g.waypoint = { x: n.x, z: n.z, label: `Your ${what}` };
    return done(`Your ${what} is at the kerb down the street`);
  }
  const got = Math.round(resale(ride) * 0.85); sim.state.dirty += got; sim.bump('earned', got); done(`A man with a trailer pays ${money(got)} for the ${what}`);
}

function step(g: Game, dt: number) {
  const s = live(g), l = lotStore(g.sim); if (!l) return;
  s.t += dt;
  if (!g.interiors.active.has(l.id)) return;
  watch(g, dt); guardStep(g, dt);
  if ((s.thought -= dt) <= 0) { s.thought = 0.5; people(g); }
}

export const storagePlay: Play = {
  step,
  targets(g, near, out) {
    const sim = g.sim, p = g.player, l = lotStore(sim); if (!l || !g.interiors.active.has(l.id)) return;
    const f = lotFrame(l), n = levelAt(p.y);
    for (const q of piles(g)) {
      if (!q.take || q.level !== n) continue;
      const w = wonAt(sim, q.place);
      q.things.forEach((t, i) => {
        const at = spotOf(g, q.place, i), [x, z] = f.at(at.u, at.v); if (!near(x, z, 1.7)) return;
        if (t.car) { out.push({ x, y: at.y + 0.6, z, label: `Get the ${carName(t.car)} out`, act: () => car(g, q.things, i, w?.taken, false), alt: { label: 'Sell it where it stands', act: () => car(g, q.things, i, w?.taken, true) } }); return; }
        out.push({ x, y: at.y + (t.cash ? 1.2 : 0.5), z, label: t.cash ? 'Knock on the loose panel' : `Take ${t.name.toLowerCase()}`, act: () => {
          const why = refuses(sim, t); if (why) { g.sfx('deny'); g.hooks.toast(why, 'bad'); return; }
          const ahead = g.ahead(0.7), r = takeThing(sim, q.things, i, ahead, w?.taken); g.settle(ahead.x, ahead.z); g.say(r);
          if (!r.ok) return;
          if (t.cash) { paid(g, t.cash, { x, y: at.y + 1.2, z }); puff(g, { x, y: at.y + 1.2, z }, 'paper'); } else puff(g, { x, y: at.y + 0.4, z }, 'dust', levelY(n));
          if (!q.mine) { sim.bump('burglaries'); g.commit(5); }
        } });
      });
      if (w) { const o = frontOf(g, q.place), [x, z] = f.at(o.u + 0.75, o.v - o.out * 0.55); if (near(x, z, 1.4)) out.push({ x, y: levelY(n) + 1.2, z, label: w.things.length ? 'Done here: leave the rest' : 'Done here', act: () => { closeUnit(sim, w); g.sfx('shut'); g.hooks.toast('You pull the door down and hand back the unit', 'info'); const d = [...g.doors.all.values()].find(d => d.o.type === 'rollup' && d.o.place === q.place); if (d) g.doors.set(d, false); g.hooks.save(); } }); }
    }
  },
  markers(g) {
    const l = lotStore(g.sim); if (!l) return [];
    const x = g.sim.state.x.storage;
    if (!x.won.length && !saleOn(g.sim)) return [];
    const at = lotPoint(l, -0.6); return [{ x: at.x, y: 3, z: at.z, kind: 'meet' }];
  },
};
