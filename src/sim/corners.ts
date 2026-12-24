import type { BizKind, DistrictKind } from '../world/city';
import { lotOf } from '../world/city';
import { clamp } from '../core/rng';
import { CREW, ambushed, arrest, away, cutOf, learn } from './crew';
import { BIZ, GLUT, ITEMS, type Item } from './data';
import { dealt } from './feds';
import type { Feature } from './features';
import { contraband } from './laws';
import { POLICE } from './options';
import { isRack } from './posts';
import { onRoad } from './routes';
import { onClock, within, type Hours } from './schedule';
import type { Biz, Person, Result, Sim } from './sim';
import { noteSold } from './tally';

/**
 * Corners: selling in the street on a corner the player holds. One of the player's runners stands there and sells one product
 * from the racks where they are posted. Each product has a crowd of its own, and over some days it changes the corner, which
 * helps or hurts the shops on it. What goods cost and where they come from is not decided here, only how they sell on a corner.
 * What it looks like is in src/game/corners.ts.
 */
export type Good = 'weed' | 'vapes' | 'chip';
export const GOODS: Good[] = ['weed', 'vapes', 'chip'];
export type Mood = 'relaxed' | 'trendy' | 'rough';
export interface GoodSpec {
  name: string; mood: Mood; crowd: string; /** Customers an hour on an ordinary corner. */ rate: number; /** The most an ordinary corner buys in a day. */ most: number; /** Against the usual price of the goods. */ price: number;
  /** When its crowd is out. */ peak: Hours; /** How well it suits each kind of district. */ fits: Record<DistrictKind, number>;
  /** Police attention, for each hour of selling. */ heat: number;
  /** What a corner that has turned all the way does to the takings of the shops that gain, or of every shop. */ shops: BizKind[] | 'all'; lift: number;
}
export const SELL: Record<Good, GoodSpec> = {
  weed: { name: 'Weed', mood: 'relaxed', crowd: 'Laid-back working people. Steady, at a low price', rate: 1.6, most: 12, price: 1.15, peak: [15, 23], fits: { rowhouse: 1.3, industrial: 1.2, projects: 1.1, oldtown: 1, downtown: 0.8, suburb: 0.7 }, heat: 0.9, shops: ['corner', 'diner', 'gas', 'liquor'], lift: 0.2 },
  vapes: { name: 'Vapes', mood: 'trendy', crowd: 'Hipsters and techies. They pay what the trend says', rate: 0.9, most: 7, price: 1.05, peak: [11, 21], fits: { oldtown: 1.35, downtown: 1.3, rowhouse: 0.8, suburb: 0.8, projects: 0.7, industrial: 0.5 }, heat: 0.7, shops: ['phones', 'records', 'streetwear', 'arcade', 'video'], lift: 0.25 },
  chip: { name: 'Brick', mood: 'rough', crowd: 'Rough outcasts and the poor. They come at night, and so do the police', rate: 2, most: 18, price: 1.6, peak: [20, 5], fits: { projects: 1.35, industrial: 1.3, rowhouse: 0.9, oldtown: 0.7, downtown: 0.6, suburb: 0.4 }, heat: 1.4, shops: 'all', lift: -0.4 },
};
export const CORNERS = {
  /** Customers in the hours its crowd is out, and in the others. */ busy: 1.3, slow: 0.7, /** More of them once the corner is known for it. */ known: 0.4,
  /** Points out of 100 a corner turns in a day of good trade, and how much of the most it buys makes one. */ turn: 14, trade: 0.7,
  /** Points that wear off in a day without it. Rough corners heal slowly, and a little faster with something softer. */ fade: 5, heal: 3, soft: 3,
  /** Points at which a corner counts as changed. */ shows: 25,
  /** How far fashion swings the price of vapes. */ swing: 0.28,
  /** Business prices on a corner that is all rough, and all trendy. */ cheap: -0.3, dear: 0.12,
  /** Out of how much heat police stop a seller every hour, and the most they lose. */ stop: 600, lose: 4,
  /** How far a sale in the street lowers the price in the district, against the same sale to a shop. */ push: 0.25,
  /** Days the estimate on the phone looks ahead. */ ahead: 7,
};
export const MOODS: Mood[] = ['relaxed', 'trendy', 'rough'];
export interface Sales { n: number; took: number }
export interface Pitch { good: Good; who: number; today: Sales; last: Sales; /** The day the player was told there is nothing left to sell. */ told: number }
export interface Corners { /** By corner. */ pitches: Record<number, Pitch>; /** How far each corner has turned each way, out of 100. Nothing is kept for an ordinary one. */ moods: Record<number, Record<Mood, number>>; /** How much of what it buys in a day each corner has had today, up to 1, whoever sold it and whatever it was. */ had: Record<number, number> }

