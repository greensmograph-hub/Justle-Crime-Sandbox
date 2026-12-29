/**
 * Cartels: suppliers too big to beat, who sell what nobody else does. Each is one person in the city, sells in bulk,
 * fronts goods on a deadline and asks for favors. One sells glint salts and another Brick. They are separate businesses,
 * not rivals, and the player can deal with both. The salt cartel is polished, the Brick cartel is loud.
 */
import { money } from '../core/money';
import { hashSeed, Rng } from '../core/rng';
import { isHurt, laidUp, wound } from './crew';
import { ITEMS, ITEM_KEYS, type Item } from './data';
import type { Feature } from './features';
import { newcomer } from './missions';
import { building, hideText, ship, venueAt, venueLot, type Hide, type Shipment } from './shipments';
import type { Person, Result, Sim } from './sim';
import { HEAT_TIP_DAYS, knowsHeat, knowsMarket, noteMarket, seeDistrict } from './unlocks';

export interface CartelSpec {
  item: Item; /** Goods that show the player is already in this line. */ line: Item[]; /** Machines that do. */ machines: string[];
  price: number; floor: number; /** What each paid order takes off the price. */ step: number; /** Smallest order, the most they will sell at once to begin with, what each paid order adds, and the most. */ min: number; cap: number; grows: number; most: number;
  /** Hours between orders. */ every: number; /** Hours to pay for fronted goods, and what is added to the debt after the first missed date. */ credit: number; late: number;
  /** What saying no to a favor costs: dollars a unit, and units off the most they will sell. */ sour: number; short: number; favors: Favor['kind'][];
  /** What they are called, what they sell, and what they say about it when they turn up and when they are turned down. */ who: string; goods: string; word: string;
}
export const CARTELS = {
  sparkle: { item: 'neon', line: ['neon', 'shimmer', 'sparkle'], machines: ['trap', 'dome'], price: 40, floor: 34, step: 1, min: 12, cap: 24, grows: 12, most: 60, every: 72, credit: 72, late: 0.1, sour: 3, short: 12, favors: ['wash', 'store'],
    who: 'glint salt contact', goods: 'Glint salts', word: 'A well dressed stranger wants a word about glint salts' },
  brick: { item: 'brick', line: ['brick', 'chip'], machines: ['cutting'], price: 80, floor: 65, step: 3, min: 10, cap: 20, grows: 10, most: 60, every: 48, credit: 48, late: 0.2, sour: 5, short: 10, favors: ['muscle', 'store'],
    who: 'Brick supplier', goods: 'Brick', word: 'A loud man with a lot of gold wants a word about Brick' },
} satisfies Record<string, CartelSpec>;
export type CartelId = keyof typeof CARTELS;
export const CARTEL = {
  /** What a player new to salts has to have earned (plus day 14+, 2+ properties & 3+ crew) before they are approached. */ notice: 20000,
  /** What the Brick people want to see a player with 2+ corner pitches & 2+ crew (day 10+) has earned. */ corner: 12000,
  /** Earliest day each cartel will reach out to a rising player. */ brickDay: 10, sparkleDay: 14,
  /** The grace after the first missed date. */ grace: 24,
  /** Hours they will not deal after the player has turned on them. */ cold: 96,
  /** Days between favors, and hours an offer stands. */ favor: [4, 6] as [number, number], stands: 24,
  store: { hours: 48, fee: 300, lost: 800 }, wash: { hours: 24, give: 1000, back: 1200 }, muscle: { hours: 14, fee: 450, hurt: 0.35, wound: [20, 45] as [number, number] },
};
export type Favor = { kind: 'store' | 'wash' | 'muscle'; /** Offer: until it lapses. Taken on: until it is done. */ until: number; taken: boolean; lot: number; /** The guard lent out. */ who?: number };
export interface Account {
  who: number; met: boolean; /** Orders paid for. */ orders: number; /** Added to the price and taken off the limit for saying no. */ sour: number; short: number;
  /** The hour the next order can be placed. */ next: number; debt: { amount: number; by: number; missed: number } | null; favor: Favor | null; /** The day of the next favor. */ ask: number;
  /** Where this one does business, if it was picked when they turned up. */ at?: number;
  /** Orders not all picked up yet, and how the last one was hidden. */ ship?: Shipment[]; last?: Hide;
  /** The concierge who keeps bags for the salt contact, and their building. */ desk?: { who: number; lot: number };
  /** Until this hour they will not deal, after trouble with their guards. */ cold?: number;
  /** Last day the player slipped them a gift or asked for street intel. */ giftDay?: number; intelDay?: number;
}
export type Cartels = Record<CartelId, Account>;

