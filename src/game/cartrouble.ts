/** Cars that are trouble, in the street: police bait, a gang boss's car, and two people who want the player's own. Rules are in src/sim/cartrouble.ts. */
import { behindDoor } from './exporter';
import { dist2 } from '../core/rng';
import { inSlot } from '../sim/arms';
import { TROUBLE, bossComes, bossRepaid, bossRobbed, jackOdds, of } from '../sim/cartrouble';
import { fills, spotsFor } from '../sim/exporter';
import { PAINTS, carShow } from '../sim/tune';
import { isDoor, swing } from './carDoors';
import type { Actor } from './actors';
import { SPECS, type CarKind } from './carPhysics';
import { leaveCar } from './drive';
import { nameOf, place } from './exporter';
import type { Play } from './features';
import type { Game } from './game';
import type { Car } from './traffic';

type Point = { x: number; z: number };
/** What the player can do about them once they are at the window. `floor` is the odds the wheels beat the bat, `gun` the odds the sight of one is enough. */
export const JACK = { floor: 0.55, gun: 0.8, pay: 150, /** Health lost to the first swing, and to being hauled out. */ first: 8, haul: 12, /** Meters from the car at which it is given up, and seconds before they give it up. */ left: 30, tire: 45 };
export type Answer = 'fight' | 'gun' | 'floor' | 'pay' | 'give';
/** Seconds the van takes to pull up. */
const PULL = 1.1;
interface Live { /** Seconds until a bait car dies under the player. */ stall: { c: Car; t: number } | null; /** People walking up to the player's car, and whether they have got there and said so. */ jack: { a: Actor[]; c: Car; t: number; asked?: boolean } | null; /** The player has climbed out to fight for it. */ brawl: { a: Actor[]; c: Car; t: number } | null; /** The surveillance van pulling up behind a bait car. */ van: { v: Car; from: Point; to: Point; t: number } | null; /** The player's car being driven off. */ off: { c: Car; t: number } | null; still: number; look: number; t: number; watch: Actor | null }
const games = new WeakMap<Game, Live>();
const live = (g: Game) => { let s = games.get(g); if (!s) games.set(g, (s = { stall: null, jack: null, brawl: null, van: null, off: null, still: 0, look: 2, t: 0, watch: null })); return s; };
const far = (g: Game, q: { x: number; z: number }, d: number) => dist2(q.x, q.z, g.player.x, g.player.z) > d * d;
const WHITE = Math.max(0, PAINTS.findIndex(p => /white/i.test(p.name)));

/** The player has just taken this one. */
export function onTrouble(g: Game, c: Car) {
  if (c.mark?.bait) live(g).stall = { c, t: c.mark.sprung ? 0.3 : 4 };
  if (c.mark?.gang) { bossRobbed(g.sim); g.hooks.toast(`This is the car of whoever runs the ${g.sim.factionName(c.mark.gang)}. Put it back where it stood within ${TROUBLE.come} hours, or they come for it`, 'bad'); }
}
/** What a careful look tells about a car, before anybody touches it. */
export function signs(g: Game, c: Car): { text: string; tone: 'info' | 'good' | 'bad' } {
  if (c.mark?.watch) return { text: 'Two people sit in the front with cameras and cold coffee', tone: 'bad' };
  if (c.mark?.bait) return { text: 'Not locked, fob in plain sight, not a crumb on the seats. A white van stands by with its engine running. Too good to be true', tone: 'bad' };
  if (c.mark?.gang) return { text: `Tinted, polished, and ${g.sim.factionName(c.mark.gang)} colors hang from the mirror. Everybody knows whose this is`, tone: 'bad' };
  if (fills(g.sim, c.kind, c.mark)) return { text: `The ${nameOf(c)} on the list. ${c.damage > 0.02 ? 'A few marks on it' : 'Not a scratch on it'}`, tone: 'good' };
  return { text: 'Locked, a parking ticket on the glass, crumbs on the seat. Just somebody\'s car', tone: 'info' };
}
const LOOK: CarKind[] = ['coupe', 'offroad', 'limo', 'sportbike', 'vintage', 'steambike', 'gt', 'luxsuv', 'wedge', 'executive'];
/** Whether the front of this car has a job of its own to do, so that standing there offers that and not the door. */
export const nose = (c: Car) => (c.bought || c.sale || c.unit !== undefined || c.mode !== 'parked' ? false : c.hot ? c.mark?.tracker !== 'dead' && c.mark?.tracker !== 'none' : !c.stolen && (LOOK.includes(c.kind) || (!!c.mark && !c.mark.sprung)));

