import { tenantOf } from '../world/tenants';
import { Rng, clamp, dist2 } from '../core/rng';
import { money } from '../core/money';
import { lotOf, lotPoint } from '../world/city';
import { hotelsOf } from '../world/hotels';
import { carries, held, setUp, shutOut, spotText, type Spot } from './stash';
import { planOf } from '../world/interior';
import { makeNamer } from '../world/names';
import { BIZ, ITEMS, type Item } from './data';
import { working } from './schedule';
import { giveWeapon } from './arms';
import { isHideout } from './rivals';
import type { Feature } from './features';
import { fieldOffice } from './feds';
import { hourlyHotels, readyHotels, type HotelDesk } from './hotels';
import { dailyParties, hourlyParties, type Party } from './parties';
import { knows, learnSkill, skill, skillBend, taughtBy, type SkillId } from './skills';
import type { Person, Result, Sim } from './sim';
import { keepsClean } from './straight';
import { fadeAll } from './trust';

/**
 * Bigger jobs, after City of Gangsters: somebody who trusts the player asks for something that takes planning, and lets
 * them choose the thanks. This file also ties together the other parts: skills.ts, trust.ts, favors.ts, parties.ts and hotels.ts.
 */
export type BigKind = 'stock' | 'money' | 'run' | 'guard' | 'turf' | 'car' | 'fetch';
export type Reward = { kind: 'cash' | 'favors'; n: number } | { kind: 'skill'; skill: SkillId } | { kind: 'car' | 'unit' | 'gun' };
export interface Big {
  id: number; kind: BigKind; giver: number; /** The hour it has to be finished by, or for a guard job, when they come. */ due: number; rewards: Reward[]; /** Done, and waiting for the player to pick their thanks. */ ready: boolean;
  /** stock: what, how many and how many so far. money: how much. */ item: Item; n: number; got: number; /** run: addresses still to visit. */ stops: number[]; /** car: the kind they want. */ car: string;
  /** run and fetch: where the goods are collected, and the dead drop for each address that would be shut. See stash.ts. */ pick?: Spot; drops?: Record<number, Spot>;
}
export interface Missions {
  skills: Partial<Record<SkillId, { day: number; who: number }>>; jobs: Big[]; next: number;
  /** Bigger jobs finished for each person, and the day they have another. */ done: Record<number, number>; rest: Record<number, number>;
  /** Places somebody has put in a word about, and the hour the better price ends. */ tips: Record<number, number>;
  party: Party | null; /** The day the next invitation may come by itself. */ nextParty: number; hotels: HotelDesk[];
}
export const BIG = {
  /** Trust lost by letting one down. */ missed: 8, trust: 12, most: 3, /** Days before the same person has something new, and how long an offer stands. */ rest: 4, stands: 5,
  /** What a job is worth: at first, more for each one done for them (up to three), and for each point of trust past the minimum. */ worth: 230, grows: 70, perTrust: 4,
  /** Days to finish each kind. A run is in hours. */ days: { stock: 6, money: 6, turf: 8, car: 4 }, run: 14, fetch: 24,
  /** Hours the trouble lasts at a guarded shop, how close the player has to be to meet it, and how far guards are any use. */ siege: 4, near: 40, help: 130,
  tip: 0.82, tipHours: 96, tipTrust: 8,
};
/** Cars people ask for: common enough to find in the street. */
export const WANTED = ['van', 'wagon', 'coupe', 'cruiser', 'hatch'];

export const missions = {
  fresh: (): Missions => ({ skills: {}, jobs: [], next: 1, done: {}, rest: {}, tips: {}, party: null, nextParty: 3, hotels: [] }),
  ready: sim => readyHotels(sim),
  bend: (sim, what, _, lot): number => skillBend(sim, what) * (what === 'property' && lot !== undefined && tipped(sim, lot) ? BIG.tip : 1),
  wants: (sim, ask, p): number => (ask === 'sellup' && p.job === 'owner' && tipped(sim, p.lot) ? -BIG.tipTrust : 0),
  refuses: (sim, ask, p): string | null => (ask === 'hire' && sim.state.x.missions.hotels.some(h => h.who === p.id) ? `${p.first} has a hotel to run.` : null),
  hour(sim) { hourlyJobs(sim); hourlyParties(sim); hourlyHotels(sim); },
  day(sim) {
    const s = sim.state, m = s.x.missions; for (const k in m.tips) if (m.tips[k] <= sim.now()) delete m.tips[k];
    const lost = fadeAll(sim); if (lost.length) sim.say(`You're losing touch with ${lost.slice(0, 2).map(p => sim.name(p)).join(' and ')}${lost.length > 2 ? ` and ${lost.length - 2} more` : ''}. They want to see you before they trade again.`, 'bad');
    dailyParties(sim);
  },
  busted(sim): string | void {
    // Whatever was being run around town is evidence now.
    const m = sim.state.x.missions, gone = m.jobs.filter(j => sim.state.bag.parcel < held(j)); for (const j of gone) fail(sim, j, 'You lost their parcels'); if (gone.length) return 'So are the parcels.';
  },
} satisfies Feature<Missions>;

