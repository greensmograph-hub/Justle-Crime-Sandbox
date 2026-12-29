import { backing, groundOf, ringThem, squeeze } from './squeeze';
import { quiet } from './upgrades';
import { crewFull, startsOnDays } from './schedule';
import { handsOf } from './wellbeing';
import { clamp, dist2, type Rng } from '../core/rng';
import { lotOf, lotPoint, type City } from '../world/city';
import { ASKS, BAR, BIZ, CHOP_PAY, CLUB, DICE, FURN, GAMBLING, GAMES, HOUSE_LEVELS, ITEMS, KNACKS, TRAITS, type AskKind, type FurnKind, type GameKind, type Item, type Knack, type Trait } from './data';
import { CREW, arrest, away, learn } from './crew';
import type { Feature } from './features';
import { keptAt, loseCash, pocketRoom, stow, takeKept, toFloor } from './cash';
import { missingReport, rollCrook, troubleHour, type Crook } from './crooks';
import { law } from './laws';
import { paidOff } from './precinct';
import { tierOutput } from './tiers';
import type { Biz, Furn, Person, Result, Sim } from './sim';

/**
 * Gambling houses, after City of Gangsters: you own the tables and the bank, never the luck. Walk-ins bring small, steady
 * money. Regulars play on credit, and what they owe can be turned into goods, introductions, crew and businesses.
 * Plain functions over the Sim's state.
 */
export interface Den {
  /** Cash in the house, which pays the winners. */ bank: number; /** What a manager keeps in the bank, sending you the rest. */ float: number;
  /** Doors open tonight. */ open: boolean; /** Whether regulars may play on your money. */ credit: boolean; /** Reputation, 0 to 100. */ name: number;
  /** Shut by the police, or by a night it could not pay, until this hour. */ shutUntil: number;
  /** Bets on the evening game: how many, and what they come to. */ book: number; /** What each table made last night and is making tonight, by furniture id. */ last: Record<number, number>; tonight: Record<number, number>;
  /** People at the tables this hour. */ crowd: number; served: number; /** Drinks are poured freely. */ free?: boolean; /** How far the house has been built up: an index into HOUSE_LEVELS. */ level?: number;
}
export interface Gambler {
  who: number; den: number; trait: Trait; debt: number; /** How far the house trusts them: an index into GAMBLING.credit. */ tier: number;
  /** What they are up on the house since they first came. */ up: number; purse: number; here: boolean; nights: number; /** The day they hit their limit, or -1. */ stuck: number;
  leaned: boolean; /** Secretly a thief or a cheat, whether you have caught them, what they are holding of yours, what has not yet been reported missing, and whether they have had too much tonight. */ crook?: Crook | null; exposed?: boolean; stolen?: number; missing?: number; drunk?: boolean; /** What they have promised, and the hour it is due. */ promise: { ask: AskKind; due: number; chance: number; debt: number } | null;
}
export interface Gambling {
  dens: Record<number, Den>; regulars: Gambler[]; /** People thrown out, and the day they may come back. */ barred: Record<number, number>;
  /** Days each manager has spent running houses. */ days: Record<number, number>;
  /** Police on their way to a house, in hours. */ raid: { lot: number; eta: number } | null;
  /** The house police have just raided, until the street has dealt with it, or -1. */ raided: number;
  /** Cars handed over by people who owed you, waiting outside a house until you drive them. */ cars: { lot: number; kind: number }[];
}
/** The hooks the rest of the simulation calls. See features.ts. */
export const gambling = {
  fresh: (): Gambling => ({ dens: {}, regulars: [], barred: {}, days: {}, raid: null, raided: -1, cars: [] }),
  hour: sim => hourlyGambling(sim, sim.rng), day: sim => dailyGambling(sim, sim.rng), flow: (sim, hours) => flowGambling(sim, hours),
} satisfies Feature<Gambling>;

const ok = (text: string): Result => ({ ok: true, text }), no = (text: string): Result => ({ ok: false, text });
const cash = (n: number) => `${n < 0 ? '-' : ''}$${Math.abs(Math.round(n)).toLocaleString('en-US')}`;
const isGame = (k: FurnKind): k is GameKind => !!FURN[k].game;
const roll = (rng: Rng, [a, b]: readonly [number, number]) => rng.range(a, b);
const TRAIT_ODDS: [Trait, number][] = [['careless', 4], ['confident', 4], ['cautious', 3], ['sharp', 2], ['rough', 2]];

