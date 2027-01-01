/**
 * Bulk crate buying peds: specialized underground distributors hidden under Fog of War until
 * revealed by high-trust shopkeepers, high-trust street contacts, concierges/doormen, property
 * owners, wholesalers, or information brokers.
 *
 * They buy full crates at a time (from hands, hand truck, pockets, or a nearby car trunk) at
 * wholesale-out margins (~80–94% of retail) in one clean handoff, scaling crate caps and margins
 * with trust. Active orders surface in the phone Jobs menu with map markers.
 */
import { money } from '../core/money';
import { clamp, hashSeed, Rng } from '../core/rng';
import type { BizKind } from '../world/city';
import { ITEMS, type Item } from './data';
import { dealt } from './feds';
import type { Feature } from './features';
import { contraband } from './laws';
import { apart, newcomer } from './missions';
import { heatOf } from './packaging';
import type { Person, Result, Sim } from './sim';
import { noteSold, OWN } from './tally';

export type BulkId = 'green' | 'rag' | 'bottle' | 'night' | 'wire';

export interface BulkSpec {
  id: BulkId;
  role: string;
  tagline: string;
  goods: readonly Item[];
  shops: readonly BizKind[];
  /** Base fraction of list price paid on orders at 0 trust. */
  baseCut: number;
  /** Ad-hoc (between-order) base fraction of list price. */
  adhocCut: number;
}

export const BULK_SPECS: Record<BulkId, BulkSpec> = {
  green: {
    id: 'green',
    role: 'Greenhouse Broker',
    tagline: 'Moves full crates of weed, cured jars, edibles, and vapes out of the district.',
    goods: ['baggies', 'jars', 'weed', 'edibles', 'vapes'],
    shops: ['garden', 'bar', 'barber', 'diner'],
    baseCut: 0.82,
    adhocCut: 0.76,
  },
  rag: {
    id: 'rag',
    role: 'Garment & Disc Jobber',
    tagline: 'Clears full crates of knockoff tees, denim, bags, and bootleg discs for swap meets.',
    goods: ['knockoffs', 'denim', 'bags', 'bootlegs'],
    shops: ['streetwear', 'print', 'video', 'records', 'laundry'],
    baseCut: 0.84,
    adhocCut: 0.78,
  },
  bottle: {
    id: 'bottle',
    role: 'Backroom Liquor Jobber',
    tagline: 'Takes full cases of moonshine, oak-aged shine, fake top shelf, and smuggled whisky.',
    goods: ['hooch', 'topshelf', 'aged', 'whisky', 'cigars'],
    shops: ['liquor', 'bar', 'diner', 'gallery'],
    baseCut: 0.84,
    adhocCut: 0.78,
  },
  night: {
    id: 'night',
    role: 'Nightlife Supply Runner',
    tagline: 'Stocks after-hours spots with crates of vapes, edibles, sparkle, jars, and chains.',
    goods: ['vapes', 'edibles', 'sparkle', 'jars', 'chains'],
    shops: ['tattoo', 'arcade', 'gym', 'jewelry'],
    baseCut: 0.85,
    adhocCut: 0.79,
  },
  wire: {
    id: 'wire',
    role: 'Grey-Market Tech Buyer',
    tagline: 'Buys full crates of burner phones, phone parts, fake IDs, hot goods, and car parts.',
    goods: ['burners', 'parts', 'ids', 'hot', 'carparts'],
    shops: ['phones', 'pawn', 'garage', 'chop', 'clicks', 'miner'],
    baseCut: 0.84,
    adhocCut: 0.78,
  },
};

export const BULK_IDS = Object.keys(BULK_SPECS) as BulkId[];

export const BULK = {
  /** Shopkeeper trust required to reveal a bulk buyer (free at freeTrust, 1 favor below that). */
  shopTrust: 18,
  shopFreeTrust: 24,
  /** Street ped trust required to reveal a bulk buyer (costs 1 favor). */
  streetTrust: 22,
  /** Hours a bulk order remains open. */
  orderHours: 48,
  /** Completion bonus multiplier paid on the final crate of an order. */
  finishBonus: 0.1,
  /** Days between automatic new orders. */
  restDays: 2,
  /** Cash gift amount and daily trust gains. */
  giftCost: 100,
  chatGain: 2,
  giftGain: 5,
  orderGain: 4,
  /** Max ad-hoc crates per buyer per day at 0 trust (scales up with trust). */
  baseAdhocCap: 2,
};

