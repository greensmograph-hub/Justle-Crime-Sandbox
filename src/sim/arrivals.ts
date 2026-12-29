import { money } from '../core/money';
import { Rng, clamp, hashSeed } from '../core/rng';
import { makeNamer } from '../world/names';
import { handlerPaid } from './airport';
import { WEAPONS, giveWeapon, hasWeapon, type WeaponId } from './arms';
import { ITEMS, type Item } from './data';
import { dealt, evidence } from './feds';
import { OWNER_PERSONAS, ownerTodayLot, ownersByPersona } from './owners';
import type { Result, Sim } from './sim';
import { OWN, noteSold } from './tally';

/**
 * Flying-in Airport Arrivals Specialists (`spots.arrivals` in `world/airport.ts`):
 *
 * 1. Stone Contact (Diamond & Bullion Broker):
 *    - Flies in on days 2–3, 6–7, 10–11, ... (4-day cycle, 2-day stay, 8 AM – 10 PM).
 *    - Introduced by Old Money, Downtown Jeweler, Private Banker, or Airport Baggage Handler.
 *    - Sells bulk uncut `stones` crates (-30% off shop price), buys Bank-Heist Gold Bars (`bars`, +35% in bank or cash),
 *      `gold`, `chains`, and `emeralds` at premium rates, offers Gem Market Intel, and vouches into Old Money.
 *
 * 2. Arms Contact (International Black-Market Arms Broker):
 *    - Flies in on alternating days 4–5, 8–9, 12–13, ... (4-day cycle, 2-day stay, 8 AM – 10 PM).
 *    - Introduced by County Bikers, Mob Defense Attorney, Shark Developer, Brick Supplier, or Airport Baggage Handler.
 *    - Sells restricted heavy weapons (`shotgun`, `smg`, `rifle`, `carbine` — -15% at 16+ trust), bulk `guns` crates,
 *      and 120-round ammo packs, offers Arms/Heat Intel, and warns about rival war posture.
 */

export type ArrivalKind = 'stone' | 'arms';
export const ARRIVAL_KINDS: ArrivalKind[] = ['stone', 'arms'];

export interface ArrivalContact {
  kind: ArrivalKind;
  name: string;
  look: number;
  known: boolean;
  rel: number;
  chatDay?: number;
  giftDay?: number;
  intelDay?: number;
  bridgeDay?: number;
  boughtDay?: number;
  notifiedCycle?: number;
}

export interface ArrivalsState {
  stone: ArrivalContact;
  arms: ArrivalContact;
}

export const ARRIVAL_CONF = {
  hours: [8, 22] as [number, number],
  stone: {
    label: 'Stone contact',
    tagline: 'Out-of-town diamond & bullion broker — sells uncut stone crates & pays top dollar for gold bars and chains',
    giftLabel: 'Bring a bottle of fine cognac',
    giftCost: 200,
    giftTrust: 6,
    stoneCrateCut: 0.7,
    buyMult: { bars: 1.35, gold: 1.28, chains: 1.25, emeralds: 1.3 } as Partial<Record<Item, number>>,
    buys: ['bars', 'gold', 'chains', 'emeralds'] as Item[],
  },
  arms: {
    label: 'Arms contact',
    tagline: 'International black-market arms broker — restricted military hardware, gun crates & bulk ammunition',
    giftLabel: 'Slide a crisp travel envelope',
    giftCost: 200,
    giftTrust: 6,
    weapons: [
      { id: 'shotgun' as WeaponId, price: 1100 },
      { id: 'smg' as WeaponId, price: 1850 },
      { id: 'rifle' as WeaponId, price: 1600 },
      { id: 'carbine' as WeaponId, price: 2400 },
    ],
    gunCrateCount: 4,
    gunCratePrice: 1200,
    ammoPack: 120,
    ammoPrice: 280,
  },
} as const;

const ok = (text: string): Result => ({ ok: true, text }), no = (text: string): Result => ({ ok: false, text });

export function arrivalsOf(sim: Sim): ArrivalsState {
  const x = sim.state.x.airport;
  if (!x.arrivals) {
    const rng = new Rng(hashSeed(`arrivals:${sim.state.seed}`));
    const namer = makeNamer(rng);
    x.arrivals = {
      stone: { kind: 'stone', name: `${namer.first()} ${namer.surname()}`, look: rng.int(1, 999999), known: false, rel: 0 },
      arms: { kind: 'arms', name: `${namer.first()} ${namer.surname()}`, look: rng.int(1, 999999), known: false, rel: 0 },
    };
  }
  return x.arrivals;
}

