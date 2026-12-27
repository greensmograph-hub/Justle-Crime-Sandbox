import type { Game } from '../game/game';
import { turfRows } from './poach';
import { BOSS, fear, fearWord, mindOf, opinion, opinionWord, vassal, type Move } from '../sim/bosses';
import { FEDS, GANGS, type Gang } from '../sim/data';
import { money, type Sim } from '../sim/sim';
import { atPeace, low, outfitOf, shopsOf, the } from '../sim/rivals';
import { called } from '../sim/rise';
import { LEVERAGE, askAbout, askBack, askPeace, askStayOut, buySecret, expose, holdOf, holdOver, holding, lastStruck, pullFile, secretOf, secretText, talker } from '../sim/leverage';
import { WAR, aftermath, buyGuns, buyOff, buyoffPrice, callOff, forces, odds, parley, pushing, sendCrew, sendMen, standing, warNow, windowOpen, daysLeft, warrantComing } from '../sim/war';
import { allianceNow, names, needed, plotting, strength } from '../sim/alliance';
import { HELPERS, WAYS, addHelper, helpersFor, slipOdds, type Helper, approachable, beaten, buildCase, contact, finished, jobLabel, proud, summon, turnLieutenant, turnOdds, turnPrice } from '../sim/ways';
import { fileOf, fullName } from '../sim/nemesis';
import { knownGang } from '../sim/unlocks';
import { lotPoint } from '../world/city';
import type { Screen } from './features';
import { meetingRows } from './meeting';
import { MEET, meetingNow } from '../sim/meeting';
import type { Row } from './panel';
import { sideTone } from './tone';
import { wayRows } from './endings';

/** The city and its bosses on the phone, on the Rivals page. The rules are in src/sim/war.ts, bosses.ts and ways.ts. */
const opened = new WeakMap<Game, Gang>(), dealing = new WeakMap<Game, Gang>();
const cap = (s: string) => s[0].toUpperCase() + s.slice(1), near5 = (n: number) => `${Math.round(n * 20) * 5}%`, signed = (n: number) => (n > 0 ? '+' : '') + n;
const inDays = (sim: Sim) => `${daysLeft(sim)} ${daysLeft(sim) === 1 ? 'day' : 'days'}`;
/** Where the window stands: whether the warrant is coming, and what would stop it. */
function windowText(sim: Sim) {
  const f = sim.state.x.feds; if (f.indicted) return `There is a warrant for you already. A lawyer can still get it thrown out.`;
  return warrantComing(sim) ? `You are at the top of the federal list. In ${inDays(sim)} there is a warrant, unless you get the file under ${WAR.warrant}. It is at ${Math.round(f.file)}.` : `The file is down to ${Math.round(f.file)}. As it stands they cannot get a warrant signed. They ask in ${inDays(sim)}.`;
}
const MOVES: Record<Move, string> = { out: 'Stayed out of your business with', profit: 'Helped themselves to shops of', back: 'Sided with you against', broker: 'Asked you to make peace with', arm: 'Sent guns and money to', both: 'Offered you their friendship over', strike: 'Came for you after what you did to' };
/** How a boss stands, in a few words. */
export function sideOf(sim: Sim, g: Gang): { text: string; tone: 'cash' | 'bad' | 'goal' } {
  const o = outfitOf(sim, g);
  if (finished(sim, g)) return { text: 'Finished', tone: 'cash' }; if (vassal(sim, g)) return { text: 'Works for you', tone: 'cash' };
  if (o.gone) return { text: 'Down, safehouse not emptied', tone: 'goal' }; if (beaten(sim, g)) return { text: 'Loyal ally', tone: 'cash' };
  return o.war ? { text: 'At war with you', tone: 'bad' } : atPeace(sim, g) ? { text: 'A truce, no more', tone: 'goal' } : { text: 'Against you', tone: 'bad' };
}

