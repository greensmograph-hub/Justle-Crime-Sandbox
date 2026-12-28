import { cleanValue } from './carworth';
import { clamp, dist2, Rng } from '../core/rng';
import { money } from '../core/money';
import { SPECS, specWith, type CarKind } from '../game/carPhysics';
import { makeNamer } from '../world/names';
import { blockAt, type City } from '../world/city';
import { putAway, withRoom } from './carstore';
import { CHAIN, tieOf, warm } from './chain';
import { RIVALS, type Gang } from './data';
import { machine, runRace, timeOf, type Lane, type Machine } from './dragrace';
import type { Feature } from './features';
import { SHOWROOM, me } from './needs';
import { atPeace, breakDeals, fighting, low, outfitOf, the, wordName, type CornerCrew } from './rivals';
import { called, friendsOf, jobDone, like, riseOf, tally } from './rise';
import type { Result, Sim } from './sim';
import { helpedRival } from './turning';
import { knownGang } from './unlocks';
import { workWorth, type Tune } from './tune';

/**
 * Races at night. A crowd with cars turns up somewhere different each time, and whoever knows somebody hears where. The
 * player races there for respect, cash or cars, bets on others, takes bets, or drives for a gang. How a race itself goes
 * is in dragrace.ts, and what stands in the street in src/game/races.ts.
 */
export const RACING = {
  /** When a meet starts and how many hours it lasts, and the chance of one on a night. There is never more than one night without. */ from: 20, lasts: 6, odds: 0.65,
  /** The most a night can bring in, whatever it is from. After that nobody bets against the player. */ cap: 750,
  /** What can be bet, and the most for somebody unknown, with more for each point of their name. */ bets: [50, 100, 200, 300, 500], limit: 100, more: 5,
  /** What a quicker car or a better name does to the odds: how much of the bet each second between the two is worth. */ handicap: 0.42, pays: [0.5, 2] as const, /** The house's share when betting on others. */ house: 0.12,
  /** How well known the player has to be to be told of meets, and to take bets. */ told: 12, book: 35, /** Cash to run a book with, what is bet on a race, and the share that is kept. */ float: 400, handle: [150, 4] as const, keep: 0.07,
  /** Days between races for a car. What a buyer at the meet gives for one, and the most. */ slips: 5, resale: 0.25, most: 600,
  /** Driving for somebody: the share of the bet, by gang and by crew, what is owed after losing, for a ruined engine, and the days to pay it in. */ share: 0.25, crewShare: 0.35, owed: 0.5, engine: 300, days: 4, angry: 40,
  /** This many drives for one gang in so many days, and the player is counted as theirs. */ marked: 3, lately: 10, /** Anger of the gangs they fight, each time. */ theirs: 6,
  /** What a rival pays for a thrown race, against the bet. How often it comes out, and how much more if it looked bad. */ thrown: 0.6, caught: 0.3, plain: 0.3, /** What comes of it. */ fury: 35, word: 20,
  /** What it costs to ask around, and to be told of a meet by somebody who doesn't know the player well. */ ask: 20, tip: 30,
  /** Damage from an engine that goes. */ blown: 0.25,
};
export type Trouble = 'raid' | 'sore' | 'sabotage' | 'fixed';
export interface Racer { id: number; name: string; kind: CarKind; color: number; tune: Tune; /** 0 to 1. */ skill: number; /** Whose driver it is. */ gang: Gang | 0; look: number; /** How often the player has beaten them, and lost to them. */ beaten: number; lost: number }
/** Somebody who wants the player to drive for them: a gang, or a crew by its corner. */
export interface Drive { gang: Gang | 0; crew: number; bet: number; share: number; kind: CarKind; color: number; tune: Tune; against: number; /** A rival who pays for losing it, and whether the player said yes. */ fix: { gang: Gang; cash: number; yes: boolean } | null }
export type Stake = 'respect' | 'cash' | 'car';
export interface Race { id: number; stake: Stake; bet: number; /** What winning brings on top. */ pays: number; drive: Drive | null; /** Somebody got at the player's car. */ hurt: boolean }
export interface Meet {
  /** Index into the city's places to meet. */ spot: number; from: number; until: number; who: number[]; /** What the player is up tonight, over everything. */ won: number; raced: number[];
  trouble: { is: Trouble; who: number; at: number; /** Over, or found out in time. */ done: boolean; told: boolean } | null; drive: Drive | null; drove: boolean; /** The next two up, when, and who wins. */ next: { a: number; b: number; at: number }; book: boolean; took: number; /** Holds what a sore loser won't pay. */ sore: { id: number; cash: number } | null; seen: boolean;
}
export interface Racing {
  racers: Racer[]; /** How well known the player is where people race, 0 to 100, and how good they are taken to be, 0 to 1. */ name: number; form: number; meet: Meet | null; /** The player knows about tonight's. */ heard: boolean; /** Has ever heard of one. */ known: boolean;
  /** The day the last meet was, and the last race for a car. */ last: number; slip: number; seed: number; /** A race being driven. Left behind by a game that was closed, it is lost. */ on: Race | null; /** Drives for gangs lately. */ drives: { gang: Gang; day: number }[];
  thrown: { gang: Gang; by: Gang; due: number }[]; /** A car won and not yet kept or sold. */ prize: number | null; /** What a crew lost on the player. */ cover: { corner: number; cash: number; until: number } | null;
}
/** What the player turned up in. */
export interface Entry { kind: CarKind; color: number; tune?: Tune; damage: number; bought: boolean }

