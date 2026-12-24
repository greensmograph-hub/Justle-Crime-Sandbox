/**
 * Taxis: what a ride costs, who drives, and what a driver puts up with and remembers. A ride under way is part of the save.
 * The street side (waving one down, the way there, the back seat) is src/game/taxi.ts.
 */
import { Rng, clamp } from '../core/rng';
import { makeNamer } from '../world/names';
import type { City } from '../world/city';
import { outOfTown } from '../world/country';
import { ITEMS, ITEM_KEYS, type Gang, type Item } from './data';
import { loadOf, pushed } from './dolly';
import type { Feature } from './features';
import { contraband } from './laws';
import { BIG, tipped, unitsNear } from './missions';
import { within, type Hours } from './schedule';
import type { Person, Result, Sim } from './sim';
import { knownGang } from './unlocks';

export const TAXI = {
  /** Dollars to sit down, metres to the dollar after that, and how much more late at night. */ start: 5, per: 40, late: 1.5, night: [22, 5] as Hours,
  /** On top of that for a ride out of town or back (the tunnel charge or the bridge toll), the hours it takes, and how much longer a taxi takes to come out to the county. */ tunnel: 20, tunnelHours: 1 / 3, away: 0.35,
  /** Metres a second from door to door, corners and all. Skipping ahead moves the clock on by the way left at this speed. */ pace: 8.5,
  /** Hours on the clock until a called one sets off, and how much longer when every driver is off. One real second is 0.05 hours. */ wait: [0.3, 0.7], relief: 0.6,
  /** Real seconds one waits at the curb. */ stays: 60,
  /** How many drivers there are, and how many taxis are out by day in a city of 7 by 7 blocks. */ drivers: 9, out: 4, /** Of those out by day, how many work late. */ owls: 3, /** How many of the ones driving about have somebody in them. */ taken: 0.35,
  /** Hours a driver stays home after being robbed or dragged out. */ home: 48,
  /** What a good tip comes to, against the fare and at least. A small one is half that. */ tip: 0.6, least: 8,
  /** The chance of noticing anything illegal, more for each piece, and the most. */ spot: 0.12, each: 0.02, most: 0.6,
  /** Trust: a ride paid for, a good tip, what they saw, being stiffed, being robbed. At `never` they won't take the player again. */ paid: 1, tipped: 4, saw: -6, stiffed: -12, robbed: -25, never: -10,
  /** Heat when a driver talks about what they saw, and the chance they ring it in on the spot. */ heat: 4, rings: 0.35,
  /** Trust at which a driver has something useful to say, and how often anybody does. */ friend: 6, rumor: 0.35,
};
export interface Driver { /** Their number among the people, once the player has ridden with them. */ who: number; /** Not working until this hour. */ off: number }
export interface Trip {
  /** Which driver, or -1 for one from another part of town. */ driver: number; to: { x: number; z: number }; label: string;
  /** The fare agreed for the whole way, and how much of the way is done, 0 to 1. */ fare: number; done: number; /** Asked to stop early, so only what the meter shows is owed. */ cut?: boolean;
  /** Whether the driver has seen something they shouldn't have. Unset until they have had the chance. */ saw?: boolean; /** Standing at the curb, waiting to be paid. */ there?: boolean; /** An empty hand truck riding in the trunk. */ dolly?: number; /** Which way the car faces, for a save. */ yaw?: number;
}
export interface Taxis {
  drivers: Driver[]; /** One on its way: where to, and when it sets off. */ call: { x: number; z: number; due: number; driver: number } | null; trip: Trip | null;
  /** Everything ever paid in fares, tips left out. A company the player owns would take its share where this is added up, in `settle`. */ takings: number;
}

const ok = (text: string): Result => ({ ok: true, text }), no = (text: string): Result => ({ ok: false, text });
export const taxis = (sim: Sim) => sim.state.x.taxi;
export const isLate = (sim: Sim) => within(sim.state.hour, TAXI.night);
/** The whole fare for this many metres by street, at this time of day. */
export const fareFor = (metres: number, late: boolean, tunnel = false) => Math.round((TAXI.start + metres / TAXI.per + (tunnel ? TAXI.tunnel : 0)) * (late ? TAXI.late : 1));
/** What the meter shows part of the way there. */
export const meter = (t: Trip) => { const first = Math.min(t.fare, TAXI.start); return Math.min(t.fare, Math.floor(first + (t.fare - first) * clamp(t.done, 0, 1))); };
export const goodTip = (fare: number) => Math.max(TAXI.least, Math.round(fare * TAXI.tip));
export const smallTip = (fare: number) => Math.max(2, Math.round(goodTip(fare) / 2));
/** Hours on the clock for this many metres. */
export const hoursFor = (sim: Sim, metres: number) => (metres / TAXI.pace / sim.options.day) * 24;

