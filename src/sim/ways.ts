import { money } from '../core/money';
import { clamp } from '../core/rng';
import { fear, mindOf, remember, vassal, loyal } from './bosses';
import { GANGS, type Gang } from './data';
import type { Feature } from './features';
import { holding } from './leverage';
import { head } from './meeting';
import { gangFriction } from './gangops';
import { JOBS, crowned, fileOf, fullName, known, scattered } from './nemesis';
import { officers, paidOff, rankName } from './precinct';
import { askTalk, bossOf, low, memberBy, outfitOf, person, posts, shopsOf, startWar, starving, the, type Member, type Outfit } from './rivals';
import type { Result, Sim } from './sim';
import { fallen, forces } from './war';

/**
 * The five ways to finish a gang: wipe them out (rivals.ts), starve them, lock their leaders up, take them over, or break
 * them from inside. A gang that is finished stays finished, and one that works for the player counts as beaten too.
 */
export type Way = 'wiped' | 'starved' | 'locked' | 'taken' | 'turned';
export const WAYS = {
  /** Mornings with no shop before the rest of them drift away. */ starve: 3,
  /** What one favor from a paid sergeant adds to a case, a tip to police, and a raid. It takes 100. */ favor: 25, tip: 35, raid: 20,
  /** A gang is beaten down with this few shops or people, and folds if its boss is this scared. */ shops: 1, people: 2, fold: 45, /** A boss the player is holding something over folds this much sooner. */ sooner: 20,
  /** What a lieutenant wants for each of their levels, and days until they move. */
  /** The daily chance the lieutenant gives themselves away. Each helper adds their own, see HELPERS. */ slip: 0.02, price: 600, plot: 5,
  /** A day's share from a gang that works for the player, for each of its shops. */ tribute: 60,
};
const ok = (text: string): Result => ({ ok: true, text }), no = (text: string): Result => ({ ok: false, text });
const say = (sim: Sim, text: string, tone: 'good' | 'bad' | 'info' = 'info') => { sim.report(text); sim.say(text, tone); };

/** Gone for good: nobody picks up the name. */
export const finished = (sim: Sim, g: Gang) => { const o = outfitOf(sim, g); return !!o.gone && o.looted; };
/** Whether this boss no longer stands against the player. */
export const beaten = (sim: Sim, g: Gang) => finished(sim, g) || vassal(sim, g) || loyal(sim, g) || head(sim);

/** A gang breaks up without a last stand: its shops go free and nobody is left to carry the name. */
export function finishOff(sim: Sim, o: Outfit, how: Way) {
  const g = o.gang, s = sim.state, shops = shopsOf(sim, g).map(b => b.lot);
  for (const b of shopsOf(sim, g)) { b.faction = -1; b.status = 'free'; b.protect = false; }
  for (const v of s.influence) v[g] = 0;
  s.hostility[g] = 0; s.x.barter.owed = s.x.barter.owed.filter(d => d.gang !== g); s.x.barter.dues = s.x.barter.dues.filter(d => d.gang !== g); scattered(sim, g, how === 'locked' ? 'Put away for good' : 'Left town');
  for (const m of o.members) person(sim, m).job = 'gone';
  o.members = []; o.gone = s.day; o.looted = true; o.found = false; o.treaties = []; o.wants = null; o.war = 0; o.score = 0;
  const m = mindOf(sim, g); m.works = 0; m.plot = null; if (s.x.rivals.talk?.gang === g) s.x.rivals.talk = null;
  say(sim, how === 'locked' ? `Police took ${low(sim, g)} apart. Their leaders are not coming back` : `${the(sim, g)} are finished. With nothing left to run, the last of them drifted away`, 'good');
  fallen(sim, g, shops);
}

// ---------- lock them up ----------
/** A sergeant on the payroll with a favor to spend. */
export const contact = (sim: Sim) => officers(sim).map((o, d) => ({ o, d })).filter(q => paidOff(sim, q.d) && q.o.favors > 0).sort((a, b) => b.o.favors - a.o.favors)[0];
export function addCase(sim: Sim, g: Gang, n: number) {
  const o = outfitOf(sim, g), m = mindOf(sim, g); if (o.gone) return;
  m.file = Math.min(100, m.file + n);
  if (m.file >= 100) finishOff(sim, o, 'locked');
}
export function buildCase(sim: Sim, g: Gang): Result {
  const o = outfitOf(sim, g), m = mindOf(sim, g); if (o.gone) return no('There is nobody left to charge.'); if (m.filed === sim.state.day) return no('Give it a day.');
  const c = contact(sim); if (!c) return no('You need a sergeant on your payroll who owes you a favor.');
  c.o.favors--; m.filed = sim.state.day; remember(sim, g, 'police'); addCase(sim, g, WAYS.favor);
  return ok(finished(sim, g) ? `${rankName(c.o)} closes the case. They are not coming back.` : `${rankName(c.o)} adds to the file on ${low(sim, g)}: ${m.file} of 100.`);
}

