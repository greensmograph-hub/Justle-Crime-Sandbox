import { Rng, clamp } from '../core/rng';
import { GANGS, type Gang } from './data';
import type { Feature } from './features';
import { allowed } from './meeting';
import { earnFavor, holding, quiet, struck } from './leverage';
import { bossOf, breakDeals, dealWith, fighting, low, outfitOf, person, posts, shopsOf, startWar, the, type Temper } from './rivals';
import { backed } from './rise';
import type { Sim } from './sim';
import { onDeed, warNow } from './war';
import { eventBossOpinion } from './scenarioEvents';

/**
 * What each gang's boss makes of the player: an opinion with its reasons, how scared they are, and the move they make when the
 * player goes after somebody. Every boss decides for themselves, in character. They don't gang up as a matter of course.
 */
export type Deed = 'killed' | 'killedBoss' | 'shop' | 'robbed' | 'police' | 'broke' | 'faithless' | 'kept' | 'stoodUp' | 'truce' | 'gift' | 'enemy' | 'noise' | 'spurned' | 'plotted' | 'sent' | 'exposed' | 'leaked' | 'poached' | 'collected' | 'shookdown' | 'undercut' | 'eased' | 'threatened' | 'sided' | 'walkedOut';
/** `n`: what one is worth, `most`: the furthest they add up to. */
export const DEEDS: Record<Deed, { n: number; most: number; why: string }> = {
  killed: { n: -12, most: -36, why: 'You killed one of theirs' }, killedBoss: { n: -40, most: -60, why: 'You killed their old boss' },
  shop: { n: -12, most: -36, why: 'You took a shop of theirs' }, robbed: { n: -30, most: -45, why: 'You robbed their safehouse' }, police: { n: -25, most: -50, why: 'You set the police on them' },
  broke: { n: -30, most: -60, why: 'You broke your word to them' }, faithless: { n: -10, most: -30, why: 'You don\'t keep your word' }, stoodUp: { n: -10, most: -20, why: 'You stood them up' },
  kept: { n: 15, most: 30, why: 'You kept a deal with them' }, truce: { n: 6, most: 18, why: 'You paid your respects in cash' }, gift: { n: 6, most: 18, why: 'You sent something ahead' },
  enemy: { n: 12, most: 36, why: 'You hurt a gang they hate' }, noise: { n: -4, most: -20, why: 'You are making noise in their city' }, spurned: { n: -12, most: -24, why: 'They asked you to make peace, and you didn\'t' },
  sent: { n: -20, most: -30, why: 'You sent people after them' },
  plotted: { n: -30, most: -45, why: 'You turned one of theirs against them' },
  threatened: { n: -15, most: -30, why: 'You threatened them' }, sided: { n: -10, most: -20, why: 'You took the other side at the table' }, walkedOut: { n: -8, most: -16, why: 'You walked out on the table' },
  exposed: { n: -30, most: -60, why: 'You put their business in the street' }, leaked: { n: -20, most: -40, why: 'Their secret got out while you had it' }, poached: { n: -8, most: -24, why: 'You sold on their corner' },
  collected: { n: -8, most: -24, why: 'You collected on their corner' }, shookdown: { n: -12, most: -36, why: 'You shook down a shop that pays them' },
  undercut: { n: -4, most: -24, why: 'Your low price takes their buyers' }, eased: { n: 2, most: 10, why: 'Your high price sends them buyers' },
};
/** The deeds that are a blow to the gang they are done to. */
const BLOWS: Deed[] = ['killed', 'killedBoss', 'shop', 'robbed', 'police', 'plotted', 'sent', 'exposed'];
export type Move = 'out' | 'profit' | 'back' | 'broker' | 'arm' | 'both' | 'strike';
export const BOSS = {
  /** A boss this scared keeps quiet, however much they hate the player. */ scared: 60,
  /** Days between one move of theirs and the next, and before what they remember fades by a point. */ rest: 3, fades: 3,
  /** Opinion of somebody they would stand beside, and of a loyal ally, who counts as won over. */ warm: 20, loyal: 40,
  /** What they put behind somebody they are arming, and days before double dealing comes out. */ arms: 500, shows: 3,
  /** Days a gang has to take the player's side of a brokered peace to heart. */ brokered: 4,
};
export interface Mind {
  deeds: { is: Deed; n: number; day: number }[]; /** How many blows the player has struck them, by kind. */ blows: Partial<Record<Deed, number>>;
  /** The day of their last move, what it was, and whom it was about. */ acted: number; last: { move: Move; about: Gang; day: number } | null;
  /** A gang they are waiting to answer to, set by a blow against it. */ stirred: Gang | 0;
  /** Who they asked the player to leave alone, and until what day. */ asked: { for: Gang; until: number } | null; /** Day their double dealing comes out. */ shows: number;
  // What the five ways keep, see ways.ts.
  /** The police case against their leaders, 0 to 100, and the day the player last added to it. */ file: number; filed: number;
  /** Mornings with no shop and no corner. */ starved: number; /** The day they started working for the player, or 0. */ works: number;
  /** A lieutenant of theirs the player has turned, and when they move. */ plot: { who: number; at: number; /** Who else is in on it, see ways.ts. */ helpers?: ('sergeant' | 'crew' | 'mouth')[] } | null;
}
export interface Bosses { minds: Mind[] }
const blank = (): Mind => ({ deeds: [], blows: {}, acted: -9, last: null, stirred: 0, asked: null, shows: 0, file: 0, filed: -1, starved: 0, works: 0, plot: null });
export const mindOf = (sim: Sim, g: Gang): Mind => sim.state.x.bosses.minds[g - 1] ??= blank();
/** Whether this gang answers to the player now. */
export const vassal = (sim: Sim, g: Gang) => !!sim.state.x.bosses.minds[g - 1]?.works;

