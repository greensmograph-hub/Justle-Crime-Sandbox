/**
 * Work on cars in a garage: taking stolen ones apart, giving one a new identity, the parts kept from them, and paid work
 * for customers in a garage of the player's own. The jobs by hand are in src/game/strip.ts, tune.ts and gear.ts.
 */
import { money } from '../core/money';
import { Rng, clamp } from '../core/rng';
import type { Feature } from './features';
import { memberOf } from './crew';
import type { Mark } from './exporter';
import { working } from './schedule';
import { me } from './needs';
import type { Biz, Person, Result, Sim } from './sim';
import { PAINTS, PARTS, chopOnly, fits, works, type Part } from './tune';

const ok = (text: string): Result => ({ ok: true, text }), no = (text: string): Result => ({ ok: false, text });

export interface Salvage { part: Part; step: number }
/** A car having its identity changed, or having had it. */
export interface Rework { lot: number; until: number; car: { kind: string; color: number; damage: number; mark: Mark }; told?: boolean }
export type Work = 'paint' | 'rims' | 'dents' | 'tune';
export interface Order { id: number; lot: number; who: string; kind: string; color: number; work: Work; /** Index into PAINTS. */ paint?: number; pay: number; until: number; /** Somebody on the payroll has it, until this hour. */ by?: { who: number; until: number } }
export interface Carwork {
  rework: Rework[]; shelf: Salvage[]; /** Cars the player took apart by hand on this day, and those crew did, by shop. */ hand: { day: number; n: number }; crew: Record<number, { day: number; n: number }>;
  /** Cars crew are taking apart. */ jobs: { lot: number; who: number; until: number; kind: string; damage: number }[]; orders: Order[]; seq: number; /** What customers say, 0 to 100. */ name: number;
}
export const CARWORK = {
  /** Hours a new identity takes, what it costs, and hours before anybody looks twice at the papers. */ identity: 48, papers: 220, holds: 12, /** Damage the painter covers up. */ hides: 0.12,
  /** Cars the player can take apart in a day, and crew in each shop, and the hours one takes. */ aDay: 2, hours: 2, crewHours: 4, crewScore: 0.7, /** Level that makes somebody on the payroll good enough. */ skilled: 2,
  /** Share a chop shop keeps for the use of its yard. */ yard: 1 / 3, /** What the shelf fetches, against new. */ scrap: 0.2, /** Work of theirs to fit a used part. */ fit: 60, /** A neat enough job to save the good part. */ neat: 0.7,
  /** Heat where a car is taken apart. */ heat: 4, /** Orders waiting in one shop, odds of one each morning, and hours a customer waits. */ waiting: 2, odds: 0.6, wait: 40, /** Below this they won't pay. */ poor: 0.35,
  /** What customers pay for each, after paint and parts. */ pay: { paint: 185, rims: 150, dents: 145, tune: 125 } as Record<Work, number>, /** Share left once somebody on the payroll is paid for it. */ share: 0.6, crewWork: 3,
};
/** Crates' worth of parts in each kind, and the one good part a careful job saves. The rest are ordinary cars. */
const BREAK: Record<string, { n: number; good?: Salvage }> = {
  coupe: { n: 11, good: { part: 'engine', step: 2 } }, limo: { n: 12, good: { part: 'sound', step: 2 } }, offroad: { n: 11, good: { part: 'springs', step: 2 } }, sportbike: { n: 7, good: { part: 'brakes', step: 2 } }, vintage: { n: 9, good: { part: 'engine', step: 1 } },
  police: { n: 10, good: { part: 'scanner', step: 1 } }, riot: { n: 12, good: { part: 'armor', step: 1 } }, cruiser: { n: 8, good: { part: 'brakes', step: 1 } }, pickup: { n: 9, good: { part: 'tires', step: 1 } }, van: { n: 9 }, truck: { n: 10 }, icecream: { n: 9, good: { part: 'sound', step: 1 } }, roadster: { n: 5 }, steambike: { n: 6, good: { part: 'engine', step: 1 } },
};
export const breakdown = (kind: string) => BREAK[kind] ?? { n: 8 };
/** What comes off a car: how many parts, and the good one if the job was neat and the car wasn't a wreck. */
export function yieldOf(kind: string, damage: number, score: number): { n: number; good?: Salvage } {
  const b = breakdown(kind), n = Math.max(1, Math.round(b.n * (0.45 + 0.55 * clamp(score, 0, 1)) * (1 - 0.6 * clamp(damage, 0, 1)))); return { n, good: score >= CARWORK.neat && damage < 0.35 ? b.good : undefined };
}
export const partName = (q: Salvage) => PARTS[q.part].steps[q.step - 1].name;
export const of = (sim: Sim): Carwork => sim.state.x.carwork;
/** A garage or chop shop the player runs. */
export const ours = (sim: Sim, b: Biz) => b.faction === 0 && b.status !== 'shut' && ['garage', 'chop'].includes(sim.kind(b));

