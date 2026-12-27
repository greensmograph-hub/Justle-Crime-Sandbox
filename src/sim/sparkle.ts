/**
 * Sparkle, the nightlife chain: grown at night and sold at night. Crystal tanks give one harvest a night and need cooling,
 * darkness and drawn curtains. Inhalers sell by hand in bars and clubs, or to a promoter who makes the player the house
 * supplier for set nights. The salts come from a cartel, see cartel.ts.
 */
import { money } from '../core/money';
import { hashSeed, Rng } from '../core/rng';
import { ITEMS } from './data';
import { dealt, evidence } from './feds';
import type { Feature } from './features';
import { heatOf } from './packaging';
import type { Furn, Result, Sim } from './sim';
import { eventSellPriceMult } from './scenarioEvents';
import { noteSold, OWN } from './tally';

export const SPARKLE = {
  /** Tanks one air conditioner keeps cool, and dollars a night of coolant for each tank. Warm tanks give half. */ cools: 6, coolant: 10, warm: 0.5,
  /** Chance a harvest comes out strong, and the most a day that strong inhalers sold put somebody in hospital. */ strong: 0.2, collapse: 0.6, /** Strong inhalers sold that make it certain to be noticed. */ dose: 24, banned: 5,
  /** Chance a night that neighbors see the glow. */ glow: 0.15, glowHeat: 10,
  /** Hours the bars and clubs are buying, and what a hand sale pays over the list price. */ opens: 21, closes: 4, hand: 1.2,
  /** Inhalers a club or a bar takes on an ordinary night, and how that changes with the night, Sunday first. */ club: 14, bar: 8, nights: [0.8, 0.6, 0.6, 0.6, 1, 1.6, 1.6],
  /** Chance a hand sale is noticed: on a packed floor, and in a quiet room. */ noticed: 0.03, quiet: 0.15, packed: 6,
  /** Inhalers sold at a place before its promoter asks, the nights of a residency, and what each asks for. */ promoter: 8, set: [4, 5, 6], first: 10, grows: 2, most: 18, from: 15, by: 22, strikes: 2,
};
export interface Residency { /** The night the order was last filled or written off. */ night: number; got: number; n: number; missed: number }
export interface Sparkle {
  /** Inhalers bought at each place tonight, and ever. The night the first belong to. */ night: number; tonight: Record<number, number>; total: Record<number, number>;
  residency: Record<number, Residency>; /** Places that won't have the player until this day. */ banned: Record<number, number>;
  /** Untested strong inhalers about, the sales counted so far, and where the last one was made. */ hot: number; counted: number; last: number;
  /** Tanks whose coolant went unpaid today, by place. */ unpaid: number[]; since: boolean;
}

const ok = (text: string): Result => ({ ok: true, text }), no = (text: string): Result => ({ ok: false, text });
const of = (sim: Sim) => sim.state.x.sparkle;
const count = (sim: Sim, lot: number, k: Furn['kind']) => sim.state.furn.reduce((n, f) => n + (f.lot === lot && f.kind === k ? 1 : 0), 0);