export const arrivalContact = (sim: Sim, kind: ArrivalKind): ArrivalContact => arrivalsOf(sim)[kind];

/** Which contact is currently in town on `day` (alternating 2-day windows on a 4-day cycle). */
export function inTownOn(day: number): ArrivalKind {
  const mod = ((day - 1) % 4 + 4) % 4;
  // Days 1-2 -> stone? Wait: days 2-3 stone, 4-5 arms, 1 arms (so Day 1 never overlaps weirdly; every day has 1 in town!)
  return mod === 1 || mod === 2 ? 'stone' : 'arms';
}

export const arrivalHereToday = (sim: Sim, kind: ArrivalKind): boolean => inTownOn(sim.state.day) === kind;

export const arrivalHoursNow = (sim: Sim): boolean => {
  const [h0, h1] = ARRIVAL_CONF.hours;
  return sim.state.hour >= h0 && sim.state.hour < h1;
};

/** How many days left in this contact's current visit (1 or 2), or 0 if not in town. */
export function arrivalDaysLeft(day: number, kind: ArrivalKind): number {
  if (inTownOn(day) !== kind) return 0;
  return inTownOn(day + 1) === kind ? 2 : 1;
}

/** Called each morning: notifies the player if a known arrival contact just landed at the airfield. */
export function notifyArrivals(sim: Sim) {
  const a = arrivalsOf(sim), day = sim.state.day, cycle = Math.floor((day - 1) / 2);
  for (const kind of ARRIVAL_KINDS) {
    const c = a[kind];
    if (c.known && arrivalHereToday(sim, kind) && c.notifiedCycle !== cycle) {
      c.notifiedCycle = cycle;
      const left = arrivalDaysLeft(day, kind);
      sim.say(`${c.name} (${ARRIVAL_CONF[kind].label}) just flew into County Airfield Arrivals (${left} ${left === 1 ? 'day' : 'days'} in town, 8 AM–10 PM).`, 'good');
    }
  }
}

/** Unlocks a flying-in contact (e.g. via referral from Old Money, Jeweler, Bikers, Mob Attorney, or Baggage Handler). */
export function unlockArrival(sim: Sim, kind: ArrivalKind, trustBonus = 6, fromLabel?: string): Result {
  const c = arrivalContact(sim, kind);
  const wasKnown = c.known;
  c.known = true;
  c.rel = clamp(c.rel + trustBonus, 0, 50);
  const here = arrivalHereToday(sim, kind);
  const when = here ? `currently at County Airfield Arrivals (${arrivalDaysLeft(sim.state.day, kind)}d left, 8 AM–10 PM)` : 'flies into County Airfield within 2 days';
  return ok(
    wasKnown
      ? `${fromLabel ? `${fromLabel} put in another word` : 'Word passed along'} with ${c.name} (${ARRIVAL_CONF[kind].label}, +${trustBonus} trust) — ${when}.`
      : `${fromLabel ? `${fromLabel} introduced you to ` : 'Unlocked '}${c.name} (${ARRIVAL_CONF[kind].label}, +${trustBonus} trust) — ${when}.`,
  );
}

// ---------- Social Chat, Gift & Intel ----------

export function arrivalChat(sim: Sim, kind: ArrivalKind): Result {
  const c = arrivalContact(sim, kind);
  if (!c.known) return no('You haven’t been introduced yet.');
  if (c.chatDay === sim.state.day) return no(`You already spoke with ${c.name} today.`);
  c.chatDay = sim.state.day;
  c.rel = clamp(c.rel + 2, 0, 50);
  return ok(
    kind === 'stone'
      ? '"Good weight, clean cut, quiet flight. That’s the whole business." (+2 trust)'
      : '"Border customs look at passports, not pelican cases in the hold." (+2 trust)',
  );
}

export function arrivalGift(sim: Sim, kind: ArrivalKind): Result {
  const c = arrivalContact(sim, kind), conf = ARRIVAL_CONF[kind];
  if (!c.known) return no('You haven’t been introduced yet.');
  if (c.giftDay === sim.state.day) return no(`You already treated ${c.name} today.`);
  if (sim.state.dirty < conf.giftCost) return no(`You need ${money(conf.giftCost)} in cash.`);
  sim.state.dirty -= conf.giftCost;
  c.giftDay = sim.state.day;
  c.rel = clamp(c.rel + conf.giftTrust, 0, 50);
  return ok(
    kind === 'stone'
      ? `"Exquisite taste. I’ll sharpen my scale for you." (+${conf.giftTrust} trust)`
      : `"Appreciated. You get first pick out of the crate." (+${conf.giftTrust} trust)`,
  );
}

