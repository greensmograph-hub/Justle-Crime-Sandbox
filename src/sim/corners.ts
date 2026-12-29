import { trade, weatherAt } from './weather';
import type { BizKind, DistrictKind } from '../world/city';
import { lotOf } from '../world/city';
import { clamp } from '../core/rng';
import { CREW, ambushed, arrest, away, cutOf, learn } from './crew';
import { BIZ, GLUT, ITEMS, TIERS, type Item, type Tier } from './data';
import { dealt } from './feds';
import { CORNER_WEED, heatOf, packOf } from './packaging';
import type { Feature } from './features';
import { checkPrincipleOffense } from './gangops';
import { contraband } from './laws';
import { POLICE } from './options';
import { isRack } from './posts';
import { dayOfRisk, gangOn, hourOfRisk, RISK, seen, skimmed, squeeze, sweep, sweepCost, wareOf, type Press, type Skim, type Sweep } from './pressure';
import { onRoad } from './routes';
import { onClock, within, type Hours } from './schedule';
import type { Biz, Person, Result, Sim } from './sim';
import { lure } from './sabotage';
import { sceneOf, stepScene, type Scene } from './scenes';
import { noteSold } from './tally';
import { eventCornerPriceMult, eventDistrictHeatMult } from './scenarioEvents';

/**
 * Corners: selling in the street on a corner the player holds. One of the player's runners stands there and sells one product
 * from the racks where they are posted. Each product has a crowd of its own, and over some days it changes the corner, which
 * helps or hurts the shops on it. What goods cost and where they come from is not decided here, only how they sell on a corner.
 * What can go wrong is in src/sim/pressure.ts, and what it looks like in src/game/corners.ts and src/render/corners.ts.
 */
export type Good = 'weed' | 'vapes' | 'chip' | 'hooch';
export const GOODS: Good[] = ['weed', 'vapes', 'chip', 'hooch'];
/** What gangs and crews pick from by habit. Moonshine is the player's to bring, so it changes nothing for them. */
export type Habit = Exclude<Good, 'hooch'>;
export const HABITS: Habit[] = ['weed', 'vapes', 'chip'];
export type Mood = 'relaxed' | 'trendy' | 'rough';
export interface GoodSpec {
  name: string; mood: Mood; crowd: string; /** Customers an hour on an ordinary corner. */ rate: number; /** The most an ordinary corner buys in a day. */ most: number; /** Against the usual price of the goods. */ price: number;
  /** When its crowd is out. */ peak: Hours; /** How well it suits each kind of district. */ fits: Record<DistrictKind, number>;
  /** Police attention, for each hour of selling. */ heat: number;
  /** What a corner that has turned all the way does to the takings of the shops that gain, or of every shop. */ shops: BizKind[] | 'all'; lift: number;
}
export const SELL: Record<Good, GoodSpec> = {
  weed: { name: 'Weed', mood: 'relaxed', crowd: 'Laid-back working people. Steady, at a low price', rate: 1.6, most: 12, price: 1.05, peak: [15, 23], fits: { rowhouse: 1.3, industrial: 1.2, projects: 1.1, oldtown: 1, downtown: 0.8, suburb: 0.7 }, heat: 0.9, shops: ['corner', 'diner', 'gas', 'liquor'], lift: 0.2 },
  vapes: { name: 'Vapes', mood: 'trendy', crowd: 'Hipsters and techies. They pay what the trend says', rate: 0.9, most: 7, price: 1.2, peak: [11, 21], fits: { oldtown: 1.35, downtown: 1.3, rowhouse: 0.8, suburb: 0.8, projects: 0.7, industrial: 0.5 }, heat: 0.7, shops: ['phones', 'records', 'streetwear', 'arcade', 'video'], lift: 0.25 },
  chip: { name: 'Brick', mood: 'rough', crowd: 'Rough outcasts and the poor. They come at night, and so do the police', rate: 2, most: 18, price: 1.72, peak: [20, 5], fits: { projects: 1.35, industrial: 1.3, rowhouse: 0.9, oldtown: 0.7, downtown: 0.6, suburb: 0.4 }, heat: 1.4, shops: 'all', lift: -0.4 },
  // It shares the relaxed mood with weed, whose row already says what that does for the shops.
  hooch: { name: 'Moonshine', mood: 'relaxed', crowd: 'Night shifts and porch drinkers. They take a bottle or two, late', rate: 1.2, most: 10, price: 1.05, peak: [17, 1], fits: { industrial: 1.35, projects: 1.2, rowhouse: 1.1, oldtown: 0.8, suburb: 0.7, downtown: 0.6 }, heat: 0.9, shops: [], lift: 0 },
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
  /** With two products each draws this much of its own crowd. The corner buys no more in a day than it would of one, and less with Brick beside something else, since the crowds keep each other away. */ both: 0.42, wary: 0.85,
};
/** How many of one crowd still come when the other is there too. Nobody trendy wants to wait next to the Brick crowd. */
const CLASH: Partial<Record<Good, Partial<Record<Good, number>>>> = { vapes: { chip: 0.55 }, weed: { chip: 0.8 } };
/**
 * What a seller can be told to charge, by the same three prices as at a shop counter. Who lives round the corner decides how many
 * buy at each: the share of the usual crowd where money is tight, and where there is plenty of it.
 */
