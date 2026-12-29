import { Rng, clamp, hashSeed } from '../core/rng';
import { noteForensics } from './detective';
import { dropSceneTrace, markCrimeScene, noteMajorIncident } from './infra';
import { money } from '../core/money';
import { openAt, securityOf } from './burglary';
import { CREW, away, arrest, learn, memberOf, wound } from './crew';
import { lotPoint } from '../world/city';
import { CASH, ITEMS, type Gang, type Item } from './data';
import type { Feature } from './features';
import { rivalName } from './pricewar';
import { SELL, type Good } from './corners';
import { cut, marks, stillThere, type Mark } from './sabotage';
import { jobDone } from './rise';
import { breakDeals, low, outfitOf, the, type CornerCrew } from './rivals';
import { ROUGH, WORK, carried, giveBack, laidUp, lend, lent, odds, refuses, spareGear, wentWrong, type Gear, type Outing } from './rough';
import { hasBack, hide } from './shipments';
import type { Person, Result, Sim } from './sim';
import { knownCrew } from './unlocks';

/**
 * Scores: money somebody who trusts the player knows about, sitting in a real place. A gang's cash at one of its shops, or
 * what a shopkeeper has put by. The player can watch the place first, then take it themself or send a corner crew, who ring
 * from the spot and are told what to do. What the player sees of it is in src/ui/scores.ts and src/game/scores.ts.
 */
export type ScoreKind = 'stash' | 'takings' | 'game' | 'drop' | 'truck' | 'spoil';
export interface Score {
  id: number; kind: ScoreKind; lot: number; /** Whose money it is, or 0. */ gang: Gang | 0; /** Who told the player. */ from: number;
  /** What they said is there, and whether they had it wrong. */ said: number; short: boolean; /** It has been watched: the player knows what is really there and who minds it. */ watched: boolean;
  /** A paid watcher reports then. */ watch?: number; until: number; /** The player means to go themself. */ mine?: boolean;
  /** It can only be had from this hour, until `until`. */ opens?: number; /** Out of doors: where it is. */ x?: number; z?: number; /** What comes off a truck. */ item?: Item; /** Who is at the card table. */ players?: number[]; /** Whose batch is being cut, what they sell, and what people call them. */ key?: string; good?: Good; rival?: string;
}
export type Call = 'door' | 'guard' | 'more' | 'short' | 'police';
export type Choice = 'go' | 'wait' | 'all' | 'walk';
export interface Run extends Outing {
  score: Score; /** The hour they next ring, give up waiting for an answer, or finish. */ next: number; stage: 'out' | 'call' | 'in';
  call?: Call; /** The phone has rung for it. */ rung?: boolean; /** What the choices made so far do to the odds, and to the take. */ edge: number; mult: number;
  /** The player's own people, when they went instead of a corner crew (`corner` is -1). */ who?: number[]; /** Weapons out, not locks and patience. */ loud?: boolean;
}
/** Somebody robbed who is still asking round. */
export interface After { day: number; lot: number; gang: Gang | 0; take: number; loud: boolean; crew: boolean; /** A street crew whose batch was cut. */ rival?: string }
export interface Owed { n: number; by: number }
export interface Scores { list: Score[]; runs: Run[]; /** The day each person last had something. */ told: Record<number, number>; /** The day of the last tip. */ last: number; /** Places hit lately, and the day. */ hit: Record<number, number>; /** What tipsters are waiting for, by person. */ owed: Record<number, Owed>; after: After[] }
export const SCORES = {
  /** Trust (out of 50) at which somebody tells the player, and at which they send word on their own. Days before they hear of another. */ trust: 30, friend: 40, again: 5, gossip: 0.18,
  /** Most that wait at once, hours a tip is good for, and the odds it is wrong. What is left when it is. */ open: 2, hours: 72, wrong: 0.15, left: 0.3,
  /** What they can be worth. */ stash: [400, 1200] as [number, number], takings: [150, 600] as [number, number], least: 100,
  /** Metres somebody hears things from, days a place is left alone after, and what paying to have it watched costs and takes. */ near: 320, rest: 8, watch: 40, wait: 2,
  /** Hours to get there, to answer, and to finish. */ travel: 1, answer: 3, work: 1,
  /** A crew's share of a score is the rest of this. */ share: 0.7,
  /** What minding the place takes off a crew's chance, and what knowing all about it adds. */ guarded: 0.1, known: 0.08,
  /** A card game, money left out and a container at the docks. */ game: [500, 1500] as [number, number], drop: [500, 1400] as [number, number], truck: [400, 1100] as [number, number],
  /** Quiet after dark and quiet by daylight, loud with and without something in their hands, and how much more a loud job carries off. */ dark: 0.07, daylight: -0.07, armed: 0.1, bare: -0.12, grab: 1.15, /** The hour a night job sets out. */ night: 23,
  /** The player's own people: how many can go, what they are worth with nothing, what a second one adds, and each level. */ most: 2, own: 0.42, second: 0.12, level: 0.03,
  /** The tipster's share, and hours to pay it. */ tipster: 0.1, pay: 72,
  /** Odds the people robbed work out who it was, loud and quiet, what a corner crew in between does to that, and days it takes. */ found: { loud: 0.55, quiet: 0.2 }, shield: 0.6, days: 2, sore: 30,
};
const ok = (text: string): Result => ({ ok: true, text }), no = (text: string): Result => ({ ok: false, text });
const of = (sim: Sim): Scores => sim.state.x.scores;
const nice = (n: number) => Math.round(n / 10) * 10;