export function arrivalIntel(sim: Sim, kind: ArrivalKind): Result {
  const c = arrivalContact(sim, kind);
  if (!c.known) return no('Not introduced yet.');
  if (c.rel < 10) return no(`Needs 10 trust with ${c.name}.`);
  if (c.intelDay === sim.state.day) return no('Already spoke about the market today.');
  c.intelDay = sim.state.day;
  if (kind === 'stone') {
    const jShop = sim.state.biz.find(b => b.lot < 1000 && b.owner >= 0 && sim.kind(b) === 'jewelry' && b.faction <= 0);
    if (jShop) {
      const jeweler = sim.state.people[jShop.owner];
      jeweler.met = true;
      sim.feel(jeweler, 6, `${c.name} (Stone contact) vouched for you`);
      return ok(`${c.name} praised your stones to ${sim.name(jeweler)} at ${sim.lotName(jShop.lot)} (+6 trust). Gold bars fetch +35% here at Arrivals.`);
    }
    return ok('Stone market word: Gold bars fetch +35% here (clean bank or cash), and uncut stone crates are 30% below city shops.');
  }
  const wars = sim.state.x.rivals?.outfits?.filter(o => o.war).length ?? 0;
  return ok(
    wars
      ? `Arms chatter: ${wars} active gang war(s) in the city—demand for gun crates is hot. Keep the baggage handler paid to halve federal trace.`
      : 'Arms chatter: City streets are quiet for now. Good window to arm your crew before a war breaks out.',
  );
}

// ---------- Stone Contact Trade & Old Money Vouch ----------

export function stoneCratePrice(sim: Sim): number {
  const c = arrivalContact(sim, 'stone');
  const disc = c.rel >= 16 ? 0.88 : 1;
  return Math.round(ITEMS.stones.price * ITEMS.stones.crate * ARRIVAL_CONF.stone.stoneCrateCut * disc);
}

export function buyStoneCrate(sim: Sim, at: { x: number; y: number; z: number }): Result {
  const c = arrivalContact(sim, 'stone');
  if (!c.known || !arrivalHereToday(sim, 'stone')) return no('The stone contact isn’t available.');
  if (c.boughtDay === sim.state.day) return no('One stone crate per day—wait until tomorrow.');
  const cost = stoneCratePrice(sim);
  if (sim.state.dirty < cost) return no(`You need ${money(cost)} in cash.`);
  sim.state.dirty -= cost;
  c.boughtDay = sim.state.day;
  c.rel = clamp(c.rel + 2, 0, 50);
  sim.give({ item: 'stones', furn: null, n: ITEMS.stones.crate }, at, true);
  return ok(`Bought a crate of ${ITEMS.stones.crate} uncut stones for ${money(cost)} (+2 trust).`);
}

export function stoneSellPrice(sim: Sim, item: Item): number {
  const c = arrivalContact(sim, 'stone');
  const mult = (ARRIVAL_CONF.stone.buyMult[item] ?? 1.2) * (c.rel >= 16 ? 1.06 : 1);
  return Math.round(ITEMS[item].price * mult);
}

export function sellToStoneContact(sim: Sim, item: Item, toBank: boolean): Result {
  const c = arrivalContact(sim, 'stone');
  if (!c.known || !arrivalHereToday(sim, 'stone')) return no('The stone contact isn’t available.');
  if (!ARRIVAL_CONF.stone.buys.includes(item)) return no('"I only deal in gold bars, melted gold, chains, and emeralds."');
  const n = sim.carrying(item);
  if (n < 1) return no(`You aren’t carrying any ${ITEMS[item].name.toLowerCase()}.`);
  const each = stoneSellPrice(sim, item);
  const total = n * each;
  sim.spend(item, n);
  if (toBank) sim.state.bank += total;
  else sim.state.dirty += total;
  noteSold(sim, OWN, item, n, total);
  dealt(sim, item, n);
  sim.bump('sales');
  sim.bump('earned', total);
  c.rel = clamp(c.rel + 2, 0, 50);
  return ok(`Sold ${n} ${ITEMS[item].name.toLowerCase()} for ${money(total)} (${toBank ? 'wired to clean bank' : 'cash'}, +2 trust).`);
}

