import { POLICING, policed } from '../world/precinct';
import { maskBonus } from './needs';
import { money } from '../core/money';
import { Rng } from '../core/rng';
import { onLot, type City, type Lot } from '../world/city';
import { boxLimit, strongboxes, strongroom } from '../world/interior';
import { CASH, HEIST, ITEMS } from './data';
import { pocketRoom } from './cash';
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
  /** The bank this job is at, by lot. */ at: number | null; /** Cash taken from drawers this job. */ loose: number; /** Gold bars put out this job. */ bars: number; /** How many of them are still on the tray. */ tray: number;
  /** Check cashers' safes that have been cracked, by lot: until when each stands open, and what is in it. */ safes: Record<number, { until: number; cash: number }>;
  /** When each branch is full again, when each strongroom's gold is back, what has been taken from drawers and safes, and until when a beaten guard is away. All by lot. */
  branches: Record<number, number>; goldGone: Record<number, number>; drawers: Record<number, Record<number, number>>; guardGone: Record<number, number>;
  /** The hour the strongroom is full again, and the hours until which the money is traced and the police search harder. */ full: number; marked: number; manhunt: number;
}
const idle = () => ({ hired: [] as Hand[], live: false, cut: false, open: false, police: null as number | null, line: null as number | null, stormed: false, drilled: [] as number[], haul: 0, at: null as number | null, loose: 0, bars: 0, tray: 0 });
const ok = (text: string): Result => ({ ok: true, text }), no = (text: string): Result => ({ ok: false, text });

const banks = new WeakMap<City, Lot[]>();
/** Every bank with a strongroom under it, the main one first. Every city has that one. */
export function banksOf(city: City): Lot[] {
  let l = banks.get(city); if (!l) banks.set(city, l = city.lots.filter(q => q.biz === 'bank' && strongroom(city, q.id)).sort((a, b) => +!!a.branch - +!!b.branch));
  return l;
}
export const theBank = (city: City): Lot | null => banksOf(city)[0] ?? null;
/** The bank of the job under way, or the main one. */
export const jobBank = (sim: Sim): Lot | null => { const at = sim.state.x.heist.at; return at === null ? theBank(sim.city) : sim.city.lots[at]; };
export const bankBiz = (sim: Sim, l = theBank(sim.city)): Biz | undefined => (l ? sim.bizAt(l.id) : undefined);
export const boxesOf = (sim: Sim, l: Lot) => strongboxes(strongroom(sim.city, l.id)!, boxLimit(l));
export const boxCount = (sim: Sim, l = jobBank(sim)) => (l ? boxesOf(sim, l).length : 0);
/** Bundles in one box. The banks grow with the city. The main bank's small strongrooms have fewer but fuller boxes, and a branch just holds less. */
export function inBox(sim: Sim, l = jobBank(sim)) {
  const h = sim.state.x.heist, base = Math.min(HEIST.most, HEIST.box + sim.state.day * HEIST.grows);
  const size = l?.branch ? HEIST.branch + HEIST.branchStep * (l.wealth ?? 0) : Math.min(1.6, 6 / Math.max(1, boxCount(sim, l)));
  return Math.min(ITEMS.loot.crate, Math.round(base * size * (h.hired.includes('packer') ? HEIST.packed : 1)));
}
export const fullAt = (sim: Sim, l = jobBank(sim)) => { const h = sim.state.x.heist; return l?.branch ? h.branches[l.id] ?? 0 : h.full; };
export const isFull = (sim: Sim, l = jobBank(sim)) => sim.now() >= fullAt(sim, l);
export const lootIn = (sim: Sim) => sim.state.trunk.reduce((n, c) => n + (c.item === 'loot' ? c.n : 0), 0) + sim.carrying('loot');
const roll = (sim: Sim, l: Lot, salt: number) => new Rng((sim.state.seed ^ Math.imul(l.id + 1, 0x2c1b3c6d) ^ Math.imul(Math.floor(salt) + 7, 0x85ebca6b)) >>> 0);
/** Gold bars waiting in a strongroom. Only banks with money behind them ever have any. */
export function goldIn(sim: Sim, l: Lot): number {
  const h = sim.state.x.heist, w = l.wealth ?? 1; if (!isFull(sim, l) || sim.now() < (h.goldGone[l.id] ?? 0)) return 0;
  const r = roll(sim, l, fullAt(sim, l) + (h.goldGone[l.id] ?? 0)); r.next();
  return r.chance(HEIST.gold[l.branch ? 'branch' : 'main'][w]) ? r.int(1, 1 + w) : 0;
}
/** Whether a bank has an armed guard on the floor this week. */
export function hasGuard(sim: Sim, l: Lot): boolean {
  if (l.biz !== 'bank' || sim.now() < (sim.state.x.heist.guardGone[l.id] ?? 0)) return false;
  const r = roll(sim, l, sim.state.day / 7); r.next(); return r.chance(HEIST.guard[l.branch ? 'branch' : 'main'][l.wealth ?? 1]);
}
export const guardDown = (sim: Sim, l: Lot) => { sim.state.x.heist.guardGone[l.id] = sim.now() + HEIST.guard.back; };

