import { money } from '../core/money';
import { dist2 } from '../core/rng';
import { lotOf, lotPoint } from '../world/city';
import { CREW, away, learn, plight } from './crew';
import { FRONTS, GANGS, TRUST_TO_FRONT } from './data';
import type { Feature } from './features';
import { is } from './persona';
import { SQUEEZE, groundOf, reveal, ringThem, stillWon, switched, wonOver, type Ground } from './squeeze';
import { borders, crewAt, crewName, dealWith, low } from './rivals';
import { dueIn, onClock } from './schedule';
import type { Biz, Person, Result, Sim } from './sim';

/**
 * Fronts that grow corner by corner, what they cost, and protection money.
 *
 * A front holds its own corner. The player picks which neighbouring corners it grows into, one at a time, and each costs
 * money every day. Shops that pay protection leave envelopes at the nearest place the player runs, where somebody has to
 * pick them up. A front in the red takes money from the player instead, and closes if nobody comes by.
 */
export interface Front {
  /** Corners it has grown into, and the most it can. */ grown: number[]; most: number;
  /** The corner it is growing into, or -1, and the hours left. */ next: number; left: number;
  /** Days in a row it has been short of money. */ red: number;
}
/** Somebody who said no: how often their shop was smashed up, and the day it last was. */
export interface Refusal { pushed: number; day: number }
export interface Rackets {
  fronts: Record<number, Front>; /** Money waiting at each place, below zero for a front that is short. */ tills: Record<number, number>;
  /** What was already waiting when last night's envelopes came in. */ stale?: Record<number, number>;
  refused: Record<number, Refusal>; /** Crew on their way to lean on somebody: the shop, and hours left. */ errands: Record<number, { lot: number; left: number }>;
  /** The cousin the player starts with, who never says no, or -1. */ cousin: number;
}
const ok = (text: string): Result => ({ ok: true, text }), no = (text: string): Result => ({ ok: false, text });
const of = (sim: Sim): Rackets => sim.state.x.fronts;
/** What a front adds to its own corner in `spreadInfluence`, and the share of it that reaches each neighbour there. */
const PULL = 7, SPILL = 0.55;

