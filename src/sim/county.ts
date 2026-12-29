import { money } from '../core/money';
import { Rng, clamp } from '../core/rng';
import { lotOf } from '../world/city';
import { makeNamer } from '../world/names';
import { outOfTown } from '../world/country';
import { WEAPONS, giveWeapon, hasWeapon, type WeaponId } from './arms';
import { ITEMS, ITEM_KEYS, RISK, type Item } from './data';
import { POLICE } from './options';
import { noteSold, OWN } from './tally';
import { dealt } from './feds';
import type { Feature } from './features';
import { officerOf, paidOff } from './precinct';
import { breakInHome, burglaryChance } from './risks';
import type { Biz, Result, Sim } from './sim';

/**
 * Life out in the county: two gangs of its own, a sheriff who notices strangers, and somewhere to lie low. Nobody here
 * holds corners. A gang is somebody to pay, to sell to, and to be robbed by if you set up shop without doing either.
 */
export type Outfit = 'bikers' | 'family';
export const OUTFITS: Record<Outfit, { dues: number; /** Share of the street price they pay. */ rate: number; /** What they buy, or anything illegal. */ wants: Item[] | null; note: string }> = {
  bikers: { dues: 150, rate: 0.75, wants: null, note: 'A motorcycle club. They take a cut from anybody who makes anything out here, and buy whatever it is.' },
  family: { dues: 120, rate: 0.9, wants: ['hooch', 'topshelf', 'aged'], note: 'They have run liquor through these woods for years. They pay well for yours, and do not like a still they know nothing about.' },
};
export const COUNTY = {
  /** How much faster the city forgets while the player is out here: times the usual cooling, on top of it. */ lieLow: 2,
  /** Extra heat from a stranger's crime out here, as a share of it. */ stranger: 0.6,
  /** Trust with the sheriff that makes the player a local. */ local: 12,
  /** Odds that a deputy takes a look at a stranger who arrives with something to find, and how many illegal items that is. */ stopped: 0.35, load: 5,
  /** Days a week's dues cover, and days a grudge lasts. */ days: 7, grudge: 7,
  /** Odds each day that a gang helps itself at a place nobody paid them for, against a burglar's usual odds. */ raid: 1.2,
  /** Units a gang buys in a day. */ buys: 40,
  /** A room for the night at the roadhouse. */ room: 40,
  /** How much attention a place out here draws from agents, and how many times the lamps a barn hides. */ hidden: 0.6, barnLamps: 3,
};
export interface Deal { /** Last day the dues cover. */ paid: number; /** Sore at the player until this day. */ grudge: number; /** Units bought today. */ bought: number; day: number }
export interface County { /** The player is out of town right now. */ out: boolean; deals: Record<Outfit, Deal> }

const ok = (text: string): Result => ({ ok: true, text }), no = (text: string): Result => ({ ok: false, text });
const deal = (): Deal => ({ paid: 0, grudge: 0, bought: 0, day: 0 });

const names = new WeakMap<object, Record<Outfit, { gang: string; boss: string }>>();
/** What the two are called in this county, and who speaks for each. */
export function outfits(sim: Sim) {
  let n = names.get(sim.city); if (n) return n;
  const rng = new Rng(sim.city.seed ^ 0x6a09e667), who = makeNamer(rng);
  const club = rng.pick(['Iron Saints', 'Road Dogs', 'Black Pistons', 'Night Riders']), family = who.surname();
  names.set(sim.city, n = { bikers: { gang: `The ${club}`, boss: `${who.first()} ${who.surname()}` }, family: { gang: `The ${family} family`, boss: `${who.first()} ${family}` } });
  return n;
}
export const inCounty = (sim: Sim, lot: number) => outOfTown(sim.city, sim.city.lots[lotOf(lot)].x0);
/** The player's places out of town, home apart. */
export const holdings = (sim: Sim) => sim.state.biz.filter(b => b.faction === 0 && b.status === 'owned' && b.lot !== sim.city.home && inCounty(sim, b.lot));

