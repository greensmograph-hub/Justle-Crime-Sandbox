import { seatOf } from './rise';
import { helpedRival } from './turning';
import { money } from '../core/money';
import { Rng, clamp, dist2 } from '../core/rng';
import { lotOf, lotPoint } from '../world/city';
import { GANGS, ITEMS, ITEM_KEYS, RIVALS, type Gang, type Item } from './data';
import { dealt } from './feds';
import type { Feature } from './features';
import { yardBy } from './handoff';
import { atPeace, bossOf, breakDeals, dealWith, fighting, low, outfitOf, person, posts, seal, shopsOf, terms, the, wordName, type Deal, type Outfit, type Temper } from './rivals';
import type { Biz, Result, Sim } from './sim';
import { OWN, noteSold } from './tally';

/**
 * What two sides trade at a sit-down. Each puts things on the table, a deal among them, and the boss weighs one side against
 * the other. How even it has to be depends on how the two stand: a friend lets things go, somebody angry wants more than it is
 * worth, and a gang that is losing a war pays to end it.
 *
 * Goods don't change hands across the table, or at anybody's front door. What the player is owed is left behind a building near
 * the gang's shops to be collected, and what the player promised is theirs to get there in time, see handoff.ts. How long the gang waits past that depends on how the two stand.
 */
export interface Stake { cash: number; goods: Partial<Record<Item, number>>; /** Shops that change hands. */ shops: number[]; /** Gangs whose safehouse is given away. */ tips: Gang[]; /** Cash every day, for a while. */ cut: number }
export interface Offer { deals: { kind: Deal; against: Gang | 0 }[]; give: Stake; take: Stake }
export interface Barter {
  /** What is on the table, for the sit-down that began at `at`, and how many more bad offers the boss puts up with. */ table: { gang: Gang; at: number; patience: number; offer: Offer; /** What the boss last said. */ said: string } | null;
  /** The last sit-down the boss got up from, by when it began, and whether there was a deal. */ closed?: { at: number; deal: boolean };
  /** Cash paid every morning until a given hour. Below zero they pay the player. */ dues: { gang: Gang; n: number; until: number }[];
  /** Safehouses given away, as "who told-whose". */ told: string[];
  /** Goods the player promised and has not brought yet. */ owed: Owed[];
}
export interface Owed { gang: Gang; goods: Partial<Record<Item, number>>; /** The building it is handed over behind. */ lot: number; /** When they expect it, and when they stop waiting. */ due: number; by: number; warned: boolean; /** What it was all worth to them. */ worth: number }
export const BARTER = {
  /** Days a cut is paid for, and what each day of it is worth now. */ days: 10, trust: 0.8, /** The most of what they want that cash can cover, for anybody but the greedy. */ cash: 0.5,
  /** What goods are worth to them against the street price: any, those they are short of, and their own. */ goods: 0.65, wanted: 0.85, theirs: 0.85,
  /** A shop against its price, given and taken. */ shop: 0.5, turf: 0.65, /** Knowing where somebody sleeps, given, given to their enemies, and taken. */ tip: 400, grudge: 1.5, news: 300,
  /** How little and how much of a thing's worth they can ask for. */ lean: [0.85, 1.5] as const, /** A boss opens this much too high. */ high: 1.15, /** An offer below this share of what they want is an insult, and one above the other is a kindness. */ insult: 0.4, kind: 1.25,
  /** Bad offers before they leave, by temper. */ patience: { hothead: 2, greedy: 4, careful: 4, proud: 3 } as Record<Temper, number>,
  /** Anger when they walk out, and dollars that take away one point of it. */ stormed: 10, soothe: 25,
  /** Hours to bring what was promised. */ deliver: 48,
  /** Hours they wait past that: with a pact, at peace, on good terms, and on poor ones. Above `bitter` anger there is no waiting at all. */ grace: { pact: 48, peace: 36, well: 24, poor: 10 }, bitter: 60,
  /** Anger taken off for goods that come on time, and added for goods that come late. */ prompt: 5, tardy: 5, /** Missed payments cost this much of your word. */ missed: 20, /** And makes them this much angrier, if there is no deal to break. */ stiffed: 40,
};
const ok = (text: string): Result => ({ ok: true, text }), no = (text: string): Result => ({ ok: false, text });
const of = (sim: Sim): Barter => sim.state.x.barter;
const stake = (): Stake => ({ cash: 0, goods: {}, shops: [], tips: [], cut: 0 });
export const blank = (): Offer => ({ deals: [], give: stake(), take: stake() });
const lower = (k: Item) => ITEMS[k].name.toLowerCase();