// ---------- what is there ----------
const bizOf = (sim: Sim, q: Score) => sim.bizAt(q.lot);
/** Kinds whose money is somebody's to begin with, in a till or a gang's pocket. A card table and a truck have what they have. */
const drawn = (k: ScoreKind) => k === 'stash' || k === 'takings' || k === 'drop';
const pot = (sim: Sim, q: Pick<Score, 'kind' | 'gang' | 'lot' | 'said'>) => {
  if (!drawn(q.kind)) return q.said; const b = sim.bizAt(q.lot), gang = q.gang && !outfitOf(sim, q.gang).gone ? sim.state.gangCash[q.gang] : 0;
  return q.kind === 'drop' ? gang : q.kind === 'stash' ? (b?.faction === q.gang ? gang : 0) : b && b.faction !== 0 ? b.till : 0;
};
export const there = (sim: Sim, q: Score) => (q.kind === 'spoil' ? (stillThere(sim, q.key!) ? 1 : 0) : nice(Math.min(q.said * (q.short ? SCORES.left : 1), pot(sim, q))));
/** Whether it can be had right now. */
export const ready = (sim: Sim, q: Score) => sim.now() >= (q.opens ?? 0) && sim.now() < q.until;
/** Somebody is minding it: the gang's people posted there, the players round a table, or a shop with an alarm. */
export const guarded = (sim: Sim, q: Score) => (q.kind === 'stash' ? outfitOf(sim, q.gang as Gang).members.some(m => m.post === q.lot && !m.cell) : q.kind === 'takings' ? securityOf(sim.city, q.lot) >= 2 : q.kind === 'game' || q.kind === 'drop' || q.kind === 'spoil');
export const title = (sim: Sim, q: Score) => (q.kind === 'spoil' ? `Cut the ${SELL[q.good!].name.toLowerCase()} ${q.rival} are selling` : q.kind === 'stash' ? `Cash ${low(sim, q.gang as Gang)} keep at ${sim.lotName(q.lot)}` : q.kind === 'takings' ? `What is put by at ${sim.lotName(q.lot)}`
  : q.kind === 'game' ? `The card game at ${sim.lotName(q.lot)}` : q.kind === 'drop' ? `A bag ${low(sim, q.gang as Gang)} leave by ${sim.lotName(q.lot)}` : `A container of ${ITEMS[q.item!].name.toLowerCase()} by ${sim.lotName(q.lot)}`);
export const scoreAt = (sim: Sim, lot: number) => of(sim).list.find(q => q.lot === lot);
export const runFor = (sim: Sim, id: number) => of(sim).runs.find(r => r.score.id === id);
const drop = (sim: Sim, q: Score) => { const x = of(sim); x.list = x.list.filter(o => o.id !== q.id); };
/** The money changes hands. */
function lift(sim: Sim, q: Score, n: number) {
  const s = sim.state; if (q.kind === 'stash' || q.kind === 'drop') s.gangCash[q.gang as Gang] = Math.max(0, s.gangCash[q.gang as Gang] - n); else if (q.kind === 'takings') bizOf(sim, q)!.till = Math.max(0, bizOf(sim, q)!.till - n);
  of(sim).hit[q.lot] = s.day;
}
/** After a score: the tipster waits for theirs, and whoever lost the money starts asking round. */
function after(sim: Sim, q: Score, take: number, loud: boolean, crew: boolean) {
  const x = of(sim), tipster = sim.state.people[q.from], n = Math.round((take * SCORES.tipster) / 5) * 5;
  if (n > 0 && tipster.job !== 'gone') { x.owed[q.from] = { n: (x.owed[q.from]?.n ?? 0) + n, by: sim.now() + SCORES.pay }; sim.say(`${sim.name(tipster)} expects ${money(n)} for the tip`, 'info'); }
  x.after.push({ day: sim.state.day + SCORES.days, lot: q.lot, gang: q.gang, take, loud, crew });
  // People at a table know each other.
  if (loud) for (const id of q.players ?? []) sim.feel(sim.state.people[id], -15, 'Somebody cleaned out the card game');
}
export function payTipster(sim: Sim, p: Person): Result {
  const x = of(sim), o = x.owed[p.id]; if (!o) return no('You owe them nothing.'); if (sim.state.dirty < o.n) return no(`You need ${money(o.n)}.`);
  sim.state.dirty -= o.n; delete x.owed[p.id]; sim.feel(p, 6, 'You paid for the tip'); return ok('"Pleasure. I\'ll keep my ears open."');
}