const ok = (text: string): Result => ({ ok: true, text }), no = (text: string): Result => ({ ok: false, text });
export const tipped = (sim: Sim, lot: number): boolean => (sim.state.x.missions.tips[lot] ?? 0) > sim.now();
export const doorOf = (sim: Sim, lot: number) => lotPoint(sim.city.lots[lotOf(lot)], 0);
export const apart = (sim: Sim, a: number, b: number) => { const p = doorOf(sim, a), q = doorOf(sim, b); return Math.sqrt(dist2(p.x, p.z, q.x, q.z)); };
/** Somebody new in town, at the end of the list so that everybody else keeps their number. */
export function newcomer(sim: Sim, rng: Rng, lot: number): Person {
  const names = makeNamer(rng), id = sim.state.people.length, p: Person = { id, first: names.first(), last: names.surname(), family: 20000 + id, job: 'street', lot, rel: 0, favors: 0, progress: 0, links: [], memory: [], met: false, chatDay: -1, leanDay: -9, look: rng.int(0, 1e6), crew: null, post: -1 };
  sim.state.people.push(p); return p;
}
/** Places for sale in a building or near it: nobody lives by the door that the game needs for something else. */
export function unitsNear(sim: Sim, lot: number, far: number, want: (kind: string) => boolean) {
  const office = fieldOffice(sim), hotels = new Set(hotelsOf(sim.city).map(h => h.lot)), party = sim.state.x.missions.party?.place;
  return sim.city.lots.filter(l => !l.mark && !hotels.has(l.id) && apart(sim, l.id, lot) < far).flatMap(l => [...planOf(sim.city, l.id).units.values()].filter(u => want(u.kind) && !sim.bizAt(u.place) && !tenantOf(sim.city, u.place) && u.place !== office && !isHideout(sim, u.place) && u.place !== party)).sort((a, b) => apart(sim, a.place, lot) - apart(sim, b.place, lot) || Math.abs(a.level) - Math.abs(b.level) || a.place - b.place);
}

