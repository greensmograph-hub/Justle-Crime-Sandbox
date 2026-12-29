import { money } from '../core/money';
import { clamp } from '../core/rng';
import { shortOf, goodWorth } from './barter';
import { GANGS, ITEMS, type Gang, type Item } from './data';
import type { Feature } from './features';
import { revealGangOps } from './gangops';
import { JOBS as DUTIES, fileOf, learn, working, type Job } from './nemesis';
import { askTalk, atPeace, bossOf, low, outfitOf, person, posts, the, type Member } from './rivals';
import type { Person, Result, Sim } from './sim';

/**
 * Getting close to a gang. Its people don't trust strangers, so the player first has to become a face they know. Then one of
 * them passes a message up: to a lieutenant who wants something for their trouble, to the right hand who wants a deposit, and
 * at last the boss gets in touch and names a time. The meeting itself is in rivals.ts and barter.ts, and how their
 * lookouts treat a stranger who hangs around in src/game/guards.ts.
 */
export type Step = 'none' | /** Word is on its way to a lieutenant, or to the right hand. */ 'sent' | /** Somebody agreed to hear the player out. */ 'lieutenant' | 'right' | /** The boss is making up their mind. */ 'boss' | /** The boss wants to meet. */ 'called' | /** A time is set. */ 'set';
export interface Tie {
  /** How well their people know the player, 0 to 100. */ face: number;
  step: Step; /** Who the player has to see now, or -1. */ who: number; /** When the next thing happens, or when the boss stops waiting. */ at: number;
  /** What the right hand holds until the player has turned up. */ held: number;
  /** The boss the player has sat down with. They can be reached with less trouble. */ boss: number;
}
export interface Chain { ties: Tie[] }
export const CHAIN = {
  /** Up to here the player is a stranger, and here they will carry a message. */ known: 20, trusted: 35,
  /** What makes a face known: a word, a drink, goods sold to them, cash to cool them off, and somebody who vouches. */ word: 4, drink: 8, sold: 7, truce: 8, vouch: 20, /** What a drink costs. */ round: 60,
  /** Lost for laying hands on one of them, and for leaving the boss waiting. */ blow: 15, ignored: 12,
  /** Hours for a message to get one step up, for the boss to decide, and how long the boss waits for an answer. */ pass: 4, think: 9, wait: 48,
  /** What a lieutenant wants, and what the right hand holds. */ fee: 350, deposit: 600, /** Anger that ends the talking. */ angry: 60,
};
const ok = (text: string): Result => ({ ok: true, text }), no = (text: string): Result => ({ ok: false, text });
export const tieOf = (sim: Sim, g: Gang): Tie => sim.state.x.chain.ties[g - 1];
const blank = (): Tie => ({ face: 0, step: 'none', who: -1, at: 0, held: 0, boss: -1 });

// ---------- how they see the player ----------
/** Whether their people treat the player as somebody they don't know. */
export const stranger = (sim: Sim, g: Gang) => tieOf(sim, g).face < CHAIN.known && !atPeace(sim, g);
export const faceWord = (n: number) => (n < CHAIN.known ? 'a stranger' : n < CHAIN.trusted ? 'a face they know' : n < 70 ? 'somebody they talk to' : 'almost one of them');
export function warm(sim: Sim, g: Gang, n: number) { const t = tieOf(sim, g); t.face = clamp(t.face + n, 0, 100); }
/** The player hurt one of them, or did worse. */
export function chill(sim: Sim, g: Gang, n = CHAIN.blow) { if (sim.state.x.chain.ties.length) warm(sim, g, -n); }
/** A few words with one of them. It only counts once a day for each. */
export function passTime(sim: Sim, g: Gang, p: Person): Result {
  if (p.chatDay === sim.state.day) return no('"We talked already."'); p.chatDay = sim.state.day; const cold = stranger(sim, g); warm(sim, g, CHAIN.word);
  return ok(cold ? '"I don\'t know you. Say what you want and move along."' : '"Quiet today. That\'s how we like it."');
}
export function drinks(sim: Sim, g: Gang, p: Person): Result {
  if (p.leanDay === sim.state.day) return no('"One is enough. I\'m working."'); if (sim.state.dirty < CHAIN.round) return no(`You need ${money(CHAIN.round)}.`);
  sim.state.dirty -= CHAIN.round; p.leanDay = sim.state.day; warm(sim, g, CHAIN.drink); return ok(stranger(sim, g) ? '"All right. Doesn\'t make us friends."' : '"You\'re all right, you know that?"');
}
/** Somebody who lives near them and owes the player puts in a good word. */
export function vouch(sim: Sim, p: Person, g: Gang): Result {
  if (p.favors < 1) return no(`${p.first} doesn't owe you a favor.`); if (tieOf(sim, g).face >= CHAIN.trusted) return no('They know you well enough already.');
  p.favors--; warm(sim, g, CHAIN.vouch); return ok(`"I'll tell them you're all right." ${the(sim, g)} see you as ${faceWord(tieOf(sim, g).face)} now.`);
}

