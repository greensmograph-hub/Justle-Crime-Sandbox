import { FLASH, frisk } from '../sim/flash';
import { moveIn } from '../sim/detective';
import { dist2 } from '../core/rng';
import { officeOf } from '../sim/council';
import { ELECTION, canAct, cityHall, findDirt, homeOf, nameOf, postersLeft, putPoster, rallyAt, rallyOn, running, shakeHand, standOf, wards } from '../sim/politics';
import { officerOf, rankName, streetPosts } from '../sim/precinct';
import type { Sim } from '../sim/sim';
import { CURB, core, lotFrame, lotOf, outwardYaw, type City, type Lot } from '../world/city';
import { mainRoom, placeLevel, placeY, planOf } from '../world/interior';
import type { Actor } from './actors';
import { JOBS, within } from '../sim/schedule';
import type { Play } from './features';
import type { Game } from './game';
import { spotsIn } from './missions';
import { goHome, unseen } from './schedule';

/** Who somebody in ward politics is: the detective of a district, a candidate or seat holder by number, or the clerk at City Hall. */
export interface Post { kind: 'sergeant' | 'candidate' | 'clerk' | 'crowd'; district: number; i: number }
/** Hours a detective is on the corner, candidates are out, and the clerk is at City Hall. */
/** Where the clerk stands in City Hall, behind the counter in the entrance hall, in the lot's u and v. */
export const CLERK = { u: 6, v: 4.45 };
/** How close the player is before anybody is put there, how many come to a rally, and how long somebody who was hurt stays away. */
const NEAR = 58, CROWD = 10, AWAY = 24, /** Metres at which a detective on a stakeout stops the player. */ STOP = 5;

interface Spot { key: string; post: Post; x: number; z: number; yaw: number; y: number | null; nest: string; /** The office they are in, when they are indoors. */ office?: number }
interface Live { people: Map<string, Actor>; gone: Map<string, number>; clock: number; /** Homes of opponents in the ward the player is in. */ homes: { i: number; place: number }[] }
const games = new WeakMap<Game, Live>(), posts = new WeakMap<Actor, Post>();
const liveOf = (g: Game) => { let s = games.get(g); if (!s) games.set(g, s = { people: new Map(), gone: new Map(), clock: 0, homes: [] }); return s; };
export const postOf = (a: Actor) => posts.get(a);