const HELP_LABEL: Record<Helper, string> = { sergeant: 'Have your detective cover for them', crew: 'Put your crew behind them', mouth: 'Buy another of theirs to help' };
/** The five ways, for one gang. */
function wayList(g: Game, G: Gang): Row[] {
  const { sim } = g, o = outfitOf(sim, G), m = mindOf(sim, G), shops = shopsOf(sim, G).length, cash = sim.state.dirty, c = contact(sim), why = proud(sim, G), crew = forces(sim)[0], out = pushing(sim);
  const rows: Row[] = [
    { p: `Wipe them out: put down all ${o.members.length} of them, then empty their safehouse.` },
    { p: `Starve them: take every shop they have and they break up after ${WAYS.starve} mornings. They have ${shops} ${shops === 1 ? 'shop' : 'shops'}.` },
    { p: `Lock up their leaders: a case of 100, built by a detective you pay. A police tip and a police raid add to it too.` },
    { meters: [{ label: 'The case', n: m.file, of: 100, value: `${m.file} / 100`, tone: m.file >= 60 ? 'cash' : 'goal' }] },
    { label: 'Have a detective add to the case', note: c ? (m.filed === sim.state.day ? 'Once a day' : `Costs a favor. +${WAYS.favor}`) : 'You need a detective on your payroll who owes you a favor', off: !c || m.filed === sim.state.day, run: () => buildCase(sim, G) },
    { label: 'Make them work for you', note: why ?? 'A sit-down, where you tell them how it is', off: !!why || !!sim.state.x.rivals.talk, run: () => summon(sim, G) },
  ];
  const inside = approachable(sim, G);
  if (m.plot) {
    const q = o.members.find(k => k.who === m.plot!.who);
    rows.push({ p: `Somebody of theirs is working for you. They move in ${Math.max(1, Math.ceil((m.plot.at - sim.now()) / 24))} days.${q ? ` About ${near5(turnOdds(sim, q, G))} they pull it off.` : ''} Each day there is a ${Math.round(slipOdds(sim, G) * 100)}% chance it gets out.` },
      ...helpersFor(sim, G).map(h => ({ label: HELP_LABEL[h], note: `+${Math.round(HELPERS[h].odds * 100)}% to pull it off, +${Math.round(HELPERS[h].slip * 100)}% a day it gets out${HELPERS[h].price ? ` · ${money(HELPERS[h].price)}` : ''}`, off: cash < HELPERS[h].price, run: () => addHelper(sim, G, h) })));
  }
  else if (!inside.length) rows.push({ p: 'Break them from inside: find out the name and job of one of their lieutenants first. Your board shows who you know.' });
  else rows.push(...inside.map(q => { const n = turnPrice(sim, q); return { label: `Turn ${fullName(sim, fileOf(sim, q.who)!)}, their ${jobLabel(sim, q)}`, note: `${money(n)} · ${WAYS.plot} days, about ${near5(turnOdds(sim, q, G))} they pull it off. If not, it is war`, off: cash < n, run: () => turnLieutenant(sim, G, q.who) }; }));
  if (crew && out?.g !== G) rows.push({ label: `Send ${called(sim, crew.c)} after them`, note: 'They go for a shop a day, and it means war', off: !!(aftermath(sim)), run: () => sendCrew(sim, G) });
  return rows;
}
/** What the player holds over one boss. Nothing shows until there is a favor, a secret or a way to get one. */
function leverageRows(g: Game, G: Gang): Row[] {
  const { sim } = g, h = holdOf(sim, G), secret = secretOf(sim, G), man = talker(sim, G), c = contact(sim), rows: Row[] = [];
  if (!h.favors && !secret && !man && !c) return rows;
  const open = dealing.get(g) === G;
  rows.push({ label: 'Favors and secrets', on: open, note: open ? 'Tap to close' : h.favors ? `They owe you ${h.favors}` : secret ? 'You know something' : 'Find something out', run: () => { if (open) dealing.delete(g); else dealing.set(g, G); } });
  if (!open) return rows;
  if (h.favors) {
    const about = lastStruck(sim);
    rows.push({ p: `They owe you ${h.favors} ${h.favors === 1 ? 'favor' : 'favors'}. Each one is spent once.` }, { label: 'Ask them to stay out of it', note: `${LEVERAGE.quiet} days they won't move against you`, run: () => askStayOut(sim, G) });
    if (about && about !== G) rows.push({ label: `Ask them to back you against ${low(sim, about)}`, note: 'They move now', run: () => askBack(sim, G) });
    if (outfitOf(sim, G).war) rows.push({ label: 'Ask them to end the war', note: 'They make peace', run: () => askPeace(sim, G) });
    for (const q of GANGS) if (q !== G && knownGang(sim, q) && !outfitOf(sim, q).gone && !vassal(sim, q) && !secretOf(sim, q)) rows.push({ label: `Ask what they know about ${low(sim, q)}`, note: 'Their boss\'s secret', run: () => askAbout(sim, G, q) });
  }
  if (secret) {
    rows.push({ p: `${secretText(sim, G)}.` });
    if (secret.held) rows.push({ p: 'You are holding it over them. They will not move against you until it gets out. Hit them and it comes out.' });
    else rows.push({ label: 'Let them know you know', note: 'They won\'t move against you while it stays quiet', run: () => holdOver(sim, G) });
    rows.push({ label: 'Put it in the street', note: 'Costs them money and somebody. You lose the hold', run: () => expose(sim, G) });
  } else {
    if (man) rows.push({ label: `Pay ${fullName(sim, fileOf(sim, man.who)!)} to talk`, note: money(LEVERAGE.dirt), off: sim.state.dirty < LEVERAGE.dirt, run: () => buySecret(sim, G) });
    if (c) rows.push({ label: 'Have a detective pull their boss\'s file', note: 'Costs a favor from your detective', run: () => pullFile(sim, G) });
  }
  return rows;
}
/** What one boss thinks of the player, and what can be done about them. Shown under their gang. */
export function bossRows(g: Game, G: Gang): Row[] {
  const { sim } = g, o = outfitOf(sim, G), m = mindOf(sim, G); if (o.gone) return [];
  if (vassal(sim, G)) return [{ p: `They work for you, and send ${money(shopsOf(sim, G).length * WAYS.tribute)} a day. Turn on them and that ends.` }];
  const view = opinion(sim, G), scared = fear(sim, G), rows: Row[] = [
    { chips: [{ text: `${opinionWord(view.total)} ${signed(view.total)}`, tone: view.total >= BOSS.warm ? 'cash' : view.total <= -15 ? 'bad' : 'goal' }, { text: fearWord(scared), tone: scared >= BOSS.scared ? 'cash' : 'goal' }, ...(holding(sim, G) ? [{ text: 'Keeping quiet', tone: 'cash' as const }] : []), ...(plotting(sim, G) ? [{ text: 'In the talks against you', tone: 'bad' as const }] : [])] },
  ];
  if (view.reasons.length) rows.push({ p: `${view.reasons.slice(0, 4).map(r => `${r.why} ${signed(r.n)}`).join(' · ')}.` });
  if (m.last && sim.state.day - m.last.day < 7) rows.push({ p: `${MOVES[m.last.move === 'both' && !m.shows ? 'arm' : m.last.move]} ${low(sim, m.last.about)}.` });
  if (o.war) {
    const price = buyoffPrice(sim, G), t = sim.state.x.rivals.talk;
    rows.push({ label: `Buy them off, ${money(price)}`, note: 'They make peace', off: sim.state.dirty < price, run: () => buyOff(sim, G) },
      t?.gang === G ? { p: 'Their boss is coming to the table.' } : { label: 'Broker a peace', note: 'A sit-down with their boss', off: !!t, run: () => parley(sim, G) });
  }
  rows.push(...turfRows(g, G), ...leverageRows(g, G));
  const open = opened.get(g) === G;
  rows.push({ label: 'Ways to finish them', on: open, note: open ? 'Tap to close' : 'Five of them', run: () => { if (open) opened.delete(g); else opened.set(g, G); } });
  if (open) rows.push(...wayList(g, G));
  return rows;
}