function note(sim: Sim, g: Gang, is: Deed) {
  const m = mindOf(sim, g), d = DEEDS[is]; let e = m.deeds.find(q => q.is === is); if (!e) m.deeds.push(e = { is, n: 0, day: 0 });
  e.n = d.n < 0 ? Math.max(d.most, e.n + d.n) : Math.min(d.most, e.n + d.n); e.day = sim.state.day;
}
/** The player did something to a gang. That gang remembers, and the other bosses take note of a blow. */
export function remember(sim: Sim, g: Gang, is: Deed) {
  const m = mindOf(sim, g); note(sim, g, is);
  if (is === 'broke') for (const q of GANGS) if (q !== g) note(sim, q, 'faithless');
  if (is === 'kept') earnFavor(sim, g, 'for keeping your word');
  if (!BLOWS.includes(is)) return;
  struck(sim, g, is);
  m.blows[is] = (m.blows[is] ?? 0) + 1;
  // Somebody who asked for them to be left alone takes this one personally.
  for (const q of GANGS) { const k = mindOf(sim, q); if (k.asked?.for === g && k.asked.until >= sim.state.day) { k.asked = null; note(sim, q, 'spurned'); } }
  for (const q of GANGS) {
    const o = outfitOf(sim, q); if (q === g || o.gone || vassal(sim, q) || allowed(sim, q, g)) continue;
    const k = mindOf(sim, q), seen = k.deeds.find(e => e.is === 'enemy' || e.is === 'noise')?.day === sim.state.day;
    if (!seen) { const foe = fighting(sim, q, g); note(sim, q, foe ? 'enemy' : 'noise'); if (foe) earnFavor(sim, q, `for going after ${low(sim, g)}`); }
    k.stirred = g;
  }
  onDeed(sim, g, is);
}

