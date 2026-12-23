import { SPECS } from './carPhysics';
import { dist2 } from '../core/rng';
import { GANGS, ITEMS, type Gang } from '../sim/data';
import { supply } from '../sim/hotels';
import { BIG, guardEnd, type Big } from '../sim/missions';
import { partyOn, type Party } from '../sim/parties';
import { atPeace, outfitOf } from '../sim/rivals';
import type { Person, Sim } from '../sim/sim';
import { hotelsOf, serviceRoom } from '../world/hotels';
import { lotFrame, lotOf, lotPoint, shopDepth, shopFrom, shopSpan, type Lot } from '../world/city';
import { hits, clearance, mainRoom, placeLevel, placeY, planOf, type Rect } from '../world/interior';
import type { Actor } from './actors';
import type { Play } from './features';
import type { Game } from './game';

/** Most people on one floor, matching test/budget.test.ts. */
const FULL = 16, CREW = 3, LOST = 75;
interface Street { clock: number; /** The party that is set out, its people and where it is. */ party: Party | null; place: number; people: Actor[]; desks: Map<number, Actor>; /** The fight outside a guarded shop. */ siege: { job: Big; crew: Actor[] } | null }
const streets = new WeakMap<Game, Street>();
const of = (g: Game) => { let s = streets.get(g); if (!s) streets.set(g, (s = { clock: 0, party: null, place: -1, people: [], desks: new Map(), siege: null })); return s; };

const loaded = (g: Game, lot: number, n: number) => !!g.interiors.active.get(lot)?.floors.has(n);
/** Clear spots to stand in part of a room, spread out and never inside anything. */
export function spotsIn(g: Game, l: Lot, r: Rect, y: number, want: number) {
  const f = lotFrame(l), out: { x: number; z: number }[] = [], free: { x: number; z: number }[] = [];
  for (let v = r.v0 + 0.6; v < r.v1 - 0.4; v += 0.45) for (let u = r.u0 + 0.6; u < r.u1 - 0.4; u += 0.45) { const [x, z] = f.at(u, v), q = { x, z }; if (!planOf(g.city, l.id).levels.some(k => Math.abs(k.y - y) < 0.1 && k.openings.some(o => o.type && hits(clearance(o), { u0: u - 0.2, u1: u + 0.2, v0: v - 0.2, v1: v + 0.2 }))) && !g.walls.resolve(q, 0.32, y)) free.push({ x, z }); }
  const [mx, mz] = f.at((r.u0 + r.u1) / 2, (r.v0 + r.v1) / 2); free.sort((a, b) => dist2(a.x, a.z, mx, mz) - dist2(b.x, b.z, mx, mz));
  for (const gap of [1.5, 1, 0.7]) for (const q of free) if (out.length < want && out.every(o => dist2(o.x, o.z, q.x, q.z) > gap * gap)) out.push(q);
  return out;
}
/** Puts somebody the simulation knows on a floor. If they were walking about somewhere else, they stop doing that. */
export function settle(g: Game, p: Person, lot: number, n: number, place: number, role: string, q: { x: number; z: number }, y: number, yaw: number) {
  g.crowd.list = g.crowd.list.filter(a => a.person !== p || a.kind === 'clerk'); const a = g.crowd.make('resident', q.x, q.z, p, lot);
  return Object.assign(a, { y, floor: y, nest: `${lot}:${n}`, role, yaw, rest: yaw, place });
}
const seen = (g: Game, a: Actor) => { const p = g.player; return Math.abs(a.y - p.y) < 2 && dist2(a.x, a.z, p.x, p.z) < 196 && g.walls.clear(p.x, p.z, a.x, a.z, a.y); };