const ok = (text: string): Result => ({ ok: true, text }), no = (text: string): Result => ({ ok: false, text });
const blank = (): Account => ({ who: -1, met: false, orders: 0, sour: 0, short: 0, next: 0, debt: null, favor: null, ask: 0 });
export const accountOf = (sim: Sim, id: CartelId) => sim.state.x.cartel[id];

/** Where a contact does business: salts in a club, Brick in the back of a garage somewhere else in town. */
export function meetLot(sim: Sim, id: CartelId): number {
  const x = accountOf(sim, id); if (id === 'sparkle') return x.at ?? venueLot(sim);
  if (x.at !== undefined) return x.at;
  const garages = sim.city.lots.filter(l => l.biz === 'garage' && !l.slant && !l.mark && !l.civic && !l.grown && sim.bizAt(l.id)?.faction !== 0);
  return garages.length ? new Rng(hashSeed(`garage ${sim.state.seed}`)).pick(garages).id : venueLot(sim);
}
/** The contact joins the city the first time they are needed, so a game that never gets that far plays as it did. */
export function contactOf(sim: Sim, id: CartelId): Person {
  const x = accountOf(sim, id);
  if (x.who < 0) { x.at = meetLot(sim, id); const p = newcomer(sim, new Rng(hashSeed(`cartel ${id} ${sim.state.seed}`)), meetLot(sim, id)); p.job = 'owner'; x.who = p.id; }
  // Kept, so it stays put as the city grows. A save from before the back rooms gets it here.
  const p = sim.state.people[x.who]; x.at ??= meetLot(sim, id); p.lot = x.at;
  return p;
}

/** Whether the player already has stock or machines of this line, as in a save from before the cartel. */
export function inLine(sim: Sim, id: CartelId) {
  const c = CARTELS[id], s = sim.state;
  return (id === 'brick' && !!s.x.brick?.homemade) || c.line.some(k => s.bag[k as Item] > 0 || s.biz.some(b => b.faction === 0 && b.store[k as Item] > 0)) || s.furn.some(f => sim.bizAt(f.lot)?.faction === 0 && (c.machines as string[]).includes(f.kind));
}
/** Whether the player is worth their while: real turf, crew, days in the game, and serious earnings. */
function big(sim: Sim, id: CartelId) {
  const earned = sim.state.stats.earned ?? 0, crew = sim.crew().length;
  if (id === 'brick') {
    return sim.state.day >= CARTEL.brickDay && earned >= CARTEL.corner && Object.keys(sim.state.x.corners.pitches).length >= 2 && crew >= 2;
  }
  const nonHome = sim.owned().filter(b => sim.kind(b) !== 'home').length;
  const hasClub = sim.owned().some(b => sim.has(b.lot, 'clubbar'));
  return sim.state.day >= CARTEL.sparkleDay && earned >= CARTEL.notice && (nonHome >= 2 || (hasClub && nonHome >= 1)) && crew >= 3;
}
/** Where to look for a contact, to go after "Look for them" and the like. */
export const whereIs = (sim: Sim, id: CartelId) => `${id === 'brick' ? 'in the back office at' : venueAt(sim, meetLot(sim, id))?.says ?? 'at'} ${building(sim, meetLot(sim, id))}`;
export function approach(sim: Sim, id: CartelId) {
  const x = accountOf(sim, id); if (x.met || !(inLine(sim, id) || big(sim, id))) return;
  x.met = true; x.ask = sim.state.day + CARTEL.favor[0];
  contactOf(sim, id);
  sim.say(`${CARTELS[id].word}. Look for them ${whereIs(sim, id)}`, 'good');
}