// ---------- taking one apart ----------
const count = (q: { day: number; n: number } | undefined, day: number) => (q?.day === day ? q.n : 0);
export const handsLeft = (sim: Sim) => CARWORK.aDay - count(of(sim).hand, sim.state.day);
/** Why a car can't be taken apart here now, or an empty string. */
export function noStrip(sim: Sim, b: Biz): string {
  if (!ours(sim, b) && (sim.kind(b) !== 'chop' || !sim.takesCars(b))) return 'Only in your own garage, or at a chop shop that takes your cars';
  return handsLeft(sim) < 1 ? `You have taken ${CARWORK.aDay} apart today. That is all your back can stand` : '';
}
/** What is left of `n` crates after mistakes made by hand: each spoils one, but never more than a little over half. */
export const spared = (n: number, faults: number) => Math.max(1, Math.round(n * 0.45), n - faults);
/** The parts from a job by hand. The caller hands over the crate, since it knows where the player stands. */
export function stripped(sim: Sim, b: Biz, car: { kind: string; damage: number; mark?: Mark }, score: number, faults?: number): { n: number; good?: Salvage; text: string } {
  const x = of(sim), s = sim.state, neat = yieldOf(car.kind, car.damage, score), y = { n: faults === undefined ? neat.n : yieldOf(car.kind, car.damage, 1).n, good: neat.good }, mine = ours(sim, b), kept = mine ? 0 : Math.ceil(y.n * CARWORK.yard), whole = Math.max(1, y.n - kept), n = faults === undefined ? whole : spared(whole, faults), lost = whole - n;
  x.hand = { day: s.day, n: count(x.hand, s.day) + 1 }; if (y.good) x.shelf.push({ ...y.good }); sim.bump('cars'); sim.bump('stripped'); sim.crime(sim.district(b.lot), CARWORK.heat);
  return { n, good: y.good, text: `${n} car parts${kept ? `, after ${kept} for the yard` : ''}${y.good ? `, and the ${partName(y.good).toLowerCase()} came out whole` : ''}.${lost ? ` Your mistakes spoiled ${lost} more.` : ''}` };
}
/** Somebody at this shop who knows their way round a car. */
export const mechanic = (sim: Sim, b: Biz): Person | undefined => sim.crew().find(p => p.post === b.lot && p.crew === 'operator' && working(sim, p) && memberOf(sim, p).level >= CARWORK.skilled && !of(sim).jobs.some(j => j.who === p.id) && !of(sim).orders.some(o => o.by?.who === p.id));
export function setStripping(sim: Sim, b: Biz, car: { kind: string; damage: number }): Result {
  const x = of(sim), p = mechanic(sim, b), day = sim.state.day; if (!ours(sim, b) || !p) return no('Nobody here can do that.'); if (count(x.crew[b.lot], day) >= CARWORK.aDay) return no('They have done two today.');
  x.crew[b.lot] = { day, n: count(x.crew[b.lot], day) + 1 }; x.jobs.push({ lot: b.lot, who: p.id, until: sim.now() + CARWORK.crewHours, kind: car.kind, damage: car.damage }); sim.bump('cars'); sim.crime(sim.district(b.lot), CARWORK.heat, p);
  return ok(`${p.first} rolls it in. The parts will be on the racks in ${CARWORK.crewHours} hours.`);
}