function partyStep(g: Game, s: Street) {
  const m = g.sim.state.x.missions, p = m.party, on = p && p.going && partyOn(g.sim) ? p : null;
  if (s.party && s.party !== on) {
    // Everybody goes home, but not in front of the player.
    s.people = s.people.filter(a => g.crowd.list.includes(a)); const stay = s.people.filter(a => seen(g, a)); g.crowd.list = g.crowd.list.filter(a => !s.people.includes(a) || stay.includes(a)); s.people = stay;
    if (!stay.length) { if (!loaded(g, lotOf(s.place), placeLevel(g.city, s.place))) g.unlocked.delete(s.place); s.party = null; }
    return;
  }
  if (!on) return; const lot = lotOf(on.place), l = g.city.lots[lot], n = placeLevel(g.city, on.place), shop = on.place < 1000 && !!l.biz;
  if (!shop) g.unlocked.add(on.place);
  if (!s.party) { s.party = on; s.place = on.place; s.people = []; }
  if (!loaded(g, lot, n)) { s.people = []; return; } if (s.people.some(a => g.crowd.list.includes(a))) return;
  const [a, b] = shopSpan(l), room: Rect = shop ? { u0: a, u1: b, v0: shopFrom(l) + 0.6, v1: shopFrom(l) + shopDepth(l) - 2.4 } : mainRoom(g.city, on.place), y = placeY(g.city, on.place), who = [...(shop ? [] : [on.host]), ...on.guests].map(i => g.sim.state.people[i]).filter(q => !q.crew);
  const nest = `${lot}:${n}`, space = FULL - g.crowd.list.filter(o => o.nest === nest && !who.includes(o.person!)).length, spots = spotsIn(g, l, room, y, Math.min(who.length, space)), cx = spots.reduce((t, q) => t + q.x, 0) / spots.length, cz = spots.reduce((t, q) => t + q.z, 0) / spots.length;
  s.people = spots.map((q, i) => settle(g, who[i], lot, n, on.place, who[i].id === on.host ? 'host' : 'guest', q, y, Math.atan2(-(cx - q.x), -(cz - q.z)) + (dist2(cx, cz, q.x, q.z) < 0.2 ? i : 0)));
}
/** The manager is in the lobby, at the desk if there is one. */
function deskStep(g: Game, s: Street) {
  for (const h of g.sim.state.x.missions.hotels) {
    if (!loaded(g, h.lot, 0)) { s.desks.delete(h.lot); continue; }
    const p = g.sim.state.people[h.who], old = s.desks.get(h.lot); if (old && old.person === p && g.crowd.list.includes(old)) continue; if (old && !g.crowd.list.includes(old) && p === old.person) continue; // hurt or run off: back next time the lobby loads
    const l = g.city.lots[h.lot], y = placeY(g.city, h.lot), room = planOf(g.city, h.lot).levels.find(k => k.n === 0)!.rooms.find(r => r.kind === 'lobby')!, clerk = g.crowd.list.find(a => a.nest === `${h.lot}:0` && a.role === 'staff' && g.interiors.room(h.lot, a.x, a.y, a.z)?.room.kind === 'lobby');
    if (clerk) { g.crowd.list = g.crowd.list.filter(a => a.person !== p || a === clerk); clerk.person = p; clerk.look = p.look; clerk.role = 'manager'; s.desks.set(h.lot, clerk); continue; }
    const q = spotsIn(g, l, room, y, 1)[0]; if (!q) continue; const o = lotPoint(l, 0); s.desks.set(h.lot, settle(g, p, h.lot, 0, -1, 'manager', q, y, Math.atan2(-(o.x - q.x), -(o.z - q.z))));
  }
}
/** The gang with the most against the player, out of those still around and not bound by a treaty. */
function attackers(sim: Sim): Gang { const anger = sim.state.hostility, list = GANGS.filter(k => !outfitOf(sim, k).gone && !atPeace(sim, k)); return (list.length ? list : [...GANGS]).reduce((a, b) => (anger[b] > anger[a] ? b : a)); }
/** Somebody comes for the shop the player promised to look after. */
function siegeStep(g: Game, s: Street) {
  const { sim } = g, p = g.player;
  if (s.siege) {
    const { job, crew } = s.siege, q = lotPoint(g.city.lots[sim.state.people[job.giver].lot], -1), gone = !sim.state.x.missions.jobs.includes(job);
    const won = crew.every(a => a.mode === 'down' || !g.crowd.list.includes(a)), lost = dist2(p.x, p.z, q.x, q.z) > LOST * LOST; if (!gone && !won && !lost) { job.due = Math.max(job.due, sim.now() - BIG.siege + 1); return; } // it isn't over while the player is still standing there
    s.siege = null; for (const a of crew) if (a.mode !== 'down') { a.raider = false; a.mode = 'flee'; a.hold = 20; } if (!gone) guardEnd(sim, job, !lost); return;
  }
  if (sim.state.raid?.active || g.driving) return; const now = sim.now();
  for (const job of sim.state.x.missions.jobs) {
    if (job.kind !== 'guard' || job.ready || now < job.due || now >= job.due + BIG.siege) continue; const lot = sim.state.people[job.giver].lot, q = lotPoint(g.city.lots[lotOf(lot)], -1); if (dist2(p.x, p.z, q.x, q.z) > BIG.near ** 2) continue;
    const from = g.crowd.streetPoint(q.x, q.z, 18), gang = attackers(sim), crew: Actor[] = [];
    for (let i = 0; i < CREW; i++) { const at = { x: from.x + (i % 2) * 0.9, z: from.z + Math.floor(i / 2) * 0.9 }; g.walls.resolve(at, 0.4, 0); crew.push(g.crowd.goon(at.x, at.z, gang, lot, true)); }
    s.siege = { job, crew }; g.hooks.toast('Here they come', 'bad'); return;
  }
}
/** Just inside the service door, where deliveries are handed over. */
export function servicePoint(g: Game, lot: number) {
  const l = g.city.lots[lot], r = serviceRoom(g.city, lot), door = planOf(g.city, lot).levels.find(k => k.n === 0)!.openings.find(o => o.type === 'staff' && hits(clearance(o, 0.3), r)), [x, z] = lotFrame(l).at(door?.u ?? (r.u0 + r.u1) / 2, Math.min(r.v1 - 0.4, r.v0 + 1.5));
  return { x, y: placeY(g.city, lot) + 1.1, z };
}