// ---------- hearing of one ----------
/** What this person could tell the player about today, or null. The same every time it is asked in a day. */
function heard(sim: Sim, p: Person): Omit<Score, 'id' | 'until' | 'watched'> & { until?: number } | null {
  const x = of(sim), s = sim.state; if (p.crew || p.lot < 0 || p.job === 'gone' || p.job === 'gang') return null;
  if ([...x.list, ...x.runs.map(r => r.score)].filter(q => q.kind !== 'spoil').length >= SCORES.open || x.last === s.day || s.day - (x.told[p.id] ?? -99) < SCORES.again) return null;
  if (x.owed[p.id]) return null;
  const rng = new Rng(hashSeed(`score ${s.seed} ${s.day} ${p.id}`)), corner = (lot: number) => sim.city.corners[sim.city.lots[lot % 1000].corner], here = corner(p.lot);
  const taken = new Set([...x.list, ...x.runs.map(r => r.score)].map(q => q.lot));
  const close = (lot: number) => { const at = corner(lot); return Math.hypot(at.x - here.x, at.z - here.z) <= SCORES.near; };
  const places = s.biz.filter(b => b.lot < 1000 && b.status !== 'shut' && b.faction !== 0 && b.owner !== p.id && !taken.has(b.lot) && s.day - (x.hit[b.lot] ?? -99) >= SCORES.rest && !['bank', 'checks', 'home'].includes(sim.kind(b)) && close(b.lot));
  const inside = places.filter(b => hasBack(sim, b.lot)).flatMap(b => {
    const kind = b.faction > 0 ? 'stash' as const : 'takings' as const, gang = (b.faction > 0 ? b.faction : 0) as Gang | 0;
    return pot(sim, { kind, gang, lot: b.lot, said: 0 }) >= SCORES[kind][0] ? [{ b, kind, gang }] : [];
  });
  const size = (kind: Exclude<ScoreKind, 'spoil'>, most: number) => { const [lo, hi] = SCORES[kind]; return nice(Math.min(rng.int(lo, hi), most)); };
  const short = rng.chance(SCORES.wrong), sort = rng.weighted([['inside', 55], ['game', 15], ['drop', 15], ['truck', 15]] as const);
  if (sort === 'game') {
    // A game is played in the back of somewhere that serves, tonight, by people the tipster can name.
    const rooms = places.filter(b => ['bar', 'diner', 'liquor', 'barber'].includes(sim.kind(b)) && hasBack(sim, b.lot));
    const players = rng.shuffle(s.people.filter(q => q.id !== p.id && !q.crew && (q.job === 'owner' || q.job === 'street') && q.lot >= 0 && close(q.lot))).slice(0, 3).map(q => q.id);
    if (rooms.length && players.length === 3) { const opens = hourOn(sim, 22); return { kind: 'game', lot: rng.pick(rooms).lot, gang: 0, from: p.id, said: size('game', 1e6), short, opens, until: opens + 5, players }; }
  }
  if (sort === 'drop' || sort === 'truck') {
    const found = hide(sim, sort === 'drop' ? 'dumpster' : 'container', rng);
    const gangs = s.x.rivals.outfits.filter(o => !o.gone && s.gangCash[o.gang] >= SCORES.drop[0]);
    if (found && !taken.has(found.spot.lot) && (sort === 'truck' || gangs.length)) {
      const opens = Math.ceil(sim.now()) + rng.int(2, 8), at = { lot: found.spot.lot, x: found.spot.x, z: found.spot.z, from: p.id, short, opens, until: opens + 4 };
      if (sort === 'drop') { const g = rng.pick(gangs).gang; return { ...at, kind: 'drop', gang: g, said: size('drop', s.gangCash[g]) }; }
      return { ...at, kind: 'truck', gang: 0, said: size('truck', 1e6), item: rng.pick(['hooch', 'parts', 'hot'] as Item[]) };
    }
  }
  if (!inside.length) return null; const { b, kind, gang } = rng.pick(inside);
  return { kind, lot: b.lot, gang, from: p.id, said: size(kind, pot(sim, { kind, gang, lot: b.lot, said: 0 })), short };
}
/** The next time the clock reads this hour, or now if it does already. */
const hourOn = (sim: Sim, hour: number) => { const h = sim.now() % 24; return sim.now() + ((hour - h + 24) % 24); };
export const knowsScore = (sim: Sim, p: Person) => p.rel >= SCORES.trust && !!heard(sim, p);
function add(sim: Sim, got: NonNullable<ReturnType<typeof heard>>): Score {
  const x = of(sim), s = sim.state, q: Score = { until: sim.now() + SCORES.hours, ...got, id: s.nextId++, watched: false };
  x.list.push(q); x.told[q.from] = s.day; x.last = s.day; return q;
}
export const when = (sim: Sim, q: Score) => (q.opens === undefined ? '' : sim.now() >= q.opens ? `Now, for ${Math.max(1, Math.ceil(q.until - sim.now()))} more hours` : `In ${Math.ceil(q.opens - sim.now())} hours, for ${Math.round(q.until - q.opens)}`);
function words(sim: Sim, q: Score) {
  const at = sim.directions(q.lot), n = money(q.said), hour = (t: number) => `${((Math.floor(t) + 11) % 12) + 1} ${Math.floor(t) % 24 < 12 ? 'AM' : 'PM'}`;
  return q.kind === 'stash' ? `${low(sim, q.gang as Gang)} keep cash in the back at ${at}. About ${n}, I hear`
    : q.kind === 'takings' ? `${at} hasn't taken money to the bank in a while. About ${n} in the back`
    : q.kind === 'game' ? `there's a card game in the back at ${at} tonight, from ${hour(q.opens!)}. ${(q.players ?? []).map(id => sim.state.people[id].first).join(', ')}. About ${n} on the table`
    : q.kind === 'drop' ? `${low(sim, q.gang as Gang)} leave a bag by the dumpster at ${at}, from ${hour(q.opens!)}. About ${n}, and somebody comes for it`
    : `there's a container of ${ITEMS[q.item!].name.toLowerCase()} by ${at}, unwatched from ${hour(q.opens!)}. About ${n} worth`;
}
export function tip(sim: Sim, p: Person): Result {
  if (p.rel < SCORES.trust) return no('"I don\'t know what you mean."'); const got = heard(sim, p); if (!got) return no('"Nothing I\'d send you after."');
  const q = add(sim, got), w = words(sim, q); return ok(`"${w[0].toUpperCase()}${w.slice(1)}. You didn't hear it from me."`);
}