// ---------- the house ----------
export const tablesIn = (sim: Sim, lot: number) => sim.state.furn.filter(f => f.lot === lot && isGame(f.kind));
/** Places with at least one table in them. */
export const denLots = (sim: Sim) => [...new Set(sim.state.furn.filter(f => isGame(f.kind)).map(f => f.lot))].filter(l => sim.bizAt(l)?.faction === 0);
export function denAt(sim: Sim, lot: number): Den {
  return (sim.state.x.gambling.dens[lot] ??= { bank: 0, float: GAMBLING.startFloat, open: true, credit: true, name: 30, shutUntil: 0, book: 0, last: {}, tonight: {}, crowd: 0, served: 0 });
}
export const managerOf = (sim: Sim, lot: number): Person | undefined => sim.state.people.find(p => p.crew === 'manager' && p.post === lot && !away(sim, p));
export const knackOf = (p: Person): Knack => (Object.keys(KNACKS) as Knack[])[p.id % 3];
/** 1 to 3: up a step after one week in charge, and again after three. */
export const skillOf = (sim: Sim, p: Person) => { const d = sim.state.x.gambling.days[p.id] ?? 0; return d >= 21 ? 3 : d >= 7 ? 2 : 1; };
/** How much a manager's knack helps here, 0 to 0.3. */
const help = (sim: Sim, lot: number, k: Knack) => { const m = managerOf(sim, lot); return m && knackOf(m) === k ? skillOf(sim, m) * 0.1 * handsOf(sim, m) : 0; };
/** The tables that are running: only a couple, unless somebody is there to watch them. */
export const running = (sim: Sim, lot: number): Furn[] => tablesIn(sim, lot).slice(0, managerOf(sim, lot) ? GAMBLING.managed : GAMBLING.alone);
// ---------- how big the house is ----------
export const hasBar = (sim: Sim, lot: number) => sim.has(lot, 'housebar');
/** What is missing to run a house at this level, or null. */
export function levelLack(sim: Sim, lot: number, n: number): string | null {
  const L = HOUSE_LEVELS[n], have = tablesIn(sim, lot).length;
  if (n && !managerOf(sim, lot)) return 'a manager';
  if (have < L.tables) return `${L.tables} tables`;
  return L.bar && !hasBar(sim, lot) ? 'a house bar' : null;
}
/** The level a house is running at tonight, which is what it has bought unless something is missing. */
export function levelOf(sim: Sim, lot: number) { let n = sim.state.x.gambling.dens[lot]?.level ?? 0; while (n > 0 && levelLack(sim, lot, n)) n--; return n; }
export const houseLevel = (sim: Sim, lot: number) => HOUSE_LEVELS[levelOf(sim, lot)];
const tableTierBoost = (sim: Sim, lot: number) => {
  const ts = sim.state.furn.filter(f => f.lot === lot && (FURN[f.kind].game || f.kind === 'housebar'));
  return ts.length ? ts.reduce((n, f) => n + tierOutput(f.kind, f.tier), 0) / ts.length : 1;
};
const betBoost = (sim: Sim, lot: number) => houseLevel(sim, lot).bet * (hasBar(sim, lot) ? BAR.bet : 1) * tableTierBoost(sim, lot);
/** What the bartender and the other staff are paid for a night. */
export const wages = (sim: Sim, lot: number) => houseLevel(sim, lot).wage + (hasBar(sim, lot) ? BAR.wage : 0);
/** Pays for the next level out of your pockets and the cash kept in the house. */
export function raiseHouse(sim: Sim, lot: number): Result {
  const d = denAt(sim, lot), n = (d.level ?? 0) + 1, L = HOUSE_LEVELS[n]; if (!L) return no('It is as big as a house gets.');
  if (sim.bizAt(lot)?.faction !== 0) return no('Not yours.');
  const lack = levelLack(sim, lot, n); if (lack) return no(`A ${L.name.toLowerCase()} needs ${lack}.`);
  const m = managerOf(sim, lot)!; if (skillOf(sim, m) < L.skill) return no(`${m.first} needs house skill ${L.skill} to run a ${L.name.toLowerCase()}.`);
  if (sim.state.dirty + keptAt(sim, lot) < L.cost) return no(`That takes ${cash(L.cost)}, from your pockets or the cash kept here.`);
  const kept = takeKept(sim, lot, Math.min(L.cost, keptAt(sim, lot))); sim.state.dirty -= L.cost - kept; d.level = n; d.name = Math.min(100, d.name + 5);
  return ok(`${sim.lotName(lot)} is a ${L.name.toLowerCase()} now.`);
}
/** Lets the extra staff go. What was paid to build it up is gone. */
export function lowerHouse(sim: Sim, lot: number): Result {
  const d = denAt(sim, lot); if (!d.level) return no('It is only a den.');
  d.level--; return ok(`Back to a ${HOUSE_LEVELS[d.level].name.toLowerCase()}.`);
}
export const isNight = (hour: number) => hour >= GAMBLING.opens || hour < GAMBLING.closes;
/** Why a house is not taking bets, or null if it is. */
export function whyShut(sim: Sim, lot: number): string | null {
  const d = denAt(sim, lot), b = sim.bizAt(lot);
  if (!b || b.faction !== 0) return 'Not yours';
  if (d.shutUntil > sim.now() || sim.isClosed(b)) return 'Shut down';
  if (!d.open) return 'Closed by you';
  if (d.bank < 1) return 'No money in the bank';
  return isNight(sim.state.hour) ? null : `Opens at ${GAMBLING.opens - 12} pm`;
}
export const inRoom = (sim: Sim, lot: number) => sim.state.x.gambling.regulars.filter(r => r.den === lot && r.here);
export const nameWord = (n: number) => (n < 15 ? 'Nobody trusts it' : n < 40 ? 'Hardly known' : n < 70 ? 'Well known' : 'The place to be');

