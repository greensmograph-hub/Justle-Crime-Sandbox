import { money } from '../core/money';
import { onLot, type City, type Lot } from '../world/city';
import { strongboxes, strongroom } from '../world/interior';
import { HEIST, ITEMS } from './data';
import { CREW, away as unfit, learn as train } from './crew';
import type { Feature } from './features';
import { evidence } from './feds';
import type { Biz, Person, Result, Sim } from './sim';

/**
 * Bank heists. None of the preparation is compulsory apart from a drill: each piece buys time, quiet or money, so a job
 * can be a patient night's work or a smash and grab. The money comes out as crates that have to be carried away.
 */
export type Intel = 'rounds' | 'alarm' | 'vault';
export const INTEL: Intel[] = ['rounds', 'alarm', 'vault'];
export type Hand = 'lookout' | 'packer';
export interface Heist {
  /** What you know about the bank. */ cased: Intel[]; /** Who is paid to come along next time. */ hired: Hand[];
  /** A job is under way. */ live: boolean; /** The alarm line is dead. */ cut: boolean; /** The strongroom stands open. */ open: boolean;
  /** Seconds until the police arrive, once the alarm is ringing. */ police: number | null; /** Seconds until somebody checks a dead line. */ line: number | null; /** The police came. */ stormed: boolean;
  /** Boxes emptied this job, and bundles taken out of them. */ drilled: number[]; haul: number;
  /** The hour the strongroom is full again, and the hours until which the money is traced and the police search harder. */ full: number; marked: number; manhunt: number;
}
const idle = () => ({ hired: [] as Hand[], live: false, cut: false, open: false, police: null as number | null, line: null as number | null, stormed: false, drilled: [] as number[], haul: 0 });
const ok = (text: string): Result => ({ ok: true, text }), no = (text: string): Result => ({ ok: false, text });

const banks = new WeakMap<City, Lot | null>();
/** The bank with a strongroom under it. Every city has one. */
export function theBank(city: City): Lot | null {
  let l = banks.get(city); if (l === undefined) banks.set(city, l = city.lots.find(q => q.biz === 'bank' && strongroom(city, q.id)) ?? null);
  return l;
}
export const bankBiz = (sim: Sim): Biz | undefined => { const l = theBank(sim.city); return l ? sim.bizAt(l.id) : undefined; };
export const boxCount = (sim: Sim) => { const l = theBank(sim.city); return l ? strongboxes(strongroom(sim.city, l.id)!).length : 0; };
/** Bundles in one box. The bank grows with the city, and a small strongroom has fewer but fuller boxes. One box never holds more than a crate. */
export const inBox = (sim: Sim) => { const h = sim.state.x.heist, few = Math.min(1.6, 6 / Math.max(1, boxCount(sim))); return Math.min(ITEMS.loot.crate, Math.round(Math.min(HEIST.most, HEIST.box + sim.state.day * HEIST.grows) * few * (h.hired.includes('packer') ? HEIST.packed : 1))); };
export const isFull = (sim: Sim) => sim.now() >= sim.state.x.heist.full;
export const lootIn = (sim: Sim) => sim.state.trunk.reduce((n, c) => n + (c.item === 'loot' ? c.n : 0), 0) + sim.carrying('loot');

// ---------- before ----------
export function learn(sim: Sim, what: Intel): Result {
  const h = sim.state.x.heist; if (h.cased.includes(what)) return no('You already know that.');
  h.cased.push(what);
  return ok({ rounds: 'A guard firm checks the line when it goes quiet. Now you know how long they take.', alarm: 'The alarm cabinet is by the door in the electrical room. You know which wires matter.', vault: 'An old six-lever door and six-plate boxes. You know where to push.' }[what]);
}
/** Somebody who knows the banker well can tell you everything, for a favor. */
export const isInsider = (sim: Sim, p: Person) => { const b = bankBiz(sim); return !!b && (p.id === b.owner || p.links.some(l => l.id === b.owner && l.good)); };
export function askInsider(sim: Sim, p: Person): Result {
  const h = sim.state.x.heist; if (h.cased.length === INTEL.length) return no('You know all there is to know.');
  if (p.favors < 1) return no(`${p.first} doesn't owe you a favor.`);
  p.favors--; h.cased = [...INTEL];
  return ok(`${p.first} draws it on a napkin: the alarm, the rounds, the door.`);
}
export function buyDrill(sim: Sim, at: { x: number; y: number; z: number }): Result {
  const s = sim.state, cost = ITEMS.drill.price; if (s.dirty < cost) return no(`You need ${money(cost)}.`);
  s.dirty -= cost; sim.give({ item: 'drill', furn: null, n: 1 }, at); return ok('Heavy, loud and cash only. It fits in a trunk.');
}
export function buyJammer(sim: Sim): Result {
  const s = sim.state, cost = ITEMS.jammer.price; if (s.dirty < cost) return no(`You need ${money(cost)}.`);
  s.dirty -= cost; s.bag.jammer++; return ok('Keep it in your pocket. It goes off with the next alarm.');
}
/** Crew are paid up front, and only for the next job. */
export function hire(sim: Sim, who: Hand): Result {
  const s = sim.state, h = s.x.heist, cost = HEIST.hire[who];
  if (h.hired.includes(who)) return no('Already in.'); if (h.live) return no('Too late for that.');
  if (sim.crew().filter(p => !unfit(sim, p)).length <= h.hired.length) return no('You need another crew member for that.');
  if (s.dirty < cost) return no(`They want ${money(cost)} up front.`);
  s.dirty -= cost; h.hired.push(who); return ok(who === 'lookout' ? 'They will be on the corner, watching the avenue.' : 'They will bring bigger bags.');
}