const ok = (text: string): Result => ({ ok: true, text }), no = (text: string): Result => ({ ok: false, text });
const of = (sim: Sim): Racing => sim.state.x.racing, cap = (s: string) => s[0].toUpperCase() + s.slice(1);
/** Random numbers of its own, so that nothing else in the city changes because of a race. */
export const dice = (sim: Sim) => { const x = of(sim), r = new Rng(1); r.state = x.seed; return { next: () => { const n = r.next(); x.seed = r.state; return n; } }; };
const roll = (sim: Sim, n: number) => dice(sim).next() < n;
const pick = <T>(sim: Sim, l: readonly T[]): T => l[Math.floor(dice(sim).next() * l.length)];

// ---------- where ----------
export interface Slot { x: number; z: number; yaw: number }
export interface Spot { x: number; z: number; /** Places for a car. */ slots: Slot[]; /** Where people stand, looking at the cars. */ stand: Slot[]; name: string }
const spots = new WeakMap<City, Spot[]>();
/** Every place in town with room for it: parking lots, and quiet streets with nobody to call the police. */
export function spotsIn(city: City): Spot[] {
  const had = spots.get(city); if (had) return had; const out: Spot[] = [], near = (x: number, z: number) => city.corners.reduce((a, b) => (dist2(b.x, b.z, x, z) < dist2(a.x, a.z, x, z) ? b : a)).name;
  const police = city.lots.filter(l => l.civic === 'police'), quiet = (x: number, z: number) => police.every(l => dist2((l.x0 + l.x1) / 2, (l.z0 + l.z1) / 2, x, z) > 70 * 70);
  for (const b of city.blocks) {
    if (b.kind !== 'lot' || city.landmarks.some(m => m.block === b.id && m.kind !== 'mast')) continue; const x0 = b.x0 + 6, x1 = b.x1 - 6, z = b.z0 + 10, x = (x0 + x1) / 2; if (x1 - x0 < 24 || !quiet(x, z)) continue;
    // The row of bays by the north side of the lot, with people in the lane behind the cars.
    const row = city.parked.filter(p => p.x > b.x0 && p.x < b.x1 && p.z > b.z0 && p.z < b.z0 + 12), at = row[0] ?? { x: x0 + 3, z: b.z0 + 7, yaw: 0 }, from = x0 + ((at.x - x0) % 3.4), slots: Slot[] = [];
    for (let k = from; k < x1; k += 3.4) if (k > x0 - 0.5) slots.push({ x: k, z: at.z, yaw: at.yaw }); if (slots.length < 6) continue;
    out.push({ x, z: at.z + 5, slots, stand: slots.flatMap((s, i) => [{ x: s.x + 1.7, z: s.z + 4.6 + (i % 3) * 0.7, yaw: 0 }, { x: s.x + 0.2, z: s.z + 8.2 - (i % 2) * 0.8, yaw: Math.PI * (i % 2) }]), name: `the parking lot by ${near(x, z)}` });
  }
  for (const [a, b] of city.edges) {
    const A = city.corners[a], B = city.corners[b], up = A.i === B.i, len = up ? B.z - A.z : B.x - A.x, kind = city.districts[A.district].kind; if (len < 58 || A.district !== B.district || (kind !== 'industrial' && kind !== 'projects' && kind !== 'oldtown')) continue;
    if ((up ? Math.abs(A.x - B.x) : Math.abs(A.z - B.z)) > 0.5 || !quiet((A.x + B.x) / 2, (A.z + B.z) / 2)) continue; const slots: Slot[] = [], stand: Slot[] = [], paved = (k: number) => [16, len / 2, len - 16].every(t => blockAt(city, up ? A.x + k * 6.3 : A.x + t, up ? A.z + t : A.z + k * 6.3)), first = (a + b) % 2 ? 1 : -1, side = [first, -first].find(paved); if (!side) continue;
    for (let t = 14; t < len - 14; t += 7) { slots.push(up ? { x: A.x + side * 4, z: A.z + t, yaw: side > 0 ? 0 : Math.PI } : { x: A.x + t, z: A.z + side * 4, yaw: side > 0 ? -Math.PI / 2 : Math.PI / 2 });
      for (const [k, o] of [[-1.6, 6.1], [1.2, 6.9], [3.4, 6.3]]) stand.push(up ? { x: A.x + side * o, z: A.z + t + k, yaw: side > 0 ? Math.PI / 2 : -Math.PI / 2 } : { x: A.x + t + k, z: A.z + side * o, yaw: side > 0 ? 0 : Math.PI }); }
    if (slots.length < 5) continue; const at = stand[Math.floor(stand.length / 2)]; out.push({ x: at.x, z: at.z, slots, stand, name: `the street between ${A.name} and ${B.name}` });
  }
  spots.set(city, out); return out;
}
export const spotOf = (sim: Sim, m: Meet): Spot => spotsIn(sim.city)[m.spot];