// ---------- what there is ----------
const TASTE: Record<Temper, Item[]> = { hothead: ['guns', 'hooch', 'hot'], greedy: ['chains', 'topshelf', 'knockoffs'], careful: ['burners', 'ids', 'weed'], proud: ['whisky', 'cigars', 'watches'] };
const COMMON: Item[] = ['weed', 'hooch', 'hot', 'bootlegs', 'vapes', 'parts', 'knockoffs', 'edibles', 'burners'];
const rngOf = (sim: Sim, g: Gang) => new Rng((sim.state.seed ^ Math.imul(Math.floor(sim.state.day / 5) * 8 + g, 0x9e3779b1)) >>> 0);
/** Goods a gang is short of this week, and pays more for. */
export function shortOf(sim: Sim, g: Gang): Item[] { const o = outfitOf(sim, g), rng = rngOf(sim, g); return [...new Set([rng.pick(TASTE[o.temper]), ...rng.shuffle([...COMMON])])].slice(0, 3); }
/** Crates they could let go of. */
export function crates(sim: Sim, g: Gang): { item: Item; n: number }[] {
  const wants = shortOf(sim, g), rng = rngOf(sim, g); rng.next();
  return rng.shuffle((['weed', 'hooch', 'hot', 'parts', 'guns', 'bootlegs', 'topshelf'] as Item[]).filter(k => !wants.includes(k))).slice(0, 2).map(item => ({ item, n: Math.min(ITEMS[item].crate, Math.floor(Math.min(1200, sim.state.gangCash[g]) / ITEMS[item].price)) })).filter(c => c.n > 0);
}
/** Goods on the player that a gang would take. */
export const wares = (sim: Sim) => ITEM_KEYS.filter(k => ITEMS[k].illegal && ITEMS[k].price > 0 && k !== 'loot' && sim.carrying(k) > 0);
/** Whether they take the player's word that goods will follow. */
export const waits = (sim: Sim) => sim.state.x.rivals.word >= RIVALS.worthless;
/** What the player can put on the table: goods on them, and what the gang is short of, which can be promised. */
export const promisable = (sim: Sim, g: Gang): Item[] => (waits(sim) ? [...new Set([...wares(sim), ...shortOf(sim, g)])] : wares(sim));
/** The most of something the player can offer: what they carry, or a crate of it on their word. */
export const most = (sim: Sim, g: Gang, k: Item) => (waits(sim) && promisable(sim, g).includes(k) ? Math.max(sim.carrying(k), ITEMS[k].crate) : sim.carrying(k));
export const owedTo = (sim: Sim, g: Gang) => of(sim).owed.find(d => d.gang === g);
/** The building goods change hands behind: the gang's shop nearest the player's place, or the closest one to it with room at the back. */
export function handover(sim: Sim, g: Gang): number {
  const home = lotPoint(sim.city.lots[lotOf(sim.city.home)], 0), gap = (b: Biz) => { const p = lotPoint(sim.city.lots[lotOf(b.lot)], 0); return dist2(p.x, p.z, home.x, home.z); };
  return yardBy(sim.city, shopsOf(sim, g).filter(b => b.status !== 'shut').sort((a, b) => gap(a) - gap(b))[0]?.lot ?? sim.city.home).lot;
}
/** Hours they wait past the time agreed, from how the two sides stand now. */
export function grace(sim: Sim, g: Gang): number {
  const h = sim.state.hostility[g], G = BARTER.grace; if (h > BARTER.bitter) return 0;
  const n = dealWith(sim, g, 'pact') ? G.pact : dealWith(sim, g, 'peace') ? G.peace : h <= 30 ? G.well : G.poor; return sim.state.x.rivals.word < RIVALS.trusted ? Math.round(n / 2) : n;
}
/** A shop they would part with: never one of their last two. */
export const theirShop = (sim: Sim, g: Gang): Biz | null => { const l = shopsOf(sim, g).filter(b => b.status !== 'shut' && b.owner >= 0); return l.length > 2 ? l.reduce((a, b) => (sim.buyValue(b) < sim.buyValue(a) ? b : a)) : null; };
/** Fronts the player could hand over. A place that was bought outright, with everything in it, is not for trading. */
export const yourShops = (sim: Sim) => sim.owned().filter(b => b.status === 'front' && b.lot < 1000);
/** Safehouses the player knows and they don't, as far as anybody can tell. Nobody sells out a gang they have a deal with. */
export const yourTips = (sim: Sim, g: Gang) => GANGS.filter(q => { const o = outfitOf(sim, q); return q !== g && o.found && !o.gone && !atPeace(sim, q) && !of(sim).told.includes(`${g}-${q}`); });
export const theirTips = (sim: Sim, g: Gang) => GANGS.filter(q => { const o = outfitOf(sim, q); return q !== g && !o.found && !o.gone && o.lair >= 0 && fighting(sim, g, q); });