// ---------- what they think ----------
export interface Opinion { total: number; reasons: { why: string; n: number }[] }
export function opinion(sim: Sim, g: Gang): Opinion {
  const reasons = mindOf(sim, g).deeds.map(e => ({ why: DEEDS[e.is].why, n: e.n })), add = (why: string, n: number) => { if (n) reasons.push({ why, n }); };
  add(sim.state.x.rivals.word >= 60 ? 'Your word is good' : 'Your word is doubted', Math.round((sim.state.x.rivals.word - 60) / 4));
  if (dealWith(sim, g, 'pact')) add('You are fighting side by side', 25); else if (dealWith(sim, g, 'peace')) add('You are at peace', 10); else if (dealWith(sim, g, 'turf')) add('You keep your distance', 6);
  add('Still sore at you', -Math.round(Math.max(0, sim.state.hostility[g] - 30) / 3));
  if (holding(sim, g)) add('You are holding something over them', -15);
  for (const r of eventBossOpinion(sim, g).reasons) add(r.why, r.n);
  reasons.sort((a, b) => Math.abs(b.n) - Math.abs(a.n));
  return { total: clamp(reasons.reduce((n, r) => n + r.n, 0), -100, 100), reasons };
}
export const opinionWord = (n: number) => (n <= -40 ? 'Hates you' : n <= -15 ? 'Holds it against you' : n < BOSS.warm ? 'Has no view yet' : n < BOSS.loyal ? 'Likes you' : 'Would stand by you');
/** How strong the player looks on the street. */
export function power(sim: Sim): number {
  const s = sim.state, shops = s.biz.filter(b => b.faction === 0 && b.lot !== sim.city.home).length, muscle = backed(sim).filter(q => !q.c.hustle && q.r.standing === 'with').reduce((n, q) => n + q.r.shape.muscle, 0);
  const done = GANGS.filter(g => outfitOf(sim, g).looted || vassal(sim, g)).length;
  return sim.corners(0) * 4 + shops * 5 + sim.crew().filter(p => p.crew === 'guard').length * 6 + muscle / 2 + (s.stats.fallen ?? 0) * 2 + done * 15;
}
const NERVE: Record<Temper, number> = { hothead: -12, proud: -6, greedy: 0, careful: 10 };
/** 0 to 100: how scared this boss is of the player. */
export function fear(sim: Sim, g: Gang): number { const o = outfitOf(sim, g); return clamp(Math.round(power(sim) + 15 - shopsOf(sim, g).length * 6 - o.members.length * 3 + NERVE[o.temper]), 0, 100); }
export const fearWord = (n: number) => (n < 25 ? 'Not worried' : n < BOSS.scared ? 'Wary of you' : 'Scared of you');
/** A loyal ally: fighting beside the player, and thinking well of them. A truce alone doesn't count. */
export const loyal = (sim: Sim, g: Gang) => !!dealWith(sim, g, 'pact') && opinion(sim, g).total >= BOSS.loyal;