export const priceOf = (sim: Sim, id: CartelId) => {
  const c = CARTELS[id], x = accountOf(sim, id), p = x.who >= 0 ? sim.state.people[x.who] : undefined;
  const trustCut = p && p.rel >= 15 ? (id === 'brick' ? 4 : 2) : 0;
  return Math.max(c.floor - trustCut, c.price - x.orders * c.step - trustCut) + x.sour;
};
export const limitOf = (sim: Sim, id: CartelId) => {
  const c = CARTELS[id], x = accountOf(sim, id), p = x.who >= 0 ? sim.state.people[x.who] : undefined;
  const trustBonus = p && p.rel >= 25 ? c.grows : 0;
  return Math.max(c.min, Math.min(c.most + trustBonus, c.cap + c.grows * x.orders + trustBonus) - x.short);
};
/** Why they will not take an order now, or an empty string. */
export function shut(sim: Sim, id: CartelId): string {
  const x = accountOf(sim, id);
  if (x.debt) return 'Pay what you owe first.';
  if (sim.now() < (x.cold ?? 0)) return `They won't deal with you for ${Math.ceil((x.cold! - sim.now()) / 24)} more days.`;
  return sim.now() < x.next ? `The next shipment is ${Math.ceil((x.next - sim.now()) / 24) === 1 ? 'a day' : `${Math.ceil((x.next - sim.now()) / 24)} days`} out.` : '';
}
export function order(sim: Sim, id: CartelId, n: number, credit: boolean): Result {
  const c = CARTELS[id], x = accountOf(sim, id), name = ITEMS[c.item].name.toLowerCase(), why = shut(sim, id);
  if (why) return no(why);
  if (n < c.min || n > limitOf(sim, id)) return no(`Between ${c.min} and ${limitOf(sim, id)} at a time.`);
  const cost = n * priceOf(sim, id);
  if (!credit) { if (sim.state.dirty < cost) return no(`You need ${money(cost)} in cash.`); sim.state.dirty -= cost; sim.bump('paidSupplies', cost); x.orders++; sim.feel(contactOf(sim, id), 3, 'Paid cash on the barrel'); }
  else x.debt = { amount: cost, by: sim.now() + c.credit, missed: 0 };
  x.next = sim.now() + c.every; sim.bump('cartelOrders');
  const q = ship(sim, id, n);
  return ok(`${n} ${name} are waiting in ${hideText(sim, q)}.${credit ? ` ${money(cost)} is due in ${c.credit / 24} days.` : ''}`);
}
export function payDebt(sim: Sim, id: CartelId): Result {
  const x = accountOf(sim, id), d = x.debt; if (!d) return no('You owe nothing.');
  if (sim.state.dirty < d.amount) return no(`You need ${money(d.amount)} in cash.`);
  sim.state.dirty -= d.amount; sim.bump('paidSupplies', d.amount); x.debt = null; if (!d.missed) { x.orders++; sim.feel(contactOf(sim, id), 3, 'Paid your tab on time'); }
  return ok(`Paid ${money(d.amount)}.${d.missed ? '' : ' They like that.'}`);
}
/** A missed date: a warning, then they take goods, then somebody on the payroll, then they come for the player. */
function collect(sim: Sim, id: CartelId) {
  const x = accountOf(sim, id), d = x.debt!; d.missed++; d.by = sim.now() + CARTEL.grace;
  if (d.missed === 1) { d.amount = Math.round(d.amount * (1 + CARTELS[id].late)); sim.say(`You missed the date with your ${CARTELS[id].who}. You owe ${money(d.amount)} now, and have one more day`, 'bad'); return; }
  if (d.missed === 2) {
    let owed = d.amount, took = 0;
    const worth = ITEM_KEYS.filter(k => (CARTELS[id].line as string[]).includes(k)).sort((a, b) => ITEMS[b].price - ITEMS[a].price);
    for (const b of sim.state.biz) if (b.faction === 0) for (const k of worth) { const n = Math.min(b.store[k], Math.ceil(owed / ITEMS[k].price)); if (n > 0 && owed > 0) { b.store[k] -= n; took += n; owed -= n * ITEMS[k].price; } }
    d.amount = Math.max(0, Math.round(owed));
    sim.say(took ? `Their people walked out of your places with ${took} items against what you owe` : 'Their people found nothing on your racks worth taking', 'bad');
    if (!d.amount) x.debt = null;
    return;
  }
  const hand = sim.crew()[0];
  if (d.missed === 3 && hand) { sim.say(`${hand.first} was beaten up over your debt and won't work for you any more`, 'bad'); sim.dismiss(hand); return; }
  const lost = Math.min(d.amount, Math.floor(sim.state.dirty));
  sim.state.dirty -= lost; d.amount -= lost; sim.state.health = Math.max(10, sim.state.health - 45);
  sim.say(`Men from the cartel caught up with you and took ${money(lost)}`, 'bad');
  if (!d.amount) x.debt = null;
}

