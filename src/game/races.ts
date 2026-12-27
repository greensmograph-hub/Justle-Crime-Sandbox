import { dist2 } from '../core/rng';
import { withRoom } from '../sim/carstore';
import { dexterity, me } from '../sim/needs';
import { low } from '../sim/rivals';
import { called, riseOf } from '../sim/rise';
import { RACING, afterRace, arrive, carOf, checkCar, formOf, isBike, looksWrong, meetNow, raided, racerName, racerOf, runNext, settle, spotOf, spotsIn, squareUp, stowPrize, takePrize, type Bet, type Entry, type Meet, type Racer, type Slot, type Trouble } from '../sim/racing';
import { grade } from '../sim/tune';
import { RaceView } from '../ui/race';
import type { Actor } from './actors';
import { SPECS, type CarKind } from './carPhysics';
import { say } from './chatter';
import type { Play } from './features';
import type { Game } from './game';
import { NOD, paid } from './juice';
import { Drag, type Side } from './race';
import { member } from './rise';
import { unseen } from './schedule';
import type { Car } from './traffic';

/** The meet as it stands in the street: cars side by side with their drivers, music, people looking on, and whatever goes wrong. The rules are in src/sim/racing.ts. */
const NEAR = 85, /** Up to here somebody counts as being at the meet. */ HERE = 45, /** Seconds the player has to get away once police turn up. */ RUN = 12, FANS = 11;
interface Live { spot: number; from: number; cars: Map<number, Car>; think: number; wait: number; talk: number; drip: number; /** Seconds until police look for whoever is still there. */ run: number }
const games = new WeakMap<Game, Live>();
const live = (g: Game) => { let s = games.get(g); if (!s) games.set(g, (s = { spot: -1, from: 0, cars: new Map(), think: 0, wait: 0, talk: 4, drip: 0, run: 0 })); return s; };
export const racerKey = (id: number) => `race${id}`;
/** Everybody the meet brought. */
const ours = (a: Actor) => !!a.kept?.startsWith('race');
export const racerIn = (g: Game, a: Actor): Racer | null => { const n = Number(a.kept?.slice(4)); return ours(a) && Number.isInteger(n) ? racerOf(g.sim, n) : null; };
const far = (g: Game, q: { x: number; z: number }) => Math.hypot(q.x - g.player.x, q.z - g.player.z);
/** The meet the player is standing at, if they are. */
export const atMeet = (g: Game): Meet | null => { const m = meetNow(g.sim); return m && far(g, spotOf(g.sim, m)) < HERE ? m : null; };

/** How much of a crowd can be heard at the meet, 0 to 1: it takes the people standing there, and fades with distance. */
export const meetNoise = (g: Game) => Math.min(1, g.crowd.list.reduce((n, a) => n + (a.kept === 'racefan' && a.mode === 'stand' ? Math.max(0, 1 - far(g, a) / 40) : 0), 0) / 9) * 0.3;