// ---------- sabotage ----------
/** Rivals whose batch could be gone after, and is not already being. */
export const targetsFor = (sim: Sim) => marks(sim).filter(m => ![...of(sim).list, ...of(sim).runs.map(r => r.score)].some(q => q.key === m.key));
export function planSpoil(sim: Sim, m: Mark): Result {
  if (!targetsFor(sim).some(o => o.key === m.key)) return no('You have that in hand already.');
  const at = m.back ? null : lotPoint(sim.city.lots[m.lot % 1000], 1.6);
  of(sim).list.push({ id: sim.state.nextId++, kind: 'spoil', lot: m.lot, gang: m.rival.gang ?? 0, from: -1, said: 0, short: false, watched: false, until: sim.now() + SCORES.hours, key: m.key, good: m.good, rival: rivalName(sim, m.rival), ...(at && { x: at.x, z: at.z }) });
  return ok(`Their stock is at ${sim.lotName(m.lot)}. Say who goes.`);
}
/** The batch is cut. Nothing is carried off, and whoever it was done to starts asking round. */
function spoiled(sim: Sim, q: Score, loud: boolean, crew: boolean) {
  cut(sim, q.key!); of(sim).after.push({ day: sim.state.day + SCORES.days, lot: q.lot, gang: q.gang, take: 0, loud, crew, ...(!q.gang && { rival: q.rival }) });
}

// ---------- looking into it ----------
export function reveal(sim: Sim, q: Score) {
  if (q.watched) return; q.watched = true; delete q.watch;
  const n = there(sim, q), minded = guarded(sim, q);
  sim.say(`${sim.lotName(q.lot)}: ${n < q.said * 0.7 ? `there is less than you heard, about ${money(n)}` : `about ${money(n)} there`}. ${minded ? (q.kind === 'stash' ? 'Somebody of theirs minds it' : 'It has an alarm') : 'Nobody much minds it'}`, 'info');
}
export function payWatch(sim: Sim, q: Score): Result {
  if (q.watched) return no('You have seen enough.'); if (q.watch) return no('Somebody is watching it already.'); if (sim.state.dirty < SCORES.watch) return no(`It costs ${money(SCORES.watch)}.`);
  sim.state.dirty -= SCORES.watch; q.watch = sim.now() + SCORES.wait; return ok(`Somebody will sit on it. You'll hear in ${SCORES.wait} hours.`);
}