const ok = (text: string): Result => ({ ok: true, text }), no = (text: string): Result => ({ ok: false, text });
const of = (sim: Sim): Corners => sim.state.x.corners, none = (): Sales => ({ n: 0, took: 0 });

// ---------- lookups ----------
const mans = (sim: Sim, q: Pitch) => sim.state.people[q.who]?.crew === 'runner';
/** Who sells what on a corner, if anybody does. */
export const pitchAt = (sim: Sim, corner: number): Pitch | undefined => { const q = of(sim).pitches[corner]; return q && mans(sim, q) && sim.control(corner) === 0 ? q : undefined; };
/** The corners that are being worked. */
export const worked = (sim: Sim) => Object.keys(of(sim).pitches).map(Number).filter(c => pitchAt(sim, c));
/** The corner somebody sells on, or -1. */
export const cornerOf = (sim: Sim, p: Person) => worked(sim).find(c => of(sim).pitches[c].who === p.id) ?? -1;
/** Corners the player holds, that have a street to stand in. */
export const held = (sim: Sim) => sim.city.corners.filter(c => c.adj.length && sim.control(c.id) === 0).map(c => c.id);
export const kindOf = (sim: Sim, corner: number) => sim.city.districts[sim.city.corners[corner].district].kind;
export const moodOf = (sim: Sim, corner: number, m: Mood) => of(sim).moods[corner]?.[m] ?? 0;
/** What a corner has become, once it shows. */
export const lookOf = (sim: Sim, corner: number): Mood | null => { const m = MOODS.reduce((a, b) => (moodOf(sim, corner, b) > moodOf(sim, corner, a) ? b : a)); return moodOf(sim, corner, m) >= CORNERS.shows ? m : null; };
/** Whether somebody is standing on their corner right now. */
export const onCorner = (sim: Sim, p: Person) => cornerOf(sim, p) >= 0 && onClock(sim, p) && !away(sim, p) && !onRoad(sim, p) && !sim.state.x.fronts.errands[p.id] && !sim.state.x.pests.errands[p.id];

// ---------- what it earns ----------
/** What vapes go for this day against the usual. Fashion comes round again in its own time, in every city. */
export function trend(sim: Sim, day = sim.state.day) { const a = (sim.state.seed % 97) / 97, b = (sim.state.seed % 61) / 61; return 1 + CORNERS.swing * (0.75 * Math.sin((day / 11 + a) * Math.PI * 2) + 0.25 * Math.sin((day / 4 + b) * Math.PI * 2)); }
export const trendWord = (sim: Sim) => { const n = trend(sim), up = trend(sim, sim.state.day + 1) > n; return `${n > 1.12 ? 'All the rage' : n < 0.88 ? 'Out of fashion' : 'Doing fine'}, and ${up ? 'rising' : 'cooling'}`; };
/** Customers an hour at a time of day, before luck. */
export function customers(sim: Sim, corner: number, good: Good, hour = sim.state.hour, heat = sim.state.heat[sim.city.corners[corner].district]) {
  const S = SELL[good];
  return S.rate * S.fits[kindOf(sim, corner)] * (within(hour, S.peak) ? CORNERS.busy : CORNERS.slow) * (1 + (CORNERS.known * moodOf(sim, corner, S.mood)) / 100) * (1 - heat / 160);
}
/** The most a corner buys of something in a day. */
export const mostOf = (sim: Sim, corner: number, good: Good) => SELL[good].most * SELL[good].fits[kindOf(sim, corner)] * (1 + (CORNERS.known * moodOf(sim, corner, SELL[good].mood)) / 100);
/** What it still wants today. */
export const wants = (sim: Sim, corner: number, good: Good) => Math.max(0, Math.round(mostOf(sim, corner, good) * (1 - (of(sim).had[corner] ?? 0))));
/** What one goes for there, before the seller's share. */
export const cornerPrice = (sim: Sim, corner: number, good: Good, item: Item = good) => ITEMS[item].price * SELL[good].price * (sim.state.market[sim.city.corners[corner].district][item] ?? 1) * (good === 'vapes' ? trend(sim) : 1) * sim.bend('price');
/**
 * About what a runner would bring in there on a day, with enough to sell, over the week to come. It counts what steady selling does
 * to the price and to police heat, the hours lost when police stop them, and the days lost when they are arrested.
 */
