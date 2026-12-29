import { money } from '../core/money';
import { Rng, clamp } from '../core/rng';
import { makeNamer } from '../world/names';
import { isStation, type Lot } from '../world/city';
import { acquit, heldIn, inJail, memberOf } from './crew';
import { GANGS } from './data';
import { activePrinciple } from './gangops';
import { evidence } from './feds';
import type { Feature } from './features';
import { law } from './laws';
import { outfitOf, pinch, shopsOf } from './rivals';
import { remember } from './bosses';
import { WAYS, addCase } from './ways';
import type { Gang, Person, Result, Sim } from './sim';

/**
 * The precincts. Each district has one named sergeant. Any officer still takes a small bribe for three days, but a
 * sergeant who knows the player can be paid for weeks: their officers overlook small crimes and leave gambling alone.
 */
export type Temper = 'greedy' | 'upright' | 'careful' | 'loud';
/** cost: what a deal is multiplied by. trust: what it takes. days: how long it lasts. */
export const TEMPERS: Record<Temper, { label: string; note: string; cost: number; trust: number; days: number }> = {
  greedy: { label: 'Greedy', note: 'Easy to win over, never cheap', cost: 1.3, trust: 10, days: 14 },
  upright: { label: 'By the book', note: 'Needs a lot of trust before money comes up', cost: 1, trust: 22, days: 14 },
  careful: { label: 'Careful', note: 'Slow to trust, and keeps a deal for longer', cost: 1.1, trust: 18, days: 18 },
  loud: { label: 'Loose talker', note: 'Cheap, but federal agents hear about it', cost: 0.75, trust: 12, days: 14 },
};
export const PRECINCT = {
  /** A deal: always, for each place you hold, and for each corner. */ base: 500, place: 60, corner: 15,
  /** Hours after a deal runs out before anybody acts on it, and hours before the end that you are told. */ grace: 12, notice: 24,
  /** Heat above which they can't cover for you, and crimes too serious to overlook. */ limit: 70, serious: 14,
  gift: 100, giftTrust: 5, giftDays: 1, chat: 2, vouch: 14, favor: 12, call: 35, /** Days they won't talk after an officer goes down. */ grudge: 14,
  rounds: 24, /** Losing the case against a captain: cash, and more for each of their levels. */ lose: 200, loseLevel: 50,
  raid: { favors: 2, shut: 48, cash: 400, anger: 12, frees: 0.35 },
};
export interface Officer {
  first: string; last: string; look: number; temper: Temper; rel: number; favors: number; progress: number; met: boolean;
  /** Hour the deal runs out. */ until: number; told: boolean; chatDay: number; giftDay: number; callDay: number; /** No deals before this day. */ grudge: number; /** Out in the county. */ sheriff?: true; /** Shopkeepers who can put in a word. */ knows: number[];
  /** Rival gang currently paying off this precinct sergeant. */ gangDeal?: { gang: Gang; until: number } | null;
}
export interface Precincts { officers: Officer[] }
const ok = (text: string): Result => ({ ok: true, text }), no = (text: string): Result => ({ ok: false, text });

/** Every sergeant, by district. They are worked out from the city the first time anybody asks. */
export function officers(sim: Sim): Officer[] {
  const p = sim.state.x.precinct; if (p.officers.length) return p.officers;
  const rng = new Rng(sim.state.seed ^ 0x5e29ea7), names = makeNamer(rng), tempers = rng.shuffle<Temper>(['greedy', 'upright', 'careful', 'loud', 'greedy', 'careful']);
  p.officers = sim.city.districts.map((d, i) => ({
    first: names.first(), last: names.surname(), look: rng.int(0, 1e6), temper: tempers[i % tempers.length], rel: 0, favors: 0, progress: 0, met: false, until: 0, told: true, chatDay: 0, giftDay: 0, callDay: 0, grudge: 0, ...(d.id === sim.city.country?.district && { sheriff: true as const }),
    knows: rng.shuffle(sim.state.people.filter(q => q.job === 'owner' && sim.district(q.lot) === d.id).map(q => q.id)).slice(0, 5),
  }));
  return p.officers;
}
export const officerOf = (sim: Sim, district: number) => officers(sim)[district];
export const rankName = (o: Officer) => `${o.sheriff ? 'Sheriff' : 'Sergeant'} ${o.last}`;