// ---------- who ----------
/** A gang's own car and color. */
const RIDES: Record<Gang, { kind: CarKind; paint: number }> = { 1: { kind: 'coupe', paint: 13 }, 2: { kind: 'cruiser', paint: 9 }, 3: { kind: 'coupe', paint: 7 }, 4: { kind: 'pickup', paint: 14 } };
const gangCar = (g: Gang, engine: number): { kind: CarKind; tune: Tune } => ({ kind: RIDES[g].kind, tune: { paint: RIDES[g].paint, finish: 0, stripe: 1, rims: 3, tint: 0, parts: { engine, tires: 1, springs: 1, sound: 2 }, tuned: 0.7 } });
/** The regulars: what they drive, how it is fitted out, and how good they are. */
const REGULARS: [CarKind, Tune, number][] = [
  ['hatch', { paint: 8, rims: 2, parts: { sound: 1 } }, 0.2], ['sedan', { paint: 5, stripe: 1, parts: { engine: 1 } }, 0.35], ['pickup', { rims: 0, parts: { engine: 1, sound: 2 } }, 0.5], ['cruiser', { paint: 12, finish: 2, rims: 4, neon: 1, parts: { engine: 1, springs: 2, sound: 3 } }, 0.55],
  ['compact', { paint: 6, stripe: 1, rims: 3, neon: 2, parts: { engine: 3, tires: 2, springs: 2, sound: 1 }, tuned: 0.9 }, 0.7], ['gt', { paint: 0, finish: 1, rims: 3, parts: { engine: 2, tires: 2 }, tuned: 0.8 }, 0.85],
  ['roadster', { paint: 4 }, 0.3], ['roadster', { paint: 10, parts: { engine: 2, tires: 1 }, tuned: 0.6 }, 0.6], ['sportbike', { paint: 3, parts: { engine: 1, tires: 1 } }, 0.8],
];
const FIRST = 'Rico,Dana,Slim,Toni,Marlow,Jinx,Cass,Dutch,Remy,Ace,Vic,Lou,Nico,Blaze,Sal,Kit'.split(',');
export const racerOf = (sim: Sim, id: number): Racer => of(sim).racers[id];
export const isBike = (kind: CarKind) => SPECS[kind].bike;
/** What to call them. A gang the player hasn't run into yet is only somebody in its colors. */
export const racerName = (sim: Sim, r: Racer) => (r.gang && !knownGang(sim, r.gang) ? 'a driver in matching colors' : r.gang ? `${r.name} of ${low(sim, r.gang)}` : r.name);
export const skillWord = (n: number) => (n < 0.3 ? 'sloppy at the wheel' : n < 0.5 ? 'nothing special' : n < 0.68 ? 'steady hands' : n < 0.82 ? 'quick hands' : 'one of the best');
export const nameWord = (n: number) => (n < 12 ? 'nobody here' : n < 35 ? 'a face they know' : n < 65 ? 'somebody to beat' : 'the one to beat');
const laneOf = (r: Racer, hurt = false): Lane => ({ car: carOf(r, hurt), skill: r.skill });
/** What a car has on the strip, with its damage and anything done to it on the quiet. */
export function carOf(c: { kind: CarKind; tune?: Tune; damage?: number }, hurt = false): Machine { const m = machine(specWith(c.kind, c.tune)); return { ...m, power: m.power * (1 - 0.35 * (c.damage ?? 0)) * (hurt ? 0.78 : 1) }; }
/** Seconds it would run with ordinary hands on the wheel. */
export const paceOf = (c: { kind: CarKind; tune?: Tune; damage?: number }) => timeOf(carOf(c), 0.5);
/** Somebody has their better and their worse nights. */
export const formOf = (sim: Sim, r: Racer) => (fixedLoser(sim) === r.id ? 0 : clamp(r.skill + (dice(sim).next() - 0.5) * 0.24, 0, 1));
const listed = (kind: string) => SHOWROOM.find(c => c.kind === kind)?.cost ?? 1800;
/** What a buyer at the meet gives for a car. */
export function resale(c: { kind: CarKind; tune?: Tune; damage?: number; paid?: number }) {
  // One bought used never fetches what was paid for it, however well it has been put right.
  const body = (c.paid === undefined ? listed(c.kind) : cleanValue(c.kind)) * (1 - (c.damage ?? 0)) * RACING.resale, held = c.paid === undefined ? body : Math.min(body, c.paid * 0.75);
  return Math.min(RACING.most, Math.round((held + (c.tune ? workWorth({ kind: c.kind, tune: c.tune, damage: 0, color: 0, x: 0, z: 0, yaw: 0 }) * 0.5 : 0)) / 10) * 10);
}

// ---------- tonight ----------
export const meetNow = (sim: Sim): Meet | null => { const m = of(sim).meet; return m && sim.now() >= m.from && sim.now() < m.until ? m : null; };
/** What the player can still win tonight. */
export const room = (m: Meet) => Math.max(0, RACING.cap - Math.max(0, m.won));
export const limitOf = (sim: Sim) => RACING.limit + of(sim).name * RACING.more;
const known = (sim: Sim, n: number) => { const x = of(sim); x.name = clamp(x.name + n, 0, 100); };
/** Everything won and lost goes through here, so that the night's limit counts all of it. */
function gain(sim: Sim, m: Meet, n: number) { const got = n > 0 ? Math.min(n, room(m)) : n; m.won += got; sim.state.dirty = Math.max(0, sim.state.dirty + got); if (got > 0) sim.bump('earned', got); sim.bump('racing', got); return got; }