// ---------- take them over ----------
export const weakened = (sim: Sim, g: Gang) => shopsOf(sim, g).length <= WAYS.shops || outfitOf(sim, g).members.length <= WAYS.people;
/** Why this boss won't work for the player yet, or null. */
export function proud(sim: Sim, g: Gang): string | null {
  if (outfitOf(sim, g).gone || vassal(sim, g)) return 'There is nobody to ask.';
  if (!weakened(sim, g)) return `Beat them down first: to ${WAYS.shops} shop or ${WAYS.people} people.`;
  const fold = WAYS.fold - (holding(sim, g) ? WAYS.sooner : 0);
  if (fear(sim, g) < fold) return `Their boss is not scared enough of you: ${fear(sim, g)} of ${fold}. Hold more, and bring more muscle.`;
  return null;
}
function serve(sim: Sim, o: Outfit) {
  const g = o.gang, m = mindOf(sim, g); m.works = sim.state.day; m.plot = null; m.starved = 0; o.war = 0; o.score = 0; o.wants = null; o.treaties = []; sim.state.hostility[g] = 0;
  fallen(sim, g, []);
}
/** Said across the table. */
export function takeOver(sim: Sim, g: Gang): Result {
  const why = proud(sim, g); if (why) return no(why); if (sim.state.x.rivals.talk?.gang !== g) return no('Say it to their face. Set a sit-down first.');
  serve(sim, outfitOf(sim, g)); sim.state.x.rivals.talk = null; sim.state.x.barter.closed = { at: sim.now(), deal: true }; sim.bump('takenOver');
  say(sim, `${the(sim, g)} work for you now`, 'good'); return ok('"You\'ve made your point. What do you need from us?"');
}
export const summon = (sim: Sim, g: Gang): Result => (proud(sim, g) ? no(proud(sim, g)!) : askTalk(sim, g));

