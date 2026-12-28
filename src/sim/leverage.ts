import { money } from '../core/money';
import { Rng } from '../core/rng';
import { act, mindOf, opinion, remember, vassal, type Deed } from './bosses';
import { GANGS, type Gang } from './data';
import type { Feature } from './features';
import { fileOf, known, scattered } from './nemesis';
import { atPeace, bossOf, low, outfitOf, person, posts, seal, the, type Temper } from './rivals';
import type { Result, Sim } from './sim';
import { warNow } from './war';
import { contact } from './ways';

/**
 * What the player holds over a boss. A favor is spent once. A secret held over somebody keeps them from moving against the
 * player for as long as it stays a secret.
 */
export const LEVERAGE = {
  /** Favors a boss will owe at once, and days between one and the next. */ most: 2, apart: 4,
  /** Days a boss stays out when asked to as a favor. */ quiet: 6,
  /** What one of theirs wants for what they know. */ dirt: 800,
  /** How likely a held secret is to get out on any morning, by the boss's temper. */ leak: { careful: 0.02, greedy: 0.03, proud: 0.05, hothead: 0.06 } satisfies Record<Temper, number>,
};
/** Each reads after the boss's name. */
export const SECRETS = [
  'has been feeding a detective', 'is skimming from their own people', 'had one of their own put in the ground and blamed it on a stranger',
  'owes the cartel money they do not have', 'has been selling their own corners to outsiders',
];
/** `boss`: whose secret it is. It goes to the grave with them. */
export interface Secret { boss: number; what: number; held: boolean }
export interface Hold { favors: number; earned: number; /** They stay out until this day. */ quiet: number; secret: Secret | null }
export interface Leverage { holds: Hold[]; /** The last gang the player struck, or 0. */ last: Gang | 0 }
const blank = (): Hold => ({ favors: 0, earned: -9, quiet: 0, secret: null });
const of = (sim: Sim): Leverage => sim.state.x.leverage;
export const holdOf = (sim: Sim, g: Gang): Hold => of(sim).holds[g - 1] ??= blank();
const ok = (text: string): Result => ({ ok: true, text }), no = (text: string): Result => ({ ok: false, text });
const say = (sim: Sim, text: string, tone: 'good' | 'bad' | 'info' = 'info') => { sim.report(text); sim.say(text, tone); };
const bossName = (sim: Sim, g: Gang) => { const b = bossOf(outfitOf(sim, g)); return b ? sim.name(person(sim, b)) : 'Their boss'; };
const standing = (sim: Sim, g: Gang) => !outfitOf(sim, g).gone && !vassal(sim, g);

/** The secret the player knows about the boss who runs them now. */
export function secretOf(sim: Sim, g: Gang): Secret | null { const s = holdOf(sim, g).secret; return s && s.boss === bossOf(outfitOf(sim, g))?.who ? s : null; }
export const secretText = (sim: Sim, g: Gang) => `${bossName(sim, g)} ${SECRETS[secretOf(sim, g)!.what]}`;
export const holding = (sim: Sim, g: Gang) => !!secretOf(sim, g)?.held;
/** Whether something keeps this boss from moving against the player. */
export const quiet = (sim: Sim, g: Gang) => holding(sim, g) || sim.state.day < holdOf(sim, g).quiet;
/** The gang a boss could be asked to help against. */
export const lastStruck = (sim: Sim) => { const g = of(sim).last; return g && standing(sim, g) && warNow(sim) ? g : 0; };

export function earnFavor(sim: Sim, g: Gang, why: string) {
  const h = holdOf(sim, g); if (!standing(sim, g) || h.favors >= LEVERAGE.most || sim.state.day - h.earned < LEVERAGE.apart || opinion(sim, g).total <= -40) return;
  h.favors++; h.earned = sim.state.day; say(sim, `${bossName(sim, g)} of ${low(sim, g)} owes you a favor ${why}`, 'good');
}
/** The player struck a gang. Whatever was keeping them quiet is over. */
export function struck(sim: Sim, g: Gang, is: Deed) {
  of(sim).last = g; holdOf(sim, g).quiet = 0;
  if (is !== 'exposed' && holding(sim, g)) comesOut(sim, g, false);
}