// ---------- the shelf ----------
export const scrapFor = (q: Salvage) => Math.round((PARTS[q.part].steps[q.step - 1].cost * CARWORK.scrap) / 5) * 5;
export function sellPart(sim: Sim, i: number): Result { const x = of(sim), q = x.shelf[i]; if (!q) return no('It is gone.'); x.shelf.splice(i, 1); sim.state.dirty += scrapFor(q); return ok(`${money(scrapFor(q))} for the ${partName(q).toLowerCase()}.`); }
/** Puts a saved part on the player's own car, whatever steps it skips. */
export function fitSalvage(sim: Sim, b: Biz, bike: boolean, i: number): Result {
  const x = of(sim), q = x.shelf[i], ride = me(sim).ride, cost = b.faction === 0 ? 0 : CARWORK.fit; if (!q) return no('It is gone.'); if (!ride) return no("You don't own a car."); if (!works(sim, b)) return no("They don't do that here.");
  if (!fits(q.part, bike)) return no("That doesn't fit a motorcycle."); if ((ride.tune?.parts?.[q.part] ?? 0) >= q.step) return no('Yours is as good already.');
  if (chopOnly(q.part, q.step) && sim.kind(b) !== 'chop') return no('That is not street legal. Ask at a chop shop.'); if (sim.state.dirty < cost) return no(`They want ${money(cost)} to fit it.`);
  sim.state.dirty -= cost; x.shelf.splice(i, 1); const t = (ride.tune ??= {}); t.parts = { ...t.parts, [q.part]: q.step }; if (q.part === 'engine') delete t.tuned; sim.bump('salvaged');
  return ok(`${partName(q)} fitted: ${PARTS[q.part].steps[q.step - 1].does}.`);
}

// ---------- a new identity ----------
export const reworkAt = (sim: Sim, lot: number) => of(sim).rework.find(r => r.lot === lot);
export function startRework(sim: Sim, b: Biz, car: Rework['car']): Result {
  if (!ours(sim, b)) return no('It has to be out of sight in a garage of your own.'); if (reworkAt(sim, b.lot)) return no('There is a car in there already.');
  if (car.mark.papers) return no('It has had one new life. Nobody would believe another.'); if (car.mark.gang) return no('Everybody in town knows whose car this is. New plates will not change that.');
  if (car.mark.tracker === 'live') return no('Something in it is still calling home. Find that first.'); if (sim.state.dirty < CARWORK.papers) return no(`Plates, paint and papers are ${money(CARWORK.papers)}.`);
  sim.state.dirty -= CARWORK.papers; of(sim).rework.push({ lot: b.lot, until: sim.now() + CARWORK.identity, car: { ...car, damage: Math.max(0, car.damage - CARWORK.hides) } }); return ok(`The door comes down. It will be another car in ${CARWORK.identity / 24} days.`);
}
/** Takes a finished one out. It is the caller's to put in the street, with its clock starting over a little late. */
export function finishRework(sim: Sim, lot: number): Rework['car'] | null {
  const x = of(sim), r = reworkAt(sim, lot); if (!r || r.until > sim.now()) return null; x.rework = x.rework.filter(q => q !== r); sim.bump('reworked'); return { ...r.car, mark: { ...r.car.mark, papers: true, chased: false, tracker: 'none' } };
}