const reach = new WeakMap<City, Map<number, number>>();
/** Storeys of housing and work within walking distance. */
export function around(city: City, lot: number) {
  let m = reach.get(city); if (!m) reach.set(city, (m = new Map())); let n = m.get(lot);
  if (n === undefined) { const a = lotPoint(city.lots[lotOf(lot)], 0); n = 0; for (const l of city.lots) { const b = lotPoint(l, 0); if (dist2(a.x, a.z, b.x, b.z) < GAMBLING.reach ** 2) n += l.floors; } m.set(lot, n); }
  return n;
}
/** Furniture that makes people want to stay. */
const COMFORT: Partial<Record<FurnKind, number>> = { sofa: 0.08, railsofa: 0.09, chsofa: 0.1, denimsofa: 0.09, railchair: 0.06, chchair: 0.07, recliner: 0.08, vinylchair: 0.04, lamp: 0.04, cerlamp: 0.04, treelamp: 0.05, uplighter: 0.05, tv: 0.05, vidconsole: 0.06, stereorack: 0.06, table: 0.02, ovaltable: 0.03, bftable: 0.03, nightstand: 0.02, phonestand: 0.02, diamondrug: 0.05, pooltable: 0.05, arcade: 0.04 };
export function comfort(sim: Sim, lot: number) { const seen: Record<string, number> = {}; let n = 0; for (const f of sim.state.furn) if (f.lot === lot && COMFORT[f.kind] && (seen[f.kind] = (seen[f.kind] ?? 0) + 1) <= 2) n += COMFORT[f.kind]!; return Math.min(0.3, n); }
/** How many people would like to play here in an hour. */
export function pull(sim: Sim, lot: number) {
  const a = lotPoint(sim.city.lots[lotOf(lot)], 0), d = sim.district(lot), s = sim.state;
  // Houses close together split the same players.
  const rivals = denLots(sim).filter(l => { const b = lotPoint(sim.city.lots[lotOf(l)], 0); return l !== lot && dist2(a.x, a.z, b.x, b.z) < GAMBLING.reach ** 2; }).length;
  const rough = inRoom(sim, lot).filter(r => r.trait === 'rough').length;
  // Some of a club's guests try their luck too.
  return (sim.state.x.clubs.halls[lot]?.crowd ?? 0) * CLUB.gamblers + Math.max(0, around(sim.city, lot) * GAMBLING.draw * law(sim).nightlife * sim.bend('nightlife', undefined, lot) * s.wealth[d] * (1 - s.heat[d] / 160) * (0.4 + (s.x.gambling.dens[lot]?.name ?? 30) / 100) * (1 + comfort(sim, lot) + help(sim, lot, 'host')) * Math.max(0.4, 1 - rough * 0.15) * houseLevel(sim, lot).draw * (hasBar(sim, lot) ? BAR.draw : 1) / (1 + rivals * 0.6));
}

// ---------- money in and out ----------
export function putBank(sim: Sim, lot: number, n: number): Result {
  const h = sim.state.hand, held = h?.item === 'cash' ? h.n : 0;
  n = Math.floor(Math.min(n, sim.state.dirty + held)); if (n < 1) return no('No cash on you.');
  const fromArms = Math.min(n, held); if (fromArms) { h!.n -= fromArms; if (!h!.n) sim.state.hand = null; }
  // What you put in stays in: only winnings above it are bagged up at closing time.
  sim.state.dirty -= n - fromArms; const d = denAt(sim, lot); d.bank += n; d.float = Math.max(d.float, Math.floor(d.bank)); return ok(`${cash(n)} in the bank.`);
}
export function takeBank(sim: Sim, lot: number, n: number): Result {
  const d = denAt(sim, lot); n = Math.floor(Math.min(n, d.bank)); if (n < 1) return no('The bank is empty.');
  const pocket = Math.min(n, pocketRoom(sim)); d.bank -= n; sim.state.dirty += pocket; d.float = Math.min(d.float, Math.max(GAMBLING.startFloat, Math.floor(d.bank)));
  if (n > pocket) toFloor(sim, lot, n - pocket);
  return ok(n > pocket ? `Took ${cash(n)}. ${cash(n - pocket)} won't fit your pockets and is bagged up on the floor.` : `Took ${cash(n)}.`);
}
/** Everything in the house is taken, by raiders or by police. */
export function loseBank(sim: Sim, lot: number) { const club = sim.state.x.clubs.halls[lot], till = club?.till ?? 0; if (club) club.till = 0; const d = sim.state.x.gambling.dens[lot]; if (!d) return till; const n = d.bank + till; d.bank = 0; d.book = 0; return n; }

/** Whether this is the only table left in a house that still has money in it. */
export function lastTable(sim: Sim, f: Furn) { return isGame(f.kind) && (sim.state.x.gambling.dens[f.lot]?.bank ?? 0) >= 1 && tablesIn(sim, f.lot).length === 1; }
/** The most one lucky bet could cost this house tonight. */
export const worstWin = (sim: Sim, lot: number) => Math.round(Math.max(0, ...running(sim, lot).map(f => { const g = GAMES[f.kind as GameKind]; return f.kind === 'cardtable' ? 0 : f.kind === 'bookdesk' ? 1000 : g.bet[1] * g.pays * (f.kind === 'dicetable' ? g.seats : 1); })));