function running(g: Game): Row[] {
  const { sim } = g, w = warNow(sim)!, left = standing(sim), x = pushing(sim), f = w.flash, cash = sim.state.dirty;
  const rows: Row[] = [{ h: 'The city', tone: 'bad', n: `day ${sim.state.day - w.since + 1}` },
    { meters: [{ label: 'Bosses no longer against you', n: GANGS.length - left.length, of: GANGS.length, value: `${GANGS.length - left.length} of ${GANGS.length}`, tone: 'cash' }] },
    { pairs: GANGS.map((G): [string, string] => [knownGang(sim, G) ? cap(sim.factionName(G)) : 'A gang you have not met', sideOf(sim, G).text]) }];
  rows.push(...meetingRows(g));
  const a = allianceNow(sim);
  if (a?.known) {
    rows.push({ h: a.moved ? 'They moved together' : 'Talks against you', tone: 'bad' }, { p: `${cap(names(sim, a.members))}.` });
    if (!a.moved) rows.push({ meters: [{ label: 'Their strength, together', n: Math.min(strength(sim), needed(sim)), of: needed(sim), value: `${strength(sim)}`, tone: 'goal' }] },
      { p: a.at ? `That is past the ${needed(sim)} they need. They move in ${Math.max(1, a.at - sim.state.day)} days.` : `They move once they reach ${needed(sim)}.` },
      { tip: 'Pull one out to break it up: make a truce, send something, call in a favor, hold a secret, or make them scared of you. Taking their shops and people makes them weaker too.' });
  }
  if (x) {
    rows.push({ h: `Your crew is after ${low(sim, x.g)}`, tone: sideTone(x.g) }, { p: `${cap(called(sim, x.c))} go for a shop a day. The next fight goes their way about ${near5(odds(sim))} of the time.` });
    if (f && !f.done) rows.push({ label: `Fight at ${sim.city.corners[f.corner].name}`, main: true, note: `${the(sim, f.gang)} are there today. Clear them out yourself`, run: () => { g.waypoint = { ...lotPoint(g.city.lots[f.lot], 0), label: 'Flashpoint' }; return 'Marked on your map.'; } });
    rows.push({ label: `Buy them guns, ${money(WAR.crate)}`, note: `${w.crates} of ${WAR.crates} crates. Better odds`, off: cash < WAR.crate || w.crates >= WAR.crates, run: () => buyGuns(sim) },
      { label: 'Send guards', note: w.helped === sim.state.day ? 'They went today' : 'Up to two, for the next fight', off: w.helped === sim.state.day, run: () => sendMen(sim) },
      { label: 'Call them off', note: 'The war with that gang goes on until there is peace', run: () => callOff(sim) });
  }
  if (w.log.length) rows.push({ h: 'What happened' }, ...w.log.map(p => ({ p })));
  rows.push({ tip: 'The city is yours when no boss left will stand against you: finished, working for you, or a loyal ally. A truce is not enough.' });
  return rows;
}
function after(g: Game): Row[] {
  const { sim } = g, a = aftermath(sim)!; if (!sim.state.stats.afterLooked) sim.bump('afterLooked');
  return [{ h: 'After the war', tone: a.outcome === 'lost' ? 'bad' : 'cash', n: a.outcome }, { p: `${a.text}.` },
    ...(windowOpen(sim) ? [{ p: windowText(sim) },
      ...wayRows(g),
      { tip: `A lawyer on the Feds page takes ${FEDS.lawyer.off} off, and burning their file takes ${FEDS.file.off}. New crimes put it back.` }] : [])];
}
/** Nothing until the war is on: it starts from what the player does, not from here. */
export const warRows = (g: Game): Row[] => (warNow(g.sim) ? running(g) : aftermath(g.sim) ? after(g) : []);
export const warScreen: Screen = {
  hud(g) {
    const w = warNow(g.sim), m = meetingNow(g.sim); if (w) return [{ text: `The city: ${GANGS.length - standing(g.sim).length} of ${GANGS.length} bosses dealt with`, tone: 'bad' }, ...(m && m.day <= g.sim.state.day ? [{ text: `The bosses meet tonight, from ${MEET.from - 12} PM`, tone: 'bad' as const }] : [])];
    if (!windowOpen(g.sim) || g.sim.state.x.feds.indicted) return [];
    return [warrantComing(g.sim) ? { text: `Federal warrant in ${inDays(g.sim)}`, tone: 'bad' } : { text: `Warrant held off, ${inDays(g.sim)} to go`, tone: 'cash' }];
  },
};