// ---------- what it is worth ----------
/** How much of a thing's worth they want for it: 1 is even. */
export function lean(sim: Sim, g: Gang): number {
  const o = outfitOf(sim, g), h = sim.state.hostility[g], [least, most] = BARTER.lean;
  return clamp((1 + (h - 30) / 150 - (sim.state.x.rivals.word - RIVALS.word) / 300) * (atPeace(sim, g) ? 0.9 : 1) - (o.war ? o.score / 200 : 0), least, most) * seatOf(sim);
}
export const goodWorth = (sim: Sim, g: Gang, k: Item) => ITEMS[k].price * (shortOf(sim, g).includes(k) ? BARTER.wanted : BARTER.goods);
export const cutWorth = (n: number) => n * BARTER.days * BARTER.trust;
export const shopWorth = (sim: Sim, b: Biz, given: boolean) => Math.round(sim.buyValue(b) * (given ? BARTER.shop : BARTER.turf) / 50) * 50;
export const tipWorth = (sim: Sim, g: Gang, q: Gang) => BARTER.tip * (fighting(sim, g, q) ? BARTER.grudge : 1);
const sum = <T>(l: T[], f: (x: T) => number) => l.reduce((n, x) => n + f(x), 0);
const goodsIn = (s: Stake) => (Object.keys(s.goods) as Item[]).filter(k => (s.goods[k] ?? 0) > 0);
const empty = (s: Stake) => !s.cash && !s.cut && !s.shops.length && !s.tips.length && !goodsIn(s).length;
export interface Weighed { /** What they want for it all. Below zero, they owe the player. */ need: number; /** What the player's side is worth to them. */ worth: number; /** Cash that counts for nothing, because they want more than cash. */ wasted: number }
/** The boss's sums. */
export function weigh(sim: Sim, g: Gang, q: Offer): Weighed {
  const all = terms(sim, g), more = lean(sim, g), { give, take } = q;
  const deals = sum(q.deals, d => all.find(t => t.kind === d.kind && t.against === d.against)?.price ?? 0);
  const theirs = take.cash + cutWorth(take.cut) / BARTER.trust + sum(goodsIn(take), k => take.goods[k]! * ITEMS[k].price * BARTER.theirs) + sum(take.shops, l => shopWorth(sim, sim.bizAt(l)!, false)) + take.tips.length * BARTER.news;
  // What they owe for peace is paid as it is. Only what they part with beyond that is weighed by how they feel.
  const owed = Math.min(theirs, Math.max(0, -deals)), need = deals + owed + (theirs - owed) * more;
  const cap = outfitOf(sim, g).temper === 'greedy' || deals <= 0 ? Infinity : Math.max(200, need * BARTER.cash), counts = Math.min(give.cash, cap);
  return { need, wasted: give.cash - counts, worth: counts + cutWorth(give.cut) + sum(goodsIn(give), k => give.goods[k]! * goodWorth(sim, g, k)) + sum(give.shops, l => shopWorth(sim, sim.bizAt(l)!, true)) + sum(give.tips, t => tipWorth(sim, g, t)) };
}
const near = (n: number) => Math.max(25, Math.abs(n) * 0.03);
export const enough = (w: Weighed) => w.worth >= w.need - near(w.need);
/** How the boss takes an offer, in a word or two. */
export function verdict(w: Weighed): string {
  if (w.need <= near(0) && !w.worth) return w.need < -near(0) ? 'They would pay you' : 'Nothing on the table';
  return !enough(w) ? (w.worth < w.need * BARTER.insult ? 'An insult' : w.worth < w.need * 0.8 ? 'Not enough' : 'Close') : w.worth > Math.max(w.need, 0) * BARTER.kind + near(0) ? 'More than fair' : 'Fair';
}
/** Something that can't be traded as things stand, as a sentence, or an empty string. */
export function snag(sim: Sim, g: Gang, q: Offer): string {
  const s = sim.state, o = outfitOf(sim, g), all = terms(sim, g), { give, take } = q;
  for (const d of q.deals) { const t = all.find(x => x.kind === d.kind && x.against === d.against); if (!t || t.no) return `${t?.no ?? 'Not possible'}.`; }
  if (o.war && !q.deals.some(d => d.kind === 'peace')) return 'There is a war on. They talk peace or nothing.';
  if ((give.cut || take.cut) && of(sim).dues.some(d => d.gang === g)) return 'There is a cut between you already.';
  if (give.cut && s.x.rivals.word < RIVALS.worthless) return 'Your word is worth nothing, so they won\'t wait for money.';
  if (s.dirty < give.cash) return `You need ${money(give.cash)} in cash.`;
  if (s.gangCash[g] < take.cash) return `They don't have ${money(take.cash)} to spare.`;
  if (take.cash && give.cut) return 'They don\'t lend money.';
  if (goodsIn(give).length && owedTo(sim, g)) return 'Bring them what you already owe first.';
  for (const k of goodsIn(give)) if (most(sim, g, k) < give.goods[k]!) return waits(sim) ? `You can't promise ${give.goods[k]} ${lower(k)}.` : `Your word is worth nothing, and you don't have ${give.goods[k]} ${lower(k)} on you.`;
  for (const k of goodsIn(take)) if ((crates(sim, g).find(c => c.item === k)?.n ?? 0) < take.goods[k]!) return `They don't have that many ${lower(k)}.`;
  if (give.shops.some(l => !yourShops(sim).some(b => b.lot === l))) return 'That shop isn\'t yours to give.'; if (take.shops.some(l => theirShop(sim, g)?.lot !== l)) return 'They won\'t part with that shop.';
  if (give.tips.some(t => !yourTips(sim, g).includes(t)) || take.tips.some(t => !theirTips(sim, g).includes(t))) return 'That is old news.';
  return '';
}