/** Shops in a district where somebody can stand on the pavement, the same ones all game: the sergeant's beat first, then ward politics. */
const posts = new WeakMap<object, Lot[][]>();
export function streetPosts(sim: Sim, district: number): Lot[] {
  const { city } = sim; let all = posts.get(city);
  if (!all) posts.set(city, all = city.districts.map(d => {
    const rng = new Rng(city.seed ^ Math.imul(d.id + 3, 0x2f6e2b1)), mid = { x: d.x, z: d.z }, fit = city.lots.filter(l => !l.grown && l.biz && !l.slant && !l.mark && l.biz !== 'home' && l.biz !== 'bank'), own = fit.filter(l => city.corners[l.corner].district === d.id),
      // A district that is mostly water or grass has none, so they stand at the nearest ones over the road.
      shops = own.length ? own : [...fit].sort((a, b) => Math.hypot(a.x0 - mid.x, a.z0 - mid.z) - Math.hypot(b.x0 - mid.x, b.z0 - mid.z)).slice(0, 5), out: Lot[] = [];
    // Spread out: each next one is far from those before it, with a little chance in it.
    const gap = (l: Lot) => Math.min(...(out.length ? out : [{ x0: mid.x, z0: mid.z } as Lot]).map(o => Math.hypot(o.x0 - l.x0, o.z0 - l.z0)));
    while (out.length < 5 && out.length < shops.length) { const free = shops.filter(l => !out.includes(l)), near = !out.length; out.push(free.map(l => [l, (near ? -gap(l) : Math.min(gap(l), 90)) + rng.next() * 25] as const).sort((a, b) => b[1] - a[1])[0][0]); }
    return out;
  }));
  return all[district];
}

/** The rooms of a station house that its sergeants are dealt into, in turn, so they never all stand in one. */
const ROOMS = { precinct: ['frontdesk', 'squadroom', 'captain', 'frontdesk', 'squadroom', 'interrogation', 'squadroom', 'frontdesk'], substation: ['frontdesk', 'interrogation'] } as const;
export const POSTED = { frontdesk: 'at the front desk', squadroom: 'in the squad room', captain: "in the captain's office", interrogation: 'in the interrogation room' };
export type PostRoom = keyof typeof POSTED;
/**
 * Where a district's sergeant works: the station house nearest to it, its own if it has one. A city with no station house
 * keeps them out on the pavement. Those who share one are spread through its rooms, and `slot` sets apart two in one room.
 */
export function sergeantPost(sim: Sim, district: number): { lot: Lot; inside: boolean; slot: number; room?: PostRoom } {
  const { city } = sim, houses = city.lots.filter(isStation);
  if (!houses.length) return { lot: streetPosts(sim, district)[0], inside: false, slot: 0 };
  const nearest = (d: number) => { const own = houses.find(l => city.corners[l.corner].district === d), at = city.districts[d], far = (l: Lot) => Math.hypot(l.x0 - at.x, l.z0 - at.z); return own ?? houses.reduce((a, l) => (far(l) < far(a) ? l : a)); };
  const lot = nearest(district), before = city.districts.slice(0, district).filter((_, d) => nearest(d) === lot).length;
  const rooms: readonly PostRoom[] = ROOMS[lot.mark as keyof typeof ROOMS], at = (n: number) => rooms[n % rooms.length], room = at(before);
  return { lot, inside: true, slot: Array.from({ length: before }, (_, n) => at(n)).filter(r => r === room).length, room };
}