export function stoneVouchOldMoney(sim: Sim): Result & { markLot?: number; markLabel?: string } {
  const c = arrivalContact(sim, 'stone');
  if (!c.known) return no('Not introduced yet.');
  if (c.rel < 16) return no('Needs 16 trust with the stone contact.');
  if ((c.bridgeDay ?? -99) > sim.state.day - 4) return no('Already made an introduction recently.');
  const om = ownersByPersona(sim, 'old_money').find(o => !o.vouched) ?? ownersByPersona(sim, 'old_money')[0];
  if (!om) return no('No Old Money contacts in this city.');
  const boss = sim.state.people[om.who];
  om.vouched = true;
  boss.met = true;
  sim.feel(boss, 6, `${c.name} (Stone contact) vouched for you`);
  c.bridgeDay = sim.state.day;
  const lot = ownerTodayLot(sim, om);
  return {
    ok: true,
    text: `${c.name} vouched you to ${sim.name(boss)} (${OWNER_PERSONAS.old_money.label}, velvet rope unlocked, +6 trust) — visiting ${sim.lotName(lot)}.`,
    markLot: lot,
    markLabel: sim.name(boss),
  };
}

// ---------- Arms Contact Trade ----------

export function armsWeaponPrice(sim: Sim, id: WeaponId): number {
  const spec = ARRIVAL_CONF.arms.weapons.find(w => w.id === id);
  if (!spec) return 0;
  const c = arrivalContact(sim, 'arms');
  return Math.round(spec.price * (c.rel >= 16 ? 0.85 : 1));
}

export function buyArrivalWeapon(sim: Sim, id: WeaponId): Result {
  const c = arrivalContact(sim, 'arms');
  if (!c.known || !arrivalHereToday(sim, 'arms')) return no('The arms contact isn’t available.');
  if (hasWeapon(sim, id)) return no(`You already own a ${WEAPONS[id].name.toLowerCase()}.`);
  const price = armsWeaponPrice(sim, id);
  if (!price) return no('Not on the list.');
  if (sim.state.dirty < price) return no(`You need ${money(price)} in cash.`);
  sim.state.dirty -= price;
  giveWeapon(sim, id, 24);
  c.rel = clamp(c.rel + 3, 0, 50);
  if (!handlerPaid(sim)) evidence(sim, 'found', 'Unregistered military weapon traced to airfield', 1);
  return ok(`Bought ${WEAPONS[id].name.toLowerCase()} (+24 rounds) for ${money(price)} (+3 trust).`);
}

export function buyArrivalGunCrate(sim: Sim, at: { x: number; y: number; z: number }): Result {
  const c = arrivalContact(sim, 'arms'), conf = ARRIVAL_CONF.arms;
  if (!c.known || !arrivalHereToday(sim, 'arms')) return no('The arms contact isn’t available.');
  if (c.boughtDay === sim.state.day) return no('One gun crate per day—wait until tomorrow.');
  const price = Math.round(conf.gunCratePrice * (c.rel >= 16 ? 0.85 : 1));
  if (sim.state.dirty < price) return no(`You need ${money(price)} in cash.`);
  sim.state.dirty -= price;
  c.boughtDay = sim.state.day;
  c.rel = clamp(c.rel + 3, 0, 50);
  sim.give({ item: 'guns', furn: null, n: conf.gunCrateCount }, at, true);
  if (!handlerPaid(sim)) evidence(sim, 'found', 'Arms crate passed through airfield', 1);
  return ok(`Bought a crate of ${conf.gunCrateCount} handguns for ${money(price)} (+3 trust).`);
}

export function buyArrivalAmmo(sim: Sim): Result {
  const c = arrivalContact(sim, 'arms'), conf = ARRIVAL_CONF.arms;
  if (!c.known || !arrivalHereToday(sim, 'arms')) return no('The arms contact isn’t available.');
  const price = Math.round(conf.ammoPrice * (c.rel >= 16 ? 0.85 : 1));
  if (sim.state.dirty < price) return no(`You need ${money(price)} in cash.`);
  sim.state.dirty -= price;
  sim.state.weapons.ammo += conf.ammoPack;
  c.rel = clamp(c.rel + 1, 0, 50);
  return ok(`Bought ${conf.ammoPack} rounds for ${money(price)} (+1 trust).`);
}