/** Bigger jobs, evenings out and hotels at street level. */
export const missionsPlay: Play = {
  step(g, dt) { const s = of(g); if ((s.clock += dt) < 0.4) return; s.clock = 0; partyStep(g, s); deskStep(g, s); siegeStep(g, s); },
  targets(g, near, out) {
    for (const h of hotelsOf(g.city)) {
      if (!loaded(g, h.lot, 0) || Math.abs(g.player.y - placeY(g.city, h.lot)) > 1.5) continue; const q = servicePoint(g, h.lot), desk = g.sim.state.x.missions.hotels.find(d => d.lot === h.lot), d = desk?.deal; if (!d || !near(q.x, q.z, 2.6)) continue;
      const left = d.n - d.got; out.push({ ...q, reach: 2.8, label: left < 1 ? 'Service door · Order filled' : `Hand over ${ITEMS[d.item].name.toLowerCase()} · ${left} to go`, act: () => { if (g.say(supply(g.sim, desk!))) g.sfx('cash'); } });
    }
  },
  home(g) { const s = of(g); if (!s.siege) return; const { job } = s.siege; s.siege = null; if (g.sim.state.x.missions.jobs.includes(job)) guardEnd(g.sim, job, false); },
};
/** The car the player left in front of a shop, if it is one that could be handed over. */
export function carOutside(g: Game, lot: number) { const c = g.lastCar, q = lotPoint(g.city.lots[lotOf(lot)], 0); return c && !c.bought && !SPECS[c.kind].bike && !g.driving && dist2(c.x, c.z, q.x, q.z) < 18 * 18 ? c : null; }
export function takeCar(g: Game) { const c = g.lastCar; if (!c) return; g.traffic.cars.splice(g.traffic.cars.indexOf(c), 1); g.lastCar = null; g.sim.state.trunk = []; }