function nextUp(sim: Sim, m: Meet, wait = 0.55) {
  const l = m.who.filter(id => id !== of(sim).on?.id), a = pick(sim, l), same = l.filter(b => b !== a && isBike(racerOf(sim, b).kind) === isBike(racerOf(sim, a).kind)); if (!same.length) { const cars = l.filter(q => !isBike(racerOf(sim, q).kind)); m.next = { a: cars[0], b: cars[1], at: sim.now() + wait }; return; }
  m.next = { a, b: pick(sim, same), at: sim.now() + wait };
}
/** Sets up tonight's meet, or decides there is none. */
export function plan(sim: Sim, force = false) {
  const x = of(sim), s = sim.state, all = spotsIn(sim.city), d = dice(sim); if (!all.length) return;
  if (!force && s.day - x.last < 2 && d.next() > RACING.odds) return;
  const from = s.day * 24 + RACING.from, was = x.meet?.spot ?? -1, choice = all.map((_, i) => i).filter(i => i !== was || all.length === 1), cars = x.racers.filter(r => !r.gang && !isBike(r.kind)), bikes = x.racers.filter(r => isBike(r.kind)), gangs = x.racers.filter(r => r.gang && !outfitOf(sim, r.gang)?.gone);
  const some = <T>(l: T[], n: number) => { const o = [...l], out: T[] = []; while (o.length && out.length < n) out.push(o.splice(Math.floor(d.next() * o.length), 1)[0]); return out; }, who = [...some(cars, 4), ...some(gangs, 2), ...some(bikes, 2)].map(r => r.id);
  const m: Meet = { spot: choice[Math.floor(d.next() * choice.length)], from, until: from + RACING.lasts, who, won: 0, raced: [], trouble: null, drive: null, drove: false, next: { a: -1, b: -1, at: 0 }, book: false, took: 0, sore: null, seen: false };
  // One thing at most goes wrong in a night, and nothing on the first.
  if (x.known && d.next() < 0.5) {
    const is = (['raid', 'sore', 'sabotage', 'fixed'] as const)[Math.floor(d.next() * 4)], own = who.filter(id => !isBike(x.racers[id].kind));
    m.trouble = { is, who: own[Math.floor(d.next() * own.length)], at: from + 2 + d.next() * 3, done: false, told: false };
  }
  x.meet = m; x.last = s.day; x.heard = force; nextUp(sim, m); m.next.at = from + 0.4;
  if (m.trouble?.is === 'fixed') { const [a, b] = who.filter(id => !isBike(x.racers[id].kind)).sort((p, q) => x.racers[q].skill - x.racers[p].skill); m.trouble.who = a; m.next = { a, b, at: from + 1 }; }
}
const fixedLoser = (sim: Sim) => { const m = of(sim).meet, t = m?.trouble; return t?.is === 'fixed' && !t.done && m!.next.a === t.who ? t.who : -1; };
/** What the player is told about a meet, once they know somebody. */
export const meetText = (sim: Sim, m: Meet) => { const h = m.from - sim.now(); return `${h > 0 ? 'Racing tonight from 8 PM' : 'They are racing right now'} at ${spotOf(sim, m).name}`; };
/** Whether this person would have heard: whoever works on cars, crews, and some who are out at night. */
export const wouldKnow = (sim: Sim, p: { id: number; job: string; lot: number; crew: unknown }) => { const b = sim.bizAt(p.lot), k = b && p.job === 'owner' ? sim.kind(b) : null; return k === 'garage' || k === 'chop' || k === 'gas' || sim.state.x.rivals.crews.some(c => c.boss === p.id) || (p.job === 'street' && p.id % 5 === 2); };
/** Asks somebody where the racing is. */
export function askAbout(sim: Sim, p: { rel: number }): Result {
  const x = of(sim), m = x.meet, cost = p.rel >= 5 || x.name >= RACING.told ? 0 : RACING.tip; if (m && x.heard && sim.now() < m.until) return ok(`"You heard. ${meetText(sim, m)}."`);
  if (!m || sim.now() >= m.until) return no(sim.state.hour < 12 ? '"Ask me after lunch. Nobody knows this early."' : '"Nothing tonight. They were out last night."');
  if (sim.state.dirty < cost) return no(`"That's worth ${money(cost)} to you, isn't it?"`); sim.state.dirty -= cost; x.heard = x.known = true; return ok(`"You didn't hear it from me. ${meetText(sim, m)}."`);
}
/** Somebody in the crowd says what is going around. */
export function askAround(sim: Sim): Result {
  const m = meetNow(sim); if (!m) return no('Nobody is here.'); if (sim.state.dirty < RACING.ask) return no(`You need ${money(RACING.ask)}.`); sim.state.dirty -= RACING.ask; const t = m.trouble; if (t) t.told = true;
  if (!t || t.done) return ok(`"Quiet night. ${cap(racerName(sim, racerOf(sim, m.who[0])))} is ${skillWord(racerOf(sim, m.who[0]).skill)}, if you want to know."`); const n = racerName(sim, racerOf(sim, t.who));
  return ok(t.is === 'raid' ? '"There was a police car round the corner twice. I wouldn\'t stay late."' : t.is === 'sore' ? `"Beat ${n} and see if you get paid. I didn't."` : t.is === 'sabotage' ? '"Somebody was standing by your car a while. I\'d look it over before I raced it."' : `"Watch ${n} in the next one. They're lying down, and somebody is paying for it."`);
}