/** Pays a winner from the bank. A house that can't is finished for the night, and everybody hears of it. */
function payOut(sim: Sim, lot: number, f: Furn, n: number, g?: Gambler) {
  const d = denAt(sim, lot), paid = Math.min(n, Math.max(0, d.bank)); d.bank -= paid; d.tonight[f.id] = (d.tonight[f.id] ?? 0) - paid;
  if (paid > n - 0.5) { if (n >= 400) { d.name = Math.min(100, d.name + 6); sim.say(`${g ? sim.name(sim.state.people[g.who]) : 'Somebody'} won ${cash(n)} at ${sim.lotName(lot)}`, 'bad'); } return; }
  d.name = Math.max(0, d.name - 25); d.shutUntil = sim.now() + 20;
  if (g) sim.feel(sim.state.people[g.who], -10, "Your house couldn't pay what they won");
  sim.say(`The bank at ${sim.lotName(lot)} ran dry. A winner went short by ${cash(n - paid)} and the house is shut for the night.`, 'bad');
}
/** A bet of this size from a regular. Their own cash goes first, then yours if you allow it. Returns what they could cover. */
function stake(sim: Sim, d: Den, g: Gambler, bet: number) {
  if (g.purse >= bet) return bet;
  if (!d.credit || !TRAITS[g.trait].borrow || g.promise) return Math.floor(g.purse);
  return Math.min(bet, Math.floor(g.purse + GAMBLING.credit[g.tier] - g.debt));
}
/** Takes a lost bet. Only real cash reaches the bank; the rest is written down. */
function lose(sim: Sim, lot: number, f: Furn, bet: number, g?: Gambler) {
  const d = denAt(sim, lot), real = g ? Math.min(g.purse, bet) : bet; if (g) { g.purse -= real; g.debt += bet - real; g.up -= bet; }
  d.bank += real; d.tonight[f.id] = (d.tonight[f.id] ?? 0) + real; return real;
}
/** A win pays off what they owe before anything leaves the bank. */
function win(sim: Sim, lot: number, f: Furn, n: number, g?: Gambler) {
  if (!g) return payOut(sim, lot, f, n);
  g.up += n; const off = Math.min(g.debt, n); g.debt -= off; if (n - off >= 1) { g.purse += n - off; payOut(sim, lot, f, n - off, g); }
}