// ---------- what the rest of the game asks ----------
/** Rival gang currently paying off this precinct sergeant, or 0. */
export function gangPaidPrecinct(sim: Sim, district: number): Gang | 0 {
  const o = sim.state.x.precinct.officers[district];
  if (!o?.gangDeal || o.gangDeal.until <= sim.now() || outfitOf(sim, o.gangDeal.gang).gone) return 0;
  return o.gangDeal.gang;
}
/** Whether the sergeant of this district is being paid. */
export const paidOff = (sim: Sim, district: number) => { const o = sim.state.x.precinct.officers[district]; return !!o && o.until + PRECINCT.grace > sim.now(); };
/** Whether officers here overlook small crimes. Not while the whole ward is up in arms. */
export const looksAway = (sim: Sim, district: number) => paidOff(sim, district) && sim.state.heat[district] < PRECINCT.limit;
export function dealCost(sim: Sim, o: Officer) {
  const base = PRECINCT.base + PRECINCT.place * Math.max(0, sim.owned().length - 1) + PRECINCT.corner * sim.corners(0);
  const outbid = o.gangDeal && o.gangDeal.until > sim.now() && !outfitOf(sim, o.gangDeal.gang).gone ? 1.35 : 1;
  return Math.round((base * TEMPERS[o.temper].cost * outbid * sim.bend('bribe')) / 10) * 10;
}
export const dealDays = (sim: Sim, o: Officer) => TEMPERS[o.temper].days * law(sim).deal;

// ---------- getting to know them ----------
function warm(sim: Sim, o: Officer, n: number) {
  o.met = true; o.rel = clamp(o.rel + n, -50, 50); if (n <= 0) return; o.progress += n;
  while (o.progress >= PRECINCT.favor) { o.progress -= PRECINCT.favor; if (o.favors < 3) { o.favors++; sim.say(`${rankName(o)} owes you a favor`, 'good'); } }
}
export function chatWith(sim: Sim, o: Officer): Result {
  if (o.chatDay === sim.state.day) return no('You already caught up today.'); o.chatDay = sim.state.day; if (o.rel < -20) return no(`${rankName(o)} has nothing to say to you.`);
  warm(sim, o, PRECINCT.chat); return ok('"Long shift. Quiet is how I like it."');
}
export function giftTo(sim: Sim, o: Officer): Result {
  if (o.giftDay === sim.state.day) return no('Once a day. People are watching.'); if (sim.state.dirty < PRECINCT.gift) return no(`You need ${money(PRECINCT.gift)}.`);
  o.giftDay = sim.state.day; sim.state.dirty -= PRECINCT.gift; warm(sim, o, PRECINCT.giftTrust + (o.temper === 'greedy' ? 2 : o.temper === 'upright' ? -2 : 0)); return ok('"For the benevolent fund. Of course."');
}
/** Somebody they trust speaks for the player. */
export function vouchFor(sim: Sim, district: number): Officer { const o = officerOf(sim, district); warm(sim, o, PRECINCT.vouch); return o; }
/** A shopkeeper spends the favor they owe on an introduction. */
export function introduceTo(sim: Sim, p: Person, district: number): Result {
  if (p.favors < 1) return no(`${p.first} doesn't owe you a favor.`); p.favors--; sim.bump('intros');
  return ok(`${p.first} makes a call. ${rankName(vouchFor(sim, district))} knows your name now.`);
}