/** The player turned on a contact or their guards: no dealing for a while, and dearer, smaller loads after it. */
export function angered(sim: Sim, id: CartelId) {
  const c = CARTELS[id], x = accountOf(sim, id), again = sim.now() < (x.cold ?? 0);
  x.cold = sim.now() + CARTEL.cold; x.favor = null; x.sour = c.sour * 3; x.short = c.short * 3;
  if (!again) sim.say(`Your ${c.who} is done with you for ${CARTEL.cold / 24} days, and the price has gone up`, 'bad');
}

// ---------- favors ----------
export const favorText = (f: Favor, sim: Sim) => f.kind === 'store'
  ? `Keep a package at ${sim.lotName(f.lot)} for two days. ${money(CARTEL.store.fee)} when they pick it up`
  : f.kind === 'muscle' ? `Lend them a guard for the night. ${money(CARTEL.muscle.fee)} when the guard is back, who may come back hurt`
  : `Wash money: ${money(CARTEL.wash.give)} from your bank today, ${money(CARTEL.wash.back)} in cash tomorrow`;
/** Guards who can be spared. */
const spare = (sim: Sim) => sim.crew().filter(p => p.crew === 'guard' && !laidUp(sim, p) && !lent(sim, p.id));
/** Whether a guard is out on a cartel's job. */
export const lent = (sim: Sim, who: number) => Object.values(sim.state.x?.cartel ?? {}).some(x => x.favor?.taken && x.favor.kind === 'muscle' && x.favor.who === who);
export function refuse(sim: Sim, id: CartelId): Result {
  const c = CARTELS[id], x = accountOf(sim, id); if (!x.favor || x.favor.taken) return no('Nothing to turn down.');
  x.favor = null; x.sour = Math.min(c.sour * 3, x.sour + c.sour); x.short = Math.min(c.short * 3, x.short + c.short);
  return ok(`${id === 'brick' ? 'There is a lot of shouting.' : "They don't argue."} The next order costs ${money(priceOf(sim, id))} each, and they will sell fewer.`);
}
export function accept(sim: Sim, id: CartelId): Result {
  const x = accountOf(sim, id), f = x.favor; if (!f || f.taken) return no('Nothing to take on.');
  if (f.kind === 'wash') { if (sim.state.bank < CARTEL.wash.give) return no(`You need ${money(CARTEL.wash.give)} in the bank.`); sim.state.bank -= CARTEL.wash.give; }
  const guard = f.kind === 'muscle' ? spare(sim)[0] : undefined;
  if (f.kind === 'muscle') { if (!guard) return no('You have no guard on their feet to send.'); f.who = guard.id; }
  f.taken = true; f.until = sim.now() + CARTEL[f.kind].hours;
  return ok(f.kind === 'store' ? `The package is in the back at ${sim.lotName(f.lot)}. Keep the heat down until they pick it up.` : guard ? `${guard.first} goes with them for the night.` : 'Their cash will be in your hands tomorrow.');
}
const warm = (sim: Sim, id: CartelId) => { const c = CARTELS[id], x = accountOf(sim, id); x.sour = Math.max(0, x.sour - c.sour); x.short = Math.max(0, x.short - c.short); };
function favors(sim: Sim, id: CartelId) {
  const c = CARTELS[id], x = accountOf(sim, id), f = x.favor, s = sim.state;
  if (f) {
    if (sim.now() < f.until) return;
    if (!f.taken) { refuse(sim, id); sim.say(`Your ${c.who} took your silence for a no`, 'bad'); return; }
    x.favor = null; warm(sim, id);
    if (f.kind === 'wash') { s.dirty += CARTEL.wash.back; sim.say(`Their courier brought ${money(CARTEL.wash.back)} in cash`, 'good'); }
    else if (f.kind === 'muscle') {
      const p = s.people[f.who!]; s.dirty += CARTEL.muscle.fee;
      sim.say(`${p.first} is back from the night with the Brick people, and you have ${money(CARTEL.muscle.fee)}`, 'good');
      const rng = new Rng(hashSeed(`lent ${s.seed} ${s.day} ${p.id}`));
      if (p.crew && !isHurt(sim, p) && rng.chance(CARTEL.muscle.hurt)) wound(sim, p, rng.int(...CARTEL.muscle.wound), 'on a job for the Brick cartel');
    } else { s.dirty += CARTEL.store.fee; sim.say(`They picked up the package and left you ${money(CARTEL.store.fee)}`, 'good'); }
    return;
  }
  if (!x.orders || s.day < x.ask) return;
  const rng = new Rng(hashSeed(`favor ${id} ${s.seed} ${s.day}`)), places = sim.owned();
  const can = c.favors.filter(k => (k === 'store' ? places.length > 0 : k === 'muscle' ? spare(sim).length > 0 : s.bank >= CARTEL.wash.give));
  x.ask = s.day + rng.int(...CARTEL.favor);
  if (!can.length) return;
  x.favor = { kind: rng.pick(can), until: sim.now() + CARTEL.stands, taken: false, lot: places.length ? rng.pick(places).lot : -1 };
  sim.say(`Your ${c.who} asks a favor. Answer on your phone, under Empire`, 'info');
}
/** A package sitting in a hot district can be found. */
function searched(sim: Sim, id: CartelId) {
  const x = accountOf(sim, id), f = x.favor; if (!f?.taken || f.kind !== 'store') return;
  const d = sim.district(f.lot), rng = new Rng(hashSeed(`package ${id} ${sim.state.seed} ${sim.state.day}`));
  if (!rng.chance((sim.state.heat[d] / 300) * (sim.has(f.lot, 'safe') ? 0.25 : 1))) return;
  x.favor = null; x.debt = { amount: CARTEL.store.lost + (x.debt?.amount ?? 0), by: sim.now() + CARTELS[id].credit, missed: 0 };
  sim.crime(d, 30);
  sim.say(`Police found the package at ${sim.lotName(f.lot)}. Your ${CARTELS[id].who} says you owe ${money(CARTEL.store.lost)} for it`, 'bad');
}