// ---------- a night at the tables ----------
function hourlyGambling(sim: Sim, rng: Rng) {
  const s = sim.state, G = s.x.gambling, lots = denLots(sim); if (!lots.length && !G.regulars.length) return;
  const h = Math.floor(s.hour + 1e-6) % 24;
  for (const lot of lots) {
    const d = denAt(sim, lot);
    if (h === GAMBLING.opens) startNight(sim, rng, lot, d);
    if (h === GAMBLING.settles) settleBook(sim, rng, lot, d);
    if (h === GAMBLING.closes) closeUp(sim, lot, d);
    if (whyShut(sim, lot)) { d.crowd = 0; continue; }
    playHour(sim, rng, lot, d, h);
  }
}
function startNight(sim: Sim, rng: Rng, lot: number, d: Den) {
  d.tonight = {}; d.served = 0; d.book = 0; if (whyShut(sim, lot)) return;
  const s = sim.state;
  for (const r of s.x.gambling.regulars) if (r.den === lot) {
    r.here = r.stuck < 0 && rng.chance(0.7); if (!r.here) continue;
    const p = s.people[r.who], shop = p.job === 'owner' ? sim.bizAt(p.lot) : undefined; r.nights++;
    r.purse = Math.round(rng.range(40, 150) * (shop ? 1.8 : 1) * s.wealth[sim.district(p.lot)]);
    // A shopkeeper with a habit takes some of it out of the till.
    if (shop && shop.faction !== 0 && shop.till > 300) shop.till -= r.purse * 0.25;
  }
}
function playHour(sim: Sim, rng: Rng, lot: number, d: Den, h: number) {
  const tables = running(sim, lot), b = sim.bizAt(lot)!, want = pull(sim, lot) * (h >= 20 || h < 1 ? 1.15 : 0.75), edge = 1 - help(sim, lot, 'eye'), rich = betBoost(sim, lot);
  const waiting = inRoom(sim, lot).filter(r => r.stuck < 0); let walk = Math.round(want * rng.range(0.8, 1.2)), playing = 0;
  for (const f of tables) {
    const g = GAMES[f.kind as GameKind];
    if (f.kind === 'bookdesk') { if (h >= GAMBLING.opens && h < GAMBLING.settles) { const n = Math.min(8, Math.round(want * 0.6)); for (let i = 0; i < n; i++) d.book += Math.round(roll(rng, g.bet) * rich); playing += Math.min(2, n); } continue; }
    // Drinks from the racks make people stay longer and bet more.
    const seats: (Gambler | undefined)[] = [];
    while (seats.length < g.seats && (waiting.length || walk > 0)) { const r = waiting.length && (walk <= 0 || rng.chance(0.6)) ? waiting.shift() : undefined; if (!r) walk--; seats.push(r); }
    if (f.kind === 'cardtable' && seats.length < 2) { for (const r of seats) if (r) waiting.push(r); continue; }
    playing += seats.length; const drunk = drinks(d, b, seats.length) * rich;
    if (f.kind === 'cardtable') cards(sim, rng, lot, d, f, seats, drunk);
    else if (f.kind === 'dicetable') dice(sim, rng, lot, d, f, seats, drunk, edge);
    else for (const r of seats) {
      if (d.shutUntil > sim.now()) break;
      const t = r && TRAITS[r.trait], bet0 = Math.round(roll(rng, g.bet) * (t?.bet ?? 1) * drunk * (r?.drunk ? 1.5 : 1)), bet = r ? stake(sim, d, r, bet0) : bet0; if (bet < 5) { if (r) tapped(sim, r); continue; }
      if (rng.chance(g.win * edge * (f.kind === 'blackjack' ? t?.win ?? 1 : 1) * (r?.crook === 'cheat' ? 1.35 : 1))) win(sim, lot, f, Math.round(bet * g.pays), r); else lose(sim, lot, f, bet, r);
    }
  }
  troubleHour(sim, rng, lot, d, help(sim, lot, 'eye'));
  d.crowd = playing; d.name = Math.min(100, d.name + playing * 0.03);
  const under = lot > 999 ? 0.75 : 1; // out of sight in a cellar or upstairs, it takes longer for word to reach the police
  sim.crime(sim.district(lot), playing * GAMBLING.heat * under * houseLevel(sim, lot).heat * (1 - help(sim, lot, 'quiet') * 1.5)); sim.bump('bets', playing);
}
/** Everybody puts in, one of them takes it, and the house keeps its cut. Losers on credit are covered by the bank. */
function cards(sim: Sim, rng: Rng, lot: number, d: Den, f: Furn, seats: (Gambler | undefined)[], drunk: number) {
  const g = GAMES.cardtable, ante = roll(rng, g.bet) * drunk, bets = seats.map(r => { const n = Math.round(ante * (r ? TRAITS[r.trait].bet : 1)); return r ? stake(sim, d, r, n) : n; });
  seats.forEach((r, i) => { if (r && bets[i] < 5) tapped(sim, r); });
  const live = seats.map((r, i) => ({ r, bet: bets[i] })).filter(x => x.bet >= 5); if (live.length < 2) return;
  const best = rng.weighted(live.map(x => [x, x.r ? (TRAITS[x.r.trait].win * (x.r.crook === 'cheat' ? 1.35 : 1)) ** 2 : 1] as [typeof x, number])), pot = live.reduce((n, x) => n + x.bet, 0);
  for (const x of live) if (x !== best) lose(sim, lot, f, x.bet, x.r);
  win(sim, lot, f, Math.round(pot - best.bet - pot * g.cut!), best.r);
}
/** One shooter, and everybody's money rides on the same rolls, so the whole table wins or loses together. A cheat slips in loaded dice. */
function dice(sim: Sim, rng: Rng, lot: number, d: Den, f: Furn, seats: (Gambler | undefined)[], drunk: number, edge: number) {
  const g = GAMES.dicetable, chance = g.win * edge + (seats.some(r => r?.crook === 'cheat') ? DICE.loaded : 0); let passes = 0;
  for (let i = 0; i < DICE.rolls; i++) if (rng.chance(chance)) passes++;
  const share = (passes * g.pays - (DICE.rolls - passes)) / DICE.rolls;
  for (const r of seats) {
    if (d.shutUntil > sim.now()) break;
    const n = Math.round(roll(rng, g.bet) * (r ? TRAITS[r.trait].bet : 1) * drunk * (r?.drunk ? 1.5 : 1)), bet = r ? stake(sim, d, r, n) : n; if (bet < 5) { if (r) tapped(sim, r); continue; }
    const net = Math.round(bet * share); if (net > 0) win(sim, lot, f, net, r); else if (net < 0) lose(sim, lot, f, -net, r);
  }
}
function drinks(d: Den, b: Biz, people: number) {
  d.served += people / (d.free ? 3 : 6); const k: Item | null = b.store.topshelf >= 1 ? 'topshelf' : b.store.hooch >= 1 ? 'hooch' : null; if (!k) { d.served = Math.min(d.served, 1); return 1; }
  while (d.served >= 1 && b.store[k] >= 1) { d.served--; b.store[k]--; } return (k === 'topshelf' ? 1.3 : 1.15) * (d.free ? 1.15 : 1);
}
/** Out of cash. If they owe as much as the house will lend, they have to settle up before they play again. */
function tapped(sim: Sim, r: Gambler) {
  r.here = false; if (r.debt < GAMBLING.credit[r.tier] - 5 || r.stuck >= 0) return;
  r.stuck = sim.state.day; const p = sim.state.people[r.who];
  sim.say(`${sim.name(p)} owes you ${cash(r.debt)} at ${sim.lotName(r.den)} and is out of credit. Time to talk.`, 'good');
}
function settleBook(sim: Sim, rng: Rng, lot: number, d: Den) {
  const f = running(sim, lot).find(x => x.kind === 'bookdesk'); if (!f || d.book < 1 || d.shutUntil > sim.now()) { d.book = 0; return; }
  const n = d.book, g = GAMES.bookdesk; d.book = 0;
  // Most of the neighbourhood backs the same side, so one result settles most of the money.
  const loyal = rng.range(0.6, 0.9), side = rng.chance(g.win * (1 - help(sim, lot, 'eye'))) ? loyal : 1 - loyal, out = Math.round(n * side * g.pays), back = n - Math.round(n * side);
  d.bank += back; d.tonight[f.id] = (d.tonight[f.id] ?? 0) + back; if (out > 0) payOut(sim, lot, f, out);
  const net = back - out; if (Math.abs(net) > 60) sim.say(`The evening game is over. The book at ${sim.lotName(lot)} ${net > 0 ? 'made' : 'lost'} ${cash(Math.abs(net))}.`, net > 0 ? 'good' : 'bad');
}
function closeUp(sim: Sim, lot: number, d: Den) {
  const total = Object.values(d.tonight).reduce((a, b) => a + b, 0), played = Object.keys(d.tonight).length > 0; d.crowd = 0;
  for (const r of sim.state.x.gambling.regulars) if (r.den === lot) { r.here = false; r.drunk = false; }
  missingReport(sim, lot);
  const bill = played ? running(sim, lot).reduce((n, f) => n + GAMES[f.kind as GameKind].upkeep, 0) + wages(sim, lot) : 0; d.bank = Math.max(0, d.bank - bill);
  d.last = d.tonight; d.tonight = {}; const m = managerOf(sim, lot); let sent = '';
  if (m) {
    if (played) learn(sim, m, CREW.learn.night, 'nights');
    sim.state.x.gambling.days[m.id] = (sim.state.x.gambling.days[m.id] ?? 0) + 1;
    // Short of the float, the manager takes from the cash kept here, then from your pockets.
    const lack = Math.floor(Math.min(d.float - d.bank, keptAt(sim, lot) + Math.max(0, sim.state.dirty - 200)));
    if (lack > 0) { const kept = takeKept(sim, lot, lack), own = lack - kept; sim.state.dirty -= own; d.bank += lack; if (own > 0) sent = ` ${m.first} took ${cash(own)} from you for the bank.`; }
    // Managers see who is taking the house for a ride.
    const bad = sim.state.x.gambling.regulars.find(r => r.den === lot && !r.promise && ((r.trait === 'sharp' && r.nights > 2 && r.up > 100) || (r.trait === 'rough' && r.nights === 3)));
    if (bad) sim.say(`${m.first} thinks you should throw ${sim.name(sim.state.people[bad.who])} out of ${sim.lotName(lot)}. ${TRAITS[bad.trait].note}.`);
  }
  // Takings above what stays in the bank are real bundles of bills, sitting in the house until somebody moves them.
  const over = Math.floor(d.bank - d.float);
  if (over >= 50) { d.bank -= over; const where = stow(sim, lot, over); sent += ` ${cash(over)} in cash is ${where} there.`; }
  if (played) { sim.bump('gambling', total - bill); sim.say(`${sim.lotName(lot)} ${total - bill >= 0 ? 'made' : 'lost'} ${cash(Math.abs(total - bill))} last night.${sent}`, total - bill >= 0 ? 'good' : 'bad'); }
}