// ---------- going yourself ----------
/** Goods off a truck: how many, for what they are worth. */
const load = (q: Score, worth: number) => Math.max(1, Math.min(ITEMS[q.item!].crate, Math.round(worth / ITEMS[q.item!].price)));
/** The player takes it, standing over it. */
export function takeScore(sim: Sim, q: Score): Result {
  const s = sim.state; if (!ready(sim, q)) return no('Not yet.'); const n = there(sim, q); if (n < 1) { drop(sim, q); return no('There is nothing here. Somebody moved it.'); }
  if (q.kind === 'spoil') { drop(sim, q); spoiled(sim, q, false, false); sim.bump('scores'); return ok('Their batch is cut. Give it a few days.'); }
  if (s.hand) return no('Your hands are full.');
  const b = bizOf(sim, q), district = sim.district(q.lot), open = !!b && openAt(sim.kind(b), s.hour) && !sim.isClosed(b);
  lift(sim, q, n); drop(sim, q);
  if (q.kind === 'truck') s.hand = { item: q.item!, furn: null, n: load(q, n) };
  else if (n >= CASH.bagMin) { const a = Math.min(n, CASH.bag); s.hand = { item: 'cash', furn: null, n: a }; s.dirty += n - a; } else s.dirty += n;
  if (q.kind !== 'truck') sim.bump('earned', n); sim.bump('scores'); sim.crime(district, 8);
  if (q.kind === 'takings' && open && b!.owner >= 0) sim.feel(s.people[b!.owner], -30, 'You robbed the place');
  // Walking in on people with a gun out is as loud as it gets. An empty room, or nobody about, is not.
  after(sim, q, n, guarded(sim, q) || (q.kind === 'takings' && open), false);
  return ok(q.kind === 'truck' ? `A crate of ${ITEMS[q.item!].name.toLowerCase()} in your arms.` : n >= CASH.bagMin ? `${money(n)} in a duffel. Get it somewhere safe.` : `${money(n)} into your pockets.`);
}