// ---------- what they ask ----------
export const bigFrom = (sim: Sim, p: Person) => sim.state.x.missions.jobs.find(j => j.giver === p.id);
/** The bigger job somebody has for the player, or why they have none. It stays the same for a few days, however often one asks. */
export function offerFrom(sim: Sim, p: Person): Big | string {
  const s = sim.state, m = s.x.missions, b = p.job === 'owner' ? sim.bizAt(p.lot) : undefined;
  if (!b || b.faction > 0 || b.status === 'shut' || b.status === 'owned') return `${p.first} has nothing for you.`;
  if (p.rel < BIG.trust) return `Needs ${BIG.trust} trust`;
  if ((m.rest[p.id] ?? 0) > s.day) { const d = m.rest[p.id] - s.day; return `Ask again in ${d} ${d === 1 ? 'day' : 'days'}`; }
  if (m.jobs.length >= BIG.most) return 'You have enough on your plate';
  const done = m.done[p.id] ?? 0, rng = new Rng(Math.imul(s.seed ^ Math.imul(p.id + 5, 0x9e3779b1), 31) + done * 977 + Math.floor((s.day + p.id) / BIG.stands) * 7919), kind = sim.kind(b), teach = taughtBy(sim, kind);
  const V = (BIG.worth + BIG.grows * Math.min(3, done) + BIG.perTrust * (p.rel - BIG.trust)) * rng.range(0.9, 1.1), corner = sim.lot(b).corner, clean = keepsClean(sim, p), buys = (Object.keys(BIZ[kind].buys) as Item[]).filter(k => k !== 'hot' && k !== 'drybags' && !(clean && ITEMS[k].illegal));
  const what = rng.weighted<BigKind>([['stock', buys.length ? 5 : 0], ['money', teach ? 3 : 0], ['run', clean ? 0 : 3], ['fetch', clean ? 0 : 3], ['guard', 3], ['turf', clean || sim.control(corner) === 0 ? 0 : 2], ['car', clean ? 0 : 2]]);
  const j: Big = { id: 0, kind: what, giver: p.id, due: 0, rewards: [], ready: false, item: 'parcel', n: 0, got: 0, stops: [], car: '' };
  let pay = V * { stock: 0, money: 0, run: 0.8, fetch: 0.8, guard: 1.1, turf: 1.2, car: 1 }[what];
  if (what === 'stock') { j.item = rng.pick(buys); j.n = Math.round(clamp(V / ITEMS[j.item].price, 5, 60)); pay = j.n * ITEMS[j.item].price * 1.45 + 60; }
  if (what === 'money') j.n = Math.round(V / 50) * 50;
  if (what === 'car') j.car = rng.pick(WANTED);
  if (what === 'run') {
    const near = s.biz.filter(x => x !== b && x.owner >= 0 && x.faction === -1 && x.status === 'free' && !['bank', 'home'].includes(sim.kind(x)) && apart(sim, x.lot, b.lot) < 190).map(x => x.lot);
    j.stops = rng.shuffle(near).slice(0, 3 + Math.min(1, done)); j.n = j.stops.length; if (j.n < 2) return 'Nothing right now';
  }
  if (what === 'fetch') { j.stops = [p.lot]; j.n = 1; }
  if (what !== 'money') j.rewards.push({ kind: 'cash', n: Math.round(pay / 10) * 10 });
  j.rewards.push({ kind: 'favors', n: 2 }); if (teach) j.rewards.push({ kind: 'skill', skill: teach });
  // Something out of the ordinary, once they have seen what the player can do.
  if (done > 0 || what === 'money') { const more = rng.pick(['car', 'unit', 'gun'] as const); if (more !== 'gun' || (!clean && !s.weapons.pistol)) j.rewards.push({ kind: more }); }
  return j;
}
/** When and how long, counted from now. */
function start(sim: Sim, j: Big) {
  const s = sim.state;
  if (j.kind === 'run') j.due = sim.now() + BIG.run;
  else if (j.kind === 'fetch') j.due = sim.now() + BIG.fetch;
  else if (j.kind === 'guard') j.due = (s.hour < 14 ? s.day : s.day + 1) * 24 + 20;
  else j.due = sim.now() + BIG.days[j.kind] * 24;
}
export function takeBig(sim: Sim, p: Person): Result {
  if (bigFrom(sim, p)) return no('You already said yes.');
  const j = offerFrom(sim, p), m = sim.state.x.missions; if (typeof j === 'string') return no(j);
  j.id = m.next++; start(sim, j); if (carries(j)) setUp(sim, j); m.jobs.push(j); return ok(`${bigText(sim, j)}.`);
}
const at = (sim: Sim, j: Big) => sim.lotName(sim.state.people[j.giver].lot);
export function bigText(sim: Sim, j: Big): string {
  const g = sim.state.people[j.giver];
  if (j.ready) return `See ${g.first} about your thanks`;
  switch (j.kind) {
    case 'stock': return `Bring ${g.first} ${j.n - j.got}${j.got ? ' more' : ''} ${ITEMS[j.item].name.toLowerCase()}`;
    case 'money': return `Lend ${g.first} ${money(j.n)}`;
    case 'run': case 'fetch': {
      if (j.pick && !j.pick.taken) return `Collect ${j.kind === 'fetch' ? `${g.first}'s package` : `${j.stops.length} parcels for ${g.first}`} from ${spotText(sim, j.pick)}`;
      const to = j.drops?.[j.stops[0]], next = to ? spotText(sim, to) : j.stops.length ? sim.directions(j.stops[0]) : '';
      return j.kind === 'fetch' ? `Take ${g.first}'s package to ${next}` : `Drop off ${j.stops.length} ${j.stops.length === 1 ? 'parcel' : 'parcels'} for ${g.first}${next && ` · next: ${next}`}`;
    }
    case 'guard': return `Keep ${at(sim, j)} safe from a crew at 8 pm`;
    case 'turf': return `Take the corner by ${at(sim, j)}`;
    case 'car': return `Bring ${g.first} a ${j.car}`;
  }
}
export const bigWhy: Record<BigKind, string> = {
  stock: 'Big order, all at once or a crate at a time.', money: "Money's tight. You won't get it back, but you will get something for it.", run: 'Collect the parcels first, then several addresses, one after the other, and a clock. Where a shop will be shut you leave it at a dead drop. Police will take the parcels if they catch you.',
  fetch: 'Something of theirs is waiting to be picked up, and they would rather not be seen getting it. Police will take it if they catch you.',
  guard: 'Be there when they come. Guards of yours posted close by can handle it without you.', turf: 'Hold more respect there than anybody else. Fronts and shops you own nearby do that.', car: 'Any one of that kind, in any color. Park it out front.',
};
/** Where the player has to go next for it. */
export const bigPlace = (sim: Sim, j: Big) => (carries(j) && !j.ready ? (j.pick && !j.pick.taken ? j.pick.lot : j.stops[0]) : sim.state.people[j.giver].lot);
/** The very spot to head for. */
export const bigSpot = (sim: Sim, j: Big): { x: number; z: number } => (carries(j) && !j.ready ? (j.pick && !j.pick.taken ? j.pick : j.drops?.[j.stops[0]]) : undefined) ?? doorOf(sim, bigPlace(sim, j));
export const hoursLeft = (sim: Sim, j: Big) => Math.max(0, Math.round(j.due - sim.now()));