// ---------- customers ----------
const KINDS = ['sedan', 'hatch', 'cruiser', 'wagon', 'pickup', 'coupe', 'vintage'], NAMES = ['Rosa', 'Marcus', 'Dee', 'Hank', 'Priya', 'Lou', 'Carmen', 'Otis', 'Yuki', 'Frank', 'Nadia', 'Theo'];
export const orderText = (o: Order) => (o.work === 'paint' ? `Paint it ${PAINTS[o.paint ?? 0].name.toLowerCase()}` : o.work === 'rims' ? 'Fit new rims' : o.work === 'dents' ? 'Hammer the dents out' : 'Tune the engine');
export function addOrder(sim: Sim, b: Biz, rng: Rng, work = rng.pick(['paint', 'rims', 'dents', 'tune'] as const)): Order {
  const x = of(sim), o: Order = { id: ++x.seq, lot: b.lot, who: rng.pick(NAMES), kind: rng.pick(KINDS), color: rng.int(0, 9), work, paint: work === 'paint' ? rng.int(0, PAINTS.length - 1) : undefined, pay: Math.round((CARWORK.pay[work] * rng.range(0.9, 1.15) * (0.9 + x.name / 400)) / 5) * 5, until: sim.now() + CARWORK.wait };
  x.orders.push(o); return o;
}
/** A finished job, paid into the bank like any honest work. */
export function deliverOrder(sim: Sim, o: Order, score: number, share = 1): Result {
  const x = of(sim); x.orders = x.orders.filter(q => q !== o); if (score < CARWORK.poor) { x.name = Math.max(0, x.name - 12); return no(`${o.who} looks at it and won't pay. Word gets round.`); }
  const pay = Math.round(((o.pay * (0.55 + 0.45 * score) + (score > 0.9 ? 25 : 0)) * share) / 5) * 5; sim.state.bank += pay; x.name = Math.min(100, x.name + 3 + score * 3); sim.bump('carJobs'); sim.bump('carJobPay', pay);
  return ok(`${o.who} ${score > 0.9 ? 'loves it, and tips' : 'pays'}. ${money(pay)} in the bank.`);
}
export function handOrder(sim: Sim, b: Biz, o: Order): Result { const p = mechanic(sim, b); if (!p) return no('Nobody here can do that.'); o.by = { who: p.id, until: sim.now() + CARWORK.crewWork }; return ok(`${p.first} gets to work on it.`); }

export const carwork = {
  fresh: (): Carwork => ({ rework: [], shelf: [], hand: { day: 0, n: 0 }, crew: {}, jobs: [], orders: [], seq: 0, name: 40 }),
  hour(sim) {
    const x = of(sim), now = sim.now();
    for (const j of x.jobs.filter(q => q.until <= now)) { const y = yieldOf(j.kind, j.damage, CARWORK.crewScore), b = sim.bizAt(j.lot); if (b) b.store.carparts = (b.store.carparts ?? 0) + y.n; if (y.good) x.shelf.push({ ...y.good }); sim.say(`${sim.state.people[j.who].first} has taken the car apart. ${y.n} car parts on the racks`, 'good'); }
    x.jobs = x.jobs.filter(q => q.until > now);
    for (const o of [...x.orders]) if (o.by && o.by.until <= now) { const r = deliverOrder(sim, o, CARWORK.crewScore, CARWORK.share); sim.say(r.text, 'good'); } else if (!o.by && o.until <= now) { x.orders = x.orders.filter(q => q !== o); x.name = Math.max(0, x.name - 4); sim.say(`${o.who} got tired of waiting and took the car elsewhere`, 'bad'); }
    for (const r of x.rework) if (!r.told && r.until <= now) { r.told = true; sim.say(`The car at ${sim.lotName(r.lot)} has a new name. Come and get it`, 'good'); }
    // A garage that changes hands takes what is in it along.
    x.rework = x.rework.filter(r => { const b = sim.bizAt(r.lot); return !!b && b.faction === 0; }); x.orders = x.orders.filter(o => { const b = sim.bizAt(o.lot); return !!b && ours(sim, b); });
  },
  day(sim) {
    const x = of(sim), rng = new Rng((sim.state.seed ^ Math.imul(sim.state.day + 3, 0x51ed27)) >>> 0);
    for (const b of sim.owned()) if (ours(sim, b) && !sim.isClosed(b) && x.orders.filter(o => o.lot === b.lot).length < CARWORK.waiting && rng.chance(CARWORK.odds + (x.name - 40) / 200)) { const o = addOrder(sim, b, rng); sim.say(`${o.who} left a car at ${sim.lotName(b.lot)}: ${orderText(o).toLowerCase()}, ${money(o.pay)}`, 'info'); }
  },
} satisfies Feature<Carwork>;