// ---------- the deal ----------
/** Why they won't take your money, or null when they will. */
export function refusal(sim: Sim, o: Officer): string | null {
  if (law(sim).commission) return null;
  if (o.grudge > sim.state.day) return `An officer went down here. Nobody in this precinct will talk about money until day ${o.grudge}.`;
  const need = TEMPERS[o.temper].trust; return o.rel < need ? `They need to trust you more: ${need}, and you have ${o.rel}.` : null;
}
export function strikeDeal(sim: Sim, district: number): Result {
  const o = officerOf(sim, district), why = refusal(sim, o), cost = dealCost(sim, o), s = sim.state; if (why) return no(why);
  if (o.until - sim.now() > 72) return no('You are paid up. Come back closer to the day.'); if (s.dirty < cost) return no(`It takes ${money(cost)} in cash.`);
  const wasGang = gangPaidPrecinct(sim, district);
  s.dirty -= cost; const from = Math.max(o.until, sim.now()); o.until = from + dealDays(sim, o) * 24; o.told = false; o.gangDeal = null; s.bribedUntil[district] = Math.max(s.bribedUntil[district], o.until);
  s.heat[district] = Math.max(0, s.heat[district] - 25); warm(sim, o, 2); sim.bump('deals');
  if (o.temper === 'loud') evidence(sim, 'bribe', `${rankName(o)} bragged about your money`, 0.35);
  return ok(wasGang ? `You outbid the ${sim.factionName(wasGang)} for ${rankName(o)}'s precinct. ${sim.city.districts[district].name} is yours for ${dealDays(sim, o)} days.` : `${sim.city.districts[district].name} is taken care of for ${dealDays(sim, o)} days.`);
}
/** Favors a sergeant on the payroll will do. */
export function callOff(sim: Sim, district: number): Result {
  const o = officerOf(sim, district), s = sim.state; if (!paidOff(sim, district)) return no('Not without a deal.'); if (o.callDay === s.day) return no('Once a day.'); if (o.favors < 1) return no('They owe you nothing right now.');
  o.favors--; o.callDay = s.day; s.heat[district] = Math.max(0, s.heat[district] - PRECINCT.call); return ok('"I never saw a thing. Go home."');
}
export function spareWeapon(sim: Sim, o: Officer): Result {
  const w = sim.state.weapons; if (o.favors < 1) return no('They owe you nothing right now.'); o.favors--; const first = !w.pistol; w.pistol = true; w.ammo += PRECINCT.rounds;
  return ok(first ? `A pistol from the evidence room, and ${PRECINCT.rounds} rounds. Press 3 to hold it.` : `${PRECINCT.rounds} rounds that nobody will count.`);
}
/** The player's captains in this precinct's cells. */
export const captainsHeld = (sim: Sim, district: number) => sim.crew().filter(p => inJail(sim, p) && memberOf(sim, p).captain && heldIn(sim, p) === district);
export const loseCost = (sim: Sim, o: Officer, p: Person) => Math.round(((PRECINCT.lose + PRECINCT.loseLevel * memberOf(sim, p).level) * TEMPERS[o.temper].cost * sim.bend('bribe')) / 10) * 10;
/** A sergeant who trusts the player enough to take money makes the case against a captain disappear. It needs no deal, only a favor. */
export function loseCase(sim: Sim, district: number, p: Person): Result {
  const o = officerOf(sim, district), s = sim.state, why = refusal(sim, o), cost = loseCost(sim, o, p); if (!captainsHeld(sim, district).includes(p)) return no(`${p.first} is not in a cell here.`);
  if (why) return no(why); if (o.favors < 1) return no('They owe you nothing right now.'); if (s.dirty < cost) return no(`It takes ${money(cost)} in cash.`);
  o.favors--; s.dirty -= cost; acquit(sim, p); sim.bump('lostCases');
  if (o.temper === 'loud') evidence(sim, 'bribe', `${rankName(o)} joked about a missing file`, 0.35);
  return ok(`"Funny, I can't find the file on ${p.first} anywhere." ${p.first} is out, with nothing on record.`);
}
/** Rival shops here that a raid could hit. */
export const targetsIn = (sim: Sim, district: number) => sim.state.biz.filter(b => b.faction > 0 && b.status === 'gang' && !sim.offline(b) && sim.district(b.lot) === district);
export function raidRival(sim: Sim, district: number, /** A detective taking up a clean owner's complaint: no deal and no favors needed. */ complaint = false): Result {
  const o = officerOf(sim, district), R = PRECINCT.raid, s = sim.state, shielded = gangPaidPrecinct(sim, district);
  const all = targetsIn(sim, district).filter(b => complaint || b.faction !== shielded);
  if (!complaint && !paidOff(sim, district)) return no('Not without a deal.');
  if (!all.length) return no(shielded ? `${rankName(o)} won't touch the ${sim.factionName(shielded)} while they're paying.` : 'No rival has a shop open here.'); if (!complaint && o.favors < R.favors) return no(`That is worth ${R.favors} favors.`);
  if (!complaint) o.favors -= R.favors; const b = sim.rng.pick(all), f = b.faction as Gang, name = sim.lotName(b.lot); b.closedUntil = sim.now() + R.shut; s.gangCash[f] = Math.max(0, s.gangCash[f] - R.cash); s.hostility[f] = clamp(s.hostility[f] + R.anger, 0, 100);
  const free = sim.rng.chance(R.frees); if (free) { b.faction = -1; b.status = 'free'; s.influence[sim.lot(b).corner][f] *= 0.3; }
  const held = pinch(sim, f); sim.report(`Police raided ${name}`); remember(sim, f, 'police'); addCase(sim, f, WAYS.raid); return ok(`Officers kick in the door of ${name}. ${free ? `The ${sim.factionName(f)} have lost it for good.` : 'It stays shut for two days.'}${held ? ` ${held} goes to a cell for three.` : ''}`);
}
/** An officer was killed here. Word gets round the precinct. */
export function officerDown(sim: Sim, district: number) {
  const o = officerOf(sim, district), was = paidOff(sim, district); warm(sim, o, -20); o.grudge = sim.state.day + PRECINCT.grudge;
  if (was) { o.until = 0; o.told = true; sim.state.bribedUntil[district] = 0; sim.say(`${rankName(o)} tears up your deal`, 'bad'); }
}