function spring(g: Game, c: Car) {
  c.mark!.sprung = true; c.hot = undefined; c.stolen = false; if (g.lastCar === c) g.lastCar = null; of(g.sim).bait = null; g.sim.bump('baited');
  g.sfx('alert'); g.hooks.toast('The engine cuts out. It was a police bait car. Get out and run', 'bad'); g.setWanted(2);
  pullUp(g, c);
}
/** The van the police were watching from comes up behind wherever the bait car died. */
function pullUp(g: Game, c: Car) {
  const v = g.traffic.cars.find(o => o.mark?.watch); if (!v) return;
  const sn = Math.sin(c.yaw), cs = Math.cos(c.yaw), at = (back: number, side: number) => ({ x: c.x + sn * back + cs * side, z: c.z + cs * back - sn * side });
  const open = (q: Point) => g.walls.clear(c.x, c.z, q.x, q.z, 0.5) && !g.walls.resolve({ ...q }, 1.2, 0.15);
  // Behind first, then ahead or alongside, for a car that stopped with its tail to a wall.
  const to = [[8, 0], [10, 0], [7, -2.5], [7, 2.5], [12, 0], [-9, 0], [0, -4], [0, 4]].map(([b, s]) => at(b, s)).find(open);
  if (!to) return jumpOut(g, v);
  const far = { x: to.x + sn * 14, z: to.z + cs * 14 }, from = g.walls.clear(to.x, to.z, far.x, far.z, 0.5) ? far : to;
  Object.assign(v, { x: from.x, z: from.z, y: c.y, yaw: c.yaw, mode: 'parked', path: undefined, speed: 0, vx: 0, vz: 0, spin: 0, steer: 0 });
  live(g).van = { v, from, to, t: 0 }; g.sfx('horn', 0.6, to);
}
/** Plain clothes, badges on cords, and already running. */
function jumpOut(g: Game, v: Car) {
  swing(v, isDoor, true); g.sfx('door', 1, v); g.sfx('siren'); g.body.kick(0.05);
  const w = SPECS[v.kind].wide / 2 + 0.7;
  for (const side of [-1, 1]) {
    const q = { x: v.x + Math.cos(v.yaw) * w * side, z: v.z - Math.sin(v.yaw) * w * side }; g.walls.resolve(q, 0.35, 0.15);
    const a = g.crowd.make('cop', q.x, q.z, null); Object.assign(a, { role: 'detective', title: 'the detective', mode: 'fight', hp: 100, hold: 1 });
  }
  g.hooks.toast('Plain clothes detectives jump out of the white van', 'bad');
}
function arrive(g: Game, s: Live, dt: number) {
  const q = s.van!, k = Math.min(1, (q.t += dt) / PULL), ease = 1 - (1 - k) ** 2;
  q.v.x = q.from.x + (q.to.x - q.from.x) * ease; q.v.z = q.from.z + (q.to.z - q.from.z) * ease;
  if (k >= 1) { s.van = null; jumpOut(g, q.v); }
}
function planted(g: Game) {
  const x = of(g.sim);
  for (const c of [...g.traffic.cars]) if (c !== g.driving && !c.hot && ((c.mark?.bait && !x.bait) || (c.mark?.watch && !x.bait) || (c.mark?.gang && !x.boss)) && far(g, c, 60)) g.traffic.cars = g.traffic.cars.filter(o => o !== c);
  const { bait: b, boss: q } = x;
  if (b && far(g, b, 60) && !g.traffic.cars.some(c => c.mark?.bait)) {
    const c = place(g, b, b.kind as CarKind, { bait: true, paint: b.paint });
    if (c) { c.open = true; if (!g.traffic.cars.some(o => o.mark?.watch)) for (const d of [-9, 9, -11, 11, -14]) if (place(g, { x: b.x - Math.sin(b.yaw) * d, z: b.z - Math.cos(b.yaw) * d, yaw: b.yaw }, 'van', { watch: true, paint: WHITE })) break; }
  }
  if (q && !q.taken && far(g, q, 60) && !g.traffic.cars.some(c => c.mark?.gang)) place(g, q, q.kind as CarKind, { gang: q.gang, paint: q.paint });
}
function boss(g: Game) {
  const { sim, player: p } = g, q = of(sim).boss; if (!q?.taken) return;
  const c = g.traffic.cars.find(o => o.mark?.gang === q.gang);
  if (c && c !== g.driving && c.mode === 'parked' && dist2(c.x, c.z, q.x, q.z) < TROUBLE.near ** 2 && far(g, c, 6)) {
    const fine = bossRepaid(sim, c.damage); c.hot = undefined; c.stolen = c.open = false; if (g.lastCar === c) g.lastCar = null;
    g.hooks.toast(fine ? `The ${sim.factionName(q.gang)} find their car where it was. They let it go, this once` : `The ${sim.factionName(q.gang)} have their car back, and they have seen the dents`, fine ? 'good' : 'bad'); return;
  }
  if (g.driving || g.mini || g.roomAt(p.x, p.z, p.y)) return; const gang = bossComes(sim); if (!gang) return;
  for (const far of [16, 19]) { const n = g.crowd.streetPoint(p.x, p.z, far); g.crowd.goon(n.x, n.z, gang, -1, true); } g.hooks.toast(`The ${sim.factionName(gang)} have come about the car`, 'bad');
}
/** Two people step off the pavement and walk up to the car. */
export function jack(g: Game, c: Car): boolean {
  const s = live(g), a: Actor[] = [];
  for (const side of [-1, 1]) for (const [u, v] of [[9 * side, 5], [9 * side, -5], [7 * side, 9], [6 * side, -9]]) { const q = { x: c.x + Math.cos(c.yaw) * u + Math.sin(c.yaw) * v, z: c.z - Math.sin(c.yaw) * u + Math.cos(c.yaw) * v }; if (g.walls.resolve({ ...q }, 0.4, 0.15) || !g.walls.clear(q.x, q.z, c.x, c.z, 0.5)) continue; const o = g.crowd.make('civ', q.x, q.z, null); o.role = 'mugger'; o.mode = 'stand'; o.hp = 55; o.arms = 'bat'; o.holds = 'bat'; a.push(o); break; }
  if (!a.length) return false; of(g.sim).jumped = g.sim.now(); s.jack = { a, c, t: 14 }; g.hooks.toast('Two people are walking up to your car. Drive', 'bad'); return true;
}
const scatter = (a: Actor[], hold = 9) => { for (const o of a) if (o.mode !== 'down') { o.mode = 'flee'; o.hold = hold; o.holds = undefined; } };
/** They have it: out of the car if the player is still in it, and away. */
function take(g: Game, s: Live, a: Actor[], c: Car, text: string) {
  if (g.driving === c) leaveCar(g); c.knocked = false; g.sfx('hit'); g.hooks.toast(text, 'bad'); g.crowd.list = g.crowd.list.filter(o => !a.includes(o) || o.mode === 'down'); s.jack = s.brawl = null; s.off = { c, t: 9 }; g.sim.bump('jacked');
  const at = g.city.corners.filter(q => { const f = -Math.sin(c.yaw) * (q.x - c.x) - Math.cos(c.yaw) * (q.z - c.z); return f > 12; }).sort((b, d) => dist2(b.x, b.z, c.x, c.z) - dist2(d.x, d.z, c.x, c.z))[0];
  if (at) g.traffic.send(c, [{ x: at.x, z: at.z }]);
}
function kept(g: Game, text: string) { g.sim.bump('jackEscaped'); g.hooks.toast(text, 'good'); }
/** Who is at the window, if they are waiting to hear what the player does. */
export const jackAsking = (g: Game) => { const j = live(g).jack; return j?.asked ? { who: j.a, c: j.c } : null; };
/** A gun to show them: one is owned and it is loaded. */
export const canDraw = (g: Game) => !!inSlot(g.sim, 2) && g.sim.state.weapons.ammo > 0;
function climbOut(g: Game, s: Live, a: Actor[], c: Car, text: string) {
  leaveCar(g); s.jack = null; s.brawl = { a, c, t: 0 };
  for (const o of a) Object.assign(o, { mode: 'fight', hold: 0.8, temper: undefined });
  g.sfx('punch'); g.body.kick(0.06); g.hooks.toast(text, 'bad'); g.hurtPlayer(JACK.first);
}
/** What the player decides, with the two of them at the doors. */
export function answerJack(g: Game, how: Answer, roll: number = Math.random()) {
  const s = live(g), j = s.jack; if (!j?.asked) return; const { a, c } = j;
  if (how === 'fight') climbOut(g, s, a, c, `They had the drop on you, and get one in as you climb out. Fight for it${inSlot(g.sim, 1) ? ': 2 draws your weapon' : ''}`);
  else if (how === 'gun' && canDraw(g)) {
    g.weapon = 2;
    if (roll < JACK.gun) { scatter(a); s.jack = null; g.sfx('latch'); kept(g, 'They see the gun and think better of it'); }
    else climbOut(g, s, a, c, 'They do not believe you will use it. One swings as you get the door open');
  } else if (how === 'pay' && g.sim.state.dirty >= JACK.pay) {
    g.sim.state.dirty -= JACK.pay; scatter(a, 12); s.jack = null; g.sfx('cash'); g.hooks.toast('They count it, shrug, and walk off', 'info');
  } else if (how === 'floor') {
    if (roll < JACK.floor) { scatter(a); s.jack = null; c.vx = -Math.sin(c.yaw) * 9; c.vz = -Math.cos(c.yaw) * 9; g.sfx('crash', 0.5, c); g.body.kick(0.06); kept(g, 'You stamp on it and they jump clear'); }
    else { take(g, s, a, c, 'The wheels spin, the window goes in, and they drag you out and take your car'); g.sfx('glass'); g.body.kick(0.08); g.hurtPlayer(JACK.haul); }
  } else take(g, s, a, c, 'You climb out with your hands where they can see them. They take your car');
}
function jacking(g: Game, s: Live, dt: number) {
  const j = s.jack!;
  // The street stands still while the choice is on screen, so being here again means it was shut without one.
  if (j.asked) return answerJack(g, 'give');
  if ((j.t -= dt) <= 0 || g.driving !== j.c || dist2(j.a[0].x, j.a[0].z, j.c.x, j.c.z) > 900) { scatter(j.a); s.jack = null; if (g.driving === j.c) kept(g, 'You left them standing'); return; }
  for (const a of j.a) {
    if (a.mode === 'down') continue; if (dist2(a.x, a.z, j.c.x, j.c.z) > 6.8) { a.mode = 'stand'; g.crowd.travel(a, j.c, 3.6, dt); continue; }
    if (Math.hypot(j.c.vx, j.c.vz) > 2) continue;
    j.asked = true; a.yaw = Math.atan2(-(g.player.x - a.x), -(g.player.z - a.z)); g.sfx('alert'); g.sfx('hit', 0.6, a); g.body.kick(0.04); g.hooks.talk(a); return;
  }
}
/** Out of the car and fighting for it. It is the player's while one of them is down or running and nobody else is left. */
function brawling(g: Game, s: Live, dt: number) {
  const b = s.brawl!, up = b.a.filter(a => a.mode === 'fight' && g.crowd.list.includes(a));
  if (!up.length) { s.brawl = null; kept(g, 'You saw them off, and the car is still yours'); }
  else if (g.driving === b.c && up.every(a => dist2(a.x, a.z, b.c.x, b.c.z) > 144)) { scatter(up); s.brawl = null; kept(g, 'You got back in and left them behind'); }
  else if ((b.t += dt) > JACK.tire) { scatter(up); s.brawl = null; kept(g, 'They have had enough and run'); }
  else if (!g.driving && !far(g, b.c, JACK.left)) return;
  else if (!g.driving) take(g, s, b.a, b.c, 'With you gone, they take your car');
}
/** Wherever they end up, the car is found again: parked some way off, a little the worse for it, with one of them beside it. */
export function dumped(g: Game, c: Car) {
  const taken = (q: { x: number; z: number }) => g.traffic.cars.some(o => o !== c && (o.hot || o.bought || o.mark || o.crew !== undefined) && dist2(o.x, o.z, q.x, q.z) < 100);
  const spot = spotsFor(g.sim, 'kerb').filter(q => far(g, q, 90) && !taken(q)).sort((a, b) => dist2(a.x, a.z, g.player.x, g.player.z) - dist2(b.x, b.z, g.player.x, g.player.z))[0]; if (!spot) { c.mode = 'parked'; return; }
  g.traffic.cars = g.traffic.cars.filter(o => o === c || o.mode === 'traffic' || o.y > 1 || dist2(o.x, o.z, spot.x, spot.z) > 30);
  Object.assign(c, { x: spot.x, z: spot.z, yaw: spot.yaw, mode: 'parked', path: undefined, speed: 0, vx: 0, vz: 0, spin: 0, steer: 0, damage: Math.min(0.9, c.damage + TROUBLE.rough) }); g.traffic.look(c, c.harm);
  of(g.sim).left = { x: spot.x, z: spot.z }; g.waypoint = { x: spot.x, z: spot.z, label: 'Your car' }; g.hooks.toast('Somebody has seen your car. It is on your map, and one of them is still with it', 'info');
}
function recover(g: Game, s: Live) {
  const x = of(g.sim), q = x.left, c = g.traffic.bought(); if (!q) return; if (!c || c === g.driving || dist2(c.x, c.z, q.x, q.z) > 100) { if (c && c === g.driving) g.hooks.toast('You have your car back', 'good'); x.left = null; s.watch = null; return; }
  if (s.watch && !g.crowd.list.includes(s.watch)) s.watch = null; if (s.watch || far(g, q, 38)) return;
  const at = { x: c.x + Math.cos(c.yaw) * 1.9, z: c.z - Math.sin(c.yaw) * 1.9 }; g.walls.resolve(at, 0.35, 0.15); const a = g.crowd.make('civ', at.x, at.z, null); a.role = 'mugger'; a.mode = 'fight'; a.temper = 20; a.hp = 55; a.arms = 'bat'; a.holds = 'bat'; s.watch = a;
}