export const ASK: Record<Exclude<Tier, 'standard'>, { poor: number; rich: number }> = { discount: { poor: 1.5, rich: 1.15 }, high: { poor: 0.5, rich: 0.85 } };
/** The district's wealth at which money counts as tight, and as plentiful. */
const MEANS = [0.75, 1.3] as const;
export const MOODS: Mood[] = ['relaxed', 'trendy', 'rough'];
export interface Sales { n: number; took: number; /** Money police have taken off the seller. */ gone?: number }
export interface Pitch {
  good: Good; who: number; today: Sales; last: Sales; /** The day the player was told there is nothing left to sell. */ told: number;
  /** Something else they sell beside it, and how many of today's sales were that. */ second?: Good; also?: number;
  /** The seller stays away until this hour, see pressure.ts. */ hide?: number; skim?: Skim; /** The day the takings were last checked. */ counted?: number;
}
export interface Corners { /** By corner. */ pitches: Record<number, Pitch>; /** How far each corner has turned each way, out of 100. Nothing is kept for an ordinary one. */ moods: Record<number, Record<Mood, number>>; /** How much of what it buys in a day each corner has had today, up to 1, whoever sold it and whatever it was. */ had: Record<number, number>;
  /** Guards on the lookout, by corner, and the place they belong to. */ looks: Record<number, { who: number; post: number }>; /** What the block round a corner looks like, see scenes.ts. */ scenes?: Record<number, Scene>; /** What to charge on a corner, where it is not the usual. */ asks?: Record<number, Tier>; /** Gangs selling on the player's corners. */ press: Record<number, Press>; /** The last time police swept a corner. */ raid: Sweep | null }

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
/** What is sold there, the main thing first. */
export const goodsOf = (q: Pitch): Good[] => (q.second && q.second !== q.good ? [q.good, q.second] : [q.good]);
/** What sells there, in words. */
export const waresOf = (q: Pitch) => goodsOf(q).map(k => SELL[k].name.toLowerCase()).join(' and ');
/** Keeping out of sight of the police for a while. */
export const hiding = (sim: Sim, q: Pitch) => (q.hide ?? 0) > sim.now();
/** Whether somebody is standing on their corner right now. */
export const onCorner = (sim: Sim, p: Person) => cornerOf(sim, p) >= 0 && onClock(sim, p) && !hiding(sim, of(sim).pitches[cornerOf(sim, p)]) && !away(sim, p) && !onRoad(sim, p) && !sim.state.x.fronts.errands[p.id] && !sim.state.x.pests.errands[p.id];

