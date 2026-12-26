import { clamp } from '../core/rng';
import { money } from '../core/money';
import { makeNamer } from '../world/names';
import { away, fought, wound } from './crew';
import { ITEMS, ITEM_KEYS, RIVALS, type Gang } from './data';
import { working } from './schedule';
import { crewsHere, low, outfitOf, person, bossOf, the, type CornerCrew } from './rivals';
import { laidUp } from './rough';
import { beaten, bossOfCrew, broke, called, dailyNeed, friendsOf, holdOdds, like, RISE, riseOf, settleTrouble, tally, turfOf, type Rise, type Standing } from './rise';
import type { Person, Result, Sim } from './sim';
import { pickVenue, seatWord, venueName, wayIn } from './sitdown';
import { pitchAt, worked } from './corners';
import { watching } from './pressure';

/**
 * Crews that turn on the player. It never comes out of nowhere: loyalty wears down for reasons the phone names, and there are
 * three signs, days apart, before anything happens. Every one of them can still be put right. Growing them is in rise.ts.
 */
export type Cause = 'cut' | 'promise' | 'help' | 'rival' | 'offer' | 'alone';
export const CAUSES: Record<Cause, string> = {
  cut: 'You take too big a cut', promise: 'You broke a promise', help: 'You weren\'t there when it mattered', rival: 'You did business with the gang that is after them', offer: 'Somebody made them a better offer', alone: 'Nobody has looked after them lately',
};
export const SIGNS = ['', 'Pays late', 'Stopped answering', 'Seen with another gang'] as const;
export const TURNING = {
  /** Loyalty lost in a day for each tenth of a cut over what is fair, and when nobody looks after them. Won with a low cut, and with some care. */ greed: 2.6, alone: 1.6, kind: 0.5, tended: 1.2,
  /** Loyalty below which each sign shows, how far above it they come round again, and the fewest days between two signs. */ signs: [45, 32, 20] as const, round: 4, apart: 2,
  /** Odds a day that another gang makes an offer, the loyalty above which they don't listen, hours to answer it, and what a match costs. */ offer: 0.09, deaf: 55, answer: 48, match: 250,
  /** Loyalty lost for ignoring an offer, and for selling to their enemy, which counts once in some days. */ ignored: 13, foe: 10, again: 3,
  /** Odds a day that a crew at war does something, and days between two talks with police. */ hits: 0.4, talks: 3,
  /** Hours until a sit-down, and how long they wait. */ wait: 3, stay: 8, /** Days a promise holds. */ vow: 20, /** Where a good sit-down leaves them. */ mended: 58,
  /** What a new boss costs, by stage. */ boss: 400,
};
const ok = (text: string): Result => ({ ok: true, text }), no = (text: string): Result => ({ ok: false, text });
const cap = (s: string) => s[0].toUpperCase() + s.slice(1), days = (sim: Sim, n: number) => sim.state.day - n;
// Best first, so the ones sent are the best there are.
export const guardsFree = (sim: Sim) => sim.crew().filter(p => p.crew === 'guard' && working(sim, p) && watching(sim, p) < 0).sort((a, b) => sim.bend('fight', b) - sim.bend('fight', a));
/** What the two who would go are worth: a new, unarmed guard counts one, a seasoned or armed one more. */
export const backing = (sim: Sim) => guardsFree(sim).slice(0, 2).reduce((n, p) => n + sim.bend('fight', p), 0);