export function forecast(sim: Sim, corner: number, good: Good, p: Person): { sold: number; took: number; /** What police take, in goods. */ lost: number } {
  const S = SELL[good], s = sim.state, d = sim.city.corners[corner].district, law = POLICE[sim.options.police], hot = contraband(sim, good), work = sim.bend('work', p, p.post), wary = sim.bend('heat', p), each = cornerPrice(sim, corner, good) / (s.market[d][good] ?? 1), most = mostOf(sim, corner, good), usual = 0.75 + 0.3 * s.wealth[d];
  let market = s.market[d][good] ?? 1, heat = s.heat[d], sold = 0, took = 0, lost = 0;
  for (let day = 0; day < CORNERS.ahead; day++) {
    let left = most;
    for (let h = 0; h < 24; h++) {
      heat = Math.max(0, heat - 0.9 * law.cool); if (!onClock(sim, p, h)) continue;
      const n = Math.min(left, customers(sim, corner, good, h, heat) * work), out = Math.min(1, n), stop = hot ? out * Math.min(1, (heat / CORNERS.stop) * wary) : 0, sale = n * (1 - stop);
      left -= sale; sold += sale; took += sale * each * market; lost += stop * CORNERS.lose;
      market = Math.max(0.5, market - sale * ITEMS[good].price * GLUT * CORNERS.push); if (hot) heat = Math.min(100, heat + out * S.heat * wary * law.heat);
    }
    market += (usual - market) * 0.18;
  }
  // An arrest keeps them inside for more than a day.
  const free = 1 - Math.min(0.9, ((lost / CORNERS.lose / CORNERS.ahead) * CREW.arrest * CREW.term) / 24), a = CORNERS.ahead; return { sold: (sold * free) / a, took: (took * free * cutOf(sim, p)) / a, lost: (lost * free) / a };
}
/** What is on the racks for a seller, best first: dry weed goes to the weed crowd once there is nothing better. */
export function supply(sim: Sim, p: Person, good: Good): { item: Item; n: number } {
  const b = sim.bizAt(p.post), left = (k: Item) => (b ? Math.max(0, Math.floor(b.store[k] - (sim.keptBack(b.lot)[k] ?? 0))) : 0), n = left(good);
  return n < 1 && good === 'weed' && left('shake') > 0 ? { item: 'shake', n: left('shake') } : { item: good, n };
}

// ---------- what it does to the corner ----------
/** The share a shop's takings go up or down by, for the corner it stands on. */
export function swing(sim: Sim, corner: number, kind: BizKind) {
  const m = of(sim).moods[corner]; if (!m) return 0;
  return clamp(GOODS.reduce((n, g) => n + (SELL[g].shops === 'all' || SELL[g].shops.includes(kind) ? (SELL[g].lift * m[SELL[g].mood]) / 100 : 0), 0), -0.45, 0.45);
}
function turn(sim: Sim, corner: number) {
  const x = of(sim), q = x.pitches[corner], m = (x.moods[corner] ??= { relaxed: 0, trendy: 0, rough: 0 }), by = q && SELL[q.good].mood, trade = q ? Math.min(1, q.today.n / (SELL[q.good].most * CORNERS.trade)) : 0, soft = trade > 0 && by !== 'rough' ? CORNERS.soft * trade : 0, was = lookOf(sim, corner);
  for (const k of MOODS) m[k] = clamp(m[k] + (k === by && trade > 0 ? CORNERS.turn * trade : -(k === 'rough' ? CORNERS.heal + soft : CORNERS.fade)) - (k === 'rough' ? 0 : m.rough * 0.06), 0, 100);
  const now = lookOf(sim, corner), name = sim.city.corners[corner].name;
  if (now !== was) sim.say(now ? `${name} is getting ${now}` : `${name} is an ordinary corner again`, now === 'rough' ? 'bad' : 'info');
  if (MOODS.every(k => m[k] <= 0)) delete x.moods[corner];
}

// ---------- setting up ----------
/** Why somebody can't be put on a corner, or null. */
export function refuses(sim: Sim, p: Person): string | null {
  if (p.crew !== 'runner') return `${p.first} is not a runner`;
  if (onRoad(sim, p)) return `${p.first} is out driving. Stop the round first`;
  return sim.furnIn(p.post).some(isRack) ? null : `${p.first} needs a rack to sell from. Post them at a place of yours that has one`;
}
export function openCorner(sim: Sim, corner: number, p: Person, good: Good): Result {
  if (sim.control(corner) !== 0) return no('You don\'t hold that corner.');
  const why = refuses(sim, p); if (why) return no(`${why}.`);
  const x = of(sim), old = cornerOf(sim, p), had = x.pitches[corner], name = sim.city.corners[corner].name;
  if (old >= 0 && old !== corner) delete x.pitches[old];
  // What was sold there today still counts towards what the corner turns into, if it is more of the same.
  x.pitches[corner] = { good, who: p.id, today: had?.good === good ? had.today : none(), last: had?.good === good ? had.last : none(), told: -1 };
  const { n } = supply(sim, p, good); return ok(`${p.first} sells ${SELL[good].name.toLowerCase()} on ${name}.${n ? '' : ` There is none to sell on the racks at ${sim.lotName(p.post)} yet.`}`);
}
export function closeCorner(sim: Sim, corner: number): Result { const q = of(sim).pitches[corner]; if (!q) return no('Nobody sells there.'); delete of(sim).pitches[corner]; return ok(`${sim.state.people[q.who].first} is off the corner, and goes back to selling to shops.`); }