/** Daily social catch-up with a cartel contact, with distinct Glint vs Brick personality. */
export function cartelChat(sim: Sim, id: CartelId): Result {
  const p = contactOf(sim, id), r = sim.chat(p);
  if (!r.ok) return r;
  return ok(id === 'sparkle'
    ? 'A quiet drink and a few measured words. They like someone who doesn’t rush.'
    : 'A loud laugh and a slap on the shoulder. They respect somebody who shows face.');
}

/** High-roller gift ($150) to build trust and soften bad blood once a day. */
export const CARTEL_GIFT = 150;
export function cartelGift(sim: Sim, id: CartelId): Result {
  const x = accountOf(sim, id), p = contactOf(sim, id);
  if (x.giftDay === sim.state.day) return no('You already showed your respect today.');
  if (sim.state.dirty < CARTEL_GIFT) return no(`You need ${money(CARTEL_GIFT)} in cash.`);
  sim.state.dirty -= CARTEL_GIFT;
  x.giftDay = sim.state.day;
  sim.feel(p, 6, 'Showed proper respect');
  const softened = x.sour > 0 || x.short > 0;
  if (softened) warm(sim, id);
  return ok(id === 'sparkle'
    ? `They pocket the envelope without looking.${softened ? ' Old friction eases.' : ' Trust up.'}`
    : `"Now that’s how you walk into my office."${softened ? ' They ease off on the markup.' : ' Trust up.'}`);
}