// ---------- what it earns ----------
/** What vapes go for this day against the usual. Fashion comes round again in its own time, in every city. */
export function trend(sim: Sim, day = sim.state.day) { const a = (sim.state.seed % 97) / 97, b = (sim.state.seed % 61) / 61; return 1 + CORNERS.swing * (0.75 * Math.sin((day / 11 + a) * Math.PI * 2) + 0.25 * Math.sin((day / 4 + b) * Math.PI * 2)); }
export const trendWord = (sim: Sim) => { const n = trend(sim), up = trend(sim, sim.state.day + 1) > n; return `${n > 1.12 ? 'All the rage' : n < 0.88 ? 'Out of fashion' : 'Doing fine'}, and ${up ? 'rising' : 'cooling'}`; };
/** How much of its crowd a product draws next to whatever else is sold there. */
export const shareOf = (goods: Good[], good: Good) => (goods.length < 2 ? 1 : CORNERS.both * goods.reduce((n, k) => n * (CLASH[good]?.[k] ?? 1), 1));
/** What is charged on a corner. */
export const askOf = (sim: Sim, corner: number): Tier => of(sim).asks?.[corner] ?? 'standard';
export function setAsk(sim: Sim, corner: number, t: Tier): Result {
  if (sim.control(corner) !== 0) return no('You don\'t hold that corner.');
  const asks = (of(sim).asks ??= {}); if (t === 'standard') delete asks[corner]; else asks[corner] = t;
  return ok(`${TIERS[t].label} on ${sim.city.corners[corner].name}.`);
}
/** How well off the people round a corner are, from 0 to 1. */
export const means = (sim: Sim, corner: number) => clamp((sim.state.wealth[sim.city.corners[corner].district] - MEANS[0]) / (MEANS[1] - MEANS[0]), 0, 1);
/** The share of the usual crowd that buys there at what is charged. */
export function crowdAt(sim: Sim, corner: number, t: Tier = askOf(sim, corner)) {
  if (t === 'standard') return 1;
  const a = ASK[t]; return a.poor + (a.rich - a.poor) * means(sim, corner);
}
/** Customers an hour at a time of day for something sold on its own, before luck. */
export function customers(sim: Sim, corner: number, good: Good, hour = sim.state.hour, heat = sim.state.heat[sim.city.corners[corner].district]) {
  const S = SELL[good];
  return S.rate * S.fits[kindOf(sim, corner)] * (within(hour, S.peak) ? CORNERS.busy : CORNERS.slow) * (1 + (CORNERS.known * moodOf(sim, corner, S.mood)) / 100) * (1 - heat / 160) * squeeze(sim, corner) * crowdAt(sim, corner) * lure(sim, corner, good) * trade(weatherAt(sim.state.seed, sim.state.day, hour));
}
/** The most a corner buys of something in a day. */
export const mostOf = (sim: Sim, corner: number, good: Good, goods: Good[] = of(sim).pitches[corner] ? goodsOf(of(sim).pitches[corner]) : [good]) => (goods.length > 1 && goods.includes('chip') ? CORNERS.wary : 1) * SELL[good].most * SELL[good].fits[kindOf(sim, corner)] * (1 + (CORNERS.known * moodOf(sim, corner, SELL[good].mood)) / 100) * squeeze(sim, corner) * crowdAt(sim, corner) * lure(sim, corner, good);
/** What it still wants today, if it is all the same. */
export const wants = (sim: Sim, corner: number, good: Good) => Math.max(0, Math.round(mostOf(sim, corner, good) * (1 - (of(sim).had[corner] ?? 0))));
/** What one goes for there, before the seller's share. */
export const cornerPrice = (sim: Sim, corner: number, good: Good, item: Item = good) => ITEMS[item].price * SELL[good].price * TIERS[askOf(sim, corner)].mult * (sim.state.market[sim.city.corners[corner].district][item] ?? 1) * (good === 'vapes' ? trend(sim) : 1) * sim.bend('price') * eventCornerPriceMult(sim, corner, item);
/**
 * About what a runner would bring in there on a day, with enough to sell, over the week to come. It counts what steady selling does
 * to the price and to police heat, the hours lost when police stop them, and the days lost when they are arrested.
 */