// ---------- fronts ----------
const isFront = (b: Biz | undefined) => !!b && b.faction === 0 && b.status === 'front';
export const frontAt = (sim: Sim, lot: number): Front | undefined => (isFront(sim.bizAt(lot)) ? of(sim).fronts[lot] : undefined);
/** Called when the player gets a place, however they got it. A shop that was paying already knows the business, but has less reach. */
export function opened(sim: Sim, b: Biz, paying: boolean) {
  const s = of(sim), n = sim.city.corners[sim.lot(b).corner].adj.length; delete s.refused[b.lot];
  if (b.status === 'front') s.fronts[b.lot] = { grown: [], most: Math.min(n, FRONTS.most - (paying ? 1 : 0)), next: -1, left: 0, red: 0 }; else delete s.fronts[b.lot];
}
/** What opening a front costs because of who runs the shop. Somebody who already pays asks for nothing more than the favor. */
export const askingPrice = (b: Biz, p: Person) => (b.protect ? 0 : is(p, 'timid') ? FRONTS.nervous : 1);
/** What a corner costs a front each day. Rich districts cost more. */
export const cornerCost = (sim: Sim, corner: number) => Math.round(FRONTS.corner * (0.6 + 0.4 * sim.state.wealth[sim.city.corners[corner].district]));
/** Shops on a corner that could pay protection, or already do. */
export const shopsOn = (sim: Sim, corner: number) => sim.state.biz.filter(b => b.faction === -1 && b.status !== 'shut' && b.owner >= 0 && sim.kind(b) !== 'bank' && sim.lot(b).corner === corner);
export type Reach = 'grown' | 'growing' | 'yours' | 'rival' | 'crew' | 'deal' | 'open';
/** A gang the player promised to keep a distance from, if growing into a corner would break that. */
export const promised = (sim: Sim, corner: number) => GANGS.find(g => dealWith(sim, g, 'turf') && borders(sim, corner, g));
/** The corners next to a front, and how each one stands. */
export function around(sim: Sim, lot: number): { id: number; is: Reach; cost: number; shops: Biz[] }[] {
  const f = frontAt(sim, lot); if (!f) return [];
  return sim.city.corners[sim.lot(sim.bizAt(lot)!).corner].adj.map(id => { const c = sim.control(id); return { id, is: f.next === id ? 'growing' : c > 0 ? 'rival' : f.grown.includes(id) ? 'grown' : c === 0 ? 'yours' : crewAt(sim, id) ? 'crew' : promised(sim, id) ? 'deal' : 'open', cost: cornerCost(sim, id), shops: shopsOn(sim, id) }; });
}
export const growTime = (f: Front) => FRONTS.grow[0] + FRONTS.grow[1] * f.grown.length;
export function grow(sim: Sim, lot: number, corner: number): Result {
  const f = frontAt(sim, lot), a = around(sim, lot).find(q => q.id === corner), name = sim.city.corners[corner]?.name;
  if (!f || !a) return no('That corner is too far away.');
  if (f.next >= 0) return no(`Still settling in at ${sim.city.corners[f.next].name}.`);
  if (a.is === 'rival') return no(`The ${sim.factionName(sim.control(corner))} hold ${name}.`);
  if (a.is === 'crew') return no(`Deal with ${crewName(sim, crewAt(sim, corner)!)} first.`);
  if (a.is === 'deal') return no(`You promised ${low(sim, promised(sim, corner)!)} to stay away from there.`);
  if (a.is !== 'open' || f.grown.includes(corner)) return no(`${name} is already yours.`);
  if (f.grown.length >= f.most) return no('This front has all the corners it can handle.');
  f.next = corner; f.left = growTime(f);
  return ok(`Your people start showing up at ${name}. It should be yours in about ${Math.round(f.left)} hours.`);
}
/** Gives a corner up, to save what it costs. */
export function pullBack(sim: Sim, lot: number, corner: number): Result {
  const f = frontAt(sim, lot); if (!f) return no('Not a front.');
  if (f.next === corner) { f.next = -1; f.left = 0; return ok('Called off.'); }
  if (!f.grown.includes(corner)) return no('This front has nobody there.');
  f.grown = f.grown.filter(c => c !== corner); return ok(`You leave ${sim.city.corners[corner].name}. It costs nothing from now on, and respect there will fade.`);
}
/** What a front makes on an ordinary day, after its corners and with every envelope full. */
export function dailyTake(sim: Sim, lot: number) {
  const b = sim.bizAt(lot)!, f = frontAt(sim, lot);
  return (f ? sim.protection(b) - f.grown.reduce((n, c) => n + cornerCost(sim, c), 0) : 0) + payersOf(sim, lot).reduce((n, q) => n + yours(sim.protection(q)), 0);
}
/** Hands a front back. The owner is not happy about it, whoever's idea it was. */
export function closeFront(sim: Sim, lot: number, neglected = false): Result {
  const b = sim.bizAt(lot)!, p = sim.state.people[b.owner]; if (!isFront(b)) return no('Not a front.');
  if (!neglected) { const r = tillOf(sim, lot) ? settle(sim, lot) : null; if (r && !r.ok) return r; }
  b.status = 'free'; b.faction = -1; b.protect = false; forget(sim, lot);
  for (const q of sim.crew()) if (q.post === lot) q.post = sim.city.home;
  sim.feel(p, neglected ? -12 : -5, neglected ? 'You left them to pay your bills' : 'You stopped using their shop as a front');
  return ok(`${sim.lotName(lot)} is just a shop again.`);
}
function forget(sim: Sim, lot: number) { const s = of(sim); delete s.fronts[lot]; delete s.tills[lot]; }