// ---------- the tanks ----------
export const cooled = (sim: Sim, lot: number) => count(sim, lot, 'cooler') * SPARKLE.cools >= count(sim, lot, 'trap') && !of(sim)?.unpaid.includes(lot);
/** Whether something in the room throws light on the tanks. */
export const lit = (sim: Sim, lot: number) => sim.state.furn.some(f => f.lot === lot && (f.kind === 'lamp' || f.kind === 'tv' || (f.kind === 'planter' && !!f.crop && f.left > 0)));
/** A tank has just finished. Says what went wrong, or an empty string. */
export function finishTank(sim: Sim, f: Furn): string {
  const x = of(sim), at = sim.lotName(f.lot), n = 4;
  if (lit(sim, f.lot)) { f.done = Math.max(0, f.done - 1); return `The light spoiled a batch of crystals at ${at}. Keep lamps, TVs and grow lights away from the tanks.`; }
  let text = '';
  if (!cooled(sim, f.lot)) { f.extra = (f.extra ?? 0) - Math.round(4 * SPARKLE.warm); text = `A tank at ${at} ran warm and gave half. ${of(sim).unpaid.includes(f.lot) ? 'The coolant was not paid for' : 'An air conditioner keeps six tanks cool'}.`; }
  const rng = new Rng(hashSeed(`strong ${sim.city.seed} ${sim.state.day} ${f.id}`));
  if (rng.chance(SPARKLE.strong)) {
    if (count(sim, f.lot, 'tester')) { sim.say(`The testing kit caught a strong harvest at ${at}. It was cut down before pressing`, 'good'); return text; }
    x.hot += n; x.last = f.lot;
  }
  return text;
}
function coolant(sim: Sim) {
  const s = sim.state, x = of(sim); x.unpaid = [];
  for (const lot of new Set(s.furn.filter(f => f.kind === 'trap' && f.left > 0).map(f => f.lot))) {
    const tanks = sim.state.furn.filter(f => f.lot === lot && f.kind === 'trap' && f.left > 0).length, due = count(sim, lot, 'cooler') ? tanks * SPARKLE.coolant : 0;
    if (!due) continue;
    if (s.dirty >= due) { s.dirty -= due; sim.bump('paidLights', due); } else if (s.bank >= due) { s.bank -= due; sim.bump('paidLights', due); }
    else { x.unpaid.push(lot); sim.say(`No money for coolant at ${sim.lotName(lot)} (${money(due)}). The tanks there run warm`, 'bad'); }
  }
}
function glow(sim: Sim) {
  for (const lot of new Set(sim.state.furn.filter(f => f.kind === 'trap' && f.left > 0).map(f => f.lot))) {
    if (count(sim, lot, 'blackout') || !new Rng(hashSeed(`glow ${sim.city.seed} ${sim.state.day} ${lot}`)).chance(SPARKLE.glow)) continue;
    sim.crime(sim.district(lot), SPARKLE.glowHeat);
    sim.say(`Neighbors have noticed a glow in the windows at ${sim.lotName(lot)}. Blackout curtains would hide it`, 'bad');
  }
}
/** Strong inhalers that left untested catch up with the player as they are sold, however they were sold. */
function collapse(sim: Sim) {
  const x = of(sim), sold = (sim.state.stats['sold:sparkle'] ?? 0) - x.counted; x.counted += sold;
  if (x.hot <= 0 || sold <= 0) return;
  const gone = Math.min(x.hot, sold); x.hot -= gone;
  const rng = new Rng(hashSeed(`collapse ${sim.city.seed} ${sim.state.day}`));
  if (!rng.chance(Math.min(SPARKLE.collapse, gone / SPARKLE.dose))) return;
  const lots = Object.keys(x.residency).map(Number), lot = lots.length ? rng.pick(lots) : x.last >= 0 ? x.last : sim.city.home;
  sim.crime(sim.district(lot), 25); evidence(sim, 'strong', 'People collapsing on your Sparkle');
  if (x.residency[lot]) { delete x.residency[lot]; x.banned[lot] = sim.state.day + SPARKLE.banned; }
  sim.say(`Somebody collapsed at ${x.banned[lot] ? sim.lotName(lot) : 'a party'} on your Sparkle, and police are asking where it came from. A testing kit beside the tanks would have caught it`, 'bad');
}

// ---------- selling ----------
/** The night an hour belongs to: the small hours are still the evening before. */
export const nightOf = (sim: Sim) => (sim.state.hour >= 12 ? sim.state.day : sim.state.day - 1);
/** 0 is Sunday. The first day of a game is a Friday. */
export const weekday = (day: number) => new Date(Date.UTC(1999, 9, 7 + day)).getUTCDay();
export const buying = (hour: number) => hour >= SPARKLE.opens || hour < SPARKLE.closes;
function tonight(sim: Sim) { const x = of(sim), n = nightOf(sim); if (x.night !== n) { x.night = n; x.tonight = {}; } return x.tonight; }
export type Venue = 'club' | 'bar';
/** How many more inhalers the people at this place will take tonight. */
export const appetite = (sim: Sim, lot: number, kind: Venue) => Math.max(0, Math.round(SPARKLE[kind] * SPARKLE.nights[weekday(nightOf(sim))]) - (tonight(sim)[lot] ?? 0));
export const handPrice = (sim: Sim, building: number) => Math.round(ITEMS.sparkle.price * SPARKLE.hand * (sim.state.market[sim.district(building)].sparkle ?? 1) * sim.bend('price', undefined, building) * eventSellPriceMult(sim, 'sparkle', building));
/**
 * One person in a bar or club takes a few. `lot` is the place, `building` where it stands, and `crowd` how many people are
 * about. Returns `thrown` when somebody who works there saw it.
 */
export function handSale(sim: Sim, lot: number, building: number, kind: Venue, crowd: number): Result & { thrown?: boolean } {
  const x = of(sim);
  if (!buying(sim.state.hour)) return no(`Nobody is buying before ${SPARKLE.opens - 12} pm.`);
  if ((x.banned[lot] ?? 0) > sim.state.day) return no('Not here, not for a while.');
  const want = appetite(sim, lot, kind); if (!want) return no('This room has had enough for tonight.');
  const rng = new Rng(hashSeed(`hand ${sim.city.seed} ${nightOf(sim)} ${lot} ${x.tonight[lot] ?? 0}`)), n = Math.min(want, sim.carrying('sparkle'), rng.int(1, 3));
  if (n < 1) return no("You're not holding.");
  const each = handPrice(sim, building), total = n * each;
  sim.spend('sparkle', n); sim.state.dirty += total; x.tonight[lot] = (x.tonight[lot] ?? 0) + n; x.total[lot] = (x.total[lot] ?? 0) + n; x.last = building;
  noteSold(sim, OWN, 'sparkle', n, total); sim.bump('sales'); sim.bump('earned', total); sim.bump('sparkleHand', n);
  sim.crime(sim.district(building), heatOf('sparkle'));
  const fed = dealt(sim, 'sparkle', n);
  const thrown = rng.chance(crowd >= SPARKLE.packed ? SPARKLE.noticed : SPARKLE.quiet);
  if (thrown) { x.banned[lot] = sim.state.day + 1; sim.crime(sim.district(building), 6); }
  return { ok: true, thrown, text: thrown ? `Sold ${n} for ${money(total)}, but the bouncer saw. Out, and don't come back tonight` : `Sold ${n} for ${money(total)}.${fed ? ' Federal agents will hear about it.' : ''}` };
}