export function forecast(sim: Sim, corner: number, good: Good, p: Person, second?: Good): { sold: number; took: number; /** What police take, in goods. */ lost: number } {
  const goods: Good[] = second && second !== good ? [good, second] : [good], s = sim.state, d = sim.city.corners[corner].district, law = POLICE[sim.options.police], work = sim.bend('work', p, p.post), wary = sim.bend('heat', p), eyes = seen(sim, corner), usual = 0.75 + 0.3 * s.wealth[d];
  const line = goods.map(k => { const { item } = supply(sim, p, k), market = s.market[d][item] ?? 1; return { k, item, S: SELL[k], hot: contraband(sim, item), each: cornerPrice(sim, corner, k, item) / market, most: mostOf(sim, corner, k, goods), share: shareOf(goods, k) * (packOf(item)?.crowd ?? 1), heat: SELL[k].heat * heatOf(item), market }; });
  let heat = s.heat[d], sold = 0, took = 0, lost = 0, held = 0, caught = 0;
  // Trade makes the corner known for the product, which brings more custom as the week goes on.
  const start = moodOf(sim, corner, SELL[good].mood); let known = start;
  for (let day = 0; day < CORNERS.ahead; day++) {
    let left = 1; const lift = (1 + (CORNERS.known * known) / 100) / (1 + (CORNERS.known * start) / 100), had = sold;
    for (let h = 0; h < 24; h++) {
      heat = Math.max(0, heat - 0.9 * law.cool); if (!onClock(sim, p, h)) continue;
      const crowd = line.map(o => Math.min(left * o.most * lift, customers(sim, corner, o.k, h, heat) * lift * o.share * work)), out = Math.min(1, crowd.reduce((a, n) => a + n, 0)), hot = line.some(o => o.hot), risk = hot ? out * Math.min(1, (heat / CORNERS.stop) * wary * eyes * Math.max(...line.map(o => heatOf(o.item)))) : 0, raid = hot ? sweepCost(sim, corner, heat, 1) : { odds: 0, lost: 0, held: 0, caught: 0 };
      lost += risk * CORNERS.lose + raid.lost; held += risk * CREW.arrest + raid.held; caught += raid.caught;
      line.forEach((o, i) => {
        const sale = Math.min(left * o.most * lift, crowd[i]) * (1 - risk) * (1 - Math.min(1, raid.odds * RISK.hide)); left -= sale / (o.most * lift); sold += sale; took += sale * o.each * o.market;
        o.market = Math.max(0.5, o.market - sale * ITEMS[o.item].price * GLUT * CORNERS.push); if (o.hot) heat = Math.min(100, heat + Math.min(1, crowd[i]) * o.heat * wary * law.heat);
      });
    }
    for (const o of line) o.market += (usual - o.market) * 0.18;
    known = Math.min(100, known + CORNERS.turn * Math.min(1, (sold - had) / (SELL[good].most * CORNERS.trade)));
  }
  // An arrest keeps them inside for more than a day.
  const free = 1 - Math.min(0.9, ((held / CORNERS.ahead) * CREW.term) / 24), a = CORNERS.ahead; return { sold: (sold * free) / a, took: (took * free * cutOf(sim, p) * (1 - Math.min(0.9, caught / a / 4))) / a, lost: (lost * free) / a };
}
/** What is on the racks for a seller. The weed crowd gets bags first, then jars and edibles, and loose or dry weed only when there is nothing else. */
export function supply(sim: Sim, p: Person, good: Good): { item: Item; n: number } {
  const b = sim.bizAt(p.post), left = (k: Item) => (b ? Math.max(0, Math.floor(b.store[k] - (sim.keptBack(b.lot)[k] ?? 0))) : 0);
  const item: Item = good === 'weed' ? CORNER_WEED.find(k => left(k) > 0) ?? 'baggies' : good === 'hooch' && !left('hooch') && left('rotgut') ? 'rotgut' : good;
  return { item, n: left(item) };
}