// ---------- setting it up ----------
/** Whose cars belong to nobody in particular, and can make room. */
const loose = (c: Car) => c.mode === 'parked' && !SPECS[c.kind].pedal && !c.stolen && !c.bought && c.crew === undefined && !c.open && !c.sale && c.unit === undefined;
function setUp(g: Game, s: Live, m: Meet) {
  const spot = spotOf(g.sim, m); clearOut(g, s, true); s.spot = m.spot; s.from = m.from; s.run = 0; g.traffic.cars = g.traffic.cars.filter(c => !loose(c) || spot.slots.every(q => dist2(c.x, c.z, q.x, q.z) > 16));
  // One place stays free for the player.
  const taken: Slot[] = [], open = spot.slots.filter(q => g.traffic.cars.every(c => c.mode === 'traffic' || SPECS[c.kind].pedal || dist2(c.x, c.z, q.x, q.z) > 8.5)), who = m.who.slice(0, Math.max(0, open.length - 1)), first = Math.floor((open.length - who.length) / 2); let music = 0;
  const stand = (q: { x: number; z: number }) => { const free = spot.stand.filter(k => !taken.includes(k)).sort((a, b) => dist2(a.x, a.z, q.x, q.z) - dist2(b.x, b.z, q.x, q.z))[0]; if (free) taken.push(free); return free; };
  m.who.forEach((id, i) => {
    const r = racerOf(g.sim, id), q = i < who.length ? open[first + i] : null, c = q && g.traffic.park(q.x, q.z, q.yaw, r.kind, r.color, 2.9); if (c) { c.tune = r.tune; s.cars.set(id, c); if (grade(r.tune, 'sound') > 1 && !music) c.loud = music = 1 + (id % 3); }
    const at = stand(q ?? spot); if (!at) return; const a = r.gang ? g.crowd.goon(at.x, at.z, r.gang, -1) : g.crowd.make('civ', at.x, at.z, null); a.look = r.look; Object.assign(a, { kept: racerKey(id), title: racerName(g.sim, r), yaw: at.yaw, rest: at.yaw, pose: { clip: (['wait', 'crossArms', 'talk', 'phone'] as const)[id % 4] } });
  });
  const host = stand(spot); if (host) { const a = g.crowd.make('civ', host.x, host.z, null); Object.assign(a, { kept: 'racehost', title: 'whoever holds the money', yaw: host.yaw, rest: host.yaw, pose: { clip: 'talk2' } }); }
  arrive(g.sim); const d = m.drive;
  if (d && !m.drove) { const at = stand(spot), c = g.sim.state.x.rivals.crews.find(q => q.corner === d.crew), r = c && riseOf(g.sim, c); if (at) { const a = d.gang ? g.crowd.goon(at.x, at.z, d.gang, -1) : member(g, c!, r!, at.x, at.z, -1); a.use = undefined; Object.assign(a, { kept: 'racejob', title: d.gang ? `somebody from ${low(g.sim, d.gang)}` : `one of ${called(g.sim, c!)}`, yaw: at.yaw, rest: at.yaw, pose: { clip: 'wait' } }); } }
  for (let i = 0; i < FANS; i++) { const free = spot.stand.filter(k => !taken.includes(k)); if (!free.length) break; const at = free[(i * 7) % free.length]; taken.push(at); const a = g.crowd.make('civ', at.x + (Math.random() - 0.5) * 0.4, at.z + (Math.random() - 0.5) * 0.4, null); Object.assign(a, { kept: 'racefan', title: 'somebody in the crowd', yaw: at.yaw + (Math.random() - 0.5), pose: { clip: (['talk', 'dance', 'drink', 'talk3', 'dance', 'phone', 'crossArms'] as const)[i % 7] } }); a.rest = a.yaw; }
}
/** Takes it all away again, a piece at a time where nobody is looking, or at once. */
function clearOut(g: Game, s: Live, now = false) {
  if (g.crowd.list.some(ours)) g.crowd.list = g.crowd.list.filter(a => !ours(a) || (!now && (a.mode === 'fight' || !unseen(g, a))));
  for (const [id, c] of s.cars) if (c.stolen) s.cars.delete(id); else if (now || unseen(g, { x: c.x, y: 0, z: c.z })) { g.traffic.cars = g.traffic.cars.filter(q => q !== c); s.cars.delete(id); }
  if (!s.cars.size && !g.crowd.list.some(ours)) s.spot = -1;
}

// ---------- the player's own car ----------
/** What the player came in: the car they bought or the one they took, standing nearby. The one that suits `bike` first. */
export function mineHere(g: Game, bike?: boolean): Car | null {
  const m = meetNow(g.sim); if (!m) return null; const q = spotOf(g.sim, m), all = [g.traffic.bought(), g.lastCar].filter((c): c is Car => !!c && c.mode === 'parked' && !c.harm.burnt && !c.harm.fire && Math.hypot(c.x - q.x, c.z - q.z) < HERE + 10); return all.find(c => SPECS[c.kind].bike === bike) ?? all[0] ?? null;
}
export const entryOf = (c: Car | null): Entry | null => (c ? { kind: c.kind, color: c.color, tune: c.tune, damage: c.damage, bought: !!c.bought } : null);