// ---------- the way up ----------
const free = (sim: Sim, m: Member | null | undefined): m is Member => !!m && !m.boss && m.cell <= sim.now();
/** Who speaks for the soldiers: whoever has a job, the enforcer first. */
const lieutenant = (sim: Sim, g: Gang) => (['enforcer', 'hirer', 'money', 'armorer'] as Job[]).map(j => working(sim, g, j)).find(m => free(sim, m)) ?? null;
/** Points the player at the next one up. A gang with nobody in the way goes straight to the boss. */
function rise(sim: Sim, g: Gang, to: 'lieutenant' | 'right') {
  const o = outfitOf(sim, g), t = tieOf(sim, g), right = working(sim, g, 'right'), m = to === 'lieutenant' ? lieutenant(sim, g) : free(sim, right) ? right : null;
  if (!m) { if (to === 'lieutenant') rise(sim, g, 'right'); else decide(sim, t); return; }
  // Whoever it is spends the day at one of their shops, where the player can find them.
  t.step = to; t.who = m.who; if (m.post < 0) posts(sim, o); const f = fileOf(sim, m.who); if (f) { learn(sim, f, 'name'); learn(sim, f, 'job'); learn(sim, f, 'post'); }
  sim.say(`${sim.name(person(sim, m))} of ${low(sim, g)} will hear you out. Find them ${m.post >= 0 ? `outside ${sim.directions(m.post)}, 10 AM to 10 PM` : 'at their safehouse'}`, 'good');
}
const decide = (sim: Sim, t: Tie) => { t.step = 'boss'; t.who = -1; t.at = sim.now() + CHAIN.think; };
/** Why nobody will carry a message right now, or null if somebody will. */
export function blocked(sim: Sim, g: Gang): string | null {
  const o = outfitOf(sim, g), t = tieOf(sim, g), boss = bossOf(o), r = sim.state.x.rivals;
  if (!boss || boss.cell > sim.now()) return 'There is nobody to sit down with right now'; if (o.war) return 'Not while you are at war';
  if (r.word < 15) return 'Your word is worth nothing'; if (sim.state.hostility[g] > CHAIN.angry) return 'They are too angry. Cool them off first';
  return t.face < CHAIN.trusted ? `They don't know you well enough: ${Math.round(t.face)} of ${CHAIN.trusted}` : null;
}
/** Asks one of their people to pass a message up. */
export function sendWord(sim: Sim, g: Gang): Result {
  const t = tieOf(sim, g), why = blocked(sim, g), boss = bossOf(outfitOf(sim, g)); if (t.step !== 'none') return no('"I passed it on. Now you wait."'); if (why) return no(`${why}.`);
  if (boss!.who === t.boss) { decide(sim, t); return ok(`"${person(sim, boss!).first} knows you. I'll say you asked." You should hear within the day.`); }
  t.step = 'sent'; t.at = sim.now() + CHAIN.pass; return ok('"I don\'t bother the boss. I\'ll tell somebody who might." You should hear in a few hours.');
}
/** What the lieutenant wants: cash, or goods the gang is short of. */
export function fee(sim: Sim, g: Gang): { cash: number; goods: { item: Item; n: number }[] } {
  const cash = Math.round((CHAIN.fee * (1 + sim.state.hostility[g] / 100)) / 25) * 25; return { cash, goods: shortOf(sim, g).map(item => ({ item, n: Math.max(1, Math.ceil(cash / goodWorth(sim, g, item))) })) };
}
/** Settles with the lieutenant, who takes it to the right hand. */
export function payUp(sim: Sim, g: Gang, item?: Item): Result {
  const t = tieOf(sim, g), f = fee(sim, g); if (t.step !== 'lieutenant') return no('"What for?"');
  if (item) { const q = f.goods.find(x => x.item === item); if (!q || sim.carrying(item) < q.n) return no(`You need ${q?.n ?? 1} ${ITEMS[item].name.toLowerCase()} on you.`); sim.spend(item, q.n); }
  else { if (sim.state.dirty < f.cash) return no(`You need ${money(f.cash)}.`); sim.state.dirty -= f.cash; sim.state.gangCash[g] += f.cash; }
  const right = working(sim, g, 'right'); warm(sim, g, 6); if (free(sim, right)) rise(sim, g, 'right'); else decide(sim, t); return ok('"That\'ll do. I\'ll put in a word."');
}
/** Leaves cash with the right hand, who gives it back when the player turns up to the meeting. */
export function deposit(sim: Sim, g: Gang): Result {
  const t = tieOf(sim, g); if (t.step !== 'right') return no('"What for?"'); if (sim.state.dirty < CHAIN.deposit) return no(`You need ${money(CHAIN.deposit)}.`);
  sim.state.dirty -= CHAIN.deposit; t.held = CHAIN.deposit;
  const rf = fileOf(sim, t.who); if (rf) learn(sim, rf, 'code');
  decide(sim, t); return ok('"You get it back at the table. If you don\'t show, I keep it. The boss will be in touch."');
}
/** Whether the boss has asked to see the player, for whatever reason. */
export const calling = (sim: Sim, g: Gang) => tieOf(sim, g).step === 'called' || !!outfitOf(sim, g).wants;
/** The player says yes to the boss, by phone or through any of their people. */
export function accept(sim: Sim, g: Gang): Result {
  if (!calling(sim, g)) return no('They have not asked to see you.'); const r = askTalk(sim, g); if (r.ok) { const t = tieOf(sim, g); t.step = 'set'; t.who = -1; } return r;
}
/** The player has taken their chair. Returns the deposit. */
export function greeted(sim: Sim, g: Gang) {
  const t = tieOf(sim, g), boss = bossOf(outfitOf(sim, g)); if (boss) { t.boss = boss.who; const bf = fileOf(sim, boss.who); if (bf) learn(sim, bf, 'code'); }
  revealGangOps(sim, g);
  t.face = Math.max(t.face, 50); if (!t.held) return;
  sim.state.dirty += t.held; sim.say(`You get your ${money(t.held)} back`, 'good'); t.held = 0;
}
/** Where things stand, as a sentence, and the place to go when there is one. */
export function progress(sim: Sim, g: Gang): { text: string; place: number } {
  const t = tieOf(sim, g), o = outfitOf(sim, g), boss = bossOf(o), m = o.members.find(q => q.who === t.who), n = m ? sim.name(person(sim, m)) : '', place = m ? m.post : -1, b = boss ? sim.name(person(sim, boss)) : 'The boss';
  if (t.step === 'sent') return { text: 'Your message is on its way up. You hear in a few hours', place: -1 };
  if (t.step === 'lieutenant' || t.step === 'right') return { text: `See ${n}, ${t.step === 'right' ? 'the right hand' : DUTIES[fileOf(sim, t.who)?.job ?? 'enforcer'].label.toLowerCase()}, ${place >= 0 ? `outside ${sim.lotName(place)}, 10 AM to 10 PM` : 'at their safehouse'}`, place };
  if (t.step === 'boss') return { text: `${b} is thinking about it. You hear within the day`, place: -1 };
  if (calling(sim, g)) return { text: `${b} wants to see you`, place: -1 };
  return { text: blocked(sim, g) ?? 'Ask any of their people to pass a message to the boss', place: -1 };
}