// ---------- envelopes ----------
/** Money waiting to be picked up at a place. Below zero, it is what a front is short. */
export const tillOf = (sim: Sim, lot: number) => of(sim).tills[lot] ?? 0;
/** Envelopes that have been left lying overnight: what somebody breaking in can carry off. Tonight's have only just arrived. */
export const leftOvernight = (sim: Sim, lot: number) => Math.max(0, Math.min(tillOf(sim, lot), of(sim).stale?.[lot] ?? 0));
export function stealEnvelopes(sim: Sim, lot: number): number {
  const n = leftOvernight(sim, lot); if (!n) return 0;
  if (!(of(sim).tills[lot] -= n)) delete of(sim).tills[lot];
  return n;
}
/** What is left of an envelope once whoever holds it has taken their cut. */
const yours = (n: number) => Math.round(n * (1 - FRONTS.cut));
/** Places envelopes can be left: fronts, shops the player owns, and the safehouse. */
const drops = (sim: Sim) => sim.state.biz.filter(b => b.faction === 0 && b.status !== 'shut' && (b.lot === sim.city.home || sim.kind(b) !== 'home'));
/** Where a shop leaves its envelope: a front that covers its corner, or whichever place is nearest. */
export function dropFor(sim: Sim, b: Biz, places = drops(sim)): number {
  const at = lotPoint(sim.lot(b), 0), c = sim.lot(b).corner, far = (q: Biz) => { const p = lotPoint(sim.city.lots[lotOf(q.lot)], 0); return dist2(p.x, p.z, at.x, at.z) + (sim.lot(q).corner === c || of(sim).fronts[q.lot]?.grown.includes(c) ? 0 : 1e6); };
  return places.reduce((a, q) => { const d = far(q); return d < a.d ? { lot: q.lot, d } : a; }, { lot: sim.city.home, d: Infinity }).lot;
}
export function payersOf(sim: Sim, lot: number): Biz[] { const places = drops(sim); return sim.state.biz.filter(b => b.protect && b.faction === -1 && dropFor(sim, b, places) === lot); }
/** Every place with money waiting or missing, the most pressing first. */
export const waiting = (sim: Sim) => Object.keys(of(sim).tills).map(Number).filter(l => Math.abs(tillOf(sim, l)) >= 1).sort((a, b) => Math.sign(tillOf(sim, a)) - Math.sign(tillOf(sim, b)) || Math.abs(tillOf(sim, b)) - Math.abs(tillOf(sim, a)));
/** Picks up what is waiting at a place, or makes up what it is short. `by` is whoever goes, when it is not the player. */
export function settle(sim: Sim, lot: number, by?: Person): Result {
  const s = of(sim), n = Math.round(tillOf(sim, lot)), name = sim.lotName(lot); if (!n) return no('Nothing to pick up.');
  if (n < 0 && sim.state.dirty < -n) return no(`You need ${money(-n)} to cover what ${name} is short.`);
  sim.state.dirty += n; delete s.tills[lot]; delete s.stale?.[lot]; if (s.fronts[lot]) s.fronts[lot].red = 0;
  if (n > 0) { sim.bump('envelopes'); sim.bump('earned', n); }
  return ok(n > 0 ? `${by ? `${by.first} picked up` : 'You pocket'} ${money(n)}${by ? ` from ${name}` : ''}.` : `${by ? `${by.first} covered` : 'You cover'} the ${money(-n)} ${name} was short.`);
}
/** Once a day: envelopes come in, and corners are paid for. Returns what came in. Called by `sim.daily`. */
export function payDay(sim: Sim): number {
  const s = of(sim), places = drops(sim), add = (lot: number, n: number) => { s.tills[lot] = tillOf(sim, lot) + n; }; let sum = 0;
  s.stale = { ...s.tills };
  for (const b of sim.state.biz) {
    if (b.status === 'shut' || sim.offline(b)) continue;
    if (isFront(b)) { const n = sim.protection(b); add(b.lot, n); sum += n; }
    if (!b.protect || b.faction !== -1) continue;
    const p = sim.state.people[b.owner], due = sim.protection(b);
    const held = sim.control(sim.lot(b).corner);
    if (held !== 0 && wonOver(sim, b.lot) && !stillWon(sim, b)) { b.protect = false; sim.say(`${sim.lotName(b.lot)} is paying ${sim.factionName(held)} again`, 'bad'); continue; }
    if (held !== 0 && !wonOver(sim, b.lot)) { b.protect = false; sim.say(`${sim.lotName(b.lot)} stopped paying. You don't hold that corner any more`, 'bad'); continue; }
    // Fear wears off. Somebody who can't stand the player tries their luck sooner or later.
    if (p.rel < FRONTS.bitter && sim.rng.chance(FRONTS.defy)) { b.protect = false; s.refused[b.lot] = { pushed: 0, day: -9 }; sim.say(`${sim.name(p)} at ${sim.lotName(b.lot)} says they are done paying you`, 'bad'); continue; }
    // A shop that is doing badly gives what it has.
    const n = Math.max(0, Math.min(due, Math.floor(b.till))); b.till -= n; const mine = yours(n); if (mine) { add(dropFor(sim, b, places), mine); sum += mine; }
  }
  for (const k of Object.keys(s.fronts)) {
    const lot = Number(k), f = frontAt(sim, lot); if (!f) continue;
    for (const c of f.grown) add(lot, -cornerCost(sim, c));
    if (tillOf(sim, lot) >= 0) { f.red = 0; continue; }
    f.red++; const left = FRONTS.patience - f.red, name = sim.lotName(lot);
    if (left <= 0) { closeFront(sim, lot, true); sim.report(`${name} got tired of paying your bills, and is no longer your front`); sim.say(`You lost ${name}. It was short for ${FRONTS.patience} days and nobody came`, 'bad'); }
    else if (left <= 3) sim.say(`${name} is ${money(-tillOf(sim, lot))} short. Cover it within ${left} ${left === 1 ? 'day' : 'days'} or lose the front`, 'bad');
  }
  return sum;
}