// ---------- the morning after ----------
function dailyGambling(sim: Sim, rng: Rng) {
  const s = sim.state, G = s.x.gambling, lots = denLots(sim); if (!lots.length && !G.regulars.length && !Object.keys(G.dens).length) return;
  for (const k in G.dens) if (!lots.includes(Number(k)) && G.dens[k].bank < 1) delete G.dens[k];
  for (const k in G.barred) if (G.barred[k] <= s.day) delete G.barred[k];
  // Regulars from before there were thieves turn out to be whoever they are.
  for (const r of G.regulars) if (r.crook === undefined) r.crook = rollCrook(rng);
  for (const lot of lots) {
    const d = denAt(sim, lot), mine = G.regulars.filter(r => r.den === lot), seats = running(sim, lot).reduce((n, f) => n + GAMES[f.kind as GameKind].seats, 0);
    if (d.open && d.bank > 0 && Object.keys(d.tonight).length && mine.length < Math.min(houseLevel(sim, lot).regulars, Math.ceil(seats * 0.8)) && rng.chance(0.35 + d.name / 200)) join(sim, rng, lot);
    raids(sim, rng, lot, d);
  }
  for (const r of [...G.regulars]) {
    const p = s.people[r.who]; if (p.crew || !lots.includes(r.den)) { if (!r.promise) { G.regulars = G.regulars.filter(x => x !== r); continue; } }
    if (r.promise) { if (r.promise.due <= sim.now()) comeThrough(sim, rng, r); }
    else if (r.stuck >= 0 && s.day - r.stuck > GAMBLING.patience && rng.chance(GAMBLING.runs)) skip(sim, r);
  }
}
/** Somebody from the neighbourhood starts coming every night. */
function join(sim: Sim, rng: Rng, lot: number) {
  const G = sim.state.x.gambling, a = lotPoint(sim.city.lots[lotOf(lot)], 0), known = new Set(G.regulars.map(r => r.who));
  const near = sim.state.people.filter(p => { if (p.crew || p.job === 'gang' || p.job === 'gone' || known.has(p.id) || G.barred[p.id] || p.rel < -15) return false; const b = lotPoint(sim.city.lots[lotOf(p.lot)], 0), shop = p.job === 'owner' ? sim.bizAt(p.lot) : null; return dist2(a.x, a.z, b.x, b.z) < 160 ** 2 && (!shop || (shop.faction === -1 && shop.status === 'free' && sim.kind(shop) !== 'bank')); });
  if (!near.length) return;
  const p = rng.weighted(near.map(q => [q, q.job === 'owner' ? 2 : 1] as [Person, number])); p.met = true;
  G.regulars.push({ who: p.id, den: lot, trait: rng.weighted(TRAIT_ODDS), crook: rollCrook(rng), debt: 0, tier: 0, up: 0, purse: 0, here: false, nights: 0, stuck: -1, leaned: false, promise: null });
  sim.say(`${sim.name(p)}${p.job === 'owner' ? `, who runs ${sim.lotName(p.lot)},` : ''} is a regular at ${sim.lotName(lot)} now`);
}

// ---------- police ----------
export function raidRisk(sim: Sim, lot: number) { const d = sim.district(lot); if (law(sim).gaming || paidOff(sim, d)) return 0; return clamp((sim.state.heat[d] - GAMBLING.raidHeat) / 160, 0, 0.35) * quiet(sim, lot) * (sim.state.bribedUntil[d] > sim.now() ? 0.25 : 1); }
function raids(sim: Sim, rng: Rng, lot: number, d: Den) {
  const G = sim.state.x.gambling, b = sim.bizAt(lot)!; if (G.raid || !d.open || d.shutUntil > sim.now() || !Object.keys(d.tonight).length || !rng.chance(raidRisk(sim, lot))) return;
  G.raid = { lot, eta: GAMBLING.warning };
  if (sim.guards(b).length || sim.has(lot, 'camera') || managerOf(sim, lot)) sim.say(`Police are on their way to ${sim.lotName(lot)}. Two hours to close the doors or empty the bank.`, 'bad');
}
function flowGambling(sim: Sim, h: number) {
  const G = sim.state.x.gambling, r = G.raid; if (!r || (r.eta -= h) > 0) return;
  G.raid = null; const d = denAt(sim, r.lot), b = sim.bizAt(r.lot); if (!b || b.faction !== 0 || !tablesIn(sim, r.lot).length) return;
  sim.state.heat[sim.district(r.lot)] = Math.max(0, sim.state.heat[sim.district(r.lot)] - 25);
  if (!d.open) { sim.say(`Police searched ${sim.lotName(r.lot)} and found a quiet room.`, 'good'); return; }
  G.raided = r.lot; const lost = loseBank(sim, r.lot) + loseCash(sim, r.lot), t = tablesIn(sim, r.lot).sort((x, y) => FURN[y.kind].cost - FURN[x.kind].cost)[0];
  sim.state.furn = sim.state.furn.filter(f => f !== t); d.shutUntil = sim.now() + 48; d.crowd = 0; const club = sim.state.x.clubs.halls[r.lot]; if (club) { club.shutUntil = d.shutUntil; club.crowd = 0; } d.name = Math.max(0, d.name - 15); for (const g of inRoom(sim, r.lot)) g.here = false;
  sim.bump('denRaids'); const boss = managerOf(sim, r.lot); if (boss) arrest(sim, boss);
  sim.say(`Police raided ${sim.lotName(r.lot)}. They took ${cash(lost)} and the ${FURN[t.kind].name.toLowerCase()}. Shut for two days.`, 'bad');
}