// ---------- the job ----------
function begin(sim: Sim) { const h = sim.state.x.heist; if (!h.live) { h.live = true; h.drilled = []; h.haul = 0; h.stormed = false; } }
export function cutAlarm(sim: Sim) {
  const h = sim.state.x.heist; begin(sim); h.cut = true; h.line = HEIST.deadLine + (h.cased.includes('rounds') ? HEIST.rounds : 0);
  // By day somebody at the counter is quicker to notice.
  const b = bankBiz(sim); if (b && !sim.isClosed(b)) h.line = Math.round(h.line * HEIST.staffed);
}
/** The alarm goes. Returns false if it was ringing already. */
export function ring(sim: Sim): boolean {
  const s = sim.state, h = s.x.heist, l = theBank(sim.city); begin(sim); if (h.police !== null || h.stormed || !l) return false;
  h.line = null; h.police = HEIST.police + (h.hired.includes('lookout') ? HEIST.lookout : 0);
  if (s.bag.jammer > 0) { s.bag.jammer--; h.police += HEIST.jammer; sim.say('Your jammer is holding the call back', 'good'); }
  const here = sim.district(l.id); s.heat.forEach((_, d) => sim.crime(d, d === here ? HEIST.heat : HEIST.heatAll));
  return true;
}
export function openStrongroom(sim: Sim) { begin(sim); sim.state.x.heist.open = true; }
/** One box gives. Returns how many bundles were inside. */
export function emptyBox(sim: Sim, i: number): number {
  const h = sim.state.x.heist; if (h.drilled.includes(i) || !isFull(sim)) return 0;
  begin(sim); const n = inBox(sim); h.drilled.push(i); h.haul += n; return n;
}
/** Runs the clocks, in real seconds. Says what just happened. */
export function heistClock(sim: Sim, dt: number): 'police' | 'checked' | null {
  const h = sim.state.x.heist; if (!h.live) return null;
  if (h.police !== null && (h.police -= dt) <= 0) { h.police = null; h.stormed = true; h.manhunt = sim.now() + HEIST.manhunt; return 'police'; }
  if (h.line !== null && (h.line -= dt) <= 0) { h.line = null; return ring(sim) ? 'checked' : null; }
  return null;
}
/** The job is over: you got away, or it was taken off you. Nothing happened if no box was opened. */
export function endHeist(sim: Sim, away: boolean): string {
  const s = sim.state, h = s.x.heist, l = theBank(sim.city); if (!h.live || !l) return '';
  const took = h.haul, loud = h.stormed || h.police !== null, b = sim.bizAt(l.id)!;
  // Whatever is still lying in the bank stays there.
  let left = 0; s.crates = s.crates.filter(c => { const stay = c.item === 'loot' && onLot(l, c.x, c.z); if (stay) left += c.n; return !stay; });
  if (h.open || loud) { b.closedUntil = sim.now() + HEIST.shut; if (took) h.full = sim.now() + HEIST.refill * 24; }
  // The keenest of the crew are the ones who came along.
  if (took && away) for (const p of sim.crew().filter(q => !unfit(sim, q)).sort((p, q) => q.rel - p.rel).slice(0, h.hired.length)) train(sim, p, CREW.learn.job);
  Object.assign(h, idle());
  if (!took) return '';
  h.marked = sim.now() + HEIST.marked; sim.bump('heists'); if (!loud) sim.crime(sim.district(l.id), HEIST.heatQuiet);
  sim.report(loud ? 'Armed raid on City Savings Bank. Police are searching the whole city' : 'City Savings Bank opened this morning to an empty strongroom');
  evidence(sim, 'robbery', `The City Savings job, day ${s.day}`);
  return away ? `Clean away with ${money((took - left) * 100)}. The serial numbers are hot for three days.` : '';
}
/** Break the bands on the bundles in your hands. Money that is still being traced leads straight back to you. */
export function countOut(sim: Sim): Result {
  const s = sim.state, n = s.hand?.item === 'loot' ? s.hand.n : 0; if (!n) return no('Hold a crate of bank bundles first.');
  s.hand = null; s.dirty += n * ITEMS.loot.price; sim.bump('earned', n * ITEMS.loot.price);
  if (sim.now() < s.x.heist.marked) { evidence(sim, 'marked', 'Marked bills turned up in your cash', (n * ITEMS.loot.price) / 1000); return ok(`${money(n * ITEMS.loot.price)} in cash. Every one of those numbers is on a list.`); }
  return ok(`${money(n * ITEMS.loot.price)} in cash, and nobody is looking for it any more.`);
}

export const heist = {
  fresh: (): Heist => ({ cased: [], full: 0, marked: 0, manhunt: 0, ...idle() }),
  busted(sim) {
    const s = sim.state, loot = s.trunk.reduce((n, c) => n + (c.item === 'loot' ? c.n : 0), 0); s.trunk = s.trunk.filter(c => c.item !== 'loot'); endHeist(sim, false);
    return loot ? `They found ${money(loot * ITEMS.loot.price)} of the bank's money in your car.` : undefined;
  },
  downed(sim) { const s = sim.state; if (!s.x.heist.live) return; if (s.hand?.item === 'loot') s.hand = null; endHeist(sim, false); return 'Whatever you had not driven away is back in the bank.'; },
} satisfies Feature<Heist>;
