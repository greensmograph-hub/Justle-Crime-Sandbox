import { Rng } from '../core/rng';
import { BOSS, fear, opinion, power, vassal } from './bosses';
import { GANGS, type Gang } from './data';
import type { Feature } from './features';
import { quiet } from './leverage';
import { atPeace, bossOf, fighting, low, outfitOf, person, shopsOf, startWar, the } from './rivals';
import type { Sim } from './sim';
import { warNow } from './war';

/**
 * A quiet alliance against the player. Only unhappy bosses join, there is one at a time, at least one gang always stays out
 * of it, and it moves once the gangs in it are strong enough together. Anything that makes a member happy, scared or quiet
 * pulls them out.
 */
export const PACT = {
  /** A boss thinks this badly of the player, or worse, before they will talk about it. */ unhappy: -25,
  /** Daily odds that one starts, that another joins, and that the player hears of it. */ forms: 0.25, joins: 0.2, leaks: 0.35,
  /** Days a war has been on before anybody talks. Days of talking before they can move, days of warning once they can, and days before another can start. */ settle: 3, talks: 7, warning: 4, cool: 8,
  /** The strength they need: this share of the player's own, and never less than `least`. */ share: 0.8, least: 45,
};
export interface Quiet { members: Gang[]; since: number; /** The day they move, once strong enough. 0 until then. */ at: number; /** The player has heard. */ known: boolean; moved: boolean }
export interface Alliance { now: Quiet | null; /** No new one before this day. */ next: number }
const of = (sim: Sim): Alliance => sim.state.x.alliance;
export const allianceNow = (sim: Sim) => of(sim).now;
/** Whether the player knows this gang is in it. */
export const plotting = (sim: Sim, g: Gang) => { const a = of(sim).now; return !!a && a.known && a.members.includes(g); };
export const strengthOf = (sim: Sim, g: Gang) => shopsOf(sim, g).length * 5 + outfitOf(sim, g).members.length * 4;
export const strength = (sim: Sim) => (of(sim).now?.members ?? []).reduce((n, g) => n + strengthOf(sim, g), 0);
export const needed = (sim: Sim) => Math.max(PACT.least, Math.round(power(sim) * PACT.share));
/** Why this boss won't be part of it, or null if they would. */
export function out(sim: Sim, g: Gang): 'gone' | 'yours' | 'deal' | 'held' | 'scared' | 'content' | null {
  if (outfitOf(sim, g).gone) return 'gone'; if (vassal(sim, g)) return 'yours'; if (atPeace(sim, g)) return 'deal'; if (quiet(sim, g)) return 'held';
  if (fear(sim, g) >= BOSS.scared) return 'scared'; return opinion(sim, g).total > PACT.unhappy ? 'content' : null;
}
const WHY = { gone: 'are gone', yours: 'answer to you now', deal: 'made their own peace with you', held: 'are keeping quiet', scared: 'lost their nerve', content: 'think better of you now' };
/** The most that can be in it: never every gang still standing. */
const room = (sim: Sim) => GANGS.filter(g => !outfitOf(sim, g).gone && !vassal(sim, g)).length - 1;
const say = (sim: Sim, text: string, tone: 'good' | 'bad' | 'info' = 'info') => { sim.report(text); sim.say(text, tone); };
export const names = (sim: Sim, members: Gang[]) => members.map(g => low(sim, g)).join(' and ');
function hear(sim: Sim, a: Quiet) { if (a.known) return; a.known = true; say(sim, `Word is ${names(sim, a.members)} are talking about you behind closed doors`, 'bad'); }
function end(sim: Sim) { of(sim).now = null; of(sim).next = sim.state.day + PACT.cool; }

/** Drops whoever is no longer willing. With fewer than two left it is over. */
function thin(sim: Sim, a: Quiet) {
  for (const g of [...a.members]) {
    const why = out(sim, g); if (!why) continue;
    a.members = a.members.filter(q => q !== g); if (a.known) say(sim, `${the(sim, g)} ${WHY[why]}, and are out of the talks`, 'good');
  }
  if (a.members.length >= 2) return true;
  if (a.known) say(sim, 'The talks against you have fallen apart', 'good'); end(sim); return false;
}
function move(sim: Sim, a: Quiet) {
  a.moved = true; const [first] = a.members, boss = bossOf(outfitOf(sim, first));
  say(sim, `${boss ? sim.name(person(sim, boss)) : 'They'} gave the word. ${names(sim, a.members)} are coming for you together`, 'bad');
  for (const g of a.members) startWar(sim, g, `${the(sim, g)} are at war with you`);
  const b = sim.owned().find(q => sim.kind(q) !== 'home' && !sim.isClosed(q)); if (b && !sim.state.raid) sim.callRaid(first, b);
}
function day(sim: Sim) {
  const s = sim.state, rng = new Rng(s.seed ^ Math.imul(s.day, 0x3c6ef372)), t = of(sim), a = t.now;
  if (!a) {
    const w = warNow(sim); if (!w || s.day - w.since < PACT.settle || s.day < t.next || room(sim) < 2) return;
    const sore = GANGS.filter(g => !out(sim, g)).sort((x, y) => opinion(sim, x).total - opinion(sim, y).total), lead = sore[0];
    const friend = sore.find(g => g !== lead && !fighting(sim, lead, g));
    if (lead && friend && rng.chance(PACT.forms)) t.now = { members: [lead, friend], since: s.day, at: 0, known: false, moved: false };
    return;
  }
  if (a.moved) { if (!a.members.some(g => outfitOf(sim, g).war)) end(sim); return; }
  if (!warNow(sim)) { t.now = null; return; }
  if (!thin(sim, a)) return;
  const third = GANGS.find(g => !a.members.includes(g) && !out(sim, g) && !a.members.some(q => fighting(sim, q, g)));
  if (third && a.members.length < room(sim) && strength(sim) < needed(sim) && rng.chance(PACT.joins)) { a.members.push(third); if (a.known) say(sim, `${the(sim, third)} have joined the talks`, 'bad'); }
  if (rng.chance(PACT.leaks)) hear(sim, a);
  if (strength(sim) < needed(sim)) { a.at = 0; return; }
  if (!a.at && s.day - a.since >= PACT.talks) { a.at = s.day + PACT.warning; hear(sim, a); say(sim, `${names(sim, a.members)} think they are strong enough. They move in ${PACT.warning} days`, 'bad'); }
  else if (a.at && s.day >= a.at) move(sim, a);
}
export const alliance = { fresh: (): Alliance => ({ now: null, next: 0 }), day } satisfies Feature<Alliance>;