export interface BulkOrder {
  item: Item;
  crates: number;
  got: number;
  each: number;
  lot: number;
  until: number;
}

export interface BulkAccount {
  who: number;
  known: boolean;
  revealedBy?: string;
  trust: number;
  deals: number;
  order: BulkOrder | null;
  next: number;
  chatDay: number;
  giftDay: number;
  adhocDay: number;
  adhocDone: number;
}

export type BulkBuyers = Record<BulkId, BulkAccount>;

export interface BulkResult extends Result {
  markLot?: number;
  markLabel?: string;
}

const ok = (text: string, markLot?: number, markLabel?: string): BulkResult => ({ ok: true, text, markLot, markLabel });
const no = (text: string): BulkResult => ({ ok: false, text });

const freshAccount = (): BulkAccount => ({
  who: -1,
  known: false,
  trust: 0,
  deals: 0,
  order: null,
  next: 1,
  chatDay: -9,
  giftDay: -9,
  adhocDay: -9,
  adhocDone: 0,
});

export const bulkOf = (sim: Sim): BulkBuyers => sim.state.x.bulkbuyers;
export const bulkAccount = (sim: Sim, id: BulkId): BulkAccount => bulkOf(sim)[id];
export const bulkPerson = (sim: Sim, id: BulkId): Person | undefined => {
  const w = bulkAccount(sim, id).who;
  return w >= 0 ? sim.state.people[w] : undefined;
};
export const bulkIdByPerson = (sim: Sim, personId: number): BulkId | null => {
  for (const id of BULK_IDS) if (bulkAccount(sim, id).who === personId) return id;
  return null;
};

/** Maps a shop kind to the most relevant still-unknown bulk buyer (or its primary buyer). */
export function bulkForShop(sim: Sim, kind: BizKind): BulkId | null {
  const matches = BULK_IDS.filter(id => BULK_SPECS[id].shops.includes(kind));
  if (!matches.length) return null;
  return matches.find(id => !bulkAccount(sim, id).known) ?? matches[0];
}

export function bulkTrustWord(trust: number): string {
  if (trust >= 35) return 'Inner circle';
  if (trust >= 22) return 'Trusted supplier';
  if (trust >= 10) return 'Regular';
  return 'New contact';
}

/** Max crates this buyer asks for on a single order (scales 2..6 with trust). */
export const maxOrderCrates = (trust: number) => clamp(2 + Math.floor(trust / 9), 2, 6);
/** Daily ad-hoc crates cap (scales 2..5 with trust). */
export const adhocCap = (trust: number) => clamp(BULK.baseAdhocCap + Math.floor(trust / 12), 2, 5);
/** Per-unit price on an order (baseCut + up to +10% with trust). */
export const orderUnitPrice = (sim: Sim, id: BulkId, item: Item) => {
  const spec = BULK_SPECS[id], acc = bulkAccount(sim, id);
  const mult = Math.min(0.94, spec.baseCut + acc.trust * 0.0028);
  return Math.max(1, Math.round(ITEMS[item].price * mult));
};
/** Per-unit price for ad-hoc full-crate sales between orders. */
export const adhocUnitPrice = (sim: Sim, id: BulkId, item: Item) => {
  const spec = BULK_SPECS[id], acc = bulkAccount(sim, id);
  const mult = Math.min(0.88, spec.adhocCut + acc.trust * 0.0025);
  return Math.max(1, Math.round(ITEMS[item].price * mult));
};

/** Picks a quiet commercial/warehouse curb spot for a bulk handoff. */
function pickMeetLot(sim: Sim, id: BulkId, rng: Rng): number {
  const home = sim.city.home;
  const preferred = sim.city.lots.filter(l =>
    l.biz && l.id !== home && !l.slant && !l.mark && !l.civic && !l.grown
    && apart(sim, l.id, home) > 55 && apart(sim, l.id, home) < 340
    && (BULK_SPECS[id].shops.includes(l.biz) || l.biz === 'garage' || l.biz === 'laundry' || l.biz === 'diner' || l.biz === 'corner')
  );
  if (preferred.length) return rng.pick(preferred).id;
  const fallback = sim.city.lots.filter(l => l.biz && l.id !== home && !l.slant && !l.mark && !l.civic && !l.grown);
  return fallback.length ? rng.pick(fallback).id : home;
}