// ---------- break them from inside ----------
export type Helper = 'sergeant' | 'crew' | 'mouth';
/** Who can be brought in on it: what each adds to the odds, and the daily chance they give it away. */
export const HELPERS: Record<Helper, { odds: number; slip: number; price: number }> = {
  sergeant: { odds: 0.15, slip: 0.01, price: 0 }, crew: { odds: 0.1, slip: 0.03, price: 0 }, mouth: { odds: 0.2, slip: 0.05, price: 800 },
};
export const turnPrice = (sim: Sim, m: Member) => {
  const f = fileOf(sim, m.who);
  const fric = f ? gangFriction(sim, f.gang) : 0;
  const disc = f?.job === 'right' && fric >= 40 ? 0.65 : 1;
  return Math.round(WAYS.price * (f?.level ?? 1) * disc);
};
/** The lieutenants of theirs the player knows well enough to approach. */
export const approachable = (sim: Sim, g: Gang) => outfitOf(sim, g).members.filter(m => { const f = fileOf(sim, m.who); return !m.boss && m.cell <= sim.now() && !!f?.job && known(sim, f, 'name') && known(sim, f, 'job'); });
export function turnOdds(sim: Sim, m: Member, g: Gang) {
  const f = fileOf(sim, m.who)!, t = outfitOf(sim, g).temper, fric = gangFriction(sim, g);
  const fricBonus = f.job === 'right' && fric >= 40 ? 0.2 : fric >= 70 ? 0.1 : 0;
  return clamp(0.35 + (mindOf(sim, g).plot?.who === m.who ? mindOf(sim, g).plot!.helpers ?? [] : []).reduce((n, h) => n + HELPERS[h].odds, 0) + (f.weak === 'greedy' ? 0.3 : 0) + (f.job === 'right' ? 0.15 : 0) + fricBonus + (weakened(sim, g) ? 0.15 : 0) + fear(sim, g) / 500 - (t === 'proud' ? 0.1 : 0), 0.1, 0.9);
}
export function turnLieutenant(sim: Sim, g: Gang, who: number): Result {
  const m = mindOf(sim, g), q = approachable(sim, g).find(k => k.who === who); if (vassal(sim, g) || !q) return no('You can\'t get to them.'); if (m.plot) return no('One of theirs is already working on it.');
  const n = turnPrice(sim, q); if (sim.state.dirty < n) return no(`They want ${money(n)}.`);
  sim.state.dirty -= n; m.plot = { who, at: sim.now() + WAYS.plot * 24 }; sim.bump('turned');
  return ok(`"Give me ${WAYS.plot} days. If this gets out, you never met me."`);
}
export const slipOdds = (sim: Sim, g: Gang) => WAYS.slip + (mindOf(sim, g).plot?.helpers ?? []).reduce((n, h) => n + HELPERS[h].slip, 0);
/** Who could still be brought in: a sergeant with a favor, a raised crew, or another of theirs who can be bought. */
export function helpersFor(sim: Sim, g: Gang): Helper[] {
  const p = mindOf(sim, g).plot; if (!p) return [];
  const mouth = outfitOf(sim, g).members.some(m => { const f = fileOf(sim, m.who); return !m.boss && m.who !== p.who && m.cell <= sim.now() && f?.weak === 'greedy' && known(sim, f, 'weak'); });
  const able: Record<Helper, boolean> = { sergeant: !!contact(sim), crew: !!forces(sim)[0], mouth };
  return (Object.keys(able) as Helper[]).filter(h => able[h] && !p.helpers?.includes(h));
}
export function addHelper(sim: Sim, g: Gang, h: Helper): Result {
  const p = mindOf(sim, g).plot; if (!p || !helpersFor(sim, g).includes(h)) return no('They can\'t be brought in.');
  if (sim.state.dirty < HELPERS[h].price) return no(`They want ${money(HELPERS[h].price)}.`);
  sim.state.dirty -= HELPERS[h].price; if (h === 'sergeant') contact(sim).o.favors--;
  (p.helpers ??= []).push(h); return ok('They are in. One more person who knows.');
}
function caught(sim: Sim, g: Gang, q: Member, name: string) {
  const o = outfitOf(sim, g); mindOf(sim, g).plot = null;
  scattered(sim, g, 'Found out, and never seen again', q.who); person(sim, q).job = 'gone'; o.members = o.members.filter(k => k !== q); posts(sim, o);
  remember(sim, g, 'plotted'); startWar(sim, g, `${the(sim, g)} found out ${name} was working for you. It's war`);
}
function spring(sim: Sim, g: Gang) {
  const m = mindOf(sim, g), o = outfitOf(sim, g), plot = m.plot!, q = o.members.find(k => k.who === plot.who), boss = bossOf(o);
  const odds = q ? turnOdds(sim, q, g) : 0; m.plot = null;
  if (!q || !boss || q.boss) { say(sim, `Your man inside ${low(sim, g)} never got his chance`); return; }
  const f = fileOf(sim, q.who)!, name = fullName(sim, f);
  if (sim.rng.chance(odds)) {
    const old = sim.name(person(sim, boss)); scattered(sim, g, 'Brought down from inside', boss.who); person(sim, boss).job = 'gone'; o.members = o.members.filter(k => k !== boss);
    q.boss = true; crowned(sim, q); posts(sim, o); sim.bump('broughtDown'); say(sim, `${name} brought ${old} down, and runs ${low(sim, g)} for you now`, 'good'); serve(sim, o);
  } else caught(sim, g, q, name);
}

// ---------- time ----------
function day(sim: Sim) {
  for (const g of GANGS) {
    const o = outfitOf(sim, g), m = mindOf(sim, g); if (o.gone) continue;
    // Every day it takes is another day somebody can give it away.
    const q = m.plot && o.members.find(k => k.who === m.plot!.who);
    if (q && sim.rng.chance(slipOdds(sim, g))) { caught(sim, g, q, fullName(sim, fileOf(sim, q.who)!)); continue; }
    if (m.works) { const n = Math.min(sim.state.gangCash[g], shopsOf(sim, g).length * WAYS.tribute); sim.state.gangCash[g] -= n; sim.state.dirty += n; if (n) sim.bump('earned', n); continue; }
    // Starving: only a gang the player has gone after, so the city doesn't empty on its own.
    if (starving(sim, g)) {
      if (++m.starved >= WAYS.starve) finishOff(sim, o, 'starved');
      else if (m.starved === 1) say(sim, `${the(sim, g)} have no shop left to sell from. Keep it that way and they break up`, 'good');
    } else m.starved = 0;
  }
}
function hour(sim: Sim) {
  for (const g of GANGS) {
    const m = mindOf(sim, g); if (outfitOf(sim, g).gone) { m.works = 0; m.plot = null; continue; }
    if (m.plot && !memberBy(sim, m.plot.who)) m.plot = null;
    if (m.plot && sim.now() >= m.plot.at) spring(sim, g);
  }
}
export const jobLabel = (sim: Sim, m: Member) => { const j = fileOf(sim, m.who)?.job; return j ? JOBS[j].label.toLowerCase() : 'soldier'; };
export const ways = { fresh: (): Record<string, never> => ({}), day, hour } satisfies Feature<Record<string, never>>;