// ---------- owners who refuse ----------
/** 0 to 1, the same every time for the same person. */
const chance = (p: Person, salt: number) => { let h = Math.imul((p.id + 1) ^ Math.imul(p.look + salt, 0x9e3779b1), 0x85ebca6b) >>> 0; h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35) >>> 0; return ((h ^ (h >>> 16)) >>> 0) / 2 ** 32; };
/** How many times somebody's shop has to be smashed up before they give in. */
export const grit = (p: Person) => (is(p, 'upright') ? Infinity : Math.max(1, 1 + Math.floor(chance(p, 71) * 2.6) + (is(p, 'brave') ? 1 : 0) - (is(p, 'timid') ? 1 : 0)));
export const refusalOf = (sim: Sim, lot: number): Refusal | undefined => of(sim).refused[lot];
export function refused(sim: Sim, b: Biz) { if (!crewAt(sim, sim.lot(b).corner)) of(sim).refused[b.lot] ??= { pushed: 0, day: -9 }; }
/** Asking on a gang's ground. A shop that pays them needs to trust the player as far as it would to be a front. */
export function askOnTheirGround(sim: Sim, b: Biz, p: Person, was: Ground): Result {
  const need = was.client ? Math.max(TRUST_TO_FRONT, sim.trustFor('protect', p)) : sim.trustFor('protect', p) + SQUEEZE.extra;
  if (p.rel >= need && !is(p, 'upright')) { const r = agreed(sim, b); switched(sim, b, 'quiet', was); return r; }
  refused(sim, b); if (was.client) reveal(sim, b.lot);
  const rung = ringThem(sim, b, p, 'lean', sim.protection(b), sim.rng.next());
  return no(rung ? rung.text : was.client ? `"I already pay for that, and not to you."` : `${p.first} won't risk it on this street.`);
}
/** Agreed, gladly or not. */
export function agreed(sim: Sim, b: Biz) {
  const p = sim.state.people[b.owner]; b.protect = true; delete of(sim).refused[b.lot]; if (p.rel < FRONTS.willing) sim.feel(p, -3, 'You started taking protection');
  return ok(`${money(yours(sim.protection(b)))} a day after the cut, left at ${sim.lotName(dropFor(sim, b))}.`);
}
export function letOff(sim: Sim, b: Biz): Result { b.protect = false; sim.feel(sim.state.people[b.owner], 2, 'You let them off paying'); return ok('They can hardly believe it.'); }
/** Whether smashing the shop up again would tell the owner anything new. */
export const canPush = (sim: Sim, b: Biz) => { const r = refusalOf(sim, b.lot); return !!r && !b.protect && b.faction === -1 && b.status !== 'shut' && r.day < sim.state.day && !sim.offline(b) && (sim.control(sim.lot(b).corner) === 0 || !!groundOf(sim, b)) && !crewAt(sim, sim.lot(b).corner); };
/** The shop has been smashed up. `force` is how frightening it was, 1 being ordinary. Heat is up to whoever calls this. */
export function push(sim: Sim, b: Biz, force = 1): Result {
  if (!canPush(sim, b)) return no('They have had enough for one day.');
  const r = refusalOf(sim, b.lot)!, p = sim.state.people[b.owner], name = sim.lotName(b.lot), was = groundOf(sim, b); r.pushed += force; r.day = sim.state.day; sim.bump('smashed');
  b.till -= FRONTS.damage; sim.feel(p, -14, 'You smashed up their shop');
  // The upright would rather lose the place than pay.
  if (is(p, 'upright') && r.pushed >= 3) { b.status = 'shut'; b.closedUntil = sim.now(); delete of(sim).refused[b.lot]; sim.report(`${name} closed for good after a string of attacks`, [p]); return no(`${p.first} would rather close than pay. ${name} is out of business.`); }
  // Somebody with a gang behind them holds out longer, and rings it.
  if (r.pushed < grit(p) + (was?.client ? 1 : 0) - 0.01) {
    const rung = was ? ringThem(sim, b, p, 'fight', sim.protection(b), sim.rng.next()) : null;
    return no(rung ? rung.text : is(p, 'upright') ? `"Break what you like. You will never get a cent from me."` : `${p.first} is shaking, but still says no. Give it a day.`);
  }
  b.protect = true; delete of(sim).refused[b.lot]; sim.bump('persuaded'); if (was) switched(sim, b, 'fight', was);
  return ok(`"Fine! You'll get your money!" ${p.first} pays from tomorrow.`);
}
/** Sends somebody from the crew to do it. It takes them a few hours. */
export function sendCrew(sim: Sim, p: Person, b: Biz): Result {
  if (!canPush(sim, b)) return no('Not today.'); if (away(sim, p)) return no(`${p.first} can't go: ${plight(sim, p)}.`); if (of(sim).errands[p.id]) return no(`${p.first} is already on the way somewhere.`);
  of(sim).errands[p.id] = { lot: b.lot, left: FRONTS.errand }; return ok(onClock(sim, p) ? `${p.first} is on the way to ${sim.lotName(b.lot)}.` : `${p.first} will go when their shift starts, in ${Math.ceil(dueIn(sim, p))} hours.`);
}
export const errandOf = (sim: Sim, p: Person) => of(sim).errands[p.id];