// ---------- at the table ----------
/** Fills in what they would want for what is being asked, in the things this boss likes. They would rather not be paid in cash alone. */
export function demand(sim: Sim, g: Gang, q: Offer, high = 1): Offer {
  const o = outfitOf(sim, g), out: Offer = { deals: q.deals, take: { ...q.take, goods: { ...q.take.goods } }, give: stake() }, start = weigh(sim, g, out);
  if (start.need < -near(0)) { out.take.cash += Math.min(Math.floor(-start.need / 50) * 50, Math.floor(sim.state.gangCash[g] / 50) * 50 - out.take.cash); return out; }
  const target = start.need * high; let left = target; const { give } = out; if (left <= near(0)) return out;
  const add: Record<'goods' | 'tip' | 'cut' | 'shop' | 'cash', () => void> = {
    goods() { for (const k of wares(sim).filter(x => shortOf(sim, g).includes(x))) { const n = Math.min(sim.carrying(k), Math.ceil(left / goodWorth(sim, g, k))); if (n > 0 && left > near(0)) { give.goods[k] = n; left -= n * goodWorth(sim, g, k); } } },
    tip() { const t = yourTips(sim, g).find(x => fighting(sim, g, x)); if (t && left >= tipWorth(sim, g, t) * 0.8) { give.tips = [t]; left -= tipWorth(sim, g, t); } },
    shop() { const b = yourShops(sim).filter(x => shopWorth(sim, x, true) <= left).sort((a, c) => sim.buyValue(c) - sim.buyValue(a))[0]; if (b) { give.shops = [b.lot]; left -= shopWorth(sim, b, true); } },
    cut() { if (of(sim).dues.some(d => d.gang === g) || sim.state.x.rivals.word < RIVALS.worthless) return; const n = Math.ceil((left * (o.temper === 'proud' ? 1 : 0.5)) / cutWorth(1) / 5) * 5; if (n > 0) { give.cut += n; left -= cutWorth(n); } },
    cash() { const most = o.temper === 'greedy' ? left : Math.min(left, Math.max(200, target * BARTER.cash)), n = Math.ceil(most / 25) * 25; if (left > near(0)) { give.cash = n; left -= n; } },
  };
  for (const k of { hothead: ['goods', 'cash', 'cut'], greedy: ['cash'], careful: ['tip', 'goods', 'cash', 'cut'], proud: ['shop', 'cut', 'cash'] }[o.temper] as (keyof typeof add)[]) if (left > near(0)) add[k]();
  // Whatever is still missing is made up every day, or in cash from somebody whose promises are worth nothing.
  if (left > near(0)) { const n = Math.ceil(left / cutWorth(1) / 5) * 5; if (of(sim).dues.some(d => d.gang === g) || sim.state.x.rivals.word < RIVALS.worthless) give.cash += Math.ceil(left / 25) * 25; else give.cut += n; }
  return out;
}
/** What is on the table. The boss opens: with what they came for, or with what they would want from the player. */
export function tableOf(sim: Sim, g: Gang): NonNullable<Barter['table']> {
  const B = of(sim), talk = sim.state.x.rivals.talk, at = talk?.gang === g ? talk.at : -1; if (B.table?.gang === g && B.table.at === at) return B.table;
  const o = outfitOf(sim, g), theirs = talk?.gang === g ? talk.theirs : null, can = terms(sim, g).filter(t => !t.no), likes: Deal[] = o.war || o.temper === 'careful' ? ['peace', 'turf'] : ['turf', 'peace'];
  const kind = theirs ?? likes.map(k => can.find(t => t.kind === k)).find(t => t), offer = blank(); if (kind) offer.deals = [{ kind: kind.kind, against: kind.against }];
  const said = theirs ? (theirs.kind === 'peace' ? 'This war is bad for everybody. Let\'s end it.' : theirs.kind === 'pact' ? `The ${sim.factionName(theirs.against as Gang)} are a problem. Help us, and there is money in it.` : 'The city is big enough. You stay on your side, we stay on ours.')
    : !kind ? 'You wanted to talk. So talk.' : sim.state.hostility[g] > 45 ? 'You\'ve got some nerve. This is what it takes to put things right.' : 'You wanted to talk. This is what I\'d want for it.';
  return (B.table = { gang: g, at, patience: BARTER.patience[o.temper], offer: kind ? demand(sim, g, offer, theirs ? 1 : BARTER.high) : offer, said });
}
/** "What would you want for that?" */
export function askDemand(sim: Sim, g: Gang): Result {
  const t = tableOf(sim, g), q = t.offer, why = snag(sim, g, { ...q, give: stake() }); if (why) return no(why);
  if (!q.deals.length && empty(q.take)) return no('Say what you want first.');
  t.offer = demand(sim, g, q); t.said = t.offer.take.cash > q.take.cash ? 'We\'ll make it worth your while.' : 'This. Not a cent less.'; return ok('They name their price.');
}
const words = (sim: Sim, s: Stake) => [...(s.cash ? [money(s.cash)] : []), ...goodsIn(s).map(k => `${s.goods[k]} ${lower(k)}`), ...s.shops.map(l => sim.lotName(l)), ...s.tips.map(t => `where the ${sim.factionName(t)} sleep`), ...(s.cut ? [`${money(s.cut)} a day for ${BARTER.days} days`] : [])];
export const inWords = (sim: Sim, s: Stake) => words(sim, s).join(', ') || 'nothing';