// ---------- drawers and safes ----------
/** Teller drawers are numbered from 0, the small cashboxes downstairs from 10, and a check casher's safe is 20. */
export const CASHBOX = 10, SAFE = 20;
const restock = (id: number) => (id >= SAFE ? 72 : id >= CASHBOX ? HEIST.refill * 24 : 24);
export const drawerFull = (sim: Sim, l: Lot, id: number) => sim.now() >= (sim.state.x.heist.drawers[l.id]?.[id] ?? 0);
/** How many of the small drawers downstairs have anything in them. */
export const cashboxCount = (sim: Sim, l: Lot) => roll(sim, l, 3).int(2, 3 + (l.wealth ?? 1));
/** Empties a drawer or safe and says what was in it. Nothing is paid out here. */
export function emptyDrawer(sim: Sim, l: Lot, id: number): { cash: number; keepsake: 'ring' | 'watch' | 'necklace' | null } | null {
  if (!drawerFull(sim, l, id)) return null;
  const h = sim.state.x.heist, w = l.wealth ?? 1, r = roll(sim, l, sim.state.day * 31 + id); r.next();
  const [lo, hi] = id >= SAFE ? HEIST.safe : id >= CASHBOX ? HEIST.cashbox : HEIST.till, cash = Math.round(r.int(lo, hi) * (1 + w * 0.5));
  const keepsake = id >= CASHBOX && id < SAFE && r.chance(HEIST.keepsake) ? r.pick(['ring', 'watch', 'necklace'] as const) : null;
  (h.drawers[l.id] ??= {})[id] = sim.now() + restock(id);
  return { cash, keepsake };
}

/** One bar off the tray and into your arms. */
export function takeBar(sim: Sim): Result {
  const s = sim.state, h = s.x.heist, held = s.hand?.item === 'bars' ? s.hand.n : 0;
  if (h.tray < 1) return no('The tray is bare.'); if (s.hand && s.hand.item !== 'bars') return no('Your hands are full.'); if (held >= ITEMS.bars.crate) return no('You can\'t carry more than that.');
  h.tray--; s.hand = { item: 'bars', furn: null, n: held + 1 }; return ok(`${held + 1} gold ${held ? 'bars' : 'bar'} in your arms.`);
}