/** Street/market/heat intel from a trusted cartel contact (needs 8+ trust, once a day). */
export const CARTEL_INTEL_TRUST = 8;
export function cartelIntel(sim: Sim, id: CartelId): Result {
  const x = accountOf(sim, id), p = contactOf(sim, id), s = sim.state;
  if (p.rel < CARTEL_INTEL_TRUST) return no(`Needs ${CARTEL_INTEL_TRUST} trust first.`);
  if (x.intelDay === s.day) return no('That’s all the word they have today.');
  x.intelDay = s.day;
  const dists = sim.city.districts;
  const keyItem: Item = id === 'sparkle' ? 'sparkle' : 'chip';
  const best = [...dists].sort((a, b) => (s.market[b.id][keyItem] ?? 1) - (s.market[a.id][keyItem] ?? 1))[0];
  const bestPrice = money(Math.round(ITEMS[keyItem].price * (s.market[best.id][keyItem] ?? 1)));

  if (id === 'sparkle') {
    const unknownMkt = dists.find(d => !knowsMarket(sim, d.id));
    if (unknownMkt) {
      noteMarket(sim, unknownMkt.id);
      seeDistrict(sim, unknownMkt.id);
      return ok(`"${unknownMkt.name} is where the money’s moving — check your map. And ${best.name} is paying top dollar for Sparkle (${bestPrice})."`);
    }
  }
  const unknownHeat = dists.find(d => !knowsHeat(sim, d.id));
  if (unknownHeat) {
    (s.x.unlocks.heatTip ??= {})[unknownHeat.id] = s.day + HEAT_TIP_DAYS;
    return ok(id === 'brick'
      ? `"Word from the street: ${unknownHeat.name} heat is sitting at ${Math.round(s.heat[unknownHeat.id])}. Push Brick chips in ${best.name} (${bestPrice}) while it’s hot."`
      : `"Keep your eye on ${unknownHeat.name} — precinct heat is ${Math.round(s.heat[unknownHeat.id])}. ${best.name} is paying ${bestPrice} for Sparkle right now."`);
  }
  const unknownMkt = dists.find(d => !knowsMarket(sim, d.id));
  if (unknownMkt) {
    noteMarket(sim, unknownMkt.id);
    seeDistrict(sim, unknownMkt.id);
    return ok(`"I’ve got eyes in ${unknownMkt.name} — marked their market for you. Best ${id === 'brick' ? 'Brick chip' : 'Sparkle'} price is ${best.name} (${bestPrice})."`);
  }
  return ok(`"${best.name} is paying best for ${id === 'brick' ? 'Brick chips' : 'Sparkle'} today — around ${bestPrice} a unit."`);
}

export const cartel = {
  fresh: (): Cartels => ({ sparkle: blank(), brick: blank() }),
  ready(sim) { for (const id of Object.keys(CARTELS) as CartelId[]) approach(sim, id); },
  hour(sim) {
    for (const id of Object.keys(CARTELS) as CartelId[]) {
      const x = accountOf(sim, id);
      approach(sim, id);
      if (!x.met) continue;
      contactOf(sim, id);
      if (x.debt && sim.now() >= x.debt.by) collect(sim, id);
      favors(sim, id);
    }
  },
  day(sim) { for (const id of Object.keys(CARTELS) as CartelId[]) searched(sim, id); },
} satisfies Feature<Cartels>;