// ---------- time ----------
const drop = (t: Tie) => { t.step = 'none'; t.who = -1; t.at = 0; };
function hour(sim: Sim) {
  const now = sim.now(), h = sim.state.hour, talk = sim.state.x.rivals.talk;
  for (const g of GANGS) {
    const t = tieOf(sim, g), o = outfitOf(sim, g), boss = bossOf(o); if (t.step === 'none') continue;
    // War ends it, and whatever the right hand holds is gone.
    if (o.gone || o.war || !boss) { if (t.held) sim.say(`${the(sim, g)} keep your ${money(t.held)}`, 'bad'); t.held = 0; drop(t); continue; }
    if (t.step === 'set') { if (talk?.gang !== g) { if (t.held) sim.say(`${the(sim, g)} keep your ${money(t.held)}`, 'bad'); t.held = 0; drop(t); } continue; }
    if (t.step === 'lieutenant' || t.step === 'right') { const m = o.members.find(q => q.who === t.who); if (!free(sim, m)) rise(sim, g, t.step); continue; }
    if (now < t.at) continue;
    if (t.step === 'sent') rise(sim, g, 'lieutenant');
    // The boss calls at a decent hour.
    else if (t.step === 'boss') { if (h < 9 || h >= 22 || boss.cell > now) continue; t.step = 'called'; t.at = now + CHAIN.wait; sim.say(`${sim.name(person(sim, boss))}, who runs ${low(sim, g)}, wants to meet you. Answer on your phone, under Rivals`, 'good'); }
    else if (t.step === 'called') { warm(sim, g, -CHAIN.ignored); sim.say(`${sim.name(person(sim, boss))} is done waiting for your answer${t.held ? `, and keeps your ${money(t.held)}` : ''}`, 'bad'); t.held = 0; drop(t); }
  }
}
/** A game from before this remembers who the player has dealt with. */
function ready(sim: Sim) {
  const x = sim.state.x.chain; if (x.ties.length) return;
  x.ties = GANGS.map(g => {
    const o = outfitOf(sim, g), t = blank(), boss = bossOf(o); if (sim.state.day < 2) return t;
    if (o.members.some(m => person(sim, m).met)) t.face = CHAIN.known + 5;
    if (o.treaties.length || sim.state.x.rivals.talk?.gang === g) { t.face = 50; if (boss) t.boss = boss.who; } if (sim.state.x.rivals.talk?.gang === g) t.step = 'set'; return t;
  });
}
export const chain = { fresh: (): Chain => ({ ties: [] }), ready, hour } satisfies Feature<Chain>;
/** Whether this is who the player was told to see. */
export const awaited = (sim: Sim, g: Gang, who: number) => { const t = tieOf(sim, g); return t.who === who && (t.step === 'lieutenant' || t.step === 'right') ? t.step : null; };