// ---------- doing it ----------
function finish(sim: Sim, j: Big) { j.ready = true; sim.feel(sim.state.people[j.giver], 8, 'You came through on something big'); sim.say(`Done: ${sim.state.people[j.giver].first} at ${at(sim, j)} wants to thank you.`, 'good'); }
function fail(sim: Sim, j: Big, text: string) {
  const m = sim.state.x.missions, g = sim.state.people[j.giver]; m.jobs = m.jobs.filter(x => x !== j); m.rest[g.id] = sim.state.day + BIG.rest; sim.state.bag.parcel = Math.max(0, sim.state.bag.parcel - held(j)); sim.feel(g, -BIG.missed, text);
}
/** Hand over goods or money, as much as there is. */
export function giveBig(sim: Sim, j: Big): Result {
  const g = sim.state.people[j.giver]; if (j.ready) return no('They have it already.');
  if (j.kind === 'money') { if (sim.state.dirty < j.n) return no(`You need ${money(j.n)}.`); sim.state.dirty -= j.n; finish(sim, j); return ok(`${g.first} won't forget this.`); }
  if (j.kind !== 'stock') return no('That is not what they need.');
  const n = Math.min(j.n - j.got, sim.carrying(j.item)); if (n < 1) return no(`You have no ${ITEMS[j.item].name.toLowerCase()} on you.`);
  sim.spend(j.item, n); j.got += n; sim.crime(sim.district(g.lot), 1, g); if (j.got >= j.n) finish(sim, j); return ok(j.ready ? 'That is all of it.' : `${j.n - j.got} to go.`);
}
export const dropFor = (sim: Sim, lot: number) => sim.state.x.missions.jobs.find(j => carries(j) && !j.ready && (!j.pick || j.pick.taken) && j.stops.includes(lot));
export function dropOff(sim: Sim, j: Big, lot: number): Result {
  if (!j.stops.includes(lot)) return no('Not for them.'); if (j.pick && !j.pick.taken) return no('Collect the goods first.'); if (sim.carrying('parcel') < 1) return no("You don't have the parcel.");
  sim.spend('parcel', 1); j.stops = j.stops.filter(x => x !== lot); sim.crime(sim.district(lot), 1); if (!j.stops.length) finish(sim, j); return ok(j.stops.length ? `${j.stops.length} to go.` : 'That was the last one.');
}
export function handCar(sim: Sim, j: Big, kind: string): Result {
  if (j.kind !== 'car' || j.ready) return no('They have no use for it.'); if (kind !== j.car) return no(`They asked for a ${j.car}.`);
  sim.crime(sim.district(sim.state.people[j.giver].lot), 4); finish(sim, j); return ok('Just what they wanted.');
}
/** The crew came for the shop, and this is how it went. */
export function guardEnd(sim: Sim, j: Big, won: boolean) {
  if (won) { finish(sim, j); return; }
  const b = sim.bizAt(sim.state.people[j.giver].lot); if (b) { b.till = Math.max(0, b.till - 300); if (b.faction !== 0) b.closedUntil = Math.max(b.closedUntil, sim.now() + 12); }
  sim.say(`${at(sim, j)} was smashed up, and you weren't there to stop it`, 'bad'); fail(sim, j, 'Their shop was wrecked on your watch');
}
/** Guards of the player's posted close enough to help. */
export const helpers = (sim: Sim, lot: number) => sim.state.people.filter(p => p.crew === 'guard' && p.post >= 0 && working(sim, p) && apart(sim, p.post, lot) < BIG.help);
function hourlyJobs(sim: Sim) {
  const m = sim.state.x.missions;
  for (const j of [...m.jobs]) {
    if (j.ready) continue; const g = sim.state.people[j.giver], lot = g.lot;
    // The giver may have sold up, closed down, or joined a gang since.
    const b = g.job === 'owner' ? sim.bizAt(lot) : undefined; if (!b || b.status === 'shut' || b.faction > 0) { sim.state.bag.parcel = Math.max(0, sim.state.bag.parcel - held(j)); m.jobs = m.jobs.filter(x => x !== j); sim.say(`${sim.name(g)} no longer needs you.`); continue; }
    if (carries(j) && j.pick) for (const text of shutOut(sim, j, 0)) sim.say(`${text}. ${g.first} passed the word.`);
    if (j.kind === 'turf' && sim.control(sim.lot(b).corner) === 0) { finish(sim, j); continue; }
    if (j.kind === 'guard') {
      const t = sim.now() - j.due; if (t >= -4 && t < -3) sim.say(`A crew is coming for ${at(sim, j)} at 8 pm. Be there.`, 'bad');
      if (t >= BIG.siege) guardEnd(sim, j, sim.rng.chance(Math.min(0.9, helpers(sim, lot).reduce((n, p) => n + sim.bend('fight', p), 0) * 0.45)));
    } else if (sim.now() > j.due) { sim.say(`Too late: ${bigText(sim, j).toLowerCase()}`, 'bad'); fail(sim, j, 'You let them down on something big'); }
  }
}