// ---------- the player's own races ----------
/** How much a win brings for each dollar bet. Whoever has the slower car, or the worse name, gets better odds. */
export const payRate = (sim: Sim, e: Entry, r: Racer) => clamp(1 + (timeOf(carOf(e), of(sim).form) - timeOf(carOf(r), r.skill)) * RACING.handicap, ...RACING.pays);
const round5 = (n: number) => Math.round(n / 5) * 5;
export const winOf = (sim: Sim, m: Meet, e: Entry, r: Racer, bet: number) => Math.min(room(m), round5(bet * payRate(sim, e, r)));
/** Why somebody won't race the player at all, or null. */
export function refusesRace(sim: Sim, m: Meet, e: Entry | null, r: Racer): string | null {
  if (!e) return 'Bring a car, and park it here'; if (isBike(e.kind) !== isBike(r.kind)) return isBike(r.kind) ? 'Only races motorcycles' : 'Only races cars';
  if (m.raced.includes(r.id)) return 'Has raced you tonight'; if (e.damage > 0.7) return 'Your car is too far gone'; if (r.gang && (outfitOf(sim, r.gang).war || sim.state.hostility[r.gang] > 60)) return 'Has nothing to say to you'; return null;
}
/** Somebody only puts up their car now and then, and never a gang's. */
export const forCars = (sim: Sim, r: Racer) => !r.gang && r.id % 2 === 1 && sim.state.day - of(sim).slip >= RACING.slips;
/** Agrees on a race. The bet is on the table from here on. `warned` says that the player was told in so many words that they can lose their car. */
export function agree(sim: Sim, e: Entry, r: Racer, stake: Stake, bet = 0, warned = false): Result {
  const x = of(sim), m = meetNow(sim); if (!m) return no('The meet is over.'); const why = refusesRace(sim, m, e, r); if (why) return no(`${why}.`); let pays = 0;
  if (stake === 'cash') { if (!RACING.bets.includes(bet) || bet > limitOf(sim)) return no('"I don\'t know you well enough for that."'); if (room(m) < 25) return no('"You\'ve taken enough off us tonight."'); if (sim.state.dirty < bet) return no(`You need ${money(bet)}.`); pays = winOf(sim, m, e, r, bet); sim.state.dirty -= bet; m.won -= bet; }
  if (stake === 'car') { if (!forCars(sim, r)) return no('"Not for my car."'); if (!e.bought || !me(sim).ride) return no('"It has to be yours to lose."'); if (!warned) return no('Lose, and your car is gone.'); x.slip = sim.state.day; }
  const t = m.trouble, hurt = t?.is === 'sabotage' && !t.done && m.raced.length > 0; if (hurt) t!.done = true;
  x.on = { id: r.id, stake, bet, pays, drive: null, hurt }; m.raced.push(r.id); return ok('');
}
/** The player looks their car over before a race. */
export function checkCar(sim: Sim): Result {
  const m = meetNow(sim), t = m?.trouble; if (!m) return no('There is nobody here.');
  if (t?.is === 'sabotage' && !t.done && (m.raced.length > 0 || t.told)) { t.done = true; known(sim, 3); return ok('A fuel line has been cut half through. You tape it up. Now you know, and they know you know'); } return ok('Everything is where it should be');
}
/** Something to notice about the car, for whoever looks. */
export const looksWrong = (sim: Sim) => { const m = meetNow(sim), t = m?.trouble; return t?.is === 'sabotage' && !t.done && m!.raced.length > 0; };
export interface Outcome { won: boolean; foul: boolean; blown: boolean; /** How good the start and changes were, 0 to 1. */ hands: number; /** Seconds or meters apart, as text. */ by: string }
/** Settles a race the player drove. Returns what to tell them, and what the street has to see to. */
export function settle(sim: Sim, o: Outcome): { text: string; good: boolean; sore?: number; prize?: Racer; gone?: boolean } {
  const x = of(sim), on = x.on, m = x.meet; x.on = null; if (!on || !m) return { text: '', good: false }; const r = racerOf(sim, on.id), who = racerName(sim, r); sim.bump('races'); if (o.won) sim.bump('racesWon');
  x.form = clamp(x.form + (o.won ? 0.07 : -0.05), 0.15, 0.95); if (o.won) r.beaten++; else r.lost++;
  if (on.drive) return settleDrive(sim, m, on.drive, r, o);
  known(sim, o.won ? (on.stake === 'respect' ? 4 : 3) + (r.skill > 0.6 ? 2 : 0) + (on.stake === 'car' ? 6 : 0) : o.foul ? -3 : -1);
  if (!o.won) {
    const how = o.foul ? 'You jumped the start' : o.blown ? 'Your engine let go' : `${cap(who)} beat you ${o.by}`;
    if (on.stake === 'car') { me(sim).ride = null; sim.bump('carsLost'); return { text: `${how}. ${cap(who)} drives off in your car`, good: false, gone: true }; }
    return { text: `${how}.${on.bet ? ` ${money(on.bet)} gone` : ''}`, good: false };
  }
  if (r.gang) { const h = sim.state.hostility; h[r.gang] = clamp(h[r.gang] + 2, 0, 100); }
  if (on.stake === 'car') { sim.bump('carsWon'); x.prize = r.id; return { text: `You beat ${who} ${o.by}. The car is yours`, good: true, prize: r }; }
  if (on.stake === 'respect') return { text: `You beat ${who} ${o.by}. People saw that`, good: true };
  sim.state.dirty += on.bet; m.won += on.bet; const t = m.trouble;
  if (t?.is === 'sore' && !t.done && (t.who === r.id || m.raced.length > 2)) { t.done = true; m.sore = { id: r.id, cash: on.pays }; return { text: `You beat ${who} ${o.by}. "You cheated. I'm not paying you anything."`, good: false, sore: r.id }; }
  if (r.gang) sim.state.gangCash[r.gang] = Math.max(0, sim.state.gangCash[r.gang] - on.pays);
  return { text: `You beat ${who} ${o.by}. ${money(gain(sim, m, on.pays))} for you`, good: true };
}
/** The sore loser is on the ground, and pays after all. Or the player let it go. */
export function squareUp(sim: Sim, beaten: boolean): Result { const m = of(sim).meet, s = m?.sore; if (!m || !s) return no(''); m.sore = null; if (!beaten) { known(sim, -2); return ok(`${cap(racerName(sim, racerOf(sim, s.id)))} keeps your ${money(s.cash)}. People noticed`); } known(sim, 2); return ok(`You take the ${money(gain(sim, m, s.cash))} you were owed`); }
/** A car won: sold on the spot, or kept in place of the player's own, which is sold instead. */
export function takePrize(sim: Sim, r: Racer, keep: boolean): Result {
  const x = of(sim), m = x.meet, f = me(sim), was = f.ride; if (!m || x.prize !== r.id) return no(''); x.prize = null;
  const sold = keep ? (was ? { kind: was.kind as CarKind, tune: was.tune, damage: was.damage, paid: was.paid } : null) : { kind: r.kind, tune: r.tune, damage: 0 }, got = sold ? gain(sim, m, resale(sold)) : 0;
  if (keep) f.ride = { kind: r.kind, color: r.color, damage: 0, reg: { none: true }, x: was?.x ?? 0, z: was?.z ?? 0, yaw: was?.yaw ?? 0, tune: { ...r.tune, parts: { ...r.tune.parts } } };
  // They turn up in something plainer next time.
  r.tune = { paint: r.tune.paint, parts: { engine: 1 } }; return ok(keep ? `It's yours${got ? `, and somebody gives you ${money(got)} for the old one` : ''}` : `Sold on the spot for ${money(got)}`);
}
/** A car won, driven to one of the player's places instead. */
export function stowPrize(sim: Sim, r: Racer, place: number): Result {
  const x = of(sim); if (x.prize !== r.id) return no('');
  const a = putAway(sim, place, { kind: r.kind, color: r.color, damage: 0, tune: r.tune, reg: { none: true } }); if (!a.ok) return a;
  x.prize = null; r.tune = { paint: r.tune.paint, parts: { engine: 1 } }; return a;
}