// ---------- the drivers ----------
/** Those who would drive now: not at home after a robbery, and late at night only a few. */
export const onDuty = (sim: Sim): number[] => taxis(sim).drivers.flatMap((d, i) => (d.off <= sim.now() && (!isLate(sim) || i < TAXI.owls) ? [i] : []));
/** How many taxis drive about, in a city of this size at this hour. */
export function outNow(sim: Sim, city: City) {
  const all = isLate(sim) ? TAXI.owls : TAXI.drivers;
  return Math.round(((TAXI.out * (city.roadX.length - 1) * (city.roadZ.length - 1)) / 49) * (isLate(sim) ? 0.4 : 1) * (onDuty(sim).length / all));
}
/** The driver as somebody the player knows. They join the city's people on the first ride, at the end of the list, so everybody else keeps their number. */
export function driverOf(sim: Sim, i: number): Person | null {
  const d = taxis(sim).drivers[i]; if (!d) return null; if (d.who >= 0) return sim.state.people[d.who];
  const rng = new Rng((sim.state.seed ^ Math.imul(i + 1, 0x3c6ef35f)) >>> 0), names = makeNamer(rng), id = sim.state.people.length, homes = sim.city.lots.filter(l => !sim.city.corners[l.corner].roads && !l.grown && !l.biz && !l.mark && !l.civic);
  const p: Person = { id, first: names.first(), last: names.surname(), family: 20000 + id, job: 'owner', lot: rng.pick(homes.length ? homes : sim.city.lots).id, rel: 0, favors: 0, progress: 0, links: [], memory: [], met: true, chatDay: -1, leanDay: -9, look: rng.int(0, 1e6), crew: null, post: -1 };
  sim.state.people.push(p); d.who = id; return p;
}
export const isDriver = (sim: Sim, p: Person) => taxis(sim).drivers.some(d => d.who === p.id);
export const driverName = (sim: Sim, i: number) => { const w = taxis(sim).drivers[i]?.who ?? -1; return w >= 0 ? sim.state.people[w].first : 'Driver'; };
/** Whether this driver has had enough of the player. */
export const wary = (sim: Sim, i: number) => { const w = taxis(sim).drivers[i]?.who ?? -1; return w >= 0 && sim.state.people[w].rel <= TAXI.never; };

// ---------- getting one ----------
/** What the player has on them that a driver might mind, by the piece. */
export const hot = (sim: Sim) => ITEM_KEYS.reduce((n, k: Item) => n + (contraband(sim, k) ? sim.state.bag[k] : 0), 0);
/** Why no driver takes the player as they are, or an empty string. */
export function refusal(sim: Sim, wanted: boolean, driver = -1): string {
  const push = pushed(sim), h = sim.state.hand;
  if (wanted) return 'Not with the police after you.';
  if (h) return `The ${sim.heldName(h).toLowerCase()} won't fit. Put it down first.`;
  if (push && loadOf(sim, push).length) return 'Not with a loaded hand truck. Leave the crates.';
  if (wary(sim, driver)) return 'I remember you. Find somebody else.';
  if (sim.state.dirty < TAXI.start) return `It's $${TAXI.start} just to sit down. Come back with cash.`;
  return '';
}
/** Orders one to a place in the street. It always comes: with nobody free, somebody drives in from further off. */
export function callTaxi(sim: Sim, at: { x: number; z: number }, wanted = false): Result {
  const t = taxis(sim); if (t.trip) return no("You're sitting in one."); if (t.call) return no('One is on its way already.');
  if (wanted) return no('"Not with the police after you." They hang up.');
  const free = onDuty(sim).filter(i => !wary(sim, i)), driver = free.length ? sim.rng.pick(free) : -1;
  t.call = { x: at.x, z: at.z, driver, due: sim.now() + sim.rng.range(TAXI.wait[0], TAXI.wait[1]) + (driver < 0 ? TAXI.relief : 0) + (outOfTown(sim.city, at.x) ? TAXI.away : 0) };
  return ok(driver < 0 ? '"Everybody is off. I\'ll send somebody over from across town."' : '"A few minutes. Wait by the curb."');
}
export function cancelCall(sim: Sim): Result { taxis(sim).call = null; return ok('"Suit yourself."'); }