// ---------- racing ----------
const cap = (s: string) => s[0].toUpperCase() + s.slice(1);
const sideOf = (g: Game, r: Racer): Side => ({ name: cap(racerName(g.sim, r)), lane: { car: carOf(r), skill: formOf(g.sim, r) }, kind: r.kind, color: r.color, tune: r.tune, look: r.look });
const actorOf = (g: Game, key: string) => g.crowd.list.find(a => a.kept === key && a.mode !== 'down');
/** The race the player has agreed to, in its window. */
export function startRace(g: Game) {
  const { sim } = g, on = sim.state.x.racing.on; if (!on) return; const r = racerOf(sim, on.id), c = on.drive ? null : mineHere(g, isBike(r.kind)), d = on.drive, car = d ?? c; if (!car) return;
  const drag = new Drag([{ name: 'You', lane: { car: carOf({ kind: car.kind, tune: car.tune, damage: c?.damage }, on.hurt), skill: 0 }, kind: car.kind as CarKind, color: car.color, tune: car.tune, harm: c?.harm, damage: c?.damage, look: 4 }, sideOf(g, r)], true, Math.random, dexterity(sim));
  g.startMini(new RaceView(drag, (n, v) => g.sfx(n, v)), () => finish(g, drag, c));
}
function finish(g: Game, drag: Drag, c: Car | null) {
  const { sim } = g, m = sim.state.x.racing.meet, was = sim.state.dirty, me0 = drag.runs[0], out = settle(sim, { won: drag.won === 0, foul: me0.foul, blown: me0.blown, hands: drag.hands(), by: drag.won === null ? 'when you pulled out' : drag.by }), s = live(g);
  if (c && me0.blown) { c.damage = Math.min(1, c.damage + RACING.blown); g.traffic.look(c); }
  if (out.gone && c) { g.traffic.cars = g.traffic.cars.filter(q => q !== c); if (g.lastCar === c) { g.lastCar = null; sim.state.trunk = []; } }
  if (sim.state.dirty > was) paid(g, sim.state.dirty - was); g.hooks.toast(out.text, out.good ? 'good' : 'bad'); if (!m) return;
  for (const a of g.crowd.list) if (a.kept === 'racefan') { a.greet = 2; if (out.good) a.nod = NOD; }
  if (out.sore !== undefined) { const a = actorOf(g, racerKey(out.sore)); if (a) { a.pose = undefined; a.mode = 'fight'; a.temper = 25; a.hold = 1; } else tell(g, squareUp(sim, false)); }
  // Nobody there to talk to: the car is put away if there is somewhere for it, and otherwise sold.
  if (out.prize) { const a = actorOf(g, racerKey(out.prize.id)), to = withRoom(sim)[0]; if (a) g.hooks.talk(a); else if (!to || !stowWon(g, out.prize, to.place).ok) keepPrize(g, out.prize, false); }
  s.think = 0;
}
const tell = (g: Game, r: { ok: boolean; text: string }) => { if (r.text) g.hooks.toast(r.text, r.ok ? 'good' : 'bad'); };
/** What becomes of a car that was won. */
export function keepPrize(g: Game, r: Racer, keep: boolean) {
  const s = live(g), c = s.cars.get(r.id), was = g.sim.state.dirty, a = takePrize(g.sim, r, keep); if (a.ok && c) {
    s.cars.delete(r.id); const ride = me(g.sim).ride; if (keep && ride) { const old = g.traffic.bought(), last = !g.lastCar || g.lastCar === old, n = g.traffic.bring({ ...ride, x: c.x, z: c.z, yaw: c.yaw }, c); n.tune = ride.tune; if (last) g.lastCar = n; Object.assign(ride, { x: n.x, z: n.z, yaw: n.yaw }); } else g.traffic.cars = g.traffic.cars.filter(q => q !== c);
  }
  if (g.sim.state.dirty > was) paid(g, g.sim.state.dirty - was); return a;
}
/** A car won goes off the street to one of the player's places. */
export function stowWon(g: Game, r: Racer, place: number) {
  const s = live(g), c = s.cars.get(r.id), was = g.sim.state.dirty, a = stowPrize(g.sim, r, place);
  if (a.ok && c) { s.cars.delete(r.id); g.traffic.cars = g.traffic.cars.filter(q => q !== c); }
  if (g.sim.state.dirty < was) g.sfx('cash', 0.6); return a;
}
/** The next race between two others, watched from the fence, with or without money on it. */
export function watchRace(g: Game, bet: Bet | null) {
  const { sim } = g, m = meetNow(sim); if (!m) return; const { a, b } = m.next, drag = new Drag([sideOf(g, racerOf(sim, a)), sideOf(g, racerOf(sim, b))], false);
  g.startMini(new RaceView(drag, (n, v) => g.sfx(n, v)), () => {
    // Looking away early changes nothing about who wins.
    for (let i = 0; i < 4000 && drag.won === null; i++) drag.step(1 / 60); drag.sounds.length = 0; const was = sim.state.dirty, r = afterRace(sim, a, b, drag.won ?? 0, bet); if (sim.state.dirty > was) paid(g, sim.state.dirty - was); g.hooks.toast(r.text, r.good ? 'good' : 'bad');
  });
}