// ---------- sending people ----------
export const crewsFor = (sim: Sim) => sim.state.x.rivals.crews.filter(c => c.state === 'here' && !c.hustle && knownCrew(sim, c.corner));
/** Why a corner crew won't go on it now, or null. */
export function wont(sim: Sim, c: CornerCrew): string | null {
  if (c.hustle) return 'They don\'t do that kind of work';
  return refuses(sim, c, 'rob');
}
export const outOn = (sim: Sim, p: Person) => !!sim.state.x.scores?.runs.some(r => r.who?.includes(p.id));
/** The player's own people who could go now. */
export const handsFor = (sim: Sim) => sim.crew().filter(p => !away(sim, p) && !outOn(sim, p) && !sim.state.x.fronts.errands[p.id] && !sim.state.x.pests.errands[p.id]);
export interface How { loud?: boolean; night?: boolean }
/** What the way of going about it does to the odds. */
function style(how: How, has: Gear[], hour: number) {
  if (how.loud) return has.includes('gun') || has.includes('swing') ? SCORES.armed : SCORES.bare;
  return hour >= 21 || hour < 5 ? SCORES.dark : SCORES.daylight;
}
/** The hour it would be done at. */
const hourAt = (sim: Sim, q: Score, how: How) => (q.opens !== undefined ? Math.max(sim.now(), q.opens) % 24 : how.night ? SCORES.night : sim.state.hour);
const place = (sim: Sim, q: Score, edge: number) => edge - (guarded(sim, q) ? SCORES.guarded : 0) + (q.watched ? SCORES.known : 0);
export function chance(sim: Sim, c: CornerCrew, q: Score, has: Gear[] = [], edge = 0, how: How = {}) {
  return clamp(odds(sim, c, 'rob', has) + place(sim, q, edge) + style(how, has, hourAt(sim, q, how)), 0.08, ROUGH.most);
}
/** The same for the player's own people. */
export function ownChance(sim: Sim, who: Person[], q: Score, has: Gear[] = [], edge = 0, how: How = {}) {
  const worth = SCORES.own + (who.length > 1 ? SCORES.second : 0) + Math.max(0, ...who.map(p => (memberOf(sim, p).level - 1) * SCORES.level));
  const gear = has.reduce((n, k) => n + (k === 'swing' && has.includes('gun') ? 0 : WORK.rob.gear[k] ?? 0), 0);
  return clamp(worth + gear + place(sim, q, edge) + style(how, has, hourAt(sim, q, how)), 0.08, ROUGH.most);
}
/** When they set out: now, after dark, or when there is something to set out for. */
const sets = (sim: Sim, q: Score, how: How) => (q.opens !== undefined ? Math.max(sim.now(), q.opens) : how.night ? hourOn(sim, SCORES.night) : sim.now());
function go(sim: Sim, q: Score, has: Gear[], how: How, corner: number, who?: number[]): Result {
  const spare = spareGear(sim); for (const k of has) if (!spare[k]) return no('You no longer have that to lend.');
  const out = sets(sim, q, how), later = out > sim.now() + 0.5;
  const r: Run = { corner, work: 'rob', gang: q.gang, where: -1, gun: null, swing: null, car: null, phones: false, score: { ...q, until: Math.max(q.until, out + SCORES.hours) }, next: out + SCORES.travel, stage: 'out', edge: 0, mult: 1, ...(how.loud && { loud: true }), ...(who && { who }) };
  lend(sim, r, has, spare); of(sim).runs.push(r); drop(sim, q);
  return ok(later ? '"We\'ll go when it\'s time, and ring you from there."' : '"We\'ll ring you from there."');
}
export function sendOn(sim: Sim, c: CornerCrew, q: Score, has: Gear[] = [], how: How = {}): Result {
  const why = wont(sim, c); if (why) return no(`${why}.`);
  const r = go(sim, q, has, how, c.corner); if (r.ok) sim.state.dirty -= WORK.rob.cost; return r;
}
export function sendOwn(sim: Sim, ids: number[], q: Score, has: Gear[] = [], how: How = {}): Result {
  const free = handsFor(sim).map(p => p.id); if (!ids.length || ids.length > SCORES.most || ids.some(id => !free.includes(id))) return no('They can\'t go.');
  return go(sim, q, has, how, -1, [...ids]);
}
/** What they say on the phone. */
export function said(sim: Sim, r: Run): string {
  const at = sim.lotName(r.score.lot);
  return r.call === 'guard' ? `"There's somebody in there we didn't know about."` : r.call === 'more' ? `"There's more here than you heard. We could be in there a while."`
    : r.call === 'short' ? `"There's hardly anything here. About ${money(there(sim, r.score))}."` : r.call === 'police' ? `"Patrol car sitting right outside ${at}."` : `"We're outside ${at}. Say the word."`;
}
export function choices(r: Run): { key: Choice; label: string; note: string }[] {
  const walk = { key: 'walk' as const, label: 'Walk away', note: 'Nothing gained. You get your things back' }, wait = { key: 'wait' as const, label: 'Wait it out', note: `${SCORES.wait} hours longer, a little riskier` };
  return r.call === 'guard' ? [{ key: 'go', label: 'Go in anyway', note: 'Riskier' }, wait, walk] : r.call === 'police' ? [wait, { key: 'go', label: 'Go now', note: 'Much riskier' }, walk]
    : r.call === 'more' ? [{ key: 'go', label: 'Take what you came for', note: 'As planned' }, { key: 'all', label: 'Take the lot', note: 'Half as much again, and riskier' }, walk]
    : [{ key: 'go', label: r.call === 'short' ? 'Take what there is' : 'Go', note: 'As planned' }, walk];
}
const EDGE: Record<Call, Partial<Record<Choice, number>>> = { door: {}, short: {}, guard: { go: -0.12, wait: -0.04 }, police: { go: -0.18, wait: -0.02 }, more: { all: -0.14 } };
const crewOf = (sim: Sim, r: Run) => sim.state.x.rivals.crews.find(c => c.corner === r.corner);
/** Who is on the other end of the phone. */
export const caller = (sim: Sim, r: Run): Person | undefined => (r.who ? sim.state.people[r.who[0]] : (c => c && sim.state.people[c.boss])(crewOf(sim, r)));
const oddsFor = (sim: Sim, r: Run, edge = r.edge) => (r.who ? ownChance(sim, r.who.map(id => sim.state.people[id]), r.score, carried(r), edge, r) : chance(sim, crewOf(sim, r)!, r.score, carried(r), edge, r));
export function answerCall(sim: Sim, r: Run, choice: Choice): Result {
  if (r.stage !== 'call' || !r.call || !choices(r).some(c => c.key === choice)) return no('The line is dead.');
  if (choice === 'walk') { const x = of(sim); x.runs = x.runs.filter(o => o !== r); giveBack(sim, r); if (r.score.until > sim.now()) x.list.push({ ...r.score, watched: true }); return ok('"Your call. We were never here."'); }
  r.edge += EDGE[r.call][choice] ?? 0; if (choice === 'all') r.mult = 1.5;
  r.stage = 'in'; r.next = sim.now() + SCORES.work + (choice === 'wait' ? SCORES.wait : 0); delete r.call; delete r.rung;
  return ok(choice === 'wait' ? '"We\'ll sit tight."' : '"Going."');
}
/** What they find when they get there. */
function ring(sim: Sim, r: Run) {
  const q = r.score, rng = new Rng(hashSeed(`call ${sim.state.seed} ${q.id}`)), room = drawn(q.kind) ? pot(sim, q) : 0;
  r.call = q.short && !q.watched ? 'short' : guarded(sim, q) && !q.watched ? 'guard' : rng.chance(0.25) ? 'police' : !q.short && room > q.said * 1.5 && rng.chance(0.4) ? 'more' : 'door';
  r.stage = 'call'; r.next = sim.now() + SCORES.answer;
}
function finish(sim: Sim, r: Run) {
  const q = r.score, s = sim.state, p = caller(sim, r)!, x = of(sim), c = crewOf(sim, r), at = sim.lotName(q.lot);
  if (there(sim, q) < 1) { giveBack(sim, r); sim.say(`${p.first}: there was nothing left at ${at}`, 'info'); return; }
  const good = sim.rng.chance(clamp(oddsFor(sim, r) + sim.rng.range(-ROUGH.luck, ROUGH.luck), 0.05, 0.95));
  if (!good) {
    if (c) { jobDone(sim, c, false); wentWrong(sim, c, r); } else ownWrong(sim, r);
    if (q.gang && r.loud) x.after.push({ day: s.day + SCORES.days, lot: q.lot, gang: q.gang, take: 0, loud: true, crew: !!c }); return;
  }
  if (q.kind === 'spoil') {
    giveBack(sim, r); sim.bump('scores'); if (c) { s.x.rough.done[c.corner] = (s.x.rough.done[c.corner] ?? 0) + 1; jobDone(sim, c, true); } else for (const id of r.who!) learn(sim, s.people[id], CREW.learn.job);
    sim.say(`${p.first} got at their stock. Buyers will start to notice`, 'good'); spoiled(sim, q, !!r.loud, !!c); return;
  }
  const take = nice(Math.min(there(sim, q) * r.mult * (r.loud ? SCORES.grab : 1), Math.max(there(sim, q), pot(sim, q)))), mine = r.who ? take : Math.round((take * SCORES.share) / 5) * 5;
  lift(sim, q, take); giveBack(sim, r); sim.bump('scores'); sim.crime(sim.district(q.lot), r.loud ? 14 : 4);
  if (r.loud) { markCrimeScene(sim, q.lot, 12); dropSceneTrace(sim, q.lot, 'casing', 'crew'); noteForensics(sim, sim.district(q.lot), c ? 4 : 6); noteMajorIncident(sim, 'damage', c ? 2.5 : 4, q.lot); }
  let got = `Your end is ${money(mine)}`;
  if (q.kind === 'truck') { const lot = c ? c.lot : sim.city.home, n = load(q, mine); s.x.rivals.drops.push({ lot, at: sim.now() + 2, item: q.item!, n }); got = `${n} ${ITEMS[q.item!].name.toLowerCase()} will be outside ${sim.lotName(lot)} in two hours`; }
  else { s.dirty += mine; sim.bump('earned', mine); }
  if (c) { s.x.rough.done[c.corner] = (s.x.rough.done[c.corner] ?? 0) + 1; jobDone(sim, c, true); sim.feel(p, 3, 'A score for you went well'); }
  else for (const id of r.who!) learn(sim, s.people[id], CREW.learn.job);
  sim.say(`${p.first} cleared ${at}. ${got}`, 'good'); after(sim, q, take, !!r.loud, !!c);
}
/** The player's own people pay for a bad night themselves. */
function ownWrong(sim: Sim, r: Run) {
  const gone = lent(r).length ? ' What you lent them is gone' : '';
  for (const id of r.who!) {
    const p = sim.state.people[id], roll = sim.rng.next();
    if (roll < 0.35) { wound(sim, p, sim.rng.range(20, r.loud ? 60 : 35), 'on a score'); sim.say(`${p.first} got hurt at ${sim.lotName(r.score.lot)}.${gone}`, 'bad'); }
    else if (roll < 0.6) { arrest(sim, p); sim.say(`Police took ${p.first} at ${sim.lotName(r.score.lot)}.${gone}`, 'bad'); }
    else sim.say(`${p.first} came back with nothing.${gone}`, 'bad');
  }
}