// ---------- finding things out ----------
function learn(sim: Sim, g: Gang) {
  const boss = bossOf(outfitOf(sim, g))!, h = holdOf(sim, g);
  h.secret = { boss: boss.who, what: new Rng(person(sim, boss).look).int(0, SECRETS.length - 1), held: false }; sim.bump('secrets');
  return ok(`${secretText(sim, g)}. Nobody else knows yet.`);
}
/** Uncovers a gang boss's secret directly (e.g. via a Tier 3 information broker). */
export function revealSecret(sim: Sim, g: Gang): Result {
  const why = nothing(sim, g); if (why) return no(why);
  return learn(sim, g);
}
const nothing = (sim: Sim, g: Gang) => (!standing(sim, g) || !bossOf(outfitOf(sim, g)) ? 'There is nothing to find.' : secretOf(sim, g) ? 'You know it already.' : null);
export function pullFile(sim: Sim, g: Gang): Result {
  const why = nothing(sim, g); if (why) return no(why); const c = contact(sim); if (!c) return no('You need a sergeant on your payroll who owes you a favor.');
  c.o.favors--; return learn(sim, g);
}
/** Somebody of theirs the player knows can be bought. */
export const talker = (sim: Sim, g: Gang) => outfitOf(sim, g).members.find(m => { const f = fileOf(sim, m.who); return !m.boss && m.cell <= sim.now() && f?.weak === 'greedy' && known(sim, f, 'weak'); });
export function buySecret(sim: Sim, g: Gang): Result {
  const why = nothing(sim, g); if (why) return no(why); if (!talker(sim, g)) return no('Nobody of theirs you know can be bought.');
  if (sim.state.dirty < LEVERAGE.dirt) return no(`They want ${money(LEVERAGE.dirt)}.`);
  sim.state.dirty -= LEVERAGE.dirt; return learn(sim, g);
}

// ---------- favors: spent once ----------
const spend = (sim: Sim, g: Gang): string | null => { const h = holdOf(sim, g); if (!standing(sim, g) || h.favors < 1) return 'They don\'t owe you one.'; h.favors--; return null; };
export function askStayOut(sim: Sim, g: Gang): Result {
  const why = spend(sim, g); if (why) return no(why); holdOf(sim, g).quiet = sim.state.day + LEVERAGE.quiet;
  return ok(`"${LEVERAGE.quiet} days. Whatever you do, we didn't see it."`);
}
export function askBack(sim: Sim, g: Gang): Result {
  const about = lastStruck(sim); if (!about || about === g) return no('There is nobody to back you against.');
  const why = spend(sim, g); if (why) return no(why); act(sim, g, about, 'back'); return ok('"We owe you. Consider it done."');
}
export function askPeace(sim: Sim, g: Gang): Result {
  if (!outfitOf(sim, g).war) return no('You are not at war.'); const why = spend(sim, g); if (why) return no(why);
  return ok(seal(sim, g, 'peace', 0));
}
export function askAbout(sim: Sim, g: Gang, about: Gang): Result {
  const no2 = nothing(sim, about); if (no2 || about === g) return no(no2 ?? 'They won\'t talk about themselves.');
  const why = spend(sim, g); if (why) return no(why); return learn(sim, about);
}

// ---------- secrets: held until they get out ----------
export function holdOver(sim: Sim, g: Gang): Result {
  const s = secretOf(sim, g), o = outfitOf(sim, g); if (!s || !standing(sim, g)) return no('You have nothing on them.'); if (s.held) return no('They know you know.');
  s.held = true; mindOf(sim, g).stirred = 0; if (o.war) { o.war = 0; o.score = 0; } sim.state.hostility[g] = Math.min(sim.state.hostility[g], 40); if (o.wants) o.wants = null;
  return ok(`${bossName(sim, g)} takes a long time to answer. "Then we have no problem, you and me."`);
}
/** The secret is in the street: it costs them money and somebody, and the hold on them is gone. */
function comesOut(sim: Sim, g: Gang, byPlayer: boolean) {
  const o = outfitOf(sim, g), h = holdOf(sim, g), text = secretText(sim, g); h.secret = null;
  sim.state.gangCash[g] = Math.floor(sim.state.gangCash[g] / 2);
  const gone = o.members.find(m => !m.boss);
  if (gone) { scattered(sim, g, 'Walked out on their boss', gone.who); person(sim, gone).job = 'gone'; o.members = o.members.filter(m => m !== gone); posts(sim, o); }
  say(sim, `${byPlayer ? 'You put it in the street' : 'It got out'}: ${text}. ${the(sim, g)} lost money${gone ? ' and somebody walked out' : ''}${byPlayer ? '' : ', and your hold on them is gone'}`, byPlayer ? 'good' : 'bad');
  remember(sim, g, byPlayer ? 'exposed' : 'leaked');
}
export function expose(sim: Sim, g: Gang): Result {
  if (!secretOf(sim, g) || !standing(sim, g)) return no('You have nothing on them.');
  comesOut(sim, g, true); return ok('By tonight the whole city has heard.');
}

function day(sim: Sim) {
  const s = sim.state, rng = new Rng(s.seed ^ Math.imul(s.day, 0x6a09e667));
  for (const g of GANGS) {
    const h = holdOf(sim, g), m = mindOf(sim, g);
    if (!standing(sim, g)) { h.favors = 0; h.quiet = 0; h.secret = null; continue; }
    if (h.secret && !secretOf(sim, g)) h.secret = null;
    // They asked the player to make peace with somebody, and the player did.
    if (m.asked && atPeace(sim, m.asked.for) && !outfitOf(sim, m.asked.for).gone) { m.asked = null; earnFavor(sim, g, 'for making that peace'); }
    if (holding(sim, g) && rng.chance(LEVERAGE.leak[outfitOf(sim, g).temper])) comesOut(sim, g, false);
  }
}
export const leverage = { fresh: (): Leverage => ({ holds: GANGS.map(blank), last: 0 }), day } satisfies Feature<Leverage>;