/** Whether the county knows the player. Otherwise they are a stranger, and the sheriff's people look twice. */
export function local(sim: Sim) {
  const c = sim.city.country; if (!c) return true;
  return paidOff(sim, c.district) || officerOf(sim, c.district).rel >= COUNTY.local || holdings(sim).length > 0;
}
/** Somebody comes into the county carrying this much that is illegal, or driving a stolen car. Returns whether a deputy takes an interest. */
export const stopped = (sim: Sim, load: number, hot: boolean) => !local(sim) && (hot || load >= COUNTY.load) && sim.rng.chance(COUNTY.stopped);

export const covered = (sim: Sim, o: Outfit) => sim.state.x.county.deals[o].paid >= sim.state.day;
export const sore = (sim: Sim, o: Outfit) => sim.state.x.county.deals[o].grudge > sim.state.day;
export function payDues(sim: Sim, o: Outfit): Result {
  const d = sim.state.x.county.deals[o], n = outfits(sim)[o], cost = OUTFITS[o].dues;
  if (sore(sim, o)) return no(`${n.boss} is not taking your money. Give it until day ${d.grudge}.`);
  if (covered(sim, o)) return no(`You are paid up until day ${d.paid}.`);
  if (sim.state.dirty < cost) return no(`You need ${money(cost)}.`);
  sim.state.dirty -= cost; d.paid = sim.state.day + COUNTY.days - 1;
  return ok(`${n.gang} will leave your places alone until day ${d.paid}.`);
}
/** How many more they will take today. */
export function room(sim: Sim, o: Outfit) { const d = sim.state.x.county.deals[o]; return COUNTY.buys - (d.day === sim.state.day ? d.bought : 0); }
export const wanted = (sim: Sim, o: Outfit): Item[] => (OUTFITS[o].wants ?? ITEM_KEYS.filter(k => ITEMS[k].illegal && k !== 'parcel' && k !== 'ride' && ITEMS[k].price > 0)).filter(k => sim.carrying(k) > 0);
export const offer = (o: Outfit, k: Item, n: number) => Math.round(ITEMS[k].price * OUTFITS[o].rate * n);
/** Sells them what the player is carrying of one thing, up to what they still want today. */
export function sellTo(sim: Sim, o: Outfit, k: Item): Result {
  if (sore(sim, o)) return no('Not to you, not this week.');
  if (!covered(sim, o)) return no('They only buy from people who pay their dues.');
  const n = Math.min(sim.carrying(k), room(sim, o)); if (n < 1) return no(sim.carrying(k) ? 'They have had enough for today.' : 'You don\'t have any.');
  const d = sim.state.x.county.deals[o]; if (d.day !== sim.state.day) { d.day = sim.state.day; d.bought = 0; }
  const total = offer(o, k, n); sim.spend(k, n); d.bought += n; sim.state.dirty += total; noteSold(sim, OWN, k, n, total); dealt(sim, k, n); sim.bump('sales'); sim.bump('earned', total);
  return ok(`Sold ${n} for ${money(total)}.`);
}
/** Heavy war hardware sold by the county biker club once you're paid up. */
export const BIKER_ARMS: { id: WeaponId; price: number }[] = [
  { id: 'machete', price: 190 },
  { id: 'magnum', price: 820 },
  { id: 'shotgun', price: 950 },
  { id: 'smg', price: 1450 },
  { id: 'carbine', price: 1850 },
];
export const BIKER_CRATE = { guns: 4, price: 1100, ammo: 36, ammoPrice: 80 };