// ---------- the ride ----------
/** Agrees on a fare and sets off. */
export function agree(sim: Sim, driver: number, to: { x: number; z: number }, label: string, fare: number): Result {
  if (sim.state.dirty < fare) return no(`That comes to $${fare}, and you have $${Math.floor(sim.state.dirty)}.`);
  driverOf(sim, driver); taxis(sim).call = null; taxis(sim).trip = { driver, to: { x: to.x, z: to.z }, label, fare, done: 0 }; sim.bump('taxis'); return ok(`"${label}. That'll be $${fare}."`);
}
/** Once a ride the driver may look in the mirror at the wrong moment. A driver who trusts the player minds their own business more. True if they have just seen something. */
export function glance(sim: Sim, t: Trip): boolean {
  if (t.saw !== undefined) return false; const n = hot(sim), p = driverOf(sim, t.driver);
  t.saw = n > 0 && sim.rng.chance(Math.min(TAXI.most, TAXI.spot + TAXI.each * n) * (p && p.rel >= TAXI.friend * 2 ? 0.4 : 1)); return t.saw;
}
export type Pay = 'exact' | 'small' | 'good';
/** What each way of paying comes to. */
export const dues = (t: Trip, how: Pay) => { const n = t.cut ? meter(t) : t.fare; return n + (how === 'good' ? goodTip(n) : how === 'small' ? smallTip(n) : 0); };
/**
 * Pays, and ends the ride. A driver who saw something keeps it to themselves for a good tip. Otherwise they remember it, talk
 * about it, and `rings` says they are on the phone to the police already.
 */
export function settle(sim: Sim, how: Pay, district: number): Result & { rings?: boolean } {
  const s = sim.state, x = taxis(sim), t = x.trip; if (!t) return no('You are not in a taxi.');
  const fare = dues(t, 'exact'), all = Math.min(Math.floor(s.dirty), dues(t, how)), p = driverOf(sim, t.driver), short = all < fare;
  s.dirty -= all; x.takings += Math.min(all, fare); x.trip = null; sim.bump('paidTaxi', all); sim.bump('taxiRides');
  if (short) { if (p) sim.feel(p, TAXI.stiffed / 2, 'Came up short on the fare'); return ok(`"That's all you have? Get out." $${all}`); }
  if (how === 'good') { if (p) sim.feel(p, TAXI.tipped, t.saw ? 'Tipped you to forget what you saw' : 'Tips well'); return ok(t.saw ? `$${all}. "I didn't see a thing."` : `$${all}. "Any time, friend."`); }
  if (t.saw) { if (p) sim.feel(p, TAXI.saw, 'Rode with something illegal'); sim.crime(district, TAXI.heat); return { ...ok(`$${all}. "I know what you've got on you."`), rings: sim.rng.chance(TAXI.rings) }; }
  if (p) sim.feel(p, TAXI.paid + (how === 'small' ? 1 : 0), 'Paid the fare'); return ok(`$${all}. "Mind the traffic."`);
}
/** Out of the door without paying. The street side adds the crime. */
export function stiff(sim: Sim) { const t = taxis(sim).trip, p = t && driverOf(sim, t.driver); taxis(sim).trip = null; sim.bump('taxiStiffed'); if (p) sim.feel(p, TAXI.stiffed, 'Ran off without paying'); }
/** A driver who was robbed or dragged out stays home for a while. */
export function shaken(sim: Sim, driver: number, text: string) {
  const d = taxis(sim).drivers[driver]; if (!d) return; d.off = sim.now() + TAXI.home; const p = driverOf(sim, driver)!; sim.feel(p, TAXI.robbed, text);
}
/** What is in the money bag under the seat. */
export const till = (sim: Sim) => sim.rng.int(20, 70);