export const fronts = {
  fresh: (): Rackets => ({ fronts: {}, tills: {}, refused: {}, errands: {}, cousin: -1 }),
  ready(sim) {
    if (sim.state.day === 1 && of(sim).cousin < 0) of(sim).cousin = sim.state.people.find(p => p.met && p.job === 'owner')?.id ?? -1;
    // Fronts from before they had to grow keep the corners they were holding.
    const s = of(sim); let old = 0;
    for (const b of sim.state.biz) if (isFront(b) && !s.fronts[b.lot]) { opened(sim, b, false); const f = s.fronts[b.lot]; f.grown = sim.city.corners[sim.lot(b).corner].adj.filter(c => sim.control(c) === 0).slice(0, f.most); old++; }
    if (old) sim.say('Your fronts now hold envelopes for you to pick up, and every corner they grew into costs money. See Empire on your phone');
  },
  hour(sim) {
    const s = of(sim);
    for (const k of Object.keys(s.fronts)) {
      const lot = Number(k), f = frontAt(sim, lot); if (!f) { delete s.fronts[lot]; continue; }
      if (f.next < 0 || sim.offline(sim.bizAt(lot)!)) continue;
      const name = sim.city.corners[f.next].name;
      if (sim.control(f.next) > 0) { sim.say(`The ${sim.factionName(sim.control(f.next))} got to ${name} first`, 'bad'); f.next = -1; f.left = 0; continue; }
      if (--f.left > 0) continue;
      f.grown.push(f.next); const v = sim.state.influence[f.next]; v[0] = Math.max(v[0], 3); sim.say(`${name} is yours. It costs ${sim.lotName(lot)} ${money(cornerCost(sim, f.next))} a day`, 'good'); f.next = -1; f.left = 0; sim.bump('grown');
    }
    // Whoever wrecks or takes a place takes the envelopes too.
    for (const k of Object.keys(s.tills)) { const lot = Number(k), b = sim.bizAt(lot); if (!b || b.faction !== 0) delete s.tills[lot]; else if (b.closedUntil > sim.now() && s.tills[lot] > 0) { sim.say(`The ${money(s.tills[lot])} in envelopes at ${sim.lotName(lot)} is gone`, 'bad'); delete s.tills[lot]; } }
    for (const k of Object.keys(s.refused)) { const r = s.refused[Number(k)], b = sim.bizAt(Number(k)); if (!b || b.faction !== -1 || b.status === 'shut') delete s.refused[Number(k)]; else if (r.pushed && sim.state.day - r.day > FRONTS.memory) r.pushed = 0; }
  },
  /** Takes back the neighbouring corners that `spreadInfluence` hands to a front, and gives it the ones it grew into. */
  turf(sim, target) {
    // A city still being made has no fronts, and nowhere to keep them yet.
    for (const k of Object.keys(of(sim)?.fronts ?? {})) {
      const lot = Number(k), f = frontAt(sim, lot), b = sim.bizAt(lot); if (!f || !b || sim.offline(b)) continue;
      for (const c of sim.city.corners[sim.lot(b).corner].adj) target[c][0] += PULL * ((f.grown.includes(c) ? FRONTS.hold : FRONTS.near) - SPILL);
    }
  },
  wants: (sim, ask, p) => (ask === 'protect' && p.id !== of(sim).cousin ? Math.max(0, Math.round((chance(p, 13) - 0.45) * 30)) : 0),
  refuses(sim, ask, p) {
    if (ask !== 'front' || p.job !== 'owner' || p.id === of(sim).cousin) return null;
    if (is(p, 'upright') && p.rel < FRONTS.kin) return `${p.first} runs an honest shop, and it stays that way until you are like family.`;
    const b = sim.bizAt(p.lot); return is(p, 'timid') && b && sim.control(sim.lot(b).corner) === 0 ? `"You already run this street. What do you need me for?" ${p.first} is too nervous.` : null;
  },
  shift(sim, p) {
    const s = of(sim), e = s.errands[p.id];
    if (e) {
      if (--e.left > 0) return true; delete s.errands[p.id]; const b = sim.bizAt(e.lot); if (!b || !canPush(sim, b)) return true;
      const r = push(sim, b, sim.bend('fight', p)); sim.crime(sim.district(b.lot), 9, p); learn(sim, p, CREW.learn.job, 'fights'); sim.say(`${p.first} paid ${sim.lotName(b.lot)} a visit. ${r.text}`, r.ok ? 'good' : 'info'); return true;
    }
    // A runner posted at a front goes round every place with money waiting, one an hour.
    if (p.crew !== 'runner' || !isFront(sim.bizAt(p.post))) return false;
    const lot = waiting(sim).find(l => tillOf(sim, l) >= FRONTS.worth || (tillOf(sim, l) < 0 && sim.state.dirty >= -tillOf(sim, l))); if (lot !== undefined) { settle(sim, lot, p); learn(sim, p, CREW.learn.sale); } return true;
  },
} satisfies Feature<Rackets>;