export function buyBikerArm(sim: Sim, id: WeaponId): Result {
  if (sore(sim, 'bikers')) return no('Not to you, not this week.');
  if (!covered(sim, 'bikers')) return no('Pay your weekly dues to the club first.');
  const offerItem = BIKER_ARMS.find(a => a.id === id);
  if (!offerItem) return no('They do not carry that.');
  if (hasWeapon(sim, id)) return no(`You already have a ${WEAPONS[id].name.toLowerCase()}.`);
  if (sim.state.dirty < offerItem.price) return no(`You need ${money(offerItem.price)}.`);
  sim.state.dirty -= offerItem.price;
  return giveWeapon(sim, id, WEAPONS[id].slot === 'gun' ? 18 : 0);
}

export function buyBikerAmmo(sim: Sim): Result {
  if (sore(sim, 'bikers') || !covered(sim, 'bikers')) return no('Pay your weekly dues to the club first.');
  if (sim.state.dirty < BIKER_CRATE.ammoPrice) return no(`You need ${money(BIKER_CRATE.ammoPrice)}.`);
  sim.state.dirty -= BIKER_CRATE.ammoPrice;
  sim.state.weapons.ammo += BIKER_CRATE.ammo;
  return ok(`${BIKER_CRATE.ammo} rounds, no serials.`);
}

export function buyBikerGunsCrate(sim: Sim, at: { x: number; y: number; z: number }): Result {
  if (sore(sim, 'bikers') || !covered(sim, 'bikers')) return no('Pay your weekly dues to the club first.');
  if (sim.state.dirty < BIKER_CRATE.price) return no(`You need ${money(BIKER_CRATE.price)}.`);
  sim.state.dirty -= BIKER_CRATE.price;
  sim.give({ item: 'guns', furn: null, n: BIKER_CRATE.guns }, at);
  return ok(`Crate of ${BIKER_CRATE.guns} handguns. Keep it covered on the way back into town.`);
}

/** Laying a hand on one of them ends any arrangement. */
export function crossed(sim: Sim, o: Outfit) {
  const d = sim.state.x.county.deals[o]; if (!sore(sim, o)) sim.say(`${outfits(sim)[o].gang} will not forget that`, 'bad');
  d.paid = 0; d.grudge = sim.state.day + COUNTY.grudge;
}

/** Who has a claim on a place out here: the family on a still, the club on everything else that makes something. */
export function claimant(sim: Sim, b: Biz): Outfit | null {
  const made = sim.furnIn(b.lot).some(f => f.kind === 'still' || f.kind === 'mashbarrel'), goods = ITEM_KEYS.some(k => ITEMS[k].illegal && b.store[k] > 0);
  return made ? 'family' : goods || sim.furnIn(b.lot).some(f => f.kind === 'planter') ? 'bikers' : null;
}

export const county = {
  fresh: (): County => ({ out: false, deals: { bikers: deal(), family: deal() } }),
  flow: (sim, hours) => {
    const c = sim.city.country; if (!c || !sim.state.x.county?.out) return;
    const s = sim.state, cool = 0.9 * POLICE[sim.options.police].cool * COUNTY.lieLow * hours;
    for (let i = 0; i < s.heat.length; i++) if (i !== c.district) s.heat[i] = Math.max(0, s.heat[i] - cool);
  },
  crime: (sim, district, amount) => {
    if (district !== sim.city.country?.district || local(sim)) return;
    sim.state.heat[district] = clamp(sim.state.heat[district] + amount * COUNTY.stranger, 0, 100);
  },
  day: sim => {
    if (!sim.city.country) return;
    for (const b of holdings(sim)) {
      const o = claimant(sim, b); if (!o || covered(sim, o)) continue;
      const odds = (burglaryChance(sim, b.lot) / RISK.burgle) * COUNTY.raid * (sore(sim, o) ? 2 : 1) * 0.1;
      if (!new Rng(sim.city.seed ^ Math.imul(sim.state.day * 131 + b.lot, 2654435761)).chance(odds)) continue;
      const n = outfits(sim)[o]; sim.say(`${n.gang} paid ${sim.lotName(b.lot)} a visit. Pay your dues to ${n.boss}, or guard the place`, 'bad');
      breakInHome(sim, b);
    }
  },
} satisfies Feature<County>;