// ---------- driving for somebody ----------
/** The gang that counts the player as one of theirs, from all the driving. */
export function markedBy(sim: Sim): Gang | 0 { const x = of(sim), n = [0, 0, 0, 0, 0]; for (const d of x.drives) if (sim.state.day - d.day < RACING.lately) n[d.gang]++; const g = n.findIndex(v => v >= RACING.marked); return g > 0 ? (g as Gang) : 0; }
/** Whether a gang would let the player drive for them. */
export function wouldAsk(sim: Sim, g: Gang): boolean {
  const o = outfitOf(sim, g), m = markedBy(sim); if (!o || o.gone || o.war || !knownGang(sim, g) || sim.state.hostility[g] >= RACING.angry || (m && m !== g)) return false;
  return (tieOf(sim, g).face >= CHAIN.trusted || atPeace(sim, g)) && !sim.state.x.barter.dues.some(d => d.gang === g && d.n > 0);
}
const crewAsks = (c: CornerCrew, stage: number, loyalty: number) => !c.hustle && stage >= 1 && loyalty >= 45;
/** Somebody at the meet may want a driver. Decided when the player turns up. */
export function arrive(sim: Sim) {
  const x = of(sim), m = meetNow(sim); if (!m || m.seen) return; m.seen = x.known = x.heard = true;
  const gangs = ([1, 2, 3, 4] as Gang[]).filter(g => wouldAsk(sim, g)), crews = x.cover ? [] : friendsOf(sim).filter(({ c, r }) => crewAsks(c, r.stage, r.loyalty)), all = [...gangs.map(gang => ({ gang, c: null as CornerCrew | null })), ...crews.map(({ c }) => ({ gang: 0 as const, c }))]; if (!all.length) return;
  const by = pick(sim, all), rivals = m.who.map(id => racerOf(sim, id)).filter(r => !isBike(r.kind) && r.gang !== by.gang); if (!rivals.length) return;
  // They want the race that means something: another gang's driver, if there is one.
  const foe = rivals.find(r => r.gang && by.gang && fighting(sim, by.gang, r.gang)) ?? rivals.find(r => r.gang) ?? pick(sim, rivals), stage = by.c ? riseOf(sim, by.c)!.stage : 2, bet = by.c ? 150 + 150 * stage : 300 + 100 * Math.floor(dice(sim).next() * 5);
  const car = by.gang ? gangCar(by.gang, 2) : { kind: 'sedan' as CarKind, tune: { paint: 0, rims: 2, parts: { engine: 1 + stage, tires: 1 } } as Tune };
  const paying = by.gang ? ([1, 2, 3, 4] as Gang[]).filter(q => q !== by.gang && knownGang(sim, q) && !outfitOf(sim, q).gone && (q === foe.gang || fighting(sim, q, by.gang as Gang))) : [], fix = paying.length && roll(sim, 0.4) ? { gang: pick(sim, paying), cash: round5(bet * RACING.thrown), yes: false } : null;
  m.drive = { gang: by.gang, crew: by.c?.corner ?? -1, bet, share: by.c ? RACING.crewShare : RACING.share, ...car, color: 0, against: foe.id, fix };
}
export const driveFor = (sim: Sim, d: Drive) => (d.gang ? low(sim, d.gang) : called(sim, crewOn(sim, d.crew)!));
const crewOn = (sim: Sim, corner: number) => sim.state.x.rivals.crews.find(c => c.corner === corner);
export function takeDrive(sim: Sim): Result {
  const x = of(sim), m = meetNow(sim), d = m?.drive; if (!m || !d || m.drove) return no('They found somebody else.'); m.drove = true; m.raced.push(d.against); x.on = { id: d.against, stake: 'cash', bet: d.bet, pays: Math.min(room(m), Math.round(d.bet * d.share)), drive: d, hurt: false };
  if (d.gang) {
    const was = markedBy(sim); x.drives.push({ gang: d.gang, day: sim.state.day }); x.drives = x.drives.filter(q => sim.state.day - q.day < RACING.lately);
    if (markedBy(sim) === d.gang) { if (!was) sim.say(`You drive for ${low(sim, d.gang)} so often that people count you as theirs. No other gang will ask, and the ones they fight remember`, 'bad'); const h = sim.state.hostility; for (const g of [1, 2, 3, 4] as Gang[]) if (g !== d.gang && fighting(sim, g, d.gang)) h[g] = clamp(h[g] + RACING.theirs, 0, 100); }
  }
  return ok('');
}
function settleDrive(sim: Sim, m: Meet, d: Drive, r: Racer, o: Outcome): { text: string; good: boolean } {
  const x = of(sim), s = sim.state, foe = racerName(sim, r), h = s.hostility; if (o.won) known(sim, 4); else known(sim, o.foul ? -3 : -1); m.drive = null; sim.bump('drives');
  if (!d.gang) {
    const c = crewOn(sim, d.crew), v = c && riseOf(sim, c); if (!c || !v) return { text: '', good: false }; const name = called(sim, c);
    const moved = tally(sim, c);
      if (o.won) { jobDone(sim, c, true); like(v, 4); return { text: `You beat ${foe} ${o.by} for ${name}. Your share is ${money(gain(sim, m, d.bet * d.share))}, and they won't stop talking about it${moved()}`, good: true }; }
    jobDone(sim, c, false); const cash = d.bet + (o.blown ? RACING.engine : 0); x.cover = { corner: d.crew, cash, until: sim.now() + 72 }; return { text: `${o.foul ? 'You jumped the start' : o.blown ? 'You ruined their engine' : `${cap(foe)} beat you ${o.by}`}. ${cap(name)} lost ${money(cash)} on you. Cover it within three days, or they will remember${moved()}`, good: false };
  }
  const g = d.gang; if (r.gang) { h[r.gang] = clamp(h[r.gang] + (o.won ? 3 : 0), 0, 100); const pot = Math.min(d.bet, s.gangCash[o.won ? r.gang : g]); s.gangCash[g] += o.won ? pot : -pot; s.gangCash[r.gang] += o.won ? -pot : pot; }
  if (o.won) {
    warm(sim, g, CHAIN.sold); h[g] = clamp(h[g] - 5, 0, 100); s.x.rivals.word = Math.min(100, s.x.rivals.word + RIVALS.kept / 4); helpedRival(sim, g); let more = '';
    if (d.fix?.yes) { h[d.fix.gang] = clamp(h[d.fix.gang] + 15, 0, 100); more = `. ${cap(low(sim, d.fix.gang))} paid for something else, and want their money back`; }
    return { text: `You beat ${foe} ${o.by} for ${low(sim, g)}. Your share is ${money(gain(sim, m, d.bet * d.share))}${more}`, good: true };
  }
  const owed = Math.round((d.bet * RACING.owed + (o.blown ? RACING.engine : 0)) / RACING.days) * RACING.days; s.x.barter.dues.push({ gang: g, n: owed / RACING.days, until: sim.now() + RACING.days * 24 }); warm(sim, g, -4);
  let more = ''; if (d.fix?.yes) {
    more = `. ${money(gain(sim, m, d.fix.cash))} changes hands where nobody looks`; const odd = RACING.caught + (o.foul || o.blown || o.hands < 0.45 ? RACING.plain : 0); sim.bump('thrown');
    if (roll(sim, odd)) x.thrown.push({ gang: g, by: d.fix.gang, due: sim.now() + 14 + dice(sim).next() * 24 });
  }
  return { text: `${o.foul ? 'You jumped the start' : o.blown ? 'You ruined their engine' : `${cap(foe)} beat you ${o.by}`}. You owe ${low(sim, g)} ${money(owed)}, ${money(owed / RACING.days)} a day${more}`, good: false };
}
/** What is still owed to a gang, from losing a race of theirs or from a deal at a table. */
export const debtTo = (sim: Sim, g: Gang) => sim.state.x.barter.dues.filter(d => d.gang === g && d.n > 0).reduce((n, d) => n + d.n * Math.max(1, Math.ceil((d.until - sim.now()) / 24)), 0);
export function payDebt(sim: Sim, g: Gang): Result {
  const n = debtTo(sim, g), s = sim.state; if (!n) return no('You owe them nothing.'); if (s.dirty < n) return no(`You need ${money(n)}.`);
  s.dirty -= n; s.gangCash[g] += n; s.x.barter.dues = s.x.barter.dues.filter(d => d.gang !== g || d.n <= 0); warm(sim, g, 3); return ok('"We\'re square. That\'s how it should be."');
}
export function coverLoss(sim: Sim): Result {
  const x = of(sim), q = x.cover, c = q && crewOn(sim, q.corner), r = c && riseOf(sim, c); if (!q || !c || !r) return no('Nobody is waiting for money.'); if (sim.state.dirty < q.cash) return no(`You need ${money(q.cash)}.`);
  sim.state.dirty -= q.cash; x.cover = null; like(r, 6); return ok('"You didn\'t have to. We won\'t forget it."');
}