/** Beside a shop's window, clear of its door and of whoever guards it. */
export function standAt(l: Lot, side = 1): { x: number; z: number } { const f = lotFrame(l), [x, z] = f.at(side > 0 ? f.w - 0.8 : 0.8, -0.75); return { x, z }; }
/** Everybody who should be somewhere right now, near a point. */
export function spots(sim: Sim, x: number, z: number, loaded: (lot: number, n: number) => boolean): Spot[] {
  const out: Spot[] = [], h = sim.state.hour, all = wards(sim), up = running(sim);
  const add = (l: Lot, key: string, post: Post) => { const q = standAt(l); if (dist2(q.x, q.z, x, z) < NEAR * NEAR) out.push({ key, post, ...q, yaw: outwardYaw(l), y: null, nest: '' }); };
  const indoors = (place: number, key: string, post: Post) => {
    const lot = lotOf(place), n = placeLevel(sim.city, place), l = sim.city.lots[lot], r = mainRoom(sim.city, place), [px, pz] = lotFrame(l).at((r.u0 + r.u1) / 2, (r.v0 + r.v1) / 2);
    if (loaded(lot, n) && dist2(px, pz, x, z) < NEAR * NEAR) out.push({ key, post, x: px, z: pz, yaw: outwardYaw(l), y: placeY(sim.city, place), nest: `${lot}:${n}`, office: place });
  };
  all.forEach((w, d) => {
    // One who is watching the player stands outside that place, at any hour, and not on their usual corner.
    const watch = moveIn(sim, d);
    if (watch) add(sim.city.lots[lotOf(watch.lot)], `w${d}`, { kind: 'sergeant', district: d, i: 0 });
    else if (within(h, JOBS.sergeant)) add(streetPosts(sim, d)[0], `s${d}`, { kind: 'sergeant', district: d, i: 0 });
    const rally = rallyOn(sim, d), stage = rallyAt(sim, d);
    if (within(h, JOBS.candidate)) w.field.forEach((_, i) => {
      if (!up && i) return;
      // Whoever holds the seat is in their office, except while their rally is on. Challengers are out in the street.
      const office = officeOf(sim, d); if (!i && office >= 0 && !(rally && w.back === 0)) { indoors(office, `c${d}:0`, { kind: 'candidate', district: d, i: 0 }); return; }
      add(rally && i === w.back ? stage : standOf(sim, d, i), `c${d}:${i}`, { kind: 'candidate', district: d, i });
    });
    if (!rally) return;
    const f = lotFrame(stage), mid = f.w - 0.8;
    // Two loose rows on the pavement, all facing the candidate.
    for (let i = 0; i < CROWD; i++) {
      const [px, pz] = f.at(mid - 1.5 - (i % 5) * 0.75 - (i > 4 ? 0.35 : 0), -0.8 - (i > 4 ? 0.85 : 0)), [cx, cz] = f.at(mid, -0.75); if (dist2(px, pz, x, z) < NEAR * NEAR) out.push({ key: `r${d}:${i}`, post: { kind: 'crowd', district: d, i }, x: px, z: pz, yaw: Math.atan2(-(cx - px), -(cz - pz)), y: null, nest: '' });
    }
  });
  const hall = cityHall(sim); if (hall && loaded(hall.id, 0) && within(h, JOBS.clerk)) { const f = lotFrame(hall), [px, pz] = hall.mark === 'cityhall' ? f.at(CLERK.u, CLERK.v) : hall.mark ? f.at(4.6, 4.4) : f.at(f.w / 2 + 2, 5); out.push({ key: 'hall', post: { kind: 'clerk', district: -1, i: 0 }, x: px, z: pz, yaw: outwardYaw(hall), y: CURB, nest: `${hall.id}:0` }); }
  return out;
}
/** Identity of whoever holds a spot, so that a new candidate never inherits the last one's body. */
const idOf = (sim: Sim, p: Post) => (p.kind === 'candidate' ? wards(sim)[p.district].field[p.i]?.look ?? -1 : p.kind === 'sergeant' ? officerOf(sim, p.district).look : p.kind === 'clerk' ? 4711 : (Math.imul(p.district * 31 + p.i + sim.state.day * 7, 2654435) >>> 4) % 1e6);
function fill(g: Game, s: Live) {
  const { sim, player: p } = g, now = sim.now(), want = new Map(spots(sim, p.x, p.z, (id, n) => !!g.interiors.active.get(id)?.floors.has(n)).map(q => [q.key, q])), here = new Set(g.crowd.list), out = new Set<Actor>();
  for (const [k, a] of s.people) {
    if (a.mode === 'down') { s.gone.set(k, now + AWAY); s.people.delete(k); continue; }
    if (!here.has(a)) { s.people.delete(k); continue; }
    const q = want.get(k), d2 = dist2(a.x, a.z, p.x, p.z), same = q && idOf(sim, q.post) === a.look;
    if (same && a.mode === 'stand' && (q.office === undefined ? dist2(a.x, a.z, q.x, q.z) < 4 : a.nest === q.nest)) continue;
    // Off duty, or shaken off their spot: they go once nobody is looking closely.
    if (q ? d2 > 20 ** 2 : unseen(g, a) || (a.lot >= 0 && goHome(g, a))) { s.people.delete(k); out.add(a); }
  }
  if (out.size) g.crowd.list = g.crowd.list.filter(a => !out.has(a));
  for (const [k, q] of want) {
    if (s.people.has(k) || (s.gone.get(k) ?? 0) > now) continue; s.gone.delete(k); const { post } = q, look = idOf(sim, post);
    if (q.office !== undefined) indoorSpot(g, q);
    const a = g.crowd.make(post.kind === 'sergeant' ? 'cop' : q.nest ? 'resident' : 'civ', q.x, q.z, null); Object.assign(a, { look, yaw: q.yaw, rest: q.yaw }); posts.set(a, post); s.people.set(k, a);
    if (q.y !== null) { Object.assign(a, { y: q.y, floor: q.y, nest: q.nest }); g.walls.resolve(a, 0.35, q.y); }
    if (post.kind === 'sergeant') { const o = officerOf(sim, post.district); a.role = 'sergeant'; a.title = rankName(o); a.first = o.first; }
    else if (post.kind === 'candidate') { const w = wards(sim)[post.district].field[post.i]; a.role = 'politician'; a.title = nameOf(w); a.first = w.first; }
    else if (post.kind === 'clerk') { a.role = 'politician'; a.title = 'the council clerk'; }
    else { a.role = 'guest'; a.title = 'a voter'; let met = false; a.use = () => { if (met) { g.hooks.toast('You have met'); return; } const r = shakeHand(sim, post.district); met = r.ok; g.say(r); }; }
  }
}