// ---------- what it does to the corner ----------
/** The share a shop's takings go up or down by, for the corner it stands on. */
export function swing(sim: Sim, corner: number, kind: BizKind) {
  const m = of(sim).moods[corner]; if (!m) return 0;
  return clamp(GOODS.reduce((n, g) => n + (SELL[g].shops === 'all' || SELL[g].shops.includes(kind) ? (SELL[g].lift * m[SELL[g].mood]) / 100 : 0), 0), -0.45, 0.45);
}
function turn(sim: Sim, corner: number, gang: ReturnType<typeof gangOn>) {
  const x = of(sim), q = x.pitches[corner], before = sceneOf(sim, corner), m = (x.moods[corner] ??= { relaxed: 0, trendy: 0, rough: 0 }), was = lookOf(sim, corner), up: Partial<Record<Mood, number>> = {}, today: Partial<Record<Good, number>> = {}; let soft = 0;
  if (q) for (const k of goodsOf(q)) today[k] = k === q.good ? q.today.n - (q.also ?? 0) : q.also ?? 0;
  if (q) for (const k of goodsOf(q)) { const n = k === q.good ? q.today.n - (q.also ?? 0) : q.also ?? 0, trade = Math.min(1, n / (SELL[k].most * CORNERS.trade)); if (trade <= 0) continue; up[SELL[k].mood] = CORNERS.turn * trade; if (SELL[k].mood !== 'rough') soft += CORNERS.soft * trade; }
  // A gang's own corner only turns so far.
  const theirs = gang ? SELL[wareOf(sim, gang)].mood : null; if (theirs) up[theirs] = Math.max(0, Math.min(RISK.turns, RISK.theirs - m[theirs]));
  for (const k of MOODS) m[k] = clamp(m[k] + (up[k] ?? -(k === 'rough' ? CORNERS.heal + soft : CORNERS.fade)) - (k === 'rough' || k === theirs ? 0 : m.rough * 0.06), 0, 100);
  stepScene(sim, corner, before, today, m);
  const now = lookOf(sim, corner), name = sim.city.corners[corner].name;
  // What a gang does to a corner is only news to somebody who has a place there.
  if (now !== was && (!gang || sim.owned().some(b => sim.lot(b).corner === corner))) sim.say(now ? `${name} is getting ${now}` : `${name} is an ordinary corner again`, now === 'rough' ? 'bad' : 'info');
  if (MOODS.every(k => m[k] <= 0)) delete x.moods[corner];
}

// ---------- setting up ----------
/** Why somebody can't be put on a corner, or null. */
export function refuses(sim: Sim, p: Person): string | null {
  if (p.crew !== 'runner') return `${p.first} is not a runner`;
  if (onRoad(sim, p)) return `${p.first} is out driving. Stop the round first`;
  return sim.furnIn(p.post).some(isRack) ? null : `${p.first} needs a rack to sell from. Post them at a place of yours that has one`;
}
export function openCorner(sim: Sim, corner: number, p: Person, good: Good, second?: Good): Result {
  if (second === good) second = undefined;
  if (sim.control(corner) !== 0) return no('You don\'t hold that corner.');
  const why = refuses(sim, p); if (why) return no(`${why}.`);
  const x = of(sim), old = cornerOf(sim, p), had = x.pitches[corner], name = sim.city.corners[corner].name, before = old >= 0 ? x.pitches[old] : undefined;
  if (old >= 0 && old !== corner) delete x.pitches[old];
  // What was sold there today still counts towards what the corner turns into, if it is more of the same. What the seller has been up to goes with them.
  const more = had?.good === good, q: Pitch = { good, who: p.id, today: more ? had.today : none(), last: more ? had.last : none(), told: -1 };
  if (second) q.second = second; if (more && had.also && had.second === second) q.also = had.also; if (before?.skim) q.skim = before.skim; if (before?.counted) q.counted = before.counted; if (before?.hide) q.hide = before.hide;
  x.pitches[corner] = q; const out = goodsOf(q).filter(k => !supply(sim, p, k).n).map(k => SELL[k].name.toLowerCase());
  return ok(`${p.first} sells ${waresOf(q)} on ${name}.${out.length ? ` There is no ${out.join(' or ')} on the racks at ${sim.lotName(p.post)} yet.` : ''}`);
}
export function closeCorner(sim: Sim, corner: number): Result { const q = of(sim).pitches[corner]; if (!q) return no('Nobody sells there.'); delete of(sim).pitches[corner]; return ok(`${sim.state.people[q.who].first} is off the corner, and goes back to selling to shops.`); }