/** Picks an item for a bulk order, strongly favoring goods the player actually produces or stocks. */
function pickOrderItem(sim: Sim, id: BulkId, rng: Rng): Item {
  const goods = BULK_SPECS[id].goods;
  const held = (k: Item) => sim.carrying(k) + sim.state.trunk.reduce((n, c) => n + (c.item === k ? c.n : 0), 0) + sim.state.biz.reduce((n, b) => n + (b.faction === 0 ? (b.store[k] ?? 0) : 0), 0);
  const stocked = goods.filter(k => held(k) >= Math.max(4, Math.floor(ITEMS[k].crate / 2)));
  if (stocked.length) return rng.pick(stocked);
  const produced = goods.filter(k => sim.state.furn.some(f => f.lot >= 0 && sim.bizAt(f.lot)?.faction === 0 && (f.kind === 'planter' ? k === 'weed' || k === 'baggies' : true)));
  return rng.pick(produced.length ? produced : goods);
}

/** Ensures the Person exists for this bulk buyer. */
function ensurePerson(sim: Sim, id: BulkId, rng: Rng): Person {
  const acc = bulkAccount(sim, id);
  if (acc.who < 0 || !sim.state.people[acc.who]) {
    const lot = pickMeetLot(sim, id, rng);
    const p = newcomer(sim, rng, lot);
    p.job = 'owner';
    p.met = true;
    acc.who = p.id;
  }
  return sim.state.people[acc.who];
}

/** Creates a fresh bulk crate order for a known buyer. */
export function spawnOrder(sim: Sim, id: BulkId, force = false): BulkOrder | null {
  const acc = bulkAccount(sim, id);
  if (!acc.known || (acc.order && !force)) return acc.order;
  const rng = new Rng(hashSeed(`bulk order ${sim.state.seed} ${id} ${sim.state.day} ${acc.deals}`));
  ensurePerson(sim, id, rng);
  const item = pickOrderItem(sim, id, rng);
  const maxC = maxOrderCrates(acc.trust);
  const crates = rng.int(Math.min(2, maxC), maxC);
  const lot = pickMeetLot(sim, id, rng);
  const each = orderUnitPrice(sim, id, item);
  acc.order = { item, crates, got: 0, each, lot, until: sim.now() + BULK.orderHours };
  return acc.order;
}

/** Reveals a bulk crate buyer through the social web and immediately sets up their first order. */
export function revealBulkBuyer(sim: Sim, id: BulkId, revealedBy: string): BulkResult {
  const acc = bulkAccount(sim, id), spec = BULK_SPECS[id];
  if (acc.known) {
    const p = bulkPerson(sim, id);
    const lot = acc.order?.lot;
    return ok(`You already have ${p ? sim.name(p) : spec.role}'s number.${lot !== undefined ? ` They are waiting outside ${sim.lotName(lot)}.` : ''}`, lot, p ? `${p.first} (Bulk Buyer)` : spec.role);
  }
  const rng = new Rng(hashSeed(`bulk reveal ${sim.state.seed} ${id}`));
  const p = ensurePerson(sim, id, rng);
  acc.known = true;
  acc.revealedBy = revealedBy;
  acc.trust = Math.max(acc.trust, 2);
  const o = spawnOrder(sim, id, true)!;
  const crateN = ITEMS[o.item].crate;
  sim.say(`New bulk buyer: ${sim.name(p)} (${spec.role}) wants ${o.crates} crates of ${ITEMS[o.item].name.toLowerCase()} (${o.crates * crateN} units) outside ${sim.lotName(o.lot)}.`, 'good');
  return ok(
    `Introduction made: ${sim.name(p)} (${spec.role}) will buy full crates. First order: ${o.crates} ${o.crates === 1 ? 'crate' : 'crates'} of ${ITEMS[o.item].name.toLowerCase()} outside ${sim.lotName(o.lot)} (${sim.directions(o.lot)}).`,
    o.lot,
    `${p.first} · ${spec.role}`,
  );
}

/** Counts how many units of `item` are available across hands, hand truck, pockets, and optionally car trunk. */
export function availableUnits(sim: Sim, item: Item, includeTrunk: boolean): number {
  const trunk = includeTrunk ? sim.state.trunk.reduce((n, c) => n + (c.item === item ? c.n : 0), 0) : 0;
  return sim.carrying(item) + trunk;
}