// ---------- the thanks ----------
export const rewardsOf = (sim: Sim, j: Big) => j.rewards.filter(r => (r.kind !== 'skill' || !knows(sim, r.skill)) && (r.kind !== 'gun' || !sim.state.weapons.pistol));
const spareUnit = (sim: Sim, j: Big) => unitsNear(sim, sim.state.people[j.giver].lot, 220, k => k === 'lockup' || k === 'studio')[0];
export function rewardText(sim: Sim, r: Reward, j: Big): [string, string] {
  const g = sim.state.people[j.giver];
  switch (r.kind) {
    case 'cash': return [`${money(Math.round(r.n * sim.bend('job', g, g.lot)))} in cash`, 'Paid on the spot']; case 'favors': return ['Two favors', `${g.first} owes you ${Math.min(3, g.favors + r.n)}, 3 at most`];
    case 'skill': return [`Teach me: ${skill(r.skill).name.toLowerCase()}`, skill(r.skill).note]; case 'car': return ['Your car', `Left outside ${sim.lotName(g.lot)} for you`];
    case 'unit': return ['Keys to a spare room', 'A lock-up or studio close by, yours for good']; case 'gun': return ['A pistol', 'With 24 rounds, no questions'];
  }
}
export function claimBig(sim: Sim, j: Big, r: Reward): Result {
  const s = sim.state, m = s.x.missions, g = s.people[j.giver]; if (!j.ready || !m.jobs.includes(j) || !rewardsOf(sim, j).includes(r)) return no('Not yet.');
  let text = '';
  if (r.kind === 'cash') { const n = Math.round(r.n * sim.bend('job', g, g.lot)); s.dirty += n; sim.bump('earned', n); text = `${g.first} counts out ${money(n)}.`; }
  else if (r.kind === 'favors') { g.favors = Math.min(3, g.favors + r.n); text = `"Anything you need, just ask."`; }
  else if (r.kind === 'skill') { learnSkill(sim, r.skill, g); text = `${g.first} shows you how it's done. ${skill(r.skill).note}.`; }
  else if (r.kind === 'gun') text = `Wrapped in a towel. ${giveWeapon(sim, 'pistol', 24).text}`;
  else if (r.kind === 'car') { s.x.gambling.cars.push({ lot: g.lot, kind: 2 }); text = `The keys are in it, outside ${sim.lotName(g.lot)}.`; }
  else { const u = spareUnit(sim, j); if (!u) return no('Every room nearby is taken. Pick something else.'); sim.buyFlat(u.place, true); text = `${sim.lotName(u.place)[0].toUpperCase()}${sim.lotName(u.place).slice(1)} is yours.`; }
  m.jobs = m.jobs.filter(x => x !== j); m.done[g.id] = (m.done[g.id] ?? 0) + 1; m.rest[g.id] = s.day + BIG.rest; sim.bump('bigJobs'); return ok(text);
}
/** Everywhere the player has business because of this feature, for the map. */
export function errands(sim: Sim): { x: number; z: number }[] {
  const m = sim.state.x.missions, jobs = m.jobs.flatMap(j => (j.kind === 'run' && !j.ready && (!j.pick || j.pick.taken) ? j.stops.map(l => j.drops?.[l] ?? doorOf(sim, l)) : [bigSpot(sim, j)]));
  return [...jobs, ...[...(m.party?.going ? [m.party.place] : []), ...m.hotels.filter(h => h.deal && h.deal.got < h.deal.n).map(h => h.lot)].map(l => doorOf(sim, l))];
}