// ---------- what wears them down ----------
/** Loyalty won or lost on an ordinary day, and the reasons that last. */
export function driftOf(r: Rise): number {
  const over = Math.max(0, r.cut - RISE.fair) * 10, under = Math.max(0, RISE.fair - r.cut) * 10;
  const good = under * TURNING.kind + (r.care >= 2 ? TURNING.tended : r.care >= 0.5 ? 0.2 : 0);
  // The better they think of the player, the less it takes to stay that way and the more to do better still.
  return good * Math.min(1, (100 - r.loyalty) / 40) - (r.care < 0.5 ? TURNING.alone : 0) - over * TURNING.greed * (1 - r.shape.sense / 250);
}
/** Why they are unhappy, the worst first. */
export const reasons = (sim: Sim, r: Rise): Cause[] => (Object.keys(r.grudges) as Cause[]).filter(k => days(sim, r.grudges[k]!) < 14);
/** The player sold to a gang, or made it stronger some other way. Friends it is after take that badly. */
export function helpedRival(sim: Sim, g: Gang) {
  for (const { c, r } of friendsOf(sim)) if ((r.trouble?.gang ?? r.foe) === g && days(sim, r.grudges.rival ?? -99) >= TURNING.again) { const moved = tally(sim, c); r.grudges.rival = sim.state.day; like(r, -TURNING.foe); sim.say(`${cap(called(sim, c))} heard you did business with ${low(sim, g)}, who are after them${moved()}`, 'bad'); }
}
/** The gang they would go to: one that is after nobody they love, and is not finished. */
function suitor(sim: Sim, r: Rise): Gang | 0 { const l = sim.state.x.rivals.outfits.filter(o => !o.gone && o.gang !== r.foe).map(o => o.gang); return l.length ? sim.rng.pick(l) : 0; }