/** Counts full crates available. */
export const availableCrates = (sim: Sim, item: Item, includeTrunk: boolean) => Math.floor(availableUnits(sim, item, includeTrunk) / ITEMS[item].crate);

/** Spends `n` units from hands/dolly/pockets first, then car trunk if allowed. */
function spendUnits(sim: Sim, item: Item, n: number, includeTrunk: boolean) {
  const onPerson = Math.min(n, sim.carrying(item));
  if (onPerson > 0) { sim.spend(item, onPerson); n -= onPerson; }
  if (n > 0 && includeTrunk) {
    for (let i = sim.state.trunk.length - 1; i >= 0 && n > 0; i--) {
      const c = sim.state.trunk[i];
      if (c.item !== item) continue;
      const take = Math.min(c.n, n);
      c.n -= take; n -= take;
      if (c.n <= 0) sim.state.trunk.splice(i, 1);
    }
  }
}

/** Delivers 1 or more full crates toward the active bulk order. */
export function deliverBulkCrates(sim: Sim, id: BulkId, count: number, includeTrunk: boolean): BulkResult {
  const acc = bulkAccount(sim, id), o = acc.order;
  if (!acc.known || !o) return no('No active bulk order right now.');
  const rem = o.crates - o.got;
  if (rem < 1) return no('Order is already filled.');
  const perCrate = ITEMS[o.item].crate;
  const canDeliver = Math.min(rem, Math.max(1, count), availableCrates(sim, o.item, includeTrunk));
  if (canDeliver < 1) return no(`You need at least 1 full crate (${perCrate} ${ITEMS[o.item].name.toLowerCase()}) in your hands, pockets${includeTrunk ? ', or trunk' : ''}.`);

  const units = canDeliver * perCrate;
  spendUnits(sim, o.item, units, includeTrunk);
  let pay = units * o.each;
  o.got += canDeliver;
  acc.deals += canDeliver;
  const finished = o.got >= o.crates;
  const bonus = finished ? Math.round(o.crates * perCrate * o.each * BULK.finishBonus) : 0;
  pay += bonus;

  sim.state.dirty += pay;
  noteSold(sim, OWN, o.item, units, pay);
  sim.bump('sales');
  sim.bump('earned', pay);
  if (contraband(sim, o.item)) {
    const heatScale = Math.max(0.55, 1 - acc.trust * 0.01);
    sim.crime(sim.district(o.lot), 2.2 * canDeliver * heatOf(o.item) * heatScale);
    dealt(sim, o.item, units);
  }

  if (finished) {
    acc.trust = clamp(acc.trust + BULK.orderGain, 0, 50);
    acc.order = null;
    acc.next = sim.state.day + BULK.restDays;
    return ok(`Delivered ${canDeliver} ${canDeliver === 1 ? 'crate' : 'crates'} (${units} ${ITEMS[o.item].name.toLowerCase()}) for ${money(pay)} (includes ${money(bonus)} completion bonus). +${BULK.orderGain} trust.`);
  }
  return ok(`Delivered ${canDeliver} ${canDeliver === 1 ? 'crate' : 'crates'} (${units} ${ITEMS[o.item].name.toLowerCase()}) for ${money(pay)}. ${o.crates - o.got} more ${o.crates - o.got === 1 ? 'crate' : 'crates'} left on this order.`);
}

/** Sells 1 full crate of any specialty item directly to a known bulk buyer (ad-hoc, between orders). */
export function sellAdhocCrate(sim: Sim, id: BulkId, item: Item, includeTrunk: boolean): BulkResult {
  const acc = bulkAccount(sim, id), spec = BULK_SPECS[id];
  if (!acc.known) return no('You do not know this buyer yet.');
  if (!spec.goods.includes(item)) return no('"Not my line of goods."');
  if (acc.adhocDay !== sim.state.day) { acc.adhocDay = sim.state.day; acc.adhocDone = 0; }
  const cap = adhocCap(acc.trust);
  if (acc.adhocDone >= cap) return no(`"That's all the extra crates I can move today (${cap}/${cap}). Catch me tomorrow."`);
  const perCrate = ITEMS[item].crate;
  if (availableUnits(sim, item, includeTrunk) < perCrate) return no(`Need a full crate (${perCrate} ${ITEMS[item].name.toLowerCase()}).`);

  spendUnits(sim, item, perCrate, includeTrunk);
  const each = adhocUnitPrice(sim, id, item), pay = perCrate * each;
  acc.adhocDone++;
  acc.deals++;
  acc.trust = clamp(acc.trust + 1, 0, 50);
  sim.state.dirty += pay;
  noteSold(sim, OWN, item, perCrate, pay);
  sim.bump('sales');
  sim.bump('earned', pay);
  if (contraband(sim, item)) {
    const lot = acc.order?.lot ?? sim.city.home;
    sim.crime(sim.district(lot), 2 * heatOf(item));
    dealt(sim, item, perCrate);
  }
  return ok(`Moved 1 full crate (${perCrate} ${ITEMS[item].name.toLowerCase()}) for ${money(pay)}. (+1 trust)`);
}

