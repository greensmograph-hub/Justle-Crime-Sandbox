import { money } from '../core/money';
import { Rng, clamp } from '../core/rng';
import { makeNamer } from '../world/names';
import type { Lot } from '../world/city';
import { acquit, heldIn, inJail, memberOf } from './crew';
import { evidence } from './feds';
import type { Feature } from './features';
import { law } from './laws';
import { pinch } from './rivals';
import { remember } from './bosses';
import { WAYS, addCase } from './ways';
import type { Gang, Person, Result, Sim } from './sim';

/**
 * The precincts. Each district has one named detective. Any officer still takes a small bribe for three days, but a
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
/**
 * What drives a detective. Temper is how they talk and what a deal costs; motive is what they want, and it is shuffled
 * every new game. The county sheriff has none. See detective.ts for what each does about it.
 */
export type Motive = 'take' | 'crusader' | 'climber' | 'crew';
export const MOTIVES: Record<Motive, { label: string; note: string; rumor: string }> = {
  take: { label: 'On the take', note: 'Sells protection and tips, and leans on you if you stop paying', rumor: '"Everybody on this block pays that one something."' },
  crusader: { label: 'Crusader', note: 'Takes no money and builds cases, but goes hard at violent gangs', rumor: '"Turned down an envelope in front of the whole diner. Twice."' },
  climber: { label: 'Climber', note: 'Wants headlines: hand them rivals, or you are the arrest', rumor: '"That one checks the paper for their own name."' },
  crew: { label: 'Runs their own crew', note: 'Friendly, takes a cut, and may sell you out', rumor: '"Nice as anything. So were the last people who did business with them."' },
};
export interface Officer {
  motive?: Motive; /** Whether the player has found the motive out. */ known?: boolean; /** How hard they are looking at the player, 0 to 100. */ lean?: number;
  first: string; last: string; look: number; temper: Temper; rel: number; favors: number; progress: number; met: boolean;
  /** Hour the deal runs out. */ until: number; told: boolean; chatDay: number; giftDay: number; callDay: number; /** No deals before this day. */ grudge: number; /** Out in the county. */ sheriff?: true; /** Shopkeepers who can put in a word. */ knows: number[];
}
export interface Precincts { officers: Officer[] }
const ok = (text: string): Result => ({ ok: true, text }), no = (text: string): Result => ({ ok: false, text });

/** Every detective, by district. They are worked out from the city the first time anybody asks. */
export function officers(sim: Sim): Officer[] {
  const p = sim.state.x.precinct; if (p.officers.length) return p.officers.every(o => o.motive || o.sheriff) ? p.officers : motives(sim, p.officers);
  const rng = new Rng(sim.state.seed ^ 0x5e29ea7), names = makeNamer(rng), tempers = rng.shuffle<Temper>(['greedy', 'upright', 'careful', 'loud', 'greedy', 'careful']);
  p.officers = sim.city.districts.map((d, i) => ({
    first: names.first(), last: names.surname(), look: rng.int(0, 1e6), temper: tempers[i % tempers.length], rel: 0, favors: 0, progress: 0, met: false, until: 0, told: true, chatDay: 0, giftDay: 0, callDay: 0, grudge: 0, ...(d.id === sim.city.country?.district && { sheriff: true as const }),
    knows: rng.shuffle(sim.state.people.filter(q => q.job === 'owner' && sim.district(q.lot) === d.id).map(q => q.id)).slice(0, 5),
  }));
  return motives(sim, p.officers);
}
/** Deals the motives out. Also run on a save from before there were any. Home never gets the one who cannot be paid. */
function motives(sim: Sim, all: Officer[]) {
  const rng = new Rng(sim.state.seed ^ 0x0de7ec7), deck = rng.shuffle<Motive>(['take', 'crusader', 'climber', 'crew']);
  const home = sim.state.biz.find(b => b.faction === 0), near = home ? sim.district(home.lot) : 0;
  all.forEach((o, i) => { if (!o.sheriff) o.motive ??= deck[i % deck.length]; });
  if (all[near]?.motive === 'crusader') all[near].motive = 'take';
  return all;
}
export const officerOf = (sim: Sim, district: number) => officers(sim)[district];
export const rankName = (o: Officer) => `${o.sheriff ? 'Sheriff' : 'Detective'} ${o.last}`;

/** Shops in a district where somebody can stand on the pavement, the same ones all game: the detective's beat first, then ward politics. */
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