// ---------- what they do about it ----------
/** How much each move appeals to this boss, about the gang the player just hit. */
export function leanings(sim: Sim, g: Gang, about: Gang): [Move, number][] {
  const o = outfitOf(sim, g), x = outfitOf(sim, about), t = o.temper, view = opinion(sim, g).total, scared = fear(sim, g) >= BOSS.scared, weak = shopsOf(sim, about).length <= 2 || x.members.length <= 2;
  const feud = fighting(sim, g, about), heat = sim.state.heat.reduce((n, h) => n + h, 0) / sim.state.heat.length, busy = !!sim.state.x.rivals.talk, grudge = Math.max(0, -view);
  const odds: Record<Move, number> = {
    out: 25 + (t === 'careful' ? 20 : 0) + (scared ? 25 : 0) + (t === 'proud' && view > 0 ? 20 : 0),
    profit: shopsOf(sim, about).length && !dealWith(sim, g, 'pact') ? (t === 'greedy' ? 40 : 8) + (weak ? 15 : 0) : 0,
    back: view > -10 ? Math.max(0, view) + (feud ? 35 : 0) : 0,
    broker: x.gone || busy || view <= -20 || weak ? 0 : (t === 'careful' ? 30 : 6) + (heat > 40 ? 20 : 0),
    arm: scared || feud || x.gone ? 0 : grudge * 0.6 + (t === 'proud' ? 8 : 0),
    both: view < BOSS.warm && !x.gone ? (t === 'greedy' ? 18 : t === 'careful' ? 8 : 0) + (scared ? 12 : 0) : 0,
    strike: scared || view >= 0 || o.war ? 0 : grudge * (t === 'hothead' ? 0.9 : t === 'proud' ? 0.4 : 0.15),
  };
  // A favor or a secret keeps them from moving against the player.
  if (quiet(sim, g)) odds.strike = odds.arm = odds.both = 0;
  return (Object.keys(odds) as Move[]).map(k => [k, odds[k]] as [Move, number]).filter(q => q[1] > 0);
}
const say = (sim: Sim, text: string, tone: 'good' | 'bad' | 'info' = 'info') => { sim.report(text); sim.say(text, tone); };
/** One boss makes their move. */
export function act(sim: Sim, g: Gang, about: Gang, move: Move) {
  const o = outfitOf(sim, g), x = outfitOf(sim, about), m = mindOf(sim, g), s = sim.state, boss = bossOf(o); if (!boss) return;
  const who = `${the(sim, g)}`, them = low(sim, about), name = sim.name(person(sim, boss));
  m.acted = s.day; m.stirred = 0; m.last = { move, about, day: s.day };
  const pact = () => { if (!o.wants && !s.x.rivals.talk && !x.gone && !dealWith(sim, g, 'pact')) o.wants = { kind: 'pact', against: about, until: sim.now() + 72 }; };
  const feud = () => { s.x.rivals.feuds[`${Math.min(g, about)}-${Math.max(g, about)}`] = s.day; };
  if (move === 'out') say(sim, `Word is ${low(sim, g)} are keeping out of your business with ${them}`);
  if (move === 'profit' || move === 'back') {
    const b = shopsOf(sim, about).find(q => q.status === 'gang');
    if (move === 'profit' && b) { b.faction = g; feud(); posts(sim, o); posts(sim, x); say(sim, `${who} took ${sim.lotName(b.lot)} from ${them} while they were looking at you`); }
    if (move === 'back') {
      if (b && !x.gone) { b.faction = -1; b.status = 'free'; feud(); posts(sim, x); say(sim, `${name} wrecked ${sim.lotName(b.lot)} for ${them}. ${who} are with you on this`, 'good'); } else say(sim, `${name} sends word: nobody at ${low(sim, g)} will miss ${them}`, 'good');
      pact();
    }
  }
  if (move === 'broker') { x.wants = { kind: 'peace', against: 0, until: sim.now() + 96 }; m.asked = { for: about, until: s.day + BOSS.brokered }; say(sim, `${name} of ${low(sim, g)} says a war is bad for everybody's money, and asks you to sit down with ${them}`); }
  if (move === 'arm' || move === 'both') {
    s.gangCash[about] += BOSS.arms; s.gangCash[g] = Math.max(0, s.gangCash[g] - BOSS.arms);
    const bare = x.members.find(q => !q.gun || q.gun === 'blade' || q.gun === 'bat'); if (bare) bare.gun = 'pistol';
    if (move === 'arm') say(sim, `Word is ${low(sim, g)} are sending guns and money to ${them}`, 'bad'); else { pact(); m.shows = s.day + BOSS.shows; say(sim, `${name} says ${low(sim, g)} are your friends. "Whatever you need."`); }
  }
  if (move === 'strike') { if (!breakDeals(sim, g, 'they decided they were next')) startWar(sim, g, `${name} isn't waiting to be next. ${who} are coming for you`); }
}
function day(sim: Sim) {
  const s = sim.state, rng = new Rng(s.seed ^ Math.imul(s.day, 0x51ed271));
  for (const g of GANGS) {
    const o = outfitOf(sim, g), m = mindOf(sim, g);
    for (const e of m.deeds) if (e.n && (s.day - e.day) > 0 && (s.day - e.day) % BOSS.fades === 0) e.n -= Math.sign(e.n);
    m.deeds = m.deeds.filter(e => e.n);
    if (o.gone || vassal(sim, g)) { m.stirred = 0; m.shows = 0; continue; }
    if (m.shows && s.day >= m.shows) { m.shows = 0; say(sim, `Your people saw ${sim.factionName(g)} money in the other side's hands. They have been playing you both`, 'bad'); }
    const about = m.stirred; if (!about || !warNow(sim) || s.day - m.acted < BOSS.rest) continue;
    const odds = leanings(sim, g, about); if (odds.length) act(sim, g, about, rng.weighted(odds));
  }
}
export const bosses = { fresh: (): Bosses => ({ minds: GANGS.map(blank) }), day } satisfies Feature<Bosses>;