export const cartroublePlay: Play = {
  step(g, dt) {
    const s = live(g), c = g.driving;
    if (s.stall) { if (g.driving !== s.stall.c) s.stall = null; else if ((s.stall.t -= dt) <= 0) { const { c } = s.stall; s.stall = null; spring(g, c); } }
    if (s.off && (s.off.t -= dt) <= 0) { const { c } = s.off; s.off = null; dumped(g, c); }
    if (s.van) arrive(g, s, dt);
    if (s.jack) { jacking(g, s, dt); return; }
    if (s.brawl) { brawling(g, s, dt); return; }
    if (c?.bought && !g.wanted && !s.off && Math.hypot(c.vx, c.vz) < 1 && !SPECS[c.kind].bike) {
      s.still += dt; if (s.still > 2 && (s.look -= dt) <= 0) { s.look = 2; if (!g.crowd.list.some(a => a.kind === 'cop' && !far(g, a, 35)) && Math.random() < jackOdds(g.sim, carShow(c.kind, c.damage, true, c.tune), g.corner().id)) jack(g, c); }
    } else s.still = 0;
    if ((s.t -= dt) > 0) return; s.t = 0.7; planted(g); boss(g); recover(g, s);
  },
  /** From in front of a car worth taking, or the van beside it: what gives it away. */
  targets(g, near, out) {
    if (g.sim.state.hand) return;
    for (const c of g.traffic.cars) {
      if (c.hot || c.bought || c.stolen || c.sale || c.unit !== undefined || c.mode !== 'parked' || c.mark?.order !== undefined || behindDoor(g, c) || !(LOOK.includes(c.kind) || c.mark) || !near(c.x, c.z, 6)) continue;
      const k = SPECS[c.kind], sn = Math.sin(c.yaw), cs = Math.cos(c.yaw), dx = g.player.x - c.x, dz = g.player.z - c.z, along = dx * sn + dz * cs; if (along > -k.len / 2 + 0.2 || Math.abs(dx * cs - dz * sn) > k.wide / 2 + 1.2) continue;
      out.push({ x: c.x - sn * (k.len / 2 - 0.3), y: c.y + 0.85, z: c.z - cs * (k.len / 2 - 0.3), reach: 3, label: 'Look it over', act: () => { const r = signs(g, c); if (c.mark?.want !== undefined) g.sim.bump('wantSeen'); g.sfx('tick'); g.hooks.toast(r.text, r.tone); } });
    }
  },
  markers(g) { const q = of(g.sim).left, b = of(g.sim).boss, list = q ? [{ x: q.x, y: 2.2, z: q.z, kind: 'mark' as const }] : []; if (b?.taken && g.traffic.cars.some(c => c.mark?.gang === b.gang)) list.push({ x: b.x, y: 2.2, z: b.z, kind: 'mark' as const }); return list; },
  home(g) { const s = live(g); if (s.off) dumped(g, s.off.c); else if (s.brawl) { g.sim.bump('jacked'); dumped(g, s.brawl.c); } s.jack = s.brawl = s.van = s.off = s.stall = s.watch = null; },
};
