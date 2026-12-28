import { money } from '../core/money';
import { Rng, clamp, hashSeed } from '../core/rng';
import { loseCash } from './cash';
import { ITEMS, ITEM_KEYS, type Gang } from './data';
import { evidence, stageOf } from './feds';
import type { Feature } from './features';
import { MOTIVES, dealCost, officerOf, officers, paidOff, raidRival, rankName, targetsIn, type Officer } from './precinct';
import type { Result, Sim } from './sim';
import { knownGang } from './unlocks';

/**
 * What a precinct's detective does without being asked. A player who runs clean gets help from them: stolen money back,
 * a complaint looked into, pay for what they know about a gang, and a word when somebody is after their places. A player
 * who makes noise draws their eye, and what they do with it depends on their motive: a price, a stakeout, a raid.
 */
export const CASE = {
  /** Heat and quiet hours it takes to count as clean. */ heat: 20, quiet: 72,
  /** How much a crime adds to their interest, what high heat adds each day, what a quiet day takes off, and where they act. */
  crime: 0.8, hot: 40, daily: 8, cool: 6, act: 60,
  /** Hours they watch before doing something about it, and the first day they may. */ watch: 48, from: 3,
  /** Share of a price against a full deal, and hours a theft can still be traced. */ shake: 0.6, trail: 72,
  /** Items a raid takes, and hours the place stays shut. */ haul: 20, shut: 48,
  /** Gang temper at which a clean owner's complaint is taken up and a warning comes, and days between. */ sore: 25, rest: 7, warn: 4,
  /** What word about a gang is worth, days between, and how much the gang minds. */ info: 200, again: 3, anger: 6,
  /** Each day of a deal with one who runs their own crew, the chance they sell you out. */ sold: 0.03,
};
/** Their share of what they get back, and what they pay for word about a gang against the usual. */
const CUT = { take: 0.3, crusader: 0, climber: 0, crew: 0.4 }, PAYS = { take: 0.6, crusader: 1, climber: 1.5, crew: 0.8 }, EYE = { take: 1, crusader: 1.25, climber: 1.5, crew: 0.75 };
export interface Theft { district: number; lot: number; cash: number; at: number }
/** What they are doing about the player right now: standing outside one of their places, with or without a price. */
export interface Move { district: number; lot: number; until: number; price: number }
export interface Cases { thefts: Theft[]; move: Move | null; /** When each district last saw a crime of the player's, in `sim.now()` hours. */ last: Record<number, number>; complained: Record<number, number>; told: Record<number, number>; warned: Record<number, number> }
const ok = (text: string): Result => ({ ok: true, text }), no = (text: string): Result => ({ ok: false, text });
const of = (sim: Sim): Cases => sim.state.x.detective;

export const clean = (sim: Sim, d: number) => sim.state.heat[d] < CASE.heat && sim.now() - (of(sim).last[d] ?? -999) >= CASE.quiet && stageOf(sim) === 0;
export const moveIn = (sim: Sim, d: number) => { const m = of(sim).move; return m?.district === d ? m : null; };
/** Money walked out of one of the player's places. A detective can go looking for it for a few days. */
export function noteTheft(sim: Sim, lot: number, cash: number) { if (cash > 0) { const t = of(sim).thefts; t.unshift({ district: sim.district(lot), lot, cash, at: sim.now() }); t.length = Math.min(t.length, 6); } }
export const thefts = (sim: Sim, d: number) => of(sim).thefts.filter(t => t.district === d && sim.now() - t.at < CASE.trail);

export function recover(sim: Sim, d: number): Result {
  const o = officerOf(sim, d), all = thefts(sim, d); if (!o.motive) return no('Not their line.'); if (!clean(sim, d)) return no('"With what I hear about you? File it with somebody else."'); if (!all.length) return no('Nothing of yours to trace.');
  const back = Math.round(all.reduce((n, t) => n + t.cash, 0) * (1 - CUT[o.motive])); of(sim).thefts = of(sim).thefts.filter(t => !all.includes(t)); sim.state.dirty += back; o.met = true; o.rel = clamp(o.rel + 2, -50, 50);
  return ok(CUT[o.motive] ? `${rankName(o)} hands you ${money(back)} of it. "Finding it has a price."` : `${rankName(o)} traced it and hands back ${money(back)}.`);
}
/** Gangs with a shop open here that have it in for the player. */
export const sore = (sim: Sim, d: number) => targetsIn(sim, d).filter(b => sim.state.hostility[b.faction] >= CASE.sore);
export function complain(sim: Sim, d: number): Result {
  const o = officerOf(sim, d), x = of(sim); if (!clean(sim, d)) return no('"Clean up your own end first."'); if (!sore(sim, d).length) return no('No gang here is bothering you.');
  if (sim.state.day - (x.complained[d] ?? -99) < CASE.rest) return no('"I am still writing up the last one."'); x.complained[d] = sim.state.day; o.met = true;
  return raidRival(sim, d, true);
}
export function sellWord(sim: Sim, d: number, g: Gang): Result {
  const o = officerOf(sim, d), x = of(sim), s = sim.state; if (!o.motive) return no('Not their line.'); if (!knownGang(sim, g)) return no('You know nothing about them.');
  if (s.day - (x.told[g] ?? -99) < CASE.again) return no('"Tell me something I did not hear this week."'); x.told[g] = s.day;
  const pay = Math.round((CASE.info * PAYS[o.motive]) / 10) * 10; s.dirty += pay; o.met = true; o.rel = clamp(o.rel + 3, -50, 50); o.lean = Math.max(0, (o.lean ?? 0) - 30); s.hostility[g] = clamp(s.hostility[g] + CASE.anger, 0, 100);
  if (x.move?.district === d && o.motive === 'climber') x.move = null;
  return ok(`${money(pay)} for what you know about the ${sim.factionName(g)}.`);
}
/** Pays what they are asking, and they go home. */
export function payOff(sim: Sim, d: number): Result {
  const o = officerOf(sim, d), m = moveIn(sim, d); if (!m || !m.price) return no('There is nothing to settle.'); if (sim.state.dirty < m.price) return no(`They want ${money(m.price)}.`);
  sim.state.dirty -= m.price; o.lean = 0; of(sim).move = null; return ok('"See? Nobody had to get upset."');
}
export function refuse(sim: Sim, d: number): Result {
  const o = officerOf(sim, d), m = moveIn(sim, d); if (!m || !m.price) return no('There is nothing to turn down.');
  m.price = 0; o.rel = clamp(o.rel - 10, -50, 50); m.until = Math.min(m.until, sim.now() + 24);
  return ok('"Your call. I would tidy up, if I were you."');
}
/** A shopkeeper says what everybody on the block knows. */
export function askAbout(sim: Sim, d: number): Result {
  const o = officerOf(sim, d); if (!o.motive) return no('"Sheriff is the sheriff."'); o.known = true; return ok(`${MOTIVES[o.motive].rumor} ${rankName(o)}: ${MOTIVES[o.motive].label.toLowerCase()}.`);
}