// ---------- what goes on ----------
const TALK = ['"That one sounds like a truck full of pans."', '"He never lifts. Never."', '"Fifty says the purple one."', '"Did you hear that shift?"', '"Turn it up!"', '"Who let the wagon in?"', '"Quarter mile, no excuses."', '"My cousin built that engine. In a kitchen."', '"Watch the lights, not the other car."', '"She was a second faster last week."'];
/** What people let slip about trouble, before it comes. */
const SIGNS: Record<Trouble, string> = { raid: '"Second time that police car went by."', sore: '"Some people here only pay when they win."', sabotage: '"Who was that by the cars just now?"', fixed: '"Funny odds on the next one."' };
function raid(g: Game, s: Live) {
  raided(g.sim); s.run = RUN; g.sfx('siren'); g.sfx('whistle'); g.hooks.toast('Police! Get away from here', 'bad'); if (g.mini) g.endMini('quit');
  for (const a of g.crowd.list) if (ours(a) && a.mode !== 'down') { a.pose = undefined; a.mode = 'flee'; a.hold = 14; } for (const c of s.cars.values()) c.loud = undefined;
}
function around(g: Game, s: Live, m: Meet, dt: number) {
  const { sim } = g, t = m.trouble, now = sim.now();
  if (t?.is === 'raid' && !t.done && now >= t.at && !(g.mini?.game instanceof RaceView)) { raid(g, s); return; }
  if (g.mini) return;
  if (now >= m.next.at) { const book = m.book, was = sim.state.dirty, r = runNext(sim), a = actorOf(g, 'racehost'); if (sim.state.dirty > was) paid(g, sim.state.dirty - was); if (a) say(g, a, `"${r.text.split('. ')[0]}!"`); if (book) g.hooks.toast(r.text, r.good ? 'good' : 'bad'); g.sfx('cheer', 0.5, { x: spotOf(sim, m).x, y: 1.5, z: spotOf(sim, m).z }); }
  if (m.sore) { const a = g.crowd.list.find(q => q.kept === racerKey(m.sore!.id)); if (a?.mode === 'down') { const was = sim.state.dirty; tell(g, squareUp(sim, true)); paid(g, sim.state.dirty - was); } else if (!a || a.mode !== 'fight') tell(g, squareUp(sim, false)); }
  if ((s.talk -= dt) <= 0) {
    s.talk = 5 + Math.random() * 5; const fans = g.crowd.list.filter(a => a.kept === 'racefan' && a.mode === 'stand' && far(g, a) < 14), a = fans[Math.floor(Math.random() * fans.length)]; if (a) say(g, a, t && !t.done && Math.random() < 0.3 ? SIGNS[t.is] : TALK[Math.floor(Math.random() * TALK.length)]);
  }
  // Whoever takes a car from here has its driver to deal with.
  for (const [id, c] of s.cars) if (c.stolen || c.open || c === g.driving) { s.cars.delete(id); const a = actorOf(g, racerKey(id)); if (a) { a.pose = undefined; a.mode = 'fight'; a.temper = 25; } }
}
export const racesPlay: Play = {
  step(g, dt) {
    const s = live(g), { sim } = g, x = sim.state.x.racing, m = meetNow(sim);
    if (s.run > 0 && (s.run -= dt) <= 0 && s.spot >= 0 && far(g, spotsIn(g.city)[s.spot]) < HERE) g.setWanted(1);
    // Something drips under a car that somebody has been at.
    if (looksWrong(sim) && (s.drip -= dt) <= 0) { s.drip = 0.7; const c = mineHere(g); if (c) { const f = SPECS[c.kind].front; g.traffic.puffs.push({ x: c.x - Math.sin(c.yaw) * f, y: 0.35, z: c.z - Math.cos(c.yaw) * f, vx: 0.1, vy: 0.25, vz: 0, age: 0, life: 1.4, dark: true, size: 0.5 }); } }
    if ((s.think -= dt) > 0) return; const gap = 0.5 - s.think; s.think = 0.5;
    if (s.spot >= 0 && (!m || s.from !== m.from || far(g, spotOf(sim, m)) > NEAR * 1.6)) { clearOut(g, s); if (s.spot >= 0) return; }
    if (!m) return; const q = spotOf(sim, m), d = far(g, q);
    if (s.spot < 0) { if (d > NEAR) { s.wait = 0; return; } const quiet = d > 30 && q.slots.every(k => unseen(g, { x: k.x, y: 0, z: k.z })); if (quiet || (s.wait += gap) > 5) { if (!quiet) g.hooks.toast('Cars roll in, one after the other', 'info'); setUp(g, s, m); } return; }
    if (d < HERE) { x.heard = x.known = true; around(g, s, m, gap); }
  },
  targets(g, near, out) {
    if (!atMeet(g)) return; const c = mineHere(g); if (!c || g.sim.state.hand) return; const f = SPECS[c.kind].front + 0.5, q = { x: c.x - Math.sin(c.yaw) * f, y: 0.9, z: c.z - Math.cos(c.yaw) * f };
    if (near(q.x, q.z, 2.4)) out.push({ ...q, reach: 2.4, label: looksWrong(g.sim) ? 'Look under your car. Something is dripping' : 'Look your car over', act: () => { g.sfx('tick'); tell(g, checkCar(g.sim)); } });
  },
  markers(g) { const x = g.sim.state.x.racing, m = x.meet; if (!m || !x.heard || g.sim.now() < m.from - 1 || g.sim.now() >= m.until) return []; const q = spotOf(g.sim, m); return far(g, q) < 20 ? [] : [{ x: q.x, y: 2.2, z: q.z, kind: 'meet' }]; },
  home(g) { const s = live(g); s.run = 0; if (g.sim.state.x.racing.meet?.sore) squareUp(g.sim, false); },
};
/** Puts the meet in the street at once, for the test tour. */
export function meetOut(g: Game) { const m = meetNow(g.sim); if (m) setUp(g, live(g), m); }
/** A place by the others for a car, with the meet already there. */
export function roomAtMeet(g: Game): Slot | null { const m = meetNow(g.sim), cars = [...live(g).cars.values()]; return m ? spotOf(g.sim, m).slots.filter(q => g.traffic.cars.every(c => c.mode === 'traffic' || SPECS[c.kind].pedal || dist2(c.x, c.z, q.x, q.z) > 8.5)).sort((a, b) => Math.min(...cars.map(c => dist2(c.x, c.z, a.x, a.z))) - Math.min(...cars.map(c => dist2(c.x, c.z, b.x, b.z))))[0] ?? null : null; }