// ---------- everybody else's races ----------
/** The odds of one of them winning, from a number of races nobody drives. */
export function chanceOf(sim: Sim, a: Racer, b: Racer): number { const r = new Rng(a.id * 31 + b.id * 7 + 3); let n = 0; for (let i = 0; i < 40; i++) { const f = (s: number) => clamp(s + (r.next() - 0.5) * 0.24, 0, 1); n += 1 - runRace({ ...laneOf(a), skill: f(a.skill) }, { ...laneOf(b), skill: f(b.skill) }, r, 1 / 20).won; } return clamp(n / 40, 0.06, 0.94); }
/** What a dollar on somebody brings back, the dollar included. */
export const oddsOn = (chance: number) => Math.max(1.05, Math.round(((1 - RACING.house) / chance) * 20) / 20);
export interface Bet { on: number; cash: number; odds: number }
export function placeBet(sim: Sim, on: number, cash: number, odds: number): Bet | Result {
  const m = meetNow(sim); if (!m) return no('The meet is over.'); if (m.book) return no("You're taking bets tonight, not making them."); if (cash > limitOf(sim)) return no('"Too much for me to cover."'); if (room(m) < 25) return no('"You\'ve had your luck for tonight."'); if (sim.state.dirty < cash) return no(`You need ${money(cash)}.`);
  sim.state.dirty -= cash; m.won -= cash; sim.bump('raceBets'); return { on, cash, odds };
}
/** After a race between two others: pays the player's bet, does the book, and lines up the next. Returns what to say. */
export function afterRace(sim: Sim, a: number, b: number, won: 0 | 1, bet: Bet | null): { text: string; good: boolean } {
  const x = of(sim), m = x.meet; if (!m) return { text: '', good: true }; const w = won ? b : a, l = won ? a : b, t = m.trouble; let text = `${cap(racerName(sim, racerOf(sim, w)))} beat ${racerName(sim, racerOf(sim, l))}`, good = true;
  if (t?.is === 'fixed' && t.who === a) t.done = true;
  if (bet) { if (bet.on === w) { sim.state.dirty += bet.cash; m.won += bet.cash; const got = gain(sim, m, Math.round(bet.cash * (bet.odds - 1))); text += `. Your bet pays ${money(got)}`; } else { text += `. ${money(bet.cash)} gone`; good = false; } }
  if (m.book) {
    // Most nights the losers pay the winners and some of it stays. Now and then everybody was right.
    const d = dice(sim), handle = RACING.handle[0] + x.name * RACING.handle[1], n = Math.round(handle * (RACING.keep + (d.next() - 0.45) * 0.35)), got = gain(sim, m, n); m.took += got; sim.bump('raceBook'); text += got >= 0 ? `. The book keeps ${money(got)}` : `. The book pays out ${money(-got)}`; good = got >= 0;
    if (sim.state.dirty < 50) { m.book = false; text += '. You can\'t cover any more bets'; }
  }
  nextUp(sim, m); return { text, good };
}
/** Runs the next race of the others with nobody watching closely. */
export function runNext(sim: Sim): { text: string; good: boolean; won: number } { const m = of(sim).meet!, { a, b } = m.next, p = racerOf(sim, a), q = racerOf(sim, b), r = runRace({ car: carOf(p), skill: formOf(sim, p) }, { car: carOf(q), skill: formOf(sim, q) }, dice(sim)); return { ...afterRace(sim, a, b, r.won, null), won: r.won ? b : a }; }
export function openBook(sim: Sim): Result {
  const m = meetNow(sim); if (!m) return no('The meet is over.'); if (of(sim).name < RACING.book) return no('"Who are you to hold our money?"'); if (sim.state.dirty < RACING.float) return no(`You need ${money(RACING.float)} on you to cover the bets.`);
  if (room(m) < 25) return no('"You\'ve taken enough off us tonight."'); m.book = !m.book; return ok(m.book ? 'You take the bets from now on. Stay where people can find you.' : 'You close the book.');
}
/** Police turn up. What the player had going on is over. */
export function raided(sim: Sim) { const x = of(sim), m = x.meet; if (!m) return; if (m.trouble) m.trouble.done = true; m.until = Math.min(m.until, sim.now()); m.book = false; m.drive = null; sim.report(`Police broke up a street race at ${spotOf(sim, m).name}`); }