// ---------- residencies ----------
export const residencyPrice = (sim: Sim, building: number) => Math.round(ITEMS.sparkle.price * (sim.state.market[sim.district(building)].sparkle ?? 1) * sim.bend('price', undefined, building) * eventSellPriceMult(sim, 'sparkle', building));
export const promoted = (sim: Sim, lot: number) => !of(sim).residency[lot] && (of(sim).total[lot] ?? 0) >= SPARKLE.promoter && !((of(sim).banned[lot] ?? 0) > sim.state.day);
export function sign(sim: Sim, lot: number): Result {
  if (!promoted(sim, lot)) return no("The promoter doesn't know you well enough.");
  of(sim).residency[lot] = { night: -1, got: 0, n: SPARKLE.first, missed: 0 };
  return ok(`House supplier on Thursdays, Fridays and Saturdays: ${SPARKLE.first} inhalers at the door before ${SPARKLE.by - 12} pm.`);
}
export const dropSign = (sim: Sim, lot: number): Result => { delete of(sim).residency[lot]; return ok('The residency is off.'); };
/** Whether this place is waiting for tonight's inhalers. */
export function due(sim: Sim, lot: number) {
  const r = of(sim).residency[lot], s = sim.state;
  return !!r && SPARKLE.set.includes(weekday(s.day)) && s.hour >= SPARKLE.from && s.hour < SPARKLE.by && r.night !== s.day;
}
export function deliver(sim: Sim, lot: number, building: number): Result {
  const r = of(sim).residency[lot]; if (!r || !due(sim, lot)) return no('Nobody here is expecting anything.');
  const n = Math.min(r.n - r.got, sim.carrying('sparkle')); if (n < 1) return no(`They want ${r.n - r.got} Sparkle inhalers.`);
  const total = n * residencyPrice(sim, building);
  sim.spend('sparkle', n); sim.state.dirty += total; r.got += n; of(sim).last = building;
  noteSold(sim, OWN, 'sparkle', n, total); sim.bump('sales'); sim.bump('earned', total);
  sim.crime(sim.district(building), 1); dealt(sim, 'sparkle', n);
  if (r.got < r.n) return ok(`${n} handed over for ${money(total)}. ${r.n - r.got} to go.`);
  r.night = sim.state.day; r.got = 0; r.missed = 0; r.n = Math.min(SPARKLE.most, r.n + SPARKLE.grows); sim.bump('residencyNights');
  return ok(`${n} handed over for ${money(total)}. Tonight is covered.`);
}
function doorsOpen(sim: Sim) {
  const s = sim.state, x = of(sim);
  if (Math.floor(s.hour + 1e-6) !== SPARKLE.by || !SPARKLE.set.includes(weekday(s.day))) return;
  for (const key of Object.keys(x.residency)) {
    const lot = Number(key), r = x.residency[lot]; if (r.night === s.day) continue;
    r.night = s.day; r.got = 0;
    if (++r.missed >= SPARKLE.strikes) { delete x.residency[lot]; sim.say('A promoter has found another supplier for their nights', 'bad'); }
    else sim.say("Doors opened without your Sparkle. Miss one more night and the residency is gone", 'bad');
  }
}

export const sparkle = {
  fresh: (): Sparkle => ({ night: 0, tonight: {}, total: {}, residency: {}, banned: {}, hot: 0, counted: 0, last: -1, unpaid: [], since: false }),
  ready(sim) {
    const x = of(sim); if (x.since) return; x.since = true; x.counted = sim.state.stats['sold:sparkle'] ?? 0;
    // Tanks used to turn 4 salts into 8 crystals. What was already growing or waiting comes out as it would have.
    for (const f of sim.state.furn) if (f.kind === 'trap') { if (f.done) f.extra = (f.extra ?? 0) + 4 * f.done; if (f.left > 0 && f.left <= 4) f.was = 4; }
  },
  hour: doorsOpen,
  day(sim) { glow(sim); coolant(sim); collapse(sim); },
} satisfies Feature<Sparkle>;