function swapShops(sim: Sim, o: Outfit, give: number[], take: number[]) {
  const s = sim.state, home = sim.city.home;
  for (const l of give) {
    const b = sim.bizAt(l)!, v = s.influence[sim.lot(b).corner]; b.status = 'gang'; b.faction = o.gang; b.protect = false; v[0] *= 0.3; v[o.gang] = Math.max(v[o.gang], 6);
    for (const p of sim.crew()) if (p.post === l) sim.assign(p, 'idle', home); sim.report(`${the(sim, o.gang)} have ${sim.lotName(l)} now, and you let them`);
  }
  for (const l of take) {
    // It is handed over, not taken, so none of what was agreed is broken by it.
    const b = sim.bizAt(l)!, kept = o.treaties; b.faction = -1; b.status = 'free'; o.treaties = []; sim.signOver(b, 'front'); o.treaties = kept; s.influence[sim.lot(b).corner][o.gang] *= 0.3;
  }
  if (give.length || take.length) posts(sim, o);
}
/** Puts what is on the table to them. If it is even enough for how things stand, it is done on the spot. */
export function propose(sim: Sim, g: Gang): Result {
  const s = sim.state, r = s.x.rivals, o = outfitOf(sim, g), t = tableOf(sim, g), q = t.offer, { give, take } = q, why = snag(sim, g, q), boss = bossOf(o)!;
  if (r.talk?.gang !== g) return no('There is no sit-down on. Whatever was agreed is settled.');
  if (why) return no(why); if (!q.deals.length && empty(give) && empty(take)) return no('There is nothing on the table.');
  const w = weigh(sim, g, q);
  if (!enough(w)) {
    t.patience -= w.worth < w.need * BARTER.insult ? 2 : 1;
    if (t.patience > 0) { t.said = w.worth < w.need * BARTER.insult ? 'Do I look like a fool to you?' : w.wasted > 0 ? 'I have money. Bring me something I don\'t have, or pay me every day.' : w.need - w.worth < w.need * 0.2 ? 'You\'re close. A little more.' : 'That\'s not worth what you\'re asking.'; return no(`"${t.said}"`); }
    s.hostility[g] = clamp(s.hostility[g] + BARTER.stormed, 0, 100); of(sim).closed = { at: r.talk?.at ?? -1, deal: false }; r.talk = null; of(sim).table = null; sim.say(`${sim.name(person(sim, boss))} has heard enough, and walks out`, 'bad'); return no('"We\'re done. You wasted my evening."');
  }
  s.dirty += take.cash - give.cash; s.gangCash[g] += give.cash - take.cash;
  // What the player gives follows later, unless nobody would wait for it.
  const later = waits(sim) && goodsIn(give).length > 0;
  if (!later) for (const k of goodsIn(give)) handOver(sim, k, give.goods[k]!);
  const from = handover(sim, g); for (const k of goodsIn(take)) { const n = take.goods[k]!; r.drops.push({ lot: from, at: sim.now() + 2, item: k, n, gang: g }); s.gangCash[g] = Math.max(0, s.gangCash[g] - n * ITEMS[k].price * 0.5); }
  for (const x of take.tips) outfitOf(sim, x).found = true;
  for (const x of give.tips) { of(sim).told.push(`${g}-${x}`); r.feuds[`${Math.min(g, x)}-${Math.max(g, x)}`] = s.day; if (sim.rng.chance(0.25)) { s.hostility[x] = clamp(s.hostility[x] + 25, 0, 100); sim.say(`${the(sim, x)} found out who told the ${sim.factionName(g)} where they sleep`, 'bad'); } }
  if (give.cut || take.cut) of(sim).dues.push({ gang: g, n: give.cut - take.cut, until: sim.now() + BARTER.days * 24 });
  swapShops(sim, o, give.shops, take.shops);
  const made = q.deals.map(d => seal(sim, g, d.kind, d.against)), extra = w.worth - Math.max(0, w.need);
  if (!q.deals.length) s.hostility[g] = clamp(s.hostility[g] - 5, 0, 100);
  // Giving more than was asked is remembered.
  if (extra > Math.max(0, w.need) * (BARTER.kind - 1) + near(0)) { s.hostility[g] = Math.max(0, s.hostility[g] - Math.min(40, extra / BARTER.soothe)); r.word = Math.min(100, r.word + 2); }
  // Counted after the handshake, so a new peace earns its patience.
  let owe = '';
  if (later) {
    const due = sim.now() + BARTER.deliver, wait = grace(sim, g), goods = { ...give.goods }, lot = handover(sim, g);
    of(sim).owed.push({ gang: g, goods, lot, due, by: due + wait, warned: false, worth: goodsIn(give).reduce((n, k) => n + give.goods[k]! * goodWorth(sim, g, k), 0) });
    owe = ` Bring ${goodsText(goods)} behind ${sim.directions(lot)} within ${BARTER.deliver / 24} days${wait ? '' : ', and not an hour late'}.`;
  }
  sim.bump('trades'); const gave = empty(give) ? '' : ` You give ${inWords(sim, give)}.`, got = empty(take) ? '' : ` You get ${inWords(sim, take)}.`, crate = goodsIn(take).length ? ` Collect yours behind ${sim.directions(from)} in two hours.` : '';
  // A deal is final. The boss gets up, and there is nothing more to say until another sit-down.
  of(sim).closed = { at: r.talk?.at ?? -1, deal: true }; r.talk = null; of(sim).table = null;
  return ok(`"Done."${made.length ? ` ${made.join('. ')}.` : ''}${gave}${got}${crate}${owe}`);
}