// ---------- what people owe ----------
export const debtorOf = (sim: Sim, p: Person) => sim.state.x.gambling.regulars.find(r => r.who === p.id);
/** How deep somebody is in: -1 for pocket change, then 0 to 2. */
export function depth(debt: number) { const [a, b, c] = GAMBLING.credit; return debt >= c * 0.9 ? 2 : debt >= b * 0.9 ? 1 : debt >= a * 0.6 ? 0 : -1; }
const GOODS: Item[][] = [['hooch', 'weed', 'hot'], ['topshelf', 'burners', 'ids'], ['gold', 'chains', 'sheets']];
const goodsFor = (r: Gambler, debt: number) => { const list = GOODS[Math.max(0, depth(debt))], item = list[r.who % 3]; return { item, n: Math.max(1, Math.round((debt * 1.1) / ITEMS[item].price)) }; };
export interface Ask { kind: AskKind; label: string; note: string; chance: number; days: number }
export function chanceOf(sim: Sim, r: Gambler, k: AskKind) { return clamp(ASKS[k].chance + sim.state.people[r.who].rel * 0.005 + (r.leaned ? GAMBLING.leanBonus : 0) - backing(sim, shopOf(sim, r)), 0.1, 0.97); }
/** The debtor's own business, if they run one. */
export const shopOf = (sim: Sim, r: Gambler) => (sim.state.people[r.who].job === 'owner' ? sim.bizAt(sim.state.people[r.who].lot) : undefined);
/** Everything this person could offer for what they owe right now. */
export function asksFor(sim: Sim, r: Gambler): Ask[] {
  const p = sim.state.people[r.who], deep = depth(r.debt), shop = p.job === 'owner' ? sim.bizAt(p.lot) : undefined, free = !!shop && shop.faction === -1 && shop.status === 'free', out: Ask[] = [];
  if (r.promise || r.debt < 1) return out;
  const add = (kind: AskKind, label: string, note = '') => out.push({ kind, label, note, chance: chanceOf(sim, r, kind), days: ASKS[kind].days });
  add('cash', 'Pay me in cash', `about ${cash(r.debt * 0.75)}`); if (deep < 0) return out;
  const who = vouch(sim, p); if (who) add('intro', `Introduce me to ${sim.name(who)}`, sim.lotName(who.lot));
  const g = goodsFor(r, r.debt); add('goods', `Get me ${g.n} ${ITEMS[g.item].name.toLowerCase()}`, `worth ${cash(g.n * ITEMS[g.item].price)}`);
  if (free && !shop.protect && sim.control(sim.lot(shop).corner) === 0) add('protect', 'Pay me protection from now on');
  add('car', 'Hand over your car', deep > 0 ? 'something quick' : 'nothing special');
  if (deep >= ASKS.crew.tier && p.job === 'street' && !crewFull(sim)) add('crew', 'Come and work for me', 'joins your crew');
  if (deep >= ASKS.front.tier && free) add('front', `Make ${sim.lotName(p.lot)} my front`);
  if (deep >= ASKS.shop.tier && free) add('shop', `Sign ${sim.lotName(p.lot)} over to me`, `worth ${cash(sim.buyValue(shop))}`);
  return out;
}
/** The most useful shopkeeper they could put in a word with. */
function vouch(sim: Sim, p: Person) { return p.links.filter(l => l.good).map(l => sim.state.people[l.id]).filter(q => q.job === 'owner' && !q.crew && q.rel < sim.trustFor('deal', q) + 4 && (sim.bizAt(q.lot)?.faction ?? 1) === -1).sort((a, b) => value(sim, b) - value(sim, a))[0]; }
const value = (sim: Sim, p: Person) => { const b = sim.bizAt(p.lot); return b ? BIZ[sim.kind(b)].value : 0; };