// ---------- what they talk about ----------
const WARD: Record<string, string[]> = {
  downtown: ['Suits all day, tourists all night. Neither tips.', 'You could buy my house for what a parking space costs here.', 'They wash these sidewalks. Every morning. Nowhere else gets that.'],
  oldtown: ['Half these buildings are older than the city.', 'My folks met on this street. The place is a phone shop now.', 'Everybody here knows everybody. Watch what you say.'],
  projects: ['People say don\'t stop here. I never had a problem. I say hello.', 'The city promised to fix those lifts three mayors ago.', 'Best food in town, if you know which door to knock on.'],
  industrial: ['Nobody out here after six but me and the rats.', 'Used to be ten thousand jobs on this road.', 'Trucks tear this road up. Hold on.'],
  rowhouse: ['Nice and quiet. Somebody is always at the window, though.', 'Three generations to a house here, and one bathroom.', 'You can tell who made money by the front steps.'],
  suburb: ['Look at those lawns. Who has the time?', 'Fares from here always want the heat turned down.', 'Quiet. Too quiet, if you ask me.'],
};
const SMALL = ['Twelve hours I\'ve been sitting in this seat.', 'You see the game?', 'That light has been out since spring.', 'I don\'t do the airport. Don\'t ask.', 'You mind the radio? No? Good.'];
const LATE = ['Only drunks and nurses at this hour. No offense.', 'Night pays better. You see more, too.'];
/** Something heard on the job, out of what the game already knows, or nothing. */
export function rumor(sim: Sim, t: Trip): string | null {
  const s = sim.state, p = driverOf(sim, t.driver), rng = sim.rng, out: (() => string | null)[] = [];
  if (s.news.length) out.push(() => `You hear? ${rng.pick(s.news.slice(0, 4)).replace(/^Day \d+: /, '')}.`);
  out.push(() => {
    const d = rng.int(0, s.market.length - 1), m = s.market[d], k = (Object.keys(m) as Item[]).sort((a, b) => m[b]! - m[a]!)[0];
    return k ? `Everybody I drive to ${sim.city.districts[d].name} is asking for ${ITEMS[k].name.toLowerCase()}.` : null;
  });
  const angry = ([1, 2, 3, 4] as Gang[]).filter(g => g < s.hostility.length && s.hostility[g] > 40 && knownGang(sim, g)); if (angry.length) out.push(() => `The ${sim.factionName(rng.pick(angry))} were in here talking about somebody. Sounded a lot like you.`);
  // Somebody they like hears about an empty place, which is cheaper for a few days, as when a friend names one.
  if (p && p.rel >= TAXI.friend) out.push(() => {
    const near = sim.city.lots.reduce((a, b) => (Math.hypot(b.x0 - t.to.x, b.z0 - t.to.z) < Math.hypot(a.x0 - t.to.x, a.z0 - t.to.z) ? b : a)), u = unitsNear(sim, near.id, 260, k => k !== 'penthouse').filter(q => !tipped(sim, q.place)).slice(0, 20); if (!u.length) return null;
    const { place } = rng.pick(u); s.x.missions.tips[place] = sim.now() + BIG.tipHours; return `Had a landlord in here. ${sim.lotName(place)} is standing empty, and he'll take less for it this week.`;
  });
  return rng.pick(out)();
}
/** A line for the ward they are driving through. */
export function chatter(sim: Sim, t: Trip, district: number, last = ''): string {
  if (sim.rng.chance(TAXI.rumor)) { const r = rumor(sim, t); if (r) return r; }
  const s = sim.state, d = sim.city.districts[district], lines = [...(WARD[d.kind] ?? []), ...(WARD[d.kind] ?? []), ...SMALL, ...(isLate(sim) ? [...LATE, ...LATE] : [])];
  if (s.heat[district] > 35) lines.push(...Array<string>(4).fill(`Police all over ${d.name} this week. Somebody has been busy.`)); if (s.wealth[district] < 0.75) lines.push(`${d.name} is hurting. Another shop shut on my way here.`);
  return sim.rng.pick(lines.filter(l => l !== last));
}

export const taxi = {
  fresh: (): Taxis => ({ drivers: Array.from({ length: TAXI.drivers }, () => ({ who: -1, off: 0 })), call: null, trip: null, takings: 0 }),
} satisfies Feature<Taxis>;