// ---------- what is owed ----------
export const goodsText = (goods: Partial<Record<Item, number>>) => (Object.keys(goods) as Item[]).filter(k => (goods[k] ?? 0) > 0).map(k => `${goods[k]} ${lower(k)}`).join(', ');
function handOver(sim: Sim, k: Item, n: number) { sim.spend(k, n); noteSold(sim, OWN, k, n, 0); dealt(sim, k, n); }
/** Whether the player has any of what a gang is waiting for. */
export const canDeliver = (sim: Sim, g: Gang) => { const d = owedTo(sim, g); return !!d && (Object.keys(d.goods) as Item[]).some(k => d.goods[k]! > 0 && sim.carrying(k) > 0); };
/** Hands over as much of what is owed as the player has on them. */
export function deliver(sim: Sim, g: Gang): Result {
  const d = owedTo(sim, g); if (!d) return no('You owe them nothing.'); if (!canDeliver(sim, g)) return no(`They are waiting for ${goodsText(d.goods)}.`);
  helpedRival(sim, g); const brought: Partial<Record<Item, number>> = {};
  for (const k of Object.keys(d.goods) as Item[]) { const n = Math.min(d.goods[k]!, sim.carrying(k)); if (n > 0) { handOver(sim, k, n); brought[k] = n; d.goods[k]! -= n; } if (!d.goods[k]) delete d.goods[k]; }
  if (goodsText(d.goods)) return ok(`You hand over ${goodsText(brought)}. Still to come: ${goodsText(d.goods)}.`);
  const s = sim.state, late = sim.now() > d.due; of(sim).owed = of(sim).owed.filter(x => x !== d);
  s.hostility[g] = clamp(s.hostility[g] + (late ? BARTER.tardy : -BARTER.prompt), 0, 100); if (!late) s.x.rivals.word = Math.min(100, s.x.rivals.word + RIVALS.kept / 2);
  return ok(late ? '"Late. But it\'s all there."' : '"All there, and on time. Good."');
}
/** They stopped waiting. */
function defaulted(sim: Sim, d: Owed) {
  const s = sim.state, g = d.gang, r = s.x.rivals, left = (Object.keys(d.goods) as Item[]).reduce((n, k) => n + d.goods[k]! * goodWorth(sim, g, k), 0), share = clamp(left / Math.max(1, d.worth), 0.25, 1);
  r.word = Math.max(0, r.word - BARTER.missed); const text = `You never brought ${low(sim, g)} their ${goodsText(d.goods)}. Your word is ${wordName(r.word)}`; sim.report(text); sim.say(text, 'bad');
  if (breakDeals(sim, g, 'you never delivered')) return;
  s.hostility[g] = clamp(s.hostility[g] + Math.round(BARTER.stiffed * share), 0, 100);
  // They come to collect in their own way.
  const fronts = sim.owned().filter(b => sim.kind(b) !== 'home' && !sim.isClosed(b)); if (!s.raid && fronts.length) sim.callRaid(g, sim.rng.pick(fronts));
}