// ---------- signs ----------
function signs(sim: Sim, c: CornerCrew, r: Rise) {
  const want = TURNING.signs.filter(n => r.loyalty < n).length, who = cap(called(sim, c)), p = bossOfCrew(sim, c);
  if (want < r.sign) { if (r.loyalty >= TURNING.signs[r.sign - 1] + TURNING.round) { r.sign = want as Rise['sign']; r.signed = sim.state.day; if (!want) sim.say(`${who} are back to normal with you`, 'good'); } return; }
  if (want === r.sign || days(sim, r.signed) < TURNING.apart) return; r.sign++; r.signed = sim.state.day;
  if (r.sign === 1) sim.say(`${who} paid late. ${p.first} says it's nothing`, 'bad');
  if (r.sign === 2) sim.say(`${p.first} doesn't pick up any more, and what ${called(sim, c)} send you doesn't add up. You could ask for a sit-down`, 'bad');
  if (r.sign === 3) { r.gang ||= suitor(sim, r); sim.say(r.gang ? `${p.first} was seen with people from ${low(sim, r.gang)}. ${who} won't be yours much longer` : `${who} talk about you as if you were gone already`, 'bad'); }
}
/** What they do once they have had enough. What the player made of them decides which. */
export function turn(sim: Sim, c: CornerCrew, r: Rise, how?: Standing) {
  const g = r.gang || suitor(sim, r), odds: [Standing, number][] = [['quit', 20 + r.shape.cash], ['war', 10 + r.shape.muscle], ['talks', 25 + (100 - r.shape.sense) / 5], ['joined', g ? 25 + (r.grudges.offer === undefined ? 0 : 40) : 0]];
  const to = how ?? sim.rng.weighted(odds), who = cap(called(sim, c)), p = bossOfCrew(sim, c); r.standing = to; r.signed = sim.state.day; r.deal = null; r.trouble = null; r.offer = null; r.plan = null; r.owed = 0; r.struck = sim.state.day; sim.bump('crewTurned');
  if (to === 'quit') sim.say(`${who} are done paying you. "We built this. You just watched."`, 'bad');
  if (to === 'war') sim.say(c.hustle ? `${who} have turned on you. Watch your bank account` : `${who} have turned on you, and they know where your people are`, 'bad');
  if (to === 'talks') { sim.say(`${p.first} has been talking to police about you`, 'bad'); talk(sim); }
  if (to === 'joined' && g) {
    r.gang = g; r.lent = []; const o = outfitOf(sim, g); c.state = 'gone'; if (o.members.length < RIVALS.most) o.members.push({ who: c.boss, boss: false, post: -1, gun: r.shape.muscle > 40 ? 'pistol' : 'bat', cell: 0 }); p.lot = o.lair; sim.state.gangCash[g] += 300 * (r.stage + 1);
    const text = `${who} went over to ${low(sim, g)}${c.hustle ? '' : `, and took ${turfOf(sim, c).length > 1 ? `${turfOf(sim, c).length} corners` : 'their corner'} with them`}`; sim.say(text, 'bad'); sim.report(text);
  }
  sim.report(`${who} fell out with whoever was behind them`);
}
function talk(sim: Sim) { const s = sim.state, d = s.heat.reduce((a, h, i, all) => (h > all[a] ? i : a), 0); sim.crime(d, 18); s.x.feds.file = Math.min(100, s.x.feds.file + 4); }
/** A place of the player's or somebody who sells for them, or the bank account. */
function hit(sim: Sim, c: CornerCrew, r: Rise) {
  const s = sim.state, who = cap(called(sim, c)); r.struck = s.day;
  if (c.hustle) { const n = Math.min(300 * (r.stage + 1), Math.round(s.bank * 0.12)); if (n < 20) return; s.bank -= n; sim.say(`${who} got into your account and moved ${money(n)} out of it`, 'bad'); return; }
  const sellers = worked(sim).map(q => s.people[pitchAt(sim, q)!.who]).filter(p => !away(sim, p)), places = sim.owned().filter(b => sim.kind(b) !== 'home' && !sim.isClosed(b));
  if (sellers.length && (!places.length || sim.rng.chance(0.5))) { const p = sim.rng.pick(sellers); sim.say(`${who} jumped ${p.first} on the corner`, 'bad'); wound(sim, p, sim.rng.range(20, 45), `by ${called(sim, c)}`); return; }
  if (!places.length) return; const b = sim.rng.pick(places), guards = sim.guards(b), held = guards.length > 0 && sim.rng.chance(clamp(guards.reduce((n, p) => n + sim.bend('fight', p), 0) * 0.45 - r.shape.muscle / 400, 0.05, 0.9));
  if (guards.length) fought(sim, guards, held, sim.lotName(b.lot)); if (held) { sim.say(`${who} came for ${sim.lotName(b.lot)}, and your guards sent them home`, 'good'); return; }
  const goods = ITEM_KEYS.filter(k => ITEMS[k].illegal && b.store[k] > 0); for (const k of goods) b.store[k] = Math.ceil(b.store[k] / 2); b.closedUntil = Math.max(b.closedUntil, sim.now() + 24);
  sim.say(`${who} broke into ${sim.lotName(b.lot)}${goods.length ? ', took half of what you keep there' : ''} and smashed the front. Closed for a day`, 'bad');
}
export function dayOfTurning(sim: Sim, c: CornerCrew, r: Rise) {
  if (r.standing === 'with') {
    const n = driftOf(r), x = r.grudges; if (r.cut > RISE.fair) x.cut = sim.state.day; if (r.care < 0.5) x.alone = sim.state.day; else delete x.alone;
    r.loyalty = clamp(r.loyalty + n, 0, 100);
    if (r.vows.supply !== undefined && sim.now() > r.vows.supply) { delete r.vows.supply; if (!r.deal) broke(sim, c, r, 'You promised to supply them, and nothing came'); }
    for (const k of ['help', 'cut'] as const) if (r.vows[k] !== undefined && sim.now() > r.vows[k]!) delete r.vows[k];
    if (!r.offer && !r.trouble && r.loyalty < TURNING.deaf && sim.rng.chance(TURNING.offer)) { const g = suitor(sim, r); if (g) { r.offer = { gang: g, until: sim.now() + TURNING.answer }; sim.say(`${the(sim, g)} made ${called(sim, c)} an offer. Match it, or lose some of what they think of you. See Rivals on your phone`, 'bad'); } }
    signs(sim, c, r); if (r.sign === 3 && r.loyalty < TURNING.signs[2] && days(sim, r.signed) >= TURNING.apart) turn(sim, c, r); return;
  }
  if (laidUp(sim, c)) return;
  if (r.standing === 'war' && sim.rng.chance(TURNING.hits)) hit(sim, c, r); if (r.standing === 'talks' && days(sim, r.struck) >= TURNING.talks) { r.struck = sim.state.day; talk(sim); sim.say(`${cap(called(sim, c))} are still talking to police about you`, 'bad'); }
}
export function hourOfTurning(sim: Sim) {
  const x = sim.state.x.rise, now = sim.now(), t = x.talk;
  for (const { c, r } of friendsOf(sim)) {
    if (r.trouble && now >= r.trouble.until) settleTrouble(sim, c, r, sim.rng.chance(holdOdds(r, 'none')), false);
    if (r.offer && now >= r.offer.until) { const moved = tally(sim, c); r.gang = r.offer.gang; r.offer = null; r.grudges.offer = sim.state.day; like(r, -TURNING.ignored); sim.say(`You let the offer to ${called(sim, c)} stand. They are thinking about it${moved()}`, 'bad'); }
  }
  if (!t) return; const c = crewsHere(sim).find(q => q.corner === t.corner), r = c && riseOf(sim, c); if (!c || !r) { x.talk = null; return; }
  // A gang's boss comes first: there is only one table.
  const first = sim.state.x.rivals.talk; if (first && !t.met && t.at < first.until && t.until > first.at) { t.at = first.until + 1; t.until = t.at + TURNING.stay; t.told = false; }
  if (!t.told && now >= t.at) { t.told = true; sim.say(`${bossOfCrew(sim, c).first} is waiting at a ${seatWord(t)} ${venueName(sim, t)}`, 'good'); }
  if (now >= t.until) { x.talk = null; if (!t.met) { const moved = tally(sim, c); like(r, -8); sim.say(`You stood ${bossOfCrew(sim, c).first} up${moved()}`, 'bad'); } }
}