// ---------- time ----------
/** An hour of standing on the corner. */
function sell(sim: Sim, corner: number, q: Pitch, p: Person, from: Biz) {
  const s = sim.state, x = of(sim), S = SELL[q.good], d = sim.city.corners[corner].district, { item, n: left } = supply(sim, p, q.good), name = sim.city.corners[corner].name;
  if (!left) { if (q.told !== s.day) { q.told = s.day; sim.say(`${p.first} has no ${S.name.toLowerCase()} left to sell on ${name}. Fill the racks at ${sim.lotName(p.post)}`, 'bad'); } return; }
  const room = wants(sim, corner, q.good), n = Math.min(left, room, Math.floor(customers(sim, corner, q.good) * sim.bend('work', p, p.post) + sim.rng.next())); if (n < 1) return;
  if (ambushed(sim, p, corner)) { from.store[item] -= n; return; }
  if (contraband(sim, item) && sim.rng.chance((s.heat[d] / CORNERS.stop) * sim.bend('heat', p))) {
    const lost = Math.min(left, CORNERS.lose); from.store[item] -= lost; sim.say(`Police stopped ${p.first} on ${name} and took ${lost} ${ITEMS[item].name.toLowerCase()}`, 'bad'); if (sim.rng.chance(CREW.arrest)) arrest(sim, p); return;
  }
  const took = Math.round(n * cornerPrice(sim, corner, q.good, item) * cutOf(sim, p));
  from.store[item] -= n; x.had[corner] = Math.min(1, (x.had[corner] ?? 0) + n / mostOf(sim, corner, q.good)); sim.glut(d, item, n * CORNERS.push); s.dirty += took; q.today.n += n; q.today.took += took; noteSold(sim, from.lot, item, n, took); sim.bump('sales'); sim.bump('earned', took); sim.bump('cornerSales', n); learn(sim, p, CREW.learn.sale, 'sales');
  if (contraband(sim, item)) sim.crime(d, S.heat, p); dealt(sim, item, n);
}
/** Somebody who left, moved on to other work or lost the corner is not coming back to it. */
function clear(sim: Sim) {
  const x = of(sim);
  for (const k of Object.keys(x.pitches)) {
    const c = +k; if (pitchAt(sim, c)) continue;
    delete x.pitches[c]; const name = sim.city.corners[c].name;
    sim.say(sim.control(c) !== 0 ? `You lost ${name}, and nobody sells there for you any more` : `Nobody sells on ${name} for you any more`, sim.control(c) !== 0 ? 'bad' : 'info');
  }
}

export const corners = {
  fresh: (): Corners => ({ pitches: {}, moods: {}, had: {} }),
  shift(sim, p) {
    const c = cornerOf(sim, p); if (c < 0) return false;
    const from = sim.bizAt(p.post); if (from && onClock(sim, p)) sell(sim, c, of(sim).pitches[c], p, from); return true;
  },
  hour: clear,
  day(sim) {
    const x = of(sim), s = sim.state;
    for (const c of new Set([...Object.keys(x.pitches), ...Object.keys(x.moods)].map(Number))) turn(sim, c);
    for (const q of Object.values(x.pitches)) { q.last = q.today; q.today = none(); }
    x.had = {};
    // The player's own shops feel it in their income, see `bend`. Everybody else feels it in the till.
    if (Object.keys(x.moods).length) for (const b of s.biz) if (b.owner >= 0 && b.faction !== 0 && b.status !== 'shut') b.till = Math.min(3000, b.till + Math.round(BIZ[sim.kind(b)].income * swing(sim, sim.lot(b).corner, sim.kind(b))));
  },
  bend(sim, what, _p, lot): number {
    if (lot === undefined || lot < 0 || (what !== 'income' && what !== 'property')) return 1; const at = sim.city.lots[lotOf(lot)].corner, m = of(sim)?.moods[at]; if (!m) return 1;
    const b = sim.bizAt(lot); return what === 'income' ? (b ? 1 + swing(sim, at, sim.kind(b)) : 1) : 1 + (CORNERS.cheap * m.rough + CORNERS.dear * m.trendy) / 100;
  },
} satisfies Feature<Corners>;