export const barter = {
  fresh: (): Barter => ({ table: null, dues: [], told: [], owed: [] }),
  hour(sim) {
    const B = of(sim), now = sim.now();
    for (const d of [...B.owed]) {
      const o = outfitOf(sim, d.gang), drop = () => { B.owed = B.owed.filter(x => x !== d); };
      // Nobody is owed anything by the other side of a war.
      if (o.gone || o.war) { drop(); continue; }
      if (now >= d.by) { drop(); defaulted(sim, d); }
      else if (!d.warned && now >= d.due) { d.warned = true; sim.say(`${the(sim, d.gang)} are still waiting for ${goodsText(d.goods)}. You have ${Math.max(1, Math.round(d.by - now))} more hours`, 'bad'); }
    }
  },
  day(sim) {
    const B = of(sim), s = sim.state; if (B.table && s.x.rivals.talk?.gang !== B.table.gang) B.table = null;
    B.dues = B.dues.filter(d => {
      const o = outfitOf(sim, d.gang); if (o.gone || o.war || d.until <= sim.now() - 1) return false;
      if (d.n < 0) { const n = Math.min(-d.n, s.gangCash[d.gang]); s.gangCash[d.gang] -= n; s.dirty += n; return true; }
      if (s.dirty >= d.n) { s.dirty -= d.n; s.gangCash[d.gang] += d.n; return true; }
      s.x.rivals.word = Math.max(0, s.x.rivals.word - BARTER.missed); sim.say(`You couldn't pay the ${sim.factionName(d.gang)} their ${money(d.n)}. Your word is ${wordName(s.x.rivals.word)}`, 'bad');
      if (!breakDeals(sim, d.gang, 'you stopped paying')) s.hostility[d.gang] = clamp(s.hostility[d.gang] + BARTER.stiffed, 0, 100); return false;
    });
  },
} satisfies Feature<Barter>;
/** What is paid between the player and a gang every day, for lists. */
export const duesWith = (sim: Sim, g: Gang) => of(sim).dues.filter(d => d.gang === g).map(d => `${d.n > 0 ? `You pay ${low(sim, g)}` : 'They pay you'} ${money(Math.abs(d.n))} a day, for ${Math.max(1, Math.ceil((d.until - sim.now()) / 24))} more days.`);