const placeIn = (sim: Sim, d: number) => sim.state.biz.filter(b => b.faction === 0 && b.status === 'owned' && sim.district(b.lot) === d);
/** The end of a stakeout: a search of the place they watched. Somewhere with nothing in it is left alone. */
function search(sim: Sim, o: Officer, m: Move) {
  const b = sim.bizAt(m.lot); of(sim).move = null; o.lean = 0; if (!b || b.faction !== 0) return;
  const cash = loseCash(sim, m.lot); let n = 0;
  for (const k of ITEM_KEYS) if (ITEMS[k].illegal) { const q = Math.min(b.store[k], CASE.haul - n); b.store[k] -= q; n += q; }
  if (!cash && !n) { sim.say(`${rankName(o)} searched ${sim.lotName(m.lot)} and found nothing`, 'good'); return; }
  b.closedUntil = sim.now() + CASE.shut; sim.report(`Police searched ${sim.lotName(m.lot)}`);
  sim.say(`${rankName(o)} searched ${sim.lotName(m.lot)}${cash ? `, took ${money(cash)}` : ''}${n ? ` and ${n} items` : ''}. Shut for two days.`, 'bad');
}
function start(sim: Sim, d: number, o: Officer) {
  const mine = placeIn(sim, d); if (!mine.length) return;
  const lot = mine[sim.state.day % mine.length].lot, price = o.motive === 'take' || o.motive === 'crew' ? Math.round((dealCost(sim, o) * CASE.shake) / 10) * 10 : 0;
  of(sim).move = { district: d, lot, until: sim.now() + CASE.watch, price }; o.met = true;
  sim.say(`${rankName(o)} is watching ${sim.lotName(lot)}.${price ? ` They want ${money(price)} to look elsewhere.` : o.motive === 'climber' ? ' Give them a rival, or they will settle for you.' : ''}`, 'bad');
}

export const detective = {
  fresh: (): Cases => ({ thefts: [], move: null, last: {}, complained: {}, told: {}, warned: {} }),
  crime(sim, district, amount) {
    of(sim).last[district] = sim.now(); const o = officers(sim)[district]; if (o.motive && !paidOff(sim, district)) o.lean = clamp((o.lean ?? 0) + amount * CASE.crime * EYE[o.motive], 0, 100);
  },
  hour(sim) {
    const m = of(sim).move; if (!m) return; const o = officerOf(sim, m.district);
    if (paidOff(sim, m.district)) { of(sim).move = null; o.lean = 0; } else if (sim.now() >= m.until) search(sim, o, m);
  },
  day(sim) {
    const x = of(sim), s = sim.state;
    officers(sim).forEach((o, d) => {
      if (!o.motive) return;
      if (paidOff(sim, d)) {
        o.lean = 0;
        if (o.motive === 'crew' && new Rng(hashSeed(`sold ${s.seed} ${d} ${s.day}`)).chance(CASE.sold)) evidence(sim, 'bribe', `${rankName(o)} sold your name`, 0.5);
        return;
      }
      const hot = s.heat[d] >= CASE.hot; o.lean = clamp((o.lean ?? 0) + (hot ? CASE.daily * EYE[o.motive] : clean(sim, d) ? -CASE.cool * 2 : -CASE.cool), 0, 100);
      if (!x.move && s.day >= CASE.from && o.lean >= CASE.act && o.grudge <= s.day) start(sim, d, o);
      const after = sore(sim, d)[0];
      if (after && o.met && o.rel >= 0 && clean(sim, d) && placeIn(sim, d).length && s.day - (x.warned[d] ?? -99) >= CASE.warn) {
        x.warned[d] = s.day; sim.say(`${rankName(o)}: "The ${sim.factionName(after.faction as Gang)} have been asking about your places. Watch your doors."`);
      }
    });
  },
} satisfies Feature<Cases>;