export const precinct = {
  fresh: (): Precincts => ({ officers: [] }),
  hour(sim) {
    sim.state.x.precinct.officers.forEach((o, d) => {
      if (o.told || !o.until || o.until - sim.now() > PRECINCT.notice) return; o.told = true;
      sim.say(`Your deal with ${rankName(o)} in ${sim.city.districts[d].name} runs out in a day`, 'bad');
    });
  },
  day(sim) {
    const s = sim.state, now = sim.now(), rng = new Rng((s.seed ^ Math.imul(s.day + 31, 0x27d4eb2d)) >>> 0);
    officers(sim).forEach((o, d) => {
      if (o.gangDeal && (o.gangDeal.until <= now || outfitOf(sim, o.gangDeal.gang).gone)) o.gangDeal = null;
      if (paidOff(sim, d) || o.gangDeal || o.grudge > s.day) return;
      // Rich gangs with shops in this ward can buy off a sergeant for 7 days (upright sergeants resist harder).
      const odds = o.temper === 'upright' ? 0.06 : o.temper === 'greedy' || o.temper === 'loud' ? 0.25 : 0.14;
      if (!rng.chance(odds)) return;
      const sponsor = GANGS
        .filter(g => !outfitOf(sim, g).gone && s.gangCash[g] >= 1200 && shopsOf(sim, g).some(b => sim.district(b.lot) === d))
        .sort((a, b) => ((activePrinciple(sim, b) === 'whitecollar' || activePrinciple(sim, b) === 'oldschool') ? 1 : 0) - ((activePrinciple(sim, a) === 'whitecollar' || activePrinciple(sim, a) === 'oldschool') ? 1 : 0) || s.gangCash[b] - s.gangCash[a])[0];
      if (!sponsor) return;
      s.gangCash[sponsor] -= 450;
      o.gangDeal = { gang: sponsor, until: now + 7 * 24 };
    });
  },
} satisfies Feature<Precincts>;