/** Walking past a detective who is watching the player gets their pockets turned out. */
function streetStop(g: Game, s: Live) {
  const { sim, player: p } = g, m = sim.state.x.detective.move, a = m && s.people.get(`w${m.district}`);
  if (!a || g.driving || g.riding || g.drone.on || g.wanted || dist2(a.x, a.z, p.x, p.z) > STOP * STOP || Math.abs(a.y - p.y) > 1.5 || sim.now() < sim.state.x.flash.stopped + FLASH.rest) return;
  sim.state.x.flash.stopped = sim.now(); a.greet = 2.5; g.hooks.toast(frisk(sim, m!.district), 'bad');
}
/** A clear bit of floor in the middle of an office, facing the door somebody would come in by. */
function indoorSpot(g: Game, q: Spot) {
  const place = q.office!, l = g.city.lots[lotOf(place)], n = placeLevel(g.city, place), at = spotsIn(g, l, mainRoom(g.city, place), q.y!, 1)[0], o = planOf(g.city, l.id).levels.find(k => k.n === n)!.openings.find(v => v.type === 'unit' && v.place === place);
  if (at) { q.x = at.x; q.z = at.z; }
  if (o) { const [dx, dz] = lotFrame(l).at(o.u, o.v); q.yaw = Math.atan2(-(dx - q.x), -(dz - q.z)); }
}
// ---------- posters ----------
/** A poster hangs beside the street door, facing the pavement. */
export const POSTER = { w: 0.62, h: 0.86, y: 1.15 };
export const posterable = (l: Lot) => !l.mark && !l.slant && lotFrame(l).w > 5;
export function posterAt(l: Lot) { const f = lotFrame(l), u = core(l) + 2.42, [x, z] = f.at(u, -0.05); return { x, z, u }; }
const walls = new WeakMap<City, { lot: Lot; district: number; x: number; z: number }[]>();
const wallsOf = (c: City) => { let w = walls.get(c); if (!w) walls.set(c, w = c.lots.filter(posterable).map(lot => ({ lot, district: c.corners[lot.corner].district, ...posterAt(lot) }))); return w; };

/** Politics in the street: detectives, candidates, rallies, posters and the clerk at City Hall. */
export const politicsPlay: Play = {
  step(g, dt) {
    const s = liveOf(g), { sim } = g; if ((s.clock -= dt) > 0) return; s.clock = 0.5; fill(g, s); streetStop(g, s);
    const d = g.corner().district, w = wards(sim)[d]; s.homes = running(sim) && w.back >= 0 ? w.field.flatMap((q, i) => { const place = i === w.back || w.dirt === i ? -1 : homeOf(sim, d, q); return place < 0 ? [] : [{ i, place }]; }) : [];
  },
  targets(g, near, out) {
    const { sim, city, player: p } = g, d = g.corner().district;
    if (canAct(sim) && p.y < 1) for (const q of wallsOf(city)) if (near(q.x, q.z, 2) && postersLeft(sim, q.district) > 0 && !wards(sim)[q.district].posters.includes(q.lot.id)) out.push({ x: q.x, y: CURB + POSTER.y + POSTER.h / 2, z: q.z, label: `Put up a poster · ${postersLeft(sim, q.district)} left today`, act: () => { if (g.say(putPoster(sim, q.district, q.lot.id))) g.sfx('tick'); } });
    for (const h of liveOf(g).homes) {
      const l = city.lots[h.place % 1000], r = mainRoom(city, h.place), [x, z] = lotFrame(l).at((r.u0 + r.u1) / 2, (r.v0 + r.v1) / 2), y = placeY(city, h.place);
      if (Math.abs(p.y - y) < 1.5 && near(x, z, 2.4) && g.roomAt(p.x, p.z, p.y)?.lot === h.place) out.push({ x, y: y + 0.9, z, reach: 3, label: `Go through ${wards(sim)[d].field[h.i].first}'s papers`, act: () => { g.say(findDirt(sim, d, h.i)); } });
    }
  },
  home(g) { const s = liveOf(g); s.people.clear(); s.clock = 0; },
};
/** Whether tonight, in this ward, a stage stands ready. */
export const stageUp = (sim: Sim, d: number) => { const w = wards(sim)[d]; return w.back >= 0 && w.rally === sim.state.day && sim.state.hour < ELECTION.rally + 1; };
/** What the ward is up to, for the picture: whose face goes on the posters. */
export const faceOf = (sim: Sim, d: number) => { const w = wards(sim)[d]; return w.back >= 0 ? w.field[w.back] : null; };