export function ask(sim: Sim, r: Gambler, kind: AskKind): Result {
  const p = sim.state.people[r.who], a = asksFor(sim, r).find(x => x.kind === kind); if (!a) return no(`${p.first} can't do that.`);
  r.promise = { ask: kind, due: sim.now() + a.days * 24, chance: a.chance, debt: r.debt }; r.debt = 0; r.here = false;
  return ok(`"Give me ${a.days === 1 ? 'a day' : `${a.days} days`}. I'll sort it out."`);
}
/** Wipe the slate and lend them more. It costs you what they owed, and next time they will owe enough to matter. */
export function forgive(sim: Sim, r: Gambler): Result {
  const p = sim.state.people[r.who]; if (r.promise || r.debt < 1) return no('They owe you nothing.');
  const was = r.debt; r.debt = 0; r.stuck = -1; r.leaned = false; if (was >= GAMBLING.credit[r.tier] * 0.6) r.tier = Math.min(2, r.tier + 1);
  sim.feel(p, Math.min(8, 2 + Math.round(was / 100)), `You let ${cash(was)} slide`);
  return ok(`${p.first} can't believe it. They are good for ${cash(GAMBLING.credit[r.tier])} now.`);
}
export function lean(sim: Sim, r: Gambler): Result {
  const p = sim.state.people[r.who]; if (r.leaned) return no(`${p.first} already knows you mean it.`); if (r.debt < 1) return no('They owe you nothing.');
  r.leaned = true; sim.feel(p, -12, 'You leaned on them over a debt'); sim.crime(sim.district(p.lot), 5);
  const shop = shopOf(sim, r), rung = groundOf(sim, shop)?.client ? ringThem(sim, shop, p, 'lean', Math.round(r.debt), sim.rng.next()) : null;
  if (!rung) squeeze(sim, shop, p, 'lean', Math.round(r.debt));
  return ok(rung ? rung.text : `${p.first} goes pale. They will try harder now.`);
}
export function throwOut(sim: Sim, r: Gambler): Result {
  const G = sim.state.x.gambling, p = sim.state.people[r.who]; if (r.promise) return no('Wait until they have settled up.');
  G.regulars = G.regulars.filter(x => x !== r); G.barred[r.who] = sim.state.day + GAMBLING.barred; sim.feel(p, -4, 'You threw them out of your house');
  return ok(`${p.first} is out${r.debt >= 1 ? `, and so is the ${cash(r.debt)} they owed` : ''}.`);
}
function skip(sim: Sim, r: Gambler) {
  const G = sim.state.x.gambling, p = sim.state.people[r.who], owed = r.promise?.debt ?? r.debt, shop = p.job === 'owner' ? sim.bizAt(p.lot) : undefined;
  G.regulars = G.regulars.filter(x => x !== r); G.barred[r.who] = sim.state.day + 40; sim.feel(p, -8, 'They ran out on what they owed you', false);
  if (shop && shop.status === 'free' && shop.faction === -1 && depth(owed) >= 1) { shop.status = 'shut'; shop.closedUntil = sim.now(); shop.protect = false; sim.report(`${sim.name(p)} left town owing you ${cash(owed)}. ${sim.lotName(p.lot)} stands empty`, [p]); }
  else sim.say(`${sim.name(p)} skipped out on ${cash(owed)}. You won't see it again.`, 'bad');
}
/** The day a promise falls due: they come through, or they run. */
function comeThrough(sim: Sim, rng: Rng, r: Gambler) {
  const q = r.promise!, s = sim.state, p = s.people[r.who], shop = p.job === 'owner' ? sim.bizAt(p.lot) : undefined; if (!rng.chance(q.chance)) return skip(sim, r);
  const free = !!shop && shop.faction === -1 && shop.status === 'free', name = sim.name(p), at = sim.lotName(r.den); let text = '', kind = q.ask;
  // Things may have changed since they promised. Cash always settles it.
  if ((['front', 'shop', 'protect'].includes(kind) && !free) || (kind === 'crew' && (p.crew || crewFull(sim)))) kind = 'cash';
  // Signing a place over takes it off whoever looked after it.
  if (kind === 'front' || kind === 'shop') squeeze(sim, shop, p, 'quiet', Math.round(q.debt));
  const who = kind === 'intro' ? vouch(sim, p) : undefined; if (kind === 'intro' && !who) kind = 'cash';
  if (kind === 'cash') { const n = Math.round(q.debt * rng.range(0.6, 0.9)); s.dirty += n; text = `paid you ${cash(n)}`; }
  else if (kind === 'intro') { sim.feel(who!, 14, `${p.first} vouched for you`, false); text = `put in a word with ${sim.name(who!)}`; }
  else if (kind === 'goods') {
    const g = goodsFor(r, q.debt); let n = g.n; const o = lotPoint(sim.city.lots[lotOf(r.den)], -1.6);
    for (let i = 0; n > 0; i++) { const c = Math.min(n, ITEMS[g.item].crate); s.crates.push({ id: s.nextId++, item: g.item, furn: null, n: c, x: o.x, y: 0.15 + i * 0.5, z: o.z }); n -= c; }
    text = `left ${g.n} ${ITEMS[g.item].name.toLowerCase()} outside ${at}`;
  } else if (kind === 'protect') { shop!.protect = true; text = 'pays you protection now'; }
  else if (kind === 'car') { s.x.gambling.cars.push({ lot: r.den, kind: depth(q.debt) }); text = `left their car outside ${at}. It's yours, worth at least ${cash(CHOP_PAY[0])} to a garage`; }
  else if (kind === 'crew') { p.crew = 'idle'; p.post = sim.city.home; startsOnDays(sim, p); p.rel = Math.max(p.rel, 5); text = 'works for you now'; }
  else { sim.signOver(shop!, kind === 'front' ? 'front' : 'owned'); text = kind === 'front' ? `lets you use ${sim.lotName(p.lot)} as a front` : `signed ${sim.lotName(p.lot)} over to you`; }
  sim.bump('debts'); r.promise = null; r.stuck = -1; r.leaned = false; r.debt = 0;
  sim.say(`${name} ${text}. You're even.`, 'good');
}