// ---------- a check casher's safe ----------
/** The safe, while it stands cracked. When it is locked again, whatever was left in it is theirs. */
export const openSafeOf = (sim: Sim, l: Lot) => { const q = sim.state.x.heist.safes[l.id]; return q && sim.now() < q.until ? q : null; };
/** The door comes open. False if there was nothing to open it for. */
export function crackSafe(sim: Sim, l: Lot): boolean {
  if (openSafeOf(sim, l)) return false;
  const got = emptyDrawer(sim, l, SAFE); if (!got) return false;
  sim.state.x.heist.safes[l.id] = { until: sim.now() + HEIST.ajar, cash: got.cash }; sim.crime(sim.district(l.id), 8); sim.bump('tills'); return true;
}
/** Takes money out: into your pockets if it all fits, and into a duffel if not. */
export function takeFromSafe(sim: Sim, l: Lot, want: number): Result {
  const s = sim.state, q = openSafeOf(sim, l); if (!q) return no('The safe is shut.');
  const n = Math.floor(Math.min(want, q.cash)); if (n < 1) return no('Nothing left in it.');
  if (!s.hand && n <= pocketRoom(sim)) { s.dirty += n; q.cash -= n; sim.bump('earned', n); return ok(`${money(n)} into your pockets.`); }
  if (s.hand && s.hand.item !== 'cash') return no('Your hands are full, and your pockets won\'t take that much.');
  const a = Math.min(n, CASH.bag - (s.hand?.n ?? 0)); if (a < 1) return no('That duffel is full.');
  s.hand = { item: 'cash', furn: null, n: (s.hand?.n ?? 0) + a }; q.cash -= a; sim.bump('earned', a); return ok(`${money(a)} into the duffel in your hands.`);
}
/** Puts money back: the duffel in your hands, or some of what is in your pockets. */
export function putInSafe(sim: Sim, l: Lot, want: number): Result {
  const s = sim.state, q = openSafeOf(sim, l), h = s.hand?.item === 'cash' ? s.hand : null; if (!q) return no('The safe is shut.');
  const n = Math.floor(Math.min(want, h ? h.n : s.dirty)); if (n < 1) return no('You have no cash to put in.');
  if (h) { h.n -= n; if (!h.n) s.hand = null; } else s.dirty -= n;
  q.cash += n; return ok(`${money(n)} into the safe.`);
}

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
/** Starts a job at a bank. Walking out of one job into another ends the first. */
export function begin(sim: Sim, l = jobBank(sim)) {
  const h = sim.state.x.heist; if (h.live && l && h.at !== null && h.at !== l.id) endHeist(sim, false);
  if (!h.live && l) { Object.assign(h, idle(), { hired: h.hired, live: true, at: l.id }); }
}
export function cutAlarm(sim: Sim, l = jobBank(sim)) {
  const h = sim.state.x.heist; begin(sim, l); h.cut = true; h.line = HEIST.deadLine + (h.cased.includes('rounds') ? HEIST.rounds : 0);
  // By day somebody at the counter is quicker to notice.
  const b = bankBiz(sim, jobBank(sim)); if (b && !sim.isClosed(b)) h.line = Math.round(h.line * HEIST.staffed);
}
/** The alarm goes. Returns false if it was ringing already. */
export function ring(sim: Sim, at = jobBank(sim)): boolean {
  begin(sim, at); const s = sim.state, h = s.x.heist, l = jobBank(sim); if (h.police !== null || h.stormed || !l) return false;
  const mb = maskBonus(sim);
  h.line = null; h.police = Math.round(HEIST.police * (policed(sim.city, sim.district(l.id)) ? POLICING.response : 1) * mb.delay) + (h.hired.includes('lookout') ? HEIST.lookout : 0);
  if (s.bag.jammer > 0) { s.bag.jammer--; h.police += HEIST.jammer; sim.say('Your jammer is holding the call back', 'good'); }
  const here = sim.district(l.id); s.heat.forEach((_, d) => sim.crime(d, d === here ? HEIST.heat : HEIST.heatAll));
  return true;
}
export function openStrongroom(sim: Sim, l = jobBank(sim)) { begin(sim, l); sim.state.x.heist.open = true; }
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
/** The job is over: you got away, or it was taken off you. Nothing happened if nothing was taken. */
export function endHeist(sim: Sim, away: boolean): string {
  const s = sim.state, h = s.x.heist, l = jobBank(sim); if (!h.live || !l) return '';
  const loud = h.stormed || h.police !== null, b = sim.bizAt(l.id)!;
  // Whatever is still lying in the bank stays there.
  let left = 0, bars = 0; s.crates = s.crates.filter(c => { const stay = (c.item === 'loot' || c.item === 'bars') && onLot(l, c.x, c.z); if (stay) { if (c.item === 'loot') left += c.n; else bars += c.n; } return !stay; });
  const gold = Math.max(0, h.bars - bars - h.tray), boxes = h.haul, loose = h.loose, open = h.open, took = boxes || gold || loose;
  if (open || loud) {
    b.closedUntil = sim.now() + HEIST.shut;
    if (boxes) { const full = sim.now() + HEIST.refill * 24; if (l.branch) h.branches[l.id] = full; else h.full = full; }
  }
  if (gold) h.goldGone[l.id] = sim.now() + HEIST.refill * 24;
  // The keenest of the crew are the ones who came along.
  if (took && away) for (const p of sim.crew().filter(q => !unfit(sim, q)).sort((p, q) => q.rel - p.rel).slice(0, h.hired.length)) train(sim, p, CREW.learn.job);
  Object.assign(h, idle());
  if (!took) return '';
  if (boxes) h.marked = sim.now() + HEIST.marked;
  sim.bump('heists'); if (!loud) sim.crime(sim.district(l.id), HEIST.heatQuiet);
  const name = l.name;
  sim.report(loud ? `Armed raid on ${name}. Police are searching the whole city` : open ? `${name} opened this morning to an empty strongroom` : `Money is missing from the drawers at ${name}`);
  if (boxes || gold) evidence(sim, 'robbery', `The ${name} job, day ${s.day}`);
  if (!away) return '';
  const total = (boxes - left) * ITEMS.loot.price + loose;
  return `Clean away with ${money(total)}${gold ? ` and ${gold} gold ${gold === 1 ? 'bar' : 'bars'}` : ''}.${boxes ? ' The serial numbers are hot for three days.' : ''}`;
}
/** What a gold bar fetches: full price over a jeweller's counter, less at a pawn shop. */
export const barPrice = (kind: string) => Math.round(ITEMS.bars.price * (kind === 'jewelry' ? 1 : 0.75));
export function sellBars(sim: Sim, kind: string): Result {
  const s = sim.state, n = s.hand?.item === 'bars' ? s.hand.n : 0; if (!n) return no('Hold the gold first.');
  const pay = n * barPrice(kind); s.hand = null; s.dirty += pay; sim.bump('earned', pay); return ok(`${money(pay)} for ${n} gold ${n === 1 ? 'bar' : 'bars'}. Nobody wrote anything down.`);
}
/** Break the bands on the bundles in your hands. Money that is still being traced leads straight back to you. */
export function countOut(sim: Sim): Result {
  const s = sim.state, n = s.hand?.item === 'loot' ? s.hand.n : 0; if (!n) return no('Hold a crate of bank bundles first.');
  s.hand = null; s.dirty += n * ITEMS.loot.price; sim.bump('earned', n * ITEMS.loot.price);
  if (sim.now() < s.x.heist.marked) { evidence(sim, 'marked', 'Marked bills turned up in your cash', (n * ITEMS.loot.price) / 1000); return ok(`${money(n * ITEMS.loot.price)} in cash. Every one of those numbers is on a list.`); }
  return ok(`${money(n * ITEMS.loot.price)} in cash, and nobody is looking for it any more.`);
}

export const heist = {
  fresh: (): Heist => ({ cased: [], full: 0, marked: 0, manhunt: 0, branches: {}, goldGone: {}, drawers: {}, guardGone: {}, safes: {}, ...idle() }),
  busted(sim) {
    const s = sim.state, loot = s.trunk.reduce((n, c) => n + (c.item === 'loot' ? c.n : 0), 0), gold = s.trunk.reduce((n, c) => n + (c.item === 'bars' ? c.n : 0), 0); s.trunk = s.trunk.filter(c => c.item !== 'loot' && c.item !== 'bars'); endHeist(sim, false);
    return loot || gold ? `They found ${[loot && `${money(loot * ITEMS.loot.price)} of the bank's money`, gold && `${gold} gold bars`].filter(Boolean).join(' and ')} in your car.` : undefined;
  },
  downed(sim) { const s = sim.state; if (!s.x.heist.live) return; if (s.hand?.item === 'loot' || s.hand?.item === 'bars') s.hand = null; endHeist(sim, false); return 'Whatever you had not driven away is back in the bank.'; },
} satisfies Feature<Heist>;