export function bulkChat(sim: Sim, id: BulkId): BulkResult {
  const acc = bulkAccount(sim, id), p = bulkPerson(sim, id);
  if (!acc.known || !p) return no('Not connected yet.');
  if (acc.chatDay === sim.state.day) return no(`You already talked business with ${p.first} today.`);
  acc.chatDay = sim.state.day;
  acc.trust = clamp(acc.trust + BULK.chatGain, 0, 50);
  return ok(`"Keep the crates tight and on time, and I'll keep the cash moving." (+${BULK.chatGain} trust)`);
}

export function bulkGift(sim: Sim, id: BulkId): BulkResult {
  const acc = bulkAccount(sim, id), p = bulkPerson(sim, id);
  if (!acc.known || !p) return no('Not connected yet.');
  if (acc.giftDay === sim.state.day) return no(`You already slipped ${p.first} something today.`);
  if (sim.state.dirty < BULK.giftCost) return no(`You need ${money(BULK.giftCost)} in cash.`);
  sim.state.dirty -= BULK.giftCost;
  acc.giftDay = sim.state.day;
  acc.trust = clamp(acc.trust + BULK.giftGain, 0, 50);
  return ok(`${p.first} pockets the ${money(BULK.giftCost)} with a grin. "You know how to keep a lane open." (+${BULK.giftGain} trust)`);
}

export function requestNewOrder(sim: Sim, id: BulkId): BulkResult {
  const acc = bulkAccount(sim, id), p = bulkPerson(sim, id);
  if (!acc.known || !p) return no('Not connected yet.');
  if (acc.order) return ok(`Active order: ${acc.order.crates - acc.order.got} crates of ${ITEMS[acc.order.item].name.toLowerCase()} outside ${sim.lotName(acc.order.lot)}.`, acc.order.lot, `${p.first} · Bulk Buyer`);
  if (sim.state.day < acc.next) return no(`"Still moving the last load. Check back tomorrow."`);
  const o = spawnOrder(sim, id, true)!;
  return ok(`New bulk order: ${o.crates} crates of ${ITEMS[o.item].name.toLowerCase()} at ${money(o.each)} each, outside ${sim.lotName(o.lot)}.`, o.lot, `${p.first} · Bulk Buyer`);
}

export const bulkbuyers = {
  fresh: (): BulkBuyers => ({
    green: freshAccount(),
    rag: freshAccount(),
    bottle: freshAccount(),
    night: freshAccount(),
    wire: freshAccount(),
  }),
  day(sim) {
    const all = bulkOf(sim);
    for (const id of BULK_IDS) {
      const acc = all[id];
      if (!acc.known) continue;
      if (acc.order && sim.now() >= acc.order.until) {
        const p = bulkPerson(sim, id);
        if (acc.order.got < acc.order.crates) {
          acc.trust = clamp(acc.trust - 3, 0, 50);
          sim.say(`${p ? sim.name(p) : BULK_SPECS[id].role} packed up — the bulk order of ${ITEMS[acc.order.item].name.toLowerCase()} expired.`, 'bad');
        }
        acc.order = null;
        acc.next = sim.state.day + BULK.restDays;
        continue;
      }
      if (!acc.order && sim.state.day >= acc.next) {
        const o = spawnOrder(sim, id);
        const p = bulkPerson(sim, id);
        if (o && p) {
          sim.say(`${sim.name(p)} (${BULK_SPECS[id].role}) wants ${o.crates} crates of ${ITEMS[o.item].name.toLowerCase()} outside ${sim.lotName(o.lot)}.`, 'good');
        }
      }
    }
  },
} satisfies Feature<BulkBuyers>;