// ---------- time ----------
/** An hour of standing on the corner. */
function sell(sim: Sim, corner: number, q: Pitch, p: Person, from: Biz) {
  const s = sim.state, x = of(sim), goods = goodsOf(q), d = sim.city.corners[corner].district, name = sim.city.corners[corner].name, stock = goods.map(k => ({ k, ...supply(sim, p, k) })).filter(o => o.n > 0);
  if (!stock.length) { if (q.told !== s.day) { q.told = s.day; sim.say(`${p.first} has no ${goods.map(k => SELL[k].name.toLowerCase()).join(' or ')} left to sell on ${name}. Fill the racks at ${sim.lotName(p.post)}`, 'bad'); } return; }
  if (sweep(sim, corner, q, p, from, stock)) return;
  let first = true;
  for (const { k, item, n: left } of stock) {
    const S = SELL[k], n = Math.min(left, wants(sim, corner, k), Math.floor(customers(sim, corner, k) * shareOf(goods, k) * (packOf(item)?.crowd ?? 1) * sim.bend('work', p, p.post) + sim.rng.next())); if (n < 1) continue;
    if (first && ambushed(sim, p, corner)) { from.store[item] -= n; return; }
    if (first && contraband(sim, item) && sim.rng.chance((s.heat[d] / CORNERS.stop) * sim.bend('heat', p) * eventDistrictHeatMult(sim, d) * seen(sim, corner) * heatOf(item))) {
      const lost = Math.min(left, CORNERS.lose); from.store[item] -= lost; sim.say(`Police stopped ${p.first} on ${name} and took ${lost} ${ITEMS[item].name.toLowerCase()}`, 'bad'); if (sim.rng.chance(CREW.arrest)) arrest(sim, p); return;
    }
    first = false; const share = Math.round(n * cornerPrice(sim, corner, k, item) * cutOf(sim, p)), took = share - skimmed(sim, q, share);
    from.store[item] -= n; x.had[corner] = Math.min(1, (x.had[corner] ?? 0) + n / mostOf(sim, corner, k)); sim.glut(d, item, n * CORNERS.push); s.dirty += took; q.today.n += n; if (k !== q.good) q.also = (q.also ?? 0) + n; q.today.took += took;
    noteSold(sim, from.lot, item, n, took); sim.bump('sales'); sim.bump('earned', took); sim.bump('cornerSales', n); sim.bump('cornerCash', took); learn(sim, p, CREW.learn.sale, 'sales');
    if (contraband(sim, item)) sim.crime(d, S.heat * heatOf(item), p); dealt(sim, item, n);
    if (item === 'brick' || item === 'chip' || item === 'sparkle') checkPrincipleOffense(sim, d, corner, 'hard_drug');
  }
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
  fresh: (): Corners => ({ pitches: {}, moods: {}, had: {}, looks: {}, press: {}, raid: null }),
  shift(sim, p) {
    const c = cornerOf(sim, p); if (c < 0) return false;
    const from = sim.bizAt(p.post); const q = of(sim).pitches[c]; if (from && onClock(sim, p) && !hiding(sim, q)) sell(sim, c, q, p, from); return true;
  },
  hour(sim) { clear(sim); hourOfRisk(sim); },
  /** A gang on the player's corner earns respect there. A city still being made has no corners being worked. */
  turf(sim, target) { for (const [c, q] of Object.entries(sim.state.x?.corners?.press ?? {})) target[+c][q.gang] += RISK.turf; },
  day(sim) {
    const x = of(sim), s = sim.state;
    const gangs = new Map(sim.city.corners.filter(c => c.adj.length).map(c => [c.id, gangOn(sim, c.id)] as const).filter(([, g]) => g));
    for (const c of new Set([...[...Object.keys(x.pitches), ...Object.keys(x.moods), ...Object.keys(x.scenes ?? {})].map(Number), ...gangs.keys()])) turn(sim, c, gangs.get(c) ?? 0);
    dayOfRisk(sim);
    for (const q of Object.values(x.pitches)) { q.last = q.today; q.today = none(); delete q.also; }
    x.had = {};
    // The player's own shops feel it in their income, see `bend`. Everybody else feels it in the till.
    if (Object.keys(x.moods).length) for (const b of s.biz) if (b.owner >= 0 && b.faction !== 0 && b.status !== 'shut') b.till = Math.min(3000, b.till + Math.round(BIZ[sim.kind(b)].income * swing(sim, sim.lot(b).corner, sim.kind(b))));
  },
  bend(sim, what, _p, lot): number {
    if (lot === undefined || lot < 0 || (what !== 'income' && what !== 'property')) return 1; const at = sim.city.lots[lotOf(lot)].corner, m = of(sim)?.moods[at]; if (!m) return 1;
    const b = sim.bizAt(lot); return what === 'income' ? (b ? 1 + swing(sim, at, sim.kind(b)) : 1) : 1 + (CORNERS.cheap * m.rough + CORNERS.dear * m.trendy) / 100;
  },
} satisfies Feature<Corners>;