// ---------- time ----------
function flow(sim: Sim) {
  const x = of(sim), now = sim.now();
  for (const q of x.list) if (q.watch !== undefined && now >= q.watch) reveal(sim, q);
  for (const r of [...x.runs]) {
    const c = crewOf(sim, r), lost = r.who ? r.who.some(id => !sim.state.people[id].crew || (r.stage === 'out' && away(sim, sim.state.people[id]))) : c?.state !== 'here' || laidUp(sim, c);
    if (lost) { x.runs = x.runs.filter(o => o !== r); giveBack(sim, r); continue; }
    if (now < r.next) continue;
    if (r.stage === 'out') ring(sim, r);
    else if (r.stage === 'call') {
      // Nobody picked up, so they make up their own minds.
      const first = choices(r)[0].key, go = c?.taste === 'fists' || oddsFor(sim, r, r.edge + (EDGE[r.call!][first] ?? 0)) >= 0.5;
      sim.say(`You missed ${caller(sim, r)!.first}'s call. ${go ? 'They went ahead' : 'They walked away'}`, 'info'); answerCall(sim, r, go ? first : 'walk');
    } else { x.runs = x.runs.filter(o => o !== r); finish(sim, r); }
  }
}
/** The people who were robbed work it out, or don't. */
function found(sim: Sim, a: After, rng: Rng) {
  if (!rng.chance(SCORES.found[a.loud ? 'loud' : 'quiet'] * (a.crew ? SCORES.shield : 1))) return;
  const s = sim.state, at = sim.lotName(a.lot);
  if (a.gang) {
    if (outfitOf(sim, a.gang).gone) return; s.hostility[a.gang] = Math.min(100, s.hostility[a.gang] + SCORES.sore); breakDeals(sim, a.gang, a.take ? 'you took their money' : 'you got at their stock', ['peace', 'pact']);
    const hands = handsFor(sim), p = hands.length ? rng.pick(hands) : null, cash = Math.min(Math.floor(s.dirty), Math.round(a.take / 2));
    if (p) { sim.say(`${the(sim, a.gang)} know it was you at ${at}, and jumped ${p.first}`, 'bad'); wound(sim, p, rng.range(15, 35), `by ${low(sim, a.gang)}`); }
    else { s.dirty -= cash; sim.say(`${the(sim, a.gang)} know it was you at ${at}${cash ? `, and took ${money(cash)} back` : ''}`, 'bad'); }
    return;
  }
  if (a.rival) {
    const hands = handsFor(sim), h = hands.length ? rng.pick(hands) : null; sim.say(`${a.rival[0].toUpperCase()}${a.rival.slice(1)} know who got at their stock${h ? `, and jumped ${h.first}` : ''}`, 'bad'); if (h) wound(sim, h, rng.range(12, 28), `by ${a.rival}`); else sim.state.health = Math.max(10, sim.state.health - 20); return;
  }
  const b = sim.bizAt(a.lot); if (b && b.owner >= 0 && s.people[b.owner].job !== 'gone') sim.feel(s.people[b.owner], -30, 'Word is you robbed them');
  sim.crime(sim.district(a.lot), 10); sim.say(`Word got round that you were behind the money missing at ${at}`, 'bad');
}
function day(sim: Sim) {
  const x = of(sim), now = sim.now(), s = sim.state;
  x.list = x.list.filter(q => { if (q.until > now && there(sim, q) >= (q.kind === 'spoil' ? 1 : SCORES.least)) return true; if (q.kind !== 'spoil') sim.say(q.opens === undefined ? `The money at ${sim.lotName(q.lot)} has moved on` : `You missed it: ${title(sim, q).toLowerCase()}`, 'info'); return false; });
  for (const [id, o] of Object.entries(x.owed)) if (now >= o.by) { const p = s.people[+id]; delete x.owed[+id]; x.told[+id] = s.day + 30; if (p.job !== 'gone') { sim.feel(p, -25, 'You never paid for the tip'); sim.say(`${sim.name(p)} gave up waiting for their cut`, 'bad'); } }
  const due = x.after.filter(a => a.day <= s.day); x.after = x.after.filter(a => a.day > s.day);
  due.forEach((a, i) => found(sim, a, new Rng(hashSeed(`after ${s.seed} ${s.day} ${i}`))));
  // Friends send word on their own. Its own chance for each day, so the rest of the city goes on as it would have.
  const rng = new Rng(hashSeed(`word ${s.seed} ${s.day}`)); if (!rng.chance(SCORES.gossip)) return;
  const friends = s.people.filter(p => p.met && p.rel >= SCORES.friend && heard(sim, p)); if (!friends.length) return;
  const p = rng.pick(friends), q = add(sim, heard(sim, p)!); sim.say(`${sim.name(p)} sent word: ${words(sim, q)}. It is on your phone under Scores`, 'good');
}
export const scores = {
  fresh: (): Scores => ({ list: [], runs: [], told: {}, last: -1, hit: {}, owed: {}, after: [] }), flow, day,
  /** Somebody out on a score is not at their post. */
  shift(sim, p): boolean { return !!(sim.state.x.scores as Scores).runs.some(r => r.who?.includes(p.id) && (r.stage !== 'out' || sim.now() >= r.next - SCORES.travel)); },
} satisfies Feature<Scores>;