// ---------- answers ----------
export const matchCost = (r: Rise) => TURNING.match * (r.stage + 1);
export function matchOffer(sim: Sim, c: CornerCrew): Result {
  const r = riseOf(sim, c); if (!r?.offer) return no('Nobody has made them an offer.'); const n = matchCost(r); if (sim.state.dirty < n) return no(`You need ${money(n)}.`); sim.state.dirty -= n; r.offer = null; delete r.grudges.offer; like(r, 7); return ok('"We weren\'t going anywhere. But it\'s nice to be asked."');
}
/** Guards help hold off the gang that is after a crew. */
export function sendGuards(sim: Sim, c: CornerCrew): Result {
  const r = riseOf(sim, c), l = guardsFree(sim).slice(0, 2); if (!r?.trouble) return no('Nobody is after them.'); if (!l.length) return no('You have no guard free and on their feet.'); const won = sim.rng.chance(holdOdds(r, 'guards', backing(sim))); fought(sim, l, won, called(sim, c)); settleTrouble(sim, c, r, won, true);
  return ok(won ? `${l[0].first} stood with them, and it was enough.` : `${l[0].first} stood with them. It wasn't enough.`);
}
export const canSit = (r: Rise) => r.sign > 0 || (r.standing !== 'with' && r.standing !== 'joined' && r.standing !== 'over');
/** Even a crew at war comes to a table, because nobody can live like that for long. */
export function askSit(sim: Sim, c: CornerCrew): Result {
  const x = sim.state.x.rise, r = riseOf(sim, c), now = sim.now(); if (!r || !canSit(r)) return no('There is nothing to settle.'); if (x.talk || sim.state.x.rivals.talk) return no('You have a sit-down waiting already.'); if (laidUp(sim, c)) return no('They are in no state to talk.');
  const m = pickVenue(sim, c.lot); if (!m) return no('Nowhere in town is neutral enough.'); const at = now + TURNING.wait; x.talk = { corner: c.corner, ...m, at, until: at + TURNING.stay, told: false, met: false, patience: 2 };
  return ok(`${bossOfCrew(sim, c).first} will be at a ${seatWord(m)} ${venueName(sim, m)} in ${TURNING.wait} hours. ${wayIn(m)}`);
}
/** Something is in the way where they were going to meet. Returns the new place, for the waypoint. */
export function moveCrewTalk(sim: Sim, c: CornerCrew): { x: number; z: number; label: string } | null {
  const t = sim.state.x.rise.talk, m = t && pickVenue(sim, c.lot, t); if (!t || !m) return null; Object.assign(t, m, { until: Math.max(t.until, sim.now() + 3) });
  sim.say(`${bossOfCrew(sim, c).first} moved the sit-down. They are at a ${seatWord(m)} ${venueName(sim, m)} now`, 'info'); return { x: m.x, z: m.z, label: `Sit-down ${venueName(sim, m)}` };
}
export type Put = 'cut' | 'cash' | 'help' | 'supply';
export const sorryCost = (r: Rise) => 300 * (r.stage + 1);
/** What the player can put on the table, and how much each counts. */
export function puts(sim: Sim, c: CornerCrew, r: Rise): { is: Put; label: string; note: string; worth: number; off?: string }[] {
  const n = sorryCost(r), low = Math.round(RISE.cut * 100);
  return [{ is: 'cut', label: `Take ${low}% from now on`, note: `Putting it up again within ${TURNING.vow} days breaks your word`, worth: r.cut > RISE.cut ? 12 + (r.cut - RISE.cut) * 100 : 6 },
    { is: 'cash', label: `Put ${money(n)} on the table`, note: 'For what they went through', worth: 20, off: sim.state.dirty < n ? 'You don\'t have it on you' : undefined },
    { is: 'help', label: 'Promise to be there next time', note: 'When a gang comes for them', worth: 16 },
    { is: 'supply', label: 'Promise to supply them', note: `About ${dailyNeed(sim, c, r)} a day, set up within 3 days`, worth: 12, off: r.deal ? 'You do already' : undefined }];
}
/** What it takes to make peace. The player's word among gangs counts for something here too. */
export const needed = (sim: Sim, r: Rise) => Math.round(clamp(62 - r.loyalty, 12, 60) + (r.standing === 'war' ? 14 : r.standing === 'talks' ? 10 : r.standing === 'quit' ? 5 : 0) - (sim.state.x.rivals.word - 60) / 5);
export function putTo(sim: Sim, c: CornerCrew, on: Put[]): Result {
  const x = sim.state.x.rise, t = x.talk, r = riseOf(sim, c); if (!t || !r || t.corner !== c.corner) return no('The table is empty.'); const all = puts(sim, c, r).filter(q => on.includes(q.is) && !q.off), sum = all.reduce((n, q) => n + q.worth, 0), p = bossOfCrew(sim, c), done = (deal: boolean) => { sim.state.x.barter.closed = { at: t.at, deal }; x.talk = null; };
  if (sum < needed(sim, r)) { if (--t.patience > 0) return no(`"That's it?" ${p.first} waits.`); done(false); like(r, -4); return no(`${p.first} has heard enough.`); }
  const until = sim.now() + TURNING.vow * 24; for (const q of all) { if (q.is === 'cash') sim.state.dirty -= sorryCost(r); if (q.is === 'cut') { r.cut = RISE.cut; r.vows.cut = until; } if (q.is === 'help') r.vows.help = until; if (q.is === 'supply') r.vows.supply = sim.now() + 72; }
  mend(sim, r, TURNING.mended); done(true); sim.bump('crewMended'); sim.say(`You and ${called(sim, c)} are good again`, 'good'); return ok('"All right. We start over. Don\'t make me sit here again."');
}
function mend(sim: Sim, r: Rise, loyalty: number) { r.standing = 'with'; r.loyalty = Math.max(r.loyalty, loyalty); r.sign = 0; r.signed = sim.state.day; r.gang = 0; r.grudges = {}; r.offer = null; r.care = Math.max(r.care, 3); }
export const bossCost = (r: Rise) => TURNING.boss * (r.stage + 1);
/** Odds that the others go along with it. The harder the crew, the harder it is. */
export const bossOdds = (sim: Sim, r: Rise) => clamp(0.55 + Math.min(3, guardsFree(sim).length) * 0.1 - r.shape.muscle / 400, 0.2, 0.85);
function successor(sim: Sim, c: CornerCrew): Person {
  const s = sim.state, id = s.people.length, names = makeNamer(sim.rng), old = bossOfCrew(sim, c);
  s.people.push({ id, first: names.first(), last: names.surname(), family: 20000 + id, job: 'gang', lot: old.lot, rel: 10, favors: 0, progress: 0, links: [], memory: [], met: true, chatDay: -1, leanDay: -9, look: sim.rng.int(0, 1e6), crew: null, post: -1 }); c.boss = id; return s.people[id];
}
/** Pays somebody else in the crew to take over. */
export function newBoss(sim: Sim, c: CornerCrew): Result {
  const r = riseOf(sim, c); if (!r || !canSit(r)) return no('They are happy with the boss they have.'); if (r.stage < 1) return no('There are only a few of them. Nobody else could run it.'); const n = bossCost(r); if (sim.state.dirty < n) return no(`You need ${money(n)}.`);
  const won = sim.rng.chance(bossOdds(sim, r)), old = bossOfCrew(sim, c); sim.state.dirty -= n; if (!won) { r.loyalty = Math.min(r.loyalty, 10); turn(sim, c, r, 'war'); return ok(`Somebody talked. ${old.first} knows it was you.`); }
  const p = successor(sim, c); r.grown = Math.max(0, r.grown - 20); mend(sim, r, 62); sim.report(`${sim.name(p)} runs ${called(sim, c)} now, and ${sim.name(old)} left town`); return ok(`${old.first} is out. ${sim.name(p)} runs them now, and knows who to thank.`);
}
/** Without the player's goods and guns a crew that lives off them comes back. Others take it as an insult. */
export function cutOff(sim: Sim, c: CornerCrew): Result {
  const r = riseOf(sim, c); if (!r || !canSit(r)) return no('There is no reason to.'); if (!r.deal && days(sim, r.handed) > 6 && r.shape.cash < 25) return no('They don\'t get enough from you to notice.');
  r.deal = null; r.handed = sim.state.day - 9; const lean = r.shape.cash / 110; r.shape.cash = Math.max(0, r.shape.cash - 25); r.grown = Math.max(0, r.grown - 15);
  if (sim.rng.chance(clamp(lean, 0.1, 0.8))) { mend(sim, r, 48); return ok('It took them a day to find out what they had. They want to keep working with you.'); }
  like(r, -10); return ok('"We\'ll find it somewhere else." They took that badly.');
}
export function goToWar(sim: Sim, c: CornerCrew): Result { const r = riseOf(sim, c); if (!r || r.standing === 'war' || r.standing === 'joined') return no('Too late for that.'); r.loyalty = Math.min(r.loyalty, 15); turn(sim, c, r, 'war'); return ok('They will know it by tonight.'); }
export const strikeOdds = (sim: Sim, r: Rise) => clamp(guardsFree(sim).slice(0, 3).reduce((n, p) => n + sim.bend('fight', p), 0) * 0.28 - r.shape.muscle / 350, 0.05, 0.9);
/** Sends guards after them, once a day. Each win takes a corner or clients, and the last one finishes them. */
export function strike(sim: Sim, c: CornerCrew): Result {
  const r = riseOf(sim, c), l = guardsFree(sim).slice(0, 3); if (r?.standing !== 'war') return no('You are not at war with them.'); if (!l.length) return no('You have no guard free and on their feet.'); if (r.went === sim.state.day) return no('Your people went after them today.');
  const won = sim.rng.chance(strikeOdds(sim, r)); r.went = sim.state.day; fought(sim, l, won, called(sim, c)); if (!won) return ok(`${l[0].first} and the others got chased off.`);
  if (c.hustle ? r.clients <= 3 : !r.more.length) { finish(sim, c, r); return ok('That was the last of them.'); } const was = r.more[r.more.length - 1]; beaten(sim, c, r, 1); return ok(c.hustle ? 'You smashed up half their machines.' : `They are off ${sim.city.corners[was].name}.`);
}
export function finish(sim: Sim, c: CornerCrew, r: Rise) { r.standing = 'over'; r.trouble = null; r.deal = null; c.state = 'beaten'; sim.bump('crews'); sim.say(`${cap(called(sim, c))} are finished`, 'good'); }
/** The player put their boss down. A small gang has somebody who takes over, and it is war from then on. True if they go on. */
export function bossDown(sim: Sim, c: CornerCrew): boolean {
  const r = riseOf(sim, c); if (!r) return false; if (r.stage < 2) { r.standing = 'over'; r.trouble = null; r.deal = null; return false; }
  const old = bossOfCrew(sim, c), p = successor(sim, c); beaten(sim, c, r, 1); beaten(sim, c, r, 1); r.loyalty = 0; r.sign = 3; sim.say(`${old.first} is dead, and ${sim.name(p)} runs ${called(sim, c)} now`, 'info'); if (r.standing !== 'war') turn(sim, c, r, 'war'); return true;
}
/** The other gang's boss, for the card of a crew that has an offer or is in trouble. */
export const theirBoss = (sim: Sim, g: Gang) => { const b = bossOf(outfitOf(sim, g)); return b ? sim.name(person(sim, b)) : 'nobody'; };