// ---------- what the rest of the game asks ----------
/** Whether the detective of this district is being paid. */
export const paidOff = (sim: Sim, district: number) => { const o = sim.state.x.precinct.officers[district]; return !!o && o.until + PRECINCT.grace > sim.now(); };
/** Whether officers here overlook small crimes. Not while the whole ward is up in arms. */
export const looksAway = (sim: Sim, district: number) => paidOff(sim, district) && sim.state.heat[district] < PRECINCT.limit;
export function dealCost(sim: Sim, o: Officer) { const n = PRECINCT.base + PRECINCT.place * Math.max(0, sim.owned().length - 1) + PRECINCT.corner * sim.corners(0); return Math.round((n * TEMPERS[o.temper].cost * sim.bend('bribe')) / 10) * 10; }
export const dealDays = (sim: Sim, o: Officer) => TEMPERS[o.temper].days * law(sim).deal;

// ---------- getting to know them ----------
function warm(sim: Sim, o: Officer, n: number) {
  o.met = true; o.rel = clamp(o.rel + n, -50, 50); if (n <= 0) return; o.progress += n;
  while (o.progress >= PRECINCT.favor) { o.progress -= PRECINCT.favor; if (o.favors < 3) { o.favors++; sim.say(`${rankName(o)} owes you a favor`, 'good'); } }
}
export function chatWith(sim: Sim, o: Officer): Result {
  if (o.chatDay === sim.state.day) return no('You already caught up today.'); o.chatDay = sim.state.day; if (o.rel < -20) return no(`${rankName(o)} has nothing to say to you.`);
  warm(sim, o, PRECINCT.chat); if (o.rel >= 8) o.known = true; return ok('"Long shift. Quiet is how I like it."');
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
  if (o.motive === 'crusader') return `${rankName(o)} does not take money.`;
  if (o.grudge > sim.state.day) return `An officer went down here. Nobody in this precinct will talk about money until day ${o.grudge}.`;
  const need = TEMPERS[o.temper].trust; return o.rel < need ? `They need to trust you more: ${need}, and you have ${o.rel}.` : null;
}
export function strikeDeal(sim: Sim, district: number): Result {
  const o = officerOf(sim, district), why = refusal(sim, o), cost = dealCost(sim, o), s = sim.state; if (why) return no(why);
  if (o.until - sim.now() > 72) return no('You are paid up. Come back closer to the day.'); if (s.dirty < cost) return no(`It takes ${money(cost)} in cash.`);
  s.dirty -= cost; const from = Math.max(o.until, sim.now()); o.until = from + dealDays(sim, o) * 24; o.told = false; s.bribedUntil[district] = Math.max(s.bribedUntil[district], o.until);
  s.heat[district] = Math.max(0, s.heat[district] - 25); warm(sim, o, 2); sim.bump('deals');
  if (o.temper === 'loud') evidence(sim, 'bribe', `${rankName(o)} bragged about your money`, 0.35);
  return ok(`${sim.city.districts[district].name} is taken care of for ${dealDays(sim, o)} days.`);
}
/** Favors a detective on the payroll will do. */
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
/** A detective who trusts the player enough to take money makes the case against a captain disappear. It needs no deal, only a favor. */
export function loseCase(sim: Sim, district: number, p: Person): Result {
  const o = officerOf(sim, district), s = sim.state, why = refusal(sim, o), cost = loseCost(sim, o, p); if (!captainsHeld(sim, district).includes(p)) return no(`${p.first} is not in a cell here.`);
  if (why) return no(why); if (o.favors < 1) return no('They owe you nothing right now.'); if (s.dirty < cost) return no(`It takes ${money(cost)} in cash.`);
  o.favors--; s.dirty -= cost; acquit(sim, p); sim.bump('lostCases');
  if (o.temper === 'loud') evidence(sim, 'bribe', `${rankName(o)} joked about a missing file`, 0.35);
  return ok(`"Funny, I can't find the file on ${p.first} anywhere." ${p.first} is out, with nothing on record.`);
}
/** Rival shops here that a raid could hit. */
export const targetsIn = (sim: Sim, district: number) => sim.state.biz.filter(b => b.faction > 0 && b.status === 'gang' && !sim.offline(b) && sim.district(b.lot) === district);
export function raidRival(sim: Sim, district: number, /** A complaint from a clean owner, which costs nothing. */ free_ = false): Result {
  const o = officerOf(sim, district), R = PRECINCT.raid, s = sim.state, all = targetsIn(sim, district); if (!free_ && !paidOff(sim, district) && o.motive !== 'crusader') return no('Not without a deal.');
  if (!all.length) return no('No rival has a shop open here.'); if (!free_ && o.favors < R.favors) return no(`That is worth ${R.favors} favors.`);
  if (!free_) o.favors -= R.favors; const b = sim.rng.pick(all), f = b.faction as Gang, name = sim.lotName(b.lot); b.closedUntil = sim.now() + R.shut; s.gangCash[f] = Math.max(0, s.gangCash[f] - R.cash); s.hostility[f] = clamp(s.hostility[f] + R.anger, 0, 100);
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
} satisfies Feature<Precincts>;