function ready(sim: Sim) {
  const x = of(sim);
  if (!x.racers.length) {
    const r = new Rng((sim.city.seed ^ 0x7ace) >>> 0), names = r.shuffle([...FIRST]), sur = makeNamer(r); x.seed = r.state;
    REGULARS.forEach(([kind, tune, skill], id) => x.racers.push({ id, name: names[id], kind, color: r.int(0, 40), tune: structuredClone(tune), skill, gang: 0, look: r.int(0, 1e6), beaten: 0, lost: 0 }));
    for (const g of [1, 2, 3, 4] as Gang[]) x.racers.push({ id: x.racers.length, name: sur.first(), color: 0, ...gangCar(g, g % 2 ? 1 : 2), skill: 0.45 + r.next() * 0.35, gang: g, look: r.int(0, 1e6), beaten: 0, lost: 0 });
  }
  // The game was closed in the middle of a race, which counts as driving off.
  if (x.on) { const o = settle(sim, { won: false, foul: false, blown: false, hands: 0, by: 'by a mile' }); if (o.text) sim.say(o.text, 'bad'); }
}
function hour(sim: Sim) {
  const x = of(sim), s = sim.state, now = sim.now(), t = x.meet?.trouble;
  // With the player elsewhere it happens all the same.
  if (t?.is === 'raid' && !t.done && now >= t.at + 1) raided(sim); if (x.meet && now >= x.meet.until) { if (x.prize !== null) { const r = racerOf(sim, x.prize), to = withRoom(sim)[0], kept = to ? stowPrize(sim, r, to.place) : null, a = kept?.ok ? kept : takePrize(sim, r, false); if (a.text) sim.say(a.text, 'good'); } if (x.meet.sore) x.meet.sore = null; x.heard = false; if (s.hour >= 12) x.meet = null; }
  if (Math.floor(s.hour) === 12) plan(sim);
  if (x.meet && !x.heard && x.name >= RACING.told && Math.floor(s.hour) === 18) { x.heard = true; sim.say(`${meetText(sim, x.meet)}. It's under Racing on your phone`, 'good'); }
  for (const t of x.thrown.filter(q => now >= q.due)) {
    x.thrown = x.thrown.filter(q => q !== t); const o = outfitOf(sim, t.gang), r = s.x.rivals; if (o.gone || o.war) continue; r.word = Math.max(0, r.word - RACING.word); warm(sim, t.gang, -CHAIN.vouch); s.hostility[t.gang] = clamp(s.hostility[t.gang] + RACING.fury, 0, 100);
    const text = `${the(sim, t.gang)} found out that ${low(sim, t.by)} paid you to lose. Your word is ${wordName(r.word)}`; sim.say(text, 'bad'); sim.report(text);
    if (!breakDeals(sim, t.gang, 'you threw their race') && !o.wants && !r.talk) { o.wants = { kind: 'peace', against: 0, until: now + 72 }; sim.say('They want to hear it from you, at a table', 'bad'); }
  }
  const q = x.cover; if (q && now >= q.until) { const c = crewOn(sim, q.corner), r = c && riseOf(sim, c); x.cover = null; if (c && r?.standing === 'with') { r.grudges.help = s.day; like(r, -10); sim.say(`${cap(called(sim, c))} are still out ${money(q.cash)} from the race you lost for them`, 'bad'); } }
}
export const racing = {
  fresh: (): Racing => ({ racers: [], name: 0, form: 0.4, meet: null, heard: false, known: false, last: -9, slip: -99, seed: 1, on: null, drives: [], thrown: [], prize: null, cover: null }),
  ready, hour,
} satisfies Feature<Racing>;
